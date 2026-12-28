# ApplyPilot — AI Job Application Autofill (Chrome MV3)

A local-first Chrome Extension (Manifest V3) built with **WXT + React 19 + TypeScript + Tailwind CSS v4 + Zod**. Autofills job application forms in one click and drafts tailored, fact-grounded answers to open-ended screening questions using your own **Gemini** or **OpenAI** API key.

## Highlights (v1.1.0)
- **100% Local-First & Private:** Zero backend required. Your profiles, Q&A Bank, cached Job Description, tracker, and API key stay exclusively inside `chrome.storage.local`.
- **Single-Call LLM Batching:** Batches every open-ended question on the page into **one** structured JSON call with `AbortController` timeouts and MV3-safe `429` retry/backoff.
- **Anti-Hallucination & Zero Slop:** First-person answers grounded strictly in your Master Profile with an explicit banned cliché list and `maxlength` / word-limit enforcement.
- **ATS-Aware Deep Scanner & React-Safe Setter:** Dedicated mappers for Greenhouse, Lever, Ashby (`_systemfield_*`), and Workday (`data-automation-id`), plus open Shadow DOM, accessible same-origin iframe, and ARIA combobox/listbox support.
- **JD Match Score & Missing Keywords:** Instant zero-token skill overlap score (`✓` matched / `+` missing) shown right under the cached Job Description.
- **Resume Auto-Parser:** Upload a `.txt` / `.md` / text-based PDF (or paste raw text) to populate structured profile fields + Markdown context in one LLM call.
- **Multi-Persona Profiles & Application Tracker:** Switch between role-specific personas (*Full-Stack*, *AI Engineer*, etc.), auto-log filled applications with status pills, notes, and **CSV Export**.
- **Outreach Copilot:** One-click tailored **Cover Letter** and **Recruiter Cold DM** generator with copy button.
- **Inline ✨ Regenerate + Undo + Shortcut:** Blue highlight & Shadow-DOM-isolated **`✨ Regenerate`** popover, one-click **Undo Last Autofill**, and **`Alt+Shift+F`** keyboard shortcut. **Never auto-clicks Submit.**

## Quickstart

```bash
# 1. Install dependencies
npm install

# 2. Run unit & DOM integration tests
npm test

# 3. Type-check
npm run compile

# 4. Build production Chrome extension (.output/chrome-mv3)
npm run build

# 5. Package Chrome Web Store zip archive
npm run zip
```

### Load Unpacked in Chrome
1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select `.output/chrome-mv3`.
3. Click the **ApplyPilot** icon in your toolbar (or press `Alt+Shift+F`) to open the Side Panel.
4. Click **Sample** in the **Profile** tab (or paste your resume into **Parse Resume**), add your Gemini or OpenAI API key in **Settings**, and click **Try Demo Form** on the **Fill** tab to test everything immediately!

## Project Docs
- [ROADMAP.md](./ROADMAP.md) — Phased engineering & launch roadmap.
- [ARCHITECTURE.md](./ARCHITECTURE.md) — Technical architecture, MV3 messaging diagram, and security model.
- [MONETIZATION_AND_LAUNCH.md](./MONETIZATION_AND_LAUNCH.md) — Free BYOK vs Pro pricing model, X/LinkedIn launch posts, and Chrome Web Store checklist.
- [PRIVACY.md](./PRIVACY.md) — Chrome Web Store–ready privacy policy.
- [AGENTS.md](./AGENTS.md) — Extension safety rules and coding conventions.
- [LICENSE](./LICENSE) — MIT License.
