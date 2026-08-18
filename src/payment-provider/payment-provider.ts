export type DecimalAmount = string;

export type PaymentProviderChargeRequest = {
  readonly operationId: string;
  readonly userId: string;
  readonly amount: DecimalAmount;
  readonly currency: string;
  readonly paymentMethod: string;
};

export type PaymentProviderChargeResult =
  | {
      readonly status: 'succeeded';
      readonly providerReference?: string;
    }
  | {
      readonly status: 'rejected';
      readonly providerReference?: string;
    }
  | {
      readonly status: 'unknown';
      readonly providerReference?: string;
    };

export type PaymentProviderStatusResult = PaymentProviderChargeResult;

export abstract class PaymentProvider {
  abstract charge(
    request: PaymentProviderChargeRequest,
  ): Promise<PaymentProviderChargeResult>;

  abstract getPaymentStatus(
    operationId: string,
  ): Promise<PaymentProviderStatusResult>;
}
