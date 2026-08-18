import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { Prisma } from '../src/generated/prisma/client';
import { CashInStatus } from '../src/generated/prisma/enums';
import { CashInOperationRepository } from '../src/cash-in/persistence/cash-in-operation.repository';
import { CashInSettlementService } from '../src/cash-in/services/cash-in-settlement.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { PaymentWebhookType } from '../src/webhooks/dto/payment-webhook.dto';
import { WebhookEventRepository } from '../src/webhooks/persistence/webhook-event.repository';
import {
  ProcessPaymentWebhookInput,
  ProcessPaymentWebhookService,
} from '../src/webhooks/services/process-payment-webhook.service';

describe('ProcessPaymentWebhookService', () => {
  const testIdempotencyKeys: string[] = [];
  const testOperationIds: string[] = [];
  const testProviderEventIds: string[] = [];
  const testUserIds: string[] = [];
  let prisma: PrismaService;
  let service: ProcessPaymentWebhookService;
  let settlementService: CashInSettlementService;

  beforeAll(async () => {
    prisma = new PrismaService();
    await prisma.$connect();
    settlementService = new CashInSettlementService(prisma);
    service = new ProcessPaymentWebhookService(
      new WebhookEventRepository(prisma),
      settlementService,
      new CashInOperationRepository(prisma),
    );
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
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('should complete a PROCESSING operation when payment.completed is received', async () => {
    const operation = await createCashInOperation({
      status: CashInStatus.PROCESSING,
    });

    const result = await service.execute(
      createWebhookInput(operation.id, 'payment.completed'),
    );

    expect(result).toMatchObject({
      kind: 'completed',
      operation: { status: CashInStatus.COMPLETED },
    });
    await expectOperationStatus(operation.id, CashInStatus.COMPLETED);
    await expectLedgerCount(operation.id, 1);
    await expectWalletBalance(operation.userId, operation.currency, '100.00');
  });

  it('should complete a PENDING_PROVIDER operation when payment.completed is received', async () => {
    const operation = await createCashInOperation({
      status: CashInStatus.PENDING_PROVIDER,
    });

    const result = await service.execute(
      createWebhookInput(operation.id, 'payment.completed'),
    );

    expect(result).toMatchObject({
      kind: 'completed',
      operation: { status: CashInStatus.COMPLETED },
    });
    await expectOperationStatus(operation.id, CashInStatus.COMPLETED);
    await expectLedgerCount(operation.id, 1);
    await expectWalletBalance(operation.userId, operation.currency, '100.00');
  });

  it('should fail a PROCESSING operation when payment.failed is received', async () => {
    const operation = await createCashInOperation({
      status: CashInStatus.PROCESSING,
    });

    const result = await service.execute(
      createWebhookInput(operation.id, 'payment.failed'),
    );

    expect(result).toMatchObject({
      kind: 'failed',
      operation: { status: CashInStatus.FAILED },
    });
    await expectOperationStatus(operation.id, CashInStatus.FAILED);
    await expectLedgerCount(operation.id, 0);
  });

  it('should fail a PENDING_PROVIDER operation when payment.failed is received', async () => {
    const operation = await createCashInOperation({
      status: CashInStatus.PENDING_PROVIDER,
    });

    const result = await service.execute(
      createWebhookInput(operation.id, 'payment.failed'),
    );

    expect(result).toMatchObject({
      kind: 'failed',
      operation: { status: CashInStatus.FAILED },
    });
    await expectOperationStatus(operation.id, CashInStatus.FAILED);
    await expectLedgerCount(operation.id, 0);
  });

  it('should not process a duplicate webhook twice', async () => {
    const operation = await createCashInOperation({
      amount: '80.00',
      status: CashInStatus.PROCESSING,
    });
    const input = createWebhookInput(operation.id, 'payment.completed');

    const firstResult = await service.execute(input);
    const secondResult = await service.execute(input);

    expect(firstResult.kind).toBe('completed');
    expect(secondResult.kind).toBe('duplicate');
    await expectLedgerCount(operation.id, 1);
    await expectWalletBalance(operation.userId, operation.currency, '80.00');
    await expect(
      prisma.webhookEvent.count({
        where: { providerEventId: input.eventId },
      }),
    ).resolves.toBe(1);
  });

  it('should process concurrent duplicate webhooks once', async () => {
    const operation = await createCashInOperation({
      amount: '95.00',
      status: CashInStatus.PROCESSING,
    });
    const input = createWebhookInput(operation.id, 'payment.completed');

    const results = await Promise.all(
      Array.from({ length: 8 }, () => service.execute(input)),
    );

    expect(
      results.filter((result) => result.kind === 'completed'),
    ).toHaveLength(1);
    expect(
      results.filter((result) => result.kind === 'duplicate'),
    ).toHaveLength(7);
    await expectOperationStatus(operation.id, CashInStatus.COMPLETED);
    await expectLedgerCount(operation.id, 1);
    await expectWalletBalance(operation.userId, operation.currency, '95.00');
    await expect(
      prisma.webhookEvent.count({
        where: { providerEventId: input.eventId },
      }),
    ).resolves.toBe(1);
  });

  it('should not degrade COMPLETED to FAILED', async () => {
    const operation = await createCashInOperation({
      amount: '70.00',
      status: CashInStatus.PROCESSING,
    });
    await settlementService.settleSucceededOperation({
      operationId: operation.id,
      providerReference: 'provider_reference_initial_completion',
    });

    const result = await service.execute(
      createWebhookInput(operation.id, 'payment.failed'),
    );

    expect(result.kind).toBe('ignored');
    await expectOperationStatus(operation.id, CashInStatus.COMPLETED);
    await expectLedgerCount(operation.id, 1);
    await expectWalletBalance(operation.userId, operation.currency, '70.00');
  });

  it('should not move FAILED to COMPLETED', async () => {
    const operation = await createCashInOperation({
      status: CashInStatus.FAILED,
    });

    const result = await service.execute(
      createWebhookInput(operation.id, 'payment.completed'),
    );

    expect(result.kind).toBe('ignored');
    await expectOperationStatus(operation.id, CashInStatus.FAILED);
    await expectLedgerCount(operation.id, 0);
    await expectWalletCount(operation.userId, operation.currency, 0);
  });

  it('should credit the wallet once when webhook completed and original settlement run concurrently', async () => {
    const operation = await createCashInOperation({
      amount: '120.00',
      status: CashInStatus.PROCESSING,
    });
    const input = createWebhookInput(operation.id, 'payment.completed');

    const [webhookResult, settlementResult] = await Promise.all([
      service.execute(input),
      settlementService.settleSucceededOperation({
        operationId: operation.id,
        providerReference: 'provider_reference_original_flow',
      }),
    ]);

    expect(webhookResult.kind).toBe('completed');
    expect(['settled', 'already_settled']).toContain(settlementResult.kind);
    await expectOperationStatus(operation.id, CashInStatus.COMPLETED);
    await expectLedgerCount(operation.id, 1);
    await expectWalletBalance(operation.userId, operation.currency, '120.00');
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
    const userId = `usr_payment_webhook_${randomUUID()}`;
    testIdempotencyKeys.push(idempotencyKey);
    testUserIds.push(userId);

    const operation = await prisma.cashInOperation.create({
      data: {
        idempotencyKey,
        requestHash: randomUUID().replaceAll('-', ''),
        userId,
        amount: override.amount ?? '100.00',
        currency: 'PEN',
        paymentMethod: 'card_payment_webhook_test',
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

  function createWebhookInput(
    operationId: string,
    type: PaymentWebhookType,
  ): ProcessPaymentWebhookInput {
    const eventId = `evt_${randomUUID()}`;
    const providerReference = `payment_${randomUUID()}`;
    testProviderEventIds.push(eventId);

    const payload = {
      event_id: eventId,
      operation_id: operationId,
      type,
      provider_reference: providerReference,
    } satisfies Prisma.InputJsonObject;

    return {
      eventId,
      operationId,
      type,
      providerReference,
      payload,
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
});
