import { ConfigService } from '@nestjs/config';
import { ForbiddenException } from '@nestjs/common';
import { WhatsappService } from './whatsapp.service';
import { LeadService } from '../leads/leads.service';
import { ConversationService } from '../conversations/conversation.service';
import { OpenAiService } from '../openai/openai.service';
import { LeadStatus, MessageIntent } from '../database/database.enums';
import { LeadEntity } from '../database/entities';

const now = new Date('2026-06-01T12:00:00.000Z');

const baseLead = createLead();

function createLead(overrides: Partial<LeadEntity> = {}) {
  return Object.assign(new LeadEntity(), {
    id: 'lead_1',
    name: 'Maria',
    phone: '5511999999999',
    status: LeadStatus.NEW,
    intent: null,
    serviceInterest: null,
    painPoint: null,
    preferredModality: null,
    source: 'whatsapp',
    automationEnabled: true,
    needsHuman: false,
    lastMessageAt: null,
    createdAt: now,
    updatedAt: now,
    messages: [],
    handoffs: [],
    automationLogs: [],
    ...overrides,
  });
}

function createPayload(messageId = 'wamid.test', text = 'Oi') {
  return {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'waba-id',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              contacts: [
                {
                  wa_id: '5511999999999',
                  profile: {
                    name: 'Maria',
                  },
                },
              ],
              messages: [
                {
                  from: '5511999999999',
                  id: messageId,
                  timestamp: '1780315200',
                  type: 'text',
                  text: {
                    body: text,
                  },
                },
              ],
            },
          },
        ],
      },
    ],
  };
}

function createService(lead: LeadEntity = baseLead) {
  const configService = {
    get: jest.fn((key: string) => {
      const values: Record<string, string> = {
        META_VERIFY_TOKEN: 'verify-token',
        META_API_VERSION: 'v24.0',
        META_ACCESS_TOKEN: 'meta-token',
        META_PHONE_NUMBER_ID: 'phone-number-id',
      };
      return values[key];
    }),
  } as unknown as ConfigService;

  const leadService = {
    findOrCreateByPhone: jest.fn().mockResolvedValue(lead),
    updateLeadFromClassification: jest.fn().mockResolvedValue(lead),
    applyReplyOutcome: jest.fn().mockResolvedValue(lead),
    markNeedsHuman: jest.fn().mockResolvedValue({
      ...lead,
      status: LeadStatus.WAITING_HUMAN,
      automationEnabled: false,
      needsHuman: true,
    }),
    logAutomationEvent: jest.fn().mockResolvedValue(undefined),
  };

  const conversationService = {
    saveInboundMessage: jest.fn().mockResolvedValue(undefined),
    saveOutboundMessage: jest.fn().mockResolvedValue(undefined),
    updateMessageIntentByExternalId: jest.fn().mockResolvedValue(undefined),
    getRecentContext: jest.fn().mockResolvedValue([]),
    isDuplicateMessage: jest.fn().mockResolvedValue(false),
  };

  const openAiService = {
    classifyIntent: jest.fn().mockResolvedValue({
      intent: 'GREETING',
      confidence: 0.9,
      painPoint: '',
      serviceInterest: '',
      preferredModality: 'unknown',
      needsHuman: false,
      riskLevel: 'low',
      summary: 'Saudacao.',
    }),
    generateReply: jest.fn().mockResolvedValue({
      reply: 'Olá! Como posso te ajudar?',
      nextStatus: LeadStatus.QUALIFYING,
      needsHuman: false,
      handoffReason: '',
      suggestedService: '',
    }),
  };

  const service = new WhatsappService(
    configService,
    leadService as unknown as LeadService,
    conversationService as unknown as ConversationService,
    openAiService as unknown as OpenAiService,
  );

  const sendTextMessageMock = jest.spyOn(service, 'sendTextMessage').mockResolvedValue({
    messages: [{ id: 'wamid.outbound' }],
  });
  const markMessageAsReadMock = jest
    .spyOn(service, 'markMessageAsRead')
    .mockResolvedValue(undefined);

  return {
    service,
    sendTextMessageMock,
    markMessageAsReadMock,
    leadService,
    conversationService,
    openAiService,
  };
}

describe('WhatsappService', () => {
  it('verifies the Meta webhook challenge', () => {
    const { service } = createService();

    const challenge = service.verifyWebhook({
      'hub.mode': 'subscribe',
      'hub.verify_token': 'verify-token',
      'hub.challenge': 'challenge-123',
    });

    expect(challenge).toBe('challenge-123');
  });

  it('rejects an invalid Meta verify token', () => {
    const { service } = createService();

    expect(() =>
      service.verifyWebhook({
        'hub.mode': 'subscribe',
        'hub.verify_token': 'wrong',
        'hub.challenge': 'challenge-123',
      }),
    ).toThrow(ForbiddenException);
  });

  it('extracts phone, name, text and external message id from a Cloud API payload', () => {
    const { service } = createService();
    const parsed = service.parseIncomingMessage(createPayload());

    expect(parsed).toMatchObject({
      externalMessageId: 'wamid.test',
      phone: '5511999999999',
      name: 'Maria',
      text: 'Oi',
      messageType: 'text',
    });
  });

  it('does not call OpenAI or send a reply when automationEnabled=false', async () => {
    const disabledLead = createLead({
      automationEnabled: false,
    });
    const { service, openAiService, sendTextMessageMock } = createService(disabledLead);

    const result = await service.handleIncomingWebhook(createPayload('wamid.disabled'));

    expect(result.results[0]).toMatchObject({ status: 'blocked' });
    expect(openAiService.classifyIntent).not.toHaveBeenCalled();
    expect(sendTextMessageMock).not.toHaveBeenCalled();
  });

  it('does not call OpenAI or send a reply when status=WAITING_HUMAN', async () => {
    const waitingLead = createLead({
      status: LeadStatus.WAITING_HUMAN,
      needsHuman: true,
    });
    const { service, openAiService, sendTextMessageMock } = createService(waitingLead);

    const result = await service.handleIncomingWebhook(createPayload('wamid.waiting'));

    expect(result.results[0]).toMatchObject({ status: 'blocked' });
    expect(openAiService.classifyIntent).not.toHaveBeenCalled();
    expect(sendTextMessageMock).not.toHaveBeenCalled();
  });

  it('processes a simulated text message end-to-end with mocked dependencies', async () => {
    const { service, conversationService, openAiService, sendTextMessageMock } = createService();

    const result = await service.handleIncomingWebhook(createPayload('wamid.processed'));

    expect(result.results[0]).toMatchObject({
      status: 'processed',
      intent: MessageIntent.GREETING,
    });
    expect(conversationService.saveInboundMessage).toHaveBeenCalled();
    expect(openAiService.classifyIntent).toHaveBeenCalled();
    expect(sendTextMessageMock).toHaveBeenCalledWith('5511999999999', 'Olá! Como posso te ajudar?');
    expect(conversationService.saveOutboundMessage).toHaveBeenCalled();
  });
});
