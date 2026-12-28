import { z } from 'zod';

// --- Master Profile ---

export const EducationEntrySchema = z.object({
  id: z.string(),
  institution: z.string(),
  degree: z.string(),
  fieldOfStudy: z.string(),
  location: z.string().optional().default(''),
  startDate: z.string().optional().default(''),
  endDate: z.string().optional().default(''),
  gpa: z.string().optional().default(''),
});

export const WorkExperienceEntrySchema = z.object({
  id: z.string(),
  company: z.string(),
  title: z.string(),
  location: z.string().optional().default(''),
  startDate: z.string().optional().default(''),
  endDate: z.string().optional().default(''),
  current: z.boolean().optional().default(false),
  highlights: z.string().optional().default(''),
});

export const MasterProfileSchema = z.object({
  fullName: z.string(),
  firstName: z.string().optional().default(''),
  lastName: z.string().optional().default(''),
  email: z.string(),
  phone: z.string(),
  location: z.string(),
  city: z.string().optional().default(''),
  state: z.string().optional().default(''),
  country: z.string().optional().default(''),
  postalCode: z.string().optional().default(''),
  linkedinUrl: z.string(),
  githubUrl: z.string(),
  portfolioUrl: z.string(),
  twitterUrl: z.string().optional().default(''),
  workAuthorization: z.string(),
  requiresSponsorship: z.enum(['Yes', 'No', '']),
  yearsOfExperience: z.string(),
  currentCompany: z.string().optional().default(''),
  currentTitle: z.string().optional().default(''),
  currentCtc: z.string(),
  expectedCtc: z.string(),
  noticePeriod: z.string(),
  willingToRelocate: z.enum(['Yes', 'No', 'Open to discuss', '']).optional().default(''),
  pronouns: z.string().optional().default(''),
  howDidYouHear: z.string().optional().default('Company website / LinkedIn'),
  skills: z.string().optional().default(''),
  education: z.array(EducationEntrySchema),
  workHistory: z.array(WorkExperienceEntrySchema),
  detailedContextMarkdown: z.string(),
});

export type EducationEntry = z.infer<typeof EducationEntrySchema>;
export type WorkExperienceEntry = z.infer<typeof WorkExperienceEntrySchema>;
export type MasterProfile = z.infer<typeof MasterProfileSchema>;

// --- Q&A Bank ---

export const QAEntrySchema = z.object({
  id: z.string(),
  question: z.string(),
  answer: z.string(),
  tags: z.array(z.string()).default([]),
  updatedAt: z.string(),
});

export type QAEntry = z.infer<typeof QAEntrySchema>;

// --- Settings ---

export const LLMProviderSchema = z.enum(['gemini', 'openai']);
export const TonePresetSchema = z.enum([
  'Direct & Metric-Driven',
  'Conversational',
  'Formal',
]);

export const AppSettingsSchema = z.object({
  provider: LLMProviderSchema,
  geminiApiKey: z.string(),
  geminiModel: z.string(),
  openaiApiKey: z.string(),
  openaiModel: z.string(),
  tone: TonePresetSchema,
  maxWordCount: z.number().int().min(30).max(600),
  highlightAiFields: z.boolean(),
  skipNonEmptyFields: z.boolean(),
  useQaBankDirectlyWhenExact: z.boolean(),
});

export type LLMProvider = z.infer<typeof LLMProviderSchema>;
export type TonePreset = z.infer<typeof TonePresetSchema>;
export type AppSettings = z.infer<typeof AppSettingsSchema>;

// --- Cached Job Description ---

export const ATSPlatformSchema = z.enum([
  'greenhouse',
  'lever',
  'ashby',
  'workday',
  'smartrecruiters',
  'workable',
  'bamboohr',
  'icims',
  'jobvite',
  'generic',
]);

export type ATSPlatform = z.infer<typeof ATSPlatformSchema>;

export const CachedJDSchema = z.object({
  title: z.string(),
  company: z.string(),
  url: z.string(),
  ats: ATSPlatformSchema,
  text: z.string(),
  capturedAt: z.string(),
  charCount: z.number(),
});

export type CachedJD = z.infer<typeof CachedJDSchema>;

// --- Autofill Log & Session ---

export const AutofillFieldSummarySchema = z.object({
  fieldId: z.string(),
  label: z.string(),
  kind: z.enum(['deterministic', 'qa_bank', 'ai_generated', 'manual_needed']),
  valuePreview: z.string(),
  sourceKey: z.string().optional(),
  maxLength: z.number().optional(),
});

export const AutofillLogEntrySchema = z.object({
  id: z.string(),
  timestamp: z.string(),
  level: z.enum(['info', 'success', 'warning', 'error']),
  message: z.string(),
});

export const AutofillReportSchema = z.object({
  ats: ATSPlatformSchema,
  url: z.string(),
  timestamp: z.string(),
  deterministicCount: z.number(),
  qaBankCount: z.number(),
  aiCount: z.number(),
  manualNeededCount: z.number(),
  skippedCount: z.number(),
  fields: z.array(AutofillFieldSummarySchema),
  modelUsed: z.string().optional(),
  latencyMs: z.number().optional(),
});

export type AutofillFieldSummary = z.infer<typeof AutofillFieldSummarySchema>;
export type AutofillLogEntry = z.infer<typeof AutofillLogEntrySchema>;
export type AutofillReport = z.infer<typeof AutofillReportSchema>;

// --- Export Bundle Schema ---

export const ExportBundleSchema = z.object({
  schemaVersion: z.literal(1),
  exportedAt: z.string(),
  profile: MasterProfileSchema,
  qaBank: z.array(QAEntrySchema).optional(),
});

export type ExportBundle = z.infer<typeof ExportBundleSchema>;

// --- LLM Open-Ended Request Payload ---

export const OpenEndedQuestionPayloadSchema = z.object({
  fieldId: z.string(),
  label: z.string(),
  placeholder: z.string().optional(),
  helperText: z.string().optional(),
  maxLength: z.number().optional(),
  inferredMaxWords: z.number().optional(),
  matchedQaAnswer: z.string().optional(),
  matchedQaQuestion: z.string().optional(),
});

export type OpenEndedQuestionPayload = z.infer<typeof OpenEndedQuestionPayloadSchema>;

// --- Application Tracker ---

export const ApplicationStatusSchema = z.enum([
  'saved',
  'applied',
  'interview',
  'offer',
  'rejected',
]);

export type ApplicationStatus = z.infer<typeof ApplicationStatusSchema>;

export const TrackedApplicationSchema = z.object({
  id: z.string(),
  company: z.string(),
  title: z.string(),
  url: z.string(),
  ats: ATSPlatformSchema,
  status: ApplicationStatusSchema,
  filledCount: z.number(),
  aiCount: z.number(),
  matchScore: z.number().optional(),
  notes: z.string().default(''),
  updatedAt: z.string(),
});

export type TrackedApplication = z.infer<typeof TrackedApplicationSchema>;

// --- Multi-Persona Profiles ---

export const ProfilePersonaSchema = z.object({
  id: z.string(),
  name: z.string(),
  profile: MasterProfileSchema,
  updatedAt: z.string(),
});

export type ProfilePersona = z.infer<typeof ProfilePersonaSchema>;

// --- Storage Keys ---

export const STORAGE_KEYS = {
  PROFILE: 'applypilot_profile',
  PERSONAS: 'applypilot_personas',
  ACTIVE_PERSONA_ID: 'applypilot_active_persona_id',
  QA_BANK: 'applypilot_qa_bank',
  APPLICATIONS: 'applypilot_applications',
  SETTINGS: 'applypilot_settings',
  CACHED_JD: 'applypilot_cached_jd',
  LAST_REPORT: 'applypilot_last_report',
  LOGS: 'applypilot_logs',
} as const;
