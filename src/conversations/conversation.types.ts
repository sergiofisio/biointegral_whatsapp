import { MessageDirection, MessageIntent, MessageRole } from '../database/database.enums';
import { JsonValue } from '../database/json.types';

export type ConversationContextItem = {
  role: MessageRole;
  direction: MessageDirection;
  content: string;
  intent: MessageIntent | null;
  createdAt: Date;
};

export type SaveInboundMessageInput = {
  leadId: string;
  externalMessageId?: string;
  content: string;
  intent?: MessageIntent;
  metadata?: JsonValue;
};

export type SaveOutboundMessageInput = {
  leadId: string;
  externalMessageId?: string;
  content: string;
  intent?: MessageIntent;
  metadata?: JsonValue;
};
