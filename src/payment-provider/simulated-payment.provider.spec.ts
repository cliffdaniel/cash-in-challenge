import { SimulatedPaymentProvider } from './simulated-payment.provider';
import { PaymentProviderChargeRequest } from './payment-provider';

const chargeRequest: PaymentProviderChargeRequest = {
  operationId: 'op_123',
  userId: 'usr_abc123',
  amount: '100.00',
  currency: 'PEN',
  paymentMethod: 'card_xyz',
};

describe('SimulatedPaymentProvider', () => {
  it('should return succeeded with a provider reference', async () => {
    const provider = new SimulatedPaymentProvider({ scenario: 'succeeded' });

    await expect(provider.charge(chargeRequest)).resolves.toEqual({
      status: 'succeeded',
      providerReference: 'simulated_op_123',
    });
  });

  it('should return rejected for a confirmed rejection', async () => {
    const provider = new SimulatedPaymentProvider({ scenario: 'rejected' });

    await expect(provider.charge(chargeRequest)).resolves.toEqual({
      status: 'rejected',
    });
  });

  it('should return unknown for an inconclusive provider result', async () => {
    const provider = new SimulatedPaymentProvider({ scenario: 'unknown' });

    await expect(provider.charge(chargeRequest)).resolves.toEqual({
      status: 'unknown',
    });
  });

  it('should return deterministic results under the same configuration', async () => {
    const provider = new SimulatedPaymentProvider({ scenario: 'succeeded' });

    const firstResult = await provider.charge(chargeRequest);
    const secondResult = await provider.charge(chargeRequest);

    expect(secondResult).toEqual(firstResult);
  });

  it('should return succeeded status with a provider reference', async () => {
    const provider = new SimulatedPaymentProvider({
      scenario: 'unknown',
      paymentStatusScenario: 'succeeded',
    });

    await expect(provider.getPaymentStatus('op_123')).resolves.toEqual({
      status: 'succeeded',
      providerReference: 'simulated_op_123',
    });
  });

  it('should return rejected status for a confirmed provider rejection', async () => {
    const provider = new SimulatedPaymentProvider({
      scenario: 'unknown',
      paymentStatusScenario: 'rejected',
    });

    await expect(provider.getPaymentStatus('op_123')).resolves.toEqual({
      status: 'rejected',
    });
  });

  it('should return unknown status when reconciliation is still inconclusive', async () => {
    const provider = new SimulatedPaymentProvider({
      scenario: 'succeeded',
      paymentStatusScenario: 'unknown',
    });

    await expect(provider.getPaymentStatus('op_123')).resolves.toEqual({
      status: 'unknown',
    });
  });

  it('should return deterministic payment statuses under the same configuration', async () => {
    const provider = new SimulatedPaymentProvider({
      scenario: 'unknown',
      paymentStatusScenario: 'succeeded',
    });

    const firstResult = await provider.getPaymentStatus('op_123');
    const secondResult = await provider.getPaymentStatus('op_123');

    expect(secondResult).toEqual(firstResult);
  });
});
