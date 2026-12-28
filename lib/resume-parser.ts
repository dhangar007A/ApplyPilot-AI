import { EMPTY_PROFILE, splitFullName } from './defaults';
import { extractJsonObject } from './prompts';
import type { EducationEntry, MasterProfile, WorkExperienceEntry } from './schemas';

export const RESUME_PARSER_SYSTEM_PROMPT = `You are a precision resume parser. Extract structured data from the raw resume text into ONE strict JSON object.

RULES:
- Extract ONLY facts explicitly present in the resume text. NEVER invent metrics, companies, degrees, dates, or URLs.
- Use empty string "" for missing fields and [] for empty arrays.
- Preserve quantified metrics and project achievements cleanly in \`highlights\` and \`detailedContextMarkdown\`.
- Return ONLY valid JSON matching this schema:
{
  "fullName": "",
  "email": "",
  "phone": "",
  "location": "",
  "city": "",
  "state": "",
  "country": "",
  "linkedinUrl": "",
  "githubUrl": "",
  "portfolioUrl": "",
  "twitterUrl": "",
  "workAuthorization": "",
  "requiresSponsorship": "",
  "yearsOfExperience": "",
  "currentCompany": "",
  "currentTitle": "",
  "skills": "",
  "education": [
    { "institution": "", "degree": "", "fieldOfStudy": "", "location": "", "startDate": "", "endDate": "", "gpa": "" }
  ],
  "workHistory": [
    { "company": "", "title": "", "location": "", "startDate": "", "endDate": "", "current": false, "highlights": "" }
  ],
  "detailedContextMarkdown": "## Core Achievements & Metrics\n- ..."
}`;

/**
 * Lightweight zero-dependency text extraction fallback for uncompressed text/markdown/PDF streams.
 * For complex compressed PDFs, users can paste resume text or upload .txt/.md.
 */
export function extractTextFromUploadedBytes(buffer: ArrayBuffer, fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.csv')) {
    return new TextDecoder('utf-8', { fatal: false }).decode(buffer).trim();
  }

  // Basic PDF literal-string text extraction fallback (handles simple text-based PDFs without 1.5MB worker bloat)
  const latin = new TextDecoder('latin1').decode(buffer);
  const chunks: string[] = [];
  const tjMatches = latin.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g);
  for (const m of tjMatches) {
    if (m[1]) chunks.push(m[1].replace(/\\([()\\])/g, '$1'));
  }
  const tjArrayMatches = latin.matchAll(/\[([\s\S]*?)\]\s*TJ/g);
  for (const arr of tjArrayMatches) {
    const inner = arr[1] ?? '';
    const innerStrings = inner.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g);
    const line: string[] = [];
    for (const s of innerStrings) {
      if (s[1]) line.push(s[1].replace(/\\([()\\])/g, '$1'));
    }
    if (line.length) chunks.push(line.join(''));
  }

  const extracted = chunks
    .join(' ')
    .replace(/[^\x20-\x7E\n]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (extracted.length < 60) {
    throw new Error(
      'This PDF uses compressed/image streams that cannot be read locally without a PDF engine. Please copy-paste your resume text into the box (or upload a .txt / .md file).',
    );
  }
  return extracted;
}

function asString(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

export function parseResumeJsonToProfile(rawText: string, existing: MasterProfile): MasterProfile {
  const trimmed = rawText.trim();
  let parsed: Record<string, unknown> | null = null;

  const candidates = [trimmed];
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence?.[1]) candidates.push(fence[1].trim());
  const first = trimmed.indexOf('{');
  const last = trimmed.lastIndexOf('}');
  if (first !== -1 && last > first) candidates.push(trimmed.slice(first, last + 1));

  for (const c of candidates) {
    try {
      const obj = JSON.parse(c) as unknown;
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        parsed = obj as Record<string, unknown>;
        break;
      }
    } catch {
      // try next
    }
  }

  if (!parsed) {
    // Fallback check via extractJsonObject message
    extractJsonObject(trimmed);
    throw new Error('Could not parse structured profile JSON from model response.');
  }

  const fullName = asString(parsed.fullName) || existing.fullName;
  const split = splitFullName(fullName);

  const eduRaw = Array.isArray(parsed.education) ? parsed.education : [];
  const education: EducationEntry[] = eduRaw
    .filter((e): e is Record<string, unknown> => typeof e === 'object' && e !== null)
    .map((e, i) => ({
      id: `edu_${Date.now()}_${i}`,
      institution: asString(e.institution),
      degree: asString(e.degree),
      fieldOfStudy: asString(e.fieldOfStudy),
      location: asString(e.location),
      startDate: asString(e.startDate),
      endDate: asString(e.endDate),
      gpa: asString(e.gpa),
    }))
    .filter((e) => e.institution || e.degree);

  const workRaw = Array.isArray(parsed.workHistory) ? parsed.workHistory : [];
  const workHistory: WorkExperienceEntry[] = workRaw
    .filter((w): w is Record<string, unknown> => typeof w === 'object' && w !== null)
    .map((w, i) => ({
      id: `work_${Date.now()}_${i}`,
      company: asString(w.company),
      title: asString(w.title),
      location: asString(w.location),
      startDate: asString(w.startDate),
      endDate: asString(w.endDate),
      current: Boolean(w.current),
      highlights: asString(w.highlights),
    }))
    .filter((w) => w.company || w.title);

  const sponsorshipRaw = asString(parsed.requiresSponsorship);
  const requiresSponsorship: MasterProfile['requiresSponsorship'] =
    sponsorshipRaw === 'Yes' || sponsorshipRaw === 'No'
      ? sponsorshipRaw
      : existing.requiresSponsorship;

  return {
    ...structuredClone(EMPTY_PROFILE),
    ...existing,
    fullName,
    firstName: split.firstName || existing.firstName,
    lastName: split.lastName || existing.lastName,
    email: asString(parsed.email) || existing.email,
    phone: asString(parsed.phone) || existing.phone,
    location: asString(parsed.location) || existing.location,
    city: asString(parsed.city) || existing.city,
    state: asString(parsed.state) || existing.state,
    country: asString(parsed.country) || existing.country,
    linkedinUrl: asString(parsed.linkedinUrl) || existing.linkedinUrl,
    githubUrl: asString(parsed.githubUrl) || existing.githubUrl,
    portfolioUrl: asString(parsed.portfolioUrl) || existing.portfolioUrl,
    twitterUrl: asString(parsed.twitterUrl) || existing.twitterUrl,
    workAuthorization: asString(parsed.workAuthorization) || existing.workAuthorization,
    requiresSponsorship,
    yearsOfExperience: asString(parsed.yearsOfExperience) || existing.yearsOfExperience,
    currentCompany: asString(parsed.currentCompany) || workHistory[0]?.company || existing.currentCompany,
    currentTitle: asString(parsed.currentTitle) || workHistory[0]?.title || existing.currentTitle,
    skills: asString(parsed.skills) || existing.skills,
    education: education.length > 0 ? education : existing.education,
    workHistory: workHistory.length > 0 ? workHistory : existing.workHistory,
    detailedContextMarkdown:
      asString(parsed.detailedContextMarkdown) || existing.detailedContextMarkdown,
  };
}
