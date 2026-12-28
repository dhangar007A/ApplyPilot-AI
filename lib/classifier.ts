import { matchAtsSpecificField } from './ats-mappers';
import { splitFullName } from './defaults';
import type { MasterProfile, QAEntry } from './schemas';
import type { ScannedField } from './scanner';

export type FieldClassification =
  | { kind: 'deterministic'; sourceKey: string; value: string }
  | { kind: 'open_ended'; matchedQa?: QAEntry; qaScore?: number }
  | { kind: 'manual_needed'; reason: string };

interface DeterministicRule {
  sourceKey: string;
  patterns: RegExp[];
  exclude?: RegExp[];
  getValue: (profile: MasterProfile) => string;
}

function getLatestEdu(profile: MasterProfile) {
  return profile.education[0];
}

function getLatestWork(profile: MasterProfile) {
  return profile.workHistory.find((w) => w.current) || profile.workHistory[0];
}

const DETERMINISTIC_RULES: DeterministicRule[] = [
  {
    sourceKey: 'firstName',
    patterns: [/\bfirst\s*name\b/, /\bgiven\s*name\b/, /\bfname\b/, /\bforename\b/],
    getValue: (p) => p.firstName?.trim() || splitFullName(p.fullName).firstName,
  },
  {
    sourceKey: 'lastName',
    patterns: [/\blast\s*name\b/, /\bfamily\s*name\b/, /\bsurname\b/, /\blname\b/],
    getValue: (p) => p.lastName?.trim() || splitFullName(p.fullName).lastName,
  },
  {
    sourceKey: 'fullName',
    patterns: [/\bfull\s*name\b/, /\byour\s*name\b/, /\bcandidate\s*name\b/, /\blegal\s*name\b/, /^name$/],
    exclude: [/company/, /employer/, /school/, /university/, /manager/, /reference/, /first/, /last/],
    getValue: (p) => p.fullName?.trim() || `${p.firstName} ${p.lastName}`.trim(),
  },
  {
    sourceKey: 'email',
    patterns: [/\be[- ]?mail\b/],
    exclude: [/confirm|verify|manager|reference/],
    getValue: (p) => p.email,
  },
  {
    sourceKey: 'phone',
    patterns: [/\bphone\b/, /\bmobile\b/, /\bcell\b/, /\btelephone\b/, /\bcontact\s*number\b/, /\bwhatsapp\b/],
    getValue: (p) => p.phone,
  },
  {
    sourceKey: 'linkedinUrl',
    patterns: [/\blinkedin\b/],
    getValue: (p) => p.linkedinUrl,
  },
  {
    sourceKey: 'githubUrl',
    patterns: [/\bgithub\b/, /\bgit\s*profile\b/],
    getValue: (p) => p.githubUrl,
  },
  {
    sourceKey: 'twitterUrl',
    patterns: [/\btwitter\b/, /\bx\.com\b/, /\bx\s*handle\b/, /\bx\s*profile\b/],
    getValue: (p) => p.twitterUrl || '',
  },
  {
    sourceKey: 'portfolioUrl',
    patterns: [/\bportfolio\b/, /\bpersonal\s*(?:website|site|url)\b/, /\bwebsite\b/, /\bblog\b/, /\bother\s*url\b/],
    exclude: [/company/, /linkedin/, /github/, /twitter/],
    getValue: (p) => p.portfolioUrl,
  },
  {
    sourceKey: 'willingToRelocate',
    patterns: [/\brelocat(?:e|ion)\b/],
    exclude: [/city\s+would\s+you\s+like\s+to\s+relocate/],
    getValue: (p) => p.willingToRelocate || '',
  },
  {
    sourceKey: 'city',
    patterns: [/\bcity\b/],
    exclude: [/relocat/],
    getValue: (p) => p.city?.trim() || p.location.split(',')[0]?.trim() || p.location,
  },
  {
    sourceKey: 'state',
    patterns: [/\bstate\b/, /\bprovince\b/, /\bregion\b/],
    getValue: (p) => p.state?.trim() || p.location.split(',')[1]?.trim() || '',
  },
  {
    sourceKey: 'country',
    patterns: [/\bcountry\b/],
    getValue: (p) => p.country?.trim() || '',
  },
  {
    sourceKey: 'postalCode',
    patterns: [/\bpostal\b/, /\bzip\s*code\b/, /^zip$/],
    getValue: (p) => p.postalCode?.trim() || '',
  },
  {
    sourceKey: 'location',
    patterns: [/\blocation\b/, /\bcurrent\s*city\b/, /\bwhere\s*are\s*you\s*(?:based|located)\b/, /\baddress\b/],
    exclude: [/email/, /ip/, /web/, /url/, /office\s*prefer/],
    getValue: (p) => p.location,
  },
  {
    sourceKey: 'currentCompany',
    patterns: [/\bcurrent\s*(?:company|employer|organization)\b/, /\bmost\s*recent\s*employer\b/, /^company$/],
    getValue: (p) => p.currentCompany?.trim() || getLatestWork(p)?.company || '',
  },
  {
    sourceKey: 'currentTitle',
    patterns: [/\bcurrent\s*(?:title|role|position|job\s*title)\b/, /\bjob\s*title\b/, /\bheadline\b/],
    getValue: (p) => p.currentTitle?.trim() || getLatestWork(p)?.title || '',
  },
  {
    sourceKey: 'yearsOfExperience',
    patterns: [
      /\byears?\s*of\s*(?:relevant\s*|professional\s*|work\s*|total\s*)?experience\b/,
      /\btotal\s*experience\b/,
      /\byoe\b/,
      /\bhow\s*many\s*years\b/,
    ],
    getValue: (p) => p.yearsOfExperience,
  },
  {
    sourceKey: 'requiresSponsorship',
    patterns: [
      /\brequire\s*sponsorship\b/,
      /\bneed\s*sponsorship\b/,
      /\bvisa\s*sponsorship\b/,
      /\bsponsorship\s*now\s*or\s*in\s*the\s*future\b/,
      /\bimmigration\s*sponsorship\b/,
    ],
    getValue: (p) => p.requiresSponsorship,
  },
  {
    sourceKey: 'workAuthorization',
    patterns: [
      /\bwork\s*authorization\b/,
      /\blegally\s*authorized\b/,
      /\bauthorized\s*to\s*work\b/,
      /\beligible\s*to\s*work\b/,
      /\bvisa\s*status\b/,
    ],
    exclude: [/sponsorship/],
    getValue: (p) => p.workAuthorization,
  },
  {
    sourceKey: 'expectedCtc',
    patterns: [
      /\bexpected\s*(?:ctc|salary|compensation|pay)\b/,
      /\bdesired\s*(?:salary|compensation|pay)\b/,
      /\bsalary\s*expectations?\b/,
      /\bcompensation\s*expectations?\b/,
      /\btarget\s*(?:salary|comp|ctc)\b/,
    ],
    getValue: (p) => p.expectedCtc,
  },
  {
    sourceKey: 'currentCtc',
    patterns: [/\bcurrent\s*(?:ctc|salary|compensation|pay)\b/, /\bpresent\s*(?:ctc|salary)\b/],
    getValue: (p) => p.currentCtc,
  },
  {
    sourceKey: 'noticePeriod',
    patterns: [
      /\bnotice\s*period\b/,
      /\bavailability\b/,
      /\bearliest\s*start\b/,
      /\bwhen\s*can\s*you\s*start\b/,
      /\bstart\s*date\b/,
    ],
    exclude: [/education|degree|university|school|graduation|job\s*start/],
    getValue: (p) => p.noticePeriod,
  },
  {
    sourceKey: 'howDidYouHear',
    patterns: [
      /\bhow\s*did\s*you\s*hear\b/,
      /\bwhere\s*did\s*you\s*(?:find|hear)\b/,
      /\breferral\s*source\b/,
      /\bapplication\s*source\b/,
      /^source$/,
    ],
    exclude: [/open[- ]?source/, /source[- ]?code/, /git/, /repo/],
    getValue: (p) => p.howDidYouHear || '',
  },
  {
    sourceKey: 'pronouns',
    patterns: [/\bpronouns?\b/],
    getValue: (p) => p.pronouns || '',
  },
  {
    sourceKey: 'school',
    patterns: [/\bschool\b/, /\buniversity\b/, /\bcollege\b/, /\binstitution\b/, /\beducation\b/],
    exclude: [/degree|major|field|gpa|year|date/],
    getValue: (p) => getLatestEdu(p)?.institution || '',
  },
  {
    sourceKey: 'degree',
    patterns: [/\bdegree\b/, /\bqualification\b/],
    getValue: (p) => getLatestEdu(p)?.degree || '',
  },
  {
    sourceKey: 'fieldOfStudy',
    patterns: [/\bmajor\b/, /\bfield\s*of\s*study\b/, /\bdiscipline\b/, /\bspecialization\b/],
    getValue: (p) => getLatestEdu(p)?.fieldOfStudy || '',
  },
  {
    sourceKey: 'graduationYear',
    patterns: [/\bgraduation\s*(?:year|date)\b/, /\bgrad\s*year\b/],
    getValue: (p) => getLatestEdu(p)?.endDate || '',
  },
  {
    sourceKey: 'gpa',
    patterns: [/\bgpa\b/, /\bcgpa\b/],
    getValue: (p) => getLatestEdu(p)?.gpa || '',
  },
];

// Question-like patterns for single-line text inputs that should go to AI
const OPEN_ENDED_QUESTION_HINT =
  /(\?|why\s+(?:do\s+you|are\s+you|this\s+role|us|join)|tell\s+us|describe\s+(?:a|your|an)|share\s+(?:a|your|an)|what\s+(?:is|makes|excites|interests|motivates)|additional\s+(?:info|information|comments|notes)|cover\s+letter|anything\s+else|most\s+proud|proudest|challenging\s+project|project\s+you\s+(?:built|shipped|led)|how\s+would\s+you|in\s+your\s+own\s+words|summary|bio)/i;

// EEO / sensitive demographic fields we intentionally leave for human choice
const SENSITIVE_SKIP_PATTERN =
  /\b(gender|race|ethnicity|veteran|disability|hispanic|latino|sexual\s*orientation|date\s*of\s*birth|dob|ssn|social\s*security|passport|national\s*id)\b/i;

function tokenize(text: string): Set<string> {
  const stop = new Set([
    'the', 'and', 'for', 'are', 'you', 'your', 'with', 'that', 'this', 'have',
    'from', 'what', 'why', 'how', 'can', 'about', 'would', 'will', 'please',
    'share', 'tell', 'describe', 'give', 'brief', 'briefly', 'any', 'into',
  ]);
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stop.has(w)),
  );
}

export function matchQABank(label: string, qaBank: QAEntry[]): { entry: QAEntry; score: number } | undefined {
  if (!qaBank.length || !label.trim()) return undefined;
  const labelNorm = label.toLowerCase().trim();
  const labelTokens = tokenize(label);

  let best: { entry: QAEntry; score: number } | undefined;

  for (const entry of qaBank) {
    if (!entry.answer.trim()) continue;
    const qNorm = entry.question.toLowerCase().trim();
    if (qNorm === labelNorm) {
      return { entry, score: 1.0 };
    }
    if (labelNorm.includes(qNorm) || qNorm.includes(labelNorm)) {
      const score = 0.88;
      if (!best || score > best.score) best = { entry, score };
      continue;
    }

    const qTokens = tokenize(`${entry.question} ${entry.tags.join(' ')}`);
    if (qTokens.size === 0 || labelTokens.size === 0) continue;
    let overlap = 0;
    for (const t of labelTokens) {
      if (qTokens.has(t)) overlap++;
    }
    const union = new Set([...labelTokens, ...qTokens]).size;
    const jaccard = overlap / Math.max(1, union);
    const recall = overlap / Math.max(1, Math.min(labelTokens.size, qTokens.size));
    const score = Math.min(0.95, jaccard * 0.55 + recall * 0.45);
    if (score >= 0.42 && (!best || score > best.score)) {
      best = { entry, score };
    }
  }

  return best;
}

export function classifyField(
  field: ScannedField,
  profile: MasterProfile,
  qaBank: QAEntry[],
): FieldClassification {
  const haystack = `${field.label} ${field.placeholder} ${field.name} ${field.id}`
    .toLowerCase()
    .replace(/[_-]+/g, ' ');

  if (SENSITIVE_SKIP_PATTERN.test(haystack)) {
    return { kind: 'manual_needed', reason: 'Sensitive/EEO field — left for manual review' };
  }

  // Exact ATS-specific attribute mapping (Greenhouse / Lever / Ashby / Workday)
  if (field.kind !== 'textarea') {
    const atsMatch = matchAtsSpecificField(field, profile);
    if (atsMatch) {
      return {
        kind: 'deterministic',
        sourceKey: atsMatch.sourceKey,
        value: atsMatch.value,
      };
    }
  }

  // Handle ARIA comboboxes gently
  if (field.kind === 'combobox') {
    for (const rule of DETERMINISTIC_RULES) {
      if (rule.exclude?.some((re) => re.test(haystack))) continue;
      if (rule.patterns.some((re) => re.test(haystack))) {
        const val = rule.getValue(profile)?.trim();
        if (val) {
          return { kind: 'deterministic', sourceKey: rule.sourceKey, value: val };
        }
      }
    }
    return { kind: 'manual_needed', reason: 'Custom dropdown — select manually' };
  }

  // Textareas are almost always open-ended questions (unless explicitly address/cover-letter-style URL)
  if (field.kind === 'textarea') {
    const qaMatch = matchQABank(field.label || field.placeholder, qaBank);
    return {
      kind: 'open_ended',
      matchedQa: qaMatch?.entry,
      qaScore: qaMatch?.score,
    };
  }

  // Check deterministic rules for input/select/radio_group
  for (const rule of DETERMINISTIC_RULES) {
    if (rule.exclude?.some((re) => re.test(haystack))) continue;
    if (rule.patterns.some((re) => re.test(haystack))) {
      let val = rule.getValue(profile)?.trim() ?? '';
      // Special: Work Authorization Yes/No radio/select coercion
      if (rule.sourceKey === 'workAuthorization' && (field.kind === 'select' || field.kind === 'radio_group')) {
        if (/not authorized|no\b/i.test(val) && !/no immediate sponsorship/i.test(val)) {
          val = 'No';
        } else if (val) {
          val = 'Yes';
        }
      }
      if (val) {
        return { kind: 'deterministic', sourceKey: rule.sourceKey, value: val };
      }
    }
  }

  // Long/question-style single-line inputs go to AI
  if (
    field.kind === 'input' &&
    ['text', 'search', ''].includes(field.inputType) &&
    OPEN_ENDED_QUESTION_HINT.test(field.label)
  ) {
    const qaMatch = matchQABank(field.label || field.placeholder, qaBank);
    return {
      kind: 'open_ended',
      matchedQa: qaMatch?.entry,
      qaScore: qaMatch?.score,
    };
  }

  return { kind: 'manual_needed', reason: 'No matching profile rule' };
}
