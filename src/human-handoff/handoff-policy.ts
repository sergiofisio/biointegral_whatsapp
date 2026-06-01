import { ConversationContextItem } from '../conversations/conversation.types';
import { MessageIntent } from '../database/database.enums';
import { IntentClassification } from '../openai/openai.schemas';

export type HandoffDecision = {
  shouldHandoff: boolean;
  reason?: string;
};

type HandoffPolicyInput = {
  classification: IntentClassification;
  messageText?: string;
  messageType?: string;
  conversationContext?: ConversationContextItem[];
};

const priceTerms = /\b(preco|preço|valor|valores|quanto|custa|custo)\b/i;
const diagnosticTerms = /\b(diagnostico|diagnóstico|me diagnostica|o que eu tenho|qual doença)\b/i;
const sensitiveSpecificTerms =
  /\b(juridico|jurídico|advogado|processo|laudo|exame|remedio|remédio|medicacao|medicação|dosagem|cancer|câncer|autoimune|parar tratamento|parar o tratamento|emergencia medica|emergência médica)\b/i;
const specificScheduleTerms =
  /\b(hoje|amanha|amanhã|segunda|terca|terça|quarta|quinta|sexta|sabado|sábado|domingo|\d{1,2}h|\d{1,2}:\d{2})\b/i;

export function evaluateHandoff(input: HandoffPolicyInput): HandoffDecision {
  const {
    classification,
    messageText = '',
    messageType = 'text',
    conversationContext = [],
  } = input;

  if (messageType !== 'text') {
    return {
      shouldHandoff: true,
      reason: 'Cliente enviou midia; o MVP processa apenas texto.',
    };
  }

  if (classification.needsHuman) {
    return {
      shouldHandoff: true,
      reason: 'Classificacao indicou necessidade de atendimento humano.',
    };
  }

  if (classification.riskLevel === 'high') {
    return {
      shouldHandoff: true,
      reason: 'Mensagem com risco emocional alto ou emergencia.',
    };
  }

  if (classification.confidence < 0.6) {
    return {
      shouldHandoff: true,
      reason: 'Confianca da classificacao abaixo de 0.6.',
    };
  }

  if (
    classification.intent === MessageIntent.HUMAN_REQUEST ||
    classification.intent === MessageIntent.COMPLAINT ||
    classification.intent === MessageIntent.EMERGENCY
  ) {
    return {
      shouldHandoff: true,
      reason: `Intencao ${classification.intent} exige atendimento humano.`,
    };
  }

  if (diagnosticTerms.test(messageText)) {
    return {
      shouldHandoff: true,
      reason: 'Cliente pediu diagnostico ou avaliacao clinica especifica.',
    };
  }

  if (sensitiveSpecificTerms.test(messageText)) {
    return {
      shouldHandoff: true,
      reason: 'Cliente trouxe pergunta juridica, medica grave ou extremamente especifica.',
    };
  }

  if (
    classification.intent === MessageIntent.PRICE &&
    isPriceInsistence(messageText, conversationContext)
  ) {
    return {
      shouldHandoff: true,
      reason: 'Cliente insistiu em preco; encaminhar para equipe.',
    };
  }

  if (
    classification.intent === MessageIntent.SCHEDULE &&
    specificScheduleTerms.test(normalizeText(messageText))
  ) {
    return {
      shouldHandoff: true,
      reason: 'Cliente pediu horario especifico sem integracao com agenda.',
    };
  }

  return { shouldHandoff: false };
}

function isPriceInsistence(messageText: string, conversationContext: ConversationContextItem[]) {
  const normalizedMessage = normalizeText(messageText);

  if (!priceTerms.test(normalizedMessage)) {
    return false;
  }

  return conversationContext.some((message) => {
    const normalizedContent = normalizeText(message.content);
    return (
      priceTerms.test(normalizedContent) ||
      normalizedContent.includes('necessidade principal') ||
      normalizedContent.includes('melhor formato')
    );
  });
}

function normalizeText(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}
