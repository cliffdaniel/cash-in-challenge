import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../src/prisma/prisma.service';
import { CashInStatus } from '../src/generated/prisma/enums';
import type { CashInOperation } from '../src/generated/prisma/client';
import {
  CashInOperationRepository,
  CreateCashInOperationInput,
} from '../src/cash-in/persistence/cash-in-operation.repository';

describe('CashInOperationRepository', () => {
  const testIdempotencyKeys: string[] = [];
  let prisma: PrismaService;
  let repository: CashInOperationRepository;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    repository = new CashInOperationRepository(prisma);
  });

  afterEach(async () => {
    await prisma.cashInOperation.deleteMany({
      where: {
        idempotencyKey: {
          in: testIdempotencyKeys,
        },
      },
    });
    testIdempotencyKeys.length = 0;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('should create an operation on the first call', async () => {
    const input = createCashInOperationInput();

    const result = await repository.createOrFindByIdempotencyKey(input);

    expect(result.kind).toBe('created');
    expect(result.operation.idempotencyKey).toBe(input.idempotencyKey);
    expect(result.operation.requestHash).toBe(input.requestHash);
  });

  it('should return the existing operation when the same idempotency key is reused', async () => {
    const input = createCashInOperationInput();

    const firstResult = await repository.createOrFindByIdempotencyKey(input);
    const secondResult = await repository.createOrFindByIdempotencyKey(input);

    expect(firstResult.kind).toBe('created');
    expect(secondResult.kind).toBe('existing');
    expect(secondResult.operation.id).toBe(firstResult.operation.id);
  });

  it('should leave exactly one row when concurrent calls use the same idempotency key', async () => {
    const input = createCashInOperationInput();

    await Promise.all(
      Array.from({ length: 8 }, () =>
        repository.createOrFindByIdempotencyKey(input),
      ),
    );

    await expect(
      prisma.cashInOperation.count({
        where: { idempotencyKey: input.idempotencyKey },
      }),
    ).resolves.toBe(1);
  });

  it('should report created for exactly one concurrent call with the same idempotency key', async () => {
    const input = createCashInOperationInput();

    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        repository.createOrFindByIdempotencyKey(input),
      ),
    );

    expect(results.filter((result) => result.kind === 'created')).toHaveLength(
      1,
    );
    expect(new Set(results.map((result) => result.operation.id)).size).toBe(1);
  });

  it('should claim a CREATED operation', async () => {
    const createResult = await repository.createOrFindByIdempotencyKey(
      createCashInOperationInput(),
    );

    const claimResult = await repository.claimCreatedOperation(
      createResult.operation.id,
    );

    expect(claimResult.kind).toBe('claimed');
  });

  it('should leave the operation as PROCESSING after claim', async () => {
    const createResult = await repository.createOrFindByIdempotencyKey(
      createCashInOperationInput(),
    );

    const claimResult = await repository.claimCreatedOperation(
      createResult.operation.id,
    );

    expect(claimResult).toMatchObject({
      kind: 'claimed',
      operation: { status: CashInStatus.PROCESSING },
    });
    await expect(
      prisma.cashInOperation.findUniqueOrThrow({
        where: { id: createResult.operation.id },
      }),
    ).resolves.toMatchObject({ status: CashInStatus.PROCESSING });
  });

  it('should not claim the same operation twice', async () => {
    const createResult = await repository.createOrFindByIdempotencyKey(
      createCashInOperationInput(),
    );

    const firstClaimResult = await repository.claimCreatedOperation(
      createResult.operation.id,
    );
    const secondClaimResult = await repository.claimCreatedOperation(
      createResult.operation.id,
    );

    expect(firstClaimResult.kind).toBe('claimed');
    expect(secondClaimResult.kind).toBe('not_claimed');
  });

  it('should report claimed for exactly one concurrent claim attempt', async () => {
    const createResult = await repository.createOrFindByIdempotencyKey(
      createCashInOperationInput(),
    );

    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        repository.claimCreatedOperation(createResult.operation.id),
      ),
    );

    expect(results.filter((result) => result.kind === 'claimed')).toHaveLength(
      1,
    );
    await expect(
      prisma.cashInOperation.findUniqueOrThrow({
        where: { id: createResult.operation.id },
      }),
    ).resolves.toMatchObject({ status: CashInStatus.PROCESSING });
  });

  it('should transition PROCESSING to FAILED', async () => {
    const operation = await createProcessingOperation();

    const result = await repository.failProcessingOperation(operation.id);

    expect(result).toMatchObject({
      kind: 'applied',
      operation: { status: CashInStatus.FAILED },
    });
  });

  it('should transition PROCESSING to PENDING_PROVIDER', async () => {
    const operation = await createProcessingOperation();

    const result = await repository.markProcessingOperationPendingProvider(
      operation.id,
    );

    expect(result).toMatchObject({
      kind: 'applied',
      operation: { status: CashInStatus.PENDING_PROVIDER },
    });
  });

  it('should not overwrite an operation that is no longer PROCESSING', async () => {
    const operation = await createProcessingOperation();

    const failedResult = await repository.failProcessingOperation(operation.id);
    const pendingProviderResult =
      await repository.markProcessingOperationPendingProvider(operation.id);

    expect(failedResult.kind).toBe('applied');
    expect(pendingProviderResult.kind).toBe('not_applied');
    await expect(
      prisma.cashInOperation.findUniqueOrThrow({
        where: { id: operation.id },
      }),
    ).resolves.toMatchObject({
      status: CashInStatus.FAILED,
    });
  });

  it('should apply exactly one concurrent finalization attempt', async () => {
    const operation = await createProcessingOperation();

    const results = await Promise.all([
      repository.failProcessingOperation(operation.id),
      repository.markProcessingOperationPendingProvider(operation.id),
    ]);

    expect(results.filter((result) => result.kind === 'applied')).toHaveLength(
      1,
    );
    const finalOperation = await prisma.cashInOperation.findUniqueOrThrow({
      where: { id: operation.id },
    });
    expect([CashInStatus.FAILED, CashInStatus.PENDING_PROVIDER]).toContain(
      finalOperation.status,
    );
  });

  function createCashInOperationInput(): CreateCashInOperationInput {
    const idempotencyKey = randomUUID();
    testIdempotencyKeys.push(idempotencyKey);

    return {
      idempotencyKey,
      requestHash: randomUUID().replaceAll('-', ''),
      userId: 'usr_repository_test',
      amount: '100.00',
      currency: 'PEN',
      paymentMethod: 'card_repository_test',
    };
  }

  async function createProcessingOperation(): Promise<CashInOperation> {
    const createResult = await repository.createOrFindByIdempotencyKey(
      createCashInOperationInput(),
    );
    const claimResult = await repository.claimCreatedOperation(
      createResult.operation.id,
    );

    if (claimResult.kind !== 'claimed') {
      throw new Error('Expected test operation to be claimed.');
    }

    return claimResult.operation;
  }
});
