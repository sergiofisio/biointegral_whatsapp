import { MessageIntent } from '../database/database.enums';
import { JsonObject } from '../database/json.types';

export type ParsedIncomingMessage = {
  externalMessageId: string;
  phone: string;
  name?: string;
  text?: string;
  messageType: string;
  timestamp?: Date;
  metadata: JsonObject;
};

export type WhatsappWebhookResult = {
  processed: number;
  skipped: number;
  results: Array<{
    externalMessageId?: string;
    status: 'processed' | 'duplicate' | 'ignored' | 'blocked' | 'handoff' | 'failed';
    reason?: string;
    intent?: MessageIntent;
  }>;
};

export type WhatsappSendTextResponse = {
  messaging_product?: string;
  contacts?: Array<{
    input?: string;
    wa_id?: string;
  }>;
  messages?: Array<{
    id?: string;
    message_status?: string;
  }>;
};
