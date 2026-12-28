import { detectATSFromDocument } from '@/lib/ats';
import { classifyField } from '@/lib/classifier';
import { extractJobDescription } from '@/lib/jd-extractor';
import type {
  CaptureJDResponse,
  ContentMessage,
  DetectAtsResponse,
  GenerateAnswersResponse,
  RunAutofillResponse,
} from '@/lib/messaging';
import { scanFormFields, type ScannedField } from '@/lib/scanner';
import type { AutofillFieldSummary, AutofillReport, OpenEndedQuestionPayload } from '@/lib/schemas';
import {
  getSnapshotValue,
  setCheckboxOrRadio,
  setComboboxValue,
  setElementValue,
} from '@/lib/setter';
import { getCachedJD, getProfile, getQABank, getSettings } from '@/lib/storage';

interface InlineWidgetEntry {
  field: ScannedField;
  host: HTMLDivElement;
  popoverOpen: boolean;
  updatePosition: () => void;
  setBusy: (busy: boolean, error?: string) => void;
}

interface UndoEntry {
  element: HTMLElement;
  radioElements?: HTMLInputElement[];
  prevValue: string;
}

const AI_HIGHLIGHT_ATTR = 'data-applypilot-ai-filled';

function collectAccessibleRoots(root: Document | ShadowRoot = document): Array<Document | ShadowRoot> {
  const roots: Array<Document | ShadowRoot> = [root];
  const queue: Array<Document | ShadowRoot> = [root];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const el of current.querySelectorAll('*')) {
      if (el.shadowRoot && !el.hasAttribute('data-applypilot-host')) {
        roots.push(el.shadowRoot);
        queue.push(el.shadowRoot);
      }
      if (el.tagName === 'IFRAME') {
        try {
          const iframeDoc = (el as HTMLIFrameElement).contentDocument;
          if (iframeDoc?.body) {
            roots.push(iframeDoc);
            queue.push(iframeDoc);
          }
        } catch {
          // Cross-origin iframe
        }
      }
    }
  }
  return roots;
}

export function mountPageAgent(): void {
  const win = window as unknown as { __APPLYPILOT_LOADED__?: boolean };
  if (win.__APPLYPILOT_LOADED__) return;
  win.__APPLYPILOT_LOADED__ = true;

  const inlineWidgets = new Map<string, InlineWidgetEntry>();
  let lastUndoSnapshot: UndoEntry[] = [];
  let repositionBound = false;

  function ensureStyleTag(): void {
    if (document.getElementById('applypilot-page-styles')) return;
    const style = document.createElement('style');
    style.id = 'applypilot-page-styles';
    style.textContent = `
      [${AI_HIGHLIGHT_ATTR}="true"] {
        outline: 2px solid #2563eb !important;
        outline-offset: 2px !important;
        box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.14) !important;
        background-color: rgba(239, 246, 255, 0.55) !important;
        transition: outline-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease !important;
      }
      [data-applypilot-det-filled="true"] {
        outline: 1.5px solid #10b981 !important;
        outline-offset: 1px !important;
        transition: outline-color 0.2s ease !important;
      }
      [data-applypilot-pulse="true"] {
        animation: applypilot-pulse 0.9s ease 2;
      }
      @keyframes applypilot-pulse {
        0% { box-shadow: 0 0 0 0 rgba(37, 99, 235, 0.5); }
        70% { box-shadow: 0 0 0 10px rgba(37, 99, 235, 0); }
        100% { box-shadow: 0 0 0 0 rgba(37, 99, 235, 0); }
      }
    `;
    document.head?.appendChild(style);
  }

  function clearAllHighlights(): void {
    for (const root of collectAccessibleRoots(document)) {
      root.querySelectorAll(`[${AI_HIGHLIGHT_ATTR}]`).forEach((el) => {
        el.removeAttribute(AI_HIGHLIGHT_ATTR);
      });
      root.querySelectorAll('[data-applypilot-det-filled]').forEach((el) => {
        el.removeAttribute('data-applypilot-det-filled');
      });
    }
    inlineWidgets.forEach((entry) => entry.host.remove());
    inlineWidgets.clear();
  }

  function repositionAll(): void {
    inlineWidgets.forEach((entry) => entry.updatePosition());
  }

  function ensureRepositionListeners(): void {
    if (repositionBound) return;
    repositionBound = true;
    window.addEventListener('scroll', repositionAll, { passive: true, capture: true });
    window.addEventListener('resize', repositionAll, { passive: true });
  }

  function attachRegenerateWidget(
    field: ScannedField,
    payload: OpenEndedQuestionPayload,
  ): void {
    if (field.element.ownerDocument !== document) return;

    ensureRepositionListeners();
    const existing = inlineWidgets.get(field.fieldId);
    if (existing) {
      existing.updatePosition();
      return;
    }

    const host = document.createElement('div');
    host.setAttribute('data-applypilot-host', 'true');
    host.style.position = 'fixed';
    host.style.zIndex = '2147483640';
    host.style.pointerEvents = 'auto';

    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `
      * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
      .wrap { position: relative; display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
      .btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 10px;
        border-radius: 9999px;
        border: 1px solid #bfdbfe;
        background: linear-gradient(135deg, #2563eb, #4f46e5);
        color: #ffffff;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.01em;
        cursor: pointer;
        box-shadow: 0 2px 8px rgba(37, 99, 235, 0.28);
        transition: transform 0.12s ease, opacity 0.12s ease;
        white-space: nowrap;
      }
      .btn:hover { transform: translateY(-1px); }
      .btn:disabled { opacity: 0.65; cursor: wait; transform: none; }
      .popover {
        display: none;
        width: 248px;
        padding: 10px;
        border-radius: 12px;
        border: 1px solid #e2e8f0;
        background: #ffffff;
        box-shadow: 0 12px 30px rgba(15, 23, 42, 0.16);
      }
      .popover.open { display: block; }
      .pop-title {
        font-size: 11px;
        font-weight: 700;
        color: #0f172a;
        margin-bottom: 6px;
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .close {
        border: none;
        background: transparent;
        color: #64748b;
        font-size: 14px;
        cursor: pointer;
        line-height: 1;
      }
      .chips { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 7px; }
      .chip {
        border: 1px solid #cbd5e1;
        background: #f8fafc;
        color: #334155;
        border-radius: 9999px;
        padding: 2px 8px;
        font-size: 10px;
        font-weight: 500;
        cursor: pointer;
      }
      .chip:hover { border-color: #2563eb; color: #1d4ed8; background: #eff6ff; }
      .input {
        width: 100%;
        padding: 6px 8px;
        border-radius: 8px;
        border: 1px solid #cbd5e1;
        font-size: 11px;
        color: #0f172a;
        outline: none;
        margin-bottom: 6px;
      }
      .input:focus { border-color: #2563eb; box-shadow: 0 0 0 2px rgba(37,99,235,0.15); }
      .go {
        width: 100%;
        border: none;
        border-radius: 8px;
        padding: 6px 10px;
        background: #0f172a;
        color: #ffffff;
        font-size: 11px;
        font-weight: 600;
        cursor: pointer;
      }
      .go:hover { background: #1e293b; }
      .err { margin-top: 5px; font-size: 10px; color: #dc2626; line-height: 1.3; }
    `;

    const wrap = document.createElement('div');
    wrap.className = 'wrap';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.textContent = '✨ Regenerate';

    const popover = document.createElement('div');
    popover.className = 'popover';
    popover.innerHTML = `
      <div class="pop-title">
        <span>Tweak AI Answer</span>
        <button type="button" class="close" title="Close">&times;</button>
      </div>
      <div class="chips">
        <button type="button" class="chip" data-tweak="Make it 40% shorter and punchier.">Shorter</button>
        <button type="button" class="chip" data-tweak="Lead with concrete metrics and numbers.">More metrics</button>
        <button type="button" class="chip" data-tweak="Make the tone warmer and more conversational.">Conversational</button>
      </div>
      <input class="input" type="text" placeholder="Optional tweak (e.g. mention React)..." />
      <button type="button" class="go">Regenerate Answer</button>
      <div class="err" style="display:none;"></div>
    `;

    wrap.appendChild(btn);
    wrap.appendChild(popover);
    shadow.appendChild(style);
    shadow.appendChild(wrap);
    document.body.appendChild(host);

    const closeBtn = popover.querySelector('.close') as HTMLButtonElement;
    const inputEl = popover.querySelector('.input') as HTMLInputElement;
    const goBtn = popover.querySelector('.go') as HTMLButtonElement;
    const errEl = popover.querySelector('.err') as HTMLDivElement;

    const entry: InlineWidgetEntry = {
      field,
      host,
      popoverOpen: false,
      updatePosition() {
        if (!document.contains(field.element)) {
          host.remove();
          inlineWidgets.delete(field.fieldId);
          return;
        }
        const rect = field.element.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0 || rect.bottom < 0 || rect.top > window.innerHeight + 60) {
          host.style.display = 'none';
          return;
        }
        host.style.display = 'block';
        const top = Math.max(8, rect.top - 28);
        const right = Math.max(8, window.innerWidth - rect.right);
        host.style.top = `${top}px`;
        host.style.right = `${right}px`;
      },
      setBusy(busy: boolean, error?: string) {
        btn.disabled = busy;
        goBtn.disabled = busy;
        btn.textContent = busy ? '⏳ Writing...' : '✨ Regenerate';
        if (error) {
          errEl.style.display = 'block';
          errEl.textContent = error;
        } else {
          errEl.style.display = 'none';
          errEl.textContent = '';
        }
      },
    };

    async function triggerRegenerate(extraInstruction?: string) {
      entry.setBusy(true);
      try {
        const res = (await chrome.runtime.sendMessage({
          type: 'REGENERATE_SINGLE',
          question: payload,
          extraInstruction: extraInstruction?.trim() || undefined,
        })) as GenerateAnswersResponse;

        if (!res?.ok) {
          entry.setBusy(false, res?.error || 'Could not regenerate.');
          popover.classList.add('open');
          return;
        }

        const newAnswer = res.answers?.[field.fieldId];
        if (!newAnswer) {
          entry.setBusy(false, 'Model returned an empty answer for this field.');
          return;
        }

        setElementValue(field.element, newAnswer);
        field.element.setAttribute(AI_HIGHLIGHT_ATTR, 'true');
        entry.setBusy(false);
        popover.classList.remove('open');
        entry.popoverOpen = false;
      } catch (err) {
        entry.setBusy(false, err instanceof Error ? err.message : 'Regeneration failed.');
      }
    }

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      entry.popoverOpen = !entry.popoverOpen;
      popover.classList.toggle('open', entry.popoverOpen);
      if (entry.popoverOpen) inputEl.focus();
    });

    closeBtn.addEventListener('click', (e) => {
      e.preventDefault();
      entry.popoverOpen = false;
      popover.classList.remove('open');
    });

    popover.querySelectorAll<HTMLButtonElement>('.chip').forEach((chip) => {
      chip.addEventListener('click', (e) => {
        e.preventDefault();
        triggerRegenerate(chip.getAttribute('data-tweak') || '');
      });
    });

    goBtn.addEventListener('click', (e) => {
      e.preventDefault();
      triggerRegenerate(inputEl.value);
    });

    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        triggerRegenerate(inputEl.value);
      }
    });

    inlineWidgets.set(field.fieldId, entry);
    entry.updatePosition();
  }

  function applyRadioSelection(field: ScannedField, desired: string): boolean {
    const radios = field.radioElements;
    if (!radios || radios.length === 0) return false;
    const target = desired.toLowerCase().trim();
    for (const radio of radios) {
      const radioDoc = radio.ownerDocument || document;
      const wrappingText = radio.closest('label')?.textContent?.toLowerCase().trim() ?? '';
      const explicitLabel = radio.id
        ? radioDoc.querySelector(`label[for="${CSS.escape(radio.id)}"]`)?.textContent?.toLowerCase().trim() ?? ''
        : '';
      const candidate = `${radio.value} ${wrappingText} ${explicitLabel}`.toLowerCase();
      if (
        (target === 'yes' && /\byes\b/.test(candidate)) ||
        (target === 'no' && /\bno\b/.test(candidate)) ||
        (target.length >= 2 && candidate.includes(target))
      ) {
        setCheckboxOrRadio(radio, true);
        return true;
      }
    }
    return false;
  }

  function recordUndo(field: ScannedField): void {
    lastUndoSnapshot.push({
      element: field.element,
      radioElements: field.radioElements,
      prevValue: getSnapshotValue(field.element, field.radioElements),
    });
  }

  function revertLastAutofill(): number {
    let reverted = 0;
    for (const item of lastUndoSnapshot) {
      if (!item.element.ownerDocument?.contains(item.element)) continue;
      if (item.radioElements && item.radioElements.length > 0) {
        for (const r of item.radioElements) {
          r.checked = item.prevValue !== '' && r.value === item.prevValue;
        }
        reverted++;
      } else {
        setElementValue(item.element, item.prevValue);
        reverted++;
      }
    }
    lastUndoSnapshot = [];
    clearAllHighlights();
    return reverted;
  }

  async function handleRunAutofill(skipAi = false): Promise<RunAutofillResponse> {
    ensureStyleTag();

    const [profile, qaBank, settings, cachedJd] = await Promise.all([
      getProfile(),
      getQABank(),
      getSettings(),
      getCachedJD(),
    ]);

    const ats = detectATSFromDocument(document, location.href);
    const scannedFields = scanFormFields(document);

    const summaryFields: AutofillFieldSummary[] = [];
    const openEndedQueue: Array<{ field: ScannedField; payload: OpenEndedQuestionPayload }> = [];
    lastUndoSnapshot = [];

    let deterministicCount = 0;
    let qaBankCount = 0;
    let aiCount = 0;
    let manualNeededCount = 0;
    let skippedCount = 0;

    for (const field of scannedFields) {
      if (settings.skipNonEmptyFields && field.currentValue.trim().length > 0) {
        skippedCount++;
        continue;
      }

      const cls = classifyField(field, profile, qaBank);

      if (cls.kind === 'deterministic') {
        recordUndo(field);
        let applied = false;
        let preview = cls.value;

        if (field.kind === 'radio_group') {
          applied = applyRadioSelection(field, cls.value);
        } else if (field.kind === 'combobox') {
          const res = setComboboxValue(field.element, cls.value);
          applied = res.ok;
          if (res.matchedLabel) preview = res.matchedLabel;
        } else {
          const res = setElementValue(field.element, cls.value);
          applied = res.ok;
          if (res.matchedLabel) preview = res.matchedLabel;
        }

        if (applied) {
          deterministicCount++;
          field.element.setAttribute('data-applypilot-det-filled', 'true');
          summaryFields.push({
            fieldId: field.fieldId,
            label: field.label || cls.sourceKey,
            kind: 'deterministic',
            valuePreview: preview.slice(0, 90),
            sourceKey: cls.sourceKey,
          });
        } else {
          lastUndoSnapshot.pop();
          manualNeededCount++;
          summaryFields.push({
            fieldId: field.fieldId,
            label: field.label || field.name || 'Unnamed field',
            kind: 'manual_needed',
            valuePreview: `Could not match option "${cls.value}"`,
          });
        }
        continue;
      }

      if (cls.kind === 'open_ended') {
        if (
          settings.useQaBankDirectlyWhenExact &&
          cls.matchedQa &&
          (cls.qaScore ?? 0) >= 0.85
        ) {
          recordUndo(field);
          const maxLen = field.maxLength;
          const val = maxLen && cls.matchedQa.answer.length > maxLen
            ? cls.matchedQa.answer.slice(0, maxLen).trim()
            : cls.matchedQa.answer;
          setElementValue(field.element, val);
          qaBankCount++;
          const payload: OpenEndedQuestionPayload = {
            fieldId: field.fieldId,
            label: field.label || field.placeholder || 'Open-ended question',
            placeholder: field.placeholder || undefined,
            helperText: field.helperText || undefined,
            maxLength: field.maxLength,
            inferredMaxWords: field.inferredMaxWords,
            matchedQaQuestion: cls.matchedQa.question,
            matchedQaAnswer: cls.matchedQa.answer,
          };
          if (settings.highlightAiFields) {
            field.element.setAttribute(AI_HIGHLIGHT_ATTR, 'true');
            attachRegenerateWidget(field, payload);
          }
          summaryFields.push({
            fieldId: field.fieldId,
            label: payload.label,
            kind: 'qa_bank',
            valuePreview: val.slice(0, 110),
            maxLength: field.maxLength,
          });
          continue;
        }

        openEndedQueue.push({
          field,
          payload: {
            fieldId: field.fieldId,
            label: field.label || field.placeholder || 'Open-ended question',
            placeholder: field.placeholder || undefined,
            helperText: field.helperText || undefined,
            maxLength: field.maxLength,
            inferredMaxWords: field.inferredMaxWords,
            ...(cls.matchedQa
              ? {
                  matchedQaQuestion: cls.matchedQa.question,
                  matchedQaAnswer: cls.matchedQa.answer,
                }
              : {}),
          },
        });
        continue;
      }

      manualNeededCount++;
      summaryFields.push({
        fieldId: field.fieldId,
        label: field.label || field.name || 'Unnamed field',
        kind: 'manual_needed',
        valuePreview: cls.reason,
      });
    }

    let modelUsed: string | undefined;
    let latencyMs: number | undefined;
    let warning: string | undefined;
    let errorCode: string | undefined;

    if (!cachedJd?.text?.trim() && openEndedQueue.length > 0 && !skipAi) {
      warning = 'No cached Job Description found — answers were tailored to your Master Profile only. Capture a JD first for sharper tailoring.';
    }

    if (openEndedQueue.length > 0 && !skipAi) {
      const llmRes = (await chrome.runtime.sendMessage({
        type: 'GENERATE_ANSWERS',
        questions: openEndedQueue.map((item) => item.payload),
      })) as GenerateAnswersResponse;

      if (!llmRes?.ok) {
        errorCode = llmRes?.errorCode;
        const report: AutofillReport = {
          ats,
          url: location.href,
          timestamp: new Date().toISOString(),
          deterministicCount,
          qaBankCount,
          aiCount: 0,
          manualNeededCount: manualNeededCount + openEndedQueue.length,
          skippedCount,
          fields: [
            ...summaryFields,
            ...openEndedQueue.map((q) => ({
              fieldId: q.field.fieldId,
              label: q.payload.label,
              kind: 'manual_needed' as const,
              valuePreview: llmRes?.error || 'AI generation skipped',
            })),
          ],
        };
        return {
          ok: true,
          report,
          canUndo: lastUndoSnapshot.length > 0,
          warning: llmRes?.error || 'AI answers could not be generated.',
          errorCode,
        };
      }

      modelUsed = llmRes.modelUsed;
      latencyMs = llmRes.latencyMs;

      for (const item of openEndedQueue) {
        const answer = llmRes.answers?.[item.field.fieldId];
        if (!answer) {
          manualNeededCount++;
          summaryFields.push({
            fieldId: item.field.fieldId,
            label: item.payload.label,
            kind: 'manual_needed',
            valuePreview: 'No answer returned by model',
          });
          continue;
        }

        recordUndo(item.field);
        setElementValue(item.field.element, answer);
        aiCount++;
        if (settings.highlightAiFields) {
          item.field.element.setAttribute(AI_HIGHLIGHT_ATTR, 'true');
          attachRegenerateWidget(item.field, item.payload);
        }
        summaryFields.push({
          fieldId: item.field.fieldId,
          label: item.payload.label,
          kind: 'ai_generated',
          valuePreview: answer.slice(0, 120),
          maxLength: item.field.maxLength,
        });
      }
    } else if (openEndedQueue.length > 0 && skipAi) {
      warning = `Skipped ${openEndedQueue.length} open-ended question(s) (deterministic-only mode).`;
    }

    const report: AutofillReport = {
      ats,
      url: location.href,
      timestamp: new Date().toISOString(),
      deterministicCount,
      qaBankCount,
      aiCount,
      manualNeededCount,
      skippedCount,
      fields: summaryFields,
      modelUsed,
      latencyMs,
    };

    return { ok: true, report, canUndo: lastUndoSnapshot.length > 0, warning };
  }

  chrome.runtime.onMessage.addListener((rawMessage: ContentMessage, _sender, sendResponse) => {
    if (!rawMessage || typeof rawMessage !== 'object' || !('type' in rawMessage)) {
      return false;
    }

    switch (rawMessage.type) {
      case 'PING':
        sendResponse({ ok: true });
        return false;

      case 'DETECT_ATS': {
        const fields = scanFormFields(document);
        const res: DetectAtsResponse = {
          ok: true,
          ats: detectATSFromDocument(document, location.href),
          url: location.href,
          title: document.title,
          fieldCount: fields.length,
        };
        sendResponse(res);
        return false;
      }

      case 'CAPTURE_JD': {
        try {
          const jd = extractJobDescription(document, location.href);
          sendResponse({ ok: true, jd } satisfies CaptureJDResponse);
        } catch (err) {
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : 'Failed to extract Job Description.',
          } satisfies CaptureJDResponse);
        }
        return false;
      }

      case 'SCROLL_TO_FIELD': {
        let el: HTMLElement | null = null;
        for (const root of collectAccessibleRoots(document)) {
          el = root.querySelector<HTMLElement>(
            `[data-applypilot-id="${CSS.escape(rawMessage.fieldId)}"]`,
          );
          if (el) break;
        }
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.setAttribute('data-applypilot-pulse', 'true');
          setTimeout(() => el?.removeAttribute('data-applypilot-pulse'), 1800);
          el.focus?.();
          sendResponse({ ok: true });
        } else {
          sendResponse({ ok: false });
        }
        return false;
      }

      case 'UNDO_AUTOFILL': {
        const revertedCount = revertLastAutofill();
        sendResponse({ ok: true, revertedCount });
        return false;
      }

      case 'CLEAR_HIGHLIGHTS': {
        clearAllHighlights();
        sendResponse({ ok: true });
        return false;
      }

      case 'RUN_AUTOFILL': {
        handleRunAutofill(rawMessage.options?.skipAi ?? false)
          .then((res) => sendResponse(res))
          .catch((err) => {
            sendResponse({
              ok: false,
              error: err instanceof Error ? err.message : 'Autofill failed unexpectedly.',
            } satisfies RunAutofillResponse);
          });
        return true;
      }

      default:
        return false;
    }
  });
}
