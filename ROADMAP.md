# ApplyPilot — Product & Engineering Roadmap

ApplyPilot is a local-first Chrome Extension (Manifest V3) that autofills job application forms in one click and generates tailored, fact-grounded answers to open-ended screening questions using the user's Master Profile and the active Job Description (JD).

## Vision & Differentiators
- **100% Local-First & Private:** Zero backend required for MVP. Resume, Q&A bank, and API keys stay strictly inside `chrome.storage.local`.
- **Single-Call LLM Batching:** All open-ended questions on a page are answered in **one** structured JSON call to stay under free-tier RPM limits and cut latency by 4–8×.
- **Anti-Hallucination & Human-in-the-Loop:** Grounded strictly in the Master Profile with zero AI clichés. Every AI-filled field gets a subtle blue highlight, an inline **✨ Regenerate** button, and **never** auto-clicks Submit.
- **Works Everywhere:** Dedicated mappers for Greenhouse, Lever, Ashby, and Workday, plus a resilient Generic scanner that traverses open Shadow DOMs and accessible iframes.
- **Launch & Monetization Ready:** Clean BYOK MVP ready for Chrome Web Store, plus modular hooks for future Pro features (cloud sync, managed AI credits, resume tailoring, application tracker).

---

## Execution Phases

### Phase 1 — Foundation & Project Scaffold
- [x] Document architecture, roadmap, conventions, and launch strategy (`ROADMAP.md`, `ARCHITECTURE.md`, `AGENTS.md`, `MONETIZATION_AND_LAUNCH.md`).
- [x] Scaffold **WXT + React 19 + TypeScript + Tailwind CSS v4** project.
- [x] Configure `wxt.config.ts` with minimal permissions: `activeTab`, `storage`, `sidePanel`, `scripting`, and scoped API host permissions (`generativelanguage.googleapis.com`, `api.openai.com`).
- [x] Configure strict TypeScript, path aliases (`@/`), Lucide icons, and brand icons (PNG 16/32/48/128).
- [x] Establish design system tokens (crisp indigo-slate palette, subtle animations, accessible focus states).

### Phase 2 — Data Layer, Persistence & Side Panel UI
- [x] Define **Zod** schemas (`lib/schemas.ts`) for `MasterProfile`, `QAEntry`, `AppSettings`, `CachedJD`, `AutofillLog`, and runtime messages.
- [x] Build typed `chrome.storage.local` repository (`lib/storage.ts`) with safe defaults, Zod validation on read/write, and JSON import/export helpers.
- [x] Build **Side Panel** (`entrypoints/sidepanel/`) with 4 clean tabs:
  - **Autofill (Home):** Detected ATS badge, live JD status card, **Capture JD** button, **Fill Form** button, basic-only mode, activity status log, and AI-filled fields review list.
  - **Master Profile:** Structured JSON form (personal info, links, work authorization, experience, CTC, notice period, education, work history) + Detailed Context (Markdown) editor + Sample Profile loader + Import/Export JSON.
  - **Q&A Bank:** Add/edit/delete/search recurring Q&A pairs with tags and smart keyword matching.
  - **Settings:** Provider selector (Gemini / OpenAI), BYOK API key input with show/hide & connection test button, model picker (`gemini-2.5-flash`, `gemini-2.5-flash-lite`, `gpt-4o-mini`, etc. + custom model), Tone selector (`Direct & Metric-Driven`, `Conversational`, `Formal`), default max word count, and safety toggles.

### Phase 3 — DOM Scanner, ATS Mappers & React-Safe Autofiller
- [x] Build **ATS Detector** (`lib/ats.ts`): Detects Greenhouse, Lever, Ashby, Workday, SmartRecruiters, Workable, BambooHR, iCIMS, Jobvite, or Generic from URL and DOM signatures.
- [x] Build **JD Extractor** (`lib/jd-extractor.ts`): Smart container selectors per ATS + readability-style fallback scoring for generic job boards; strips nav/footer noise and caches in `chrome.storage.local` with URL, title, company, and timestamp.
- [x] Build **Deep DOM Scanner** (`lib/scanner.ts`): Traverses light DOM, open Shadow DOMs, and accessible same-origin iframes for `input`, `textarea`, `select`, radio groups, and ARIA `combobox`/`listbox` controls. Extracts robust labels and detects `maxlength` / word-limit hints from labels/helper text.
- [x] Build **Field Classifier & Deterministic Mapper** (`lib/classifier.ts`):
  - Maps deterministic fields (first/last/full name, email, phone, location/city, LinkedIn, GitHub, portfolio, current company/title, years of experience, work authorization, sponsorship, CTC, notice period, school, degree, graduation year).
  - Handles `<select>` option fuzzy matching and radio/yes-no work-authorization groups.
  - Classifies open-ended textareas / long-text inputs and matches against the **Q&A Bank** first.
- [x] Build **React/Angular-Safe Value Setter** (`lib/setter.ts`): Uses native prototype property descriptors (`HTMLInputElement`, `HTMLTextAreaElement`, `HTMLSelectElement`) and dispatches `{ bubbles: true, composed: true }` `input`, `change`, and `blur` events.
- [x] Build **Content Script & Shared Page Agent** (`entrypoints/content.ts` + `lib/page-agent.ts`): Handles `PING`, `DETECT_ATS`, `CAPTURE_JD`, `RUN_AUTOFILL`, `SCROLL_TO_FIELD`, and `CLEAR_HIGHLIGHTS`. Injects subtle blue outline + Shadow-DOM-isolated floating **✨ Regenerate** button with tweak popover. Never auto-clicks Submit.

### Phase 4 — Background Service Worker LLM Batching Engine
- [x] Build **Prompt Builder** (`lib/prompts.ts`): Strict first-person, Master-Profile-only anti-hallucination system prompt, anti-cliché banned phrase list, JD tailoring, Q&A Bank reuse/adaptation, tone presets, and per-field character/word limits.
- [x] Build **LLM Client** (`lib/llm.ts`): Direct REST `fetch` to **Gemini API** and **OpenAI API**, strict JSON parsing with fence-stripping, and API key connection test helper.
- [x] Build **Background Service Worker** (`entrypoints/background.ts`): Registers side panel behavior (`openPanelOnActionClick: true`), handles `GENERATE_ANSWERS` (single batched call), `REGENERATE_SINGLE`, `TEST_API_KEY`, and `OPEN_DEMO_PAGE`.

### Phase 5 — Resilience, Error Handling & Verification
- [x] Exponential backoff retry on HTTP `429` (rate limit) and transient `5xx` errors, respecting `Retry-After` headers.
- [x] Clear, actionable UI errors for missing API key, invalid API key (401/403), empty JD warning, restricted `chrome://` pages, and non-matching JSON output.
- [x] Interactive Demo Sandbox (`entrypoints/demo/index.html`) for instant testing & X/LinkedIn demo recordings.
- [x] Unit tests (`lib/__tests__/core.test.ts` — 14/14 passing via Vitest).
- [x] TypeScript check (`npm run compile`), production build (`npm run build`), and Chrome Web Store `.zip` package (`npm run zip`).

### Phase 6 — Growth & Monetization (Post-MVP)
- [ ] Publish v1.0 (Free + BYOK) on Chrome Web Store with privacy policy & store screenshots.
- [ ] Execute X & LinkedIn build-in-public launch using the demo form & real Greenhouse/Lever/Ashby flow (see `MONETIZATION_AND_LAUNCH.md`).
- [ ] Introduce **ApplyPilot Pro** (optional backend): Managed AI credits (no API key setup) and cloud sync across devices.
- [ ] Connect ExtensionPay / LemonSqueezy / Stripe license verification via `lib/license.ts` feature-flag interface.

---

### Phase 7 — Audit Hardening, Bug Fixes & Undo Autofill
- [x] Fix unsaved-edits loss on tab switching (keep tabs mounted + dirty indicator badge).
- [x] Add `AbortController` request timeout (25s) and MV3-safe retry caps to `lib/llm.ts`.
- [x] Fix `ownerDocument` lookups across `lib/page-agent.ts` for accessible same-origin iframes and Shadow DOMs.
- [x] Respect `highlightAiFields: false` for the floating `✨ Regenerate` widget as well as the blue border.
- [x] Fix `lib/classifier.ts` false positives (`/\bsource\b/`, relocate city vs yes/no, numeric `<input type="number">` salary coercion).
- [x] Fix dynamic SPA `fieldId` collision risk in `lib/scanner.ts`.
- [x] Improve `lib/jd-extractor.ts` block selection (stop breaking prematurely at 400 chars; keep role header metadata).
- [x] Improve React 18/19 radio button selection in `lib/setter.ts` (use native `.click()` when unchecked).
- [x] Filter `chrome.tabs.onUpdated` in `entrypoints/sidepanel/App.tsx` to active tab only.
- [x] Fix custom model `<select>` UX in `SettingsTab.tsx`, warn before overwriting profile on `Load Sample`, remove unused `activeTabUrl` prop.
- [x] Add **Undo Last Autofill** snapshot & button to revert filled fields safely in 1 click.

### Phase 8 — ATS Power-Ups, JD Match Score & Resume Auto-Parser
- [x] Build **Dedicated ATS Field Mappers** (`lib/ats-mappers.ts`) for Greenhouse, Lever, Ashby (`_systemfield_*`), and Workday (`data-automation-id`).
- [x] Add safe **ARIA Combobox / Listbox** assisted option selection for Ashby/Workday dropdowns.
- [x] Build **JD Match Score & Missing Keywords** (`lib/jd-match.ts`) — zero-token local skill/keyword overlap score with matched & missing keyword chips in the Autofill tab.
- [x] Build **Resume Upload / Paste → Master Profile Auto-Parser** (`lib/resume-parser.ts`) — extracts text from `.txt`/`.md`/simple PDFs (or pasted text) and populates structured profile fields + Markdown context in one LLM call.
- [x] Add `Alt+Shift+F` keyboard shortcut (`commands` in `wxt.config.ts`) to trigger autofill instantly.

### Phase 9 — Application Tracker, Outreach Copilot & Multi-Persona Profiles
- [x] Add **Application Tracker** tab with auto-logging on autofill, status pipeline (`Saved → Applied → Interview → Offer → Rejected`), notes, search, delete, and **Export CSV**.
- [x] Add **One-Click Cover Letter & Recruiter Cold DM Generator** in the Autofill tab using cached JD + Master Profile.
- [x] Add **Multi-Persona Profiles** (create, rename, duplicate, switch, delete role-specific profiles like *Full-Stack* vs *AI Engineer*).

### Phase 10 — Store Compliance, Expanded Testing & Final Packaging
- [x] Add `PRIVACY.md` ready for Chrome Web Store listing.
- [x] Expand automated tests: `lib/__tests__/core.test.ts` (21 unit tests), `lib/__tests__/llm.test.ts` (5 mocked `fetch` tests), and `lib/__tests__/dom.test.ts` (8 `jsdom` integration tests covering `scanner.ts`, `setter.ts`, and `jd-extractor.ts`).
- [x] Add GitHub Actions CI workflow (`.github/workflows/ci.yml`), MIT `LICENSE`, updated `PRIVACY.md`, and `Alt+Shift+F` shortcut report/tracker persistence.
- [ ] Optional future: add full `pdfjs-dist` worker for compressed/scanned PDFs.
- [x] Verify `npm run compile`, `npm test`, `npm run build`, and `npm run zip`.
