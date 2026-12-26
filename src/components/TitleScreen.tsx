import React, { useEffect, useRef, useState } from 'react';
import { extractPatchTeamNameMap } from '../engine/rosterPatchEngine';
import { getActiveRosterPatch } from '../storage/rosterPatchStorage';
import { getDefaultTeamName } from '../utils/customTeamNameRegistry';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  Download,
  Edit3,
  FolderOpen,
  Moon,
  Play,
  Plus,
  Settings,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { audioManager, AudioSettings } from '../audio/audioManager';
import { KBO_TEAMS, TEAM_IDS } from '../data/kboTeams';
import { CareerSummaryItem, formatStorageBytes } from '../storage/careerStorage';
import { countPreGameEditorChanges, loadPreGameEditorStore } from '../storage/editorStorage';
import {
  exportCareerByIdClipboardAsync,
  exportCareerByIdDownloadAsync,
} from '../utils/saveExport';
import { AppSettings, GamePhase, TeamId, UiLayoutMode } from '../types/kbo';
import { useMobileUi } from '../hooks/useMobileUi';
import { TeamLogo } from './TeamLogo';
import { KboOfficialLogo } from './KboOfficialLogo';
import { KoreanSeriesTrophyLogo } from './KoreanSeriesTrophyLogo';
import { VIRTUAL_LEAGUE_NOTICE } from '../data/virtualLeagueNotice';
import { SoundSettingsPanel } from './SoundSettingsPanel';
import { BgmMiniControls } from './BgmMiniControls';
import { RosterPatchPanel } from './RosterPatchPanel';
import { FairySupportFeaturedBanner, FairySupportHeaderButton, FairySupportModal } from './FairySupportSection';
import stadiumHeroImg from '../assets/images/title_kbo_stadium_hero_1795524143792.jpg';

interface TitleScreenProps {
  savedCareers: CareerSummaryItem[];
  lastPlayedCareer: CareerSummaryItem | null;
  settings: AppSettings;
  onStartNewGame: () => void;
  onStartExpansionClub?: () => void;
  onOpenPreGameEditor?: () => void;
  onContinueCareer: (careerId: string) => void;
  onDeleteCareer: (careerId: string) => void;
  onRenameCareer: (careerId: string, newLabel: string) => void;
  onImportJson: (jsonText: string) => void;
  onUpdateSettings: (next: AppSettings) => void;
}

function formatPhaseLabel(phase: GamePhase): string {
  switch (phase) {
    case 'INTRO':
      return '취임 준비';
    case 'STAFF':
      return '코칭스태프 구성';
    case 'ROSTER_ANALYSIS':
      return '전력 분석';
    case 'REINFORCEMENT':
      return '전력 보강';
    case 'SPECIAL_DRAFT':
      return '특별 드래프트';
    case 'OPENING_ROSTER':
      return '개막 엔트리 확정';
    case 'EXPANSION_SETUP':
      return '창단 개막 준비 중';
    case 'REGULAR_SEASON':
      return '정규시즌 진행 중';
    case 'POSTSEASON':
      return '포스트시즌';
    case 'OFFSEASON':
      return '오프시즌 스토브리그';
  }
}

/** 세이브에 저장된 구단명 (프리게임 에디터로 바꾼 이름은 새 게임용이므로 기존 세이브에 표시하지 않음) */
function slotClubName(slot: CareerSummaryItem): string {
  return (
    slot.customClubName ||
    extractPatchTeamNameMap(getActiveRosterPatch())[slot.playerTeamId]?.name ||
    getDefaultTeamName(slot.playerTeamId)?.name ||
    slot.playerTeamId
  );
}

/** 세이브 이름이 그 세이브의 구단명을 이미 담고 있으면 화면 글자 치환에서 제외 */
function slotLabelProps(slot: CareerSummaryItem): { 'data-brand-raw'?: 'true' } {
  return slot.label.includes(slotClubName(slot)) ? { 'data-brand-raw': 'true' } : {};
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  savedCareers,
  lastPlayedCareer,
  settings,
  onStartNewGame,
  onStartExpansionClub,
  onOpenPreGameEditor,
  onContinueCareer,
  onDeleteCareer,
  onRenameCareer,
  onImportJson,
  onUpdateSettings,
}) => {
  const [activeModal, setActiveModal] = useState<'slots' | 'import' | 'export' | 'settings' | 'support' | null>(null);
  const [importText, setImportText] = useState('');
  // 세이브 전문은 수십만 자라 입력칸에 그리면 브라우저가 멈추므로 화면에는 이름·크기만 표시
  const [importFile, setImportFile] = useState<{ name: string; size: number; content: string } | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [exportBusyId, setExportBusyId] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [editingCareerId, setEditingCareerId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [heroImgError, setHeroImgError] = useState(false);
  const [hoveredTeamId, setHoveredTeamId] = useState<TeamId | null>(null);
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() => audioManager.getSettings());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return audioManager.subscribe((next) => setAudioSettings(next));
  }, []);

  const isDark = settings.theme === 'dark';
  const { isMobileUi } = useMobileUi(settings.uiMode);
  const currentUiMode: UiLayoutMode = settings.uiMode ?? 'auto';
  const latestTeam = lastPlayedCareer ? KBO_TEAMS[lastPlayedCareer.playerTeamId] : null;
  const spotlightTeam = hoveredTeamId ? KBO_TEAMS[hoveredTeamId] : latestTeam;
  const ambientColor = spotlightTeam?.primaryColor ?? '#ea580c';
  const preGameChangeCount = countPreGameEditorChanges(loadPreGameEditorStore());

  const handleImportSubmit = () => {
    const content = importFile?.content ?? importText;
    setImportError(null);
    if (!content.trim()) {
      setImportError('세이브 JSON 내용을 입력하거나 파일을 선택해주세요.');
      return;
    }
    setImportBusy(true);
    // '불러오는 중' 표시를 먼저 그린 뒤 처리
    window.setTimeout(() => {
      try {
        onImportJson(content);
        setImportText('');
        setImportFile(null);
        setActiveModal(null);
      } catch (err) {
        setImportError(err instanceof Error ? err.message : '세이브 불러오기에 실패했습니다.');
      } finally {
        setImportBusy(false);
      }
    }, 30);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      setImportFile({ name: file.name, size: file.size, content });
      setImportText('');
      setImportError(null);
    };
    reader.onerror = () => {
      setImportError('세이브 파일을 읽는 중 오류가 발생했습니다. 파일 상태를 확인해 주세요.');
    };
    reader.readAsText(file, 'utf-8');
  };

  const commitRename = (careerId: string) => {
    if (editingName.trim()) {
      onRenameCareer(careerId, editingName.trim());
    }
    setEditingCareerId(null);
  };

  const handleExportDownload = async (careerId: string) => {
    setExportBusyId(careerId);
    setExportNotice(null);
    try {
      const result = await exportCareerByIdDownloadAsync(careerId);
      setExportNotice({
        type: 'ok',
        text: `${result.filename} (${result.formattedSize}) 파일을 내보냈습니다.`,
      });
    } catch (err) {
      setExportNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '세이브 파일 내보내기에 실패했습니다.',
      });
    } finally {
      setExportBusyId(null);
    }
  };

  const handleExportCopy = async (careerId: string) => {
    setExportBusyId(careerId);
    setExportNotice(null);
    try {
      const result = await exportCareerByIdClipboardAsync(careerId);
      setExportNotice({
        type: 'ok',
        text: `[${result.career.label}] 세이브 JSON (${result.formattedSize})을 클립보드에 복사했습니다.`,
      });
    } catch (err) {
      setExportNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '세이브 JSON 복사에 실패했습니다.',
      });
    } finally {
      setExportBusyId(null);
    }
  };

  const latestWinPct =
    lastPlayedCareer && lastPlayedCareer.wins + lastPlayedCareer.losses > 0
      ? (lastPlayedCareer.wins / (lastPlayedCareer.wins + lastPlayedCareer.losses)).toFixed(3)
      : '0.000';

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden flex flex-col justify-between bg-[#050811] text-slate-900 dark:text-slate-100">
      {/* =====================================================================
          BACKGROUND STAGE: 살아 숨 쉬는 야간 KBO 야구장 + 볼류메트릭 조명 + 필름 그레인
          ===================================================================== */}
      <div className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden">
        {!heroImgError ? (
          <img
            src={stadiumHeroImg}
            alt="KPB 야간 프로야구 구장 전경"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgError(true)}
            className="w-full h-full object-cover object-center title-stadium-drift"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#061024] via-[#0F1E3A] to-[#0B2E1E]" />
        )}

        {/* 구단 컬러 반응형 볼류메트릭 스타디움 스포트라이트 빔 */}
        <div
          className="title-floodlight-left absolute -top-[18%] left-[4%] w-[44vw] max-w-[560px] h-[110vh] origin-top blur-3xl transition-colors duration-700"
          style={{
            background: `linear-gradient(180deg, ${ambientColor}55 0%, ${ambientColor}18 48%, transparent 100%)`,
            clipPath: 'polygon(38% 0%, 62% 0%, 100% 100%, 0% 100%)',
          }}
        />
        <div
          className="title-floodlight-right absolute -top-[18%] right-[4%] w-[44vw] max-w-[560px] h-[110vh] origin-top blur-3xl transition-colors duration-700"
          style={{
            background: isDark
              ? 'linear-gradient(180deg, rgba(251,191,36,0.28) 0%, rgba(56,189,248,0.12) 48%, transparent 100%)'
              : 'linear-gradient(180deg, rgba(251,191,36,0.22) 0%, rgba(14,165,233,0.10) 48%, transparent 100%)',
            clipPath: 'polygon(38% 0%, 62% 0%, 100% 100%, 0% 100%)',
          }}
        />

        {/* 중앙 상단 은은한 아레나 헤일로 */}
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-[720px] h-[360px] rounded-full blur-3xl opacity-35 transition-colors duration-700"
          style={{
            background: `radial-gradient(circle, ${ambientColor}80 0%, transparent 72%)`,
          }}
        />

        {isDark ? (
          <>
            <div className="absolute inset-0 bg-gradient-to-b from-[#040711]/86 via-[#050915]/68 to-[#03060d]/96" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_56%_72%_at_50%_48%,rgba(3,7,18,0.62)_0%,rgba(3,7,18,0.22)_66%,rgba(2,5,12,0.82)_100%)]" />
          </>
        ) : (
          <>
            <div className="absolute inset-0 bg-gradient-to-b from-white/90 via-slate-50/76 to-white/95" />
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_58%_74%_at_50%_48%,rgba(255,255,255,0.88)_0%,rgba(255,255,255,0.42)_68%,rgba(15,23,42,0.20)_100%)]" />
          </>
        )}

        {/* 초미세 시네마 필름 그레인 */}
        <div className="absolute inset-0 ks-cine-film-grain opacity-70" />
      </div>

      {/* =====================================================================
          TOP BAR: 통합 글래스 커맨드 필이 적용된 미니멀 플로팅 헤더
          ===================================================================== */}
      <header className="relative z-20 w-full mobile-safe-top">
        <div
          className={
            isMobileUi
              ? 'px-4 pt-3 pb-1 flex items-center justify-between gap-2'
              : 'max-w-6xl mx-auto px-6 sm:px-8 pt-4 pb-2 flex items-center justify-between gap-4'
          }
        >
          {/* 좌측 워드마크 */}
          <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-white/75 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/12 backdrop-blur-xl shadow-sm">
            <KboOfficialLogo variant="emblem" className="w-6 h-6" />
            <div className="flex items-baseline gap-1.5 pr-1">
              <span className="font-black text-xs sm:text-[13px] tracking-tight text-slate-950 dark:text-white">
                KPB GM
              </span>
              <span className="font-mono-stats text-[11px] font-extrabold text-orange-600 dark:text-amber-400">
                2027
              </span>
            </div>
          </div>

          {/* 우측: 개발자 후원 버튼 + 통합 글래스 커맨드 필 */}
          <div className="inline-flex items-center gap-2">
          <FairySupportHeaderButton isMobileUi={isMobileUi} onOpenModal={() => setActiveModal('support')} />
          <div className="inline-flex items-center p-1 rounded-full bg-white/80 dark:bg-slate-950/65 border border-slate-200/85 dark:border-white/12 backdrop-blur-xl shadow-lg">
            {onOpenPreGameEditor && (
              <button
                type="button"
                onClick={onOpenPreGameEditor}
                className={`inline-flex items-center gap-1.5 rounded-full text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap ${
                  isMobileUi ? 'p-2' : 'px-3 py-1.5'
                }`}
                title="새 게임에 반영되는 프리게임 선수·구단 에디터"
              >
                <Sliders className="w-3.5 h-3.5 text-orange-500" />
                {!isMobileUi && <span className="hidden sm:inline">에디터</span>}
                {preGameChangeCount > 0 && (
                  <span className="px-1.5 py-px rounded-full bg-orange-600 text-white text-[10px] font-mono-stats font-black">
                    {preGameChangeCount}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveModal('settings')}
              title="환경 설정"
              className={`inline-flex items-center gap-1.5 rounded-full text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap ${
                isMobileUi ? 'p-2' : 'px-3 py-1.5'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              {!isMobileUi && <span className="hidden sm:inline">설정</span>}
            </button>
            <div className="w-px h-4 bg-slate-300/70 dark:bg-white/15 mx-0.5" />
            <BgmMiniControls variant="pill" compact={isMobileUi} />
            <button
              type="button"
              data-no-click-sound="true"
              onClick={() => {
                const next = audioManager.toggleMasterMute();
                if (next.masterEnabled) {
                  audioManager.unlockAudio();
                  audioManager.play('button_click', { force: true });
                }
              }}
              aria-label={audioSettings.masterEnabled ? '사운드 음소거' : '사운드 켜기'}
              title={audioSettings.masterEnabled ? '사운드 ON (클릭 시 음소거)' : '사운드 음소거 (클릭 시 켜기)'}
              className="p-2 rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              {audioSettings.masterEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-orange-500" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-slate-400" />
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  ...settings,
                  theme: isDark ? 'light' : 'dark',
                })
              }
              aria-label="테마 전환"
              title={isDark ? '라이트 모드로 전환' : '다크 모드로 전환'}
              className="p-2 rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-900/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-slate-700" />}
            </button>
          </div>
          </div>
        </div>
      </header>

      {/* =====================================================================
          CENTERPIECE: 좌측 세로(1열) 메인 메뉴 콘솔 + 우측 2027 한국시리즈 사이드 쇼케이스
          ===================================================================== */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-5 sm:py-8">
        {/* 1. 플래그십 브랜드 락업: 중앙 리그 엠블럼 + 크롬 워드마크 */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          className={`w-full text-center flex flex-col items-center ${isMobileUi ? 'mb-5' : 'mb-7 sm:mb-9'}`}
        >
          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute -inset-5 rounded-full blur-2xl opacity-60 transition-colors duration-700"
              style={{ background: `radial-gradient(circle, rgba(255,255,255,0.55) 0%, ${ambientColor}66 45%, transparent 72%)` }}
            />
            <div className={`relative rounded-full bg-white/95 shadow-[0_0_40px_rgba(255,255,255,0.35)] flex items-center justify-center p-2.5 ${isMobileUi ? 'w-14 h-14' : 'w-16 h-16 sm:w-20 sm:h-20'}`}>
              <KboOfficialLogo variant="emblem" className="w-full h-full" />
            </div>
          </div>
          <h1
            className={`mt-3 px-[0.16em] py-[0.08em] font-black italic uppercase tracking-[-0.01em] leading-none ${
              isDark
                ? 'title-chrome-wordmark drop-shadow-[0_8px_30px_rgba(0,0,0,0.8)]'
                : 'text-slate-950 drop-shadow-[0_2px_10px_rgba(255,255,255,0.85)]'
            } ${isMobileUi ? 'text-[2.6rem]' : 'text-[3.4rem] sm:text-[4.6rem]'}`}
          >
            KPB GM 2027
          </h1>
          <div className="mt-2 flex items-center gap-3">
            <span className="h-px w-8 sm:w-14 bg-gradient-to-r from-transparent to-slate-500 dark:to-white/60" />
            <span className={`font-bold tracking-[0.28em] text-slate-700 dark:text-white/90 ${isMobileUi ? 'text-[10px]' : 'text-[11px] sm:text-[14px]'}`}>
              KOREA PRO BASEBALL LEAGUE
            </span>
            <span className="h-px w-8 sm:w-14 bg-gradient-to-l from-transparent to-slate-500 dark:to-white/60" />
          </div>
          <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold tracking-wide text-slate-600 dark:text-slate-300/80">
            {isMobileUi && <Smartphone className="w-3 h-3" />}
            가상 프로야구 리그 단장 시뮬레이터 · 가상 선수 DB
          </p>
        </motion.div>
        <div
          className={
            isMobileUi
              ? 'w-full max-w-md mx-auto flex flex-col items-stretch space-y-4'
              : 'w-full max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center'
          }
        >
          {/* 좌측 메인 영역: 브랜드 락업 + 세로 1열 메뉴 콘솔 + 10구단 엠블럼 독 */}
          <div className={isMobileUi ? 'flex flex-col space-y-4' : 'lg:col-span-7 flex flex-col space-y-5'}>
            {/* 2. 세로 1열 이그제큐티브 글래스 메뉴 콘솔 (위 → 아래 순차 배치) */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="relative rounded-[26px] border border-slate-200/90 dark:border-white/14 bg-white/84 dark:bg-[#090f1e]/82 backdrop-blur-2xl shadow-[0_28px_80px_rgba(0,0,0,0.22)] dark:shadow-[0_32px_90px_rgba(0,0,0,0.78)] overflow-hidden"
              style={{
                boxShadow: isDark
                  ? `inset 0 1px 0 rgba(255,255,255,0.14), 0 32px 90px rgba(0,0,0,0.78), 0 0 60px -24px ${ambientColor}55`
                  : `inset 0 1px 0 rgba(255,255,255,0.9), 0 24px 70px rgba(15,23,42,0.14)`,
              }}
            >
              {/* 콘솔 상단 구단 반응형 발광 헤어라인 */}
              <div
                className="h-[2.5px] w-full transition-all duration-700"
                style={{
                  background: `linear-gradient(90deg, transparent 5%, ${ambientColor} 50%, transparent 95%)`,
                }}
              />

              <div className="p-3.5 sm:p-4 flex flex-col gap-2.5">
                {/* (1) 최근 커리어 이어하기 (저장된 커리어가 있을 때만 최상단 표시) */}
                {lastPlayedCareer && latestTeam && (
                  <button
                    type="button"
                    onClick={() => onContinueCareer(lastPlayedCareer.careerId)}
                    className="title-btn-sheen group relative w-full overflow-hidden rounded-2xl border border-slate-200/90 dark:border-white/15 bg-gradient-to-br from-slate-50/95 via-white to-slate-100/90 dark:from-slate-900/95 dark:via-[#0d162b] dark:to-slate-950/95 px-4 py-3.5 text-left shadow-md hover:shadow-xl transition-all cursor-pointer"
                  >
                    <div
                      aria-hidden="true"
                      className="absolute -right-8 -top-8 w-36 h-36 rounded-full blur-2xl opacity-25 group-hover:opacity-40 transition-opacity"
                      style={{ backgroundColor: latestTeam.primaryColor }}
                    />
                    <div className="relative z-10 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-12 h-12 rounded-xl bg-white dark:bg-slate-900/90 border-2 flex items-center justify-center shrink-0 shadow-sm"
                          style={{ borderColor: `${latestTeam.primaryColor}66` }}
                        >
                          <TeamLogo teamId={lastPlayedCareer.playerTeamId} size="sm" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-orange-500/12 dark:bg-amber-400/15 text-[9px] font-black uppercase tracking-wider text-orange-600 dark:text-amber-300">
                              <Sparkles className="w-2.5 h-2.5" />
                              CONTINUE
                            </span>
                            <span className="text-[10px] font-mono-stats font-semibold text-slate-500 dark:text-slate-400 truncate">
                              {lastPlayedCareer.season} · {formatPhaseLabel(lastPlayedCareer.phase)}
                            </span>
                          </div>
                          <div className="text-[15px] font-black text-slate-950 dark:text-white truncate mt-0.5" {...slotLabelProps(lastPlayedCareer)}>
                            {lastPlayedCareer.label}
                          </div>
                          <div className="text-[11px] font-mono-stats text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {lastPlayedCareer.rank ? `${lastPlayedCareer.rank}위 · ` : ''}
                            {lastPlayedCareer.wins}승 {lastPlayedCareer.losses}패
                            {lastPlayedCareer.draws > 0 ? ` ${lastPlayedCareer.draws}무` : ''} ({latestWinPct}) ·{' '}
                            {lastPlayedCareer.gamesPlayed}/{lastPlayedCareer.totalRegularGames}G
                          </div>
                        </div>
                      </div>
                      <span className="w-10 h-10 rounded-xl bg-slate-950 dark:bg-white text-white dark:text-slate-950 flex items-center justify-center shrink-0 shadow-md group-hover:scale-105 transition-transform">
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      </span>
                    </div>
                  </button>
                )}

                {/* (2) 일반 단장 모드 */}
                <button
                  type="button"
                  onClick={onStartNewGame}
                  className="title-btn-sheen group relative w-full min-h-[60px] overflow-hidden px-4 py-3.5 rounded-2xl bg-gradient-to-r from-[#ea580c] via-[#f97316] to-[#dc2626] hover:brightness-105 active:scale-[0.99] text-white shadow-[0_14px_34px_-8px_rgba(234,88,12,0.58)] border border-white/20 flex items-center justify-between gap-3 transition-all cursor-pointer"
                >
                  <span className="relative z-10 flex items-center gap-3.5 text-left min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-black/18 border border-white/25 flex items-center justify-center shrink-0 shadow-inner">
                      <Plus className="w-5 h-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[15px] font-black tracking-tight leading-tight">
                        일반 단장 모드
                      </span>
                      <span className="block text-[11px] text-white/85 font-medium mt-0.5 truncate">
                        기존 KPB 10개 구단 선택 · 2027시즌 새 커리어
                      </span>
                    </span>
                  </span>
                  <span className="relative z-10 w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </button>

                {/* (3) 나만의 구단 창단 */}
                {onStartExpansionClub && (
                  <button
                    type="button"
                    onClick={onStartExpansionClub}
                    className="title-btn-sheen group relative w-full min-h-[60px] overflow-hidden px-4 py-3.5 rounded-2xl bg-gradient-to-r from-slate-900 via-[#0f2547] to-[#0c4a6e] dark:from-[#0e1b33] dark:via-[#122b52] dark:to-[#0d3b5c] hover:brightness-110 active:scale-[0.99] text-white border border-sky-400/25 shadow-[0_12px_30px_-10px_rgba(14,165,233,0.42)] flex items-center justify-between gap-3 transition-all cursor-pointer"
                  >
                    <span className="relative z-10 flex items-center gap-3.5 text-left min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-sky-400/18 border border-sky-300/30 text-sky-300 flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-5 h-5" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[15px] font-black tracking-tight leading-tight">
                          나만의 구단 창단
                        </span>
                        <span className="block text-[11px] text-sky-100/80 font-medium mt-0.5 truncate">
                          제11구단 직접 창단 · 팀 컬러 · 홈구장 · 창단 지명
                        </span>
                      </span>
                    </span>
                    <span className="relative z-10 w-8 h-8 rounded-full bg-sky-400/15 text-sky-200 flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
                      <ArrowRight className="w-4 h-4" />
                    </span>
                  </button>
                )}

                {/* 구분 헤어라인 */}
                <div className="h-px w-full bg-gradient-to-r from-transparent via-slate-300/70 dark:via-white/12 to-transparent my-0.5" />

                {/* (4) 저장된 커리어 목록 */}
                <button
                  type="button"
                  onClick={() => {
                    setExportNotice(null);
                    setActiveModal('slots');
                  }}
                  className="group w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-slate-100/75 dark:bg-white/[0.045] hover:bg-slate-200/75 dark:hover:bg-white/[0.09] text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-left min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-orange-500/12 text-orange-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <FolderOpen className="w-4 h-4" />
                    </span>
                    <span className="text-[13px] font-bold truncate">저장된 커리어 목록</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono-stats font-bold text-slate-500 dark:text-slate-400 shrink-0">
                    <span className="px-2 py-0.5 rounded-full bg-white/80 dark:bg-white/10 text-[11px]">
                      {savedCareers.length}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </button>

                {/* (5) JSON 세이브 파일 불러오기 */}
                <button
                  type="button"
                  onClick={() => {
                    setImportError(null);
                    setActiveModal('import');
                  }}
                  className="group w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-transparent hover:bg-slate-900/5 dark:hover:bg-white/[0.06] text-slate-600 dark:text-slate-300 border border-transparent hover:border-slate-200/80 dark:hover:border-white/10 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-left min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-slate-500/10 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                      <Download className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-xs font-semibold truncate">JSON 세이브 파일 불러오기</span>
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
                </button>

                {/* (6) JSON 세이브 파일 내보내기 */}
                <button
                  type="button"
                  onClick={() => {
                    setExportNotice(null);
                    setActiveModal('export');
                  }}
                  className="group w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-transparent hover:bg-slate-900/5 dark:hover:bg-white/[0.06] text-slate-600 dark:text-slate-300 border border-transparent hover:border-slate-200/80 dark:hover:border-white/10 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-left min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-xs font-semibold truncate">JSON 세이브 파일 내보내기</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono-stats font-bold text-slate-400 shrink-0">
                    {savedCareers.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px]">
                        {savedCareers.length}개
                      </span>
                    )}
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </button>
              </div>
            </motion.div>

            {/* 개발자 후원(Fairy): 메인 메뉴 바로 아래에 크게 표시 */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            >
              <FairySupportFeaturedBanner isMobileUi={isMobileUi} onOpenModal={() => setActiveModal('support')} />
            </motion.div>

            {/* 3. 인터랙티브 10개 구단 엠블럼 독 (호버 시 구장 스포트라이트 컬러 실시간 반응) */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-2"
            >
              <div className="flex items-center justify-between px-1 text-[10px] font-bold tracking-wider">
                <span className="uppercase text-slate-500 dark:text-slate-400">
                  {hoveredTeamId
                    ? `${KBO_TEAMS[hoveredTeamId].name} · ${KBO_TEAMS[hoveredTeamId].stadium}`
                    : '2027 KPB LEAGUE · 10 CLUBS'}
                </span>
                <span className="font-mono-stats text-slate-400 dark:text-slate-500">
                  10 CLUBS · VIRTUAL DB
                </span>
              </div>
              <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                {TEAM_IDS.map((tid) => {
                  const club = KBO_TEAMS[tid];
                  const isHovered = hoveredTeamId === tid;
                  return (
                    <button
                      key={tid}
                      type="button"
                      onMouseEnter={() => setHoveredTeamId(tid)}
                      onMouseLeave={() => setHoveredTeamId(null)}
                      onFocus={() => setHoveredTeamId(tid)}
                      onBlur={() => setHoveredTeamId(null)}
                      onClick={onStartNewGame}
                      title={`${club.name} (${club.stadium})`}
                      className={`h-9.5 rounded-xl bg-white/85 dark:bg-slate-950/65 border flex items-center justify-center backdrop-blur-md transition-all cursor-pointer ${
                        isHovered
                          ? '-translate-y-1 shadow-lg scale-105'
                          : 'border-slate-200/75 dark:border-white/10 hover:-translate-y-0.5'
                      }`}
                      style={
                        isHovered
                          ? {
                              borderColor: club.primaryColor,
                              boxShadow: `0 6px 18px -4px ${club.primaryColor}88`,
                            }
                          : undefined
                      }
                    >
                      <TeamLogo teamId={tid} size="xs" />
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </div>

          {/* 우측 사이드 패널: 2027 KOREAN SERIES 공식 우승 트로피 쇼케이스 카드 */}
          <motion.aside
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.46, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className={isMobileUi ? 'w-full' : 'lg:col-span-5'}
          >
            <div
              className="relative rounded-[26px] border border-slate-200/90 dark:border-white/14 bg-white/84 dark:bg-[#090f1e]/80 backdrop-blur-2xl overflow-hidden"
              style={{
                boxShadow: isDark
                  ? 'inset 0 1px 0 rgba(255,255,255,0.14), 0 32px 90px rgba(0,0,0,0.75)'
                  : 'inset 0 1px 0 rgba(255,255,255,0.9), 0 24px 70px rgba(15,23,42,0.14)',
              }}
            >
              {/* 상단 골드·오렌지·스카이 메탈릭 액센트 라인 */}
              <div className="h-[2.5px] w-full bg-gradient-to-r from-amber-400 via-orange-500 to-sky-500" />

              {/* 내부 은은한 골드 스포트라이트 */}
              <div
                aria-hidden="true"
                className="absolute -top-16 right-0 w-52 h-52 rounded-full blur-3xl opacity-20 pointer-events-none"
                style={{ background: 'radial-gradient(circle, #f59e0b 0%, transparent 72%)' }}
              />

              <div className="relative z-10 p-5 sm:p-6 space-y-5">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-white/10">
                  <span className="text-[11px] font-black uppercase tracking-[0.2em] text-orange-600 dark:text-amber-300">
                    2027 CHAMPIONSHIP SERIES
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.08] text-[10px] font-mono-stats font-bold text-slate-600 dark:text-slate-300">
                    144G · 5강 PS
                  </span>
                </div>

                <div className="flex items-center gap-4">
                  <div className="shrink-0">
                    <KoreanSeriesTrophyLogo size="md" season={2027} showCaption={false} />
                  </div>
                  <div className="space-y-1.5 min-w-0">
                    <h2 className="text-base sm:text-lg font-black tracking-tight text-slate-950 dark:text-white leading-snug">
                      챔피언십 시리즈 우승 트로피 도전
                    </h2>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300/90">
                      리그 우승 트로피를 들어 올리기 위한 1·2군 로스터, FA 협상, 신인 드래프트, 재정 운영이 시작됩니다.
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-slate-200/80 dark:divide-white/10 text-xs border-t border-slate-200/80 dark:border-white/10 pt-1">
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">정규시즌 · 포스트시즌</span>
                    <span className="font-bold text-slate-900 dark:text-white font-mono-stats">
                      144경기 · 5강 토너먼트
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">규정 · 샐러리캡</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      경쟁균형세 · 아시아쿼터 · FA 보상
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">오프시즌 · 스카우팅</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      11R 드래프트 · 스프링캠프 · 8단계 결산
                    </span>
                  </div>
                </div>
                <p className="text-[10.5px] leading-relaxed text-slate-500 dark:text-slate-400 border-t border-slate-200/80 dark:border-white/10 pt-3">
                  {VIRTUAL_LEAGUE_NOTICE}
                </p>
              </div>
            </div>
          </motion.aside>
        </div>
      </main>

      {/* =====================================================================
          MINIMAL FOOTER + FAIRY DEVELOPER SUPPORT MENU
          ===================================================================== */}
      <footer className="relative z-10 w-full">
        <div
          className={
            isMobileUi
              ? 'px-4 pt-1 pb-2.5 space-y-2.5 mobile-safe-bottom'
              : 'max-w-5xl mx-auto px-4 sm:px-6 pt-1 pb-4 space-y-3'
          }
        >
          <div
            className={
              isMobileUi
                ? 'flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400/80 px-0.5'
                : 'flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400/80 px-1'
            }
          >
            <span>
              KPB GM 2027 · Virtual Front Office Simulation ·{' '}
              <button
                type="button"
                onClick={() => setActiveModal('support')}
                className="font-bold text-violet-600 dark:text-violet-300 hover:underline cursor-pointer"
              >
                ♥ 개발자 후원
              </button>
            </span>
            <span className="font-mono-stats">로컬 자동 저장 · JSON 백업 지원</span>
          </div>
        </div>
      </footer>

      {/* ================= MODAL: 개발자 후원 (Fairy) ================= */}
      <FairySupportModal
        open={activeModal === 'support'}
        onClose={() => setActiveModal(null)}
      />

      {/* ================= MODAL: 저장된 게임 슬롯 목록 ================= */}
      {activeModal === 'slots' && (
        <div className="ui-popup fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                <FolderOpen className="w-4 h-4 text-orange-500" />
                <span>저장된 커리어 슬롯 ({savedCareers.length})</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setImportError(null);
                  setActiveModal(null);
                }}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 max-h-[65vh] overflow-y-auto space-y-2.5">
              {exportNotice && (
                <div
                  className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold ${
                    exportNotice.type === 'ok'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {exportNotice.text}
                </div>
              )}
              {savedCareers.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  저장된 게임 슬롯이 없습니다. 새 게임을 시작해보세요.
                </div>
              ) : (
                savedCareers.map((slot) => {
                  const team = KBO_TEAMS[slot.playerTeamId];
                  const isEditing = editingCareerId === slot.careerId;
                  return (
                    <div
                      key={slot.careerId}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <TeamLogo teamId={slot.playerTeamId} size="sm" />
                        <div className="min-w-0 flex-1">
                          {isEditing ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={editingName}
                                onChange={(e) => setEditingName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitRename(slot.careerId);
                                  if (e.key === 'Escape') setEditingCareerId(null);
                                }}
                                autoFocus
                                className="px-2 py-1 text-xs rounded border border-orange-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white w-48"
                              />
                              <button
                                type="button"
                                onClick={() => commitRename(slot.careerId)}
                                className="p-1 rounded bg-emerald-600 text-white"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="font-bold text-sm text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                              <span
                                className={`px-1.5 py-px rounded text-[10px] font-bold shrink-0 ${
                                  slot.leagueMode === 'EXPANSION_11'
                                    ? 'bg-sky-500/20 text-sky-700 dark:text-sky-300'
                                    : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {slot.leagueMode === 'EXPANSION_11' ? '11구단 창단' : '10구단 일반'}
                              </span>
                              <span
                                className={`px-1.5 py-px rounded text-[10px] font-bold shrink-0 ${
                                  slot.slotKind === 'manual'
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                }`}
                              >
                                {slot.slotKind === 'manual' ? '수동' : '자동'}
                              </span>
                              <span className="truncate" {...slotLabelProps(slot)}>{slot.label}</span>
                              {typeof slot.compressedBytes === 'number' && slot.compressedBytes > 0 && (
                                <span className="text-[10px] font-mono-stats text-slate-400 shrink-0">
                                  ({formatStorageBytes(slot.compressedBytes)})
                                </span>
                              )}
                            </div>
                          )}
                          <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 font-mono-stats">
                            <span data-brand-raw="true">{slotClubName(slot)}</span>
                            <span>·</span>
                            <span>
                              {slot.season}시즌 {slot.gamesPlayed}G ({slot.wins}승 {slot.losses}패)
                            </span>
                            <span>·</span>
                            <span>{formatPhaseLabel(slot.phase)}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {slot.updatedAt.slice(0, 16).replace('T', ' ')}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={exportBusyId === slot.careerId}
                          onClick={() => void handleExportDownload(slot.careerId)}
                          title="JSON 세이브 파일 내보내기"
                          className="p-2 rounded-lg border border-emerald-200 dark:border-emerald-900/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 disabled:opacity-50 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCareerId(slot.careerId);
                            setEditingName(slot.label);
                          }}
                          title="슬롯 이름 변경"
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCareer(slot.careerId)}
                          title="슬롯 삭제"
                          className="p-2 rounded-lg border border-rose-200 dark:border-rose-900/60 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveModal(null);
                            onContinueCareer(slot.careerId);
                          }}
                          className="px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold cursor-pointer"
                        >
                          불러오기
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: JSON 세이브 불러오기 ================= */}
      {activeModal === 'import' && (
        <div className="ui-popup fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                <Download className="w-4 h-4 text-orange-500" />
                <span>JSON 세이브 파일 불러오기</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setImportError(null);
                  setActiveModal(null);
                }}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  백업한 .json 파일을 선택하거나 내용을 붙여넣으세요.
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  파일 선택
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>
              {importFile ? (
                <div
                  data-testid="import-file-info"
                  className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs flex items-center justify-between gap-3 text-slate-900 dark:text-slate-100"
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{importFile.name}</div>
                    <div className="text-slate-500">{(importFile.size / 1024 / 1024).toFixed(1)}MB</div>
                  </div>
                  <button
                    type="button"
                    disabled={importBusy}
                    onClick={() => {
                      setImportFile(null);
                      setImportError(null);
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold shrink-0"
                  >
                    선택 해제
                  </button>
                </div>
              ) : (
                <textarea
                  rows={7}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  onPaste={(e) => {
                    // 긴 세이브 전문은 입력칸에 넣지 않고 바로 보관
                    const pasted = e.clipboardData.getData('text');
                    if (pasted.length < 100_000) return;
                    e.preventDefault();
                    setImportFile({ name: '붙여넣은 세이브', size: pasted.length, content: pasted });
                    setImportText('');
                    setImportError(null);
                  }}
                  placeholder='{"careerId": "...", "season": 2027, ...}'
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              )}
              {importError && (
                <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                  {importError}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setImportError(null);
                    setActiveModal(null);
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={handleImportSubmit}
                  disabled={importBusy}
                  className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white text-xs font-bold"
                >
                  {importBusy ? '불러오는 중…' : '가져오기 및 실행'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: JSON 세이브 파일 내보내기 ================= */}
      {activeModal === 'export' && (
        <div className="ui-popup fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                <Upload className="w-4 h-4 text-emerald-500" />
                <span>JSON 세이브 파일 내보내기 ({savedCareers.length})</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setImportError(null);
                  setActiveModal(null);
                }}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 max-h-[70vh] overflow-y-auto space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                원하는 커리어 슬롯을 <span className="font-semibold text-slate-900 dark:text-slate-200">.json 파일</span>로 저장하거나
                JSON 텍스트를 복사해 다른 기기·브라우저에서 불러올 수 있습니다.
              </p>

              {exportNotice && (
                <div
                  className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold ${
                    exportNotice.type === 'ok'
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {exportNotice.text}
                </div>
              )}

              {savedCareers.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  내보낼 저장된 커리어가 없습니다. 새 게임을 시작해 저장한 뒤 이용해주세요.
                </div>
              ) : (
                savedCareers.map((slot) => {
                  const team = KBO_TEAMS[slot.playerTeamId];
                  const isBusy = exportBusyId === slot.careerId;
                  return (
                    <div
                      key={slot.careerId}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <TeamLogo teamId={slot.playerTeamId} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-sm text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                            <span
                              className={`px-1.5 py-px rounded text-[10px] font-bold shrink-0 ${
                                slot.leagueMode === 'EXPANSION_11'
                                  ? 'bg-sky-500/20 text-sky-700 dark:text-sky-300'
                                  : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {slot.leagueMode === 'EXPANSION_11' ? '11구단 창단' : '10구단 일반'}
                            </span>
                            <span
                              className={`px-1.5 py-px rounded text-[10px] font-bold shrink-0 ${
                                slot.slotKind === 'manual'
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                              }`}
                            >
                              {slot.slotKind === 'manual' ? '수동' : '자동'}
                            </span>
                            <span className="truncate" {...slotLabelProps(slot)}>{slot.label}</span>
                            {typeof slot.compressedBytes === 'number' && slot.compressedBytes > 0 && (
                              <span className="text-[10px] font-mono-stats text-slate-400 shrink-0">
                                ({formatStorageBytes(slot.compressedBytes)})
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 font-mono-stats">
                            <span data-brand-raw="true">{slotClubName(slot)}</span>
                            <span>·</span>
                            <span>
                              {slot.season}시즌 {slot.gamesPlayed}G ({slot.wins}승 {slot.losses}패)
                            </span>
                            <span>·</span>
                            <span>{formatPhaseLabel(slot.phase)}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {slot.updatedAt.slice(0, 16).replace('T', ' ')}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleExportCopy(slot.careerId)}
                          title="세이브 JSON 텍스트 복사"
                          className="px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>복사</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleExportDownload(slot.careerId)}
                          className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{isBusy ? '준비 중...' : '.json 저장'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL: 환경 설정 ================= */}
      {activeModal === 'settings' && (
        <div className="ui-popup fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                <Settings className="w-4 h-4 text-orange-500" />
                <span>환경 설정</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  audioManager.stopAllActiveEvents();
                  setActiveModal(null);
                }}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 max-h-[82vh] overflow-y-auto space-y-4 text-sm">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">화면 테마</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    라이트 / 다크 모드를 선택합니다.
                  </div>
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, theme: 'light' })}
                    className={`px-3 py-1.5 ${
                      !isDark
                        ? 'bg-orange-600 text-white'
                        : 'bg-transparent text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    라이트
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ ...settings, theme: 'dark' })}
                    className={`px-3 py-1.5 ${
                      isDark
                        ? 'bg-orange-600 text-white'
                        : 'bg-transparent text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    다크
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-orange-500" />
                    <span>화면 UI 모드</span>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    자동(PC는 기존 화면, 모바일은 전용 UI) / 모바일 UI / PC UI 중 선택합니다.
                  </div>
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-xs font-bold shrink-0">
                  {(
                    [
                      { id: 'auto', label: '자동' },
                      { id: 'mobile', label: '모바일' },
                      { id: 'desktop', label: 'PC' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, uiMode: opt.id })}
                      className={`px-2.5 py-1.5 cursor-pointer ${
                        currentUiMode === opt.id
                          ? 'bg-orange-600 text-white'
                          : 'bg-transparent text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">세부 기록 컬럼 기본 표시</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    로스터 테이블에서 확장 스탯을 기본으로 펼칩니다.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.showDetailedColumnsByDefault}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      showDetailedColumnsByDefault: e.target.checked,
                    })
                  }
                  className="w-4 h-4 accent-orange-600"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-orange-500" />
                      <span>프리게임 에디터</span>
                      {preGameChangeCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-orange-500/15 text-orange-700 dark:text-orange-300 text-[10px] font-mono-stats">
                          수정 {preGameChangeCount}건 적용 대기
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      새 게임 시작 시 반영되는 KPB 선수·해외파·신규 선수·구단 재정 초기 DB를 편집합니다.
                    </div>
                  </div>
                  {onOpenPreGameEditor && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        onOpenPreGameEditor();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      에디터 열기
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">새 게임 인게임 에디터 기본 허용</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      새 게임 시작 화면에서 인게임 에디터 사용 옵션을 기본 선택 상태로 둡니다.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(settings.editorDefaultEnabled)}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        editorDefaultEnabled: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-orange-600"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <RosterPatchPanel compact />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <SoundSettingsPanel compact />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => {
                    audioManager.stopAllActiveEvents();
                    setActiveModal(null);
                  }}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold"
                >
                  닫기
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
