import { ConfigService } from '@nestjs/config';
import { OpenAiService } from './openai.service';

describe('OpenAiService', () => {
  const configService = {
    get: jest.fn((key: string) => {
      const values: Record<string, string> = {
        OPENAI_API_KEY: 'test-key',
        OPENAI_MODEL: 'gpt-test',
      };
      return values[key];
    }),
  } as unknown as ConfigService;

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('parses a mocked structured classification response', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          output_text: JSON.stringify({
            intent: 'GREETING',
            confidence: 0.92,
            painPoint: '',
            serviceInterest: '',
            preferredModality: 'unknown',
            needsHuman: false,
            riskLevel: 'low',
            summary: 'Cliente cumprimentou.',
          }),
        }),
    } as Response);

    const service = new OpenAiService(configService);
    const result = await service.classifyIntent('oi', []);

    expect(result.intent).toBe('GREETING');
    expect(result.needsHuman).toBe(false);
    expect(global.fetch).toHaveBeenCalledWith(
      'https://api.openai.com/v1/responses',
      expect.objectContaining({
        method: 'POST',
      }),
    );
  });
});
