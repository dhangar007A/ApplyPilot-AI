import type { ATSPlatform, CachedJD } from './schemas';
import { detectATSFromDocument } from './ats';

const JD_SELECTORS: Record<ATSPlatform, string[]> = {
  greenhouse: [
    '.job__description',
    '.job-post-content',
    '.job-post',
    '[class*="job-post" i]',
    '[class*="job__description" i]',
    '#content',
    '#main',
  ],
  lever: ['.section-wrapper.page-full-width', '[data-qa="job-description"]', '.posting-page'],
  ashby: ['[class*="ashby-job-posting-brief-description"]', '[class*="description"]', 'main'],
  workday: ['[data-automation-id="jobPostingDescription"]', 'main'],
  smartrecruiters: ['.job-sections', '[itemprop="description"]', 'main'],
  workable: ['[data-ui="job-description"]', 'main'],
  bamboohr: ['.BambooHR-ATS-Description', '.job-description', 'main'],
  icims: ['.iCIMS_JobContent', '.iCIMS_InfoMsg_Job', 'main'],
  jobvite: ['.jv-job-detail-description', 'main'],
  generic: [
    '[itemprop="description"]',
    '[class*="job-description" i]',
    '[id*="job-description" i]',
    '[class*="jobDescription" i]',
    '[id*="jobDescription" i]',
    '[class*="posting-description" i]',
    '[data-testid*="description" i]',
    'article',
    'main',
  ],
};

function cleanText(raw: string): string {
  return raw
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function getVisibleTextFromElement(el: Element): string {
  const clone = el.cloneNode(true) as HTMLElement;
  // Preserve <header> text inside main/article containers since many boards keep job title/location there
  clone
    .querySelectorAll('script, style, nav, footer, noscript, svg, button, form#application_form, #grnhse_app')
    .forEach((n) => n.remove());
  return cleanText((clone.innerText || clone.textContent || '').trim());
}

function extractTitle(doc: Document, ats: ATSPlatform): string {
  const selectors =
    ats === 'greenhouse'
      ? ['h1.app-title', '.job__title h1', 'h1']
      : ats === 'lever'
        ? ['.posting-headline h2', 'h1', 'h2']
        : ats === 'ashby'
          ? ['h1[class*="ashby-job-posting-heading"]', 'h1']
          : ats === 'workday'
            ? ['[data-automation-id="jobPostingHeader"]', 'h2', 'h1']
            : ['[itemprop="title"]', 'h1', 'h2'];

  for (const sel of selectors) {
    const el = doc.querySelector(sel);
    const txt = cleanText(el?.textContent ?? '');
    if (txt.length >= 3 && txt.length <= 140) return txt;
  }

  return cleanText(doc.title.split('|')[0]?.split(' - ')[0] ?? doc.title).slice(0, 120);
}

function extractCompany(doc: Document, url: string, ats: ATSPlatform): string {
  const ogSite = doc.querySelector('meta[property="og:site_name"]')?.getAttribute('content');
  if (ogSite && ogSite.trim().length > 1 && !/greenhouse|lever|ashby|workday/i.test(ogSite)) {
    return cleanText(ogSite);
  }

  const companyEl = doc.querySelector(
    '.company-name, [itemprop="hiringOrganization"], [data-automation-id="jobPostingCompany"], .posting-categories .location',
  );
  if (ats !== 'lever' && companyEl?.textContent?.trim()) {
    const txt = cleanText(companyEl.textContent);
    if (txt.length <= 80) return txt;
  }

  // Extract slug from common ATS URLs
  try {
    const parsed = new URL(url);
    const host = parsed.hostname;
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (ats === 'greenhouse' && parts[0]) return toTitle(parts[0]);
    if (ats === 'lever' && parts[0]) return toTitle(parts[0]);
    if (ats === 'ashby' && parts[0]) return toTitle(parts[0]);
    if (ats === 'workday') {
      const sub = host.split('.')[0];
      if (sub && sub !== 'www') return toTitle(sub);
    }
    const cleanHost = host.replace(/^www\./, '').split('.')[0];
    return toTitle(cleanHost || 'Company');
  } catch {
    return 'Company';
  }
}

function toTitle(slug: string): string {
  return decodeURIComponent(slug)
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function extractJobDescription(doc: Document = document, url: string = location.href): CachedJD {
  const ats = detectATSFromDocument(doc, url);
  const selectors = [...JD_SELECTORS[ats], ...JD_SELECTORS.generic];

  let bestText = '';
  for (const sel of selectors) {
    const els = Array.from(doc.querySelectorAll(sel));
    for (const el of els) {
      const txt = getVisibleTextFromElement(el);
      // Prefer the richest substantive JD block rather than stopping on a short blurb
      if (txt.length >= 180 && txt.length > bestText.length && txt.length <= 24000) {
        bestText = txt;
      } else if (bestText.length === 0 && txt.length >= 180) {
        bestText = txt;
      }
    }
    if (bestText.length >= 1400) break;
  }

  // Final fallback: body text
  if (bestText.length < 120 && doc.body) {
    bestText = getVisibleTextFromElement(doc.body);
  }

  // Cap at 16k chars for storage cleanliness
  const capped = bestText.slice(0, 16000);
  const title = extractTitle(doc, ats);
  const company = extractCompany(doc, url, ats);

  return {
    title,
    company,
    url,
    ats,
    text: capped,
    capturedAt: new Date().toISOString(),
    charCount: capped.length,
  };
}
