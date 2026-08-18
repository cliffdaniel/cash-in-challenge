import { CashInStatus } from '../../generated/prisma/enums';

const allowedCashInStatusTransitions: Record<
  CashInStatus,
  readonly CashInStatus[]
> = {
  [CashInStatus.CREATED]: [CashInStatus.PROCESSING],
  [CashInStatus.PROCESSING]: [
    CashInStatus.COMPLETED,
    CashInStatus.FAILED,
    CashInStatus.PENDING_PROVIDER,
  ],
  [CashInStatus.PENDING_PROVIDER]: [
    CashInStatus.COMPLETED,
    CashInStatus.FAILED,
  ],
  [CashInStatus.COMPLETED]: [],
  [CashInStatus.FAILED]: [],
};

export function isValidCashInStatusTransition(
  from: CashInStatus,
  to: CashInStatus,
): boolean {
  return allowedCashInStatusTransitions[from].includes(to);
}
