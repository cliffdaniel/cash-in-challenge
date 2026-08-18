import { Expose } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

export const supportedPaymentWebhookTypes = [
  'payment.completed',
  'payment.failed',
] as const;

export type PaymentWebhookType = (typeof supportedPaymentWebhookTypes)[number];

export class PaymentWebhookDto {
  @Expose({ name: 'event_id' })
  @IsString()
  @IsNotEmpty()
  declare readonly eventId: string;

  @Expose({ name: 'operation_id' })
  @IsUUID()
  declare readonly operationId: string;

  @IsIn(supportedPaymentWebhookTypes)
  declare readonly type: PaymentWebhookType;

  @Expose({ name: 'provider_reference' })
  @IsOptional()
  @IsString()
  declare readonly providerReference?: string;
}
