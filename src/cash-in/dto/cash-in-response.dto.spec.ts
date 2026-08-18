import { instanceToPlain } from 'class-transformer';
import { CashInStatus } from '../../generated/prisma/enums';
import { CashInResponseDto } from './cash-in-response.dto';

describe('CashInResponseDto', () => {
  it('should serialize to the expected external response keys', () => {
    const response = new CashInResponseDto({
      operationId: 'op_9f8e7d',
      status: CashInStatus.COMPLETED,
      amount: 100.0,
      newBalance: 350.0,
    });

    expect(
      instanceToPlain(response, { excludeExtraneousValues: true }),
    ).toStrictEqual({
      operation_id: 'op_9f8e7d',
      status: 'completed',
      amount: 100.0,
      new_balance: 350.0,
    });
  });

  it('should represent COMPLETED as completed', () => {
    const response = new CashInResponseDto({
      operationId: 'op_9f8e7d',
      status: CashInStatus.COMPLETED,
      amount: 100.0,
      newBalance: 350.0,
    });

    expect(instanceToPlain(response)).toMatchObject({
      status: 'completed',
    });
  });
});
