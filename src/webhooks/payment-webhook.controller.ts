import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client';
import { PaymentWebhookDto } from './dto/payment-webhook.dto';
import { ProcessPaymentWebhookService } from './services/process-payment-webhook.service';

type PaymentWebhookResponse = {
  readonly received: true;
};

@Controller('webhooks/payment')
export class PaymentWebhookController {
  constructor(
    private readonly processPaymentWebhookService: ProcessPaymentWebhookService,
  ) {}

  @Post()
  @HttpCode(200)
  async receive(
    @Body() webhook: PaymentWebhookDto,
  ): Promise<PaymentWebhookResponse> {
    await this.processPaymentWebhookService.execute({
      eventId: webhook.eventId,
      operationId: webhook.operationId,
      type: webhook.type,
      providerReference: webhook.providerReference,
      payload: createPaymentWebhookPayload(webhook),
    });

    return { received: true };
  }
}

function createPaymentWebhookPayload(
  webhook: PaymentWebhookDto,
): Prisma.InputJsonObject {
  const basePayload: Prisma.InputJsonObject = {
    event_id: webhook.eventId,
    operation_id: webhook.operationId,
    type: webhook.type,
  };

  if (webhook.providerReference !== undefined) {
    return {
      ...basePayload,
      provider_reference: webhook.providerReference,
    };
  }

  return basePayload;
}
