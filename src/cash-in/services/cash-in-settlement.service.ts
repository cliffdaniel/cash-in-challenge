import { Injectable } from '@nestjs/common';
import {
  CashInOperation,
  LedgerEntry,
  Prisma,
  Wallet,
} from '../../generated/prisma/client';
import { CashInStatus } from '../../generated/prisma/enums';
import { PrismaService } from '../../prisma/prisma.service';

export type SettleSucceededCashInOperationInput = {
  readonly operationId: string;
  readonly providerReference?: string;
};

export type CashInSettlementResult =
  | {
      readonly kind: 'settled';
      readonly operation: CashInOperation;
      readonly wallet: Wallet;
      readonly ledgerEntry: LedgerEntry;
    }
  | {
      readonly kind: 'already_settled';
      readonly operation: CashInOperation;
    }
  | {
      readonly kind: 'not_settled';
    };

type LockedCashInOperationRow = {
  readonly id: string;
};

@Injectable()
export class CashInSettlementService {
  constructor(private readonly prisma: PrismaService) {}

  async settleSucceededOperation(
    input: SettleSucceededCashInOperationInput,
  ): Promise<CashInSettlementResult> {
    return this.prisma.$transaction(async (transaction) => {
      const operation = await lockCashInOperation(
        transaction,
        input.operationId,
      );

      if (!operation) {
        return { kind: 'not_settled' };
      }

      if (operation.status === CashInStatus.COMPLETED) {
        return { kind: 'already_settled', operation };
      }

      if (
        operation.status !== CashInStatus.PROCESSING &&
        operation.status !== CashInStatus.PENDING_PROVIDER
      ) {
        return { kind: 'not_settled' };
      }

      const wallet = await transaction.wallet.upsert({
        where: {
          userId_currency: {
            userId: operation.userId,
            currency: operation.currency,
          },
        },
        create: {
          userId: operation.userId,
          currency: operation.currency,
          balance: operation.amount,
        },
        update: {
          balance: {
            increment: operation.amount,
          },
        },
      });

      const ledgerEntry = await transaction.ledgerEntry.create({
        data: {
          operationId: operation.id,
          walletId: wallet.id,
          amount: operation.amount,
        },
      });

      const [completedOperation] =
        await transaction.cashInOperation.updateManyAndReturn({
          where: {
            id: operation.id,
            status: {
              in: [CashInStatus.PROCESSING, CashInStatus.PENDING_PROVIDER],
            },
          },
          data: {
            status: CashInStatus.COMPLETED,
            providerReference: input.providerReference,
          },
        });

      if (!completedOperation) {
        throw new Error('Unable to complete settled cash-in operation.');
      }

      return {
        kind: 'settled',
        operation: completedOperation,
        wallet,
        ledgerEntry,
      };
    });
  }
}

async function lockCashInOperation(
  transaction: Prisma.TransactionClient,
  operationId: string,
): Promise<CashInOperation | null> {
  const lockedRows = await transaction.$queryRaw<LockedCashInOperationRow[]>`
    SELECT id
    FROM "cash_in_operations"
    WHERE id = ${operationId}::uuid
    FOR UPDATE
  `;

  if (lockedRows.length === 0) {
    return null;
  }

  return transaction.cashInOperation.findUniqueOrThrow({
    where: { id: operationId },
  });
}
