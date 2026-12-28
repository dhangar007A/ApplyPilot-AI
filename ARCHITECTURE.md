# ApplyPilot — Technical Architecture

## High-Level System Diagram

```mermaid
flowchart LR
    subgraph User["Browser Tab (ATS / Careers Page)"]
        DOM["Light DOM + Open Shadow DOM + Same-Origin Iframes"]
        CS["Content Script\n(entrypoints/content.ts)"]
        DOM <--> CS
    end

    subgraph SidePanel["Extension Side Panel (React 19 + Tailwind)"]
        UI["4 Tabs: Autofill | Profile | Q&A Bank | Settings"]
    end

    subgraph BG["Background Service Worker (MV3)"]
        SW["entrypoints/background.ts\nBatch Engine + Retry/Backoff"]
    end

    subgraph Storage["chrome.storage.local"]
        DATA["MasterProfile | QA Bank | Settings | CachedJD | AutofillLog"]
    end

    subgraph LLM["External LLM REST APIs"]
        GEM["Gemini API\n(generativelanguage.googleapis.com)"]
        OAI["OpenAI API\n(api.openai.com)"]
    end

    UI <-->|"Read/Write (Zod validated)"| DATA
    UI -->|"Inject (activeTab) / Message"| CS
    CS -->|"GENERATE_ANSWERS\nREGENERATE_SINGLE"| SW
    SW -->|"Read Profile, Q&A, JD, Settings"| DATA
    SW -->|"Single Batched JSON Call"| GEM
    SW -->|"Single Batched JSON Call"| OAI
    SW -->|"Structured JSON { fieldId: answer }"| CS
    UI -->|"TEST_API_KEY"| SW
```

## Directory Structure

```text
applypilot-ai/
├── ROADMAP.md                    # Phased build & launch plan
├── ARCHITECTURE.md               # This document
├── MONETIZATION_AND_LAUNCH.md    # Pricing, Web Store & X/LinkedIn playbook
├── AGENTS.md                     # Engineering rules & conventions
├── wxt.config.ts                 # WXT manifest V3 config & minimal permissions
├── tsconfig.json
├── package.json
├── public/
│   ├── icon/                     # 16, 32, 48, 128 PNG icons
│   └── demo-form.html            # Realistic interactive ATS test form for demos/QA
├── entrypoints/
│   ├── background.ts             # MV3 Service Worker (LLM batching, retry, demo launcher)
│   ├── content.ts                # ATS declarative content script wrapper
│   ├── demo/                     # Built-in interactive ATS sandbox (demo.html)
│   │   ├── index.html
│   │   └── main.ts
│   └── sidepanel/
│       ├── index.html
│       ├── main.tsx
│       ├── style.css
│       ├── App.tsx
│       └── components/
│           ├── AutofillTab.tsx
│           ├── ProfileTab.tsx
│           ├── QABankTab.tsx
│           └── SettingsTab.tsx
└── lib/                          # Native WXT root alias (@/lib/*)
    ├── schemas.ts                # Zod schemas & TypeScript types
    ├── defaults.ts               # Default settings, empty profile & name splitter
    ├── storage.ts                # Typed chrome.storage.local wrapper + import/export
    ├── license.ts                # Future Pro licensing feature-flag stub
    ├── ats.ts                    # ATS platform detector (Greenhouse, Lever, Ashby, Workday, etc.)
    ├── jd-extractor.ts           # ATS-aware Job Description extractor
    ├── scanner.ts                # Shadow DOM + iframe deep form scanner
    ├── classifier.ts             # Deterministic vs open-ended field classifier + Q&A matcher
    ├── setter.ts                 # React/Angular/Vue-safe value & select setter
    ├── prompts.ts                # Anti-hallucination system & batch prompts
    ├── llm.ts                    # Gemini & OpenAI REST clients with 429 backoff
    ├── messaging.ts              # Typed runtime message helpers
    ├── page-agent.ts             # Shared autofill & Shadow-DOM ✨ Regenerate widget engine
    ├── sample-data.ts            # Sample profile & demo Q&A entries
    └── __tests__/
        └── core.test.ts          # Vitest unit test suite (14 tests)
```

## Security & Privacy Model
- **Minimal Permissions:** `activeTab`, `storage`, `sidePanel`, `scripting`.
- **Host Permissions:** Scoped exclusively to `https://generativelanguage.googleapis.com/*` and `https://api.openai.com/*`.
- **On-Demand + ATS Content Script Injection:** Declarative matching covers major ATS domains (`greenhouse.io`, `lever.co`, `ashbyhq.com`, `myworkdayjobs.com`, `smartrecruiters.com`, `workable.com`, `bamboohr.com`, `icims.com`, `jobvite.com`). For any other website, the Side Panel/Background injects the content script on demand using `activeTab` + `chrome.scripting.executeScript`.
- **Zero Auto-Submit:** ApplyPilot explicitly ignores submit buttons (`type="submit"`, `"Submit application"`, `"Apply now"` click actions) and highlights every AI-generated field for mandatory human review.
- **No Telemetry / No Backend:** All PII and API keys reside only in the user's `chrome.storage.local`. API calls go directly from the background service worker to the user's chosen LLM endpoint.

## Key Engineering Decisions

### 1. Single-Call LLM Batching
Rather than making N sequential/parallel API calls for N open-ended textareas (which hits free-tier RPM limits fast), the content script collects all classified open-ended fields with their `fieldId`, `label`, `placeholder`, `maxLength`, `inferredMaxWords`, and any matched Q&A Bank entry, and sends one `GENERATE_ANSWERS` request to the background worker. The LLM returns strict JSON:
```json
{
  "ap_field_3": "Tailored first-person answer...",
  "ap_field_7": "Another concise metric-driven answer..."
}
```
If the user clicks **✨ Regenerate** on a specific field, only that single field is sent via `REGENERATE_SINGLE`, optionally carrying a user tweak instruction (e.g., `"Make it shorter and mention Kubernetes"`).

### 2. React / Angular / Vue-Safe Value Setting
Modern ATS apps (Ashby, Greenhouse React boards, Workday) control inputs via synthetic state trackers. Plain `el.value = ...` is ignored on submit. `src/lib/setter.ts`:
1. Calls the native prototype setter (`Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set`).
2. Resets React's internal `_valueTracker` when present so React detects the mutation even if identical.
3. Dispatches `input` (with `bubbles: true, composed: true`), `change`, and `blur` events (and `focus` before writing).
4. For `<select>`, matches by exact value, exact label, or fuzzy normalized substring, then uses the native `HTMLSelectElement.prototype.value` setter.
5. For ARIA `combobox`/`listbox` (common in Ashby/Workday), logs manual-assist guidance or sets input text safely without breaking dropdown focus.

### 3. Anti-Hallucination Prompt Contract
- Strict grounding: *ONLY* use facts present in the Master Profile and Q&A Bank. Never fabricate employers, metrics, degrees, or years of experience.
- If a question asks about something absent from the profile, answer honestly and concisely by pivoting to the closest verifiable skill/experience or noting willingness to learn.
- Respect `maxlength` character limits (targeting ~85–92% of the ceiling to leave safety margin) and inferred word counts.
- Explicit banned cliché list (`"I am thrilled to apply"`, `"passionate self-starter"`, `"delve"`, `"leverage my synergy"`, `"rockstar"`, `"game-changer"`, etc.).

### 4. Inline ✨ Regenerate Controls
Injected into a Shadow DOM wrapper (or tightly scoped isolated container with reset CSS) positioned relative to the target textarea so host page CSS cannot break ApplyPilot's button styling, and ApplyPilot's styles never leak into the ATS form.
