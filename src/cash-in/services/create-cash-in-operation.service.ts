import { Injectable } from '@nestjs/common';
import { CashInOperation } from '../../generated/prisma/client';
import {
  createCashInRequestHash,
  CashInRequestFingerprintInput,
} from '../request-fingerprint';
import { CashInOperationRepository } from '../persistence/cash-in-operation.repository';

export type CreateCashInOperationServiceInput =
  CashInRequestFingerprintInput & {
    readonly idempotencyKey: string;
  };

export type CreateCashInOperationServiceResult =
  | {
      readonly kind: 'created';
      readonly operation: CashInOperation;
    }
  | {
      readonly kind: 'existing';
      readonly operation: CashInOperation;
    }
  | {
      readonly kind: 'conflict';
      readonly operation: CashInOperation;
    };

@Injectable()
export class CreateCashInOperationService {
  constructor(
    private readonly cashInOperationRepository: CashInOperationRepository,
  ) {}

  async execute(
    input: CreateCashInOperationServiceInput,
  ): Promise<CreateCashInOperationServiceResult> {
    const requestHash = createCashInRequestHash(input);
    const repositoryResult =
      await this.cashInOperationRepository.createOrFindByIdempotencyKey({
        idempotencyKey: input.idempotencyKey,
        requestHash,
        userId: input.userId,
        amount: input.amount.toFixed(2),
        currency: input.currency,
        paymentMethod: input.paymentMethod,
      });

    if (repositoryResult.kind === 'created') {
      return repositoryResult;
    }

    if (repositoryResult.operation.requestHash === requestHash) {
      return repositoryResult;
    }

    return {
      kind: 'conflict',
      operation: repositoryResult.operation,
    };
  }
}
