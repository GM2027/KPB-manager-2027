import { EXTENDED_COACH_ROLES } from '../data/coachesData';
import React, { useMemo, useState } from 'react';
import { ForeignLastSeasonStats } from './ForeignLastSeasonStats';
import { getForeignLastSeasonYear } from '../engine/foreignLastSeason';
import { sanitizeOverseasDisplayText } from '../data/overseasLeagueBranding';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Crown,
  Dumbbell,
  Flame,
  Globe2,
  Play,
  Shield,
  Sparkles,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { KBO_TEAMS, STANDARD_TEAM_IDS } from '../data/kboTeams';
import {
  autoOrganizeExpansionRosterAndLineup,
  confirmExpansionSpecialDraft,
  createExpansionVirtualFreeAgent,
  EXPANSION_OFFICIAL_FA_MAX_ATTEMPTS,
  EXPANSION_SETUP_STEPS,
  ExpansionOfficialFaQuote,
  getExpansionFreeAndReleasedPool,
  getExpansionOfficialFaPool,
  getExpansionSpecialDraftPool,
  launchExpansion2027RegularSeason,
  negotiateExpansionOfficialFa,
  runExpansionExhibitionSeries,
  runExpansionSpringCamp,
  setExpansionSetupStep,
  signExpansionFreeAgent,
  validateExpansionRosterReadiness,
} from '../engine/expansionEngine';
import {
  calculateExactFaContractBreakdown,
  getTeamExternalFaSigningCount,
  MAX_EXTERNAL_FA_PER_CLUB,
} from '../engine/faCompetitionEngine';
import {
  getTeamForeignQuotaLimits,
  KBO_EQUAL_FIRST_TEAM_ACTIVE_LIMIT,
  KBO_EQUAL_FIRST_TEAM_REGISTERED_LIMIT,
  KBO_EQUAL_OFFICIAL_ROSTER_LIMIT,
} from '../engine/expansionRules';
import {
  getAvailableFaCoaches,
  getForeignScoutMarket,
  hireFaCoach,
  signForeignCandidate,
} from '../engine/transactions';
import {
  CareerSave,
  Coach,
  ExpansionWizardStepId,
  Player,
  Position,
  TeamId,
} from '../types/kbo';
import {
  buildDefaultExpansionLogoDataUrl,
  buildDefaultExpansionUniformDataUrl,
} from '../utils/expansionClubRegistry';
import { getHandednessBadgeClass, resolveForeignCandidateHandedness } from '../utils/handedness';
import { DraftBoardPanel } from './DraftBoardPanel';
import { StadiumImage } from './StadiumImage';
import { TeamLogo } from './TeamLogo';

interface ExpansionPreseasonHubProps {
  career: CareerSave;
  fogOfWarScouting?: boolean;
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
  onOpenSectionTab: (tab: 'roster' | 'contracts' | 'finances' | 'standings') => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

function summarizeRecent3Y(p: Player): string {
  const recent = (p.historicalSeasons ?? []).slice(-3);
  if (recent.length === 0) return '1군 기록 적음';
  const last = recent[recent.length - 1];
  if (p.role === '타자' && (last.AB ?? 0) > 0) {
    const avg = (last.AVG ?? ((last.H ?? 0) / Math.max(1, last.AB ?? 1))).toFixed(3).replace(/^0/, '');
    return `${last.season} 타율 ${avg} · ${last.HR ?? 0}HR`;
  }
  if (p.role === '투수' && last.ERA !== undefined) {
    return `${last.season} ERA ${last.ERA.toFixed(2)} · ${last.W ?? 0}승`;
  }
  return `최근 ${recent.length}시즌 보유`;
}

type ExtraStaffRole = Coach['role'];
const EXTRA_STAFF_ROLES: ExtraStaffRole[] = ['수석코치', '배터리코치', '수비코치', ...EXTENDED_COACH_ROLES];

export const ExpansionPreseasonHub: React.FC<ExpansionPreseasonHubProps> = ({
  career,
  fogOfWarScouting = false,
  onUpdateCareer,
  onOpenSectionTab,
  onNotify,
}) => {
  const exp = career.expansion;
  const [specialDraftTeamTab, setSpecialDraftTeamTab] = useState<TeamId>(STANDARD_TEAM_IDS[0]);
  const [specialDraftSelections, setSpecialDraftSelections] = useState<Partial<Record<TeamId, string>>>({});
  const [specialDraftPosFilter, setSpecialDraftPosFilter] = useState<'전체' | '투수' | '타자'>('전체');
  const [faPosFilter, setFaPosFilter] = useState<'전체' | '투수' | '타자'>('전체');
  const [faMarketTab, setFaMarketTab] = useState<'OFFICIAL_FA' | 'RELEASED'>('OFFICIAL_FA');
  const [negotiatingFaId, setNegotiatingFaId] = useState<string | null>(null);
  const [offerYears, setOfferYears] = useState<number>(4);
  const [offerTotalBillion, setOfferTotalBillion] = useState<string>('40.0');
  const [faFeedback, setFaFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [foreignFilter, setForeignFilter] = useState<'ALL' | 'GENERAL_P' | 'GENERAL_B' | 'ASIA'>('ALL');
  const [coachExtraRole, setCoachExtraRole] = useState<ExtraStaffRole>('수석코치');
  const [localError, setLocalError] = useState<string | null>(null);

  const myCoaches = career.coaches['신생'] ?? [];
  const currentManager = myCoaches.find((c) => c.role === '감독');
  const currentPitchCoach = myCoaches.find((c) => c.role === '투수코치');
  const currentHitCoach = myCoaches.find((c) => c.role === '타격코치');

  const faCoaches = useMemo(() => getAvailableFaCoaches(career), [career]);
  const availableManagers = useMemo(
    () =>
      faCoaches
        .filter((c) => c.role === '감독')
        .sort((a, b) => b.ability - a.ability || a.name.localeCompare(b.name, 'ko')),
    [faCoaches]
  );
  const availablePitchCoaches = useMemo(
    () =>
      faCoaches
        .filter((c) => c.role === '투수코치')
        .sort((a, b) => b.ability - a.ability || a.name.localeCompare(b.name, 'ko')),
    [faCoaches]
  );
  const availableHitCoaches = useMemo(
    () =>
      faCoaches
        .filter((c) => c.role === '타격코치')
        .sort((a, b) => b.ability - a.ability || a.name.localeCompare(b.name, 'ko')),
    [faCoaches]
  );
  const availableExtraCoaches = useMemo(
    () =>
      faCoaches
        .filter((c) => c.role === coachExtraRole)
        .sort((a, b) => b.ability - a.ability || a.name.localeCompare(b.name, 'ko')),
    [faCoaches, coachExtraRole]
  );

  const specialDraftPoolForTab = useMemo(() => {
    const pool = getExpansionSpecialDraftPool(career, specialDraftTeamTab);
    if (specialDraftPosFilter === '전체') return pool;
    return pool.filter((p) => p.role === specialDraftPosFilter);
  }, [career, specialDraftTeamTab, specialDraftPosFilter]);

  const faPool = useMemo(() => {
    const list = getExpansionFreeAndReleasedPool(career);
    if (faPosFilter === '전체') return list;
    return list.filter((p) => p.role === faPosFilter);
  }, [career, faPosFilter]);

  const officialFaPool = useMemo(() => {
    const list = getExpansionOfficialFaPool(career);
    if (faPosFilter === '전체') return list;
    return list.filter((q) => q.player.role === faPosFilter);
  }, [career, faPosFilter]);

  const externalFaCount = useMemo(
    () => getTeamExternalFaSigningCount(career, '신생'),
    [career]
  );

  const foreignLimits = useMemo(
    () => getTeamForeignQuotaLimits(career, '신생'),
    [career]
  );
  const [foreignHandFilter, setForeignHandFilter] = useState<'전체' | '우투' | '좌투' | '우타' | '좌타' | '양타'>('전체');
  const foreignMarket = useMemo(() => {
    const all = getForeignScoutMarket(career);
    const byRole =
      foreignFilter === 'ASIA'
        ? all.filter((c) => c.category === '아시아쿼터')
        : foreignFilter === 'GENERAL_P'
        ? all.filter((c) => c.category === '외국인' && c.role === '투수')
        : foreignFilter === 'GENERAL_B'
        ? all.filter((c) => c.category === '외국인' && c.role === '타자')
        : all;
    if (foreignHandFilter === '전체') return byRole;
    return byRole.filter((c) => {
      const hand = resolveForeignCandidateHandedness(c);
      if (foreignHandFilter === '우투') return hand.throws === 'R';
      if (foreignHandFilter === '좌투') return hand.throws === 'L';
      if (foreignHandFilter === '우타') return hand.bats === 'R';
      if (foreignHandFilter === '좌타') return hand.bats === 'L';
      return hand.bats === 'S';
    });
  }, [career, foreignFilter, foreignHandFilter]);

  const myPlayers = useMemo(
    () =>
      Object.values(career.players)
        .filter(
          (p) =>
            p.teamId === '신생' &&
            p.rosterTier !== '은퇴' &&
            p.rosterTier !== '해외이적' &&
            p.rosterTier !== 'FA' &&
            p.rosterTier !== '제외후보'
        )
        .sort((a, b) => b.ability - a.ability),
    [career.players]
  );
  const myGeneralForeigns = myPlayers.filter((p) => p.category === '외국인');
  const myAsiaForeigns = myPlayers.filter((p) => p.category === '아시아쿼터');
  const readiness = useMemo(() => validateExpansionRosterReadiness(career), [career]);

  if (!exp) return null;

  const profile = exp.profile;
  const currentStep = exp.currentStep;
  const currentStepIdx = Math.max(
    0,
    EXPANSION_SETUP_STEPS.findIndex((s) => s.id === currentStep)
  );
  const currentStepMeta = EXPANSION_SETUP_STEPS[currentStepIdx] ?? EXPANSION_SETUP_STEPS[0];

  const goToStep = (nextId: ExpansionWizardStepId, markDone?: ExpansionWizardStepId) => {
    setLocalError(null);
    const updated = setExpansionSetupStep(career, nextId, markDone);
    onUpdateCareer(updated, career);
  };

  const handlePrevStep = () => {
    if (currentStepIdx > 0) {
      goToStep(EXPANSION_SETUP_STEPS[currentStepIdx - 1].id);
    }
  };

  const handleNextStep = () => {
    if (currentStepIdx < EXPANSION_SETUP_STEPS.length - 1) {
      goToStep(EXPANSION_SETUP_STEPS[currentStepIdx + 1].id, currentStep);
    }
  };

  const handleHireCoach = (coach: Coach) => {
    try {
      setLocalError(null);
      const years = coach.role === '감독' ? 3 : 2;
      const annualSalaryBillion = coach.role === '감독' ? 3.5 : 1.5;
      const signingBonusBillion = coach.role === '감독' ? 1.5 : 0.3;
      const { nextCareer, backupSnapshot } = hireFaCoach(career, coach.id, {
        years,
        annualSalaryBillion,
        signingBonusBillion,
        replaceExisting: true,
      });
      onUpdateCareer(nextCareer, backupSnapshot);
      onNotify(`${coach.name} ${coach.role}(능력치 ${coach.ability}) 선임을 완료했습니다.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '코칭스태프 선임 중 오류가 발생했습니다.';
      setLocalError(msg);
      onNotify(msg, 'error');
    }
  };

  const handleConfirmSpecialDraft = () => {
    try {
      setLocalError(null);
      const selections = STANDARD_TEAM_IDS.map((tid) => ({
        fromTeamId: tid,
        playerId: specialDraftSelections[tid] ?? '',
      })).filter((s) => s.playerId.length > 0);
      const { nextCareer, backupSnapshot } = confirmExpansionSpecialDraft(career, selections);
      onUpdateCareer(nextCareer, backupSnapshot);
      onNotify('창단 특별 지명 10명 영입 및 보상금 100억 원(창단 자금) 정산이 완료되었습니다!', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '창단 특별 지명 확정 실패';
      setLocalError(msg);
      onNotify(msg, 'error');
    }
  };

  const handleAutoSelectSpecialDraft = () => {
    const nextSel: Partial<Record<TeamId, string>> = { ...specialDraftSelections };
    for (const tid of STANDARD_TEAM_IDS) {
      if (nextSel[tid]) continue;
      const pool = getExpansionSpecialDraftPool(career, tid);
      if (pool.length > 0) {
        nextSel[tid] = pool[0].id;
      }
    }
    setSpecialDraftSelections(nextSel);
  };

  const handleSignFa = (player: Player) => {
    try {
      setLocalError(null);
      setFaFeedback(null);
      const { nextCareer, backupSnapshot } = signExpansionFreeAgent(career, player.id);
      onUpdateCareer(nextCareer, backupSnapshot);
      onNotify(`방출·미계약 ${player.name}(${player.position} · OVR ${player.ability}) 영입 완료!`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '자유계약 영입 실패';
      setLocalError(msg);
      onNotify(msg, 'error');
    }
  };

  const openOfficialFaNegotiation = (q: ExpansionOfficialFaQuote) => {
    setLocalError(null);
    setFaFeedback(null);
    setNegotiatingFaId(q.player.id);
    setOfferYears(q.expectedYears);
    setOfferTotalBillion(q.targetTotalBillion.toFixed(1));
  };

  const handleSubmitOfficialFaOffer = (q: ExpansionOfficialFaQuote) => {
    try {
      setLocalError(null);
      const parsedTotal = Number.parseFloat(offerTotalBillion);
      const res = negotiateExpansionOfficialFa(career, q.player.id, {
        years: offerYears,
        totalBillion: parsedTotal,
      });
      onUpdateCareer(res.nextCareer, res.backupSnapshot);
      if (res.accepted) {
        setNegotiatingFaId(null);
        setFaFeedback({ tone: 'success', text: res.message });
        onNotify(res.message, 'success');
      } else {
        setFaFeedback({ tone: 'error', text: res.message });
        onNotify(res.message, 'error');
        if (res.attemptsRemaining <= 0) {
          setNegotiatingFaId(null);
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '공식 FA 협상 중 오류가 발생했습니다.';
      setLocalError(msg);
      setFaFeedback({ tone: 'error', text: msg });
      onNotify(msg, 'error');
    }
  };

  const handleCreateVirtualPosition = (pos: Position) => {
    try {
      setLocalError(null);
      const { nextCareer, createdPlayer, backupSnapshot } = createExpansionVirtualFreeAgent(career, pos, {
        rosterTier: '2군',
      });
      onUpdateCareer(nextCareer, backupSnapshot);
      onNotify(
        `부족 포지션(${pos}) 독립리그·미계약 자원 ${createdPlayer.name}(OVR ${createdPlayer.ability})을 영입했습니다.`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '선수 보충 실패';
      setLocalError(msg);
      onNotify(msg, 'error');
    }
  };

  const handleSignForeign = (cand: ReturnType<typeof getForeignScoutMarket>[number]) => {
    try {
      setLocalError(null);
      const { nextCareer, backupSnapshot } = signForeignCandidate(career, cand);
      onUpdateCareer(nextCareer, backupSnapshot);
      onNotify(`${cand.name}(${cand.category} · ${cand.position}) 계약을 체결했습니다!`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '외국인 선수 계약 실패';
      setLocalError(msg);
      onNotify(msg, 'error');
    }
  };

  const handleAutoOrganize = () => {
    const next = autoOrganizeExpansionRosterAndLineup(career);
    onUpdateCareer(next, career);
    onNotify('1군(최대 30명 한도)·2군 등록 및 주전 라인업·5선발 로테이션을 자동 편성했습니다.', 'success');
  };

  const handleRunSpringCamp = () => {
    const next = runExpansionSpringCamp(career);
    onUpdateCareer(next, career);
    onNotify('2027 창단 스프링캠프를 완료했습니다! 이제 시범경기로 이동합니다.', 'success');
  };

  const handleRunExhibition = () => {
    const next = runExpansionExhibitionSeries(career);
    onUpdateCareer(next, career);
    const sum = next.expansion?.exhibitionSummary;
    onNotify(
      `2027 창단 시범경기 종료 (${sum?.wins ?? 0}승 ${sum?.losses ?? 0}패${sum?.draws ? ` ${sum.draws}무` : ''})! 정규시즌 개막을 준비해 주세요.`,
      'success'
    );
  };

  const handleLaunchOpeningDay = () => {
    try {
      setLocalError(null);
      const { nextCareer, backupSnapshot } = launchExpansion2027RegularSeason(career);
      onUpdateCareer(nextCareer, backupSnapshot);
      onNotify(`2027 KBO 제11구단 ${profile.name} 정규시즌이 공식 개막했습니다!`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '정규시즌 개막 실패';
      setLocalError(msg);
      onNotify(msg, 'error');
    }
  };

  const selectedSpecialCount = STANDARD_TEAM_IDS.filter((t) => Boolean(specialDraftSelections[t])).length;
  const logoSrc = profile.assets.mainLogoUrl || buildDefaultExpansionLogoDataUrl(profile, 'main');
  const homeUniSrc = profile.assets.homeUniformUrl || buildDefaultExpansionUniformDataUrl(profile, 'home');
  const awayUniSrc = profile.assets.awayUniformUrl || buildDefaultExpansionUniformDataUrl(profile, 'away');

  return (
    <div className="space-y-4">
      {/* Top Banner + 13-Step Preseason Progress Strip (Steps 10~22) */}
      <div className="gm-card overflow-hidden">
        <div
          className="px-5 py-4 text-white flex flex-col md:flex-row md:items-center justify-between gap-3"
          style={{
            background: `linear-gradient(125deg, ${profile.primaryColor}, ${profile.secondaryColor})`,
          }}
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 rounded-xl bg-white/95 p-1.5 shadow shrink-0 flex items-center justify-center">
              <img src={logoSrc} alt={profile.name} className="w-full h-full object-contain" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-white/85">
                <span className="px-2 py-0.5 rounded-full bg-black/25">
                  제11구단 창단 준비 · STEP {currentStepMeta.stepNumber} / {EXPANSION_SETUP_STEPS[EXPANSION_SETUP_STEPS.length - 1].stepNumber}
                </span>
                <span>{profile.cityLabel}</span>
                <span>·</span>
                <span>{profile.stadiumName}</span>
              </div>
              <h1 className="text-lg sm:text-xl font-black tracking-tight mt-0.5 truncate">
                {profile.name} — {currentStepMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
            <div className="px-2.5 py-1.5 rounded-lg bg-black/25 font-mono-stats">
              <span className="text-white/75 mr-1">운영비</span>
              <span className="font-extrabold">
                {(career.finances.cashBalanceBillion ?? exp.finances.effectiveAnnualOperatingBudgetBillion).toFixed(1)}억
              </span>
            </div>
            <div className="px-2.5 py-1.5 rounded-lg bg-black/25 font-mono-stats">
              <span className="text-white/75 mr-1">초기선수단금</span>
              <span className="font-extrabold">
                {(exp.finances.initialRosterFundBillion - exp.finances.initialRosterFundSpentBillion).toFixed(1)}억
              </span>
            </div>
            <div className="px-2.5 py-1.5 rounded-lg bg-black/25 font-mono-stats">
              <span className="text-white/75 mr-1">보유/1군</span>
              <span className="font-extrabold">
                {readiness.totalOwned}/{KBO_EQUAL_OFFICIAL_ROSTER_LIMIT} · {readiness.firstTeamCount}/{KBO_EQUAL_FIRST_TEAM_REGISTERED_LIMIT}
              </span>
            </div>
          </div>
        </div>

        {/* Clickable 13-Step Stepper */}
        <div className="px-3 py-2.5 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800 overflow-x-auto">
          <div className="flex items-center gap-1 min-w-max">
            {EXPANSION_SETUP_STEPS.map((st) => {
              const active = st.id === currentStep;
              const done = exp.completedSteps.includes(st.id);
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => goToStep(st.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    active
                      ? 'team-accent-bg shadow-xs'
                      : done
                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="font-mono-stats text-[10px] opacity-80">{st.stepNumber}</span>
                  <span>{st.shortLabel}</span>
                  {done && !active && <CheckCircle2 className="w-3 h-3 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {localError && (
        <div className="p-3 rounded-lg border border-red-500/40 bg-red-500/10 text-xs font-semibold text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{localError}</span>
        </div>
      )}

      {/* STEP 10: INDUCTION */}
      {currentStep === 'INDUCTION' && (
        <div className="gm-card p-5 space-y-5">
          <div className="grid md:grid-cols-3 gap-4">
            <div className="md:col-span-2 space-y-3">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                <Crown className="w-3.5 h-3.5" />
                KBO 제11구단 신임 단장 공식 취임식
              </div>
              <h2 className="text-xl font-black text-slate-900 dark:text-white">
                {profile.gmName || '신임'} 단장님, {profile.name} 출범을 축하합니다!
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                KBO 이사회 찬성 <strong>{exp.approval.approveCount}/10표</strong>로 2027시즌 제11구단 1군 즉시 참가가 승인되었습니다.
                퓨처스리그 대기 기간 없이 바로 <strong>2027 KBO 1군 정규시즌(11구단 140경기 · 총 770경기)</strong>에 출격하며,
                기존 10개 구단과 완전히 동일한 <strong>소속선수 68명 · 1군 기본 등록 30명(출장 28명)</strong> 규정이 적용됩니다.
              </p>

              <div className="grid sm:grid-cols-3 gap-2.5 pt-1 text-xs">
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
                  <div className="text-[11px] text-slate-500">창단 전용 자금 (별도)</div>
                  <div className="text-base font-black font-mono-stats text-slate-900 dark:text-white mt-0.5">
                    500억 원
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">가입금·발전기금·예치금·특별지명·초기선수단</div>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
                  <div className="text-[11px] text-slate-500">2027 연간 운영비</div>
                  <div className="text-base font-black font-mono-stats team-accent-text mt-0.5">
                    {exp.finances.effectiveAnnualOperatingBudgetBillion}억 원
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    기본 {exp.finances.baseAnnualOperatingBudgetBillion}억 + 특별지원 {exp.finances.specialSupportBySeason[2027] ?? 0}억
                  </div>
                </div>
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
                  <div className="text-[11px] text-slate-500">창단 특별 지원</div>
                  <div className="text-base font-black font-mono-stats text-indigo-600 dark:text-indigo-400 mt-0.5">
                    특별지명 10 · 9/15 드래프트 18
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">외국인 4+1 (2027~2028) · 신인 드래프트 매년 9월 15일 개최</div>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex flex-col items-center justify-center gap-3">
              <StadiumImage
                imagePath={profile.stadiumImagePath || '/stadiums/expansion/base-1.webp'}
                stadiumName={profile.stadiumName}
                teamId="신생"
                aspectClassName="h-28"
              />
              <div className="flex items-center gap-3">
                {profile.parentCompanyLogoUrl && (
                  <img
                    src={profile.parentCompanyLogoUrl}
                    alt={profile.parentCompanyName}
                    className="w-12 h-12 object-contain rounded-lg bg-white p-1 border border-slate-200"
                    title={`모기업: ${profile.parentCompanyName}`}
                  />
                )}
                <img src={homeUniSrc} alt="홈 유니폼" className="w-16 h-16 object-contain rounded-lg bg-white p-1 border border-slate-200" />
                <img src={awayUniSrc} alt="원정 유니폼" className="w-16 h-16 object-contain rounded-lg bg-white p-1 border border-slate-200" />
              </div>
              <div className="text-center">
                <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                  {profile.name} · {profile.parentCompanyName}
                </div>
                <div className="text-[11px] text-slate-500">{profile.stadiumName} · {profile.stadiumCapacity.toLocaleString()}석</div>
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => goToStep('MANAGER', 'INDUCTION')}
              className="px-5 py-2.5 rounded-lg team-accent-bg text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
            >
              <span>취임 선서 완료 · 초대 감독 선임으로 이동</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 11: MANAGER (SEPARATED, DESCENDING) */}
      {currentStep === 'MANAGER' && (
        <div className="gm-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <UserCheck className="w-4 h-4 team-accent-text" />
                STEP 11 · 초대 감독 단독 선임 (실존 KBO 감독 후보 · 능력치 내림차순)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                감독 선임과 투수·타격 코치 선임은 별도 단계로 진행됩니다. 현재 자유계약 시장의 실존 감독 후보 중 초대 사령탑을 선임해 주세요.
              </p>
            </div>
            {currentManager ? (
              <div className="px-3 py-1.5 rounded-lg bg-emerald-500/12 border border-emerald-500/35 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                선임 완료: {currentManager.name} 감독 (능력치 {currentManager.ability})
              </div>
            ) : (
              <div className="px-3 py-1.5 rounded-lg bg-amber-500/12 border border-amber-500/35 text-xs font-bold text-amber-700 dark:text-amber-300">
                초대 감독 미선임
              </div>
            )}
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
            {availableManagers.map((coach) => (
              <div
                key={coach.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 flex flex-col justify-between gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {coach.name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {coach.nationality ?? '한국'} · {coach.tacticalStyle ?? coach.devSpecialty ?? '균형 운용'}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-xs font-black font-mono-stats">
                    OVR {coach.ability}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-400">
                  {coach.careerNote ?? coach.roleSummary ?? 'KBO 실전 지도 경력 보유'}
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] font-mono-stats text-slate-500">3년 · 연 3.5억 / 계약금 1.5억</span>
                  <button
                    type="button"
                    onClick={() => handleHireCoach(coach)}
                    className="px-3 py-1 rounded team-accent-bg text-[11px] font-bold cursor-pointer"
                  >
                    {currentManager ? '감독 교체 선임' : '초대 감독 선임'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STEP 12: PITCHING & HITTING COACHES (SEPARATED, DESCENDING) */}
      {currentStep === 'COACHES' && (
        <div className="space-y-4">
          <div className="gm-card p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="font-bold text-slate-800 dark:text-slate-200">
              현재 창단 코칭스태프 구성 ({myCoaches.length}명):
              <span className="ml-2 text-slate-500">
                감독 {currentManager?.name ?? '미선임'} · 투수코치 {currentPitchCoach?.name ?? '미선임'} · 타격코치 {currentHitCoach?.name ?? '미선임'}
              </span>
            </div>
            <span className="text-[11px] text-slate-500">모든 후보는 능력치 내림차순으로 정렬됩니다.</span>
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            {/* Pitching Coach Column */}
            <div className="gm-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">투수코치 선임 (능력치 순)</h3>
                <span className={`text-[11px] font-bold ${currentPitchCoach ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {currentPitchCoach ? `선임됨: ${currentPitchCoach.name} (${currentPitchCoach.ability})` : '미선임'}
                </span>
              </div>
              <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
                {availablePitchCoaches.map((c) => (
                  <div key={c.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {c.name} <span className="text-indigo-600 dark:text-indigo-400 font-mono-stats ml-1">OVR {c.ability}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {c.devSpecialty ?? c.roleSummary ?? '전문 지도'} · 2년 연 1.5억
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleHireCoach(c)}
                      className="px-2.5 py-1 rounded team-accent-bg text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      선임
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Hitting Coach Column */}
            <div className="gm-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">타격코치 선임 (능력치 순)</h3>
                <span className={`text-[11px] font-bold ${currentHitCoach ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {currentHitCoach ? `선임됨: ${currentHitCoach.name} (${currentHitCoach.ability})` : '미선임'}
                </span>
              </div>
              <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
                {availableHitCoaches.map((c) => (
                  <div key={c.id} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {c.name} <span className="text-indigo-600 dark:text-indigo-400 font-mono-stats ml-1">OVR {c.ability}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {c.devSpecialty ?? c.roleSummary ?? '전문 지도'} · 2년 연 1.5억
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleHireCoach(c)}
                      className="px-2.5 py-1 rounded team-accent-bg text-[11px] font-bold shrink-0 cursor-pointer"
                    >
                      선임
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Optional Extra Staff (Bench / Battery / Defense) */}
          <div className="gm-card p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                추가 코칭스태프 보강 (수석 · 배터리 · 수비 · QC · 3루 · 주루 · 트레이닝코치)
              </div>
              <div className="flex flex-wrap gap-1">
                {EXTRA_STAFF_ROLES.map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setCoachExtraRole(role)}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                      coachExtraRole === role
                        ? 'team-accent-bg'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {role}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 max-h-44 overflow-y-auto">
              {availableExtraCoaches.slice(0, 8).map((c) => (
                <div key={c.id} className="p-2 rounded border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold truncate">{c.name}</div>
                    <div className="text-[10px] text-slate-500 font-mono-stats">OVR {c.ability}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleHireCoach(c)}
                    className="px-2 py-1 rounded bg-slate-900 dark:bg-slate-700 text-white text-[10px] font-bold cursor-pointer shrink-0"
                  >
                    선임
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* STEP 13: EXPANSION SPECIAL DRAFT (10 EXISTING CLUBS, 20-MAN PROTECTED) */}
      {currentStep === 'SPECIAL_DRAFT' && (
        <div className="gm-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Shield className="w-4 h-4 team-accent-text" />
                STEP 13 · 창단 특별 지명 (기존 10개 구단별 20인 보호 외 각 1명 · 총 10명)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                1인당 10억 원(총 100억 원)은 <strong>창단 전용 자금</strong>에서 지급되며 연간 운영비에서 차감되지 않습니다. 최초 1회 확정 후에는 변경할 수 없습니다.
              </p>
            </div>
            {!exp.specialDraft.completed && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAutoSelectSpecialDraft}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  미선택 구단 추천 자동 선택
                </button>
                <button
                  type="button"
                  disabled={selectedSpecialCount < 10}
                  onClick={handleConfirmSpecialDraft}
                  className="px-4 py-1.5 rounded-lg team-accent-bg text-xs font-extrabold disabled:opacity-45 cursor-pointer"
                >
                  10명 일괄 지명 확정 ({selectedSpecialCount}/10)
                </button>
              </div>
            )}
          </div>

          {exp.specialDraft.completed ? (
            <div className="space-y-3">
              <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                창단 특별 지명 확정 완료 ({exp.specialDraft.picks.length}명 영입 · 창단 보상금 {exp.finances.specialDraftCompSpentBillion}억 원 정산 완료)
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2">
                {exp.specialDraft.picks.map((pk) => (
                  <div key={pk.playerId} className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-xs">
                    <div className="flex items-center gap-1.5 mb-1">
                      <TeamLogo teamId={pk.fromTeamId} size="xs" />
                      <span className="text-[11px] font-bold text-slate-500">{KBO_TEAMS[pk.fromTeamId].shortName}</span>
                    </div>
                    <div className="font-black text-slate-900 dark:text-white">{pk.playerName}</div>
                    <div className="text-[11px] font-mono-stats text-slate-500">
                      {pk.position} · OVR {pk.ability} / POT {pk.potential}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              {/* 10 Existing Clubs Selector Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-1.5">
                {STANDARD_TEAM_IDS.map((tid) => {
                  const pickedId = specialDraftSelections[tid];
                  const pickedPl = pickedId ? career.players[pickedId] : null;
                  const active = specialDraftTeamTab === tid;
                  return (
                    <button
                      key={tid}
                      type="button"
                      onClick={() => setSpecialDraftTeamTab(tid)}
                      className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                        active
                          ? 'border-orange-500 bg-orange-500/10'
                          : pickedPl
                          ? 'border-emerald-500/40 bg-emerald-500/5'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-center gap-1">
                        <TeamLogo teamId={tid} size="xs" />
                        <span className="text-[11px] font-extrabold truncate">{KBO_TEAMS[tid].shortName}</span>
                      </div>
                      <div className="text-[10px] mt-1 truncate font-semibold text-slate-600 dark:text-slate-400">
                        {pickedPl ? `✓ ${pickedPl.name}` : '미선택'}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-bold text-slate-700 dark:text-slate-300">
                  {KBO_TEAMS[specialDraftTeamTab].name} 보호 제외 지명 가능 명단 (20인 보호선수 비공개 제외 · 국내 계약 선수 한정)
                </div>
                <div className="flex gap-1">
                  {(['전체', '투수', '타자'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setSpecialDraftPosFilter(f)}
                      className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                        specialDraftPosFilter === f ? 'team-accent-bg' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto max-h-[380px] overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 dark:bg-slate-800/90 sticky top-0 text-[11px] text-slate-600 dark:text-slate-300">
                    <tr>
                      <th className="py-2 px-2.5 text-left">선수</th>
                      <th className="py-2 px-2 text-center">포지션</th>
                      <th className="py-2 px-2 text-center">나이</th>
                      <th className="py-2 px-2 text-center">OVR / POT</th>
                      <th className="py-2 px-2 text-left">최근 성적</th>
                      <th className="py-2 px-2 text-right">연봉/잔여</th>
                      <th className="py-2 px-2 text-left">스카우트 평가</th>
                      <th className="py-2 px-2.5 text-center">선택</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {specialDraftPoolForTab.map((p) => {
                      const isPicked = specialDraftSelections[specialDraftTeamTab] === p.id;
                      return (
                        <tr
                          key={p.id}
                          className={isPicked ? 'bg-emerald-500/10' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}
                        >
                          <td className="py-2 px-2.5 font-bold text-slate-900 dark:text-white">
                            {p.name}
                            {p.injury && (
                              <span className="ml-1 text-[10px] text-red-500 font-semibold">
                                (부상 {p.injury.daysRemaining}일)
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-2 text-center font-mono-stats">{p.position}</td>
                          <td className="py-2 px-2 text-center font-mono-stats">{p.age}세</td>
                          <td className="py-2 px-2 text-center font-mono-stats font-bold">
                            {p.ability} / <span className="text-indigo-600 dark:text-indigo-400">{p.potential}</span>
                          </td>
                          <td className="py-2 px-2 text-slate-600 dark:text-slate-400">{summarizeRecent3Y(p)}</td>
                          <td className="py-2 px-2 text-right font-mono-stats">
                            {p.contract.annualSalary.toFixed(1)}억 / {p.contract.yearsRemaining}년
                          </td>
                          <td className="py-2 px-2 text-[11px] text-slate-600 dark:text-slate-300">{p.scoutEvalSummary}</td>
                          <td className="py-2 px-2.5 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                setSpecialDraftSelections((prev) => ({
                                  ...prev,
                                  [specialDraftTeamTab]: p.id,
                                }))
                              }
                              className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                                isPicked
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-900 dark:bg-slate-700 text-white hover:opacity-90'
                              }`}
                            >
                              {isPicked ? '선택됨' : '지명 선택'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* LEGACY STEP FALLBACK: ROOKIE_DRAFT (신인 드래프트는 실제 KBO 공식 개최일인 매년 9월 15일에 진행) */}
      {currentStep === 'ROOKIE_DRAFT' && (
        <div className="space-y-3">
          <div className="gm-card p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <strong className="text-slate-900 dark:text-white">
                2028 KBO 신인 드래프트 (창단 특례 18장 · 2027년 9월 15일 공식 개최):
              </strong>{' '}
              <span className="text-slate-600 dark:text-slate-300">
                실제 KBO 일정에 맞춰 정규시즌 중 9월 15일에 열립니다. 지금은 유망주 스카우팅만 미리 확인하고 다음 단계로 넘어가세요.
              </span>
            </div>
            <button
              type="button"
              onClick={() => goToStep('FA_FREE_AGENTS')}
              className="px-3.5 py-1.5 rounded-lg team-accent-bg font-extrabold cursor-pointer"
            >
              FA · 방출·미계약 영입 단계로 →
            </button>
          </div>
          <DraftBoardPanel
            career={career}
            fogOfWarScouting={fogOfWarScouting}
            onUpdateCareer={onUpdateCareer}
          />
        </div>
      )}

      {/* STEP 14: FA & RELEASED / UNCONTRACTED DOMESTIC PLAYERS */}
      {currentStep === 'FA_FREE_AGENTS' && (
        <div className="gm-card p-5 space-y-4">
          <div className="px-3 py-2 rounded-lg border border-sky-500/30 bg-sky-500/10 text-[11px] text-sky-800 dark:text-sky-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>신인 드래프트 일정 안내:</strong> 2028 KBO 신인 드래프트(창단 18장 특례)는 실제 KBO 공식 개최일인{' '}
              <strong className="font-mono-stats">2027년 9월 15일</strong>에 정규시즌 중 진행됩니다. 개막 로스터는 특별 지명·FA/방출 영입·외국인 영입으로 먼저 구성합니다.
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 team-accent-text" />
                STEP 14 · 공식 외부 FA · 방출·미계약 국내 선수 영입
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                공식 KBO 외부 FA는 <strong>최대 {MAX_EXTERNAL_FA_PER_CLUB}명 한도 · 조건 협상 · 등급별 보상금(A 300% / B 200% / C 150%)</strong>이 엄격 적용되며, 방출·미계약 선수는 한도·보상금 없이 자유 영입할 수 있습니다.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`px-2.5 py-1 rounded text-[11px] font-mono-stats font-extrabold ${
                  externalFaCount >= MAX_EXTERNAL_FA_PER_CLUB
                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                    : 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30'
                }`}
              >
                외부 FA 한도 {externalFaCount}/{MAX_EXTERNAL_FA_PER_CLUB}명
              </span>
              <div className="flex gap-1">
                {(['전체', '투수', '타자'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFaPosFilter(f)}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                      faPosFilter === f ? 'team-accent-bg' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
            <button
              type="button"
              onClick={() => setFaMarketTab('OFFICIAL_FA')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                faMarketTab === 'OFFICIAL_FA'
                  ? 'team-accent-bg'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              공식 KBO 외부 FA ({officialFaPool.length}명 · 최대 {MAX_EXTERNAL_FA_PER_CLUB}명)
            </button>
            <button
              type="button"
              onClick={() => setFaMarketTab('RELEASED')}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                faMarketTab === 'RELEASED'
                  ? 'team-accent-bg'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              방출 · 미계약 자유계약 ({faPool.length}명 · 제한/보상 없음)
            </button>
            <span className="ml-auto text-[11px] font-mono-stats text-slate-500">
              가용 자금: 초기구성비 {Math.max(0, exp.finances.initialRosterFundBillion - exp.finances.initialRosterFundSpentBillion).toFixed(1)}억 + 운영현금 {Math.max(0, career.finances.cashBalanceBillion ?? 0).toFixed(1)}억
            </span>
          </div>

          {faFeedback && (
            <div
              className={`p-2.5 rounded-lg border text-xs font-semibold ${
                faFeedback.tone === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
              }`}
            >
              {faFeedback.text}
            </div>
          )}

          {faMarketTab === 'OFFICIAL_FA' ? (
            <div className="space-y-2.5">
              <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-200">
                <strong>KBO 신생구단 공식 FA 영입 규정:</strong> 기존 구단과 동일하게 단일 시즌 외부 FA는 최대 <strong>{MAX_EXTERNAL_FA_PER_CLUB}명</strong>까지만 영입 가능하며, 선수별 시장가치 협상(최대 {EXPANSION_OFFICIAL_FA_MAX_ATTEMPTS}회) 통과 및 <strong>계약금 + 현금 보상금(A등급 연봉 300% · B등급 200% · C등급 150%)</strong> 즉시 정산이 필요합니다. 프랜차이즈 스타는 신생구단 이적 프리미엄이 요구됩니다.
              </div>
              <div className="overflow-x-auto max-h-[360px] overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0 text-[11px]">
                    <tr>
                      <th className="py-2 px-2.5 text-left">선수 (원소속)</th>
                      <th className="py-2 px-2 text-center">등급</th>
                      <th className="py-2 px-2 text-center">포지션/나이</th>
                      <th className="py-2 px-2 text-center">OVR / POT</th>
                      <th className="py-2 px-2 text-right">예상 시장가치</th>
                      <th className="py-2 px-2 text-right">현금 보상금</th>
                      <th className="py-2 px-2.5 text-center">협상</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {officialFaPool.map((q) => {
                      const isNegotiating = negotiatingFaId === q.player.id;
                      const limitReached = externalFaCount >= MAX_EXTERNAL_FA_PER_CLUB;
                      const parsedTotal = Number.parseFloat(offerTotalBillion) || 0;
                      const previewBreak = isNegotiating
                        ? calculateExactFaContractBreakdown(Math.max(1, parsedTotal), Math.max(1, offerYears), {
                            age: q.player.age,
                            injuryHistoryCount: q.player.injuryHistoryCount,
                            season: career.season,
                          })
                        : null;
                      const previewUpfront = previewBreak
                        ? Number((previewBreak.signingBonusBillion + q.expansionCashCompBillion).toFixed(1))
                        : 0;
                      return (
                        <React.Fragment key={q.player.id}>
                          <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="py-2 px-2.5 font-bold">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span>{q.player.name}</span>
                                <span className="text-[10px] font-semibold text-slate-500">
                                  ({KBO_TEAMS[q.formerTeamId]?.shortName ?? q.formerTeamId})
                                </span>
                                {q.isHardToPoach && (
                                  <span className="px-1.5 py-px rounded bg-rose-500/15 text-rose-700 dark:text-rose-300 text-[9px] font-black">
                                    핵심·이적난이도 높음
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2 px-2 text-center">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                                  q.grade === 'A'
                                    ? 'bg-rose-600 text-white'
                                    : q.grade === 'B'
                                    ? 'bg-amber-600 text-white'
                                    : 'bg-sky-600 text-white'
                                }`}
                              >
                                {q.grade}등급
                              </span>
                            </td>
                            <td className="py-2 px-2 text-center font-mono-stats">
                              {q.player.position} · {q.player.age}세
                            </td>
                            <td className="py-2 px-2 text-center font-mono-stats font-bold">
                              {q.player.ability} / <span className="text-indigo-600 dark:text-indigo-400">{q.player.potential}</span>
                            </td>
                            <td className="py-2 px-2 text-right font-mono-stats">
                              {q.expectedYears}년 {q.expectedTotalBillion.toFixed(1)}억
                            </td>
                            <td className="py-2 px-2 text-right font-mono-stats text-amber-700 dark:text-amber-300 font-bold">
                              {q.expansionCashCompBillion.toFixed(1)}억
                            </td>
                            <td className="py-2 px-2.5 text-center">
                              {q.isDeclined ? (
                                <span className="text-[10px] font-bold text-rose-500">협상 결렬</span>
                              ) : limitReached ? (
                                <span className="text-[10px] font-bold text-slate-400">한도 마감</span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    isNegotiating ? setNegotiatingFaId(null) : openOfficialFaNegotiation(q)
                                  }
                                  className="px-2.5 py-1 rounded team-accent-bg text-[11px] font-bold cursor-pointer"
                                >
                                  {isNegotiating ? '닫기' : `조건 제시 (${q.attemptsRemaining}회)`}
                                </button>
                              )}
                            </td>
                          </tr>
                          {isNegotiating && (
                            <tr className="bg-indigo-50/60 dark:bg-indigo-950/30">
                              <td colSpan={7} className="p-3 space-y-2">
                                <div className="flex flex-wrap items-center gap-3 text-xs">
                                  <label className="flex items-center gap-1.5 font-bold">
                                    <span>계약 기간</span>
                                    <select
                                      value={offerYears}
                                      onChange={(e) => setOfferYears(Number(e.target.value))}
                                      className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-stats"
                                    >
                                      {Array.from({ length: q.maxRealisticYears }, (_, idx) => idx + 1).map((yr) => (
                                        <option key={yr} value={yr}>
                                          {yr}년
                                        </option>
                                      ))}
                                    </select>
                                  </label>
                                  <label className="flex items-center gap-1.5 font-bold">
                                    <span>총액(억)</span>
                                    <input
                                      type="number"
                                      step="0.5"
                                      min="1"
                                      value={offerTotalBillion}
                                      onChange={(e) => setOfferTotalBillion(e.target.value)}
                                      className="w-24 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-stats"
                                    />
                                  </label>
                                  <div className="text-[11px] text-slate-600 dark:text-slate-300 font-mono-stats">
                                    예상 즉시 자금: 계약금 {previewBreak?.signingBonusBillion.toFixed(1) ?? '-'}억 + 보상금 {q.expansionCashCompBillion.toFixed(1)}억 ={' '}
                                    <strong className="text-indigo-700 dark:text-indigo-300">{previewUpfront.toFixed(1)}억</strong>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleSubmitOfficialFaOffer(q)}
                                    className="ml-auto px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold cursor-pointer"
                                  >
                                    공식 오퍼 제출
                                  </button>
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  에이전트 가이드: 시장가치 {q.expectedYears}년 {q.expectedTotalBillion.toFixed(1)}억 수준 · 신생구단 이적 설득 권장선 약 {q.targetTotalBillion.toFixed(1)}억 (남은 협상 기회 {q.attemptsRemaining}회)
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                    {officialFaPool.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-slate-500">
                          현재 협상 가능한 공식 KBO 외부 FA 선수가 없습니다.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[300px] overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0 text-[11px]">
                  <tr>
                    <th className="py-2 px-2.5 text-left">선수</th>
                    <th className="py-2 px-2 text-center">구분</th>
                    <th className="py-2 px-2 text-center">포지션</th>
                    <th className="py-2 px-2 text-center">나이</th>
                    <th className="py-2 px-2 text-center">OVR / POT</th>
                    <th className="py-2 px-2.5 text-center">영입</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {faPool.slice(0, 60).map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2 px-2.5 font-bold">{p.name}</td>
                      <td className="py-2 px-2 text-center text-[11px] text-slate-500">방출·미계약</td>
                      <td className="py-2 px-2 text-center font-mono-stats">{p.position}</td>
                      <td className="py-2 px-2 text-center font-mono-stats">{p.age}세</td>
                      <td className="py-2 px-2 text-center font-mono-stats font-bold">
                        {p.ability} / <span className="text-indigo-600 dark:text-indigo-400">{p.potential}</span>
                      </td>
                      <td className="py-2 px-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleSignFa(p)}
                          className="px-2.5 py-1 rounded team-accent-bg text-[11px] font-bold cursor-pointer"
                        >
                          자유계약 영입
                        </button>
                      </td>
                    </tr>
                  ))}
                  {faPool.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        현재 실존 방출·미계약 대기 선수가 없습니다. 아래 포지션별 미계약·독립리그 육성 영입을 활용해 주세요.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-2">
            <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
              부족 포지션 보충 (독립리그 · 미계약 선수 2군 육성 영입)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'SP', 'RP'] as Position[]).map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => handleCreateVirtualPosition(pos)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold hover:border-orange-500 cursor-pointer"
                >
                  + {pos} 보충
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* STEP 15: FOREIGN (4) + ASIAN QUOTA (1) */}
      {currentStep === 'FOREIGN_PLAYERS' && (
        <div className="gm-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Globe2 className="w-4 h-4 team-accent-text" />
                STEP 15 · 외국인 선수({foreignLimits.maxRegular}명) · 아시아쿼터({foreignLimits.maxAsiaQuota}명) 영입
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                2027~2028 신생 구단 특별 규정: 일반 외국인 최대 4명(동일 역할 최대 3명) + 아시아쿼터 1명(총 5명, 총액 500만 달러).
                단, 1군 엔트리 30명 한도는 확대되지 않으며 2029시즌부터 일반 3명+아시아쿼터 1명으로 자동 전환됩니다.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-mono-stats font-bold">
              <span className="px-2.5 py-1 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                일반 외국인 {myGeneralForeigns.length}/{foreignLimits.maxRegular}
              </span>
              <span className="px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                아시아쿼터 {myAsiaForeigns.length}/{foreignLimits.maxAsiaQuota}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['ALL', '전체 후보'],
                ['GENERAL_P', '일반 외국인 투수'],
                ['GENERAL_B', '일반 외국인 타자'],
                ['ASIA', '아시아쿼터'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setForeignFilter(k)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  foreignFilter === k ? 'team-accent-bg' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {lbl}
              </button>
            ))}
            <select
              value={foreignHandFilter}
              onChange={(e) =>
                setForeignHandFilter(e.target.value as '전체' | '우투' | '좌투' | '우타' | '좌타' | '양타')
              }
              aria-label="외국인 후보 투타 필터"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <option value="전체">투타 전체</option>
              <option value="우투">우투</option>
              <option value="좌투">좌투</option>
              <option value="우타">우타</option>
              <option value="좌타">좌타</option>
              <option value="양타">양타</option>
            </select>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
            {foreignMarket.slice(0, 36).map((cand) => {
              const hand = resolveForeignCandidateHandedness(cand);
              return (
              <div
                key={cand.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 flex flex-col justify-between gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {cand.name}{' '}
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 ml-1">
                        {cand.category}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap mt-0.5">
                      <span>
                        {cand.nationality} · {cand.position} · {cand.age}세
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${getHandednessBadgeClass(hand)}`}
                      >
                        {hand.label}
                      </span>
                    </div>
                  </div>
                  <div className="text-right font-mono-stats">
                    <div className="text-xs font-black text-indigo-600 dark:text-indigo-400">
                      OVR {cand.ability}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      ${Math.round(cand.suggestedTotalUsd / 10000)}만
                    </div>
                  </div>
                </div>
                {cand.previousLeagueClub && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">직전: {sanitizeOverseasDisplayText(cand.previousLeagueClub)}</div>
                )}
                <ForeignLastSeasonStats candidate={cand} season={getForeignLastSeasonYear(career)} />
                <button
                  type="button"
                  onClick={() => handleSignForeign(cand)}
                  className="w-full py-1.5 rounded team-accent-bg text-[11px] font-bold cursor-pointer"
                >
                  계약 체결
                </button>
              </div>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 16: POWER ANALYSIS */}
      {currentStep === 'POWER_ANALYSIS' && (
        <div className="gm-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 team-accent-text" />
              STEP 16 · 창단 선수단 전력 분석 및 개막 최소 요건 점검
            </h2>
            <span
              className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                readiness.ready
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
              }`}
            >
              {readiness.ready ? '개막 요건 모두 충족' : `미충족 항목 ${readiness.missingGuides.length}건`}
            </span>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {readiness.checks.map((c) => (
              <div
                key={c.key}
                className={`p-3 rounded-lg border text-xs ${
                  c.passed
                    ? 'border-emerald-500/35 bg-emerald-500/5'
                    : 'border-amber-500/45 bg-amber-500/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2 font-bold">
                  <span>{c.label}</span>
                  <span>{c.passed ? '✓ 충족' : '보강 필요'}</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-1 font-mono-stats">{c.detail}</div>
              </div>
            ))}
          </div>

          {!readiness.ready && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => goToStep('FA_FREE_AGENTS')}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                FA · 미계약 포지션 보충하기
              </button>
              <button
                type="button"
                onClick={handleAutoOrganize}
                className="px-3.5 py-2 rounded-lg team-accent-bg text-xs font-bold cursor-pointer"
              >
                1군(30명 한도)·2군 균형 자동 편성
              </button>
            </div>
          )}
        </div>
      )}

      {/* STEP 17: EXTRA TRADE */}
      {currentStep === 'EXTRA_TRADE' && (
        <div className="gm-card p-5 space-y-4">
          <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 team-accent-text" />
            STEP 17 · 추가 트레이드 및 보강
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            부족한 포지션이나 즉시전력이 필요하다면 기존 10개 구단과 공식 트레이드를 진행할 수 있습니다.
            트레이드 센터에서 협상을 마친 뒤 홈 탭으로 돌아와 다음 창단 단계를 이어가세요.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onOpenSectionTab('contracts')}
              className="px-4 py-2 rounded-lg team-accent-bg text-xs font-extrabold cursor-pointer"
            >
              트레이드 · FA 계약 센터 열기 →
            </button>
            <button
              type="button"
              onClick={() => goToStep('ROSTER_REGISTER', 'EXTRA_TRADE')}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
            >
              트레이드 없이 1군·2군 등록으로 이동
            </button>
          </div>
        </div>
      )}

      {/* STEP 18: ROSTER REGISTER (30-MAN EQUAL CAP, NO BONUS) */}
      {currentStep === 'ROSTER_REGISTER' && (
        <div className="gm-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 team-accent-text" />
                STEP 18 · 1군({KBO_EQUAL_FIRST_TEAM_REGISTERED_LIMIT}명) · 2군 엔트리 등록
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                신생 구단 1군 엔트리 추가 특례는 적용되지 않습니다. 기존 10개 구단과 동일하게
                <strong> 소속선수 최대 {KBO_EQUAL_OFFICIAL_ROSTER_LIMIT}명 · 1군 기본 등록 {KBO_EQUAL_FIRST_TEAM_REGISTERED_LIMIT}명(출장 {KBO_EQUAL_FIRST_TEAM_ACTIVE_LIMIT}명)</strong>으로 편성합니다.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleAutoOrganize}
                className="px-3.5 py-2 rounded-lg team-accent-bg text-xs font-extrabold cursor-pointer"
              >
                1군·2군 균형 자동 편성
              </button>
              <button
                type="button"
                onClick={() => onOpenSectionTab('roster')}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                선수단 관리에서 직접 등록 →
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
              <div className="text-slate-500">전체 보유 선수 (한도 {KBO_EQUAL_OFFICIAL_ROSTER_LIMIT}명)</div>
              <div className="text-lg font-black font-mono-stats mt-0.5">{readiness.totalOwned}명</div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
              <div className="text-slate-500">1군 등록 (한도 {KBO_EQUAL_FIRST_TEAM_REGISTERED_LIMIT}명 · 동일 규정)</div>
              <div className="text-lg font-black font-mono-stats team-accent-text mt-0.5">
                {readiness.firstTeamCount}명
              </div>
            </div>
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
              <div className="text-slate-500">2군 / 육성 선수단</div>
              <div className="text-lg font-black font-mono-stats mt-0.5">{readiness.futuresCount}명</div>
            </div>
          </div>
        </div>
      )}

      {/* STEP 19: LINEUP & ROTATION */}
      {currentStep === 'LINEUP_ROTATION' && (
        <div className="gm-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 team-accent-text" />
              STEP 19 · 주전 라인업 · 5선발 로테이션 최종 확인
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleAutoOrganize}
                className="px-3.5 py-2 rounded-lg team-accent-bg text-xs font-extrabold cursor-pointer"
              >
                라인업·로테이션 자동 최적화
              </button>
              <button
                type="button"
                onClick={() => onOpenSectionTab('roster')}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                타순/선발 직접 수정 →
              </button>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4 text-xs">
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="font-extrabold text-slate-800 dark:text-slate-200 mb-2">선발 타순 (1~9번)</div>
              {(career.teams['신생']?.lineupOrder ?? []).length > 0 ? (
                (career.teams['신생']?.lineupOrder ?? []).map((pid, idx) => {
                  const p = career.players[pid];
                  return (
                    <div key={pid} className="flex items-center justify-between py-0.5 border-b border-slate-100 dark:border-slate-800/60">
                      <span>
                        <strong className="font-mono-stats mr-2">{idx + 1}.</strong>
                        {p?.name ?? pid} ({career.teams['신생']?.lineupPositions?.[pid] ?? p?.position ?? '-'})
                      </span>
                      <span className="font-mono-stats text-slate-500">OVR {p?.ability ?? '-'}</span>
                    </div>
                  );
                })
              ) : (
                <div className="text-slate-500">아직 타순이 편성되지 않았습니다. 위 자동 최적화 버튼을 눌러주세요.</div>
              )}
            </div>
            <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="font-extrabold text-slate-800 dark:text-slate-200 mb-2">5선발 로테이션</div>
              {(career.teams['신생']?.rotationOrder ?? []).length > 0 ? (
                (career.teams['신생']?.rotationOrder ?? []).map((pid, idx) => {
                  const p = career.players[pid];
                  return (
                    <div key={pid} className="flex items-center justify-between py-0.5 border-b border-slate-100 dark:border-slate-800/60">
                      <span>
                        <strong className="font-mono-stats mr-2">{idx + 1}선발</strong>
                        {p?.name ?? pid}
                      </span>
                      <span className="font-mono-stats text-slate-500">OVR {p?.ability ?? '-'}</span>
                    </div>
                  );
                })
              ) : (
                <div className="text-slate-500">아직 선발 로테이션이 편성되지 않았습니다.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* STEP 20: SPRING CAMP */}
      {currentStep === 'SPRING_CAMP' && (
        <div className="gm-card p-5 space-y-4">
          <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Dumbbell className="w-4 h-4 team-accent-text" />
            STEP 20 · 2027 창단 스프링캠프
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {profile.name} 선수단이 창단 첫 스프링캠프에 돌입합니다. 피로도를 완전히 회복하고 젊은 유망주들의 기량을 끌어올린 뒤 시범경기 체제로 전환합니다.
          </p>
          <button
            type="button"
            onClick={handleRunSpringCamp}
            className="px-5 py-2.5 rounded-lg team-accent-bg text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
          >
            <Flame className="w-4 h-4" />
            <span>
              {exp.completedSteps.includes('SPRING_CAMP')
                ? '스프링캠프 완료됨 · 시범경기로 이동'
                : '2027 스프링캠프 진행하기'}
            </span>
          </button>
        </div>
      )}

      {/* STEP 21: EXHIBITION SERIES */}
      {currentStep === 'EXHIBITION' && (
        <div className="gm-card p-5 space-y-4">
          <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Award className="w-4 h-4 team-accent-text" />
            STEP 21 · 2027 창단 시범경기 (10경기 · 정규시즌 성적 분리)
          </h2>
          {exp.exhibitionSummary ? (
            <div className="p-4 rounded-xl border border-emerald-500/35 bg-emerald-500/10 space-y-1 text-xs">
              <div className="font-extrabold text-emerald-700 dark:text-emerald-300">
                2027 시범경기 최종 성적: {exp.exhibitionSummary.wins}승 {exp.exhibitionSummary.losses}패
                {exp.exhibitionSummary.draws > 0 ? ` ${exp.exhibitionSummary.draws}무` : ''}
              </div>
              <div className="text-slate-600 dark:text-slate-300">
                시범경기 팀 MVP: <strong>{exp.exhibitionSummary.mvpName}</strong>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-600 dark:text-slate-300">
              창단 첫 실전 시범경기 10경기를 치르며 개막 전 최종 전력을 점검합니다.
            </p>
          )}
          <button
            type="button"
            onClick={handleRunExhibition}
            className="px-5 py-2.5 rounded-lg team-accent-bg text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>{exp.exhibitionSummary ? '개막전 준비 단계로 이동' : '시범경기 10경기 시뮬레이션'}</span>
          </button>
        </div>
      )}

      {/* STEP 22: OPENING DAY LAUNCH */}
      {currentStep === 'OPENING_DAY' && (
        <div className="gm-card p-5 space-y-4">
          <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Crown className="w-5 h-5 team-accent-text" />
            STEP 22 · 2027 KBO 정규시즌 제11구단 개막 승인
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            모든 창단 준비를 마쳤습니다! 개막을 승인하면 <strong>2027년 3월 27일</strong>부터
            <strong> 11구단 팀당 140경기(리그 총 770경기 · 상대별 14경기 홈7/원정7)</strong> KBO 1군 정규시즌에 즉시 참가합니다.
          </p>

          {!readiness.ready && (
            <div className="p-3.5 rounded-lg border border-amber-500/45 bg-amber-500/10 text-xs space-y-1.5">
              <div className="font-extrabold text-amber-800 dark:text-amber-200">
                개막 전 아래 선수단 요건을 충족해 주세요:
              </div>
              <ul className="list-disc pl-4 space-y-0.5 text-amber-900 dark:text-amber-100">
                {readiness.missingGuides.map((g, i) => (
                  <li key={i}>{g}</li>
                ))}
              </ul>
              <div className="pt-1 flex gap-2">
                <button
                  type="button"
                  onClick={() => goToStep('FA_FREE_AGENTS')}
                  className="px-3 py-1 rounded bg-white dark:bg-slate-900 border border-amber-500/50 font-bold cursor-pointer"
                >
                  포지션 보충 이동
                </button>
                <button
                  type="button"
                  onClick={handleAutoOrganize}
                  className="px-3 py-1 rounded bg-amber-600 text-white font-bold cursor-pointer"
                >
                  1군·2군 자동 편성
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={() => onOpenSectionTab('finances')}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>창단 재정·운영비 최종 확인</span>
            </button>
            <button
              type="button"
              disabled={!readiness.ready}
              onClick={handleLaunchOpeningDay}
              className="px-6 py-3 rounded-xl team-accent-bg text-sm font-black inline-flex items-center gap-2 shadow-lg disabled:opacity-45 cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>2027 KBO 정규시즌 개막 출격!</span>
            </button>
          </div>
        </div>
      )}

      {/* Footer Prev / Next Step Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={currentStepIdx === 0}
          onClick={handlePrevStep}
          className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>이전 창단 단계</span>
        </button>

        {currentStepIdx < EXPANSION_SETUP_STEPS.length - 1 && (
          <button
            type="button"
            onClick={handleNextStep}
            className="px-4 py-2 rounded-lg team-accent-bg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>다음 단계 ({EXPANSION_SETUP_STEPS[currentStepIdx + 1].shortLabel})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
