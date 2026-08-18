import { CashInStatus } from '../../generated/prisma/enums';
import { isValidCashInStatusTransition } from './cash-in-status-transition';

describe('isValidCashInStatusTransition', () => {
  it.each([
    [CashInStatus.CREATED, CashInStatus.PROCESSING],
    [CashInStatus.PROCESSING, CashInStatus.COMPLETED],
    [CashInStatus.PROCESSING, CashInStatus.FAILED],
    [CashInStatus.PROCESSING, CashInStatus.PENDING_PROVIDER],
    [CashInStatus.PENDING_PROVIDER, CashInStatus.COMPLETED],
    [CashInStatus.PENDING_PROVIDER, CashInStatus.FAILED],
  ] as const)('should allow %s to transition to %s', (from, to) => {
    expect(isValidCashInStatusTransition(from, to)).toBe(true);
  });

  it.each([
    [CashInStatus.COMPLETED, CashInStatus.PROCESSING],
    [CashInStatus.FAILED, CashInStatus.PROCESSING],
    [CashInStatus.PENDING_PROVIDER, CashInStatus.CREATED],
    [CashInStatus.CREATED, CashInStatus.COMPLETED],
    [CashInStatus.CREATED, CashInStatus.FAILED],
    [CashInStatus.PROCESSING, CashInStatus.CREATED],
  ] as const)('should reject %s to %s', (from, to) => {
    expect(isValidCashInStatusTransition(from, to)).toBe(false);
  });

  it.each([
    CashInStatus.CREATED,
    CashInStatus.PROCESSING,
    CashInStatus.PENDING_PROVIDER,
    CashInStatus.COMPLETED,
    CashInStatus.FAILED,
  ] as const)('should reject same-state transition for %s', (status) => {
    expect(isValidCashInStatusTransition(status, status)).toBe(false);
  });

  it.each([
    CashInStatus.CREATED,
    CashInStatus.PROCESSING,
    CashInStatus.PENDING_PROVIDER,
    CashInStatus.FAILED,
  ] as const)('should keep COMPLETED terminal against %s', (targetStatus) => {
    expect(
      isValidCashInStatusTransition(CashInStatus.COMPLETED, targetStatus),
    ).toBe(false);
  });

  it.each([
    CashInStatus.CREATED,
    CashInStatus.PROCESSING,
    CashInStatus.PENDING_PROVIDER,
    CashInStatus.COMPLETED,
  ] as const)('should keep FAILED terminal against %s', (targetStatus) => {
    expect(
      isValidCashInStatusTransition(CashInStatus.FAILED, targetStatus),
    ).toBe(false);
  });
});
