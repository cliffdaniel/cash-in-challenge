import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { isUUID } from 'class-validator';

@Injectable()
export class IdempotencyKeyPipe implements PipeTransform<unknown, string> {
  transform(value: unknown): string {
    if (typeof value !== 'string') {
      throw new BadRequestException('Idempotency-Key header is required.');
    }

    if (value.trim().length === 0) {
      throw new BadRequestException('Idempotency-Key header cannot be empty.');
    }

    if (!isUUID(value, 'all')) {
      throw new BadRequestException(
        'Idempotency-Key header must be a valid UUID.',
      );
    }

    return value;
  }
}
