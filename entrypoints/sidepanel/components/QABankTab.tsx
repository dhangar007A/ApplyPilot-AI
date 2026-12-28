import { useState } from 'react';
import { BookMarked, Plus, Search, Trash2, Check, X, Pencil } from 'lucide-react';
import type { QAEntry } from '@/lib/schemas';

interface QABankTabProps {
  entries: QAEntry[];
  onSaveEntries: (entries: QAEntry[]) => Promise<void>;
}

const INPUT_CLASS =
  'w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/15';

export default function QABankTab({ entries, onSaveEntries }: QABankTabProps) {
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [showForm, setShowForm] = useState(false);

  const filtered = entries.filter((item) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      item.question.toLowerCase().includes(q) ||
      item.answer.toLowerCase().includes(q) ||
      item.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  function startNew() {
    setEditingId(null);
    setQuestion('');
    setAnswer('');
    setTagsInput('');
    setShowForm(true);
  }

  function startEdit(entry: QAEntry) {
    setEditingId(entry.id);
    setQuestion(entry.question);
    setAnswer(entry.answer);
    setTagsInput(entry.tags.join(', '));
    setShowForm(true);
  }

  function cancelForm() {
    setShowForm(false);
    setEditingId(null);
    setQuestion('');
    setAnswer('');
    setTagsInput('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim() || !answer.trim()) return;
    const tags = tagsInput
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    const now = new Date().toISOString();
    let next: QAEntry[];
    if (editingId) {
      next = entries.map((item) =>
        item.id === editingId
          ? { ...item, question: question.trim(), answer: answer.trim(), tags, updatedAt: now }
          : item,
      );
    } else {
      next = [
        {
          id: `qa_${Date.now()}`,
          question: question.trim(),
          answer: answer.trim(),
          tags,
          updatedAt: now,
        },
        ...entries,
      ];
    }

    await onSaveEntries(next);
    cancelForm();
  }

  async function handleDelete(id: string) {
    await onSaveEntries(entries.filter((item) => item.id !== id));
  }

  return (
    <div className="space-y-3 pb-6">
      <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <BookMarked className="h-3.5 w-3.5 text-indigo-600" />
              Q&amp;A Bank ({entries.length})
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Save recurring answers so ApplyPilot reuses exact matches or adapts them to each JD.
            </p>
          </div>
          <button
            type="button"
            onClick={startNew}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-2xs transition hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </div>

        <div className="relative mt-2.5">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            className={`${INPUT_CLASS} pl-8`}
            placeholder="Search saved questions, answers, or tags..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-2.5 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-indigo-950">
              {editingId ? 'Edit Saved Answer' : 'New Saved Answer'}
            </p>
            <button type="button" onClick={cancelForm} className="text-slate-400 hover:text-slate-700">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-700">Question</label>
            <input
              className={INPUT_CLASS}
              placeholder="e.g., Describe a challenging project you shipped"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-700">Answer</label>
            <textarea
              className={`${INPUT_CLASS} min-h-[100px] resize-y`}
              placeholder="Write your verified, fact-rich answer..."
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-700">
              Tags (comma-separated)
            </label>
            <input
              className={INPUT_CLASS}
              placeholder="project, leadership, ai, motivation"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={cancelForm}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
            >
              <Check className="h-3.5 w-3.5" /> Save Entry
            </button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white/70 p-6 text-center">
          <p className="text-xs font-medium text-slate-600">
            {query ? 'No matching Q&A entries.' : 'Your Q&A Bank is empty.'}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Add answers to recurring prompts like &ldquo;Why do you want to work here?&rdquo; to save tokens and keep quality consistent.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs transition hover:border-slate-300"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-xs font-semibold leading-snug text-slate-900">
                  {item.question}
                </h3>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEdit(item)}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                    title="Edit"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-[11px] leading-relaxed text-slate-600">
                {item.answer}
              </p>
              {item.tags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {item.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
