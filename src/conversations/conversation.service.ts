import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MessageDirection, MessageIntent, MessageRole } from '../database/database.enums';
import { ConversationMessageEntity } from '../database/entities';
import {
  ConversationContextItem,
  SaveInboundMessageInput,
  SaveOutboundMessageInput,
} from './conversation.types';

@Injectable()
export class ConversationService {
  constructor(
    @InjectRepository(ConversationMessageEntity)
    private readonly messageRepository: Repository<ConversationMessageEntity>,
  ) {}

  async saveInboundMessage(input: SaveInboundMessageInput) {
    if (input.externalMessageId) {
      const existingMessage = await this.messageRepository.findOne({
        where: { externalMessageId: input.externalMessageId },
      });

      if (existingMessage) {
        return this.messageRepository.save({
          ...existingMessage,
          intent: input.intent ?? existingMessage.intent,
          metadata: input.metadata ?? existingMessage.metadata,
        });
      }
    }

    return this.messageRepository.save(
      this.messageRepository.create({
        leadId: input.leadId,
        externalMessageId: input.externalMessageId ?? null,
        role: MessageRole.CLIENT,
        direction: MessageDirection.INBOUND,
        content: input.content,
        intent: input.intent ?? null,
        metadata: input.metadata ?? null,
      }),
    );
  }

  async saveOutboundMessage(input: SaveOutboundMessageInput) {
    return this.messageRepository.save(
      this.messageRepository.create({
        leadId: input.leadId,
        externalMessageId: input.externalMessageId ?? null,
        role: MessageRole.ASSISTANT,
        direction: MessageDirection.OUTBOUND,
        content: input.content,
        intent: input.intent ?? null,
        metadata: input.metadata ?? null,
      }),
    );
  }

  async updateMessageIntentByExternalId(externalMessageId: string, intent: MessageIntent) {
    const message = await this.messageRepository.findOne({ where: { externalMessageId } });

    if (!message) {
      return null;
    }

    message.intent = intent;
    return this.messageRepository.save(message);
  }

  async getRecentContext(leadId: string, limit = 10): Promise<ConversationContextItem[]> {
    const messages = await this.messageRepository.find({
      where: { leadId },
      order: { createdAt: 'DESC' },
      take: limit,
    });

    return messages.reverse();
  }

  async isDuplicateMessage(externalMessageId: string) {
    return this.messageRepository.exists({
      where: { externalMessageId },
    });
  }
}
