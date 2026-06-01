import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ConversationsModule } from './conversations/conversations.module';
import { AppConfigModule } from './config/app-config.module';
import { DatabaseModule } from './database/database.module';
import { HealthModule } from './health/health.module';
import { HumanHandoffModule } from './human-handoff/human-handoff.module';
import { LeadsModule } from './leads/leads.module';
import { OpenAiModule } from './openai/openai.module';
import { ServicesModule } from './services/services.module';
import { WhatsappModule } from './whatsapp/whatsapp.module';

@Module({
  imports: [
    AppConfigModule,
    ThrottlerModule.forRoot([
      {
        ttl: 60000,
        limit: 120,
      },
    ]),
    DatabaseModule,
    HealthModule,
    ServicesModule,
    HumanHandoffModule,
    ConversationsModule,
    LeadsModule,
    OpenAiModule,
    WhatsappModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule {}
