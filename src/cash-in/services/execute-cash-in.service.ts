import { Injectable } from '@nestjs/common';
import { CashInOperation } from '../../generated/prisma/client';
import { CashInStatus } from '../../generated/prisma/enums';
import { PrismaService } from '../../prisma/prisma.service';
import { CashInOperationRepository } from '../persistence/cash-in-operation.repository';
import {
  CreateCashInOperationService,
  CreateCashInOperationServiceInput,
} from './create-cash-in-operation.service';
import { ProcessCashInOperationService } from './process-cash-in-operation.service';

export type ExecuteCashInServiceInput = CreateCashInOperationServiceInput;

export type ExecuteCashInServiceResult =
  | {
      readonly kind: 'created';
      readonly operation: CashInOperation;
      readonly newBalance: number;
    }
  | {
      readonly kind: 'processing';
      readonly operation: CashInOperation;
      readonly newBalance: number;
    }
  | {
      readonly kind: 'pending_provider';
      readonly operation: CashInOperation;
      readonly newBalance: number;
    }
  | {
      readonly kind: 'completed';
      readonly operation: CashInOperation;
      readonly newBalance: number;
    }
  | {
      readonly kind: 'failed';
      readonly operation: CashInOperation;
      readonly newBalance: number;
    }
  | {
      readonly kind: 'conflict';
      readonly operation: CashInOperation;
    };

@Injectable()
export class ExecuteCashInService {
  constructor(
    private readonly createCashInOperationService: CreateCashInOperationService,
    private readonly processCashInOperationService: ProcessCashInOperationService,
    private readonly cashInOperationRepository: CashInOperationRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(
    input: ExecuteCashInServiceInput,
  ): Promise<ExecuteCashInServiceResult> {
    const createResult = await this.createCashInOperationService.execute(input);

    if (createResult.kind === 'conflict') {
      return {
        kind: 'conflict',
        operation: createResult.operation,
      };
    }

    const processResult = await this.processCashInOperationService.execute(
      createResult.operation.id,
    );

    if (processResult.kind !== 'not_claimed') {
      return this.toExecuteResult(processResult.operation);
    }

    const operation = await this.cashInOperationRepository.findByIdOrThrow(
      createResult.operation.id,
    );

    return this.toExecuteResult(operation);
  }

  private async toExecuteResult(
    operation: CashInOperation,
  ): Promise<
    Exclude<ExecuteCashInServiceResult, { readonly kind: 'conflict' }>
  > {
    const newBalance = await this.findCurrentBalance(operation);

    if (operation.status === CashInStatus.CREATED) {
      return { kind: 'created', operation, newBalance };
    }

    if (operation.status === CashInStatus.PROCESSING) {
      return { kind: 'processing', operation, newBalance };
    }

    if (operation.status === CashInStatus.PENDING_PROVIDER) {
      return { kind: 'pending_provider', operation, newBalance };
    }

    if (operation.status === CashInStatus.COMPLETED) {
      return { kind: 'completed', operation, newBalance };
    }

    return { kind: 'failed', operation, newBalance };
  }

  private async findCurrentBalance(
    operation: CashInOperation,
  ): Promise<number> {
    const wallet = await this.prisma.wallet.findUnique({
      where: {
        userId_currency: {
          userId: operation.userId,
          currency: operation.currency,
        },
      },
      select: {
        balance: true,
      },
    });

    if (!wallet) {
      return 0;
    }

    return Number(wallet.balance.toFixed(2));
  }
}
