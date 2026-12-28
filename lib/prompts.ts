import type {
  AppSettings,
  CachedJD,
  MasterProfile,
  OpenEndedQuestionPayload,
  TonePreset,
} from './schemas';

export const BANNED_CLICHES = [
  'I am thrilled to apply',
  'I am excited to apply',
  'passionate self-starter',
  'delve',
  'leverage my synergy',
  'hit the ground running',
  'wear many hats',
  'rockstar',
  'ninja',
  'guru',
  'fast-paced environment',
  'esteemed organization',
  'perfect fit',
  'dream job',
  'game-changer',
  'unparalleled',
  'tapestry',
  'testament to',
];

function toneGuidance(tone: TonePreset): string {
  switch (tone) {
    case 'Direct & Metric-Driven':
      return 'Write crisp, high-signal, matter-of-fact sentences. Lead with concrete outcomes, technologies, and real numbers from the profile. Skip warm-up fluff.';
    case 'Conversational':
      return 'Write in a natural, grounded, human voice — like a thoughtful builder emailing a hiring manager. Keep it warm, clear, and concise.';
    case 'Formal':
      return 'Write in a polished, structured, professional tone suitable for enterprise or executive applications. Stay clear and concrete, never stiff or verbose.';
  }
}

export function buildSystemPrompt(settings: AppSettings): string {
  return `You are ApplyPilot, an expert job-application writing assistant drafting answers on behalf of a candidate.

STRICT RULES (never violate):
1. First person only ("I", "my"). Write ready-to-submit answers with NO meta-commentary, quotes around the answer, or markdown headers.
2. FACT-GROUNDING ONLY: Use ONLY facts, employers, projects, skills, links, education, and numbers explicitly present in the Master Profile and Saved Q&A Bank below. NEVER invent employers, metrics, dates, degrees, certifications, or experience.
3. If a question asks about a tool/domain not explicitly listed in the Master Profile, do NOT pretend the candidate used it. Briefly anchor on the closest verifiable experience from the profile and state willingness to ramp up.
4. Tailor directly to the Job Description when provided — emphasize the overlapping projects, stack, and outcomes that actually matter for this role.
5. Respect length limits strictly:
   - If a question specifies \`maxLength\` (characters), stay under 88% of that character limit.
   - If a question specifies \`inferredMaxWords\`, obey it strictly.
   - Otherwise, stay within ~${settings.maxWordCount} words.
6. Tone: ${settings.tone}. ${toneGuidance(settings.tone)}
7. BANNED AI CLICHÉS — never use any of these phrases or close variants: ${BANNED_CLICHES.map((p) => `"${p}"`).join(', ')}.
8. Output format: Return ONLY a valid JSON object mapping each \`fieldId\` string key to its tailored answer string value. Example: {"ap_field_1": "At CloudPulse..."}. Do not add extra keys or wrap in prose.`;
}

export function formatProfileContext(profile: MasterProfile): string {
  const workLines = profile.workHistory
    .map(
      (w) =>
        `- ${w.title} @ ${w.company} (${w.startDate || '?'} – ${w.current ? 'Present' : w.endDate || '?'})${w.location ? ` | ${w.location}` : ''}\n  ${w.highlights || ''}`,
    )
    .join('\n');

  const eduLines = profile.education
    .map(
      (e) =>
        `- ${e.degree} in ${e.fieldOfStudy}, ${e.institution} (${e.startDate || '?'} – ${e.endDate || '?'})${e.gpa ? ` | GPA: ${e.gpa}` : ''}`,
    )
    .join('\n');

  return [
    `Name: ${profile.fullName || `${profile.firstName} ${profile.lastName}`.trim()}`,
    `Location: ${profile.location}`,
    `Current Role: ${profile.currentTitle} at ${profile.currentCompany}`,
    `Years of Experience: ${profile.yearsOfExperience}`,
    `Work Authorization: ${profile.workAuthorization} | Requires Sponsorship: ${profile.requiresSponsorship || 'Not specified'}`,
    `Skills: ${profile.skills}`,
    `Notice Period: ${profile.noticePeriod}`,
    `Links: LinkedIn=${profile.linkedinUrl} | GitHub=${profile.githubUrl} | Portfolio=${profile.portfolioUrl}`,
    workLines ? `\nWork History:\n${workLines}` : '',
    eduLines ? `\nEducation:\n${eduLines}` : '',
    profile.detailedContextMarkdown?.trim()
      ? `\nDetailed Resume & Achievements (Markdown):\n${profile.detailedContextMarkdown.trim()}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildBatchUserPrompt(params: {
  profile: MasterProfile;
  jd: CachedJD | null;
  questions: OpenEndedQuestionPayload[];
  settings: AppSettings;
  extraInstruction?: string;
}): string {
  const { profile, jd, questions, settings, extraInstruction } = params;

  const jdSection = jd?.text?.trim()
    ? `JOB DESCRIPTION (${jd.title || 'Role'} @ ${jd.company || 'Company'}):\n${jd.text.slice(0, 12000)}`
    : 'JOB DESCRIPTION: (Not captured — tailor to the candidate profile and each question directly without inventing company-specific claims.)';

  const questionList = questions.map((q) => {
    const safeCharLimit = q.maxLength ? Math.floor(q.maxLength * 0.88) : undefined;
    const effectiveMaxWords = q.inferredMaxWords
      ? Math.min(q.inferredMaxWords, settings.maxWordCount * 2)
      : settings.maxWordCount;
    return {
      fieldId: q.fieldId,
      question: q.label,
      ...(q.placeholder ? { placeholder: q.placeholder } : {}),
      ...(q.helperText ? { helperText: q.helperText } : {}),
      ...(safeCharLimit ? { maxCharacters: safeCharLimit } : {}),
      targetMaxWords: effectiveMaxWords,
      ...(q.matchedQaAnswer
        ? {
            savedQaHint: {
              matchedQuestion: q.matchedQaQuestion,
              savedAnswer: q.matchedQaAnswer,
              instruction: 'Adapt and tighten this saved answer to fit the current JD and word limit while keeping all facts intact.',
            },
          }
        : {}),
    };
  });

  return [
    `CANDIDATE MASTER PROFILE:\n${formatProfileContext(profile)}`,
    `\n---\n${jdSection}`,
    extraInstruction ? `\n---\nUSER TWEAK INSTRUCTION:\n${extraInstruction}` : '',
    `\n---\nQUESTIONS TO ANSWER (return a JSON object with EXACTLY these keys: ${questions.map((q) => `"${q.fieldId}"`).join(', ')}):\n${JSON.stringify(questionList, null, 2)}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function extractJsonObject(rawText: string): Record<string, string> {
  const trimmed = rawText.trim();
  const candidates: string[] = [trimmed];

  // Strip ```json ... ``` fences if present
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) candidates.push(fenceMatch[1].trim());

  // Extract outermost {...}
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const result: Record<string, string> = {};
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === 'string') {
            result[k] = v.trim();
          } else if (v !== null && v !== undefined) {
            result[k] = String(v).trim();
          }
        }
        return result;
      }
    } catch {
      // Try next candidate
    }
  }

  throw new Error('Model did not return valid JSON mapping field IDs to answers.');
}

export function enforceMaxLength(answer: string, maxLength?: number): string {
  const cleaned = answer.trim();
  if (!maxLength || maxLength <= 0 || cleaned.length <= maxLength) return cleaned;
  const sliced = cleaned.slice(0, maxLength);
  const lastPunct = Math.max(sliced.lastIndexOf('. '), sliced.lastIndexOf('! '), sliced.lastIndexOf('? '));
  if (lastPunct > maxLength * 0.65) {
    return sliced.slice(0, lastPunct + 1).trim();
  }
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > maxLength * 0.65 ? sliced.slice(0, lastSpace) : sliced).trim();
}
