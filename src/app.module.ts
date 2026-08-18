import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { CashInModule } from './cash-in/cash-in.module';
import { WebhooksModule } from './webhooks/webhooks.module';

@Module({
  imports: [CashInModule, WebhooksModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
