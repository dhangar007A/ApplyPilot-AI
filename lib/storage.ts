import { DEFAULT_SETTINGS, EMPTY_PROFILE } from './defaults';
import {
  AppSettingsSchema,
  AutofillLogEntrySchema,
  AutofillReportSchema,
  CachedJDSchema,
  ExportBundleSchema,
  MasterProfileSchema,
  ProfilePersonaSchema,
  QAEntrySchema,
  STORAGE_KEYS,
  TrackedApplicationSchema,
  type AppSettings,
  type AutofillLogEntry,
  type AutofillReport,
  type CachedJD,
  type ExportBundle,
  type MasterProfile,
  type ProfilePersona,
  type QAEntry,
  type TrackedApplication,
} from './schemas';
import { z } from 'zod';

const MAX_LOGS = 40;

async function readLocal<T>(key: string): Promise<T | undefined> {
  const result = await chrome.storage.local.get(key);
  return result[key] as T | undefined;
}

async function writeLocal(key: string, value: unknown): Promise<void> {
  await chrome.storage.local.set({ [key]: value });
}

// --- Master Profile ---

export async function getProfile(): Promise<MasterProfile> {
  const raw = await readLocal<unknown>(STORAGE_KEYS.PROFILE);
  if (!raw) return structuredClone(EMPTY_PROFILE);
  const parsed = MasterProfileSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  // Merge valid fields gently if schema evolved
  return { ...structuredClone(EMPTY_PROFILE), ...(typeof raw === 'object' ? (raw as Partial<MasterProfile>) : {}) };
}

export async function saveProfile(profile: MasterProfile): Promise<MasterProfile> {
  const validated = MasterProfileSchema.parse(profile);
  await writeLocal(STORAGE_KEYS.PROFILE, validated);
  return validated;
}

// --- Q&A Bank ---

const QABankArraySchema = z.array(QAEntrySchema);

export async function getQABank(): Promise<QAEntry[]> {
  const raw = await readLocal<unknown>(STORAGE_KEYS.QA_BANK);
  if (!raw) return [];
  const parsed = QABankArraySchema.safeParse(raw);
  return parsed.success ? parsed.data : [];
}

export async function saveQABank(entries: QAEntry[]): Promise<QAEntry[]> {
  const validated = QABankArraySchema.parse(entries);
  await writeLocal(STORAGE_KEYS.QA_BANK, validated);
  return validated;
}

// --- Settings ---

export async function getSettings(): Promise<AppSettings> {
  const raw = await readLocal<unknown>(STORAGE_KEYS.SETTINGS);
  if (!raw) return { ...DEFAULT_SETTINGS };
  const merged = {
    ...DEFAULT_SETTINGS,
    ...(typeof raw === 'object' ? (raw as Partial<AppSettings>) : {}),
  };
  const parsed = AppSettingsSchema.safeParse(merged);
  return parsed.success ? parsed.data : { ...DEFAULT_SETTINGS };
}

export async function saveSettings(settings: AppSettings): Promise<AppSettings> {
  const validated = AppSettingsSchema.parse(settings);
  await writeLocal(STORAGE_KEYS.SETTINGS, validated);
  return validated;
}

// --- Cached JD ---

export async function getCachedJD(): Promise<CachedJD | null> {
  const raw = await readLocal<unknown>(STORAGE_KEYS.CACHED_JD);
  if (!raw) return null;
  const parsed = CachedJDSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export async function saveCachedJD(jd: CachedJD): Promise<CachedJD> {
  const validated = CachedJDSchema.parse(jd);
  await writeLocal(STORAGE_KEYS.CACHED_JD, validated);
  return validated;
}

export async function clearCachedJD(): Promise<void> {
  await chrome.storage.local.remove(STORAGE_KEYS.CACHED_JD);
}

// --- Last Autofill Report ---

export async function getLastReport(): Promise<AutofillReport | null> {
  const raw = await readLocal<unknown>(STORAGE_KEYS.LAST_REPORT);
  if (!raw) return null;
  const parsed = AutofillReportSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export async function saveLastReport(report: AutofillReport): Promise<void> {
  const validated = AutofillReportSchema.parse(report);
  await writeLocal(STORAGE_KEYS.LAST_REPORT, validated);
}

// --- Status Logs ---

const LogsSchema = z.array(AutofillLogEntrySchema);

export async function getLogs(): Promise<AutofillLogEntry[]> {
  const raw = await readLocal<unknown>(STORAGE_KEYS.LOGS);
  if (!raw) return [];
  const parsed = LogsSchema.safeParse(raw);
  return parsed.success ? parsed.data : [];
}

export async function appendLog(
  level: AutofillLogEntry['level'],
  message: string,
): Promise<AutofillLogEntry[]> {
  const current = await getLogs();
  const entry: AutofillLogEntry = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    level,
    message,
  };
  const next = [entry, ...current].slice(0, MAX_LOGS);
  await writeLocal(STORAGE_KEYS.LOGS, next);
  return next;
}

export async function clearLogs(): Promise<void> {
  await chrome.storage.local.remove(STORAGE_KEYS.LOGS);
}

// --- Application Tracker ---

const ApplicationsArraySchema = z.array(TrackedApplicationSchema);

export async function getApplications(): Promise<TrackedApplication[]> {
  const raw = await readLocal<unknown>(STORAGE_KEYS.APPLICATIONS);
  if (!raw) return [];
  const parsed = ApplicationsArraySchema.safeParse(raw);
  return parsed.success ? parsed.data : [];
}

export async function saveApplications(apps: TrackedApplication[]): Promise<TrackedApplication[]> {
  const validated = ApplicationsArraySchema.parse(apps);
  await writeLocal(STORAGE_KEYS.APPLICATIONS, validated);
  return validated;
}

export async function upsertTrackedApplication(
  entry: Omit<TrackedApplication, 'id' | 'updatedAt'>,
): Promise<TrackedApplication[]> {
  const current = await getApplications();
  const normalizedUrl = entry.url.split('#')[0] ?? entry.url;
  const existingIdx = current.findIndex(
    (a) => (a.url.split('#')[0] ?? a.url) === normalizedUrl,
  );
  const now = new Date().toISOString();
  let next: TrackedApplication[];
  if (existingIdx >= 0) {
    const existing = current[existingIdx]!;
    next = current.map((a, i) =>
      i === existingIdx
        ? {
            ...existing,
            ...entry,
            url: normalizedUrl,
            status: existing.status === 'saved' ? entry.status : existing.status,
            notes: existing.notes || entry.notes,
            updatedAt: now,
          }
        : a,
    );
  } else {
    next = [
      {
        ...entry,
        url: normalizedUrl,
        id: `app_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        updatedAt: now,
      },
      ...current,
    ];
  }
  return saveApplications(next);
}

export function applicationsToCsv(apps: TrackedApplication[]): string {
  const esc = (v: string | number | undefined) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ['Company', 'Role', 'Status', 'ATS', 'Match %', 'Fields Filled', 'AI Drafted', 'URL', 'Notes', 'Updated At'];
  const rows = apps.map((a) =>
    [
      a.company,
      a.title,
      a.status,
      a.ats,
      a.matchScore ?? '',
      a.filledCount,
      a.aiCount,
      a.url,
      a.notes,
      a.updatedAt,
    ]
      .map(esc)
      .join(','),
  );
  return [header.join(','), ...rows].join('\n');
}

// --- Multi-Persona Profiles ---

const PersonasArraySchema = z.array(ProfilePersonaSchema);

export async function getPersonas(): Promise<{
  personas: ProfilePersona[];
  activePersonaId: string;
}> {
  const [rawPersonas, rawActiveId, legacyProfile] = await Promise.all([
    readLocal<unknown>(STORAGE_KEYS.PERSONAS),
    readLocal<unknown>(STORAGE_KEYS.ACTIVE_PERSONA_ID),
    getProfile(),
  ]);

  let personas: ProfilePersona[] = [];
  if (rawPersonas) {
    const parsed = PersonasArraySchema.safeParse(rawPersonas);
    if (parsed.success) personas = parsed.data;
  }

  if (personas.length === 0) {
    const defaultPersona: ProfilePersona = {
      id: 'persona_default',
      name: 'Default Profile',
      profile: legacyProfile,
      updatedAt: new Date().toISOString(),
    };
    personas = [defaultPersona];
    await writeLocal(STORAGE_KEYS.PERSONAS, personas);
    await writeLocal(STORAGE_KEYS.ACTIVE_PERSONA_ID, defaultPersona.id);
    return { personas, activePersonaId: defaultPersona.id };
  }

  const activeId =
    typeof rawActiveId === 'string' && personas.some((p) => p.id === rawActiveId)
      ? rawActiveId
      : personas[0]!.id;
  return { personas, activePersonaId: activeId };
}

export async function savePersonas(
  personas: ProfilePersona[],
  activePersonaId: string,
): Promise<{ personas: ProfilePersona[]; activePersonaId: string }> {
  const validated = PersonasArraySchema.parse(personas);
  const safeActiveId = validated.some((p) => p.id === activePersonaId)
    ? activePersonaId
    : validated[0]?.id ?? '';
  await writeLocal(STORAGE_KEYS.PERSONAS, validated);
  await writeLocal(STORAGE_KEYS.ACTIVE_PERSONA_ID, safeActiveId);
  const active = validated.find((p) => p.id === safeActiveId);
  if (active) {
    // Keep legacy STORAGE_KEYS.PROFILE synced so background & content scripts read seamlessly
    await saveProfile(active.profile);
  }
  return { personas: validated, activePersonaId: safeActiveId };
}

// --- Import / Export ---

export function buildExportBundle(profile: MasterProfile, qaBank: QAEntry[]): ExportBundle {
  return ExportBundleSchema.parse({
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    profile,
    qaBank,
  });
}

export function parseImportJson(jsonText: string): {
  profile: MasterProfile;
  qaBank?: QAEntry[];
} {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON file. Please check the file syntax and try again.');
  }

  // Format 1: ApplyPilot ExportBundle
  const bundleResult = ExportBundleSchema.safeParse(parsedJson);
  if (bundleResult.success) {
    return {
      profile: bundleResult.data.profile,
      qaBank: bundleResult.data.qaBank,
    };
  }

  // Format 2: Raw MasterProfile JSON object
  const merged = {
    ...structuredClone(EMPTY_PROFILE),
    ...(typeof parsedJson === 'object' && parsedJson !== null
      ? (parsedJson as Partial<MasterProfile>)
      : {}),
  };
  const profileResult = MasterProfileSchema.safeParse(merged);
  if (profileResult.success) {
    return { profile: profileResult.data };
  }

  const issueMsg = profileResult.error.issues
    .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
    .slice(0, 3)
    .join('; ');
  throw new Error(`Profile JSON failed validation: ${issueMsg}`);
}
