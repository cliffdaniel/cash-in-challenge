import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { CashInOperation } from '../src/generated/prisma/client';
import { CashInStatus } from '../src/generated/prisma/enums';
import { CashInOperationRepository } from '../src/cash-in/persistence/cash-in-operation.repository';
import { CashInSettlementService } from '../src/cash-in/services/cash-in-settlement.service';
import { ReconcileCashInOperationService } from '../src/cash-in/services/reconcile-cash-in-operation.service';
import {
  PaymentProvider,
  PaymentProviderChargeRequest,
  PaymentProviderChargeResult,
  PaymentProviderStatusResult,
} from '../src/payment-provider/payment-provider';
import { PrismaService } from '../src/prisma/prisma.service';

describe('ReconcileCashInOperationService', () => {
  const testOperationIds: string[] = [];
  const testIdempotencyKeys: string[] = [];
  const testUserIds: string[] = [];
  let prisma: PrismaService;
  let repository: CashInOperationRepository;
  let settlementService: CashInSettlementService;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    repository = new CashInOperationRepository(prisma);
    settlementService = new CashInSettlementService(prisma);
  });

  afterEach(async () => {
    await prisma.ledgerEntry.deleteMany({
      where: {
        operationId: {
          in: testOperationIds,
        },
      },
    });
    await prisma.cashInOperation.deleteMany({
      where: {
        idempotencyKey: {
          in: testIdempotencyKeys,
        },
      },
    });
    await prisma.wallet.deleteMany({
      where: {
        userId: {
          in: testUserIds,
        },
      },
    });

    testOperationIds.length = 0;
    testIdempotencyKeys.length = 0;
    testUserIds.length = 0;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('should complete and credit a PENDING_PROVIDER operation when provider status succeeded', async () => {
    const operation = await createPendingProviderOperation({
      amount: '140.25',
    });
    const paymentProvider = new RecordingPaymentProvider({
      status: 'succeeded',
      providerReference: 'provider_reference_reconcile_success',
    });
    const service = createService(paymentProvider);

    const result = await service.execute(operation.id);

    expect(result).toMatchObject({
      kind: 'completed',
      operation: {
        status: CashInStatus.COMPLETED,
        providerReference: 'provider_reference_reconcile_success',
      },
    });
    expect(paymentProvider.statusCheckCount).toBe(1);
    expect(paymentProvider.chargeCount).toBe(0);
    await expectLedgerCount(operation.id, 1);
    await expectWalletBalance(operation.userId, operation.currency, '140.25');
  });

  it('should fail a PENDING_PROVIDER operation when provider status rejected', async () => {
    const operation = await createPendingProviderOperation();
    const paymentProvider = new RecordingPaymentProvider({
      status: 'rejected',
    });
    const service = createService(paymentProvider);

    const result = await service.execute(operation.id);

    expect(result).toMatchObject({
      kind: 'failed',
      operation: { status: CashInStatus.FAILED },
    });
    expect(paymentProvider.statusCheckCount).toBe(1);
    expect(paymentProvider.chargeCount).toBe(0);
    await expectLedgerCount(operation.id, 0);
    await expectWalletCount(operation.userId, operation.currency, 0);
  });

  it('should keep a PENDING_PROVIDER operation pending when provider status is unknown', async () => {
    const operation = await createPendingProviderOperation();
    const paymentProvider = new RecordingPaymentProvider({ status: 'unknown' });
    const service = createService(paymentProvider);

    const result = await service.execute(operation.id);

    expect(result).toMatchObject({
      kind: 'pending_provider',
      operation: { status: CashInStatus.PENDING_PROVIDER },
    });
    expect(paymentProvider.statusCheckCount).toBe(1);
    expect(paymentProvider.chargeCount).toBe(0);
    await expectOperationStatus(operation.id, CashInStatus.PENDING_PROVIDER);
    await expectLedgerCount(operation.id, 0);
  });

  it('should not consult the provider for a COMPLETED operation', async () => {
    const operation = await createPendingProviderOperation({ amount: '75.00' });
    await settlementService.settleSucceededOperation({
      operationId: operation.id,
      providerReference: 'provider_reference_already_completed',
    });
    const paymentProvider = new RecordingPaymentProvider({
      status: 'rejected',
    });
    const service = createService(paymentProvider);

    const result = await service.execute(operation.id);

    expect(result).toMatchObject({
      kind: 'not_reconciled',
      operation: { status: CashInStatus.COMPLETED },
    });
    expect(paymentProvider.statusCheckCount).toBe(0);
    expect(paymentProvider.chargeCount).toBe(0);
    await expectLedgerCount(operation.id, 1);
    await expectWalletBalance(operation.userId, operation.currency, '75.00');
  });

  it('should not consult the provider for a FAILED operation', async () => {
    const operation = await createFailedOperation();
    const paymentProvider = new RecordingPaymentProvider({
      status: 'succeeded',
      providerReference: 'provider_reference_should_not_be_used',
    });
    const service = createService(paymentProvider);

    const result = await service.execute(operation.id);

    expect(result).toMatchObject({
      kind: 'not_reconciled',
      operation: { status: CashInStatus.FAILED },
    });
    expect(paymentProvider.statusCheckCount).toBe(0);
    expect(paymentProvider.chargeCount).toBe(0);
    await expectLedgerCount(operation.id, 0);
    await expectWalletCount(operation.userId, operation.currency, 0);
  });

  it('should not duplicate ledger or balance when reconciliation runs again after completion', async () => {
    const operation = await createPendingProviderOperation({ amount: '65.00' });
    const paymentProvider = new RecordingPaymentProvider({
      status: 'succeeded',
      providerReference: 'provider_reference_reconcile_once',
    });
    const service = createService(paymentProvider);

    const firstResult = await service.execute(operation.id);
    const secondResult = await service.execute(operation.id);

    expect(firstResult.kind).toBe('completed');
    expect(secondResult).toMatchObject({
      kind: 'not_reconciled',
      operation: { status: CashInStatus.COMPLETED },
    });
    expect(paymentProvider.statusCheckCount).toBe(1);
    expect(paymentProvider.chargeCount).toBe(0);
    await expectLedgerCount(operation.id, 1);
    await expectWalletBalance(operation.userId, operation.currency, '65.00');
  });

  it('should never call charge during reconciliation', async () => {
    const operation = await createPendingProviderOperation();
    const paymentProvider = new RecordingPaymentProvider({
      status: 'rejected',
    });
    const service = createService(paymentProvider);

    await service.execute(operation.id);

    expect(paymentProvider.chargeCount).toBe(0);
  });

  function createService(
    paymentProvider: PaymentProvider,
  ): ReconcileCashInOperationService {
    return new ReconcileCashInOperationService(
      repository,
      settlementService,
      paymentProvider,
    );
  }

  async function createPendingProviderOperation(
    override: Partial<{
      readonly amount: string;
      readonly userId: string;
    }> = {},
  ): Promise<CashInOperation> {
    const operation = await createCreatedOperation(override);

    const claimResult = await repository.claimCreatedOperation(operation.id);

    if (claimResult.kind !== 'claimed') {
      throw new Error('Expected test operation to be claimed.');
    }

    const pendingProviderResult =
      await repository.markProcessingOperationPendingProvider(operation.id);

    if (pendingProviderResult.kind !== 'applied') {
      throw new Error('Expected test operation to become PENDING_PROVIDER.');
    }

    return pendingProviderResult.operation;
  }

  async function createFailedOperation(): Promise<CashInOperation> {
    const operation = await createCreatedOperation();
    const claimResult = await repository.claimCreatedOperation(operation.id);

    if (claimResult.kind !== 'claimed') {
      throw new Error('Expected test operation to be claimed.');
    }

    const failedResult = await repository.failProcessingOperation(operation.id);

    if (failedResult.kind !== 'applied') {
      throw new Error('Expected test operation to fail.');
    }

    return failedResult.operation;
  }

  async function createCreatedOperation(
    override: Partial<{
      readonly amount: string;
      readonly userId: string;
    }> = {},
  ): Promise<CashInOperation> {
    const idempotencyKey = randomUUID();
    const userId = override.userId ?? `usr_reconcile_${randomUUID()}`;
    testIdempotencyKeys.push(idempotencyKey);
    testUserIds.push(userId);

    const createResult = await repository.createOrFindByIdempotencyKey({
      idempotencyKey,
      requestHash: randomUUID().replaceAll('-', ''),
      userId,
      amount: override.amount ?? '100.00',
      currency: 'PEN',
      paymentMethod: 'card_reconcile_test',
    });
    testOperationIds.push(createResult.operation.id);

    return createResult.operation;
  }

  async function expectOperationStatus(
    operationId: string,
    status: CashInStatus,
  ): Promise<void> {
    await expect(
      prisma.cashInOperation.findUniqueOrThrow({
        where: { id: operationId },
      }),
    ).resolves.toMatchObject({ status });
  }

  async function expectLedgerCount(
    operationId: string,
    count: number,
  ): Promise<void> {
    await expect(
      prisma.ledgerEntry.count({ where: { operationId } }),
    ).resolves.toBe(count);
  }

  async function expectWalletCount(
    userId: string,
    currency: string,
    count: number,
  ): Promise<void> {
    await expect(
      prisma.wallet.count({
        where: {
          userId,
          currency,
        },
      }),
    ).resolves.toBe(count);
  }

  async function expectWalletBalance(
    userId: string,
    currency: string,
    balance: string,
  ): Promise<void> {
    const wallet = await prisma.wallet.findUniqueOrThrow({
      where: {
        userId_currency: {
          userId,
          currency,
        },
      },
    });
    expect(wallet.balance.toFixed(2)).toBe(balance);
  }
});

class RecordingPaymentProvider extends PaymentProvider {
  private charges = 0;
  private statusChecks = 0;

  constructor(private readonly statusResult: PaymentProviderStatusResult) {
    super();
  }

  get chargeCount(): number {
    return this.charges;
  }

  get statusCheckCount(): number {
    return this.statusChecks;
  }

  charge(
    request: PaymentProviderChargeRequest,
  ): Promise<PaymentProviderChargeResult> {
    this.charges += 1;
    void request;

    return Promise.resolve({ status: 'unknown' });
  }

  getPaymentStatus(operationId: string): Promise<PaymentProviderStatusResult> {
    this.statusChecks += 1;
    void operationId;

    return Promise.resolve(this.statusResult);
  }
}
