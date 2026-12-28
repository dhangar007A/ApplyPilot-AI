import { describe, expect, it } from 'vitest';
import { matchAtsSpecificField } from '../ats-mappers';
import { detectATSFromUrl, isRestrictedBrowserUrl } from '../ats';
import { classifyField, matchQABank } from '../classifier';
import { DEFAULT_SETTINGS, EMPTY_PROFILE } from '../defaults';
import { computeJDMatch } from '../jd-match';
import {
  buildBatchUserPrompt,
  buildSystemPrompt,
  enforceMaxLength,
  extractJsonObject,
} from '../prompts';
import { parseResumeJsonToProfile } from '../resume-parser';
import { SAMPLE_PROFILE, SAMPLE_QA_BANK } from '../sample-data';
import { inferMaxWordsFromText, type ScannedField } from '../scanner';
import { coerceNumericValue } from '../setter';
import { applicationsToCsv, buildExportBundle, parseImportJson } from '../storage';

function makeField(overrides: Partial<ScannedField>): ScannedField {
  return {
    fieldId: 'ap_field_1',
    element: {} as HTMLElement,
    kind: 'input',
    inputType: 'text',
    name: '',
    id: '',
    dataAutomationId: '',
    dataQa: '',
    label: '',
    placeholder: '',
    helperText: '',
    currentValue: '',
    required: false,
    ...overrides,
  };
}

describe('ATS Detection', () => {
  it('detects major ATS platforms accurately', () => {
    expect(detectATSFromUrl('https://boards.greenhouse.io/acme/jobs/12345')).toBe('greenhouse');
    expect(detectATSFromUrl('https://acme.com/careers?gh_jid=999')).toBe('greenhouse');
    expect(detectATSFromUrl('https://jobs.lever.co/stripe/abcd-1234')).toBe('lever');
    expect(detectATSFromUrl('https://jobs.ashbyhq.com/linear/role')).toBe('ashby');
    expect(detectATSFromUrl('https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite')).toBe('workday');
    expect(detectATSFromUrl('https://jobs.smartrecruiters.com/Visa/123')).toBe('smartrecruiters');
    expect(detectATSFromUrl('https://apply.workable.com/acme/j/ABC/')).toBe('workable');
    expect(detectATSFromUrl('https://acme.bamboohr.com/careers/42')).toBe('bamboohr');
    expect(detectATSFromUrl('https://coolstartup.com/careers/apply')).toBe('generic');
  });

  it('flags restricted browser pages', () => {
    expect(isRestrictedBrowserUrl('chrome://extensions')).toBe(true);
    expect(isRestrictedBrowserUrl('https://chromewebstore.google.com/detail/abc')).toBe(true);
    expect(isRestrictedBrowserUrl('https://jobs.lever.co/acme/123')).toBe(false);
  });
});

describe('Field Classifier & Q&A Matching', () => {
  it('maps deterministic profile fields correctly', () => {
    expect(classifyField(makeField({ label: 'First Name *' }), SAMPLE_PROFILE, SAMPLE_QA_BANK)).toEqual({
      kind: 'deterministic',
      sourceKey: 'firstName',
      value: 'Aarav',
    });
    expect(classifyField(makeField({ label: 'Email Address' }), SAMPLE_PROFILE, SAMPLE_QA_BANK)).toEqual({
      kind: 'deterministic',
      sourceKey: 'email',
      value: SAMPLE_PROFILE.email,
    });
    expect(classifyField(makeField({ label: 'LinkedIn Profile URL' }), SAMPLE_PROFILE, SAMPLE_QA_BANK)).toEqual({
      kind: 'deterministic',
      sourceKey: 'linkedinUrl',
      value: SAMPLE_PROFILE.linkedinUrl,
    });
    expect(classifyField(makeField({ label: 'GitHub' }), SAMPLE_PROFILE, SAMPLE_QA_BANK)).toEqual({
      kind: 'deterministic',
      sourceKey: 'githubUrl',
      value: SAMPLE_PROFILE.githubUrl,
    });
    expect(classifyField(makeField({ label: 'University / School' }), SAMPLE_PROFILE, SAMPLE_QA_BANK)).toEqual({
      kind: 'deterministic',
      sourceKey: 'school',
      value: 'University of California, San Diego',
    });
    expect(
      classifyField(
        makeField({ label: 'Will you require visa sponsorship?', kind: 'radio_group', inputType: 'radio' }),
        SAMPLE_PROFILE,
        SAMPLE_QA_BANK,
      ),
    ).toEqual({
      kind: 'deterministic',
      sourceKey: 'requiresSponsorship',
      value: 'No',
    });
  });

  it('classifies open-ended textareas and matches Q&A Bank', () => {
    const res = classifyField(
      makeField({
        kind: 'textarea',
        label: 'Describe a challenging project you shipped recently.',
      }),
      SAMPLE_PROFILE,
      SAMPLE_QA_BANK,
    );
    expect(res.kind).toBe('open_ended');
    if (res.kind === 'open_ended') {
      expect(res.matchedQa?.id).toBe('qa_1');
      expect((res.qaScore ?? 0) >= 0.85).toBe(true);
    }
  });

  it('skips sensitive EEO demographic fields', () => {
    const res = classifyField(
      makeField({ label: 'Veteran Status', kind: 'select' }),
      SAMPLE_PROFILE,
      SAMPLE_QA_BANK,
    );
    expect(res.kind).toBe('manual_needed');
  });

  it('routes question-like single-line inputs to AI', () => {
    const res = classifyField(
      makeField({ label: 'Why are you interested in this role?' }),
      SAMPLE_PROFILE,
      SAMPLE_QA_BANK,
    );
    expect(res.kind).toBe('open_ended');
  });

  it('matches similar Q&A entries via token overlap', () => {
    const match = matchQABank('Tell us about your production LLM & AI experience', SAMPLE_QA_BANK);
    expect(match?.entry.id).toBe('qa_3');
  });
});

describe('Prompt Builder & JSON Recovery', () => {
  it('enforces anti-hallucination and banned clichés in system prompt', () => {
    const sys = buildSystemPrompt(DEFAULT_SETTINGS);
    expect(sys).toContain('FACT-GROUNDING ONLY');
    expect(sys).toContain('I am thrilled to apply');
    expect(sys).toContain('delve');
    expect(sys).toContain(DEFAULT_SETTINGS.tone);
  });

  it('builds single batched user prompt containing all questions', () => {
    const prompt = buildBatchUserPrompt({
      profile: SAMPLE_PROFILE,
      jd: null,
      settings: DEFAULT_SETTINGS,
      questions: [
        { fieldId: 'ap_1', label: 'Why us?', maxLength: 500 },
        { fieldId: 'ap_2', label: 'Favorite project?', inferredMaxWords: 120 },
      ],
    });
    expect(prompt).toContain('"ap_1"');
    expect(prompt).toContain('"ap_2"');
    expect(prompt).toContain('440'); // 88% of 500
    expect(prompt).toContain('Aarav Mehta');
  });

  it('extracts JSON from markdown fences or prose wrappers', () => {
    const fenced = 'Here you go:\n```json\n{"ap_1":"Built X.","ap_2":"Led Y."}\n```';
    expect(extractJsonObject(fenced)).toEqual({ ap_1: 'Built X.', ap_2: 'Led Y.' });
  });

  it('truncates gracefully on maxlength without cutting mid-word', () => {
    const text = 'I rebuilt the streaming telemetry dashboard. It cut p95 latency from 2.4s to 210ms for 40k daily users.';
    const out = enforceMaxLength(text, 60);
    expect(out.length).toBeLessThanOrEqual(60);
    expect(out.endsWith('.')).toBe(true);
  });

  it('infers max word limits from helper text', () => {
    expect(inferMaxWordsFromText('Max 120 words please')).toBe(120);
    expect(inferMaxWordsFromText('Keep it under 150 words.')).toBe(150);
    expect(inferMaxWordsFromText('Answer in 2-3 sentences')).toBe(66);
    expect(inferMaxWordsFromText('Tell us about yourself')).toBeUndefined();
  });
});

describe('Import / Export Bundle', () => {
  it('round-trips ApplyPilot export bundle via Zod validation', () => {
    const bundle = buildExportBundle(SAMPLE_PROFILE, SAMPLE_QA_BANK);
    const parsed = parseImportJson(JSON.stringify(bundle));
    expect(parsed.profile.email).toBe(SAMPLE_PROFILE.email);
    expect(parsed.qaBank?.length).toBe(3);
  });

  it('accepts raw MasterProfile JSON object for easy imports', () => {
    const parsed = parseImportJson(JSON.stringify({ fullName: 'Ada Lovelace', email: 'ada@example.com' }));
    expect(parsed.profile.fullName).toBe('Ada Lovelace');
    expect(parsed.profile.education).toEqual([]);
  });
});

describe('Phase 7–9 Audit Fixes & New Features', () => {
  it('avoids false positive source match on open-source project inputs', () => {
    const res = classifyField(
      makeField({ label: 'Link to an open-source project you built' }),
      SAMPLE_PROFILE,
      SAMPLE_QA_BANK,
    );
    expect(res.kind).not.toBe('deterministic');
  });

  it('prefers willingToRelocate over city when asking about relocation', () => {
    const res = classifyField(
      makeField({ label: 'Are you willing to relocate to New York City?', kind: 'select' }),
      SAMPLE_PROFILE,
      SAMPLE_QA_BANK,
    );
    expect(res).toEqual({
      kind: 'deterministic',
      sourceKey: 'willingToRelocate',
      value: 'Open to discuss',
    });
  });

  it('matches dedicated Greenhouse, Lever, Ashby, and Workday attributes', () => {
    expect(
      matchAtsSpecificField(makeField({ name: 'job_application[first_name]' }), SAMPLE_PROFILE)?.value,
    ).toBe('Aarav');
    expect(
      matchAtsSpecificField(makeField({ id: '_systemfield_email' }), SAMPLE_PROFILE)?.value,
    ).toBe(SAMPLE_PROFILE.email);
    expect(
      matchAtsSpecificField(makeField({ dataQa: 'phone-input' }), SAMPLE_PROFILE)?.value,
    ).toBe(SAMPLE_PROFILE.phone);
    expect(
      matchAtsSpecificField(makeField({ dataAutomationId: 'legalNameSection_lastName' }), SAMPLE_PROFILE)?.value,
    ).toBe('Mehta');
  });

  it('coerces salary range strings for number inputs', () => {
    expect(coerceNumericValue('$175,000 - $195,000')).toBe('175000');
    expect(coerceNumericValue('4 years')).toBe('4');
    expect(coerceNumericValue('Negotiable')).toBe('');
  });

  it('computes JD keyword match score and missing skills', () => {
    const res = computeJDMatch(
      {
        title: 'Senior AI Engineer',
        company: 'Acme',
        url: 'https://example.com',
        ats: 'greenhouse',
        text: 'We require TypeScript, React, Node.js, PostgreSQL, Kubernetes, and Terraform experience.',
        capturedAt: new Date().toISOString(),
        charCount: 90,
      },
      SAMPLE_PROFILE,
      SAMPLE_QA_BANK,
    );
    expect(res).not.toBeNull();
    expect(res!.matchedKeywords).toContain('TypeScript');
    expect(res!.matchedKeywords).toContain('React');
    expect(res!.missingKeywords).toContain('Kubernetes');
    expect(res!.missingKeywords).toContain('Terraform');
    expect(res!.score).toBe(67);
  });

  it('exports tracked applications to properly escaped CSV', () => {
    const csv = applicationsToCsv([
      {
        id: 'app_1',
        company: 'Acme, Inc.',
        title: 'Full-Stack Engineer',
        url: 'https://jobs.lever.co/acme/1',
        ats: 'lever',
        status: 'applied',
        filledCount: 12,
        aiCount: 3,
        matchScore: 84,
        notes: 'Referred by "Alex"',
        updatedAt: '2026-12-28T00:00:00.000Z',
      },
    ]);
    expect(csv).toContain('"Acme, Inc."');
    expect(csv).toContain('"Referred by ""Alex"""');
    expect(csv).toContain('84');
  });

  it('parses LLM resume JSON cleanly without losing existing fallbacks', () => {
    const parsed = parseResumeJsonToProfile(
      '```json\n{"fullName":"Riya Verma","email":"riya@dev.io","skills":"Go, Docker, AWS","workHistory":[{"company":"ScaleOps","title":"Backend Engineer","current":true,"highlights":"Handled 50k RPS"}]}\n```',
      EMPTY_PROFILE,
    );
    expect(parsed.fullName).toBe('Riya Verma');
    expect(parsed.firstName).toBe('Riya');
    expect(parsed.lastName).toBe('Verma');
    expect(parsed.currentCompany).toBe('ScaleOps');
    expect(parsed.workHistory).toHaveLength(1);
  });
});
