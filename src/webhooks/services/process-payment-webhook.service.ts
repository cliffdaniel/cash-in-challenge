import { Injectable } from '@nestjs/common';
import { CashInOperation, Prisma } from '../../generated/prisma/client';
import { CashInOperationRepository } from '../../cash-in/persistence/cash-in-operation.repository';
import { CashInSettlementService } from '../../cash-in/services/cash-in-settlement.service';
import { PaymentWebhookType } from '../dto/payment-webhook.dto';
import { WebhookEventRepository } from '../persistence/webhook-event.repository';

export type ProcessPaymentWebhookInput = {
  readonly eventId: string;
  readonly operationId: string;
  readonly type: PaymentWebhookType;
  readonly providerReference?: string;
  readonly payload: Prisma.InputJsonValue;
};

export type ProcessPaymentWebhookResult =
  | {
      readonly kind: 'duplicate';
    }
  | {
      readonly kind: 'completed';
      readonly operation: CashInOperation;
    }
  | {
      readonly kind: 'failed';
      readonly operation: CashInOperation;
    }
  | {
      readonly kind: 'ignored';
    };

@Injectable()
export class ProcessPaymentWebhookService {
  constructor(
    private readonly webhookEventRepository: WebhookEventRepository,
    private readonly cashInSettlementService: CashInSettlementService,
    private readonly cashInOperationRepository: CashInOperationRepository,
  ) {}

  async execute(
    input: ProcessPaymentWebhookInput,
  ): Promise<ProcessPaymentWebhookResult> {
    const registerResult = await this.webhookEventRepository.register({
      providerEventId: input.eventId,
      operationId: input.operationId,
      eventType: input.type,
      providerReference: input.providerReference,
      payload: input.payload,
    });

    if (registerResult.kind === 'duplicate') {
      return { kind: 'duplicate' };
    }

    if (input.type === 'payment.completed') {
      const settlementResult =
        await this.cashInSettlementService.settleSucceededOperation({
          operationId: input.operationId,
          providerReference: input.providerReference,
        });

      if (settlementResult.kind === 'not_settled') {
        return { kind: 'ignored' };
      }

      return { kind: 'completed', operation: settlementResult.operation };
    }

    const failResult =
      await this.cashInOperationRepository.failProcessingOrPendingProviderOperation(
        input.operationId,
      );

    if (failResult.kind === 'not_applied') {
      return { kind: 'ignored' };
    }

    return { kind: 'failed', operation: failResult.operation };
  }
}
