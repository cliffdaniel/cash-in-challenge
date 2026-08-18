import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { CashInStatus } from '../src/generated/prisma/enums';
import { PrismaService } from '../src/prisma/prisma.service';

type PaymentWebhookPayload = {
  readonly event_id?: unknown;
  readonly operation_id?: unknown;
  readonly type?: unknown;
  readonly provider_reference?: unknown;
  readonly unexpected_field?: unknown;
};

describe('PaymentWebhookController (e2e)', () => {
  const testIdempotencyKeys: string[] = [];
  const testOperationIds: string[] = [];
  const testProviderEventIds: string[] = [];
  const testUserIds: string[] = [];
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterEach(async () => {
    await prisma.webhookEvent.deleteMany({
      where: {
        providerEventId: {
          in: testProviderEventIds,
        },
      },
    });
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
    testProviderEventIds.length = 0;
    testUserIds.length = 0;
    await app.close();
  });

  it('should respond 200 for a valid payment.completed webhook', async () => {
    const operation = await createCashInOperation();

    const response = await request(app.getHttpServer())
      .post('/webhooks/payment')
      .send(createWebhookPayload(operation.id, 'payment.completed'))
      .expect(200);

    expect(response.body).toStrictEqual({ received: true });
    await expectOperationStatus(operation.id, CashInStatus.COMPLETED);
  });

  it('should respond 200 for a valid payment.failed webhook', async () => {
    const operation = await createCashInOperation();

    const response = await request(app.getHttpServer())
      .post('/webhooks/payment')
      .send(createWebhookPayload(operation.id, 'payment.failed'))
      .expect(200);

    expect(response.body).toStrictEqual({ received: true });
    await expectOperationStatus(operation.id, CashInStatus.FAILED);
  });

  it('should respond 200 for duplicate webhooks and apply the financial effect once', async () => {
    const operation = await createCashInOperation({ amount: '60.00' });
    const payload = createWebhookPayload(operation.id, 'payment.completed');

    const firstResponse = await request(app.getHttpServer())
      .post('/webhooks/payment')
      .send(payload)
      .expect(200);
    const secondResponse = await request(app.getHttpServer())
      .post('/webhooks/payment')
      .send(payload)
      .expect(200);

    expect(firstResponse.body).toStrictEqual({ received: true });
    expect(secondResponse.body).toStrictEqual({ received: true });
    await expectLedgerCount(operation.id, 1);
    await expectWalletBalance(operation.userId, operation.currency, '60.00');
    await expect(
      prisma.webhookEvent.count({
        where: { providerEventId: payload.event_id as string },
      }),
    ).resolves.toBe(1);
  });

  it('should reject an invalid operation_id', async () => {
    await request(app.getHttpServer())
      .post('/webhooks/payment')
      .send({
        event_id: 'evt_invalid_operation',
        operation_id: 'not-a-uuid',
        type: 'payment.completed',
        provider_reference: 'payment_invalid_operation',
      })
      .expect(400);
  });

  it('should reject an invalid type', async () => {
    const operation = await createCashInOperation();

    await request(app.getHttpServer())
      .post('/webhooks/payment')
      .send(createWebhookPayload(operation.id, 'payment.processing'))
      .expect(400);
  });

  it('should reject additional fields', async () => {
    const operation = await createCashInOperation();

    await request(app.getHttpServer())
      .post('/webhooks/payment')
      .send({
        ...createWebhookPayload(operation.id, 'payment.completed'),
        unexpected_field: 'not_allowed',
      })
      .expect(400);
  });

  async function createCashInOperation(
    override: Partial<{
      readonly amount: string;
      readonly status: CashInStatus;
    }> = {},
  ): Promise<{
    readonly id: string;
    readonly userId: string;
    readonly currency: string;
  }> {
    const idempotencyKey = randomUUID();
    const userId = `usr_payment_webhook_e2e_${randomUUID()}`;
    testIdempotencyKeys.push(idempotencyKey);
    testUserIds.push(userId);

    const operation = await prisma.cashInOperation.create({
      data: {
        idempotencyKey,
        requestHash: randomUUID().replaceAll('-', ''),
        userId,
        amount: override.amount ?? '100.00',
        currency: 'PEN',
        paymentMethod: 'card_payment_webhook_e2e',
        status: override.status ?? CashInStatus.PROCESSING,
      },
    });
    testOperationIds.push(operation.id);

    return {
      id: operation.id,
      userId: operation.userId,
      currency: operation.currency,
    };
  }

  function createWebhookPayload(
    operationId: string,
    type: unknown,
  ): PaymentWebhookPayload {
    const eventId = `evt_${randomUUID()}`;
    testProviderEventIds.push(eventId);

    return {
      event_id: eventId,
      operation_id: operationId,
      type,
      provider_reference: `payment_${randomUUID()}`,
    };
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
