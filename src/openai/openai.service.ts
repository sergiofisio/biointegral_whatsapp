import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConversationContextItem } from '../conversations/conversation.types';
import { LeadStatus, MessageIntent } from '../database/database.enums';
import { LeadEntity } from '../database/entities';
import { biointegralAssistantPrompt, conversationFlowsPrompt } from './openai.prompts';
import {
  classificationJsonSchema,
  GeneratedReply,
  generatedReplyJsonSchema,
  generatedReplySchema,
  IntentClassification,
  intentClassificationSchema,
} from './openai.schemas';
import { ZodSchema } from 'zod';

type ResponsesApiOutput = {
  output_text?: string;
  output?: Array<{
    content?: Array<{
      type?: string;
      text?: string;
    }>;
  }>;
};

@Injectable()
export class OpenAiService {
  private readonly logger = new Logger(OpenAiService.name);

  constructor(private readonly configService: ConfigService) {}

  async classifyIntent(
    message: string,
    conversationContext: ConversationContextItem[],
  ): Promise<IntentClassification> {
    try {
      return await this.createStructuredResponse(
        'biointegral_intent_classification',
        classificationJsonSchema,
        intentClassificationSchema,
        [
          {
            role: 'system',
            content:
              'Classifique mensagens de WhatsApp da Biointegral Saúde. Responda somente no JSON estruturado solicitado. Nunca diagnostique. Marque needsHuman em risco, reclamação, pedido humano, diagnóstico ou baixa confiança.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              message,
              recentContext: serializeContext(conversationContext),
              allowedIntents: classificationJsonSchema.properties.intent.enum,
            }),
          },
        ],
        450,
      );
    } catch (error) {
      this.logger.warn({ message: 'OpenAI classification failed', error: safeErrorMessage(error) });
      return {
        intent: MessageIntent.UNKNOWN,
        confidence: 0,
        painPoint: '',
        serviceInterest: '',
        preferredModality: 'unknown',
        needsHuman: true,
        riskLevel: 'medium',
        summary: 'Falha ao classificar mensagem automaticamente.',
      };
    }
  }

  async generateReply(input: {
    lead: LeadEntity;
    message: string;
    intent: IntentClassification;
    conversationContext: ConversationContextItem[];
  }): Promise<GeneratedReply> {
    if (input.intent.riskLevel === 'high') {
      return {
        reply:
          'Eu sinto muito que você esteja passando por isso. Neste momento, é importante que você não fique sozinha(o) e procure ajuda imediata. Vou sinalizar sua mensagem para atendimento humano, mas se houver risco agora, procure um serviço de emergência da sua cidade ou alguém de confiança imediatamente.',
        nextStatus: LeadStatus.WAITING_HUMAN,
        needsHuman: true,
        handoffReason: 'Risco emocional alto ou emergência.',
        suggestedService: '',
      };
    }

    try {
      return await this.createStructuredResponse(
        'biointegral_generated_reply',
        generatedReplyJsonSchema,
        generatedReplySchema,
        [
          {
            role: 'system',
            content: `${biointegralAssistantPrompt}\n\n${conversationFlowsPrompt}\n\nResponda no JSON estruturado. O campo reply deve ser curto, natural para WhatsApp, sem prometer cura e com no máximo uma pergunta.`,
          },
          {
            role: 'user',
            content: JSON.stringify({
              lead: {
                id: input.lead.id,
                status: input.lead.status,
                intent: input.lead.intent,
                painPoint: input.lead.painPoint,
                serviceInterest: input.lead.serviceInterest,
                preferredModality: input.lead.preferredModality,
              },
              message: input.message,
              classification: input.intent,
              recentContext: serializeContext(input.conversationContext),
            }),
          },
        ],
        600,
      );
    } catch (error) {
      this.logger.warn({
        message: 'OpenAI reply generation failed',
        error: safeErrorMessage(error),
      });
      return this.generateFallbackReply();
    }
  }

  generateFallbackReply(): GeneratedReply {
    return {
      reply:
        'Obrigada por compartilhar. Para eu te orientar com mais cuidado, você procura ajuda para algo mais físico, emocional ou os dois?',
      nextStatus: LeadStatus.QUALIFYING,
      needsHuman: false,
      handoffReason: '',
      suggestedService: '',
    };
  }

  private async createStructuredResponse<T>(
    name: string,
    jsonSchema: unknown,
    schema: ZodSchema<T>,
    input: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
    maxOutputTokens: number,
  ): Promise<T> {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    const model = this.configService.get<string>('OPENAI_MODEL');

    if (!apiKey || !model) {
      throw new Error('OpenAI configuration is missing');
    }

    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        input,
        max_output_tokens: maxOutputTokens,
        text: {
          format: {
            type: 'json_schema',
            name,
            strict: true,
            schema: jsonSchema,
          },
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI request failed with status ${response.status}`);
    }

    const data = (await response.json()) as ResponsesApiOutput;
    const text = extractOutputText(data);
    const parsed = JSON.parse(text) as unknown;

    return schema.parse(parsed);
  }
}

function extractOutputText(data: ResponsesApiOutput) {
  if (typeof data.output_text === 'string') {
    return data.output_text;
  }

  for (const outputItem of data.output ?? []) {
    for (const contentItem of outputItem.content ?? []) {
      if (typeof contentItem.text === 'string') {
        return contentItem.text;
      }
    }
  }

  throw new Error('OpenAI response did not include output text');
}

function serializeContext(context: ConversationContextItem[]) {
  return context.map((item) => ({
    role: item.role,
    direction: item.direction,
    intent: item.intent,
    content: item.content.slice(0, 800),
    createdAt: item.createdAt.toISOString(),
  }));
}

function safeErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Unknown error';
}
