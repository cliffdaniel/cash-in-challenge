import {
  Body,
  ConflictException,
  Controller,
  Headers,
  HttpCode,
  Post,
} from '@nestjs/common';
import { instanceToPlain } from 'class-transformer';
import { CashInResponseDto } from './dto/cash-in-response.dto';
import { CreateCashInRequestDto } from './dto/create-cash-in-request.dto';
import { IdempotencyKeyPipe } from './pipes/idempotency-key.pipe';
import { ExecuteCashInService } from './services/execute-cash-in.service';

const IDEMPOTENCY_KEY_HEADER = 'idempotency-key';

@Controller('cash-in')
export class CashInController {
  constructor(
    private readonly executeCashInService: ExecuteCashInService,
    private readonly idempotencyKeyPipe: IdempotencyKeyPipe,
  ) {}

  @Post()
  @HttpCode(200)
  async create(
    @Headers(IDEMPOTENCY_KEY_HEADER) idempotencyKeyHeader: unknown,
    @Body() request: CreateCashInRequestDto,
  ): Promise<Record<string, unknown>> {
    const idempotencyKey =
      this.idempotencyKeyPipe.transform(idempotencyKeyHeader);
    const result = await this.executeCashInService.execute({
      idempotencyKey,
      userId: request.userId,
      amount: request.amount,
      currency: request.currency,
      paymentMethod: request.paymentMethod,
    });

    if (result.kind === 'conflict') {
      throw new ConflictException(
        'Idempotency-Key was already used with a different request.',
      );
    }

    return instanceToPlain(
      new CashInResponseDto({
        operationId: result.operation.id,
        status: result.operation.status,
        amount: Number(result.operation.amount.toFixed(2)),
        newBalance: result.newBalance,
      }),
      { excludeExtraneousValues: true },
    );
  }
}
