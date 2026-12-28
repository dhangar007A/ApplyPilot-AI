import type {
  ATSPlatform,
  AppSettings,
  AutofillReport,
  CachedJD,
  OpenEndedQuestionPayload,
} from './schemas';

export type ContentMessage =
  | { type: 'PING' }
  | { type: 'DETECT_ATS' }
  | { type: 'CAPTURE_JD' }
  | { type: 'RUN_AUTOFILL'; options?: { skipAi?: boolean } }
  | { type: 'UNDO_AUTOFILL' }
  | { type: 'SCROLL_TO_FIELD'; fieldId: string }
  | { type: 'CLEAR_HIGHLIGHTS' };

export type OutreachKind = 'cover_letter' | 'recruiter_dm';

export type BackgroundMessage =
  | {
      type: 'GENERATE_ANSWERS';
      questions: OpenEndedQuestionPayload[];
      extraInstruction?: string;
    }
  | {
      type: 'REGENERATE_SINGLE';
      question: OpenEndedQuestionPayload;
      extraInstruction?: string;
    }
  | {
      type: 'PARSE_RESUME_TEXT';
      resumeText: string;
    }
  | {
      type: 'GENERATE_OUTREACH';
      kind: OutreachKind;
    }
  | {
      type: 'TEST_API_KEY';
      settings: AppSettings;
    }
  | {
      type: 'OPEN_DEMO_PAGE';
    };

export interface GenerateAnswersResponse {
  ok: boolean;
  answers?: Record<string, string>;
  modelUsed?: string;
  provider?: 'gemini' | 'openai';
  latencyMs?: number;
  error?: string;
  errorCode?: string;
}

export interface DetectAtsResponse {
  ok: boolean;
  ats: ATSPlatform;
  url: string;
  title: string;
  fieldCount: number;
}

export interface CaptureJDResponse {
  ok: boolean;
  jd?: CachedJD;
  error?: string;
}

export interface RunAutofillResponse {
  ok: boolean;
  report?: AutofillReport;
  canUndo?: boolean;
  warning?: string;
  error?: string;
  errorCode?: string;
}

export interface UndoAutofillResponse {
  ok: boolean;
  revertedCount: number;
}

export interface OutreachResponse {
  ok: boolean;
  text?: string;
  modelUsed?: string;
  error?: string;
}

export interface ParseResumeResponse {
  ok: boolean;
  profile?: import('./schemas').MasterProfile;
  modelUsed?: string;
  error?: string;
}

export async function sendTabMessageWithInjection<T>(
  tabId: number,
  message: ContentMessage,
): Promise<T> {
  try {
    return (await chrome.tabs.sendMessage(tabId, message)) as T;
  } catch {
    // Programmatically inject content script on generic sites via activeTab + scripting
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: false },
      files: ['content-scripts/content.js'],
    });
    // Tiny tick to ensure listener registers
    await new Promise((r) => setTimeout(r, 80));
    return (await chrome.tabs.sendMessage(tabId, message)) as T;
  }
}
