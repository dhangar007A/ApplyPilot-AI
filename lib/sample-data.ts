import type { MasterProfile, QAEntry } from './schemas';

export const SAMPLE_PROFILE: MasterProfile = {
  fullName: 'Aarav Mehta',
  firstName: 'Aarav',
  lastName: 'Mehta',
  email: 'aarav.mehta@example.com',
  phone: '+1 (415) 555-0194',
  location: 'San Francisco, CA',
  city: 'San Francisco',
  state: 'CA',
  country: 'United States',
  postalCode: '94105',
  linkedinUrl: 'https://linkedin.com/in/aarav-mehta-dev',
  githubUrl: 'https://github.com/aaravmehta',
  portfolioUrl: 'https://aaravmehta.dev',
  twitterUrl: 'https://x.com/aaravbuilds',
  workAuthorization: 'Authorized to work in the US (OPT STEM / No immediate sponsorship)',
  requiresSponsorship: 'No',
  yearsOfExperience: '4',
  currentCompany: 'CloudPulse Labs',
  currentTitle: 'Senior Full-Stack Engineer',
  currentCtc: '$145,000',
  expectedCtc: '$175,000 - $195,000',
  noticePeriod: '2 weeks',
  willingToRelocate: 'Open to discuss',
  pronouns: 'He/Him',
  howDidYouHear: 'LinkedIn',
  skills: 'TypeScript, React, Next.js, Node.js, Python, PostgreSQL, Redis, AWS, Docker, Chrome Extensions (MV3), LLM Agents, RAG',
  education: [
    {
      id: 'edu_1',
      institution: 'University of California, San Diego',
      degree: 'B.S.',
      fieldOfStudy: 'Computer Science',
      location: 'La Jolla, CA',
      startDate: '2018',
      endDate: '2022',
      gpa: '3.82',
    },
  ],
  workHistory: [
    {
      id: 'work_1',
      company: 'CloudPulse Labs',
      title: 'Senior Full-Stack Engineer',
      location: 'San Francisco, CA',
      startDate: '2023-06',
      endDate: 'Present',
      current: true,
      highlights:
        'Led rebuild of real-time telemetry dashboard (React + WebSockets + ClickHouse), cutting p95 query latency from 2.4s to 210ms for 40k+ daily users. Shipped AI incident triage agent saving on-call engineers ~11 hours/week.',
    },
    {
      id: 'work_2',
      company: 'Northstar Payments',
      title: 'Software Engineer',
      location: 'Seattle, WA',
      startDate: '2022-07',
      endDate: '2023-05',
      current: false,
      highlights:
        'Built idempotent webhook retry pipeline in Node.js and PostgreSQL handling 1.2M daily events at 99.98% delivery reliability. Reduced checkout bundle size by 38%, lifting conversion by 2.1%.',
    },
  ],
  detailedContextMarkdown: `## Core Achievements & Metrics
- **Real-Time Telemetry Dashboard (CloudPulse):** Re-architected frontend state and streaming layer using React 19, WebSockets, and virtualized tables. Cut p95 dashboard load from **2.4s → 210ms** across **40k+ DAUs**.
- **AI Incident Triage Copilot:** Built a structured LLM pipeline (Gemini/OpenAI tool calling + eval suite) that summarizes alert storms and proposes root-cause SQL queries. Reduced mean-time-to-triage by **42%** (~11 engineer-hours saved/week).
- **Webhook Reliability Pipeline (Northstar):** Designed an exponential-backoff retry queue with PostgreSQL advisory locks processing **1.2M events/day** at **99.98% delivery**.
- **Open Source:** Created *typed-chrome-bus* (1.1k GitHub stars), a tiny zero-dep RPC layer for Manifest V3 extensions.

## Demo Links
- Portfolio: https://aaravmehta.dev
- AI Triage Case Study: https://aaravmehta.dev/work/incident-copilot
- GitHub: https://github.com/aaravmehta

## Preferred Role Context
Focused on high-ownership product engineering, full-stack TypeScript/React platforms, developer tools, and production AI workflows.`,
};

export const SAMPLE_QA_BANK: QAEntry[] = [
  {
    id: 'qa_1',
    question: 'Describe a challenging project you shipped recently.',
    answer:
      'At CloudPulse Labs, our real-time telemetry dashboard stalled past 2.4s p95 for enterprise accounts. I led the rebuild around incremental WebSocket diffs, virtualized rows, and pre-aggregated ClickHouse rollups. That cut p95 latency to 210ms for 40k+ daily users and dropped frontend memory usage by 55%.',
    tags: ['project', 'challenge', 'architecture', 'performance'],
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'qa_2',
    question: 'Why do you want to work here?',
    answer:
      'I enjoy building high-leverage developer and workflow tools with small, high-ownership teams. My recent work shipping low-latency React interfaces and production LLM pipelines maps directly to your roadmap, and I want to contribute from week one with measurable user impact.',
    tags: ['motivation', 'company', 'fit'],
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'qa_3',
    question: 'What is your experience with AI / LLMs in production?',
    answer:
      'At CloudPulse I shipped an AI incident triage agent using structured JSON outputs, retry/backoff guards, and an automated eval harness. It reduced mean-time-to-triage by 42% and saved on-call engineers roughly 11 hours per week without hallucinating alert metadata.',
    tags: ['ai', 'llm', 'production', 'evals'],
    updatedAt: new Date().toISOString(),
  },
];
