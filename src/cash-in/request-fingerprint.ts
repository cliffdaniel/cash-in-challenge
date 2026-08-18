import { createHash } from 'node:crypto';

export type CashInRequestFingerprintInput = {
  readonly userId: string;
  readonly amount: number;
  readonly currency: string;
  readonly paymentMethod: string;
};

export function createCashInRequestHash(
  input: CashInRequestFingerprintInput,
): string {
  const canonicalRequest = [
    input.userId,
    input.amount.toFixed(2),
    input.currency,
    input.paymentMethod,
  ].join('|');

  return createHash('sha256').update(canonicalRequest).digest('hex');
}
