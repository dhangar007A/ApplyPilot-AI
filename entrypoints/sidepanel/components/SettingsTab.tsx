import { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Keyboard,
  Loader2,
  Lock,
  Save,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { GEMINI_MODELS, OPENAI_MODELS, TONE_OPTIONS } from '@/lib/defaults';
import { getPlanStatus } from '@/lib/license';
import type { AppSettings, LLMProvider, TonePreset } from '@/lib/schemas';

interface SettingsTabProps {
  settings: AppSettings;
  onSaveSettings: (settings: AppSettings) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
}

const INPUT_CLASS =
  'w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15';

export default function SettingsTab({
  settings,
  onSaveSettings,
  onDirtyChange,
}: SettingsTabProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [showKey, setShowKey] = useState(false);
  const [saved, setSaved] = useState(false);
  const [testing, setTesting] = useState(false);
  const [useCustomModel, setUseCustomModel] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const customModelInputRef = useRef<HTMLInputElement>(null);
  const plan = getPlanStatus();

  useEffect(() => {
    setDraft(settings);
    const models = settings.provider === 'gemini' ? GEMINI_MODELS : OPENAI_MODELS;
    const currentModel = settings.provider === 'gemini' ? settings.geminiModel : settings.openaiModel;
    setUseCustomModel(!models.some((m) => m.id === currentModel));
  }, [settings]);

  const isDirty = JSON.stringify(draft) !== JSON.stringify(settings);
  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  function update<K extends keyof AppSettings>(key: K, value: AppSettings[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
    setTestResult(null);
  }

  async function handleSave() {
    await onSaveSettings(draft);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  async function handleTestConnection() {
    setTesting(true);
    setTestResult(null);
    try {
      await onSaveSettings(draft);
      const res = (await chrome.runtime.sendMessage({
        type: 'TEST_API_KEY',
        settings: draft,
      })) as { ok: boolean; message: string };
      setTestResult(res);
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Test request failed.',
      });
    } finally {
      setTesting(false);
    }
  }

  const isGemini = draft.provider === 'gemini';
  const activeModels = isGemini ? GEMINI_MODELS : OPENAI_MODELS;
  const activeModelVal = isGemini ? draft.geminiModel : draft.openaiModel;
  const activeKeyVal = isGemini ? draft.geminiApiKey : draft.openaiApiKey;

  return (
    <div className="space-y-3 pb-20">
      {/* Provider & BYOK Key */}
      <section className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
          <KeyRound className="h-3.5 w-3.5 text-indigo-600" />
          LLM Provider (BYOK)
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Stored strictly in <code className="rounded bg-slate-100 px-1 text-[10px]">chrome.storage.local</code>. Requests go directly from the background worker to the provider.
        </p>

        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {(['gemini', 'openai'] as LLMProvider[]).map((prov) => (
            <button
              key={prov}
              type="button"
              onClick={() => update('provider', prov)}
              className={`rounded-xl border px-3 py-2 text-left transition ${
                draft.provider === prov
                  ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500/20'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="text-xs font-semibold text-slate-900">
                {prov === 'gemini' ? 'Google Gemini' : 'OpenAI'}
              </div>
              <div className="text-[10px] text-slate-500">
                {prov === 'gemini' ? 'Generous free tier' : 'GPT-4o mini / 4.1'}
              </div>
            </button>
          ))}
        </div>

        <div className="mt-3 space-y-2.5">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">
              {isGemini ? 'Gemini API Key' : 'OpenAI API Key'}
            </label>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                className={`${INPUT_CLASS} pr-9 font-mono`}
                placeholder={isGemini ? 'AIzaSy...' : 'sk-...'}
                value={activeKeyVal}
                onChange={(e) =>
                  update(isGemini ? 'geminiApiKey' : 'openaiApiKey', e.target.value)
                }
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                title={showKey ? 'Hide key' : 'Show key'}
              >
                {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Model</label>
            <select
              className={INPUT_CLASS}
              value={useCustomModel || !activeModels.some((m) => m.id === activeModelVal) ? 'custom' : activeModelVal}
              onChange={(e) => {
                if (e.target.value === 'custom') {
                  setUseCustomModel(true);
                  setTimeout(() => customModelInputRef.current?.focus(), 20);
                } else {
                  setUseCustomModel(false);
                  update(isGemini ? 'geminiModel' : 'openaiModel', e.target.value);
                }
              }}
            >
              {activeModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
              <option value="custom">Custom model ID...</option>
            </select>
            <input
              ref={customModelInputRef}
              className={`${INPUT_CLASS} mt-1.5 font-mono text-[11px]`}
              placeholder="Or type exact model ID..."
              value={activeModelVal}
              onChange={(e) => {
                setUseCustomModel(true);
                update(isGemini ? 'geminiModel' : 'openaiModel', e.target.value);
              }}
            />
          </div>

          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testing}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
          >
            {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-indigo-600" />}
            Test API Connection
          </button>

          {testResult && (
            <div
              className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[11px] ${
                testResult.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
              ) : (
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
              )}
              <span className="leading-snug">{testResult.message}</span>
            </div>
          )}
        </div>
      </section>

      {/* Writing Style */}
      <section className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
        <p className="text-xs font-semibold text-slate-900">Writing Style &amp; Length</p>
        <div className="mt-2 space-y-1.5">
          {TONE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => update('tone', opt.value as TonePreset)}
              className={`w-full rounded-lg border px-3 py-2 text-left transition ${
                draft.tone === opt.value
                  ? 'border-indigo-500 bg-indigo-50/70'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900">{opt.value}</span>
                {draft.tone === opt.value && <Check className="h-3.5 w-3.5 text-indigo-600" />}
              </div>
              <p className="mt-0.5 text-[10px] text-slate-500">{opt.desc}</p>
            </button>
          ))}
        </div>

        <div className="mt-3">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-medium text-slate-600">
              Default Max Word Count
            </label>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-800">
              {draft.maxWordCount} words
            </span>
          </div>
          <input
            type="range"
            min={50}
            max={350}
            step={10}
            value={draft.maxWordCount}
            onChange={(e) => update('maxWordCount', Number(e.target.value))}
            className="mt-1.5 w-full accent-indigo-600"
          />
          <div className="flex justify-between text-[10px] text-slate-400">
            <span>50 (Punchy)</span>
            <span>150 (Balanced)</span>
            <span>350 (Detailed)</span>
          </div>
        </div>
      </section>

      {/* Safety & UX Toggles */}
      <section className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
        <p className="mb-2 text-xs font-semibold text-slate-900">Autofill Behavior</p>
        <div className="space-y-2.5 text-[11px]">
          <label className="flex cursor-pointer items-center justify-between gap-3">
            <div>
              <span className="font-medium text-slate-800">Highlight AI-filled fields</span>
              <p className="text-[10px] text-slate-500">Subtle blue border + ✨ Regenerate button</p>
            </div>
            <input
              type="checkbox"
              checked={draft.highlightAiFields}
              onChange={(e) => update('highlightAiFields', e.target.checked)}
              className="h-4 w-4 rounded accent-indigo-600"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-3">
            <div>
              <span className="font-medium text-slate-800">Skip already-filled fields</span>
              <p className="text-[10px] text-slate-500">Won&rsquo;t overwrite text you already typed</p>
            </div>
            <input
              type="checkbox"
              checked={draft.skipNonEmptyFields}
              onChange={(e) => update('skipNonEmptyFields', e.target.checked)}
              className="h-4 w-4 rounded accent-indigo-600"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between gap-3">
            <div>
              <span className="font-medium text-slate-800">Reuse exact Q&amp;A matches directly</span>
              <p className="text-[10px] text-slate-500">Saves API tokens on repeated prompts</p>
            </div>
            <input
              type="checkbox"
              checked={draft.useQaBankDirectlyWhenExact}
              onChange={(e) => update('useQaBankDirectlyWhenExact', e.target.checked)}
              className="h-4 w-4 rounded accent-indigo-600"
            />
          </label>
        </div>
      </section>

      {/* Plan Card (Monetization hook) */}
      <section className="rounded-xl border border-indigo-100 bg-gradient-to-br from-slate-900 to-indigo-950 p-3.5 text-white shadow-xs">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-indigo-200">
            <Lock className="h-2.5 w-2.5" /> {plan.label}
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] text-indigo-300">
            <Keyboard className="h-3 w-3" /> Alt+Shift+F · v1.1.0
          </span>
        </div>
        <p className="mt-2 text-xs font-semibold">ApplyPilot Pro (Coming Soon)</p>
        <p className="mt-0.5 text-[10px] leading-relaxed text-indigo-200/85">
          Managed AI credits (no key setup) and cloud sync across devices — optional upgrade while BYOK stays free forever.
        </p>
      </section>

      {/* Sticky Save Bar */}
      <div className="fixed right-3 bottom-3 left-3 z-20">
        <button
          type="button"
          onClick={handleSave}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-slate-900/20 transition hover:bg-slate-800"
        >
          {saved ? (
            <>
              <Check className="h-4 w-4 text-emerald-400" /> Settings saved!
            </>
          ) : (
            <>
              <Save className="h-3.5 w-3.5" /> Save Settings
            </>
          )}
        </button>
      </div>
    </div>
  );
}
