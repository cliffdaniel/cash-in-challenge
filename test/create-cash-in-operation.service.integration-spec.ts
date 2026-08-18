import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { CashInOperationRepository } from '../src/cash-in/persistence/cash-in-operation.repository';
import {
  CreateCashInOperationService,
  CreateCashInOperationServiceInput,
} from '../src/cash-in/services/create-cash-in-operation.service';
import { PrismaService } from '../src/prisma/prisma.service';

describe('CreateCashInOperationService', () => {
  const testIdempotencyKeys: string[] = [];
  let prisma: PrismaService;
  let service: CreateCashInOperationService;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    service = new CreateCashInOperationService(
      new CashInOperationRepository(prisma),
    );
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

  it('should return created when the idempotency key is new', async () => {
    const input = createServiceInput();

    const result = await service.execute(input);

    expect(result.kind).toBe('created');
    expect(result.operation.idempotencyKey).toBe(input.idempotencyKey);
  });

  it('should return existing when the same idempotency key and payload are reused', async () => {
    const input = createServiceInput();

    const firstResult = await service.execute(input);
    const secondResult = await service.execute(input);

    expect(firstResult.kind).toBe('created');
    expect(secondResult.kind).toBe('existing');
    expect(secondResult.operation.id).toBe(firstResult.operation.id);
  });

  it('should return conflict when the same idempotency key is reused with a different payload', async () => {
    const input = createServiceInput();

    const firstResult = await service.execute(input);
    const secondResult = await service.execute({
      ...input,
      amount: 500,
    });

    expect(firstResult.kind).toBe('created');
    expect(secondResult.kind).toBe('conflict');
    expect(secondResult.operation.id).toBe(firstResult.operation.id);
  });

  it('should return existing when equivalent amounts normalize to the same fingerprint', async () => {
    const input = createServiceInput({ amount: 100 });

    const firstResult = await service.execute(input);
    const secondResult = await service.execute({
      ...input,
      amount: 100.0,
    });

    expect(firstResult.kind).toBe('created');
    expect(secondResult.kind).toBe('existing');
    expect(secondResult.operation.id).toBe(firstResult.operation.id);
  });

  function createServiceInput(
    override: Partial<CreateCashInOperationServiceInput> = {},
  ): CreateCashInOperationServiceInput {
    const idempotencyKey = override.idempotencyKey ?? randomUUID();
    testIdempotencyKeys.push(idempotencyKey);

    return {
      idempotencyKey,
      userId: 'usr_service_test',
      amount: 100,
      currency: 'PEN',
      paymentMethod: 'card_service_test',
      ...override,
    };
  }
});
