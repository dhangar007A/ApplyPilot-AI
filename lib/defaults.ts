import type { AppSettings, MasterProfile, TonePreset } from './schemas';

export const GEMINI_MODELS = [
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Recommended)' },
  { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite (Fastest / Cheapest)' },
  { id: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
] as const;

export const OPENAI_MODELS = [
  { id: 'gpt-4o-mini', label: 'GPT-4o mini (Recommended)' },
  { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini' },
  { id: 'gpt-4o', label: 'GPT-4o (Highest Quality)' },
] as const;

export const TONE_OPTIONS: { value: TonePreset; desc: string }[] = [
  {
    value: 'Direct & Metric-Driven',
    desc: 'Crisp, concrete impact, numbers first, zero fluff.',
  },
  {
    value: 'Conversational',
    desc: 'Natural, warm, human engineer/builder voice.',
  },
  {
    value: 'Formal',
    desc: 'Polished, structured, executive-ready phrasing.',
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  provider: 'gemini',
  geminiApiKey: '',
  geminiModel: 'gemini-2.5-flash',
  openaiApiKey: '',
  openaiModel: 'gpt-4o-mini',
  tone: 'Direct & Metric-Driven',
  maxWordCount: 150,
  highlightAiFields: true,
  skipNonEmptyFields: false,
  useQaBankDirectlyWhenExact: true,
};

export const EMPTY_PROFILE: MasterProfile = {
  fullName: '',
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  location: '',
  city: '',
  state: '',
  country: '',
  postalCode: '',
  linkedinUrl: '',
  githubUrl: '',
  portfolioUrl: '',
  twitterUrl: '',
  workAuthorization: '',
  requiresSponsorship: '',
  yearsOfExperience: '',
  currentCompany: '',
  currentTitle: '',
  currentCtc: '',
  expectedCtc: '',
  noticePeriod: '',
  willingToRelocate: '',
  pronouns: '',
  howDidYouHear: 'Company website / LinkedIn',
  skills: '',
  education: [],
  workHistory: [],
  detailedContextMarkdown: '',
};

export function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0] ?? '', lastName: '' };
  return {
    firstName: parts[0] ?? '',
    lastName: parts.slice(1).join(' '),
  };
}
