import { Injectable } from '@nestjs/common';
import { CashInOperation } from '../../generated/prisma/client';
import { CashInStatus } from '../../generated/prisma/enums';
import { PaymentProvider } from '../../payment-provider/payment-provider';
import { CashInOperationRepository } from '../persistence/cash-in-operation.repository';
import { CashInSettlementService } from './cash-in-settlement.service';

export type ReconcileCashInOperationResult =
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
    }
  | {
      readonly kind: 'not_reconciled';
      readonly operation: CashInOperation;
    };

@Injectable()
export class ReconcileCashInOperationService {
  constructor(
    private readonly cashInOperationRepository: CashInOperationRepository,
    private readonly cashInSettlementService: CashInSettlementService,
    private readonly paymentProvider: PaymentProvider,
  ) {}

  async execute(operationId: string): Promise<ReconcileCashInOperationResult> {
    const operation =
      await this.cashInOperationRepository.findByIdOrThrow(operationId);

    if (operation.status !== CashInStatus.PENDING_PROVIDER) {
      return { kind: 'not_reconciled', operation };
    }

    const providerStatus =
      await this.paymentProvider.getPaymentStatus(operationId);

    if (providerStatus.status === 'succeeded') {
      const settlementResult =
        await this.cashInSettlementService.settleSucceededOperation({
          operationId,
          providerReference: providerStatus.providerReference,
        });

      if (settlementResult.kind === 'not_settled') {
        const currentOperation =
          await this.cashInOperationRepository.findByIdOrThrow(operationId);

        return { kind: 'not_reconciled', operation: currentOperation };
      }

      return { kind: 'completed', operation: settlementResult.operation };
    }

    if (providerStatus.status === 'rejected') {
      const failResult =
        await this.cashInOperationRepository.failProcessingOrPendingProviderOperation(
          operationId,
        );

      if (failResult.kind === 'not_applied') {
        const currentOperation =
          await this.cashInOperationRepository.findByIdOrThrow(operationId);

        return { kind: 'not_reconciled', operation: currentOperation };
      }

      return { kind: 'failed', operation: failResult.operation };
    }

    return { kind: 'pending_provider', operation };
  }
}
