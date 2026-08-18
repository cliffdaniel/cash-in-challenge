import {
  PaymentProvider,
  PaymentProviderChargeRequest,
  PaymentProviderChargeResult,
  PaymentProviderStatusResult,
} from './payment-provider';

export type SimulatedPaymentProviderScenario =
  PaymentProviderChargeResult['status'];

export type SimulatedPaymentProviderConfig = {
  readonly scenario: SimulatedPaymentProviderScenario;
  readonly paymentStatusScenario?: SimulatedPaymentProviderScenario;
};

export class SimulatedPaymentProvider extends PaymentProvider {
  constructor(private readonly config: SimulatedPaymentProviderConfig) {
    super();
  }

  charge(
    request: PaymentProviderChargeRequest,
  ): Promise<PaymentProviderChargeResult> {
    if (this.config.scenario === 'succeeded') {
      return Promise.resolve({
        status: 'succeeded',
        providerReference: `simulated_${request.operationId}`,
      });
    }

    if (this.config.scenario === 'rejected') {
      return Promise.resolve({ status: 'rejected' });
    }

    return Promise.resolve({ status: 'unknown' });
  }

  getPaymentStatus(operationId: string): Promise<PaymentProviderStatusResult> {
    const scenario = this.config.paymentStatusScenario ?? this.config.scenario;

    if (scenario === 'succeeded') {
      return Promise.resolve({
        status: 'succeeded',
        providerReference: `simulated_${operationId}`,
      });
    }

    if (scenario === 'rejected') {
      return Promise.resolve({ status: 'rejected' });
    }

    return Promise.resolve({ status: 'unknown' });
  }
}
