import { useState } from 'react';
import {
  Briefcase,
  Download,
  ExternalLink,
  Search,
  Trash2,
} from 'lucide-react';
import { ATS_META } from '@/lib/ats';
import type { ApplicationStatus, TrackedApplication } from '@/lib/schemas';
import { applicationsToCsv } from '@/lib/storage';

interface TrackerTabProps {
  applications: TrackedApplication[];
  onSaveApplications: (apps: TrackedApplication[]) => Promise<void>;
}

const STATUS_META: Record<ApplicationStatus, { label: string; cls: string }> = {
  saved: { label: 'Saved', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  applied: { label: 'Applied', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  interview: { label: 'Interview', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  offer: { label: 'Offer', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rejected: { label: 'Rejected', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function TrackerTab({ applications, onSaveApplications }: TrackerTabProps) {
  const [query, setQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | ApplicationStatus>('all');

  const filtered = applications.filter((a) => {
    if (filterStatus !== 'all' && a.status !== filterStatus) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      a.company.toLowerCase().includes(q) ||
      a.title.toLowerCase().includes(q) ||
      a.notes.toLowerCase().includes(q)
    );
  });

  const counts = {
    total: applications.length,
    applied: applications.filter((a) => a.status === 'applied').length,
    interview: applications.filter((a) => a.status === 'interview').length,
    offer: applications.filter((a) => a.status === 'offer').length,
  };

  async function updateStatus(id: string, status: ApplicationStatus) {
    const next = applications.map((a) =>
      a.id === id ? { ...a, status, updatedAt: new Date().toISOString() } : a,
    );
    await onSaveApplications(next);
  }

  async function updateNotes(id: string, notes: string) {
    const next = applications.map((a) => (a.id === id ? { ...a, notes } : a));
    await onSaveApplications(next);
  }

  async function deleteApp(id: string) {
    await onSaveApplications(applications.filter((a) => a.id !== id));
  }

  function exportCsv() {
    const csv = applicationsToCsv(applications);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `applypilot-applications-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-3 pb-6">
      <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <Briefcase className="h-3.5 w-3.5 text-indigo-600" />
              Application Tracker ({counts.total})
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Every autofilled job is logged locally so you never lose track.
            </p>
          </div>
          {applications.length > 0 && (
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
            >
              <Download className="h-3 w-3" /> CSV
            </button>
          )}
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
          <div className="rounded-lg bg-blue-50/70 py-1.5">
            <div className="text-sm font-bold text-blue-700">{counts.applied}</div>
            <div className="text-[9px] font-medium text-blue-800/80">Applied</div>
          </div>
          <div className="rounded-lg bg-amber-50/70 py-1.5">
            <div className="text-sm font-bold text-amber-700">{counts.interview}</div>
            <div className="text-[9px] font-medium text-amber-800/80">Interview</div>
          </div>
          <div className="rounded-lg bg-emerald-50/70 py-1.5">
            <div className="text-sm font-bold text-emerald-700">{counts.offer}</div>
            <div className="text-[9px] font-medium text-emerald-800/80">Offers</div>
          </div>
        </div>

        <div className="relative mt-2.5">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pr-2.5 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15"
            placeholder="Filter by company, role, or notes..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="mt-2 flex flex-wrap gap-1">
          {(['all', 'saved', 'applied', 'interview', 'offer', 'rejected'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize transition ${
                filterStatus === st
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-6 text-center">
          <p className="text-xs font-medium text-slate-600">
            {applications.length === 0 ? 'No applications tracked yet.' : 'No matching applications.'}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Click Fill Form on any job application and ApplyPilot logs it here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((app) => {
            const atsMeta = ATS_META[app.ats];
            const stMeta = STATUS_META[app.status];
            return (
              <article
                key={app.id}
                className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-xs font-semibold text-slate-900">
                      {app.title || 'Application'}
                    </h3>
                    <p className="truncate text-[11px] font-medium text-slate-600">
                      {app.company || 'Company'} · {formatDate(app.updatedAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {app.url && !app.url.startsWith('chrome-extension://') && (
                      <a
                        href={app.url}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                        title="Open job link"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteApp(app.id)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete entry"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <select
                    value={app.status}
                    onChange={(e) => updateStatus(app.id, e.target.value as ApplicationStatus)}
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold focus:outline-none ${stMeta.cls}`}
                  >
                    {(Object.keys(STATUS_META) as ApplicationStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                  <span
                    className={`rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ${atsMeta.badgeClass}`}
                  >
                    {atsMeta.label}
                  </span>
                  {typeof app.matchScore === 'number' && app.matchScore > 0 && (
                    <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[9px] font-semibold text-indigo-700">
                      {app.matchScore}% match
                    </span>
                  )}
                  <span className="text-[10px] text-slate-400">
                    {app.filledCount} filled · {app.aiCount} AI
                  </span>
                </div>

                <input
                  type="text"
                  defaultValue={app.notes}
                  onBlur={(e) => updateNotes(app.id, e.target.value)}
                  placeholder="Add note (referral, recruiter name, follow-up date)..."
                  className="mt-2 w-full rounded-lg border border-slate-100 bg-slate-50 px-2 py-1 text-[10px] text-slate-700 placeholder:text-slate-400 focus:border-indigo-300 focus:bg-white focus:outline-none"
                />
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
