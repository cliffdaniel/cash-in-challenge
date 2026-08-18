import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { CashInOperation } from '../src/generated/prisma/client';
import { CashInOperationRepository } from '../src/cash-in/persistence/cash-in-operation.repository';
import { CashInSettlementService } from '../src/cash-in/services/cash-in-settlement.service';
import { ProcessCashInOperationService } from '../src/cash-in/services/process-cash-in-operation.service';
import type {
  PaymentProviderChargeRequest,
  PaymentProviderChargeResult,
  PaymentProviderStatusResult,
} from '../src/payment-provider/payment-provider';
import { PaymentProvider } from '../src/payment-provider/payment-provider';
import { PrismaService } from '../src/prisma/prisma.service';
import { CashInStatus } from '../src/generated/prisma/enums';

describe('ProcessCashInOperationService', () => {
  const testIdempotencyKeys: string[] = [];
  const testOperationIds: string[] = [];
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
    testIdempotencyKeys.length = 0;
    testOperationIds.length = 0;
    testUserIds.length = 0;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('should complete the operation when the provider succeeds', async () => {
    const operation = await createCreatedOperation();
    const paymentProvider = new RecordingPaymentProvider({
      status: 'succeeded',
      providerReference: 'provider_reference_success',
    });
    const service = new ProcessCashInOperationService(
      repository,
      settlementService,
      paymentProvider,
    );

    const result = await service.execute(operation.id);

    expect(result).toMatchObject({
      kind: 'completed',
      operation: { status: CashInStatus.COMPLETED },
    });
  });

  it('should credit the wallet when the provider succeeds', async () => {
    const operation = await createCreatedOperation({ amount: '115.75' });
    const paymentProvider = new RecordingPaymentProvider({
      status: 'succeeded',
      providerReference: 'provider_reference_wallet_credit',
    });
    const service = new ProcessCashInOperationService(
      repository,
      settlementService,
      paymentProvider,
    );

    await service.execute(operation.id);

    const wallet = await prisma.wallet.findUniqueOrThrow({
      where: {
        userId_currency: {
          userId: operation.userId,
          currency: operation.currency,
        },
      },
    });
    expect(wallet.balance.toFixed(2)).toBe('115.75');
  });

  it('should create one ledger entry when the provider succeeds', async () => {
    const operation = await createCreatedOperation();
    const paymentProvider = new RecordingPaymentProvider({
      status: 'succeeded',
      providerReference: 'provider_reference_ledger_entry',
    });
    const service = new ProcessCashInOperationService(
      repository,
      settlementService,
      paymentProvider,
    );

    await service.execute(operation.id);

    await expect(
      prisma.ledgerEntry.count({
        where: { operationId: operation.id },
      }),
    ).resolves.toBe(1);
  });

  it('should fail the operation when the provider rejects it', async () => {
    const operation = await createCreatedOperation();
    const paymentProvider = new RecordingPaymentProvider({
      status: 'rejected',
    });
    const service = new ProcessCashInOperationService(
      repository,
      settlementService,
      paymentProvider,
    );

    const result = await service.execute(operation.id);

    expect(result).toMatchObject({
      kind: 'failed',
      operation: { status: CashInStatus.FAILED },
    });
    await expectNoFinancialCredit(operation);
  });

  it('should mark the operation as pending provider when the provider result is unknown', async () => {
    const operation = await createCreatedOperation();
    const paymentProvider = new RecordingPaymentProvider({
      status: 'unknown',
    });
    const service = new ProcessCashInOperationService(
      repository,
      settlementService,
      paymentProvider,
    );

    const result = await service.execute(operation.id);

    expect(result).toMatchObject({
      kind: 'pending_provider',
      operation: { status: CashInStatus.PENDING_PROVIDER },
    });
    await expectNoFinancialCredit(operation);
  });

  it('should save providerReference when the provider succeeds', async () => {
    const operation = await createCreatedOperation();
    const paymentProvider = new RecordingPaymentProvider({
      status: 'succeeded',
      providerReference: 'provider_reference_saved_by_service',
    });
    const service = new ProcessCashInOperationService(
      repository,
      settlementService,
      paymentProvider,
    );

    await service.execute(operation.id);

    await expect(
      prisma.cashInOperation.findUniqueOrThrow({
        where: { id: operation.id },
      }),
    ).resolves.toMatchObject({
      status: CashInStatus.COMPLETED,
      providerReference: 'provider_reference_saved_by_service',
    });
  });

  it('should not call the provider or settle when the operation cannot be claimed', async () => {
    const operation = await createCreatedOperation();
    const paymentProvider = new RecordingPaymentProvider({
      status: 'succeeded',
      providerReference: 'provider_reference_not_called',
    });
    const service = new ProcessCashInOperationService(
      repository,
      settlementService,
      paymentProvider,
    );
    await repository.claimCreatedOperation(operation.id);

    const result = await service.execute(operation.id);

    expect(result.kind).toBe('not_claimed');
    expect(paymentProvider.callCount).toBe(0);
    await expectNoFinancialCredit(operation);
  });

  it('should call the provider once when processing the same operation concurrently', async () => {
    const operation = await createCreatedOperation();
    const paymentProvider = new RecordingPaymentProvider({
      status: 'succeeded',
      providerReference: 'provider_reference_concurrent_service',
    });
    const service = new ProcessCashInOperationService(
      repository,
      settlementService,
      paymentProvider,
    );

    const results = await Promise.all(
      Array.from({ length: 8 }, () => service.execute(operation.id)),
    );

    expect(paymentProvider.callCount).toBe(1);
    expect(
      results.filter((result) => result.kind === 'completed'),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.kind === 'not_claimed'),
    ).toHaveLength(7);
    await expect(
      prisma.ledgerEntry.count({
        where: { operationId: operation.id },
      }),
    ).resolves.toBe(1);
  });

  async function expectNoFinancialCredit(
    operation: CashInOperation,
  ): Promise<void> {
    await expect(
      prisma.ledgerEntry.count({
        where: { operationId: operation.id },
      }),
    ).resolves.toBe(0);
    await expect(
      prisma.wallet.count({
        where: {
          userId: operation.userId,
          currency: operation.currency,
        },
      }),
    ).resolves.toBe(0);
  }

  async function createCreatedOperation(
    override: Partial<{
      readonly amount: string;
    }> = {},
  ): Promise<CashInOperation> {
    const idempotencyKey = randomUUID();
    const userId = `usr_process_service_${randomUUID()}`;
    testIdempotencyKeys.push(idempotencyKey);
    testUserIds.push(userId);

    const result = await repository.createOrFindByIdempotencyKey({
      idempotencyKey,
      requestHash: randomUUID().replaceAll('-', ''),
      userId,
      amount: override.amount ?? '100.00',
      currency: 'PEN',
      paymentMethod: 'card_process_service_test',
    });
    testOperationIds.push(result.operation.id);

    return result.operation;
  }
});

class RecordingPaymentProvider extends PaymentProvider {
  private calls = 0;

  constructor(private readonly result: PaymentProviderChargeResult) {
    super();
  }

  get callCount(): number {
    return this.calls;
  }

  charge(
    request: PaymentProviderChargeRequest,
  ): Promise<PaymentProviderChargeResult> {
    this.calls += 1;
    void request;

    return Promise.resolve(this.result);
  }

  getPaymentStatus(operationId: string): Promise<PaymentProviderStatusResult> {
    void operationId;

    return Promise.resolve({ status: 'unknown' });
  }
}
