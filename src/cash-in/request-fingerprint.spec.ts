import { createCashInRequestHash } from './request-fingerprint';

const cashInRequest = {
  userId: 'usr_abc123',
  amount: 100,
  currency: 'PEN',
  paymentMethod: 'card_xyz',
};

describe('createCashInRequestHash', () => {
  it('should return the same hash for the same request', () => {
    expect(createCashInRequestHash(cashInRequest)).toBe(
      createCashInRequestHash({ ...cashInRequest }),
    );
  });

  it('should return a different hash when amount changes', () => {
    expect(createCashInRequestHash(cashInRequest)).not.toBe(
      createCashInRequestHash({ ...cashInRequest, amount: 500 }),
    );
  });

  it('should return a different hash when userId changes', () => {
    expect(createCashInRequestHash(cashInRequest)).not.toBe(
      createCashInRequestHash({ ...cashInRequest, userId: 'usr_different' }),
    );
  });

  it('should return a different hash when currency changes', () => {
    expect(createCashInRequestHash(cashInRequest)).not.toBe(
      createCashInRequestHash({ ...cashInRequest, currency: 'USD' }),
    );
  });

  it('should return a different hash when paymentMethod changes', () => {
    expect(createCashInRequestHash(cashInRequest)).not.toBe(
      createCashInRequestHash({
        ...cashInRequest,
        paymentMethod: 'card_different',
      }),
    );
  });
});
