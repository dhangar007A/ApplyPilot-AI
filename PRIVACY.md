# Privacy Policy — ApplyPilot

**Effective Date:** December 28, 2026

ApplyPilot ("we", "the extension") is a local-first Chrome Extension designed to help job seekers autofill application forms while keeping full ownership of their personal information.

## 1. Data Stored Locally
All user data created or imported in ApplyPilot is stored exclusively on your device inside Chrome's `chrome.storage.local`:
- Master Profile and Personas (name, contact details, links, work authorization, experience, education, Markdown context)
- Q&A Bank entries
- Cached Job Description text
- Application Tracker entries and notes
- Extension preferences and your Bring-Your-Own-Key (BYOK) Gemini or OpenAI API key

We operate **zero backend servers**, collect **no analytics or telemetry**, and do **not** sell, rent, or transmit your data to any ApplyPilot-owned server.

## 2. Third-Party LLM Requests
When you explicitly click **Fill Form**, **✨ Regenerate**, **Parse Resume**, **Cover Letter**, **Recruiter DM**, or **Test API Connection**, the extension's Background Service Worker sends only the relevant context directly from your browser to the API endpoint you configured:
- **Google Gemini API** (`https://generativelanguage.googleapis.com/*`)
- **OpenAI API** (`https://api.openai.com/*`)

Your requests are governed by your chosen provider's privacy policy and API terms.

## 3. Permissions Used
- `activeTab`: Read the current page's form structure or Job Description only when you interact with ApplyPilot on that tab.
- `scripting`: Inject the autofill content script on demand on non-listed career sites.
- `sidePanel`: Display the ApplyPilot Side Panel alongside the job application form.
- `storage`: Persist your profile, Q&A bank, tracker, cached JD, and settings locally on your device.

## 4. Data Removal
You can delete any individual entry (persona, Q&A item, cached JD, tracked application, or log) directly inside ApplyPilot. Uninstalling the extension removes all `chrome.storage.local` data from your browser.

## 5. Contact
For privacy questions, update this section with your public support email or GitHub repository URL before submitting to the Chrome Web Store.
