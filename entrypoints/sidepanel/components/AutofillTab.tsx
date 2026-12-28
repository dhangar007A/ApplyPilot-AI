import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Eraser,
  ExternalLink,
  FileSearch,
  Info,
  Loader2,
  Mail,
  MessageSquare,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
  XCircle,
} from 'lucide-react';
import { ATS_META } from '@/lib/ats';
import { computeJDMatch } from '@/lib/jd-match';
import { getActiveApiKeyAndModel } from '@/lib/llm';
import type { OutreachKind, OutreachResponse } from '@/lib/messaging';
import type {
  ATSPlatform,
  AppSettings,
  AutofillLogEntry,
  AutofillReport,
  CachedJD,
  MasterProfile,
  QAEntry,
} from '@/lib/schemas';

interface AutofillTabProps {
  detectedAts: ATSPlatform;
  detectedFieldCount: number | null;
  isRestricted: boolean;
  needsTabAccessHint?: boolean;
  cachedJd: CachedJD | null;
  profile: MasterProfile;
  qaBank: QAEntry[];
  settings: AppSettings;
  lastReport: AutofillReport | null;
  logs: AutofillLogEntry[];
  canUndo: boolean;
  busyAction: 'detect' | 'capture' | 'fill' | 'fill_det' | 'undo' | null;
  errorBanner: { message: string; actionLabel?: string; onAction?: () => void } | null;
  onRefreshPage: () => void;
  onCaptureJD: () => void;
  onClearJD: () => void;
  onFillForm: (skipAi?: boolean) => void;
  onUndoAutofill: () => void;
  onScrollToField: (fieldId: string) => void;
  onClearHighlights: () => void;
  onClearLogs: () => void;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  onOpenDemo: () => void;
  onLoadSampleData: () => void;
}

function formatTimeAgo(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export default function AutofillTab(props: AutofillTabProps) {
  const {
    detectedAts,
    detectedFieldCount,
    isRestricted,
    needsTabAccessHint,
    cachedJd,
    profile,
    qaBank,
    settings,
    lastReport,
    logs,
    canUndo,
    busyAction,
    errorBanner,
    onRefreshPage,
    onCaptureJD,
    onClearJD,
    onFillForm,
    onUndoAutofill,
    onScrollToField,
    onClearHighlights,
    onClearLogs,
    onOpenSettings,
    onOpenProfile,
    onOpenDemo,
    onLoadSampleData,
  } = props;

  const [outreachBusy, setOutreachBusy] = useState<OutreachKind | null>(null);
  const [outreachDraft, setOutreachDraft] = useState<{ kind: OutreachKind; text: string } | null>(null);
  const [outreachError, setOutreachError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const atsMeta = ATS_META[detectedAts];
  const { apiKey, provider, model } = getActiveApiKeyAndModel(settings);
  const profileReady = Boolean(profile.email.trim() && (profile.fullName.trim() || profile.firstName.trim()));
  const aiFields = lastReport?.fields.filter((f) => f.kind === 'ai_generated' || f.kind === 'qa_bank') ?? [];
  const manualFields = lastReport?.fields.filter((f) => f.kind === 'manual_needed') ?? [];
  const jdMatch = computeJDMatch(cachedJd, profile, qaBank);

  async function generateOutreach(kind: OutreachKind) {
    setOutreachError(null);
    setOutreachBusy(kind);
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'GENERATE_OUTREACH',
        kind,
      })) as OutreachResponse;
      if (!res?.ok || !res.text) {
        setOutreachError(res?.error || 'Could not generate draft.');
        return;
      }
      setOutreachDraft({ kind, text: res.text });
    } catch (err) {
      setOutreachError(err instanceof Error ? err.message : 'Generation failed.');
    } finally {
      setOutreachBusy(null);
    }
  }

  async function copyDraft() {
    if (!outreachDraft?.text) return;
    await navigator.clipboard.writeText(outreachDraft.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="space-y-3.5 pb-6">
      {/* Detected ATS Card */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Active Page
            </p>
            <div className="mt-1 flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${atsMeta.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${atsMeta.dotClass}`} />
                {atsMeta.label}
              </span>
              {detectedFieldCount !== null && !isRestricted && (
                <span className="text-[11px] text-slate-500">
                  {detectedFieldCount} field{detectedFieldCount === 1 ? '' : 's'} detected
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onRefreshPage}
            disabled={busyAction !== null}
            title="Re-scan active tab"
            className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busyAction === 'detect' ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {isRestricted && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-2 text-[11px] text-amber-900">
            <span>
              {needsTabAccessHint
                ? 'Refresh this job page or click the ApplyPilot toolbar icon once to connect.'
                : 'Browser internal page — open a job form or try the sandbox.'}
            </span>
            <button
              type="button"
              onClick={needsTabAccessHint ? onRefreshPage : onOpenDemo}
              className="inline-flex shrink-0 items-center gap-1 rounded-md bg-amber-600 px-2 py-1 font-semibold text-white hover:bg-amber-700"
            >
              {needsTabAccessHint ? 'Retry' : <>Demo <ExternalLink className="h-3 w-3" /></>}
            </button>
          </div>
        )}
      </div>

      {/* Quick Setup Checklist */}
      {(!profileReady || !apiKey) && (
        <div className="rounded-xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/90 to-white p-3.5 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-indigo-950">Quick Setup</p>
              <p className="mt-0.5 text-[11px] text-indigo-700/80">
                100% local in your browser. Zero backend required.
              </p>
            </div>
            {!profileReady && (
              <button
                type="button"
                onClick={onLoadSampleData}
                className="shrink-0 rounded-lg border border-indigo-200 bg-white px-2 py-1 text-[10px] font-semibold text-indigo-700 shadow-2xs transition hover:bg-indigo-50"
              >
                Load Sample
              </button>
            )}
          </div>
          <div className="mt-2.5 space-y-1.5">
            <button
              type="button"
              onClick={onOpenProfile}
              className="flex w-full items-center justify-between rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-left text-[11px] transition hover:border-indigo-300"
            >
              <span className="flex items-center gap-2">
                {profileReady ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <span className="h-3.5 w-3.5 rounded-full border-2 border-indigo-400" />
                )}
                <span className={profileReady ? 'text-slate-500 line-through' : 'font-medium text-slate-800'}>
                  Add Master Profile (Name, Email, Resume)
                </span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="flex w-full items-center justify-between rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-left text-[11px] transition hover:border-indigo-300"
            >
              <span className="flex items-center gap-2">
                {apiKey ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <span className="h-3.5 w-3.5 rounded-full border-2 border-indigo-400" />
                )}
                <span className={apiKey ? 'text-slate-500 line-through' : 'font-medium text-slate-800'}>
                  Add {provider === 'gemini' ? 'Gemini' : 'OpenAI'} API Key (BYOK)
                </span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
            </button>
          </div>
        </div>
      )}

      {/* Error / Action Banner */}
      {errorBanner && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-[11px] text-rose-900">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
            <div className="min-w-0 flex-1">
              <p className="leading-snug">{errorBanner.message}</p>
              {errorBanner.actionLabel && errorBanner.onAction && (
                <button
                  type="button"
                  onClick={errorBanner.onAction}
                  className="mt-1.5 inline-flex items-center rounded-md bg-rose-600 px-2 py-1 text-[10px] font-semibold text-white hover:bg-rose-700"
                >
                  {errorBanner.actionLabel}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Cached Job Description Card + JD Match Score */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
            <FileSearch className="h-3.5 w-3.5 text-indigo-600" />
            Cached Job Description
          </span>
          {cachedJd && (
            <button
              type="button"
              onClick={onClearJD}
              className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-400 hover:text-rose-600"
              title="Clear cached JD"
            >
              <Trash2 className="h-3 w-3" /> Clear
            </button>
          )}
        </div>

        {cachedJd ? (
          <div className="mt-2 space-y-2">
            <div className="rounded-lg border border-emerald-100 bg-emerald-50/50 p-2.5">
              <div className="flex items-start justify-between gap-2">
                <p className="truncate text-xs font-semibold text-slate-900">
                  {cachedJd.title || 'Untitled Role'}
                </p>
                {jdMatch && jdMatch.totalDetected > 0 && (
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      jdMatch.score >= 70
                        ? 'bg-emerald-600 text-white'
                        : jdMatch.score >= 45
                          ? 'bg-amber-500 text-white'
                          : 'bg-rose-500 text-white'
                    }`}
                  >
                    {jdMatch.score}% Match
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-600">
                <span className="truncate font-medium">{cachedJd.company || 'Company'}</span>
                <span>&bull;</span>
                <span>{cachedJd.charCount.toLocaleString()} chars</span>
                <span>&bull;</span>
                <span className="inline-flex items-center gap-0.5 text-slate-500">
                  <Clock className="h-2.5 w-2.5" /> {formatTimeAgo(cachedJd.capturedAt)}
                </span>
              </div>
              <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-slate-600">
                {cachedJd.text}
              </p>
            </div>

            {jdMatch && jdMatch.totalDetected > 0 && (
              <div className="rounded-lg border border-slate-100 bg-slate-50/90 px-2.5 py-2">
                {jdMatch.matchedKeywords.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {jdMatch.matchedKeywords.slice(0, 8).map((k) => (
                      <span
                        key={k}
                        className="rounded-full bg-emerald-100/80 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-800"
                      >
                        ✓ {k}
                      </span>
                    ))}
                  </div>
                )}
                {jdMatch.missingKeywords.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {jdMatch.missingKeywords.slice(0, 6).map((k) => (
                      <span
                        key={k}
                        className="rounded-full bg-amber-100/80 px-1.5 py-0.5 text-[9px] font-semibold text-amber-800"
                      >
                        + {k}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
            No JD cached yet. Click <span className="font-medium text-slate-700">Capture JD</span> on the job posting before clicking Apply so answers stay tailored even after redirects.
          </p>
        )}

        <button
          type="button"
          onClick={onCaptureJD}
          disabled={busyAction !== null || isRestricted}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 transition hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busyAction === 'capture' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <FileSearch className="h-3.5 w-3.5" />
          )}
          {cachedJd ? 'Re-capture JD from Current Tab' : 'Capture JD'}
        </button>
      </div>

      {/* Primary Action Card */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
        <button
          type="button"
          onClick={() => onFillForm(false)}
          disabled={busyAction !== null || isRestricted}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 via-violet-600 to-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-200 transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busyAction === 'fill' ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Filling &amp; Drafting AI Answers...
            </>
          ) : (
            <>
              <Wand2 className="h-4 w-4" />
              Fill Form
            </>
          )}
        </button>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => onFillForm(true)}
            disabled={busyAction !== null || isRestricted}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
          >
            <Play className="h-3 w-3" /> Basic only
          </button>

          <div className="flex items-center gap-1">
            {canUndo && (
              <button
                type="button"
                onClick={onUndoAutofill}
                disabled={busyAction !== null || isRestricted}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-50"
              >
                <Undo2 className="h-3 w-3" /> Undo
              </button>
            )}
            <button
              type="button"
              onClick={onClearHighlights}
              disabled={isRestricted}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
            >
              <Eraser className="h-3 w-3" /> Clear
            </button>
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-[10px] text-slate-500">
          <span className="inline-flex items-center gap-1 font-medium text-slate-600">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            Never auto-submits · Alt+Shift+F
          </span>
          <span className="truncate font-mono text-[10px] text-slate-500">
            {provider === 'gemini' ? 'Gemini' : 'OpenAI'} · {model}
          </span>
        </div>
      </div>

      {/* Outreach Copilot (Cover Letter & Recruiter DM) */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
        <p className="text-xs font-semibold text-slate-800">Outreach &amp; Cover Letter</p>
        <p className="mt-0.5 text-[10px] text-slate-500">
          One-click drafts tailored to your cached JD — zero clichés.
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={outreachBusy !== null}
            onClick={() => generateOutreach('cover_letter')}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 transition hover:border-indigo-300 hover:bg-indigo-50/70 disabled:opacity-50"
          >
            {outreachBusy === 'cover_letter' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Mail className="h-3.5 w-3.5 text-indigo-600" />
            )}
            Cover Letter
          </button>
          <button
            type="button"
            disabled={outreachBusy !== null}
            onClick={() => generateOutreach('recruiter_dm')}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 transition hover:border-indigo-300 hover:bg-indigo-50/70 disabled:opacity-50"
          >
            {outreachBusy === 'recruiter_dm' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <MessageSquare className="h-3.5 w-3.5 text-indigo-600" />
            )}
            Recruiter DM
          </button>
        </div>

        {outreachError && (
          <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
            {outreachError}
          </p>
        )}

        {outreachDraft && (
          <div className="mt-2.5 rounded-lg border border-indigo-100 bg-indigo-50/40 p-2.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
                {outreachDraft.kind === 'recruiter_dm' ? 'Recruiter Cold DM' : 'Cover Letter Draft'}
              </span>
              <button
                type="button"
                onClick={copyDraft}
                className="inline-flex items-center gap-1 rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="whitespace-pre-wrap text-[11px] leading-relaxed text-slate-800">
              {outreachDraft.text}
            </p>
          </div>
        )}
      </div>

      {/* Last Run Report */}
      {lastReport && (
        <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-800">Last Autofill Summary</p>
            <span className="text-[10px] text-slate-400">
              {lastReport.latencyMs ? `${(lastReport.latencyMs / 1000).toFixed(1)}s · ` : ''}
              {formatTimeAgo(lastReport.timestamp)}
            </span>
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-emerald-100 bg-emerald-50/70 px-2 py-2 text-center">
              <div className="text-base font-bold text-emerald-700">{lastReport.deterministicCount}</div>
              <div className="text-[10px] font-medium text-emerald-800/80">Profile</div>
            </div>
            <div className="rounded-lg border border-blue-100 bg-blue-50/70 px-2 py-2 text-center">
              <div className="text-base font-bold text-blue-700">
                {lastReport.aiCount + lastReport.qaBankCount}
              </div>
              <div className="text-[10px] font-medium text-blue-800/80">AI / Q&amp;A</div>
            </div>
            <div className="rounded-lg border border-slate-200/80 bg-slate-50 px-2 py-2 text-center">
              <div className="text-base font-bold text-slate-700">{lastReport.manualNeededCount}</div>
              <div className="text-[10px] font-medium text-slate-500">Manual</div>
            </div>
          </div>

          {aiFields.length > 0 && (
            <div className="mt-3">
              <p className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-blue-700">
                <Sparkles className="h-3 w-3" /> Review AI &amp; Q&amp;A Answers ({aiFields.length})
              </p>
              <div className="space-y-1.5">
                {aiFields.map((f) => (
                  <button
                    key={f.fieldId}
                    type="button"
                    onClick={() => onScrollToField(f.fieldId)}
                    className="group w-full rounded-lg border border-blue-100 bg-blue-50/40 px-2.5 py-2 text-left transition hover:border-blue-300 hover:bg-blue-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-semibold text-slate-800">
                        {f.label}
                      </span>
                      <span className="shrink-0 rounded-full bg-white px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-blue-700 ring-1 ring-blue-200">
                        {f.kind === 'qa_bank' ? 'Q&A' : 'AI'}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-600">
                      {f.valuePreview}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {manualFields.length > 0 && (
            <details className="mt-2.5">
              <summary className="cursor-pointer text-[11px] font-medium text-slate-500 hover:text-slate-700">
                {manualFields.length} field{manualFields.length === 1 ? '' : 's'} left for manual input
              </summary>
              <ul className="mt-1.5 space-y-1 pl-1">
                {manualFields.map((f) => (
                  <li key={f.fieldId} className="flex items-start justify-between gap-2 text-[10px] text-slate-500">
                    <span className="truncate font-medium text-slate-700">{f.label}</span>
                    <span className="shrink-0 text-slate-400">{f.valuePreview}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {/* Activity Status Log */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-slate-800">Status Log</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenDemo}
              className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 hover:text-indigo-800"
            >
              Try Demo Form <ExternalLink className="h-2.5 w-2.5" />
            </button>
            {logs.length > 0 && (
              <button
                type="button"
                onClick={onClearLogs}
                className="text-[10px] text-slate-400 hover:text-slate-600"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {logs.length === 0 ? (
          <p className="mt-2 text-[11px] text-slate-400">
            Activity will appear here after you capture a JD or autofill a form.
          </p>
        ) : (
          <ul className="mt-2 max-h-40 space-y-1.5 overflow-y-auto pr-1">
            {logs.map((entry) => (
              <li
                key={entry.id}
                className="flex items-start gap-2 rounded-lg bg-slate-50/80 px-2 py-1.5 text-[11px] leading-snug text-slate-700"
              >
                {entry.level === 'success' && (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                )}
                {entry.level === 'warning' && (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                )}
                {entry.level === 'error' && (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                )}
                {entry.level === 'info' && (
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-500" />
                )}
                <div className="min-w-0 flex-1">
                  <span>{entry.message}</span>
                  <span className="ml-1.5 text-[9px] text-slate-400">
                    {formatTimeAgo(entry.timestamp)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
