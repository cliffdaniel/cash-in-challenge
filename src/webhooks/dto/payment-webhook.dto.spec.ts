import { plainToInstance } from 'class-transformer';
import { validate, ValidationError } from 'class-validator';
import { PaymentWebhookDto } from './payment-webhook.dto';

type PaymentWebhookPayload = {
  readonly event_id?: unknown;
  readonly operation_id?: unknown;
  readonly type?: unknown;
  readonly provider_reference?: unknown;
};

const validPayload: PaymentWebhookPayload = {
  event_id: 'evt_123',
  operation_id: '6e8a41e8-165c-4955-8225-baa0ffc31a64',
  type: 'payment.completed',
  provider_reference: 'payment_456',
};

function createDto(payload: PaymentWebhookPayload): PaymentWebhookDto {
  return plainToInstance(PaymentWebhookDto, payload);
}

async function validatePayload(
  payload: PaymentWebhookPayload,
): Promise<ValidationError[]> {
  return validate(createDto(payload));
}

function errorProperties(errors: readonly ValidationError[]): string[] {
  return errors.map((error) => error.property);
}

describe('PaymentWebhookDto', () => {
  it('should accept a valid webhook and expose camelCase properties', async () => {
    const dto = createDto(validPayload);

    await expect(validate(dto)).resolves.toHaveLength(0);
    expect(dto.eventId).toBe('evt_123');
    expect(dto.operationId).toBe('6e8a41e8-165c-4955-8225-baa0ffc31a64');
    expect(dto.type).toBe('payment.completed');
    expect(dto.providerReference).toBe('payment_456');
  });

  it('should reject a missing event_id', async () => {
    const errors = await validatePayload({
      operation_id: validPayload.operation_id,
      type: validPayload.type,
      provider_reference: validPayload.provider_reference,
    });

    expect(errorProperties(errors)).toContain('eventId');
  });

  it('should reject an invalid operation_id', async () => {
    const errors = await validatePayload({
      ...validPayload,
      operation_id: 'not-a-uuid',
    });

    expect(errorProperties(errors)).toContain('operationId');
  });

  it('should reject an unsupported type', async () => {
    const errors = await validatePayload({
      ...validPayload,
      type: 'payment.processing',
    });

    expect(errorProperties(errors)).toContain('type');
  });

  it('should accept a webhook without provider_reference', async () => {
    const dto = createDto({
      event_id: validPayload.event_id,
      operation_id: validPayload.operation_id,
      type: validPayload.type,
    });

    await expect(validate(dto)).resolves.toHaveLength(0);
    expect(dto.providerReference).toBeUndefined();
  });
});
