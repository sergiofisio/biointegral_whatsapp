import { MessageIntent } from '../database/database.enums';
import { evaluateHandoff } from './handoff-policy';
import { IntentClassification } from '../openai/openai.schemas';

const baseClassification: IntentClassification = {
  intent: MessageIntent.GREETING,
  confidence: 0.9,
  painPoint: '',
  serviceInterest: '',
  preferredModality: 'unknown',
  needsHuman: false,
  riskLevel: 'low',
  summary: 'Saudacao simples.',
};

describe('evaluateHandoff', () => {
  it('marks low-confidence classifications for human handoff', () => {
    const decision = evaluateHandoff({
      classification: {
        ...baseClassification,
        confidence: 0.4,
      },
      messageText: 'nao sei explicar',
    });

    expect(decision.shouldHandoff).toBe(true);
    expect(decision.reason).toContain('0.6');
  });

  it('marks explicit human requests for human handoff', () => {
    const decision = evaluateHandoff({
      classification: {
        ...baseClassification,
        intent: MessageIntent.HUMAN_REQUEST,
      },
      messageText: 'quero falar com uma pessoa',
    });

    expect(decision.shouldHandoff).toBe(true);
  });

  it('marks media messages for human handoff in the MVP', () => {
    const decision = evaluateHandoff({
      classification: baseClassification,
      messageType: 'audio',
    });

    expect(decision.shouldHandoff).toBe(true);
    expect(decision.reason).toContain('MVP');
  });

  it('marks sensitive medical or legal questions for human handoff', () => {
    const decision = evaluateHandoff({
      classification: baseClassification,
      messageText: 'posso parar meu remédio depois da sessão?',
    });

    expect(decision.shouldHandoff).toBe(true);
    expect(decision.reason).toContain('medica grave');
  });
});
