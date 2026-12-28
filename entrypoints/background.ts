import { defineBackground } from 'wxt/utils/define-background';
import {
  ApplyPilotLLMError,
  callStructuredLLMJson,
  generateBatchedAnswers,
  testApiConnection,
} from '@/lib/llm';
import type {
  BackgroundMessage,
  GenerateAnswersResponse,
  OutreachResponse,
  ParseResumeResponse,
} from '@/lib/messaging';
import { BANNED_CLICHES, extractJsonObject, formatProfileContext } from '@/lib/prompts';
import {
  parseResumeJsonToProfile,
  RESUME_PARSER_SYSTEM_PROMPT,
} from '@/lib/resume-parser';
import { getCachedJD, getProfile, getSettings } from '@/lib/storage';

export default defineBackground(() => {
  // Open Side Panel directly when user clicks the extension icon
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: true })
      .catch(() => {
        // Ignore on older Chrome builds
      });
  }

  // Keyboard shortcut (Alt+Shift+F) to open side panel and autofill active tab
  chrome.commands?.onCommand?.addListener(async (command) => {
    if (command !== 'autofill-active-tab') return;
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) return;
    if (chrome.sidePanel?.open) {
      chrome.sidePanel.open({ tabId: tab.id }).catch(() => {});
    }
    try {
      await chrome.tabs.sendMessage(tab.id, { type: 'RUN_AUTOFILL' });
    } catch {
      // Content script not injected yet on generic site
      if (tab.url && !tab.url.startsWith('chrome://')) {
        await chrome.scripting
          .executeScript({
            target: { tabId: tab.id, allFrames: false },
            files: ['content-scripts/content.js'],
          })
          .catch(() => {});
        await new Promise((r) => setTimeout(r, 100));
        await chrome.tabs.sendMessage(tab.id, { type: 'RUN_AUTOFILL' }).catch(() => {});
      }
    }
  });

  chrome.runtime.onMessage.addListener((rawMessage: BackgroundMessage, _sender, sendResponse) => {
    const handle = async (): Promise<unknown> => {
      if (!rawMessage || typeof rawMessage !== 'object' || !('type' in rawMessage)) {
        return { ok: false, error: 'Invalid message payload.' };
      }

      switch (rawMessage.type) {
        case 'GENERATE_ANSWERS': {
          try {
            const [settings, profile, jd] = await Promise.all([
              getSettings(),
              getProfile(),
              getCachedJD(),
            ]);

            const result = await generateBatchedAnswers({
              settings,
              profile,
              jd,
              questions: rawMessage.questions,
              extraInstruction: rawMessage.extraInstruction,
            });

            return {
              ok: true,
              answers: result.answers,
              modelUsed: result.modelUsed,
              provider: result.provider,
              latencyMs: result.latencyMs,
            } satisfies GenerateAnswersResponse;
          } catch (err) {
            if (err instanceof ApplyPilotLLMError) {
              return {
                ok: false,
                error: err.message,
                errorCode: err.code,
              } satisfies GenerateAnswersResponse;
            }
            return {
              ok: false,
              error: err instanceof Error ? err.message : 'Unexpected LLM generation error.',
              errorCode: 'API_ERROR',
            } satisfies GenerateAnswersResponse;
          }
        }

        case 'REGENERATE_SINGLE': {
          try {
            const [settings, profile, jd] = await Promise.all([
              getSettings(),
              getProfile(),
              getCachedJD(),
            ]);

            const result = await generateBatchedAnswers({
              settings,
              profile,
              jd,
              questions: [rawMessage.question],
              extraInstruction: rawMessage.extraInstruction,
              temperature: 0.55,
            });

            return {
              ok: true,
              answers: result.answers,
              modelUsed: result.modelUsed,
              provider: result.provider,
              latencyMs: result.latencyMs,
            } satisfies GenerateAnswersResponse;
          } catch (err) {
            if (err instanceof ApplyPilotLLMError) {
              return {
                ok: false,
                error: err.message,
                errorCode: err.code,
              } satisfies GenerateAnswersResponse;
            }
            return {
              ok: false,
              error: err instanceof Error ? err.message : 'Regeneration failed.',
              errorCode: 'API_ERROR',
            } satisfies GenerateAnswersResponse;
          }
        }

        case 'PARSE_RESUME_TEXT': {
          try {
            const [settings, existing] = await Promise.all([getSettings(), getProfile()]);
            const rawText = rawMessage.resumeText.trim();
            if (rawText.length < 40) {
              return {
                ok: false,
                error: 'Resume text is too short. Paste your full resume or upload a .txt / .md / text PDF file.',
              } satisfies ParseResumeResponse;
            }

            const llm = await callStructuredLLMJson({
              settings,
              systemPrompt: RESUME_PARSER_SYSTEM_PROMPT,
              userPrompt: `RAW RESUME TEXT:\n${rawText.slice(0, 20000)}`,
              temperature: 0.1,
            });

            const profile = parseResumeJsonToProfile(llm.text, existing);
            return {
              ok: true,
              profile,
              modelUsed: llm.modelUsed,
            } satisfies ParseResumeResponse;
          } catch (err) {
            return {
              ok: false,
              error: err instanceof Error ? err.message : 'Resume parsing failed.',
            } satisfies ParseResumeResponse;
          }
        }

        case 'GENERATE_OUTREACH': {
          try {
            const [settings, profile, jd] = await Promise.all([
              getSettings(),
              getProfile(),
              getCachedJD(),
            ]);

            const isDm = rawMessage.kind === 'recruiter_dm';
            const systemPrompt = `You are ApplyPilot drafting a ${
              isDm
                ? 'short, sharp recruiter/hiring-manager DM (max 85 words, plain text, no subject line)'
                : 'concise, high-signal cover letter (160–220 words, plain text, ready to paste)'
            } in first person.
RULES:
- Use ONLY facts, employers, numbers, and links present in the Candidate Profile. NEVER invent anything.
- Reference specific responsibilities/requirements from the Job Description when provided.
- Tone: ${settings.tone}.
- Avoid banned clichés: ${BANNED_CLICHES.map((c) => `"${c}"`).join(', ')}.
- Return strict JSON: {"text": "..."}.`;

            const userPrompt = [
              `CANDIDATE PROFILE:\n${formatProfileContext(profile)}`,
              jd?.text?.trim()
                ? `\nJOB DESCRIPTION (${jd.title} @ ${jd.company}):\n${jd.text.slice(0, 10000)}`
                : '\nJOB DESCRIPTION: (Not captured — keep general without fabricating company details.)',
            ].join('\n');

            const llm = await callStructuredLLMJson({
              settings,
              systemPrompt,
              userPrompt,
              temperature: 0.4,
            });
            const parsed = extractJsonObject(llm.text);
            const text = parsed.text || Object.values(parsed)[0] || '';
            if (!text.trim()) {
              return { ok: false, error: 'Model returned an empty draft.' } satisfies OutreachResponse;
            }
            return { ok: true, text: text.trim(), modelUsed: llm.modelUsed } satisfies OutreachResponse;
          } catch (err) {
            return {
              ok: false,
              error: err instanceof Error ? err.message : 'Failed to generate draft.',
            } satisfies OutreachResponse;
          }
        }

        case 'TEST_API_KEY': {
          try {
            const result = await testApiConnection(rawMessage.settings);
            return result;
          } catch (err) {
            if (err instanceof ApplyPilotLLMError) {
              return { ok: false, message: err.message, model: '' };
            }
            return {
              ok: false,
              message: err instanceof Error ? err.message : 'Connection test failed.',
              model: '',
            };
          }
        }

        case 'OPEN_DEMO_PAGE': {
          const url = chrome.runtime.getURL('/demo.html');
          await chrome.tabs.create({ url });
          return { ok: true, url };
        }

        default:
          return { ok: false, error: 'Unsupported background message type.' };
      }
    };

    handle()
      .then((res) => sendResponse(res))
      .catch((err) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Background handler failed.',
        });
      });

    return true;
  });
});
