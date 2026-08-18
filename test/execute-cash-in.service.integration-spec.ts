import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { CashInOperationRepository } from '../src/cash-in/persistence/cash-in-operation.repository';
import { CashInSettlementService } from '../src/cash-in/services/cash-in-settlement.service';
import { CreateCashInOperationService } from '../src/cash-in/services/create-cash-in-operation.service';
import {
  ExecuteCashInService,
  ExecuteCashInServiceInput,
} from '../src/cash-in/services/execute-cash-in.service';
import { ProcessCashInOperationService } from '../src/cash-in/services/process-cash-in-operation.service';
import { CashInStatus } from '../src/generated/prisma/enums';
import {
  PaymentProvider,
  PaymentProviderChargeRequest,
  PaymentProviderChargeResult,
  PaymentProviderStatusResult,
} from '../src/payment-provider/payment-provider';
import { PrismaService } from '../src/prisma/prisma.service';

describe('ExecuteCashInService', () => {
  const testIdempotencyKeys: string[] = [];
  const testUserIds: string[] = [];
  let prisma: PrismaService;
  let repository: CashInOperationRepository;
  let createService: CreateCashInOperationService;
  let settlementService: CashInSettlementService;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    repository = new CashInOperationRepository(prisma);
    createService = new CreateCashInOperationService(repository);
    settlementService = new CashInSettlementService(prisma);
  });

  afterEach(async () => {
    const operations = await prisma.cashInOperation.findMany({
      where: {
        idempotencyKey: {
          in: testIdempotencyKeys,
        },
      },
      select: {
        id: true,
      },
    });

    await prisma.ledgerEntry.deleteMany({
      where: {
        operationId: {
          in: operations.map((operation) => operation.id),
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
    testUserIds.length = 0;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('should create and process a new request', async () => {
    const input = createInput();
    const paymentProvider = new RecordingPaymentProvider({
      status: 'succeeded',
      providerReference: 'provider_reference_execute_new',
    });
    const service = createExecuteService(paymentProvider);

    const result = await service.execute(input);

    expect(result).toMatchObject({
      kind: 'completed',
      operation: { status: CashInStatus.COMPLETED },
    });
    expect(paymentProvider.callCount).toBe(1);
    await expect(
      prisma.cashInOperation.count({
        where: { idempotencyKey: input.idempotencyKey },
      }),
    ).resolves.toBe(1);
  });

  it('should not charge twice when the same idempotency key and payload are retried', async () => {
    const input = createInput({ amount: 130.25 });
    const paymentProvider = new RecordingPaymentProvider({
      status: 'succeeded',
      providerReference: 'provider_reference_execute_retry',
    });
    const service = createExecuteService(paymentProvider);

    const firstResult = await service.execute(input);
    const secondResult = await service.execute(input);

    expect(firstResult.kind).toBe('completed');
    expect(secondResult.kind).toBe('completed');
    expect(secondResult.operation.id).toBe(firstResult.operation.id);
    expect(paymentProvider.callCount).toBe(1);
    await expectLedgerCount(firstResult.operation.id, 1);
    await expectWalletBalance(input.userId, input.currency, '130.25');
  });

  it('should return conflict when the same idempotency key is reused with a different payload', async () => {
    const input = createInput();
    const paymentProvider = new RecordingPaymentProvider({
      status: 'succeeded',
      providerReference: 'provider_reference_execute_conflict',
    });
    const service = createExecuteService(paymentProvider);

    const firstResult = await service.execute(input);
    const conflictResult = await service.execute({
      ...input,
      amount: 500,
    });

    expect(firstResult.kind).toBe('completed');
    expect(conflictResult.kind).toBe('conflict');
    expect(conflictResult.operation.id).toBe(firstResult.operation.id);
    expect(paymentProvider.callCount).toBe(1);
  });

  it('should resume an existing CREATED operation', async () => {
    const input = createInput();
    const createResult = await createService.execute(input);
    const paymentProvider = new RecordingPaymentProvider({
      status: 'succeeded',
      providerReference: 'provider_reference_execute_resume_created',
    });
    const service = createExecuteService(paymentProvider);

    const result = await service.execute(input);

    expect(createResult.kind).toBe('created');
    expect(result).toMatchObject({
      kind: 'completed',
      operation: {
        id: createResult.operation.id,
        status: CashInStatus.COMPLETED,
      },
    });
    expect(paymentProvider.callCount).toBe(1);
  });

  it('should not charge an existing COMPLETED operation again', async () => {
    const input = createInput();
    const paymentProvider = new RecordingPaymentProvider({
      status: 'succeeded',
      providerReference: 'provider_reference_execute_completed_once',
    });
    const service = createExecuteService(paymentProvider);

    const firstResult = await service.execute(input);
    paymentProvider.setResult({
      status: 'succeeded',
      providerReference: 'provider_reference_execute_completed_twice',
    });
    const secondResult = await service.execute(input);

    expect(firstResult.kind).toBe('completed');
    expect(secondResult.kind).toBe('completed');
    expect(paymentProvider.callCount).toBe(1);
    await expectLedgerCount(firstResult.operation.id, 1);
  });

  it('should not charge an existing PENDING_PROVIDER operation again', async () => {
    const input = createInput();
    const paymentProvider = new RecordingPaymentProvider({
      status: 'unknown',
    });
    const service = createExecuteService(paymentProvider);

    const firstResult = await service.execute(input);
    paymentProvider.setResult({
      status: 'succeeded',
      providerReference: 'provider_reference_execute_pending_retry',
    });
    const secondResult = await service.execute(input);

    expect(firstResult).toMatchObject({
      kind: 'pending_provider',
      operation: { status: CashInStatus.PENDING_PROVIDER },
    });
    expect(secondResult).toMatchObject({
      kind: 'pending_provider',
      operation: { status: CashInStatus.PENDING_PROVIDER },
    });
    expect(paymentProvider.callCount).toBe(1);
    await expectLedgerCount(firstResult.operation.id, 0);
    await expectWalletCount(input.userId, input.currency, 0);
  });

  it('should call the provider once when the same idempotency key is executed concurrently', async () => {
    const input = createInput();
    const paymentProvider = new RecordingPaymentProvider(
      {
        status: 'succeeded',
        providerReference: 'provider_reference_execute_concurrent',
      },
      20,
    );
    const service = createExecuteService(paymentProvider);

    const results = await Promise.all(
      Array.from({ length: 8 }, () => service.execute(input)),
    );

    const operationIds = new Set(results.map((result) => result.operation.id));
    const persistedOperation = await prisma.cashInOperation.findUniqueOrThrow({
      where: { idempotencyKey: input.idempotencyKey },
    });

    expect(operationIds.size).toBe(1);
    expect(paymentProvider.callCount).toBe(1);
    expect(persistedOperation.status).toBe(CashInStatus.COMPLETED);
    await expectLedgerCount(persistedOperation.id, 1);
    await expectWalletBalance(input.userId, input.currency, '100.00');
  });

  function createExecuteService(
    paymentProvider: PaymentProvider,
  ): ExecuteCashInService {
    return new ExecuteCashInService(
      createService,
      new ProcessCashInOperationService(
        repository,
        settlementService,
        paymentProvider,
      ),
      repository,
      prisma,
    );
  }

  function createInput(
    override: Partial<ExecuteCashInServiceInput> = {},
  ): ExecuteCashInServiceInput {
    const idempotencyKey = override.idempotencyKey ?? randomUUID();
    const userId = override.userId ?? `usr_execute_${randomUUID()}`;
    testIdempotencyKeys.push(idempotencyKey);
    testUserIds.push(userId);

    return {
      idempotencyKey,
      userId,
      amount: 100,
      currency: 'PEN',
      paymentMethod: 'card_execute_test',
      ...override,
    };
  }

  async function expectLedgerCount(
    operationId: string,
    count: number,
  ): Promise<void> {
    await expect(
      prisma.ledgerEntry.count({
        where: { operationId },
      }),
    ).resolves.toBe(count);
  }

  async function expectWalletCount(
    userId: string,
    currency: string,
    count: number,
  ): Promise<void> {
    await expect(
      prisma.wallet.count({
        where: { userId, currency },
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
  private calls = 0;

  constructor(
    private result: PaymentProviderChargeResult,
    private readonly delayMs = 0,
  ) {
    super();
  }

  get callCount(): number {
    return this.calls;
  }

  setResult(result: PaymentProviderChargeResult): void {
    this.result = result;
  }

  async charge(
    request: PaymentProviderChargeRequest,
  ): Promise<PaymentProviderChargeResult> {
    this.calls += 1;
    void request;

    if (this.delayMs > 0) {
      await delay(this.delayMs);
    }

    return this.result;
  }

  getPaymentStatus(operationId: string): Promise<PaymentProviderStatusResult> {
    void operationId;

    return Promise.resolve({ status: 'unknown' });
  }
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}
