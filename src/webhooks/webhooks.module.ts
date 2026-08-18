import { Module } from '@nestjs/common';
import { CashInOperationRepository } from '../cash-in/persistence/cash-in-operation.repository';
import { CashInSettlementService } from '../cash-in/services/cash-in-settlement.service';
import { PrismaModule } from '../prisma/prisma.module';
import { PaymentWebhookController } from './payment-webhook.controller';
import { WebhookEventRepository } from './persistence/webhook-event.repository';
import { ProcessPaymentWebhookService } from './services/process-payment-webhook.service';

@Module({
  imports: [PrismaModule],
  controllers: [PaymentWebhookController],
  providers: [
    ProcessPaymentWebhookService,
    WebhookEventRepository,
    CashInSettlementService,
    CashInOperationRepository,
  ],
})
export class WebhooksModule {}
