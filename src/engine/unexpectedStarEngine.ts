import { isTrainingFocusMatched } from './trainingFocus';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import {
  BatterStats,
  BreakoutArchetype,
  BreakoutTrack,
  CareerSave,
  GrowthLog,
  LeagueBreakoutSeasonTracker,
  PitcherStats,
  Player,
  PlayerBreakoutState,
  TeamId,
} from '../types/kbo';
import { pushNews } from './franchiseSystems';
import { isMilitaryServing } from './militaryEngine';
import {
  ensurePlayerOotpRatingsInPlace,
  evolvePlayerOotpSubRatingsInPlace,
} from './ootpRatingsEngine';
import { SeededRng } from './rng';
import {
  calcERA,
  calcOPS,
  calcWHIP,
  formatIP,
  getPlayerSeasonBatterStats,
  getPlayerSeasonPitcherStats,
} from './stats';

// =============================================================================
// UNEXPECTED STAR BREAKOUT ENGINE
// - 매 시즌 리그 전체에서 낮은 확률로 예상치 못한 스타 선수 등장
// - 신인·2군·백업·하위라운드·유망주·베테랑 전 계층 포함
// - 나이·출전기회·실제성적·훈련성과·코칭능력 종합 평가
// - 일시적 상승세(단기 반짝) vs 장기각성(점진적 OVR/POT/세부능력치 상승) 명확 구분
// - 10개 구단 100% 동일 확률 적용 (사용자 구단 편향 0)
// - 동일 선수 반복 각성 및 과도한 능력치 인플레이션 원천 차단
// - 12경기 주기 체크포인트에서만 경량 평가 (성능 영향 최소화 · 날짜 임의 경과 금지)
// =============================================================================

const CHECKPOINT_MIN_ROUND = 20;
const CHECKPOINT_INTERVAL_ROUNDS = 10;
const STAGE_STEP_INTERVAL_ROUNDS = 20;
const MAX_MAJOR_BREAKOUTS_PER_SEASON = 3;
const MAX_HOT_STREAKS_PER_SEASON = 4;
const HARD_BREAKOUT_OVR_CEILING = 92;
const HARD_BREAKOUT_POT_CEILING = 94;

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

function ensureBreakoutTracker(career: CareerSave): LeagueBreakoutSeasonTracker {
  if (
    !career.unexpectedBreakoutTracker ||
    career.unexpectedBreakoutTracker.season !== career.season
  ) {
    career.unexpectedBreakoutTracker = {
      season: career.season,
      lastEvaluatedRound: 0,
      majorBreakoutsThisSeason: 0,
      hotStreaksThisSeason: 0,
      triggeredPlayerIds: [],
    };
  }
  return career.unexpectedBreakoutTracker;
}

/**
 * 구단 코칭스태프 육성·지도 점수 (0..15) — 10개 구단 완전 동일 공식
 */
function computeClubCoachingDevelopmentScore(
  career: CareerSave,
  teamId: TeamId,
  role: Player['role']
): number {
  const staff = career.coaches?.[teamId] ?? [];
  const mgr = staff.find((c) => c.role === '감독');
  const roleCoach = staff.find((c) => c.role === (role === '타자' ? '타격코치' : '투수코치'));
  const benchCoach = staff.find((c) => c.role === '수석코치');

  const roleDev =
    role === '타자'
      ? (roleCoach?.subRatings?.slumpCare ??
          roleCoach?.developmentRating ??
          roleCoach?.ability ??
          74)
      : (roleCoach?.subRatings?.development ??
          roleCoach?.developmentRating ??
          roleCoach?.ability ??
          74);
  const roleTech =
    role === '타자'
      ? ((roleCoach?.subRatings?.contactCoaching ?? roleCoach?.ability ?? 74) +
          (roleCoach?.subRatings?.powerCoaching ?? roleCoach?.ability ?? 74)) *
        0.5
      : ((roleCoach?.subRatings?.stuffCoaching ?? roleCoach?.ability ?? 74) +
          (roleCoach?.subRatings?.controlCoaching ?? roleCoach?.ability ?? 74)) *
        0.5;
  const mgrLead = mgr?.subRatings?.leadership ?? mgr?.ability ?? 74;
  const benchDev = benchCoach?.developmentRating ?? benchCoach?.ability ?? 74;
  const devStyleBonus = mgr?.tacticalStyle === '육성·데이터' ? 1.4 : 0;

  const avgCoach = roleDev * 0.42 + roleTech * 0.28 + mgrLead * 0.18 + benchDev * 0.12;
  return clamp((avgCoach - 55) * 0.36 + devStyleBonus, 2, 15);
}

/**
 * 선수의 각성 계층(신인·2군·백업·하위라운드·유망주·베테랑) 분류
 */
function classifyBreakoutArchetype(
  career: CareerSave,
  p: Player,
  startingIdsByTeam: Map<TeamId, Set<string>>
): BreakoutArchetype {
  const isRookie =
    p.category === '국내' &&
    (p.serviceYears <= 1 ||
      (p.draftYear !== null && p.draftYear !== undefined && p.draftYear >= career.season - 1) ||
      Boolean(p.rookieEligibility?.eligible));

  if (p.age >= 30) return '베테랑 회춘';
  if (p.rosterTier === '2군' || p.rosterTier === '육성') return '2군 발굴';
  if ((p.rookieInfo?.round ?? 0) >= 5) return '하위라운드 기적';
  if (isRookie) return '신인 돌풍';

  const starters = startingIdsByTeam.get(p.teamId);
  const isStarterCore = starters?.has(p.id) ?? false;
  if (!isStarterCore && p.rosterTier === '1군') return '백업 반란';

  if (p.age <= 25 && p.potential >= 74) return '유망주 만개';
  return '백업 반란';
}

interface CandidateEvaluation {
  player: Player;
  archetype: BreakoutArchetype;
  totalScore: number; // 0..100
  ageScore: number; // 0..20
  playingTimeScore: number; // 0..22
  performanceScore: number; // 0..28
  trainingScore: number; // 0..15
  coachingScore: number; // 0..15
  sampleText: string;
  hasStrongSustainedStats: boolean;
}

function evaluateBreakoutCandidate(
  career: CareerSave,
  p: Player,
  startingIdsByTeam: Map<TeamId, Set<string>>,
  coachingCache: Map<string, number>
): CandidateEvaluation | null {
  if (
    p.rosterTier === 'FA' ||
    p.rosterTier === '은퇴' ||
    p.rosterTier === '해외이적' ||
    p.rosterTier === '제외후보' ||
    p.rosterTier === '대기' ||
    p.injury ||
    isMilitaryServing(p.militaryStatus)
  ) {
    return null;
  }

  // 이미 리그 초특급(OVR 83+)이거나 비정상 저기량(48 미만) 제외
  if (p.ability < 48 || p.ability >= 83) return null;

  // 반복 각성 원천 차단: 커리어 1회 장기각성 완료 선수는 재각성 불가, 진행 중인 선수도 제외
  const prev = p.unexpectedBreakout;
  if (prev) {
    if (!prev.completed) return null;
    if (prev.lifetimeMajorBreakouts >= 1) return null;
    if ((prev.lastHotStreakSeason ?? 0) >= career.season - 1) return null;
  }

  // 1) 출전 기회 + 실제 성적 (1군 및 2군, 투타겸업 양면 모두 지원)
  interface BreakoutPerfEval {
    playingTimeScore: number;
    performanceScore: number;
    sampleText: string;
    hasStrongSustainedStats: boolean;
  }
  const evals: BreakoutPerfEval[] = [];

  if (p.role === '타자' || p.isTwoWay) {
    const b = getPlayerSeasonBatterStats(p);
    const pa = b?.PA ?? 0;
    const fs = p.futuresStats;
    const futG = fs?.G ?? 0;
    const futAb = fs?.AB ?? 0;

    if (b && pa >= 24) {
      const ops = calcOPS(b) ?? 0.7;
      evals.push({
        playingTimeScore: clamp((pa / 160) * 20 + 2, 4, 22),
        performanceScore: clamp((ops - 0.64) * 82 + Math.max(0, p.form) * 1.1, 0, 28),
        sampleText: `1군 ${pa}타석 OPS ${ops.toFixed(3)}`,
        hasStrongSustainedStats: pa >= 65 && ops >= 0.81,
      });
    } else if ((p.rosterTier === '2군' || p.rosterTier === '육성') && fs && (futG >= 8 || futAb >= 24)) {
      const fBb = fs.BB ?? Math.round(futAb * 0.09);
      const fPa = Math.max(1, fs.PA ?? futAb + fBb);
      const fObp = (fs.H + fBb) / fPa;
      const fTb = fs.H + (fs.B2 ?? 0) + (fs.B3 ?? 0) * 2 + fs.HR * 3;
      const fSlg = futAb > 0 ? fTb / futAb : 0.36;
      const fOps = clamp(fObp + fSlg, 0.35, 1.35);
      evals.push({
        playingTimeScore: clamp((futG / 28) * 18 + 3, 4, 20),
        performanceScore: clamp((fOps - 0.7) * 76 + Math.max(0, p.form) * 0.9, 0, 26),
        sampleText: `2군 ${futG}경기 OPS ${fOps.toFixed(3)}`,
        hasStrongSustainedStats: futG >= 18 && fOps >= 0.86,
      });
    }
  }
  if (p.role === '투수' || p.isTwoWay) {
    const ps = getPlayerSeasonPitcherStats(p);
    const outs = ps?.outs ?? 0;
    const fs = p.futuresStats;
    const futG = fs?.G ?? 0;
    const futOuts = fs?.outs ?? 0;

    if (ps && outs >= 21) {
      const era = calcERA(ps.ER, outs) ?? 4.3;
      const whip = calcWHIP(ps.H, ps.BB, outs) ?? 1.38;
      evals.push({
        playingTimeScore: clamp((outs / 150) * 20 + 2, 4, 22),
        performanceScore: clamp(
          (4.8 - era) * 7.8 + (1.42 - whip) * 14 + Math.max(0, p.form) * 1.0,
          0,
          28
        ),
        sampleText: `1군 ${formatIP(outs)}이닝 ERA ${era.toFixed(2)}`,
        hasStrongSustainedStats: outs >= 60 && era <= 3.35 && whip <= 1.24,
      });
    } else if ((p.rosterTier === '2군' || p.rosterTier === '육성') && fs && (futG >= 6 || futOuts >= 21)) {
      const fEra = calcERA(fs.ER, futOuts) ?? 4.2;
      evals.push({
        playingTimeScore: clamp((futOuts / 90) * 18 + 3, 4, 20),
        performanceScore: clamp((4.8 - fEra) * 7.5 + Math.max(0, p.form) * 0.8, 0, 26),
        sampleText: `2군 ${formatIP(futOuts)}이닝 ERA ${fEra.toFixed(2)}`,
        hasStrongSustainedStats: futOuts >= 54 && fEra <= 3.1,
      });
    }
  }

  if (evals.length === 0) return null;
  evals.sort((a, b) => (b.performanceScore + b.playingTimeScore * 0.5) - (a.performanceScore + a.playingTimeScore * 0.5));
  const bestEval = evals[0];
  const playingTimeScore = bestEval.playingTimeScore;
  const performanceScore = bestEval.performanceScore;
  const sampleText = bestEval.sampleText;
  const hasStrongSustainedStats = evals.some((e) => e.hasStrongSustainedStats);

  // 실제 성적이 일정 기준 미만이면 각성 후보 제외
  if (performanceScore < 11) return null;

  // 2) 나이 점수 (0..20) — 젊은 선수 우위이나 26~29 대기만성·30+ 베테랑 회춘도 충분한 기회 보장
  let ageScore: number;
  if (p.age <= 22) ageScore = 18.5;
  else if (p.age <= 25) ageScore = 17.5;
  else if (p.age <= 29) ageScore = 14.5;
  else if (p.age <= 33) ageScore = 11.5;
  else ageScore = 8.5;
  if (p.growthCurveProfile === '대기만성' && p.age >= 24 && p.age <= 31) ageScore += 1.5;
  ageScore = clamp(ageScore, 6, 20);

  // 3) 훈련 성과 점수 (0..15)
  const focusMatched = isTrainingFocusMatched(p);
  const pers = p.ootpRatings?.personality;
  const workEthic = pers?.workEthic ?? 62;
  const prof = pers?.professionalism ?? 62;
  const seasonGrowthBonus = clamp((p.seasonRatingDelta ?? 0) * 1.1, 0, 3.5);
  const trainingScore = clamp(
    (focusMatched ? 4.5 : 2.0) +
      ((workEthic - 45) / 55) * 5.2 +
      ((prof - 45) / 55) * 2.8 +
      seasonGrowthBonus,
    2,
    15
  );

  // 4) 코칭 능력 점수 (0..15) — 캐시 활용, 10개 구단 동일 계산
  const coachKey = `${p.teamId}:${p.role}`;
  let coachingScore = coachingCache.get(coachKey);
  if (coachingScore === undefined) {
    coachingScore = computeClubCoachingDevelopmentScore(career, p.teamId, p.role);
    coachingCache.set(coachKey, coachingScore);
  }

  const totalScore = ageScore + playingTimeScore + performanceScore + trainingScore + coachingScore;
  if (totalScore < 54) return null;

  const archetype = classifyBreakoutArchetype(career, p, startingIdsByTeam);

  return {
    player: p,
    archetype,
    totalScore,
    ageScore,
    playingTimeScore,
    performanceScore,
    trainingScore,
    coachingScore,
    sampleText,
    hasStrongSustainedStats,
  };
}

function computeTargetBreakoutGains(
  p: Player,
  archetype: BreakoutArchetype,
  rng: SeededRng
): { targetOvrGain: number; targetPotGain: number } {
  // 나이와 현재 OVR 구간에 따라 과도한 능력치 폭등 방지
  let maxOvrGain: number;
  let minOvrGain: number;
  let maxPotGain: number;
  let minPotGain: number;

  if (p.age >= 32 || archetype === '베테랑 회춘') {
    minOvrGain = 2;
    maxOvrGain = p.age >= 35 ? 3 : 4;
    minPotGain = 1;
    maxPotGain = p.age >= 35 ? 2 : 3;
  } else if (p.ability < 64) {
    minOvrGain = 5;
    maxOvrGain = 8;
    minPotGain = 5;
    maxPotGain = 10;
  } else if (p.ability < 74) {
    minOvrGain = 4;
    maxOvrGain = 7;
    minPotGain = 4;
    maxPotGain = 8;
  } else {
    minOvrGain = 3;
    maxOvrGain = 5;
    minPotGain = 2;
    maxPotGain = 5;
  }

  const rawOvrGain = Math.round(minOvrGain + rng.next() * (maxOvrGain - minOvrGain));
  const rawPotGain = Math.round(minPotGain + rng.next() * (maxPotGain - minPotGain));

  const targetOvrGain = Math.max(
    1,
    Math.min(rawOvrGain, Math.max(0, HARD_BREAKOUT_OVR_CEILING - p.ability))
  );
  const targetPotGain = Math.max(
    0,
    Math.min(rawPotGain, Math.max(0, HARD_BREAKOUT_POT_CEILING - p.potential))
  );
  return { targetOvrGain, targetPotGain };
}

function applyBreakoutStageStep(
  career: CareerSave,
  p: Player,
  st: PlayerBreakoutState,
  round: number,
  date: string,
  rng: SeededRng,
  logs: GrowthLog[]
): void {
  const remainingStages = Math.max(1, st.maxStages - st.stage + 1);
  const remOvr = Math.max(0, st.targetOvrGain - st.appliedOvrGain);
  const remPot = Math.max(0, st.targetPotGain - st.appliedPotGain);

  const stepOvr =
    remainingStages === 1 ? remOvr : Math.max(remOvr > 0 ? 1 : 0, Math.round(remOvr / remainingStages));
  const stepPot =
    remainingStages === 1 ? remPot : Math.max(remPot > 0 ? 1 : 0, Math.round(remPot / remainingStages));

  const prevOvr = p.ability;
  const prevPot = p.potential;

  // 안전 상한 재검증 (이미 잠재력이 95~99인 초특급 유망주는 장기각성 시 기존 잠재력이 절대 하향되지 않도록 보장)
  const effectivePotCeiling = Math.max(HARD_BREAKOUT_POT_CEILING, prevPot);
  const safePotDelta = Math.min(stepPot, Math.max(0, HARD_BREAKOUT_POT_CEILING - prevPot));
  const nextPotCap = Math.min(effectivePotCeiling, Math.max(prevPot + safePotDelta, prevOvr));
  const safeOvrDelta = Math.min(
    stepOvr,
    Math.max(0, Math.min(HARD_BREAKOUT_OVR_CEILING, nextPotCap) - prevOvr)
  );

  if (safeOvrDelta > 0 || safePotDelta > 0) {
    ensurePlayerOotpRatingsInPlace(p);
    evolvePlayerOotpSubRatingsInPlace({
      player: p,
      season: career.season,
      date,
      ovrDelta: safeOvrDelta,
      potDelta: safePotDelta,
      reason: `[${st.archetype} · 장기각성 ${st.stage}/${st.maxStages}단계] ${st.summary}`,
      rng,
    });
    // 전역 불변식(OVR <= POT <= effectivePotCeiling, 기존 POT 하향 방지) 및 v18Ratings 동기화 보장
    p.potential = clamp(Math.max(p.potential, prevPot + safePotDelta), prevOvr, effectivePotCeiling);
    p.ability = clamp(Math.max(p.ability, prevOvr + safeOvrDelta), 35, Math.min(HARD_BREAKOUT_OVR_CEILING, p.potential));
    if (p.v18Ratings) {
      p.v18Ratings.overall = p.ability;
      p.v18Ratings.potential = p.potential;
    }
    p.potentialTrend = '급상승';
    st.appliedOvrGain += Math.max(0, p.ability - prevOvr);
    st.appliedPotGain += Math.max(0, p.potential - prevPot);

    logs.push({
      id: `gr-breakout-r${round}-s${st.stage}-${p.id}`,
      date,
      round,
      teamId: p.teamId,
      playerId: p.id,
      playerName: p.name,
      age: p.age,
      sampleText: `${st.archetype} (${st.stage}/${st.maxStages}단계)`,
      prevAbility: prevOvr,
      form: p.form,
      delta: p.ability - prevOvr,
      nextAbility: p.ability,
      trainingFocus: p.trainingFocus,
      coachContribution: 0,
      facilityContribution: 0,
      playingTimeNote: '예상 밖 장기 각성 진행',
      reason: `장기 기량 각성 ${st.stage}/${st.maxStages}단계 (OVR ${prevOvr}→${p.ability} · POT ${prevPot}→${p.potential}) · ${st.summary}`,
    });
  }

  // 활약 연동 지표 점진 상승 (팬 인기도 · 선수 가치 · 연봉 요구액 · 언론 관심도)
  const stageRatio = st.stage / st.maxStages;
  const totalImpactScale = clamp((st.appliedOvrGain + st.appliedPotGain * 0.5) / 9, 0.45, 1.35);
  st.popularityBonus = Math.round(clamp(6 + 14 * stageRatio * totalImpactScale, 5, 22));
  st.tradeValueBonus = Math.round(clamp(30 + 75 * stageRatio * totalImpactScale, 25, 115));
  st.salaryDemandBoostPct = Number(
    clamp(0.08 + 0.2 * stageRatio * totalImpactScale, 0.06, 0.3).toFixed(3)
  );
  st.mediaAttention = Math.round(clamp(58 + 38 * stageRatio * totalImpactScale, 55, 98));
  st.lastStepRound = round;

  // 구단 팬 여론·인기도 소폭 상승 (전 구단 동일 적용)
  const teamState = career.teams?.[p.teamId];
  if (teamState) {
    teamState.fanSentiment = clamp((teamState.fanSentiment ?? 65) + 1, 15, 100);
    teamState.popularity = clamp((teamState.popularity ?? 68) + (st.stage === st.maxStages ? 2 : 1), 20, 100);
  }
}

/**
 * 진행 중인 각성/일시적 상승세 선수들의 다음 단계 진행 (점진적 성장 & 단기 상승세 회귀/전환)
 */
function advanceActiveBreakoutsInPlace(
  career: CareerSave,
  tracker: LeagueBreakoutSeasonTracker,
  rng: SeededRng,
  round: number,
  date: string,
  logs: GrowthLog[]
): void {
  for (const p of Object.values(career.players)) {
    const st = p.unexpectedBreakout;
    if (!st || st.completed) continue;
    if (
      p.rosterTier === '은퇴' ||
      p.rosterTier === '해외이적' ||
      p.rosterTier === 'FA' ||
      p.rosterTier === '제외후보'
    ) {
      st.completed = true;
      continue;
    }
    if (isMilitaryServing(p.militaryStatus)) continue;
    if (round - st.lastStepRound < STAGE_STEP_INTERVAL_ROUNDS) continue;

    if (st.track === '장기각성') {
      st.stage = Math.min(st.maxStages, st.stage + 1);
      applyBreakoutStageStep(career, p, st, round, date, rng, logs);
      if (st.stage >= st.maxStages) {
        st.completed = true;
        st.lifetimeMajorBreakouts = Math.max(1, st.lifetimeMajorBreakouts);
        const clubName = KBO_TEAMS[p.teamId]?.shortName ?? p.teamId;
        pushNews(career, {
          date,
          category: p.teamId === career.playerTeamId ? '구단사건' : '타구단소식',
          teamId: p.teamId,
          headline: `[리그 화제] ${clubName} ${p.name}, '${st.archetype}' 대각성 완성 — 리그 새 스타 탄생`,
          body: `${clubName}의 ${p.name}(${p.position}·만 ${p.age}세)이 시즌 중 점진적 성장 끝에 OVR ${p.ability}(+${st.appliedOvrGain}) · POT ${p.potential}(+${st.appliedPotGain})까지 도약했습니다. 팬 인기도·트레이드 가치·언론 관심도(${st.mediaAttention})가 급상승하며 차기 연봉 협상 핵심 인물로 떠올랐습니다. (${st.summary})`,
          fanSentimentImpact: 3,
          attendanceImpactPct: 1.5,
        });
      }
    } else {
      // 임시상승세: 실제 성적이 압도적으로 지속되고 시즌/커리어 상한 여유 시 진성 장기각성으로 전환 가능, 아니면 자연 회귀
      let stillHot = false;
      if (p.role === '타자' || p.isTwoWay) {
        const b = getPlayerSeasonBatterStats(p);
        if (b) {
          const ops = calcOPS(b) ?? 0.7;
          if ((b.PA ?? 0) >= 75 && ops >= 0.86) stillHot = true;
        }
      }
      if (!stillHot && (p.role === '투수' || p.isTwoWay)) {
        const ps = getPlayerSeasonPitcherStats(p);
        if (ps) {
          const era = calcERA(ps.ER, ps.outs) ?? 4.5;
          if ((ps.outs ?? 0) >= 66 && era <= 2.95) stillHot = true;
        }
      }

      if (
        stillHot &&
        st.lifetimeMajorBreakouts === 0 &&
        tracker.majorBreakoutsThisSeason < MAX_MAJOR_BREAKOUTS_PER_SEASON &&
        p.ability < 83 &&
        rng.next() < 0.24
      ) {
        // 반짝 활약 -> 진성 장기 각성 전환!
        const { targetOvrGain, targetPotGain } = computeTargetBreakoutGains(p, st.archetype, rng);
        st.track = '장기각성';
        st.stage = 1;
        st.maxStages = 3;
        st.targetOvrGain = targetOvrGain;
        st.targetPotGain = targetPotGain;
        st.appliedOvrGain = 0;
        st.appliedPotGain = 0;
        st.lifetimeMajorBreakouts = 1;
        tracker.majorBreakoutsThisSeason += 1;

        applyBreakoutStageStep(career, p, st, round, date, rng, logs);
        const clubName = KBO_TEAMS[p.teamId]?.shortName ?? p.teamId;
        pushNews(career, {
          date,
          category: p.teamId === career.playerTeamId ? '구단사건' : '타구단소식',
          teamId: p.teamId,
          headline: `[반짝이 아니었다] ${clubName} ${p.name}, 일시적 상승세 넘어 진성 각성 궤도 진입`,
          body: `단기 상승세로 평가받던 ${clubName} ${p.name}(${p.position})이 꾸준한 실전 성적과 훈련 성과를 증명하며 영구적인 기량 성장 단계에 돌입했습니다. 세부능력치와 잠재력이 함께 상향되고 있습니다.`,
          fanSentimentImpact: 2,
          attendanceImpactPct: 1.0,
        });
      } else if (st.stage < st.maxStages) {
        // 임시상승세 2단계 유지 후 다음 주기에 회귀
        st.stage += 1;
        st.lastStepRound = round;
        st.mediaAttention = Math.max(35, st.mediaAttention - 10);
      } else {
        // 임시상승세 종료 (일시적 기세 진정 · 영구 능력치 인플레이션 없음)
        st.completed = true;
        st.lastStepRound = round;
        st.popularityBonus = Math.min(2, st.popularityBonus);
        st.tradeValueBonus = 0;
        st.salaryDemandBoostPct = 0;
        st.mediaAttention = 20;
        if (p.form > 1) p.form = Math.max(0, p.form - 2);
      }
    }
  }
}

/**
 * 정규시즌 경기 진행 시 12경기 주기 체크포인트에서 호출되는 리그 전체 예상치 못한 스타 각성 엔진.
 * - 날짜를 임의로 경과시키지 않으며, 사용자가 경기를 진행할 때만 실행됩니다.
 * - 10개 구단 전체에 완전히 동일한 확률과 평가식을 적용합니다.
 */
export function evaluateUnexpectedStarCheckpointsInPlace(
  career: CareerSave,
  rng: SeededRng,
  round: number,
  date: string
): GrowthLog[] {
  const logs: GrowthLog[] = [];
  if (round < CHECKPOINT_MIN_ROUND || round % CHECKPOINT_INTERVAL_ROUNDS !== 0) {
    return logs;
  }

  const tracker = ensureBreakoutTracker(career);
  if (tracker.lastEvaluatedRound >= round) {
    return logs;
  }
  tracker.lastEvaluatedRound = round;

  // 1) 이미 진행 중인 각성/상승세 선수의 점진 단계 진행 (OVR/POT/세부능력치 단계적 반영 또는 단기 상승세 회귀)
  advanceActiveBreakoutsInPlace(career, tracker, rng, round, date, logs);

  // 2) 시즌 리그 전체 상한 도달 시 추가 신규 후보 스캔 생략 (성능 최적화 + 인플레이션 차단)
  const canTriggerMajor = tracker.majorBreakoutsThisSeason < MAX_MAJOR_BREAKOUTS_PER_SEASON;
  const canTriggerHot = tracker.hotStreaksThisSeason < MAX_HOT_STREAKS_PER_SEASON;
  if (!canTriggerMajor && !canTriggerHot) {
    return logs;
  }

  // 낮은 확률의 리그 전체 이벤트 판정 (10경기 체크포인트당 ~22% -> 144경기 시즌당 기대치: 장기각성 ~1.5~2.5명, 임시상승세 ~1.5~2.5명)
  const roll = rng.next();
  if (roll > 0.22) {
    return logs;
  }

  // 3) 전 구단(10/11구단) 동일 기준으로 후보 수집 (O(N) 1회 패스)
  const startingIdsByTeam = new Map<TeamId, Set<string>>();
  for (const tid of getActiveTeamIds(career)) {
    const t = career.teams?.[tid];
    const set = new Set<string>();
    if (t) {
      for (const id of t.lineupOrder) set.add(id);
      for (const id of t.rotationOrder.slice(0, 3)) set.add(id);
    }
    startingIdsByTeam.set(tid, set);
  }

  const coachingCache = new Map<string, number>();
  const candidates: CandidateEvaluation[] = [];
  for (const p of Object.values(career.players)) {
    const ev = evaluateBreakoutCandidate(career, p, startingIdsByTeam, coachingCache);
    if (ev) candidates.push(ev);
  }

  if (candidates.length === 0) {
    return logs;
  }

  // 상위 후보군(최대 28명)에서 점수 기반 가중 랜덤 추첨 — 구단 차별 0%, 전 계층(신인·2군·백업·하위라운드·유망주·베테랑) 참여
  candidates.sort((a, b) => b.totalScore - a.totalScore);
  const pool = candidates.slice(0, Math.min(28, candidates.length));
  const weights = pool.map((c) => Math.pow(Math.max(1, c.totalScore - 46), 1.45));
  const totalWeight = weights.reduce((s, w) => s + w, 0);
  if (totalWeight <= 0) return logs;

  let pick = rng.next() * totalWeight;
  let chosen = pool[0];
  for (let i = 0; i < pool.length; i++) {
    pick -= weights[i];
    if (pick <= 0) {
      chosen = pool[i];
      break;
    }
  }

  const p = chosen.player;

  // 4) 단순 일시적 상승세 vs 장기적 기량 각성 구분 판정
  //    실제 지속 성적·훈련 성과·코칭·종합 점수가 높을수록 장기각성 비중 상승
  const majorLikelihood = clamp(
    0.26 +
      (chosen.totalScore - 62) * 0.018 +
      (chosen.hasStrongSustainedStats ? 0.16 : -0.1) +
      (chosen.trainingScore >= 10 ? 0.08 : 0) +
      (chosen.coachingScore >= 10 ? 0.06 : 0),
    0.15,
    0.72
  );

  let track: BreakoutTrack;
  if (canTriggerMajor && canTriggerHot) {
    track = rng.next() < majorLikelihood ? '장기각성' : '임시상승세';
  } else if (canTriggerMajor) {
    track = '장기각성';
  } else {
    track = '임시상승세';
  }

  const summary = `${chosen.sampleText} · 나이 ${p.age}세 · 훈련 ${Math.round(chosen.trainingScore)}/15 · 코칭 ${Math.round(chosen.coachingScore)}/15`;
  const clubName = KBO_TEAMS[p.teamId]?.shortName ?? p.teamId;

  if (track === '장기각성') {
    const { targetOvrGain, targetPotGain } = computeTargetBreakoutGains(p, chosen.archetype, rng);
    const state: PlayerBreakoutState = {
      track: '장기각성',
      archetype: chosen.archetype,
      season: career.season,
      startedAtRound: round,
      startedDate: date,
      stage: 1,
      maxStages: 3,
      targetOvrGain,
      targetPotGain,
      appliedOvrGain: 0,
      appliedPotGain: 0,
      lastStepRound: round,
      completed: false,
      popularityBonus: 8,
      tradeValueBonus: 38,
      salaryDemandBoostPct: 0.1,
      mediaAttention: 68,
      summary,
      lifetimeMajorBreakouts: (p.unexpectedBreakout?.lifetimeMajorBreakouts ?? 0) + 1,
      lastHotStreakSeason: p.unexpectedBreakout?.lastHotStreakSeason,
    };
    p.unexpectedBreakout = state;
    p.form = clamp((p.form ?? 0) + 2, -5, 5);
    tracker.majorBreakoutsThisSeason += 1;
    tracker.triggeredPlayerIds.push(p.id);

    // 1단계 점진 상승 즉시 적용 (잔여 2·3단계는 15경기 주기로 천천히 상승)
    applyBreakoutStageStep(career, p, state, round, date, rng, logs);

    pushNews(career, {
      date,
      category: p.teamId === career.playerTeamId ? '구단사건' : '타구단소식',
      teamId: p.teamId,
      headline: `[예상 밖 스타 등장] ${clubName} ${p.name}, '${chosen.archetype}' 장기 각성 신호탄`,
      body: `${clubName}의 ${p.name}(${p.position}·만 ${p.age}세·${p.rosterTier})이 ${chosen.sampleText}의 돋보이는 활약과 훈련·코칭 시너지를 앞세워 장기 기량 성장 국면에 들어섰습니다. 시즌 진행에 따라 세부능력치와 OVR·POT가 단계적으로 상승할 전망입니다.`,
      fanSentimentImpact: 2,
      attendanceImpactPct: 1.0,
    });
  } else {
    // 일시적 상승세 (영구 능력치 상승 없이 단기 컨디션·관심도만 상승 후 회귀/검증)
    const state: PlayerBreakoutState = {
      track: '임시상승세',
      archetype: chosen.archetype,
      season: career.season,
      startedAtRound: round,
      startedDate: date,
      stage: 1,
      maxStages: 2,
      targetOvrGain: 0,
      targetPotGain: 0,
      appliedOvrGain: 0,
      appliedPotGain: 0,
      lastStepRound: round,
      completed: false,
      popularityBonus: 6,
      tradeValueBonus: 14,
      salaryDemandBoostPct: 0.04,
      mediaAttention: 56,
      summary,
      lifetimeMajorBreakouts: p.unexpectedBreakout?.lifetimeMajorBreakouts ?? 0,
      lastHotStreakSeason: career.season,
    };
    p.unexpectedBreakout = state;
    p.form = clamp((p.form ?? 0) + 3, -5, 5);
    tracker.hotStreaksThisSeason += 1;
    tracker.triggeredPlayerIds.push(p.id);

    pushNews(career, {
      date,
      category: p.teamId === career.playerTeamId ? '구단사건' : '타구단소식',
      teamId: p.teamId,
      headline: `[화제의 상승세] ${clubName} ${p.name}, 매서운 단기 기세 — 반짝 활약인가 진짜 각성인가`,
      body: `${clubName} ${p.name}(${p.position}·만 ${p.age}세)이 최근 ${chosen.sampleText}의 깜짝 활약으로 언론과 팬들의 시선을 끌고 있습니다. 현장에선 일시적 상승세인지 장기 기량 도약으로 이어질지 주시하고 있습니다.`,
      fanSentimentImpact: 1,
      attendanceImpactPct: 0.5,
    });
  }

  return logs;
}

/**
 * 새 시즌 전환 시 각성 추적기 초기화 및 미완료 각성/이전 시즌 버즈 자연 정산
 */
export function rolloverUnexpectedBreakoutsForNewSeasonInPlace(
  career: CareerSave,
  nextSeason: number,
  rng: SeededRng
): void {
  career.unexpectedBreakoutTracker = {
    season: nextSeason,
    lastEvaluatedRound: 0,
    majorBreakoutsThisSeason: 0,
    hotStreaksThisSeason: 0,
    triggeredPlayerIds: [],
  };

  const logs: GrowthLog[] = [];
  for (const p of Object.values(career.players)) {
    const st = p.unexpectedBreakout;
    if (!st) continue;

    if (!st.completed) {
      const isInactive =
        p.rosterTier === '은퇴' ||
        p.rosterTier === '해외이적' ||
        p.rosterTier === 'FA' ||
        p.rosterTier === '제외후보' ||
        isMilitaryServing(p.militaryStatus);
      if (st.track === '장기각성' && !isInactive) {
        // 시즌 막판 각성 시작 선수는 오프시즌 전환 시 남은 단계 1회 마무리 정산
        st.stage = st.maxStages;
        applyBreakoutStageStep(career, p, st, 144, `${nextSeason}-01-01`, rng, logs);
        st.completed = true;
        st.lifetimeMajorBreakouts = Math.max(1, st.lifetimeMajorBreakouts);
      } else {
        st.completed = true;
        st.popularityBonus = 0;
        st.tradeValueBonus = 0;
        st.salaryDemandBoostPct = 0;
        st.mediaAttention = 15;
      }
    } else if (st.track === '장기각성') {
      // 장기각성 완료 후 시즌이 지날수록 인기도/언론 버즈는 완만히 안착(자연 감쇠)
      st.popularityBonus = Math.max(3, Math.round(st.popularityBonus * 0.72));
      st.tradeValueBonus = Math.max(0, Math.round(st.tradeValueBonus * 0.6));
      st.salaryDemandBoostPct = Number(Math.max(0, st.salaryDemandBoostPct * 0.65).toFixed(3));
      st.mediaAttention = Math.max(25, Math.round(st.mediaAttention * 0.72));
    } else {
      st.popularityBonus = 0;
      st.tradeValueBonus = 0;
      st.salaryDemandBoostPct = 0;
      st.mediaAttention = 0;
    }
  }
  if (logs.length > 0) {
    career.growthLogs.push(...logs);
    if (career.growthLogs.length > 300) {
      career.growthLogs = career.growthLogs.slice(-300);
    }
  }
}

// =============================================================================
// LIGHTWEIGHT O(1) READ HELPERS FOR POPULARITY / VALUE / SALARY / UI
// =============================================================================

export function getBreakoutPopularityBonus(p: Player): number {
  const st = p.unexpectedBreakout;
  if (!st) return 0;
  return clamp(st.popularityBonus ?? 0, 0, 22);
}

export function getBreakoutTradeValueBonus(p: Player): number {
  const st = p.unexpectedBreakout;
  if (!st) return 0;
  if (st.track === '임시상승세' && st.completed) return 0;
  return clamp(st.tradeValueBonus ?? 0, 0, 120);
}

export function getBreakoutSalaryDemandBoostPct(p: Player): number {
  const st = p.unexpectedBreakout;
  if (!st) return 0;
  if (st.track === '임시상승세' && st.completed) return 0;
  return clamp(st.salaryDemandBoostPct ?? 0, 0, 0.32);
}

export function getBreakoutStatusBadge(p: Player): {
  label: string;
  sublabel: string;
  tone: 'amber' | 'sky';
  mediaAttention: number;
} | null {
  const st = p.unexpectedBreakout;
  if (!st) return null;
  if (st.track === '임시상승세' && st.completed) return null;

  if (st.track === '장기각성') {
    return {
      label: st.completed
        ? `${st.archetype} 각성 스타`
        : `${st.archetype} 각성 중 (${st.stage}/${st.maxStages})`,
      sublabel: `OVR +${st.appliedOvrGain} · POT +${st.appliedPotGain} · 언론 관심 ${st.mediaAttention}`,
      tone: 'amber',
      mediaAttention: st.mediaAttention,
    };
  }
  return {
    label: `일시적 상승세 (${st.archetype})`,
    sublabel: `단기 기세 검증 중 · 언론 관심 ${st.mediaAttention}`,
    tone: 'sky',
    mediaAttention: st.mediaAttention,
  };
}
