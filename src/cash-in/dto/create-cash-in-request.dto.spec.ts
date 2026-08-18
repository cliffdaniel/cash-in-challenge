import { plainToInstance } from 'class-transformer';
import { validate, ValidationError } from 'class-validator';
import { CreateCashInRequestDto } from './create-cash-in-request.dto';

type CashInRequestPayload = {
  readonly user_id?: unknown;
  readonly amount?: unknown;
  readonly currency?: unknown;
  readonly payment_method?: unknown;
};

const validPayload: CashInRequestPayload = {
  user_id: 'usr_abc123',
  amount: 100.0,
  currency: 'PEN',
  payment_method: 'card_xyz',
};

function createDto(payload: CashInRequestPayload): CreateCashInRequestDto {
  return plainToInstance(CreateCashInRequestDto, payload);
}

async function validatePayload(
  payload: CashInRequestPayload,
): Promise<ValidationError[]> {
  return validate(createDto(payload));
}

function errorProperties(errors: readonly ValidationError[]): string[] {
  return errors.map((error) => error.property);
}

describe('CreateCashInRequestDto', () => {
  it('should accept a valid payload and expose camelCase properties', async () => {
    const dto = createDto(validPayload);

    await expect(validate(dto)).resolves.toHaveLength(0);
    expect(dto.userId).toBe('usr_abc123');
    expect(dto.amount).toBe(100.0);
    expect(dto.currency).toBe('PEN');
    expect(dto.paymentMethod).toBe('card_xyz');
  });

  it('should reject amount 0', async () => {
    const errors = await validatePayload({ ...validPayload, amount: 0 });

    expect(errorProperties(errors)).toContain('amount');
  });

  it('should reject a negative amount', async () => {
    const errors = await validatePayload({ ...validPayload, amount: -10 });

    expect(errorProperties(errors)).toContain('amount');
  });

  it('should reject an amount with more than 2 decimals', async () => {
    const errors = await validatePayload({ ...validPayload, amount: 10.123 });

    expect(errorProperties(errors)).toContain('amount');
  });

  it('should reject an invalid currency', async () => {
    const errors = await validatePayload({ ...validPayload, currency: 'PENN' });

    expect(errorProperties(errors)).toContain('currency');
  });

  it.each([
    [
      'user_id',
      'userId',
      {
        amount: 100.0,
        currency: 'PEN',
        payment_method: 'card_xyz',
      },
    ],
    [
      'amount',
      'amount',
      {
        user_id: 'usr_abc123',
        currency: 'PEN',
        payment_method: 'card_xyz',
      },
    ],
    [
      'currency',
      'currency',
      {
        user_id: 'usr_abc123',
        amount: 100.0,
        payment_method: 'card_xyz',
      },
    ],
    [
      'payment_method',
      'paymentMethod',
      {
        user_id: 'usr_abc123',
        amount: 100.0,
        currency: 'PEN',
      },
    ],
  ] as const)(
    'should reject a missing required field: %s',
    async (_externalField, internalField, payload) => {
      const errors = await validatePayload(payload);

      expect(errorProperties(errors)).toContain(internalField);
    },
  );
});
