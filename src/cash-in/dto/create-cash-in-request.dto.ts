import { Expose } from 'class-transformer';
import {
  IsISO4217CurrencyCode,
  IsNotEmpty,
  IsNumber,
  IsString,
  IsPositive,
} from 'class-validator';

export class CreateCashInRequestDto {
  @Expose({ name: 'user_id' })
  @IsString()
  @IsNotEmpty()
  declare readonly userId: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  declare readonly amount: number;

  @IsString()
  @IsISO4217CurrencyCode()
  declare readonly currency: string;

  @Expose({ name: 'payment_method' })
  @IsString()
  @IsNotEmpty()
  declare readonly paymentMethod: string;
}
