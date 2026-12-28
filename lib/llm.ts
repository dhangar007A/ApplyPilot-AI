import type {
  AppSettings,
  CachedJD,
  MasterProfile,
  OpenEndedQuestionPayload,
} from './schemas';
import {
  buildBatchUserPrompt,
  buildSystemPrompt,
  enforceMaxLength,
  extractJsonObject,
} from './prompts';

export type LLMErrorCode =
  | 'MISSING_API_KEY'
  | 'INVALID_API_KEY'
  | 'RATE_LIMIT'
  | 'NETWORK_ERROR'
  | 'API_ERROR'
  | 'BAD_JSON';

export class ApplyPilotLLMError extends Error {
  code: LLMErrorCode;
  status?: number;
  retryable: boolean;

  constructor(code: LLMErrorCode, message: string, options?: { status?: number; retryable?: boolean }) {
    super(message);
    this.name = 'ApplyPilotLLMError';
    this.code = code;
    this.status = options?.status;
    this.retryable = options?.retryable ?? false;
  }
}

export interface BatchAnswerResult {
  answers: Record<string, string>;
  modelUsed: string;
  provider: 'gemini' | 'openai';
  latencyMs: number;
}

const MAX_RETRIES = 2;
const BASE_BACKOFF_MS = 1000;
const REQUEST_TIMEOUT_MS = 25000;
const MAX_RETRY_AFTER_MS = 8000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getRetryDelayMs(res: Response, attempt: number): number {
  const retryAfter = res.headers.get('retry-after');
  if (retryAfter) {
    const secs = Number(retryAfter);
    if (!Number.isNaN(secs) && secs > 0) {
      return Math.min(MAX_RETRY_AFTER_MS, secs * 1000);
    }
  }
  const jitter = Math.floor(Math.random() * 250);
  return Math.min(MAX_RETRY_AFTER_MS, BASE_BACKOFF_MS * Math.pow(2, attempt) + jitter);
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApplyPilotLLMError(
        'NETWORK_ERROR',
        `Request timed out after ${Math.round(REQUEST_TIMEOUT_MS / 1000)}s. Please try again or switch to a faster model.`,
        { retryable: true },
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchWithBackoff(url: string, init: RequestInit): Promise<Response> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await fetchWithTimeout(url, init);
      if (response.ok) return response;

      if (response.status === 401 || response.status === 403) {
        let bodyMsg = '';
        try {
          const j = (await response.json()) as { error?: { message?: string } };
          bodyMsg = j?.error?.message ?? '';
        } catch {
          // ignore
        }
        throw new ApplyPilotLLMError(
          'INVALID_API_KEY',
          bodyMsg
            ? `API key rejected (${response.status}): ${bodyMsg}`
            : `API key rejected (HTTP ${response.status}). Check your key in Settings.`,
          { status: response.status, retryable: false },
        );
      }

      if (response.status === 429) {
        if (attempt < MAX_RETRIES) {
          await sleep(getRetryDelayMs(response, attempt));
          continue;
        }
        throw new ApplyPilotLLMError(
          'RATE_LIMIT',
          'Rate limit hit (HTTP 429) after multiple retries. Wait 30 seconds or switch to Gemini 2.5 Flash-Lite / GPT-4o mini.',
          { status: 429, retryable: true },
        );
      }

      if (response.status >= 500 && attempt < MAX_RETRIES) {
        await sleep(getRetryDelayMs(response, attempt));
        continue;
      }

      let errorDetail = `HTTP ${response.status}`;
      try {
        const errJson = (await response.json()) as { error?: { message?: string } };
        if (errJson?.error?.message) errorDetail = errJson.error.message;
      } catch {
        // ignore
      }
      throw new ApplyPilotLLMError('API_ERROR', `Provider error: ${errorDetail}`, {
        status: response.status,
      });
    } catch (err) {
      if (err instanceof ApplyPilotLLMError) throw err;
      lastError = err;
      if (attempt < MAX_RETRIES) {
        await sleep(BASE_BACKOFF_MS * Math.pow(2, attempt));
        continue;
      }
    }
  }

  throw new ApplyPilotLLMError(
    'NETWORK_ERROR',
    `Network request failed: ${lastError instanceof Error ? lastError.message : 'Check your internet connection.'}`,
    { retryable: true },
  );
}

async function callGemini(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
}): Promise<string> {
  const modelId = params.model.trim() || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(params.apiKey.trim())}`;

  const body = {
    system_instruction: {
      parts: [{ text: params.systemPrompt }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: params.userPrompt }],
      },
    ],
    generationConfig: {
      temperature: params.temperature ?? 0.35,
      responseMimeType: 'application/json',
    },
  };

  const response = await fetchWithBackoff(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
  };

  const text = data.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? '')
    .join('')
    .trim();

  if (!text) {
    throw new ApplyPilotLLMError(
      'BAD_JSON',
      `Gemini returned an empty response (${data.candidates?.[0]?.finishReason || 'unknown'}).`,
    );
  }
  return text;
}

async function callOpenAI(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
}): Promise<string> {
  const modelId = params.model.trim() || 'gpt-4o-mini';
  const url = 'https://api.openai.com/v1/chat/completions';

  const body = {
    model: modelId,
    temperature: params.temperature ?? 0.35,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: params.systemPrompt },
      { role: 'user', content: params.userPrompt },
    ],
  };

  const response = await fetchWithBackoff(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey.trim()}`,
    },
    body: JSON.stringify(body),
  });

  const data = (await response.json()) as {
    choices?: Array<{
      message?: { content?: string };
      finish_reason?: string;
    }>;
  };

  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) {
    throw new ApplyPilotLLMError(
      'BAD_JSON',
      `OpenAI returned an empty response (${data.choices?.[0]?.finish_reason || 'unknown'}).`,
    );
  }
  return text;
}

export function getActiveApiKeyAndModel(settings: AppSettings): {
  provider: 'gemini' | 'openai';
  apiKey: string;
  model: string;
} {
  if (settings.provider === 'openai') {
    return {
      provider: 'openai',
      apiKey: settings.openaiApiKey.trim(),
      model: settings.openaiModel.trim() || 'gpt-4o-mini',
    };
  }
  return {
    provider: 'gemini',
    apiKey: settings.geminiApiKey.trim(),
    model: settings.geminiModel.trim() || 'gemini-2.5-flash',
  };
}

export async function generateBatchedAnswers(params: {
  settings: AppSettings;
  profile: MasterProfile;
  jd: CachedJD | null;
  questions: OpenEndedQuestionPayload[];
  extraInstruction?: string;
  temperature?: number;
}): Promise<BatchAnswerResult> {
  const { provider, apiKey, model } = getActiveApiKeyAndModel(params.settings);
  if (!apiKey) {
    throw new ApplyPilotLLMError(
      'MISSING_API_KEY',
      `Missing ${provider === 'gemini' ? 'Gemini' : 'OpenAI'} API key. Add it in the Settings tab to generate AI answers.`,
    );
  }

  if (params.questions.length === 0) {
    return { answers: {}, modelUsed: model, provider, latencyMs: 0 };
  }

  const systemPrompt = buildSystemPrompt(params.settings);
  const userPrompt = buildBatchUserPrompt({
    profile: params.profile,
    jd: params.jd,
    questions: params.questions,
    settings: params.settings,
    extraInstruction: params.extraInstruction,
  });

  const startedAt = Date.now();
  const rawText =
    provider === 'gemini'
      ? await callGemini({ apiKey, model, systemPrompt, userPrompt, temperature: params.temperature })
      : await callOpenAI({ apiKey, model, systemPrompt, userPrompt, temperature: params.temperature });

  let parsedMap: Record<string, string>;
  try {
    parsedMap = extractJsonObject(rawText);
  } catch (err) {
    throw new ApplyPilotLLMError(
      'BAD_JSON',
      err instanceof Error ? err.message : 'Failed to parse JSON response from model.',
    );
  }

  const answers: Record<string, string> = {};
  for (const q of params.questions) {
    const rawAns = parsedMap[q.fieldId];
    if (typeof rawAns === 'string' && rawAns.trim()) {
      answers[q.fieldId] = enforceMaxLength(rawAns, q.maxLength);
    }
  }

  return {
    answers,
    modelUsed: model,
    provider,
    latencyMs: Date.now() - startedAt,
  };
}

export async function testApiConnection(settings: AppSettings): Promise<{ ok: boolean; message: string; model: string }> {
  const { provider, apiKey, model } = getActiveApiKeyAndModel(settings);
  if (!apiKey) {
    return { ok: false, message: `Please paste your ${provider === 'gemini' ? 'Gemini' : 'OpenAI'} API key first.`, model };
  }

  const systemPrompt = 'Reply with valid JSON: {"status":"ok"}.';
  const userPrompt = 'Health check. Return {"status":"ok"}.';
  const started = Date.now();

  if (provider === 'gemini') {
    await callGemini({ apiKey, model, systemPrompt, userPrompt, temperature: 0 });
  } else {
    await callOpenAI({ apiKey, model, systemPrompt, userPrompt, temperature: 0 });
  }

  return {
    ok: true,
    message: `Connected to ${model} in ${Date.now() - started}ms.`,
    model,
  };
}

export async function callStructuredLLMJson(params: {
  settings: AppSettings;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
}): Promise<{ text: string; modelUsed: string; provider: 'gemini' | 'openai'; latencyMs: number }> {
  const { provider, apiKey, model } = getActiveApiKeyAndModel(params.settings);
  if (!apiKey) {
    throw new ApplyPilotLLMError(
      'MISSING_API_KEY',
      `Missing ${provider === 'gemini' ? 'Gemini' : 'OpenAI'} API key. Add it in the Settings tab first.`,
    );
  }
  const startedAt = Date.now();
  const text =
    provider === 'gemini'
      ? await callGemini({
          apiKey,
          model,
          systemPrompt: params.systemPrompt,
          userPrompt: params.userPrompt,
          temperature: params.temperature ?? 0.25,
        })
      : await callOpenAI({
          apiKey,
          model,
          systemPrompt: params.systemPrompt,
          userPrompt: params.userPrompt,
          temperature: params.temperature ?? 0.25,
        });
  return { text, modelUsed: model, provider, latencyMs: Date.now() - startedAt };
}
