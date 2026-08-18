import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import {
  PaymentProvider,
  PaymentProviderChargeRequest,
  PaymentProviderChargeResult,
  PaymentProviderStatusResult,
} from '../src/payment-provider/payment-provider';
import { PrismaService } from '../src/prisma/prisma.service';

type CashInRequestPayload = {
  readonly user_id?: unknown;
  readonly amount?: unknown;
  readonly currency?: unknown;
  readonly payment_method?: unknown;
};

const validPayload: CashInRequestPayload = {
  user_id: 'usr_e2e_test',
  amount: 100,
  currency: 'PEN',
  payment_method: 'card_e2e_test',
};

describe('CashInController (e2e)', () => {
  const testIdempotencyKeys: string[] = [];
  const testUserIds: string[] = [];
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let paymentProvider: RecordingPaymentProvider;

  beforeEach(async () => {
    paymentProvider = new RecordingPaymentProvider({
      status: 'succeeded',
      providerReference: 'provider_reference_e2e',
    });

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PaymentProvider)
      .useValue(paymentProvider)
      .compile();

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
    await app.close();
  });

  it('should respond 200 for a valid request', async () => {
    const payload = createPayload();

    await request(app.getHttpServer())
      .post('/cash-in')
      .set('Idempotency-Key', createIdempotencyKey())
      .send(payload)
      .expect(200);
  });

  it('should respond with the expected external response keys', async () => {
    const payload = createPayload();

    const response = await request(app.getHttpServer())
      .post('/cash-in')
      .set('Idempotency-Key', createIdempotencyKey())
      .send(payload)
      .expect(200);

    const responseBody: unknown = response.body;

    if (!isRecord(responseBody)) {
      throw new Error('Expected cash-in response body to be an object.');
    }

    expect(typeof responseBody.operation_id).toBe('string');
    expect(responseBody.status).toBe('completed');
    expect(responseBody.amount).toBe(100);
    expect(responseBody.new_balance).toBe(100);
    expect(Object.keys(responseBody).sort()).toStrictEqual([
      'amount',
      'new_balance',
      'operation_id',
      'status',
    ]);
  });

  it('should reject a missing Idempotency-Key header', async () => {
    await request(app.getHttpServer())
      .post('/cash-in')
      .send(createPayload())
      .expect(400);
  });

  it('should reject an invalid Idempotency-Key header', async () => {
    await request(app.getHttpServer())
      .post('/cash-in')
      .set('Idempotency-Key', 'not-a-uuid')
      .send(createPayload())
      .expect(400);
  });

  it('should reject an invalid body', async () => {
    const payload = createPayload({ amount: 0 });

    await request(app.getHttpServer())
      .post('/cash-in')
      .set('Idempotency-Key', createIdempotencyKey())
      .send(payload)
      .expect(400);
  });

  it('should return 409 when the same idempotency key is reused with a different payload', async () => {
    const idempotencyKey = createIdempotencyKey();
    const payload = createPayload();

    await request(app.getHttpServer())
      .post('/cash-in')
      .set('Idempotency-Key', idempotencyKey)
      .send(payload)
      .expect(200);

    await request(app.getHttpServer())
      .post('/cash-in')
      .set('Idempotency-Key', idempotencyKey)
      .send({ ...payload, amount: 500 })
      .expect(409);
  });

  it('should not charge twice when the same idempotency key and payload are retried', async () => {
    const idempotencyKey = createIdempotencyKey();
    const payload = createPayload({ amount: 75 });

    await request(app.getHttpServer())
      .post('/cash-in')
      .set('Idempotency-Key', idempotencyKey)
      .send(payload)
      .expect(200);

    await request(app.getHttpServer())
      .post('/cash-in')
      .set('Idempotency-Key', idempotencyKey)
      .send(payload)
      .expect(200);

    expect(paymentProvider.callCount).toBe(1);
  });

  function createIdempotencyKey(): string {
    const idempotencyKey = randomUUID();
    testIdempotencyKeys.push(idempotencyKey);

    return idempotencyKey;
  }

  function createPayload(
    override: Partial<CashInRequestPayload> = {},
  ): CashInRequestPayload {
    const userId =
      typeof override.user_id === 'string'
        ? override.user_id
        : `usr_e2e_${randomUUID()}`;
    testUserIds.push(userId);

    return {
      ...validPayload,
      user_id: userId,
      ...override,
    };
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
