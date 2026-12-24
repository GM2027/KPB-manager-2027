import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { audioManager } from './audio/audioManager';
import { bgmManager } from './audio/bgmManager';
import { TitleScreen } from './components/TitleScreen';

// 타이틀 첫 화면 로딩 최적화를 위해 대시보드 · 인트로 · 에디터 · 새 게임 마법사를 온디맨드 청크로 분리
const Dashboard = lazy(() =>
  import('./components/Dashboard').then((m) => ({ default: m.Dashboard }))
);
// 구단 확정(신규 커리어 생성·저장 완료) → 단장 취임식 시네마틱 6장면(부임·발표·기자회견·계약·홈구장·단장실) → 단장실 메인
const GmAppointmentCinematic = lazy(() =>
  import('./components/GmAppointmentCinematic').then((m) => ({ default: m.GmAppointmentCinematic }))
);
const GameEditorView = lazy(() =>
  import('./components/GameEditorView').then((m) => ({ default: m.GameEditorView }))
);
const NewGameWizard = lazy(() =>
  import('./components/NewGameWizard').then((m) => ({ default: m.NewGameWizard }))
);
const ExpansionCreationWizard = lazy(() =>
  import('./components/ExpansionCreationWizard').then((m) => ({ default: m.ExpansionCreationWizard }))
);
import { TEAM_UI_THEMES } from './data/realKboHistories';
import {
  archiveExistingCareersBeforeNewGame,
  deleteSavedCareer,
  getBaseCareerId,
  getLastSaveError,
  hydrateCareersFromIndexedDb,
  importCareerJson,
  listContinueOptions,
  loadCareerWithRecovery,
  loadSettings,
  renameSavedCareer,
  saveAutoCareer,
  saveCareer,
  saveCareerAsNewSlot,
  saveSettings,
  setLastPlayedCareerId,
  subscribeStorageErrors,
} from './storage/careerStorage';
import { cleanupLegacyPortraitCaches } from './storage/portraitCacheStorage';
import { loadPreGameEditorStore } from './storage/editorStorage';
import {
  getActiveRosterPatch,
  hydrateActiveRosterPatch,
  subscribeRosterPatch,
} from './storage/rosterPatchStorage';
import { extractPatchTeamNameMap } from './engine/rosterPatchEngine';
import {
  AppSettings,
  CareerSave,
  ExpansionApprovalEvaluation,
  ExpansionClubProfile,
  GameDifficulty,
  GmInaugurationQuestionKey,
  TeamId,
} from './types/kbo';
import { setActiveCustomTeamLogos } from './utils/customTeamLogoRegistry';
import {
  setActiveCustomTeamNames,
  subscribeCustomTeamNames,
  syncTeamNameAliases,
} from './utils/customTeamNameRegistry';
import { syncExpansionClubIdentity } from './utils/expansionClubSync';
import { useMobileUi } from './hooks/useMobileUi';
import { Monitor, Smartphone } from 'lucide-react';

type ScreenState =
  | 'TITLE'
  | 'NEW_GAME'
  | 'EXPANSION_CREATE'
  | 'PREGAME_EDITOR'
  | 'CLUB_INTRO'
  | 'GM_INAUGURATION'
  | 'CAREER';

export default function App() {
  const [screen, setScreen] = useState<ScreenState>('TITLE');
  const [preGameEditorReturnTo, setPreGameEditorReturnTo] = useState<'TITLE' | 'NEW_GAME'>('TITLE');
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [activeCareer, setActiveCareer] = useState<CareerSave | null>(null);
  const [careerSessionKey, setCareerSessionKey] = useState(0);
  const [previewTeamId, setPreviewTeamId] = useState<TeamId>('LG');
  const [refreshTick, setRefreshTick] = useState(0);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const creatingCareerRef = useRef(false);
  const continueReqIdRef = useRef(0);
  const { isMobileUi, isSimulatedMobileFrame } = useMobileUi(settings.uiMode);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.mobileUi = isMobileUi ? 'true' : 'false';
    root.dataset.mobileFrame = isSimulatedMobileFrame ? 'true' : 'false';
  }, [isMobileUi, isSimulatedMobileFrame]);

  useEffect(() => {
    void cleanupLegacyPortraitCaches();
    void hydrateActiveRosterPatch().then((patch) => {
      if (patch) setRefreshTick((t) => t + 1);
    });
    const unsubscribeRosterPatch = subscribeRosterPatch(() => {
      setRefreshTick((t) => t + 1);
    });
    const unsubscribeTeamNames = subscribeCustomTeamNames(() => {
      setRefreshTick((t) => t + 1);
    });
    void hydrateCareersFromIndexedDb().then((count) => {
      if (count > 0) setRefreshTick((t) => t + 1);
    });
    const unsubscribeStorageErrors = subscribeStorageErrors((message) => {
      setGlobalError(message);
      setRefreshTick((t) => t + 1);
    });
    return () => {
      unsubscribeStorageErrors();
      unsubscribeRosterPatch();
      unsubscribeTeamNames();
    };
  }, []);

  useEffect(() => {
    const cleanUnlock = audioManager.installGlobalUnlock();
    const cleanClick = audioManager.installGlobalButtonClickListener();
    const cleanBgm = bgmManager.installAutoStart();
    return () => {
      cleanUnlock();
      cleanClick();
      cleanBgm();
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', settings.theme === 'dark' ? '#0f172a' : '#ffffff');
    }
  }, [settings.theme]);

  // Dynamic club color UI theme (#4): updates immediately on club selection & during gameplay
  useEffect(() => {
    const isCareerActiveScreen =
      screen === 'CAREER' || screen === 'CLUB_INTRO' || screen === 'GM_INAUGURATION';
    if (isCareerActiveScreen && activeCareer) {
      syncExpansionClubIdentity(activeCareer.expansion?.profile ?? null);
    }
    const root = document.documentElement;
    const teamId: TeamId =
      isCareerActiveScreen && activeCareer
        ? activeCareer.playerTeamId
        : screen === 'NEW_GAME'
        ? previewTeamId
        : activeCareer?.playerTeamId ?? '한화';
    const theme = TEAM_UI_THEMES[teamId] ?? TEAM_UI_THEMES['한화'];
    const isDark = settings.theme === 'dark';
    root.style.setProperty('--team-primary', isDark ? theme.primaryDark : theme.primaryLight);
    root.style.setProperty('--team-primary-dark', theme.primaryDark);
    root.style.setProperty('--team-primary-rgb', isDark ? theme.rgbDark : theme.rgbLight);
    root.style.setProperty('--team-primary-rgb-dark', theme.rgbDark);
    root.style.setProperty('--team-banner-from', theme.bannerFrom);
    root.style.setProperty('--team-banner-to', theme.bannerTo);
    root.style.setProperty('--team-on-primary', isDark ? theme.onPrimaryDark ?? theme.onPrimary : theme.onPrimary);
    root.dataset.clubTheme = teamId;
  }, [screen, activeCareer?.playerTeamId, activeCareer?.expansion?.profile, previewTeamId, settings.theme]);

  // 활성 화면/세이브에 맞춰 사용자 지정 구단 로고 오버라이드를 전역 TeamLogo에 즉시 동기화
  useEffect(() => {
    const isCareerActiveScreen =
      screen === 'CAREER' || screen === 'CLUB_INTRO' || screen === 'GM_INAUGURATION';
    const activePatch = getActiveRosterPatch();
    syncTeamNameAliases(isCareerActiveScreen ? activeCareer : null, extractPatchTeamNameMap(activePatch));
    if (isCareerActiveScreen && activeCareer) {
      setActiveCustomTeamLogos({
        ...(activePatch?.clubLogos ?? {}),
        ...(activeCareer.customTeamLogos ?? {}),
      });
      setActiveCustomTeamNames({
        ...extractPatchTeamNameMap(activePatch),
        ...(activeCareer.customTeamNames ?? {}),
      });
    } else {
      const store = loadPreGameEditorStore();
      setActiveCustomTeamLogos({
        ...(activePatch?.clubLogos ?? {}),
        ...(store.clubLogoOverrides ?? {}),
      });
      setActiveCustomTeamNames({
        ...extractPatchTeamNameMap(activePatch),
        ...(store.clubNameOverrides ?? {}),
      });
    }
  }, [screen, activeCareer?.customTeamLogos, activeCareer?.customTeamNames, refreshTick]);

  const continueOptions = useMemo(() => {
    void refreshTick;
    return listContinueOptions();
  }, [refreshTick]);

  const handleUpdateSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const handleConfirmNewGame = async (
    teamId: TeamId,
    gmName: string,
    difficulty: GameDifficulty = '어려움',
    editorEnabled = false
  ) => {
    if (creatingCareerRef.current) return;
    creatingCareerRef.current = true;
    try {
      archiveExistingCareersBeforeNewGame();
      const { createNewCareer } = await import('./data/newGameTemplate');
      const created = createNewCareer({ teamId, gmName, difficulty, editorEnabled });
      const savedOk = saveCareer(created);
      setActiveCareer(created);
      setCareerSessionKey((k) => k + 1);
      setScreen('CLUB_INTRO');
      setRefreshTick((t) => t + 1);
      if (!savedOk) {
        setGlobalError(
          getLastSaveError() || '새 커리어 저장에 실패했습니다. 브라우저 저장 공간을 확인해 주세요.'
        );
      } else {
        setGlobalError(null);
      }
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '새 게임 생성 중 오류가 발생했습니다.');
    } finally {
      creatingCareerRef.current = false;
    }
  };

  /** 취임 시네마틱 선택 결과를 새 커리어에 1회 반영 후 저장 → 단장실 이동 (선택 없음·이미 반영됨이면 그대로 이동) */
  const handleGmInaugurationComplete = async (
    answers: Partial<Record<GmInaugurationQuestionKey, string>>
  ) => {
    try {
      if (activeCareer && !activeCareer.gmInauguration && Object.keys(answers).length > 0) {
        const { applyGmInaugurationChoicesInPlace } = await import('./engine/gmInauguration');
        const next = structuredClone(activeCareer);
        if (applyGmInaugurationChoicesInPlace(next, answers)) {
          next.updatedAt = new Date().toISOString();
          const savedOk = saveCareer(next);
          setActiveCareer(next);
          if (!savedOk) {
            setGlobalError(getLastSaveError() || '취임식 선택 결과 저장에 실패했습니다. 브라우저 저장 공간을 확인해 주세요.');
          }
        }
      }
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '취임식 선택 결과 반영 중 오류가 발생했습니다.');
    } finally {
      setScreen('CAREER');
    }
  };

  const handleConfirmExpansionClub = async (
    profile: ExpansionClubProfile,
    approval: ExpansionApprovalEvaluation,
    options: { difficulty: GameDifficulty; editorEnabled: boolean }
  ) => {
    if (creatingCareerRef.current) return;
    creatingCareerRef.current = true;
    try {
      archiveExistingCareersBeforeNewGame();
      syncExpansionClubIdentity(profile);
      const { createExpansionCareer } = await import('./engine/expansionEngine');
      const created = createExpansionCareer(profile, approval, options);
      const savedOk = saveCareer(created);
      setActiveCareer(created);
      setCareerSessionKey((k) => k + 1);
      setScreen('CLUB_INTRO');
      setRefreshTick((t) => t + 1);
      if (!savedOk) {
        setGlobalError(
          getLastSaveError() || '제11구단 창단 커리어 저장에 실패했습니다. 브라우저 저장 공간을 확인해 주세요.'
        );
      } else {
        setGlobalError(null);
      }
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : '제11구단 창단 처리 중 오류가 발생했습니다.');
    } finally {
      creatingCareerRef.current = false;
    }
  };

  const handleOpenPreGameEditor = (returnTo: 'TITLE' | 'NEW_GAME') => {
    setPreGameEditorReturnTo(returnTo);
    setScreen('PREGAME_EDITOR');
  };

  const handleContinueCareer = async (careerId: string) => {
    const reqId = ++continueReqIdRef.current;
    setGlobalError(null);
    try {
      const { career: loaded, recoveredFromBackup, storageFailed } = await loadCareerWithRecovery(careerId);
      if (reqId !== continueReqIdRef.current) return;
      if (!loaded) {
        setGlobalError(
          storageFailed
            ? '브라우저 저장소를 열지 못했습니다. 세이브가 지워진 것은 아니니 슬롯을 삭제하지 말고, 게임 탭을 모두 닫았다가 다시 열어 주세요.'
            : '이 슬롯의 저장 데이터와 자동 백업을 이 브라우저에서 찾지 못했습니다. 슬롯을 지우지 말고 새로고침 후 다시 시도해 주세요. 계속 안 되면 저장된 커리어 목록의 다른 슬롯(수동·자동)이나 내보낸 JSON 파일로 이어서 할 수 있습니다.'
        );
        return;
      }
      if (recoveredFromBackup) {
        setGlobalError(
          `마지막 저장본이 손상되어 최근 자동 백업(${loaded.season}시즌 ${loaded.gamesPlayed}경기 시점)으로 복구했습니다.`
        );
      }
      setLastPlayedCareerId(loaded.careerId);
      if (!activeCareer || activeCareer.careerId !== loaded.careerId || screen !== 'CAREER') {
        setCareerSessionKey((k) => k + 1);
      }
      setActiveCareer(loaded);
      setScreen('CAREER');
      setRefreshTick((t) => t + 1);
    } catch (err) {
      if (reqId !== continueReqIdRef.current) return;
      setGlobalError(
        err instanceof Error
          ? `세이브를 불러오는 중 오류가 발생했습니다: ${err.message}`
          : '선택한 세이브 슬롯을 불러오는 중 오류가 발생했습니다.'
      );
    }
  };

  const handleDeleteCareer = (careerId: string) => {
    const slot = listContinueOptions().savedCareers.find((s) => s.careerId === careerId);
    const ok = window.confirm(
      `[${slot?.label ?? careerId}] 슬롯을 삭제할까요?\n자동 백업까지 함께 지워지며 되돌릴 수 없습니다.`
    );
    if (!ok) return;
    deleteSavedCareer(careerId);
    setRefreshTick((t) => t + 1);
  };

  const handleRenameCareer = (careerId: string, newLabel: string) => {
    const ok = renameSavedCareer(careerId, newLabel);
    if (ok) {
      if (activeCareer && activeCareer.careerId === careerId) {
        setActiveCareer({ ...activeCareer, label: newLabel.trim() });
      }
      setRefreshTick((t) => t + 1);
    }
  };

  const handleSaveAsNewSlot = (customLabel: string): boolean => {
    if (!activeCareer) return false;
    try {
      const cloned = saveCareerAsNewSlot(activeCareer, customLabel);
      setGlobalError(null);
      setActiveCareer(cloned);
      setRefreshTick((t) => t + 1);
      return true;
    } catch (err) {
      setGlobalError(
        err instanceof Error
          ? err.message
          : '새 슬롯 저장에 실패했습니다. 기존 세이브 데이터는 안전하게 보호되었습니다.'
      );
      return false;
    }
  };

  const handleImportJson = (raw: string) => {
    const imported = importCareerJson(raw);
    setActiveCareer(imported);
    setCareerSessionKey((k) => k + 1);
    setScreen('CAREER');
    setRefreshTick((t) => t + 1);
    setGlobalError(null);
  };

  const handleUpdateCareer = useCallback((next: CareerSave, backup?: CareerSave) => {
    const { ok, savedCareer } = saveAutoCareer(next, backup);
    if (!ok) {
      setGlobalError(
        getLastSaveError() ??
          '자동 저장 중 오류가 발생했습니다. 기존 세이브 데이터는 안전하게 보호되었습니다.'
      );
    } else {
      setGlobalError((prev) => (prev ? null : prev));
    }
    setActiveCareer(savedCareer);
    setRefreshTick((t) => t + 1);
  }, []);

  const appContent = (
    <>
      {globalError && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm p-3 rounded border border-red-500 bg-white dark:bg-slate-900 text-xs text-red-600 dark:text-red-400 shadow-lg flex items-start justify-between gap-2">
          <span className="leading-snug">{globalError}</span>
          <button
            type="button"
            onClick={() => setGlobalError(null)}
            aria-label="오류 알림 닫기"
            className="text-red-500 hover:text-red-700 dark:hover:text-red-300 font-extrabold leading-none shrink-0 cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      <AnimatePresence mode="wait">
        {screen === 'TITLE' && (
          <motion.div
            key="screen-title"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            <TitleScreen
              savedCareers={continueOptions.savedCareers}
              lastPlayedCareer={continueOptions.lastPlayedCareer}
              settings={settings}
              onStartNewGame={() => setScreen('NEW_GAME')}
              onStartExpansionClub={() => setScreen('EXPANSION_CREATE')}
              onOpenPreGameEditor={() => handleOpenPreGameEditor('TITLE')}
              onContinueCareer={handleContinueCareer}
              onDeleteCareer={handleDeleteCareer}
              onRenameCareer={handleRenameCareer}
              onImportJson={handleImportJson}
              onUpdateSettings={handleUpdateSettings}
            />
          </motion.div>
        )}

        {screen === 'NEW_GAME' && (
          <motion.div
            key="screen-new-game"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            <Suspense
              fallback={
                <div className="min-h-screen flex items-center justify-center text-xs font-semibold text-slate-500">
                  새 커리어 준비 중...
                </div>
              }
            >
              <NewGameWizard
                defaultEditorEnabled={settings.editorDefaultEnabled ?? false}
                uiMode={settings.uiMode}
                onCancel={() => setScreen('TITLE')}
                onOpenPreGameEditor={() => handleOpenPreGameEditor('NEW_GAME')}
                onConfirmStart={handleConfirmNewGame}
                onPreviewTeamColor={setPreviewTeamId}
              />
            </Suspense>
          </motion.div>
        )}

        {screen === 'EXPANSION_CREATE' && (
          <motion.div
            key="screen-expansion-create"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            <Suspense
              fallback={
                <div className="min-h-screen flex items-center justify-center text-xs font-semibold text-slate-500">
                  제11구단 창단 마법사 불러오는 중...
                </div>
              }
            >
              <ExpansionCreationWizard
                defaultEditorEnabled={settings.editorDefaultEnabled ?? false}
                onCancel={() => setScreen('TITLE')}
                onConfirmExpansion={handleConfirmExpansionClub}
              />
            </Suspense>
          </motion.div>
        )}

        {screen === 'PREGAME_EDITOR' && (
          <motion.div
            key="screen-pregame-editor"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="min-h-screen bg-slate-100/80 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          >
            <div className="h-1 w-full team-banner-grad" />
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4">
              <Suspense
                fallback={
                  <div className="gm-card p-8 text-center text-xs font-semibold text-slate-500">
                    에디터 불러오는 중...
                  </div>
                }
              >
                <GameEditorView
                  mode="PREGAME"
                  onClose={() => {
                    setScreen(preGameEditorReturnTo);
                    setRefreshTick((t) => t + 1);
                  }}
                />
              </Suspense>
            </div>
          </motion.div>
        )}

        {screen === 'CLUB_INTRO' && activeCareer && (
          <motion.div
            key={`screen-club-intro-${getBaseCareerId(activeCareer.careerId)}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <Suspense
              fallback={
                <div className="min-h-screen flex items-center justify-center bg-slate-950 text-xs font-semibold text-slate-300">
                  구단 단장실 입장 준비 중...
                </div>
              }
            >
              <GmAppointmentCinematic
                career={activeCareer}
                onComplete={(answers) => {
                  void handleGmInaugurationComplete(answers);
                }}
              />
            </Suspense>
          </motion.div>
        )}

        {screen === 'CAREER' && activeCareer && (
          <motion.div
            key={`screen-career-${careerSessionKey}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <Suspense
              fallback={
                <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  단장실 대시보드 불러오는 중...
                </div>
              }
            >
              <Dashboard
                career={activeCareer}
                savedCareers={continueOptions.savedCareers}
                settings={settings}
                onUpdateCareer={handleUpdateCareer}
                onUpdateSettings={handleUpdateSettings}
                onImportJson={handleImportJson}
                onSaveAsNewSlot={handleSaveAsNewSlot}
                onSwitchCareer={handleContinueCareer}
                onRenameCareer={handleRenameCareer}
                onDeleteCareer={handleDeleteCareer}
                onRefreshSavedCareers={() => setRefreshTick((t) => t + 1)}
                onExitToTitle={() => {
                  setScreen('TITLE');
                  setRefreshTick((t) => t + 1);
                }}
              />
            </Suspense>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );

  if (isSimulatedMobileFrame) {
    return (
      <div className="min-h-screen w-full bg-slate-950 flex flex-col items-center justify-start py-2 px-3 select-none">
        <div className="w-full max-w-[430px] flex items-center justify-between gap-2 pb-2 text-xs text-slate-300">
          <div className="flex items-center gap-1.5 font-bold">
            <Smartphone className="w-3.5 h-3.5 text-orange-400" />
            <span>KPB GM 2027 · 모바일 UI 모드</span>
          </div>
          <button
            type="button"
            onClick={() => handleUpdateSettings({ ...settings, uiMode: 'auto' })}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 text-[11px] font-bold transition-colors cursor-pointer"
          >
            <Monitor className="w-3 h-3 text-sky-400" />
            <span>PC(온라인) 화면으로 복귀</span>
          </button>
        </div>
        <div className="kbo-mobile-frame-viewport relative w-full max-w-[430px] h-[calc(100dvh-3.25rem)] rounded-[28px] border-[3px] border-slate-700/90 shadow-[0_24px_80px_rgba(0,0,0,0.75)] overflow-hidden bg-slate-950 select-text">
          <div className="h-full w-full overflow-y-auto overflow-x-hidden">
            {appContent}
          </div>
        </div>
      </div>
    );
  }

  return appContent;
}
