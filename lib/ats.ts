import type { ATSPlatform } from './schemas';

export interface ATSMeta {
  id: ATSPlatform;
  label: string;
  badgeClass: string;
  dotClass: string;
}

export const ATS_META: Record<ATSPlatform, ATSMeta> = {
  greenhouse: {
    id: 'greenhouse',
    label: 'Greenhouse',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  lever: {
    id: 'lever',
    label: 'Lever',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    dotClass: 'bg-sky-500',
  },
  ashby: {
    id: 'ashby',
    label: 'Ashby',
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    dotClass: 'bg-violet-500',
  },
  workday: {
    id: 'workday',
    label: 'Workday',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  smartrecruiters: {
    id: 'smartrecruiters',
    label: 'SmartRecruiters',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    dotClass: 'bg-teal-500',
  },
  workable: {
    id: 'workable',
    label: 'Workable',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dotClass: 'bg-indigo-500',
  },
  bamboohr: {
    id: 'bamboohr',
    label: 'BambooHR',
    badgeClass: 'bg-lime-50 text-lime-700 border-lime-200',
    dotClass: 'bg-lime-500',
  },
  icims: {
    id: 'icims',
    label: 'iCIMS',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    dotClass: 'bg-blue-500',
  },
  jobvite: {
    id: 'jobvite',
    label: 'Jobvite',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  generic: {
    id: 'generic',
    label: 'Generic Form',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-400',
  },
};

export function detectATSFromUrl(url: string): ATSPlatform {
  const u = url.toLowerCase();
  if (u.includes('greenhouse.io') || u.includes('gh_jid=')) return 'greenhouse';
  if (u.includes('lever.co')) return 'lever';
  if (u.includes('ashbyhq.com')) return 'ashby';
  if (u.includes('myworkdayjobs.com') || u.includes('workday.com')) return 'workday';
  if (u.includes('smartrecruiters.com')) return 'smartrecruiters';
  if (u.includes('apply.workable.com') || u.includes('workable.com')) return 'workable';
  if (u.includes('bamboohr.com')) return 'bamboohr';
  if (u.includes('icims.com')) return 'icims';
  if (u.includes('jobvite.com')) return 'jobvite';
  return 'generic';
}

export function detectATSFromDocument(doc: Document = document, url: string = location.href): ATSPlatform {
  const byUrl = detectATSFromUrl(url);
  if (byUrl !== 'generic') return byUrl;

  // Embedded ATS iframes or data attributes
  const attrAts = doc.documentElement?.getAttribute('data-ats')?.toLowerCase() ?? '';
  if (attrAts && attrAts in ATS_META) return attrAts as ATSPlatform;

  if (doc.querySelector('#grnhse_app, form#application_form[action*="greenhouse"], [data-source="greenhouse"]')) {
    return 'greenhouse';
  }
  if (doc.querySelector('.application-form[action*="lever.co"], .posting-headline, .lever-application-form')) {
    return 'lever';
  }
  if (doc.querySelector('[class*="ashby-application-form"], [data-ashby-job-board]')) {
    return 'ashby';
  }
  if (doc.querySelector('[data-automation-id="jobPostingDescription"], [data-automation-id="applyManually"]')) {
    return 'workday';
  }
  return 'generic';
}

export function isRestrictedBrowserUrl(url?: string): boolean {
  if (!url) return true;
  return (
    url.startsWith('chrome://') ||
    url.startsWith('chrome-extension://') ||
    url.startsWith('edge://') ||
    url.startsWith('about:') ||
    url.startsWith('https://chrome.google.com/webstore') ||
    url.startsWith('https://chromewebstore.google.com')
  );
}
