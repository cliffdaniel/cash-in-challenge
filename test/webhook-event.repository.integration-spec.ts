import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { Prisma } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  RegisterWebhookEventInput,
  WebhookEventRepository,
} from '../src/webhooks/persistence/webhook-event.repository';

describe('WebhookEventRepository', () => {
  const testIdempotencyKeys: string[] = [];
  const testProviderEventIds: string[] = [];
  let prisma: PrismaService;
  let repository: WebhookEventRepository;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    repository = new WebhookEventRepository(prisma);
  });

  afterEach(async () => {
    await prisma.webhookEvent.deleteMany({
      where: {
        providerEventId: {
          in: testProviderEventIds,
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
    testProviderEventIds.length = 0;
    testIdempotencyKeys.length = 0;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('should store the first webhook event', async () => {
    const operationId = await createCashInOperation();
    const input = createWebhookEventInput(operationId);

    const result = await repository.register(input);

    expect(result).toMatchObject({
      kind: 'created',
      webhookEvent: {
        providerEventId: input.providerEventId,
        operationId,
        eventType: 'payment.completed',
        providerReference: 'payment_repository_test',
        payload: input.payload,
      },
    });
  });

  it('should leave one row when the same providerEventId is registered twice', async () => {
    const operationId = await createCashInOperation();
    const input = createWebhookEventInput(operationId);

    const firstResult = await repository.register(input);
    const secondResult = await repository.register(input);

    expect(firstResult.kind).toBe('created');
    expect(secondResult.kind).toBe('duplicate');
    await expect(
      prisma.webhookEvent.count({
        where: { providerEventId: input.providerEventId },
      }),
    ).resolves.toBe(1);
  });

  it('should leave one row when concurrent inserts use the same providerEventId', async () => {
    const operationId = await createCashInOperation();
    const input = createWebhookEventInput(operationId);

    await Promise.all(
      Array.from({ length: 8 }, () => repository.register(input)),
    );

    await expect(
      prisma.webhookEvent.count({
        where: { providerEventId: input.providerEventId },
      }),
    ).resolves.toBe(1);
  });

  it('should report created for exactly one concurrent insert with the same providerEventId', async () => {
    const operationId = await createCashInOperation();
    const input = createWebhookEventInput(operationId);

    const results = await Promise.all(
      Array.from({ length: 8 }, () => repository.register(input)),
    );

    expect(results.filter((result) => result.kind === 'created')).toHaveLength(
      1,
    );
    expect(
      results.filter((result) => result.kind === 'duplicate'),
    ).toHaveLength(7);
  });

  async function createCashInOperation(): Promise<string> {
    const idempotencyKey = randomUUID();
    testIdempotencyKeys.push(idempotencyKey);

    const operation = await prisma.cashInOperation.create({
      data: {
        idempotencyKey,
        requestHash: randomUUID().replaceAll('-', ''),
        userId: 'usr_webhook_repository_test',
        amount: '100.00',
        currency: 'PEN',
        paymentMethod: 'card_webhook_repository_test',
      },
    });

    return operation.id;
  }

  function createWebhookEventInput(
    operationId: string,
  ): RegisterWebhookEventInput {
    const providerEventId = `evt_${randomUUID()}`;
    testProviderEventIds.push(providerEventId);

    const payload = {
      event_id: providerEventId,
      operation_id: operationId,
      type: 'payment.completed',
      provider_reference: 'payment_repository_test',
    } satisfies Prisma.InputJsonObject;

    return {
      providerEventId,
      operationId,
      eventType: 'payment.completed',
      providerReference: 'payment_repository_test',
      payload,
    };
  }
});
