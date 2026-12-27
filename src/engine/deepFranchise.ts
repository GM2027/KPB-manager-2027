import { getRequiredFaSeasons } from '../data/faServiceTime';
import { advanceCampDevelopmentInPlace } from './playerDevelopmentEngine';
import { legacyFnv } from '../data/legacyNameSeeds';
import { cloneCareerState } from './cloneCareerState';
import { getKboFirstTeamLimits, restoreHealedPlayerGameDayActiveInPlace } from './expansionRules';
import { syncManagerTenuresInPlace } from './managerTenureEngine';
import { markInjuryDemotedPlayerForRecallInPlace } from './injuryRecallEngine';
import {
  archiveCompletedInjuryInPlace,
  getRehabStageFromProgress,
  hydrateInjuryRehabStateInPlace,
  inferInjuryBodyPart,
} from './injuryRehabEngine';
import { buildEnhancedGmJobOffers, recordGmClubTransferInPlace } from './gmCareerEngine';
import { queueMediaInterviewInPlace } from './mediaInterviewEngine';
import { isMilitaryServing } from './militaryEngine';
import { adjustAiClubFinancesInPlace, transferPlayerClubFinancesInPlace } from './clubFinancesEngine';
import { reconcileSecondaryDraftOnTeamChangeInPlace } from './secondaryDraftEngine';
import { buildCoachSubRatings, COACH_ROLES, collectOccupiedRealCoachSeedNames, REAL_FA_COACH_SEEDS, toCoach } from '../data/coachesData';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import {
  lookupRealKboPitcherProfile,
  REAL_KBO_BATTER_PROFILES,
  REAL_KBO_PITCHER_PROFILES,
} from '../data/kboRealMetrics';
import {
  getLiveCareerStats,
  lookupRealKboBatterHandedness,
  lookupRealKboPitcherHandedness,
  lookupRealKboPlayerTrait,
  REAL_KBO_RETIRED_NUMBERS,
} from '../data/playerMetadata';
import { findRealPlayerClubProfile } from '../data/realKboHistories';
import {
  appendPlayerTeamHistoryInPlace,
  doesTeamOwnSpecificDraftPick,
  doesTeamOwnUpcomingDraftPick,
  getAwardSalaryDemandMultiplier,
  getDefendingChampionTeamId,
  syncActingCaptainInPlace,
  TRADEABLE_DRAFT_PICK_MAX_ROUND,
} from './leagueLifeEngine';
import {
  buildTeamFaProtectionPool,
  evaluateAiCompensationDecision,
  getFaRequalificationRemainingSeasons,
  resolveFaProtectionAndCompensationSelection,
  resolveKboFaGradeForPlayer,
} from './faCompensationEngine';
import { reconcileTeamLineupPositionsInPlace } from './lineupValidationEngine';
import { getScoutedRatingDisplay } from './scoutingFogEngine';
import {
  evaluateRetiredNumberReview,
  RETIRED_NUMBER_MIN_CAREER_WAR,
  RETIRED_NUMBER_MIN_CLUB_TENURE,
} from './franchiseStarEngine';
import { getBreakoutTradeValueBonus } from './unexpectedStarEngine';
import {
  AgentPersona,
  BatterStats,
  BattingProfile,
  CareerSave,
  ClubEventRecord,
  Coach,
  ExhibitionGameRecord,
  FacilityConditionState,
  GameDifficulty,
  GameWeather,
  GmJobOffer,
  HiddenTrait,
  LeagueEnvironmentState,
  OffseasonStep12,
  OveruseMetrics,
  OverseasReturnCandidate,
  PitchGrade,
  PitchRepertoire,
  PitchTypeName,
  PitcherStats,
  Player,
  PlayerAgent,
  Position,
  RetirementCeremonyRecord,
  SalaryCapSummary,
  SpringCampFocusProgram,
  SpringCampState,
  StaffPoachingOffer,
  TeamId,
  TeamLeadershipState,
  TradeDraftPickAsset,
} from '../types/kbo';
import {
  ensureClubLegendsHallOfFameInPlace,
  evaluateFranchiseStar,
  inductPlayerToClubLegendsHofInPlace,
} from './franchiseStarEngine';
import {
  getPlayerDissatisfaction,
  getReSignResistanceAssessment,
  resetPlayerDissatisfactionOnTransferInPlace,
  syncPlayerMoraleFromDissatisfaction,
} from './dissatisfactionEngine';
import { SeededRng } from './rng';
import {
  buildCampMatchBoxReport,
  buildDetailedSpringCampReport,
} from './stoveLeagueSpringCampEngine';
import {
  autoSettleUnpaidObligationsInPlace,
  computeSalaryCapSummary as computeOfficialSalaryCapSummary,
  ensureCompetitiveBalanceState,
  executeAtomicCareerMutation,
  getAnnualKboCapBillion as getOfficialAnnualKboCapBillion,
  getCurrentCareerDate,
  getPlayerClubTenureSeasons,
} from './salaryCapEngine';
import {
  assertNotBlockedByArticle107,
  completeOverseasReturnToKboInPlace,
  evaluateOverseasReturnEligibility,
} from './amateurOverseasEngine';
import {
  prunePlayerFromPendingFaCompensationPicksInPlace,
  resetPlayerSeasonStatsInPlace,
} from './departedPlayerCleanup';
import {
  resolveLastRealOverseasClubAndLeague,
  syncOverseasClubsIntoCareerHistoryInPlace,
} from './overseasProgressionEngine';
import { recordLeagueAcquisitionInPlace } from './leagueAcquisitionsEngine';
import {
  ensurePlayerOotpRatingsInPlace,
  evolvePlayerOotpSubRatingsInPlace,
} from './ootpRatingsEngine';
import { allocatePermanentPlayerId } from './playerRegistry';
import { getPositionProficiency } from './positionEngine';
import { syncSeasonRookieEligibilityInPlace } from './kboAwardsEngine';
import { calcAVG, calcERA, calcOPS, computeStandings, emptyBatterStats, emptyPitcherStats, formatIP } from './stats';

export {
  computeOfficialSalaryCapSummary as computeSalaryCapSummary,
  ensureCompetitiveBalanceState,
  getOfficialAnnualKboCapBillion as getAnnualKboCapBillion,
};

// =============================================================================
// 1. DIFFICULTY CONFIGURATION (#6 - 기본 추천: '어려움', 경기 결과 조작 금지)
// =============================================================================
export const SELECTABLE_DIFFICULTIES: GameDifficulty[] = ['어려움', '극한', '레전드'];

export const DIFFICULTY_CONFIG: Record<
  GameDifficulty,
  {
    label: string;
    shortLabel: string;
    recommended: boolean;
    description: string;
    rivalAggressiveness: number; // 0.85..1.55 (FA/외국인/트레이드 적극성)
    agentSelectivity: number; // 0.90..1.38 (계약 거절·선호도 엄격도)
    tradeFairnessTolerance: number; // 허용 가치 격차 (낮을수록 엄격)
    revenueTightness: number; // 재정 여유 계수
    ownerExpectationStrictness: number;
    /** 시즌당 해외 스카우트 마켓 새로고침 최대 횟수 */
    maxForeignMarketRefreshesPerSeason: number;
    /** 고난이도 트레이드 핵심 전력 매수 추가 할증 */
    tradeCorePremium: number;
  }
> = {
  // 레거시 세이브 호환용 ('보통' 세이브는 통합된 '스탠다드' 밸런스로 동작)
  보통: {
    label: '스탠다드 (추천)',
    shortLabel: '스탠다드',
    recommended: false,
    description:
      '기존 보통·어려움을 통합한 표준 KBO 단장 난이도. 적당한 FA 경쟁과 유연한 트레이드, 시즌 6회 외인 마켓 갱신이 제공됩니다.',
    rivalAggressiveness: 1.06,
    agentSelectivity: 1.04,
    tradeFairnessTolerance: 1.02,
    revenueTightness: 1.0,
    ownerExpectationStrictness: 1.02,
    maxForeignMarketRefreshesPerSeason: 6,
    tradeCorePremium: 0.02,
  },
  어려움: {
    label: '스탠다드 (추천)',
    shortLabel: '스탠다드',
    recommended: true,
    description:
      '기존 보통·어려움을 통합한 표준 KBO 단장 난이도. 적당한 FA 경쟁과 유연한 트레이드, 시즌 6회 외인 마켓 갱신이 제공됩니다.',
    rivalAggressiveness: 1.06,
    agentSelectivity: 1.04,
    tradeFairnessTolerance: 1.02,
    revenueTightness: 1.0,
    ownerExpectationStrictness: 1.02,
    maxForeignMarketRefreshesPerSeason: 6,
    tradeCorePremium: 0.02,
  },
  극한: {
    label: '하드코어',
    shortLabel: '하드코어',
    recommended: false,
    description:
      '치열한 프런트 운영 난이도. 외인 마켓 갱신 시즌 3회 제한, 엄격한 트레이드 검증, 강한 FA 경쟁과 예산 압박이 적용됩니다.',
    rivalAggressiveness: 1.4,
    agentSelectivity: 1.26,
    tradeFairnessTolerance: 0.88,
    revenueTightness: 0.85,
    ownerExpectationStrictness: 1.3,
    maxForeignMarketRefreshesPerSeason: 3,
    tradeCorePremium: 0.12,
  },
  레전드: {
    label: '레전드',
    shortLabel: '레전드',
    recommended: false,
    description:
      '최상위 현실 단장 난이도. 외인 마켓 갱신 시즌 2회 제한, 현실 KBO 수준의 까다로운 트레이드, 공격적 AI 입찰과 혹독한 구단주 평가가 적용됩니다.',
    rivalAggressiveness: 1.54,
    agentSelectivity: 1.35,
    tradeFairnessTolerance: 0.8,
    revenueTightness: 0.8,
    ownerExpectationStrictness: 1.42,
    maxForeignMarketRefreshesPerSeason: 2,
    tradeCorePremium: 0.2,
  },
};

export const OFFSEASON_12_STEPS: {
  id: OffseasonStep12;
  order: number;
  title: string;
  shortTitle: string;
  description: string;
}[] = [
  {
    id: 'FINAL_SETTLEMENT',
    order: 1,
    title: '최종 결산',
    shortTitle: '결산',
    description: '정규시즌 순위, 포스트시즌 결과, 개인 성적 및 시즌 총 수익·지출을 결산합니다.',
  },
  {
    id: 'OWNER_EVAL',
    order: 2,
    title: '구단주 시즌 평가',
    shortTitle: '구단주평가',
    description: '구단주가 단장의 성과를 평가해 유임·경고·경질 여부와 차기 시즌 예산 한도를 확정합니다.',
  },
  {
    id: 'COACH_EVAL',
    order: 3,
    title: '감독·코칭스태프 평가',
    shortTitle: '코칭평가',
    description: '감독과 4개 파트 코치의 계약 만료, 재계약 또는 교체를 결정합니다.',
  },
  {
    id: 'POWER_ANALYSIS',
    order: 4,
    title: '선수단 전력 분석',
    shortTitle: '전력분석',
    description: '포지션별 주전 전력과 취약 포지션, 차기 시즌 핵심 유망주를 진단합니다.',
  },
  {
    id: 'RESERVE_AND_RELEASE',
    order: 5,
    title: '보류선수·방출·은퇴식',
    shortTitle: '보류·은퇴',
    description: '보류선수 명단 유지, 방출 대상 정리, 프랜차이즈 스타 은퇴식을 진행합니다.',
  },
  {
    id: 'FA_MARKET',
    order: 6,
    title: 'FA 자격 및 계약 관리',
    shortTitle: 'FA시장',
    description: '내부 FA 잔류 협상, 외부 FA 경쟁 입찰, A·B·C등급 보상 및 보호명단을 처리합니다.',
  },
  {
    id: 'FOREIGN_ROSTER',
    order: 7,
    title: '외국인·아시아쿼터 구성',
    shortTitle: '외국인',
    description: '외국인 3명·아시아쿼터 1명(또는 규정 변경 한도)의 재계약과 신규 영입을 완료합니다.',
  },
  {
    id: 'TRADE_MARKET',
    order: 8,
    title: '트레이드 및 전력 보강',
    shortTitle: '트레이드',
    description: '부족한 포지션을 중심으로 시장가치 지수를 참고해 타 구단과 트레이드를 협상합니다.',
  },
  {
    id: 'SALARY_NEGOTIATION',
    order: 9,
    title: '선수 연봉 협상',
    shortTitle: '연봉협상',
    description: '재계약 대상 국내 선수들의 인상 요구와 구단 예산·샐러리캡 사이에서 연봉을 타결합니다.',
  },
  {
    id: 'ROOKIE_DEVELOPMENT',
    order: 10,
    title: '신인 계약 및 육성 계획',
    shortTitle: '신인·육성',
    description: '지명 완료된 신인 등록 상태와 육성 계획을 점검합니다. 공식 드래프트는 별도 일정에 진행됩니다.',
  },
  {
    id: 'SPRING_CAMP',
    order: 11,
    title: '스프링캠프 및 시범경기',
    shortTitle: '캠프·시범',
    description: '해외 전지훈련지와 훈련 강도를 선택하고 시범경기로 신인·후보 선수를 점검합니다.',
  },
  {
    id: 'OPENING_PREP',
    order: 12,
    title: '최종 개막 준비',
    shortTitle: '개막승인',
    description: '감독의 개막전 최종 엔트리·선발진 추천을 검토하고 단장 승인 후 차기 정규시즌을 개막합니다.',
  },
];

// =============================================================================
// 2. DETERMINISTIC HASH & PLAYER DEEP PROFILES (#2, #9, #19, #23, #24, #26)
// =============================================================================
function stableHash(str: string): number {
  const h = legacyFnv(str);
  return Math.abs(h);
}

const KNOWN_LEFTY_PITCHERS = new Set([
  '류현준', '양현중', '김광훈', '손주용', '구창준', '차우찬', '이의린', '황준수',
  '김범승', '백정훈', '이승환', '이승환(좌)', '김진우', '최승영', '윤영찬', '최성용', '오원식',
  '곽도균', '김기현', '최지빈', '김영균', '이병현', '이준용', '김대윤', '김사연',
  '송승규', '이우철', '함덕준', '김유용', '조원탁', '김기종', '권민균', '이교현', '조동우',
  '김택현', '김건욱', '한두산', '백승근', '이기선', '신지훈', '배찬성', '이재일',
  '임정후', '하준용', '최요하', '전용준', '임준현', '정현서', '홍민건', '박세재', '송재용',
  '박지후', '김호진', '김무범', '김재용', '하현성', '윤석완', '정다현',
  '엔스', '헤이수스', '반즈', '잭로고', '웰즈', '왕옌창', '베니지아누',
]);

const KNOWN_UNDERHAND_PITCHERS = new Set([
  '고영필', '박종환', '조경문',
]);

const KNOWN_SIDEARM_PITCHERS = new Set([
  '엄상빈', '임기용', '정우용', '최원진', '강재문', '박치군', '우규문', '이재한',
  '한현휘', '박명건', '우강현', '최하준', '양훈', '윤중훈', '이채후', '배민수', '윤태훈', '박기후', '서보식',
]);

const KNOWN_SWITCH_BATTERS = new Set([
  '로하스', '페라저', '레이예즈', '김주완',
]);

const KNOWN_RIGHTY_BATTERS = new Set([
  '김도용', '노시훈', '최진', '오스턴', '박건욱', '윤동휘', '전준욱', '박찬후',
  '양의진', '강민후', '김선범', '김호훈', '양석훈', '에레디오', '채은승', '데이비센',
  '한동휘', '김형진', '고명진', '박동완', '안현문', '심우진', '허경문', '허인수',
  '김휘진', '김상서', '황재규', '이재완', '박병후',
]);

const KNOWN_LEFTY_BATTERS = new Set([
  '김혜승', '홍창규', '박해문', '문보강', '구자우', '김지철', '손아석', '나성빈',
  '최형욱', '정수범', '강백후', '이정휘', '김현서', '문현범', '최지현', '송성민',
  '박민욱', '서건찬', '황성범', '오지훈', '디아스', '하주식', '신민제', '김재우',
  '김성연', '나승열', '김영용', '최원진', '이주훈', '박성하', '박재훈', '정현찬',
  '힐리어도', '소크라테스', '류지훈', '카스트라',
]);

const AGENT_DIRECTORY: { name: string; agency: string; persona: AgentPersona }[] = [
  { name: '김태환 대표', agency: '리코스포츠에이전시', persona: '시장가치 극대화' },
  { name: '이정민 대표', agency: '브리온컴퍼니', persona: '강경 협상가' },
  { name: '박성준 이사', agency: 'MVP스포츠매니지먼트', persona: '장기보장 선호' },
  { name: '최현욱 대표', agency: '그로윈스포츠', persona: '우승지향 에이전트' },
  { name: '정수현 실장', agency: '코리안베이스볼파트너스', persona: '원클럽 충성형' },
  { name: '마이클 린', agency: '보라스·퍼시픽 코리아', persona: '해외진출 전문' },
];

export const PITCHER_HIDDEN_TRAITS: HiddenTrait[] = [
  '큰경기강세',
  '철강왕',
  '꾸준함',
  '슬로우스타터',
  '멘탈에이스',
  '분위기메이커',
  '유리몸',
];

export const BATTER_HIDDEN_TRAITS: HiddenTrait[] = [
  '큰경기강세',
  '철강왕',
  '꾸준함',
  '슬로우스타터',
  '클러치히터',
  '분위기메이커',
  '좌투킬러',
  '우투킬러',
  '유리몸',
];

export function isValidHiddenTraitForRole(
  role: '투수' | '타자',
  trait?: HiddenTrait | null
): boolean {
  if (!trait) return false;
  return role === '투수'
    ? PITCHER_HIDDEN_TRAITS.includes(trait)
    : BATTER_HIDDEN_TRAITS.includes(trait);
}

/** 구종 자료가 없는 투수의 기본 구종 배정 (선수 id 기준 고정) */
export function buildEstimatedPitchNames(p: Player, throws: PitchRepertoire['throws'], pitchCount: number): PitchTypeName[] {
  const h = stableHash(`${p.id}-${p.name}-pitch`);
  const secondaryPool: PitchTypeName[] =
    throws === '우언' || throws === '우사'
      ? ['체인지업', '커브', '슬라이더', '투심']
      : ['슬라이더', '스위퍼', '커브', '체인지업', '포크볼', '스플리터', '커터', '투심'];
  const picked: PitchTypeName[] = [h % 7 === 0 ? '투심' : '포심'];
  for (let i = 0; picked.length < pitchCount && i < secondaryPool.length; i++) {
    const candidate = secondaryPool[(h + i * 3) % secondaryPool.length];
    if (!picked.includes(candidate)) picked.push(candidate);
  }
  return picked;
}

export function buildPitchRepertoire(p: Player): PitchRepertoire {
  const h = stableHash(`${p.id}-${p.name}-pitch`);
  const realProfile = lookupRealKboPitcherProfile(p);
  if (realProfile) {
    const agePenalty = p.age >= 39 ? -2.0 : p.age >= 36 ? -1.0 : 0;
    const avgVelocityKmh = Number(Math.max(130, realProfile.avgVelocityKmh + agePenalty).toFixed(1));
    const maxVelocityKmh = Number(Math.max(avgVelocityKmh + 3.0, realProfile.maxVelocityKmh + agePenalty).toFixed(1));
    const stamina =
      p.position === 'SP'
        ? Math.max(66, Math.min(96, Math.round(p.ability + 5 + ((h >> 7) % 7) - 3)))
        : Math.max(48, Math.min(82, Math.round(p.ability - 9 + ((h >> 7) % 9) - 4)));
    return {
      throws: realProfile.throws,
      avgVelocityKmh,
      maxVelocityKmh,
      command: realProfile.command,
      breakingSharpness: realProfile.breakingSharpness,
      stamina,
      pitches: realProfile.pitches.map((pt) => ({ ...pt })),
    };
  }

  const verifiedPit = p.originType !== 'virtual' ? lookupRealKboPitcherHandedness(p.name, p.teamId, p.id) : undefined;
  const throws: PitchRepertoire['throws'] = verifiedPit
    ? verifiedPit.delivery
    : KNOWN_UNDERHAND_PITCHERS.has(p.name)
    ? '우언'
    : KNOWN_SIDEARM_PITCHERS.has(p.name)
    ? '우사'
    : KNOWN_LEFTY_PITCHERS.has(p.name)
    ? '좌투'
    : p.throws === 'L'
    ? '좌투'
    : p.throws === 'R'
    ? '우투'
    : h % 10 < 2
    ? '좌투'
    : '우투';

  const isHardThrower = p.position === 'CL' || p.position === 'RP' || p.ability >= 84 || p.category !== '국내';
  const baseVelo =
    throws === '우언'
      ? 135 + (h % 6)
      : throws === '우사'
      ? 141 + (h % 6)
      : (isHardThrower ? 146 : 142.5) + (p.ability - 74) * 0.24 + ((h % 50) - 25) * 0.08;
  const avgVelocityKmh = Number(Math.max(132, Math.min(155.5, baseVelo)).toFixed(1));
  const maxVelocityKmh = Number(Math.min(161.0, avgVelocityKmh + 3.5 + (h % 35) * 0.1).toFixed(1));

  const command = Math.max(48, Math.min(97, Math.round(p.ability + ((h >> 3) % 13) - 6)));
  const breakingSharpness = Math.max(48, Math.min(97, Math.round(p.ability + ((h >> 5) % 13) - 6)));
  const stamina =
    p.position === 'SP'
      ? Math.max(62, Math.min(96, Math.round(p.ability + 4 + ((h >> 7) % 9) - 4)))
      : Math.max(46, Math.min(82, Math.round(p.ability - 10 + ((h >> 7) % 11) - 5)));

  const pitchCount = p.position === 'SP' ? 4 : 3;
  const picked = buildEstimatedPitchNames(p, throws, pitchCount);

  const usages = pitchCount === 4 ? [44, 24, 18, 14] : [52, 30, 18];
  const pitches: PitchGrade[] = picked.map((name, idx) => ({
    name,
    grade: Math.max(
      48,
      Math.min(
        98,
        Math.round(
          (idx === 0 ? (avgVelocityKmh - 135) * 2.2 + 52 : breakingSharpness) +
            (((h >> (idx + 2)) % 9) - 4)
        )
      )
    ),
    usagePct: usages[idx] ?? 15,
  }));

  return {
    throws,
    avgVelocityKmh,
    maxVelocityKmh,
    command,
    breakingSharpness,
    stamina,
    pitches,
  };
}

export function buildBattingProfile(p: Player): BattingProfile {
  const h = stableHash(`${p.id}-${p.name}-bat`);
  const realBat = REAL_KBO_BATTER_PROFILES[p.name];
  const verifiedHand =
    p.originType !== 'virtual' ? lookupRealKboBatterHandedness(p.name, p.teamId, p.id) : undefined;

  const bats: BattingProfile['bats'] = realBat
    ? realBat.bats
    : verifiedHand
    ? verifiedHand.bats === 'S'
      ? '양타'
      : verifiedHand.bats === 'L'
      ? '좌타'
      : '우타'
    : p.bats === 'S'
    ? '양타'
    : p.bats === 'L'
    ? '좌타'
    : p.bats === 'R'
    ? '우타'
    : KNOWN_SWITCH_BATTERS.has(p.name) || p.name.includes('로하스') || p.name.includes('스위치')
    ? '양타'
    : KNOWN_RIGHTY_BATTERS.has(p.name)
    ? '우타'
    : KNOWN_LEFTY_BATTERS.has(p.name) || h % 10 < 3
    ? '좌타'
    : '우타';

  const sprayRoll = h % 3;
  const sprayTendency: BattingProfile['sprayTendency'] = realBat
    ? realBat.sprayTendency
    : sprayRoll === 0
    ? '당겨치기'
    : sprayRoll === 1
    ? '스프레이'
    : '밀어치기';
  const pullPct = sprayTendency === '당겨치기' ? 46 + (h % 8) : sprayTendency === '스프레이' ? 36 + (h % 6) : 28 + (h % 6);
  const oppoPct = sprayTendency === '밀어치기' ? 35 + (h % 7) : sprayTendency === '스프레이' ? 28 + (h % 5) : 20 + (h % 5);
  const centerPct = Math.max(18, 100 - pullPct - oppoPct);

  const vsLeftEdge = bats === '우타' ? 2 + (h % 5) : bats === '양타' ? 2 + (h % 4) : -4 + (h % 7);
  const vsRightEdge = bats === '좌타' ? 2 + ((h >> 2) % 5) : bats === '양타' ? 2 + ((h >> 2) % 4) : -2 + ((h >> 2) % 6);
  const rispClutch = Math.max(-5, Math.min(10, Math.round((p.ability - 75) * 0.25 + ((h >> 4) % 9) - 4)));
  const vsBreaking = Math.max(52, Math.min(95, Math.round(p.ability + ((h >> 6) % 11) - 5)));

  if (realBat) {
    return {
      bats,
      sprayTendency,
      pullPct,
      centerPct,
      oppoPct,
      vsLeftEdge,
      vsRightEdge,
      rispClutch,
      vsBreaking,
      avgExitVelocityKmh: realBat.avgExitVelocityKmh,
      maxExitVelocityKmh: realBat.maxExitVelocityKmh,
      launchAngleDeg: realBat.launchAngleDeg,
      barrelPct: realBat.barrelPct,
      hardHitPct: realBat.hardHitPct,
      sprintSpeedMs: realBat.sprintSpeedMs,
    };
  }

  // 포지션·능력치·외국인 타자 특성 기반 현실적 KBO 트랙맨 타구 지표 산출
  const powerPos =
    p.position === '1B' || p.position === '3B' || p.position === 'DH' || p.position === 'RF' || p.position === 'LF';
  const fastPos = p.position === 'CF' || p.position === 'SS' || p.position === '2B';
  const foreignPowerBonus = p.category !== '국내' ? 2.4 : 0;
  const rawAvgEv =
    139.2 +
    (p.ability - 70) * 0.42 +
    (powerPos ? 2.1 : fastPos ? -1.4 : 0) +
    foreignPowerBonus +
    ((h % 40) - 20) * 0.12;
  const avgExitVelocityKmh = Number(Math.max(133.5, Math.min(153.5, rawAvgEv)).toFixed(1));
  const maxExitVelocityKmh = Number(
    Math.max(avgExitVelocityKmh + 22, Math.min(183.5, avgExitVelocityKmh + 26.5 + (h % 50) * 0.1)).toFixed(1)
  );
  const launchAngleDeg = Number(
    Math.max(
      7.5,
      Math.min(20.5, (powerPos ? 14.5 : fastPos ? 10.6 : 12.6) + ((h % 36) - 18) * 0.18)
    ).toFixed(1)
  );
  const barrelPct = Number(
    Math.max(2.2, Math.min(18.5, 4.5 + (avgExitVelocityKmh - 139) * 0.85 + (powerPos ? 1.6 : 0))).toFixed(1)
  );
  const hardHitPct = Number(
    Math.max(25.0, Math.min(55.0, 32.0 + (avgExitVelocityKmh - 138) * 1.45)).toFixed(1)
  );
  const sprintSpeedMs = Number(
    Math.max(
      7.3,
      Math.min(
        9.2,
        (fastPos ? 8.55 : p.position === 'C' || p.position === '1B' || p.position === 'DH' ? 7.75 : 8.15) -
          Math.max(0, p.age - 30) * 0.05 +
          ((h % 16) - 8) * 0.04
      )
    ).toFixed(1)
  );

  return {
    bats,
    sprayTendency,
    pullPct,
    centerPct,
    oppoPct,
    vsLeftEdge,
    vsRightEdge,
    rispClutch,
    vsBreaking,
    avgExitVelocityKmh,
    maxExitVelocityKmh,
    launchAngleDeg,
    barrelPct,
    hardHitPct,
    sprintSpeedMs,
  };
}

export function buildHiddenTrait(p: Player): HiddenTrait {
  const realTrait = lookupRealKboPlayerTrait(p);
  if (realTrait) return realTrait.hiddenTrait;
  const h = stableHash(`${p.id}-${p.name}-trait`);
  if ((p.injuryHistoryCount ?? 0) >= 2) return '유리몸';
  if (p.role === '투수') {
    return PITCHER_HIDDEN_TRAITS[h % PITCHER_HIDDEN_TRAITS.length];
  }
  return BATTER_HIDDEN_TRAITS[h % BATTER_HIDDEN_TRAITS.length];
}

export function buildPlayerAgent(p: Player): PlayerAgent {
  const h = stableHash(`${p.id}-${p.name}-agent`);
  let chosen = AGENT_DIRECTORY[h % AGENT_DIRECTORY.length];
  if (p.ability >= 86 && p.age <= 27 && p.category === '국내' && h % 3 === 0) {
    chosen = AGENT_DIRECTORY[5]; // 해외진출 전문
  }
  const greedFactor =
    chosen.persona === '강경 협상가' || chosen.persona === '시장가치 극대화'
      ? Number((1.08 + (h % 14) * 0.01).toFixed(2))
      : chosen.persona === '원클럽 충성형'
      ? Number((0.93 + (h % 8) * 0.01).toFixed(2))
      : Number((0.98 + (h % 12) * 0.01).toFixed(2));

  return {
    name: chosen.name,
    agency: chosen.agency,
    persona: chosen.persona,
    greedFactor,
    prefersContender: chosen.persona === '우승지향 에이전트' || (p.age >= 30 && h % 2 === 0),
    prefersBigMarket: chosen.persona === '시장가치 극대화' || h % 4 === 0,
    prefersPlayingTime: p.age <= 26 || h % 3 === 0,
    loyaltyScore:
      chosen.persona === '원클럽 충성형'
        ? 82 + (h % 16)
        : chosen.persona === '강경 협상가'
        ? 35 + (h % 25)
        : 52 + (h % 32),
  };
}

export function buildLeagueEnvironment(season: number, seed: number): LeagueEnvironmentState {
  const h = stableHash(`kbo-env-${season}-${seed}`);
  const hMicro = stableHash(`kbo-env-micro-${season}-${seed}`);
  // 2026~2027 starts in lively modern KBO balance; subsequent seasons shift naturally without extreme dead-ball
  // with subtle deterministic per-season hitting/pitching micro-variation
  if (season <= 2027) {
    return {
      season,
      regime: '균형',
      ballCOR: 0.416,
      runMultiplier: 1.0,
      hrMultiplier: 1.0,
      note: '현대 KBO 표준 공인구 반발계수(0.416)와 균형 잡힌 타격·장타 환경이 유지되는 시즌입니다.',
    };
  }
  const microRun = ((hMicro % 5) - 2) * 0.006; // -0.012 ~ +0.012
  const microHr = (((hMicro >>> 4) % 5) - 2) * 0.01; // -0.02 ~ +0.02
  const microCor = ((hMicro % 3) - 1) * 0.001; // -0.001 ~ +0.001
  const roll = h % 3;
  if (roll === 0) {
    const runMult = Number(Math.max(0.965, Math.min(0.99, 0.978 + microRun)).toFixed(3));
    const hrMult = Number(Math.max(0.94, Math.min(0.98, 0.96 + microHr)).toFixed(3));
    const cor = Number((0.414 + microCor).toFixed(3));
    return {
      season,
      regime: '투고타저',
      ballCOR: cor,
      runMultiplier: runMult,
      hrMultiplier: hrMult,
      note: `공인구 반발계수(${cor.toFixed(3)}) 미세 안정화로 투수진이 소폭 유리한 시즌입니다.`,
    };
  }
  if (roll === 2) {
    const runMult = Number(Math.max(1.03, Math.min(1.06, 1.045 + microRun)).toFixed(3));
    const hrMult = Number(Math.max(1.08, Math.min(1.14, 1.11 + microHr)).toFixed(3));
    const cor = Number((0.42 + microCor).toFixed(3));
    return {
      season,
      regime: '타고투저',
      ballCOR: cor,
      runMultiplier: runMult,
      hrMultiplier: hrMult,
      note: `공인구 반발력(${cor.toFixed(3)}) 상승 및 타자 친화 존 적용으로 홈런과 득점이 활발한 시즌입니다.`,
    };
  }
  const runMult = Number(Math.max(0.99, Math.min(1.015, 1.002 + microRun)).toFixed(3));
  const hrMult = Number(Math.max(1.0, Math.min(1.04, 1.02 + microHr)).toFixed(3));
  const cor = Number((0.417 + microCor).toFixed(3));
  return {
    season,
    regime: '균형',
    ballCOR: cor,
    runMultiplier: runMult,
    hrMultiplier: hrMult,
    note: `표준 KBO 공인구 반발계수(${cor.toFixed(3)})와 활발한 장타 환경이 유지되는 균형 시즌입니다.`,
  };
}

// Official KBO Competitive Balance Cap schedule is re-exported from ./salaryCapEngine
// (2026: 143억 9,723만 원, 2027: 151억 1,709만 원, 2028: 158억 7,294만 원)

export function getTeamOwnerBudgetCapBillion(teamId: TeamId): number {
  const map: Record<TeamId, number> = {
    LG: 155,
    삼성: 148,
    SSG: 146,
    KIA: 145,
    한화: 144,
    롯데: 142,
    두산: 136,
    KT: 132,
    NC: 124,
    키움: 105,
    신생: 150,
  };
  return map[teamId] ?? 135;
}

// =============================================================================
// 3. ENSURE HYDRATION ON ANY SAVE (#1-#40)
// =============================================================================
/** 이미 포스팅을 신청했거나 진행(심사·협상·성사·결렬)한 선수 여부 — 해외 진출 의향 이벤트 중복 방지 */
export function hasAlreadyPursuedPostingForOverseas(career: CareerSave, p: Player): boolean {
  if (p.postingRequested || p.postedThisYear || p.mlbPostingAttempted) return true;
  return (career.postingRecords ?? []).some((r) => r.playerId === p.id);
}

/** 기존 세이브: 포스팅 신청 선수에게 걸려 있는 미해결 해외 진출 의향 이벤트 정리 */
function cleanupOverseasIntentEventsForPostedPlayersInPlace(career: CareerSave): void {
  if (!career.clubEvents?.length) return;
  career.clubEvents = career.clubEvents.filter((e) => {
    if (e.type !== '핵심해외진출' || e.resolved || !e.targetPlayerId) return true;
    const p = career.players[e.targetPlayerId];
    return !(p && hasAlreadyPursuedPostingForOverseas(career, p));
  });
}
export function ensureDeepFranchiseState(career: CareerSave): void {
  // 감독 재임 시작점 동기화 (시즌 중 교체 감독은 본인 체제 성적으로 경질 위기 판단)
  syncManagerTenuresInPlace(career);
  cleanupOverseasIntentEventsForPostedPlayersInPlace(career);
  // #39: Remove 선동연 manager from active coaches & FA coaches
  if (career.faCoaches) {
    career.faCoaches = career.faCoaches.filter((c) => c.name !== '선동연');
  }
  for (const tid of getActiveTeamIds(career)) {
    if (career.coaches[tid]) {
      career.coaches[tid] = career.coaches[tid].filter((c) => c.name !== '선동연');
    }
  }

  // #6: Default difficulty = '어려움' (유효하지 않은 키도 안전 보정)
  if (!career.difficulty || !(career.difficulty in DIFFICULTY_CONFIG)) {
    career.difficulty = '어려움';
  }

  // #20: Season League Environment
  if (!career.leagueEnv || career.leagueEnv.season !== career.season) {
    career.leagueEnv = buildLeagueEnvironment(career.season, career.seed);
  }

  // #29: Trade Deadline (실제 일정상 7월 31일까지의 누적 경기 수와 정확히 동기화 — 기존 세이브 100G 조기 마감 보정)
  const scheduleDeadlineRound = getScheduleTradeDeadlineRound(career);
  if (!career.tradeDeadlineRound || career.tradeDeadlineRound < scheduleDeadlineRound) {
    career.tradeDeadlineRound = scheduleDeadlineRound;
  }

  // #4: Facility Condition
  if (!career.finances.facilityCondition) {
    career.finances.facilityCondition = {
      stadium: 88,
      academy: 86,
      medical: 86,
      marketing: 88,
      lastMaintSeason: career.season,
    };
  }
  if (career.finances.ownerBudgetCapBillion === undefined) {
    career.finances.ownerBudgetCapBillion = getTeamOwnerBudgetCapBillion(career.playerTeamId);
  }
  if (career.finances.salaryCapExceedStreak === undefined) {
    career.finances.salaryCapExceedStreak = 0;
  }
  ensureCompetitiveBalanceState(career);
  ensureClubLegendsHallOfFameInPlace(career);
  if (career.analyticsStaffBonus === undefined) {
    career.analyticsStaffBonus = 3;
  }

  // Hydrate players (#2, #10, #19, #23, #24, #26 + Real KBO TrackMan/Statcast)
  const editorTouchedPlayerIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
  for (const p of Object.values(career.players)) {
    if (p.role === '투수' && (!p.pitchRepertoire || REAL_KBO_PITCHER_PROFILES[p.name])) {
      if (!p.pitchRepertoire) {
        p.pitchRepertoire = buildPitchRepertoire(p);
      }
    }
    if (p.role === '타자' && (!p.battingProfile || p.battingProfile.avgExitVelocityKmh === undefined)) {
      p.battingProfile = buildBattingProfile(p);
    }
    // 모든 선수(기존 세이브 포함)에 투타(throws/bats) 필드를 공식 검증 테이블·프로파일과 일치하도록 자동 보정
    // (게임 에디터로 사용자가 직접 수정한 선수는 보존)
    if (p.role === '타자') {
      const verifiedHand =
        p.originType !== 'virtual' && !editorTouchedPlayerIds.has(p.id)
          ? lookupRealKboBatterHandedness(p.name, p.teamId, p.id)
          : undefined;
      if (verifiedHand) {
        p.bats = verifiedHand.bats;
        p.throws = verifiedHand.throws;
        const expectedKorBats: BattingProfile['bats'] =
          verifiedHand.bats === 'S' ? '양타' : verifiedHand.bats === 'L' ? '좌타' : '우타';
        if (p.battingProfile && p.battingProfile.bats !== expectedKorBats) {
          p.battingProfile = { ...p.battingProfile, bats: expectedKorBats };
        }
      }
      // 두산 김동재(2002년생) 좌투좌타 외야수/1루수 실존 포지션 보정 (원천 내야수 분류로 인한 좌투 유격수 방지)
      if (
        p.originType !== 'virtual' &&
        !editorTouchedPlayerIds.has(p.id) &&
        p.name === '김동재' &&
        !p.convertedPrimaryPosition &&
        p.position === 'SS' &&
        (p.teamId === '두산' || p.birthDate === '2002-09-04')
      ) {
        p.position = 'RF';
        p.secondaryPositions = ['1B', 'LF'];
        p.positionProficiency = {
          ...(p.positionProficiency ?? {}),
          RF: Math.max(p.positionProficiency?.RF ?? 0, 82),
          LF: Math.max(p.positionProficiency?.LF ?? 0, 78),
          '1B': Math.max(p.positionProficiency?.['1B'] ?? 0, 80),
          DH: Math.max(p.positionProficiency?.DH ?? 0, 84),
          SS: Math.min(p.positionProficiency?.SS ?? 25, 25),
        };
      }
      // KIA 2027 신인 포수 김선범(D2027-043) — 베테랑 2루수 김선범과 동명이인 충돌로 오상속된 포지션·통산기록·근속연수 자동 복구
      if (
        !editorTouchedPlayerIds.has(p.id) &&
        (p.id === 'D2027-043' || p.v18SourceId === 'D2027-043')
      ) {
        if (!p.birthDate) {
          p.birthDate = '2008-12-18';
          p.birthYear = 2008;
        }
        if (!p.convertedPrimaryPosition && (p.position !== 'C' || (p.positionProficiency?.C ?? 0) < 50)) {
          p.position = 'C';
          p.secondaryPositions = [];
          p.positionProficiency = {
            C: 84,
            '1B': 35,
            '2B': 18,
            '3B': 18,
            SS: 12,
            LF: 15,
            CF: 12,
            RF: 15,
            DH: 74,
          };
          p.ootpRatings = undefined;
          ensurePlayerOotpRatingsInPlace(p);
        }
        if ((p.careerHits ?? 0) >= 300 || (p.careerSeasons ?? 0) >= 10) {
          p.careerStats = { seasons: 0, G: 0, AB: 0, H: 0, HR: 0, RBI: 0, R: 0, BB: 0, SB: 0 };
          p.careerSeasons = 0;
          p.careerHits = 0;
          p.careerHR = 0;
        }
        if ((p.clubTenureSeasons ?? 0) >= 10) {
          p.clubTenureSeasons = Math.max(0, career.season - 2027);
        }
      }
      // KIA 해럴도 카스트라(2026-HT-26) 2026 후반기 1루 붙박이 반영 (주포지션 1B · 1루 숙련도 88 + 외야/내야 유틸리티 유지)
      if (
        p.originType !== 'virtual' &&
        !editorTouchedPlayerIds.has(p.id) &&
        (p.id === '2026-HT-26' || (p.name === '카스트라' && p.teamId === 'KIA')) &&
        !p.convertedPrimaryPosition &&
        (p.positionProficiency?.['1B'] ?? 0) < 80
      ) {
        p.position = '1B';
        p.secondaryPositions = ['LF', '2B', '3B', 'RF', 'CF'];
        p.positionProficiency = {
          ...(p.positionProficiency ?? {}),
          '1B': 88,
          LF: Math.max(p.positionProficiency?.LF ?? 0, 85),
          '2B': Math.max(p.positionProficiency?.['2B'] ?? 0, 80),
          '3B': Math.max(p.positionProficiency?.['3B'] ?? 0, 78),
          RF: Math.max(p.positionProficiency?.RF ?? 0, 80),
          CF: Math.max(p.positionProficiency?.CF ?? 0, 74),
          DH: Math.max(p.positionProficiency?.DH ?? 0, 88),
        };
      }
      const profBats = p.battingProfile?.bats ?? '우타';
      if (!p.bats) {
        p.bats = profBats === '좌타' ? 'L' : profBats === '양타' ? 'S' : 'R';
      }
      if (!p.throws) {
        const canThrowLeft =
          p.position === '1B' ||
          p.position === 'LF' ||
          p.position === 'CF' ||
          p.position === 'RF' ||
          p.position === 'DH';
        p.throws = canThrowLeft && p.bats === 'L' && stableHash(`${p.id}-th`) % 10 < 6 ? 'L' : 'R';
      }
    } else {
      const verifiedPit =
        p.originType !== 'virtual' && !editorTouchedPlayerIds.has(p.id)
          ? lookupRealKboPitcherHandedness(p.name, p.teamId, p.id)
          : undefined;
      if (verifiedPit) {
        p.throws = verifiedPit.throws;
        p.bats = verifiedPit.bats ?? verifiedPit.throws;
        if (p.pitchRepertoire && p.pitchRepertoire.throws !== verifiedPit.delivery) {
          const prevDelivery = p.pitchRepertoire.throws;
          const wasSubmarine = prevDelivery === '우언' || prevDelivery === '우사';
          const isNowOverhand = verifiedPit.delivery === '우투' || verifiedPit.delivery === '좌투';
          if (wasSubmarine && isNowOverhand) {
            // 언더/사이드암 오분류에서 오버핸드로 교정 시 구속·구종 프로파일도 오버핸드 기준으로 재구성
            p.pitchRepertoire = buildPitchRepertoire(p);
            if (p.ootpRatings?.pitching && p.ootpRatings.pitching.avgVelocityKmh < 141) {
              p.ootpRatings.pitching.avgVelocityKmh = p.pitchRepertoire.avgVelocityKmh;
              p.ootpRatings.pitching.maxVelocityKmh = p.pitchRepertoire.maxVelocityKmh;
            }
          } else {
            p.pitchRepertoire = { ...p.pitchRepertoire, throws: verifiedPit.delivery };
          }
        }
      }
      const repThrows = p.pitchRepertoire?.throws ?? '우투';
      if (!p.throws) {
        p.throws = repThrows.includes('좌') ? 'L' : 'R';
      } else if (p.pitchRepertoire) {
        const repIsLeft = p.pitchRepertoire.throws.includes('좌');
        if ((p.throws === 'L') !== repIsLeft) {
          p.pitchRepertoire = {
            ...p.pitchRepertoire,
            throws: p.throws === 'L' ? '좌투' : '우투',
          };
        }
      }
      if (!p.bats) {
        p.bats = p.throws === 'L' ? 'L' : 'R';
      }
    }
    if (!p.hiddenTrait || !isValidHiddenTraitForRole(p.role, p.hiddenTrait)) {
      p.hiddenTrait = buildHiddenTrait(p);
    }
    const realTraitSpec = lookupRealKboPlayerTrait(p);
    if (realTraitSpec?.growthCurveProfile && !p.growthCurveProfile) {
      p.growthCurveProfile = realTraitSpec.growthCurveProfile;
    }
    if (!p.agent) {
      p.agent = buildPlayerAgent(p);
    }
    if (p.registrationDays === undefined) {
      p.registrationDays = Math.max(0, p.serviceYears * 145);
    }
    if (p.clubTenureSeasons === undefined) {
      p.clubTenureSeasons = getPlayerClubTenureSeasons(p);
    }
    if (!p.overuse) {
      p.overuse = {
        consecutiveStarts: 0,
        consecutivePitchDays: 0,
        highPitchCountGames: 0,
        recent7dPitches: 0,
        riskLevel: '정상',
      };
    }
    const MLB_CHALLENGER_STARS = new Set(['김도용', '곽범', '안우준']);
    if (!p.overseasInterest || p.overseasInterest === '없음') {
      if (
        p.category === '국내' &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.age <= 30 &&
        (MLB_CHALLENGER_STARS.has(p.name) || (p.ability >= 86 && p.age <= 29) || (p.ability >= 85 && p.age <= 28 && p.serviceYears >= 5))
      ) {
        p.overseasInterest = '적극희망';
      } else if (
        p.category === '국내' &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.ability >= 81 &&
        p.age <= 29
      ) {
        p.overseasInterest = '관심';
      } else if (!p.overseasInterest) {
        p.overseasInterest = '없음';
      }
    } else if (
      p.overseasInterest === '관심' &&
      p.category === '국내' &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.age <= 30 &&
      (MLB_CHALLENGER_STARS.has(p.name) || p.ability >= 87)
    ) {
      p.overseasInterest = '적극희망';
    }
    if (!p.potentialTrend) {
      p.potentialTrend = '안정';
    }
    if (p.isReserveListed === undefined) {
      p.isReserveListed = p.rosterTier !== '은퇴' && p.rosterTier !== '해외이적';
    }
  }

  // 기존 세이브 신인 드래프트 후보 보정:
  // 1) 투수/타자 특성 오배정 자동 보정
  // 2) 미완료 드래프트에 혼입된 고교 1~2학년(16~17세) 제외 및 고졸 만 18~19세 보정 (대학생은 그대로 유지)
  if (career.draftState?.candidates) {
    if (!career.draftState.completed) {
      const draftSeason = career.draftState.season || career.season + 1;
      career.draftState.candidates = career.draftState.candidates.filter((c) => {
        if (c.draftedBy) return true;
        if (
          c.originType === '고졸' &&
          c.amateurSummary &&
          (c.amateurSummary.includes('1학년') || c.amateurSummary.includes('2학년'))
        ) {
          return false;
        }
        return true;
      });
      for (const c of career.draftState.candidates) {
        if (c.draftedBy) continue;
        if (c.originType === '고졸' && c.age < 18) {
          const h = stableHash(`${c.id}-${c.name}-hsage`);
          const isEarly = h % 4 === 0;
          const fixedYear = isEarly ? draftSeason - 19 : draftSeason - 20;
          const month = isEarly ? (h % 3) + 1 : (h % 9) + 4;
          const day = (h % 20) + 1;
          c.birthYear = fixedYear;
          c.birthDate = `${fixedYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          c.age = isEarly ? 18 : 19;
        }
      }
    }
    for (const c of career.draftState.candidates) {
      if (!c.hiddenTrait) continue;
      if (c.role === '투수') {
        if (c.hiddenTrait === '대형 거포 잠재') c.hiddenTrait = '구위 급상승형';
        else if (c.hiddenTrait === '클러치 강심장') c.hiddenTrait = '위기관리 강심장';
        else if (c.hiddenTrait === '정교한 컨택형') c.hiddenTrait = '제구 안정형';
        else if (c.hiddenTrait === '강철 체력') c.hiddenTrait = '철완 내구성';
      } else {
        if (c.hiddenTrait === '구위 급상승형') c.hiddenTrait = '대형 거포 잠재';
        else if (c.hiddenTrait === '철완 내구성') c.hiddenTrait = '강철 체력';
        else if (c.hiddenTrait === '위기관리 강심장') c.hiddenTrait = '클러치 강심장';
        else if (c.hiddenTrait === '제구 안정형') c.hiddenTrait = '정교한 컨택형';
      }
    }
  }

  // #3: Hydrate team leadership, captains & club reputation
  for (const tid of getActiveTeamIds(career)) {
    const ts = career.teams[tid];
    if (!ts) continue;
    if (ts.clubReputation === undefined) {
      ts.clubReputation = Math.max(55, Math.min(90, Math.round(58 + (ts.popularity - 55) * 0.6)));
    }
    const curCaptain = ts.leadership?.captainPlayerId
      ? career.players[ts.leadership.captainPlayerId]
      : null;
    const isCaptainValid =
      Boolean(curCaptain) &&
      curCaptain!.teamId === tid &&
      curCaptain!.rosterTier !== '은퇴' &&
      curCaptain!.rosterTier !== '해외이적' &&
      curCaptain!.rosterTier !== 'FA' &&
      curCaptain!.rosterTier !== '제외후보';
    if (!ts.leadership || !isCaptainValid) {
      const candidates = Object.values(career.players)
        .filter((p) => p.teamId === tid && p.rosterTier === '1군' && p.category === '국내')
        .sort((a, b) => b.age * 1.4 + b.ability - (a.age * 1.4 + a.ability));
      const captain = candidates[0] ?? null;
      ts.leadership = {
        ...(ts.leadership ?? {
          veteranLeadership: 74,
          managerRelation: 76,
          rookieAdaptationBonus: 2,
        }),
        captainPlayerId: captain?.id ?? null,
        actingCaptainPlayerId: null,
        actingCaptainReason: undefined,
      };
    }
    recalculateTeamLeadership(career, tid);
  }

  // #14/#15: Hydrate Spring Camp (연도 전환 전 오프시즌에 선행 완료한 차기 시즌 스프링캠프는 보존)
  const isPreservedNextSeasonSpringCamp =
    career.phase === 'OFFSEASON' &&
    career.offseasonRolledOverSeason !== career.season &&
    career.springCamp?.season === career.season + 1;
  if (
    !career.springCamp ||
    (career.springCamp.season !== career.season && !isPreservedNextSeasonSpringCamp)
  ) {
    career.springCamp = {
      season: career.season,
      location: null,
      intensity: '균형',
      costBillion: 0,
      invitedProspectIds: [],
      campCompleted: false,
      exhibitionGames: [],
    };
  }

  // #10: Hydrate overseas return candidates & remove any players already active in KBO (prevent KBO/overseas duplicates)
  const activeKboPlayerNames = new Set(
    Object.values(career.players)
      .filter((p) => p.rosterTier !== '은퇴' && p.rosterTier !== '해외이적')
      .map((p) => p.name)
  );
  if (!career.overseasReturnPool) {
    career.overseasReturnPool = buildInitialOverseasReturnPool(career.season).filter(
      (c) => !activeKboPlayerNames.has(c.playerName)
    );
  } else {
    // KBO 규약 제107조: 고교 졸업 후 해외 직행 선수(배지훈·박효진 등)는 2년 유예 + 병역 해결 + 신인 드래프트 대상이므로
    // 자유계약 해외 복귀 시장(overseasReturnPool)의 미체결 후보에서 제거 (이미 체결된 기록은 보존)
    career.overseasReturnPool = career.overseasReturnPool.filter((cand) => {
      if (cand.signed) return true;
      if (activeKboPlayerNames.has(cand.playerName)) return false;
      if (
        cand.returnPath === '해외직행(원소속없음)' ||
        cand.playerName === '박효진' ||
        cand.playerName === '배지훈'
      ) {
        return false;
      }
      return true;
    });
  }
  syncEligibleAlumniToOverseasReturnPoolInPlace(career);
  if (!career.incomingTradeOffers) career.incomingTradeOffers = [];
  if (!career.staffPoachingOffers) career.staffPoachingOffers = [];
  if (!career.gmJobOffers) career.gmJobOffers = [];
  if (!career.retirementCeremonies) career.retirementCeremonies = [];
  if (!career.completedOffseasonSteps12) career.completedOffseasonSteps12 = [];
  if (!career.offseasonStep12) career.offseasonStep12 = 'FINAL_SETTLEMENT';
}

function buildInitialOverseasReturnPool(_season: number): OverseasReturnCandidate[] {
  // KBO 규약 제107조 반영:
  // - 고교 졸업 후 해외 직행 선수(배지훈·박효진 등)는 해외 계약 종료 후 2년 유예(최소 2029시즌~) + 병역 의무 해결 + KBO 신인 드래프트 대상이므로
  //   자유계약 해외 복귀 시장(overseasReturnPool)에 초기 등재하지 않고 amateurAndOverseas.overseasPlayers에서 통합 추적한다.
  // - KBO 출신(포스팅·FA) 해외파(이정휘·김하승·김혜승·송성민 등)는 해외 계약 종료·방출 시 syncEligibleAlumniToOverseasReturnPoolInPlace()로 자동 편입된다.
  return [];
}

// =============================================================================
// 4. CAPTAIN & LEADERSHIP (#3)
// =============================================================================
export function recalculateTeamLeadership(career: CareerSave, teamId: TeamId): TeamLeadershipState {
  const ts = career.teams[teamId];
  const teamPlayers = Object.values(career.players).filter(
    (p) => p.teamId === teamId && p.rosterTier === '1군'
  );
  const captain = ts.leadership?.captainPlayerId ? career.players[ts.leadership.captainPlayerId] : null;
  const veterans = teamPlayers.filter((p) => p.age >= 31);
  const moodMakers = teamPlayers.filter((p) => p.hiddenTrait === '분위기메이커').length;
  const manager = (career.coaches[teamId] ?? []).find((c) => c.role === '감독');

  const capFranchise = captain ? evaluateFranchiseStar(career, captain) : null;
  const franchiseCaptainBonus =
    capFranchise?.tier === '레전드'
      ? 10
      : capFranchise?.tier === '핵심 프랜차이즈'
      ? 6
      : capFranchise?.tier === '준프랜차이즈'
      ? 3
      : 0;

  const capScore = captain
    ? Math.min(
        40,
        Math.round(
          captain.age * 0.55 +
            captain.ability * 0.16 +
            (captain.morale === '만족' ? 4 : captain.morale === '불만' ? -6 : 0) +
            franchiseCaptainBonus
        )
      )
    : 12;
  const vetScore = Math.min(35, veterans.length * 5 + moodMakers * 4);
  const mgrScore = manager ? Math.round(((manager.subRatings?.leadership ?? manager.ability) - 65) * 0.9) : 8;

  const veteranLeadership = Math.max(40, Math.min(99, 32 + capScore + Math.round(vetScore * 0.8)));
  const managerRelation = Math.max(
    40,
    Math.min(
      99,
      62 + mgrScore + (ts.atmosphere === '좋음' ? 8 : ts.atmosphere === '나쁨' ? -10 : 0) + moodMakers * 2
    )
  );
  const rookieAdaptationBonus = Math.max(
    -2,
    Math.min(
      5,
      Math.round((veteranLeadership + managerRelation - 135) / 14) +
        (capFranchise?.tier === '레전드' ? 1 : 0)
    )
  );

  const resolvedCaptainId =
    captain &&
    captain.teamId === teamId &&
    captain.rosterTier !== '은퇴' &&
    captain.rosterTier !== '해외이적' &&
    captain.rosterTier !== 'FA' &&
    captain.rosterTier !== '제외후보'
      ? captain.id
      : null;
  const prevLeadership = ts.leadership;
  const actingCap = prevLeadership?.actingCaptainPlayerId
    ? career.players[prevLeadership.actingCaptainPlayerId]
    : undefined;
  const keepActingCaptain = Boolean(
    actingCap &&
      actingCap.id !== resolvedCaptainId &&
      actingCap.teamId === teamId &&
      actingCap.rosterTier === '1군' &&
      !actingCap.injury &&
      !isMilitaryServing(actingCap.militaryStatus) &&
      prevLeadership?.captainPlayerId === resolvedCaptainId
  );

  ts.leadership = {
    captainPlayerId: resolvedCaptainId,
    ...(keepActingCaptain
      ? {
          actingCaptainPlayerId: prevLeadership!.actingCaptainPlayerId,
          actingCaptainReason: prevLeadership!.actingCaptainReason,
        }
      : {}),
    veteranLeadership,
    managerRelation,
    rookieAdaptationBonus,
  };
  return ts.leadership;
}

export function setTeamCaptain(
  career: CareerSave,
  playerId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  ensureDeepFranchiseState(next);
  const p = next.players[playerId];
  if (!p || p.teamId !== next.playerTeamId) {
    throw new Error('우리 구단 소속 선수만 주장으로 선임할 수 있습니다.');
  }
  if (p.rosterTier !== '1군') {
    throw new Error('1군 엔트리 등록 선수만 주장으로 선임할 수 있습니다.');
  }
  const ts = next.teams[next.playerTeamId];
  const franchiseAssess = evaluateFranchiseStar(next, p);
  ts.leadership = {
    ...(ts.leadership ?? { captainPlayerId: null, veteranLeadership: 70, managerRelation: 70, rookieAdaptationBonus: 1 }),
    captainPlayerId: p.id,
    actingCaptainPlayerId: undefined,
    actingCaptainReason: undefined,
  };
  p.morale = '만족';
  recalculateTeamLeadership(next, next.playerTeamId);
  if (
    (ts.leadership.veteranLeadership >= 80 ||
      franchiseAssess.tier === '레전드' ||
      franchiseAssess.tier === '핵심 프랜차이즈') &&
    ts.atmosphere !== '좋음'
  ) {
    ts.atmosphere = ts.atmosphere === '나쁨' ? '보통' : '좋음';
  }
  if (franchiseAssess.tier !== '일반') {
    ts.fanSentiment = Math.min(100, (ts.fanSentiment ?? 65) + (franchiseAssess.tier === '레전드' ? 4 : 2));
  }
  next.transactionLogs.unshift({
    id: `tx-cap-${Date.now()}`,
    date: getCurrentCareerDate(next).isoDate,
    type: '엔트리',
    teamId: next.playerTeamId,
    summary: `선수단 주장 선임: ${p.name} (${p.position} · ${franchiseAssess.tier !== '일반' ? `${franchiseAssess.tier} · ` : ''}만 ${p.age}세)`,
    detail: `리더십 지수 ${ts.leadership.veteranLeadership} · 분위기 ${ts.atmosphere} · 감독 관계 ${ts.leadership.managerRelation} · 신인 적응 +${ts.leadership.rookieAdaptationBonus}`,
  });
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

// =============================================================================
// 5. FACILITY DEGRADATION & MAINTENANCE (#4)
// =============================================================================
export function degradeFacilitiesPerSeries(career: CareerSave, seriesFraction: number): void {
  ensureDeepFranchiseState(career);
  const fc = career.finances.facilityCondition!;
  const rate = seriesFraction * 0.42; // ~20% wear per full 48-series season
  fc.stadium = Math.max(25, Number((fc.stadium - rate * 1.15).toFixed(1)));
  fc.academy = Math.max(25, Number((fc.academy - rate * 0.95).toFixed(1)));
  fc.medical = Math.max(25, Number((fc.medical - rate * 1.0).toFixed(1)));
  fc.marketing = Math.max(25, Number((fc.marketing - rate * 0.85).toFixed(1)));
}

export function getFacilityEffectivenessMult(condition: number | undefined): number {
  const c = condition ?? 85;
  if (c >= 80) return 1.0;
  if (c >= 60) return 0.85;
  if (c >= 40) return 0.65;
  return 0.45;
}

export function repairFacility(
  career: CareerSave,
  target: keyof Omit<FacilityConditionState, 'lastMaintSeason'>
): { nextCareer: CareerSave; backupSnapshot: CareerSave; costBillion: number } {
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  ensureDeepFranchiseState(next);
  const fc = next.finances.facilityCondition!;
  const cur = fc[target];
  if (cur >= 96) {
    throw new Error('이미 최상 컨디션 상태여서 유지보수가 필요하지 않습니다.');
  }
  const missing = 100 - cur;
  const baseRate = target === 'stadium' ? 0.14 : target === 'academy' ? 0.1 : target === 'medical' ? 0.1 : 0.08;
  const costBillion = Number(Math.max(1.5, missing * baseRate).toFixed(2));
  if ((next.finances.cashBalanceBillion ?? 0) < costBillion) {
    throw new Error(`유지보수 비용(${costBillion}억 원)이 부족합니다.`);
  }

  next.finances.cashBalanceBillion = Number(((next.finances.cashBalanceBillion ?? 0) - costBillion).toFixed(2));
  next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + costBillion).toFixed(2));
  next.finances.maintenanceExpenseBillion = Number(((next.finances.maintenanceExpenseBillion ?? 0) + costBillion).toFixed(2));
  fc[target] = 100;
  fc.lastMaintSeason = next.season;

  const labelMap = {
    stadium: '홈 경기장 시설',
    academy: '훈련장·아카데미',
    medical: '구단 의료·재활센터',
    marketing: 'MD·팬 편의시설',
  };
  next.transactionLogs.unshift({
    id: `tx-maint-${Date.now()}`,
    date: getCurrentCareerDate(next).isoDate,
    type: '재정',
    teamId: next.playerTeamId,
    summary: `${labelMap[target]} 대보수 완료 (컨디션 100% 회복 · ${costBillion}억 원)`,
  });
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, costBillion };
}

// =============================================================================
// 6. PITCH REPERTOIRE & WEATHER & OVERUSE IN-GAME ENGINE (#2, #16, #19, #24)
// =============================================================================
export function generateGameWeather(homeTeam: TeamId, dateStr: string, rng: SeededRng): GameWeather {
  if (homeTeam === '키움') {
    return {
      condition: '돔구장',
      tempC: 22,
      windDir: '무풍',
      windKmh: 0,
      hrMult: 1.0,
      xbhMult: 1.0,
      pitchControlDelta: 0.4,
      summary: '고척 스카이돔 · 22°C · 실내 무풍 (기상 변수 없음)',
    };
  }
  const month = Number(dateStr.split('-')[1] ?? 5);
  const baseTemp =
    month <= 4 ? 15 : month === 5 ? 21 : month === 6 ? 25 : month <= 8 ? 30 : month === 9 ? 23 : 16;
  const tempC = Math.round(baseTemp + (rng.next() - 0.5) * 7);

  const condRoll = rng.next();
  let condition: GameWeather['condition'] = '맑음';
  if (condRoll < 0.52) condition = '맑음';
  else if (condRoll < 0.78) condition = '흐림';
  else if (condRoll < 0.89) condition = '강풍';
  else if (condRoll < 0.95) condition = '안개';
  else condition = '소나기';

  const windRoll = rng.next();
  const windDir: GameWeather['windDir'] =
    condition === '강풍'
      ? windRoll < 0.45
        ? '외야뒷바람'
        : windRoll < 0.85
        ? '외야맞바람'
        : '횡풍'
      : windRoll < 0.3
      ? '외야뒷바람'
      : windRoll < 0.6
      ? '외야맞바람'
      : windRoll < 0.85
      ? '횡풍'
      : '무풍';
  const windKmh =
    windDir === '무풍'
      ? 2
      : condition === '강풍'
      ? rng.int(22, 36)
      : rng.int(6, 18);

  let hrMult = 1.0;
  let xbhMult = 1.0;
  let pitchControlDelta = 0;

  if (windDir === '외야뒷바람') {
    hrMult += windKmh >= 20 ? 0.14 : 0.06;
    xbhMult += 0.04;
  } else if (windDir === '외야맞바람') {
    hrMult -= windKmh >= 20 ? 0.13 : 0.05;
    xbhMult -= 0.03;
  }
  if (tempC >= 29) hrMult += 0.05;
  else if (tempC <= 13) hrMult -= 0.05;

  if (condition === '소나기' || condition === '안개') {
    pitchControlDelta -= 1.2;
  } else if (condition === '강풍') {
    pitchControlDelta -= 0.7;
  }

  const summary = `${condition} · ${tempC}°C · ${windDir} ${windKmh}km/h`;
  return {
    condition,
    tempC,
    windDir,
    windKmh,
    hrMult: Number(hrMult.toFixed(2)),
    xbhMult: Number(xbhMult.toFixed(2)),
    pitchControlDelta: Number(pitchControlDelta.toFixed(2)),
    summary,
  };
}

export function computePitcherBatterMatchupEdge(
  pitcher: Player,
  lineup: Player[],
  isPostseason: boolean
): { pitcherEdge: number; hrFactor: number; kFactor: number } {
  const rep = pitcher.pitchRepertoire ?? buildPitchRepertoire(pitcher);
  const topPitch = Math.max(...rep.pitches.map((x) => x.grade), 70);
  const isLeftyPit = rep.throws === '좌투';

  let batterAdvantageSum = 0;
  let breakingMismatch = 0;
  for (const b of lineup) {
    const bp = b.battingProfile ?? buildBattingProfile(b);
    const platoon = isLeftyPit ? bp.vsLeftEdge : bp.vsRightEdge;
    batterAdvantageSum += platoon * 0.25;
    breakingMismatch += (rep.breakingSharpness - bp.vsBreaking) * 0.06;
    if (isPostseason && b.hiddenTrait === '큰경기강세') batterAdvantageSum += 2.2;
    if (b.hiddenTrait === '클러치히터') batterAdvantageSum += 0.9;
    if (isLeftyPit && b.hiddenTrait === '좌투킬러') batterAdvantageSum += 2.0;
    if (!isLeftyPit && b.hiddenTrait === '우투킬러') batterAdvantageSum += 2.0;
  }
  const avgBatAdv = batterAdvantageSum / Math.max(1, lineup.length);
  const avgBreakEdge = breakingMismatch / Math.max(1, lineup.length);

  let pitcherEdge =
    (rep.avgVelocityKmh - 144) * 0.14 +
    (rep.command - 75) * 0.08 +
    (topPitch - 76) * 0.07 +
    avgBreakEdge -
    avgBatAdv;

  if (isPostseason && (pitcher.hiddenTrait === '큰경기강세' || pitcher.hiddenTrait === '멘탈에이스')) {
    pitcherEdge += 2.1;
  }

  // Overuse penalty on pitcher
  if (pitcher.overuse?.riskLevel === '위험') pitcherEdge -= 2.4;
  else if (pitcher.overuse?.riskLevel === '주의') pitcherEdge -= 1.0;

  const hrFactor = Math.max(0.84, Math.min(1.18, 1 - (rep.command - 75) * 0.004 - (rep.avgVelocityKmh - 144) * 0.005));
  const kFactor = Math.max(0.82, Math.min(1.25, 1 + (rep.avgVelocityKmh - 144) * 0.014 + (rep.breakingSharpness - 75) * 0.007));

  return {
    pitcherEdge: Number(Math.max(-5, Math.min(5, pitcherEdge)).toFixed(2)),
    hrFactor: Number(hrFactor.toFixed(3)),
    kFactor: Number(kFactor.toFixed(3)),
  };
}

export function updateOveruseAfterGame(
  career: CareerSave,
  teamId: TeamId,
  playedBatterIds: Set<string>,
  pitchedStats: { playerId: string; isStarter: boolean; pitchCount: number }[],
  options?: { isDoubleheaderGame2?: boolean; date?: string }
): void {
  const pitchedMap = new Map(pitchedStats.map((x) => [x.playerId, x]));
  const isDhG2 = Boolean(options?.isDoubleheaderGame2);
  const gameDate = options?.date;
  for (const p of Object.values(career.players)) {
    if (p.teamId !== teamId || p.rosterTier !== '1군') continue;
    if (!p.overuse) {
      p.overuse = {
        consecutiveStarts: 0,
        consecutivePitchDays: 0,
        highPitchCountGames: 0,
        recent7dPitches: 0,
        riskLevel: '정상',
      };
    }

    // Registration days increment for 1군 registered domestic/active players (더블헤더 2차전 동일 일자 중복 가산 제외)
    if (!isDhG2 && !p.injury && !isMilitaryServing(p.militaryStatus)) {
      p.registrationDays = (p.registrationDays ?? 0) + 1;
    }

    if (p.role === '타자') {
      if (playedBatterIds.has(p.id)) {
        p.overuse.consecutiveStarts += 1;
      } else if (!(isDhG2 && gameDate && p.lastPlayedDate === gameDate)) {
        p.overuse.consecutiveStarts = 0;
      }
      const isCatcher = p.position === 'C';
      const warnThr = isCatcher ? 7 : 18;
      const dangerThr = isCatcher ? 11 : 28;
      p.overuse.riskLevel =
        p.overuse.consecutiveStarts >= dangerThr || p.fatigue >= 78
          ? '위험'
          : p.overuse.consecutiveStarts >= warnThr || p.fatigue >= 60
          ? '주의'
          : '정상';
    } else {
      const pit = pitchedMap.get(p.id);
      if (pit) {
        p.overuse.consecutivePitchDays += 1;
        p.overuse.recent7dPitches = Math.min(260, Math.round(p.overuse.recent7dPitches * 0.85 + pit.pitchCount));
        if (pit.isStarter && pit.pitchCount >= 105) {
          p.overuse.highPitchCountGames += 1;
        }
      } else if (!(isDhG2 && gameDate && p.lastPitchedDate === gameDate)) {
        p.overuse.consecutivePitchDays = 0;
        p.overuse.recent7dPitches = Math.max(0, Math.round(p.overuse.recent7dPitches * 0.78));
      }
      p.overuse.riskLevel =
        p.overuse.consecutivePitchDays >= 3 || p.overuse.recent7dPitches >= 135 || p.fatigue >= 80
          ? '위험'
          : p.overuse.consecutivePitchDays >= 2 || p.overuse.recent7dPitches >= 95 || p.fatigue >= 62
          ? '주의'
          : '정상';
    }
  }
}

// =============================================================================
// 7. MEDICAL REHAB & CLEARANCE (#21)
// =============================================================================
export function updateMedicalRehabProgress(p: Player, career?: CareerSave): void {
  if (!p.injury) return;
  if (career) {
    hydrateInjuryRehabStateInPlace(career, p);
    return;
  }
  const total = Math.max(1, p.injury.daysTotal);
  const done = Math.max(0, total - p.injury.daysRemaining);
  // 잔여일수가 남아 있으면 반올림으로 100%·완전회복이 되지 않도록 99%까지만 표시
  const healed = p.injury.daysRemaining <= 0;
  const pct = healed ? 100 : Math.min(99, Math.round((done / total) * 100));
  p.injury.rehabProgress = pct;
  if (!p.injury.bodyPart) p.injury.bodyPart = inferInjuryBodyPart(p.injury.description);
  const st = getRehabStageFromProgress(pct, p.injury.daysRemaining, p.injury.rehabGamesPlayed ?? 0, p.injury.rehabGamesTarget ?? 0);
  p.injury.rehabStage = st.stage;
  p.injury.rehabStageLabel = st.label;
  p.injury.rehabCondition = Math.max(25, Math.min(100, Math.round(30 + pct * 0.68)));
  if (healed) {
    p.injury.medicalClearance = '완전회복';
  } else if (pct >= 60) {
    p.injury.medicalClearance = '조기복귀가능';
  } else {
    p.injury.medicalClearance = '재활중';
  }
}

/** 오늘 이미 집중 재활을 받은 선수인지 (날짜가 바뀌거나 하루 회복이 진행되면 다시 가능) */
export function hasUsedIntensiveRehabToday(career: CareerSave, p: Player): boolean {
  const last = p.injury?.lastIntensiveRehab;
  return Boolean(
    last &&
      last.date === getCurrentCareerDate(career).isoDate &&
      p.injury!.daysRemaining >= last.daysRemaining
  );
}

/** 집중 재활 1회로 줄일 수 있는 일수. 부상 1건당 전체 기간의 30%(최소 4일)까지만 단축 가능 */
export function getIntensiveRehabCutDays(p: Player): number {
  const inj = p.injury;
  if (!inj) return 0;
  const limit = Math.max(4, Math.round(inj.daysTotal * 0.3));
  return Math.max(0, Math.min(5, inj.daysRemaining - 1, limit - (inj.intensiveRehabDaysCut ?? 0)));
}

export function decideMedicalReturn(
  career: CareerSave,
  playerId: string,
  mode: 'early' | 'full'
): { nextCareer: CareerSave; backupSnapshot: CareerSave; message: string } {
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  ensureDeepFranchiseState(next);
  const p = next.players[playerId];
  if (!p || p.teamId !== next.playerTeamId || !p.injury) {
    throw new Error('우리 구단 소속의 부상 재활 중인 선수가 아닙니다.');
  }
  updateMedicalRehabProgress(p);

  if (mode === 'early') {
    if ((p.injury.rehabProgress ?? 0) < 60) {
      throw new Error('재활 진행도 60% 미만 상태에서는 의료진이 조기 복귀를 승인할 수 없습니다.');
    }
    const leftDays = p.injury.daysRemaining;
    const earlyInjSnap = { ...p.injury };
    archiveCompletedInjuryInPlace(next, p, earlyInjSnap, { rushedReturn: true });
    markInjuryDemotedPlayerForRecallInPlace(next, p);
    p.injury = null;
    p.fatigue = Math.min(85, p.fatigue + 28);
    p.form = Math.max(-4, p.form - 1);
    p.injuryHistoryCount = (p.injuryHistoryCount ?? 0) + 1;
    p.rehabGamesLeft = 0;
    restoreHealedPlayerGameDayActiveInPlace(next, p.id);
    const msg = `${p.name} 조기 복귀 강행 승인 — 잔여 재활 ${leftDays}일을 생략하고 복귀합니다. 재발 위험과 피로도(+28)가 상승했습니다.`;
    next.transactionLogs.unshift({
      id: `tx-med-early-${Date.now()}`,
      date: getCurrentCareerDate(next).isoDate,
      type: '엔트리',
      teamId: next.playerTeamId,
      summary: msg,
    });
    next.updatedAt = new Date().toISOString();
    return { nextCareer: next, backupSnapshot, message: msg };
  }

  // 완전 회복 승인은 잔여일수가 모두 끝난 선수만 가능 (집중 재활은 2일 이상 남으면 가능, 마지막 1일은 자연 회복)
  if (p.injury.daysRemaining > 1) {
    if (hasUsedIntensiveRehabToday(next, p)) {
      throw new Error(`${p.name} 선수는 오늘 집중 재활을 이미 받았습니다. 집중 재활은 선수당 하루 1번만 가능합니다.`);
    }
    const cutDays = getIntensiveRehabCutDays(p);
    if (cutDays <= 0) {
      throw new Error(`${p.name} 선수는 이번 부상에서 집중 재활로 줄일 수 있는 기간(전체의 30%)을 모두 사용했습니다. 남은 ${p.injury.daysRemaining}일은 자연 회복이 필요합니다.`);
    }
    const rehabCost = 1.2;
    if ((next.finances.cashBalanceBillion ?? 0) < rehabCost) {
      throw new Error(`집중 재활 승인 비용(${rehabCost}억 원)이 부족합니다.`);
    }
    next.finances.cashBalanceBillion = Number(((next.finances.cashBalanceBillion ?? 0) - rehabCost).toFixed(2));
    next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + rehabCost).toFixed(2));
    p.injury.daysRemaining -= cutDays;
    p.injury.intensiveRehabDaysCut = (p.injury.intensiveRehabDaysCut ?? 0) + cutDays;
    p.injury.lastIntensiveRehab = {
      date: getCurrentCareerDate(next).isoDate,
      daysRemaining: p.injury.daysRemaining,
    };
    updateMedicalRehabProgress(p);
    const msg = `${p.name} 구단 메디컬 집중 재활 적용 — 잔여 복귀 기간 ${p.injury.daysRemaining}일로 단축 (재발 위험 최소화).`;
    next.updatedAt = new Date().toISOString();
    return { nextCareer: next, backupSnapshot, message: msg };
  }

  if (p.injury.daysRemaining > 0) {
    throw new Error(
      `${p.name} 선수는 재활이 ${p.injury.daysRemaining}일 남아 완전 회복을 승인할 수 없습니다. 남은 일수가 지나면 자동으로 복귀합니다.`
    );
  }

  const fullInjSnap = { ...p.injury };
  archiveCompletedInjuryInPlace(next, p, fullInjSnap, { rushedReturn: false });
  markInjuryDemotedPlayerForRecallInPlace(next, p);
  p.injury = null;
  p.rehabGamesLeft = 0;
  restoreHealedPlayerGameDayActiveInPlace(next, p.id);
  p.fatigue = Math.max(0, p.fatigue - 10);
  p.morale = '만족';
  const msg = `${p.name} 의료진 완전 회복 최종 승인 — 안전하게 1군 복귀가 가능합니다.`;
  next.transactionLogs.unshift({
    id: `tx-med-full-${Date.now()}`,
    date: getCurrentCareerDate(next).isoDate,
    type: '엔트리',
    teamId: next.playerTeamId,
    summary: msg,
  });
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, message: msg };
}

// =============================================================================
// 8. PLAYER MARKET VALUATION INDEX (#12, #32)
// =============================================================================
export function computePlayerTradeValue(p: Player): {
  index: number; // 10..1000
  tierLabel: '프랜차이즈 S' | '핵심 주전 A' | '주전급 B' | '유망주/준주전 C' | '백업/육성 D';
  breakdown: string;
} {
  const isProvenFirstTeam = p.rosterTier === '1군' && p.ability >= 71;
  const isReliever =
    p.role === '투수' && p.position !== 'SP' && p.pitchRole !== '선발';
  const rawBaseAbility = Math.pow(Math.max(44, p.ability) - 42, 1.56) * 2.25;
  const baseAbility = isReliever ? rawBaseAbility * 0.86 : rawBaseAbility;
  const upside = Math.max(0, p.potential - p.ability);
  const potentialUpside =
    p.age <= 24
      ? upside * (isProvenFirstTeam ? 7.5 : 4.2)
      : p.age <= 27
      ? upside * (isProvenFirstTeam ? 4.0 : 2.0)
      : 0;
  const ageMultiplier =
    p.age <= 23
      ? isProvenFirstTeam
        ? 1.12
        : 1.02
      : p.age <= 27
      ? 1.10
      : p.age <= 30
      ? 1.0
      : p.age <= 33
      ? 0.85
      : p.age <= 36
      ? 0.68
      : 0.5;
  const posScarcity =
    p.position === 'SP' || p.pitchRole === '선발'
      ? p.ability >= 82
        ? 1.16
        : 1.09
      : p.position === 'C' || p.position === 'SS'
      ? 1.09
      : p.position === 'CF' || p.position === '3B'
      ? 1.04
      : p.position === 'CL'
      ? 1.02
      : 1.0;

  // Performance modifier
  let perfMod = 1.0;
  if (p.role === '타자') {
    const b = p.stats as BatterStats;
    if ((b.AB ?? 0) >= 60) {
      const ops = calcOPS(b) ?? 0.72;
      perfMod = Math.max(0.84, Math.min(1.18, 1 + (ops - 0.74) * 0.6));
    }
  } else {
    const ps = p.stats as PitcherStats;
    if ((ps.outs ?? 0) >= 45) {
      const era = calcERA(ps.ER, ps.outs) ?? 4.2;
      perfMod = Math.max(0.84, Math.min(1.18, 1 + (4.2 - era) * 0.06));
    }
  }

  // Contract burden vs surplus (실질 기량 대비 과다 연봉에만 패널티 — 예약 비FA 다년계약 연봉/기간도 합산 반영)
  const pendExt = p.contract.pendingExtension;
  const curAnnualKrw =
    p.contract.currency === 'USD' ? (p.contract.annualSalary * 1350) / 100_000_000 : p.contract.annualSalary;
  const curYrsRem = Math.max(0, p.contract.yearsRemaining || 0);
  const extYrs = pendExt ? Math.max(1, pendExt.years || 1) : 0;
  const totalControlledYrs = Math.max(1, curYrsRem + extYrs);
  const annualKrw =
    pendExt && extYrs > 0
      ? Number(
          (
            (curAnnualKrw * Math.max(curYrsRem, 1) + pendExt.annualSalary * extYrs) /
            (Math.max(curYrsRem, 1) + extYrs)
          ).toFixed(2)
        )
      : curAnnualKrw;
  const fairAnnual = p.ability >= 70 ? Math.pow(p.ability - 68, 1.38) * 0.34 : 0.6;
  const overpay = Math.max(0, annualKrw - fairAnnual);
  const contractPenalty =
    overpay >= 6 && (p.age >= 32 || totalControlledYrs >= 4)
      ? -Math.round(55 + overpay * 4.5)
      : overpay >= 3.0
      ? -Math.round(overpay * 4.5)
      : 0;
  const traitBonus =
    p.hiddenTrait === '큰경기강세' || p.hiddenTrait === '철강왕' || p.hiddenTrait === '꾸준함'
      ? 24
      : p.hiddenTrait === '유리몸'
      ? -35
      : 0;
  // OOTP 성향(훈련태도·내구성·리더십) 및 투수 보직 적합도 반영
  const ootpPers = p.ootpRatings?.personality;
  const ootpBonus = ootpPers
    ? Math.round(
        (ootpPers.durability - 65) * 0.45 +
          (p.age <= 26 ? (ootpPers.workEthic - 60) * 0.4 : 0) +
          (ootpPers.leadership - 65) * 0.18 +
          (p.role === '투수' && (p.position === 'SP' || p.pitchRole === '선발') && p.ootpRatings?.pitching
            ? (p.ootpRatings.pitching.starterFit - 68) * 0.35
            : 0)
      )
    : 0;
  const injuryPenalty = p.injury ? -45 : 0;
  const breakoutValBonus = getBreakoutTradeValueBonus(p);

  const raw =
    (baseAbility + potentialUpside) * ageMultiplier * posScarcity * perfMod +
    contractPenalty +
    traitBonus +
    ootpBonus +
    injuryPenalty +
    breakoutValBonus;
  const index = Math.max(15, Math.min(999, Math.round(raw)));

  const tierLabel =
    index >= 780
      ? '프랜차이즈 S'
      : index >= 560
      ? '핵심 주전 A'
      : index >= 380
      ? '주전급 B'
      : index >= 220
      ? '유망주/준주전 C'
      : '백업/육성 D';

  const lowReasons: string[] = [];
  if (p.age >= 34) lowReasons.push(`고령(${p.age}세) 노쇠화 하락`);
  else if (p.age >= 31) lowReasons.push(`30대 진입(${p.age}세)`);
  if (contractPenalty < 0) lowReasons.push(`고액연봉(${annualKrw.toFixed(1)}억) 부담`);
  if (totalControlledYrs <= 1 && !pendExt && p.contract.isFAEligible) lowReasons.push('FA 임박 잔여 1년');
  if (p.injury) lowReasons.push('부상 이탈 중');
  if (traitBonus < 0) lowReasons.push('유리몸 리스크');

  const breakoutTag =
    breakoutValBonus > 0 && p.unexpectedBreakout
      ? ` · ${p.unexpectedBreakout.track === '장기각성' ? `${p.unexpectedBreakout.archetype} 각성` : '일시적 상승세'}(+${breakoutValBonus})`
      : '';
  const breakdown = `능력 ${p.ability} · 잠재 ${p.potential} · 만 ${p.age}세 · ${p.position}${
    lowReasons.length > 0 ? ` · 감점: ${lowReasons.join(', ')}` : ''
  }${traitBonus > 0 ? ` · ${p.hiddenTrait}` : ''}${breakoutTag}`;

  return { index, tierLabel, breakdown };
}

// =============================================================================
// 9. FA QUALIFICATION, GRADES (A/B/C), PROTECTION LIST & SALARY CAP (#25-#28)
// =============================================================================
export function computeFaQualification(
  career: CareerSave,
  p: Player
): {
  registrationDays: number;
  nationalTeamBonusDays: number;
  shortenedSeasonsByNt: number;
  creditedSeasons: number;
  requiredSeasons: number;
  isFaEligible: boolean;
  grade: 'A' | 'B' | 'C' | null;
  compensationRule: string;
} {
  const bonusDays = p.nationalTeamBonusDays ?? 0;
  const regDays = Math.max(p.registrationDays ?? 0, (p.serviceYears ?? 0) * 145 + bonusDays);
  const baseRegDays = Math.max(0, regDays - bonusDays);
  const creditedSeasons = Math.floor(regDays / 145);
  const baseSeasons = Math.floor(baseRegDays / 145);
  const shortenedSeasonsByNt = Math.max(0, creditedSeasons - baseSeasons);
  const requiredSeasons = getRequiredFaSeasons(p);
  const faCycleSeason =
    career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season
      ? career.season + 1
      : career.season;

  // KBO FA 재자격 취득 4년 규정: FA 계약 후 4시즌 미경과 시 재자격 미충족 (단, 이미 FA 시장에 공시된 선수는 제외)
  const requalRemaining = getFaRequalificationRemainingSeasons(p, faCycleSeason);
  if (p.category === '국내' && requalRemaining > 0) {
    return {
      registrationDays: regDays,
      nationalTeamBonusDays: bonusDays,
      shortenedSeasonsByNt,
      creditedSeasons,
      requiredSeasons,
      isFaEligible: false,
      grade: null,
      compensationRule: `FA 재자격 취득까지 ${requalRemaining}시즌 필요 (FA 계약 후 4년 규정)`,
    };
  }

  const isFaEligible =
    p.category === '국내' &&
    (creditedSeasons >= requiredSeasons ||
      p.contract.isFAEligible === true ||
      (faCycleSeason === 2027 && Boolean(p.faApproved2027Grade)));

  if (!isFaEligible) {
    return {
      registrationDays: regDays,
      nationalTeamBonusDays: bonusDays,
      shortenedSeasonsByNt,
      creditedSeasons,
      requiredSeasons,
      isFaEligible: false,
      grade: null,
      compensationRule: `FA 취득까지 약 ${Math.max(1, requiredSeasons - creditedSeasons)}시즌 필요 (연 145일 등록 기준${bonusDays > 0 ? ` · 국대 포상 +${bonusDays}pt 반영` : ''})`,
    };
  }

  const { grade, exceptionNote } = resolveKboFaGradeForPlayer(career, p, faCycleSeason);

  const baseCompRule = p.releasedAfter2026
    ? '방출 자유계약 (보상금·보상선수 없음)'
    : grade === 'A'
    ? 'A등급: 보호선수 20인 외 보상선수 1명 + 직전 연봉 200% (또는 연봉 300%)'
    : grade === 'B'
    ? 'B등급: 보호선수 25인 외 보상선수 1명 + 직전 연봉 100% (또는 연봉 200%)'
    : 'C등급: 보상선수 없음 · 직전 연봉 150% 금전 보상';
  const compensationRule =
    !p.releasedAfter2026 && exceptionNote ? `${baseCompRule} · [${exceptionNote}]` : baseCompRule;

  return {
    registrationDays: regDays,
    nationalTeamBonusDays: bonusDays,
    shortenedSeasonsByNt,
    creditedSeasons,
    requiredSeasons,
    isFaEligible: true,
    grade,
    compensationRule,
  };
}

// computeSalaryCapSummary is now provided by ./salaryCapEngine and re-exported at top of file.

function applyConfirmFaProtectionInPlace(
  next: CareerSave,
  protectedIds: string[],
  dateOverride?: string,
  autoDeadlineNote?: string
): {
  takenPlayerName: string | null;
  cashPaidBillion: number;
  cashOnlyChosen: boolean;
  summary: string;
} {
  ensureDeepFranchiseState(next);
  const pending = next.pendingFaProtection;
  if (!pending) {
    throw new Error('제출할 FA 보상선수 보호명단이 없습니다.');
  }

  // KBO 공식 규정: A등급 20인 / B등급 25인 보호 (당해 FA·신인·외국인·군보류·FA 보상 이적자는 자동 제외 · 보호 인원 미포함)
  const signedPlayer = next.players[pending.signedPlayerId];
  const prevAnnualSal = Math.max(
    0.33,
    pending.previousAnnualSalaryBillion ??
      signedPlayer?.previousAnnualSalary ??
      (pending.faGrade === 'A'
        ? pending.cashCompBillion / 2.0
        : pending.faGrade === 'B'
          ? pending.cashCompBillion
          : pending.cashCompBillion / 1.5)
  );
  const faCycleSeason =
    next.phase === 'OFFSEASON' && next.offseasonRolledOverSeason !== next.season
      ? next.season + 1
      : next.season;
  const compRes = resolveFaProtectionAndCompensationSelection(
    next,
    next.playerTeamId,
    pending.fromTeamId,
    {
      faSeason: faCycleSeason,
      signedPlayerId: pending.signedPlayerId,
      grade: pending.faGrade,
      submittedProtectedIds: protectedIds,
      previousAnnualSalaryBillion: prevAnnualSal,
    }
  );

  const chosen = compRes.chosenPlayer;
  let takenPlayerName: string | null = null;
  const transferDateIso = dateOverride ?? getCurrentCareerDate(next).isoDate;
  if (chosen) {
    takenPlayerName = chosen.name;
    const oldTeam = next.teams[next.playerTeamId];
    const wasInLineup = oldTeam.lineupOrder.includes(chosen.id);
    oldTeam.lineupOrder = oldTeam.lineupOrder.filter((id) => id !== chosen.id);
    oldTeam.benchOrder = oldTeam.benchOrder.filter((id) => id !== chosen.id);
    oldTeam.rotationOrder = oldTeam.rotationOrder.filter((id) => id !== chosen.id);
    oldTeam.bullpenOrder = oldTeam.bullpenOrder.filter((id) => id !== chosen.id);
    delete oldTeam.lineupPositions[chosen.id];
    if (wasInLineup && oldTeam.lineupOrder.length < 9) {
      reconcileTeamLineupPositionsInPlace(next, next.playerTeamId);
    }
    if (next.competitiveBalance?.clubs?.[next.playerTeamId]?.exceptionPlayerId === chosen.id) {
      next.competitiveBalance.clubs[next.playerTeamId].exceptionPlayerId = null;
    }
    if (oldTeam.leadership?.captainPlayerId === chosen.id) oldTeam.leadership.captainPlayerId = null;
    if (oldTeam.leadership?.actingCaptainPlayerId === chosen.id) oldTeam.leadership.actingCaptainPlayerId = null;
    prunePlayerFromPendingFaCompensationPicksInPlace(next, chosen.id);
    if (next.tradeBlock?.playerIds?.includes(chosen.id)) {
      next.tradeBlock.playerIds = next.tradeBlock.playerIds.filter((id) => id !== chosen.id);
    }
    if (next.legendTradeBlockPlayerIds?.includes(chosen.id)) {
      next.legendTradeBlockPlayerIds = next.legendTradeBlockPlayerIds.filter((id) => id !== chosen.id);
    }
    if (Array.isArray(next.incomingTradeOffers)) {
      for (const offer of next.incomingTradeOffers) {
        if (
          offer.status === '대기' &&
          (offer.offerPlayerIds.includes(chosen.id) || offer.requestPlayerIds.includes(chosen.id))
        ) {
          offer.status = '만료';
        }
      }
    }

    chosen.teamId = pending.fromTeamId;
    const { maxRegistered: compMaxReg, maxGameDayActive: compMaxAct } = getKboFirstTeamLimits(next, transferDateIso);
    const dest1st = Object.values(next.players).filter(
      (pl) => pl.teamId === pending.fromTeamId && pl.rosterTier === '1군' && pl.id !== chosen.id
    );
    const wants1st = chosen.ability >= 71 && !chosen.injury && dest1st.length < compMaxReg;
    chosen.rosterTier = wants1st ? '1군' : '2군';
    chosen.gameDayActive = wants1st && dest1st.filter((pl) => pl.gameDayActive).length < compMaxAct;
    chosen.clubTenureSeasons = 1;
    chosen.faCompensationTransferredSeason = faCycleSeason;
    chosen.markedForOffseasonRelease = false;
    chosen.userTradeBlocked = undefined;
    resetPlayerDissatisfactionOnTransferInPlace(next, chosen, '트레이드');
    reassignNonConflictingUniformNumber(next, chosen, pending.fromTeamId);
    enforceClubOfficial68CapInPlace(next, pending.fromTeamId, [chosen.id]);
    syncActingCaptainInPlace(next, next.playerTeamId);
    appendPlayerTeamHistoryInPlace(
      chosen,
      pending.fromTeamId,
      faCycleSeason,
      `${pending.signedPlayerName} FA 보상선수`,
      {
        transferDate: transferDateIso,
        moveType: 'FA 보상선수',
        fromTeamId: next.playerTeamId,
      }
    );

    const destTeam = next.teams[pending.fromTeamId];
    if (destTeam && chosen.rosterTier === '1군') {
      if (chosen.role === '투수') {
        if ((chosen.position === 'SP' || chosen.pitchRole === '선발') && destTeam.rotationOrder.length < 5) {
          if (!destTeam.rotationOrder.includes(chosen.id)) destTeam.rotationOrder.push(chosen.id);
        } else if (!destTeam.rotationOrder.includes(chosen.id) && !destTeam.bullpenOrder.includes(chosen.id)) {
          destTeam.bullpenOrder.push(chosen.id);
        }
      } else if (!destTeam.lineupOrder.includes(chosen.id) && !destTeam.benchOrder.includes(chosen.id)) {
        destTeam.benchOrder.push(chosen.id);
      }
    }

    recordLeagueAcquisitionInPlace(
      next,
      {
        dedupeKey: `fa-comp-player-${faCycleSeason}-${pending.signedPlayerId}-${chosen.id}`,
        season: faCycleSeason,
        date: transferDateIso,
        category: 'FA',
        playerId: chosen.id,
        playerName: chosen.name,
        position: chosen.position,
        previousTeamLabel: `${KBO_TEAMS[next.playerTeamId].shortName} (FA 보상선수)`,
        acquiringTeamId: pending.fromTeamId,
        contractAmountLabel: `연봉 ${chosen.contract.annualSalary.toFixed(1)}억`,
        note: `${pending.signedPlayerName}(${pending.faGrade}등급) FA 보상선수 지명`,
      },
      { pushNewsAlert: false }
    );
  }

  // Pay cash compensation (보상선수 미지명 금전만 전환 시 규정상 300%/200% 반영)
  const cashDue = compRes.finalCashCompBillion;
  if (next.finances.cashBalanceBillion !== null) {
    if (next.finances.cashBalanceBillion >= cashDue) {
      next.finances.cashBalanceBillion = Number(
        (next.finances.cashBalanceBillion - cashDue).toFixed(2)
      );
      next.finances.krwCashPaidBillion = Number(
        ((next.finances.krwCashPaidBillion ?? 0) + cashDue).toFixed(2)
      );
      next.finances.seasonExpenseBillion = Number(
        (next.finances.seasonExpenseBillion + cashDue).toFixed(2)
      );
    } else {
      const paidNow = Math.max(0, next.finances.cashBalanceBillion);
      const unpaid = Number((cashDue - paidNow).toFixed(2));
      // 기존 적자(음수 잔고)를 0으로 탕감하지 않고 paidNow만 차감
      next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - paidNow).toFixed(2));
      if (paidNow > 0) {
        next.finances.krwCashPaidBillion = Number(
          ((next.finances.krwCashPaidBillion ?? 0) + paidNow).toFixed(2)
        );
        next.finances.seasonExpenseBillion = Number(
          (next.finances.seasonExpenseBillion + paidNow).toFixed(2)
        );
      }
      if (unpaid > 0) {
        next.finances.krwUnpaidBillion = Number((next.finances.krwUnpaidBillion + unpaid).toFixed(2));
        if (!next.finances.obligations) next.finances.obligations = [];
        next.finances.obligations.push({
          id: `ob-facomp-${pending.signedPlayerId}-${Date.now()}`,
          label: `FA 보상금 미납 (${pending.signedPlayerName} · ${KBO_TEAMS[pending.fromTeamId].shortName})`,
          currency: 'KRW',
          amount: unpaid,
          paidAmount: 0,
        });
      }
    }
  } else if (cashDue > 0) {
    next.finances.krwUnpaidBillion = Number((next.finances.krwUnpaidBillion + cashDue).toFixed(2));
    if (!next.finances.obligations) next.finances.obligations = [];
    next.finances.obligations.push({
      id: `ob-facomp-${pending.signedPlayerId}-${Date.now()}`,
      label: `FA 보상금 (${pending.signedPlayerName} · ${KBO_TEAMS[pending.fromTeamId].shortName})`,
      currency: 'KRW',
      amount: cashDue,
      paidAmount: 0,
    });
  }
  next.finances.compensationPaidBillion = Number(
    ((next.finances.compensationPaidBillion ?? 0) + cashDue).toFixed(2)
  );
  if (cashDue > 0) {
    adjustAiClubFinancesInPlace(next, pending.fromTeamId, cashDue);
  }

  const fromShort = KBO_TEAMS[pending.fromTeamId].shortName;
  const myShort = KBO_TEAMS[next.playerTeamId].shortName;
  const summaryText = `FA ${pending.faGrade}등급 보상 완료: ${fromShort} 구단이 ${
    takenPlayerName
      ? `보상선수 ${takenPlayerName} + 보상금 ${cashDue.toFixed(1)}억 원`
      : `보상선수 미지명 · 금전 보상 ${cashDue.toFixed(1)}억 원`
  } 선택`;

  next.transactionLogs.unshift({
    id: `tx-facomp-${Date.now()}`,
    date: transferDateIso,
    type: '계약',
    teamId: next.playerTeamId,
    summary: autoDeadlineNote ? `[기한 자동제출] ${summaryText}` : summaryText,
    detail: `보호선수 ${compRes.protectedIds.length}/${compRes.pool.protectionLimit}명 제출 · 규정상 자동 제외 ${compRes.pool.autoExempt.length}명 · ${compRes.decisionReason}`,
  });

  if (!next.newsFeed) next.newsFeed = [];
  next.newsFeed.unshift({
    id: `news-facomp-${faCycleSeason}-${pending.signedPlayerId}-${Date.now()}`,
    season: faCycleSeason,
    date: transferDateIso,
    category: '이적·계약',
    headline: takenPlayerName
      ? `[FA 보상 확정] ${fromShort}, ${pending.signedPlayerName} 보상선수로 ${myShort} ${takenPlayerName} 지명 (+${cashDue.toFixed(1)}억)`
      : `[FA 금전 보상] ${fromShort}, ${pending.signedPlayerName} 보상선수 미지명 · 보상금 ${cashDue.toFixed(1)}억 원 선택`,
    body: `${myShort} 구단의 보호선수 ${compRes.protectedIds.length}인 명단 제출(자동 제외 ${compRes.pool.autoExempt.length}명 별도) 결과, ${KBO_TEAMS[pending.fromTeamId].name}가 ${compRes.decisionReason}으로 보상을 확정했습니다.${autoDeadlineNote ? ` (${autoDeadlineNote})` : ''}`,
    teamId: next.playerTeamId,
    isHighlight: true,
  });

  next.pendingFaProtection = null;
  next.updatedAt = new Date().toISOString();
  return {
    takenPlayerName,
    cashPaidBillion: cashDue,
    cashOnlyChosen: compRes.cashOnlyFallback,
    summary: summaryText,
  };
}

export function confirmFaProtectionList(
  career: CareerSave,
  protectedIds: string[]
): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
  takenPlayerName: string | null;
  cashPaidBillion: number;
  cashOnlyChosen: boolean;
  summary: string;
} {
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const res = applyConfirmFaProtectionInPlace(next, protectedIds);
  return {
    nextCareer: next,
    backupSnapshot,
    ...res,
  };
}

/**
 * 사용자 구단 FA 이탈 시 상대 구단 보상 명단에서 보상선수 직접 지명 또는 금전 보상 선택 처리
 */
function applyUserFaCompensationPickInPlace(
  next: CareerSave,
  pendingPickId: string,
  decision: { mode: 'PLAYER'; playerId: string } | { mode: 'CASH_ONLY' },
  dateOverride?: string,
  autoDeadlineNote?: string
): {
  pickedPlayerName: string | null;
  cashReceivedBillion: number;
  cashOnlyChosen: boolean;
  summary: string;
} {
  const list = next.pendingFaCompensationPicks ?? [];
  const idx = list.findIndex((item) => item.id === pendingPickId);
  if (idx < 0) {
    throw new Error('처리할 FA 보상 지명 대기 건을 찾을 수 없습니다.');
  }
  const pickCase = list[idx];
  const transferDateIso = dateOverride ?? getCurrentCareerDate(next).isoDate;
  const acqShort = KBO_TEAMS[pickCase.acquiringTeamId].shortName;
  const myShort = KBO_TEAMS[next.playerTeamId].shortName;

  let pickedPlayerName: string | null = null;
  let cashReceivedBillion = pickCase.cashOnlyBillion;
  let cashOnlyChosen = true;

  if (decision.mode === 'PLAYER') {
    if (!pickCase.unprotectedCandidateIds.includes(decision.playerId)) {
      throw new Error('상대 구단의 보호명단 외 보상 대상 선수가 아닙니다.');
    }
    const target = next.players[decision.playerId];
    if (!target || target.teamId !== pickCase.acquiringTeamId) {
      throw new Error('지명 대상 선수가 이미 소속이 변경되었습니다.');
    }

    const oldTeam = next.teams[pickCase.acquiringTeamId];
    if (oldTeam) {
      const wasInLineup = oldTeam.lineupOrder.includes(target.id);
      oldTeam.lineupOrder = oldTeam.lineupOrder.filter((id) => id !== target.id);
      oldTeam.benchOrder = oldTeam.benchOrder.filter((id) => id !== target.id);
      oldTeam.rotationOrder = oldTeam.rotationOrder.filter((id) => id !== target.id);
      oldTeam.bullpenOrder = oldTeam.bullpenOrder.filter((id) => id !== target.id);
      delete oldTeam.lineupPositions[target.id];
      if (wasInLineup && oldTeam.lineupOrder.length < 9) {
        reconcileTeamLineupPositionsInPlace(next, pickCase.acquiringTeamId);
      }
      if (oldTeam.leadership?.captainPlayerId === target.id) oldTeam.leadership.captainPlayerId = null;
      if (oldTeam.leadership?.actingCaptainPlayerId === target.id) oldTeam.leadership.actingCaptainPlayerId = null;
    }
    if (next.competitiveBalance?.clubs?.[pickCase.acquiringTeamId]?.exceptionPlayerId === target.id) {
      next.competitiveBalance.clubs[pickCase.acquiringTeamId].exceptionPlayerId = null;
    }
    if (next.pendingFaProtection?.protectedIds?.includes(target.id)) {
      next.pendingFaProtection.protectedIds = next.pendingFaProtection.protectedIds.filter((id) => id !== target.id);
    }
    prunePlayerFromPendingFaCompensationPicksInPlace(next, target.id);
    if (next.tradeBlock?.playerIds?.includes(target.id)) {
      next.tradeBlock.playerIds = next.tradeBlock.playerIds.filter((id) => id !== target.id);
    }
    if (next.legendTradeBlockPlayerIds?.includes(target.id)) {
      next.legendTradeBlockPlayerIds = next.legendTradeBlockPlayerIds.filter((id) => id !== target.id);
    }
    if (Array.isArray(next.incomingTradeOffers)) {
      for (const offer of next.incomingTradeOffers) {
        if (
          offer.status === '대기' &&
          (offer.offerPlayerIds.includes(target.id) || offer.requestPlayerIds.includes(target.id))
        ) {
          offer.status = '만료';
        }
      }
    }

    target.teamId = next.playerTeamId;
    const { maxRegistered: pickMaxReg, maxGameDayActive: pickMaxAct } = getKboFirstTeamLimits(next, transferDateIso);
    const myDest1st = Object.values(next.players).filter(
      (pl) => pl.teamId === next.playerTeamId && pl.rosterTier === '1군' && pl.id !== target.id
    );
    const pickWants1st = target.ability >= 71 && !target.injury && myDest1st.length < pickMaxReg;
    target.rosterTier = pickWants1st ? '1군' : '2군';
    target.gameDayActive = pickWants1st && myDest1st.filter((pl) => pl.gameDayActive).length < pickMaxAct;
    syncActingCaptainInPlace(next, pickCase.acquiringTeamId);
    const pickFaCycleSeason =
      next.phase === 'OFFSEASON' && next.offseasonRolledOverSeason !== next.season
        ? next.season + 1
        : next.season;
    target.clubTenureSeasons = 1;
    target.faCompensationTransferredSeason = pickFaCycleSeason;
    target.markedForOffseasonRelease = false;
    target.userTradeBlocked = undefined;
    resetPlayerDissatisfactionOnTransferInPlace(next, target, '트레이드');
    reassignNonConflictingUniformNumber(next, target, next.playerTeamId);
    enforceClubOfficial68CapInPlace(next, next.playerTeamId, [target.id]);
    appendPlayerTeamHistoryInPlace(
      target,
      next.playerTeamId,
      pickFaCycleSeason,
      `${pickCase.signedPlayerName} FA 보상선수`,
      {
        transferDate: transferDateIso,
        moveType: 'FA 보상선수',
        fromTeamId: pickCase.acquiringTeamId,
      }
    );

    const myTeam = next.teams[next.playerTeamId];
    if (myTeam && target.rosterTier === '1군') {
      if (target.role === '투수') myTeam.bullpenOrder.push(target.id);
      else myTeam.benchOrder.push(target.id);
    }

    pickedPlayerName = target.name;
    cashReceivedBillion = pickCase.cashWithPlayerBillion;
    cashOnlyChosen = false;

    recordLeagueAcquisitionInPlace(
      next,
      {
        dedupeKey: `fa-comp-userpick-${pickFaCycleSeason}-${pickCase.signedPlayerId}-${target.id}`,
        season: pickFaCycleSeason,
        date: transferDateIso,
        category: 'FA',
        playerId: target.id,
        playerName: target.name,
        position: target.position,
        previousTeamLabel: `${acqShort} (FA 보상선수)`,
        acquiringTeamId: next.playerTeamId,
        contractAmountLabel: `연봉 ${target.contract.annualSalary.toFixed(1)}억`,
        note: `${pickCase.signedPlayerName}(${pickCase.faGrade}등급) FA 보상선수 지명`,
      },
      { pushNewsAlert: false }
    );
  }

  if (next.finances.cashBalanceBillion !== null) {
    next.finances.cashBalanceBillion = Number(
      (next.finances.cashBalanceBillion + cashReceivedBillion).toFixed(2)
    );
    if (next.finances.cashBalanceBillion >= 0) {
      next.finances.spendingFrozenReason = null;
      next.finances.cumulativeDeficitBillion = 0;
    }
    autoSettleUnpaidObligationsInPlace(next, {
      dateIso: transferDateIso,
      logSummary: false,
    });
  }
  next.finances.seasonRevenueBillion = Number(
    (next.finances.seasonRevenueBillion + cashReceivedBillion).toFixed(2)
  );
  next.finances.compensationReceivedBillion = Number(
    ((next.finances.compensationReceivedBillion ?? 0) + cashReceivedBillion).toFixed(2)
  );
  if (cashReceivedBillion > 0) {
    adjustAiClubFinancesInPlace(next, pickCase.acquiringTeamId, -cashReceivedBillion);
  }

  const summaryText = pickedPlayerName
    ? `FA ${pickCase.faGrade}등급 보상 완료: ${acqShort} ${pickedPlayerName} 보상선수 지명 + 보상금 ${cashReceivedBillion.toFixed(1)}억 원 수령`
    : `FA ${pickCase.faGrade}등급 금전 보상 완료: 보상선수 미지명 · 보상금 ${cashReceivedBillion.toFixed(1)}억 원 수령 (${pickCase.faGrade === 'A' ? '연봉 300%' : '연봉 200%'})`;

  next.transactionLogs.unshift({
    id: `tx-user-facomp-${Date.now()}-${pickCase.id}`,
    date: transferDateIso,
    type: '계약',
    teamId: next.playerTeamId,
    summary: autoDeadlineNote ? `[3일 기한 자동처리] ${summaryText}` : summaryText,
    detail: `${pickCase.signedPlayerName}(${acqShort} 이적) FA 보상 절차 최종 확정`,
  });

  const newsSeason =
    next.phase === 'OFFSEASON' && next.offseasonRolledOverSeason !== next.season
      ? next.season + 1
      : next.season;
  if (!next.newsFeed) next.newsFeed = [];
  next.newsFeed.unshift({
    id: `news-user-facomp-${newsSeason}-${pickCase.id}`,
    season: newsSeason,
    date: transferDateIso,
    category: '이적·계약',
    headline: pickedPlayerName
      ? `[FA 보상 지명 확정] ${myShort}, ${pickCase.signedPlayerName} 보상선수로 ${acqShort} ${pickedPlayerName} 영입 (+${cashReceivedBillion.toFixed(1)}억)`
      : `[FA 금전 보상 확정] ${myShort}, ${pickCase.signedPlayerName} 보상선수 대신 ${cashReceivedBillion.toFixed(1)}억 원 수령`,
    body: `${KBO_TEAMS[next.playerTeamId].name}가 ${acqShort} 구단이 제출한 보호선수 ${pickCase.protectionLimit}인 외 명단을 검토해 ${
      pickedPlayerName
        ? `${pickedPlayerName} 지명 및 보상금 ${cashReceivedBillion.toFixed(1)}억 원 수령`
        : `보상선수 없이 금전 보상 ${cashReceivedBillion.toFixed(1)}억 원 수령`
    }을 확정했습니다.${autoDeadlineNote ? ` (${autoDeadlineNote})` : ''}`,
    teamId: next.playerTeamId,
    isHighlight: true,
  });

  next.pendingFaCompensationPicks = list.filter((item) => item.id !== pendingPickId);
  next.updatedAt = new Date().toISOString();
  return {
    pickedPlayerName,
    cashReceivedBillion,
    cashOnlyChosen,
    summary: summaryText,
  };
}

export function resolveUserFaCompensationPick(
  career: CareerSave,
  pendingPickId: string,
  decision: { mode: 'PLAYER'; playerId: string } | { mode: 'CASH_ONLY' }
): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
  pickedPlayerName: string | null;
  cashReceivedBillion: number;
  cashOnlyChosen: boolean;
  summary: string;
} {
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const res = applyUserFaCompensationPickInPlace(next, pendingPickId, decision);
  return { nextCareer: next, backupSnapshot, ...res };
}

/**
 * 3일 기한이 만료된 미처리 FA 보호명단 제출 / 보상선수 지명 건 자동 처리 (캘린더 진행·시즌 전환 시 호출)
 */
export function processExpiredFaCompensationDeadlinesInPlace(
  career: CareerSave,
  currentIsoDate: string,
  forceAll = false
): string[] {
  const resolvedNotices: string[] = [];

  if (career.pendingFaProtection) {
    const deadline = career.pendingFaProtection.submissionDeadlineDate;
    if (forceAll || (deadline && currentIsoDate > deadline)) {
      const faCycleSeason =
        career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season
          ? career.season + 1
          : career.season;
      const pool = buildTeamFaProtectionPool(career, career.playerTeamId, {
        faSeason: faCycleSeason,
        signedPlayerId: career.pendingFaProtection.signedPlayerId,
        grade: career.pendingFaProtection.faGrade,
      });
      const autoProtected = pool.selectableEligible
        .slice(0, pool.protectionLimit)
        .map((p) => p.id);
      const res = applyConfirmFaProtectionInPlace(
        career,
        autoProtected,
        currentIsoDate,
        '3일 제출 기한 도과로 AI 추천 보호명단 자동 제출'
      );
      resolvedNotices.push(res.summary);
    }
  }

  const pendingPicks = [...(career.pendingFaCompensationPicks ?? [])];
  for (const item of pendingPicks) {
    if (!forceAll && item.pickDeadlineDate && currentIsoDate <= item.pickDeadlineDate) {
      continue;
    }
    const candidates = item.unprotectedCandidateIds
      .map((id) => career.players[id])
      .filter((p): p is Player => Boolean(p && p.teamId === item.acquiringTeamId));
    const aiChoice = evaluateAiCompensationDecision(
      career,
      career.playerTeamId,
      candidates,
      item.previousAnnualSalaryBillion,
      item.faGrade
    );
    const decision =
      aiChoice.mode === 'PLAYER' && aiChoice.chosenPlayer
        ? ({ mode: 'PLAYER', playerId: aiChoice.chosenPlayer.id } as const)
        : ({ mode: 'CASH_ONLY' } as const);
    const res = applyUserFaCompensationPickInPlace(
      career,
      item.id,
      decision,
      currentIsoDate,
      '3일 지명 기한 도과로 AI 최적 평가 기준 자동 선택'
    );
    resolvedNotices.push(res.summary);
  }

  return resolvedNotices;
}

// =============================================================================
// 10. AGENT NEGOTIATION & COMPETITIVE SIGNING (#6, #23, #33)
// =============================================================================
export function evaluatePlayerContractAcceptance(
  career: CareerSave,
  player: Player,
  offerTotalBillion: number,
  offerYears: number,
  fairTotalBillion: number,
  fairYearsOverride?: number
): { accepted: boolean; reason: string; rivalTeamId?: TeamId; competingBidBillion?: number } {
  ensureDeepFranchiseState(career);
  const diff = DIFFICULTY_CONFIG[career.difficulty ?? '어려움'] ?? DIFFICULTY_CONFIG['어려움'];
  const agent = player.agent ?? buildPlayerAgent(player);
  const standings = computeStandings(career.gamesLedger, getActiveTeamIds(career));
  const myRank = standings.find((r) => r.teamId === career.playerTeamId)?.rank ?? 5;
  const bigMarkets: TeamId[] = ['LG', '두산', '삼성', '롯데', 'KIA', '한화', 'SSG'];
  const isMyBigMarket = bigMarkets.includes(career.playerTeamId);

  const awardDemand = getAwardSalaryDemandMultiplier(player);
  const estimatedFairYears =
    fairYearsOverride && fairYearsOverride >= 1
      ? fairYearsOverride
      : player.age >= 36
      ? 2
      : player.age >= 34
      ? 2
      : player.ability >= 84
      ? 5
      : player.ability >= 78
      ? 4
      : 3;
  const fairAav = fairTotalBillion / Math.max(1, estimatedFairYears);
  const requiredTotal =
    fairTotalBillion * agent.greedFactor * diff.agentSelectivity * awardDemand.multiplier;
  const requiredAav =
    fairAav * agent.greedFactor * (0.94 + (diff.agentSelectivity - 1) * 0.55) * awardDemand.multiplier;
  const offerAav = offerTotalBillion / Math.max(1, offerYears);
  const moneyRatio = Math.min(
    offerTotalBillion / Math.max(1, requiredTotal),
    (offerAav / Math.max(0.5, requiredAav)) * 1.06
  );

  // 정상급/초특급/일반 FA 선수의 비현실적 저가·연수 늘리기(저AAV) 후려치기 제안 원천 거절
  const isTopStar = player.ability >= 84 || fairTotalBillion >= 110;
  const isCoreStarter = player.ability >= 78 || fairTotalBillion >= 40;
  const hardAavFloorRatio = isTopStar ? 0.88 : isCoreStarter ? 0.85 : 0.82;
  const hardTotalFloorRatio = isTopStar ? 0.84 : isCoreStarter ? 0.78 : 0.72;
  const isOfficialFaMarketPlayer =
    !player.releasedAfter2026 &&
    (player.rosterTier === 'FA' || Boolean(player.contract.isFAEligible));
  if (isOfficialFaMarketPlayer && offerAav < 1.8) {
    return {
      accepted: false,
      reason: `[${agent.agency} ${agent.name} · ${agent.persona}] KBO 공식 FA 시장 최저 기준(연평균 1.8억 원 이상)에 미달하는 제안(${offerYears}년 ${offerTotalBillion.toFixed(1)}억 · 연평균 ${offerAav.toFixed(2)}억)은 수락할 수 없습니다.`,
    };
  }
  const minRequiredAavBillion = Number((fairAav * hardAavFloorRatio).toFixed(2));
  if (offerAav < minRequiredAavBillion) {
    return {
      accepted: false,
      reason: `[${agent.agency} ${agent.name} · ${agent.persona}] 연평균(AAV) 기준 최소 ${minRequiredAavBillion.toFixed(1)}억 원 이상이 필요합니다. 계약 기간만 늘린 저연봉 제안(${offerYears}년 ${offerTotalBillion.toFixed(1)}억 · 연평균 ${offerAav.toFixed(2)}억)은 수락할 수 없습니다.`,
    };
  }
  if (offerTotalBillion < fairTotalBillion * hardTotalFloorRatio) {
    return {
      accepted: false,
      reason: `[${agent.agency} ${agent.name} · ${agent.persona}] ${
        isTopStar
          ? `리그 최정상급 프랜차이즈 가치(예상 약 ${fairTotalBillion.toFixed(1)}억 원 · 연평균 ${fairAav.toFixed(1)}억)에 크게 못 미치는 저평가 제안은 수락할 수 없습니다.`
          : `시장 적정 가치(예상 약 ${fairTotalBillion.toFixed(1)}억 원 · 연평균 ${fairAav.toFixed(1)}억) 대비 보장 총액이 지나치게 낮아 제안을 정중히 거절했습니다.`
      }`,
    };
  }
  // 초특급 FA에게 연평균이 압도적이지 않은 초단기(1~3년) 제안도 거절
  if (fairTotalBillion >= 180 && offerYears <= 3 && offerTotalBillion < fairTotalBillion * 0.96 && offerAav < 52) {
    return {
      accepted: false,
      reason: `[${agent.agency} ${agent.name} · ${agent.persona}] 초특급 프랜차이즈 선수에게 ${offerYears}년 단기 계약은 장기 보장 기준에 미달해 거절했습니다. (최소 4~6년 이상 보장 계약 권장)`,
    };
  }

  let preferenceScore = moneyRatio * 75;
  // 직전 시즌 한국시리즈 우승 구단(디펜딩 챔피언) FA 선호도 소폭 보너스 (#18)
  const defendingChamp = getDefendingChampionTeamId(career);
  if (defendingChamp && defendingChamp === career.playerTeamId) {
    preferenceScore += 5;
  }
  if (agent.prefersContender) {
    preferenceScore += myRank <= 4 ? 10 : myRank >= 8 ? -14 : -3;
  }
  if (agent.prefersBigMarket) {
    preferenceScore += isMyBigMarket ? 7 : -9;
  }
  if (agent.persona === '장기보장 선호' && player.age < 35) {
    preferenceScore += offerYears >= 4 ? 10 : offerYears <= 2 ? -12 : 0;
  }
  if (player.teamId === career.playerTeamId) {
    preferenceScore += (agent.loyaltyScore - 50) * 0.25;
  }
  if (agent.prefersPlayingTime) {
    const samePosBetter = Object.values(career.players).filter(
      (x) =>
        x.teamId === career.playerTeamId &&
        x.id !== player.id &&
        x.rosterTier === '1군' &&
        x.position === player.position &&
        x.ability > player.ability + 2
    ).length;
    if (samePosBetter > 0) preferenceScore -= 12;
  }

  // Deterministic rival bidding competition for star players (#6)
  const h = stableHash(`${career.season}-${player.id}-${Math.round(offerTotalBillion * 10)}-${offerYears}`);
  const rivalCandidates = getActiveTeamIds(career).filter((t) => t !== career.playerTeamId);
  const rivalTeamId = rivalCandidates[h % rivalCandidates.length];
  const rivalOutbid =
    player.ability >= 81 && diff.rivalAggressiveness >= 1.1 && (h % 100) < Math.round(28 * diff.rivalAggressiveness);

  if (rivalOutbid && moneyRatio < 1.15) {
    const competingBidBillion = Number((offerTotalBillion * (1.06 + (h % 8) * 0.01)).toFixed(1));
    return {
      accepted: false,
      rivalTeamId,
      competingBidBillion,
      reason: `[${agent.agency} ${agent.name} · ${agent.persona}] ${rivalTeamId} 구단이 총액 ${competingBidBillion}억 원 규모의 경쟁 조건을 제시했습니다. 조건 상향 또는 장기 보장이 필요합니다.`,
    };
  }

  if (preferenceScore < 72) {
    const cause =
      agent.prefersContender && myRank >= 7
        ? '우승권 전력을 최우선으로 고려하고 있어'
        : agent.persona === '장기보장 선호' && player.age < 35 && offerYears < 3
        ? '최소 3년 이상 장기 보장 조건을 원해'
        : !isMyBigMarket && agent.prefersBigMarket
        ? '수도권·대형 시장 구단 이적을 선호해'
        : `시장 기대 총액(약 ${requiredTotal.toFixed(1)}억 원)에 미치지 못해`;
    return {
      accepted: false,
      reason: `[${agent.agency} ${agent.name} · ${agent.persona}] 선수가 ${cause} 이번 제안을 정중히 거절했습니다.`,
    };
  }

  return {
    accepted: true,
    reason: `[${agent.agency} ${agent.name}] 제안 조건(${offerYears}년 총액 ${offerTotalBillion.toFixed(1)}억 원)에 만족하여 계약에 합의했습니다.`,
  };
}

// =============================================================================
// 11. TRADE DEADLINE, APPROVAL AUDIT & UNIFORM REASSIGNMENT (#17, #29, #30, #32, #33)
// =============================================================================
export function enforceClubOfficial68CapInPlace(
  career: CareerSave,
  teamId: TeamId,
  protectedPlayerIds?: Iterable<string>
): number {
  const protectedSet = new Set(protectedPlayerIds ?? []);
  const official = Object.values(career.players).filter(
    (pl) =>
      pl.teamId === teamId &&
      (pl.rosterTier === '1군' || pl.rosterTier === '2군') &&
      !isMilitaryServing(pl.militaryStatus)
  );
  if (official.length <= 68) return 0;
  const overflow = official.length - 68;
  const trimCands = official
    .filter(
      (pl) =>
        pl.rosterTier === '2군' &&
        pl.category === '국내' &&
        !protectedSet.has(pl.id) &&
        !pl.overseasTrainingLocation
    )
    .sort((a, b) => a.ability + a.potential * 0.4 - (b.ability + b.potential * 0.4));
  let demoted = 0;
  for (const dp of trimCands.slice(0, overflow)) {
    dp.rosterTier = '육성';
    dp.gameDayActive = false;
    reassignNonConflictingUniformNumber(career, dp, teamId);
    demoted += 1;
  }
  return demoted;
}

export function reassignNonConflictingUniformNumber(
  career: CareerSave,
  player: Player,
  destTeamId: TeamId
): number {
  const retired = new Set<number>([
    ...(REAL_KBO_RETIRED_NUMBERS[destTeamId] ?? []),
    ...(career.leagueHistory?.retiredNumbers ?? [])
      .filter((r) => r.teamId === destTeamId)
      .map((r) => r.number),
    ...(career.retirementCeremonies ?? [])
      .filter((c) => c.teamId === destTeamId && c.numberRetired && typeof c.uniformNumber === 'number')
      .map((c) => c.uniformNumber!),
  ]);
  const used = new Set<number>(
    Object.values(career.players)
      .filter(
        (x) =>
          x.teamId === destTeamId &&
          x.id !== player.id &&
          x.rosterTier !== '은퇴' &&
          x.rosterTier !== '해외이적' &&
          x.rosterTier !== 'FA' &&
          x.rosterTier !== '제외후보' &&
          x.uniformNumber !== undefined
      )
      .map((x) => x.uniformNumber!)
  );

  const prevNum = player.uniformNumber;
  const isDevTier = player.rosterTier === '육성';
  const prevNumValidForTier =
    prevNum !== undefined &&
    (isDevTier ? prevNum >= 100 && prevNum <= 149 : prevNum >= 0 && prevNum <= 99);
  if (
    prevNumValidForTier &&
    !retired.has(prevNum!) &&
    !used.has(prevNum!)
  ) {
    player.uniformChangeNote = undefined;
    return prevNum!;
  }

  const start = player.rosterTier === '육성' ? 101 : 1;
  const end = player.rosterTier === '육성' ? 140 : 99;
  for (let n = start; n <= end; n++) {
    if (!retired.has(n) && !used.has(n)) {
      player.uniformNumber = n;
      if (prevNum !== undefined && prevNum !== n) {
        const reason = retired.has(prevNum) ? '영구결번' : '기존 선수 중복';
        player.uniformChangeNote = `#${prevNum} → #${n} (${destTeamId} ${reason} 자동 재배정)`;
      }
      return n;
    }
  }
  // 1~99가 모두 사용 중인 경우 0번 → 100~250번 순으로 충돌 없는 번호 배정 (#99 중복 충돌 방지)
  const fallbackPool = [0, ...Array.from({ length: 151 }, (_, i) => 100 + i)];
  for (const n of fallbackPool) {
    if (!retired.has(n) && !used.has(n)) {
      player.uniformNumber = n;
      if (prevNum !== undefined && prevNum !== n) {
        player.uniformChangeNote = `#${prevNum} → #${n} (${destTeamId} 중복 자동 재배정)`;
      }
      return n;
    }
  }
  return prevNum ?? 0;
}

export function changePlayerUniformNumber(
  career: CareerSave,
  playerId: string,
  newNumber: number
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  ensureDeepFranchiseState(next);
  const p = next.players[playerId];
  if (!p || p.teamId !== next.playerTeamId) {
    throw new Error('우리 구단 선수만 등번호를 변경할 수 있습니다.');
  }
  const minNum = p.rosterTier === '육성' ? 100 : 0;
  const maxNum = p.rosterTier === '육성' ? 149 : 99;
  if (!Number.isInteger(newNumber) || newNumber < minNum || newNumber > maxNum) {
    throw new Error(`등번호는 ${minNum}~${maxNum} 범위의 정수로 입력해야 합니다.`);
  }
  const retired = new Set<number>([
    ...(REAL_KBO_RETIRED_NUMBERS[next.playerTeamId] ?? []),
    ...(next.leagueHistory?.retiredNumbers ?? [])
      .filter((r) => r.teamId === next.playerTeamId)
      .map((r) => r.number),
  ]);
  if (retired.has(newNumber)) {
    throw new Error(`#${newNumber}번은 구단 영구결번으로 지정되어 배정할 수 없습니다.`);
  }
  const duplicate = Object.values(next.players).find(
    (x) =>
      x.teamId === next.playerTeamId &&
      x.id !== p.id &&
      x.rosterTier !== '은퇴' &&
      x.rosterTier !== '해외이적' &&
      x.rosterTier !== 'FA' &&
      x.rosterTier !== '제외후보' &&
      x.uniformNumber === newNumber
  );
  if (duplicate) {
    throw new Error(`#${newNumber}번은 이미 ${duplicate.name} 선수가 사용 중입니다.`);
  }
  const prevNum = p.uniformNumber;
  p.uniformNumber = newNumber;
  next.transactionLogs.unshift({
    id: `tx-num-${Date.now()}`,
    date: getCurrentCareerDate(next).isoDate,
    type: '엔트리',
    teamId: next.playerTeamId,
    summary: `등번호 변경: ${p.name} (#${prevNum ?? '미배정'} → #${newNumber})`,
  });
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export function getAvailableUniformNumbers(career: CareerSave, playerId: string): number[] {
  const p = career.players[playerId];
  if (!p) return [];
  const tid = p.teamId;
  const minNum = p.rosterTier === '육성' ? 100 : 0;
  const maxNum = p.rosterTier === '육성' ? 149 : 99;
  const blocked = new Set<number>([
    ...(REAL_KBO_RETIRED_NUMBERS[tid] ?? []),
    ...(career.leagueHistory?.retiredNumbers ?? [])
      .filter((r) => r.teamId === tid)
      .map((r) => r.number),
  ]);
  for (const x of Object.values(career.players)) {
    if (
      x.teamId === tid &&
      x.id !== p.id &&
      x.rosterTier !== '은퇴' &&
      x.rosterTier !== '해외이적' &&
      x.rosterTier !== 'FA' &&
      x.rosterTier !== '제외후보' &&
      x.uniformNumber !== undefined
    ) {
      blocked.add(x.uniformNumber);
    }
  }
  const available: number[] = [];
  for (let n = minNum; n <= maxNum; n++) {
    if (!blocked.has(n)) available.push(n);
  }
  return available;
}

export interface TradeWindowStatus {
  isOpen: boolean;
  currentIsoDate: string;
  deadlineIsoDate: string;
  daysUntilDeadline: number;
  isDeadlineApproaching: boolean; // D-14 ~ D-0
  isDeadlineWeek: boolean; // D-7 ~ D-0
  isDeadlineUrgent: boolean; // D-3 ~ D-0
  statusLabel: string;
  detailText: string;
}

function diffIsoDays(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 0;
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

function addOneDayIso(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/**
 * 실제 시즌 일정(career.schedule)에서 7월 31일(포함)까지 배정된 총 경기 수를 계산합니다.
 * - 우천 취소/일정 밀림과 무관하게 7월 31일 이전(예: 100G·7월 24일)에 조기 마감되는 오류를 방지합니다.
 */
export function getScheduleTradeDeadlineRound(career: CareerSave): number {
  const deadlineIsoDate = `${career.season}-07-31`;
  if (!Array.isArray(career.schedule) || career.schedule.length === 0) {
    return Math.max(106, career.tradeDeadlineRound ?? 106);
  }
  let count = 0;
  for (const s of career.schedule) {
    for (const d of s.dates ?? []) {
      if (d <= deadlineIsoDate) count += 1;
    }
  }
  return count > 0 ? count : Math.max(106, career.tradeDeadlineRound ?? 106);
}

/**
 * KBO 공식 트레이드 기간 판정:
 * - 트레이드 가능 기간: 한국시리즈 종료 다음 날(오프시즌 개시) ~ 다음 해 7월 31일 (7월 31일 당일 포함)
 * - 트레이드 금지 기간: 8월 1일 ~ 한국시리즈 종료일 (정규시즌 8/1~종료 + 포스트시즌 전체)
 */
export function getTradeWindowStatus(career: CareerSave, overrideIsoDate?: string): TradeWindowStatus {
  const currentIsoDate = overrideIsoDate ?? getCurrentCareerDate(career).isoDate;
  const season = career.season;
  const deadlineYear =
    career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== season ? season + 1 : season;
  const deadlineIsoDate = `${deadlineYear}-07-31`;

  // 1) 포스트시즌 기간(한국시리즈 종료일까지): 전면 금지
  if (career.phase === 'POSTSEASON') {
    return {
      isOpen: false,
      currentIsoDate,
      deadlineIsoDate: `${season + 1}-07-31`,
      daysUntilDeadline: 0,
      isDeadlineApproaching: false,
      isDeadlineWeek: false,
      isDeadlineUrgent: false,
      statusLabel: '트레이드 시장 폐쇄',
      detailText: '트레이드 금지 기간 (8월 1일 ~ 한국시리즈 종료일) · 한국시리즈 종료 다음 날 자동 재개방',
    };
  }

  // 2) 오프시즌(한국시리즈 종료 다음 날 ~) 및 개막 준비 기간: 개방 (차기 7월 31일까지)
  if (career.phase !== 'REGULAR_SEASON') {
    const days = Math.max(0, diffIsoDays(currentIsoDate, deadlineIsoDate));
    return {
      isOpen: true,
      currentIsoDate,
      deadlineIsoDate,
      daysUntilDeadline: days,
      isDeadlineApproaching: days <= 14,
      isDeadlineWeek: days <= 7,
      isDeadlineUrgent: days <= 3,
      statusLabel: '트레이드 시장 개방',
      detailText: `가능 기간: 한국시리즈 종료 다음 날 ~ ${deadlineYear}년 7월 31일 (마감까지 D-${days})`,
    };
  }

  // 3) 정규시즌: 실제 달력 날짜 기준 7월 31일(포함)까지 개방, 8월 1일부터 전면 금지
  //    (우천 취소 등으로 경기 수와 시리즈 인덱스가 달라져도 7월 31일 이전에 조기 마감하지 않음)
  const noScheduleFallbackClosed =
    !overrideIsoDate &&
    (!Array.isArray(career.schedule) || career.schedule.length === 0) &&
    career.gamesPlayed > getScheduleTradeDeadlineRound(career);

  const daysUntil = diffIsoDays(currentIsoDate, deadlineIsoDate);
  if (daysUntil < 0 || noScheduleFallbackClosed) {
    return {
      isOpen: false,
      currentIsoDate,
      deadlineIsoDate,
      daysUntilDeadline: 0,
      isDeadlineApproaching: false,
      isDeadlineWeek: false,
      isDeadlineUrgent: false,
      statusLabel: '트레이드 시장 폐쇄',
      detailText: `트레이드 금지 기간 (${season}년 8월 1일 ~ 한국시리즈 종료일) · 한국시리즈 종료 다음 날 자동 재개방`,
    };
  }

  return {
    isOpen: true,
    currentIsoDate,
    deadlineIsoDate,
    daysUntilDeadline: daysUntil,
    isDeadlineApproaching: daysUntil <= 14,
    isDeadlineWeek: daysUntil <= 7,
    isDeadlineUrgent: daysUntil <= 3,
    statusLabel: daysUntil === 0 ? '트레이드 마감 당일' : '트레이드 시장 개방',
    detailText:
      daysUntil === 0
        ? `오늘(${season}년 7월 31일) KBO 트레이드 최종 마감! 미체결 제안은 자정(8월 1일) 자동 취소됩니다.`
        : `가능 기간: ${season}년 7월 31일까지 (마감까지 D-${daysUntil}) · 8월 1일부터 금지`,
  };
}

/**
 * 정규시즌 진행 중 트레이드 마감 7일 전 / 3일 전 / 당일 알림 및 8월 1일 미체결 제안 자동 취소를 처리합니다.
 */
export function processTradeWindowLifecycleInPlace(
  career: CareerSave,
  dateStr?: string
): { alerts: string[]; cancelledCount: number } {
  ensureDeepFranchiseState(career);
  if (!career.tradeDeadlineAlertsSent) career.tradeDeadlineAlertsSent = [];
  if (!career.newsFeed) career.newsFeed = [];

  const status = getTradeWindowStatus(career, dateStr);
  const alerts: string[] = [];
  let cancelledCount = 0;

  if (career.phase !== 'REGULAR_SEASON') {
    return { alerts, cancelledCount };
  }

  const season = career.season;
  const sent = new Set(career.tradeDeadlineAlertsSent);

  // 1) 트레이드 마감 7일 전 / 3일 전 / 당일 알림
  if (status.isOpen) {
    const d7Key = `${season}-D7`;
    const d3Key = `${season}-D3`;
    const d0Key = `${season}-D0`;

    if (status.daysUntilDeadline <= 7 && status.daysUntilDeadline > 3 && !sent.has(d7Key)) {
      sent.add(d7Key);
      const msg = `[트레이드 마감 D-7] ${season} KBO 트레이드 마감(7월 31일)까지 7일 남았습니다.`;
      alerts.push(msg);
      career.newsFeed.unshift({
        id: `news-trade-dl-d7-${season}`,
        season,
        date: status.currentIsoDate,
        category: '이적·계약',
        headline: `[트레이드 마감 7일 전] ${season} KBO 트레이드 시장 마감 임박 (7월 31일 종료)`,
        body: `7월 31일 트레이드 마감을 1주일 앞두고 상위권 구단의 즉시전력감 보강과 하위권 구단의 유망주·지명권 확보 움직임이 본격화되고 있습니다.`,
        teamId: career.playerTeamId,
        isHighlight: true,
      });
    }

    if (status.daysUntilDeadline <= 3 && status.daysUntilDeadline > 0 && !sent.has(d3Key)) {
      sent.add(d3Key);
      const msg = `[트레이드 마감 D-3] ${season} KBO 트레이드 마감(7월 31일)까지 3일 남았습니다.`;
      alerts.push(msg);
      career.newsFeed.unshift({
        id: `news-trade-dl-d3-${season}`,
        season,
        date: status.currentIsoDate,
        category: '이적·계약',
        headline: `[트레이드 마감 3일 전] 각 구단 단장실 막판 대형 협상 가속`,
        body: `KBO 트레이드 마감까지 단 3일 남았습니다. 8월 1일부터 한국시리즈 종료일까지 모든 구단의 트레이드가 전면 금지됩니다.`,
        teamId: career.playerTeamId,
        isHighlight: true,
      });
    }

    if (status.daysUntilDeadline === 0 && !sent.has(d0Key)) {
      sent.add(d0Key);
      const msg = `[트레이드 마감 당일] 오늘(${season}-07-31) KBO 트레이드 최종 마감일입니다.`;
      alerts.push(msg);
      career.newsFeed.unshift({
        id: `news-trade-dl-d0-${season}`,
        season,
        date: status.currentIsoDate,
        category: '이적·계약',
        headline: `[트레이드 마감 당일] ${season}년 7월 31일 KBO 트레이드 최종 마감`,
        body: `오늘이 올 시즌 마지막 트레이드 가능일입니다. 마감일까지 체결되지 않은 모든 트레이드 제안은 8월 1일 자동 취소됩니다.`,
        teamId: career.playerTeamId,
        isHighlight: true,
      });
    }
  } else {
    // 2) 8월 1일 이후 트레이드 금지 기간 진입 -> 미체결 제안 전면 자동 취소
    for (const offer of career.incomingTradeOffers ?? []) {
      if (offer.status === '대기') {
        offer.status = '만료';
        offer.reason = `${offer.reason} (7월 31일 트레이드 마감 경과로 자동 취소)`;
        cancelledCount += 1;
      }
    }

    const closedKey = `${season}-CLOSED`;
    if (!sent.has(closedKey)) {
      sent.add(closedKey);
      const msg = `[트레이드 시장 폐쇄] 8월 1일 트레이드 금지 기간 돌입${cancelledCount > 0 ? ` · 미체결 제안 ${cancelledCount}건 자동 취소` : ''}`;
      alerts.push(msg);
      career.newsFeed.unshift({
        id: `news-trade-closed-${season}`,
        season,
        date: status.currentIsoDate,
        category: '이적·계약',
        headline: `[트레이드 시장 폐쇄] ${season} KBO 트레이드 마감 종료 — 한국시리즈 종료일까지 금지`,
        body: `${season}년 8월 1일부로 트레이드 금지 기간에 돌입해 사용자와 AI 구단 모두 트레이드 제안 및 체결이 불가능합니다.${
          cancelledCount > 0 ? ` 마감까지 체결되지 않은 트레이드 제안 ${cancelledCount}건은 자동 취소되었습니다.` : ''
        } 시장은 한국시리즈 종료 다음 날 자동 재개방됩니다.`,
        teamId: career.playerTeamId,
        isHighlight: true,
      });
    }
  }

  career.tradeDeadlineAlertsSent = Array.from(sent);
  return { alerts, cancelledCount };
}

/**
 * 한국시리즈 종료 다음 날 트레이드 시장 자동 재개방 처리
 */
export function notifyTradeMarketReopenedAfterKoreanSeriesInPlace(
  career: CareerSave,
  koreanSeriesEndIsoDate: string
): string {
  ensureDeepFranchiseState(career);
  if (!career.tradeDeadlineAlertsSent) career.tradeDeadlineAlertsSent = [];
  if (!career.newsFeed) career.newsFeed = [];

  const reopenDate = addOneDayIso(koreanSeriesEndIsoDate);
  const reopenKey = `${career.season}-REOPENED`;
  if (!career.tradeDeadlineAlertsSent.includes(reopenKey)) {
    career.tradeDeadlineAlertsSent.push(reopenKey);
    career.newsFeed.unshift({
      id: `news-trade-reopen-${career.season}`,
      season: career.season + 1,
      date: reopenDate,
      category: '이적·계약',
      headline: `[트레이드 시장 자동 재개방] 한국시리즈 종료 다음 날(${reopenDate}) 스토브리그 트레이드 개시`,
      body: `한국시리즈 종료 다음 날을 기점으로 KBO 전 구단 트레이드 시장이 자동 재개방되었습니다. 차기 시즌(${career.season + 1}년) 7월 31일까지 트레이드가 가능합니다.`,
      teamId: career.playerTeamId,
      isHighlight: true,
    });
  }
  return reopenDate;
}

/**
 * 당해 연도 신인 등록 보호 기간(정규시즌 30경기 미만) 여부 판정
 * - 반드시 입단/지명 연도(acquisitionInfo.draftYear ?? draftYear)가 당해 시즌(career.season) 이상인
 *   실제 해당 연도 입단 신인에게만 적용 (2군 체류 다년차 드래프트 선수의 오탐 차단)
 */
export function isCurrentSeasonRookieTradeProtected(
  career: Pick<CareerSave, 'season' | 'phase' | 'gamesPlayed'>,
  p: Pick<
    Player,
    | 'rookieInfo'
    | 'acquisitionInfo'
    | 'draftYear'
    | 'serviceYears'
    | 'v18SourceId'
    | 'historicalSeasons'
  >
): boolean {
  // 오프시즌·개막 전 온보딩 단계(정규/포스트시즌 외 모든 단계) 및 정규시즌 개막 후 30경기 미만까지 당해 연도 신인 트레이드 보호
  const inProtectedWindow =
    (career.phase !== 'REGULAR_SEASON' && career.phase !== 'POSTSEASON') ||
    (career.phase === 'REGULAR_SEASON' && career.gamesPlayed < 30);
  if (!inProtectedWindow) {
    return false;
  }
  if ((p.serviceYears ?? 0) > 0) {
    return false;
  }
  const draftYear = p.acquisitionInfo?.draftYear ?? p.draftYear;
  if (typeof draftYear === 'number' && draftYear > 0) {
    return draftYear >= career.season && Boolean(p.rookieInfo || p.acquisitionInfo?.type === '드래프트');
  }
  // 레거시 세이브(draftYear 누락) 폴백: 이전 시즌 1군 기록이 있으면 해당 연도 신인이 아님
  if (
    (p.historicalSeasons ?? []).some(
      (h) => typeof h.season === 'number' && h.season < career.season
    )
  ) {
    return false;
  }
  if (p.v18SourceId?.startsWith('D2027-')) {
    return career.season <= 2027;
  }
  return Boolean(p.rookieInfo);
}

export function validateTradeCompliance(
  career: CareerSave,
  params: {
    targetTeamId: TeamId;
    myPlayerIds: string[];
    theirPlayerIds: string[];
    draftPickRound?: number | null;
    receiveDraftPickRound?: number | null;
    giveDraftPicks?: TradeDraftPickAsset[];
    receiveDraftPicks?: TradeDraftPickAsset[];
  }
): { valid: boolean; reason?: string } {
  ensureDeepFranchiseState(career);
  const tradeWindow = getTradeWindowStatus(career);

  // KBO 공식 트레이드 금지 기간 (8월 1일 ~ 한국시리즈 종료일) 차단
  if (!tradeWindow.isOpen) {
    return {
      valid: false,
      reason:
        career.phase === 'POSTSEASON'
          ? '포스트시즌 기간(한국시리즈 종료일까지)에는 모든 구단의 트레이드가 금지됩니다. 한국시리즈 종료 다음 날 자동 재개방됩니다.'
          : `KBO 트레이드 금지 기간(8월 1일 ~ 한국시리즈 종료일)입니다. 트레이드 시장은 한국시리즈 종료 다음 날 자동 재개방됩니다.`,
    };
  }

  // #30 & #33: Self-trade, duplicate IDs, draft pick ownership & player eligibility audit
  if (params.targetTeamId === career.playerTeamId) {
    return { valid: false, reason: '자기 구단과는 트레이드를 진행할 수 없습니다.' };
  }
  if (
    new Set(params.myPlayerIds).size !== params.myPlayerIds.length ||
    new Set(params.theirPlayerIds).size !== params.theirPlayerIds.length
  ) {
    return { valid: false, reason: '중복된 선수 ID가 포함된 트레이드 제안은 처리할 수 없습니다.' };
  }
  const allMy = params.myPlayerIds.map((id) => career.players[id]).filter(Boolean);
  const allTheir = params.theirPlayerIds.map((id) => career.players[id]).filter(Boolean);
  if (allMy.length !== params.myPlayerIds.length || allTheir.length !== params.theirPlayerIds.length) {
    return { valid: false, reason: '유효하지 않거나 이미 타 구단에 계약된 선수가 포함되어 있습니다.' };
  }

  for (const p of [...allMy, ...allTheir]) {
    if (p.userTradeBlocked && p.teamId === career.playerTeamId) {
      return {
        valid: false,
        reason: `${p.name} 선수는 단장이 트레이드 불가로 설정한 선수입니다. 해제 후 트레이드를 진행해 주세요.`,
      };
    }
    if (
      p.rosterTier === '은퇴' ||
      p.rosterTier === '해외이적' ||
      p.rosterTier === 'FA' ||
      p.rosterTier === '제외후보' ||
      p.rosterTier === '육성'
    ) {
      return {
        valid: false,
        reason: `${p.name} 선수는 현재 ${p.rosterTier} 상태라 KBO 규정상 트레이드할 수 없습니다.`,
      };
    }
    if (isMilitaryServing(p.militaryStatus)) {
      return { valid: false, reason: `${p.name} 선수는 상무 피닉스 군 복무 중이라 트레이드 불가 대상입니다.` };
    }
    if (p.overseasTrainingLocation) {
      return { valid: false, reason: `${p.name} 선수는 현재 ${p.overseasTrainingLocation} 해외연수 중이라 트레이드할 수 없습니다.` };
    }
    if (p.injury) {
      return { valid: false, reason: `${p.name} 선수는 현재 부상 중이라 트레이드할 수 없습니다.` };
    }
    if (p.nationalTeamDuty && career.gamesPlayed < p.nationalTeamDuty.endRound) {
      return { valid: false, reason: `${p.name} 선수는 국가대표 소집 중이라 트레이드 승인이 보류됩니다.` };
    }
    if (typeof p.signedAsFaSeason === 'number' && p.signedAsFaSeason >= career.season) {
      return { valid: false, reason: `${p.name} 선수는 당해·신규 FA 계약 선수로 KBO 규정상 1년간 트레이드가 제한됩니다.` };
    }
    if (isCurrentSeasonRookieTradeProtected(career, p)) {
      return { valid: false, reason: `${p.name} 선수는 당해 연도 신인 등록 보호 기간 중이라 트레이드가 제한됩니다.` };
    }
    if (p.category !== '국내') {
      return { valid: false, reason: `외국인·아시아쿼터 선수(${p.name})는 KBO 규정상 트레이드 대상이 아닙니다.` };
    }
  }

  // #33: Ownership double-check
  const notMine = allMy.filter((p) => p.teamId !== career.playerTeamId);
  if (notMine.length) {
    return {
      valid: false,
      reason: `우리 구단 소속이 아닌 선수가 포함되어 있어 거래가 차단되었습니다. (${notMine.map((p) => p.name).join(', ')})`,
    };
  }
  const notTheirs = allTheir.filter((p) => p.teamId !== params.targetTeamId);
  if (notTheirs.length) {
    return {
      valid: false,
      reason: `상대 구단 소속이 아닌 선수가 포함되어 있어 거래가 차단되었습니다. (${notTheirs.map((p) => p.name).join(', ')})`,
    };
  }
  const givePicks = params.giveDraftPicks ?? [];
  const receivePicks = params.receiveDraftPicks ?? [];

  if (givePicks.length > 0) {
    const seenGive = new Set<string>();
    for (const pk of givePicks) {
      if (pk.round < 1 || pk.round > TRADEABLE_DRAFT_PICK_MAX_ROUND) {
        return {
          valid: false,
          reason: `트레이드 가능한 신인 드래프트 지명권은 1~${TRADEABLE_DRAFT_PICK_MAX_ROUND}라운드입니다.`,
        };
      }
      const key = `${pk.round}:${pk.originalTeamId}`;
      if (seenGive.has(key)) {
        return { valid: false, reason: '중복된 지명권이 양도 목록에 포함되어 있습니다.' };
      }
      seenGive.add(key);
      if (!doesTeamOwnSpecificDraftPick(career, career.playerTeamId, pk.round, pk.originalTeamId)) {
        return {
          valid: false,
          reason: `우리 구단은 ${KBO_TEAMS[pk.originalTeamId].shortName} 원소속 ${pk.round}라운드 지명권을 보유하고 있지 않습니다.`,
        };
      }
    }
  } else if (
    params.draftPickRound &&
    !doesTeamOwnUpcomingDraftPick(career, career.playerTeamId, params.draftPickRound)
  ) {
    return {
      valid: false,
      reason: `우리 구단은 차기 드래프트 ${params.draftPickRound}라운드 지명권을 보유하고 있지 않습니다.`,
    };
  }

  if (receivePicks.length > 0) {
    const seenRecv = new Set<string>();
    for (const pk of receivePicks) {
      if (pk.round < 1 || pk.round > TRADEABLE_DRAFT_PICK_MAX_ROUND) {
        return {
          valid: false,
          reason: `트레이드 가능한 신인 드래프트 지명권은 1~${TRADEABLE_DRAFT_PICK_MAX_ROUND}라운드입니다.`,
        };
      }
      const key = `${pk.round}:${pk.originalTeamId}`;
      if (seenRecv.has(key)) {
        return { valid: false, reason: '중복된 지명권이 요청 목록에 포함되어 있습니다.' };
      }
      seenRecv.add(key);
      if (!doesTeamOwnSpecificDraftPick(career, params.targetTeamId, pk.round, pk.originalTeamId)) {
        return {
          valid: false,
          reason: `${KBO_TEAMS[params.targetTeamId].shortName}은(는) ${KBO_TEAMS[pk.originalTeamId].shortName} 원소속 ${pk.round}라운드 지명권을 보유하고 있지 않습니다.`,
        };
      }
    }
  } else if (
    params.receiveDraftPickRound &&
    !doesTeamOwnUpcomingDraftPick(career, params.targetTeamId, params.receiveDraftPickRound)
  ) {
    return {
      valid: false,
      reason: `${KBO_TEAMS[params.targetTeamId].shortName}은(는) 차기 드래프트 ${params.receiveDraftPickRound}라운드 지명권을 보유하고 있지 않습니다.`,
    };
  }

  // #34: 다대일 불균형 트레이드 시 우리 구단 KBO 정식선수(1군+2군, 군복무 제외) 68명 정원 상한 검증
  // (상대 AI 구단이 68명을 초과하는 경우 체결 시 AI 2군 하위 국내 자원을 육성 전환하여 정원 준수)
  const KBO_OFFICIAL_ROSTER_CAP = 68;
  const countOfficial = (tid: TeamId) =>
    Object.values(career.players).filter(
      (pl) =>
        pl.teamId === tid &&
        (pl.rosterTier === '1군' || pl.rosterTier === '2군') &&
        !isMilitaryServing(pl.militaryStatus)
    ).length;
  const myOutOfficial = allMy.filter((pl) => pl.rosterTier === '1군' || pl.rosterTier === '2군').length;
  const theirOutOfficial = allTheir.filter((pl) => pl.rosterTier === '1군' || pl.rosterTier === '2군').length;
  const myPostOfficial = countOfficial(career.playerTeamId) - myOutOfficial + theirOutOfficial;
  if (myPostOfficial > KBO_OFFICIAL_ROSTER_CAP && theirOutOfficial > myOutOfficial) {
    return {
      valid: false,
      reason: `트레이드 완료 시 우리 구단 정식선수 정원(${KBO_OFFICIAL_ROSTER_CAP}명)을 초과합니다 (${myPostOfficial}명). 2군 선수 정리 후 진행해 주세요.`,
    };
  }

  return { valid: true };
}

// =============================================================================
// 12. SALARY NEGOTIATION & BUDGET PRESSURE (#5, #31)
// =============================================================================
export function computePlayerSalaryDemand(p: Player): number {
  const agent = p.agent ?? buildPlayerAgent(p);
  const cur = p.contract.currency === 'KRW' ? p.contract.annualSalary : 1.0;
  let perfFactor = 1.0;
  if (p.role === '타자') {
    const b = p.stats as BatterStats;
    const ops = calcOPS(b) ?? 0.72;
    if ((b.AB ?? 0) >= 120) {
      perfFactor = ops >= 0.9 ? 1.45 : ops >= 0.82 ? 1.24 : ops >= 0.74 ? 1.08 : ops < 0.65 ? 0.86 : 0.98;
    }
  } else {
    const ps = p.stats as PitcherStats;
    const era = calcERA(ps.ER, ps.outs) ?? 4.3;
    if ((ps.outs ?? 0) >= 90) {
      perfFactor = era <= 2.9 ? 1.45 : era <= 3.6 ? 1.22 : era <= 4.3 ? 1.06 : era >= 5.3 ? 0.85 : 0.96;
    }
  }
  const baseTarget = Math.max(0.4, cur * perfFactor * agent.greedFactor);
  const sy = Math.max(0, p.serviceYears ?? 0);
  const syMult = sy <= 1 ? 0.56 : sy === 2 ? 0.76 : sy === 3 ? 0.92 : sy <= 5 ? 1.06 : 1.2;
  const floorByAbility =
    (p.ability >= 88
      ? 17.5
      : p.ability >= 86
      ? 13.8
      : p.ability >= 83
      ? 10.2
      : p.ability >= 80
      ? 7.2
      : p.ability >= 76
      ? 4.6
      : p.ability >= 72
      ? 2.8
      : p.ability >= 68
      ? 1.65
      : p.ability >= 64
      ? 0.95
      : 0.38) * syMult;
  const veteranPrevFloor = cur >= 1.0 && p.ability >= 67 ? cur * 0.86 : 0;
  // FA 자격 전 선수는 한 번에 오를 수 있는 폭을 제한 (실제 사례: 0.33→1.8억, 2.5→8억, 3.3→10억)
  const preFaRaiseCap = sy <= 7 ? cur * 2 + 1.2 : Infinity;
  const marketFloor = floorByAbility * (sy <= 7 ? 0.75 : 1);
  return Number(
    Math.max(Math.min(marketFloor, preFaRaiseCap), veteranPrevFloor, Math.min(34, baseTarget)).toFixed(2)
  );
}

export function negotiateDomesticSalary(
  career: CareerSave,
  playerId: string,
  offeredAnnualBillion: number
): { nextCareer: CareerSave; backupSnapshot: CareerSave; accepted: boolean; message: string } {
  const targetStartForMin =
    career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season
      ? career.season
      : career.phase === 'OFFSEASON' || career.phase === 'POSTSEASON'
      ? career.season + 1
      : career.season;
  const minSal = targetStartForMin >= 2027 ? 0.33 : 0.3;
  const minSalLabel =
    targetStartForMin >= 2027 ? '0.33억 원 = 3,300만 원 (2027 개정)' : '0.3억 원 = 3,000만 원';
  if (!Number.isFinite(offeredAnnualBillion) || offeredAnnualBillion < minSal) {
    throw new Error(`연봉 제시액은 KBO 최저 연봉(${minSalLabel}) 이상이어야 합니다.`);
  }
  const { nextCareer, backupSnapshot, result } = executeAtomicCareerMutation(career, (next) => {
    ensureDeepFranchiseState(next);
    if (
      next.finances.ownerBudgetCapBillion &&
      next.finances.seasonExpenseBillion + offeredAnnualBillion > next.finances.ownerBudgetCapBillion * 1.45 &&
      offeredAnnualBillion > 3.0
    ) {
      throw new Error(
        `구단주 시즌 예산 한도(${next.finances.ownerBudgetCapBillion}억) 및 재정 건전성 제한으로 고액 연봉(${offeredAnnualBillion.toFixed(2)}억)을 승인할 수 없습니다.`
      );
    }
    const p = next.players[playerId];
    if (!p || p.teamId !== next.playerTeamId || p.category !== '국내') {
      throw new Error('우리 구단 국내 선수만 연봉 협상을 진행할 수 있습니다.');
    }
    if (
      p.rosterTier === '은퇴' ||
      p.rosterTier === '해외이적' ||
      p.rosterTier === 'FA' ||
      p.rosterTier === '제외후보'
    ) {
      throw new Error(`${p.name} 선수는 현재 ${p.rosterTier} 상태라 연봉 협상 대상이 아닙니다.`);
    }
    if (isMilitaryServing(p.militaryStatus)) {
      throw new Error(`${p.name} 선수는 현재 군 복무 중이라 연봉 협상 대상이 아닙니다.`);
    }
    const targetStartCheck =
      next.phase === 'OFFSEASON' && next.offseasonRolledOverSeason === next.season
        ? next.season
        : next.phase === 'OFFSEASON' || next.phase === 'POSTSEASON'
        ? next.season + 1
        : next.season;
    const contractYearsCheck = Math.max(1, p.contract.years ?? 1);
    const effectiveEndCheck = Math.max(
      p.contract.endSeason ?? 0,
      p.contract.pendingExtension?.endSeason ?? 0,
      typeof p.contract.startSeason === 'number' && p.contract.startSeason > 0
        ? p.contract.startSeason + contractYearsCheck - 1
        : 0,
      typeof p.signedAsFaSeason === 'number' && p.signedAsFaSeason > 0
        ? p.signedAsFaSeason + contractYearsCheck - 1
        : 0
    );
    if (
      (p.contract.status === '확정' || Boolean(p.contract.pendingExtension)) &&
      (contractYearsCheck >= 2 || typeof p.signedAsFaSeason === 'number' || Boolean(p.contract.pendingExtension)) &&
      effectiveEndCheck >= targetStartCheck
    ) {
      p.salaryNegotiationStatus = '협상완료';
      throw new Error(
        `${p.name} 선수는 ${effectiveEndCheck}시즌까지 확정된 FA·다년 계약(${p.contract.pendingExtension?.years ?? contractYearsCheck}년)이 유효하므로 별도 연봉 협상 대상이 아닙니다.`
      );
    }
    const demand = p.demandedSalaryBillion ?? computePlayerSalaryDemand(p);
    const diff = DIFFICULTY_CONFIG[next.difficulty ?? '어려움'] ?? DIFFICULTY_CONFIG['어려움'];
    const resist = getReSignResistanceAssessment(next, p);
    // 선수 측이 직접 제시한 희망 연봉(demand) 이상이면 반드시 수용 — 자기 제시안을 받아줬는데 거부하며 더 요구하던 버그 방지
    // (희망 연봉보다 낮춰 제시할 때만 난이도·불만도 기준 적용)
    const minAcceptable = Math.min(
      Number(demand.toFixed(2)),
      Number(
        (
          demand *
          (0.9 + (diff.agentSelectivity - 1) * 0.45) *
          resist.requiredPremiumMultiplier
        ).toFixed(2)
      )
    );

    if (offeredAnnualBillion < minAcceptable) {
      const curDis = getPlayerDissatisfaction(p);
      p.dissatisfaction = Math.min(100, curDis + (resist.dissatisfaction >= 80 ? 6 : 9));
      const causeSet = new Set(p.activeDissatisfactionCauses ?? []);
      causeSet.add('연봉 불만');
      causeSet.add('계약 문제');
      p.activeDissatisfactionCauses = Array.from(causeSet);
      syncPlayerMoraleFromDissatisfaction(p);
      p.salaryNegotiationStatus = '조정신청';
      p.demandedSalaryBillion = demand;
      return {
        accepted: false,
        message:
          resist.dissatisfaction >= 80
            ? `${p.name}(불만도 ${resist.dissatisfaction} · ${resist.level}) 측이 재계약 제시(${offeredAnnualBillion.toFixed(2)}억)를 거부했습니다. ${resist.isFranchiseStar ? '프랜차이즈 충성도가 작용했으나 ' : ''}최소 ${minAcceptable.toFixed(2)}억 원 이상의 성의 있는 조건이 필요합니다.`
            : `${p.name} 측이 제시 연봉(${offeredAnnualBillion.toFixed(2)}억)을 거부했습니다. 희망 연봉은 ${demand.toFixed(2)}억 원입니다.`,
      };
    }

    const targetStart =
      next.phase === 'OFFSEASON' && next.offseasonRolledOverSeason === next.season
        ? next.season
        : next.phase === 'OFFSEASON' || next.phase === 'POSTSEASON'
        ? next.season + 1
        : next.season;
    const prevEndSeason = Math.max(
      p.contract.endSeason ?? 0,
      typeof p.contract.startSeason === 'number' && p.contract.startSeason > 0
        ? p.contract.startSeason + Math.max(1, p.contract.years ?? 1) - 1
        : 0
    );
    const isNewSingleYearRenewal =
      p.contract.status === '만료' ||
      p.contract.yearsRemaining <= 0 ||
      (prevEndSeason > 0 ? prevEndSeason < targetStart : targetStart > next.season && (p.contract.yearsRemaining ?? 1) <= 1);
    const yearsRem = isNewSingleYearRenewal ? 1 : Math.max(1, p.contract.yearsRemaining);
    const prevTotalYears = Math.max(1, p.contract.years ?? yearsRem);
    p.contract.annualSalary = Number(offeredAnnualBillion.toFixed(2));
    if (isNewSingleYearRenewal) {
      // 만료·차기 시즌 단년 재계약 시 이전 계약금·옵션·인센티브가 유령 잔류하지 않도록 초기화
      p.contract.years = 1;
      p.contract.yearsRemaining = 1;
      p.contract.signingBonus = 0;
      p.contract.startSeason = targetStart;
      p.contract.endSeason = targetStart;
      p.contract.totalValue = Number(offeredAnnualBillion.toFixed(2));
      p.contract.optionType = '없음';
      p.contract.optionYearSalary = undefined;
      p.contract.incentiveTarget = undefined;
      p.contract.incentiveTotalBillion = undefined;
      p.contract.incentiveBonusBillion = undefined;
      p.contract.incentivePaid = false;
      p.contract.optionBonusPaidBillion = 0;
      p.contract.pendingExtension = undefined;
    } else {
      p.contract.years = Math.max(prevTotalYears, yearsRem);
      p.contract.yearsRemaining = yearsRem;
      if (!p.contract.startSeason || (p.contract.endSeason ?? 0) < targetStart) {
        p.contract.startSeason = targetStart;
        p.contract.endSeason = Math.max(p.contract.endSeason ?? 0, targetStart + yearsRem - 1);
      }
      p.contract.totalValue = Number((offeredAnnualBillion * yearsRem + (p.contract.signingBonus ?? 0)).toFixed(2));
    }
    p.contract.status = '확정';
    p.salaryNegotiationStatus = '협상완료';
    const curDis = getPlayerDissatisfaction(p);
    p.dissatisfaction = Math.max(0, curDis - (offeredAnnualBillion >= demand ? 24 : 14));
    p.activeDissatisfactionCauses = (p.activeDissatisfactionCauses ?? []).filter(
      (c) => c !== '연봉 불만' && c !== '계약 문제'
    );
    syncPlayerMoraleFromDissatisfaction(p);
    if (p.dissatisfaction < 50) p.tradeRequested = false;
    next.transactionLogs.unshift({
      id: `tx-sal-${Date.now()}`,
      date: next.currentDate ?? `${next.season}-01-22`,
      type: '계약',
      teamId: next.playerTeamId,
      summary: `연봉 협상 타결: ${p.name} 연봉 ${offeredAnnualBillion.toFixed(2)}억 원 (요구 ${demand.toFixed(2)}억)`,
    });
    next.updatedAt = new Date().toISOString();
    return {
      accepted: true,
      message: `${p.name} 선수와 연봉 ${offeredAnnualBillion.toFixed(2)}억 원에 재계약을 완료했습니다.`,
    };
  });

  return {
    nextCareer,
    backupSnapshot,
    accepted: result.accepted,
    message: result.message,
  };
}

// =============================================================================
// 13. SPRING CAMP & EXHIBITION GAMES (#14, #15)
// =============================================================================
export const SPRING_CAMP_LOCATIONS: {
  id: NonNullable<SpringCampState['location']>;
  costBillion: number;
  growthBonus: number;
  fatigueDelta: number;
  desc: string;
}[] = [
  {
    id: '미국 애리조나',
    costBillion: 6.5,
    growthBonus: 3,
    fatigueDelta: 10,
    desc: '최적의 건조 기후와 APB 수준 훈련 인프라 · 신인·유망주 기량 향상 최대',
  },
  {
    id: '일본 오키나와',
    costBillion: 4.5,
    growthBonus: 2,
    fatigueDelta: 6,
    desc: 'JPB 및 KBO 타 구단과 실전 연습경기 풍부 · 시즌 초반 실전 감각 최적화',
  },
  {
    id: '호주 멜버른',
    costBillion: 4.0,
    growthBonus: 2,
    fatigueDelta: 7,
    desc: '따뜻한 남반구 기후 · 투수 구속 빌드업과 외국인 선수 적응에 유리',
  },
  {
    id: '국내 제주·거제',
    costBillion: 1.8,
    growthBonus: 1,
    fatigueDelta: 4,
    desc: '예산 절감형 국내 캠프 · 이동 피로 최소화로 베테랑 컨디션 유지에 적합',
  },
];

export function runSpringCamp(
  career: CareerSave,
  location: NonNullable<SpringCampState['location']>,
  intensity: SpringCampState['intensity'],
  invitedProspectIds: string[],
  options?: { focusProgram?: SpringCampFocusProgram }
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  ensureDeepFranchiseState(next);
  const focusProgram: SpringCampFocusProgram = options?.focusProgram ?? '밸런스';
  const campSeason =
    next.phase === 'OFFSEASON' && next.offseasonRolledOverSeason !== next.season
      ? next.season + 1
      : next.season;
  if (next.springCamp?.season === campSeason && next.springCamp.campCompleted) {
    throw new Error(`${campSeason}시즌 스프링캠프는 이미 완료되었습니다.`);
  }
  const loc = SPRING_CAMP_LOCATIONS.find((l) => l.id === location)!;
  const cost = Number((loc.costBillion * (intensity === '고강도' ? 1.15 : intensity === '컨디션중심' ? 0.92 : 1.0)).toFixed(2));
  if (next.finances.cashBalanceBillion === null) {
    throw new Error('먼저 구단 기본 운영자금을 편성하세요.');
  }
  if (next.finances.cashBalanceBillion < cost) {
    throw new Error(`스프링캠프 예산(${cost}억 원)이 부족합니다.`);
  }

  next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - cost).toFixed(2));
  next.finances.krwCashPaidBillion = Number(((next.finances.krwCashPaidBillion ?? 0) + cost).toFixed(2));
  next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + cost).toFixed(2));

  const rng = new SeededRng((next.rngState + next.season * 97) >>> 0);
  const invitedSet = new Set(invitedProspectIds);
  const standoutNames: string[] = [];
  const grownPlayerIds = new Set<string>();

  for (const p of Object.values(next.players)) {
    if (
      p.teamId !== next.playerTeamId ||
      p.rosterTier === '은퇴' ||
      p.rosterTier === '해외이적' ||
      p.rosterTier === 'FA' ||
      p.rosterTier === '제외후보' ||
      isMilitaryServing(p.militaryStatus) ||
      p.overseasTrainingLocation ||
      p.injury
    ) {
      continue;
    }
    const isInvited = invitedSet.has(p.id);
    if (p.rosterTier !== '1군' && !isInvited) continue;

    const isTwoWayProspect = Boolean(p.isTwoWay && p.age <= 27 && p.ability < p.potential);
    const focusMatchBonus =
      (focusProgram === '투수구속·구위' && p.role === '투수') ||
      (focusProgram === '타격장타·선구' && p.role === '타자')
        ? 0.08
        : focusProgram === '신인·유망주발굴' && (isInvited || p.age <= 24)
        ? 0.14
        : 0;
    const fatigueReduction = focusProgram === '수비·주루·기초체력' ? 4 : 0;

    if (intensity === '고강도') {
      p.fatigue = Math.max(0, Math.min(35, p.fatigue + loc.fatigueDelta + 6 - fatigueReduction));
      const campChance = (isTwoWayProspect ? 0.44 : 0.22) + loc.growthBonus * 0.06 + focusMatchBonus;
      if ((p.age <= 25 || isTwoWayProspect || focusMatchBonus > 0) && p.ability < p.potential && rng.next() < campChance) {
        const headroom = p.potential - p.ability;
        const campGain = isTwoWayProspect && headroom >= 6 && rng.next() < 0.45 ? 2 : 1;
        evolvePlayerOotpSubRatingsInPlace({
          player: p,
          season: campSeason,
          date: `${campSeason}-02-20`,
          ovrDelta: campGain,
          potDelta: 0,
          reason: isTwoWayProspect
            ? `스프링캠프 투타겸업 집중특훈 (${loc.id} · ${focusProgram})`
            : `스프링캠프 특훈 (${loc.id} · ${focusProgram})`,
          rng,
        });
        grownPlayerIds.add(p.id);
        standoutNames.push(`${p.name}(OVR+${campGain})`);
      }
      p.form = Math.min(4, p.form + (rng.next() < 0.6 ? 1 : 0));
    } else if (intensity === '컨디션중심') {
      p.fatigue = Math.max(0, p.fatigue - (8 + fatigueReduction));
      p.form = Math.min(4, p.form + (rng.next() < 0.72 ? 1 : 0));
      if (focusMatchBonus > 0 && (isInvited || p.age <= 24) && p.ability < p.potential && rng.next() < 0.22) {
        evolvePlayerOotpSubRatingsInPlace({
          player: p,
          season: campSeason,
          date: `${campSeason}-02-20`,
          ovrDelta: 1,
          potDelta: 0,
          reason: `스프링캠프 중점 프로그램 성장 (${loc.id} · ${focusProgram})`,
          rng,
        });
        grownPlayerIds.add(p.id);
        standoutNames.push(`${p.name}(OVR+1)`);
      }
    } else {
      p.fatigue = Math.max(0, Math.min(22, p.fatigue + Math.round(loc.fatigueDelta * 0.5) - fatigueReduction));
      p.form = Math.min(4, p.form + (rng.next() < 0.65 ? 1 : 0));
      if (
        (isInvited || isTwoWayProspect || focusMatchBonus > 0) &&
        p.ability < p.potential &&
        rng.next() < (isTwoWayProspect ? 0.45 : 0.22 + focusMatchBonus)
      ) {
        evolvePlayerOotpSubRatingsInPlace({
          player: p,
          season: campSeason,
          date: `${campSeason}-02-20`,
          ovrDelta: 1,
          potDelta: 0,
          reason: isTwoWayProspect
            ? `스프링캠프 투타겸업 성장 (${loc.id})`
            : `스프링캠프 중점 훈련 성장 (${loc.id} · ${focusProgram})`,
          rng,
        });
        grownPlayerIds.add(p.id);
        standoutNames.push(`${p.name}(OVR+1)`);
      }
    }

    // 중점 훈련 프로그램별 세부 능력치 소폭 보너스 (현실적 범위 +1)
    if (focusProgram === '투수구속·구위' && p.role === '투수' && p.ootpRatings?.pitching && rng.next() < 0.35) {
      p.ootpRatings.pitching.stuff.cur = Math.min(99, p.ootpRatings.pitching.stuff.cur + 1);
    } else if (focusProgram === '타격장타·선구' && p.role === '타자' && p.ootpRatings?.batting && rng.next() < 0.35) {
      p.ootpRatings.batting.hrPower.cur = Math.min(99, p.ootpRatings.batting.hrPower.cur + 1);
      p.ootpRatings.batting.eye.cur = Math.min(99, p.ootpRatings.batting.eye.cur + 1);
    } else if (focusProgram === '수비·주루·기초체력') {
      p.fatigue = Math.max(0, p.fatigue - 2);
    }

    if (p.category !== '국내') {
      p.kboAdaptation = Math.min(100, (p.kboAdaptation ?? 78) + 6);
    }
  }

  // 타 구단(AI)도 동일 시즌 스프링캠프 빌드업 병행 (사용자 구단만의 일방적 캠프 성장·외국인 적응 격차 완화)
  for (const p of Object.values(next.players)) {
    if (
      p.teamId === next.playerTeamId ||
      p.rosterTier !== '1군' ||
      isMilitaryServing(p.militaryStatus) ||
      p.overseasTrainingLocation ||
      p.injury
    ) {
      continue;
    }
    if (p.age <= 25 && p.ability < p.potential && rng.next() < 0.22) {
      evolvePlayerOotpSubRatingsInPlace({
        player: p,
        season: campSeason,
        date: `${campSeason}-02-20`,
        ovrDelta: 1,
        potDelta: 0,
        reason: '타 구단 스프링캠프 유망주 성장',
        rng,
      });
    }
    if (p.form < 2 && rng.next() < 0.52) {
      p.form = Math.min(2, p.form + 1);
    }
    if (p.category !== '국내') {
      p.kboAdaptation = Math.min(100, (p.kboAdaptation ?? 78) + 5);
    }
  }

  // 승인된 구종 개발·전향 과제 집중 훈련 (우리 구단은 캠프 참가 선수, 타 구단은 전 선수)
  const devTrainees = advanceCampDevelopmentInPlace(
    next,
    '스프링캠프',
    campSeason,
    `${campSeason}-02-20`,
    (p) => p.teamId !== next.playerTeamId || p.rosterTier === '1군' || invitedSet.has(p.id)
  ).filter((p) => p.teamId === next.playerTeamId);
  if (devTrainees.length > 0) standoutNames.push(`구종·전향 훈련 ${devTrainees.length}명`);

  const detailedReport = buildDetailedSpringCampReport(
    next,
    campSeason,
    location,
    intensity,
    focusProgram,
    invitedProspectIds,
    grownPlayerIds,
    rng
  );

  next.rngState = rng.getState();
  const prevSameSeason = next.springCamp?.season === campSeason ? next.springCamp : undefined;
  next.springCamp = {
    season: campSeason,
    location,
    intensity,
    focusProgram,
    costBillion: cost,
    invitedProspectIds,
    campCompleted: true,
    exhibitionGames: prevSameSeason?.exhibitionGames ?? [],
    summaryNote: `${location} (${intensity} · ${focusProgram}) 1차 캠프 완료 · 비용 ${cost}억 원${
      standoutNames.length > 0 ? ` · 성장: ${standoutNames.slice(0, 4).join(', ')}` : ' · 전원 컨디션 빌드업 완료'
    }`,
    pitcherMvp: detailedReport.pitcherMvp,
    batterMvp: detailedReport.batterMvp,
    positionBattles: detailedReport.positionBattles,
    campEvents: detailedReport.campEvents,
    secondCampLocation: prevSameSeason?.secondCampLocation ?? null,
    secondCampCompleted: prevSameSeason?.secondCampCompleted ?? false,
    secondCampCostBillion: prevSameSeason?.secondCampCostBillion ?? 0,
    practiceMatches: prevSameSeason?.practiceMatches ?? [],
    secondCampSummaryNote: prevSameSeason?.secondCampSummaryNote,
  };

  next.transactionLogs.unshift({
    id: `tx-camp-${Date.now()}`,
    date: `${campSeason}-02-25`,
    type: '육성',
    teamId: next.playerTeamId,
    summary: `1차 스프링캠프 완료: ${location} (${intensity} · ${focusProgram} · ${cost}억 원)`,
    detail: next.springCamp.summaryNote,
  });
  if (!next.newsFeed) next.newsFeed = [];
  next.newsFeed.unshift({
    id: `news-camp1-${campSeason}-${next.playerTeamId}`,
    season: campSeason,
    date: `${campSeason}-02-25`,
    category: '구단사건',
    eventType: 'SPRING_CAMP',
    headline: `[1차 스프링캠프 결산] ${KBO_TEAMS[next.playerTeamId].shortName}, ${location} '${focusProgram}' 캠프 완주!`,
    body: `${next.springCamp.summaryNote}${
      detailedReport.pitcherMvp ? ` · 투수 MVP ${detailedReport.pitcherMvp.playerName}` : ''
    }${detailedReport.batterMvp ? ` · 야수 MVP ${detailedReport.batterMvp.playerName}` : ''}`,
    teamId: next.playerTeamId,
    isHighlight: false,
  });
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export function playExhibitionGames(
  career: CareerSave,
  count = 4
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  ensureDeepFranchiseState(next);
  const rng = new SeededRng((next.rngState + 31337) >>> 0);
  const opponents = getActiveTeamIds(next).filter((t) => t !== next.playerTeamId);
  const myTeam = next.teams[next.playerTeamId];
  const myLineup = myTeam.lineupOrder.map((id) => next.players[id]).filter(Boolean);
  const myRotation = myTeam.rotationOrder.map((id) => next.players[id]).filter(Boolean);
  const campSeason =
    next.phase === 'OFFSEASON' && next.offseasonRolledOverSeason !== next.season
      ? next.season + 1
      : next.season;
  const existing = next.springCamp?.season === campSeason ? (next.springCamp.exhibitionGames ?? []) : [];

  const added: ExhibitionGameRecord[] = [];
  for (let i = 0; i < count; i++) {
    const opp = opponents[(existing.length + i) % opponents.length];
    const oppLineup = next.teams[opp].lineupOrder.map((id) => next.players[id]).filter(Boolean);
    const myAvg = myLineup.reduce((s, p) => s + p.ability + p.form, 0) / Math.max(1, myLineup.length);
    const oppAvg = oppLineup.reduce((s, p) => s + p.ability, 0) / Math.max(1, oppLineup.length);
    const myRuns = Math.max(0, Math.round(4.3 + (myAvg - oppAvg) * 0.14 + (rng.next() - 0.45) * 6.5));
    const oppRuns = Math.max(0, Math.round(4.3 + (oppAvg - myAvg) * 0.14 + (rng.next() - 0.45) * 6.5));
    const result: ExhibitionGameRecord['result'] = myRuns > oppRuns ? '승' : myRuns < oppRuns ? '패' : '무';

    const sp = myRotation[(existing.length + i) % Math.max(1, myRotation.length)];
    const hotBat = myLineup[rng.int(0, Math.max(0, myLineup.length - 1))];
    if (hotBat && result === '승') hotBat.form = Math.min(4, hotBat.form + 1);
    if (sp && oppRuns <= 2) sp.form = Math.min(4, sp.form + 1);

    const spIp = Math.min(5, 3 + (existing.length + i >= 2 ? 1 : 0) + (rng.next() < 0.35 ? 1 : 0));
    const spEr = Math.min(oppRuns, rng.int(0, Math.min(3, oppRuns)));
    const spK = Math.max(1, Math.round(spIp * (0.85 + rng.next() * 0.75)));
    const batAb = 3;
    const batH = result === '승' ? rng.int(2, 3) : rng.int(1, 2);
    const batHr = batH >= 2 && myRuns >= 2 && rng.next() < 0.38 ? 1 : 0;
    const batRbi = Math.min(myRuns, batHr > 0 ? rng.int(1, 3) : rng.int(0, 2));

    const starterLine = sp ? `${sp.name} ${spIp}.0이닝 ${spEr}실점 ${spK}K` : `투수진 ${spIp}.0이닝 ${spEr}실점`;
    const batterLine = hotBat
      ? `${hotBat.name} ${batAb}타수 ${batH}안타${batHr > 0 ? ' 1홈런' : ''}${batRbi > 0 ? ` ${batRbi}타점` : ''}`
      : '타선 실전 감각 점검';
    const mvpName =
      sp && spEr === 0 && spIp >= 4
        ? sp.name
        : hotBat?.name ?? sp?.name;

    const exhDateObj = new Date(Date.UTC(campSeason, 2, 10 + existing.length + i));
    const exhDateIso = exhDateObj.toISOString().slice(0, 10);
    const isHome = (existing.length + i) % 2 === 0;
    const myBullpen = (myTeam.bullpenOrder ?? []).map((id) => next.players[id]).filter(Boolean);
    const report = buildCampMatchBoxReport({
      myTeamId: next.playerTeamId,
      opponentLabel: KBO_TEAMS[opp].name,
      stadiumLabel: isHome ? KBO_TEAMS[next.playerTeamId].stadium : KBO_TEAMS[opp].stadium,
      innings: 9,
      myRuns,
      oppRuns,
      result,
      starter: sp,
      starterIp: spIp,
      starterEr: spEr,
      starterK: spK,
      bullpenPool: myBullpen,
      battersPool: myLineup,
      hotBatter: hotBat,
      hotBatAb: batAb,
      hotBatH: batH,
      hotBatHr: batHr,
      hotBatRbi: batRbi,
      matchKindLabel: 'KBO 시범경기',
      rng,
    });
    added.push({
      id: `exh-${campSeason}-${existing.length + i + 1}`,
      gameNo: existing.length + i + 1,
      opponent: opp,
      isHome,
      myRuns,
      oppRuns,
      result,
      standoutNote: `${starterLine} · ${batterLine}`,
      date: exhDateIso,
      starterName: sp?.name,
      starterLine,
      batterName: hotBat?.name,
      batterLine,
      mvpName,
      report,
    });
  }

  next.rngState = rng.getState();
  next.springCamp = {
    ...(next.springCamp && next.springCamp.season === campSeason
      ? next.springCamp
      : {
          season: campSeason,
          location: null,
          intensity: '균형',
          costBillion: 0,
          invitedProspectIds: [],
          campCompleted: false,
          exhibitionGames: [],
        }),
    exhibitionGames: [...existing, ...added],
  };
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

// =============================================================================
// 14. GM DISMISSAL & OTHER CLUB JOB OFFERS (#18)
// =============================================================================
export function generateGmJobOffers(career: CareerSave): GmJobOffer[] {
  return buildEnhancedGmJobOffers(
    career,
    career.ownerEval?.isFired ? '경질후제안' : '타구단스카우트'
  );
}

export function acceptGmJobOffer(
  career: CareerSave,
  offerId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  ensureDeepFranchiseState(next);
  const offer = (next.gmJobOffers ?? []).find((o) => o.id === offerId);
  if (!offer) {
    throw new Error('유효한 타 구단 단장 제안이 없습니다.');
  }

  const oldTeam = next.playerTeamId;
  transferPlayerClubFinancesInPlace(next, oldTeam, offer.teamId, offer.budgetBillion);
  reconcileSecondaryDraftOnTeamChangeInPlace(next);
  // 이전 구단 전용 대기 상태 정리 (applyToNewTeamAsGm과 일관성 유지 — 새 구단 오차감 차단)
  if (next.tradeBlock) next.tradeBlock.playerIds = [];
  next.incomingTradeOffers = [];
  next.pendingFaProtection = null;
  next.pendingFaCompensationPicks = [];
  next.complaints = [];
  next.coachSwapReports = [];
  for (const ev of next.clubEvents ?? []) {
    if (!ev.resolved) {
      ev.resolved = true;
      ev.resolutionSummary = '단장 구단 이적으로 이전 구단 미처리 사건 자동 종결';
    }
  }
  for (const po of next.staffPoachingOffers ?? []) {
    if (!po.resolved) {
      po.resolved = true;
      po.outcome = '단장 구단 이적으로 이전 구단 코치 제안 자동 종결';
    }
  }
  next.label = `${KBO_TEAMS[offer.teamId].name} ${next.season} · 이직 커리어`;
  const parsedTargetRank = offer.targetRankLabel.includes('6위')
    ? 6
    : offer.targetRankLabel.includes('리빌딩')
    ? 7
    : 5;
  next.ownerEval = {
    season: next.season,
    targetRank: parsedTargetRank,
    targetRankLabel: offer.targetRankLabel,
    targetProfitNote: '신임 단장 체제 첫 시즌 안정적 재정 운용',
    ownerTrust: 72,
    isFired: false,
    evaluationComment: `${KBO_TEAMS[offer.teamId].name} 신임 단장으로 취임했습니다.`,
  };
  next.gmJobOffers = [];
  recordGmClubTransferInPlace(next, oldTeam, offer.teamId, offer.contractYears);
  queueMediaInterviewInPlace(next, 'GM_TRANSFER_OR_FIRED', {
    detailNote: `${KBO_TEAMS[offer.teamId].name} ${offer.contractYears}년 신임 단장 이직 취임`,
  });
  next.transactionLogs.unshift({
    id: `tx-gm-move-${Date.now()}`,
    date: `${next.season}-11-10`,
    type: '엔트리',
    teamId: offer.teamId,
    summary: `단장 이직 취임: ${KBO_TEAMS[oldTeam].shortName} → ${KBO_TEAMS[offer.teamId].name} (${offer.contractYears}년 계약)`,
  });
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

// =============================================================================
// 15. RETIREMENT CEREMONIES (#38) & OVERSEAS RETURNEE SIGNING (#10)
// =============================================================================
export function buildRetirementCeremony(p: Player, season: number): RetirementCeremonyRecord {
  const live = getLiveCareerStats(p);
  const summary =
    'AB' in live
      ? `통산 ${live.G}경기 · ${live.H}안타 · ${live.HR}홈런 · ${live.RBI}타점 · 타율 ${(
          live.AB > 0 ? live.H / live.AB : 0
        )
          .toFixed(3)
          .replace(/^0/, '')}`
      : `통산 ${live.G}경기 · ${live.W}승 ${live.L}패 ${live.SV}세이브 · ${formatIP(live.outs)}이닝 · ERA ${(
          live.outs > 0 ? (live.ER * 27) / live.outs : 0
        ).toFixed(2)} · ${live.SO}탈삼진`;
  return {
    id: `ret-cer-${season}-${p.id}`,
    season,
    playerId: p.id,
    playerName: p.name,
    teamId: p.teamId,
    position: p.position,
    uniformNumber: p.uniformNumber,
    age: p.age,
    careerSummary: summary,
    ceremonyHeadline: `${KBO_TEAMS[p.teamId].name} 프랜차이즈 스타 ${p.name}(#${p.uniformNumber ?? '—'}) 공식 은퇴식`,
    numberRetired: false,
    acknowledged: false,
  };
}

export function acknowledgeRetirementCeremony(
  career: CareerSave,
  ceremonyId: string,
  retireUniformNumber: boolean,
  /** 단장 직권: 심사 기준 미달이어도 영구결번 지정 */
  gmOverride = false
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  ensureDeepFranchiseState(next);
  const cer = (next.retirementCeremonies ?? []).find((c) => c.id === ceremonyId);
  if (!cer) throw new Error('해당 은퇴식 기록을 찾을 수 없습니다.');
  if (cer.acknowledged) {
    return { nextCareer: career, backupSnapshot };
  }

  if (retireUniformNumber && !gmOverride) {
    const retiredPlayer = next.players[cer.playerId];
    if (retiredPlayer) {
      const review = evaluateRetiredNumberReview(next, retiredPlayer);
      if (!review.eligible) {
        if (review.isOneClubMan === false) {
          const clubLabel = (review.kboClubs ?? []).map((id) => KBO_TEAMS[id]?.shortName ?? id).join('·');
          throw new Error(
            `${cer.playerName} 선수는 KBO 타 구단 이적 이력${clubLabel ? `(${clubLabel})` : ''}이 있어 영구결번 지정이 불가합니다. (KBO 원클럽맨 전용 · APB 경력 무관) 은퇴식만 진행해 주세요.`
          );
        }
        throw new Error(
          `${cer.playerName} 선수는 영구결번 기준(KBO 원클럽맨 · 통산 WAR ${RETIRED_NUMBER_MIN_CAREER_WAR.toFixed(1)} 이상 · 구단 ${RETIRED_NUMBER_MIN_CLUB_TENURE}~10시즌 이상) 미달로 영구결번 지정이 불가합니다. (현재 WAR ${(review.careerWar ?? 0).toFixed(1)} · 구단 ${review.tenureSeasons ?? 0}시즌) 은퇴식만 진행해 주세요.`
        );
      }
    }
  }

  const resolvedRetireUniform =
    cer.uniformNumber !== undefined && cer.uniformNumber <= 99
      ? cer.uniformNumber
      : (() => {
          const pNum = next.players[cer.playerId]?.uniformNumber;
          return pNum !== undefined && pNum <= 99 ? pNum : undefined;
        })();

  if (retireUniformNumber && resolvedRetireUniform === undefined) {
    throw new Error(
      `${cer.playerName} 선수는 정식 등번호(0~99)가 없어 영구결번 지정이 불가합니다. 은퇴식만 진행해 주세요.`
    );
  }

  cer.acknowledged = true;
  if (retireUniformNumber && resolvedRetireUniform !== undefined) {
    cer.uniformNumber = resolvedRetireUniform;
    cer.numberRetired = true;
    if (!next.leagueHistory) {
      next.leagueHistory = { retiredNumbers: [], hallOfFame: [], trophies: [], clubRecords: [] };
    }
    const already = next.leagueHistory.retiredNumbers.some(
      (r) => r.teamId === cer.teamId && r.number === resolvedRetireUniform
    );
    if (!already) {
      next.leagueHistory.retiredNumbers.push({
        teamId: cer.teamId,
        number: resolvedRetireUniform,
        playerName: cer.playerName,
        position: cer.position,
        retiredSeason: cer.season,
        careerSummary: cer.careerSummary,
      });
    }
    const inHof = next.leagueHistory.hallOfFame.some((h) => h.playerName === cer.playerName);
    if (!inHof) {
      next.leagueHistory.hallOfFame.push({
        playerId: cer.playerId,
        playerName: cer.playerName,
        teamId: cer.teamId,
        position: cer.position,
        inductedSeason: cer.season,
        careerSummary: cer.careerSummary,
      });
    }
    // 구단 레전드 명예의 전당(clubLegendsHof) 동기화
    ensureClubLegendsHallOfFameInPlace(next);
    const retiredPlayerForHof = next.players[cer.playerId];
    const existingClubHof = next.clubLegendsHof?.find((l) => l.playerId === cer.playerId);
    if (existingClubHof) {
      existingClubHof.retiredNumberApproved = true;
    } else if (retiredPlayerForHof) {
      inductPlayerToClubLegendsHofInPlace(next, retiredPlayerForHof, true);
    }
    // Reassign any active player wearing this retired number
    for (const pl of Object.values(next.players)) {
      if (
        pl.teamId === cer.teamId &&
        pl.id !== cer.playerId &&
        pl.uniformNumber === cer.uniformNumber &&
        (pl.rosterTier === '1군' || pl.rosterTier === '2군' || pl.rosterTier === '육성' || pl.rosterTier === '대기')
      ) {
        reassignNonConflictingUniformNumber(next, pl, cer.teamId);
      }
    }
  }
  next.teams[next.playerTeamId].popularity = Math.min(100, next.teams[next.playerTeamId].popularity + 3);
  next.teams[next.playerTeamId].fanSentiment = Math.min(100, (next.teams[next.playerTeamId].fanSentiment ?? 65) + 5);
  next.transactionLogs.unshift({
    id: `tx-retcer-${Date.now()}`,
    date: `${cer.season}-11-15`,
    type: '엔트리',
    teamId: cer.teamId,
    summary: `${cer.playerName} 공식 은퇴식 거행${cer.numberRetired ? ` · 등번호 #${cer.uniformNumber} 영구결번 지정` : ''}`,
    detail: cer.careerSummary,
  });
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export interface OverseasReturneeContractTerms {
  hasOriginalClub: boolean;
  isOriginalClub: boolean;
  priceMultiplier: number;
  years: number;
  finalTotal: number;
  signingBonus: number;
  annualSalary: number;
}

export function getOverseasReturneeContractTerms(
  cand: OverseasReturnCandidate,
  teamId: TeamId,
  priceScale = 1.0
): OverseasReturneeContractTerms {
  const isFreeOverseasFaReturn = cand.returnPath === '해외FA자유복귀';
  const hasOriginalClub = cand.originalKboTeamId !== null && !isFreeOverseasFaReturn;
  const isOriginalClub = cand.originalKboTeamId !== null && cand.originalKboTeamId === teamId;
  const priceMultiplier = isFreeOverseasFaReturn
    ? isOriginalClub
      ? 0.95
      : 1.0
    : !hasOriginalClub
    ? 1.0
    : isOriginalClub
    ? 0.88
    : 1.12;
  // 만 35세 이상 베테랑은 현실적으로 1~2년 단기 계약으로 제한
  const years =
    cand.age >= 38
      ? Math.min(cand.demandedYears, cand.ability >= 84 ? 2 : 1)
      : cand.age >= 35
      ? Math.min(cand.demandedYears, cand.ability >= 76 ? 2 : 1)
      : Math.max(1, cand.demandedYears);
  const yearScale = cand.demandedYears > 0 ? years / cand.demandedYears : 1;
  const finalTotal = Number(
    Math.max(2.0, cand.demandedTotalBillion * yearScale * priceMultiplier * priceScale).toFixed(1)
  );
  const signingBonus = Number((finalTotal * 0.35).toFixed(1));
  const annualSalary = Number(((finalTotal - signingBonus) / Math.max(1, years)).toFixed(2));
  return {
    hasOriginalClub,
    isOriginalClub,
    priceMultiplier,
    years,
    finalTotal,
    signingBonus,
    annualSalary,
  };
}

/**
 * 해외파 추적 명단(amateurAndOverseas.overseasPlayers) 중 계약 종료·방출되어
 * KBO 복귀 자격(canSignOriginalClub)을 획득한 KBO 출신 선수들을 해외 복귀 시장 풀에 자동 동기화
 */
export function syncEligibleAlumniToOverseasReturnPoolInPlace(career: CareerSave): void {
  const ovList = career.amateurAndOverseas?.overseasPlayers;
  if (!ovList || ovList.length === 0) return;
  if (!career.overseasReturnPool) career.overseasReturnPool = [];

  const isoDate = getCurrentCareerDate(career).isoDate;
  const activeKboNames = new Set(
    Object.values(career.players)
      .filter((p) => p.rosterTier !== '은퇴' && p.rosterTier !== '해외이적')
      .map((p) => p.name)
  );

  // MLB 재계약·복귀·은퇴·제107조 실제 제한 중 선수는 미체결 복귀 시장에서 즉시 제거 (이중 소속 차단)
  career.overseasReturnPool = career.overseasReturnPool.filter((cand) => {
    if (cand.signed) return true;
    const matchedOv = ovList.find(
      (ov) => (cand.permanentId && ov.permanentId === cand.permanentId) || ov.name === cand.playerName
    );
    if (!matchedOv) return true;
    if (matchedOv.status === '은퇴' || matchedOv.status === 'KBO복귀완료') {
      return false;
    }
    if (matchedOv.originCategory === '아마추어직행') {
      // KBO 규약 제107조: 고교 졸업 후 해외 직행 선수는 2년 유예 + 병역 의무 해결 + 신인 드래프트 대상 (자유계약 복귀 풀 진입 전면 차단)
      return false;
    }
    if (
      matchedOv.status === '현역' ||
      matchedOv.status === '부상자명단' ||
      matchedOv.status === '재활경기'
    ) {
      return false;
    }
    const audit = evaluateOverseasReturnEligibility(matchedOv, isoDate);
    return audit.canSignOriginalClub;
  });

  for (const ov of ovList) {
    if (ov.status === '은퇴' || ov.status === 'KBO복귀완료') continue;
    if (ov.originCategory === '아마추어직행') continue;
    if (activeKboNames.has(ov.name)) continue;

    const audit = evaluateOverseasReturnEligibility(ov, isoDate);
    if (!audit.canSignOriginalClub) continue;

    const alreadyInPool = career.overseasReturnPool.some(
      (c) => (c.permanentId && c.permanentId === ov.permanentId) || c.playerName === ov.name
    );
    if (alreadyInPool) continue;

    const { clubName: lastClub, league: lastLeague } = resolveLastRealOverseasClubAndLeague(ov);
    const years = ov.age >= 35 ? (ov.ability >= 76 ? 2 : 1) : ov.age >= 33 ? 3 : 4;
    const annualEst = Math.max(3.5, (ov.ability - 64) * 0.85);
    const totalEst = Number(Math.max(6, annualEst * years * 1.15).toFixed(1));
    const isOverseasFaReturn = ov.originCategory === 'KBO출신(해외FA)';
    career.overseasReturnPool.push({
      id: `ovr-alumni-${career.season}-${ov.permanentId}`,
      permanentId: ov.permanentId,
      playerName: ov.name,
      originalKboTeamId: ov.originalKboTeamId,
      returnPath: isOverseasFaReturn
        ? '해외FA자유복귀'
        : ov.originalKboTeamId
          ? '포스팅·임의탈퇴복귀'
          : '해외직행(원소속없음)',
      role: ov.role,
      position: ov.position,
      age: ov.age,
      ability: ov.ability,
      potential: ov.potential,
      overseasClub: `${lastLeague} ${lastClub}`,
      overseasSummary: isOverseasFaReturn
        ? `KBO 해외 FA 진출 후 복귀 가능 (전 구단 자유 계약${ov.originalKboTeamId ? ` · 전 소속 ${KBO_TEAMS[ov.originalKboTeamId].shortName}` : ''})`
        : ov.originalKboTeamId
          ? `KBO 포스팅 진출 후 복귀 가능 (원소속 ${KBO_TEAMS[ov.originalKboTeamId].shortName} 단독 복귀권 적용)`
          : 'KBO 출신 해외파 자유 복귀 가능',
      demandedYears: years,
      demandedTotalBillion: totalEst,
    });
  }
}

/**
 * 사용자 구단 및 AI 9개 구단 공용 해외 복귀 선수 영입 처리 (in-place)
 */
export function signOverseasReturneeForTeamInPlace(
  next: CareerSave,
  candidateId: string,
  teamId: TeamId,
  options?: { dateStr?: string; priceScale?: number }
): { player: Player; finalTotal: number; finalYears: number; signingBonus: number } {
  ensureDeepFranchiseState(next);
  const cand = (next.overseasReturnPool ?? []).find((c) => c.id === candidateId && !c.signed);
  if (!cand) throw new Error('영입 가능한 해외 복귀 선수가 아닙니다.');

  // 이미 KBO 현역으로 등록된 선수 중복 영입 차단
  const alreadyActive = Object.values(next.players).some(
    (p) => p.name === cand.playerName && p.rosterTier !== '은퇴' && p.rosterTier !== '해외이적'
  );
  if (alreadyActive) {
    cand.signed = true;
    throw new Error(`${cand.playerName} 선수는 이미 KBO 구단에 등록되어 있습니다.`);
  }

  // KBO 규약 제107조: 고교 졸업 후 해외 직행 선수(배지훈·박효진 등)는 2년 유예기간 + 병역 의무 해결 + 신인 드래프트로만 입단 가능
  if (cand.returnPath === '해외직행(원소속없음)') {
    throw new Error(
      `[KBO 규약 제107조 위반] 고교 졸업 후 해외 직행 선수(${cand.playerName})는 해외 계약 종료 후 2년 유예기간 및 유예기간 내 병역 의무 해결 후 KBO 신인 드래프트를 통해서만 입단할 수 있습니다.`
    );
  }
  assertNotBlockedByArticle107(next, cand.playerName, cand.permanentId);

  // KBO 공식 규약: 포스팅·임의탈퇴 진출자는 원소속 구단 단독 복귀권 적용 / 해외 FA 진출자('해외FA자유복귀')는 전 구단 자유 계약 가능
  if (
    cand.returnPath !== '해외FA자유복귀' &&
    cand.originalKboTeamId !== null &&
    teamId !== cand.originalKboTeamId
  ) {
    throw new Error(
      `KBO 규약상 포스팅 진출 선수(${cand.playerName})는 국내 복귀 시 원소속 구단(${KBO_TEAMS[cand.originalKboTeamId].name})과만 복귀 계약을 체결할 수 있습니다.`
    );
  }

  const dateStr = options?.dateStr ?? getCurrentCareerDate(next).isoDate;
  const terms = getOverseasReturneeContractTerms(cand, teamId, options?.priceScale ?? 1.0);
  const { hasOriginalClub, isOriginalClub, years: finalYears, finalTotal, signingBonus, annualSalary } = terms;
  const isOverseasFaReturn = cand.returnPath === '해외FA자유복귀';
  const prevClubShort = cand.originalKboTeamId ? KBO_TEAMS[cand.originalKboTeamId].shortName : null;

  if (teamId === next.playerTeamId) {
    if (
      next.finances.cashBalanceBillion !== null &&
      signingBonus > 0 &&
      next.finances.cashBalanceBillion < signingBonus
    ) {
      throw new Error(`해외 복귀 영입 계약금(${signingBonus}억 원)이 부족합니다.`);
    }
    if (next.finances.cashBalanceBillion !== null) {
      next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - signingBonus).toFixed(2));
      next.finances.krwCashPaidBillion = Number(((next.finances.krwCashPaidBillion ?? 0) + signingBonus).toFixed(2));
      next.finances.signingBonusPaidBillion = Number(
        ((next.finances.signingBonusPaidBillion ?? 0) + signingBonus).toFixed(2)
      );
      next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + signingBonus).toFixed(2));
    } else if (signingBonus > 0) {
      next.finances.krwUnpaidBillion = Number((next.finances.krwUnpaidBillion + signingBonus).toFixed(2));
      if (!next.finances.obligations) next.finances.obligations = [];
      next.finances.obligations.push({
        id: `ob-ovr-ret-${cand.id}-${Date.now()}`,
        label: `해외파 복귀 계약금 · ${cand.playerName}`,
        currency: 'KRW',
        amount: Number(signingBonus.toFixed(2)),
        paidAmount: 0,
      });
    }
  } else if (signingBonus > 0) {
    adjustAiClubFinancesInPlace(next, teamId, -signingBonus);
  }

  cand.signed = true;
  cand.signedTeamId = teamId;
  cand.signedSeason = next.season;
  cand.signedDate = dateStr;
  cand.signedTotalBillion = finalTotal;
  cand.signedYears = finalYears;

  // 해외파 추적 명단(amateurAndOverseas.overseasPlayers)에 동일 선수가 존재하면 KBO복귀완료로 동기화 (이중 소속 차단)
  const matchedOv = next.amateurAndOverseas?.overseasPlayers.find(
    (ov) =>
      (cand.permanentId && ov.permanentId === cand.permanentId) ||
      (ov.name === cand.playerName && ov.status !== 'KBO복귀완료' && ov.status !== '은퇴')
  );

  // 방출 상태라도 직전 실제 해외 구단/리그 라벨 복원 (FA/방출 문자열 오염 방지)
  const resolvedOvClub = matchedOv ? resolveLastRealOverseasClubAndLeague(matchedOv) : null;
  const displayOverseasClub =
    resolvedOvClub && (cand.overseasClub.includes('FA/방출') || !cand.overseasClub.trim())
      ? `${resolvedOvClub.league} ${resolvedOvClub.clubName}`
      : cand.overseasClub;

  // 2027 이후 KBO→MLB 진출 선수의 기존 '해외이적' 레코드가 있으면 재활성화해 통산 기록 유지
  const permId = cand.permanentId ?? matchedOv?.permanentId ?? allocatePermanentPlayerId(next, 'KBO-OVR');
  const existingDeparted =
    (matchedOv?.sourceKboPlayerId &&
      next.players[matchedOv.sourceKboPlayerId]?.rosterTier === '해외이적'
      ? next.players[matchedOv.sourceKboPlayerId]
      : undefined) ??
    Object.values(next.players).find(
      (p) =>
        p.rosterTier === '해외이적' &&
        (p.permanentId === permId ||
          (p.name === cand.playerName && matchedOv?.birthYear && p.birthYear === matchedOv.birthYear))
    );

  const contractStartSeason =
    next.phase === 'OFFSEASON' && next.offseasonRolledOverSeason === next.season
      ? next.season
      : next.phase === 'OFFSEASON' || next.phase === 'POSTSEASON'
      ? next.season + 1
      : next.season;

  let player: Player;
  if (existingDeparted) {
    if (next.phase !== 'OFFSEASON') {
      resetPlayerSeasonStatsInPlace(existingDeparted);
    }
    existingDeparted.teamId = teamId;
    existingDeparted.formerTeamId = undefined;
    if (matchedOv?.militaryStatus) {
      existingDeparted.militaryStatus =
        matchedOv.militaryStatus === '복무중' ? '복무 중' : matchedOv.militaryStatus;
    }
    existingDeparted.rosterTier = '1군';
    existingDeparted.gameDayActive = true;
    existingDeparted.isReserveListed = true;
    existingDeparted.age = cand.age;
    existingDeparted.ability = cand.ability;
    existingDeparted.potential = Math.max(existingDeparted.potential, cand.potential);
    existingDeparted.previousLeagueClub = displayOverseasClub;
    existingDeparted.morale = '만족';
    existingDeparted.injury = null;
    existingDeparted.contract = {
      status: '확정',
      currency: 'KRW',
      years: finalYears,
      yearsRemaining: finalYears,
      annualSalary,
      signingBonus,
      totalValue: finalTotal,
      startSeason: contractStartSeason,
      endSeason: contractStartSeason + finalYears - 1,
      note: isOverseasFaReturn
        ? `해외 FA 자유 복귀 계약 (${displayOverseasClub}${prevClubShort ? ` · 전 소속 ${prevClubShort}` : ''})`
        : hasOriginalClub
        ? `해외 복귀 계약 (${displayOverseasClub} · 원소속 ${KBO_TEAMS[cand.originalKboTeamId!].shortName})`
        : `해외 직행 선수 KBO 입단 계약 (${displayOverseasClub} · 원소속 없음)`,
    };
    if (!existingDeparted.careerTeamHistory) existingDeparted.careerTeamHistory = [];
    if (matchedOv) {
      syncOverseasClubsIntoCareerHistoryInPlace(existingDeparted.careerTeamHistory, matchedOv, contractStartSeason);
    }
    const lastHist = existingDeparted.careerTeamHistory[existingDeparted.careerTeamHistory.length - 1];
    if (lastHist && !lastHist.toSeason) {
      lastHist.toSeason = Math.max(lastHist.fromSeason, contractStartSeason - 1);
    }
    existingDeparted.careerTeamHistory.push({
      teamLabel: KBO_TEAMS[teamId].name,
      teamId,
      league: 'KBO',
      fromSeason: contractStartSeason,
      transferDate: dateStr,
      moveType: '해외파 복귀',
      note: isOverseasFaReturn ? '해외 FA KBO 자유 복귀' : hasOriginalClub ? '해외파 KBO 복귀' : '해외 직행 KBO 입단',
    });
    existingDeparted.isOneClubMan =
      new Set(
        existingDeparted.careerTeamHistory
          .map((h) => h.teamId)
          .filter((t): t is TeamId => Boolean(t))
      ).size <= 1;
    reassignNonConflictingUniformNumber(next, existingDeparted, teamId);
    ensurePlayerOotpRatingsInPlace(existingDeparted);
    player = existingDeparted;
  } else {
    const newId = `ovr-${next.season}-${teamId}-${cand.id}`;
    player = {
      id: newId,
      permanentId: permId,
      birthYear: matchedOv?.birthYear ?? next.season - cand.age,
      birthDate: matchedOv?.birthDate ?? null,
      name: cand.playerName,
      teamId,
      category: '국내',
      role: cand.role,
      position: cand.position,
      pitchRole:
        cand.role === '투수'
          ? cand.position === 'SP'
            ? '선발'
            : cand.position === 'CL'
            ? '마무리'
            : '필승조'
          : undefined,
      age: cand.age,
      ability: cand.ability,
      potential: cand.potential,
      abilityStatus: '확정',
      form: 1,
      fatigue: 0,
      lastPitchedRound: -10,
      consecutiveAppearances: 0,
      rosterTier: '1군',
      gameDayActive: true,
      nationality: '한국',
      previousLeagueClub: displayOverseasClub,
      militaryStatus: matchedOv?.militaryStatus
        ? matchedOv.militaryStatus === '복무중'
          ? '복무 중'
          : matchedOv.militaryStatus
        : '군필',
      serviceYears: isOverseasFaReturn ? 8 : hasOriginalClub ? 7 : 0,
      clubTenureSeasons: isOriginalClub ? 7 : 1,
      registrationDays: isOverseasFaReturn ? 1160 : hasOriginalClub ? 1015 : 0,
      seasonRatingDelta: 0,
      lastEvaluatedAtTeamGames: next.gamesPlayed,
      morale: '만족',
      trainingFocus: null,
      injury: null,
      contract: {
        status: '확정',
        currency: 'KRW',
        years: finalYears,
        yearsRemaining: finalYears,
        annualSalary,
        signingBonus,
        totalValue: finalTotal,
        startSeason: contractStartSeason,
        endSeason: contractStartSeason + finalYears - 1,
        note: isOverseasFaReturn
          ? `해외 FA 자유 복귀 계약 (${displayOverseasClub}${prevClubShort ? ` · 전 소속 ${prevClubShort}` : ''})`
          : hasOriginalClub
          ? `해외 복귀 계약 (${displayOverseasClub} · 원소속 ${KBO_TEAMS[cand.originalKboTeamId!].shortName})`
          : `해외 직행 선수 KBO 입단 계약 (${displayOverseasClub} · 원소속 없음)`,
      },
      stats: cand.role === '타자' ? emptyBatterStats() : emptyPitcherStats(),
      postseasonStats: cand.role === '타자' ? emptyBatterStats() : emptyPitcherStats(),
      acquisitionInfo: {
        type: 'FA/트레이드',
        label: isOverseasFaReturn
          ? `해외 FA 자유 복귀 (${displayOverseasClub})`
          : hasOriginalClub
          ? `해외 복귀 (${displayOverseasClub})`
          : `해외 직행 입단 (${displayOverseasClub} · 원소속 없음)`,
      },
    };
    const realProf = findRealPlayerClubProfile(cand.playerName, cand.originalKboTeamId ?? undefined);
    const cleanOverseasClub = displayOverseasClub
      .replace(/^(APB|MLB|AAA|AA|High-A|Single-A|Rookie|JPB|JPB2군|NPB|NPB2군)\s+/i, '')
      .replace(/\s*\((?:APB|MLB|JPB|NPB)\)\s*$/i, '')
      .split(/[·(/]/)[0]
      .trim();
    const overseasFrom = Math.max(2018, next.season - Math.max(2, cand.age >= 29 ? 4 : 3));
    const history = realProf
      ? realProf.history.map((h) => ({ ...h, league: h.league ?? (h.teamId ? 'KBO' : undefined) }))
      : [
          ...(cand.originalKboTeamId
            ? [
                {
                  teamLabel: KBO_TEAMS[cand.originalKboTeamId].name,
                  teamId: cand.originalKboTeamId,
                  league: 'KBO' as const,
                  fromSeason: Math.max(2014, overseasFrom - 5),
                  toSeason: Math.max(2014, overseasFrom - 1),
                },
              ]
            : []),
          {
            teamLabel: cleanOverseasClub || displayOverseasClub,
            league: 'MLB' as const,
            mlbTeamName: cleanOverseasClub || displayOverseasClub,
            fromSeason: overseasFrom,
            toSeason: Math.max(overseasFrom, next.season - 1),
            note: 'APB 활약',
          },
        ];
    if (matchedOv) {
      syncOverseasClubsIntoCareerHistoryInPlace(history, matchedOv, contractStartSeason);
    }
    const lastHist = history[history.length - 1];
    if (lastHist && !lastHist.toSeason) {
      lastHist.toSeason = Math.max(lastHist.fromSeason, contractStartSeason - 1);
    }
    history.push({
      teamLabel: KBO_TEAMS[teamId].name,
      teamId,
      league: 'KBO',
      fromSeason: contractStartSeason,
      transferDate: dateStr,
      moveType: '해외파 복귀',
      note: isOverseasFaReturn ? '해외 FA KBO 자유 복귀' : hasOriginalClub ? '해외파 KBO 복귀' : '해외 직행 KBO 입단',
    });
    player.careerTeamHistory = history;
    player.isOneClubMan =
      new Set(history.map((h) => h.teamId).filter((t): t is TeamId => Boolean(t))).size <= 1;
    reassignNonConflictingUniformNumber(next, player, teamId);
    ensurePlayerOotpRatingsInPlace(player);
    next.players[newId] = player;
  }

  if (matchedOv) {
    const prevClubInfo = resolveLastRealOverseasClubAndLeague(matchedOv);
    matchedOv.status = 'KBO복귀완료';
    matchedOv.league = 'FA/방출';
    matchedOv.sourceKboPlayerId = player.id;
    matchedOv.transferHistory.unshift({
      date: dateStr,
      season: next.season,
      eventType: 'KBO복귀',
      fromClub: prevClubInfo.clubName,
      toClub: KBO_TEAMS[teamId].name,
      fromLeague: prevClubInfo.league,
      note: `${KBO_TEAMS[teamId].name} ${finalYears}년 총액 ${finalTotal}억 원 입단 계약`,
    });
  }

  const { maxRegistered: ovMaxReg, maxGameDayActive: ovMaxAct } = getKboFirstTeamLimits(next, dateStr);
  const ovDest1st = Object.values(next.players).filter(
    (pl) => pl.teamId === teamId && pl.rosterTier === '1군' && pl.id !== player.id
  );
  if (ovDest1st.length >= ovMaxReg) {
    player.rosterTier = '2군';
    player.gameDayActive = false;
  } else {
    player.rosterTier = '1군';
    player.gameDayActive = !player.injury && ovDest1st.filter((pl) => pl.gameDayActive).length < ovMaxAct;
  }

  const ts = next.teams[teamId];
  if (ts && player.rosterTier === '1군') {
    const alreadyInTeam =
      ts.rotationOrder.includes(player.id) ||
      ts.bullpenOrder.includes(player.id) ||
      ts.lineupOrder.includes(player.id) ||
      ts.benchOrder.includes(player.id);
    if (!alreadyInTeam) {
      if (player.role === '투수') {
        if (player.position === 'SP' && ts.rotationOrder.length < 5) {
          ts.rotationOrder.push(player.id);
        } else {
          ts.bullpenOrder.unshift(player.id);
        }
      } else {
        ts.benchOrder.unshift(player.id);
      }
    }
  }

  syncSeasonRookieEligibilityInPlace(next);

  const teamShort = KBO_TEAMS[teamId].shortName;
  const detailText = isOverseasFaReturn
    ? `KBO 해외 FA 진출 선수(${prevClubShort ? `전 소속 ${prevClubShort} · ` : ''}원소속 제한 없음) · 전 구단 자유 계약 복귀`
    : !hasOriginalClub
    ? '고교 졸업 후 해외 직행 선수(원소속 구단 없음) · 전 구단 동등 조건 계약'
    : isOriginalClub
    ? `원소속 구단(${KBO_TEAMS[cand.originalKboTeamId!].shortName}) 우선협상권 적용`
    : `원소속 구단(${KBO_TEAMS[cand.originalKboTeamId!].shortName}) 협상 결렬 후 영입 성사`;

  next.transactionLogs.unshift({
    id: `tx-ovr-sign-${Date.now()}-${teamId}-${cand.id}`,
    date: dateStr,
    type: '계약',
    teamId,
    summary: `[해외 복귀 영입] ${teamShort} ← ${cand.playerName} (${finalYears}년 총액 ${finalTotal}억 원 · 계약금 ${signingBonus}억)`,
    detail: detailText,
  });

  if (!next.newsFeed) next.newsFeed = [];
  const headline = `[해외 복귀 영입] ${teamShort}, ${cand.playerName}(${cand.position})과 ${finalYears}년 ${finalTotal}억 원 계약`;
  if (!next.newsFeed.some((n) => n.headline === headline && n.date === dateStr)) {
    next.newsFeed.unshift({
      id: `news-ovr-sign-${contractStartSeason}-${teamId}-${cand.id}`,
      season: contractStartSeason,
      date: dateStr,
      category: '이적·계약',
      headline,
      body: `${displayOverseasClub} 출신 ${cand.playerName}(${cand.age}세 · OVR ${cand.ability}) 선수가 ${KBO_TEAMS[teamId].name}와 ${finalYears}년 총액 ${finalTotal}억 원(계약금 ${signingBonus}억 · 연봉 ${annualSalary}억) 계약을 체결했습니다. (${detailText})`,
      teamId,
      isHighlight: true,
    });
  }

  recordLeagueAcquisitionInPlace(
    next,
    {
      dedupeKey: `overseas-return-${contractStartSeason}-${cand.id}-${teamId}`,
      season: contractStartSeason,
      date: dateStr,
      category: 'FA',
      playerId: player.id,
      playerName: cand.playerName,
      position: cand.position,
      previousTeamLabel: displayOverseasClub,
      acquiringTeamId: teamId,
      contractAmountLabel: `${finalYears}년 ${finalTotal}억 원`,
      note: isOverseasFaReturn ? '해외 FA 자유 복귀' : hasOriginalClub ? '해외 복귀 영입' : '해외 직행 입단',
    },
    { pushNewsAlert: false }
  );

  next.updatedAt = new Date().toISOString();
  return { player, finalTotal, finalYears, signingBonus };
}

export function signOverseasReturnee(
  career: CareerSave,
  candidateId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const { nextCareer, backupSnapshot } = executeAtomicCareerMutation(career, (next) => {
    signOverseasReturneeForTeamInPlace(next, candidateId, next.playerTeamId);
    ensureDeepFranchiseState(next);
  });

  return { nextCareer, backupSnapshot };
}

function estimateClubPayrollBillion(career: CareerSave, teamId: TeamId): number {
  return computeOfficialSalaryCapSummary(career, teamId).teamTop40PayrollBillion;
}

function evaluateAiClubNeedForReturnee(
  career: CareerSave,
  teamId: TeamId,
  cand: OverseasReturnCandidate,
  capBillion: number,
  rng: SeededRng,
  allowNonOriginalClub: boolean
): number {
  const isOrig = cand.originalKboTeamId !== null && cand.originalKboTeamId === teamId;
  // KBO 포스팅 진출 선수(해외FA자유복귀 제외)는 원소속 구단 외 타 구단이 절대 가로챌 수 없음
  if (cand.returnPath !== '해외FA자유복귀' && cand.originalKboTeamId !== null && !isOrig) {
    return -999;
  }
  void allowNonOriginalClub;

  const terms = getOverseasReturneeContractTerms(cand, teamId);
  const currentPayroll = estimateClubPayrollBillion(career, teamId);
  const projectedPayroll = currentPayroll + terms.annualSalary;
  if (projectedPayroll > capBillion * 1.28) {
    return -999;
  }

  const teamPlayers = Object.values(career.players).filter(
    (p) => p.teamId === teamId && (p.rosterTier === '1군' || p.rosterTier === '2군')
  );
  const samePosPlayers = teamPlayers
    .filter((p) => p.position === cand.position && p.role === cand.role)
    .sort((a, b) => b.ability - a.ability);

  const benchmarkOvr =
    cand.position === 'SP'
      ? (samePosPlayers[2]?.ability ?? 67)
      : cand.position === 'RP' || cand.position === 'CL'
      ? (samePosPlayers[1]?.ability ?? 68)
      : (samePosPlayers[0]?.ability ?? 67);

  const upgradeDelta = cand.ability - benchmarkOvr;
  let score = 48 + upgradeDelta * 2.4 + (cand.ability - 70) * 1.1;

  if (cand.returnPath === '해외FA자유복귀') {
    if (isOrig) score += 10;
  } else if (isOrig) {
    score += 36;
  } else if (cand.originalKboTeamId !== null) {
    score -= 12;
  }

  if (projectedPayroll <= capBillion * 0.95) score += 10;
  else if (projectedPayroll <= capBillion * 1.05) score += 2;
  else if (projectedPayroll > capBillion * 1.15) score -= 22;

  if (cand.age <= 29 && cand.potential >= 78) score += 6;
  score += rng.next() * 14 - 7;
  return score;
}

/**
 * 타 구단(AI 9개 구단)의 해외 복귀 선수 시장 영입 평가 및 계약 체결 (in-place)
 * - FA 입찰 라운드, 캘린더 경과, 오프시즌 마감 시 호출
 * - 사용자 구단은 자동 계약하지 않음 (단장 직접 승인 원칙 유지)
 */
export function runAiClubsOverseasReturneeMarketInPlace(
  career: CareerSave,
  options?: {
    dateStr?: string;
    maxSignings?: number;
    roundSeed?: number;
    forceSign?: boolean;
  }
): { signedSummaries: string[] } {
  ensureDeepFranchiseState(career);
  const dateStr = options?.dateStr ?? getCurrentCareerDate(career).isoDate;
  const maxSignings = options?.maxSignings ?? 1;
  const roundSeed = options?.roundSeed ?? 1;
  const forceSign = Boolean(options?.forceSign);
  const capBillion = getOfficialAnnualKboCapBillion(career.season);
  const rng = new SeededRng(
    (career.seed * 73 + career.season * 1301 + roundSeed * 97 + dateStr.length * 17) >>> 0
  );

  const signedSummaries: string[] = [];
  const unsigned = (career.overseasReturnPool ?? []).filter((c) => !c.signed);
  const aiTeams = getActiveTeamIds(career).filter((tid) => tid !== career.playerTeamId);

  for (const cand of unsigned) {
    if (signedSummaries.length >= maxSignings) break;

    // 제107조 2년 유예·병역 의무 미해결 해외 직행 선수는 AI 구단도 자유계약 영입 불가
    if (cand.returnPath === '해외직행(원소속없음)') continue;
    try {
      assertNotBlockedByArticle107(career, cand.playerName, cand.permanentId);
    } catch {
      continue;
    }

    const allowNonOrig = forceSign || roundSeed >= 2;
    const scored = aiTeams
      .map((tid) => ({
        teamId: tid,
        score: evaluateAiClubNeedForReturnee(career, tid, cand, capBillion, rng, allowNonOrig),
      }))
      .filter((item) => item.score > (forceSign ? 20 : 48))
      .sort((a, b) => b.score - a.score);

    if (scored.length === 0) continue;
    const signChance = forceSign ? 1.0 : roundSeed >= 2 ? 0.85 : 0.72;
    if (rng.next() > signChance) continue;

    const winner = scored[0];
    // 복수 AI 구단 경합 시 약간 프리미엄 반영 (1.00~1.06)
    const competitiveScale =
      scored.length >= 2 && scored[1].score >= scored[0].score - 6 ? 1.04 : 1.0;

    try {
      const res = signOverseasReturneeForTeamInPlace(career, cand.id, winner.teamId, {
        dateStr,
        priceScale: competitiveScale,
      });
      signedSummaries.push(
        `${KBO_TEAMS[winner.teamId].shortName} ← ${cand.playerName} (해외복귀 ${res.finalYears}년 ${res.finalTotal}억)`
      );
    } catch {
      // Skip if duplicate or invalid
    }
  }

  // 추가로 amateurAndOverseas에 방출/복귀자격 보유한 AI 구단 출신 해외파도 자동 복귀 처리
  // (해외 FA 진출자는 전 구단 자유 복귀 대상이므로 위 overseasReturnPool 시장에서만 경쟁 영입)
  const ovList = career.amateurAndOverseas?.overseasPlayers ?? [];
  for (const ov of ovList) {
    if (signedSummaries.length >= maxSignings) break;
    if (ov.status === '은퇴' || ov.status === 'KBO복귀완료') continue;
    if (ov.originCategory === '아마추어직행' || ov.originCategory === 'KBO출신(해외FA)') continue;
    if (!ov.originalKboTeamId || ov.originalKboTeamId === career.playerTeamId) continue;

    const audit = evaluateOverseasReturnEligibility(ov, dateStr);
    if (!audit.canSignOriginalClub) continue;
    if (!forceSign && rng.next() > 0.65) continue;

    const returnTeamId = ov.originalKboTeamId;
    const years = ov.age >= 35 ? (ov.ability >= 76 ? 2 : 1) : ov.age >= 33 ? 2 : 4;
    const annualBillion = Math.max(4, Math.min(28, Number(((ov.ability - 62) * 0.85).toFixed(1))));
    const { totalBillion } = completeOverseasReturnToKboInPlace(career, ov, returnTeamId, {
      years,
      annualBillion,
      signingBonusBillion: Number((annualBillion * 0.4).toFixed(1)),
      isoDate: dateStr,
      notePrefix: '해외파 원소속 구단 복귀',
    });
    signedSummaries.push(
      `${KBO_TEAMS[returnTeamId].shortName} ← ${ov.name} (해외복귀 ${years}년 ${totalBillion}억)`
    );
  }

  return { signedSummaries };
}

/**
 * 해외 복귀 시장 1라운드 단독 진행 (AI 9개 구단의 해외 복귀 선수 영입 경쟁 반영)
 */
export function advanceOverseasReturneeMarketRound(career: CareerSave): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
  signedSummaries: string[];
} {
  let signedSummaries: string[] = [];
  const { nextCareer, backupSnapshot } = executeAtomicCareerMutation(career, (next) => {
    const roundSeed = ((next.overseasReturnPool ?? []).filter((c) => c.signed).length + 1) * 3 + 1;
    const res = runAiClubsOverseasReturneeMarketInPlace(next, {
      dateStr: getCurrentCareerDate(next).isoDate,
      maxSignings: 1,
      roundSeed,
      forceSign: true,
    });
    signedSummaries = res.signedSummaries;
    next.updatedAt = new Date().toISOString();
  });
  return { nextCareer, backupSnapshot, signedSummaries };
}

// =============================================================================
// 16. 5 CORE FRONT OFFICE SCENARIOS, EMERGENCY OPS & STAFF POACHING (#11, #22, #36)
// =============================================================================
export function maybeTriggerDeepFrontOfficeEvent(
  career: CareerSave,
  rng: SeededRng,
  dateStr: string
): void {
  ensureDeepFranchiseState(career);
  if (!career.clubEvents) career.clubEvents = [];
  const unresolvedCount = career.clubEvents.filter((e) => !e.resolved).length;
  if (unresolvedCount >= 2) return; // Avoid spamming multiple unresolved emergencies at once

  const standings = computeStandings(career.gamesLedger, getActiveTeamIds(career));
  const myRow = standings.find((r) => r.teamId === career.playerTeamId);
  const myRank = myRow?.rank ?? 5;

  // Scenario 1: 구단주 긴급 면담 (성적 부진 시 감독 교체 요구)
  const alreadyOwnerMeeting = career.clubEvents.some(
    (e) => e.type === '구단주긴급면담' && e.date.startsWith(`${career.season}`)
  );
  if (!alreadyOwnerMeeting && career.gamesPlayed >= 42 && myRank >= 8 && rng.next() < 0.35) {
    const mgr = (career.coaches[career.playerTeamId] ?? []).find((c) => c.role === '감독');
    career.clubEvents.unshift({
      id: `ev-owner-${career.season}-${career.gamesPlayed}`,
      date: dateStr,
      type: '구단주긴급면담',
      title: `구단주 긴급 면담: 리그 ${myRank}위 부진에 따른 감독 교체 요구`,
      description: `구단주가 최근 성적 부진(${myRow?.wins ?? 0}승 ${myRow?.losses ?? 0}패 · ${myRank}위)을 이유로 ${
        mgr?.name ?? '현 감독'
      } 사령탑의 전격 교체를 압박하고 있습니다.`,
      targetCoachId: mgr?.id,
      choices: [
        { id: 'fire_manager', label: '구단주 요구 수용 · 감독 경질 및 새 사령탑 선임', effectPreview: '구단주 신뢰 +10 · 위약금 3억 지출 · 팀 분위기 일시 하락' },
        { id: 'defend_manager', label: '현 감독 강력 재신임 (단장 책임 선언)', effectPreview: '감독 관계 +15 · 팀 분위기 [좋음] · 구단주 신뢰 -8' },
        { id: 'probation', label: '향후 15경기 조건부 유예 합의', effectPreview: '구단주 신뢰 -2 · 선수단 긴장감 및 컨디션 +1' },
      ],
    });
    return;
  }

  // Scenario 2: 시즌 중 타 구단 코치 빼가기는 현실 KBO에 맞지 않으므로 오프시즌 코칭스태프 개편 시에만 발생하도록 제거.

  // Scenario 3: 프랜차이즈 스타 장기계약/이적 요청 (#36) — 5년차 이상 & 잔여 계약 1년 이하 핵심 선수만 현실적으로 대상
  const alreadyStarReq = career.clubEvents.some(
    (e) => e.type === '스타이적요청' && e.date.startsWith(`${career.season}`)
  );
  if (!alreadyStarReq && career.gamesPlayed >= 66 && rng.next() < 0.22) {
    const star = Object.values(career.players)
      .filter(
        (p) =>
          p.teamId === career.playerTeamId &&
          p.category === '국내' &&
          p.rosterTier === '1군' &&
          p.ability >= 81 &&
          p.serviceYears >= 5 &&
          (p.contract.yearsRemaining ?? 1) <= 1 &&
          !p.contract.pendingExtension &&
          p.salaryNegotiationStatus !== '협상완료'
      )
      .sort((a, b) => b.ability - a.ability)[0];
    if (star) {
      career.clubEvents.unshift({
        id: `ev-star-${career.season}-${career.gamesPlayed}`,
        date: dateStr,
        type: '스타이적요청',
        title: `프랜차이즈 스타 ${star.name}, 거취 면담 및 장기계약/이적 요청`,
        description: `${star.name}(${star.position} · OVR ${star.ability} · ${star.serviceYears}년차) 측 에이전트가 구단 비전과 대우를 확인하고자 하며, 장기 연장 계약이 어려울 경우 트레이드를 고려해 달라고 요청했습니다.`,
        targetPlayerId: star.id,
        metaCostBillion: 14,
        choices: [
          { id: 'extend_star', label: '4년 장기 연장 계약금 즉시 지급 (계약금 14억)', effectPreview: `${star.name} 4년 연장 · 사기 [만족] · 팬 여론 +8` },
          { id: 'trade_block', label: '트레이드 검토 수용 (시장가치 매물 등재)', effectPreview: '계약금 절약 · 선수 사기 [불만] · 트레이드 탭에서 매각 가능' },
          { id: 'persuade_star', label: '시즌 후 협상 약속 및 구단 비전 설득', effectPreview: '비용 0 · 팀 성적 상위권이면 만족, 하위권이면 불만 지속' },
        ],
      });
      return;
    }
  }

  // Scenario 4: 핵심 선수 해외 진출 선언 대비 (#10, #36) — 이미 포스팅을 신청·진행한 선수는 제외
  const alreadyOverseasEv = career.clubEvents.some(
    (e) => e.type === '핵심해외진출' && e.date.startsWith(`${career.season}`)
  );
  if (!alreadyOverseasEv && career.gamesPlayed >= 90 && rng.next() < 0.25) {
    const ace = Object.values(career.players).find(
      (p) =>
        p.teamId === career.playerTeamId &&
        p.overseasInterest === '적극희망' &&
        p.rosterTier === '1군' &&
        !hasAlreadyPursuedPostingForOverseas(career, p)
    );
    if (ace) {
      career.clubEvents.unshift({
        id: `ev-overseas-${career.season}-${career.gamesPlayed}`,
        date: dateStr,
        type: '핵심해외진출',
        title: `핵심 전력 ${ace.name}, 시즌 후 해외 리그(APB/JPB) 도전 공식 의향 전달`,
        description: `${ace.name}(${ace.position} · 만 ${ace.age}세)이 시즌 종료 후 해외 진출 도전 의사를 구단에 전달했습니다. 전력 공백 대비 전략을 선택하세요.`,
        targetPlayerId: ace.id,
        metaCostBillion: 6,
        choices: [
          { id: 'support_and_scout', label: '해외 도전 지지 + 대체 유망주 집중 육성 (6억 투자)', effectPreview: `${ace.name} 사기·컨디션 +2 · 동일 포지션 2군 유망주 잠재력 +2` },
          { id: 'retention_bonus', label: '잔류 설득 특별 보너스 제안 (8억 투자)', effectPreview: '해외 진출 의향 완화 · 구단 자금 -8억' },
        ],
      });
      return;
    }
  }

  // Scenario 5: 구단 비상 운영 이벤트 (#11: 구장 보수 / 예산 축소 / 긴급 전력 보강)
  const alreadyEmerg = career.clubEvents.some(
    (e) => e.type === '비상운영' && e.date.startsWith(`${career.season}`)
  );
  if (!alreadyEmerg && career.gamesPlayed >= 36 && rng.next() < 0.24) {
    const fc = career.finances.facilityCondition!;
    if (fc.stadium < 78 || rng.next() < 0.5) {
      career.clubEvents.unshift({
        id: `ev-emerg-${career.season}-${career.gamesPlayed}`,
        date: dateStr,
        type: '비상운영',
        title: '비상 운영 경보: 홈 구장 안전 점검 및 조명·배수 긴급 보수 필요',
        description: '장마철을 앞두고 홈 구장 배수 설비와 외야 펜스 안전 보강이 권고되었습니다. 긴급 보수 또는 임시 운영 계획을 결정해야 합니다.',
        metaCostBillion: 5,
        choices: [
          { id: 'full_repair', label: '즉시 전면 긴급 보수 (5억 원)', effectPreview: '구장 컨디션 100% 회복 · 팬 여론 +6 · 부상 위험 감소' },
          { id: 'minimal_patch', label: '최소 응급 조치만 진행 (1.5억 원)', effectPreview: '비용 절감 · 구장 컨디션 -6 · 팬 여론 -4' },
        ],
      });
    } else {
      career.clubEvents.unshift({
        id: `ev-budget-${career.season}-${career.gamesPlayed}`,
        date: dateStr,
        type: '비상운영',
        title: '비상 운영 통보: 모기업 경기 침체로 구단주 시즌 운영비 긴축 요청',
        description: '모기업 재무본부에서 하반기 구단 예산 효율화를 요청했습니다. 비용 절감안과 구단 자구책을 선택하세요.',
        choices: [
          { id: 'cut_budget', label: '긴축 경영 수용 (비필수 운영비 절감)', effectPreview: '구단주 신뢰 +6 · 구단 현금 +4억 · 팀 사기 소폭 하락' },
          { id: 'keep_invest', label: '우승 도전 투자 유지 설득', effectPreview: '선수단 사기 유지 · 구단주 신뢰 -5 · 성적 압박 증가' },
        ],
      });
    }
  }
}

export function resolveDeepClubEvent(
  career: CareerSave,
  eventId: string,
  choiceId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave; summary: string } | null {
  const existing = (career.clubEvents ?? []).find((e) => e.id === eventId);
  if (
    !existing ||
    !['구단주긴급면담', '스타이적요청', 'FA경쟁입찰', '코치스카우트', '핵심해외진출', '비상운영'].includes(
      existing.type
    )
  ) {
    return null; // Let legacy handler handle older event types
  }
  if (existing.resolved) {
    return {
      nextCareer: career,
      backupSnapshot: career,
      summary: existing.resolutionSummary ?? '이미 처리된 구단 이벤트입니다.',
    };
  }

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  ensureDeepFranchiseState(next);
  const ev = (next.clubEvents ?? []).find((e) => e.id === eventId)!;
  let summary = '결정을 완료했습니다.';

  const spendClubEventCash = (
    amountBillion: number,
    obId: string,
    obLabel: string,
    errIfInsufficient?: string
  ) => {
    const amt = Number(Math.max(0, amountBillion).toFixed(2));
    if (amt <= 0) return;
    if (next.finances.cashBalanceBillion !== null) {
      if (errIfInsufficient && next.finances.cashBalanceBillion < amt) {
        throw new Error(errIfInsufficient);
      }
      next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - amt).toFixed(2));
      next.finances.krwCashPaidBillion = Number(((next.finances.krwCashPaidBillion ?? 0) + amt).toFixed(2));
      next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + amt).toFixed(2));
    } else {
      next.finances.krwUnpaidBillion = Number(((next.finances.krwUnpaidBillion ?? 0) + amt).toFixed(2));
      next.finances.obligations = next.finances.obligations ?? [];
      next.finances.obligations.push({
        id: obId,
        label: obLabel,
        currency: 'KRW',
        amount: amt,
        paidAmount: 0,
      });
    }
  };

  if (ev.type === '구단주긴급면담') {
    if (choiceId === 'fire_manager') {
      // FA 코치 풀이 아직 초기화되지 않았으면 실제 FA 시드로 안전 보충
      if (!next.faCoaches || next.faCoaches.length === 0) {
        const hiredNames = collectOccupiedRealCoachSeedNames(next, { includeFa: false });
        next.faCoaches = REAL_FA_COACH_SEEDS.filter((s) => !hiredNames.has(s.name)).map((s, idx) =>
          toCoach(s, 'FA', `ev-fa-${idx}`, false, false)
        );
      }
      const faMgr = (next.faCoaches ?? [])
        .filter((c) => c.role === '감독' && c.name !== '선동연')
        .sort((a, b) => b.ability - a.ability)[0];
      if (faMgr) {
        const cost = 3;
        spendClubEventCash(
          cost,
          `ob-ev-fire-mgr-${Date.now()}`,
          '감독 교체 위약금',
          `감독 교체 위약금(${cost}억 원)이 부족합니다.`
        );
        const prevStaff = next.coaches[next.playerTeamId] ?? [];
        const firedManagers = prevStaff.filter((c) => c.role === '감독');
        const nextFa = (next.faCoaches ?? []).filter((c) => c.id !== faMgr.id);
        for (const fm of firedManagers) {
          if (!nextFa.some((c) => c.id === fm.id)) {
            nextFa.push({
              ...fm,
              teamId: 'FA',
              confirmed: false,
              isIncumbent: false,
              isActingManager: false,
            });
          }
        }
        next.coaches[next.playerTeamId] = [
          { ...faMgr, teamId: next.playerTeamId, confirmed: true, isActingManager: false },
          ...prevStaff.filter((c) => c.role !== '감독'),
        ];
        next.faCoaches = nextFa;
        const firedName = firedManagers[0]?.name ?? '기존 감독';
        const evDateIso = getCurrentCareerDate(next).isoDate;
        const myRowNow = computeStandings(next.gamesLedger, getActiveTeamIds(next)).find((r) => r.teamId === next.playerTeamId);
        next.managerFirings = next.managerFirings ?? [];
        next.managerFirings.unshift({
          id: `fire-ev-${Date.now()}-${next.playerTeamId}`,
          date: evDateIso,
          season: next.season,
          teamId: next.playerTeamId,
          firedManagerName: firedName,
          newManagerName: faMgr.name,
          reason: '구단주 긴급 면담 요구 수용에 따른 사령탑 교체',
          rankAtFiring: myRowNow?.rank ?? 5,
          winPctAtFiring: myRowNow?.pct ?? 0.5,
        });
        next.firedManagerTeamsThisSeason = Array.from(
          new Set([...(next.firedManagerTeamsThisSeason ?? []), next.playerTeamId])
        );
        summary = `구단주 요구를 수용해 사령탑을 교체하고 ${faMgr.name} 신임 감독을 선임했습니다 (위약금 3억).`;
      } else {
        summary = '현재 선임 가능한 FA 감독이 없어 위약금 차감 없이 현 체제를 유지했습니다.';
      }
      if (next.ownerEval) next.ownerEval.ownerTrust = Math.min(100, next.ownerEval.ownerTrust + 10);
    } else if (choiceId === 'defend_manager') {
      next.teams[next.playerTeamId].atmosphere = '좋음';
      if (next.ownerEval) next.ownerEval.ownerTrust = Math.max(15, next.ownerEval.ownerTrust - 8);
      summary = '현 감독을 강력히 재신임했습니다. 선수단 결속이 높아졌지만 구단주 신뢰가 하락했습니다.';
    } else {
      if (next.ownerEval) next.ownerEval.ownerTrust = Math.max(20, next.ownerEval.ownerTrust - 2);
      for (const p of Object.values(next.players)) {
        if (p.teamId === next.playerTeamId && p.rosterTier === '1군') p.form = Math.min(5, p.form + 1);
      }
      summary = '향후 15경기 조건부 반등 유예에 합의했습니다. 선수단 집중력이 높아졌습니다.';
    }
  } else if (ev.type === '코치스카우트') {
    const cost = ev.metaCostBillion ?? 2.5;
    if (choiceId === 'retain_coach') {
      spendClubEventCash(
        cost,
        `ob-ev-retain-coach-${Date.now()}`,
        '핵심 코치 잔류 인상 비용',
        `코치 잔류 인상 비용(${cost}억 원)이 부족합니다.`
      );
      const coach = (next.coaches[next.playerTeamId] ?? []).find((c) => c.id === ev.targetCoachId);
      if (coach) coach.annualSalaryBillion = Number((coach.annualSalaryBillion + 0.8).toFixed(2));
      summary = `${coach?.name ?? '핵심 코치'}의 연봉 인상 재계약(${cost}억 원)으로 인재 유출을 막아냈습니다.`;
    } else {
      const leaving = (next.coaches[next.playerTeamId] ?? []).find((c) => c.id === ev.targetCoachId);
      if (leaving && ev.targetTeamId) {
        const destTeamId = ev.targetTeamId;
        next.coaches[next.playerTeamId] = (next.coaches[next.playerTeamId] ?? []).filter((c) => c.id !== leaving.id);
        const replacement = (next.faCoaches ?? []).find((c) => c.role === leaving.role);
        if (replacement) {
          next.coaches[next.playerTeamId].push({ ...replacement, teamId: next.playerTeamId, confirmed: true });
          next.faCoaches = (next.faCoaches ?? []).filter((c) => c.id !== replacement.id);
        }

        // 실제 영입 구단 코칭스태프에 영구 배치 (시즌 종료 후에도 소속 유지!)
        const destStaff = [...(next.coaches[destTeamId] ?? [])];
        const hasDestMgr = destStaff.some((c) => c.role === '감독');
        const promotedRole: Coach['role'] =
          !hasDestMgr || leaving.role === '수석코치' ? '감독' : '수석코치';
        const displaced = destStaff.find((c) => c.role === promotedRole);
        const filteredDest = destStaff.filter((c) => c.role !== promotedRole && c.name !== leaving.name);
        if (displaced) {
          if (!next.faCoaches) next.faCoaches = [];
          if (!next.faCoaches.some((fc) => fc.name === displaced.name)) {
            next.faCoaches.unshift({
              ...displaced,
              teamId: 'FA',
              confirmed: false,
              isIncumbent: false,
              careerNote: `FA · 전 ${KBO_TEAMS[destTeamId].shortName} ${displaced.role}`,
            });
          }
        }
        const transferredCoach: Coach = {
          ...leaving,
          teamId: destTeamId,
          role: promotedRole,
          contractYears: 2,
          annualSalaryBillion: Number(
            Math.max(leaving.annualSalaryBillion + 0.6, promotedRole === '감독' ? 3.2 : 1.9).toFixed(1)
          ),
          confirmed: true,
          isIncumbent: false,
          isActingManager: false,
          subRatings: buildCoachSubRatings(promotedRole, leaving.ability, leaving.name),
          careerNote: `${KBO_TEAMS[destTeamId].shortName} ${promotedRole} (전 ${KBO_TEAMS[next.playerTeamId].shortName} ${leaving.role} 승격 이적)`,
        };
        filteredDest.push(transferredCoach);
        const roleOrder = (role: Coach['role']) => COACH_ROLES.indexOf(role);
        filteredDest.sort((a, b) => roleOrder(a.role) - roleOrder(b.role));
        next.coaches[destTeamId] = filteredDest;

        next.teams[next.playerTeamId].fanSentiment = Math.min(100, (next.teams[next.playerTeamId].fanSentiment ?? 65) + 4);
        summary = `${leaving.name} ${leaving.role}이(가) ${KBO_TEAMS[destTeamId].shortName} ${promotedRole}(으)로 정식 승격 이적했습니다. 빈 자리에 ${
          replacement?.name ?? '내부 코치'
        }를 배치했습니다.`;
      }
    }
    const po = (next.staffPoachingOffers ?? []).find((o) => o.staffId === ev.targetCoachId && !o.resolved);
    if (po) {
      po.resolved = true;
      po.outcome = summary;
    }
  } else if (ev.type === '스타이적요청') {
    const rawStar = ev.targetPlayerId ? next.players[ev.targetPlayerId] : null;
    const p =
      rawStar &&
      rawStar.teamId === next.playerTeamId &&
      rawStar.rosterTier !== '은퇴' &&
      rawStar.rosterTier !== '해외이적' &&
      rawStar.rosterTier !== 'FA' &&
      rawStar.rosterTier !== '제외후보' &&
      !isMilitaryServing(rawStar.militaryStatus)
        ? rawStar
        : null;
    if (!p) {
      summary = '대상 선수가 이미 이적·방출·은퇴·입대 상태여서 비용 차감 없이 이벤트가 자동 종결되었습니다.';
    } else if (choiceId === 'extend_star') {
      const bonus = ev.metaCostBillion ?? 14;
      spendClubEventCash(
        bonus,
        `ob-contract-bonus-ev-${p.id}-${Date.now()}`,
        `${p.name} 장기 연장 계약금`,
        `장기 연장 계약금(${bonus}억 원)이 부족합니다.`
      );
      if (next.finances.cashBalanceBillion !== null) {
        next.finances.signingBonusPaidBillion = Number(
          ((next.finances.signingBonusPaidBillion ?? 0) + bonus).toFixed(2)
        );
      }
      p.contract.years = 4;
      p.contract.yearsRemaining = 4;
      p.contract.startSeason = next.season;
      p.contract.endSeason = next.season + 3;
      p.contract.signingBonus = bonus;
      p.contract.totalValue = Number(((p.contract.annualSalary || 0) * 4 + bonus).toFixed(2));
      p.contract.status = '확정';
      p.contract.optionType = '없음';
      p.contract.optionYearSalary = undefined;
      p.contract.incentiveTarget = undefined;
      p.contract.incentiveTotalBillion = undefined;
      p.contract.incentiveBonusBillion = undefined;
      p.contract.incentivePaid = false;
      p.contract.optionBonusPaidBillion = 0;
      p.contract.pendingExtension = undefined;
      p.salaryNegotiationStatus = '협상완료';
      p.demandedSalaryBillion = undefined;
      p.dissatisfaction = Math.max(5, (p.dissatisfaction ?? 30) - 35);
      p.activeDissatisfactionCauses = (p.activeDissatisfactionCauses ?? []).filter(
        (c) => c !== '연봉 불만' && c !== '계약 문제'
      );
      syncPlayerMoraleFromDissatisfaction(p);
      p.tradeRequested = false;
      next.teams[next.playerTeamId].fanSentiment = Math.min(100, (next.teams[next.playerTeamId].fanSentiment ?? 65) + 8);
      summary = `${p.name} 선수와 4년 장기 연장 계약(계약금 ${bonus}억)을 체결해 팬덤과 선수단을 안정시켰습니다.`;
    } else if (choiceId === 'trade_block') {
      p.morale = '불만';
      p.tradeRequested = true;
      summary = `${p.name} 선수의 트레이드 검토를 수용했습니다. 계약·트레이드 화면에서 타 구단과 협상할 수 있습니다.`;
    } else {
      p.morale = '보통';
      p.dissatisfaction = Math.max(15, (p.dissatisfaction ?? 40) - 12);
      syncPlayerMoraleFromDissatisfaction(p);
      summary = `${p.name} 선수와 시즌 종료 후 우선 협상을 약속하고 당장의 이적 요청을 진정시켰습니다.`;
    }
  } else if (ev.type === '핵심해외진출') {
    const rawOverseasP = ev.targetPlayerId ? next.players[ev.targetPlayerId] : null;
    const p =
      rawOverseasP &&
      rawOverseasP.teamId === next.playerTeamId &&
      rawOverseasP.rosterTier !== '은퇴' &&
      rawOverseasP.rosterTier !== '해외이적'
        ? rawOverseasP
        : null;
    if (choiceId === 'support_and_scout') {
      const cost = 6;
      spendClubEventCash(
        cost,
        `ob-ev-overseas-dev-${Date.now()}`,
        '대체 유망주 집중 육성 투자',
        '육성 투자 자금(6억 원)이 부족합니다.'
      );
      if (p) {
        p.morale = '만족';
        p.form = Math.min(5, p.form + 2);
      }
      const backup = Object.values(next.players).find(
        (x) =>
          x.teamId === next.playerTeamId &&
          x.id !== p?.id &&
          x.position === p?.position &&
          x.age <= 25 &&
          (x.rosterTier === '1군' || x.rosterTier === '2군' || x.rosterTier === '육성') &&
          !isMilitaryServing(x.militaryStatus)
      );
      if (backup) {
        const potDelta = Math.max(0, Math.min(95, backup.potential + 2) - backup.potential);
        if (potDelta > 0) {
          const evRng = new SeededRng((next.rngState + next.gamesPlayed * 41 + backup.ability * 13) >>> 0);
          evolvePlayerOotpSubRatingsInPlace({
            player: backup,
            season: next.season,
            date: next.currentDate || `${next.season}-07-01`,
            ovrDelta: 0,
            potDelta,
            reason: '핵심 해외진출 대비 대체 유망주 집중 육성',
            rng: evRng,
          });
        }
      }
      summary = `${p?.name ?? '핵심 선수'}의 도전을 지지하며 대체 유망주(${backup?.name ?? '2군 유망주'}) 집중 육성에 6억 원을 투자했습니다.`;
    } else {
      const cost = 8;
      spendClubEventCash(
        cost,
        `ob-ev-overseas-stay-${Date.now()}`,
        '핵심 선수 특별 잔류 보너스',
        '잔류 보너스 자금(8억 원)이 부족합니다.'
      );
      if (p) {
        p.overseasInterest = '관심';
        p.morale = '만족';
      }
      summary = `특별 잔류 보너스(8억 원)로 ${p?.name ?? '핵심 선수'}의 해외 진출 시점을 조율했습니다.`;
    }
  } else if (ev.type === '비상운영') {
    if (choiceId === 'full_repair') {
      const cost = 5;
      spendClubEventCash(
        cost,
        `ob-ev-stadium-repair-${Date.now()}`,
        '홈 구장 긴급 전면 보수',
        '긴급 보수 비용(5억 원)이 부족합니다.'
      );
      next.finances.facilityCondition!.stadium = 100;
      next.teams[next.playerTeamId].fanSentiment = Math.min(100, (next.teams[next.playerTeamId].fanSentiment ?? 65) + 6);
      summary = '홈 구장 안전·배수 긴급 전면 보수(5억 원)를 완료해 컨디션을 100%로 회복했습니다.';
    } else if (choiceId === 'minimal_patch') {
      const cost = 1.5;
      spendClubEventCash(cost, `ob-ev-stadium-patch-${Date.now()}`, '홈 구장 최소 응급 보수');
      next.finances.facilityCondition!.stadium = Math.max(30, next.finances.facilityCondition!.stadium - 6);
      next.teams[next.playerTeamId].fanSentiment = Math.max(20, (next.teams[next.playerTeamId].fanSentiment ?? 65) - 4);
      summary = '최소 응급 보수(1.5억 원)만 진행해 비용을 아꼈으나 구장 노후도가 심화되었습니다.';
    } else if (choiceId === 'cut_budget') {
      if (next.finances.cashBalanceBillion !== null) {
        next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion + 4).toFixed(2));
      } else {
        next.finances.seasonRevenueBillion = Number((next.finances.seasonRevenueBillion + 4).toFixed(2));
      }
      if (next.ownerEval) next.ownerEval.ownerTrust = Math.min(100, next.ownerEval.ownerTrust + 6);
      summary = '긴축 경영을 수용해 운영비 4억 원을 절감하고 구단주 신뢰를 확보했습니다.';
    } else {
      if (next.ownerEval) next.ownerEval.ownerTrust = Math.max(20, next.ownerEval.ownerTrust - 5);
      next.teams[next.playerTeamId].atmosphere = '좋음';
      summary = '투자 유지를 관철해 선수단 사기를 지켰으나 구단주의 성적 기대치가 높아졌습니다.';
    }
  }

  ev.resolved = true;
  ev.resolutionSummary = summary;
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, summary };
}

// =============================================================================
// 17. DATA ANALYTICS CENTER ENGINE (#9)
// =============================================================================
export interface AnalyticsPlayerReport {
  player: Player;
  tradeValue: number;
  tradeTier: string;
  sprayLabel: string;
  splitText: string;
  rispOpsEst: string;
  pitchSummary: string;
  overuseRisk: OveruseMetrics['riskLevel'];
  traitLabel: string;
}

export interface PositionStrengthItem {
  position: Position;
  positionLabel: string;
  group: '야수' | '투수';
  /** 구단 해당 포지션 종합 평가 OVR (SP는 5선발 가중평균, RP는 필승/불펜 가중평균) */
  avgOvr: number;
  /** 리그 10개 구단 평균 OVR */
  leagueAvgOvr: number;
  /** 리그 평균 대비 편차 (+강점 / -취약) */
  diffFromLeagueAvg: number;
  /** KBO 10개 구단 내 포지션 순위 (1..10) */
  leagueRank: number;
  starterName: string;
  starterPlayerId?: string;
  starterAge?: number;
  starterOvr?: number;
  backupSummary: string;
  backupPlayerId?: string;
  prospectSummary?: string;
  depthCount: number;
  depthGrade: '두터움' | '보통' | '얇음';
  status: '강점' | '양호' | '보강필요';
  riskFlags: string[];
  diagnosis: string;
}

export interface TeamPositionSummary {
  overallAvg: number;
  overallRank: number;
  offenseAvg: number;
  offenseRank: number;
  rotationAvg: number;
  rotationRank: number;
  bullpenAvg: number;
  bullpenRank: number;
  strongestPositions: Position[];
  priorityPositions: Position[];
}

export type AcquisitionRouteType =
  | 'FA 영입'
  | '자유계약(방출)'
  | '웨이버 클레임'
  | '트레이드 (유력)'
  | '트레이드 (협상 가능)'
  | '트레이드 (대가 높음)';

export type AcquisitionFeasibility = '높음' | '보통' | '도전적';

export interface RecommendedTargetItem {
  player: Player;
  targetPosition: Position;
  isSecondaryFit: boolean;
  route: AcquisitionRouteType;
  feasibility: AcquisitionFeasibility;
  feasibilityScore: number; // 0..100
  upgradeDelta: number;
  tradeValue: number;
  estimatedCostLabel: string;
  sellerContext: string;
  reason: string;
}

export interface AnalyticsCenterData {
  batters: AnalyticsPlayerReport[];
  pitchers: AnalyticsPlayerReport[];
  positionStrength: PositionStrengthItem[];
  positionSummary: TeamPositionSummary;
  recommendedTargets: RecommendedTargetItem[];
  lineupInsight: string;
  overuseAlerts: Player[];
}

const POSITION_KOREAN_LABEL: Record<Position, string> = {
  C: '포수',
  '1B': '1루수',
  '2B': '2루수',
  '3B': '3루수',
  SS: '유격수',
  LF: '좌익수',
  CF: '중견수',
  RF: '우익수',
  DH: '지명타자',
  SP: '선발진 (5인)',
  RP: '불펜진',
  CL: '마무리',
};

interface RawPositionEvaluation {
  position: Position;
  score: number;
  starter: Player | null;
  starterLabel: string;
  backup: Player | null;
  backupLabel: string;
  prospect: Player | null;
  depthCount: number;
  depthGrade: '두터움' | '보통' | '얇음';
  riskFlags: string[];
  subDetail?: string;
}

function evaluateSingleTeamPositions(
  career: CareerSave,
  tid: TeamId
): Record<Position, RawPositionEvaluation> {
  const teamState = career.teams[tid];
  const activePool = Object.values(career.players).filter(
    (p) =>
      p.teamId === tid &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== 'FA' &&
      p.rosterTier !== '제외후보' &&
      !isMilitaryServing(p.militaryStatus)
  );
  const hitters = activePool.filter((p) => p.role === '타자');
  const pitchers = activePool.filter((p) => p.role === '투수');

  const lineupIds = teamState?.lineupOrder ?? [];
  const lineupPosMap = teamState?.lineupPositions ?? {};
  const rotationPlayers = (teamState?.rotationOrder ?? [])
    .map((id) => career.players[id])
    .filter((p): p is Player => Boolean(p) && p.teamId === tid && !isMilitaryServing(p.militaryStatus));
  const bullpenPlayers = (teamState?.bullpenOrder ?? [])
    .map((id) => career.players[id])
    .filter((p): p is Player => Boolean(p) && p.teamId === tid && !isMilitaryServing(p.militaryStatus));

  const result = {} as Record<Position, RawPositionEvaluation>;

  // 1) 8 Field Positions (C, 1B, 2B, 3B, SS, LF, CF, RF)
  const field8: Position[] = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
  for (const pos of field8) {
    const assignedStarterId = lineupIds.find((id) => (lineupPosMap[id] ?? career.players[id]?.position) === pos);
    const assignedStarter = assignedStarterId ? career.players[assignedStarterId] : null;
    const natPool = hitters
      .filter((p) => p.position === pos || p.secondaryPositions?.includes(pos))
      .sort((a, b) => b.ability - a.ability);

    const starter = assignedStarter && assignedStarter.teamId === tid ? assignedStarter : (natPool[0] ?? null);
    const others = natPool.filter((p) => p.id !== starter?.id);
    const backup = others[0] ?? null;
    const prospect =
      natPool
        .filter((p) => p.id !== starter?.id && p.age <= 24)
        .sort((a, b) => b.potential - a.potential || b.ability - a.ability)[0] ?? null;

    const starterOvr = starter ? starter.ability : 52;
    const backupBonus = backup ? Math.max(-2, Math.min(2.5, (backup.ability - 60) * 0.14)) : -2.0;
    const injuryPenalty = starter?.injury ? -3.5 : 0;
    const score = Number(Math.max(45, Math.min(96, starterOvr + backupBonus + injuryPenalty)).toFixed(1));

    const depthCount = Math.max(natPool.length, starter ? 1 + others.length : 0);
    const depthGrade: '두터움' | '보통' | '얇음' =
      (backup && backup.ability >= 65 && depthCount >= 3) || (backup && backup.ability >= 63 && prospect && prospect.potential >= 76)
        ? '두터움'
        : backup && backup.ability >= 56
        ? '보통'
        : '얇음';

    const riskFlags: string[] = [];
    if (starter?.injury) riskFlags.push('부상 이탈');
    if (starter && starter.age >= 36 && (!prospect || prospect.potential < 74) && (!backup || backup.age >= 31)) {
      riskFlags.push('노쇠화 주의');
    }
    if (starter && starter.contract.yearsRemaining <= 1) riskFlags.push('만료 예정');
    if (!backup || backup.ability < 55) riskFlags.push('백업 얇음');

    result[pos] = {
      position: pos,
      score,
      starter,
      starterLabel: starter ? `${starter.name} (${starter.ability})` : '공백',
      backup,
      backupLabel: backup ? `${backup.name} (${backup.ability})` : '백업 부족',
      prospect,
      depthCount,
      depthGrade,
      riskFlags: riskFlags.slice(0, 2),
    };
  }

  // 2) Designated Hitter (DH) — uses actual lineup DH slot or best remaining hitter!
  {
    const dhId = lineupIds.find((id) => lineupPosMap[id] === 'DH');
    const dhStarter =
      (dhId && career.players[dhId]?.teamId === tid ? career.players[dhId] : null) ??
      hitters
        .filter((p) => !lineupIds.includes(p.id) || lineupPosMap[p.id] === 'DH')
        .sort((a, b) => b.ability - a.ability)[0] ??
      null;
    const benchPool = hitters
      .filter((p) => p.id !== dhStarter?.id && !lineupIds.includes(p.id))
      .sort((a, b) => b.ability - a.ability);
    const backup = benchPool[0] ?? null;
    const prospect =
      benchPool
        .filter((p) => p.age <= 24)
        .sort((a, b) => b.potential - a.potential)[0] ?? null;

    const starterOvr = dhStarter ? dhStarter.ability : 58;
    const backupBonus = backup ? Math.max(-1.5, Math.min(2, (backup.ability - 62) * 0.12)) : -1.5;
    const score = Number(Math.max(45, Math.min(96, starterOvr + backupBonus + (dhStarter?.injury ? -3 : 0))).toFixed(1));
    const depthGrade: '두터움' | '보통' | '얇음' =
      backup && backup.ability >= 66 ? '두터움' : backup && backup.ability >= 59 ? '보통' : '얇음';
    const riskFlags: string[] = [];
    if (dhStarter?.injury) riskFlags.push('부상 이탈');
    if (dhStarter && dhStarter.age >= 37) riskFlags.push('베테랑 관리');
    if (dhStarter && dhStarter.contract.yearsRemaining <= 1) riskFlags.push('만료 예정');

    result.DH = {
      position: 'DH',
      score,
      starter: dhStarter,
      starterLabel: dhStarter
        ? `${dhStarter.name} (${dhStarter.ability}${dhStarter.position !== 'DH' ? ` · ${dhStarter.position}` : ''})`
        : '공백',
      backup,
      backupLabel: backup ? `${backup.name} (${backup.ability})` : '대타 자원 부족',
      prospect,
      depthCount: (dhStarter ? 1 : 0) + benchPool.length,
      depthGrade,
      riskFlags: riskFlags.slice(0, 2),
    };
  }

  // 3) Starting Rotation (SP — evaluates full 5-man rotation, not just #1 ace!)
  {
    const rot5 =
      rotationPlayers.length >= 3
        ? rotationPlayers.slice(0, 5)
        : pitchers
            .filter((p) => p.position === 'SP' || p.pitchRole === '선발')
            .sort((a, b) => b.ability - a.ability)
            .slice(0, 5);
    const sortedRot = [...rot5].sort((a, b) => b.ability - a.ability);
    const ace = sortedRot[0] ?? null;
    const top3 = sortedRot.slice(0, 3);
    const back2 = sortedRot.slice(3, 5);
    const top3Avg = top3.length > 0 ? top3.reduce((s, p) => s + p.ability, 0) / top3.length : 55;
    const back2Avg = back2.length > 0 ? back2.reduce((s, p) => s + p.ability, 0) / back2.length : Math.max(50, top3Avg - 12);
    const rawRotAvg = sortedRot.length > 0 ? sortedRot.reduce((s, p) => s + p.ability, 0) / sortedRot.length : 55;
    const score = Number(Math.max(45, Math.min(95, top3Avg * 0.65 + back2Avg * 0.35)).toFixed(1));

    const rotIdSet = new Set(sortedRot.map((p) => p.id));
    const depthStarters = pitchers
      .filter((p) => !rotIdSet.has(p.id) && (p.position === 'SP' || (p.v18Ratings?.pitching?.stamina_proxy ?? 50) >= 52))
      .sort((a, b) => b.ability - a.ability);
    const sixthStarter = depthStarters[0] ?? null;
    const prospect =
      pitchers
        .filter((p) => !rotIdSet.has(p.id) && p.age <= 24)
        .sort((a, b) => b.potential - a.potential)[0] ?? null;

    const depthGrade: '두터움' | '보통' | '얇음' =
      sortedRot.length >= 5 && back2Avg >= 67 && sixthStarter && sixthStarter.ability >= 60
        ? '두터움'
        : sortedRot.length >= 5 && back2Avg >= 60
        ? '보통'
        : '얇음';

    const riskFlags: string[] = [];
    if (sortedRot.some((p) => p.injury)) riskFlags.push('선발 부상');
    if (back2Avg < 63) riskFlags.push('4~5선발 보강');
    if (!sixthStarter || sixthStarter.ability < 56) riskFlags.push('대체선발 얇음');

    result.SP = {
      position: 'SP',
      score,
      starter: ace,
      starterLabel: ace ? `${ace.name} (${ace.ability}) 외 ${Math.max(0, sortedRot.length - 1)}명` : '공백',
      backup: sixthStarter,
      backupLabel: sixthStarter ? `6선발 ${sixthStarter.name} (${sixthStarter.ability})` : '대체 선발 부족',
      prospect,
      depthCount: sortedRot.length + depthStarters.length,
      depthGrade,
      riskFlags: riskFlags.slice(0, 2),
      subDetail: `5선발 평균 ${rawRotAvg.toFixed(1)} (1~3선발 ${top3Avg.toFixed(1)} · 4~5선발 ${back2Avg.toFixed(1)})`,
    };
  }

  // 4) Closer (CL)
  {
    const closer =
      bullpenPlayers.find((p) => p.pitchRole === '마무리' || p.position === 'CL') ??
      pitchers.filter((p) => p.position === 'CL' || p.pitchRole === '마무리').sort((a, b) => b.ability - a.ability)[0] ??
      bullpenPlayers[0] ??
      null;
    const setupPool = bullpenPlayers
      .filter((p) => p.id !== closer?.id)
      .sort((a, b) => b.ability - a.ability);
    const setup = setupPool[0] ?? null;
    const score = Number(
      Math.max(
        45,
        Math.min(95, (closer ? closer.ability : 55) + (setup ? Math.max(-1.5, Math.min(2, (setup.ability - 66) * 0.15)) : -2) + (closer?.injury ? -3.5 : 0))
      ).toFixed(1)
    );
    const depthGrade: '두터움' | '보통' | '얇음' =
      setup && setup.ability >= 70 ? '두터움' : setup && setup.ability >= 63 ? '보통' : '얇음';
    const riskFlags: string[] = [];
    if (closer?.injury) riskFlags.push('마무리 부상');
    if (closer && closer.age >= 36) riskFlags.push('노쇠화 주의');
    if (closer && closer.contract.yearsRemaining <= 1) riskFlags.push('만료 예정');
    if (!setup || setup.ability < 63) riskFlags.push('셋업 보강');

    result.CL = {
      position: 'CL',
      score,
      starter: closer,
      starterLabel: closer ? `${closer.name} (${closer.ability})` : '공백',
      backup: setup,
      backupLabel: setup ? `셋업 ${setup.name} (${setup.ability})` : '셋업 자원 부족',
      prospect: null,
      depthCount: (closer ? 1 : 0) + setupPool.slice(0, 2).length,
      depthGrade,
      riskFlags: riskFlags.slice(0, 2),
    };
  }

  // 5) Bullpen / Relief Pitchers (RP — evaluates full relief corps excluding closer!)
  {
    const closerId = result.CL.starter?.id;
    const activeRelievers = (
      bullpenPlayers.filter((p) => p.id !== closerId).length >= 3
        ? bullpenPlayers.filter((p) => p.id !== closerId)
        : pitchers.filter((p) => p.id !== closerId && !rotationPlayers.some((sp) => sp.id === p.id))
    ).sort((a, b) => b.ability - a.ability);

    const core3 = activeRelievers.slice(0, 3);
    const mid3 = activeRelievers.slice(3, 6);
    const coreAvg = core3.length > 0 ? core3.reduce((s, p) => s + p.ability, 0) / core3.length : 55;
    const midAvg = mid3.length > 0 ? mid3.reduce((s, p) => s + p.ability, 0) / mid3.length : Math.max(50, coreAvg - 8);
    const bullpenAvg =
      activeRelievers.slice(0, 6).length > 0
        ? activeRelievers.slice(0, 6).reduce((s, p) => s + p.ability, 0) / activeRelievers.slice(0, 6).length
        : 55;
    const score = Number(Math.max(45, Math.min(95, coreAvg * 0.65 + midAvg * 0.35)).toFixed(1));

    const leadRp = core3[0] ?? null;
    const secondRp = core3[1] ?? null;
    const rpFutures = pitchers
      .filter((p) => p.rosterTier === '2군' && p.position !== 'SP')
      .sort((a, b) => b.ability - a.ability);
    const prospect =
      pitchers
        .filter((p) => !rotationPlayers.some((sp) => sp.id === p.id) && p.age <= 24)
        .sort((a, b) => b.potential - a.potential)[0] ?? null;

    const depthGrade: '두터움' | '보통' | '얇음' =
      core3.length >= 3 && coreAvg >= 70 && midAvg >= 63
        ? '두터움'
        : core3.length >= 3 && coreAvg >= 64
        ? '보통'
        : '얇음';
    const riskFlags: string[] = [];
    if (core3.some((p) => p.injury)) riskFlags.push('필승조 부상');
    if (coreAvg < 66) riskFlags.push('필승조 보강');
    if (midAvg < 60) riskFlags.push('추격조 얇음');

    result.RP = {
      position: 'RP',
      score,
      starter: leadRp,
      starterLabel: leadRp ? `${leadRp.name} (${leadRp.ability}) 외 ${Math.max(0, activeRelievers.slice(0, 6).length - 1)}명` : '공백',
      backup: secondRp ?? rpFutures[0] ?? null,
      backupLabel: secondRp ? `핵심 불펜 ${secondRp.name} (${secondRp.ability})` : '필승조 부족',
      prospect,
      depthCount: activeRelievers.length + rpFutures.length,
      depthGrade,
      riskFlags: riskFlags.slice(0, 2),
      subDetail: `불펜 평균 ${bullpenAvg.toFixed(1)} (필승조 ${coreAvg.toFixed(1)} · 중간 ${midAvg.toFixed(1)})`,
    };
  }

  return result;
}

export function buildAnalyticsReport(
  career: CareerSave,
  teamId: TeamId = career.playerTeamId,
  options?: { fogOfWarScouting?: boolean }
): AnalyticsCenterData {
  ensureDeepFranchiseState(career);
  const myPlayers = Object.values(career.players).filter(
    (p) =>
      p.teamId === teamId &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== 'FA' &&
      p.rosterTier !== '제외후보'
  );

  const batters: AnalyticsPlayerReport[] = myPlayers
    .filter((p) => p.role === '타자')
    .sort((a, b) => b.ability - a.ability)
    .map((p) => {
      const bp = p.battingProfile ?? buildBattingProfile(p);
      const tv = computePlayerTradeValue(p);
      const b = p.stats as BatterStats;
      const baseOps = calcOPS(b) ?? 0.68 + (p.ability - 70) * 0.011;
      const rispOps = Math.max(0.5, Math.min(1.25, baseOps + bp.rispClutch * 0.012));
      return {
        player: p,
        tradeValue: tv.index,
        tradeTier: tv.tierLabel,
        sprayLabel: `${bp.sprayTendency} (당 ${bp.pullPct}% · 중 ${bp.centerPct}% · 밀 ${bp.oppoPct}%)`,
        splitText: `${bp.bats} · 좌투 ${bp.vsLeftEdge >= 0 ? `+${bp.vsLeftEdge}` : bp.vsLeftEdge} / 우투 ${
          bp.vsRightEdge >= 0 ? `+${bp.vsRightEdge}` : bp.vsRightEdge
        }`,
        rispOpsEst: rispOps.toFixed(3).replace(/^0/, ''),
        pitchSummary: `변화구 대처 ${bp.vsBreaking} · 득점권 ${bp.rispClutch >= 0 ? `+${bp.rispClutch}` : bp.rispClutch}`,
        overuseRisk: p.overuse?.riskLevel ?? '정상',
        traitLabel: p.hiddenTrait ?? '꾸준함',
      };
    });

  const pitchers: AnalyticsPlayerReport[] = myPlayers
    .filter((p) => p.role === '투수')
    .sort((a, b) => b.ability - a.ability)
    .map((p) => {
      const rep = p.pitchRepertoire ?? buildPitchRepertoire(p);
      const tv = computePlayerTradeValue(p);
      return {
        player: p,
        tradeValue: tv.index,
        tradeTier: tv.tierLabel,
        sprayLabel: `${rep.throws} · 평균 ${rep.avgVelocityKmh}km/h (최고 ${rep.maxVelocityKmh})`,
        splitText: `제구 ${rep.command} · 변화구 ${rep.breakingSharpness} · 체력 ${rep.stamina}`,
        rispOpsEst: formatIP((p.stats as PitcherStats).outs ?? 0),
        pitchSummary: rep.pitches.map((pt) => `${pt.name}(${pt.grade})`).join(' · '),
        overuseRisk: p.overuse?.riskLevel ?? '정상',
        traitLabel: p.hiddenTrait ?? '꾸준함',
      };
    });

  // 10개 구단 전체 포지션 전력 평가 -> 리그 평균 및 순위(1~10위) 정확 산출
  const fieldPositions: Position[] = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH', 'SP', 'RP', 'CL'];
  const allTeamsEval = {} as Record<TeamId, Record<Position, RawPositionEvaluation>>;
  for (const tid of getActiveTeamIds(career)) {
    allTeamsEval[tid] = evaluateSingleTeamPositions(career, tid);
  }
  const myEval = allTeamsEval[teamId];

  const positionStrength: PositionStrengthItem[] = fieldPositions.map((pos) => {
    const mine = myEval[pos];
    const allScores = getActiveTeamIds(career).map((tid) => ({ tid, score: allTeamsEval[tid][pos].score })).sort(
      (a, b) => b.score - a.score
    );
    const leagueAvgOvr = Number(
      (allScores.reduce((s, x) => s + x.score, 0) / Math.max(1, allScores.length)).toFixed(1)
    );
    const leagueRank = allScores.findIndex((x) => x.tid === teamId) + 1;
    const diffFromLeagueAvg = Number((mine.score - leagueAvgOvr).toFixed(1));
    const avgOvr = Math.round(mine.score);

    // v19/v20 통합 척도 + 리그 상대 순위 결합 판정
    const status: '강점' | '양호' | '보강필요' =
      !mine.starter
        ? '보강필요'
        : (leagueRank <= 3 && mine.score >= 72) || mine.score >= 80
        ? '강점'
        : mine.score >= 66 && (leagueRank <= 7 || diffFromLeagueAvg >= -2.5)
        ? '양호'
        : '보강필요';

    let diagnosis = '';
    if (mine.subDetail) {
      diagnosis = mine.subDetail;
    } else if (status === '강점') {
      diagnosis =
        mine.depthGrade === '두터움'
          ? `리그 ${leagueRank}위 · 주전과 백업 모두 안정적`
          : `리그 ${leagueRank}위 핵심 전력 · 백업 뎁스 관리 권장`;
    } else if (status === '양호') {
      diagnosis =
        mine.riskFlags.includes('노쇠화 주의')
          ? `리그 평균권(${leagueRank}위) · 차세대 후계자 육성 필요`
          : `리그 평균권(${leagueRank}위) · 안정적 주전 운용 가능`;
    } else {
      diagnosis = !mine.starter
        ? '주전 공백 상태 · 즉각 영입 또는 콜업 필요'
        : `리그 ${leagueRank}위(평균 대비 ${diffFromLeagueAvg.toFixed(1)}) · FA·트레이드 보강 권장`;
    }

    const starterFogged = Boolean(
      options?.fogOfWarScouting &&
        mine.starter &&
        getScoutedRatingDisplay(career, mine.starter, true).isFogged
    );
    const backupFogged = Boolean(
      options?.fogOfWarScouting &&
        mine.backup &&
        getScoutedRatingDisplay(career, mine.backup, true).isFogged
    );
    const prospectFogged = Boolean(
      options?.fogOfWarScouting &&
        mine.prospect &&
        getScoutedRatingDisplay(career, mine.prospect, true).isFogged
    );
    const maskedStarterLabel =
      starterFogged && mine.starter ? `${mine.starter.name} (미정찰)` : mine.starterLabel;
    const maskedBackupLabel =
      backupFogged && mine.backup ? `${mine.backup.name} (미정찰)` : mine.backupLabel;
    const maskedProspectSummary = mine.prospect
      ? prospectFogged
        ? `${mine.prospect.name} (${mine.prospect.age}세 · 미정찰)`
        : `${mine.prospect.name} (${mine.prospect.age}세 · POT ${mine.prospect.potential})`
      : undefined;

    return {
      position: pos,
      positionLabel: POSITION_KOREAN_LABEL[pos],
      group: pos === 'SP' || pos === 'RP' || pos === 'CL' ? '투수' : '야수',
      avgOvr,
      leagueAvgOvr,
      diffFromLeagueAvg,
      leagueRank,
      starterName: maskedStarterLabel,
      starterPlayerId: mine.starter?.id,
      starterAge: mine.starter?.age,
      starterOvr: starterFogged ? undefined : mine.starter?.ability,
      backupSummary: maskedBackupLabel,
      backupPlayerId: mine.backup?.id,
      prospectSummary: maskedProspectSummary,
      depthCount: mine.depthCount,
      depthGrade: mine.depthGrade,
      status,
      riskFlags: mine.riskFlags,
      diagnosis,
    };
  });

  // 구단 종합/타선/선발/불펜 리그 순위 산출
  const hitPositions: Position[] = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'];
  const teamComposite = getActiveTeamIds(career).map((tid) => {
    const ev = allTeamsEval[tid];
    const offense = hitPositions.reduce((s, p) => s + ev[p].score, 0) / hitPositions.length;
    const rotation = ev.SP.score;
    const bullpen = ev.RP.score * 0.68 + ev.CL.score * 0.32;
    const overall = offense * 0.48 + rotation * 0.32 + bullpen * 0.2;
    return { tid, offense, rotation, bullpen, overall };
  });
  const rankOf = (key: 'offense' | 'rotation' | 'bullpen' | 'overall') =>
    [...teamComposite].sort((a, b) => b[key] - a[key]).findIndex((x) => x.tid === teamId) + 1;
  const myComp = teamComposite.find((x) => x.tid === teamId)!;

  const strongestPositions = [...positionStrength]
    .sort((a, b) => b.diffFromLeagueAvg - a.diffFromLeagueAvg || a.leagueRank - b.leagueRank)
    .filter((p) => p.status === '강점')
    .slice(0, 3)
    .map((p) => p.position);

  const priorityPositions = [...positionStrength]
    .sort((a, b) => a.diffFromLeagueAvg - b.diffFromLeagueAvg || b.leagueRank - a.leagueRank)
    .filter((p) => p.status === '보강필요')
    .slice(0, 3)
    .map((p) => p.position);

  const positionSummary: TeamPositionSummary = {
    overallAvg: Number(myComp.overall.toFixed(1)),
    overallRank: rankOf('overall'),
    offenseAvg: Number(myComp.offense.toFixed(1)),
    offenseRank: rankOf('offense'),
    rotationAvg: Number(myComp.rotation.toFixed(1)),
    rotationRank: rankOf('rotation'),
    bullpenAvg: Number(myComp.bullpen.toFixed(1)),
    bullpenRank: rankOf('bullpen'),
    strongestPositions,
    priorityPositions,
  };

  // =========================================================================
  // 현실적 KBO 추천 영입 타깃 산출 엔진
  // - 프랜차이즈 스타 / 레전드 / 핵심 프랜차이즈 / 트레이드 불가 초특급 유망주 원천 차단
  // - 4대 실제 영입 경로 통합 평가: FA 시장 · 방출 자유계약 · 웨이버 · 타 구단 잉여/예비FA 트레이드
  // - 소속팀 포지션 중복(백업/2군 대기), 계약 만료(예비 FA), 순위(셀러/바이어), 멀티포지션 숙련도, 구단 자금 반영
  // =========================================================================
  const tradeWindow = getTradeWindowStatus(career);
  const standingsRows = computeStandings(career.gamesLedger, getActiveTeamIds(career));
  const teamRankMap = new Map<TeamId, number>();
  standingsRows.forEach((row, idx) => teamRankMap.set(row.teamId, idx + 1));

  const posStrengthMap = new Map(positionStrength.map((x) => [x.position, x]));
  const weakPosList = positionStrength
    .filter((x) => x.status === '보강필요')
    .sort((a, b) => a.diffFromLeagueAvg - b.diffFromLeagueAvg);
  const secondaryNeedList = positionStrength
    .filter(
      (x) =>
        x.status !== '보강필요' &&
        (x.depthGrade === '얇음' ||
          x.riskFlags.includes('노쇠화 주의') ||
          x.riskFlags.includes('부상 이탈') ||
          x.riskFlags.includes('만료 예정') ||
          x.diffFromLeagueAvg < 0)
    )
    .sort((a, b) => a.diffFromLeagueAvg - b.diffFromLeagueAvg);

  // 보강 우선순위 포지션 맵 (weight: 보강필요 1.0, 뎁스/노쇠/만료 주의 0.65)
  const needPositions = new Map<Position, { weight: number; item: PositionStrengthItem; needNote: string }>();
  for (const w of weakPosList) {
    needPositions.set(w.position, {
      weight: 1.0,
      item: w,
      needNote: `취약 ${POSITION_KOREAN_LABEL[w.position]}(리그 ${w.leagueRank}위)`,
    });
  }
  for (const s of secondaryNeedList) {
    if (needPositions.size >= 6) break;
    if (!needPositions.has(s.position)) {
      const flag = s.riskFlags[0] ?? (s.depthGrade === '얇음' ? '뎁스 보강' : '전력 보강');
      needPositions.set(s.position, {
        weight: 0.68,
        item: s,
        needNote: `${POSITION_KOREAN_LABEL[s.position]}(${flag})`,
      });
    }
  }
  // 전 포지션이 최상위권일 때도 하위 3개 포지션 뎁스 보강 후보를 현실적으로 제시
  if (needPositions.size < 3) {
    const lowest = [...positionStrength].sort((a, b) => a.diffFromLeagueAvg - b.diffFromLeagueAvg);
    for (const lo of lowest) {
      if (needPositions.size >= 3) break;
      if (!needPositions.has(lo.position)) {
        needPositions.set(lo.position, {
          weight: 0.55,
          item: lo,
          needNote: `${POSITION_KOREAN_LABEL[lo.position]} 뎁스 강화`,
        });
      }
    }
  }

  const waiverPlayerIds = new Set(
    (career.waiverPool ?? [])
      .filter((w) => w.fromTeamId !== teamId && Boolean(w.player?.id))
      .map((w) => w.player.id)
  );
  const myCash = career.finances.cashBalanceBillion;

  const findBestNeedFit = (
    p: Player
  ): { pos: Position; isSecondary: boolean; prof: number; weight: number; item: PositionStrengthItem; needNote: string } | null => {
    let best: {
      pos: Position;
      isSecondary: boolean;
      prof: number;
      weight: number;
      item: PositionStrengthItem;
      needNote: string;
      fitScore: number;
    } | null = null;

    for (const [needPos, meta] of needPositions.entries()) {
      if (p.role === '투수') {
        if (needPos !== 'SP' && needPos !== 'RP' && needPos !== 'CL') continue;
        const isDirect = p.position === needPos;
        const isBullpenCross =
          (needPos === 'CL' && p.position === 'RP' && p.ability >= 70) ||
          (needPos === 'RP' && (p.position === 'CL' || p.position === 'SP'));
        const isStarterCross =
          needPos === 'SP' && p.position === 'RP' && (p.v18Ratings?.pitching?.stamina_proxy ?? 50) >= 56;
        if (!isDirect && !isBullpenCross && !isStarterCross) continue;
        const fitScore = meta.weight * (isDirect ? 1.0 : 0.78);
        if (!best || fitScore > best.fitScore) {
          best = { pos: needPos, isSecondary: !isDirect, prof: isDirect ? 92 : 76, ...meta, fitScore };
        }
      } else {
        if (needPos === 'SP' || needPos === 'RP' || needPos === 'CL') continue;
        if (needPos === 'DH') {
          // 지명타자는 포수·유격수·중견수 같은 수비 특화 주전이 아니라 1B/LF/RF/DH 타격형 자원만 현실적으로 추천
          if (p.ability < 68 || p.position === 'C' || p.position === 'SS' || p.position === 'CF') continue;
          const fitScore = meta.weight * (p.position === 'DH' || p.position === '1B' || p.position === 'LF' || p.position === 'RF' ? 0.9 : 0.72);
          if (!best || fitScore > best.fitScore) {
            best = { pos: 'DH', isSecondary: p.position !== 'DH', prof: 88, ...meta, fitScore };
          }
          continue;
        }
        const isDirect = p.position === needPos;
        const prof = getPositionProficiency(p, needPos);
        if (!isDirect && prof < 64) continue;
        const fitScore = meta.weight * (isDirect ? 1.0 : 0.72 + (prof - 60) * 0.006);
        if (!best || fitScore > best.fitScore) {
          best = { pos: needPos, isSecondary: !isDirect, prof, ...meta, fitScore };
        }
      }
    }
    return best;
  };

  interface ScoredTargetCandidate extends RecommendedTargetItem {
    compositeScore: number;
  }

  const scoredCandidates: ScoredTargetCandidate[] = [];

  for (const p of Object.values(career.players)) {
    if (p.teamId === teamId && p.rosterTier !== 'FA') continue;
    if (
      p.rosterTier === '은퇴' ||
      p.rosterTier === '해외이적' ||
      p.rosterTier === '육성' ||
      p.rosterTier === '제외후보' ||
      p.rosterTier === '대기'
    ) {
      continue;
    }
    if (p.category !== '국내') continue;
    if (isMilitaryServing(p.militaryStatus) || p.overseasTrainingLocation) continue;
    if (p.injury && p.injury.daysRemaining >= 21) continue;

    const isWaiver = waiverPlayerIds.has(p.id);
    const isReleasedFreeAgent = p.rosterTier === 'FA' && Boolean(p.releasedAfter2026);
    const isMarketFa = p.rosterTier === 'FA' && !isReleasedFreeAgent;
    const isDirectSigning = isWaiver || isReleasedFreeAgent || isMarketFa;

    // 우리 팀 원소속 이탈 FA는 별도 재계약 섹션에서 관리하므로 외부 영입 타깃에서 제외
    if (isDirectSigning && (p.formerTeamId ?? p.teamId) === teamId && !isReleasedFreeAgent) continue;
    // 올 시즌 이미 FA 계약 완료한 타 구단 선수는 트레이드 불가
    if (!isDirectSigning && p.signedAsFaSeason === career.season) continue;

    const fit = findBestNeedFit(p);
    if (!fit) continue;

    const myPosInfo = posStrengthMap.get(fit.pos);
    const myStarterOvr = myPosInfo?.starterOvr ?? myPosInfo?.avgOvr ?? 66;
    const upgradeDelta = p.ability - myStarterOvr;

    // 실질 전력 기여 기준: 주전 업그레이드 또는 얇은 뎁스/노쇠 후계자 보강
    const fillsThinOrAging =
      myPosInfo != null &&
      (myPosInfo.depthGrade === '얇음' || myPosInfo.riskFlags.includes('노쇠화 주의')) &&
      ((p.ability >= 62 && p.age <= 29) || (p.potential >= 75 && p.age <= 25));
    const isImmediateUpgrade = p.ability >= Math.max(64, myStarterOvr - 1);
    const isUsefulBullpen = (fit.pos === 'RP' || fit.pos === 'CL') && p.ability >= 65;
    if (!isImmediateUpgrade && !fillsThinOrAging && !isUsefulBullpen) continue;

    // 너무 고령이면서 기량이 하락한 선수 제외 (단, FA/자유계약 즉시전력 베테랑은 36세까지 허용)
    if (p.age >= 37 || (p.age >= 35 && p.ability < 68)) continue;

    const tv = computePlayerTradeValue(p);
    let route: AcquisitionRouteType;
    let feasibility: AcquisitionFeasibility;
    let feasibilityScore = 50;
    let sellerContext = '';
    let estimatedCostLabel = '';

    if (isWaiver) {
      route = '웨이버 클레임';
      feasibility = '높음';
      feasibilityScore = 92;
      sellerContext = '웨이버 공시 중 (선수 교환 없이 즉시 영입 가능)';
      estimatedCostLabel = '웨이버 이적료 300만 원 · 기존 연봉 승계';
    } else if (isReleasedFreeAgent) {
      route = '자유계약(방출)';
      feasibility = '높음';
      feasibilityScore = 90;
      sellerContext = '방출 자유계약 신분 (보상선수·트레이드 불필요)';
      estimatedCostLabel = '예상 계약: 단년 최저연봉~1억 원대';
    } else if (isMarketFa) {
      route = 'FA 영입';
      const faCycleSeason =
        career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season
          ? career.season + 1
          : career.season;
      const grade = resolveKboFaGradeForPlayer(career, p, faCycleSeason).grade;
      const estYears = p.age >= 35 ? 2 : p.age >= 32 ? 3 : 4;
      const estAnnual = Math.max(1.5, Number(((p.ability - 64) * 0.72).toFixed(1)));
      const estTotal = Number((estYears * estAnnual).toFixed(1));
      const cashNeeded = estTotal * 0.4;
      const affordable = myCash === null || myCash >= cashNeeded;
      feasibilityScore =
        (grade === 'C' ? 84 : grade === 'B' ? 72 : 60) + (affordable ? 10 : -24);
      feasibility = feasibilityScore >= 76 ? '높음' : feasibilityScore >= 56 ? '보통' : '도전적';
      sellerContext = `현재 FA 시장 등록 (${grade}등급 · ${
        grade === 'C' ? '보상선수 없음' : grade === 'B' ? '보호 25인 외 보상' : '보호 20인 외 보상'
      })`;
      estimatedCostLabel = `예상 FA ${estYears}년 약 ${estTotal.toFixed(1)}억${!affordable ? ' (보유 자금 주의)' : ''}`;
    } else {
      // 트레이드 후보 현실성 엄격 심사 (프랜차이즈 보호 + 소속팀 포지션 중복/순위/계약만료)
      const fran = evaluateFranchiseStar(career, p);

      // 1) 트레이드 불가 프랜차이즈 스타 / 레전드 / 핵심 프랜차이즈 / 24세 이하 초특급 영건 원천 제외!
      if (
        fran.isHardTradeLocked ||
        fran.protectionTier === '프랜차이즈 스타' ||
        fran.tier === '레전드' ||
        fran.tier === '핵심 프랜차이즈' ||
        (p.age <= 24 && (p.ability >= 76 || p.potential >= 84))
      ) {
        continue;
      }

      // 2) 소속팀 로스터 내 실제 입지 정밀 판별 (선발 5인 로테이션·필승조 3인·주전 야수 9인 정확 반영)
      const sellerTeamState = career.teams[p.teamId];
      const sellerEval = allTeamsEval[p.teamId]?.[p.position];
      const sellerStarter = sellerEval?.starter;
      const inSellerRotation5 = Boolean(sellerTeamState?.rotationOrder.slice(0, 5).includes(p.id));
      const inSellerCoreBullpen = Boolean(
        p.role === '투수' &&
          !inSellerRotation5 &&
          (p.pitchRole === '마무리' || p.pitchRole === '필승조' || p.pitchRole === '셋업맨' || sellerTeamState?.bullpenOrder.slice(0, 3).includes(p.id))
      );
      const inSellerLineup9 = Boolean(sellerTeamState?.lineupOrder.slice(0, 9).includes(p.id));
      const isSellerCoreRole =
        p.position === 'SP'
          ? inSellerRotation5
          : p.position === 'CL' || p.position === 'RP'
            ? inSellerCoreBullpen || sellerStarter?.id === p.id
            : inSellerLineup9 || sellerStarter?.id === p.id;

      const sellerHasBetterStarter =
        p.role === '타자'
          ? Boolean(sellerStarter && sellerStarter.id !== p.id && !inSellerLineup9 && sellerStarter.ability >= p.ability - 1)
          : p.position === 'SP'
            ? !inSellerRotation5 && (sellerTeamState?.rotationOrder.length ?? 0) >= 5
            : !inSellerCoreBullpen && (sellerTeamState?.bullpenOrder.length ?? 0) >= 6;

      const sellerDepthCount = sellerEval?.depthCount ?? 1;
      const sellerRank = teamRankMap.get(p.teamId) ?? 5;
      // KBO 보류선수는 매년 1년 재계약이므로, 실제 '예비 FA'는 계약 잔여 1년 이하이면서 FA 취득 연차(고졸 7년+/대졸 6년+)에 근접한 경우만 해당
      const faQual = computeFaQualification(career, p);
      const isImpendingFa =
        p.contract.yearsRemaining <= 1 &&
        (faQual.isFaEligible || faQual.creditedSeasons >= faQual.requiredSeasons - 1 || p.serviceYears >= 7);
      const isSellerRebuilding = sellerRank >= 7 && career.gamesPlayed >= 20;
      const isMinorOrBackup = p.rosterTier === '2군' || !isSellerCoreRole;

      // 최근 다년 대형 계약(FA/비FA 3년 이상 잔여) 체결 직후 주전 선수는 트레이드 불가
      if (p.contract.yearsRemaining >= 3 && p.contract.totalValue >= 20 && isSellerCoreRole) {
        continue;
      }

      if (fran.protectionTier === '핵심 유망주') {
        if (p.potential >= 82 || isSellerCoreRole || !sellerHasBetterStarter) {
          continue;
        }
      }

      // 3) 구단 핵심 선수(protectionTier === '구단 핵심 선수')는 실제 예비 FA이거나 백업으로 밀린 예외 상황만 허용
      if (fran.protectionTier === '구단 핵심 선수') {
        const hasRealOpening =
          (isImpendingFa && (isSellerRebuilding || sellerDepthCount >= 3)) ||
          (sellerHasBetterStarter && p.age >= 30);
        if (!hasRealOpening) {
          continue;
        }
      }

      // 4) 팀 핵심 주전(OVR 74+)이면서 예비 FA도 아니고 리빌딩 매물도 아니면 비현실적 -> 제외
      if (isSellerCoreRole && p.ability >= 74 && !isImpendingFa && !isSellerRebuilding) {
        continue;
      }

      // 현실적 트레이드 성사 가능성 점수 산출 (0~100)
      let score = 46;
      const ctxParts: string[] = [];

      if (sellerHasBetterStarter) {
        score += 24;
        ctxParts.push(
          p.role === '타자' && sellerStarter
            ? `${KBO_TEAMS[p.teamId].shortName} ${POSITION_KOREAN_LABEL[p.position]} 주전(${sellerStarter.name}) 중복 · ${
                p.rosterTier === '2군' ? '2군 대기' : '백업 출장'
              }`
            : `${KBO_TEAMS[p.teamId].shortName} ${POSITION_KOREAN_LABEL[p.position]} 뎁스 잉여 (${p.rosterTier} 대기)`
        );
      } else if (isMinorOrBackup && sellerDepthCount >= 3) {
        score += 18;
        ctxParts.push(`${KBO_TEAMS[p.teamId].shortName} 포지션 잉여 자원 (${p.rosterTier})`);
      }

      if (isImpendingFa) {
        score += 15;
        ctxParts.push('시즌 후 FA 예정(예비 FA)');
      }
      if (isSellerRebuilding && p.age >= 29) {
        score += 12;
        ctxParts.push(`하위권(${sellerRank}위) 구단 베테랑 매물`);
      }
      if (p.tradeRequested || (p.dissatisfaction ?? 0) >= 60) {
        score += 15;
        ctxParts.push('출전 기회 불만 · 이적 의향');
      }
      if (fran.protectionTier === '구단 핵심 선수') {
        score -= 22;
      } else if (fran.protectionTier === '핵심 유망주') {
        score -= 14;
      } else if (fran.protectionTier === '전력 외 선수') {
        score += 16;
      }
      if (isSellerCoreRole && !isImpendingFa) {
        score -= 16;
      }
      if (tv.index >= 560) {
        score -= 10;
      }
      if (!tradeWindow.isOpen) {
        score -= 10;
        ctxParts.push('트레이드 마감(오프시즌 추진)');
      }

      feasibilityScore = Math.max(20, Math.min(92, Math.round(score)));
      if (feasibilityScore < 44) continue; // 성사 가능성이 너무 낮은 비현실적 매물 차단

      if (feasibilityScore >= 70) {
        route = '트레이드 (유력)';
        feasibility = '높음';
      } else if (feasibilityScore >= 54) {
        route = '트레이드 (협상 가능)';
        feasibility = '보통';
      } else {
        route = '트레이드 (대가 높음)';
        feasibility = '도전적';
      }

      sellerContext =
        ctxParts.length > 0
          ? ctxParts.slice(0, 2).join(' · ')
          : `${KBO_TEAMS[p.teamId].shortName} ${p.rosterTier} 협상 가능 매물`;

      estimatedCostLabel =
        tv.index >= 560
          ? '예상 대가: 1군 주전급 1명 + 유망주/지명권'
          : tv.index >= 420
            ? '예상 대가: 1군 준주전급 1명 또는 상위 유망주'
            : tv.index >= 280
              ? '예상 대가: 1군 백업 1명 또는 2군 유망주'
              : '예상 대가: 2군 백업 또는 현금 트레이드';
    }

    const isTargetFogged = Boolean(
      options?.fogOfWarScouting && getScoutedRatingDisplay(career, p, true).isFogged
    );
    if (isTargetFogged) {
      if (isMarketFa) {
        estimatedCostLabel = '예상 FA 규모: 정찰 후 정밀 산정 가능';
      } else if (!isDirectSigning) {
        estimatedCostLabel = '예상 대가: 정찰 후 가치 산정 가능';
      }
    }
    const posRoleNote = fit.isSecondary
      ? isTargetFogged
        ? `${fit.needNote} (보조 ${fit.pos} 멀티 가능)`
        : `${fit.needNote} (보조 ${fit.pos} 숙련 ${fit.prof} 활용)`
      : fit.needNote;
    const deltaLabel =
      upgradeDelta >= 2
        ? isTargetFogged
          ? '주전급 즉시 보강 후보'
          : `+${upgradeDelta}pt 즉시 보강`
        : upgradeDelta >= 0
          ? '주전 경쟁·뎁스 보강'
          : p.age <= 26 && p.potential >= 74
            ? isTargetFogged
              ? '차세대 육성 유망주'
              : `차세대 육성(POT ${p.potential})`
            : '1군 백업·로테이션 보강';

    const reason = `${posRoleNote} · ${deltaLabel} · ${sellerContext}`;

    // 종합 현실성 추천 점수: 보강 필요도(40%) + 실제 성사 가능성(38%) + 실전/잠재 기여도(22%)
    const impactScore = Math.max(
      25,
      Math.min(
        95,
        55 + upgradeDelta * 3.2 + (p.age <= 27 && p.potential >= 75 ? (p.potential - 70) * 0.9 : 0)
      )
    );
    const needScore = fit.weight * 85 + (fit.isSecondary ? -6 : 6);
    const compositeScore = Number(
      (needScore * 0.4 + feasibilityScore * 0.38 + impactScore * 0.22).toFixed(2)
    );

    scoredCandidates.push({
      player: p,
      targetPosition: fit.pos,
      isSecondaryFit: fit.isSecondary,
      route,
      feasibility,
      feasibilityScore,
      upgradeDelta: isTargetFogged ? 0 : upgradeDelta,
      tradeValue: isTargetFogged ? 0 : tv.index,
      estimatedCostLabel,
      sellerContext,
      reason,
      compositeScore,
    });
  }

  // 포지션 편중 방지(포지션당 최대 3명) + '대가 높음' 최대 2명 제한으로 현실적인 TOP 8 구성
  scoredCandidates.sort((a, b) => b.compositeScore - a.compositeScore || b.feasibilityScore - a.feasibilityScore);
  const recommendedTargets: RecommendedTargetItem[] = [];
  const countByPos = new Map<Position, number>();
  let blockbusterCount = 0;

  for (const cand of scoredCandidates) {
    if (recommendedTargets.length >= 8) break;
    const posCnt = countByPos.get(cand.targetPosition) ?? 0;
    if (posCnt >= 3) continue;
    if (cand.route === '트레이드 (대가 높음)') {
      if (blockbusterCount >= 2) continue;
      blockbusterCount += 1;
    }
    countByPos.set(cand.targetPosition, posCnt + 1);
    const { compositeScore: _ignored, ...cleanItem } = cand;
    void _ignored;
    recommendedTargets.push(cleanItem);
  }

  const overuseAlerts = myPlayers.filter((p) => p.rosterTier === '1군' && (p.overuse?.riskLevel === '위험' || p.overuse?.riskLevel === '주의'));

  const topRisp = [...batters].sort((a, b) => Number(b.rispOpsEst) - Number(a.rispOpsEst)).slice(0, 3);
  const weakLabels = priorityPositions.map((p) => POSITION_KOREAN_LABEL[p]);
  const lineupInsight = `종합 전력 리그 ${positionSummary.overallRank}위 (타선 ${positionSummary.offenseRank}위 · 선발 ${positionSummary.rotationRank}위 · 불펜 ${positionSummary.bullpenRank}위) · 득점권 핵심: ${topRisp
    .map((x) => `${x.player.name}(.${Math.round(Number(x.rispOpsEst) * 1000)})`)
    .join(', ')}${weakLabels.length > 0 ? ` · 우선 보강: ${weakLabels.join(', ')}` : ' · 전 포지션 밸런스 양호'}`;

  return {
    batters,
    pitchers,
    positionStrength,
    positionSummary,
    recommendedTargets,
    lineupInsight,
    overuseAlerts,
  };
}

// =============================================================================
// 18. 12-STEP OFFSEASON NAVIGATION HELPERS (#35)
// =============================================================================
export function setOffseasonStep12(
  career: CareerSave,
  step: OffseasonStep12
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  ensureDeepFranchiseState(next);
  const prevStep = next.offseasonStep12;
  if (prevStep && !(next.completedOffseasonSteps12 ?? []).includes(prevStep)) {
    next.completedOffseasonSteps12 = [...(next.completedOffseasonSteps12 ?? []), prevStep];
  }
  next.offseasonStep12 = step;

  // Populate salary demands when entering SALARY_NEGOTIATION
  if (step === 'SALARY_NEGOTIATION') {
    const isRolledOver =
      next.phase === 'OFFSEASON' && next.offseasonRolledOverSeason === next.season;
    const openingYear = isRolledOver ? next.season : next.season + 1;
    for (const p of Object.values(next.players)) {
      if (
        p.teamId === next.playerTeamId &&
        p.category === '국내' &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.rosterTier !== 'FA' &&
        p.rosterTier !== '제외후보'
      ) {
        const contractYears = Math.max(1, p.contract.years ?? 1);
        const effectiveEndSeason = Math.max(
          p.contract.endSeason ?? 0,
          p.contract.pendingExtension?.endSeason ?? 0,
          typeof p.contract.startSeason === 'number' && p.contract.startSeason > 0
            ? p.contract.startSeason + contractYears - 1
            : 0,
          typeof p.signedAsFaSeason === 'number' && p.signedAsFaSeason > 0
            ? p.signedAsFaSeason + contractYears - 1
            : 0
        );
        const hasCoveringPendingExt = Boolean(
          p.contract.pendingExtension && p.contract.pendingExtension.endSeason >= openingYear
        );
        const alreadyGuaranteedForSeason =
          hasCoveringPendingExt ||
          (p.contract.status === '확정' &&
            (effectiveEndSeason >= openingYear ||
              (isRolledOver ? p.contract.yearsRemaining >= 1 : p.contract.yearsRemaining > 1)));
        if (alreadyGuaranteedForSeason) {
          p.salaryNegotiationStatus = '협상완료';
        } else {
          if (p.demandedSalaryBillion === undefined) {
            p.demandedSalaryBillion = computePlayerSalaryDemand(p);
          }
          if (!p.salaryNegotiationStatus) {
            p.salaryNegotiationStatus = '미협상';
          }
        }
      }
    }
  }
  // If fired during OWNER_EVAL, populate GM job offers
  if (step === 'OWNER_EVAL' && next.ownerEval?.isFired && (next.gmJobOffers ?? []).length === 0) {
    next.gmJobOffers = generateGmJobOffers(next);
  }

  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

export function getAverageStarterOvr(career: CareerSave, teamId: TeamId): number {
  const lineup = career.teams[teamId]?.lineupOrder ?? [];
  const rot = career.teams[teamId]?.rotationOrder ?? [];
  const ids = [...lineup, ...rot];
  const players = ids.map((id) => career.players[id]).filter(Boolean);
  if (players.length === 0) return 75;
  return Number((players.reduce((s, p) => s + p.ability, 0) / players.length).toFixed(1));
}
