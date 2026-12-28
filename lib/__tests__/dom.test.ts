// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { extractJobDescription } from '../jd-extractor';
import { extractFieldLabel, scanFormFields } from '../scanner';
import {
  getSnapshotValue,
  setCheckboxOrRadio,
  setComboboxValue,
  setElementValue,
  setSelectValue,
} from '../setter';

function mockVisibleLayout(el: HTMLElement) {
  Object.defineProperty(el, 'getBoundingClientRect', {
    value: () => ({ width: 220, height: 34, top: 20, left: 20, right: 240, bottom: 54 }),
    configurable: true,
  });
}

beforeEach(() => {
  document.body.innerHTML = '';
  // Polyfill CSS.escape if missing in jsdom
  if (typeof globalThis.CSS === 'undefined' || !globalThis.CSS.escape) {
    globalThis.CSS = {
      escape: (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '\\$&'),
    } as typeof CSS;
  }
});

describe('DOM Scanner (jsdom)', () => {
  it('extracts labels from <label for>, aria-label, wrapping label, and preceding sibling', () => {
    document.body.innerHTML = `
      <label for="f_email">Email Address *</label>
      <input id="f_email" type="email" />

      <input id="f_gh" aria-label="GitHub Profile URL" type="url" />

      <label>Portfolio Link <input id="f_port" type="url" /></label>

      <div>
        <div>Years of Experience</div>
        <input id="f_yoe" type="number" />
      </div>
    `;
    expect(extractFieldLabel(document.getElementById('f_email')!)).toBe('Email Address');
    expect(extractFieldLabel(document.getElementById('f_gh')!)).toBe('GitHub Profile URL');
    expect(extractFieldLabel(document.getElementById('f_port')!)).toBe('Portfolio Link');
    expect(extractFieldLabel(document.getElementById('f_yoe')!)).toBe('Years of Experience');
  });

  it('skips CAPTCHA, hidden, password, file, and checkbox fields and assigns unique monotonic IDs', () => {
    document.body.innerHTML = `
      <input id="first" data-applypilot-id="ap_field_10" type="text" placeholder="First name" />
      <input id="new_top" type="text" placeholder="Last name" />
      <input id="g-recaptcha-response" name="g-recaptcha-response" type="text" />
      <input id="secret" type="password" />
      <input id="resume" type="file" />
      <input id="agree" type="checkbox" />
      <textarea id="why" maxlength="500" placeholder="Why do you want to join?"></textarea>
    `;
    document.querySelectorAll<HTMLElement>('input, textarea').forEach(mockVisibleLayout);

    const fields = scanFormFields(document);
    const ids = fields.map((f) => f.id);
    expect(ids).toContain('first');
    expect(ids).toContain('new_top');
    expect(ids).toContain('why');
    expect(ids).not.toContain('g-recaptcha-response');
    expect(ids).not.toContain('secret');
    expect(ids).not.toContain('resume');
    expect(ids).not.toContain('agree');

    const fieldIds = fields.map((f) => f.fieldId);
    expect(new Set(fieldIds).size).toBe(fieldIds.length);
    const newTop = fields.find((f) => f.id === 'new_top')!;
    expect(Number(newTop.fieldId.replace('ap_field_', ''))).toBeGreaterThan(10);
  });
});

describe('React-Safe Setter (jsdom)', () => {
  it('dispatches bubbling input, change, and blur events on inputs and textareas', () => {
    const input = document.createElement('input');
    input.type = 'text';
    document.body.appendChild(input);

    const events: string[] = [];
    ['input', 'change', 'blur'].forEach((evt) =>
      input.addEventListener(evt, () => events.push(evt)),
    );

    const res = setElementValue(input, 'Aarav Mehta');
    expect(res.ok).toBe(true);
    expect(input.value).toBe('Aarav Mehta');
    expect(events).toEqual(['input', 'change', 'blur']);
  });

  it('coerces salary range text on number inputs', () => {
    const num = document.createElement('input');
    num.type = 'number';
    document.body.appendChild(num);

    const res = setElementValue(num, '$175,000 - $195,000');
    expect(res.ok).toBe(true);
    expect(num.value).toBe('175000');
  });

  it('fuzzy matches <select> options cleanly and skips placeholder entries', () => {
    document.body.innerHTML = `
      <select id="src">
        <option value="">Select one...</option>
        <option value="li">LinkedIn</option>
        <option value="ref">Employee Referral</option>
      </select>
    `;
    const sel = document.getElementById('src') as HTMLSelectElement;
    const res = setSelectValue(sel, 'linkedin');
    expect(res).toEqual({ ok: true, matchedLabel: 'LinkedIn' });
    expect(sel.value).toBe('li');
  });

  it('selects radio buttons and reads snapshots for Undo', () => {
    document.body.innerHTML = `
      <input type="radio" name="spon" id="r_yes" value="Yes" />
      <input type="radio" name="spon" id="r_no" value="No" checked />
    `;
    const yes = document.getElementById('r_yes') as HTMLInputElement;
    const no = document.getElementById('r_no') as HTMLInputElement;
    expect(getSnapshotValue(yes, [yes, no])).toBe('No');

    setCheckboxOrRadio(yes, true);
    expect(yes.checked).toBe(true);
    expect(no.checked).toBe(false);
    expect(getSnapshotValue(yes, [yes, no])).toBe('Yes');
  });

  it('clicks matching ARIA listbox option on comboboxes', () => {
    document.body.innerHTML = `
      <input id="combo" role="combobox" aria-controls="lb" type="text" />
      <ul id="lb" role="listbox">
        <li role="option" id="opt_in">India</li>
        <li role="option" id="opt_us">United States</li>
      </ul>
    `;
    const combo = document.getElementById('combo') as HTMLInputElement;
    const optUs = document.getElementById('opt_us')!;
    const clickSpy = vi.fn();
    optUs.addEventListener('click', clickSpy);

    const res = setComboboxValue(combo, 'United States');
    expect(res).toEqual({ ok: true, matchedLabel: 'United States' });
    expect(clickSpy).toHaveBeenCalledTimes(1);
  });
});

describe('JD Extractor (jsdom)', () => {
  it('preserves header metadata and prefers the richest JD container', () => {
    document.body.innerHTML = `
      <main>
        <div class="job-post-content">
          <p>Short company intro blurb that is well over 180 characters long just to make sure the extractor does not stop prematurely on the short summary when a full job description sits right next to it in the document structure.</p>
        </div>
        <article id="content">
          <header>
            <h1 class="app-title">Staff Platform Engineer</h1>
            <span class="company-name">NovaStack</span>
          </header>
          <p>Build distributed TypeScript, Node.js, PostgreSQL, and Kubernetes systems serving 500k daily engineers across North America and Europe. You will partner closely with product and AI teams to ship reliable real-time APIs, evaluation pipelines, and developer tooling with sub-200ms p95 latency targets and strong observability practices.</p>
          <p>Requirements include 5+ years of backend or full-stack experience, strong systems design intuition, production LLM integration experience, and a track record of measurable reliability improvements across high-throughput distributed services.</p>
        </article>
      </main>
    `;

    const jd = extractJobDescription(document, 'https://boards.greenhouse.io/novastack/jobs/42');
    expect(jd.ats).toBe('greenhouse');
    expect(jd.title).toBe('Staff Platform Engineer');
    expect(jd.company).toBe('NovaStack');
    expect(jd.text).toContain('Staff Platform Engineer');
    expect(jd.text).toContain('distributed TypeScript');
    expect(jd.text).toContain('sub-200ms p95 latency');
  });
});
