import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookMarked,
  Briefcase,
  Send,
  Settings,
  Sparkles,
  User,
} from 'lucide-react';
import { detectATSFromUrl, isRestrictedBrowserUrl } from '@/lib/ats';
import { DEFAULT_SETTINGS, EMPTY_PROFILE } from '@/lib/defaults';
import { computeJDMatch } from '@/lib/jd-match';
import {
  sendTabMessageWithInjection,
  type CaptureJDResponse,
  type DetectAtsResponse,
  type RunAutofillResponse,
  type UndoAutofillResponse,
} from '@/lib/messaging';
import { SAMPLE_PROFILE, SAMPLE_QA_BANK } from '@/lib/sample-data';
import type {
  ATSPlatform,
  AppSettings,
  AutofillLogEntry,
  AutofillReport,
  CachedJD,
  MasterProfile,
  ProfilePersona,
  QAEntry,
  TrackedApplication,
} from '@/lib/schemas';
import {
  appendLog,
  clearCachedJD,
  clearLogs,
  getApplications,
  getCachedJD,
  getLastReport,
  getLogs,
  getPersonas,
  getQABank,
  getSettings,
  saveApplications,
  saveCachedJD,
  saveLastReport,
  savePersonas,
  saveQABank,
  saveSettings,
  upsertTrackedApplication,
} from '@/lib/storage';
import AutofillTab from './components/AutofillTab';
import ProfileTab from './components/ProfileTab';
import QABankTab from './components/QABankTab';
import SettingsTab from './components/SettingsTab';
import TrackerTab from './components/TrackerTab';

type TabId = 'autofill' | 'profile' | 'qa' | 'tracker' | 'settings';

const TABS: { id: TabId; label: string; icon: typeof Sparkles }[] = [
  { id: 'autofill', label: 'Fill', icon: Sparkles },
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'qa', label: 'Q&A', icon: BookMarked },
  { id: 'tracker', label: 'Track', icon: Briefcase },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('autofill');
  const [loaded, setLoaded] = useState(false);

  const [personas, setPersonas] = useState<ProfilePersona[]>([]);
  const [activePersonaId, setActivePersonaId] = useState('');
  const [profile, setProfile] = useState<MasterProfile>(EMPTY_PROFILE);
  const [qaBank, setQaBank] = useState<QAEntry[]>([]);
  const [applications, setApplications] = useState<TrackedApplication[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [cachedJd, setCachedJd] = useState<CachedJD | null>(null);
  const [lastReport, setLastReport] = useState<AutofillReport | null>(null);
  const [logs, setLogs] = useState<AutofillLogEntry[]>([]);

  const [profileDirty, setProfileDirty] = useState(false);
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [canUndo, setCanUndo] = useState(false);

  const [detectedAts, setDetectedAts] = useState<ATSPlatform>('generic');
  const [detectedFieldCount, setDetectedFieldCount] = useState<number | null>(null);
  const [activeTabUrl, setActiveTabUrl] = useState('');
  const [activeTabId, setActiveTabId] = useState<number | null>(null);
  const [isRestricted, setIsRestricted] = useState(false);
  const [needsTabAccessHint, setNeedsTabAccessHint] = useState(false);
  const activeTabIdRef = useRef<number | null>(null);

  const [busyAction, setBusyAction] = useState<'detect' | 'capture' | 'fill' | 'fill_det' | 'undo' | null>(null);
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);

  const isExtensionDemoUrl = (url: string) =>
    url.startsWith(chrome.runtime.getURL('/demo.html'));

  const addLog = useCallback(async (level: AutofillLogEntry['level'], msg: string) => {
    const next = await appendLog(level, msg);
    setLogs(next);
  }, []);

  const sendToActiveTab = useCallback(
    async <T,>(
      tabId: number,
      url: string,
      message: Parameters<typeof sendTabMessageWithInjection>[1],
    ): Promise<T> => {
      if (url && isExtensionDemoUrl(url)) {
        return (await chrome.tabs.sendMessage(tabId, message)) as T;
      }
      return sendTabMessageWithInjection<T>(tabId, message);
    },
    [],
  );

  const inspectActiveTab = useCallback(async () => {
    setBusyAction('detect');
    setNeedsTabAccessHint(false);
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) {
        setIsRestricted(true);
        setDetectedAts('generic');
        setDetectedFieldCount(null);
        return;
      }

      activeTabIdRef.current = tab.id;
      setActiveTabId(tab.id);

      // If Chrome gives us tab.url and it is genuinely restricted (chrome://, Web Store, etc.), stop cleanly.
      if (tab.url && isRestrictedBrowserUrl(tab.url) && !isExtensionDemoUrl(tab.url)) {
        setActiveTabUrl(tab.url);
        setIsRestricted(true);
        setDetectedAts('generic');
        setDetectedFieldCount(null);
        return;
      }

      if (tab.url) {
        setActiveTabUrl(tab.url);
        setDetectedAts(detectATSFromUrl(tab.url));
      }

      // Always try messaging the tab's content script first — on Greenhouse/Lever/Ashby/Workday,
      // declarative content_scripts are already running even when Chrome omits `tab.url` without `tabs` permission!
      try {
        const res = await sendToActiveTab<DetectAtsResponse>(tab.id, tab.url ?? '', {
          type: 'DETECT_ATS',
        });
        if (res?.ok) {
          setIsRestricted(false);
          setNeedsTabAccessHint(false);
          if (res.url) setActiveTabUrl(res.url);
          setDetectedAts(res.ats);
          setDetectedFieldCount(res.fieldCount);
          return;
        }
      } catch {
        // Content script isn't reachable yet (e.g. tab opened before install or non-ATS tab switched while Side Panel was open)
      }

      if (!tab.url) {
        // Don't falsely label a real job board as a "Browser internal page"
        setIsRestricted(true);
        setNeedsTabAccessHint(true);
        setDetectedAts('generic');
        setDetectedFieldCount(null);
      } else {
        setIsRestricted(false);
        setDetectedFieldCount(null);
      }
    } finally {
      setBusyAction(null);
    }
  }, [sendToActiveTab]);

  // Initial load
  useEffect(() => {
    (async () => {
      const [{ personas: ps, activePersonaId: activeId }, qa, apps, s, jd, rep, l] =
        await Promise.all([
          getPersonas(),
          getQABank(),
          getApplications(),
          getSettings(),
          getCachedJD(),
          getLastReport(),
          getLogs(),
        ]);
      setPersonas(ps);
      setActivePersonaId(activeId);
      setProfile(ps.find((x) => x.id === activeId)?.profile ?? EMPTY_PROFILE);
      setQaBank(qa);
      setApplications(apps);
      setSettings(s);
      setCachedJd(jd);
      setLastReport(rep);
      setLogs(l);
      setLoaded(true);
      await inspectActiveTab();
    })();
  }, [inspectActiveTab]);

  // Re-detect ONLY when active tab switches or the active tab finishes loading
  useEffect(() => {
    const onActivated = (info: chrome.tabs.TabActiveInfo) => {
      activeTabIdRef.current = info.tabId;
      setCanUndo(false);
      inspectActiveTab();
    };
    const onUpdated = (tabId: number, info: chrome.tabs.TabChangeInfo, tab: chrome.tabs.Tab) => {
      if (info.status === 'complete' && (tab.active || tabId === activeTabIdRef.current)) {
        setCanUndo(false);
        inspectActiveTab();
      }
    };
    chrome.tabs.onActivated?.addListener(onActivated);
    chrome.tabs.onUpdated?.addListener(onUpdated);
    return () => {
      chrome.tabs.onActivated?.removeListener(onActivated);
      chrome.tabs.onUpdated?.removeListener(onUpdated);
    };
  }, [inspectActiveTab]);

  async function handleCaptureJD() {
    setErrorBanner(null);
    if (!activeTabId || isRestricted) return;
    setBusyAction('capture');
    try {
      const res = await sendToActiveTab<CaptureJDResponse>(activeTabId, activeTabUrl, {
        type: 'CAPTURE_JD',
      });
      if (!res?.ok || !res.jd || res.jd.text.trim().length < 40) {
        const msg = res?.error || 'Could not find a substantial Job Description on this page.';
        setErrorBanner({ message: msg });
        await addLog('warning', msg);
        return;
      }
      const saved = await saveCachedJD(res.jd);
      setCachedJd(saved);
      setDetectedAts(saved.ats);
      await addLog(
        'success',
        `Captured JD: "${saved.title}" @ ${saved.company} (${saved.charCount.toLocaleString()} chars)`,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to capture Job Description.';
      setErrorBanner({ message: msg });
      await addLog('error', msg);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleClearJD() {
    await clearCachedJD();
    setCachedJd(null);
    await addLog('info', 'Cleared cached Job Description.');
  }

  async function handleFillForm(skipAi = false) {
    setErrorBanner(null);
    if (!activeTabId || isRestricted) return;

    const hasProfile = Boolean(profile.email.trim() || profile.fullName.trim());
    if (!hasProfile) {
      setErrorBanner({
        message: 'Your Master Profile is empty. Add your details or load the sample profile first.',
        actionLabel: 'Open Profile',
        onAction: () => setActiveTab('profile'),
      });
      return;
    }

    setBusyAction(skipAi ? 'fill_det' : 'fill');
    try {
      const res = await sendToActiveTab<RunAutofillResponse>(activeTabId, activeTabUrl, {
        type: 'RUN_AUTOFILL',
        options: { skipAi },
      });

      if (!res?.ok || !res.report) {
        const msg = res?.error || 'Autofill failed on this page.';
        setErrorBanner({ message: msg });
        await addLog('error', msg);
        return;
      }

      setLastReport(res.report);
      setCanUndo(Boolean(res.canUndo));
      await saveLastReport(res.report);

      const totalFilled =
        res.report.deterministicCount + res.report.qaBankCount + res.report.aiCount;
      await addLog(
        'success',
        `Filled ${totalFilled} field(s) (${res.report.deterministicCount} profile, ${res.report.qaBankCount} Q&A, ${res.report.aiCount} AI).`,
      );

      // Auto-log filled application into Tracker
      if (totalFilled > 0) {
        const match = computeJDMatch(cachedJd, profile, qaBank);
        const targetUrl = activeTabUrl || res.report.url;
        let fallbackHost = 'Company';
        try {
          fallbackHost = new URL(targetUrl).hostname.replace(/^www\./, '');
        } catch {
          // ignore
        }
        const updatedApps = await upsertTrackedApplication({
          company: cachedJd?.company || fallbackHost,
          title: cachedJd?.title || 'Job Application',
          url: targetUrl,
          ats: res.report.ats,
          status: 'applied',
          filledCount: totalFilled,
          aiCount: res.report.aiCount + res.report.qaBankCount,
          matchScore: match && match.totalDetected > 0 ? match.score : undefined,
          notes: '',
        });
        setApplications(updatedApps);
      }

      if (res.warning) {
        if (res.errorCode === 'MISSING_API_KEY' || res.errorCode === 'INVALID_API_KEY') {
          setErrorBanner({
            message: res.warning,
            actionLabel: 'Open Settings',
            onAction: () => setActiveTab('settings'),
          });
        } else if (!cachedJd?.text?.trim() && res.warning.includes('No cached Job Description')) {
          setErrorBanner({
            message: res.warning,
            actionLabel: 'Capture JD',
            onAction: () => handleCaptureJD(),
          });
        } else {
          setErrorBanner({ message: res.warning });
        }
        await addLog('warning', res.warning);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach form on this tab.';
      setErrorBanner({ message: msg });
      await addLog('error', msg);
    } finally {
      setBusyAction(null);
    }
  }

  async function handleUndoAutofill() {
    if (!activeTabId || isRestricted) return;
    setBusyAction('undo');
    try {
      const res = await sendToActiveTab<UndoAutofillResponse>(activeTabId, activeTabUrl, {
        type: 'UNDO_AUTOFILL',
      });
      setCanUndo(false);
      await addLog('info', `Reverted ${res?.revertedCount ?? 0} field(s) to previous values.`);
    } catch (err) {
      await addLog('error', err instanceof Error ? err.message : 'Undo failed.');
    } finally {
      setBusyAction(null);
    }
  }

  async function handleScrollToField(fieldId: string) {
    if (!activeTabId || isRestricted) return;
    try {
      await sendToActiveTab(activeTabId, activeTabUrl, {
        type: 'SCROLL_TO_FIELD',
        fieldId,
      });
    } catch {
      // ignore
    }
  }

  async function handleClearHighlights() {
    if (!activeTabId || isRestricted) return;
    try {
      await sendToActiveTab(activeTabId, activeTabUrl, {
        type: 'CLEAR_HIGHLIGHTS',
      });
      await addLog('info', 'Cleared page highlights & inline widgets.');
    } catch {
      // ignore
    }
  }

  async function handleSaveProfile(nextProfile: MasterProfile, importedQa?: QAEntry[]) {
    const now = new Date().toISOString();
    const updatedPersonas = personas.map((p) =>
      p.id === activePersonaId ? { ...p, profile: nextProfile, updatedAt: now } : p,
    );
    const saved = await savePersonas(updatedPersonas, activePersonaId);
    setPersonas(saved.personas);
    setProfile(nextProfile);
    if (importedQa) {
      const savedQa = await saveQABank(importedQa);
      setQaBank(savedQa);
      await addLog('success', `Imported profile + ${savedQa.length} Q&A entries.`);
    } else {
      await addLog('success', 'Master Profile saved locally.');
    }
  }

  async function handleSwitchPersona(personaId: string) {
    const target = personas.find((p) => p.id === personaId);
    if (!target) return;
    const saved = await savePersonas(personas, personaId);
    setActivePersonaId(saved.activePersonaId);
    setProfile(target.profile);
    await addLog('info', `Switched persona to "${target.name}".`);
  }

  async function handleCreatePersona(name: string, seed: MasterProfile) {
    const newPersona: ProfilePersona = {
      id: `persona_${Date.now()}`,
      name,
      profile: seed,
      updatedAt: new Date().toISOString(),
    };
    const nextList = [...personas, newPersona];
    const saved = await savePersonas(nextList, newPersona.id);
    setPersonas(saved.personas);
    setActivePersonaId(saved.activePersonaId);
    setProfile(newPersona.profile);
    await addLog('success', `Created persona "${name}".`);
  }

  async function handleRenamePersona(personaId: string, name: string) {
    const nextList = personas.map((p) =>
      p.id === personaId ? { ...p, name, updatedAt: new Date().toISOString() } : p,
    );
    const saved = await savePersonas(nextList, activePersonaId);
    setPersonas(saved.personas);
  }

  async function handleDeletePersona(personaId: string) {
    if (personas.length <= 1) return;
    const nextList = personas.filter((p) => p.id !== personaId);
    const nextActiveId = nextList[0]!.id;
    const saved = await savePersonas(nextList, nextActiveId);
    setPersonas(saved.personas);
    setActivePersonaId(saved.activePersonaId);
    setProfile(saved.personas[0]!.profile);
    await addLog('info', 'Deleted persona.');
  }

  async function handleLoadSampleData() {
    await handleSaveProfile(SAMPLE_PROFILE, SAMPLE_QA_BANK);
  }

  async function handleSaveQABank(entries: QAEntry[]) {
    const saved = await saveQABank(entries);
    setQaBank(saved);
    await addLog('info', `Q&A Bank updated (${saved.length} entries).`);
  }

  async function handleSaveApplications(next: TrackedApplication[]) {
    const saved = await saveApplications(next);
    setApplications(saved);
  }

  async function handleSaveSettings(next: AppSettings) {
    const saved = await saveSettings(next);
    setSettings(saved);
    await addLog('info', `Settings saved (${saved.provider} · ${saved.tone}).`);
  }

  async function handleOpenDemo() {
    await chrome.runtime.sendMessage({ type: 'OPEN_DEMO_PAGE' });
  }

  async function handleClearLogs() {
    await clearLogs();
    setLogs([]);
  }

  if (!loaded) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 text-xs text-slate-400">
        Loading ApplyPilot...
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="shrink-0 border-b border-slate-200/80 bg-white px-3 pt-2.5 pb-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-600 via-violet-600 to-blue-600 text-white shadow-sm shadow-indigo-200">
              <Send className="h-3.5 w-3.5 -rotate-12" />
            </div>
            <div>
              <h1 className="text-sm font-bold leading-none tracking-tight text-slate-900">
                ApplyPilot
              </h1>
              <p className="mt-0.5 text-[10px] font-medium text-slate-500">
                Local-First AI Autofill
              </p>
            </div>
          </div>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[9px] font-semibold text-emerald-700">
            100% Local
          </span>
        </div>

        {/* 5-Tab Navigation Bar */}
        <nav className="mt-2.5 grid grid-cols-5 gap-1 rounded-xl bg-slate-100/90 p-1">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            const dirtyDot =
              (id === 'profile' && profileDirty) || (id === 'settings' && settingsDirty);
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1.5 text-[9px] font-semibold transition ${
                  active
                    ? 'bg-white text-indigo-700 shadow-2xs ring-1 ring-slate-200/70'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
                {dirtyDot && (
                  <span
                    className="absolute top-1 right-1.5 h-1.5 w-1.5 rounded-full bg-amber-500"
                    title="Unsaved changes"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content — kept mounted with CSS hidden so tab switching never loses unsaved edits */}
      <main className="flex-1 overflow-y-auto px-3 pt-3">
        <div className={activeTab === 'autofill' ? 'block' : 'hidden'}>
          <AutofillTab
            detectedAts={detectedAts}
            detectedFieldCount={detectedFieldCount}
            isRestricted={isRestricted}
            needsTabAccessHint={needsTabAccessHint}
            cachedJd={cachedJd}
            profile={profile}
            qaBank={qaBank}
            settings={settings}
            lastReport={lastReport}
            logs={logs}
            canUndo={canUndo}
            busyAction={busyAction}
            errorBanner={errorBanner}
            onRefreshPage={inspectActiveTab}
            onCaptureJD={handleCaptureJD}
            onClearJD={handleClearJD}
            onFillForm={handleFillForm}
            onUndoAutofill={handleUndoAutofill}
            onScrollToField={handleScrollToField}
            onClearHighlights={handleClearHighlights}
            onClearLogs={handleClearLogs}
            onOpenSettings={() => setActiveTab('settings')}
            onOpenProfile={() => setActiveTab('profile')}
            onOpenDemo={handleOpenDemo}
            onLoadSampleData={handleLoadSampleData}
          />
        </div>

        <div className={activeTab === 'profile' ? 'block' : 'hidden'}>
          <ProfileTab
            profile={profile}
            personas={personas}
            activePersonaId={activePersonaId}
            qaBank={qaBank}
            onSaveProfile={handleSaveProfile}
            onSwitchPersona={handleSwitchPersona}
            onCreatePersona={handleCreatePersona}
            onRenamePersona={handleRenamePersona}
            onDeletePersona={handleDeletePersona}
            onLoadSampleData={handleLoadSampleData}
            onDirtyChange={setProfileDirty}
          />
        </div>

        <div className={activeTab === 'qa' ? 'block' : 'hidden'}>
          <QABankTab entries={qaBank} onSaveEntries={handleSaveQABank} />
        </div>

        <div className={activeTab === 'tracker' ? 'block' : 'hidden'}>
          <TrackerTab
            applications={applications}
            onSaveApplications={handleSaveApplications}
          />
        </div>

        <div className={activeTab === 'settings' ? 'block' : 'hidden'}>
          <SettingsTab
            settings={settings}
            onSaveSettings={handleSaveSettings}
            onDirtyChange={setSettingsDirty}
          />
        </div>
      </main>
    </div>
  );
}
