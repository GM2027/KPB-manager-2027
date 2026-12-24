import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getCustomTeamLogosSnapshot, subscribeCustomTeamLogos } from '../utils/customTeamLogoRegistry';
import { isTeamNameCustomized } from '../utils/customTeamNameRegistry';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Lock, MapPin, Play, Shield, Sliders, Trophy, Unlock, Wallet, Home, Gauge, X } from 'lucide-react';
import { TEAM_STARTING_CASH_BILLION } from '../data/financesData';
import { FINAL_STANDINGS_2026_ORDER, HISTORICAL_BASELINE_CHAMPIONS, KBO_TEAMS } from '../data/kboTeams';
import { getClubTitleCount } from '../engine/leagueLifeEngine';
import { ChampionshipBadge } from './ChampionshipBadge';
import type { CareerSave } from '../types/kbo';
import { DIFFICULTY_CONFIG, SELECTABLE_DIFFICULTIES } from '../engine/deepFranchise';
import { countPreGameEditorChanges, loadPreGameEditorStore } from '../storage/editorStorage';
import { GameDifficulty, TeamId, UiLayoutMode } from '../types/kbo';
import { useMobileUi } from '../hooks/useMobileUi';
import { TeamLogo } from './TeamLogo';
import { resolvePublicAssetUrl } from '../utils/assetUrl';
import {
  getCustomClubSelectImageSnapshot,
  subscribeCustomClubSelectImage,
} from '../utils/customClubSelectImageRegistry';
import stadiumBgImg from '../assets/images/title_kbo_stadium_hero_1795524143792.jpg';
import {
  BroadcastHeading,
  ChallengeStars,
  team2026Summary,
  teamChallengeLevel,
  teamColors,
  teamEnglishName,
  teamStadiumImage,
} from './gmFlowShared';

interface NewGameWizardProps {
  defaultEditorEnabled?: boolean;
  uiMode?: UiLayoutMode;
  onCancel: () => void;
  onOpenPreGameEditor?: () => void;
  onConfirmStart: (
    teamId: TeamId,
    gmName: string,
    difficulty: GameDifficulty,
    editorEnabled: boolean
  ) => void | Promise<void>;
  onPreviewTeamColor?: (teamId: TeamId) => void;
}

const DIFFICULTIES: GameDifficulty[] = SELECTABLE_DIFFICULTIES;

/** CHOOSE YOUR CLUB 이미지 비율 (1672×941) · 깃발 위치 (가로 % 중심) */
const BANNER_ASPECT = 1672 / 941;
const BANNER_HOTSPOTS: { teamId: TeamId; x: number }[] = [
  { teamId: '한화', x: 6.5 }, // 대전 호크스
  { teamId: 'KIA', x: 16.3 }, // 광주 팬서스
  { teamId: '삼성', x: 25.9 }, // 대구 레오스
  { teamId: 'KT', x: 35.6 }, // 수원 소서러스
  { teamId: '키움', x: 45.3 }, // 서울 가디언즈
  { teamId: '두산', x: 54.8 }, // 서울 그리즐리스
  { teamId: 'SSG', x: 64.4 }, // 인천 익스플로러스
  { teamId: '롯데', x: 74.2 }, // 부산 타이탄즈
  { teamId: 'NC', x: 83.9 }, // 창원 랩터스
  { teamId: 'LG', x: 93.8 }, // 서울 듀오스
];



/** 사진 로딩 실패 시 팀 컬러 그라데이션만 남기는 배경 이미지 */
const StadiumBg: React.FC<{ teamId: TeamId; className?: string }> = ({ teamId, className = '' }) => {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <img
      src={teamStadiumImage(teamId)}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setFailed(true)}
      className={`absolute inset-0 w-full h-full object-cover ${className}`}
    />
  );
};

/** 새 게임 시작 시점(2027) 구단별 한국시리즈 통산 우승 횟수 — 실제 역대 기록(2026 포함) 기준 */
const newGameTitleCount = (tid: TeamId): number =>
  getClubTitleCount({ championHistory: HISTORICAL_BASELINE_CHAMPIONS } as CareerSave, tid);

export const NewGameWizard: React.FC<NewGameWizardProps> = ({
  defaultEditorEnabled = false,
  uiMode = 'auto',
  onCancel,
  onOpenPreGameEditor,
  onConfirmStart,
  onPreviewTeamColor,
}) => {
  const { isMobileUi } = useMobileUi(uiMode);
  const customClubSelectImage = useSyncExternalStore(
    subscribeCustomClubSelectImage,
    getCustomClubSelectImageSnapshot,
    getCustomClubSelectImageSnapshot
  );
  const [customBannerFailed, setCustomBannerFailed] = useState(false);
  useEffect(() => {
    setCustomBannerFailed(false);
  }, [customClubSelectImage]);
  const defaultClubSelectBannerSrc = resolvePublicAssetUrl('/cinematics/gmflow/choose-your-club.webp');
  const clubSelectBannerSrc =
    customClubSelectImage && !customBannerFailed ? customClubSelectImage : defaultClubSelectBannerSrc;
  const customLogos = useSyncExternalStore(
    subscribeCustomTeamLogos,
    getCustomTeamLogosSnapshot,
    getCustomTeamLogosSnapshot
  );
  /** 기본 깃발 그림에는 기본 로고가 그려져 있으므로, 로고·구단명을 바꾼 구단은 깃발 위에 새 로고를 덧그림 */
  const usesDefaultBanner = clubSelectBannerSrc === defaultClubSelectBannerSrc;
  const [selectedTeam, setSelectedTeam] = useState<TeamId>('삼성');
  const [gmName, setGmName] = useState('');
  const [difficulty, setDifficulty] = useState<GameDifficulty>('어려움');
  const [editorEnabled, setEditorEnabled] = useState<boolean>(defaultEditorEnabled);
  const [starting, setStarting] = useState<boolean>(false);
  // 구단 선택 시 상세 팝업 표시
  const [detailOpen, setDetailOpen] = useState<boolean>(false);
  // 화면 단계: CHOOSE YOUR CLUB 깃발 화면 → 팀 선택 카드 화면 (따로 표시)
  const [phase, setPhase] = useState<'flags' | 'grid'>('flags');

  // 깃발 화면은 잠시 보여준 뒤 팀 선택 화면으로 자동 전환
  useEffect(() => {
    if (phase !== 'flags') return;
    const t = window.setTimeout(() => setPhase('grid'), 4000);
    return () => window.clearTimeout(t);
  }, [phase]);
  const preGameStore = loadPreGameEditorStore();
  const preGameChangeCount = countPreGameEditorChanges(preGameStore);
  const gridRef = useRef<HTMLDivElement>(null);
  const setupRef = useRef<HTMLDivElement>(null);
  const gmInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    onPreviewTeamColor?.(selectedTeam);
  }, [selectedTeam, onPreviewTeamColor]);

  const teamInfo = KBO_TEAMS[selectedTeam];
  const cashOf = (tid: TeamId) =>
    typeof preGameStore.clubCashOverrides[tid] === 'number' ? preGameStore.clubCashOverrides[tid]! : TEAM_STARTING_CASH_BILLION[tid];
  const selectedCash = cashOf(selectedTeam);
  const colors = teamColors(selectedTeam);
  const record = team2026Summary(selectedTeam);
  const challenge = teamChallengeLevel(selectedTeam);
  const order = FINAL_STANDINGS_2026_ORDER;
  const cycleTeam = (dir: 1 | -1) => {
    const idx = order.indexOf(selectedTeam);
    setSelectedTeam(order[(idx + dir + order.length) % order.length]);
  };

  const pickTeam = (tid: TeamId) => {
    setSelectedTeam(tid);
    setPhase('grid');
    setDetailOpen(true);
  };

  // 상세 팝업: ESC 닫기 · 좌우 화살표 키로 구단 이동
  useEffect(() => {
    if (!detailOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDetailOpen(false);
      else if (e.key === 'ArrowLeft') cycleTeam(-1);
      else if (e.key === 'ArrowRight') cycleTeam(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleStart = async () => {
    if (starting) return;
    setStarting(true);
    try {
      await onConfirmStart(selectedTeam, gmName, difficulty, editorEnabled);
    } finally {
      setStarting(false);
    }
  };

  return (
    // 구단 선택 화면은 방송 그래픽 스타일의 다크 톤으로 고정
    <div className="dark relative min-h-screen bg-[#060a14] text-slate-100 flex flex-col">
      {/* 팀 선택 화면 전체 배경: 야간 야구장 (어둡게 처리) */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <img
          src={stadiumBgImg}
          alt=""
          draggable={false}
          className="absolute inset-0 w-full h-full object-cover opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#060a14]/45 via-[#060a14]/65 to-[#060a14]/88" />
      </div>
      <div className="h-1 w-full transition-all duration-300" style={{ background: `linear-gradient(90deg, ${colors.primary}, ${colors.bright})` }} />
      <header className="border-b border-white/10 bg-[#070c18]/95 backdrop-blur sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <button
            type="button"
            onClick={onCancel}
            className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-300 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>타이틀로 돌아가기</span>
          </button>
          <div className="text-xs font-semibold text-slate-400 flex items-center gap-2 min-w-0">
            <span className="truncate">{isMobileUi ? '2027 구단 선택' : '새 게임 시작 · 2027시즌 구단 선택 (2027-01-01 개시)'}</span>
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold shrink-0" style={{ color: colors.bright }}>
              <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: colors.primary }} />
              {teamInfo.shortName} 컬러 테마 적용
            </span>
          </div>
        </div>
      </header>

      <main className={`relative flex-1 w-full ${isMobileUi ? 'pb-36' : 'pb-10'}`}>
        {/* ── CHOOSE YOUR CLUB 배너 (야간 구장 · 깃대에 휘날리는 10구단 깃발 · 클릭 시 구단 선택) ── */}
        {phase === 'flags' && (
          // CHOOSE YOUR CLUB 전체 화면 (보내주신 이미지를 화면에 꽉 차게 · 깃발 클릭 시 구단 선택)
          <section
            className="fixed inset-0 z-[35] overflow-hidden bg-[#050a1c] animate-[ngFade_400ms_ease-out_both]"
            aria-label="CHOOSE YOUR CLUB · 당신의 팀을 선택하세요"
          >
            {/* 가로가 넓은 화면에서 이미지가 세로로 넘칠 때 위쪽 KPB 로고가 잘리지 않도록 위에 맞춤 (넘치는 부분은 아래 바닥 반사) */}
            <div
              className="absolute left-1/2 top-0 -translate-x-1/2"
              style={{ width: `max(100vw, calc(100vh * ${BANNER_ASPECT}))`, aspectRatio: String(BANNER_ASPECT) }}
            >
              <img
                src={clubSelectBannerSrc}
                alt="CHOOSE YOUR CLUB · 당신의 팀을 선택하세요"
                draggable={false}
                onError={() => {
                  if (customClubSelectImage && !customBannerFailed) {
                    setCustomBannerFailed(true);
                  }
                }}
                className="absolute inset-0 w-full h-full object-cover select-none"
              />
              {BANNER_HOTSPOTS.map(({ teamId: tid, x }, i) => {
                const c = teamColors(tid);
                const active = tid === selectedTeam;
                return (
                  <button
                    key={`${tid}-${i}`}
                    type="button"
                    onClick={() => pickTeam(tid)}
                    aria-label={`${KBO_TEAMS[tid].name} 선택`}
                    className="absolute top-[37%] h-[40%] w-[8.8%] -translate-x-1/2 rounded-sm cursor-pointer transition-all duration-200 hover:bg-white/10 hover:shadow-[0_0_26px_rgba(255,255,255,0.35)]"
                    style={{ left: `${x}%`, boxShadow: active ? `0 0 0 3px ${c.bright}, 0 0 30px 4px ${c.bright}aa` : undefined }}
                  >
                    {usesDefaultBanner && (customLogos[tid] || isTeamNameCustomized(tid)) && (
                      <span
                        className="absolute inset-x-0 top-[7%] -bottom-[6%] flex flex-col items-center justify-center gap-[6%] pointer-events-none"
                        style={{ background: `linear-gradient(100deg, ${c.secondary}, ${c.primary} 45%, ${c.secondary})` }}
                      >
                        <TeamLogo teamId={tid} size="xl" bare className="!w-[92%] !h-auto aspect-square" />
                        <span className="px-1 text-center text-[clamp(10px,1.5vw,26px)] font-black leading-tight text-white drop-shadow">
                          {KBO_TEAMS[tid].shortName}
                        </span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {/* 상단: 타이틀로 돌아가기 */}
            <button
              type="button"
              onClick={onCancel}
              className="absolute top-4 left-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/45 hover:bg-black/70 text-xs sm:text-sm font-bold text-white/90 cursor-pointer backdrop-blur"
            >
              <ArrowLeft className="w-4 h-4" /> 타이틀로 돌아가기
            </button>
            {/* 하단: 팀 선택으로 */}
            <div className="absolute inset-x-0 bottom-[5vh] flex flex-col items-center gap-2 animate-[ngFade_500ms_ease-out_700ms_both]">
              <button
                type="button"
                onClick={() => setPhase('grid')}
                className="inline-flex items-center gap-1.5 px-7 py-3 rounded-full border border-white/30 bg-black/45 hover:bg-black/65 text-sm sm:text-base font-black text-white cursor-pointer backdrop-blur"
              >
                팀 선택으로 <ChevronRight className="w-4 h-4" />
              </button>
              <span className="text-[11px] sm:text-xs text-white/70 font-semibold drop-shadow">깃발을 눌러 바로 구단을 고를 수도 있습니다</span>
            </div>
          </section>
        )}

        {phase === 'grid' && (
        <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
          {/* ── 팀 선택 그리드 ─────────────────────────────────────── */}
          <section ref={gridRef} className="scroll-mt-20 animate-[ngFade_450ms_ease-out_both]">
            <div className="flex items-end justify-between gap-2 mb-3">
              <div className="flex items-baseline gap-2.5 shrink-0">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white whitespace-nowrap">팀 선택</h1>
                <span className="text-xs sm:text-sm font-bold italic text-slate-400 whitespace-nowrap">Choose Your Club</span>
              </div>
              <div className="hidden sm:block text-xs font-medium text-slate-400 tabular-nums text-right">시즌 2027 · 144경기 · 가상 선수 DB</div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
              {order.map((tid, i) => {
                const info = KBO_TEAMS[tid];
                const c = teamColors(tid);
                const active = tid === selectedTeam;
                const rank = team2026Summary(tid)?.finalRank;
                return (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => pickTeam(tid)}
                    className={`group relative h-[124px] sm:h-[140px] rounded-xl overflow-hidden text-left cursor-pointer transition-[transform,box-shadow] duration-200 ${
                      active ? 'scale-[1.04] z-[1]' : 'hover:-translate-y-1'
                    }`}
                    style={{
                      animation: `ngCardIn 520ms cubic-bezier(.22,1,.36,1) ${120 + i * 60}ms backwards`,
                      boxShadow: active
                        ? `0 0 0 2px #fff, 0 0 0 4px ${c.bright}, 0 0 34px 4px ${c.bright}99`
                        : 'inset 0 0 0 1px rgba(255,255,255,0.18), 0 10px 24px -10px rgba(0,0,0,0.85)',
                    }}
                  >
                    <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${c.secondary}, ${c.primary})` }} />
                    <StadiumBg teamId={tid} className="opacity-90 transition-transform duration-500 group-hover:scale-110" />
                    <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, rgba(5,10,28,0.15) 0%, rgba(5,10,28,0.25) 45%, ${c.primary}cc 82%, ${c.secondary} 100%)` }} />
                    <div className="absolute inset-x-0 top-0 h-[3px]" style={{ background: c.primary }} />
                    {rank != null && (
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/55 text-[10px] font-black text-white/90 tabular-nums">
                        2026 {rank}위
                      </span>
                    )}
                    {active && (
                      <span className="absolute top-2 right-2 w-5 h-5 rounded-full flex items-center justify-center" style={{ background: c.bright }}>
                        <Check className="w-3.5 h-3.5 text-white" />
                      </span>
                    )}
                    <div className="absolute inset-x-0 top-[12%] flex justify-center">
                      <div className="drop-shadow-[0_6px_14px_rgba(0,0,0,0.55)] transition-transform duration-300 group-hover:scale-110">
                        <TeamLogo teamId={tid} size="lg" bare className="!w-16 !h-16 sm:!w-20 sm:!h-20" />
                      </div>
                    </div>
                    <div className="absolute inset-x-0 bottom-0 px-2.5 pb-2 text-center">
                      <div className="text-[12px] sm:text-[13px] font-black text-white truncate">{info.name}</div>
                      <div className="flex justify-center min-h-[16px] mt-0.5"><ChampionshipBadge tone="white" count={newGameTitleCount(tid)} textClassName="text-[12px]" /></div>
                      <div className="text-[10px] font-bold text-white/65 truncate">{info.city}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* ── 선택 구단 상세 팝업 (구장 사진 · 팀 컬러 사선 배너 + 대형 로고 · 구단 정보) ── */}
          {detailOpen && (
            <div
              className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto p-3 sm:p-6 bg-black/70 backdrop-blur-sm animate-[ngFade_200ms_ease-out_both]"
              role="dialog"
              aria-modal="true"
              aria-label={`${teamInfo.name} 구단 정보`}
              onClick={() => setDetailOpen(false)}
            >
              <div
                key={selectedTeam}
                onClick={(e) => e.stopPropagation()}
                className="relative w-full max-w-6xl rounded-xl overflow-hidden border border-white/15 bg-[#060a16] shadow-[0_40px_120px_-20px_rgba(0,0,0,0.95)] animate-[ngPop_320ms_cubic-bezier(.22,1,.36,1)_both]"
              >
                <div className="relative md:flex md:min-h-[400px]">
                  {/* 좌: 구단 홈구장 사진 */}
                  <div className="relative h-[240px] sm:h-[270px] md:absolute md:inset-0 md:h-auto overflow-hidden">
                    {/* 좌: 선택 구단 홈구장 (야간 하늘 배경 위) */}
                    <div className="absolute inset-y-0 left-0 w-full md:w-[48%] overflow-hidden" style={{ background: `radial-gradient(ellipse at 40% 35%, ${colors.primary}55 0%, #0b1430 55%, #050914 100%)` }}>
                      <div className="absolute inset-0 animate-[ngKen_9s_ease-out_both]">
                        <StadiumBg key={selectedTeam} teamId={selectedTeam} className="object-[40%_50%]" />
                      </div>
                    </div>
                    <div className="absolute inset-0 md:w-[48%] bg-gradient-to-b from-black/10 via-transparent to-black/45" />
                    <div className="absolute inset-0 md:w-[48%]" style={{ background: `linear-gradient(90deg, transparent 55%, ${colors.secondary}99 100%)` }} />

                    {/* 중: 팀 컬러 사선 깃발 (광택 · 주름) + 대형 로고 */}
                    <div
                      className="absolute inset-y-0 right-[-6%] w-[78%] md:right-auto md:left-[24%] md:w-[42%] overflow-hidden animate-[ngClothIn_520ms_cubic-bezier(.22,1,.36,1)_60ms_both]"
                      style={{ clipPath: 'polygon(26% 0, 100% 0, 74% 100%, 0 100%)' }}
                    >
                      <div className="absolute inset-0" style={{ background: `linear-gradient(160deg, ${colors.primary} 0%, ${colors.primary} 42%, ${colors.secondary} 110%)` }} />
                      <div
                        className="absolute inset-0 mix-blend-overlay"
                        style={{
                          background:
                            'linear-gradient(104deg, rgba(0,0,0,.45) 0%, rgba(0,0,0,0) 14%, rgba(255,255,255,.35) 24%, rgba(255,255,255,0) 34%, rgba(0,0,0,.35) 48%, rgba(255,255,255,.22) 60%, rgba(0,0,0,0) 70%, rgba(0,0,0,.4) 84%, rgba(255,255,255,.15) 92%, rgba(0,0,0,.5) 100%)',
                        }}
                      />
                      <div className="absolute inset-0 bg-black/25" />
                      <div className="absolute inset-0 opacity-25" style={{ background: 'repeating-linear-gradient(112deg, rgba(255,255,255,.12) 0 1px, transparent 1px 7px)' }} />
                      <div className="absolute -inset-y-4 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent skew-x-[-18deg] animate-[ngSheen_3.6s_ease-in-out_700ms_infinite]" />
                      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 45%, rgba(255,255,255,.22), transparent 60%)' }} />
                      <div className="absolute inset-y-0 left-0 right-0" style={{ boxShadow: 'inset 0 0 60px rgba(0,0,0,.45)' }} />
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="animate-[ngLogoIn_560ms_cubic-bezier(.22,1,.36,1)_200ms_both] drop-shadow-[0_22px_34px_rgba(0,0,0,0.6)]">
                          <TeamLogo teamId={selectedTeam} size="xl" bare className="!w-40 !h-40 sm:!w-48 sm:!h-48 md:!w-56 md:!h-56" />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 우: 구단 정보 + 버튼 */}
                  <div
                    className="relative md:ml-auto md:w-[46%] md:min-h-[400px] px-5 sm:px-8 md:pl-[9%] md:pr-14 py-5 md:py-8 flex flex-col justify-center gap-5 bg-gradient-to-br from-[#121a33] via-[#0b1124] to-[#060914]"
                    style={{ clipPath: isMobileUi ? undefined : 'polygon(18% 0, 100% 0, 100% 100%, 0 100%)' }}
                  >
                    {!isMobileUi && (
                      <div
                        className="absolute inset-y-0 left-0 w-[18.2%] pointer-events-none"
                        style={{ background: `linear-gradient(90deg, transparent 0, transparent calc(100% - 2px), ${colors.bright}66 100%)`, clipPath: 'polygon(100% 0, 100% 0, 0 100%, 0 100%)' }}
                      />
                    )}
                    <div className="animate-[ngFadeUp_480ms_ease-out_180ms_both]">
                      <div className="flex items-center gap-3 flex-wrap"><div className="text-[clamp(28px,3.4vw,42px)] font-black italic tracking-tight text-white leading-none drop-shadow">{teamInfo.name}</div><ChampionshipBadge tone="white" count={newGameTitleCount(selectedTeam)} textClassName="text-base" /></div>
                      <div className="mt-2 text-sm sm:text-lg font-bold italic tracking-wide text-slate-400 uppercase">{teamEnglishName(selectedTeam) !== teamInfo.name.toUpperCase() ? teamEnglishName(selectedTeam) : teamInfo.shortName}</div>
                    </div>
                    <dl className="divide-y divide-white/10 text-[13px] sm:text-[15px] animate-[ngFadeUp_480ms_ease-out_260ms_both]">
                      {[
                        { icon: MapPin, k: '연고지', v: teamInfo.city },
                        { icon: Home, k: '홈구장', v: teamInfo.stadium },
                        {
                          icon: Trophy,
                          k: '최근 성적',
                          v: record
                            ? `2026시즌 ${record.finalRank}위 (${record.wins}승${record.draws > 0 ? ` ${record.draws}무` : ''} ${record.losses}패)`
                            : '창단 첫 시즌',
                        },
                        { icon: Wallet, k: '시작 자금', v: `${selectedCash}억 원` },
                      ].map(({ icon: Icon, k, v }) => (
                        <div key={k} className="grid grid-cols-[112px_1fr] items-center gap-2 py-2">
                          <dt className="flex items-center gap-2.5 text-slate-300 font-bold">
                            <Icon className="w-4 h-4 text-slate-300" /> {k}
                          </dt>
                          <dd className="text-white font-semibold">{v}</dd>
                        </div>
                      ))}
                      <div className="grid grid-cols-[112px_1fr] items-center gap-2 py-2">
                        <dt className="flex items-center gap-2.5 text-slate-300 font-bold">
                          <Gauge className="w-4 h-4 text-slate-300" /> 선택 난이도
                        </dt>
                        <dd className="text-white font-semibold flex items-center gap-2">
                          <ChallengeStars stars={challenge.stars} /> <span className="text-slate-300">({challenge.label})</span>
                        </dd>
                      </div>
                    </dl>
                    <div className="flex flex-col sm:flex-row gap-3 animate-[ngFadeUp_480ms_ease-out_340ms_both]">
                      <button
                        type="button"
                        onClick={() => setDetailOpen(false)}
                        className="sm:flex-1 whitespace-nowrap inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-md border border-white/25 bg-[#0a1020]/90 hover:bg-white/10 text-sm sm:text-[15px] font-bold text-white cursor-pointer transition-colors"
                      >
                        <ChevronLeft className="w-4 h-4" /> 다른 구단 보기
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDetailOpen(false);
                          window.setTimeout(() => {
                            setupRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            window.setTimeout(() => gmInputRef.current?.focus({ preventScroll: true }), 450);
                          }, 60);
                        }}
                        className="sm:flex-[1.3] whitespace-nowrap inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-md text-base sm:text-lg font-black text-white cursor-pointer hover:brightness-110 transition"
                        style={{
                          background: `linear-gradient(180deg, ${colors.bright} 0%, ${colors.primary} 55%, ${colors.secondary} 100%)`,
                          boxShadow: `0 0 0 1px rgba(255,255,255,.35) inset, 0 0 0 1px ${colors.bright}, 0 0 24px ${colors.bright}66`,
                        }}
                      >
                        이 팀으로 시작 <ChevronRight className="w-5 h-5" />
                      </button>
                    </div>
                  </div>

                  {/* 좌우 화살표 · 닫기 */}
                  <button
                    type="button"
                    onClick={() => cycleTeam(-1)}
                    aria-label="이전 구단"
                    className="absolute left-1 sm:left-2 top-[120px] sm:top-[135px] md:top-1/2 -translate-y-1/2 w-10 h-14 text-white/90 hover:text-white hover:scale-110 flex items-center justify-center cursor-pointer z-10 transition drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]"
                  >
                    <ChevronLeft className="w-9 h-9" strokeWidth={2.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => cycleTeam(1)}
                    aria-label="다음 구단"
                    className="absolute right-1 sm:right-2 top-[120px] sm:top-[135px] md:top-1/2 -translate-y-1/2 w-10 h-14 text-white/90 hover:text-white hover:scale-110 flex items-center justify-center cursor-pointer z-10 transition drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]"
                  >
                    <ChevronRight className="w-9 h-9" strokeWidth={2.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailOpen(false)}
                    aria-label="닫기"
                    className="absolute right-3 top-3 w-8 h-8 rounded-full bg-black/40 hover:bg-black/70 text-white/80 flex items-center justify-center cursor-pointer z-10"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          <div ref={setupRef} className="scroll-mt-20 space-y-5">
            {/* Difficulty Selector (#6: 기본 추천 '어려움') */}
            <div className="border border-white/10 bg-[#0a1020] rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                  <Shield className="w-4 h-4" style={{ color: colors.bright }} />
                  <span>프런트 운영 난이도 선택</span>
                </div>
                <span className="text-[11px] text-slate-400">
                  경기 결과는 절대 인위 조작되지 않으며, 타 구단 경쟁·에이전트 기준·예산 압박에 반영됩니다.
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {DIFFICULTIES.map((diffKey) => {
                  const cfg = DIFFICULTY_CONFIG[diffKey];
                  const active = difficulty === diffKey;
                  return (
                    <button
                      key={diffKey}
                      type="button"
                      onClick={() => setDifficulty(diffKey)}
                      className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                        active ? 'bg-white/[0.06]' : 'border-white/10 hover:bg-white/[0.04]'
                      }`}
                      style={active ? { borderColor: colors.bright } : undefined}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-white">{cfg.label}</span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono-stats font-bold px-1.5 py-0.5 rounded bg-white/10 text-slate-300">
                            외인 갱신 {cfg.maxForeignMarketRefreshesPerSeason}회
                          </span>
                          {active && <Check className="w-3.5 h-3.5" style={{ color: colors.bright }} />}
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{cfg.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Editor Usage Selector */}
            <div className="border border-white/10 bg-[#0a1020] rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                  <Sliders className="w-4 h-4" style={{ color: colors.bright }} />
                  <span>에디터 사용 여부 선택</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-slate-400">
                    {preGameChangeCount > 0 ? (
                      <span className="text-orange-400 font-bold">프리게임 수정 {preGameChangeCount}건 새 게임 자동 반영</span>
                    ) : (
                      '프리게임 수정 없음 (기본 DB)'
                    )}
                  </span>
                  {onOpenPreGameEditor && (
                    <button
                      type="button"
                      onClick={onOpenPreGameEditor}
                      className="px-2.5 py-1 rounded border border-orange-500/40 bg-orange-950/40 text-orange-300 hover:bg-orange-900/50 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Sliders className="w-3 h-3" />
                      <span>프리게임 에디터</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  {
                    on: false,
                    icon: <Lock className="w-3.5 h-3.5 text-slate-400" />,
                    title: '인게임 에디터 미사용 (정통 모드)',
                    desc: '진행 중인 세이브의 선수 능력치·계약·재정 실시간 수정을 잠급니다. (프리게임 수정사항은 새 게임 시작 시 정상 반영)',
                  },
                  {
                    on: true,
                    icon: <Unlock className="w-3.5 h-3.5 text-orange-400" />,
                    title: '인게임 에디터 사용 허용',
                    desc: '시즌 진행 중 [리그 · 관리 → 에디터 · 설정]에서 선수·신규 생성·병역·계약·재정을 수정하고 이력 복구를 사용할 수 있습니다.',
                  },
                ].map((opt) => {
                  const active = editorEnabled === opt.on;
                  return (
                    <button
                      key={String(opt.on)}
                      type="button"
                      onClick={() => setEditorEnabled(opt.on)}
                      className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                        active ? 'bg-white/[0.06]' : 'border-white/10 hover:bg-white/[0.04]'
                      }`}
                      style={active ? { borderColor: colors.bright } : undefined}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-white inline-flex items-center gap-1.5">
                          {opt.icon}
                          <span>{opt.title}</span>
                        </span>
                        {active && <Check className="w-3.5 h-3.5" style={{ color: colors.bright }} />}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Team + GM Name + Start CTA */}
            {!isMobileUi && (
              <div
                className="relative overflow-hidden rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 border"
                style={{ borderColor: `${colors.bright}66`, background: `linear-gradient(90deg, ${colors.primary}33, #0a1020 55%)` }}
              >
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-white/95 flex items-center justify-center p-1.5">
                    <TeamLogo teamId={selectedTeam} size="lg" bare className="!w-full !h-full" />
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">
                      선택 구단 · 난이도 {DIFFICULTY_CONFIG[difficulty].label} · {editorEnabled ? '인게임 에디터 ON' : '정통 모드 (에디터 OFF)'}
                    </div>
                    <div className="text-base font-black text-white">
                      {teamInfo.name} · <span className="font-mono-stats text-emerald-400">{selectedCash}억 원</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <input
                    ref={gmInputRef}
                    type="text"
                    value={gmName}
                    onChange={(e) => setGmName(e.target.value)}
                    placeholder="단장 이름 (선택 입력)"
                    maxLength={16}
                    className="px-3 py-2 text-sm rounded-lg border border-white/15 bg-black/30 text-white placeholder:text-slate-500 focus:outline-none focus:border-white/40"
                  />
                  <button
                    type="button"
                    onClick={onCancel}
                    className="px-4 py-2 text-sm font-bold rounded-lg border border-white/15 text-slate-300 hover:bg-white/10 cursor-pointer"
                  >
                    취소
                  </button>
                  <button
                    type="button"
                    disabled={starting}
                    onClick={handleStart}
                    className="px-5 py-2 text-sm font-black rounded-lg text-white flex items-center justify-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer shadow-lg hover:brightness-110"
                    style={{ background: `linear-gradient(90deg, ${colors.primary}, ${colors.bright})` }}
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>{starting ? '구단 준비 중...' : '단장 취임 시작'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
        )}
      </main>

      {isMobileUi && !detailOpen && phase === 'grid' && (
        <div className="fixed bottom-0 inset-x-0 z-30 border-t border-white/10 bg-[#070c18]/95 backdrop-blur-md px-3.5 py-3 shadow-[0_-6px_24px_rgba(0,0,0,0.5)] mobile-safe-bottom space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-full bg-white/95 flex items-center justify-center p-0.5 shrink-0">
                <TeamLogo teamId={selectedTeam} size="sm" bare className="!w-full !h-full" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-white truncate">
                  {teamInfo.name} · <span className="font-mono-stats text-emerald-400">{selectedCash}억</span>
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  난이도 {DIFFICULTY_CONFIG[difficulty].label} · {editorEnabled ? '에디터 ON' : '정통 모드'}
                </div>
              </div>
            </div>
            <input
              ref={isMobileUi ? gmInputRef : undefined}
              type="text"
              value={gmName}
              onChange={(e) => setGmName(e.target.value)}
              placeholder="단장 이름"
              maxLength={16}
              className="w-32 px-2.5 py-1.5 text-xs rounded-lg border border-white/15 bg-black/30 text-white placeholder:text-slate-500 focus:outline-none"
            />
          </div>
          <button
            type="button"
            disabled={starting}
            onClick={handleStart}
            className="w-full min-h-[44px] px-4 py-2.5 text-sm font-extrabold rounded-xl text-white flex items-center justify-center gap-2 disabled:opacity-60"
            style={{ background: `linear-gradient(90deg, ${colors.primary}, ${colors.bright})` }}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{starting ? '구단 준비 중...' : `${teamInfo.shortName} 단장 취임 시작`}</span>
          </button>
        </div>
      )}
      <style>{`@keyframes ngFlagWave { 0%,100% { transform: perspective(600px) rotateY(-14deg) skewY(-2deg); } 50% { transform: perspective(600px) rotateY(8deg) skewY(2.5deg); } } @keyframes ngFlagRise { from { opacity: 0; transform: translateY(40px); } to { opacity: 1; transform: none; } } @keyframes ngCardIn { from { opacity: 0; transform: translateY(18px) scale(.96); } to { opacity: 1; transform: none; } } @keyframes ngFade { from { opacity: 0 } to { opacity: 1 } } @keyframes ngPop { from { opacity: 0; transform: translateY(16px) scale(.97) } to { opacity: 1; transform: none } } @keyframes ngKen { from { transform: scale(1.12); } to { transform: scale(1.03); } } @keyframes ngClothIn { from { opacity: 0; transform: translateX(-40px); } to { opacity: 1; transform: translateX(0); } } @keyframes ngSheen { 0% { left: -40%; } 60%,100% { left: 120%; } } @keyframes ngFadeUp { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } } @keyframes ngLogoIn { from { opacity: 0; transform: scale(.82) } to { opacity: 1; transform: scale(1) } } .no-scrollbar::-webkit-scrollbar{display:none} .no-scrollbar{scrollbar-width:none}`}</style>
    </div>
  );
};
