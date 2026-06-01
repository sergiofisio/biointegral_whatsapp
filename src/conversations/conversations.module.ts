import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConversationMessageEntity } from '../database/entities';
import { ConversationService } from './conversation.service';

@Module({
  imports: [TypeOrmModule.forFeature([ConversationMessageEntity])],
  providers: [ConversationService],
  exports: [ConversationService],
})
export class ConversationsModule {}
