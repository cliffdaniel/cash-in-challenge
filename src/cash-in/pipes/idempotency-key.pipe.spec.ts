import { BadRequestException } from '@nestjs/common';
import { IdempotencyKeyPipe } from './idempotency-key.pipe';

describe('IdempotencyKeyPipe', () => {
  const pipe = new IdempotencyKeyPipe();

  it('should return a valid UUID', () => {
    const idempotencyKey = '550e8400-e29b-41d4-a716-446655440000';

    expect(pipe.transform(idempotencyKey)).toBe(idempotencyKey);
  });

  it('should reject a missing header', () => {
    expect(() => pipe.transform(undefined)).toThrow(BadRequestException);
  });

  it('should reject an empty string', () => {
    expect(() => pipe.transform('')).toThrow(BadRequestException);
  });

  it('should reject a value that is not a UUID', () => {
    expect(() => pipe.transform('not-a-uuid')).toThrow(BadRequestException);
  });
});
