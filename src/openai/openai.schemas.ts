import { z } from 'zod';
import { messageIntentValues } from '../common/constants/intents';
import { LeadStatus, MessageIntent } from '../database/database.enums';

export const preferredModalityValues = ['online', 'presencial', 'unknown'] as const;
export const riskLevelValues = ['low', 'medium', 'high'] as const;
export const leadStatusValues = [
  'NEW',
  'QUALIFYING',
  'QUALIFIED',
  'WAITING_HUMAN',
  'SCHEDULE_INTEREST',
  'SCHEDULED',
  'LOST',
  'BLOCKED',
] as const;

export const intentClassificationSchema = z.object({
  intent: z.nativeEnum(MessageIntent),
  confidence: z.number().min(0).max(1),
  painPoint: z.string(),
  serviceInterest: z.string(),
  preferredModality: z.enum(preferredModalityValues),
  needsHuman: z.boolean(),
  riskLevel: z.enum(riskLevelValues),
  summary: z.string(),
});

export const generatedReplySchema = z.object({
  reply: z.string().min(1),
  nextStatus: z.nativeEnum(LeadStatus),
  needsHuman: z.boolean(),
  handoffReason: z.string(),
  suggestedService: z.string(),
});

export type IntentClassification = z.infer<typeof intentClassificationSchema>;
export type GeneratedReply = z.infer<typeof generatedReplySchema>;

export const classificationJsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    intent: {
      type: 'string',
      enum: messageIntentValues,
    },
    confidence: {
      type: 'number',
      minimum: 0,
      maximum: 1,
    },
    painPoint: {
      type: 'string',
    },
    serviceInterest: {
      type: 'string',
    },
    preferredModality: {
      type: 'string',
      enum: preferredModalityValues,
    },
    needsHuman: {
      type: 'boolean',
    },
    riskLevel: {
      type: 'string',
      enum: riskLevelValues,
    },
    summary: {
      type: 'string',
    },
  },
  required: [
    'intent',
    'confidence',
    'painPoint',
    'serviceInterest',
    'preferredModality',
    'needsHuman',
    'riskLevel',
    'summary',
  ],
} as const;

export const generatedReplyJsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    reply: {
      type: 'string',
    },
    nextStatus: {
      type: 'string',
      enum: leadStatusValues,
    },
    needsHuman: {
      type: 'boolean',
    },
    handoffReason: {
      type: 'string',
    },
    suggestedService: {
      type: 'string',
    },
  },
  required: ['reply', 'nextStatus', 'needsHuman', 'handoffReason', 'suggestedService'],
} as const;
