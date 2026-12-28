# ApplyPilot — Monetization & Launch Playbook

## Positioning (One-Liner)
> **ApplyPilot** — One-click, local-first AI job application autofill. Uses your own Gemini/OpenAI key, never hallucinates, never auto-submits, and finishes applications in 10 seconds inside Chrome.

## Free vs. Pro Monetization Model

| Tier | Price | What's Included | Cost to Run |
| --- | --- | --- | --- |
| **Free (BYOK)** | \$0 forever | Full autofill on Greenhouse, Lever, Ashby, Workday & Generic; Master Profile + Markdown context; Q&A Bank; Capture JD; Single-call batching with your Gemini/OpenAI key; Inline ✨ Regenerate | \$0/user (no backend) |
| **Pro (Lifetime / Monthly)** | \$9/mo or \$49 launch lifetime | Everything in Free + **Managed AI credits** (no API key setup), **Multiple Profile Personas** (e.g., Frontend vs AI Engineer), **Cloud sync across devices**, **Application Tracker**, **JD Keyword Gap Score** & tailored cover letter PDF export | ~\$0.50–\$1.50/user/mo (LLM tokens + DB) |
| **Team / Career Coach** | \$39/mo | Client workspace templates, bulk profile import/export, shared Q&A libraries | Low |

### Why Start With Free BYOK First?
1. **Zero trust barrier:** Job seekers are cautious about uploading resumes to unknown startups. *"100% local-first, zero backend, bring your own free Gemini key"* goes viral on X, Reddit (`r/cscareerquestions`, `r/jobs`), and LinkedIn.
2. **Zero server bill:** You can handle 10,000 installs on day 1 with \$0 hosting cost.
3. **Clear upgrade trigger:** Once users love the workflow, the #1 friction point is getting/pasting an API key + tracking applications — which maps directly to **ApplyPilot Pro**.

## Recommended Launch Assets
1. **Demo Form (`public/demo-form.html`):** Built right into the extension! Open it in Chrome, hit **Capture JD** → **Fill Form**, and record a crisp 25-second screen capture showing:
   - ATS badge detected
   - JD extracted in 1 click
   - 10+ deterministic fields populated instantaneously
   - 3 open-ended questions filled in **1 batched AI call** with subtle blue borders
   - Clicking **✨ Regenerate** to make one answer punchier
   - Highlighting *"Never auto-submits — you stay in control"*
2. **X (Twitter) Launch Post Template:**
   > I got tired of re-typing my LinkedIn, GitHub, and "Why do you want to work here?" 50 times a week.
   >
   > So I built **ApplyPilot** — a local-first Chrome extension that:
   > • Detects Greenhouse, Lever, Ashby & Workday automatically
   > • Captures the JD before you click "Apply"
   > • Autofills every form field in 1 click (React-safe)
   > • Batches ALL open-ended questions into 1 Gemini/OpenAI call
   > • Highlights AI answers with an inline Regenerate button
   > • Zero backend. Your resume never leaves your browser. Never auto-submits.
   >
   > Free on Chrome (BYOK). Demo below 👇
3. **LinkedIn Post Hook:**
   > Hot take: Auto-apply bots are ruining hiring for everyone.
   >
   > I built the opposite: a **human-in-the-loop** AI autofill copilot. It fills the boring fields, drafts concise fact-only answers from your real resume & the JD (no "I am thrilled to apply" slop), and stops before Submit so you review every word.

## Chrome Web Store Publishing Checklist
- [ ] Run `npm run zip` (produces `.output/applypilot-ai-<version>-chrome.zip`).
- [ ] Prepare 128×128 icon (already generated in `public/icon/128.png`).
- [ ] Capture 3–5 screenshots (1280×800): Autofill tab on demo form, Master Profile tab, Q&A Bank tab, Settings tab, inline ✨ Regenerate popover.
- [ ] Provide clear **Privacy Policy URL** (can host a simple GitHub Pages or Notion page stating: *"All profile data, Q&A banks, cached JDs, and API keys are stored solely in chrome.storage.local on the user's device. Data is transmitted directly only to the user-configured LLM API endpoint (Google Gemini or OpenAI) when the user clicks Fill Form or Regenerate."*).
- [ ] Justify each permission in the Chrome Web Store dashboard:
  - `activeTab`: Extract JD and fill form fields on the tab the user explicitly opens ApplyPilot on.
  - `scripting`: Inject the autofill content script on demand on non-listed career sites.
  - `sidePanel`: Display the persistent ApplyPilot UI alongside the job application form.
  - `storage`: Persist the user's Master Profile, Q&A Bank, cached JD, and BYOK settings locally.
