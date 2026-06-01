import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConversationService } from '../conversations/conversation.service';
import { LeadStatus, MessageIntent } from '../database/database.enums';
import { LeadEntity } from '../database/entities';
import { JsonObject, JsonValue } from '../database/json.types';
import { evaluateHandoff } from '../human-handoff/handoff-policy';
import { LeadService } from '../leads/leads.service';
import { OpenAiService } from '../openai/openai.service';
import { IntentClassification } from '../openai/openai.schemas';
import {
  ParsedIncomingMessage,
  WhatsappSendTextResponse,
  WhatsappWebhookResult,
} from './whatsapp.types';

@Injectable()
export class WhatsappService {
  private readonly logger = new Logger(WhatsappService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly leadService: LeadService,
    private readonly conversationService: ConversationService,
    private readonly openAiService: OpenAiService,
  ) {}

  verifyWebhook(query: Record<string, string | string[] | undefined>) {
    const mode = readQueryParam(query, 'hub.mode');
    const verifyToken = readQueryParam(query, 'hub.verify_token');
    const challenge = readQueryParam(query, 'hub.challenge');
    const expectedToken = this.configService.get<string>('META_VERIFY_TOKEN');

    if (mode === 'subscribe' && verifyToken === expectedToken && challenge) {
      return challenge;
    }

    throw new ForbiddenException('Invalid WhatsApp webhook verification token');
  }

  parseIncomingMessage(payload: unknown): ParsedIncomingMessage | null {
    return this.parseIncomingMessages(payload)[0] ?? null;
  }

  parseIncomingMessages(payload: unknown): ParsedIncomingMessage[] {
    if (!isRecord(payload) || !Array.isArray(payload.entry)) {
      return [];
    }

    const parsedMessages: ParsedIncomingMessage[] = [];

    for (const entry of payload.entry) {
      if (!isRecord(entry) || !Array.isArray(entry.changes)) {
        continue;
      }

      for (const change of entry.changes) {
        if (!isRecord(change) || !isRecord(change.value) || !Array.isArray(change.value.messages)) {
          continue;
        }

        const contacts = Array.isArray(change.value.contacts) ? change.value.contacts : [];

        for (const message of change.value.messages) {
          if (!isRecord(message)) {
            continue;
          }

          const externalMessageId = readString(message.id);
          const phone = readString(message.from);
          const messageType = readString(message.type) ?? 'unknown';

          if (!externalMessageId || !phone) {
            continue;
          }

          const contactName = findContactName(contacts, phone);
          const text =
            messageType === 'text' && isRecord(message.text)
              ? readString(message.text.body)
              : undefined;

          parsedMessages.push({
            externalMessageId,
            phone,
            name: contactName,
            text: text?.trim() || undefined,
            messageType,
            timestamp: parseTimestamp(readString(message.timestamp)),
            metadata: {
              messageType,
              rawMessage: toJsonObject(message),
            },
          });
        }
      }
    }

    return parsedMessages;
  }

  async handleIncomingWebhook(payload: unknown): Promise<WhatsappWebhookResult> {
    const incomingMessages = this.parseIncomingMessages(payload);
    const result: WhatsappWebhookResult = {
      processed: 0,
      skipped: 0,
      results: [],
    };

    if (incomingMessages.length === 0) {
      result.skipped += 1;
      result.results.push({ status: 'ignored', reason: 'No supported incoming message found.' });
      return result;
    }

    for (const incoming of incomingMessages) {
      if (await this.isDuplicateMessage(incoming.externalMessageId)) {
        result.skipped += 1;
        result.results.push({
          externalMessageId: incoming.externalMessageId,
          status: 'duplicate',
        });
        continue;
      }

      try {
        const lead = await this.leadService.findOrCreateByPhone(incoming.phone, incoming.name);
        await this.saveInbound(lead.id, incoming);

        if (this.shouldBlockAutomation(lead)) {
          await this.leadService.logAutomationEvent(lead.id, 'AUTOMATION_BLOCKED', {
            reason: automationBlockedReason(lead),
            externalMessageId: incoming.externalMessageId,
          });
          result.skipped += 1;
          result.results.push({
            externalMessageId: incoming.externalMessageId,
            status: 'blocked',
            reason: automationBlockedReason(lead),
          });
          continue;
        }

        if (!incoming.text) {
          const reason = 'Cliente enviou midia ou mensagem sem texto; o MVP processa apenas texto.';
          const updatedLead = await this.leadService.markNeedsHuman(lead.id, reason);
          await this.sendAndSaveReply(
            updatedLead,
            incoming.phone,
            'Recebi sua mensagem, mas neste momento consigo analisar apenas texto. Vou encaminhar para uma pessoa da equipe te atender com mais cuidado. 🌿',
            undefined,
            {
              handoffReason: reason,
              externalMessageId: incoming.externalMessageId,
            },
          );
          result.processed += 1;
          result.results.push({
            externalMessageId: incoming.externalMessageId,
            status: 'handoff',
            reason,
          });
          continue;
        }

        const conversationContext = await this.conversationService.getRecentContext(lead.id, 10);
        const classification = await this.openAiService.classifyIntent(
          incoming.text,
          conversationContext,
        );

        await this.conversationService.updateMessageIntentByExternalId(
          incoming.externalMessageId,
          classification.intent,
        );

        const updatedLead = await this.leadService.updateLeadFromClassification(
          lead.id,
          classification,
        );

        const handoffDecision = evaluateHandoff({
          classification,
          messageText: incoming.text,
          messageType: incoming.messageType,
          conversationContext,
        });

        if (handoffDecision.shouldHandoff) {
          const humanLead = await this.leadService.markNeedsHuman(
            updatedLead.id,
            handoffDecision.reason ?? 'Atendimento humano necessario.',
          );
          await this.sendAndSaveReply(
            humanLead,
            incoming.phone,
            this.buildHandoffReply(classification, handoffDecision.reason),
            classification.intent,
            {
              classification,
              handoffReason: handoffDecision.reason,
            },
          );
          await this.safeMarkAsRead(incoming.externalMessageId);
          result.processed += 1;
          result.results.push({
            externalMessageId: incoming.externalMessageId,
            status: 'handoff',
            reason: handoffDecision.reason,
            intent: classification.intent,
          });
          continue;
        }

        const reply = await this.openAiService.generateReply({
          lead: updatedLead,
          message: incoming.text,
          intent: classification,
          conversationContext,
        });

        const finalLead =
          reply.needsHuman || reply.nextStatus === LeadStatus.WAITING_HUMAN
            ? await this.leadService.markNeedsHuman(
                updatedLead.id,
                reply.handoffReason || 'Geracao de resposta solicitou atendimento humano.',
              )
            : await this.leadService.applyReplyOutcome(updatedLead.id, reply);

        await this.sendAndSaveReply(finalLead, incoming.phone, reply.reply, classification.intent, {
          classification,
          reply,
        });
        await this.safeMarkAsRead(incoming.externalMessageId);

        result.processed += 1;
        result.results.push({
          externalMessageId: incoming.externalMessageId,
          status: 'processed',
          intent: classification.intent,
        });
      } catch (error) {
        this.logger.error({
          message: 'Failed to process WhatsApp webhook message',
          externalMessageId: incoming.externalMessageId,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
        result.skipped += 1;
        result.results.push({
          externalMessageId: incoming.externalMessageId,
          status: 'failed',
          reason: 'Internal processing error.',
        });
      }
    }

    return result;
  }

  async sendTextMessage(phone: string, text: string): Promise<WhatsappSendTextResponse> {
    const apiVersion = this.configService.get<string>('META_API_VERSION') ?? 'v24.0';
    const phoneNumberId = this.configService.get<string>('META_PHONE_NUMBER_ID');
    const accessToken = this.configService.get<string>('META_ACCESS_TOKEN');

    if (!phoneNumberId || !accessToken) {
      throw new Error('Meta WhatsApp configuration is missing');
    }

    const response = await fetch(
      `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: phone,
          type: 'text',
          text: {
            preview_url: false,
            body: text,
          },
        }),
      },
    );

    if (!response.ok) {
      throw new Error(`WhatsApp send failed with status ${response.status}`);
    }

    return (await response.json()) as WhatsappSendTextResponse;
  }

  async markMessageAsRead(messageId: string) {
    const apiVersion = this.configService.get<string>('META_API_VERSION') ?? 'v24.0';
    const phoneNumberId = this.configService.get<string>('META_PHONE_NUMBER_ID');
    const accessToken = this.configService.get<string>('META_ACCESS_TOKEN');

    if (!phoneNumberId || !accessToken) {
      return;
    }

    await fetch(`https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        status: 'read',
        message_id: messageId,
      }),
    });
  }

  async isDuplicateMessage(externalMessageId: string) {
    return this.conversationService.isDuplicateMessage(externalMessageId);
  }

  private shouldBlockAutomation(lead: LeadEntity) {
    return (
      !lead.automationEnabled ||
      lead.status === LeadStatus.WAITING_HUMAN ||
      lead.needsHuman === true
    );
  }

  private async saveInbound(leadId: string, incoming: ParsedIncomingMessage) {
    await this.conversationService.saveInboundMessage({
      leadId,
      externalMessageId: incoming.externalMessageId,
      content: incoming.text ?? `[${incoming.messageType} sem texto]`,
      metadata: toJsonObject({
        ...(isRecord(incoming.metadata) ? incoming.metadata : {}),
        source: 'whatsapp_cloud_api',
        receivedAt: incoming.timestamp?.toISOString() ?? new Date().toISOString(),
      }),
    });
  }

  private async sendAndSaveReply(
    lead: LeadEntity,
    phone: string,
    reply: string,
    intent?: MessageIntent,
    metadata?: Record<string, unknown>,
  ) {
    const sent = await this.sendTextMessage(phone, reply);
    await this.conversationService.saveOutboundMessage({
      leadId: lead.id,
      externalMessageId: sent.messages?.[0]?.id,
      content: reply,
      intent,
      metadata: toJsonObject({
        ...(isRecord(metadata) ? metadata : {}),
        whatsappResponse: sent,
      }),
    });
  }

  private buildHandoffReply(classification: IntentClassification, reason?: string) {
    if (classification.riskLevel === 'high' || classification.intent === MessageIntent.EMERGENCY) {
      return 'Eu sinto muito que você esteja passando por isso. Neste momento, é importante que você não fique sozinha(o) e procure ajuda imediata. Vou sinalizar sua mensagem para atendimento humano, mas se houver risco agora, procure um serviço de emergência da sua cidade ou alguém de confiança imediatamente.';
    }

    if (classification.intent === MessageIntent.HUMAN_REQUEST) {
      return 'Claro. Vou encaminhar sua mensagem para uma pessoa da equipe te atender com mais cuidado. 🌿';
    }

    if (classification.intent === MessageIntent.COMPLAINT) {
      return 'Sinto muito por isso. Vou encaminhar sua mensagem para uma pessoa da equipe acompanhar com atenção.';
    }

    if (reason?.toLowerCase().includes('preco') || reason?.toLowerCase().includes('preço')) {
      return 'Entendo. Para te passar certinho, vou encaminhar seu atendimento para uma pessoa da equipe, assim ela vê o melhor formato para o seu caso e os horários disponíveis.';
    }

    return 'Vou encaminhar sua mensagem para uma pessoa da equipe te atender com mais cuidado. 🌿';
  }

  private async safeMarkAsRead(messageId: string) {
    try {
      await this.markMessageAsRead(messageId);
    } catch (error) {
      this.logger.warn({
        message: 'Unable to mark WhatsApp message as read',
        messageId,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }
}

function readQueryParam(query: Record<string, string | string[] | undefined>, key: string) {
  const value = query[key];

  if (Array.isArray(value)) {
    return value[0];
  }

  return value;
}

function readString(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toJsonObject(value: Record<string, unknown>): JsonObject {
  const jsonObject: JsonObject = {};

  for (const [key, item] of Object.entries(value)) {
    jsonObject[key] = toJsonValue(item);
  }

  return jsonObject;
}

function toJsonValue(value: unknown): JsonValue {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => toJsonValue(item));
  }

  if (isRecord(value)) {
    return toJsonObject(value);
  }

  return null;
}

function findContactName(contacts: unknown[], phone: string) {
  for (const contact of contacts) {
    if (!isRecord(contact)) {
      continue;
    }

    const waId = readString(contact.wa_id);

    if (waId !== phone || !isRecord(contact.profile)) {
      continue;
    }

    return readString(contact.profile.name);
  }

  return undefined;
}

function parseTimestamp(timestamp?: string) {
  if (!timestamp) {
    return undefined;
  }

  const numeric = Number(timestamp);

  if (!Number.isFinite(numeric)) {
    return undefined;
  }

  return new Date(numeric * 1000);
}

function automationBlockedReason(lead: LeadEntity) {
  if (!lead.automationEnabled) {
    return 'Automation disabled for this lead.';
  }

  if (lead.status === LeadStatus.WAITING_HUMAN) {
    return 'Lead is waiting for human support.';
  }

  if (lead.needsHuman) {
    return 'Lead is marked as needing human support.';
  }

  return 'Automation blocked.';
}
