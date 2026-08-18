import { Injectable } from '@nestjs/common';
import { CashInOperation, Prisma } from '../../generated/prisma/client';
import { CashInStatus } from '../../generated/prisma/enums';
import { PrismaService } from '../../prisma/prisma.service';

export type CreateCashInOperationInput = {
  readonly idempotencyKey: string;
  readonly requestHash: string;
  readonly userId: string;
  readonly amount: string;
  readonly currency: string;
  readonly paymentMethod: string;
};

export type CreateCashInOperationResult =
  | {
      readonly kind: 'created';
      readonly operation: CashInOperation;
    }
  | {
      readonly kind: 'existing';
      readonly operation: CashInOperation;
    };

export type ClaimCashInOperationResult =
  | {
      readonly kind: 'claimed';
      readonly operation: CashInOperation;
    }
  | {
      readonly kind: 'not_claimed';
    };

export type ApplyCashInOperationTransitionResult =
  | {
      readonly kind: 'applied';
      readonly operation: CashInOperation;
    }
  | {
      readonly kind: 'not_applied';
    };

@Injectable()
export class CashInOperationRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByIdOrThrow(operationId: string): Promise<CashInOperation> {
    return this.prisma.cashInOperation.findUniqueOrThrow({
      where: { id: operationId },
    });
  }

  async createOrFindByIdempotencyKey(
    input: CreateCashInOperationInput,
  ): Promise<CreateCashInOperationResult> {
    try {
      const operation = await this.prisma.cashInOperation.create({
        data: {
          idempotencyKey: input.idempotencyKey,
          requestHash: input.requestHash,
          userId: input.userId,
          amount: input.amount,
          currency: input.currency,
          paymentMethod: input.paymentMethod,
        },
      });

      return { kind: 'created', operation };
    } catch (error) {
      if (!isUniqueConstraintError(error)) {
        throw error;
      }

      const operation = await this.prisma.cashInOperation.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });

      if (!operation) {
        throw error;
      }

      return { kind: 'existing', operation };
    }
  }

  async claimCreatedOperation(
    operationId: string,
  ): Promise<ClaimCashInOperationResult> {
    const [operation] = await this.prisma.cashInOperation.updateManyAndReturn({
      where: {
        id: operationId,
        status: CashInStatus.CREATED,
      },
      data: {
        status: CashInStatus.PROCESSING,
      },
    });

    if (!operation) {
      return { kind: 'not_claimed' };
    }

    return { kind: 'claimed', operation };
  }

  async failProcessingOperation(
    operationId: string,
  ): Promise<ApplyCashInOperationTransitionResult> {
    const [operation] = await this.prisma.cashInOperation.updateManyAndReturn({
      where: {
        id: operationId,
        status: CashInStatus.PROCESSING,
      },
      data: {
        status: CashInStatus.FAILED,
      },
    });

    if (!operation) {
      return { kind: 'not_applied' };
    }

    return { kind: 'applied', operation };
  }

  async failProcessingOrPendingProviderOperation(
    operationId: string,
  ): Promise<ApplyCashInOperationTransitionResult> {
    const [operation] = await this.prisma.cashInOperation.updateManyAndReturn({
      where: {
        id: operationId,
        status: {
          in: [CashInStatus.PROCESSING, CashInStatus.PENDING_PROVIDER],
        },
      },
      data: {
        status: CashInStatus.FAILED,
      },
    });

    if (!operation) {
      return { kind: 'not_applied' };
    }

    return { kind: 'applied', operation };
  }

  async markProcessingOperationPendingProvider(
    operationId: string,
  ): Promise<ApplyCashInOperationTransitionResult> {
    const [operation] = await this.prisma.cashInOperation.updateManyAndReturn({
      where: {
        id: operationId,
        status: CashInStatus.PROCESSING,
      },
      data: {
        status: CashInStatus.PENDING_PROVIDER,
      },
    });

    if (!operation) {
      return { kind: 'not_applied' };
    }

    return { kind: 'applied', operation };
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}
