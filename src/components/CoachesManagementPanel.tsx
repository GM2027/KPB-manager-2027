import { cloneCareerState } from '../engine/cloneCareerState';
import { getCurrentManagerRecord } from '../engine/managerTenureEngine';
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Award,
  CheckCircle2,
  Compass,
  Globe,
  History,
  Sparkles,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  buildCoachSubRatings,
  COACH_ROLE_METADATA,
  COACH_ROLES,
  isFieldPromotableCoachRole,
} from '../data/coachesData';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import { getNationalityDisplay } from '../data/playerMetadata';
import { getCareerCurrentIsoDate } from '../engine/ageEngine';
import {
  appointBenchCoachAsActingManagerForUser,
  getBenchCoachAtmosphereEffect,
  getBenchCoachPromotionRecommendation,
  promoteBenchCoachToManagerForUser,
} from '../engine/benchCoachEngine';
import {
  fireAndReplaceClubManager,
  getManagerRecommendedCoaches,
  scoutRealCoaches,
} from '../engine/franchiseSystems';
import {
  canRenewCoachContract,
  getExpiringCoaches,
  CoachContractTerms,
  CoachOfferKind,
  getCoachContractDemand,
  getCoachNegotiationState,
  negotiateCoachOffer,
  renewCoachContract,
} from '../engine/coachMarketEngine';
import { computeStandings } from '../engine/stats';
import {
  canRecruitOtherClubCoachPhase,
  getAvailableFaCoaches,
  getOtherClubCoachBuyoutBillion,
  hireFaCoach,
  recruitOtherClubCoach,
  terminateCoachContract,
} from '../engine/transactions';
import { CareerSave, Coach, CoachRole, TeamId } from '../types/kbo';
import { CountryFlag, NationalityBadge } from './CountryFlag';
import { TeamLogo } from './TeamLogo';

interface CoachesManagementPanelProps {
  career: CareerSave;
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
}

const SUB_RATING_LABELS: Record<string, string> = {
  tactics: '경기 전술',
  lineupMgmt: '라인업 운용',
  pitchingChange: '투수 교체',
  leadership: '리더십',
  playerManagement: '선수 관리',
  tacticalUnderstanding: '전술 이해도',
  stuffCoaching: '구위·구종 지도',
  controlCoaching: '제구 지도',
  development: '투수 성장',
  conditionMgmt: '컨디션 관리',
  contactCoaching: '컨택 지도',
  powerCoaching: '장타 지도',
  eyeCoaching: '선구안 지도',
  slumpCare: '슬럼프 관리',
  framing: '프레이밍·블로킹',
  pitchCalling: '볼배합 지도',
  catcherDefense: '도루 저지',
  chemistry: '투포수 호흡',
  infieldDefense: '내야 수비',
  outfieldDefense: '외야 수비',
  errorReduction: '실책 억제',
  baseRunning: '주루·중계',
};

function getCoachSubRatingEntries(coach: Coach): { key: string; label: string; value: number }[] {
  const sr = coach.subRatings ?? buildCoachSubRatings(coach.role, coach.ability, coach.name);
  const defs = COACH_ROLE_METADATA[coach.role]?.subRatingDefs ?? [];
  return defs.map((d) => ({
    key: d.key,
    label: coach.role === '수석코치' ? d.label : (SUB_RATING_LABELS[d.key] ?? d.label),
    value: sr[d.key] ?? coach.ability,
  }));
}

/** 협상 창에 표시하는 희망 조건·역제안·남은 협상 횟수 */
const CoachNegotiationInfo: React.FC<{
  career: CareerSave;
  coach: Coach;
  kind: CoachOfferKind;
  targetRole?: CoachRole;
  onUseTerms: (terms: CoachContractTerms) => void;
}> = ({ career, coach, kind, targetRole, onUseTerms }) => {
  const demand = getCoachContractDemand(coach, kind, targetRole ?? coach.role);
  const state = getCoachNegotiationState(career, coach.id);
  const fmt = (t: CoachContractTerms) =>
    `${t.years}년 · 연봉 ${t.annualSalaryBillion.toFixed(1)}억 · 계약금 ${t.signingBonusBillion.toFixed(1)}억`;
  const terms = state.counter ?? demand;
  return (
    <div
      className={`p-3 rounded border space-y-1.5 ${
        state.broken
          ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span>
          {state.counter ? '역제안' : '희망 조건'}: <strong className="font-mono-stats">{fmt(terms)}</strong>
        </span>
        {!state.broken && (
          <button
            type="button"
            onClick={() => onUseTerms(terms)}
            className="shrink-0 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            이 조건 입력
          </button>
        )}
      </div>
      <div className="text-[11px] text-slate-500 dark:text-slate-400">
        {state.broken
          ? '협상 결렬 — 이번 시즌에는 다시 협상할 수 없습니다.'
          : `남은 협상 ${state.attemptsLeft}회 · 희망 조건에 못 미치면 거절하며, 크게 낮은 제안은 협상 2회를 소모합니다.`}
      </div>
    </div>
  );
};

export const CoachesManagementPanel: React.FC<CoachesManagementPanelProps> = ({
  career,
  onUpdateCareer,
}) => {
  const [roleFilter, setRoleFilter] = useState<'전체' | CoachRole>('전체');
  const [originFilter, setOriginFilter] = useState<'전체' | '한국' | '해외'>('전체');
  const [confirmFireId, setConfirmFireId] = useState<string | null>(null);
  const [replacingRole, setReplacingRole] = useState<CoachRole | null>(null);
  const [hiringTarget, setHiringTarget] = useState<Coach | null>(null);
  const [hireKind, setHireKind] = useState<'FA' | '재계약'>('FA');
  const [hireYears, setHireYears] = useState(2);
  const [hireSalary, setHireSalary] = useState(2);
  const [hireBonus, setHireBonus] = useState(0.5);
  const [recruitingRival, setRecruitingRival] = useState<{
    sourceTeamId: TeamId;
    coach: Coach;
  } | null>(null);
  const [rivalTargetRole, setRivalTargetRole] = useState<CoachRole>('수석코치');
  const [rivalYears, setRivalYears] = useState(2);
  const [rivalSalary, setRivalSalary] = useState(2);
  const [rivalBonus, setRivalBonus] = useState(0.5);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const canRecruitRival = canRecruitOtherClubCoachPhase(career.phase);

  const myTeam = career.playerTeamId;
  const myCoaches = career.coaches[myTeam] ?? [];
  const currentManager = myCoaches.find((c) => c.role === '감독');
  const currentBenchCoach = myCoaches.find((c) => c.role === '수석코치');
  const benchEffect = getBenchCoachAtmosphereEffect(career, myTeam);
  const benchPromotionRec = getBenchCoachPromotionRecommendation(career, myTeam);
  const myBenchReports = (career.benchCoachReports ?? [])
    .filter((r) => r.teamId === myTeam)
    .slice(0, 4);
  const activeTeams = useMemo(() => getActiveTeamIds(career), [career]);
  const standings = computeStandings(career.gamesLedger, activeTeams);
  const myRow = standings.find((r) => r.teamId === myTeam);
  // 시즌 중 교체된 감독은 본인 체제 성적(24경기 이상 · 승률 .420 미만)으로만 경질 위기 판단
  const managerRecord = getCurrentManagerRecord(career, myTeam);
  const isManagerHotSeat = Boolean(
    currentManager && myRow && managerRecord.games >= 24 && managerRecord.pct < 0.42
  );
  const managerFirings = career.managerFirings ?? [];

  const managerRecommendations = useMemo(
    () => getManagerRecommendedCoaches(career).recommendations,
    [career]
  );

  const faCoaches = useMemo(() => {
    return getAvailableFaCoaches(career)
      .filter((c) => (roleFilter === '전체' ? true : c.role === roleFilter))
      .filter((c) => {
        const nat = c.nationality ?? '한국';
        if (originFilter === '전체') return true;
        if (originFilter === '한국') return nat === '한국';
        return nat !== '한국';
      })
      .sort((a, b) => b.ability - a.ability || a.name.localeCompare(b.name, 'ko'));
  }, [career, roleFilter, originFilter]);

  const replacementRoleCandidates = useMemo(() => {
    if (!replacingRole) return [];
    const faList = getAvailableFaCoaches(career)
      .filter((c) => c.role === replacingRole)
      .map((coach) => ({
        source: 'FA' as const,
        coach,
        sourceTeamId: undefined as TeamId | undefined,
      }));
    const rivalList = canRecruitRival
      ? activeTeams.filter((tid) => tid !== myTeam).flatMap((tid) =>
          (career.coaches[tid] ?? [])
            .filter((c) => {
              if (c.role === '감독') return false;
              if (replacingRole === '감독' || replacingRole === '수석코치') return isFieldPromotableCoachRole(c.role);
              return c.role === replacingRole;
            })
            .map((coach) => ({
              source: 'RIVAL' as const,
              coach,
              sourceTeamId: tid,
            }))
        )
      : [];
    return [...faList, ...rivalList].sort(
      (a, b) =>
        b.coach.ability - a.coach.ability ||
        (a.source === 'FA' && b.source !== 'FA' ? -1 : a.source !== 'FA' && b.source === 'FA' ? 1 : 0) ||
        a.coach.name.localeCompare(b.coach.name, 'ko')
    );
  }, [career, replacingRole, canRecruitRival, myTeam]);

  const handleImmediateFireManager = () => {
    if (!currentManager) return;
    try {
      const backupSnapshot = career;
      const next = cloneCareerState(career);
      const rec = fireAndReplaceClubManager(
        next,
        myTeam,
        `성적 부진(${myRow?.rank ?? 9}위 · 승률 ${(myRow?.pct ?? 0.38).toFixed(3)}) 문책 단장 전격 경질`,
        getCareerCurrentIsoDate(next),
        myRow?.rank ?? 9,
        myRow?.pct ?? 0.38,
        false
      );
      if (rec) {
        next.updatedAt = new Date().toISOString();
        onUpdateCareer(next, backupSnapshot);
        const promoted = (next.coaches[myTeam] ?? []).find((c) => c.role === '감독');
        setNotice({
          tone: 'ok',
          text: promoted?.isActingManager
            ? `${rec.firedManagerName} 감독 경질 후 기존 코치 ${rec.newManagerName}을(를) 감독대행으로 선임했습니다.`
            : `${rec.firedManagerName} 감독을 전격 경질하고 ${rec.newManagerName} 신임 감독을 선임했습니다.`,
        });
      } else {
        setNotice({
          tone: 'err',
          text: '감독 경질 후 대체 선임할 감독대행 또는 FA 감독 후보를 찾지 못했습니다. 먼저 FA 지도자 시장에서 후보를 확보해 주세요.',
        });
      }
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : '감독 경질 처리 중 오류가 발생했습니다.',
      });
    }
  };

  const handleScoutRealCoaches = () => {
    try {
      const { nextCareer, backupSnapshot, addedCoaches } = scoutRealCoaches(career);
      if (addedCoaches.length === 0) {
        setNotice({
          tone: 'ok',
          text: '현재 스카우트 가능한 모든 실존 국내·해외 지도자가 이미 리그 및 FA 시장에 등록되어 있습니다.',
        });
        return;
      }
      onUpdateCareer(nextCareer, backupSnapshot);
      setNotice({
        tone: 'ok',
        text: `실존 야구 지도자 추가 스카우트 완료: ${addedCoaches.length}명 (${addedCoaches
          .slice(0, 3)
          .map((c) => `${c.name}(${c.role} · OVR ${c.ability})`)
          .join(', ')}${addedCoaches.length > 3 ? ' 등' : ''})이 FA 시장에 합류했습니다.`,
      });
    } catch (err) {
      setNotice({
        tone: 'err',
        text: err instanceof Error ? err.message : '실존 지도자 스카우트 오류',
      });
    }
  };

  const openHireModal = (c: Coach, kind: 'FA' | '재계약' = 'FA') => {
    const demand = getCoachContractDemand(c, kind);
    setHireKind(kind);
    setHiringTarget(c);
    setHireYears(demand.years);
    setHireSalary(demand.annualSalaryBillion);
    setHireBonus(demand.signingBonusBillion);
    setNotice(null);
  };

  const handleConfirmTerminate = (coachId: string) => {
    try {
      setNotice(null);
      const { nextCareer, backupSnapshot } = terminateCoachContract(career, coachId);
      onUpdateCareer(nextCareer, backupSnapshot);
      setConfirmFireId(null);
      setNotice({ tone: 'ok', text: '선택한 지도자의 계약이 해지되어 FA 시장으로 이동했습니다.' });
    } catch (err) {
      setNotice({ tone: 'err', text: err instanceof Error ? err.message : '계약 해지 오류' });
    }
  };

  const handleConfirmHire = () => {
    if (!hiringTarget) return;
    try {
      setNotice(null);
      const offer = { years: hireYears, annualSalaryBillion: hireSalary, signingBonusBillion: hireBonus };
      const nego = negotiateCoachOffer(career, hiringTarget, hireKind, offer);
      if (!nego.result.accepted) {
        if (nego.nextCareer !== career) onUpdateCareer(nego.nextCareer, career);
        setNotice({ tone: 'err', text: nego.result.message });
        return;
      }
      if (hireKind === '재계약') {
        const renewed = renewCoachContract(career, hiringTarget.id, offer);
        onUpdateCareer(renewed.nextCareer, renewed.backupSnapshot);
        setNotice({
          tone: 'ok',
          text: `${hiringTarget.role} ${hiringTarget.name} 재계약 확정 (${hireYears}년 · 연봉 ${hireSalary.toFixed(1)}억 · 계약금 ${hireBonus.toFixed(1)}억)`,
        });
        setHiringTarget(null);
        return;
      }
      const occupied = myCoaches.some((c) => c.role === hiringTarget.role);
      const { nextCareer, backupSnapshot } = hireFaCoach(career, hiringTarget.id, {
        years: hireYears,
        annualSalaryBillion: hireSalary,
        signingBonusBillion: hireBonus,
        replaceExisting: occupied,
      });
      onUpdateCareer(nextCareer, backupSnapshot);
      setNotice({
        tone: 'ok',
        text: `${hiringTarget.role} ${hiringTarget.name} 영입 확정 (총액 ${(hireYears * hireSalary + hireBonus).toFixed(1)}억 원 미지급 기장)`,
      });
      setHiringTarget(null);
    } catch (err) {
      setNotice({ tone: 'err', text: err instanceof Error ? err.message : 'FA 지도자 영입 오류' });
    }
  };

  const occupiedTarget = hiringTarget && hireKind === 'FA'
    ? myCoaches.find((c) => c.role === hiringTarget.role)
    : undefined;

  const applyRivalTerms = (terms: CoachContractTerms) => {
    setRivalYears(terms.years);
    setRivalSalary(terms.annualSalaryBillion);
    setRivalBonus(terms.signingBonusBillion);
  };

  const openRecruitRivalModal = (sourceTeamId: TeamId, coach: Coach) => {
    setRecruitingRival({ sourceTeamId, coach });
    setRivalTargetRole(coach.role);
    applyRivalTerms(getCoachContractDemand(coach, '타구단', coach.role));
    setNotice(null);
  };

  const handleRivalRoleChange = (nextRole: CoachRole) => {
    setRivalTargetRole(nextRole);
    if (!recruitingRival) return;
    applyRivalTerms(getCoachContractDemand(recruitingRival.coach, '타구단', nextRole));
  };

  const handleConfirmRecruitRival = () => {
    if (!recruitingRival) return;
    try {
      setNotice(null);
      const nego = negotiateCoachOffer(
        career,
        recruitingRival.coach,
        '타구단',
        { years: rivalYears, annualSalaryBillion: rivalSalary, signingBonusBillion: rivalBonus },
        rivalTargetRole
      );
      if (!nego.result.accepted) {
        if (nego.nextCareer !== career) onUpdateCareer(nego.nextCareer, career);
        setNotice({ tone: 'err', text: nego.result.message });
        return;
      }
      const occupied = myCoaches.some((c) => c.role === rivalTargetRole);
      const { nextCareer, backupSnapshot, buyoutBillion } = recruitOtherClubCoach(
        career,
        recruitingRival.sourceTeamId,
        recruitingRival.coach.id,
        {
          targetRole: rivalTargetRole,
          years: rivalYears,
          annualSalaryBillion: rivalSalary,
          signingBonusBillion: rivalBonus,
          replaceExisting: occupied,
        }
      );
      onUpdateCareer(nextCareer, backupSnapshot);
      const total = (rivalYears * rivalSalary + rivalBonus).toFixed(1);
      setNotice({
        tone: 'ok',
        text: `${KBO_TEAMS[recruitingRival.sourceTeamId].shortName} ${recruitingRival.coach.name} 코치를 ${rivalTargetRole} 보직으로 영입했습니다 (총액 ${total}억 원${
          buyoutBillion > 0 ? ` · 원 구단 합의금 ${buyoutBillion.toFixed(1)}억 원` : ''
        }).`,
      });
      setRecruitingRival(null);
    } catch (err) {
      setNotice({ tone: 'err', text: err instanceof Error ? err.message : '타 구단 코치 영입 오류' });
    }
  };

  const rivalOccupiedTarget = recruitingRival
    ? myCoaches.find((c) => c.role === rivalTargetRole)
    : undefined;
  const rivalAllowedRoles: CoachRole[] = recruitingRival
    ? isFieldPromotableCoachRole(recruitingRival.coach.role)
      ? Array.from(new Set<CoachRole>([recruitingRival.coach.role, '수석코치', '감독']))
      : [recruitingRival.coach.role]
    : [];
  const rivalBuyoutBillion = recruitingRival
    ? getOtherClubCoachBuyoutBillion(recruitingRival.coach, rivalTargetRole)
    : 0;

  return (
    <div className="space-y-4">
      {notice && (
        <div
          className={`p-3 rounded border text-xs font-medium ${
            notice.tone === 'err'
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Manager Firing Alert Banner when club underperforms */}
      {isManagerHotSeat && currentManager && myRow && (
        <div className="p-4 rounded-md border border-red-500/50 bg-red-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <div className="font-extrabold text-red-700 dark:text-red-300 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              <span>
                감독 경질 위기 경보 · {currentManager.name} 감독 (현재 리그 {myRow.rank}위 · 감독 체제{' '}
                {managerRecord.wins}승 {managerRecord.losses}패 · 승률 {managerRecord.pct.toFixed(3)})
              </span>
            </div>
            <p className="text-slate-700 dark:text-slate-300">
              장기 부진으로 구단주와 팬덤의 사령탑 교체 요구가 거세지고 있습니다. 즉시 경질 후 FA 상위 감독을 선임하거나 아래 시장에서 직접 새 감독을 영입할 수 있습니다.
            </p>
          </div>
          <button
            type="button"
            onClick={handleImmediateFireManager}
            className="px-3.5 py-2 rounded bg-red-600 hover:bg-red-700 text-white font-bold shrink-0"
          >
            감독 즉시 경질 · 신임 선임
          </button>
        </div>
      )}

      {/* 감독 공석 / 경질 시 수석코치 감독 대행 지정 & 차기 감독 후보 추천 배너 */}
      {benchPromotionRec.recommended && benchPromotionRec.candidate && (
        <div className="p-4 rounded-md border border-indigo-500/50 bg-indigo-500/10 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <div className="font-extrabold text-indigo-800 dark:text-indigo-200 flex items-center gap-1.5">
              <Award className="w-4 h-4" />
              <span>
                수석코치 차기 감독 후보 추천 · {benchPromotionRec.candidate.name}
                {benchPromotionRec.isCurrentlyActingManager ? ' (현 감독 대행)' : ' (수석코치)'}
              </span>
            </div>
            <p className="text-slate-700 dark:text-slate-300">{benchPromotionRec.reason}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              감독·수석코치는 현장 운영과 선수단 관리를 담당하며, 선수 계약과 트레이드는 단장 승인 권한으로 유지됩니다.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!currentManager && currentBenchCoach && (
              <button
                type="button"
                onClick={() => {
                  try {
                    const res = appointBenchCoachAsActingManagerForUser(career);
                    onUpdateCareer(res.nextCareer, res.backupSnapshot);
                    setNotice({
                      tone: 'ok',
                      text: `${res.actingManager.name} 수석코치를 감독 대행으로 지정했습니다.`,
                    });
                  } catch (err) {
                    setNotice({
                      tone: 'err',
                      text: err instanceof Error ? err.message : '감독 대행 지정 오류',
                    });
                  }
                }}
                className="px-3 py-2 rounded border border-indigo-500/60 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 text-indigo-700 dark:text-indigo-200 font-bold"
              >
                수석코치 감독 대행 지정
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                try {
                  const res = promoteBenchCoachToManagerForUser(career);
                  onUpdateCareer(res.nextCareer, res.backupSnapshot);
                  setNotice({
                    tone: 'ok',
                    text: `${res.promotedManager.name} 코치를 정식 감독으로 승격 선임했습니다.`,
                  });
                } catch (err) {
                  setNotice({
                    tone: 'err',
                    text: err instanceof Error ? err.message : '정식 감독 승격 오류',
                  });
                }
              }}
              className="px-3.5 py-2 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
            >
              정식 감독 승격
            </button>
          </div>
        </div>
      )}

      {/* 1. Current Team Staff (10 Coaching Roles + Detailed Sub-Ratings) */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold">
              {KBO_TEAMS[myTeam].name} 현재 코칭스태프 ({myCoaches.length}/{COACH_ROLES.length}명)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              감독·수석·투수·타격·배터리·수비·QC·3루·주루·트레이닝 {COACH_ROLES.length}개 보직이 각 역할을 분담합니다. 수석코치는 감독 보좌·선수단 관리·코칭스태프 조율을 맡으며, 계약·트레이드는 단장만 승인합니다.
            </p>
          </div>
          {benchEffect.hasBenchCoach && (
            <div className="text-[11px] font-mono-stats px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300">
              수석코치 보정: 불만 억제 ×{benchEffect.dissatisfactionGainMult.toFixed(2)} · 회복{' '}
              {benchEffect.dissatisfactionDecayBonus >= 0 ? `+${benchEffect.dissatisfactionDecayBonus}` : benchEffect.dissatisfactionDecayBonus}
            </div>
          )}
        </div>

        {getExpiringCoaches(career).length > 0 && !(career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season) && (
          <p className="px-3 py-2 rounded border border-amber-500/50 bg-amber-500/10 text-xs text-amber-900 dark:text-amber-200">
            올해로 계약이 끝나는 코치: <strong>{getExpiringCoaches(career).map((c) => `${c.name}(${c.role})`).join(', ')}</strong>. 다음 시즌으로 넘어가기 전에 재계약하지 않으면 FA로 나갑니다.
          </p>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {COACH_ROLES.map((role) => {
            const coach = myCoaches.find((c) => c.role === role);
            const meta = COACH_ROLE_METADATA[role];
            if (!coach) {
              // 이번 오프시즌에 계약이 끝나 나간 코치가 아직 FA 시장에 있으면 바로 다시 영입
              const left = (career.coachMoves ?? []).find(
                (m) => m.season === career.season && m.role === role && m.fromTeamId === myTeam && m.kind === '계약 종료'
              );
              const leftCoach = left && getAvailableFaCoaches(career).find((c) => c.name === left.coachName && c.role === role);
              return (
                <div
                  key={role}
                  className="p-4 rounded border border-dashed border-amber-500/50 bg-amber-500/5 space-y-2 text-xs"
                >
                  <div className="font-bold text-amber-600 dark:text-amber-400">{role} (공석)</div>
                  <div className="text-[11px] text-slate-500">{meta.duties}</div>
                  <p className="text-slate-500 dark:text-slate-400">
                    현재 {role} 보직이 비어 있습니다.
                    {role === '감독' && currentBenchCoach
                      ? ` 위 배너에서 ${currentBenchCoach.name} 수석코치를 감독 대행으로 지정하거나 아래에서 능력치 순으로 후보를 영입하세요.`
                      : ` 아래 버튼으로 능력치 높은 순 후보를 확인해 영입해 주세요.`}
                  </p>
                  <button
                    type="button"
                    onClick={() => setReplacingRole(role)}
                    className="w-full py-1.5 rounded team-accent-btn font-bold flex items-center justify-center gap-1"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{role} 후보 보기 (능력치 순)</span>
                  </button>
                  {leftCoach && (
                    <button
                      type="button"
                      onClick={() => openHireModal(leftCoach)}
                      className="w-full py-1.5 rounded border border-emerald-500/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 font-bold"
                    >
                      계약 만료된 {leftCoach.name} 다시 영입
                    </button>
                  )}
                </div>
              );
            }

            const isConfirming = confirmFireId === coach.id;
            const subEntries = getCoachSubRatingEntries(coach);
            const natDisp = getNationalityDisplay(coach.nationality ?? '한국');
            const isHeadManager = coach.role === '감독';
            return (
              <div
                key={coach.id}
                className="p-4 rounded border team-accent-border bg-slate-50/70 dark:bg-slate-950/60 flex flex-col justify-between space-y-3 text-xs"
                style={{ borderTopWidth: '3px', borderTopColor: 'var(--team-primary)' }}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <span
                        className={`font-extrabold px-2 py-0.5 rounded ${
                          isHeadManager ? 'team-accent-bg' : 'team-accent-badge'
                        }`}
                      >
                        {coach.role}
                      </span>
                      {coach.isActingManager && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/50 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold">
                          감독대행
                        </span>
                      )}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <NationalityBadge
                        nationality={natDisp.label}
                        size="xs"
                        className="text-[11px] text-slate-500"
                      />
                      {coach.coachTrainingOrigin && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                          코치 연수
                        </span>
                      )}
                      <span className="font-mono-stats font-bold text-slate-900 dark:text-white">
                        OVR {coach.ability}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-base font-extrabold text-slate-900 dark:text-white">
                      {coach.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {coach.careerNote ?? `${KBO_TEAMS[myTeam].shortName} ${coach.role}`}
                    </div>
                  </div>

                  {/* Role Duty Summary */}
                  <div className="p-2 rounded bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">담당 역할:</span>{' '}
                    {coach.roleSummary ?? meta.duties}
                  </div>

                  {/* 4 Detailed Sub-Ratings */}
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pt-0.5">
                    {subEntries.map((sr) => (
                      <div key={sr.key} className="space-y-0.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-500 dark:text-slate-400 truncate">{sr.label}</span>
                          <span className="font-mono-stats font-bold text-slate-800 dark:text-slate-200">
                            {sr.value}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              sr.value >= 86
                                ? 'team-accent-bg'
                                : sr.value >= 78
                                ? 'bg-emerald-500'
                                : 'bg-slate-500'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(25, sr.value))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="text-[11px] text-slate-600 dark:text-slate-300 pt-1">
                    전술: <strong>{coach.tacticalStyle ?? '밸런스'}</strong> · 육성:{' '}
                    <strong>{coach.devSpecialty ?? '팀케미·관리'}</strong>
                  </div>
                  <div className="font-mono-stats text-[11px] text-slate-500 dark:text-slate-400">
                    {coach.contractYears <= 0 ? (
                      <strong className="text-rose-600 dark:text-rose-400">계약 만료 · 재계약 필요</strong>
                    ) : (
                      <>잔여 계약 {coach.contractYears}년</>
                    )}{' '}
                    · 연봉 {coach.annualSalaryBillion}억 (계약 총액 {coach.totalBillion.toFixed(1)}억)
                  </div>
                </div>

                {!isConfirming && canRenewCoachContract(coach) && (
                  <button
                    type="button"
                    onClick={() => openHireModal(coach, '재계약')}
                    className="w-full py-1.5 rounded border border-emerald-500/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 font-bold flex items-center justify-center gap-1"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>재계약 협상</span>
                  </button>
                )}
                {!isConfirming ? (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setReplacingRole(coach.role)}
                      className="flex-1 py-1.5 rounded team-accent-btn font-bold flex items-center justify-center gap-1"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" />
                      <span>교체</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmFireId(coach.id)}
                      className="flex-1 py-1.5 rounded border border-red-400/60 text-red-600 dark:text-red-400 hover:bg-red-500/10 font-semibold flex items-center justify-center gap-1"
                    >
                      <UserMinus className="w-3.5 h-3.5" />
                      <span>계약 해지</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmFireId(null)}
                      className="flex-1 py-1.5 rounded border border-slate-300 dark:border-slate-700 font-semibold"
                    >
                      취소
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmTerminate(coach.id)}
                      className="flex-1 py-1.5 rounded bg-red-600 hover:bg-red-700 text-white font-bold"
                    >
                      해지 확정
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 수석코치 1차 선수 불만 면담 보고서 */}
        {myBenchReports.length > 0 && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
              수석코치 1차 선수 면담 보고 ({myBenchReports.length}건)
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px]">
              {myBenchReports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 dark:text-white">
                      {rep.playerName} · {rep.benchCoachName} 수석코치
                    </span>
                    <span className="font-mono-stats text-emerald-700 dark:text-emerald-400 font-bold">
                      불만 {rep.beforeDissatisfaction}→{rep.afterDissatisfaction}
                    </span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">{rep.recommendation}</div>
                  <div className="text-[10px] font-mono-stats text-slate-400">{rep.date}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 1.5 Manager's Recommended Coach Candidates */}
      {currentManager && managerRecommendations.length > 0 && (
        <div className="border team-accent-border team-accent-soft rounded-md p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Sparkles className="w-4 h-4 team-accent-text" />
              <span>
                {currentManager.name} 감독 추천 코칭스태프 보강 ({managerRecommendations.length}명)
              </span>
            </div>
            <span className="text-[11px] text-slate-600 dark:text-slate-300">
              감독의 전술 성향({currentManager.tacticalStyle ?? '밸런스'})과 현재 구단 공석·취약 보직을 분석한 직속 추천 명단
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            {managerRecommendations.map((rec) => {
              const natDisp = getNationalityDisplay(rec.coach.nationality ?? '한국');
              return (
                <div
                  key={rec.coach.id}
                  className="p-3 rounded border team-accent-border bg-white dark:bg-slate-900 flex flex-col justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-extrabold px-2 py-0.5 rounded team-accent-badge">
                        추천 {rec.targetRole}
                      </span>
                      <span className="font-mono-stats text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                        능력 +{rec.abilityGain} · OVR {rec.coach.ability}
                      </span>
                    </div>
                    <div className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>{rec.coach.name}</span>
                      <NationalityBadge
                        nationality={natDisp.label}
                        size="xs"
                        className="text-[11px] font-normal text-slate-500"
                      />
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                      {rec.reason}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openHireModal(rec.coach)}
                    className="w-full py-1.5 rounded team-accent-btn font-bold flex items-center justify-center gap-1"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>감독 추천 코치 영입</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. FA Coaches Market (100% Real KBO & International Coaches, Sorted by Ability Descending) */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Award className="w-4 h-4 team-accent-text" />
            <span>FA 실존 감독 · 코치 영입 시장 ({faCoaches.length}명 · 능력치 높은 순)</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={handleScoutRealCoaches}
              className="px-3 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center gap-1.5 mr-1"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>실존 국내·해외 지도자 추가 스카우트</span>
            </button>

            {(['전체', ...COACH_ROLES] as const).map((rf) => (
              <button
                key={rf}
                type="button"
                onClick={() => setRoleFilter(rf)}
                className={`px-2.5 py-1 rounded border font-semibold ${
                  roleFilter === rf
                    ? 'team-accent-bg border-transparent'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {rf}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <Globe className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-slate-500 mr-1">국적·출신 필터:</span>
          {(['전체', '한국', '해외'] as const).map((of) => (
            <button
              key={of}
              type="button"
              onClick={() => setOriginFilter(of)}
              className={`px-2 py-0.5 rounded border font-semibold ${
                originFilter === of
                  ? 'team-accent-bg border-transparent'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {of === '해외' ? '일본·미국 등 해외' : of}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {faCoaches.map((fc) => {
            const natDisp = getNationalityDisplay(fc.nationality ?? '한국');
            const subEntries = getCoachSubRatingEntries(fc);
            return (
              <div
                key={fc.id}
                className="p-3.5 rounded border team-accent-border bg-slate-50/70 dark:bg-slate-950/60 flex flex-col justify-between space-y-2.5"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-extrabold px-2 py-0.5 rounded team-accent-badge">
                      FA · {fc.role}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <NationalityBadge
                        nationality={natDisp.label}
                        size="xs"
                        className="text-[11px] text-slate-500"
                      />
                      {fc.coachTrainingOrigin && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                          코치 연수 수료
                        </span>
                      )}
                      <span className="font-mono-stats font-bold">OVR {fc.ability}</span>
                    </div>
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {fc.name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {fc.careerNote ?? `FA 신분 ${fc.role}`}
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-[10px] font-mono-stats text-slate-600 dark:text-slate-300 pt-0.5">
                    {subEntries.map((sr) => (
                      <div key={sr.key} className="flex items-center justify-between bg-white/80 dark:bg-slate-900/80 px-1.5 py-0.5 rounded">
                        <span className="text-slate-500 truncate">{sr.label}</span>
                        <span className="font-bold">{sr.value}</span>
                      </div>
                    ))}
                  </div>
                  <div className="font-mono-stats text-[11px] text-slate-600 dark:text-slate-300 pt-0.5">
                    희망 조건: {fc.contractYears}년 총 {fc.totalBillion.toFixed(1)}억 (연{' '}
                    {fc.annualSalaryBillion}억 + 계약금 {fc.signingBonusBillion}억)
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openHireModal(fc)}
                  className="w-full py-1.5 rounded team-accent-btn font-bold flex items-center justify-center gap-1"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>영입 및 계약</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. All 10 KBO Teams Coaching Staff Directory (10 Roles) + Offseason Rival Recruitment */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Users className="w-4 h-4 team-accent-text" />
            <span>KBO {activeTeams.length}개 구단 코칭스태프 현황 ({COACH_ROLES.length}개 보직)</span>
          </div>
          {canRecruitRival ? (
            <span className="text-[11px] font-semibold px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              오프시즌 · 타 구단 코치 영입 가능 (동일 보직·수석/감독 승격)
            </span>
          ) : (
            <span className="text-[11px] font-medium px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
              시즌 중 타 구단 코치 빼오기 금지 · 오프시즌에 영입 가능
            </span>
          )}
        </div>

        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500">
              <tr>
                <th className="py-2 px-3">구단</th>
                {COACH_ROLES.map((r) => (
                  <th key={r} className="py-2 px-2.5 team-accent-text font-extrabold">
                    {r}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeTeams.map((tid) => {
                const staff = career.coaches[tid] ?? [];
                const isMine = tid === myTeam;
                return (
                  <tr
                    key={tid}
                    className={
                      isMine
                        ? 'team-accent-soft font-semibold'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }
                  >
                    <td className="py-2 px-3">
                      <div className="flex items-center gap-2">
                        <TeamLogo teamId={tid} size="xs" />
                        <span className="font-bold">{KBO_TEAMS[tid].shortName}</span>
                      </div>
                    </td>
                    {COACH_ROLES.map((r) => {
                      const c = staff.find((x) => x.role === r);
                      const canRecruitCell = Boolean(
                        c && !isMine && c.role !== '감독' && canRecruitRival
                      );
                      return (
                        <td key={r} className="py-2 px-2.5 whitespace-nowrap">
                          {c ? (
                            <div className="inline-flex items-center gap-1.5">
                              <span className="inline-flex items-center gap-1">
                                {c.nationality && c.nationality !== '한국' && (
                                  <CountryFlag nationality={c.nationality} size="xs" />
                                )}
                                <span>{c.name}</span>
                                <span className="font-mono-stats text-slate-400">({c.ability})</span>
                              </span>
                              {canRecruitCell && (
                                <button
                                  type="button"
                                  onClick={() => openRecruitRivalModal(tid, c)}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-bold border border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20"
                                >
                                  영입
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-amber-600">공석</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. League-wide Manager Firing & Replacement Log */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold">
            <History className="w-4 h-4 team-accent-text" />
            <span>KBO 리그 감독 경질 · 교체 기록 ({managerFirings.length}건)</span>
          </div>
          <span className="text-[11px] text-slate-500">
            전 구단 성적 부진 시 시즌 중·종료 후 경질 및 교체 자동 반영
          </span>
        </div>
        {managerFirings.length === 0 ? (
          <div className="p-3 rounded border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            아직 기록된 리그 감독 경질 내역이 없습니다. 시즌 중 성적 부진 구단에서 사령탑 교체가 발생하면 이곳에 기록됩니다.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {managerFirings.slice(0, 12).map((mf) => (
              <div
                key={mf.id}
                className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
              >
                <div className="flex items-center gap-2">
                  <TeamLogo teamId={mf.teamId} size="xs" />
                  <span className="font-bold">{KBO_TEAMS[mf.teamId].shortName}</span>
                  <span className="text-red-600 dark:text-red-400 font-semibold">
                    {mf.firedManagerName} 경질
                  </span>
                  <span className="text-slate-400">→</span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                    {mf.newManagerName} 선임
                  </span>
                </div>
                <div className="text-[11px] font-mono-stats text-slate-500">
                  {mf.season} · {mf.date} · 당시 {mf.rankAtFiring}위 ({mf.winPctAtFiring.toFixed(3)}) · {mf.reason}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 5. 리그 코치 이동 기록 */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold">
          <ArrowRightLeft className="w-4 h-4 team-accent-text" />
          <span>KBO 리그 코치 이동 기록 ({(career.coachMoves ?? []).length}건)</span>
        </div>
        {(career.coachMoves ?? []).length === 0 ? (
          <div className="p-3 rounded border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            아직 기록이 없습니다. 시즌이 바뀔 때 각 구단의 코치 계약 만료·이적·FA 영입이 이곳에 남습니다.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs max-h-80 overflow-y-auto">
            {(career.coachMoves ?? []).slice(0, 60).map((m) => (
              <div key={m.id} className="py-1.5 flex items-center justify-between gap-2">
                <span>
                  <strong>{m.coachName}</strong> · {m.role}
                </span>
                <span className="text-[11px] font-mono-stats text-slate-500">
                  {m.season} · {m.fromTeamId === 'FA' ? 'FA' : KBO_TEAMS[m.fromTeamId].shortName}
                  {m.kind === '재계약' ? ' 재계약' : ` → ${m.toTeamId === 'FA' ? 'FA' : KBO_TEAMS[m.toTeamId].shortName} (${m.kind})`}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Replace Role Candidate Picker Modal (Strictly Sorted by Ability Descending) */}
      {replacingRole && (
        <div className="ui-popup fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[85vh] bg-white dark:bg-slate-900 border team-accent-border rounded-md overflow-hidden flex flex-col">
            <div className="team-banner-grad px-5 py-3.5 flex items-center justify-between shrink-0">
              <div>
                <div className="text-xs font-bold text-white/90">
                  {KBO_TEAMS[myTeam].shortName} {replacingRole} 교체 · 영입 후보 선택
                </div>
                <h3 className="text-base font-extrabold text-white">
                  능력치 높은 순 정렬 ({replacementRoleCandidates.length}명)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReplacingRole(null)}
                className="p-1 text-white/80 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-2 text-xs">
              {(() => {
                const curHolder = myCoaches.find((c) => c.role === replacingRole);
                return curHolder ? (
                  <div className="p-2.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-2">
                    <span>
                      현재 {replacingRole}: <strong>{curHolder.name}</strong> (OVR {curHolder.ability})
                    </span>
                    <span className="text-[11px] text-slate-500">
                      선택 시 현직자는 FA 시장으로 이동 후 교체 선임됩니다
                    </span>
                  </div>
                ) : null;
              })()}

              {replacementRoleCandidates.length === 0 ? (
                <div className="p-6 text-center text-slate-500">
                  현재 영입 가능한 {replacingRole} 후보가 없습니다.
                </div>
              ) : (
                replacementRoleCandidates.map((item) => {
                  const cand = item.coach;
                  const natDisp = getNationalityDisplay(cand.nationality ?? '한국');
                  return (
                    <div
                      key={`${item.source}-${item.sourceTeamId ?? 'FA'}-${cand.id}`}
                      className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-slate-400 dark:hover:border-slate-600 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono-stats font-black text-sm team-accent-text">
                            OVR {cand.ability}
                          </span>
                          <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                            {cand.name}
                          </span>
                          {item.source === 'FA' ? (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                              FA · {cand.role}
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                              {KBO_TEAMS[item.sourceTeamId!].shortName} {cand.role} (오프시즌 영입)
                            </span>
                          )}
                          <NationalityBadge
                            nationality={natDisp.label}
                            size="xs"
                            className="text-[10px] text-slate-500"
                          />
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {cand.careerNote ?? `${cand.role}`} · 희망 연 {cand.annualSalaryBillion}억 / 계약금 {cand.signingBonusBillion}억
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const targetRole = replacingRole;
                          setReplacingRole(null);
                          if (item.source === 'FA') {
                            openHireModal(cand);
                          } else if (item.sourceTeamId) {
                            openRecruitRivalModal(item.sourceTeamId, cand);
                            setRivalTargetRole(targetRole);
                          }
                        }}
                        className="px-3 py-1.5 rounded team-accent-btn font-bold shrink-0"
                      >
                        선택 · 계약
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Hire FA Coach Contract Modal */}
      {hiringTarget && (
        <div className="ui-popup fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border team-accent-border rounded-md overflow-hidden">
            <div className="team-banner-grad px-5 py-3.5 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-white/90 flex items-center gap-1.5">
                  <span>{hireKind === '재계약' ? `${hiringTarget.role} 재계약 협상` : `FA ${hiringTarget.role} 영입 계약`}</span>
                  <NationalityBadge
                    nationality={getNationalityDisplay(hiringTarget.nationality ?? '한국').label}
                    size="xs"
                  />
                </div>
                <h3 className="text-base font-extrabold text-white">{hiringTarget.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setHiringTarget(null)}
                className="p-1 text-white/80 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="font-semibold">
                  능력치 {hiringTarget.ability}/100 · {hiringTarget.role} · 전술 {hiringTarget.tacticalStyle ?? '밸런스'} · 육성 {hiringTarget.devSpecialty ?? '팀케미·관리'}
                </div>
                <div className="text-slate-500 dark:text-slate-400">
                  {hiringTarget.roleSummary ?? COACH_ROLE_METADATA[hiringTarget.role].duties}
                </div>
                <div className="grid grid-cols-2 gap-1.5 pt-1 font-mono-stats text-[11px]">
                  {getCoachSubRatingEntries(hiringTarget).map((sr) => (
                    <div key={sr.key} className="flex justify-between">
                      <span className="text-slate-500">{sr.label}</span>
                      <span className="font-bold">{sr.value}</span>
                    </div>
                  ))}
                </div>
              </div>

              {occupiedTarget && (
                <div className="p-3 rounded border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300">
                  현재 {hiringTarget.role} 보직의 <strong>{occupiedTarget.name}</strong> 코치는 계약 해지(FA 시장 전환) 후 교체 선임됩니다.
                </div>
              )}

              <CoachNegotiationInfo
                career={career}
                coach={hiringTarget}
                kind={hireKind}
                onUseTerms={(t) => {
                  setHireYears(t.years);
                  setHireSalary(t.annualSalaryBillion);
                  setHireBonus(t.signingBonusBillion);
                }}
              />

              {notice?.tone === 'err' && (
                <div className="p-3 rounded border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-medium">
                  {notice.text}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-500 mb-1">기간(년)</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={hireYears}
                    onChange={(e) =>
                      setHireYears(Math.max(1, Math.min(5, Number(e.target.value) || 1)))
                    }
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">연봉(억)</label>
                  <input
                    type="number"
                    min={0.5}
                    step={0.1}
                    value={hireSalary}
                    onChange={(e) =>
                      setHireSalary(Math.max(0.5, Number(e.target.value) || 0.5))
                    }
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">계약금(억)</label>
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    value={hireBonus}
                    onChange={(e) => setHireBonus(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                  />
                </div>
              </div>

              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono-stats">
                계약 총액:{' '}
                <strong>{(hireYears * hireSalary + hireBonus).toFixed(1)}억 원</strong> (보유 현금 자동 정산 · 잔액 부족 시 자동 대기)
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setHiringTarget(null)}
                  className="px-4 py-2 rounded border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={handleConfirmHire}
                  disabled={getCoachNegotiationState(career, hiringTarget.id).broken}
                  className="px-4 py-2 rounded team-accent-btn font-bold flex items-center gap-1 disabled:opacity-40"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{hireKind === '재계약' ? '재계약 제안' : occupiedTarget ? '교체 영입 제안' : '영입 제안'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Recruit Other Club Coach Modal (Offseason Only) */}
      {recruitingRival && (
        <div className="ui-popup fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border team-accent-border rounded-md overflow-hidden">
            <div className="team-banner-grad px-5 py-3.5 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-white/90 flex items-center gap-1.5">
                  <span>
                    타 구단 코치 영입 · {KBO_TEAMS[recruitingRival.sourceTeamId].shortName}{' '}
                    {recruitingRival.coach.role}
                  </span>
                  <NationalityBadge
                    nationality={
                      getNationalityDisplay(recruitingRival.coach.nationality ?? '한국').label
                    }
                    size="xs"
                  />
                </div>
                <h3 className="text-base font-extrabold text-white">
                  {recruitingRival.coach.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRecruitingRival(null)}
                className="p-1 text-white/80 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="font-semibold">
                  현 소속: {KBO_TEAMS[recruitingRival.sourceTeamId].name}{' '}
                  {recruitingRival.coach.role} · OVR {recruitingRival.coach.ability} · 잔여{' '}
                  {recruitingRival.coach.contractYears}년
                </div>
                <div className="text-slate-500 dark:text-slate-400">
                  전술 {recruitingRival.coach.tacticalStyle ?? '밸런스'} · 육성{' '}
                  {recruitingRival.coach.devSpecialty ?? '팀케미·관리'}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-slate-600 dark:text-slate-300 font-semibold">
                  영입 보직 선택 (동일 보직 또는 승격 영입)
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {rivalAllowedRoles.map((roleOpt) => {
                    const isPromo =
                      roleOpt === '감독' ||
                      (roleOpt === '수석코치' && recruitingRival.coach.role !== '수석코치');
                    const active = rivalTargetRole === roleOpt;
                    return (
                      <button
                        key={roleOpt}
                        type="button"
                        onClick={() => handleRivalRoleChange(roleOpt)}
                        className={`py-1.5 px-2 rounded border font-bold text-center ${
                          active
                            ? 'team-accent-bg border-transparent'
                            : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {roleOpt}
                        {isPromo ? ' 승격' : ''}
                      </button>
                    );
                  })}
                </div>
              </div>

              {rivalOccupiedTarget && (
                <div className="p-3 rounded border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300">
                  현재 {rivalTargetRole} 보직의 <strong>{rivalOccupiedTarget.name}</strong> 코치는 FA 시장으로 전환되고 교체 선임됩니다.
                </div>
              )}

              <CoachNegotiationInfo
                career={career}
                coach={recruitingRival.coach}
                kind="타구단"
                targetRole={rivalTargetRole}
                onUseTerms={applyRivalTerms}
              />

              {notice?.tone === 'err' && (
                <div className="p-3 rounded border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-medium">
                  {notice.text}
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-slate-500 mb-1">기간(년)</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={rivalYears}
                    onChange={(e) =>
                      setRivalYears(Math.max(1, Math.min(5, Number(e.target.value) || 1)))
                    }
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">연봉(억)</label>
                  <input
                    type="number"
                    min={0.5}
                    step={0.1}
                    value={rivalSalary}
                    onChange={(e) =>
                      setRivalSalary(Math.max(0.5, Number(e.target.value) || 0.5))
                    }
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                  />
                </div>
                <div>
                  <label className="block text-slate-500 mb-1">계약금(억)</label>
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    value={rivalBonus}
                    onChange={(e) => setRivalBonus(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                  />
                </div>
              </div>

              <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono-stats space-y-1">
                <div>
                  계약 총액:{' '}
                  <strong>{(rivalYears * rivalSalary + rivalBonus).toFixed(1)}억 원</strong> (보유 현금 자동 정산)
                </div>
                <div>
                  원 구단 합의금:{' '}
                  <strong className={rivalBuyoutBillion > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}>
                    {rivalBuyoutBillion > 0 ? `${rivalBuyoutBillion.toFixed(1)}억 원 (즉시 현금 지출)` : '0원 (잔여 1년 이하 자유 이적)'}
                  </strong>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRecruitingRival(null)}
                  className="px-4 py-2 rounded border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRecruitRival}
                  disabled={getCoachNegotiationState(career, recruitingRival.coach.id).broken}
                  className="px-4 py-2 rounded team-accent-btn font-bold flex items-center gap-1 disabled:opacity-40"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{rivalOccupiedTarget ? '교체 영입 제안' : '타 구단 코치 영입 제안'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
