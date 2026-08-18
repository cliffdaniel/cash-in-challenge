import { Expose } from 'class-transformer';
import type { CashInStatus } from '../../generated/prisma/enums';

type CashInResponseStatus = Lowercase<CashInStatus>;

type CashInResponseDtoInput = {
  readonly operationId: string;
  readonly status: CashInStatus;
  readonly amount: number;
  readonly newBalance: number;
};

function toResponseStatus(status: CashInStatus): CashInResponseStatus {
  return status.toLowerCase() as CashInResponseStatus;
}

export class CashInResponseDto {
  @Expose({ name: 'operation_id' })
  readonly operationId: string;

  @Expose()
  readonly status: CashInResponseStatus;

  @Expose()
  readonly amount: number;

  @Expose({ name: 'new_balance' })
  readonly newBalance: number;

  constructor(input: CashInResponseDtoInput) {
    this.operationId = input.operationId;
    this.status = toResponseStatus(input.status);
    this.amount = input.amount;
    this.newBalance = input.newBalance;
  }
}
