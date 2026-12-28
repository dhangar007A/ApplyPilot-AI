# ApplyPilot — AI Job Application Autofill (Chrome MV3)

A local-first Chrome Extension (Manifest V3) built with **WXT + React 19 + TypeScript + Tailwind CSS v4 + Zod**. Autofills job application forms in one click and drafts tailored, fact-grounded answers to open-ended screening questions using your own **Gemini** or **OpenAI** API key.

## Highlights
- **100% Local-First & Private:** Zero backend required. Your Master Profile, Q&A Bank, cached Job Description, and API key stay exclusively inside `chrome.storage.local`.
- **Single-Call LLM Batching:** Batches every open-ended question on the page into **one** structured JSON call to minimize latency and stay well inside free-tier RPM limits.
- **Anti-Hallucination & Zero Slop:** First-person answers grounded strictly in your Master Profile with an explicit banned cliché list and `maxlength` / word-limit enforcement.
- **React / Angular-Safe Autofiller:** Uses native prototype property descriptors (`HTMLInputElement`, `HTMLTextAreaElement`, `HTMLSelectElement`) and dispatches bubbling `input`, `change`, and `blur` events.
- **Deep DOM Scanner:** Traverses light DOM, open Shadow DOMs, and accessible same-origin iframes across Greenhouse, Lever, Ashby, Workday, SmartRecruiters, Workable, BambooHR, iCIMS, Jobvite, and Generic forms.
- **Inline ✨ Regenerate Controls:** AI-filled textareas get a subtle blue highlight and a Shadow-DOM-isolated floating **✨ Regenerate** button with quick tweak chips (`Shorter`, `More metrics`, `Conversational`) and custom instructions.
- **Never Auto-Submits:** Human-in-the-loop by design.

## Quickstart

```bash
# 1. Install dependencies
npm install

# 2. Run unit tests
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
3. Click the **ApplyPilot** icon in your toolbar to open the Side Panel.
4. Click **Load Sample** in the Profile tab (or fill in your own profile), add your Gemini or OpenAI API key in **Settings**, and click **Try Demo Form** on the Autofill tab to test the complete workflow immediately!

## Project Docs
- [ROADMAP.md](./ROADMAP.md) — Phased engineering & launch roadmap.
- [ARCHITECTURE.md](./ARCHITECTURE.md) — Technical architecture, MV3 messaging diagram, and security model.
- [MONETIZATION_AND_LAUNCH.md](./MONETIZATION_AND_LAUNCH.md) — Free BYOK vs Pro pricing model, X/LinkedIn launch posts, and Chrome Web Store checklist.
- [AGENTS.md](./AGENTS.md) — Extension safety rules and coding conventions.
