import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../defaults';
import { ApplyPilotLLMError, generateBatchedAnswers } from '../llm';
import { SAMPLE_PROFILE } from '../sample-data';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe('LLM Client (Mocked fetch)', () => {
  it('fails immediately with MISSING_API_KEY when no key is set', async () => {
    await expect(
      generateBatchedAnswers({
        settings: { ...DEFAULT_SETTINGS, provider: 'gemini', geminiApiKey: '' },
        profile: SAMPLE_PROFILE,
        jd: null,
        questions: [{ fieldId: 'ap_1', label: 'Why us?' }],
      }),
    ).rejects.toMatchObject({ code: 'MISSING_API_KEY' });
  });

  it('throws INVALID_API_KEY on HTTP 401 without retrying', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { message: 'Invalid API key' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock;

    try {
      await generateBatchedAnswers({
        settings: { ...DEFAULT_SETTINGS, provider: 'openai', openaiApiKey: 'sk-bad' },
        profile: SAMPLE_PROFILE,
        jd: null,
        questions: [{ fieldId: 'ap_1', label: 'Why us?' }],
      });
      expect.unreachable('Should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ApplyPilotLLMError);
      expect((err as ApplyPilotLLMError).code).toBe('INVALID_API_KEY');
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }
  });

  it('retries HTTP 429 and succeeds on next attempt', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response('Rate limited', {
          status: 429,
          headers: { 'retry-after': '0.01' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [{ text: '{"ap_1":"Cut p95 latency to 210ms at CloudPulse."}' }],
                },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );
    globalThis.fetch = fetchMock;

    const result = await generateBatchedAnswers({
      settings: { ...DEFAULT_SETTINGS, provider: 'gemini', geminiApiKey: 'AIza-test' },
      profile: SAMPLE_PROFILE,
      jd: null,
      questions: [{ fieldId: 'ap_1', label: 'Best achievement?' }],
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.answers.ap_1).toContain('210ms');
    expect(result.provider).toBe('gemini');
  });

  it('returns BAD_JSON when model returns non-JSON output', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Sorry, I cannot output JSON right now.' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await expect(
      generateBatchedAnswers({
        settings: { ...DEFAULT_SETTINGS, provider: 'openai', openaiApiKey: 'sk-test' },
        profile: SAMPLE_PROFILE,
        jd: null,
        questions: [{ fieldId: 'ap_1', label: 'Why us?' }],
      }),
    ).rejects.toMatchObject({ code: 'BAD_JSON' });
  });

  it('truncates answers exceeding maxLength attribute', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  ap_1: 'At CloudPulse Labs I rebuilt the real-time telemetry dashboard with React and WebSockets. It dropped p95 latency from 2.4s to 210ms across 40k daily active users.',
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const res = await generateBatchedAnswers({
      settings: { ...DEFAULT_SETTINGS, provider: 'openai', openaiApiKey: 'sk-test' },
      profile: SAMPLE_PROFILE,
      jd: null,
      questions: [{ fieldId: 'ap_1', label: 'Highlight', maxLength: 90 }],
    });

    expect(res.answers.ap_1!.length).toBeLessThanOrEqual(90);
  });
});
