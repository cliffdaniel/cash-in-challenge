import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { CashInOperation } from '../src/generated/prisma/client';
import { CashInStatus } from '../src/generated/prisma/enums';
import { CashInOperationRepository } from '../src/cash-in/persistence/cash-in-operation.repository';
import { CashInSettlementService } from '../src/cash-in/services/cash-in-settlement.service';
import { PrismaService } from '../src/prisma/prisma.service';

describe('CashInSettlementService', () => {
  const testOperationIds: string[] = [];
  const testIdempotencyKeys: string[] = [];
  const testUserIds: string[] = [];
  let prisma: PrismaService;
  let repository: CashInOperationRepository;
  let service: CashInSettlementService;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    repository = new CashInOperationRepository(prisma);
    service = new CashInSettlementService(prisma);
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

  it('should create the wallet when it does not exist', async () => {
    const operation = await createProcessingOperation();

    const settlementResult = await service.settleSucceededOperation({
      operationId: operation.id,
      providerReference: 'provider_reference_wallet_created',
    });

    expect(settlementResult.kind).toBe('settled');
    await expect(
      prisma.wallet.count({
        where: {
          userId: operation.userId,
          currency: operation.currency,
        },
      }),
    ).resolves.toBe(1);
  });

  it('should create exactly one ledger entry', async () => {
    const operation = await createProcessingOperation();

    await service.settleSucceededOperation({
      operationId: operation.id,
      providerReference: 'provider_reference_ledger_created',
    });

    await expect(
      prisma.ledgerEntry.count({
        where: { operationId: operation.id },
      }),
    ).resolves.toBe(1);
  });

  it('should increment the wallet balance by the operation amount', async () => {
    const operation = await createProcessingOperation({ amount: '125.50' });

    await service.settleSucceededOperation({
      operationId: operation.id,
      providerReference: 'provider_reference_balance_incremented',
    });

    const wallet = await prisma.wallet.findUniqueOrThrow({
      where: {
        userId_currency: {
          userId: operation.userId,
          currency: operation.currency,
        },
      },
    });
    expect(wallet.balance.toFixed(2)).toBe('125.50');
  });

  it('should leave the operation as COMPLETED', async () => {
    const operation = await createProcessingOperation();

    await service.settleSucceededOperation({
      operationId: operation.id,
      providerReference: 'provider_reference_completed',
    });

    await expect(
      prisma.cashInOperation.findUniqueOrThrow({
        where: { id: operation.id },
      }),
    ).resolves.toMatchObject({ status: CashInStatus.COMPLETED });
  });

  it('should save providerReference', async () => {
    const operation = await createProcessingOperation();

    await service.settleSucceededOperation({
      operationId: operation.id,
      providerReference: 'provider_reference_saved_by_settlement',
    });

    await expect(
      prisma.cashInOperation.findUniqueOrThrow({
        where: { id: operation.id },
      }),
    ).resolves.toMatchObject({
      providerReference: 'provider_reference_saved_by_settlement',
    });
  });

  it('should not duplicate ledger or balance when settlement is executed twice', async () => {
    const operation = await createProcessingOperation({ amount: '80.00' });

    const firstResult = await service.settleSucceededOperation({
      operationId: operation.id,
      providerReference: 'provider_reference_first_settlement',
    });
    const secondResult = await service.settleSucceededOperation({
      operationId: operation.id,
      providerReference: 'provider_reference_second_settlement',
    });

    expect(firstResult.kind).toBe('settled');
    expect(secondResult.kind).toBe('already_settled');
    await expect(
      prisma.ledgerEntry.count({ where: { operationId: operation.id } }),
    ).resolves.toBe(1);

    const wallet = await prisma.wallet.findUniqueOrThrow({
      where: {
        userId_currency: {
          userId: operation.userId,
          currency: operation.currency,
        },
      },
    });
    expect(wallet.balance.toFixed(2)).toBe('80.00');
  });

  it('should credit the money once when settlements run concurrently for the same operation', async () => {
    const operation = await createProcessingOperation({ amount: '90.00' });

    const results = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        service.settleSucceededOperation({
          operationId: operation.id,
          providerReference: `provider_reference_concurrent_${index}`,
        }),
      ),
    );

    expect(results.filter((result) => result.kind === 'settled')).toHaveLength(
      1,
    );
    await expect(
      prisma.ledgerEntry.count({ where: { operationId: operation.id } }),
    ).resolves.toBe(1);

    const wallet = await prisma.wallet.findUniqueOrThrow({
      where: {
        userId_currency: {
          userId: operation.userId,
          currency: operation.currency,
        },
      },
    });
    expect(wallet.balance.toFixed(2)).toBe('90.00');
  });

  it('should sum distinct concurrent cash-ins on the same wallet without lost updates', async () => {
    const userId = createTestUserId();
    const firstOperation = await createProcessingOperation({
      userId,
      amount: '100.00',
    });
    const secondOperation = await createProcessingOperation({
      userId,
      amount: '250.50',
    });

    await Promise.all([
      service.settleSucceededOperation({
        operationId: firstOperation.id,
        providerReference: 'provider_reference_first_wallet_sum',
      }),
      service.settleSucceededOperation({
        operationId: secondOperation.id,
        providerReference: 'provider_reference_second_wallet_sum',
      }),
    ]);

    const wallet = await prisma.wallet.findUniqueOrThrow({
      where: {
        userId_currency: {
          userId,
          currency: 'PEN',
        },
      },
    });
    expect(wallet.balance.toFixed(2)).toBe('350.50');
    await expect(
      prisma.ledgerEntry.count({
        where: { walletId: wallet.id },
      }),
    ).resolves.toBe(2);
  });

  it('should roll back wallet and operation changes when settlement fails', async () => {
    const operation = await createProcessingOperation({ amount: '100.00' });
    const wallet = await prisma.wallet.create({
      data: {
        userId: operation.userId,
        currency: operation.currency,
        balance: '25.00',
      },
    });
    await prisma.ledgerEntry.create({
      data: {
        operationId: operation.id,
        walletId: wallet.id,
        amount: operation.amount,
      },
    });

    await expect(
      service.settleSucceededOperation({
        operationId: operation.id,
        providerReference: 'provider_reference_should_rollback',
      }),
    ).rejects.toThrow();

    const unchangedWallet = await prisma.wallet.findUniqueOrThrow({
      where: { id: wallet.id },
    });
    const unchangedOperation = await prisma.cashInOperation.findUniqueOrThrow({
      where: { id: operation.id },
    });

    expect(unchangedWallet.balance.toFixed(2)).toBe('25.00');
    expect(unchangedOperation.status).toBe(CashInStatus.PROCESSING);
    expect(unchangedOperation.providerReference).toBeNull();
    await expect(
      prisma.ledgerEntry.count({ where: { operationId: operation.id } }),
    ).resolves.toBe(1);
  });

  async function createProcessingOperation(
    override: Partial<{
      readonly userId: string;
      readonly amount: string;
      readonly currency: string;
      readonly paymentMethod: string;
    }> = {},
  ): Promise<CashInOperation> {
    const idempotencyKey = randomUUID();
    const userId = override.userId ?? createTestUserId();
    testIdempotencyKeys.push(idempotencyKey);

    const createResult = await repository.createOrFindByIdempotencyKey({
      idempotencyKey,
      requestHash: randomUUID().replaceAll('-', ''),
      userId,
      amount: override.amount ?? '100.00',
      currency: override.currency ?? 'PEN',
      paymentMethod: override.paymentMethod ?? 'card_settlement_test',
    });
    testOperationIds.push(createResult.operation.id);

    const claimResult = await repository.claimCreatedOperation(
      createResult.operation.id,
    );

    if (claimResult.kind !== 'claimed') {
      throw new Error('Expected test operation to be claimed.');
    }

    return claimResult.operation;
  }

  function createTestUserId(): string {
    const userId = `usr_settlement_${randomUUID()}`;
    testUserIds.push(userId);

    return userId;
  }
});
