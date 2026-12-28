import { useEffect, useRef, useState } from 'react';
import {
  Briefcase,
  Check,
  Copy,
  Download,
  FileText,
  GraduationCap,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { EMPTY_PROFILE, splitFullName } from '@/lib/defaults';
import type { ParseResumeResponse } from '@/lib/messaging';
import { extractTextFromUploadedBytes } from '@/lib/resume-parser';
import type {
  EducationEntry,
  MasterProfile,
  ProfilePersona,
  QAEntry,
  WorkExperienceEntry,
} from '@/lib/schemas';
import { buildExportBundle, parseImportJson } from '@/lib/storage';

interface ProfileTabProps {
  profile: MasterProfile;
  personas: ProfilePersona[];
  activePersonaId: string;
  qaBank: QAEntry[];
  onSaveProfile: (profile: MasterProfile, importedQa?: QAEntry[]) => Promise<void>;
  onSwitchPersona: (personaId: string) => Promise<void>;
  onCreatePersona: (name: string, seed: MasterProfile) => Promise<void>;
  onRenamePersona: (personaId: string, name: string) => Promise<void>;
  onDeletePersona: (personaId: string) => Promise<void>;
  onLoadSampleData: () => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
}

const INPUT_CLASS =
  'w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15';

const LABEL_CLASS = 'mb-1 block text-[11px] font-medium text-slate-600';

export default function ProfileTab({
  profile,
  personas,
  activePersonaId,
  qaBank,
  onSaveProfile,
  onSwitchPersona,
  onCreatePersona,
  onRenamePersona,
  onDeletePersona,
  onLoadSampleData,
  onDirtyChange,
}: ProfileTabProps) {
  const [draft, setDraft] = useState<MasterProfile>(profile);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [mode, setMode] = useState<'form' | 'context'>('form');
  const [showResumeParser, setShowResumeParser] = useState(false);
  const [resumePaste, setResumePaste] = useState('');
  const [parsingResume, setParsingResume] = useState(false);
  const [resumeNotice, setResumeNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const resumeFileRef = useRef<HTMLInputElement>(null);

  const isDirty = JSON.stringify(draft) !== JSON.stringify(profile);
  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  function updateField<K extends keyof MasterProfile>(key: K, value: MasterProfile[K]) {
    setDraft((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'fullName' && typeof value === 'string') {
        const split = splitFullName(value);
        next.firstName = split.firstName;
        next.lastName = split.lastName;
      }
      return next;
    });
    setSavedToast(false);
  }

  function addEducation() {
    const entry: EducationEntry = {
      id: `edu_${Date.now()}`,
      institution: '',
      degree: '',
      fieldOfStudy: '',
      location: '',
      startDate: '',
      endDate: '',
      gpa: '',
    };
    updateField('education', [...draft.education, entry]);
  }

  function updateEducation(idx: number, patch: Partial<EducationEntry>) {
    const next = draft.education.map((e, i) => (i === idx ? { ...e, ...patch } : e));
    updateField('education', next);
  }

  function removeEducation(idx: number) {
    updateField(
      'education',
      draft.education.filter((_, i) => i !== idx),
    );
  }

  function addWork() {
    const entry: WorkExperienceEntry = {
      id: `work_${Date.now()}`,
      company: '',
      title: '',
      location: '',
      startDate: '',
      endDate: '',
      current: false,
      highlights: '',
    };
    updateField('workHistory', [...draft.workHistory, entry]);
  }

  function updateWork(idx: number, patch: Partial<WorkExperienceEntry>) {
    const next = draft.workHistory.map((w, i) => (i === idx ? { ...w, ...patch } : w));
    updateField('workHistory', next);
  }

  function removeWork(idx: number) {
    updateField(
      'workHistory',
      draft.workHistory.filter((_, i) => i !== idx),
    );
  }

  async function handleSave() {
    setSaving(true);
    setJsonError(null);
    try {
      await onSaveProfile(draft);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2200);
    } finally {
      setSaving(false);
    }
  }

  function handleExport() {
    const bundle = buildExportBundle(draft, qaBank);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `applypilot-profile-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setJsonError(null);
    try {
      const text = await file.text();
      const imported = parseImportJson(text);
      setDraft(imported.profile);
      await onSaveProfile(imported.profile, imported.qaBank);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2500);
    } catch (err) {
      setJsonError(err instanceof Error ? err.message : 'Failed to import JSON.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function handleLoadSample() {
    const hasExisting = Boolean(draft.fullName.trim() || draft.email.trim() || draft.workHistory.length > 0);
    if (hasExisting && !window.confirm('Replace the current persona with sample data?')) {
      return;
    }
    await onLoadSampleData();
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2200);
  }

  async function handleAddPersona() {
    const name = window.prompt('New persona name (e.g. AI Engineer, Frontend Lead):');
    if (!name?.trim()) return;
    await onCreatePersona(name.trim(), structuredClone(EMPTY_PROFILE));
  }

  async function handleDuplicatePersona() {
    const current = personas.find((p) => p.id === activePersonaId);
    const name = window.prompt('Duplicate persona as:', `${current?.name ?? 'Profile'} Copy`);
    if (!name?.trim()) return;
    await onCreatePersona(name.trim(), structuredClone(draft));
  }

  async function handleRenamePersona() {
    const current = personas.find((p) => p.id === activePersonaId);
    const name = window.prompt('Rename persona:', current?.name ?? '');
    if (!name?.trim()) return;
    await onRenamePersona(activePersonaId, name.trim());
  }

  async function handleDeletePersona() {
    if (personas.length <= 1) return;
    const current = personas.find((p) => p.id === activePersonaId);
    if (!window.confirm(`Delete persona "${current?.name}"?`)) return;
    await onDeletePersona(activePersonaId);
  }

  async function handleResumeFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setResumeNotice(null);
    try {
      const buf = await file.arrayBuffer();
      const text = extractTextFromUploadedBytes(buf, file.name);
      setResumePaste(text);
      setResumeNotice({ ok: true, text: `Extracted ${text.length.toLocaleString()} chars from ${file.name}. Click Parse with AI.` });
    } catch (err) {
      setResumeNotice({ ok: false, text: err instanceof Error ? err.message : 'Could not read resume file.' });
    } finally {
      if (resumeFileRef.current) resumeFileRef.current.value = '';
    }
  }

  async function handleParseResume() {
    setResumeNotice(null);
    if (resumePaste.trim().length < 40) {
      setResumeNotice({ ok: false, text: 'Paste your resume text or upload a .txt / .md / text PDF first.' });
      return;
    }
    setParsingResume(true);
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'PARSE_RESUME_TEXT',
        resumeText: resumePaste,
      })) as ParseResumeResponse;
      if (!res?.ok || !res.profile) {
        setResumeNotice({ ok: false, text: res?.error || 'Resume parsing failed.' });
        return;
      }
      setDraft(res.profile);
      await onSaveProfile(res.profile);
      setResumeNotice({
        ok: true,
        text: `Parsed and saved profile using ${res.modelUsed || 'LLM'}! Review your fields below.`,
      });
      setTimeout(() => setShowResumeParser(false), 1200);
    } catch (err) {
      setResumeNotice({ ok: false, text: err instanceof Error ? err.message : 'Resume parsing failed.' });
    } finally {
      setParsingResume(false);
    }
  }

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  return (
    <div className="space-y-3 pb-20">
      {/* Multi-Persona Bar */}
      <div className="flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white p-2 shadow-xs">
        <select
          value={activePersonaId}
          onChange={(e) => onSwitchPersona(e.target.value)}
          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-800 focus:border-indigo-500 focus:outline-none"
        >
          {personas.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={handleAddPersona}
          title="New blank persona"
          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-indigo-700"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleDuplicatePersona}
          title="Duplicate current persona"
          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-indigo-700"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleRenamePersona}
          title="Rename persona"
          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-600 hover:bg-slate-50"
        >
          Rename
        </button>
        {personas.length > 1 && (
          <button
            type="button"
            onClick={handleDeletePersona}
            title="Delete persona"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs">
          <button
            type="button"
            onClick={() => setMode('form')}
            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
              mode === 'form' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Form
          </button>
          <button
            type="button"
            onClick={() => setMode('context')}
            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
              mode === 'context' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Markdown
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleImportFile}
          />
          <button
            type="button"
            onClick={() => setShowResumeParser((v) => !v)}
            title="Auto-fill profile from resume text or PDF"
            className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2 py-1 text-[10px] font-semibold text-violet-700 hover:bg-violet-100"
          >
            <FileText className="h-3 w-3" /> Parse Resume
          </button>
          <button
            type="button"
            onClick={handleLoadSample}
            title="Load sample profile for quick testing"
            className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[10px] font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <Sparkles className="h-3 w-3" /> Sample
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            title="Import Profile JSON"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-3 w-3" /> Import
          </button>
          <button
            type="button"
            onClick={handleExport}
            title="Export Profile + Q&A Bank JSON"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3 w-3" /> Export
          </button>
        </div>
      </div>

      {/* Resume Auto-Parser Drawer */}
      {showResumeParser && (
        <div className="space-y-2 rounded-xl border border-violet-200 bg-violet-50/50 p-3 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-violet-950">Auto-Parse Resume into Profile</p>
            <button
              type="button"
              onClick={() => setShowResumeParser(false)}
              className="text-slate-400 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="text-[10px] leading-relaxed text-violet-800/85">
            Upload a <strong>.txt / .md / text PDF</strong> or paste your resume below. One LLM call extracts structured fields &amp; Markdown achievements using your API key.
          </p>
          <input
            ref={resumeFileRef}
            type="file"
            accept=".txt,.md,.pdf,text/plain,application/pdf"
            className="hidden"
            onChange={handleResumeFileUpload}
          />
          <button
            type="button"
            onClick={() => resumeFileRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-white px-2.5 py-1 text-[10px] font-semibold text-violet-700 hover:bg-violet-50"
          >
            <Upload className="h-3 w-3" /> Upload Resume File (.pdf / .txt / .md)
          </button>
          <textarea
            className={`${INPUT_CLASS} min-h-[110px] resize-y font-mono text-[10px]`}
            placeholder="Paste your full resume text here..."
            value={resumePaste}
            onChange={(e) => setResumePaste(e.target.value)}
          />
          {resumeNotice && (
            <p
              className={`rounded-lg px-2 py-1.5 text-[10px] ${
                resumeNotice.ok
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'bg-rose-50 text-rose-700'
              }`}
            >
              {resumeNotice.text}
            </p>
          )}
          <button
            type="button"
            disabled={parsingResume}
            onClick={handleParseResume}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-violet-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-violet-800 disabled:opacity-60"
          >
            {parsingResume ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Parsing Resume...
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" /> Parse with AI &amp; Fill Profile
              </>
            )}
          </button>
        </div>
      )}

      {jsonError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-700">
          {jsonError}
        </div>
      )}

      {mode === 'context' ? (
        <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
          <p className="text-xs font-semibold text-slate-900">Detailed Context (Markdown)</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
            Paste your full resume, quantified project metrics, demo links, open-source stats, and achievements. The AI is strictly grounded to ONLY the facts here + your structured profile.
          </p>
          <textarea
            className={`${INPUT_CLASS} mt-2.5 min-h-[360px] resize-y font-mono text-[11px] leading-relaxed`}
            placeholder={`## Key Achievements\n- Rebuilt checkout flow, cutting latency from 1.8s -> 240ms...\n\n## Demo Links\n- Live Demo: https://...\n- GitHub: https://...`}
            value={draft.detailedContextMarkdown}
            onChange={(e) => updateField('detailedContextMarkdown', e.target.value)}
          />
          <p className="mt-1.5 text-right text-[10px] text-slate-400">
            {draft.detailedContextMarkdown.length.toLocaleString()} characters
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Core Identity */}
          <section className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
            <p className="mb-2.5 text-xs font-semibold text-slate-800">Personal Info</p>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="col-span-2">
                <label className={LABEL_CLASS}>Full Name</label>
                <input
                  className={INPUT_CLASS}
                  value={draft.fullName}
                  onChange={(e) => updateField('fullName', e.target.value)}
                  placeholder="Aarav Mehta"
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Email</label>
                <input
                  className={INPUT_CLASS}
                  type="email"
                  value={draft.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="you@domain.com"
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Phone</label>
                <input
                  className={INPUT_CLASS}
                  value={draft.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  placeholder="+1 (415) 555-0194"
                />
              </div>
              <div className="col-span-2">
                <label className={LABEL_CLASS}>Location (City, State / Country)</label>
                <input
                  className={INPUT_CLASS}
                  value={draft.location}
                  onChange={(e) => updateField('location', e.target.value)}
                  placeholder="San Francisco, CA"
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>City</label>
                <input
                  className={INPUT_CLASS}
                  value={draft.city}
                  onChange={(e) => updateField('city', e.target.value)}
                  placeholder="San Francisco"
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Country</label>
                <input
                  className={INPUT_CLASS}
                  value={draft.country}
                  onChange={(e) => updateField('country', e.target.value)}
                  placeholder="United States"
                />
              </div>
            </div>
          </section>

          {/* Links */}
          <section className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
            <p className="mb-2.5 text-xs font-semibold text-slate-800">Links</p>
            <div className="space-y-2">
              <div>
                <label className={LABEL_CLASS}>LinkedIn URL</label>
                <input
                  className={INPUT_CLASS}
                  value={draft.linkedinUrl}
                  onChange={(e) => updateField('linkedinUrl', e.target.value)}
                  placeholder="https://linkedin.com/in/..."
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>GitHub URL</label>
                <input
                  className={INPUT_CLASS}
                  value={draft.githubUrl}
                  onChange={(e) => updateField('githubUrl', e.target.value)}
                  placeholder="https://github.com/..."
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Portfolio / Personal Website</label>
                <input
                  className={INPUT_CLASS}
                  value={draft.portfolioUrl}
                  onChange={(e) => updateField('portfolioUrl', e.target.value)}
                  placeholder="https://yoursite.dev"
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>X / Twitter URL (optional)</label>
                <input
                  className={INPUT_CLASS}
                  value={draft.twitterUrl}
                  onChange={(e) => updateField('twitterUrl', e.target.value)}
                  placeholder="https://x.com/..."
                />
              </div>
            </div>
          </section>

          {/* Logistics & Compensation */}
          <section className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
            <p className="mb-2.5 text-xs font-semibold text-slate-800">Work Logistics &amp; Comp</p>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="col-span-2">
                <label className={LABEL_CLASS}>Work Authorization</label>
                <input
                  className={INPUT_CLASS}
                  value={draft.workAuthorization}
                  onChange={(e) => updateField('workAuthorization', e.target.value)}
                  placeholder="Authorized to work in US / EU / India"
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Requires Sponsorship?</label>
                <select
                  className={INPUT_CLASS}
                  value={draft.requiresSponsorship}
                  onChange={(e) =>
                    updateField('requiresSponsorship', e.target.value as MasterProfile['requiresSponsorship'])
                  }
                >
                  <option value="">Not set</option>
                  <option value="No">No</option>
                  <option value="Yes">Yes</option>
                </select>
              </div>
              <div>
                <label className={LABEL_CLASS}>Years of Experience</label>
                <input
                  className={INPUT_CLASS}
                  value={draft.yearsOfExperience}
                  onChange={(e) => updateField('yearsOfExperience', e.target.value)}
                  placeholder="4"
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Current CTC / Salary</label>
                <input
                  className={INPUT_CLASS}
                  value={draft.currentCtc}
                  onChange={(e) => updateField('currentCtc', e.target.value)}
                  placeholder="$145,000"
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Expected CTC / Salary</label>
                <input
                  className={INPUT_CLASS}
                  value={draft.expectedCtc}
                  onChange={(e) => updateField('expectedCtc', e.target.value)}
                  placeholder="$175,000"
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Notice Period</label>
                <input
                  className={INPUT_CLASS}
                  value={draft.noticePeriod}
                  onChange={(e) => updateField('noticePeriod', e.target.value)}
                  placeholder="2 weeks / Immediate"
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>Willing to Relocate?</label>
                <select
                  className={INPUT_CLASS}
                  value={draft.willingToRelocate}
                  onChange={(e) =>
                    updateField('willingToRelocate', e.target.value as MasterProfile['willingToRelocate'])
                  }
                >
                  <option value="">Not set</option>
                  <option value="Yes">Yes</option>
                  <option value="No">No</option>
                  <option value="Open to discuss">Open to discuss</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className={LABEL_CLASS}>Core Skills (comma-separated)</label>
                <input
                  className={INPUT_CLASS}
                  value={draft.skills}
                  onChange={(e) => updateField('skills', e.target.value)}
                  placeholder="TypeScript, React, Node.js, Python, PostgreSQL, AWS..."
                />
              </div>
            </div>
          </section>

          {/* Work History */}
          <section className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
            <div className="mb-2 flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Briefcase className="h-3.5 w-3.5 text-indigo-600" /> Work History
              </p>
              <button
                type="button"
                onClick={addWork}
                className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-200"
              >
                <Plus className="h-3 w-3" /> Add Role
              </button>
            </div>

            {draft.workHistory.length === 0 ? (
              <p className="text-[11px] text-slate-400">No roles added yet.</p>
            ) : (
              <div className="space-y-2.5">
                {draft.workHistory.map((w, idx) => (
                  <div key={w.id} className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Role #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeWork(idx)}
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        className={INPUT_CLASS}
                        placeholder="Company"
                        value={w.company}
                        onChange={(e) => updateWork(idx, { company: e.target.value })}
                      />
                      <input
                        className={INPUT_CLASS}
                        placeholder="Title"
                        value={w.title}
                        onChange={(e) => updateWork(idx, { title: e.target.value })}
                      />
                      <input
                        className={INPUT_CLASS}
                        placeholder="Start (e.g. 2023-06)"
                        value={w.startDate}
                        onChange={(e) => updateWork(idx, { startDate: e.target.value })}
                      />
                      <input
                        className={INPUT_CLASS}
                        placeholder="End (or Present)"
                        value={w.endDate}
                        onChange={(e) => updateWork(idx, { endDate: e.target.value })}
                      />
                      <textarea
                        className={`${INPUT_CLASS} col-span-2 min-h-[60px]`}
                        placeholder="Impact highlights & metrics..."
                        value={w.highlights}
                        onChange={(e) => updateWork(idx, { highlights: e.target.value })}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Education */}
          <section className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
            <div className="mb-2 flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <GraduationCap className="h-3.5 w-3.5 text-indigo-600" /> Education
              </p>
              <button
                type="button"
                onClick={addEducation}
                className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-200"
              >
                <Plus className="h-3 w-3" /> Add School
              </button>
            </div>

            {draft.education.length === 0 ? (
              <p className="text-[11px] text-slate-400">No education entries added yet.</p>
            ) : (
              <div className="space-y-2.5">
                {draft.education.map((ed, idx) => (
                  <div key={ed.id} className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Education #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeEducation(idx)}
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        className={`${INPUT_CLASS} col-span-2`}
                        placeholder="Institution / University"
                        value={ed.institution}
                        onChange={(e) => updateEducation(idx, { institution: e.target.value })}
                      />
                      <input
                        className={INPUT_CLASS}
                        placeholder="Degree (e.g. B.S.)"
                        value={ed.degree}
                        onChange={(e) => updateEducation(idx, { degree: e.target.value })}
                      />
                      <input
                        className={INPUT_CLASS}
                        placeholder="Field of Study"
                        value={ed.fieldOfStudy}
                        onChange={(e) => updateEducation(idx, { fieldOfStudy: e.target.value })}
                      />
                      <input
                        className={INPUT_CLASS}
                        placeholder="Grad Year (e.g. 2022)"
                        value={ed.endDate}
                        onChange={(e) => updateEducation(idx, { endDate: e.target.value })}
                      />
                      <input
                        className={INPUT_CLASS}
                        placeholder="GPA (optional)"
                        value={ed.gpa}
                        onChange={(e) => updateEducation(idx, { gpa: e.target.value })}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Sticky Save Bar */}
      <div className="fixed right-3 bottom-3 left-3 z-20 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-slate-900/20 transition hover:bg-slate-800 disabled:opacity-60"
        >
          {savedToast ? (
            <>
              <Check className="h-4 w-4 text-emerald-400" /> Saved locally!
            </>
          ) : (
            <>
              <Save className="h-3.5 w-3.5" /> Save Master Profile
            </>
          )}
        </button>
      </div>
    </div>
  );
}
