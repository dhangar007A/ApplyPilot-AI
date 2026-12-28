import type { CachedJD, MasterProfile, QAEntry } from './schemas';

export interface JDMatchResult {
  score: number; // 0-100
  matchedKeywords: string[];
  missingKeywords: string[];
  totalDetected: number;
}

// Curated high-signal technical, AI, cloud, data, and product engineering terms
const SKILL_CATALOG: Array<{ label: string; pattern: RegExp }> = [
  { label: 'TypeScript', pattern: /\btypescript\b/i },
  { label: 'JavaScript', pattern: /\bjavascript\b/i },
  { label: 'React', pattern: /\breact(?:\.?js| 1[89])?\b/i },
  { label: 'Next.js', pattern: /\bnext\.?js\b/i },
  { label: 'Vue', pattern: /\bvue(?:\.?js)?\b/i },
  { label: 'Angular', pattern: /\bangular\b/i },
  { label: 'Node.js', pattern: /\bnode(?:\.?js)?\b/i },
  { label: 'Python', pattern: /\bpython\b/i },
  { label: 'Go', pattern: /\bgolang\b|\bgo\s+(?:services?|backend|engineer)/i },
  { label: 'Rust', pattern: /\brust\b/i },
  { label: 'Java', pattern: /\bjava\b(?!script)/i },
  { label: 'C++', pattern: /\bc\+\+/i },
  { label: 'SQL', pattern: /\bsql\b/i },
  { label: 'PostgreSQL', pattern: /\bpostgres(?:ql)?\b/i },
  { label: 'MySQL', pattern: /\bmysql\b/i },
  { label: 'MongoDB', pattern: /\bmongodb\b/i },
  { label: 'Redis', pattern: /\bredis\b/i },
  { label: 'ClickHouse', pattern: /\bclickhouse\b/i },
  { label: 'GraphQL', pattern: /\bgraphql\b/i },
  { label: 'REST API', pattern: /\brest(?:ful)?\s*apis?\b/i },
  { label: 'WebSockets', pattern: /\bwebsockets?\b/i },
  { label: 'AWS', pattern: /\baws\b|amazon web services/i },
  { label: 'GCP', pattern: /\bgcp\b|google cloud/i },
  { label: 'Azure', pattern: /\bazure\b/i },
  { label: 'Docker', pattern: /\bdocker\b/i },
  { label: 'Kubernetes', pattern: /\bkubernetes\b|\bk8s\b/i },
  { label: 'Terraform', pattern: /\bterraform\b/i },
  { label: 'CI/CD', pattern: /\bci\/cd\b|github actions/i },
  { label: 'LLMs', pattern: /\bllms?\b|large language models?/i },
  { label: 'RAG', pattern: /\brag\b|retrieval[- ]augmented/i },
  { label: 'OpenAI', pattern: /\bopenai\b/i },
  { label: 'Gemini', pattern: /\bgemini\b/i },
  { label: 'Evals', pattern: /\bevals?\b|evaluation harness/i },
  { label: 'Agents', pattern: /\bai agents?\b|\bagentic\b|\bcopilots?\b/i },
  { label: 'Prompt Engineering', pattern: /\bprompt engineering\b/i },
  { label: 'Fine-tuning', pattern: /\bfine[- ]?tun/i },
  { label: 'PyTorch', pattern: /\bpytorch\b/i },
  { label: 'Tailwind CSS', pattern: /\btailwind/i },
  { label: 'Chrome Extensions', pattern: /\b(?:chrome|browser)\s*extensions?\b|manifest\s*v3|\bmv3\b/i },
  { label: 'Kafka', pattern: /\bkafka\b/i },
  { label: 'Airflow', pattern: /\bairflow\b/i },
  { label: 'Spark', pattern: /\bapache spark\b|\bpyspark\b/i },
  { label: 'Snowflake', pattern: /\bsnowflake\b/i },
  { label: 'Stripe', pattern: /\bstripe\b/i },
  { label: 'React Native', pattern: /\breact native\b/i },
  { label: 'Swift', pattern: /\bswift\b/i },
  { label: 'Kotlin', pattern: /\bkotlin\b/i },
  { label: 'Testing', pattern: /\b(?:vitest|jest|playwright|cypress|unit tests?)\b/i },
  { label: 'Observability', pattern: /\b(?:datadog|opentelemetry|prometheus|grafana|observability|telemetry)\b/i },
];

export function computeJDMatch(
  jd: CachedJD | null,
  profile: MasterProfile,
  qaBank: QAEntry[] = [],
): JDMatchResult | null {
  if (!jd?.text?.trim()) return null;

  const profileCorpus = [
    profile.skills,
    profile.currentTitle,
    profile.detailedContextMarkdown,
    ...profile.workHistory.map((w) => `${w.title} ${w.highlights}`),
    ...profile.education.map((e) => `${e.degree} ${e.fieldOfStudy}`),
    ...qaBank.map((q) => `${q.question} ${q.answer} ${q.tags.join(' ')}`),
  ]
    .filter(Boolean)
    .join('\n');

  const jdText = jd.text;
  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];

  for (const skill of SKILL_CATALOG) {
    if (skill.pattern.test(jdText)) {
      if (skill.pattern.test(profileCorpus)) {
        matchedKeywords.push(skill.label);
      } else {
        missingKeywords.push(skill.label);
      }
    }
  }

  const total = matchedKeywords.length + missingKeywords.length;
  if (total === 0) {
    return { score: 0, matchedKeywords: [], missingKeywords: [], totalDetected: 0 };
  }

  const score = Math.round((matchedKeywords.length / total) * 100);
  return {
    score,
    matchedKeywords,
    missingKeywords,
    totalDetected: total,
  };
}
