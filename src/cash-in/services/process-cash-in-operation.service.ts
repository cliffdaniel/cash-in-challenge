import { Injectable } from '@nestjs/common';
import { CashInOperation } from '../../generated/prisma/client';
import { CashInOperationRepository } from '../persistence/cash-in-operation.repository';
import { PaymentProvider } from '../../payment-provider/payment-provider';
import { CashInSettlementService } from './cash-in-settlement.service';

export type ProcessCashInOperationResult =
  | {
      readonly kind: 'not_claimed';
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
      readonly kind: 'pending_provider';
      readonly operation: CashInOperation;
    };

@Injectable()
export class ProcessCashInOperationService {
  constructor(
    private readonly cashInOperationRepository: CashInOperationRepository,
    private readonly cashInSettlementService: CashInSettlementService,
    private readonly paymentProvider: PaymentProvider,
  ) {}

  async execute(operationId: string): Promise<ProcessCashInOperationResult> {
    const claimResult =
      await this.cashInOperationRepository.claimCreatedOperation(operationId);

    if (claimResult.kind === 'not_claimed') {
      return { kind: 'not_claimed' };
    }

    const operation = claimResult.operation;
    const providerResult = await this.paymentProvider.charge({
      operationId: operation.id,
      userId: operation.userId,
      amount: operation.amount.toFixed(2),
      currency: operation.currency,
      paymentMethod: operation.paymentMethod,
    });

    if (providerResult.status === 'succeeded') {
      if (!providerResult.providerReference) {
        throw new Error(
          'providerReference is required for succeeded payment provider results.',
        );
      }

      const settlementResult =
        await this.cashInSettlementService.settleSucceededOperation({
          operationId: operation.id,
          providerReference: providerResult.providerReference,
        });

      if (settlementResult.kind === 'not_settled') {
        throw new Error('Unable to persist succeeded payment provider result.');
      }

      return { kind: 'completed', operation: settlementResult.operation };
    }

    if (providerResult.status === 'rejected') {
      const failedResult =
        await this.cashInOperationRepository.failProcessingOperation(
          operation.id,
        );

      if (failedResult.kind === 'not_applied') {
        throw new Error('Unable to persist rejected payment provider result.');
      }

      return { kind: 'failed', operation: failedResult.operation };
    }

    const pendingProviderResult =
      await this.cashInOperationRepository.markProcessingOperationPendingProvider(
        operation.id,
      );

    if (pendingProviderResult.kind === 'not_applied') {
      throw new Error('Unable to persist unknown payment provider result.');
    }

    return {
      kind: 'pending_provider',
      operation: pendingProviderResult.operation,
    };
  }
}
