import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  CalendarDays,
  Swords,
  ClipboardCheck,
  Clock,
  Crown,
  Flag,
  Flame,
  Globe2,
  Heart,
  Home,
  Layers,
  Lightbulb,
  Lock,
  LogOut,
  Moon,
  Newspaper,
  Play,
  Save,
  Scale,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Trophy,
  Unlock,
  Upload,
  Users,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import { audioManager, AudioSettings } from '../audio/audioManager';
import { bgmManager } from '../audio/bgmManager';
import { downloadCareerSaveJson } from '../utils/saveExport';
import { COACH_ROLES } from '../data/coachesData';
import { getActiveTeamIds, KBO_TEAMS, normalizeChampionHistory } from '../data/kboTeams';
import {
  advanceOffseasonStep,
  applyAllCoachFormRecommendations,
  applyCoachSwapRecommendation,
  applyManagerPreGameRecommendation,
  buildInitialOwnerEval,
  computeLiveOwnerEvaluationReport,
  computeReverseDraftOrder,
  formatKrwBillionKorean,
  getCoachDevelopmentalRecommendations,
  getCoachFormLineupRecommendations,
  getManagerPreGameRecommendation,
  isPlayerOnNationalTeamDuty,
  recruitDevelopmentalCandidate,
} from '../engine/franchiseSystems';
import { getClubGmRecommendations, GmRecommendationItem } from '../engine/recommendations';
import { getEffectiveTeamStadium } from '../engine/stadiumCustomEngine';
import {
  applyLiveUserGameResult,
  prepareLiveUserGame,
  PreparedLiveUserGame,
  simulateNextPostseasonGame,
  simulateNextRegularGame,
  simulateNextRegularSeries,
} from '../engine/simulator';
import type { RealisticGameSimResult } from '../engine/gamePlayEngine';
import type { LiveFinishAction } from './LiveGameView';
import { computeStandings } from '../engine/stats';
import {
  acknowledgeChampionEvent,
  approveAndStartNextSeasonFromOffseason,
  convertDevelopmentalPlayer,
  enterNextSeasonOffseason,
  syncUpcomingSeasonDraftState,
} from '../engine/transactions';
import { checkDevelopmentalConversionEligibility } from '../engine/developmentalEngine';
import { getRookieDraftScheduleInfo } from '../engine/calendarEngine';
import { findNextRegularSeriesForTeam } from '../engine/schedule';
import { getCurrentCareerDate, getDraftPickingTeamForSlot } from '../engine/salaryCapEngine';
import { CareerSummaryItem, getLastSaveError, saveManualCareer } from '../storage/careerStorage';
import { getLiveCareerStats, getTwoWayLiveCareerStats } from '../data/playerMetadata';
import { AppSettings, CareerBatterStats, CareerPitcherStats, CareerSave, GameRecord, LockedGameLineupPlan, OffseasonStep, TeamId } from '../types/kbo';
import { AnimatedNumber } from './AnimatedNumber';
import { BreakingNews } from './BreakingNews';
import { PageSkeleton } from './PageSkeleton';
import {
  buildChampionshipCinematicData,
  ChampionshipCinematicData,
} from '../engine/championshipCinematicEngine';
import { GameEventAnimationPayload, GameEventAnimations } from './GameEventAnimations';
import { ChampionshipCinematic } from './ChampionshipCinematic';
import { RetiredNumberCinematic } from './RetiredNumberCinematic';
import {
  buildRetiredNumberCeremonyData,
  consumeRetiredCeremonyPlayed,
} from '../engine/retiredNumberCeremonyData';
import { ChampionshipBadge } from './ChampionshipBadge';
import { SeasonOpeningTransitionModal } from './SeasonOpeningTransitionModal';
import { getPendingIncomingTradeOffers } from '../engine/incomingTradeEngine';
import { OnboardingFlow } from './OnboardingFlow';
import { ExpansionPreseasonHub } from './ExpansionPreseasonHub';
import {
  FranchiseStarIcon,
  isFranchiseStarPlayer,
  PlayerCompactTag,
  PlayerForeignFlag,
} from './PlayerStatusCompact';
import { NationalCallupNotice } from './NationalCallupNotice';
import { PlayerDetailModal } from './PlayerDetailModal';
import { SeriesProgressModal } from './SeriesProgressModal';
import { SoundSettingsModal } from './SoundSettingsPanel';
import { BgmMiniControls } from './BgmMiniControls';
import { RosterPatchPanel } from './RosterPatchPanel';
import { TeamLogo } from './TeamLogo';
import {
  formatFoggedRatingRange,
  getScoutedRatingDisplay,
} from '../engine/scoutingFogEngine';
import type { TransactionsSubTab } from './TransactionsView';
import type { AmateurSubTab } from './AmateurAndOverseasView';
import { GlobalPlayerSearchModal } from './GlobalPlayerSearchModal';
import { KoreanSeriesTrophyLogo } from './KoreanSeriesTrophyLogo';
import {
  MobileBottomNav,
  MobileDashboardHeader,
  MobileFullMenuSheet,
  MobileSubTabBar,
} from './MobileDashboardShell';
import { useMobileUi } from '../hooks/useMobileUi';

// Secondary tabs loaded on demand to shrink initial JS bundle and keep tab switching snappy.
const AnalyticsCenterView = lazy(() => import('./AnalyticsCenterView').then((m) => ({ default: m.AnalyticsCenterView })));
const PlayerStatsCenterView = lazy(() => import('./PlayerStatsCenterView').then((m) => ({ default: m.PlayerStatsCenterView })));
const LeagueAcquisitionsView = lazy(() => import('./LeagueAcquisitionsView').then((m) => ({ default: m.LeagueAcquisitionsView })));
const DraftPostingAwardsView = lazy(() => import('./DraftPostingAwardsView').then((m) => ({ default: m.DraftPostingAwardsView })));
const FinancesSavesView = lazy(() => import('./FinancesSavesView').then((m) => ({ default: m.FinancesSavesView })));
const StadiumManagementView = lazy(() => import('./StadiumManagementView').then((m) => ({ default: m.StadiumManagementView })));
const GameEditorView = lazy(() => import('./GameEditorView').then((m) => ({ default: m.GameEditorView })));
const KboAwardsCeremonyView = lazy(() => import('./KboAwardsCeremonyView').then((m) => ({ default: m.KboAwardsCeremonyView })));
const LeagueHubView = lazy(() => import('./LeagueHubView').then((m) => ({ default: m.LeagueHubView })));
const NewsAndEventsView = lazy(() => import('./NewsAndEventsView').then((m) => ({ default: m.NewsAndEventsView })));
const OffseasonHubView = lazy(() => import('./OffseasonHubView').then((m) => ({ default: m.OffseasonHubView })));
const PostseasonView = lazy(() => import('./PostseasonView').then((m) => ({ default: m.PostseasonView })));
const LiveGameView = lazy(() => import('./LiveGameView').then((m) => ({ default: m.LiveGameView })));
const PreGameAnalysisView = lazy(() => import('./PreGameAnalysisView').then((m) => ({ default: m.PreGameAnalysisView })));
const RosterLineupView = lazy(() => import('./RosterLineupView').then((m) => ({ default: m.RosterLineupView })));
const SeriesReportView = lazy(() => import('./SeriesReportView').then((m) => ({ default: m.SeriesReportView })));
const StandingsAndScheduleView = lazy(() => import('./StandingsAndScheduleView').then((m) => ({ default: m.StandingsAndScheduleView })));
const CalendarHubView = lazy(() => import('./CalendarHubView').then((m) => ({ default: m.CalendarHubView })));
const TransactionsView = lazy(() => import('./TransactionsView').then((m) => ({ default: m.TransactionsView })));
const AmateurAndOverseasView = lazy(() => import('./AmateurAndOverseasView').then((m) => ({ default: m.AmateurAndOverseasView })));
const LeagueLifeHubSection = lazy(() => import('./LeagueLifeHubSection').then((m) => ({ default: m.LeagueLifeHubSection })));
const PlayerComparisonModal = lazy(() => import('./PlayerComparisonModal').then((m) => ({ default: m.PlayerComparisonModal })));
import {
  getClubTitleCount,
  getContractExpiryAlerts,
  getOffseason8StepReadiness,
  getRetirementCandidateAlerts,
} from '../engine/leagueLifeEngine';
import { CountryFlag } from './CountryFlag';
import {
  computeSalaryCapSummary,
  DIFFICULTY_CONFIG,
  getTradeWindowStatus,
} from '../engine/deepFranchise';
import {
  getRivalryEffectProfile,
  getRivalryOpponent,
  getRivalryRecordForTeam,
  getRivalryTier,
  getRivalryTierLabel,
  getTeamRivalries,
} from '../engine/rivalryEngine';

type NavTab =
  | 'home'
  | 'pregame'
  | 'report'
  | 'news'
  | 'postseason'
  | 'awards'
  | 'offseason'
  | 'standings'
  | 'calendar'
  | 'analytics'
  | 'playerStats'
  | 'roster'
  | 'contracts'
  | 'acquisitions'
  | 'draft'
  | 'amateur'
  | 'futures'
  | 'national'
  | 'military'
  | 'militaryQueue'
  | 'leagueLife'
  | 'history'
  | 'stadium'
  | 'finances'
  | 'editor';

interface DashboardProps {
  career: CareerSave;
  savedCareers?: CareerSummaryItem[];
  settings: AppSettings;
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
  onUpdateSettings: (next: AppSettings) => void;
  onImportJson: (raw: string) => void;
  onSaveAsNewSlot?: (customLabel: string) => boolean | void;
  onSwitchCareer?: (careerId: string) => void;
  onRenameCareer?: (careerId: string, newLabel: string) => void;
  onDeleteCareer?: (careerId: string) => void;
  onRefreshSavedCareers?: () => void;
  onExitToTitle: () => void;
}

type NavGroupId =
  | 'home'
  | 'season'
  | 'calendar'
  | 'squad'
  | 'analytics'
  | 'frontOffice'
  | 'prospects'
  | 'amateur'
  | 'leagueOps'
  | 'leagueLife'
  | 'futures'
  | 'national'
  | 'military'
  | 'records'
  | 'history'
  | 'stadium'
  | 'finances'
  | 'editor';

interface NavSubItem {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroupItem {
  id: NavGroupId;
  label: string;
  section: '구단 · 경기' | '프런트 · 전력' | '리그 · 관리';
  icon: React.ComponentType<{ className?: string }>;
  defaultTab: NavTab;
  tabs: NavSubItem[];
}

const NAV_GROUPS: NavGroupItem[] = [
  {
    id: 'home',
    label: '구단 홈',
    section: '구단 · 경기',
    icon: Home,
    defaultTab: 'home',
    tabs: [{ id: 'home', label: '구단 홈', icon: Home }],
  },
  {
    id: 'season',
    label: '경기',
    section: '구단 · 경기',
    icon: Swords,
    defaultTab: 'standings',
    tabs: [
      { id: 'pregame', label: '경기 전 전력 분석', icon: ClipboardCheck },
      { id: 'standings', label: '순위 · 일정 · 타이틀', icon: Award },
      { id: 'report', label: '경기 결과 리포트', icon: BarChart3 },
      { id: 'postseason', label: '포스트시즌 중계실', icon: Crown },
    ],
  },
  {
    id: 'squad',
    label: '선수단 · 타순',
    section: '구단 · 경기',
    icon: Users,
    defaultTab: 'roster',
    tabs: [{ id: 'roster', label: '선수단 · 타순 · 육성', icon: Users }],
  },
  {
    id: 'analytics',
    label: '분석센터 · 선수 기록실',
    section: '구단 · 경기',
    icon: BarChart3,
    defaultTab: 'analytics',
    tabs: [
      { id: 'analytics', label: '데이터 분석센터', icon: BarChart3 },
      { id: 'playerStats', label: '선수 기록실', icon: BookOpen },
    ],
  },
  {
    id: 'frontOffice',
    label: '이적 · 계약',
    section: '프런트 · 전력',
    icon: Briefcase,
    defaultTab: 'contracts',
    tabs: [
      { id: 'contracts', label: '계약 · FA · 트레이드 · 웨이버', icon: Briefcase },
      { id: 'acquisitions', label: '전체 구단 영입 현황', icon: ArrowLeftRight },
      { id: 'offseason', label: '오프시즌 단장실', icon: CalendarDays },
    ],
  },
  {
    id: 'prospects',
    label: '드래프트 · 포스팅',
    section: '프런트 · 전력',
    icon: Sparkles,
    defaultTab: 'draft',
    tabs: [{ id: 'draft', label: '드래프트 · 포스팅', icon: Sparkles }],
  },
  {
    id: 'amateur',
    label: '아마추어 · 해외파',
    section: '프런트 · 전력',
    icon: Globe2,
    defaultTab: 'amateur',
    tabs: [{ id: 'amateur', label: '아마추어 · 해외파 · 제107조', icon: Globe2 }],
  },
  {
    id: 'leagueOps',
    label: '뉴스 · 사건 · 면담',
    section: '리그 · 관리',
    icon: Newspaper,
    defaultTab: 'news',
    tabs: [{ id: 'news', label: '뉴스 · 사건 · 면담', icon: Newspaper }],
  },
  {
    id: 'leagueLife',
    label: '은퇴 · 방출 근황',
    section: '리그 · 관리',
    icon: ClipboardCheck,
    defaultTab: 'leagueLife',
    tabs: [{ id: 'leagueLife', label: '은퇴 · 방출 근황', icon: ClipboardCheck }],
  },
  {
    id: 'futures',
    label: '퓨처스리그',
    section: '리그 · 관리',
    icon: Layers,
    defaultTab: 'futures',
    tabs: [{ id: 'futures', label: '퓨처스리그 · 울산 · 올스타', icon: Layers }],
  },
  {
    id: 'national',
    label: '국가대표',
    section: '리그 · 관리',
    icon: Flag,
    defaultTab: 'national',
    tabs: [{ id: 'national', label: '국가대표 차출 · 국제대회', icon: Flag }],
  },
  {
    id: 'military',
    label: '병역 · 군대',
    section: '리그 · 관리',
    icon: Shield,
    defaultTab: 'military',
    tabs: [
      { id: 'military', label: '상무 피닉스 · 병역 관리', icon: Shield },
      { id: 'militaryQueue', label: '군입대 예정자 명단', icon: ClipboardCheck },
    ],
  },
  {
    id: 'records',
    label: '시상식 · 수상',
    section: '리그 · 관리',
    icon: Trophy,
    defaultTab: 'awards',
    tabs: [{ id: 'awards', label: '시상식 · 수상 · 트로피', icon: Trophy }],
  },
  {
    id: 'history',
    label: '역사 · 트로피 · 규정 · 유니폼',
    section: '리그 · 관리',
    icon: BookOpen,
    defaultTab: 'history',
    tabs: [{ id: 'history', label: '역사 · 트로피 · 규정 · 유니폼', icon: BookOpen }],
  },
  {
    id: 'stadium',
    label: '스타디움',
    section: '리그 · 관리',
    icon: Building2,
    defaultTab: 'stadium',
    tabs: [{ id: 'stadium', label: '스타디움 관리', icon: Building2 }],
  },
  {
    id: 'finances',
    label: '재정 · 시설 · 세이브',
    section: '리그 · 관리',
    icon: Wallet,
    defaultTab: 'finances',
    tabs: [{ id: 'finances', label: '재정 · 시설 · 세이브', icon: Wallet }],
  },
  {
    id: 'calendar',
    label: '캘린더',
    section: '리그 · 관리',
    icon: CalendarDays,
    defaultTab: 'calendar',
    tabs: [{ id: 'calendar', label: '캘린더 · 날짜 진행 · 공식 일정', icon: CalendarDays }],
  },
  {
    id: 'editor',
    label: '에디터 · 설정',
    section: '리그 · 관리',
    icon: Sliders,
    defaultTab: 'editor',
    tabs: [{ id: 'editor', label: '에디터 · 설정', icon: Sliders }],
  },
];

const TAB_TO_GROUP: Record<NavTab, NavGroupItem> = NAV_GROUPS.reduce((acc, grp) => {
  for (const t of grp.tabs) {
    acc[t.id] = grp;
  }
  return acc;
}, {} as Record<NavTab, NavGroupItem>);

const NAV_SECTIONS: NavGroupItem['section'][] = ['구단 · 경기', '프런트 · 전력', '리그 · 관리'];

export const Dashboard: React.FC<DashboardProps> = ({
  career,
  savedCareers = [],
  settings,
  onUpdateCareer,
  onUpdateSettings,
  onImportJson,
  onSaveAsNewSlot,
  onSwitchCareer,
  onRenameCareer,
  onDeleteCareer,
  onRefreshSavedCareers,
  onExitToTitle,
}) => {
  const { isMobileUi, isNarrowViewport } = useMobileUi(settings.uiMode);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTab, setActiveTabState] = useState<NavTab>('home');
  const [lastTabByGroup, setLastTabByGroup] = useState<Partial<Record<NavGroupId, NavTab>>>({});
  const setActiveTab = useCallback((nextTab: NavTab) => {
    setActiveTabState(nextTab);
    const grp = TAB_TO_GROUP[nextTab];
    if (grp) {
      setLastTabByGroup((prev) => (prev[grp.id] === nextTab ? prev : { ...prev, [grp.id]: nextTab }));
    }
  }, []);
  const activeGroup = TAB_TO_GROUP[activeTab] ?? NAV_GROUPS[0];
  const handleSelectNavGroup = useCallback(
    (grp: NavGroupItem) => {
      // 이미 해당 그룹 안에 있으면 기본 탭이 아닌 현재 탭 유지, 외부에서 진입 시 직전 서브탭 또는 상황별 우선 서브탭 진입
      if (activeGroup.id === grp.id) return;
      const remembered = lastTabByGroup[grp.id];
      if (remembered) {
        setActiveTab(remembered);
        return;
      }
      if (grp.id === 'season' && career.phase === 'POSTSEASON') {
        setActiveTab('postseason');
        return;
      }
      if (grp.id === 'frontOffice' && career.phase === 'OFFSEASON') {
        setActiveTab('offseason');
        return;
      }
      setActiveTab(grp.defaultTab);
    },
    [activeGroup.id, career.phase, lastTabByGroup, setActiveTab]
  );
  const [contractsSubTab, setContractsSubTab] = useState<TransactionsSubTab>('contracts');
  const [standingsSubTab, setStandingsSubTab] = useState<'standings' | 'leaders'>('standings');
  const [actionError, setActionError] = useState<string | null>(null);
  const [quickSaveDone, setQuickSaveDone] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'success' | 'error' } | null>(
    null
  );
  const [matchAnimState, setMatchAnimState] = useState<{
    title: string;
    games: GameRecord[];
    allowSweepBanner?: boolean;
  } | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  /** 전체 상세 → 선수단 관리 카드 열기 요청 */
  const [manageRequest, setManageRequest] = useState<{ id: string; n: number } | null>(null);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [showManagerRecDetails, setShowManagerRecDetails] = useState(false);
  const [compareModal, setCompareModal] = useState<{ open: boolean; leftId: string | null }>({
    open: false,
    leftId: null,
  });
  const [seasonTransition, setSeasonTransition] = useState<{
    fromSeason: number;
    toSeason: number;
  } | null>(null);
  const [eventAnimQueue, setEventAnimQueue] = useState<GameEventAnimationPayload[]>([]);
  const [replayChampionCinematic, setReplayChampionCinematic] =
    useState<ChampionshipCinematicData | null>(null);
  const [draftFocusNonce, setDraftFocusNonce] = useState(0);
  const [postingFocusNonce, setPostingFocusNonce] = useState(0);
  const [soundModalOpen, setSoundModalOpen] = useState(false);
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() => audioManager.getSettings());
  const [pendingMatchMode, setPendingMatchMode] = useState<'game' | 'series' | 'postseason'>('game');
  const [returnToPreGame, setReturnToPreGame] = useState(false);
  // 실시간 중계(감독 모드) 진행 중인 경기: baseCareer는 경기 직전 상태(우천·휴식 시리즈 처리 후)로 결과 반영 시 그대로 사용
  const [liveSession, setLiveSession] = useState<{
    prepared: PreparedLiveUserGame;
    sourceCareer: CareerSave;
    baseCareer: CareerSave;
    advancedBye: boolean;
    wasDraftLocked: boolean;
    lockedPlan?: LockedGameLineupPlan;
    /** 시리즈 진행 모드: 같은 시리즈의 남은 경기를 이어서 중계 */
    series?: { seriesIndex: number; gameNo: number; totalGames: number };
  } | null>(null);

  useEffect(() => {
    return audioManager.subscribe((next) => setAudioSettings(next));
  }, []);

  // 실시간 경기 화면 진입 시 배경음악(BGM) 자동 중지 · 경기 종료 후 자동 복귀
  const isLiveGameActive = Boolean(liveSession);
  useEffect(() => {
    if (!isLiveGameActive) return;
    bgmManager.suspend('live_session');
    return () => {
      bgmManager.resumeFromSuspend('live_session');
    };
  }, [isLiveGameActive]);

  const enqueueEventAnimations = useCallback((items: GameEventAnimationPayload[]) => {
    if (items.length === 0) return;
    setEventAnimQueue((prev) => {
      const existing = new Set(prev.map((x) => x.id));
      const fresh = items.filter((x) => !existing.has(x.id));
      return fresh.length > 0 ? [...prev, ...fresh] : prev;
    });
  }, []);

  /**
   * 이벤트 최종 확정 직후 1회만 애니메이션을 큐에 등록하고,
   * playedAnimations 키를 세이브 데이터에 영구 기록해 새로고침·재로딩 시 재재생을 원천 차단합니다.
   */
  const applyCareerUpdate = useCallback(
    (next: CareerSave, backup?: CareerSave) => {
      const prev = career;
      const sameCareer = prev.careerId === next.careerId;
      const played = new Set(next.playedAnimations ?? prev.playedAnimations ?? []);
      const queued: GameEventAnimationPayload[] = [];
      let shouldOpenSeasonTransition: { fromSeason: number; toSeason: number } | null = null;

      if (sameCareer) {
        // 1. 시즌 전환 애니메이션 (단장 최종 승인 후 1회)
        if (next.season > prev.season) {
          const key = `season-trans-${prev.season}-${next.season}`;
          if (!played.has(key)) {
            played.add(key);
            shouldOpenSeasonTransition = { fromSeason: prev.season, toSeason: next.season };
          }
        }

        // 1-B. 신구장 개장식 애니메이션 (사용자 구단 신구장 완공 직후 1회)
        const openingEvents = next.stadiumSystem?.openingEvents ?? [];
        for (const ev of openingEvents) {
          if (ev.acknowledged) continue;
          if (ev.teamId !== next.playerTeamId) continue;
          const openKey = `new-stadium-open-${ev.stadiumId}`;
          if (!played.has(openKey)) {
            played.add(openKey);
            const st = next.stadiumSystem?.stadiums[ev.stadiumId];
            ev.acknowledged = true;
            queued.push({
              id: openKey,
              type: 'NEW_STADIUM_OPENING',
              season: ev.season,
              teamId: ev.teamId,
              stadiumName: ev.stadiumName,
              stadiumType: st?.stadiumType ?? '신규 구장',
              maxCapacity: st?.maxCapacity ?? 25000,
              imagePath: ev.imagePath,
              ownerSpeech: ev.ownerSpeech,
              legendFirstPitch: `${ev.legendFirstPitchName} 레전드 시구`,
              openedDate: ev.date,
            });
          }
        }

        // 2. 한국시리즈 우승 시네마틱 (확정 직후 전용 방송급 시네마틱 KoreanSeriesChampionCinematic으로 재생)
        const prevChampKey = prev.postseason.championEvent
          ? `${prev.postseason.championEvent.season}-${prev.postseason.championEvent.championTeamId}`
          : prev.postseason.champion
          ? `${prev.season}-${prev.postseason.champion}`
          : null;
        const nextChampEvent = next.postseason.championEvent;
        const nextChampTeam = nextChampEvent?.championTeamId ?? next.postseason.champion;
        const nextChampSeason = nextChampEvent?.season ?? next.season;
        const nextChampKey = nextChampTeam ? `${nextChampSeason}-${nextChampTeam}` : null;
        if (nextChampTeam && nextChampKey && nextChampKey !== prevChampKey) {
          const animKey = `ks-champ-${nextChampKey}`;
          if (!played.has(animKey)) {
            played.add(animKey);
            if (!nextChampEvent) {
              queued.push({
                id: animKey,
                type: 'KOREAN_SERIES_CHAMPION',
                season: nextChampSeason,
                teamId: nextChampTeam,
                seriesScore: '4승',
              });
            }
          }
        }

        // 3. MVP·신인왕 & 골든글러브 애니메이션 (한국시리즈 우승 애니메이션이 아직 미확인 상태라면 보류했다가 우승 연출 종료 직후 1회 재생)
        const hasUnacknowledgedChampion = Boolean(
          next.postseason.championEvent && !next.postseason.championEvent.acknowledged
        );
        if (!hasUnacknowledgedChampion) {
          const prevAwardSeasons = new Set((prev.awardsHistory ?? []).map((a) => a.season));
          const candidateAwards = (next.awardsHistory ?? []).filter(
            (a) =>
              !prevAwardSeasons.has(a.season) ||
              a.season === next.pendingAwardsCeremonySeason ||
              a.season === next.season
          );
          for (const aw of candidateAwards) {
            const mvpKey = `awards-mvp-roy-${aw.season}`;
            if (!played.has(mvpKey) && (aw.mvp || aw.rookieOfYear)) {
              played.add(mvpKey);
              queued.push({
                id: mvpKey,
                type: 'MVP_ROY',
                season: aw.season,
                mvp: aw.mvp,
                rookieOfYear: aw.rookieOfYear,
              });
            }
            const ggKey = `awards-gg-${aw.season}`;
            if (!played.has(ggKey) && aw.goldenGloves.length > 0) {
              played.add(ggKey);
              queued.push({
                id: ggKey,
                type: 'GOLDEN_GLOVE',
                season: aw.season,
                winners: aw.goldenGloves,
              });
            }
          }
        }

        // 4. 주요 선수 은퇴식 애니메이션 (retirementCeremonies에 신규 등재된 주요 선수만 1회)
        const prevCerIds = new Set((prev.retirementCeremonies ?? []).map((c) => c.id));
        const newCeremonies = (next.retirementCeremonies ?? []).filter(
          (c) => !prevCerIds.has(c.id)
        );
        for (const cer of newCeremonies.slice(0, 2)) {
          const retKey = `retire-cer-${cer.season}-${cer.playerId}`;
          if (!played.has(retKey)) {
            played.add(retKey);
            queued.push({
              id: retKey,
              type: 'RETIREMENT_CEREMONY',
              playerName: cer.playerName,
              position: cer.position,
              teamId: cer.teamId,
              careerSummary: cer.careerSummary,
            });
          }
        }

        // 4b. 공식 영구결번 헌정식 시네마틱 애니메이션 (단장 직권·오프시즌 은퇴식·AI 자동 지정 모두 감지)
        const prevRetiredKeys = new Set(
          (prev.leagueHistory?.retiredNumbers ?? []).map((r) => `${r.teamId}-${r.number}`)
        );
        const newlyRetiredNumbers = (next.leagueHistory?.retiredNumbers ?? [])
          .filter((r) => !prevRetiredKeys.has(`${r.teamId}-${r.number}`))
          .sort((a, b) => (a.teamId === next.playerTeamId ? -1 : b.teamId === next.playerTeamId ? 1 : 0));
        for (const rn of newlyRetiredNumbers.slice(0, 2)) {
          const rnKey = `retired-num-cer-${rn.teamId}-${rn.number}-${rn.retiredSeason}`;
          if (!played.has(rnKey)) {
            played.add(rnKey);
            if (consumeRetiredCeremonyPlayed(rn.teamId, rn.number, rn.retiredSeason)) {
              continue;
            }
            const effectiveStad = getEffectiveTeamStadium(next, rn.teamId);
            queued.push({
              id: rnKey,
              type: 'RETIRED_NUMBER_CEREMONY',
              teamId: rn.teamId,
              uniformNumber: rn.number,
              playerName: rn.playerName,
              position: rn.position,
              retiredSeason: rn.retiredSeason,
              careerSummary: rn.careerSummary,
              stadiumName: effectiveStad?.stadiumName ?? KBO_TEAMS[rn.teamId]?.stadium,
            });
          }
        }

        // 5. FA 대형 계약 애니메이션 (신규 FA 확정 중 총액 40억 이상 또는 연봉 10억 이상)
        const prevAcqIds = new Set((prev.leagueAcquisitions ?? []).map((a) => a.dedupeKey || a.id));
        const newFaAcqs = (next.leagueAcquisitions ?? []).filter(
          (a) => a.category === 'FA' && !prevAcqIds.has(a.dedupeKey || a.id)
        );
        for (const acq of newFaAcqs) {
          const pl = acq.playerId ? next.players[acq.playerId] : undefined;
          const years = Math.max(1, pl?.contract.yearsRemaining ?? 4);
          const annual = pl?.contract.annualSalary ?? 0;
          const parsedBillionMatch = acq.contractAmountLabel.match(/([0-9]+(?:\.[0-9]+)?)\s*억/);
          const parsedTotal = parsedBillionMatch ? parseFloat(parsedBillionMatch[1]) : 0;
          const totalBillion = Math.max(parsedTotal, annual * years);
          const isMegaDeal = totalBillion >= 40 || annual >= 10 || (pl?.ability ?? 0) >= 82;
          if (isMegaDeal) {
            const faKey = `mega-fa-${acq.dedupeKey || acq.id}`;
            if (!played.has(faKey)) {
              played.add(faKey);
              queued.push({
                id: faKey,
                type: 'MEGA_FA_DEAL',
                playerName: acq.playerName,
                position: acq.position ?? pl?.position ?? 'FA',
                teamId: acq.acquiringTeamId,
                years,
                totalBillion: totalBillion > 0 ? totalBillion : Math.max(40, annual * years),
              });
              break;
            }
          }
        }

        // 6. 대형 트레이드 애니메이션 (스타/핵심 주전 능력치 78+ 또는 핵심 선발/상위타선 또는 1R 지명권 포함)
        const prevTxIds = new Set((prev.transactionLogs ?? []).map((t) => t.id));
        const newTradeTx = (next.transactionLogs ?? []).find(
          (t) => t.type === '트레이드' && !prevTxIds.has(t.id)
        );
        if (newTradeTx) {
          const movedPlayers = Object.values(next.players).filter((np) => {
            const pp = prev.players[np.id];
            return (
              pp &&
              pp.teamId !== np.teamId &&
              pp.rosterTier !== 'FA' &&
              np.rosterTier !== 'FA' &&
              pp.teamId in KBO_TEAMS &&
              np.teamId in KBO_TEAMS
            );
          });
          const hasStar = movedPlayers.some((p) => {
            const pp = prev.players[p.id];
            const prevTid = pp?.teamId as TeamId | undefined;
            const prevTeamState = prevTid ? prev.teams[prevTid] : undefined;
            const isCoreStarter =
              Boolean(prevTeamState?.lineupOrder.slice(0, 5).includes(p.id)) ||
              Boolean(prevTeamState?.rotationOrder.slice(0, 2).includes(p.id));
            return p.ability >= 78 || (pp?.ability ?? 0) >= 78 || (isCoreStarter && p.ability >= 74);
          });
          const prevPickCount = (prev.tradedDraftPicks ?? []).length;
          const newFirstRoundPick = (next.tradedDraftPicks ?? [])
            .slice(prevPickCount)
            .some((pk) => pk.round === 1);
          if ((hasStar || newFirstRoundPick) && movedPlayers.length >= 1) {
            const firstMoved = movedPlayers[0];
            const teamA = prev.players[firstMoved.id].teamId as TeamId;
            const teamB = firstMoved.teamId as TeamId;
            const tradeKey = `blockbuster-trade-${newTradeTx.id}`;
            if (!played.has(tradeKey)) {
              played.add(tradeKey);
              const fogEnabled = Boolean(settings.fogOfWarScouting);
              const teamAOut = movedPlayers
                .filter((p) => prev.players[p.id]?.teamId === teamA)
                .map((p) => `${p.name} (${p.position} · OVR ${getScoutedRatingDisplay(next, p, fogEnabled).ovrText})`);
              const teamBOut = movedPlayers
                .filter((p) => prev.players[p.id]?.teamId === teamB)
                .map((p) => `${p.name} (${p.position} · OVR ${getScoutedRatingDisplay(next, p, fogEnabled).ovrText})`);
              queued.push({
                id: tradeKey,
                type: 'BLOCKBUSTER_TRADE',
                teamA,
                teamB,
                teamAOutLabels: teamAOut.length > 0 ? teamAOut : ['지명권 / 패키지'],
                teamBOutLabels: teamBOut.length > 0 ? teamBOut : ['지명권 / 패키지'],
              });
            }
          }
        }

        // 7. 감독 경질 애니메이션 (어느 구단이든 기존 감독이 해임/제거된 경우 1회)
        for (const tid of getActiveTeamIds(next)) {
          const prevMgr = (prev.coaches?.[tid] ?? []).find(
            (c) => c.role === '감독' && !c.isActingManager
          );
          if (!prevMgr) continue;
          const stillSameMgr = (next.coaches?.[tid] ?? []).some(
            (c) => c.id === prevMgr.id && c.role === '감독'
          );
          if (!stillSameMgr) {
            const mgrKey = `mgr-change-${next.season}-${tid}-${prevMgr.id}`;
            if (!played.has(mgrKey)) {
              played.add(mgrKey);
              queued.push({
                id: mgrKey,
                type: 'MANAGER_CHANGE',
                teamId: tid,
                dismissedManagerName: prevMgr.name,
              });
              break;
            }
          }
        }

        // 8. 포스트시즌 진출 확정 & 한국시리즈 매치업 페이스오프 시네마틱
        if (prev.phase === 'REGULAR_SEASON' && next.phase === 'POSTSEASON') {
          const psKey = `ps-clinch-${next.season}`;
          if (!played.has(psKey)) {
            played.add(psKey);
            const psTeams = next.postseason.standingsSeed ?? [];
            const mySeedIdx = psTeams.indexOf(next.playerTeamId);
            if (psTeams.length === 0 || mySeedIdx >= 0) {
              audioManager.play('postseason_clinch');
              queued.push({
                id: psKey,
                type: 'POSTSEASON_CLINCH_FACEOFF',
                season: next.season,
                mode: 'CLINCH',
                teamA: next.playerTeamId,
                headline: `${KBO_TEAMS[next.playerTeamId].name} 가을야구 진출 확정!`,
                subtitle:
                  mySeedIdx === 0
                    ? '정규시즌 1위 우승 · 한국시리즈 직행!'
                    : mySeedIdx > 0
                      ? `정규시즌 ${mySeedIdx + 1}위 시드로 ${next.season} KBO 포스트시즌에 진출합니다.`
                      : `${next.season} KBO 포스트시즌 본선 무대가 개막합니다.`,
              });
            }
          }
        }

        // 8-A. 한국시리즈 매치업 확정 페이스오프 (VS 스플래시)
        if (
          next.phase === 'POSTSEASON' &&
          next.postseason.currentSeries?.round === 'KOREAN_SERIES' &&
          prev.postseason.currentSeries?.round !== 'KOREAN_SERIES'
        ) {
          const ksFaceKey = `ks-faceoff-${next.season}`;
          if (!played.has(ksFaceKey)) {
            played.add(ksFaceKey);
            const cs = next.postseason.currentSeries;
            queued.push({
              id: ksFaceKey,
              type: 'POSTSEASON_CLINCH_FACEOFF',
              season: next.season,
              mode: 'KS_FACEOFF',
              teamA: cs.higherSeedTeam,
              teamB: cs.lowerSeedTeam,
              headline: `${next.season} KBO 한국시리즈 대진 확정!`,
              subtitle: `정규시즌 ${cs.higherSeedRank}위 ${KBO_TEAMS[cs.higherSeedTeam].shortName} vs ${cs.lowerSeedRank}위 ${KBO_TEAMS[cs.lowerSeedTeam].shortName} · 7전 4선승제 최종 결전`,
            });
          }
        }

        // 8-A2. KBO 올스타전 개최 완료 시 네온 스태디움 하이라이트 연출
        const prevAllStarSeasons = new Set((prev.allStarHistory ?? []).map((a) => a.season));
        const newlyAddedAllStar = (next.allStarHistory ?? []).find(
          (a) => !prevAllStarSeasons.has(a.season)
        );
        if (newlyAddedAllStar) {
          const asKey = `all-star-spotlight-${newlyAddedAllStar.season}`;
          if (!played.has(asKey)) {
            played.add(asKey);
            queued.push({
              id: asKey,
              type: 'ALL_STAR_SPOTLIGHT',
              season: newlyAddedAllStar.season,
              winnerLeague: newlyAddedAllStar.winnerSide,
              scoreLine: `드림 ${newlyAddedAllStar.dreamScore} : ${newlyAddedAllStar.nanumScore} 나눔`,
              mrAllStarName: newlyAddedAllStar.mrAllStar.playerName,
              mrAllStarTeamId: newlyAddedAllStar.mrAllStar.teamId,
              mrAllStarSummary: newlyAddedAllStar.mrAllStar.gameLine,
              hrDerbyChampName: newlyAddedAllStar.hrDerbyChampion.playerName,
              hrDerbyChampTeamId: newlyAddedAllStar.hrDerbyChampion.teamId,
              hrDerbyFinalHomers: newlyAddedAllStar.hrDerbyChampion.derbyHr,
            });
          }
        }

        // 8-A3. KBO 통산 대기록 달성 시네마틱 (2000안타 · 1500안타 · 300홈런 · 200홈런 · 150승 · 100승 · 1500K · 1000K · 300SV · 200SV)
        if (next.gamesPlayed > prev.gamesPlayed) {
          const milestoneSpecs: Array<{
            role: '타자' | '투수';
            key: 'H' | 'HR' | 'W' | 'SO' | 'SV';
            thresholds: number[];
            unit: string;
            label: string;
            leagueWideMin: number;
          }> = [
            { role: '타자', key: 'H', thresholds: [2500, 2000, 1500], unit: '안타', label: '통산 안타 대기록', leagueWideMin: 2000 },
            { role: '타자', key: 'HR', thresholds: [400, 300, 200], unit: '홈런', label: '통산 홈런 대기록', leagueWideMin: 300 },
            { role: '투수', key: 'W', thresholds: [200, 150, 100], unit: '승', label: '통산 다승 대기록', leagueWideMin: 150 },
            { role: '투수', key: 'SO', thresholds: [2000, 1500, 1000], unit: '탈삼진', label: '통산 탈삼진 대기록', leagueWideMin: 1500 },
            { role: '투수', key: 'SV', thresholds: [400, 300, 200], unit: '세이브', label: '통산 세이브 대기록', leagueWideMin: 300 },
          ];
          let milestoneQueued = false;
          for (const pNext of Object.values(next.players)) {
            if (milestoneQueued) break;
            if (pNext.rosterTier !== '1군') continue;
            const pPrev = prev.players[pNext.id];
            if (!pPrev) continue;
            const isMyClub = pNext.teamId === next.playerTeamId;
            const prevDual = pPrev.isTwoWay ? getTwoWayLiveCareerStats(pPrev) : null;
            const nextDual = pNext.isTwoWay ? getTwoWayLiveCareerStats(pNext) : null;
            const prevLive = prevDual ? null : getLiveCareerStats(pPrev);
            const nextLive = nextDual ? null : getLiveCareerStats(pNext);
            for (const spec of milestoneSpecs) {
              if (!pNext.isTwoWay && pNext.role !== spec.role) continue;
              const prevVal =
                spec.role === '타자'
                  ? (prevDual ? prevDual.batting : (prevLive as CareerBatterStats))[spec.key as 'H' | 'HR']
                  : (prevDual ? prevDual.pitching : (prevLive as CareerPitcherStats))[spec.key as 'W' | 'SO' | 'SV'];
              const nextVal =
                spec.role === '타자'
                  ? (nextDual ? nextDual.batting : (nextLive as CareerBatterStats))[spec.key as 'H' | 'HR']
                  : (nextDual ? nextDual.pitching : (nextLive as CareerPitcherStats))[spec.key as 'W' | 'SO' | 'SV'];
              if (!Number.isFinite(prevVal) || !Number.isFinite(nextVal) || nextVal <= prevVal) continue;
              for (const th of spec.thresholds) {
                if (prevVal < th && nextVal >= th && (isMyClub || th >= spec.leagueWideMin)) {
                  const mKey = `milestone-${pNext.id}-${spec.key}-${th}`;
                  if (!played.has(mKey)) {
                    played.add(mKey);
                    queued.push({
                      id: mKey,
                      type: 'MILESTONE_RECORD',
                      playerName: pNext.name,
                      position: pNext.position,
                      teamId: pNext.teamId,
                      milestoneTitle: `KBO 역대 ${spec.label} 달성!`,
                      milestoneValue: `${th.toLocaleString()}${spec.unit}`,
                      detailText: `${next.season}시즌 ${KBO_TEAMS[pNext.teamId].name} 소속으로 통산 ${nextVal.toLocaleString()}${spec.unit} 고지를 돌파했습니다.`,
                    });
                    milestoneQueued = true;
                  }
                  break;
                }
              }
              if (milestoneQueued) break;
            }
          }
        }

        // 8-B. KBO 신인 드래프트 공식 개최일 도달 시 개막 애니메이션 1회 자동 실행 & 드래프트장 자동 이동
        const prevDraftInfo = getRookieDraftScheduleInfo(prev);
        const nextDraftInfo = getRookieDraftScheduleInfo(next);
        const draftOpenKey = `rookie-draft-open-${next.season}-${next.draftState.season}`;
        if (
          !next.draftState.completed &&
          nextDraftInfo.isOpen &&
          !nextDraftInfo.isSpecialOnboardingDraft &&
          (prevDraftInfo.isLockedBeforeDate ||
            (prevDraftInfo.currentDate < nextDraftInfo.scheduledDate &&
              nextDraftInfo.currentDate >= nextDraftInfo.scheduledDate)) &&
          !played.has(draftOpenKey)
        ) {
          played.add(draftOpenKey);
          const draftTeamCount = Math.max(
            10,
            next.draftState.round1DraftOrder?.length ||
              next.draftState.draftOrder?.length ||
              10
          );
          const totalPicks =
            next.draftState.pickSchedule && next.draftState.pickSchedule.length > 0
              ? next.draftState.pickSchedule.length
              : draftTeamCount * 11;
          const firstRoundOrder: TeamId[] = Array.from({ length: draftTeamCount }, (_, idx) =>
            getDraftPickingTeamForSlot(next.draftState, 1, idx + 1)
          );
          const playerFirstRoundPickNo = firstRoundOrder.indexOf(next.playerTeamId) + 1;
          const scoreDraftProspect = (c: (typeof next.draftState.candidates)[number]) => {
            const pot = settings.fogOfWarScouting ? (c.scoutedPotential ?? c.potential) : c.potential;
            const abil = settings.fogOfWarScouting ? (c.scoutedAbility ?? c.ability) : c.ability;
            return pot * 0.65 + abil;
          };
          const topProspects = [...next.draftState.candidates]
            .filter((c) => !c.draftedBy)
            .sort((a, b) => scoreDraftProspect(b) - scoreDraftProspect(a))
            .slice(0, 3)
            .map((c) => ({
              name: c.name,
              position: c.position,
              school: c.school,
              grade: c.scoutGrade ?? 'S',
            }));
          queued.unshift({
            id: draftOpenKey,
            type: 'ROOKIE_DRAFT_OPENING',
            draftSeason: next.draftState.season,
            draftDate: nextDraftInfo.formattedDate,
            playerTeamId: next.playerTeamId,
            playerFirstRoundPickNo,
            firstRoundOrder,
            totalPicks,
            topProspects,
          });
        }

        // 9. 일반 계약 체결 효과음 (대형 FA 애니메이션이 이미 큐에 없는 확정 계약 체결 시 1회)
        const hasMegaFaQueued = queued.some((q) => q.type === 'MEGA_FA_DEAL');
        if (!hasMegaFaQueued) {
          const prevLogIds = new Set((prev.transactionLogs ?? []).map((t) => t.id));
          const newSignLog = (next.transactionLogs ?? []).find(
            (t) =>
              !prevLogIds.has(t.id) &&
              t.teamId === next.playerTeamId &&
              t.type === '계약' &&
              !t.summary.includes('결렬') &&
              !t.summary.includes('거절') &&
              !t.summary.includes('방출')
          );
          if (newSignLog) {
            audioManager.play('contract_sign');
          }
        }
      }

      const finalNext: CareerSave =
        played.size !== (next.playedAnimations?.length ?? 0)
          ? { ...next, playedAnimations: Array.from(played) }
          : next;

      onUpdateCareer(finalNext, backup);

      if (shouldOpenSeasonTransition) {
        setSeasonTransition(shouldOpenSeasonTransition);
      }
      if (queued.length > 0) {
        enqueueEventAnimations(queued);
      }
    },
    [career, onUpdateCareer, enqueueEventAnimations, settings.fogOfWarScouting]
  );

  const [amateurFocus, setAmateurFocus] = useState<{
    subTab: AmateurSubTab;
    overseasId: string | null;
  }>({ subTab: 'prospects', overseasId: null });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGlobalSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleCloseMatchAnim = useCallback(() => {
    setMatchAnimState(null);
  }, []);

  const handleNotify = (msg: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setToast({ text: msg, tone });
  };

  const pendingNewsBadge = useMemo(
    () =>
      (career.clubEvents ?? []).filter((e) => !e.resolved).length +
      (career.complaints ?? []).filter((c) => {
        if (c.resolved) return false;
        const pl = career.players[c.playerId];
        return Boolean(
          pl &&
            pl.teamId === career.playerTeamId &&
            pl.rosterTier !== '은퇴' &&
            pl.rosterTier !== '해외이적' &&
            pl.rosterTier !== 'FA' &&
            pl.rosterTier !== '제외후보'
        );
      }).length +
      (career.coachSwapReports ?? []).filter((r) => !r.applied).length,
    [career.clubEvents, career.complaints, career.coachSwapReports, career.players, career.playerTeamId]
  );
  const pendingIncomingTrades = useMemo(() => getPendingIncomingTradeOffers(career), [career]);
  const activeCoachSwap = useMemo(
    () => (career.coachSwapReports ?? []).find((r) => !r.applied),
    [career.coachSwapReports]
  );
  const ownerEval = useMemo(
    () => career.ownerEval ?? buildInitialOwnerEval(career.playerTeamId, career.season),
    [career.ownerEval, career.playerTeamId, career.season]
  );
  const liveOwnerReport = useMemo(() => computeLiveOwnerEvaluationReport(career), [career]);
  const fanSentiment = career.teams[career.playerTeamId]?.fanSentiment ?? 65;

  const teamInfo = KBO_TEAMS[career.playerTeamId];
  const standings = useMemo(
    () => computeStandings(career.gamesLedger, getActiveTeamIds(career)),
    [career]
  );
  const myStanding = useMemo(
    () => standings.find((r) => r.teamId === career.playerTeamId),
    [standings, career.playerTeamId]
  );
  const teamState = career.teams[career.playerTeamId];

  const myPlayers = useMemo(
    () =>
      Object.values(career.players).filter(
        (p) =>
          p.teamId === career.playerTeamId &&
          p.rosterTier !== '은퇴' &&
          p.rosterTier !== '해외이적' &&
          p.rosterTier !== 'FA' &&
          p.rosterTier !== '제외후보'
      ),
    [career.players, career.playerTeamId]
  );
  const { firstCount, futuresCount, activeCount, injuredList } = useMemo(() => {
    let first = 0;
    let futures = 0;
    let active = 0;
    const injured: typeof myPlayers = [];
    for (const p of myPlayers) {
      if (p.rosterTier === '1군') {
        first++;
        if (p.gameDayActive) active++;
      } else if (p.rosterTier === '2군') {
        futures++;
      }
      if (p.injury) injured.push(p);
    }
    return { firstCount: first, futuresCount: futures, activeCount: active, injuredList: injured };
  }, [myPlayers]);

  const isExpansionSetup = career.phase === 'EXPANSION_SETUP' && Boolean(career.expansion);
  const isOnboarding = [
    'INTRO',
    'STAFF',
    'ROSTER_ANALYSIS',
    'REINFORCEMENT',
    'SPECIAL_DRAFT',
    'OPENING_ROSTER',
  ].includes(career.phase);

  const advancePastByeSeriesIfNeeded = useCallback((sourceCareer: CareerSave): {
    careerAfterBye: CareerSave;
    didDraftJustOpen: boolean;
    advancedBye: boolean;
  } => {
    let cur = sourceCareer;
    let advancedBye = false;
    const wasDraftLocked = getRookieDraftScheduleInfo(sourceCareer).isLockedBeforeDate;
    let guard = 0;
    while (cur.phase === 'REGULAR_SEASON' && cur.currentSeriesIndex < cur.schedule.length && guard < 10) {
      const activeSeries = cur.schedule[cur.currentSeriesIndex];
      const hasMyMatch = activeSeries?.matchups.some(
        (m) => m.away === cur.playerTeamId || m.home === cur.playerTeamId
      );
      if (hasMyMatch) break;
      cur = simulateNextRegularSeries(cur).nextCareer;
      advancedBye = true;
      guard += 1;
      if (wasDraftLocked && getRookieDraftScheduleInfo(cur).isOpen) {
        return { careerAfterBye: cur, didDraftJustOpen: true, advancedBye };
      }
    }
    return {
      careerAfterBye: cur,
      didDraftJustOpen: wasDraftLocked && getRookieDraftScheduleInfo(cur).isOpen,
      advancedBye,
    };
  }, []);

  const runRegularGameNow = useCallback(
    (sourceCareer: CareerSave, lockedPlan?: LockedGameLineupPlan) => {
      try {
        setActionError(null);
        setReturnToPreGame(false);
        const wasDraftLocked = getRookieDraftScheduleInfo(sourceCareer).isLockedBeforeDate;
        const byeRes = advancePastByeSeriesIfNeeded(sourceCareer);
        if (
          byeRes.didDraftJustOpen ||
          byeRes.careerAfterBye.phase !== 'REGULAR_SEASON' ||
          byeRes.careerAfterBye.currentSeriesIndex >= byeRes.careerAfterBye.schedule.length
        ) {
          applyCareerUpdate(byeRes.careerAfterBye, sourceCareer);
          if (!byeRes.didDraftJustOpen) {
            setActiveTab('report');
          }
          return;
        }
        const { nextCareer, backupSnapshot } = simulateNextRegularGame(byeRes.careerAfterBye, { lockedPlan });
        const didDraftJustOpen =
          wasDraftLocked && getRookieDraftScheduleInfo(nextCareer).isOpen;
        applyCareerUpdate(nextCareer, byeRes.advancedBye ? sourceCareer : backupSnapshot);
        if (!didDraftJustOpen) {
          const newGames = nextCareer.lastSeriesReport?.playerTeamGames ?? [];
          if (newGames.length > 0) {
            setMatchAnimState({
              title: nextCareer.lastSeriesReport?.title || `${nextCareer.season} 정규시즌 1경기 결과`,
              games: newGames,
              allowSweepBanner: false,
            });
          }
          setActiveTab('report');
        }
      } catch (err) {
        setActionError(err instanceof Error ? err.message : '1경기 진행 오류');
      }
    },
    [advancePastByeSeriesIfNeeded, applyCareerUpdate, setActiveTab]
  );

  const runRegularSeriesNow = useCallback(
    (sourceCareer: CareerSave, lockedPlan?: LockedGameLineupPlan) => {
      try {
        setActionError(null);
        setReturnToPreGame(false);
        const wasDraftLocked = getRookieDraftScheduleInfo(sourceCareer).isLockedBeforeDate;
        const byeRes = advancePastByeSeriesIfNeeded(sourceCareer);
        if (
          byeRes.didDraftJustOpen ||
          byeRes.careerAfterBye.phase !== 'REGULAR_SEASON' ||
          byeRes.careerAfterBye.currentSeriesIndex >= byeRes.careerAfterBye.schedule.length
        ) {
          applyCareerUpdate(byeRes.careerAfterBye, sourceCareer);
          if (!byeRes.didDraftJustOpen) {
            setActiveTab('report');
          }
          return;
        }
        const { nextCareer, backupSnapshot } = simulateNextRegularSeries(byeRes.careerAfterBye, { lockedPlan });
        const didDraftJustOpen =
          wasDraftLocked && getRookieDraftScheduleInfo(nextCareer).isOpen;
        applyCareerUpdate(nextCareer, byeRes.advancedBye ? sourceCareer : backupSnapshot);
        if (!didDraftJustOpen) {
          const newGames = nextCareer.lastSeriesReport?.playerTeamGames ?? [];
          if (newGames.length > 0) {
            setMatchAnimState({
              title: nextCareer.lastSeriesReport?.title || `${nextCareer.season} 정규시즌 3연전 결과`,
              games: newGames,
              allowSweepBanner: Boolean(
                nextCareer.lastSeriesReport?.seriesFeedback?.summary?.includes('스윕')
              ),
            });
          }
          setActiveTab('report');
        }
      } catch (err) {
        setActionError(err instanceof Error ? err.message : '경기 진행 오류');
      }
    },
    [advancePastByeSeriesIfNeeded, applyCareerUpdate, setActiveTab]
  );

  const openPreGameAnalysis = useCallback(
    (mode: 'game' | 'series' | 'postseason') => {
      setActionError(null);
      setReturnToPreGame(false);
      setPendingMatchMode(mode);
      setActiveTab('pregame');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [setActiveTab]
  );

  const handleSimulateNextGame = () => {
    const hasUpcomingPlayerGame = Boolean(
      career.phase === 'REGULAR_SEASON' &&
        findNextRegularSeriesForTeam(career.schedule, career.currentSeriesIndex, career.playerTeamId)
    );
    if (hasUpcomingPlayerGame) {
      openPreGameAnalysis('game');
      return;
    }
    runRegularSeriesNow(career);
  };

  const handleSimulateNextSeries = () => {
    const hasUpcomingPlayerGame = Boolean(
      career.phase === 'REGULAR_SEASON' &&
        findNextRegularSeriesForTeam(career.schedule, career.currentSeriesIndex, career.playerTeamId)
    );
    if (hasUpcomingPlayerGame) {
      openPreGameAnalysis('series');
      return;
    }
    runRegularSeriesNow(career);
  };

  const handleCompleteEventAnim = useCallback(
    (eventId: string) => {
      setEventAnimQueue((prev) => prev.filter((item) => item.id !== eventId));
      if (eventId.startsWith('rookie-draft-open-')) {
        setMatchAnimState(null);
        setDraftFocusNonce((n) => n + 1);
        setActiveTab('draft');
        setToast({
          text: `${career.draftState.season} KBO 신인 드래프트가 공식 개막되었습니다! 지명을 진행해 주세요.`,
          tone: 'success',
        });
      }
    },
    [career.draftState.season, setActiveTab]
  );

  const draftScheduleInfo = useMemo(() => getRookieDraftScheduleInfo(career), [career]);
  const isRookieDraftOpenLive = draftScheduleInfo.isOpen && !career.draftState.completed;

  // 이전 연도 드래프트가 완료 상태로 남아 있는 세이브도 매년 9월 개막 전에 차기 드래프트 보드를 자동 준비
  useEffect(() => {
    if (!career.draftState?.completed || career.draftState.season > career.season) return;
    const synced = syncUpcomingSeasonDraftState(career);
    if (synced.upgraded) {
      onUpdateCareer(synced.nextCareer);
    }
  }, [career, onUpdateCareer]);
  const offseasonReadiness = useMemo(() => getOffseason8StepReadiness(career), [career]);
  const isAwardsCeremonyPending = career.pendingAwardsCeremonySeason === career.season;

  const runPostseasonGameNow = useCallback(
    (sourceCareer: CareerSave, lockedPlan?: LockedGameLineupPlan) => {
      try {
        setActionError(null);
        setReturnToPreGame(false);
        const { nextCareer, backupSnapshot } = simulateNextPostseasonGame(sourceCareer, { lockedPlan });
        applyCareerUpdate(nextCareer, backupSnapshot);
        const latestPsGame = nextCareer.lastSeriesReport?.allGamesInWindow?.[0];
        if (latestPsGame) {
          setMatchAnimState({
            title: nextCareer.lastSeriesReport?.title || `${nextCareer.season} 포스트시즌 경기 결과`,
            games: [latestPsGame],
            allowSweepBanner: false,
          });
        }
        if (
          nextCareer.phase === 'OFFSEASON' &&
          nextCareer.pendingAwardsCeremonySeason === nextCareer.season &&
          !(nextCareer.postseason.championEvent && !nextCareer.postseason.championEvent.acknowledged)
        ) {
          setActiveTab('awards');
        } else {
          setActiveTab('postseason');
        }
      } catch (err) {
        setActionError(err instanceof Error ? err.message : '포스트시즌 진행 오류');
      }
    },
    [applyCareerUpdate, setActiveTab]
  );

  /** 실시간 중계(감독 모드)로 다음 1경기 시작 — 사용자 구단 경기가 없으면 일반 진행으로 대체 */
  const startLiveGame = useCallback(
    (sourceCareer: CareerSave, lockedPlan?: LockedGameLineupPlan, seriesMode = false) => {
      try {
        setActionError(null);
        setReturnToPreGame(false);
        if (sourceCareer.phase === 'POSTSEASON') {
          const prepared = prepareLiveUserGame(sourceCareer, { lockedPlan });
          if (!prepared) {
            runPostseasonGameNow(sourceCareer, lockedPlan);
            return;
          }
          setLiveSession({
            prepared,
            sourceCareer,
            baseCareer: sourceCareer,
            advancedBye: false,
            wasDraftLocked: false,
            lockedPlan,
          });
          return;
        }
        const wasDraftLocked = getRookieDraftScheduleInfo(sourceCareer).isLockedBeforeDate;
        const byeRes = advancePastByeSeriesIfNeeded(sourceCareer);
        if (
          byeRes.didDraftJustOpen ||
          byeRes.careerAfterBye.phase !== 'REGULAR_SEASON' ||
          byeRes.careerAfterBye.currentSeriesIndex >= byeRes.careerAfterBye.schedule.length
        ) {
          if (seriesMode) runRegularSeriesNow(sourceCareer, lockedPlan);
          else runRegularGameNow(sourceCareer, lockedPlan);
          return;
        }
        const prepared = prepareLiveUserGame(byeRes.careerAfterBye, { lockedPlan });
        if (!prepared) {
          if (seriesMode) runRegularSeriesNow(sourceCareer, lockedPlan);
          else runRegularGameNow(sourceCareer, lockedPlan);
          return;
        }
        const base = byeRes.careerAfterBye;
        const curSeries = base.schedule[base.currentSeriesIndex];
        setLiveSession({
          prepared,
          sourceCareer,
          baseCareer: base,
          advancedBye: byeRes.advancedBye,
          wasDraftLocked,
          lockedPlan,
          series:
            seriesMode && curSeries
              ? {
                  seriesIndex: base.currentSeriesIndex,
                  gameNo: (curSeries.completedRounds ?? 0) + 1,
                  totalGames: Math.max(1, curSeries.dates.length),
                }
              : undefined,
        });
      } catch (err) {
        setActionError(err instanceof Error ? err.message : '실시간 중계 준비 오류');
      }
    },
    [advancePastByeSeriesIfNeeded, runPostseasonGameNow, runRegularGameNow, runRegularSeriesNow]
  );

  /** 중계 종료 → 결과를 시즌 기록에 반영 (다른 구단 경기는 평소처럼 함께 진행) */
  const finishLiveGame = useCallback(
    (result: RealisticGameSimResult, next: LiveFinishAction = 'report') => {
      const session = liveSession;
      if (!session) return;
      setLiveSession(null);
      try {
        const { nextCareer, backupSnapshot } = applyLiveUserGameResult(session.baseCareer, result, {
          lockedPlan: session.lockedPlan,
        });
        applyCareerUpdate(nextCareer, session.advancedBye ? session.sourceCareer : backupSnapshot);
        // 시리즈 진행 모드: 같은 시리즈에 남은 경기가 있으면 다음 경기 중계 또는 빠른 진행
        const seriesContinues =
          Boolean(session.series) &&
          (next === 'next' || next === 'quick') &&
          nextCareer.phase === 'REGULAR_SEASON' &&
          nextCareer.currentSeriesIndex === session.series!.seriesIndex &&
          !(session.wasDraftLocked && getRookieDraftScheduleInfo(nextCareer).isOpen);
        if (seriesContinues) {
          if (next === 'next') {
            setToast({
              text: `${session.series!.gameNo}차전 결과 반영 완료 · ${session.series!.gameNo + 1}차전 중계를 시작합니다.`,
              tone: 'success',
            });
            startLiveGame(nextCareer, undefined, true);
          } else {
            runRegularSeriesNow(nextCareer);
          }
          return;
        }
        if (nextCareer.phase === 'OFFSEASON' && session.baseCareer.phase === 'POSTSEASON') {
          setActiveTab(
            nextCareer.pendingAwardsCeremonySeason === nextCareer.season &&
              !(nextCareer.postseason.championEvent && !nextCareer.postseason.championEvent.acknowledged)
              ? 'awards'
              : 'postseason'
          );
        } else if (session.baseCareer.phase === 'POSTSEASON') {
          setActiveTab('postseason');
        } else if (!(session.wasDraftLocked && getRookieDraftScheduleInfo(nextCareer).isOpen)) {
          setActiveTab('report');
        }
        setToast({ text: '실시간 중계 경기 결과가 시즌 기록에 반영되었습니다.', tone: 'success' });
      } catch (err) {
        setActionError(err instanceof Error ? err.message : '중계 결과 반영 오류');
      }
    },
    [liveSession, applyCareerUpdate, setActiveTab, startLiveGame, runRegularSeriesNow]
  );

  const handleSimulatePostseason = () => {
    const curPs = career.postseason.currentSeries;
    if (
      career.phase === 'POSTSEASON' &&
      curPs &&
      !curPs.winnerTeam &&
      (curPs.higherSeedTeam === career.playerTeamId || curPs.lowerSeedTeam === career.playerTeamId)
    ) {
      openPreGameAnalysis('postseason');
      return;
    }
    runPostseasonGameNow(career);
  };

  const handleAcknowledgeChampion = () => {
    const nextCareer = acknowledgeChampionEvent(career);
    applyCareerUpdate(nextCareer);
    if (nextCareer.pendingAwardsCeremonySeason === nextCareer.season) {
      setActiveTab('awards');
    }
  };

  const isRolledOverOffseason =
    career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season;
  const targetOpeningSeason = isRolledOverOffseason ? career.season : career.season + 1;

  const handleEnterNextSeasonOffseason = () => {
    if (career.pendingAwardsCeremonySeason === career.season) {
      setActiveTab('awards');
      handleNotify(
        `${career.season} KBO 공식 시상식을 먼저 확인 완료한 뒤 ${career.season + 1}시즌으로 전환해 주세요.`,
        'info'
      );
      return;
    }
    try {
      setActionError(null);
      const { nextCareer, backupSnapshot } = enterNextSeasonOffseason(career);
      applyCareerUpdate(nextCareer, backupSnapshot);
      setActiveTab('offseason');
      handleNotify(
        `${nextCareer.season}시즌으로 전환되었습니다! ${nextCareer.season} 오프시즌 단장실 업무를 진행해 주세요.`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '다음 시즌 전환 오류';
      setActionError(msg);
      handleNotify(msg, 'error');
    }
  };

  const handleOpenStep8Approval = () => {
    if (career.pendingAwardsCeremonySeason === career.season) {
      setActiveTab('awards');
      handleNotify(
        `${career.season} KBO 공식 시상식을 먼저 확인 완료한 뒤 오프시즌 단장실로 이동해 주세요.`,
        'info'
      );
      return;
    }
    if (!offseasonReadiness.canApproveNextSeason) {
      setActiveTab('offseason');
      handleNotify(
        `필수 오프시즌 업무(${offseasonReadiness.requiredCompletedCount}/${offseasonReadiness.requiredTotalCount})를 먼저 완료해야 ${targetOpeningSeason}시즌 개막 승인이 가능합니다.`,
        'info'
      );
      return;
    }
    try {
      setActionError(null);
      const { nextCareer, backupSnapshot } = approveAndStartNextSeasonFromOffseason(career);
      applyCareerUpdate(nextCareer, backupSnapshot);
      setActiveTab('home');
      handleNotify(
        `${nextCareer.season} KBO 정규시즌 개막을 승인했습니다!`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '다음 시즌 개막 승인 오류';
      setActionError(msg);
      handleNotify(msg, 'error');
    }
  };

  const handleQuickApplyCoachSwap = (reportId: string) => {
    try {
      const { nextCareer, backupSnapshot } = applyCoachSwapRecommendation(career, reportId);
      applyCareerUpdate(nextCareer, backupSnapshot);
      handleNotify('코치 추천 로스터 교체를 즉시 적용했습니다.', 'success');
    } catch (err) {
      handleNotify(err instanceof Error ? err.message : '교체 적용 실패', 'error');
    }
  };

  const handleOffseasonStepClick = (step: OffseasonStep) => {
    try {
      const { nextCareer, backupSnapshot } = advanceOffseasonStep(career, step);
      applyCareerUpdate(nextCareer, backupSnapshot);
      if (step === 'AWARDS_AND_EVAL') setActiveTab('draft');
      else if (step === 'DOMESTIC_CONTRACTS') {
        setContractsSubTab('contracts');
        setActiveTab('contracts');
      } else if (step === 'FOREIGN_MARKET') {
        setContractsSubTab('foreign');
        setActiveTab('contracts');
      } else if (step === 'ROOKIE_DRAFT') {
        setActiveTab('draft');
      }
    } catch (err) {
      handleNotify(err instanceof Error ? err.message : '오프시즌 단계 전환 실패', 'error');
    }
  };

  const handleRecommendationClick = (rec: GmRecommendationItem) => {
    if (rec.targetTab === 'transactions') {
      setContractsSubTab(rec.id === 'rec-foreign-slot' ? 'foreign' : 'contracts');
      setActiveTab('contracts');
    } else if (rec.targetTab === 'reports') {
      setActiveTab('report');
    } else if (rec.targetTab === 'leaders') {
      setStandingsSubTab('leaders');
      setActiveTab('standings');
    } else {
      if (rec.targetTab === 'standings') setStandingsSubTab('standings');
      setActiveTab(rec.targetTab);
    }
  };

  const nextPlayerSeriesInfo =
    career.phase === 'REGULAR_SEASON'
      ? findNextRegularSeriesForTeam(career.schedule, career.currentSeriesIndex, career.playerTeamId)
      : null;
  const nextSeries = nextPlayerSeriesInfo?.series ?? career.schedule[career.currentSeriesIndex];
  const nextOpponentTeamId = nextPlayerSeriesInfo?.opponentTeamId ?? null;
  const nextOpponent = nextPlayerSeriesInfo
    ? `${KBO_TEAMS[nextPlayerSeriesInfo.opponentTeamId]?.shortName ?? nextPlayerSeriesInfo.opponentTeamId} (${nextPlayerSeriesInfo.isHome ? '홈' : '원정'})`
    : null;
  const isCurrentSeriesBye = Boolean(nextPlayerSeriesInfo?.isPrecededByByeSeries);
  const myNextStarterId =
    teamState.rotationOrder.length > 0
      ? teamState.rotationOrder[teamState.nextStarterIdx % teamState.rotationOrder.length]
      : null;
  const oppNextStarterId =
    nextOpponentTeamId && career.teams[nextOpponentTeamId]?.rotationOrder.length > 0
      ? career.teams[nextOpponentTeamId].rotationOrder[
          career.teams[nextOpponentTeamId].nextStarterIdx %
            career.teams[nextOpponentTeamId].rotationOrder.length
        ]
      : null;
  const myNextStarter = myNextStarterId ? career.players[myNextStarterId] : null;
  const oppNextStarter = oppNextStarterId ? career.players[oppNextStarterId] : null;
  const nextRivalryProfile = useMemo(
    () =>
      career.phase === 'REGULAR_SEASON' && nextOpponentTeamId
        ? getRivalryEffectProfile(career, career.playerTeamId, nextOpponentTeamId)
        : null,
    [career, nextOpponentTeamId]
  );
  const isHomeTab = activeTab === 'home';
  const myRivalries = useMemo(
    () => (isHomeTab ? getTeamRivalries(career, career.playerTeamId) : []),
    [career, isHomeTab]
  );

  const gmRecommendations = useMemo(
    () => (isHomeTab && !isOnboarding ? getClubGmRecommendations(career) : []),
    [career, isHomeTab, isOnboarding]
  );
  const nationalDutyMyPlayers = useMemo(
    () => myPlayers.filter((p) => isPlayerOnNationalTeamDuty(p, career.gamesPlayed)),
    [myPlayers, career.gamesPlayed]
  );
  const managerPreGameRec = useMemo(
    () =>
      isHomeTab && !isOnboarding && career.phase === 'REGULAR_SEASON' && career.gamesPlayed < career.totalRegularGames
        ? getManagerPreGameRecommendation(career)
        : null,
    [career, isHomeTab, isOnboarding]
  );
  const coachFormRecs = useMemo(
    () =>
      isHomeTab && !isOnboarding && career.phase === 'REGULAR_SEASON'
        ? getCoachFormLineupRecommendations(career)
        : [],
    [career, isHomeTab, isOnboarding]
  );
  const coachDevAdvice = useMemo(
    () =>
      isHomeTab && !isOnboarding && (career.gamesPlayed <= 12 || career.phase === 'OFFSEASON')
        ? getCoachDevelopmentalRecommendations(career, {
            fogOfWarScouting: settings.fogOfWarScouting,
          })
        : null,
    [career, isHomeTab, isOnboarding, settings.fogOfWarScouting]
  );
  const championHistory = useMemo(
    () => normalizeChampionHistory(career.championHistory),
    [career.championHistory]
  );
  const latestSimulatedChampion = championHistory.find((c) => !c.isHistoricalBaseline);
  const defendingBaselineChampion = championHistory.find((c) => c.isHistoricalBaseline);
  const activeChampionEvent =
    career.postseason.championEvent && !career.postseason.championEvent.acknowledged
      ? career.postseason.championEvent
      : null;

  const activeChampionCinematicData = useMemo(() => {
    if (replayChampionCinematic) return replayChampionCinematic;
    if (!activeChampionEvent) return null;
    return buildChampionshipCinematicData(career, { championEvent: activeChampionEvent });
  }, [replayChampionCinematic, activeChampionEvent, career]);

  // 한국시리즈 우승 시네마틱이 대기/재생 중일 때는 시상식(MVP·신인왕·골든글러브) 애니메이션이 먼저 가로채지 못하도록 엄격히 보류
  const hasPendingChampionCinematic = Boolean(
    activeChampionCinematicData && !seasonTransition
  );

  const showMatchAnim = Boolean(
    matchAnimState &&
      !seasonTransition &&
      !replayChampionCinematic &&
      (hasPendingChampionCinematic || eventAnimQueue.length === 0)
  );

  const showChampionCinematic = Boolean(
    activeChampionCinematicData &&
      !seasonTransition &&
      (Boolean(replayChampionCinematic) || !matchAnimState)
  );

  const showEventAnim = Boolean(
    eventAnimQueue.length > 0 &&
      !seasonTransition &&
      !hasPendingChampionCinematic &&
      !showMatchAnim
  );
  const activeEventAnim = showEventAnim ? eventAnimQueue[0] : null;
  const activeRetiredCeremonyData = useMemo(() => {
    if (!activeEventAnim || activeEventAnim.type !== 'RETIRED_NUMBER_CEREMONY') return null;
    return buildRetiredNumberCeremonyData(career, {
      teamId: activeEventAnim.teamId,
      uniformNumber: activeEventAnim.uniformNumber,
      playerName: activeEventAnim.playerName,
      position: activeEventAnim.position,
      retiredSeason: activeEventAnim.retiredSeason,
      careerSummary: activeEventAnim.careerSummary,
      stadiumName: activeEventAnim.stadiumName,
    });
  }, [activeEventAnim, career]);

  const currentCalendarDate = useMemo(() => getCurrentCareerDate(career), [career]);
  const tradeWindow = useMemo(() => getTradeWindowStatus(career), [career]);
  const myTeamObj = career.teams[career.playerTeamId];
  const actingCaptainPlayer = myTeamObj?.leadership?.actingCaptainPlayerId
    ? career.players[myTeamObj.leadership.actingCaptainPlayerId]
    : null;
  const actingManagerCoach = (career.coaches?.[career.playerTeamId] ?? []).find(
    (c) => c.role === '감독' && c.isActingManager
  );

  const handleQuickSave = () => {
    const { ok, savedCareer } = saveManualCareer(career);
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (ok) {
      onRefreshSavedCareers?.();
      setQuickSaveDone(true);
      window.setTimeout(() => setQuickSaveDone(false), 2000);
    }
    handleNotify(
      ok
        ? `수동 저장 슬롯 [${savedCareer.label}]에 즉시 저장했습니다 (${hhmm}).`
        : getLastSaveError() ??
            '브라우저 저장 공간이 부족합니다. 기존 세이브 데이터는 안전하게 보호되었습니다.',
      ok ? 'success' : 'error'
    );
  };

  const handleQuickExportSave = () => {
    try {
      const result = downloadCareerSaveJson(career);
      handleNotify(
        `세이브 파일 ${result.filename} (${result.formattedSize})을 내보냈습니다.`,
        'success'
      );
    } catch (err) {
      handleNotify(
        err instanceof Error ? err.message : '세이브 파일 내보내기에 실패했습니다.',
        'error'
      );
    }
  };

  const secondaryMobileAlertCount =
    pendingNewsBadge +
    (isRookieDraftOpenLive ? 1 : 0) +
    (isAwardsCeremonyPending ? 1 : 0);
  const totalMobileAlertCount = secondaryMobileAlertCount + pendingIncomingTrades.length;

  return (
    <div className="min-h-screen bg-slate-100/80 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Club Color Identity Accent Stripe (#4) */}
      <div className="h-1 w-full team-banner-grad shrink-0" />
      {isMobileUi ? (
        <MobileDashboardHeader
          career={career}
          teamName={teamInfo.name}
          teamShortName={teamInfo.shortName}
          currentCalendarDate={currentCalendarDate}
          myStanding={myStanding}
          nextSeriesLength={nextSeries?.dates.length ?? 3}
          isAwardsCeremonyPending={isAwardsCeremonyPending}
          isRolledOverOffseason={isRolledOverOffseason}
          offseasonReadiness={offseasonReadiness}
          targetOpeningSeason={targetOpeningSeason}
          quickSaveDone={quickSaveDone}
          totalMenuAlertCount={totalMobileAlertCount}
          onSimulateNextGame={handleSimulateNextGame}
          onSimulateNextSeries={handleSimulateNextSeries}
          onSimulatePostseason={handleSimulatePostseason}
          onEnterNextSeasonOffseason={handleEnterNextSeasonOffseason}
          onOpenStep8Approval={handleOpenStep8Approval}
          onSelectTab={(tabId) => setActiveTab(tabId as NavTab)}
          onQuickSave={handleQuickSave}
          onOpenSearch={() => setGlobalSearchOpen(true)}
          onOpenMenu={() => setMobileMenuOpen(true)}
        />
      ) : (
      /* 3-Zone Top Bar (Desktop / Online UI — unchanged) */
      <header className="sticky top-0 z-30 h-15 border-b border-slate-200/90 dark:border-slate-800/90 bg-white/98 dark:bg-slate-900/98 kbo-club-ambient-header shadow-[0_1px_8px_rgba(15,23,42,0.04)] dark:shadow-[0_1px_12px_rgba(0,0,0,0.35)] px-4 flex items-center justify-between gap-3">
        {/* Left: In-Game Date + Team & Save Identity */}
        <div className="flex items-center gap-3 min-w-0 overflow-hidden">
          <div
            className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/70 shrink-0"
            title={`${currentCalendarDate.koreanFullDate} · ${currentCalendarDate.phaseLabel}`}
          >
            <CalendarDays className="w-3.5 h-3.5 team-accent-text shrink-0" />
            <div className="leading-tight">
              <div className="text-[11px] font-extrabold font-mono-stats text-slate-900 dark:text-white tracking-tight">
                {currentCalendarDate.displayDate}
              </div>
              <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                {currentCalendarDate.phaseLabel}
              </div>
            </div>
          </div>

          <TeamLogo teamId={career.playerTeamId} size="sm" />
          <div className="min-w-0">
            <div className="text-sm font-extrabold truncate flex items-center gap-1.5 tracking-tight">
              <span>{teamInfo.name}</span>
              <ChampionshipBadge count={getClubTitleCount(career, career.playerTeamId)} />
              <span className="text-[11px] font-mono-stats font-bold px-1.5 py-px rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                {career.season}
              </span>
              {actingManagerCoach && (
                <span className="hidden sm:inline text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                  감독대행 {actingManagerCoach.name}
                </span>
              )}
              {actingCaptainPlayer && (
                <span className="hidden md:inline text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30">
                  임시주장 {actingCaptainPlayer.name}
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-stats truncate flex items-center gap-1.5 mt-0.5">
              <span className="font-bold text-slate-700 dark:text-slate-200">
                <AnimatedNumber value={myStanding?.wins ?? 0} />승{' '}
                <AnimatedNumber value={myStanding?.losses ?? 0} />패
                {myStanding && myStanding.draws > 0 ? ` ${myStanding.draws}무` : ''}
              </span>
              <span className="opacity-40">·</span>
              <span>
                <AnimatedNumber value={career.gamesPlayed} />/{career.totalRegularGames}G
              </span>
              <span className="opacity-40">·</span>
              <span className="font-semibold team-accent-text">
                {myStanding?.games ? `리그 ${myStanding.isTied ? '공동 ' : ''}${myStanding.rank}위` : '개막 대기'}
              </span>
            </div>
          </div>
        </div>

        {/* Center/Right: Primary Advance CTA + Utility Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {career.phase === 'REGULAR_SEASON' && career.gamesPlayed < career.totalRegularGames && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleSimulateNextGame}
                className="px-3 py-1.5 text-xs font-bold rounded border team-accent-border team-accent-text team-accent-soft flex items-center gap-1 transition-colors"
                title="정규시즌 1경기씩 진행"
              >
                <Play className="w-3 h-3" />
                <span>1경기 진행</span>
              </button>
              <button
                type="button"
                onClick={handleSimulateNextSeries}
                className="px-3.5 py-1.5 text-xs font-bold rounded team-accent-bg flex items-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" />
                <span>다음 {nextSeries?.dates.length ?? 3}연전 진행</span>
              </button>
            </div>
          )}
          {career.phase === 'REGULAR_SEASON' && career.gamesPlayed >= career.totalRegularGames && (
            <button
              type="button"
              onClick={handleSimulateNextGame}
              className="px-3.5 py-1.5 text-xs font-bold rounded team-accent-bg flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              <span>정규시즌 마감 · 포스트시즌 진입</span>
            </button>
          )}
          {career.phase === 'POSTSEASON' && career.postseason.currentSeries && (
            <button
              type="button"
              onClick={handleSimulatePostseason}
              className="px-3.5 py-1.5 text-xs font-bold rounded team-accent-btn flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5" />
              <span>PS 1경기 진행</span>
            </button>
          )}
          {career.phase === 'OFFSEASON' && (
            <div className="flex items-center gap-1.5">
              {isAwardsCeremonyPending ? (
                <button
                  type="button"
                  onClick={() => setActiveTab('awards')}
                  className="px-3.5 py-1.5 text-xs font-black rounded bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>{career.season} KBO 시상식 입장</span>
                </button>
              ) : !isRolledOverOffseason ? (
                <button
                  type="button"
                  onClick={handleEnterNextSeasonOffseason}
                  className="px-3.5 py-1.5 text-xs font-black rounded bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>{career.season + 1}시즌 전환 · 오프시즌 단장실</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveTab('offseason')}
                    className="px-2.5 py-1.5 text-xs font-bold rounded border team-accent-border team-accent-text team-accent-soft flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <CalendarDays className="w-3.5 h-3.5" />
                    <span>
                      {career.season} 오프시즌 단장실 ({offseasonReadiness.requiredCompletedCount}/{offseasonReadiness.requiredTotalCount})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenStep8Approval}
                    className={`px-3.5 py-1.5 text-xs font-bold rounded flex items-center gap-1.5 transition-colors cursor-pointer ${
                      offseasonReadiness.canApproveNextSeason
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700'
                    }`}
                    title={
                      offseasonReadiness.canApproveNextSeason
                        ? `모든 필수 오프시즌 업무 완료 — ${targetOpeningSeason}시즌 개막 승인 가능`
                        : `모든 필수 오프시즌 업무를 완료해야 ${targetOpeningSeason}시즌을 개막할 수 있습니다`
                    }
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                    <span>{targetOpeningSeason}시즌 개막 승인</span>
                  </button>
                </>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setGlobalSearchOpen(true)}
            className="px-2.5 py-1.5 text-xs font-semibold rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
            title="전체 구단 선수 통합 검색 (Ctrl+K)"
          >
            <Search className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
            <span className="hidden min-[1400px]:inline">선수 검색</span>
          </button>

          <button
            type="button"
            onClick={() => setCompareModal({ open: true, leftId: null })}
            className="px-2.5 py-1.5 text-xs font-semibold rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
            title="전체 구단 선수 1:1 정밀 비교"
          >
            <Scale className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span className="hidden min-[1400px]:inline">1:1 비교</span>
          </button>

          {settings.fogOfWarScouting && (
            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className="px-2 py-1.5 text-[11px] font-bold rounded border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 flex items-center gap-1 cursor-pointer"
              title="리얼 스카우팅(안개) 모드 활성화 중 — 클릭하여 설정 이동"
            >
              <span>안개 스카우팅 ON</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const { ok, savedCareer } = saveManualCareer(career);
              const now = new Date();
              const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
              if (ok) {
                onRefreshSavedCareers?.();
                setQuickSaveDone(true);
                window.setTimeout(() => setQuickSaveDone(false), 2000);
              }
              handleNotify(
                ok
                  ? `수동 저장 슬롯 [${savedCareer.label}]에 즉시 저장했습니다 (${hhmm}).`
                  : getLastSaveError() ??
                      '브라우저 저장 공간이 부족합니다. 기존 세이브 데이터는 안전하게 보호되었습니다.',
                ok ? 'success' : 'error'
              );
            }}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded border flex items-center gap-1 cursor-pointer transition-colors ${
              quickSaveDone
                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="즉시 빠른 저장"
          >
            <Save className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span className="hidden min-[1400px]:inline">{quickSaveDone ? '저장됨 ✓' : '빠른 저장'}</span>
          </button>

          <button
            type="button"
            onClick={handleQuickExportSave}
            className="px-2.5 py-1.5 text-xs font-semibold rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer transition-colors"
            title="현재 세이브를 .json 파일로 내보내기"
          >
            <Upload className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
            <span className="hidden min-[1400px]:inline">내보내기</span>
          </button>

          <BgmMiniControls variant="bordered" />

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
            className="p-2 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            title={audioSettings.masterEnabled ? '사운드 음소거 (우측 설정에서 음량 조절)' : '사운드 켜기'}
            aria-label={audioSettings.masterEnabled ? '사운드 음소거' : '사운드 켜기'}
          >
            {audioSettings.masterEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setSoundModalOpen(true)}
            className="px-2 py-1.5 text-xs font-semibold rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 hidden sm:inline-flex items-center gap-1"
            title="사운드 환경설정 및 미리 듣기"
          >
            <span>사운드</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateSettings({
                ...settings,
                theme: settings.theme === 'dark' ? 'light' : 'dark',
              })
            }
            className="p-2 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="테마 전환"
          >
            {settings.theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={onExitToTitle}
            className="px-2.5 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
            title="타이틀 화면으로"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden min-[1400px]:inline">시작 화면</span>
          </button>
        </div>
      </header>
      )}

      {/* Main Layout: Dedicated Left Sidebar (Desktop) + Work Canvas */}
      <div className="flex-1 flex max-w-[1440px] w-full mx-auto">
        {!isMobileUi && (
        <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-3 space-y-2.5 lg:sticky lg:top-14 lg:max-h-[calc(100vh-3.5rem)] lg:overflow-y-auto">
          {NAV_SECTIONS.map((sec) => {
            const groupsInSec = NAV_GROUPS.filter((g) => g.section === sec);
            return (
              <div key={sec} className="space-y-0.5">
                <div className="px-2.5 pb-0.5 text-[10px] font-bold tracking-wider text-slate-400 dark:text-slate-500 uppercase">
                  {sec}
                </div>
                {groupsInSec.map((grp) => {
                  const Icon = grp.icon;
                  const active = activeGroup.id === grp.id;
                  const subCount = grp.tabs.length;
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={() => handleSelectNavGroup(grp)}
                      title={subCount > 1 ? grp.tabs.map((t) => t.label).join(' · ') : grp.label}
                      className={`w-full px-3 py-1.5 rounded-md text-xs font-semibold flex items-center justify-between gap-2 transition-all ${
                        active
                          ? 'team-accent-bg kbo-club-nav-active'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{grp.label}</span>
                      </span>
                      <span className="flex items-center gap-1 shrink-0">
                        {grp.id === 'season' && career.phase === 'POSTSEASON' && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              active ? 'bg-white/25 text-white' : 'bg-amber-500 text-slate-950'
                            }`}
                          >
                            PS
                          </span>
                        )}
                        {grp.id === 'prospects' && isRookieDraftOpenLive && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold animate-pulse ${
                              active ? 'bg-white/25 text-white' : 'bg-emerald-500 text-white'
                            }`}
                          >
                            개막
                          </span>
                        )}
                        {grp.id === 'records' && isAwardsCeremonyPending && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              active ? 'bg-white/25 text-white' : 'bg-amber-500 text-slate-950'
                            }`}
                          >
                            진행
                          </span>
                        )}
                        {grp.id === 'frontOffice' && career.phase === 'OFFSEASON' && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono-stats font-bold ${
                              active
                                ? 'bg-white/25 text-white'
                                : offseasonReadiness.canApproveNextSeason
                                  ? 'bg-emerald-600 text-white'
                                  : 'team-accent-badge'
                            }`}
                          >
                            {offseasonReadiness.requiredCompletedCount}/{offseasonReadiness.requiredTotalCount}
                          </span>
                        )}
                        {grp.id === 'frontOffice' && pendingIncomingTrades.length > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono-stats font-bold ${
                              active ? 'bg-white/20 text-white' : 'bg-indigo-600 text-white'
                            }`}
                          >
                            {pendingIncomingTrades.length}
                          </span>
                        )}
                        {grp.id === 'leagueOps' && pendingNewsBadge > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-mono-stats font-bold ${
                              active ? 'bg-white/20 text-white' : 'team-accent-bg'
                            }`}
                          >
                            {pendingNewsBadge}
                          </span>
                        )}
                        {subCount > 1 && (
                          <span
                            className={`text-[10px] font-mono-stats ${
                              active ? 'text-white/75' : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {subCount}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}

          {/* Compact Coaching Staff & Status Footer in Sidebar */}
          <div className="mt-auto pt-3 border-t border-slate-200/80 dark:border-slate-800/80">
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 text-[11px] space-y-1.5 text-slate-500 dark:text-slate-400">
              <div className="flex items-center justify-between pb-1 border-b border-slate-200/70 dark:border-slate-800/80">
                <span className="font-bold text-slate-800 dark:text-slate-200">코칭스태프</span>
                <button
                  type="button"
                  onClick={() => {
                    setContractsSubTab('coaches');
                    setActiveTab('contracts');
                  }}
                  className="text-[10px] font-bold team-accent-text hover:underline"
                >
                  영입·해지
                </button>
              </div>
              {COACH_ROLES.map((role) => {
                const found = (career.coaches[career.playerTeamId] ?? []).find((c) => c.role === role);
                return (
                  <div key={role} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 truncate">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          found ? 'bg-emerald-500' : 'bg-amber-500'
                        }`}
                      />
                      <span className="truncate">{role}</span>
                    </span>
                    <span
                      className={
                        found
                          ? 'font-semibold text-slate-700 dark:text-slate-200 shrink-0'
                          : 'font-bold text-amber-600 dark:text-amber-400 shrink-0'
                      }
                    >
                      {found ? found.name : '공석'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>
        )}

        <main className={isMobileUi ? 'flex-1 px-3 pt-3 pb-24 min-w-0 space-y-3' : 'flex-1 p-4 sm:p-6 min-w-0 space-y-4'}>
          {/* Unified Sub-Tab Bar for Grouped Menus */}
          {isMobileUi ? (
            <MobileSubTabBar
              activeGroup={activeGroup}
              activeTab={activeTab}
              careerPhase={career.phase}
              isAwardsCeremonyPending={isAwardsCeremonyPending}
              offseasonReadiness={offseasonReadiness}
              pendingIncomingTradeCount={pendingIncomingTrades.length}
              pendingNewsBadge={pendingNewsBadge}
              onSelectTab={(tabId) => setActiveTab(tabId as NavTab)}
            />
          ) : (
          activeGroup.tabs.length > 1 && (
            <div className="gm-subtab-bar flex flex-wrap items-center justify-between gap-2 px-2.5 py-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {activeGroup.tabs.map((sub) => {
                  const SubIcon = sub.icon;
                  const isSubActive = activeTab === sub.id;
                  const subBadge =
                    sub.id === 'awards' && isAwardsCeremonyPending
                      ? { text: '진행', cls: isSubActive ? 'bg-white/25 text-white' : 'bg-amber-500 text-slate-950' }
                      : sub.id === 'offseason' && career.phase === 'OFFSEASON'
                        ? {
                            text: `${offseasonReadiness.requiredCompletedCount}/${offseasonReadiness.requiredTotalCount}`,
                            cls: isSubActive
                              ? 'bg-white/25 text-white'
                              : offseasonReadiness.canApproveNextSeason
                                ? 'bg-emerald-600 text-white'
                                : 'team-accent-badge',
                          }
                        : sub.id === 'contracts' && pendingIncomingTrades.length > 0
                          ? { text: String(pendingIncomingTrades.length), cls: isSubActive ? 'bg-white/25 text-white' : 'bg-indigo-600 text-white' }
                          : sub.id === 'news' && pendingNewsBadge > 0
                            ? { text: String(pendingNewsBadge), cls: isSubActive ? 'bg-white/25 text-white' : 'team-accent-bg' }
                            : null;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setActiveTab(sub.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
                        isSubActive
                          ? 'team-accent-bg shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                      }`}
                    >
                      <SubIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>{sub.label}</span>
                      {subBadge && (
                        <span className={`px-1.5 py-px rounded text-[10px] font-mono-stats font-bold ${subBadge.cls}`}>
                          {subBadge.text}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 dark:text-slate-500 pr-1.5">
                <span>{activeGroup.section}</span>
                <span className="opacity-50">/</span>
                <span className="text-slate-600 dark:text-slate-300">{activeGroup.label}</span>
              </span>
            </div>
          )
          )}

          {career.expansionRosterAdjustmentRequired && (
            <div className="px-3.5 py-2.5 rounded border border-amber-500/50 bg-amber-50/80 dark:bg-amber-950/35 text-xs flex flex-wrap items-center justify-between gap-2 text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  <strong>1군 엔트리 30명 동일 규정 정비 필요:</strong> 기존 구단과 동일한 1군 기본 등록 한도(30명 · 출장 28명)에 맞춰 초과 인원을 2군으로 조정해 주세요. (자동 삭제 없음)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('roster')}
                className="px-3 py-1 rounded bg-amber-600 text-white font-bold whitespace-nowrap cursor-pointer"
              >
                선수단 관리 이동 →
              </button>
            </div>
          )}

          {career.expansion?.foreignQuotaTrimRequired && (
            <div className="px-3.5 py-2.5 rounded border border-indigo-500/50 bg-indigo-50/80 dark:bg-indigo-950/35 text-xs flex flex-wrap items-center justify-between gap-2 text-indigo-900 dark:text-indigo-200">
              <div className="flex items-center gap-2">
                <Globe2 className="w-4 h-4 shrink-0" />
                <span>
                  <strong>2029시즌 외국인 3+1 기본 규정 전환 안내:</strong> 신생 구단 4+1 특별 규정이 종료되었습니다. 초과 보유 중인 외국인 선수의 재계약 제외·방출·트레이드를 직접 선택해 주세요.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setContractsSubTab('foreign');
                  setActiveTab('contracts');
                }}
                className="px-3 py-1 rounded bg-indigo-600 text-white font-bold whitespace-nowrap cursor-pointer"
              >
                외국인 선수 관리 →
              </button>
            </div>
          )}

          {actionError && (
            <div className="p-3 rounded border border-red-500/40 bg-red-500/10 text-xs font-medium text-red-600 dark:text-red-400">
              {actionError}
            </div>
          )}

          {career.phase === 'REGULAR_SEASON' && tradeWindow.isOpen && tradeWindow.isDeadlineWeek && (
            <div
              className={`px-3.5 py-2.5 rounded border text-xs flex flex-wrap items-center justify-between gap-2 ${
                tradeWindow.daysUntilDeadline === 0
                  ? 'border-rose-500/60 bg-rose-50/80 dark:bg-rose-950/35 text-rose-900 dark:text-rose-200'
                  : (tradeWindow.daysUntilDeadline ?? 99) <= 3
                  ? 'border-amber-500/60 bg-amber-50/80 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200'
                  : 'border-orange-500/45 bg-orange-50/70 dark:bg-orange-950/25 text-orange-900 dark:text-orange-200'
              }`}
            >
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 shrink-0" />
                <span>
                  <strong>
                    {tradeWindow.daysUntilDeadline === 0
                      ? `KBO 트레이드 마감 당일 (D-Day · ${tradeWindow.deadlineIsoDate})`
                      : `KBO 트레이드 마감 D-${tradeWindow.daysUntilDeadline} (${tradeWindow.deadlineIsoDate})`}
                  </strong>{' '}
                  — 8월 1일부터 한국시리즈 종료일까지 트레이드 금지 기간이 적용되며, 미체결 제안은 자동 취소됩니다.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setContractsSubTab('trade');
                  setActiveTab('contracts');
                }}
                className="px-3 py-1 rounded team-accent-bg font-bold whitespace-nowrap"
              >
                트레이드 센터 바로가기 →
              </button>
            </div>
          )}

          {pendingIncomingTrades.length > 0 && activeTab !== 'contracts' && (
            <div className="px-3.5 py-2.5 rounded border border-indigo-500/40 bg-indigo-50/70 dark:bg-indigo-950/30 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="text-indigo-900 dark:text-indigo-200">
                <strong>타 구단 트레이드 제안 {pendingIncomingTrades.length}건 도착:</strong>{' '}
                {pendingIncomingTrades
                  .map((o) => KBO_TEAMS[o.fromTeamId].shortName)
                  .join(' · ')}{' '}
                단장실에서 공식 트레이드 요청서를 보냈습니다.
              </div>
              <button
                type="button"
                onClick={() => {
                  setContractsSubTab('trade');
                  setActiveTab('contracts');
                }}
                className="px-3 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-bold whitespace-nowrap"
              >
                트레이드 제안 확인 →
              </button>
            </div>
          )}

          {(career.injuryReturnNotices?.length ?? 0) > 0 && (
            <div
              className="px-3.5 py-2.5 rounded border border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs flex flex-wrap items-start justify-between gap-2"
              data-testid="injury-return-notices"
              role="status"
            >
              <div className="min-w-0 flex-1 text-emerald-900 dark:text-emerald-200 space-y-0.5">
                <strong>부상 복귀 알림 {career.injuryReturnNotices!.length}건</strong>
                {career.injuryReturnNotices!.map((n) => (
                  <div key={n.playerId}>
                    <span className="font-mono-stats opacity-70">{n.date.slice(5)}</span>{' '}
                    <strong>{n.playerName}</strong> {n.detail}
                  </div>
                ))}
              </div>
              <div className="flex gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('roster')}
                  className="px-3 py-1 rounded border border-emerald-600/50 text-emerald-800 dark:text-emerald-200 font-bold whitespace-nowrap"
                >
                  선수단 보기
                </button>
                <button
                  type="button"
                  onClick={() => applyCareerUpdate({ ...career, injuryReturnNotices: [] })}
                  className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold whitespace-nowrap"
                >
                  확인
                </button>
              </div>
            </div>
          )}

          {toast && (
            <div
              className={`px-3.5 py-2.5 rounded border text-xs font-medium flex items-center justify-between gap-3 ${
                toast.tone === 'error'
                  ? 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'
                  : toast.tone === 'success'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
              }`}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-[11px] font-semibold opacity-70 hover:opacity-100"
              >
                닫기
              </button>
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
            >
          {activeTab === 'home' && (
            <div className="space-y-4">
              {isExpansionSetup ? (
                <ExpansionPreseasonHub
                  career={career}
                  fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
                  onUpdateCareer={applyCareerUpdate}
                  onOpenSectionTab={(t) => {
                    if (t === 'contracts') setContractsSubTab('trade');
                    setActiveTab(t);
                  }}
                  onNotify={handleNotify}
                />
              ) : isOnboarding ? (
                <OnboardingFlow
                  career={career}
                  fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
                  onUpdateCareer={applyCareerUpdate}
                  onOpenSectionTab={(t) => setActiveTab(t)}
                />
              ) : (
                <>
                  {/* Club Hero: 시즌 성적 · 순위 · 다음 경기 (대시보드 핵심 요약) */}
                  <div className="gm-hero-banner p-5">
                    <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-5">
                      <div className="flex flex-col justify-between gap-4 min-w-0">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div className="p-1.5 rounded-xl bg-white/95 shadow-md shrink-0">
                            <TeamLogo teamId={career.playerTeamId} size="md" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-white/85">
                              <span className="px-2 py-0.5 rounded-full bg-black/25 backdrop-blur-xs">
                                {career.season} KBO 리그 · {currentCalendarDate.phaseLabel}
                              </span>
                              <span>{career.gmName.endsWith('단장') ? `${career.gmName}실` : `${career.gmName} 단장실`}</span>
                              <span>·</span>
                              <span>
                                난이도 {(DIFFICULTY_CONFIG[career.difficulty ?? '어려움'] ?? DIFFICULTY_CONFIG['어려움']).shortLabel}
                              </span>
                            </div>
                            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white mt-0.5 flex items-center gap-2 min-w-0">
                              <span className="truncate">{teamInfo.name}</span>
                              <ChampionshipBadge count={getClubTitleCount(career, career.playerTeamId)} />
                            </h1>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
                          <div>
                            <div className="text-[11px] font-bold text-white/70">시즌 성적</div>
                            <div className="text-3xl font-black font-mono-stats tracking-tight text-white leading-tight">
                              <AnimatedNumber value={myStanding?.wins ?? 0} />승{' '}
                              <AnimatedNumber value={myStanding?.losses ?? 0} />패
                              {myStanding && myStanding.draws > 0 ? ` ${myStanding.draws}무` : ''}
                            </div>
                          </div>
                          <div>
                            <div className="text-[11px] font-bold text-white/70">리그 순위</div>
                            <div className="text-3xl font-black font-mono-stats tracking-tight text-white leading-tight">
                              {myStanding?.games ? `${myStanding.isTied ? '공동 ' : ''}${myStanding.rank}위` : '—'}
                            </div>
                          </div>
                          <div className="pb-1 text-xs font-bold text-white/85 font-mono-stats">
                            {myStanding?.games ? (
                              <>
                                승률 <AnimatedNumber value={myStanding.pct} decimals={3} /> · 승차{' '}
                                {myStanding.gb === 0 ? '선두' : <AnimatedNumber value={myStanding.gb} decimals={1} />}
                              </>
                            ) : (
                              '개막 준비'
                            )}
                          </div>
                        </div>

                        <div className="space-y-3">
                          <div className="flex items-center gap-2.5 max-w-lg">
                            <div className="flex-1 h-1.5 rounded-full bg-black/25 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-white/90 transition-all duration-500"
                                style={{
                                  width: `${Math.min(100, Math.round((career.gamesPlayed / Math.max(1, career.totalRegularGames)) * 100))}%`,
                                }}
                              />
                            </div>
                            <span className="text-[11px] font-mono-stats font-bold text-white/90 shrink-0">
                              정규시즌 {career.gamesPlayed}/{career.totalRegularGames}G (
                              {Math.round((career.gamesPlayed / Math.max(1, career.totalRegularGames)) * 100)}%)
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setActiveTab('roster')}
                              className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold transition-colors"
                            >
                              선수단 · 타순
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveTab('analytics')}
                              className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold transition-colors"
                            >
                              데이터 분석실
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveTab('contracts')}
                              className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold transition-colors"
                            >
                              FA · 트레이드
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* 다음 경기 패널 */}
                      <div className="rounded-xl bg-white/95 dark:bg-slate-950/85 backdrop-blur-sm text-slate-900 dark:text-white p-4 shadow-lg flex flex-col justify-between">
                        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <CalendarDays className="w-3.5 h-3.5 team-accent-text" />
                          <span>다음 경기</span>
                        </div>
  <div>
                          <div className="text-lg font-black tracking-tight mt-2 text-slate-900 dark:text-white flex items-center gap-2 min-w-0">
                            {nextOpponentTeamId && career.phase === 'REGULAR_SEASON' && (
                              <TeamLogo teamId={nextOpponentTeamId} size="sm" />
                            )}
                            <span className="truncate">
                            {career.phase === 'POSTSEASON' && career.postseason.currentSeries
                              ? career.postseason.currentSeries.label
                              : career.phase === 'OFFSEASON'
                              ? '시즌 종료 · 시상식/차기시즌 대기'
                              : nextOpponent
                              ? `${nextOpponent} ${nextSeries?.dates.length ?? 3}연전`
                              : career.phase === 'REGULAR_SEASON' && career.currentSeriesIndex < career.schedule.length
                              ? '우리 구단 일정 완료 · 타 구단 잔여 경기 대기'
                              : '정규시즌 완료'}
                            </span>
                          </div>
                          {isCurrentSeriesBye && (
                            <div className="text-[11px] font-bold text-sky-600 dark:text-sky-400 mt-0.5">
                              이번 시리즈 순환 휴식 · 휴식 정산 후 바로 위 일정 출격
                            </div>
                          )}
                          {career.phase === 'REGULAR_SEASON' && myNextStarter && oppNextStarter && (
                            <div className="text-[11px] text-slate-500 font-mono-stats mt-0.5 truncate">
                              예고 선발: {myNextStarter.name}({myNextStarter.ability}) vs {oppNextStarter.name}(
                              {getScoutedRatingDisplay(career, oppNextStarter, Boolean(settings.fogOfWarScouting)).ovrText})
                            </div>
                          )}
                          {nextRivalryProfile && (
                            <div className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 mt-1 flex items-center gap-1 truncate">
                              <Flame className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">
                                {nextRivalryProfile.rivalry.name} · 열기{' '}
                                <span className="font-mono-stats">{nextRivalryProfile.rivalry.intensity}</span> · 투지 +
                                <span className="font-mono-stats">{nextRivalryProfile.spiritPowerBonus.toFixed(1)}</span> · 관중 +
                                <span className="font-mono-stats">
                                  {Math.round((nextRivalryProfile.attendanceMult - 1) * 100)}%
                                </span>
                              </span>
                            </div>
                          )}
                        </div>
                        {career.phase === 'REGULAR_SEASON' && career.gamesPlayed < career.totalRegularGames && (
                          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={handleSimulateNextGame}
                              className="py-1.5 rounded-lg team-accent-outline text-xs font-bold flex items-center justify-center gap-1"
                            >
                              <Play className="w-3 h-3" />
                              <span>1경기 진행</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleSimulateNextSeries}
                              className="py-1.5 rounded-lg team-accent-btn text-xs font-bold flex items-center justify-center gap-1"
                            >
                              <CalendarDays className="w-3.5 h-3.5" />
                              <span>{nextSeries?.dates.length ?? 3}연전 진행</span>
                            </button>
                          </div>
                        )}
                        {career.phase === 'REGULAR_SEASON' &&
                          career.gamesPlayed >= career.totalRegularGames &&
                          career.currentSeriesIndex < career.schedule.length && (
                            <button
                              type="button"
                              onClick={() => runRegularSeriesNow(career)}
                              className="mt-2.5 w-full py-1.5 rounded-lg team-accent-btn text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Play className="w-3 h-3" />
                              <span>타 구단 잔여 일정 완료 · 포스트시즌 진입</span>
                            </button>
                          )}
                        {career.phase === 'POSTSEASON' && career.postseason.currentSeries && (
                          <button
                            type="button"
                            onClick={handleSimulatePostseason}
                            className="mt-2.5 w-full py-1.5 rounded-lg team-accent-btn text-xs font-bold"
                          >
                            포스트시즌 1경기 진행
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Offseason / Awards Ceremony Entry Banner (Dedicated Screens) */}
                  {career.phase === 'OFFSEASON' && (
                    <div className="team-banner-grad rounded-xl p-4 sm:p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/15 border border-white/25 text-[11px] font-bold text-white">
                          {isAwardsCeremonyPending ? (
                            <>
                              <Trophy className="w-3.5 h-3.5 text-amber-300" />
                              <span>{career.season} KBO 공식 시상식 대기 중</span>
                            </>
                          ) : (
                            <>
                              <CalendarDays className="w-3.5 h-3.5" />
                              <span>
                                오프시즌 단장 업무 진행 중 (필수 {offseasonReadiness.requiredCompletedCount}/{offseasonReadiness.requiredTotalCount})
                              </span>
                            </>
                          )}
                        </div>
                        <div className="text-base font-black text-white">
                          {isAwardsCeremonyPending
                            ? `${career.season}시즌 종료 — KBO 공식 시상식부터 진행하세요`
                            : !isRolledOverOffseason
                            ? `${career.season + 1}시즌으로 먼저 넘어간 뒤 오프시즌 단장실을 진행하세요`
                            : `${career.season} 오프시즌 단장실 필수 업무를 완료하고 ${career.season}시즌을 개막하세요`}
                        </div>
                        <p className="text-xs text-white/85">
                          {isAwardsCeremonyPending
                            ? `MVP·신인왕·골든글러브 수상자를 확인 완료하면 ${career.season + 1}시즌으로 전환되어 오프시즌 단장실이 열립니다.`
                            : !isRolledOverOffseason
                            ? `먼저 ${career.season + 1}시즌으로 연도·나이·계약·은퇴 정산을 완료한 뒤 ${career.season + 1} 오프시즌 단장실에서 FA·연봉·전력 보강을 진행합니다.`
                            : `시즌 결산·구단주 평가·감독·코치 인사·선수 계약·개막 준비를 전용 오프시즌 화면에서 처리한 뒤 단장 최종 승인으로 ${career.season}시즌을 개막하세요.`}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setActiveTab('awards')}
                          className={`px-3.5 py-2 rounded-md text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${
                            isAwardsCeremonyPending
                              ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow'
                              : 'bg-white/15 hover:bg-white/25 text-white border border-white/30'
                          }`}
                        >
                          <Trophy className="w-3.5 h-3.5" />
                          <span>KBO 공식 시상식</span>
                        </button>
                        {!isAwardsCeremonyPending && !isRolledOverOffseason ? (
                          <button
                            type="button"
                            onClick={handleEnterNextSeasonOffseason}
                            className="px-4 py-2 rounded-md bg-white text-slate-900 hover:bg-slate-100 text-xs font-black flex items-center gap-1.5 shadow cursor-pointer"
                          >
                            <span>{career.season + 1}시즌으로 넘어가기</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setActiveTab('offseason')}
                            className="px-4 py-2 rounded-md bg-white text-slate-900 hover:bg-slate-100 text-xs font-black flex items-center gap-1.5 shadow cursor-pointer"
                          >
                            <span>{isRolledOverOffseason ? `${career.season} 오프시즌 단장실 입장` : '오프시즌 단장실 입장'}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* #5: National Team Active Call-Up Banner */}
                  {nationalDutyMyPlayers.length > 0 && (
                    <div className="border border-blue-500/50 bg-blue-500/10 rounded-xl p-3.5 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-extrabold text-blue-800 dark:text-blue-200">
                          🇰🇷 국가대표 소집 진행 중 ({nationalDutyMyPlayers[0].nationalTeamDuty?.tournamentName}) — 소속 {nationalDutyMyPlayers.length}명 정규시즌 출장 제외
                        </div>
                        <span className="font-mono-stats font-bold text-blue-700 dark:text-blue-300">
                          R{nationalDutyMyPlayers[0].nationalTeamDuty?.endRound} 종료 후 자동 복귀
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {nationalDutyMyPlayers.map((np) => (
                          <span
                            key={np.id}
                            className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-blue-400/50 font-bold text-blue-800 dark:text-blue-200"
                          >
                            🇰🇷 {np.name} ({np.position} · 잔여 {Math.max(0, (np.nationalTeamDuty?.endRound ?? 0) - career.gamesPlayed)}G)
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* KPI: 엔트리 · 자금 · 구단주 · 팬 */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                    <div className="gm-kpi-card p-4">
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                          <span>1군 · 2군 엔트리</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveTab('roster')}
                          className="text-[11px] font-bold team-accent-text hover:underline"
                        >
                          콜업·강등
                        </button>
                      </div>
                      <div className="text-xl font-black font-mono-stats mt-2 tracking-tight text-slate-900 dark:text-white">
                        1군 <AnimatedNumber value={firstCount} />인{' '}
                        <span className="text-sm font-bold text-slate-400">
                          · 2군 <AnimatedNumber value={futuresCount} />인
                        </span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5 flex-wrap">
                        <span>출장 {activeCount}인</span>
                        <span className="opacity-40">·</span>
                        <span className={injuredList.length > 0 ? 'text-rose-600 dark:text-rose-400 font-bold' : ''}>
                          부상 {injuredList.length}명
                        </span>
                        <span className="opacity-40">·</span>
                        <span>사기 {teamState.atmosphere}</span>
                      </div>
                    </div>
                    <div className="gm-kpi-card p-4">
                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold flex items-center gap-1.5">
                          <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>시즌 가용 예산</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveTab('finances')}
                          className="text-[11px] font-bold team-accent-text hover:underline"
                        >
                          투자·스폰서
                        </button>
                      </div>
                      <div className="text-xl font-black font-mono-stats mt-2 tracking-tight text-emerald-700 dark:text-emerald-400">
                        {career.finances.cashBalanceBillion === null ? (
                          '자금 미편성'
                        ) : (
                          <AnimatedNumber
                            value={career.finances.cashBalanceBillion}
                            decimals={2}
                            durationMs={650}
                            countOnMount
                            suffix="억 원"
                          />
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 truncate font-mono-stats">
                        {career.finances.sponsor ? (
                          <span className={career.finances.sponsor.status === '만료' ? 'text-red-600 dark:text-red-400 font-bold' : ''}>
                            {career.finances.sponsor.name}
                            {career.finances.sponsor.status === '만료'
                              ? ' (만료·재계약)'
                              : ` (${career.finances.sponsor.yearsRemaining ?? career.finances.sponsor.contractYears ?? 1}년)`}
                          </span>
                        ) : (
                          '스폰서 미계약'
                        )}{' '}
                        · 미지급 {career.finances.krwUnpaidBillion.toFixed(1)}억
                      </div>
                    </div>
                    <div className="gm-kpi-card p-4 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] text-slate-500 flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                          <span>구단주 목표 · 신뢰도</span>
                        </div>
                        <div className="font-bold truncate mt-0.5">
                          {ownerEval.targetRankLabel} · 평가{' '}
                          <span className="font-mono-stats team-accent-text">
                            {liveOwnerReport.projectedGrade}({liveOwnerReport.totalScore}점)
                          </span>{' '}
                          · 신뢰 <span className="font-mono-stats">{ownerEval.ownerTrust}</span>
                        </div>
                        <div className="mt-1.5 h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              ownerEval.ownerTrust >= 70
                                ? 'bg-emerald-500'
                                : ownerEval.ownerTrust >= 45
                                  ? 'bg-amber-500'
                                  : 'bg-rose-500'
                            }`}
                            style={{ width: `${Math.max(4, Math.min(100, ownerEval.ownerTrust))}%` }}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('news')}
                        className="text-[11px] font-bold team-accent-text hover:underline shrink-0"
                      >
                        평가·이직
                      </button>
                    </div>
                    <div className="gm-kpi-card p-4 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] text-slate-500 flex items-center gap-1">
                          <Heart className="w-3.5 h-3.5 text-rose-500" />
                          <span>팬 여론 · 티켓 정책</span>
                        </div>
                        <div className="font-bold truncate mt-0.5">
                          여론 <span className="font-mono-stats">{fanSentiment}/100</span> · 티켓{' '}
                          {career.finances.ticketPricePolicy ?? '표준'}
                        </div>
                        <div className="mt-1.5 h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              fanSentiment >= 70
                                ? 'bg-rose-500'
                                : fanSentiment >= 45
                                  ? 'bg-amber-500'
                                  : 'bg-slate-400'
                            }`}
                            style={{ width: `${Math.max(4, Math.min(100, fanSentiment))}%` }}
                          />
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('finances')}
                        className="text-[11px] font-bold team-accent-text hover:underline shrink-0"
                      >
                        가격조정
                      </button>
                    </div>
                  </div>

                  {/* 본문: 업무(좌) + 현황(우) */}
                  <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] gap-4 items-start">
                    <div className="space-y-4 min-w-0">
                      {/* #11 & #8: Pre-Game Manager Lineup/Rotation Recommendation + Coach Form Alert */}
                      {managerPreGameRec && (
                        <div className="gm-card p-4 space-y-2.5 text-xs border-l-4" style={{ borderLeftColor: 'var(--team-primary)' }}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="font-extrabold team-accent-text flex flex-wrap items-center gap-1.5">
                              <ClipboardCheck className="w-4 h-4 shrink-0" />
                              <span>
                                경기 전 {managerPreGameRec.managerName} 감독 타순 · 선발 로테이션 추천
                                {coachFormRecs.length > 0 ? ` · 코치 폼 교체 ${coachFormRecs.length}건` : ''}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10px] font-bold">
                                {managerPreGameRec.tacticalStyle}
                              </span>
                              {managerPreGameRec.opponentStarterLabel && (
                                <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                                  vs {managerPreGameRec.opponentStarterLabel}
                                </span>
                              )}
                              {managerPreGameRec.isPostseason && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                                  가을야구 {managerPreGameRec.recommendedRotation.length}선발
                                </span>
                              )}
                              {typeof managerPreGameRec.lineupProductionScore === 'number' && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-mono-stats font-bold">
                                  타선 {managerPreGameRec.lineupProductionScore}점
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {coachFormRecs.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const { nextCareer, appliedCount } = applyAllCoachFormRecommendations(career);
                                    onUpdateCareer(nextCareer);
                                    handleNotify(`코치 폼 기반 선발 교체 ${appliedCount}건을 일괄 적용했습니다.`, 'success');
                                  }}
                                  className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px]"
                                >
                                  폼 추천 교체 ({coachFormRecs.length}건)
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={!managerPreGameRec.hasLineupDiff}
                                onClick={() => {
                                  onUpdateCareer(applyManagerPreGameRecommendation(career, 'lineup'));
                                  handleNotify(`${managerPreGameRec.managerName} 감독 추천 타순을 적용했습니다.`, 'success');
                                }}
                                className="px-2.5 py-1 rounded team-accent-outline font-bold text-[11px] disabled:opacity-45 disabled:cursor-not-allowed"
                              >
                                {managerPreGameRec.hasLineupDiff ? '타순 적용' : '타순 최적 유지중'}
                              </button>
                              <button
                                type="button"
                                disabled={!managerPreGameRec.hasRotationDiff}
                                onClick={() => {
                                  onUpdateCareer(applyManagerPreGameRecommendation(career, 'rotation'));
                                  handleNotify(`${managerPreGameRec.managerName} 감독 추천 선발 로테이션을 적용했습니다.`, 'success');
                                }}
                                className="px-2.5 py-1 rounded team-accent-outline font-bold text-[11px] disabled:opacity-45 disabled:cursor-not-allowed"
                              >
                                {managerPreGameRec.hasRotationDiff ? '선발 적용' : '선발 최적 유지중'}
                              </button>
                              <button
                                type="button"
                                disabled={
                                  !managerPreGameRec.hasLineupDiff &&
                                  (!managerPreGameRec.hasRotationDiff || Boolean(teamState.rotationLockedByUser))
                                }
                                onClick={() => {
                                  onUpdateCareer(applyManagerPreGameRecommendation(career, 'both'));
                                  handleNotify(
                                    teamState.rotationLockedByUser
                                      ? `${managerPreGameRec.managerName} 감독 추천 타순을 적용했습니다. (선발 로테이션은 단장 편성 고정 상태라 유지)`
                                      : `${managerPreGameRec.managerName} 감독 추천 타순·선발을 일괄 적용했습니다.`,
                                    'success'
                                  );
                                }}
                                title={
                                  teamState.rotationLockedByUser
                                    ? '단장 편성 선발 로테이션이 고정되어 있어 타순만 적용됩니다'
                                    : '감독 추천 타순과 선발 로테이션을 함께 적용합니다'
                                }
                                className="px-3 py-1 rounded team-accent-btn font-bold text-[11px] disabled:opacity-45 disabled:cursor-not-allowed"
                              >
                                {teamState.rotationLockedByUser ? '타순 적용 (선발 고정)' : '감독 추천 일괄 적용'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setShowManagerRecDetails((v) => !v)}
                                aria-expanded={showManagerRecDetails}
                                className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 font-bold text-[11px]"
                              >
                                {showManagerRecDetails ? '상세 접기' : '타순·선발 상세'}
                              </button>
                            </div>
                          </div>
                          <p className={`text-[11px] text-slate-600 dark:text-slate-300 ${showManagerRecDetails ? '' : 'line-clamp-2'}`}>
                            {managerPreGameRec.briefing}
                          </p>
                          {showManagerRecDetails && (
                          <>
                          <div className="flex flex-wrap gap-1.5">
                            {managerPreGameRec.recommendedLineup.map((item) => {
                              const batShort = item.bats === '좌타' ? '좌' : item.bats === '양타' ? '양' : '우';
                              return (
                                <span
                                  key={item.playerId}
                                  title={`${item.order}번 적합도 ${item.slotScore}점 · ${item.reason}${item.opsLabel ? ` · ${item.opsLabel}` : ''}`}
                                  className={`px-2 py-0.5 rounded border font-mono-stats text-[11px] ${
                                    item.changedFromCurrent
                                      ? 'border-sky-500/70 bg-sky-500/10 text-sky-900 dark:text-sky-100 font-bold'
                                      : item.assignedPosition === 'DH'
                                        ? 'border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-200 font-bold'
                                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
                                  }`}
                                >
                                  {item.order}. {item.playerName}
                                  <span className="text-[10px] text-slate-400 ml-0.5">{batShort}</span> (
                                  {item.assignedPosition === 'DH' && item.naturalPosition !== 'DH'
                                    ? `${item.naturalPosition}→DH`
                                    : item.assignedPosition}
                                  )
                                  {item.changedFromCurrent && (
                                    <span className="ml-1 text-[9px] text-sky-600 dark:text-sky-300 font-sans">변경</span>
                                  )}
                                </span>
                              );
                            })}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono-stats text-slate-500">
                            <span className="font-sans font-bold text-slate-700 dark:text-slate-300">
                              추천 선발진({managerPreGameRec.recommendedRotation.length}인):
                            </span>
                            {managerPreGameRec.recommendedRotation.map((sp) => {
                              const restLabel = sp.restDays >= 10 ? '충분휴식' : `${sp.restDays}일휴식`;
                              return (
                                <span
                                  key={sp.playerId}
                                  title={`${sp.reason} · ${sp.eraLabel} · 체력 ${sp.stamina} · ${restLabel}`}
                                  className={`px-2 py-0.5 rounded border ${
                                    sp.isNextStarter
                                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 font-bold'
                                      : sp.changedFromCurrent
                                        ? 'border-sky-500/60 bg-sky-500/10 text-sky-800 dark:text-sky-200 font-semibold'
                                        : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  {sp.slot}선발 {sp.playerName}
                                  <span className="text-[10px] opacity-75 ml-0.5">
                                    ({sp.throwsLabel === '좌투' ? '좌' : '우'}·{sp.ability}·{sp.eraLabel})
                                  </span>
                                  {sp.isNextStarter && (
                                    <span className="ml-1 px-1 py-px rounded bg-emerald-600 text-white text-[9px] font-sans">
                                      다음등판·{restLabel}
                                    </span>
                                  )}
                                </span>
                              );
                            })}
                          </div>
                          {(managerPreGameRec.lineupChangeNotes.length > 0 ||
                            managerPreGameRec.rotationChangeNotes.length > 0) && (
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5 pt-0.5 border-t border-slate-100 dark:border-slate-800/80">
                              {managerPreGameRec.lineupChangeNotes.map((note, idx) => (
                                <span key={`ln-${idx}`}>· {note}</span>
                              ))}
                              {managerPreGameRec.rotationChangeNotes.map((note, idx) => (
                                <span key={`rn-${idx}`}>· {note}</span>
                              ))}
                            </div>
                          )}
                          </>
                          )}
                        </div>
                      )}
                      <div className="gm-card p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-100 dark:border-slate-800/80">
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-extrabold tracking-tight">현재 선발 타순 (1~9번)</h3>
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                              선수 클릭 시 상세
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveTab('roster')}
                            className="text-xs font-semibold team-accent-text hover:underline"
                          >
                            타순 · 로테이션 편집
                          </button>
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                          {teamState.lineupOrder.map((pid, idx) => {
                            const p = career.players[pid];
                            if (!p) return null;
                            const pos = teamState.lineupPositions[p.id] ?? p.position;
                            const isSecondaryPos = pos !== 'DH' && pos !== p.position;
                            const ovrBadgeCls =
                              p.ability >= 84
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                                : p.ability >= 74
                                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
                            const formCls =
                              p.form >= 2
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : p.form <= -2
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-400 dark:text-slate-500';
                            return (
                              <button
                                key={`${pid}-${idx}`}
                                type="button"
                                onClick={() => setSelectedPlayerId(p.id)}
                                className="w-full py-2 px-1.5 -mx-1.5 rounded-md flex items-center justify-between gap-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                              >
                                <span className="font-semibold flex items-center gap-1.5 min-w-0 whitespace-nowrap">
                                  <span className="w-5 h-5 rounded-md team-accent-soft border text-[11px] font-mono-stats font-bold inline-flex items-center justify-center shrink-0">
                                    {idx + 1}
                                  </span>
                                  {p.uniformNumber !== undefined && (
                                    <span className="font-mono-stats text-[11px] text-slate-400 shrink-0">
                                      #{p.uniformNumber}
                                    </span>
                                  )}
                                  <span className="truncate font-bold text-slate-900 dark:text-slate-100">
                                    {p.name}
                                  </span>
                                  <FranchiseStarIcon active={isFranchiseStarPlayer(career, p)} />
                                  <PlayerForeignFlag player={p} />
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                      pos === 'DH'
                                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                        : isSecondaryPos
                                        ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    {pos === 'DH' && p.position !== 'DH' ? `${p.position}→DH` : pos}
                                  </span>
                                  <PlayerCompactTag career={career} player={p} />
                                </span>
                                <span className="flex items-center gap-1.5 font-mono-stats shrink-0">
                                  <span className={`px-1.5 py-0.5 rounded border text-[11px] font-bold ${ovrBadgeCls}`}>
                                    {p.ability}
                                    <span className="opacity-65 font-medium">/{p.potential}</span>
                                  </span>
                                  <span className={`text-[11px] font-bold w-6 text-right ${formCls}`}>
                                    {p.form >= 0 ? `+${p.form}` : p.form}
                                  </span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      {/* #9: Season-Start GM Developmental Recruit & Official Conversion Banner */}
                      {coachDevAdvice &&
                        (coachDevAdvice.recruitRecommendations.length > 0 ||
                          coachDevAdvice.conversionRecommendations.length > 0) && (
                          <div className="border border-indigo-500/40 bg-indigo-50/40 dark:bg-indigo-950/15 rounded-xl p-3.5 space-y-2 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="font-extrabold text-indigo-800 dark:text-indigo-300 flex items-center gap-1.5">
                                <Sparkles className="w-4 h-4" />
                                <span>{career.season}시즌 단장 육성선수 관리: 영입 · 정식선수 전환</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setActiveTab('roster')}
                                className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:underline cursor-pointer"
                              >
                                전체 육성 명단·관리 보기
                              </button>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              {coachDevAdvice.recruitRecommendations.slice(0, 2).map(({ candidate, reason }) => (
                                <div
                                  key={candidate.id}
                                  className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <div className="font-bold truncate">
                                      [영입 후보] {candidate.name} ({candidate.position} ·{' '}
                                      {settings.fogOfWarScouting
                                        ? `${formatFoggedRatingRange(`${career.careerId}:dev:${candidate.id}:ovr`, candidate.ability, 4)}/${formatFoggedRatingRange(`${career.careerId}:dev:${candidate.id}:pot`, candidate.potential, 5)}`
                                        : `${candidate.ability}/${candidate.potential}`}{' '}
                                      · {formatKrwBillionKorean(candidate.signingCostBillion)})
                                    </div>
                                    <div className="text-[11px] text-slate-500 truncate">{reason}</div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      try {
                                        const { nextCareer, backupSnapshot, player } =
                                          recruitDevelopmentalCandidate(career, candidate.id);
                                        onUpdateCareer(nextCareer, backupSnapshot);
                                        handleNotify(
                                          `${player.name} 육성선수(#${player.uniformNumber}) 영입 완료!`,
                                          'success'
                                        );
                                      } catch (err) {
                                        handleNotify(
                                          err instanceof Error ? err.message : '육성선수 영입 실패',
                                          'error'
                                        );
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] shrink-0 cursor-pointer"
                                  >
                                    육성 영입
                                  </button>
                                </div>
                              ))}
                              {coachDevAdvice.conversionRecommendations.slice(0, 2).map(({ player, reason }) => {
                                const audit = checkDevelopmentalConversionEligibility(
                                  career,
                                  player.id,
                                  career.playerTeamId
                                );
                                return (
                                  <div
                                    key={player.id}
                                    className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2"
                                  >
                                    <div className="min-w-0">
                                      <div className="font-bold truncate">
                                        [정식 전환 검토] {player.name} ({player.position} · {player.ability}/{player.potential})
                                      </div>
                                      <div className="text-[11px] text-slate-500 truncate">{reason}</div>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={!audit.eligible}
                                      title={
                                        audit.eligible
                                          ? `정식선수(2군)로 전환합니다. (${audit.draftAuditNote})`
                                          : audit.reasons.join(' / ')
                                      }
                                      onClick={() => {
                                        try {
                                          const nextCareer = convertDevelopmentalPlayer(career, player.id);
                                          onUpdateCareer(nextCareer);
                                          const conv = nextCareer.players[player.id];
                                          handleNotify(
                                            `${player.name} 선수를 정식선수(2군 · #${conv?.uniformNumber ?? '-'})로 전환했습니다!`,
                                            'success'
                                          );
                                        } catch (err) {
                                          handleNotify(
                                            err instanceof Error ? err.message : '정식선수 전환 실패',
                                            'error'
                                          );
                                        }
                                      }}
                                      className={`px-2.5 py-1 rounded font-bold text-[11px] shrink-0 ${
                                        audit.eligible
                                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                                          : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                                      }`}
                                    >
                                      {audit.eligible ? '정식 전환' : !audit.isAfterMay1 ? '5/1 이후' : '정원 초과'}
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                    </div>
                    <div className="space-y-4 min-w-0">
                      <div className="gm-card p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-100 dark:border-slate-800/80">
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-extrabold tracking-tight">리그 순위 요약</h3>
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                              5강 PS 컷라인
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveTab('standings')}
                            className="text-xs font-semibold team-accent-text hover:underline"
                          >
                            {getActiveTeamIds(career).length}구단 전체 보기
                          </button>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-xs text-left font-mono-stats">
                            <thead className="bg-slate-50/90 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                              <tr>
                                <th className="py-2 px-1.5 font-sans font-semibold">순위</th>
                                <th className="py-2 px-1.5 font-sans font-semibold">구단</th>
                                <th className="py-2 px-1.5 text-right font-sans font-semibold">승</th>
                                <th className="py-2 px-1.5 text-right font-sans font-semibold">패</th>
                                <th className="py-2 px-1.5 text-right font-sans font-semibold">승률</th>
                                <th className="py-2 px-1.5 text-right font-sans font-semibold">게임차</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                              {standings.map((r, rowIdx) => {
                                const prevRank = career.previousStandingsRanks?.[r.teamId];
                                const rankDelta =
                                  typeof prevRank === 'number' && r.games > 0 ? prevRank - r.rank : 0;
                                const isMyTeam = r.teamId === career.playerTeamId;
                                return (
                                  <tr
                                    key={r.teamId}
                                    className={`transition-colors ${
                                      isMyTeam
                                        ? 'team-accent-row font-bold'
                                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                                    } ${
                                      rowIdx === 4
                                        ? 'border-b-2 border-b-emerald-500/45 dark:border-b-emerald-400/40'
                                        : ''
                                    }`}
                                  >
                                    <td className="py-2 px-1.5 whitespace-nowrap">
                                      <div className="inline-flex items-center gap-1">
                                        <span className={r.rank <= 5 ? 'text-slate-900 dark:text-slate-100 font-bold' : 'text-slate-500'}>
                                          {r.isTied ? `공동 ${r.rank}` : r.rank}
                                        </span>
                                        {typeof prevRank === 'number' && r.games > 0 && (
                                          <span
                                            className={`inline-flex items-center rounded px-1 h-5 text-[12px] font-extrabold ${
                                              rankDelta > 0
                                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                : rankDelta < 0
                                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                                : 'text-slate-400'
                                            }`}
                                            title={`직전 순위 ${prevRank}위 → 현재 ${r.rank}위`}
                                          >
                                            {rankDelta > 0
                                              ? `▲${rankDelta}`
                                              : rankDelta < 0
                                              ? `▼${Math.abs(rankDelta)}`
                                              : '—'}
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="py-2 px-1.5 font-sans">
                                      <div className="flex items-center gap-2">
                                        <TeamLogo teamId={r.teamId} size="xs" />
                                        <span className={isMyTeam ? 'font-extrabold' : 'font-semibold'}>
                                          {KBO_TEAMS[r.teamId].shortName}
                                        </span>
                                      </div>
                                    </td>
                                    <td className="py-2 px-1.5 text-right">{r.wins}</td>
                                    <td className="py-2 px-1.5 text-right">{r.losses}</td>
                                    <td className="py-2 px-1.5 text-right">{r.pct.toFixed(3)}</td>
                                    <td className="py-2 px-1.5 text-right text-slate-500 dark:text-slate-400">
                                      {r.gb === 0 ? '—' : r.gb.toFixed(1)}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                      <div className="gm-card px-4 py-3 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="text-[11px] text-slate-500 flex items-center gap-1">
                            <ClipboardCheck className="w-3.5 h-3.5 team-accent-text" />
                            <span>코칭스태프 실시간 보고</span>
                          </div>
                          {activeCoachSwap ? (
                            <div className="font-bold truncate mt-0.5 text-amber-700 dark:text-amber-300">
                              {activeCoachSwap.slumpingPlayerName} → {activeCoachSwap.recommendedPlayerName} 교체 건의
                            </div>
                          ) : (
                            <div className="font-semibold text-slate-600 dark:text-slate-300 truncate mt-0.5">
                              {pendingNewsBadge > 0
                                ? `미확인 사건·면담 ${pendingNewsBadge}건 대기`
                                : '전원 컨디션 정상 · 특이사항 없음'}
                            </div>
                          )}
                        </div>
                        {activeCoachSwap ? (
                          <button
                            type="button"
                            onClick={() => handleQuickApplyCoachSwap(activeCoachSwap.id)}
                            className="px-2.5 py-1 rounded-lg team-accent-btn text-[11px] font-bold shrink-0"
                          >
                            추천 교체
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setActiveTab('news')}
                            className="text-[11px] font-bold team-accent-text hover:underline shrink-0"
                          >
                            보고함
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 참고 정보: 기본 접힘 (계약 만료·은퇴 알림 · 전략 추천 · 라이벌 · 우승 현황 · 리그 환경) */}
                  <details className="group gm-card overflow-hidden">
                    <summary className="list-none cursor-pointer select-none px-4 py-3 flex items-center justify-between gap-2 text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/40 [&::-webkit-details-marker]:hidden">
                      <span className="flex items-center gap-2">
                        <Lightbulb className="w-4 h-4 team-accent-text" />
                        <span>구단 운영 참고 정보</span>
                        <span className="hidden md:inline text-[11px] font-semibold text-slate-400">
                          계약 만료·은퇴 알림 · 단장 전략 추천 · 라이벌 · 우승 현황 · 리그 환경
                        </span>
                      </span>
                      <span className="text-[11px] font-bold team-accent-text group-open:hidden">펼치기</span>
                      <span className="text-[11px] font-bold text-slate-400 hidden group-open:inline">접기</span>
                    </summary>
                    <div className="p-4 pt-1 space-y-4 border-t border-slate-100 dark:border-slate-800/80">
                      {/* 은퇴 예정 선수 & FA 계약 만료 자동 알림 스트립 */}
                      {(() => {
                        const retireAlerts = getRetirementCandidateAlerts(career, career.playerTeamId);
                        const contractAlerts = getContractExpiryAlerts(career, career.playerTeamId);
                        const faAlerts = contractAlerts.filter((c) => c.kind === 'FA 자격 만료');
                        const foreignAlerts = contractAlerts.filter((c) => c.kind === '외국인 계약 만료');
                        if (retireAlerts.length === 0 && faAlerts.length === 0 && foreignAlerts.length === 0) {
                          return null;
                        }
                        return (
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                            <div className="border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 rounded-xl p-3.5 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 font-bold text-rose-700 dark:text-rose-300">
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>
                                    {career.season}시즌 FA·외국인 계약 만료 알림 (FA {faAlerts.length}명 · 외국인{' '}
                                    {foreignAlerts.length}명)
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setContractsSubTab('contracts');
                                    setActiveTab('contracts');
                                  }}
                                  className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                                >
                                  계약 관리 →
                                </button>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {[...faAlerts, ...foreignAlerts].slice(0, 6).map((item) => (
                                  <button
                                    key={item.player.id}
                                    type="button"
                                    onClick={() => setSelectedPlayerId(item.player.id)}
                                    className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-rose-400 text-[11px] cursor-pointer"
                                  >
                                    <CountryFlag nationality={item.player.nationality ?? '한국'} size="xs" />
                                    <span className="font-bold text-slate-900 dark:text-white">{item.player.name}</span>
                                    <span
                                      className={`font-semibold ${
                                        item.kind === 'FA 자격 만료'
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-sky-600 dark:text-sky-400'
                                      }`}
                                    >
                                      {item.kind === 'FA 자격 만료' ? `FA ${item.faGrade}` : '외국인 만료'}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div className="border border-amber-200 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/20 rounded-xl p-3.5 space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  <span>은퇴 예정 · 검토 선수 알림 ({retireAlerts.length}명)</span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('roster')}
                                  className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                                >
                                  선수단 확인 →
                                </button>
                              </div>
                              {retireAlerts.length === 0 ? (
                                <p className="text-[11px] text-slate-500">현재 은퇴 가능성이 높은 베테랑이 없습니다.</p>
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {retireAlerts.slice(0, 6).map((item) => (
                                    <button
                                      key={item.player.id}
                                      type="button"
                                      onClick={() => setSelectedPlayerId(item.player.id)}
                                      className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-400 text-[11px] cursor-pointer"
                                    >
                                      <CountryFlag nationality={item.player.nationality ?? '한국'} size="xs" />
                                      <span className="font-bold text-slate-900 dark:text-white">{item.player.name}</span>
                                      <span className="text-slate-500 font-mono-stats">{item.player.age}세</span>
                                      <span
                                        className={`font-bold ${
                                          item.level === '은퇴 유력'
                                            ? 'text-rose-600 dark:text-rose-400'
                                            : 'text-amber-700 dark:text-amber-300'
                                        }`}
                                      >
                                        {item.level} {item.probabilityPct}%
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                      <div className="gm-card p-4 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1.5 text-sm font-extrabold team-accent-text">
                            <Lightbulb className="w-4 h-4" />
                            <span>단장 전략 선택지 추천 TOP 3</span>
                          </div>
                          <span className="text-[11px] text-slate-500">
                            현재 구단 전력·자금·엔트리 기준 자동 분석
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                          {gmRecommendations.map((rec) => (
                            <div
                              key={rec.id}
                              className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex flex-col justify-between gap-2"
                            >
                              <div className="space-y-1">
                                <div className="flex items-center gap-1.5 text-[10px] font-bold">
                                  <span
                                    className={`px-1.5 py-0.5 rounded ${
                                      rec.priority === '긴급'
                                        ? 'bg-red-600 text-white'
                                        : rec.priority === '추천'
                                        ? 'team-accent-bg'
                                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                                    }`}
                                  >
                                    {rec.priority}
                                  </span>
                                  <span className="text-slate-500">{rec.category}</span>
                                </div>
                                <div className="text-xs font-extrabold leading-snug">{rec.title}</div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                                  {rec.description}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRecommendationClick(rec)}
                                className="w-full py-1.5 px-2 rounded team-accent-outline text-[11px] font-bold flex items-center justify-center gap-1"
                              >
                                <span>{rec.ctaLabel}</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                      {/* Club Rivalry Summary Strip */}
                      {myRivalries.length > 0 && (
                        <div className="gm-card p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-sm font-bold">
                              <Flame className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                              <span>우리 구단 주요 라이벌 관계</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveTab('standings')}
                              className="text-xs font-semibold team-accent-text hover:underline whitespace-nowrap"
                            >
                              라이벌 현황 · 중점 지정 →
                            </button>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                            {myRivalries.slice(0, 3).map((riv) => {
                              const oppId = getRivalryOpponent(riv, career.playerTeamId);
                              const rec = getRivalryRecordForTeam(riv, career.playerTeamId);
                              const effInt = Math.min(100, riv.intensity + (riv.userFocused ? 6 : 0));
                              const tier = getRivalryTier(effInt);
                              const prof = getRivalryEffectProfile(career, career.playerTeamId, oppId);
                              return (
                                <div
                                  key={riv.id}
                                  className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 hover:border-rose-300/70 dark:hover:border-rose-500/40 transition-colors space-y-1.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <TeamLogo teamId={oppId} size="xs" />
                                      <span className="font-extrabold truncate">
                                        vs {KBO_TEAMS[oppId].shortName} · {riv.name}
                                      </span>
                                    </div>
                                    <span className="px-1.5 py-0.5 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 font-mono-stats text-[11px] font-bold shrink-0">
                                      열기 {riv.intensity}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-stats">
                                    {getRivalryTierLabel(tier)}
                                    {riv.userFocused ? ' · 중점 지정' : ''} · 시즌 {rec.seasonWins}승 {rec.seasonLosses}패
                                    {rec.seasonDraws > 0 ? ` ${rec.seasonDraws}무` : ''}
                                  </div>
                                  {prof && (
                                    <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono-stats">
                                      투지 +{prof.spiritPowerBonus.toFixed(1)} · 관중 +{Math.round((prof.attendanceMult - 1) * 100)}% · MD +{Math.round((prof.merchMult - 1) * 100)}%
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {/* KBO Champion Status Card */}
                      <div className="gm-card p-4 flex flex-col justify-between gap-3">
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5 text-sm font-bold">
                              <Crown className="w-4 h-4 text-amber-500" />
                              <span>KBO 우승 구단 현황</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveTab('standings')}
                              className="text-[11px] font-semibold team-accent-text hover:underline"
                            >
                              우승 기록
                            </button>
                          </div>

                          {latestSimulatedChampion ? (
                            <div className="p-2.5 rounded border border-amber-500/40 bg-amber-500/5 space-y-1 text-xs">
                              <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                최근 시뮬레이션 우승 ({latestSimulatedChampion.season} 시즌)
                              </div>
                              <div className="flex items-center gap-2 font-extrabold text-sm">
                                <TeamLogo teamId={latestSimulatedChampion.championTeamId} size="sm" />
                                <span>{KBO_TEAMS[latestSimulatedChampion.championTeamId].name}</span>
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {latestSimulatedChampion.seriesScore} · KS MVP {latestSimulatedChampion.ksMvpName}
                              </div>
                            </div>
                          ) : (
                            <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs space-y-0.5">
                              <div className="font-bold">{career.season} 시즌 우승팀 미확정</div>
                              <div className="text-[11px] text-slate-500">
                                정규시즌 {career.totalRegularGames || 144}G + 포스트시즌 완료 시 한국시리즈 우승팀과 MVP가 기록됩니다.
                              </div>
                            </div>
                          )}

                          {defendingBaselineChampion && !latestSimulatedChampion && (
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs space-y-1">
                              <div className="text-[10px] font-semibold text-slate-400">
                                직전 {defendingBaselineChampion.season} 디펜딩 챔피언
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 font-bold">
                                  <TeamLogo teamId={defendingBaselineChampion.championTeamId} size="xs" />
                                  <span>{KBO_TEAMS[defendingBaselineChampion.championTeamId].name}</span>
                                </div>
                                <span className="font-mono-stats text-[11px] text-slate-500">
                                  vs{' '}
                                  {defendingBaselineChampion.runnerUpTeamId
                                    ? KBO_TEAMS[defendingBaselineChampion.runnerUpTeamId].shortName
                                    : '준우승'}{' '}
                                  {defendingBaselineChampion.seriesScore}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                      {/* League Environment · Difficulty · Salary Cap Compact Strip */}
                      {(() => {
                        const cap = computeSalaryCapSummary(career, career.playerTeamId);
                        const diffLabel = (DIFFICULTY_CONFIG[career.difficulty ?? '어려움'] ?? DIFFICULTY_CONFIG['어려움']).label;
                        const env = career.leagueEnv;
                        return (
                          <div className="gm-card px-4 py-3 space-y-2 text-xs">
                            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">리그 환경</div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 dark:text-slate-300">
                              <span>
                                난이도 <strong className="text-slate-900 dark:text-white">{diffLabel}</strong>
                              </span>
                              <span>·</span>
                              <span>
                                시즌 환경{' '}
                                <strong className="text-indigo-600 dark:text-indigo-400">
                                  {env?.regime ?? '균형'} (반발계수 {env?.ballCOR?.toFixed(3) ?? '0.415'})
                                </strong>
                              </span>
                              <span>·</span>
                              <span className="font-mono-stats">
                                샐러리캡 {cap.teamTop40PayrollBillion.toFixed(1)}억 / {cap.capBillion.toFixed(1)}억
                                {cap.overCapBillion > 0 ? (
                                  <strong className="text-rose-600 dark:text-rose-400 ml-1">
                                    (초과 +{cap.overCapBillion.toFixed(1)}억)
                                  </strong>
                                ) : (
                                  <strong className="text-emerald-600 dark:text-emerald-400 ml-1">(정상)</strong>
                                )}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              {career.phase === 'POSTSEASON' && (
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('postseason')}
                                  className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px]"
                                >
                                  가을야구 중계실 열기
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setActiveTab('analytics')}
                                className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                              >
                                데이터 분석센터 →
                              </button>
                            </div>
                          </div>
                        );
                      })()}
                      </div>
                    </div>
                  </details>
                </>
              )}
            </div>
          )}

          <Suspense
            fallback={
              <PageSkeleton label="화면 불러오는 중" />
            }
          >
          {liveSession &&
            createPortal(
              <Suspense
                fallback={
                  <div className="fixed inset-0 z-[90] overflow-hidden bg-slate-950">
                    <PageSkeleton label="실시간 중계 준비 중" full dark />
                  </div>
                }
              >
                <LiveGameView
                  key={`${liveSession.prepared.ctx.round}-${liveSession.prepared.seed}`}
                  prepared={liveSession.prepared}
                  userTeam={career.playerTeamId}
                  season={career.season}
                  series={
                    liveSession.series
                      ? { gameNo: liveSession.series.gameNo, totalGames: liveSession.series.totalGames }
                      : undefined
                  }
                  onFinish={finishLiveGame}
                />
              </Suspense>,
              document.body
            )}

          {activeTab === 'pregame' && (
            <PreGameAnalysisView
              career={career}
              pendingMode={pendingMatchMode}
              fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
              onStartSingleGame={(lockedPlan) => startLiveGame(career, lockedPlan)}
              onStartSeries={(lockedPlan) => startLiveGame(career, lockedPlan, true)}
              onSkipAnalysis={(lockedPlan) => {
                if (career.phase === 'POSTSEASON') runPostseasonGameNow(career, lockedPlan);
                else if (pendingMatchMode === 'series') runRegularSeriesNow(career, lockedPlan);
                else runRegularGameNow(career, lockedPlan);
              }}
              onEditMyLineup={() => {
                setReturnToPreGame(true);
                setActiveTab('roster');
              }}
              onSelectPlayer={setSelectedPlayerId}
              onBackToHome={() => setActiveTab('home')}
            />
          )}

          {activeTab === 'report' && (
            <SeriesReportView
              career={career}
              showDetailedByDefault={settings.showDetailedColumnsByDefault}
              fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
              onUpdateCareer={applyCareerUpdate}
              onSimulateNextSeries={handleSimulateNextSeries}
              onSimulatePostseasonGame={handleSimulatePostseason}
              onSelectPlayer={setSelectedPlayerId}
            />
          )}

          {activeTab === 'news' && (
            <NewsAndEventsView
              career={career}
              fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
              onUpdateCareer={applyCareerUpdate}
              onNotify={handleNotify}
              onSelectPlayer={setSelectedPlayerId}
            />
          )}

          {activeTab === 'postseason' && (
            <PostseasonView
              career={career}
              fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
              onPlayNextPostseasonGame={handleSimulatePostseason}
              onUpdateCareer={applyCareerUpdate}
              onSelectPlayer={setSelectedPlayerId}
              onOpenAwardsCeremony={() => setActiveTab('awards')}
              onReplayChampionCinematic={() => {
                const cineData = buildChampionshipCinematicData(career);
                if (cineData) setReplayChampionCinematic(cineData);
              }}
            />
          )}

          {activeTab === 'awards' && (
            <KboAwardsCeremonyView
              career={career}
              onUpdateCareer={applyCareerUpdate}
              onSelectPlayer={setSelectedPlayerId}
              onEnterOffseason={() => setActiveTab('offseason')}
              onStayForPosting={() => {
                setPostingFocusNonce((n) => n + 1);
                setActiveTab('draft');
                handleNotify(
                  '포스팅 신청 기간(11/1~12/5)입니다. 신청할 선수가 없으면 [오프시즌 단장실로 이동]을 누르세요.',
                  'info'
                );
              }}
            />
          )}

          {activeTab === 'offseason' && (
            <OffseasonHubView
              career={career}
              fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
              onUpdateCareer={applyCareerUpdate}
              onNavigateTab={(t, subTab) => {
                if (t === 'contracts' && subTab) {
                  setContractsSubTab(subTab);
                }
                setActiveTab(t);
              }}
              onOpenPosting={() => {
                setPostingFocusNonce((n) => n + 1);
                setActiveTab('draft');
              }}
              onSelectPlayer={setSelectedPlayerId}
            />
          )}

          {activeTab === 'standings' && (
            <StandingsAndScheduleView
              career={career}
              fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
              onSimulateNextSeries={handleSimulateNextSeries}
              onSimulatePostseasonGame={handleSimulatePostseason}
              onUpdateCareer={applyCareerUpdate}
              onNotify={handleNotify}
              onSelectPlayer={setSelectedPlayerId}
              initialSubTab={standingsSubTab}
            />
          )}

          {activeTab === 'calendar' && (
            <CalendarHubView career={career} onUpdateCareer={applyCareerUpdate} onNotify={handleNotify} />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsCenterView
              career={career}
              fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
              onSelectPlayer={(pl) => setSelectedPlayerId(pl.id)}
              onNavigateTab={(t) => setActiveTab(t)}
            />
          )}

          {activeTab === 'playerStats' && (
            <PlayerStatsCenterView career={career} onSelectPlayer={(pid) => setSelectedPlayerId(pid)} />
          )}

          {activeTab === 'roster' && (
            <div className="space-y-3">
              {returnToPreGame && (
                <div
                  data-testid="return-to-pregame-banner"
                  className="px-4 py-3 rounded-lg border-2 team-accent-border team-accent-soft flex flex-wrap items-center justify-between gap-2 text-xs shadow-sm"
                >
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <ClipboardCheck className="w-4 h-4 team-accent-text shrink-0" />
                    <span>
                      경기 전 라인업 수정 모드 — 타순·선발 로테이션을 수정한 뒤 전력 분석 화면으로 복귀하면 실제 출전 라인업에 즉시 반영됩니다.
                    </span>
                  </div>
                  <button
                    type="button"
                    data-testid="return-to-pregame-btn"
                    onClick={() => {
                      setReturnToPreGame(false);
                      setActiveTab('pregame');
                    }}
                    className="px-3.5 py-1.5 rounded-lg team-accent-btn font-black whitespace-nowrap cursor-pointer"
                  >
                    수정 완료 · 전력 분석으로 돌아가기 →
                  </button>
                </div>
              )}
              <RosterLineupView
                career={career}
                fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
                onUpdateCareer={applyCareerUpdate}
                onSelectPlayer={setSelectedPlayerId}
                manageRequest={manageRequest}
                onManageRequestHandled={() => setManageRequest(null)}
              />
            </div>
          )}

          {activeTab === 'contracts' && (
            <TransactionsView
              career={career}
              initialSubTab={contractsSubTab}
              fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
              onUpdateCareer={applyCareerUpdate}
              onSelectPlayer={setSelectedPlayerId}
              onOpenLeagueAcquisitions={() => setActiveTab('acquisitions')}
              onOpenPosting={() => {
                setPostingFocusNonce((n) => n + 1);
                setActiveTab('draft');
              }}
            />
          )}

          {activeTab === 'acquisitions' && (
            <LeagueAcquisitionsView
              career={career}
              onSelectPlayer={setSelectedPlayerId}
            />
          )}

          {activeTab === 'draft' && (
            <DraftPostingAwardsView
              career={career}
              fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
              onUpdateCareer={applyCareerUpdate}
              onSelectPlayer={setSelectedPlayerId}
              onOpenAwardsCeremony={() => setActiveTab('awards')}
              onOpenCalendar={() => setActiveTab('calendar')}
              onEnterNextSeason={handleEnterNextSeasonOffseason}
              onOpenFaMarket={() => {
                setContractsSubTab('fa');
                setActiveTab('contracts');
              }}
              focusDraftNonce={draftFocusNonce}
              focusPostingNonce={postingFocusNonce}
            />
          )}

          {activeTab === 'amateur' && (
            <AmateurAndOverseasView
              key={`${amateurFocus.subTab}-${amateurFocus.overseasId ?? 'none'}`}
              career={career}
              fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
              initialSubTab={amateurFocus.subTab}
              initialSelectedOverseasId={amateurFocus.overseasId}
              onUpdateCareer={applyCareerUpdate}
              onNotify={handleNotify}
            />
          )}

          {activeTab === 'futures' && (
            <LeagueHubView
              key="hub-futures"
              career={career}
              section="futures"
              fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
              onUpdateCareer={applyCareerUpdate}
              onNotify={handleNotify}
              onSelectPlayer={setSelectedPlayerId}
            />
          )}

          {activeTab === 'national' && (
            <LeagueHubView
              key="hub-national"
              career={career}
              section="national"
              fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
              onUpdateCareer={applyCareerUpdate}
              onNotify={handleNotify}
              onSelectPlayer={setSelectedPlayerId}
            />
          )}

          {activeTab === 'military' && (
            <LeagueHubView
              key="hub-military"
              career={career}
              section="military"
              fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
              onUpdateCareer={applyCareerUpdate}
              onNotify={handleNotify}
              onSelectPlayer={setSelectedPlayerId}
            />
          )}

          {activeTab === 'militaryQueue' && (
            <LeagueLifeHubSection
              key="life-military"
              career={career}
              fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
              defaultSubTab="military"
              onSelectPlayer={setSelectedPlayerId}
            />
          )}

          {activeTab === 'leagueLife' && (
            <LeagueLifeHubSection
              key="life-retired"
              career={career}
              fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
              defaultSubTab="retired"
              onSelectPlayer={setSelectedPlayerId}
            />
          )}

          {activeTab === 'history' && (
            <LeagueHubView
              key="hub-history"
              career={career}
              section="history"
              fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
              onUpdateCareer={applyCareerUpdate}
              onNotify={handleNotify}
              onSelectPlayer={setSelectedPlayerId}
            />
          )}

          {activeTab === 'stadium' && (
            <StadiumManagementView
              career={career}
              onUpdateCareer={applyCareerUpdate}
              onNotify={handleNotify}
            />
          )}

          {activeTab === 'finances' && (
            <FinancesSavesView
              career={career}
              savedCareers={savedCareers}
              onUpdateCareer={applyCareerUpdate}
              onImportJson={onImportJson}
              onSaveAsNewSlot={onSaveAsNewSlot}
              onSwitchCareer={onSwitchCareer}
              onRenameCareer={onRenameCareer}
              onDeleteCareer={onDeleteCareer}
            />
          )}

          {activeTab === 'editor' && (
            <div className="space-y-4">
              {/* 게임 설정 · 에디터 제어 패널 */}
              <div className="gm-card p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <Settings className="w-4 h-4 team-accent-text" />
                    <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      환경 설정 · 인게임 에디터
                    </h2>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        career.editorEnabled
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {career.editorEnabled ? '인게임 에디터 활성화' : '인게임 에디터 잠금'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          theme: settings.theme === 'dark' ? 'light' : 'dark',
                        })
                      }
                      className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold inline-flex items-center gap-1"
                    >
                      {settings.theme === 'dark' ? (
                        <Sun className="w-3.5 h-3.5 text-amber-400" />
                      ) : (
                        <Moon className="w-3.5 h-3.5" />
                      )}
                      <span>{settings.theme === 'dark' ? '라이트 모드' : '다크 모드'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSoundModalOpen(true)}
                      className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold inline-flex items-center gap-1"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-orange-500" />
                      <span>사운드 설정</span>
                    </button>
                    <button
                      type="button"
                      data-testid="ui-animation-toggle"
                      aria-pressed={settings.uiAnimations !== false}
                      onClick={() => onUpdateSettings({ ...settings, uiAnimations: settings.uiAnimations === false })}
                      className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold inline-flex items-center gap-1"
                      title="화면 전환·숫자 카운트업·팝업 등 화면 효과를 켜거나 끕니다 (경기 진행에는 영향 없음)"
                    >
                      <Sparkles className="w-3.5 h-3.5 team-accent-text" />
                      <span>화면 효과 {settings.uiAnimations === false ? '꺼짐' : '켜짐'}</span>
                    </button>
                    <label className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={settings.showDetailedColumnsByDefault}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            showDetailedColumnsByDefault: e.target.checked,
                          })
                        }
                        className="w-3.5 h-3.5 accent-orange-600"
                      />
                      <span>세부 스탯 컬럼 기본 표시</span>
                    </label>
                    <label
                      className={`px-2.5 py-1 rounded border inline-flex items-center gap-1.5 font-semibold cursor-pointer ${
                        settings.fogOfWarScouting
                          ? 'border-amber-500/60 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                      title="ON 시 타 구단·FA 선수의 OVR/POT가 추정 범위로 표시되며, 선수 상세에서 정밀 스카우트 파견(0.2억)으로 정확한 수치를 해금할 수 있습니다."
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(settings.fogOfWarScouting)}
                        onChange={(e) => {
                          const enabled = e.target.checked;
                          onUpdateSettings({
                            ...settings,
                            fogOfWarScouting: enabled,
                          });
                          handleNotify(
                            enabled
                              ? '리얼 스카우팅(안개) 모드를 켰습니다. 타 구단·FA 선수 능력치가 추정 범위로 표시되며 정밀 스카우트 파견(0.2억)으로 해금할 수 있습니다.'
                              : '리얼 스카우팅(안개) 모드를 껐습니다. 모든 선수의 정확한 능력치가 표시됩니다.',
                            'info'
                          );
                        }}
                        className="w-3.5 h-3.5 accent-amber-600"
                      />
                      <span>리얼 스카우팅(안개) 모드</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const nextEnabled = !career.editorEnabled;
                        applyCareerUpdate({
                          ...career,
                          editorEnabled: nextEnabled,
                        });
                        handleNotify(
                          nextEnabled
                            ? '현재 세이브에서 인게임 에디터를 활성화했습니다. 수정 내역은 이 세이브에만 반영됩니다.'
                            : '현재 세이브의 인게임 에디터를 잠금 처리했습니다.',
                          'info'
                        );
                      }}
                      className={`px-3 py-1 rounded font-bold inline-flex items-center gap-1 cursor-pointer ${
                        career.editorEnabled
                          ? 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          : 'bg-orange-600 hover:bg-orange-500 text-white'
                      }`}
                    >
                      {career.editorEnabled ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          <span>에디터 잠그기</span>
                        </>
                      ) : (
                        <>
                          <Unlock className="w-3.5 h-3.5" />
                          <span>에디터 활성화</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  인게임 에디터의 모든 수정 사항은 <strong>현재 세이브 [{career.label}]</strong>에만 반영되며, 새 게임 기본 데이터베이스나 다른 세이브에는 영향을 주지 않습니다.
                </p>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                  <RosterPatchPanel
                    career={career}
                    onUpdateCareer={applyCareerUpdate}
                    onNotify={handleNotify}
                  />
                </div>
              </div>

              {career.editorEnabled ? (
                <GameEditorView
                  mode="INGAME"
                  career={career}
                  onUpdateCareer={applyCareerUpdate}
                  onNotify={handleNotify}
                />
              ) : (
                <div className="gm-card p-8 text-center space-y-3">
                  <div className="w-11 h-11 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto">
                    <Lock className="w-5 h-5 text-slate-500" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      인게임 에디터가 잠겨 있습니다
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                      게임 시작 시 정통 모드(인게임 에디터 미사용)로 설정되었거나 잠금 상태입니다. 필요 시 위 설정 버튼 또는 아래 버튼으로 현재 세이브의 인게임 에디터를 활성화할 수 있습니다.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      applyCareerUpdate({ ...career, editorEnabled: true });
                      handleNotify('현재 세이브의 인게임 에디터를 활성화했습니다.', 'success');
                    }}
                    className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>현재 세이브에서 인게임 에디터 활성화</span>
                  </button>
                </div>
              )}
            </div>
          )}
          </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* 주요 계약·트레이드 속보 — 전용 연출·경기 중계·시즌 전환과 겹치지 않게 대기 */}
      <BreakingNews
        career={career}
        paused={Boolean(liveSession || showEventAnim || showMatchAnim || showChampionCinematic || seasonTransition)}
        onOpenNews={() => setActiveTab('news')}
      />
      {/* 우리 구단 선수 국가대표 발탁 팝업 — 중계·연출이 끝난 뒤 표시 */}
      <NationalCallupNotice
        career={career}
        paused={Boolean(liveSession || showEventAnim || showMatchAnim || showChampionCinematic || seasonTransition)}
        onOpenNational={() => setActiveTab('national')}
      />

      {/* Global Player Detail Modal */}
      <PlayerDetailModal
        career={career}
        playerId={selectedPlayerId}
        fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
        onClose={() => setSelectedPlayerId(null)}
        onUpdateCareer={onUpdateCareer}
        onManagePlayer={(pid) => {
          setSelectedPlayerId(null);
          setActiveTab('roster');
          setManageRequest({ id: pid, n: Date.now() });
        }}
        onComparePlayer={(pid) => {
          setSelectedPlayerId(null);
          setCompareModal({ open: true, leftId: pid });
        }}
      />

      {/* Global Player 1:1 Comparison Modal */}
      {compareModal.open && (
        <Suspense fallback={null}>
          <PlayerComparisonModal
            career={career}
            open={compareModal.open}
            initialLeftPlayerId={compareModal.leftId}
            fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
            onClose={() => setCompareModal({ open: false, leftId: null })}
            onOpenPlayerDetail={(pid) => {
              setCompareModal({ open: false, leftId: null });
              setSelectedPlayerId(pid);
            }}
          />
        </Suspense>
      )}

      {/* Global League-Wide Player Search Modal (#5 & #6) */}
      <GlobalPlayerSearchModal
        career={career}
        open={globalSearchOpen}
        fogOfWarScouting={Boolean(settings.fogOfWarScouting)}
        onClose={() => setGlobalSearchOpen(false)}
        onSelectKboPlayer={(pid) => setSelectedPlayerId(pid)}
        onJumpToOverseas={(permId) => {
          setAmateurFocus({ subTab: 'overseas', overseasId: permId });
          setActiveTab('amateur');
        }}
      />

      {/* Season Opening Year Transition Animation Modal */}
      {seasonTransition && (
        <SeasonOpeningTransitionModal
          fromSeason={seasonTransition.fromSeason}
          toSeason={seasonTransition.toSeason}
          teamId={career.playerTeamId}
          totalRegularGames={career.totalRegularGames}
          onComplete={() => setSeasonTransition(null)}
        />
      )}

      {/* KBO Event Animations Overlay Queue (Opening Day / Mega FA / Blockbuster Trade / Manager Change / Golden Glove / MVP·ROY / Retirement) */}
      {/* 한국시리즈 우승 애니메이션(showChampionCinematic / hasPendingChampionCinematic)이 완전히 종료된 뒤에만 시상식 등 후속 이벤트 애니메이션 재생 */}
      {showEventAnim &&
        (eventAnimQueue[0].type === 'RETIRED_NUMBER_CEREMONY' && activeRetiredCeremonyData ? (
          <RetiredNumberCinematic
            key={eventAnimQueue[0].id}
            data={activeRetiredCeremonyData}
            mode="replay"
            onClose={() => handleCompleteEventAnim(eventAnimQueue[0].id)}
          />
        ) : (
          <GameEventAnimations
            key={eventAnimQueue[0].id}
            event={eventAnimQueue[0]}
            season={career.season}
            onComplete={handleCompleteEventAnim}
          />
        ))}

      {/* Match Broadcast Progression Animation Modal */}
      <AnimatePresence>
        {showMatchAnim && matchAnimState && (
          <SeriesProgressModal
            title={matchAnimState.title}
            games={matchAnimState.games}
            playerTeamId={career.playerTeamId}
            allowSweepBanner={matchAnimState.allowSweepBanner}
            onComplete={handleCloseMatchAnim}
          />
        )}
      </AnimatePresence>

      {/* Broadcast-Grade Korean Series Championship Cinematic */}
      {showChampionCinematic && activeChampionCinematicData && (
        <ChampionshipCinematic
          data={activeChampionCinematicData}
          mvpPlayer={
            activeChampionCinematicData.ksMvpPlayerId
              ? career.players[activeChampionCinematicData.ksMvpPlayerId] ?? null
              : null
          }
          awardsPending={career.pendingAwardsCeremonySeason === activeChampionCinematicData.season}
          onViewNews={() => {
            if (replayChampionCinematic) {
              setReplayChampionCinematic(null);
            } else if (activeChampionEvent) {
              applyCareerUpdate(acknowledgeChampionEvent(career));
            }
            setActiveTab('news');
          }}
          onReturnToOffice={() => {
            if (replayChampionCinematic) {
              setReplayChampionCinematic(null);
            } else if (activeChampionEvent) {
              applyCareerUpdate(acknowledgeChampionEvent(career));
            }
            setActiveTab('home');
          }}
          onEnterAwards={() => {
            if (replayChampionCinematic) {
              setReplayChampionCinematic(null);
              setActiveTab('awards');
            } else {
              handleAcknowledgeChampion();
              setActiveTab('awards');
            }
          }}
        />
      )}
      <SoundSettingsModal
        open={soundModalOpen}
        onClose={() => setSoundModalOpen(false)}
      />

      {!isMobileUi && isNarrowViewport && (
        <button
          type="button"
          onClick={() => onUpdateSettings({ ...settings, uiMode: 'auto' })}
          className="fixed bottom-4 right-4 z-40 px-3 py-2 rounded-full team-accent-btn text-xs font-extrabold shadow-xl flex items-center gap-1.5"
        >
          <span>모바일 UI로 복귀</span>
        </button>
      )}

      {isMobileUi && (
        <>
          <MobileBottomNav
            activeGroupId={activeGroup.id}
            menuOpen={mobileMenuOpen}
            careerPhase={career.phase}
            offseasonReadiness={offseasonReadiness}
            pendingIncomingTradeCount={pendingIncomingTrades.length}
            secondaryAlertCount={secondaryMobileAlertCount}
            onSelectGroupById={(groupId) => {
              const target = NAV_GROUPS.find((g) => g.id === groupId);
              if (target) {
                setMobileMenuOpen(false);
                handleSelectNavGroup(target);
              }
            }}
            onToggleMenu={() => setMobileMenuOpen((v) => !v)}
          />
          <MobileFullMenuSheet
            open={mobileMenuOpen}
            career={career}
            teamName={teamInfo.name}
            settings={settings}
            audioSettings={audioSettings}
            navGroups={NAV_GROUPS}
            navSections={NAV_SECTIONS}
            activeGroupId={activeGroup.id}
            isRookieDraftOpenLive={isRookieDraftOpenLive}
            isAwardsCeremonyPending={isAwardsCeremonyPending}
            offseasonReadiness={offseasonReadiness}
            pendingIncomingTradeCount={pendingIncomingTrades.length}
            pendingNewsBadge={pendingNewsBadge}
            quickSaveDone={quickSaveDone}
            onClose={() => setMobileMenuOpen(false)}
            onSelectNavGroup={(grp) => {
              const target = NAV_GROUPS.find((g) => g.id === grp.id);
              if (target) handleSelectNavGroup(target);
            }}
            onOpenCoachContracts={() => {
              setContractsSubTab('coaches');
              setActiveTab('contracts');
            }}
            onOpenSearch={() => setGlobalSearchOpen(true)}
            onOpenCompare={() => setCompareModal({ open: true, leftId: null })}
            onQuickSave={handleQuickSave}
            onExportSave={handleQuickExportSave}
            onToggleMute={() => {
              const next = audioManager.toggleMasterMute();
              if (next.masterEnabled) {
                audioManager.unlockAudio();
                audioManager.play('button_click', { force: true });
              }
            }}
            onOpenSoundModal={() => setSoundModalOpen(true)}
            onToggleTheme={() =>
              onUpdateSettings({
                ...settings,
                theme: settings.theme === 'dark' ? 'light' : 'dark',
              })
            }
            onSwitchToDesktopUi={() =>
              onUpdateSettings({
                ...settings,
                uiMode: 'desktop',
              })
            }
            onExitToTitle={onExitToTitle}
          />
        </>
      )}
    </div>
  );
};
