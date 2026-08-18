import { Module } from '@nestjs/common';
import { PaymentProvider } from '../payment-provider/payment-provider';
import { SimulatedPaymentProvider } from '../payment-provider/simulated-payment.provider';
import { PrismaModule } from '../prisma/prisma.module';
import { CashInController } from './cash-in.controller';
import { CashInOperationRepository } from './persistence/cash-in-operation.repository';
import { IdempotencyKeyPipe } from './pipes/idempotency-key.pipe';
import { CashInSettlementService } from './services/cash-in-settlement.service';
import { CreateCashInOperationService } from './services/create-cash-in-operation.service';
import { ExecuteCashInService } from './services/execute-cash-in.service';
import { ProcessCashInOperationService } from './services/process-cash-in-operation.service';
import { ReconcileCashInOperationService } from './services/reconcile-cash-in-operation.service';

@Module({
  imports: [PrismaModule],
  controllers: [CashInController],
  providers: [
    ExecuteCashInService,
    CreateCashInOperationService,
    ProcessCashInOperationService,
    ReconcileCashInOperationService,
    CashInSettlementService,
    CashInOperationRepository,
    IdempotencyKeyPipe,
    {
      provide: SimulatedPaymentProvider,
      useValue: new SimulatedPaymentProvider({ scenario: 'succeeded' }),
    },
    {
      provide: PaymentProvider,
      useExisting: SimulatedPaymentProvider,
    },
  ],
})
export class CashInModule {}
