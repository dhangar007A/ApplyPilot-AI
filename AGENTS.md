# AGENTS.md — ApplyPilot Development Rules

## Stack & Conventions
- **Framework:** WXT (Web Extension Tools) with React 19, TypeScript (strict), Tailwind CSS v4.
- **Validation:** Zod (`lib/schemas.ts`) for all persisted data, imported JSON, and LLM JSON responses.
- **Storage:** `chrome.storage.local` only. Never store secrets in `chrome.storage.sync` or `localStorage`.
- **Icons:** `lucide-react`.
- **Path Aliases:** Use `@/` pointing to project root (WXT 0.21 default, e.g., `@/lib/storage`).

## Extension Safety Rules (Non-Negotiable)
1. **Minimal Permissions:** Keep `permissions` strictly to `activeTab`, `storage`, `sidePanel`, `scripting`. Never add `tabs`, `history`, `cookies`, or broad `<all_urls>` host permissions without explicit user approval.
2. **Never Auto-Submit:** Never programmatically click submit buttons or trigger form `.submit()`.
3. **Never Bypass CAPTCHAs / Anti-Bot:** Do not interact with reCAPTCHA, hCaptcha, Cloudflare Turnstile, or similar widgets.
4. **React-Safe Mutations:** Always use native prototype value setters and dispatch bubbling `input`, `change`, and `blur` events.
5. **Single-Call Batching:** Keep all open-ended questions on a page batched into one LLM request per Fill action to minimize cost and rate limits.
6. **Anti-Hallucination:** System prompt must forbid inventing metrics, employers, degrees, or unverified claims, and explicitly ban generic AI clichés.
7. **Isolated Injected UI:** Any floating button/popover injected into host pages (e.g., `✨ Regenerate`) must live inside a Shadow DOM host so page styles cannot break it and our CSS cannot leak into host forms.

## Verification Commands
- `npm run compile` — TypeScript check (`tsc --noEmit`).
- `npm run test` — Run unit tests (`vitest run`).
- `npm run build` — Production extension build (`.output/chrome-mv3`).
- `npm run zip` — Package Chrome Web Store zip archive.
