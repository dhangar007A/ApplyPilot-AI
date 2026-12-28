<div align="center">

<img src="./docs/screenshots/hero-banner.png" alt="ApplyPilot AI — One-click local-first job application autofill for Chrome" width="100%" />

# ApplyPilot AI

**Fill job applications in seconds — without re-typing your resume or risking fake AI fluff.**

A free, privacy-first Chrome Extension that fills out job forms in one click and drafts short, honest answers to screening questions using **your own resume** and **your own Gemini or OpenAI key**.

[![CI](https://github.com/dhangar007A/ApplyPilot-AI/actions/workflows/ci.yml/badge.svg)](https://github.com/dhangar007A/ApplyPilot-AI/actions/workflows/ci.yml)
[![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4f46e5?logo=googlechrome&logoColor=white)](#install-in-chrome-2-minutes)
[![100% Local](https://img.shields.io/badge/Privacy-100%25%20Local--First-10b981)](#privacy--safety)
[![License: MIT](https://img.shields.io/badge/License-MIT-slate)](./LICENSE)

[Quick Install](#install-in-chrome-2-minutes) · [Screenshots](#screenshots) · [How It Works](#how-it-works-in-3-steps) · [Features](#features) · [Developer Guide](#developer-guide)

</div>

---

## Why Use ApplyPilot?

Applying to 20–50 jobs means typing your name, email, LinkedIn, GitHub, university, notice period, and *"Why do you want to work here?"* over and over again.

**ApplyPilot helps you apply faster while keeping you 100% in control:**
- **No servers, no account required:** Your resume, answers, and API key stay only inside your browser (`chrome.storage.local`).
- **No made-up facts:** Every AI answer is written in first person using **only** facts from your real profile — never invented jobs, numbers, or cliché phrases like *"I am thrilled to apply"*.
- **You always review before submitting:** AI-filled boxes are outlined in blue with a **`✨ Regenerate`** button. ApplyPilot **never** clicks Submit automatically.

---

## How It Works in 3 Steps

| Step | What you do | What ApplyPilot does |
| :---: | :--- | :--- |
| **1** | **Set up your profile once** | Paste your resume (or upload a `.txt` / `.md` / PDF) in **Profile** → **Parse Resume**, or type your details directly. |
| **2** | **Click `Capture JD` on a job post** | Saves the job description locally and shows an instant **Skill Match %** (`✓` matched / `+` missing keywords) — even if clicking *Apply* redirects you to a new page. |
| **3** | **Click `Fill Form` (or press `Alt+Shift+F`)** | Fills all basic fields immediately (green outline), writes all open-ended answers in **one single AI call** (blue outline), adds a **`✨ Regenerate`** button to tweak any answer, and logs the job in your **Tracker**. |

---

## Screenshots

### Full Autofill on a Job Application Form
Basic fields are outlined in **green**. AI-drafted screening answers are outlined in **blue** with a floating **`✨ Regenerate`** button so you can make any answer shorter, warmer, or more metric-driven before submitting.

<p align="center">
  <img src="./docs/screenshots/demo-autofilled.png" alt="ApplyPilot autofilled job application form with green deterministic highlights, blue AI highlights, and Regenerate button" width="100%" />
</p>

### Side Panel Tabs

<table>
  <tr>
    <th align="center">Fill (Home &amp; JD Match)</th>
    <th align="center">Profile &amp; Personas</th>
  </tr>
  <tr>
    <td align="center"><img src="./docs/screenshots/sidepanel-autofill.png" alt="ApplyPilot Autofill tab showing Greenhouse badge, JD match score, and Fill Form button" width="320" /></td>
    <td align="center"><img src="./docs/screenshots/sidepanel-profile.png" alt="ApplyPilot Profile tab showing multi-persona switcher, Parse Resume button, and structured fields" width="320" /></td>
  </tr>
  <tr>
    <th align="center">Application Tracker</th>
    <th align="center">Settings (BYOK &amp; Style)</th>
  </tr>
  <tr>
    <td align="center"><img src="./docs/screenshots/sidepanel-tracker.png" alt="ApplyPilot Tracker tab showing Applied, Interview, and Offer counts with CSV export" width="320" /></td>
    <td align="center"><img src="./docs/screenshots/sidepanel-settings.png" alt="ApplyPilot Settings tab showing Gemini/OpenAI selector, tone presets, and word limit slider" width="320" /></td>
  </tr>
</table>

---

## Features

- **Smart Form Detection:** Built-in support for **Greenhouse, Lever, Ashby, Workday, SmartRecruiters, Workable, BambooHR, iCIMS, Jobvite**, and generic career pages (including Shadow DOM and same-origin iframes).
- **Single-Call AI Batching:** All open-ended questions on a page are answered in **one** API request — faster and far cheaper than calling the AI per textbox.
- **JD Match Score:** Zero-cost local keyword check showing which skills in the job post match your profile (`✓`) and which are missing (`+`).
- **Resume Auto-Parser:** Paste your resume text (or upload `.txt` / `.md` / simple PDF) to auto-fill your structured profile and Markdown achievements.
- **Multi-Persona Profiles:** Create separate profiles for different roles (for example, *Full-Stack Engineer* vs. *Frontend Lead*) and switch in one click.
- **Q&A Bank:** Save answers to recurring questions so ApplyPilot reuses exact matches directly or adapts them to each job description.
- **Outreach Copilot:** One-click **Cover Letter** and **Recruiter Cold DM** generator tailored to the cached JD, with a Copy button.
- **Application Tracker + CSV Export:** Every filled application is logged automatically with status pills (`Saved`, `Applied`, `Interview`, `Offer`, `Rejected`), inline notes, filters, and CSV export.
- **Undo & Keyboard Shortcut:** Revert filled fields in one click with **Undo**, or trigger autofill anytime with **`Alt+Shift+F`**.

---

## Install in Chrome (2 Minutes)

> No backend or paid subscription required. You only need a free **Google Gemini API key** (or an OpenAI API key).

### 1. Build the Extension
Make sure you have [Node.js](https://nodejs.org/) (v20+) installed, then run:

```bash
git clone https://github.com/dhangar007A/ApplyPilot-AI.git
cd ApplyPilot-AI
npm install
npm run build
```

*(This creates the ready-to-load extension inside `.output/chrome-mv3`.)*

### 2. Load It into Chrome
1. Open Chrome and go to `chrome://extensions`.
2. Turn **ON** **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select the `.output/chrome-mv3` folder inside this project.
5. Pin **ApplyPilot** to your Chrome toolbar and click the icon to open the Side Panel.

### 3. Add Your Profile & Free API Key
1. Open the **Profile** tab → click **Sample** (to test quickly) or **Parse Resume** (to import your real resume) → click **Save Master Profile**.
2. Open the **Settings** tab → choose **Google Gemini** (has a generous free tier from [Google AI Studio](https://aistudio.google.com/apikey)) or **OpenAI** → paste your API key → click **Test API Connection** → click **Save Settings**.
3. Open the **Fill** tab → click **Try Demo Form** → click **Capture JD** → click **Fill Form**.

---

## Supported Job Sites

| Platform | Auto-Detected | Field Mapping |
| :--- | :---: | :---: |
| **Greenhouse** | Yes | Dedicated + Regex |
| **Lever** | Yes | Dedicated + Regex |
| **Ashby** | Yes | Dedicated + Regex |
| **Workday** | Yes | Dedicated + Regex |
| **SmartRecruiters / Workable / BambooHR / iCIMS / Jobvite** | Yes | Smart Regex + Combobox |
| **Any other company careers page** | On demand (`activeTab`) | Smart Regex + Shadow DOM |

---

## Privacy & Safety

- **100% Local Storage:** All profile data, Q&A answers, cached JDs, tracked applications, and API keys are stored strictly in `chrome.storage.local` on your computer.
- **Minimal Permissions:** Uses only `activeTab`, `storage`, `sidePanel`, and `scripting`. Network host permissions are restricted strictly to `https://generativelanguage.googleapis.com/*` and `https://api.openai.com/*`.
- **No Auto-Submit:** Never clicks Submit buttons or submits forms.
- **No CAPTCHA Bypass:** Explicitly skips reCAPTCHA, hCaptcha, Cloudflare Turnstile, and honeypot fields.
- Read the full policy in [PRIVACY.md](./PRIVACY.md).

---

## Developer Guide

```bash
npm run dev       # Start WXT dev mode with hot reload
npm run compile   # Type-check with TypeScript (strict)
npm test          # Run unit, mocked-LLM, and jsdom DOM tests (34 tests)
npm run build     # Build production Chrome MV3 extension (.output/chrome-mv3)
npm run zip       # Package Chrome Web Store zip (.output/applypilot-ai-1.1.0-chrome.zip)
```

### Documentation
- [ROADMAP.md](./ROADMAP.md) — Completed phases and future ideas
- [ARCHITECTURE.md](./ARCHITECTURE.md) — System diagram, MV3 messaging, and design decisions
- [MONETIZATION_AND_LAUNCH.md](./MONETIZATION_AND_LAUNCH.md) — Pricing model, X/LinkedIn launch templates, and Web Store checklist
- [PRIVACY.md](./PRIVACY.md) — Privacy policy for Chrome Web Store review
- [AGENTS.md](./AGENTS.md) — Engineering conventions and safety rules

---

## License

Released under the [MIT License](./LICENSE). Feel free to use, fork, and build on it.
