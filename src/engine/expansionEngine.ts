import { normalizeMlbPostingLimit } from './mlbPostingLimit';
import { cloneCareerState } from './cloneCareerState';
import {
  computeExpansionSpecialSupportForSeason,
  EXPANSION_FOUNDING_FUND_BREAKDOWN,
  EXPANSION_REGION_PROFILES,
  PARENT_COMPANY_TIER_OPERATING_BUDGET,
} from '../data/expansionRegionsData';
import { createFreshDraftState } from '../data/draftPool';
import {
  computeParkFactorsFromSpec,
  findExpansionStadiumPreset,
  KBO_STADIUM_SPEC_LIMITS,
  sanitizeStadiumDimensionsInput,
  validateStadiumSpecRules,
} from '../data/stadiumCatalog';
import { DEFAULT_INVESTMENTS } from '../data/financesData';
import {
  ALL_TEAM_IDS,
  FUTURES_TEAMS_META,
  INITIAL_VIRTUAL_DRAFT_ORDER_2028,
  KBO_TEAMS,
  STANDARD_TEAM_IDS,
} from '../data/kboTeams';
import { createNewCareer } from '../data/newGameTemplate';
import { ensurePlayerUniformNumberUniqueInPlace } from '../data/playerMetadata';
import { enforceOvrPotInvariantInPlace, getKboMinSalaryBillion } from '../data/v18Importer';
import {
  CareerSave,
  ExpansionApprovalEvaluation,
  ExpansionApprovalVote,
  ExpansionClubProfile,
  ExpansionFinancesState,
  ExpansionSpecialDraftPick,
  ExpansionState,
  ExpansionWizardStepId,
  GameDifficulty,
  Player,
  Position,
  TeamId,
} from '../types/kbo';
import { syncExpansionClubIdentity } from '../utils/expansionClubSync';
import { integrateAmateurAndOverseasIntoDraftCandidates } from './amateurOverseasEngine';
import { ensureClubFinancesInPlace, adjustAiClubFinancesInPlace } from './clubFinancesEngine';
import { ensureDeepFranchiseState } from './deepFranchise';
import { injectUndraftedUlsanPlayersIntoDraft } from './specialFuturesEngine';
import {
  KBO_EQUAL_FIRST_TEAM_ACTIVE_LIMIT,
  KBO_EQUAL_FIRST_TEAM_REGISTERED_LIMIT,
  KBO_EQUAL_OFFICIAL_ROSTER_LIMIT,
  recordExpansionMilestoneInPlace,
  normalizeGameDayActiveInPlace,
} from './expansionRules';
import {
  calculateExactFaContractBreakdown,
  evaluateFaGradeAndComp,
  getFaMarketCycleSeason,
  getMaxRealisticFaYears,
  getTeamExternalFaSigningCount,
  markFaNegotiationSignedInPlace,
  MAX_EXTERNAL_FA_PER_CLUB,
  resolveRemainingAiFaCompetitionInPlace,
} from './faCompetitionEngine';
import { createEmptyPreGameEditorStore, loadPreGameEditorStore } from '../storage/editorStorage';
import { applyPreGameEditorStoreToNewCareerInPlace } from './editorEngine';
import { buildInitialOwnerEval, ensureFranchiseState, pushNews } from './franchiseSystems';
import { appendPlayerTeamHistoryInPlace, ensureDraftPickProvenanceInPlace } from './leagueLifeEngine';
import {
  reconcileTeamLineupPositionsInPlace,
  solveUniqueLineupPositions,
} from './lineupValidationEngine';
import { isMilitaryServing } from './militaryEngine';
import { ensurePlayerOotpRatingsInPlace, syncLegacyRatingsFromOotpInPlace } from './ootpRatingsEngine';
import { assignTeamBullpenRolesInPlace } from './pitchingUsageEngine';
import { ensurePlayerPositionProficiencyInPlace } from './positionEngine';
import { SeededRng } from './rng';
import { ensureCompetitiveBalanceState } from './salaryCapEngine';
import { generateRegularSeasonSchedule } from './schedule';
import { ensureStadiumSystemInPlace } from './stadiumManagementEngine';
import { emptyBatterStats, emptyPitcherStats } from './stats';

export const EXPANSION_SETUP_STEPS: {
  id: ExpansionWizardStepId;
  stepNumber: number;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'INDUCTION', stepNumber: 10, label: '신임 단장 취임식', shortLabel: '취임식' },
  { id: 'MANAGER', stepNumber: 11, label: '초대 감독 선임', shortLabel: '감독 선임' },
  { id: 'COACHES', stepNumber: 12, label: '투수·타격 코치 선임', shortLabel: '코치 선임' },
  { id: 'SPECIAL_DRAFT', stepNumber: 13, label: '창단 특별 지명 (10명)', shortLabel: '특별 지명' },
  { id: 'FA_FREE_AGENTS', stepNumber: 14, label: 'FA · 방출·미계약 영입', shortLabel: 'FA/자유계약' },
  { id: 'FOREIGN_PLAYERS', stepNumber: 15, label: '외국인(4)·아시아쿼터(1)', shortLabel: '외국인 영입' },
  { id: 'POWER_ANALYSIS', stepNumber: 16, label: '선수단 전력 분석', shortLabel: '전력 분석' },
  { id: 'EXTRA_TRADE', stepNumber: 17, label: '추가 트레이드 · 보강', shortLabel: '트레이드' },
  { id: 'ROSTER_REGISTER', stepNumber: 18, label: '1군(30명)·2군 등록', shortLabel: '엔트리 등록' },
  { id: 'LINEUP_ROTATION', stepNumber: 19, label: '라인업 · 선발 로테이션', shortLabel: '라인업/선발' },
  { id: 'SPRING_CAMP', stepNumber: 20, label: '2027 스프링캠프', shortLabel: '스프링캠프' },
  { id: 'EXHIBITION', stepNumber: 21, label: '2027 시범경기', shortLabel: '시범경기' },
  { id: 'OPENING_DAY', stepNumber: 22, label: '2027 KBO 정규시즌 개막', shortLabel: '정규 개막' },
];

const FORBIDDEN_CLUB_KEYWORDS = ['드림즈', '재송드림즈', '스토브리그'];

/**
 * 구단 기본 정보 유효성 검증 (기존 10개 구단명·약칭 중복 차단 + 스토브리그 드림즈 제외)
 */
export function validateExpansionClubProfile(profile: ExpansionClubProfile): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  const name = profile.name.trim();
  const shortName = profile.shortName.trim();
  const eng = profile.englishName.trim();
  const parent = profile.parentCompanyName.trim();
  const stadium = profile.stadiumName.trim();

  if (name.length < 2 || name.length > 20) {
    errors.push('구단명은 2~20자 이내로 입력해 주세요.');
  }
  if (shortName.length < 1 || shortName.length > 6) {
    errors.push('구단 약칭은 1~6자 이내로 입력해 주세요.');
  }
  if (eng.length < 2 || eng.length > 32) {
    errors.push('영문 구단명은 2~32자 이내로 입력해 주세요.');
  }
  if (parent.length < 2) {
    errors.push('모기업 또는 운영 주체명을 입력해 주세요.');
  }
  if (stadium.length < 2) {
    errors.push('홈구장 이름을 입력해 주세요.');
  }
  if (profile.regionId === '기타' && !(profile.customRegionName ?? '').trim()) {
    errors.push('사용자 지정 연고지 이름을 입력해 주세요.');
  }
  if (profile.stadiumPresetId) {
    const pickedPreset = findExpansionStadiumPreset(profile.stadiumPresetId);
    if (pickedPreset.id === profile.stadiumPresetId && pickedPreset.group === '신구장') {
      errors.push(
        "창단 초기에는 기본 구장만 선택할 수 있습니다. 신구장은 창단 후 '구장 관리 → 신구장 건설'에서 업그레이드해 주세요."
      );
    }
  }
  const stadiumErrors = validateStadiumSpecRules({
    capacity: profile.stadiumCapacity,
    capacityRange: KBO_STADIUM_SPEC_LIMITS.expansionCapacity,
    leftM: profile.stadiumDimensions.leftM,
    centerM: profile.stadiumDimensions.centerM,
    rightM: profile.stadiumDimensions.rightM,
    fenceHeightM: profile.stadiumDimensions.fenceHeightM,
  });
  for (const sErr of stadiumErrors) {
    errors.push(sErr);
  }

  const normName = name.replace(/\s+/g, '').toLowerCase();
  const normShort = shortName.replace(/\s+/g, '').toLowerCase();
  for (const tid of STANDARD_TEAM_IDS) {
    const info = KBO_TEAMS[tid];
    const exName = info.name.replace(/\s+/g, '').toLowerCase();
    const exShort = info.shortName.replace(/\s+/g, '').toLowerCase();
    if (normName === exName || normName === exShort) {
      errors.push(`구단명 "${name}"은 기존 구단(${info.name})과 중복됩니다.`);
    }
    if (normShort === exShort || normShort === exName) {
      errors.push(`구단 약칭 "${shortName}"은 기존 구단(${info.shortName})과 중복됩니다.`);
    }
  }
  for (const bad of FORBIDDEN_CLUB_KEYWORDS) {
    if (normName.includes(bad) || normShort.includes(bad)) {
      errors.push(`"${bad}" 명칭은 사용할 수 없습니다. 고유한 새 구단명을 입력해 주세요.`);
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * KBO 제11구단 창단 이사회 공식 심사 평가
 * - NC·KT 실제 창단 사례 기반 7대 심사 요건 + 기존 10개 구단별 찬반 투표 (>= 7찬성)
 * - 조건을 모두 충족하면 확정적으로 승인(무작위 반복 탈락 없음), 미충족 시 부족 항목과 해결 방법 안내
 */
export function evaluateExpansionApproval(
  profile: ExpansionClubProfile,
  options?: {
    corporateCapitalBillion?: number;
    hasOperatingPlan?: boolean;
    hasTrainingFacility?: boolean;
    foundingFundCommittedBillion?: number;
  }
): ExpansionApprovalEvaluation {
  const capital = options?.corporateCapitalBillion ?? 50;
  const hasPlan = options?.hasOperatingPlan ?? true;
  const hasTraining = options?.hasTrainingFacility ?? true;
  const foundingCommitted = options?.foundingFundCommittedBillion ?? 500;

  const region = EXPANSION_REGION_PROFILES[profile.regionId] ?? EXPANSION_REGION_PROFILES['기타'];
  const tierMeta = PARENT_COMPANY_TIER_OPERATING_BUDGET[profile.parentCompanyTier];
  const profileCheck = validateExpansionClubProfile(profile);

  const checks: ExpansionApprovalEvaluation['checks'] = [
    {
      key: 'capital',
      label: '법인 자본금 (최소 10억 원)',
      passed: capital >= 10,
      detail: `확보 법인 자본금 ${capital}억 원 (기준: 10억 원 이상)`,
      remedy: capital < 10 ? '법인 자본금을 최소 10억 원 이상으로 확충해 주세요.' : undefined,
    },
    {
      key: 'parent',
      label: '안정적 모기업 · 운영 주체 확보',
      passed: profile.parentCompanyName.trim().length >= 2 && foundingCommitted >= 500,
      detail: `${profile.parentCompanyName || '미입력'} (${profile.parentCompanyTier} · 창단 자금 ${foundingCommitted}억 원 별도 출연)`,
      remedy:
        profile.parentCompanyName.trim().length < 2 || foundingCommitted < 500
          ? '모기업/운영 주체명을 입력하고 창단 자금 500억 원 출연을 확정해 주세요.'
          : undefined,
    },
    {
      key: 'region',
      label: '연고지 및 구단 정체성 확보',
      passed: profileCheck.valid,
      detail: profileCheck.valid
        ? `${profile.cityLabel} · ${profile.name} (${profile.shortName}) 중복 검증 통과`
        : profileCheck.errors[0],
      remedy: !profileCheck.valid ? profileCheck.errors.join(' / ') : undefined,
    },
    {
      key: 'stadium',
      label: '홈구장 및 훈련 시설 확보',
      passed:
        profile.stadiumName.trim().length >= 2 &&
        validateStadiumSpecRules({
          capacity: profile.stadiumCapacity,
          capacityRange: KBO_STADIUM_SPEC_LIMITS.expansionCapacity,
          leftM: profile.stadiumDimensions.leftM,
          centerM: profile.stadiumDimensions.centerM,
          rightM: profile.stadiumDimensions.rightM,
          fenceHeightM: profile.stadiumDimensions.fenceHeightM,
        }).length === 0 &&
        hasTraining,
      detail: `${profile.stadiumName} (${profile.stadiumCapacity.toLocaleString()}석 · 좌${profile.stadiumDimensions.leftM}m/중${profile.stadiumDimensions.centerM}m/우${profile.stadiumDimensions.rightM}m/펜스${profile.stadiumDimensions.fenceHeightM}m · ${profile.stadiumDimensions.isDome ? '돔구장' : '야외구장'} · 2군/훈련장 ${hasTraining ? '확보' : '미확보'})`,
      remedy: !hasTraining
        ? '2군 전용 훈련장 및 실내 연습장 확보 여부를 체크해 주세요.'
        : validateStadiumSpecRules({
            capacity: profile.stadiumCapacity,
            capacityRange: KBO_STADIUM_SPEC_LIMITS.expansionCapacity,
            leftM: profile.stadiumDimensions.leftM,
            centerM: profile.stadiumDimensions.centerM,
            rightM: profile.stadiumDimensions.rightM,
            fenceHeightM: profile.stadiumDimensions.fenceHeightM,
          })[0],
    },
    {
      key: 'plan',
      label: '구단 운영 계획서 제출',
      passed: hasPlan,
      detail: hasPlan
        ? `운영 목표: ${profile.clubGoal} · 5년 장기 참가 계획서 제출 완료`
        : '구단 운영 계획서 미제출',
      remedy: !hasPlan ? '구단 운영 계획서 제출 항목에 동의해 주세요.' : undefined,
    },
    {
      key: 'finance',
      label: '재정 능력 및 연간 운영비 확인',
      passed: tierMeta.baseBudgetBillion >= 110 && foundingCommitted >= 500,
      detail: `기본 연간 운영비 ${tierMeta.baseBudgetBillion}억 원 (창단 자금 500억과 완전 분리 · 가입 예치금 100억 포함)`,
      remedy:
        tierMeta.baseBudgetBillion < 110
          ? '연간 운영비 최소 110억 원 이상 운영 주체를 선택해 주세요.'
          : undefined,
    },
  ];

  const allCorePassed = checks.every((c) => c.passed);

  const corporateFinance = Math.min(
    100,
    Math.round(tierMeta.financeStabilityScore + (foundingCommitted >= 500 ? 4 : -25))
  );
  const regionMarket = Math.min(
    100,
    Math.round(
      region.marketSizeScore * 0.35 +
        region.potentialFandomScore * 0.25 +
        region.localSponsorScore * 0.2 +
        region.municipalSupportScore * 0.2
    )
  );
  const stadiumBonus = profile.stadiumCapacity >= 25000 ? 12 : profile.stadiumCapacity >= 18000 ? 7 : 3;
  const stadiumReadiness = Math.min(
    100,
    Math.round(region.baseballInfraScore * 0.65 + 24 + stadiumBonus + (hasTraining ? 6 : -20))
  );
  const longTermSustainability = Math.min(
    100,
    Math.round(corporateFinance * 0.4 + regionMarket * 0.35 + stadiumReadiness * 0.25)
  );
  const totalScore = Math.round(
    (corporateFinance + regionMarket + stadiumReadiness + longTermSustainability) / 4
  );

  // 기존 10개 구단별 찬반 투표 (최소 7개 구단 찬성 필요 · 조건 충족 시 안정적 8~10표 찬성 보장)
  const rivalSet = new Set<TeamId>(region.regionalRivals);
  const votes: ExpansionApprovalVote[] = STANDARD_TEAM_IDS.map((tid, idx) => {
    if (!allCorePassed) {
      const stillYes = idx < 4 && totalScore >= 72;
      return {
        teamId: tid,
        approved: stillYes,
        reason: stillYes
          ? '시장 확대 가능성은 긍정적이나 일부 필수 요건 보완 권고'
          : '창단 심사 필수 조건 미충족으로 보류·반대 의결',
      };
    }
    const isDirectRival = rivalSet.has(tid);
    // 인접 라이벌 구단 중 1~2곳은 시장 잠식 우려로 반대 표를 던질 수 있으나, 최소 8표 이상 찬성 보장
    const rivalIndex = region.regionalRivals.indexOf(tid);
    const votesNo =
      isDirectRival &&
      rivalIndex === 0 &&
      profile.parentCompanyTier !== '대기업' &&
      totalScore < 86;
    return {
      teamId: tid,
      approved: !votesNo,
      reason: votesNo
        ? `${profile.cityLabel} 인접 연고지 상권 중복 및 팬덤 분산 우려로 반대`
        : isDirectRival
        ? `지역 더비 흥행 및 리그 저변 확대 기대에 따라 찬성`
        : `창단 자금 500억 확보 및 재정·운영 계획 안정성을 인정해 찬성`,
    };
  });

  const approveCount = votes.filter((v) => v.approved).length;
  const requiredApproves = 7;
  const voteCheckPassed = approveCount >= requiredApproves;
  checks.push({
    key: 'board_vote',
    label: '기존 10개 구단 이사회 찬반 투표 (7개 구단 이상 찬성)',
    passed: voteCheckPassed,
    detail: `찬성 ${approveCount}표 / 반대 ${10 - approveCount}표 (가결 기준: ${requiredApproves}표 이상)`,
    remedy: !voteCheckPassed ? '부족한 창단 심사 요건을 보완한 뒤 재심사를 요청해 주세요.' : undefined,
  });

  const approved = allCorePassed && voteCheckPassed;
  const missingGuides = checks.filter((c) => !c.passed).map((c) => c.remedy || c.detail);

  return {
    approved,
    totalScore,
    scores: {
      corporateFinance,
      regionMarket,
      stadiumReadiness,
      longTermSustainability,
    },
    checks,
    votes,
    approveCount,
    requiredApproves,
    missingGuides,
    evaluatedAt: new Date().toISOString(),
  };
}

/**
 * AI 기존 10구단별 20인 보호선수 명단 선정
 * - 현재 능력치, 잠재력, 최근 3시즌 성적, 나이, 연차, 연봉, 잔여 계약, 포지션 희소성,
 *   프랜차이즈 여부, 팀 내 역할, 부상 이력, 성장 가능성을 종합 평가해 최정상급·핵심 유망주 우선 보호
 */
export function buildAiClub20ManProtectedList(
  career: CareerSave,
  teamId: TeamId
): string[] {
  const candidates = Object.values(career.players).filter(
    (p) =>
      p.teamId === teamId &&
      p.category === '국내' &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== 'FA' &&
      p.rosterTier !== '제외후보' &&
      !isMilitaryServing(p.militaryStatus)
  );

  const t = career.teams[teamId];
  const lineupSet = new Set(t?.lineupOrder ?? []);
  const rotSet = new Set(t?.rotationOrder ?? []);

  const scorePlayer = (p: Player): number => {
    let score = p.ability * 1.45 + p.potential * 1.05;

    // 성장 가능성 및 나이 가중치 (20~27세 핵심 구간 우대, 36세 이상 노장 감점)
    const upside = Math.max(0, p.potential - p.ability);
    if (p.age <= 24) score += 10 + upside * 0.65;
    else if (p.age <= 28) score += 7 + upside * 0.35;
    else if (p.age >= 36) score -= (p.age - 35) * 4.5;

    // 최근 3시즌 공식 성적 반영
    const recent = (p.historicalSeasons ?? []).slice(-3);
    if (recent.length > 0) {
      let perfBonus = 0;
      for (const rec of recent) {
        if ((rec.PA ?? 0) >= 100 && rec.OPS !== undefined) {
          perfBonus += (rec.OPS - 0.72) * 18 + (rec.HR ?? 0) * 0.25;
        }
        if (rec.ERA !== undefined && (rec.G ?? 0) >= 10) {
          perfBonus += (4.3 - rec.ERA) * 3.5 + (rec.W ?? 0) * 0.45;
        }
      }
      score += Math.max(-8, Math.min(18, perfBonus / recent.length));
    }

    // 포지션 희소성 (포수·유격수·중견수·선발투수 우대)
    if (p.position === 'C' || p.position === 'SS') score += 7;
    else if (p.position === 'CF' || p.position === 'SP') score += 5;
    else if (p.position === 'CL') score += 4;

    // 팀 내 핵심 역할 (주전 9인 · 5선발 · 마무리 · 1군)
    if (lineupSet.has(p.id) || rotSet.has(p.id)) score += 9;
    if (p.rosterTier === '1군') score += 4;
    if (p.pitchRole === '마무리' || p.pitchRole === '필승조') score += 4;

    // 프랜차이즈 스타 · 원클럽맨 · 장기 다년계약 보호
    if (p.isOneClubMan || (p.clubTenureSeasons ?? 0) >= 7) score += 8;
    if ((p.contract.yearsRemaining ?? 1) >= 3) score += 6;
    if ((p.contract.annualSalary ?? 0) >= 10) score += 5;
    if ((p.serviceYears ?? 0) >= 8 && p.ability >= 76) score += 5;

    // 부상 이력 반영
    if (p.injury) score -= Math.min(8, Math.round(p.injury.daysRemaining / 15));
    if (p.hiddenTrait === '유리몸') score -= 3;
    if (p.hiddenTrait === '큰경기강세' || p.hiddenTrait === '철강왕') score += 3;

    return score;
  };

  return candidates
    .map((p) => ({ id: p.id, s: scorePlayer(p) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 20)
    .map((x) => x.id);
}

/**
 * 창단 특별 지명 지명 가능 선수 조회 (기존 10구단별 20인 보호명단 제외 · 국내 계약 보유 선수 한정)
 */
export function getExpansionSpecialDraftPool(
  career: CareerSave,
  fromTeamId?: TeamId
): (Player & { scoutEvalSummary: string })[] {
  const exp = career.expansion;
  if (!exp) return [];
  const teamsToScan = fromTeamId ? [fromTeamId] : STANDARD_TEAM_IDS;
  const pickedTeams = new Set(exp.specialDraft.picks.map((pk) => pk.fromTeamId));
  const pickedPlayerIds = new Set(exp.specialDraft.picks.map((pk) => pk.playerId));

  const out: (Player & { scoutEvalSummary: string })[] = [];
  for (const tid of teamsToScan) {
    if (pickedTeams.has(tid)) continue;
    const protSet = new Set(exp.specialDraft.protectedByTeam[tid] ?? []);
    for (const p of Object.values(career.players)) {
      if (
        p.teamId !== tid ||
        p.category !== '국내' ||
        protSet.has(p.id) ||
        pickedPlayerIds.has(p.id) ||
        p.rosterTier === '은퇴' ||
        p.rosterTier === '해외이적' ||
        p.rosterTier === 'FA' ||
        p.rosterTier === '제외후보' ||
        isMilitaryServing(p.militaryStatus)
      ) {
        continue;
      }
      const scoutEvalSummary =
        p.ability >= 74
          ? '즉시 1군 주전급 핵심 전력'
          : p.potential >= 80 && p.age <= 25
          ? '고잠재력 유망주 · 주축 육성 자원'
          : p.ability >= 68
          ? '1군 로테이션·백업 즉시 활용 가능'
          : '2군 뎁스 및 미래 육성 자원';
      out.push({ ...p, scoutEvalSummary });
    }
  }
  return out.sort((a, b) => b.ability - a.ability || b.potential - a.potential);
}

/**
 * 창단 특별 지명 일괄 확정 (기존 10구단별 1명, 총 10명 · 1인당 10억 = 100억 창단 전용 자금에서 지급)
 * - 최초 1회만 실행 가능, 원자적 처리로 선수 복제·중복 지명·계약 유실·보상금 중복 지급 원천 차단
 */
export function confirmExpansionSpecialDraft(
  career: CareerSave,
  selections: { fromTeamId: TeamId; playerId: string }[]
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  if (!career.expansion) {
    throw new Error('창단 모드 세이브가 아닙니다.');
  }
  if (career.expansion.specialDraft.completed) {
    throw new Error('창단 특별 지명은 최초 1회만 진행할 수 있습니다. (이미 확정 완료)');
  }
  if (selections.length !== STANDARD_TEAM_IDS.length) {
    throw new Error(
      `기존 10개 구단별로 각 1명씩 총 ${STANDARD_TEAM_IDS.length}명을 선택해야 확정할 수 있습니다. (현재 ${selections.length}명 선택)`
    );
  }

  const seenTeams = new Set<TeamId>();
  const seenPlayers = new Set<string>();
  for (const sel of selections) {
    if (!STANDARD_TEAM_IDS.includes(sel.fromTeamId)) {
      throw new Error(`유효하지 않은 원소속 구단(${sel.fromTeamId})입니다.`);
    }
    if (seenTeams.has(sel.fromTeamId)) {
      throw new Error(`${KBO_TEAMS[sel.fromTeamId].shortName}에서 2명 이상 중복 지명할 수 없습니다.`);
    }
    if (seenPlayers.has(sel.playerId)) {
      throw new Error('동일 선수를 중복 지명할 수 없습니다.');
    }
    seenTeams.add(sel.fromTeamId);
    seenPlayers.add(sel.playerId);

    const prot = new Set(career.expansion.specialDraft.protectedByTeam[sel.fromTeamId] ?? []);
    if (prot.has(sel.playerId)) {
      throw new Error(`${KBO_TEAMS[sel.fromTeamId].shortName}의 20인 보호선수는 지명할 수 없습니다.`);
    }
    const p = career.players[sel.playerId];
    if (!p || p.teamId !== sel.fromTeamId) {
      throw new Error('지명 대상 선수가 원소속 구단에 존재하지 않습니다.');
    }
    if (p.category !== '국내' || isMilitaryServing(p.militaryStatus) || p.rosterTier === 'FA' || p.rosterTier === '은퇴' || p.rosterTier === '해외이적') {
      throw new Error(`${p.name} 선수는 창단 특별 지명 대상이 아닙니다.`);
    }
  }

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const exp = next.expansion!;
  const nowIso = new Date().toISOString();
  const dateStr = next.currentDate ?? '2027-01-25';
  const picks: ExpansionSpecialDraftPick[] = [];

  for (let i = 0; i < selections.length; i++) {
    const { fromTeamId, playerId } = selections[i];
    const p = next.players[playerId];
    const oldTeam = next.teams[fromTeamId];
    if (oldTeam) {
      oldTeam.lineupOrder = oldTeam.lineupOrder.filter((id) => id !== playerId);
      oldTeam.benchOrder = oldTeam.benchOrder.filter((id) => id !== playerId);
      oldTeam.rotationOrder = oldTeam.rotationOrder.filter((id) => id !== playerId);
      oldTeam.bullpenOrder = oldTeam.bullpenOrder.filter((id) => id !== playerId);
      if (oldTeam.lineupPositions) delete oldTeam.lineupPositions[playerId];
      if (oldTeam.leadership?.captainPlayerId === playerId) oldTeam.leadership.captainPlayerId = null;
      if (oldTeam.leadership?.actingCaptainPlayerId === playerId) oldTeam.leadership.actingCaptainPlayerId = null;
      reconcileTeamLineupPositionsInPlace(next, fromTeamId);
    }

    // 기존 계약 및 통산 기록 100% 승계
    p.teamId = '신생';
    p.formerTeamId = fromTeamId;
    p.acquiredSeason = next.season;
    p.clubTenureSeasons = 1;
    p.rosterTier = '1군';
    p.gameDayActive = true;
    ensurePlayerUniformNumberUniqueInPlace(next.players, p, []);
    appendPlayerTeamHistoryInPlace(p, '신생', next.season, '2027 제11구단 창단 특별 지명 이적', {
      transferDate: dateStr,
      moveType: '트레이드',
      fromTeamId,
    });

    // 보상금 10억 원 원소속 구단 지급 (창단 전용 자금 100억에서 차감 — 연간 운영비에서 중복 차감 금지!)
    adjustAiClubFinancesInPlace(next, fromTeamId, 10);

    picks.push({
      pickIndex: i + 1,
      fromTeamId,
      playerId: p.id,
      playerName: p.name,
      position: p.position,
      ability: p.ability,
      potential: p.potential,
      compensationBillion: 10,
      pickedAt: nowIso,
    });
  }

  exp.specialDraft.picks = picks;
  exp.specialDraft.completed = true;
  exp.specialDraft.completedAt = nowIso;
  exp.finances.specialDraftCompSpentBillion = picks.length * 10; // 100억 원
  if (!exp.completedSteps.includes('SPECIAL_DRAFT')) {
    exp.completedSteps.push('SPECIAL_DRAFT');
  }
  exp.currentStep = 'FA_FREE_AGENTS';

  recordExpansionMilestoneInPlace(
    next,
    'SPECIAL_DRAFT_EVENT',
    '창단 특별 지명 행사 완료',
    `기존 10개 구단에서 ${picks.map((pk) => `${pk.playerName}(${KBO_TEAMS[pk.fromTeamId].shortName})`).slice(0, 4).join(', ')} 등 10명을 영입했습니다 (보상금 100억 창단 자금 정산).`,
    dateStr
  );

  pushNews(next, {
    date: dateStr,
    category: '이적·계약',
    eventType: 'EXPANSION_TEAM',
    importance: 'special',
    headline: `[창단 특별 지명] ${exp.profile.name}, 기존 10구단서 10명 지명 완료 (총 보상금 100억 원)`,
    body: `20인 보호명단 외 전력 ${picks.map((pk) => `${pk.playerName}(${pk.position})`).join(', ')} 선수가 ${exp.profile.name}에 합류했습니다. 기존 계약과 기록은 그대로 승계되며 보상금 100억 원은 창단 전용 자금에서 원소속 구단에 지급되었습니다.`,
    teamId: '신생',
    articleTeamId: '신생',
    contractSummary: '창단 보상금 100억 원',
    isHighlight: true,
  });

  next.transactionLogs.unshift({
    id: `tx-exp-special-draft-${Date.now()}`,
    date: dateStr,
    type: '드래프트',
    teamId: '신생',
    summary: `창단 특별 지명 10명 영입 완료 (창단 전용 보상금 100억 원 지급 · 연간 운영비 무차감)`,
    detail: picks.map((pk) => `${KBO_TEAMS[pk.fromTeamId].shortName}→${pk.playerName}(${pk.position})`).join(' · '),
  });

  next.updatedAt = nowIso;
  return { nextCareer: next, backupSnapshot };
}

/**
 * 제11구단 신규 창단 커리어 생성 (KBO 이사회 승인 완료 후 실행)
 */
export function createExpansionCareer(
  profileInput: ExpansionClubProfile,
  approval: ExpansionApprovalEvaluation,
  options?: {
    seed?: number;
    difficulty?: GameDifficulty;
    editorEnabled?: boolean;
  }
): CareerSave {
  if (!approval.approved) {
    throw new Error('KBO 창단 심사 승인을 통과한 뒤에만 제11구단을 창단할 수 있습니다.');
  }

  const profile: ExpansionClubProfile = structuredClone(profileInput);
  profile.stadiumCapacity = Math.round(
    Math.min(
      KBO_STADIUM_SPEC_LIMITS.expansionCapacity.max,
      Math.max(
        KBO_STADIUM_SPEC_LIMITS.expansionCapacity.min,
        Number.isFinite(profile.stadiumCapacity) ? profile.stadiumCapacity : 20000
      )
    ) / 100
  ) * 100;
  const safeDims = sanitizeStadiumDimensionsInput(profile.stadiumDimensions);
  const chosenBasePreset = findExpansionStadiumPreset(profile.stadiumPresetId, { baseOnly: true });
  profile.stadiumPresetId = chosenBasePreset.id;
  profile.stadiumImagePath = chosenBasePreset.imagePath;
  profile.stadiumDimensions = {
    ...profile.stadiumDimensions,
    leftM: safeDims.leftM,
    centerM: safeDims.centerM,
    rightM: safeDims.rightM,
    fenceHeightM: safeDims.fenceHeightM,
    isDome: false,
  };
  if (!profile.franchiseId) {
    profile.franchiseId = `KBO-EXP-2027-${Date.now().toString(36).toUpperCase()}`;
  }
  profile.foundedYear = 2027;
  profile.teamId = '신생';
  if (!profile.identityHistory || profile.identityHistory.length === 0) {
    profile.identityHistory = [
      {
        season: 2027,
        date: '2027-01-15',
        name: profile.name,
        cityLabel: profile.cityLabel,
        parentCompanyName: profile.parentCompanyName,
        note: 'KBO 제11구단 공식 창단',
      },
    ];
  }

  // 전역 구단 정체성 즉시 동기화
  syncExpansionClubIdentity(profile);

  const seed = options?.seed ?? Math.floor(Date.now() % 1000000);
  // 설치된 로스터 패치와 에디터의 코치 수정은 창단 모드에도 반영 (선수 직접 수정은 특별 지명 공정성을 위해 제외)
  const preGameRules = loadPreGameEditorStore();
  const base = createNewCareer({
    teamId: 'LG',
    gmName: profile.gmName || '창단 단장',
    seed,
    difficulty: options?.difficulty ?? '어려움',
    editorEnabled: options?.editorEnabled ?? false,
    forExpansion: true,
    preGameEditorStoreOverride: {
      ...createEmptyPreGameEditorStore(),
      coachPatches: preGameRules.coachPatches,
    },
  });

  const region = EXPANSION_REGION_PROFILES[profile.regionId] ?? EXPANSION_REGION_PROFILES['기타'];
  const tierMeta = PARENT_COMPANY_TIER_OPERATING_BUDGET[profile.parentCompanyTier];
  const support2027 = computeExpansionSpecialSupportForSeason(2027, tierMeta.baseBudgetBillion);

  const expFinances: ExpansionFinancesState = {
    totalFoundingFundBillion: EXPANSION_FOUNDING_FUND_BREAKDOWN.totalFoundingFundBillion,
    kboJoinFeeBillion: EXPANSION_FOUNDING_FUND_BREAKDOWN.kboJoinFeeBillion,
    baseballDevelopmentFundBillion: EXPANSION_FOUNDING_FUND_BREAKDOWN.baseballDevelopmentFundBillion,
    securityDepositBillion: EXPANSION_FOUNDING_FUND_BREAKDOWN.securityDepositBillion,
    securityDepositRestricted: true,
    securityDepositRefundSeason: 2032, // 2027~2031 5시즌 완주 후 반환
    securityDepositRefunded: false,
    specialDraftCompBudgetBillion: EXPANSION_FOUNDING_FUND_BREAKDOWN.specialDraftCompBudgetBillion,
    specialDraftCompSpentBillion: 0,
    initialRosterFundBillion: EXPANSION_FOUNDING_FUND_BREAKDOWN.initialRosterFundBillion,
    initialRosterFundSpentBillion: 0,
    facilityPrepFundBillion: EXPANSION_FOUNDING_FUND_BREAKDOWN.facilityPrepFundBillion,
    facilityPrepFundSpentBillion: EXPANSION_FOUNDING_FUND_BREAKDOWN.facilityPrepFundBillion,
    baseAnnualOperatingBudgetBillion: tierMeta.baseBudgetBillion,
    specialSupportBySeason: { 2027: support2027.supportBillion },
    effectiveAnnualOperatingBudgetBillion: support2027.effectiveBudgetBillion,
    foundingFeesSettled: true,
  };

  // 기존 10개 구단별 20인 보호선수 명단 생성
  const protectedByTeam: Partial<Record<TeamId, string[]>> = {};
  for (const tid of STANDARD_TEAM_IDS) {
    protectedByTeam[tid] = buildAiClub20ManProtectedList(base, tid);
  }

  const nowIso = new Date().toISOString();
  const expansionState: ExpansionState = {
    profile,
    approval,
    finances: expFinances,
    specialDraft: {
      protectedByTeam,
      picks: [],
      completed: false,
    },
    currentStep: 'INDUCTION',
    completedSteps: [],
    initialDraftCompleted: false,
    draftSpecialEndSeason: 2029,
    foreignExtraSlotEndSeason: 2029,
    supportEndSeason: 2029,
    foreignQuotaTrimRequired: false,
    milestones: {
      KBO_APPROVAL: {
        key: 'KBO_APPROVAL',
        label: 'KBO 제11구단 창단 공식 승인',
        season: 2027,
        date: '2027-01-15',
        detail: `이사회 찬성 ${approval.approveCount}/10표로 ${profile.name}의 2027시즌 제11구단 1군 즉시 참가가 승인되었습니다.`,
      },
      CLUB_ANNOUNCEMENT: {
        key: 'CLUB_ANNOUNCEMENT',
        label: '신규 구단 공식 발표',
        season: 2027,
        date: '2027-01-15',
        detail: `${profile.cityLabel} 연고 · ${profile.parentCompanyName} 운영의 ${profile.name}(${profile.englishName})이(가) 공식 출범했습니다.`,
      },
      LOGO_REVEAL: {
        key: 'LOGO_REVEAL',
        label: '구단 공식 로고 공개',
        season: 2027,
        date: '2027-01-15',
        detail: `${profile.name}의 메인 엠블럼과 구단 컬러(${profile.primaryColor})가 공식 공개되었습니다.`,
      },
      UNIFORM_REVEAL: {
        key: 'UNIFORM_REVEAL',
        label: '홈·원정 공식 유니폼 공개',
        season: 2027,
        date: '2027-01-15',
        detail: `2027 창단 시즌 홈·원정·특별 유니폼 라인업이 공개되었습니다.`,
      },
    },
    clubSeasonRecords: [],
    retiredNumbers: [],
    legends: [],
  };

  base.careerId = `career_exp11_${profile.franchiseId}_${Date.now()}`;
  base.label = `[제11구단] ${profile.name} 2027 창단 커리어`;
  base.gmName = profile.gmName || '창단 단장';
  // 바탕 리그를 만들 때 생긴 다른 구단의 단장 취임 기록은 창단 기록으로 교체
  base.transactionLogs = base.transactionLogs.map((log) =>
    log.id.startsWith('tx-init-')
      ? { ...log, date: '2027-01-15', teamId: '신생' as const, summary: `${profile.name} 창단 · ${base.gmName} 초대 단장 취임` }
      : { ...log, teamId: '신생' as const }
  );
  base.leagueMode = 'EXPANSION_11';
  base.activeTeamIds = [...ALL_TEAM_IDS];
  // 창단 모드는 프리게임 선수 수정은 적용하지 않지만 해고 금지 모드·포스팅 한도는 반영
  if (preGameRules.gmDismissalDisabled) base.gmDismissalDisabled = true;
  if (preGameRules.editorNoInjuries) base.editorNoInjuries = true;
  if (preGameRules.editorForceTrades) base.editorForceTrades = true;
  if (preGameRules.editorRevealAllRatings) base.editorRevealAllRatings = true;
  const postingLimit = normalizeMlbPostingLimit(preGameRules.maxMlbPostingsPerSeason);
  if (postingLimit > 1) base.maxMlbPostingsPerSeason = postingLimit;
  // 기존 10개 구단의 구단명·구장명·로고 수정은 창단 모드에도 반영
  applyPreGameEditorStoreToNewCareerInPlace(base, {
    ...createEmptyPreGameEditorStore(),
    clubNameOverrides: preGameRules.clubNameOverrides,
    clubLogoOverrides: preGameRules.clubLogoOverrides,
  });
  base.playerTeamId = '신생';
  base.phase = 'EXPANSION_SETUP';
  base.season = 2027;
  base.currentDate = '2027-01-15';
  base.totalRegularGames = 140;
  base.gamesPlayed = 0;
  base.currentSeriesIndex = 0;
  base.expansion = expansionState;

  if (profile.assets?.mainLogoUrl?.trim()) {
    base.customTeamLogos = {
      ...(base.customTeamLogos ?? {}),
      신생: profile.assets.mainLogoUrl.trim(),
    };
  }

  // 제11구단 팀 상태 & 빈 코칭스태프 (사용자가 감독·투수코치·타격코치 직접 선임)
  base.teams['신생'] = {
    teamId: '신생',
    lineupOrder: [],
    lineupPositions: {},
    rotationOrder: [],
    bullpenOrder: [],
    benchOrder: [],
    nextStarterIdx: 0,
    atmosphere: '좋음',
    popularity: Math.round(region.potentialFandomScore * 0.85),
    fanSentiment: 80,
    fanSentimentReason: `${profile.cityLabel} 제11구단 창단 기대감 최고조`,
    clubReputation: 70,
  };
  base.coaches['신생'] = [];

  // 연간 운영비 분리 설정 (창단 자금 500억과 완전 분리 · 2027 특별 지원 포함 최대 180억)
  base.finances = {
    ...base.finances,
    krwUnpaidBillion: 0,
    usdUnpaid: 0,
    krwCashPaidBillion: 0,
    usdCashPaid: 0,
    startingCashBillion: support2027.effectiveBudgetBillion,
    cashBalanceBillion: support2027.effectiveBudgetBillion,
    ownerBudgetCapBillion: support2027.effectiveBudgetBillion,
    sponsor: null,
    investments: { ...DEFAULT_INVESTMENTS },
    obligations: [],
    deadMoneyEntries: [],
    spendingFrozenReason: null,
    cumulativeDeficitBillion: 0,
  };

  // 11구단 140경기 (총 770경기) 2027 정규시즌 일정 생성
  base.schedule = generateRegularSeasonSchedule(seed + 2027, '2027-03-27', undefined, ALL_TEAM_IDS);

  // 실제 KBO 공식 일정(매년 9월 15일) 준수: 2027시즌 중 2027년 9월 15일 개최되는 2028 신인 드래프트(128픽: 우선 2 + 1R 1순위 + 추가 특별 5 + 2~11R = 신생 18장) 사전 편성
  const expDraftOrder: TeamId[] = ['신생', ...INITIAL_VIRTUAL_DRAFT_ORDER_2028];
  base.draftClassYear = 2028;
  base.draftCompletedSeasons = [2027];
  base.draftState = createFreshDraftState(2028, seed + 2028, expDraftOrder, {
    isExpansion11: true,
  });
  base.draftState.candidates = integrateAmateurAndOverseasIntoDraftCandidates(
    base,
    base.draftState.candidates,
    2028
  );
  injectUndraftedUlsanPlayersIntoDraft(base, base.draftState);
  ensureDraftPickProvenanceInPlace(base);

  // 퓨처스리그 제11구단 2군 등록
  if (!base.futuresStandings) base.futuresStandings = {};
  const expFuturesMeta = FUTURES_TEAMS_META['신생'];
  base.futuresStandings['신생'] = {
    teamId: '신생',
    division: expFuturesMeta.division,
    officialName: expFuturesMeta.officialName,
    homeCity: expFuturesMeta.homeCity,
    games: 0,
    wins: 0,
    losses: 0,
    draws: 0,
  };

  // 재정·경쟁균형세·구장·프랜차이즈 상태 11구단 완전 동기화
  ensureFranchiseState(base);
  ensureClubFinancesInPlace(base);
  ensureCompetitiveBalanceState(base);
  ensureDeepFranchiseState(base);
  ensureStadiumSystemInPlace(base);
  base.ownerEval = buildInitialOwnerEval('신생', 2027);

  // 창단 구단 홈구장 커스텀 제원 및 선택 기본 스타디움 이미지 동기화 (신구장은 운영 중 구장 관리에서 업그레이드)
  const expStadium = base.stadiumSystem?.stadiums?.['STADIUM_EXPANSION_HOME'];
  if (expStadium) {
    const preset = chosenBasePreset;
    const chosenImagePath = preset.imagePath;
    expStadium.name = profile.stadiumName;
    expStadium.officialBaseName = profile.stadiumName;
    expStadium.city = profile.cityLabel;
    expStadium.maxCapacity = profile.stadiumCapacity;
    expStadium.siteMaxCapacity = Math.min(
      KBO_STADIUM_SPEC_LIMITS.leagueCapacity.max,
      Math.max(30000, profile.stadiumCapacity + 6000)
    );
    expStadium.stadiumType = preset.stadiumType === '개방형' ? '개방형' : '부분지붕형';
    expStadium.designId = `design-${preset.id}`;
    expStadium.imagePath = chosenImagePath;
    expStadium.facilityGrade = Math.max(expStadium.facilityGrade, preset.facilityGrade);
    expStadium.aging =
      preset.id === 'expansion-base-2' ? 32 : preset.id === 'expansion-base-3' ? 18 : 12;
    expStadium.dimensions = {
      ...expStadium.dimensions,
      leftM: safeDims.leftM,
      leftCenterM: safeDims.leftCenterM,
      centerM: safeDims.centerM,
      rightCenterM: safeDims.rightCenterM,
      rightM: safeDims.rightM,
      fenceHeightM: safeDims.fenceHeightM,
    };
    expStadium.parkFactors = computeParkFactorsFromSpec(
      expStadium.dimensions,
      expStadium.stadiumType,
      expStadium.turfType
    );
  }

  pushNews(base, {
    date: '2027-01-15',
    category: '구단사건',
    eventType: 'NEW_TEAM_LAUNCH',
    importance: 'special',
    headline: `[KBO 제11구단 공식 출범] ${profile.name}, 2027시즌 1군 즉시 참가 확정!`,
    body: `${profile.cityLabel}을 연고로 하는 ${profile.name}(모기업: ${profile.parentCompanyName})이 이사회 찬성 ${approval.approveCount}/10표로 KBO 제11구단 창단을 승인받았습니다. 창단 자금 500억 원과 연간 운영비 ${support2027.effectiveBudgetBillion}억 원(특별 지원 ${support2027.supportBillion}억 포함)을 분리 편성하여 2027 개막 준비에 돌입합니다.`,
    teamId: '신생',
    articleTeamId: '신생',
    recordHighlight: 'KBO 제11구단 창단',
    isHighlight: true,
  });

  base.updatedAt = nowIso;
  return base;
}

export const EXPANSION_OFFICIAL_FA_MAX_ATTEMPTS = 2;

/**
 * 공식 KBO FA 대상 선수 여부 (방출·미계약 자유계약 선수 제외)
 */
export function isOfficialKboFaPlayer(p: Player): boolean {
  return (
    p.category === '국내' &&
    p.rosterTier === 'FA' &&
    !p.releasedAfter2026 &&
    !isMilitaryServing(p.militaryStatus)
  );
}

/**
 * 방출·미계약 자유계약 국내 선수 여부 (외부 FA 한도 및 보상금 미적용 대상)
 */
export function isReleasedOrUncontractedDomestic(p: Player): boolean {
  return (
    p.category === '국내' &&
    !isMilitaryServing(p.militaryStatus) &&
    !(p.releaseNote ?? '').includes('울산 웨일즈 입단') && // 울산 웨일즈 선수단에 이미 등록된 선수 (하재현)
    (p.rosterTier === '제외후보' || (p.rosterTier === 'FA' && Boolean(p.releasedAfter2026)))
  );
}

/**
 * 창단 구단용 방출·미계약 실존 국내 선수 풀 조회 (공식 KBO 외부 FA와 엄격 분리)
 */
export function getExpansionFreeAndReleasedPool(career: CareerSave): Player[] {
  return Object.values(career.players)
    .filter((p) => isReleasedOrUncontractedDomestic(p))
    .sort((a, b) => b.ability - a.ability || b.potential - a.potential);
}

export interface ExpansionOfficialFaQuote {
  player: Player;
  formerTeamId: TeamId;
  grade: 'A' | 'B' | 'C';
  prevAnnualSalaryBillion: number;
  /** 신생 구단 창단 첫해 현금 보상 규정: A등급 300% / B등급 200% / C등급 150% (보상선수 면제 대신 현금 보상) */
  expansionCashCompBillion: number;
  expectedYears: number;
  maxRealisticYears: number;
  expectedTotalBillion: number;
  minAcceptableTotalBillion: number;
  /** 신생 구단 이적 설득 기준선 (프랜차이즈 스타·특급 선수는 추가 프리미엄 요구) */
  targetTotalBillion: number;
  isHardToPoach: boolean;
  tierLabel: string;
  attemptsUsed: number;
  attemptsRemaining: number;
  isDeclined: boolean;
}

/**
 * 신생 구단 창단 준비 단계(STEP 14) 공식 KBO 외부 FA 1인 조건·보상금·난이도 견적 산출
 */
export function quoteExpansionOfficialFa(
  career: CareerSave,
  player: Player
): ExpansionOfficialFaQuote {
  const val = evaluateFaGradeAndComp(career, player);
  const formerTeamId = (player.formerTeamId ?? player.teamId) as TeamId;
  const minSal = getKboMinSalaryBillion(career.season);
  const prevSal = Math.max(
    minSal,
    player.contract.currency === 'KRW' && (player.contract.annualSalary ?? 0) > 0
      ? player.contract.annualSalary
      : (player.previousAnnualSalary ?? 0) > 0
      ? player.previousAnnualSalary!
      : 1.0
  );
  // KBO 신생구단 창단 특례 고증: 보상선수(20인/25인 외) 지명 대신 원소속 구단 현금 보상 상향 (A 300% / B 200% / C 150%)
  const compMult = val.grade === 'A' ? 3.0 : val.grade === 'B' ? 2.0 : 1.5;
  const expansionCashCompBillion = Number((prevSal * compMult).toFixed(2));

  const maxRealisticYears =
    val.maxRealisticYears ??
    getMaxRealisticFaYears(player.age, player.ability, {
      isMegaFranchise: val.isMegaFranchise,
      franchiseScore: val.franchiseScore,
      potential: player.potential,
      isReliever: player.role === '투수' && player.position !== 'SP' && player.pitchRole !== '선발',
    });
  const expectedYears = Math.min(maxRealisticYears, Math.max(1, val.fairYears));
  const expectedTotalBillion = Number(Math.max(1.5, val.fairTotalBillion).toFixed(1));
  const minAcceptableTotalBillion = Number(
    Math.max(1.2, Math.min(expectedTotalBillion, val.baseTotalBillion * 0.92)).toFixed(1)
  );
  const isHardToPoach =
    val.isMegaFranchise || val.franchiseScore >= 72 || player.ability >= 82;
  const expansionPremiumMult =
    val.isMegaFranchise || player.ability >= 86
      ? 1.18
      : isHardToPoach
      ? 1.12
      : 1.02;
  const targetTotalBillion = Number(
    Math.max(minAcceptableTotalBillion, expectedTotalBillion * expansionPremiumMult).toFixed(1)
  );
  const attemptsUsed = career.expansion?.faNegotiationAttempts?.[player.id] ?? 0;
  const isDeclined =
    Boolean(career.expansion?.faDeclinedPlayerIds?.includes(player.id)) ||
    attemptsUsed >= EXPANSION_OFFICIAL_FA_MAX_ATTEMPTS;

  return {
    player,
    formerTeamId,
    grade: val.grade,
    prevAnnualSalaryBillion: Number(prevSal.toFixed(2)),
    expansionCashCompBillion,
    expectedYears,
    maxRealisticYears,
    expectedTotalBillion,
    minAcceptableTotalBillion,
    targetTotalBillion,
    isHardToPoach,
    tierLabel: val.tierLabel,
    attemptsUsed,
    attemptsRemaining: isDeclined
      ? 0
      : Math.max(0, EXPANSION_OFFICIAL_FA_MAX_ATTEMPTS - attemptsUsed),
    isDeclined,
  };
}

/**
 * 창단 구단용 공식 KBO 외부 FA 풀 조회 (A/B/C등급 · 시장가치 및 보상금 포함)
 */
export function getExpansionOfficialFaPool(career: CareerSave): ExpansionOfficialFaQuote[] {
  return Object.values(career.players)
    .filter((p) => isOfficialKboFaPlayer(p))
    .map((p) => quoteExpansionOfficialFa(career, p))
    .sort((a, b) => b.player.ability - a.player.ability || b.expectedTotalBillion - a.expectedTotalBillion);
}

/**
 * 신생 구단 공식 KBO 외부 FA 협상 및 계약 체결 (KBO 규정 엄격 적용)
 * - 단일 시즌 외부 FA 영입 상한(MAX_EXTERNAL_FA_PER_CLUB = 2명) 엄수
 * - 현실적 계약 기간·시장가치 조건 충족 필수 (저가 오퍼·프랜차이즈 스타 설득 실패 시 거절)
 * - 신생구단 FA 보상금(A 300% / B 200% / C 150%) + 계약금 보유 자금 검증 및 원소속 구단 정산
 */
export function negotiateExpansionOfficialFa(
  career: CareerSave,
  playerId: string,
  offer: { years: number; totalBillion: number }
): {
  accepted: boolean;
  message: string;
  attemptsRemaining: number;
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
} {
  if (!career.expansion) throw new Error('창단 모드에서만 사용할 수 있습니다.');
  const orig = career.players[playerId];
  if (!orig || !isOfficialKboFaPlayer(orig)) {
    throw new Error('협상 가능한 공식 KBO 외부 FA 선수가 아닙니다.');
  }
  const clubActiveCount = Object.values(career.players).filter(
    (p) =>
      p.teamId === '신생' &&
      (p.rosterTier === '1군' || p.rosterTier === '2군') &&
      !isMilitaryServing(p.militaryStatus)
  ).length;
  if (clubActiveCount >= KBO_EQUAL_OFFICIAL_ROSTER_LIMIT) {
    throw new Error(`소속선수 보유 한도(${KBO_EQUAL_OFFICIAL_ROSTER_LIMIT}명)에 도달했습니다.`);
  }

  const faCycleSeason = getFaMarketCycleSeason(career);
  if (orig.signedAsFaSeason === faCycleSeason) {
    throw new Error('이미 이번 시즌 FA 계약을 체결한 선수입니다.');
  }
  const extCount = getTeamExternalFaSigningCount(career, '신생');
  if (extCount >= MAX_EXTERNAL_FA_PER_CLUB) {
    throw new Error(
      `KBO 규정상 단일 시즌 외부 FA 영입은 최대 ${MAX_EXTERNAL_FA_PER_CLUB}명까지 가능합니다. (현재 ${extCount}/${MAX_EXTERNAL_FA_PER_CLUB}명 영입 완료 · 방출/미계약 선수는 제한 없음)`
    );
  }

  const quote = quoteExpansionOfficialFa(career, orig);
  if (quote.isDeclined) {
    throw new Error(`${orig.name} 선수는 이미 협상이 결렬되어 재협상이 불가능합니다.`);
  }

  const years = Math.round(offer.years);
  if (!Number.isFinite(years) || years < 1 || years > quote.maxRealisticYears) {
    throw new Error(
      `계약 기간 규정 위반: 만 ${orig.age}세 ${orig.name} 선수의 현실적 FA 계약 기간은 1~${quote.maxRealisticYears}년입니다.`
    );
  }
  const totalBillion = Number(offer.totalBillion);
  if (!Number.isFinite(totalBillion) || totalBillion <= 0) {
    throw new Error('유효한 FA 계약 총액(억 원)을 입력해 주세요.');
  }

  const breakdown = calculateExactFaContractBreakdown(totalBillion, years, {
    age: orig.age,
    injuryHistoryCount: orig.injuryHistoryCount,
    season: faCycleSeason,
  });
  const signingBonus = breakdown.signingBonusBillion;
  const compCash = quote.expansionCashCompBillion;
  const upfrontRequired = Number((signingBonus + compCash).toFixed(2));

  const expFinBefore = career.expansion.finances;
  const availInitFund = Math.max(
    0,
    expFinBefore.initialRosterFundBillion - expFinBefore.initialRosterFundSpentBillion
  );
  const availOpCash = Math.max(0, career.finances.cashBalanceBillion ?? 0);
  const totalAvailableCash = Number((availInitFund + availOpCash).toFixed(2));
  if (upfrontRequired > totalAvailableCash + 0.01) {
    throw new Error(
      `자금 부족: 즉시 필요 자금(계약금 ${signingBonus.toFixed(1)}억 + ${quote.grade}등급 보상금 ${compCash.toFixed(1)}억 = ${upfrontRequired.toFixed(1)}억)이 가용 자금(${totalAvailableCash.toFixed(1)}억)을 초과합니다.`
    );
  }

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const p = next.players[playerId];
  const dateStr = next.currentDate ?? '2027-02-05';
  const nextAttempts = (next.expansion!.faNegotiationAttempts?.[playerId] ?? 0) + 1;

  // 현실적 선수 수락/거절 판정 (시장가치 + 신생구단 이적 프리미엄 + 희망 계약기간 반영)
  const minPreferredYears = quote.isHardToPoach
    ? Math.min(quote.expectedYears, Math.max(2, quote.expectedYears - 1))
    : Math.max(1, quote.expectedYears - 1);
  const yearPenalty = years < minPreferredYears ? 0.9 : 1.0;
  const offerRatio = (totalBillion * yearPenalty) / Math.max(1, quote.targetTotalBillion);

  const seedHash =
    (next.seed || 2027) +
    Array.from(playerId).reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7) +
    nextAttempts * 97;
  const rng = new SeededRng(Math.abs(seedHash) || 1);

  let accepted = false;
  if (offerRatio >= 1.06 && years >= minPreferredYears) {
    accepted = true;
  } else if (offerRatio >= 0.97) {
    const baseChance = quote.isHardToPoach ? 0.42 : 0.62;
    const bonusChance = (offerRatio - 0.97) * 5.2;
    accepted = rng.next() < Math.max(0.25, Math.min(0.92, baseChance + bonusChance));
  } else {
    accepted = false;
  }

  if (!accepted) {
    if (!next.expansion!.faNegotiationAttempts) next.expansion!.faNegotiationAttempts = {};
    next.expansion!.faNegotiationAttempts[playerId] = nextAttempts;
    if (nextAttempts >= EXPANSION_OFFICIAL_FA_MAX_ATTEMPTS) {
      if (!next.expansion!.faDeclinedPlayerIds) next.expansion!.faDeclinedPlayerIds = [];
      if (!next.expansion!.faDeclinedPlayerIds.includes(playerId)) {
        next.expansion!.faDeclinedPlayerIds.push(playerId);
      }
    }
    const attemptsRemaining = Math.max(0, EXPANSION_OFFICIAL_FA_MAX_ATTEMPTS - nextAttempts);
    const reason =
      years < minPreferredYears
        ? `${minPreferredYears}년 이상의 안정적 다년 계약을 원합니다`
        : quote.isHardToPoach
        ? `원소속팀(${KBO_TEAMS[quote.formerTeamId]?.shortName ?? quote.formerTeamId}) 잔류 의지가 강해 최소 ${quote.targetTotalBillion.toFixed(1)}억 이상 파격 조건이 필요합니다`
        : `시장가치(${quote.expectedTotalBillion.toFixed(1)}억) 대비 조건이 아쉽습니다 (최소 ${quote.targetTotalBillion.toFixed(1)}억 수준 희망)`;
    const message =
      attemptsRemaining > 0
        ? `[협상 거절] ${p.name} 선수가 ${years}년 ${totalBillion.toFixed(1)}억 제안을 거절했습니다 — ${reason}. (남은 협상 기회 ${attemptsRemaining}회)`
        : `[협상 결렬] ${p.name} 선수가 제안을 최종 거절하고 협상 테이블을 떠났습니다 — ${reason}.`;
    next.updatedAt = new Date().toISOString();
    return {
      accepted: false,
      message,
      attemptsRemaining,
      nextCareer: next,
      backupSnapshot,
    };
  }

  // 계약 체결 처리
  p.formerTeamId = quote.formerTeamId;
  p.teamId = '신생';
  p.rosterTier = '1군';
  p.gameDayActive = true;
  p.acquiredSeason = next.season;
  p.clubTenureSeasons = 1;
  p.signedAsFaSeason = faCycleSeason;
  p.contract = {
    status: '확정',
    currency: 'KRW',
    years,
    yearsRemaining: years,
    annualSalary: breakdown.annualSalaryBillion,
    signingBonus,
    totalValue: breakdown.totalBillion,
    startSeason: next.season,
    endSeason: next.season + years - 1,
    isFAEligible: false,
    faGrade: null,
    note: `2027 제11구단 공식 외부 FA 영입 (${quote.grade}등급 · ${years}년 ${breakdown.totalBillion.toFixed(1)}억 · 보상금 ${compCash.toFixed(1)}억)`,
  };
  ensurePlayerUniformNumberUniqueInPlace(next.players, p, []);
  appendPlayerTeamHistoryInPlace(p, '신생', next.season, `제11구단 공식 FA 입단 (${years}년 ${breakdown.totalBillion.toFixed(1)}억)`, {
    transferDate: dateStr,
    moveType: 'FA 이적',
  });

  // 초기 선수단 구성비 우선 집행 후 운영 현금 차감 (계약금 + FA 보상금 합산)
  const expFin = next.expansion!.finances;
  const curAvailInit = Math.max(0, expFin.initialRosterFundBillion - expFin.initialRosterFundSpentBillion);
  const coveredByInitFund = Math.min(curAvailInit, upfrontRequired);
  expFin.initialRosterFundSpentBillion = Number(
    (expFin.initialRosterFundSpentBillion + coveredByInitFund).toFixed(2)
  );
  const cashOverflow = Number((upfrontRequired - coveredByInitFund).toFixed(2));
  if (cashOverflow > 0 && next.finances.cashBalanceBillion !== null) {
    next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - cashOverflow).toFixed(2));
  }
  if (compCash > 0 && quote.formerTeamId !== '신생') {
    adjustAiClubFinancesInPlace(next, quote.formerTeamId, compCash);
  }

  // FA 경쟁 시장 및 외부 FA 영입 카운트 동기화 (2명 한도 정합성 보장)
  markFaNegotiationSignedInPlace(
    next,
    playerId,
    '신생',
    years,
    breakdown.totalBillion,
    false,
    dateStr,
    false
  );

  next.transactionLogs.unshift({
    id: `tx-exp-official-fa-${p.id}-${Date.now()}`,
    date: dateStr,
    type: '계약',
    teamId: '신생',
    summary: `[외부 FA 영입] ${p.name}(${p.position} · ${quote.grade}등급) ${years}년 ${breakdown.totalBillion.toFixed(1)}억 계약`,
    detail: `계약금 ${signingBonus.toFixed(1)}억 + ${quote.grade}등급 현금 보상 ${compCash.toFixed(1)}억(${KBO_TEAMS[quote.formerTeamId]?.shortName ?? quote.formerTeamId} 지급) · 외부 FA ${extCount + 1}/${MAX_EXTERNAL_FA_PER_CLUB}명`,
  });
  pushNews(next, {
    date: dateStr,
    category: '이적·계약',
    headline: `[제11구단 공식 FA 영입] ${next.expansion!.profile.name}, ${quote.grade}등급 ${p.name} ${years}년 ${breakdown.totalBillion.toFixed(1)}억 전격 영입!`,
    body: `${next.expansion!.profile.name}이(가) 전 ${KBO_TEAMS[quote.formerTeamId]?.name ?? quote.formerTeamId} 소속 ${quote.grade}등급 FA ${p.name}(${p.position} · OVR ${p.ability})과 ${years}년 총액 ${breakdown.totalBillion.toFixed(1)}억 원(계약금 ${signingBonus.toFixed(1)}억 · 연봉 ${breakdown.annualSalaryBillion.toFixed(2)}억)에 계약을 체결했습니다. 신생구단 창단 FA 규정에 따라 원소속 구단에 ${compCash.toFixed(1)}억 원의 보상금이 지급됩니다.`,
    teamId: '신생',
    isHighlight: true,
  });

  next.updatedAt = new Date().toISOString();
  return {
    accepted: true,
    message: `[계약 성사] ${p.name}(${quote.grade}등급) ${years}년 ${breakdown.totalBillion.toFixed(1)}억 영입 완료! (계약금 ${signingBonus.toFixed(1)}억 + 보상금 ${compCash.toFixed(1)}억 · 외부 FA ${extCount + 1}/${MAX_EXTERNAL_FA_PER_CLUB}명)`,
    attemptsRemaining: 0,
    nextCareer: next,
    backupSnapshot,
  };
}

/**
 * 창단 구단 방출·미계약 자유계약 선수 영입 (초기 선수단 구성비 100억 우선 사용 · 보유 자금 검증 필수)
 * - 공식 KBO 외부 FA(A/B/C등급)는 조건 협상 함수(negotiateExpansionOfficialFa)로만 영입 가능
 */
export function signExpansionFreeAgent(
  career: CareerSave,
  playerId: string,
  options?: { annualSalaryBillion?: number; years?: number; rosterTier?: '1군' | '2군' }
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  if (!career.expansion) throw new Error('창단 모드에서만 사용할 수 있습니다.');
  const orig = career.players[playerId];
  if (!orig) {
    throw new Error('영입 가능한 방출·미계약 선수가 아닙니다.');
  }
  if (isOfficialKboFaPlayer(orig)) {
    throw new Error(
      `공식 KBO 외부 FA 선수(${orig.name})는 무제한 즉시 영입이 불가합니다. 외부 FA 탭에서 시장가치 조건 제시 및 보상금 검증 협상을 진행해 주세요.`
    );
  }
  if (!isReleasedOrUncontractedDomestic(orig)) {
    throw new Error('영입 가능한 방출·미계약 국내 선수가 아닙니다.');
  }
  const clubActiveCount = Object.values(career.players).filter(
    (p) =>
      p.teamId === '신생' &&
      (p.rosterTier === '1군' || p.rosterTier === '2군') &&
      !isMilitaryServing(p.militaryStatus)
  ).length;
  if (clubActiveCount >= KBO_EQUAL_OFFICIAL_ROSTER_LIMIT) {
    throw new Error(`소속선수 보유 한도(${KBO_EQUAL_OFFICIAL_ROSTER_LIMIT}명)에 도달했습니다.`);
  }

  const minSal = getKboMinSalaryBillion(career.season);
  const salary = Number(
    Math.max(minSal, options?.annualSalaryBillion ?? Math.max(0.5, (orig.ability - 58) * 0.12)).toFixed(2)
  );
  const years = Math.max(1, Math.min(2, Math.round(options?.years ?? 1)));
  const bonus = Number((salary * 0.3).toFixed(2));
  const totalValue = Number((salary * years + bonus).toFixed(2));

  // 가용 자금(초기 선수단 구성비 잔액 + 운영 현금) 검증
  const expFinPre = career.expansion.finances;
  const availInitPre = Math.max(
    0,
    expFinPre.initialRosterFundBillion - expFinPre.initialRosterFundSpentBillion
  );
  const availCashPre = Math.max(0, career.finances.cashBalanceBillion ?? 0);
  if (bonus > availInitPre + availCashPre + 0.01) {
    throw new Error(
      `자금 부족: 계약금(${bonus.toFixed(2)}억)이 현재 가용 자금(${(availInitPre + availCashPre).toFixed(2)}억)을 초과합니다.`
    );
  }

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const p = next.players[playerId];

  p.teamId = '신생';
  p.rosterTier = options?.rosterTier ?? (p.ability >= 66 ? '1군' : '2군');
  p.gameDayActive = p.rosterTier === '1군';
  p.acquiredSeason = next.season;
  p.clubTenureSeasons = 1;
  p.contract = {
    status: '확정',
    currency: 'KRW',
    years,
    yearsRemaining: years,
    annualSalary: salary,
    signingBonus: bonus,
    totalValue,
    startSeason: next.season,
    endSeason: next.season + years - 1,
    isFAEligible: false,
    faGrade: null,
    note: `2027 제11구단 방출·미계약 자유계약 (${years}년 ${totalValue.toFixed(1)}억)`,
  };
  ensurePlayerUniformNumberUniqueInPlace(next.players, p, []);
  appendPlayerTeamHistoryInPlace(p, '신생', next.season, '제11구단 방출·미계약 자유계약 입단', {
    transferDate: next.currentDate ?? '2027-02-05',
    moveType: '방출 후 영입',
  });

  // 초기 선수단 구성비(100억)에서 계약금 우선 집행 -> 초과분만 운영 현금 차감 (이중 차감 원천 방지)
  const expFin = next.expansion!.finances;
  const availInitFund = Math.max(0, expFin.initialRosterFundBillion - expFin.initialRosterFundSpentBillion);
  const coveredByInitFund = Math.min(availInitFund, bonus);
  expFin.initialRosterFundSpentBillion = Number((expFin.initialRosterFundSpentBillion + coveredByInitFund).toFixed(2));
  const cashOverflow = Number((bonus - coveredByInitFund).toFixed(2));
  if (cashOverflow > 0 && next.finances.cashBalanceBillion !== null) {
    next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion - cashOverflow).toFixed(2));
  }

  next.transactionLogs.unshift({
    id: `tx-exp-fa-${p.id}-${Date.now()}`,
    date: next.currentDate ?? '2027-02-05',
    type: '계약',
    teamId: '신생',
    summary: `방출·미계약 영입: ${p.name}(${p.position} · OVR ${p.ability}) ${years}년 ${totalValue.toFixed(1)}억`,
    detail: coveredByInitFund > 0 ? `계약금 ${coveredByInitFund.toFixed(2)}억 초기 선수단 구성비 집행` : undefined,
  });

  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}

const VIRTUAL_SURNAMES = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황'];
const VIRTUAL_GIVEN_1 = ['민', '현', '준', '도', '서', '지', '승', '태', '우', '성', '재', '동', '하', '유'];
const VIRTUAL_GIVEN_2 = ['수', '호', '진', '우', '석', '영', '훈', '빈', '혁', '원', '찬', '기', '환', '준'];

/**
 * 부족 포지션 보충용 가상 미계약 국내 선수 생성 (실제 방출/미계약 풀 부족 시 사용자 요청에 한해 생성)
 */
export function createExpansionVirtualFreeAgent(
  career: CareerSave,
  position: Position,
  options?: { rosterTier?: '1군' | '2군' }
): { nextCareer: CareerSave; createdPlayer: Player; backupSnapshot: CareerSave } {
  if (!career.expansion) throw new Error('창단 모드에서만 사용할 수 있습니다.');
  const clubActiveCount = Object.values(career.players).filter(
    (p) =>
      p.teamId === '신생' &&
      (p.rosterTier === '1군' || p.rosterTier === '2군') &&
      !isMilitaryServing(p.militaryStatus)
  ).length;
  if (clubActiveCount >= KBO_EQUAL_OFFICIAL_ROSTER_LIMIT) {
    throw new Error(`소속선수 보유 한도(${KBO_EQUAL_OFFICIAL_ROSTER_LIMIT}명)에 도달했습니다.`);
  }

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const rng = new SeededRng((next.rngState || next.seed) + Object.keys(next.players).length * 37);
  const existingNames = new Set(Object.values(next.players).map((p) => p.name));
  let name = '김민민';
  for (let i = 0; i < 60; i++) {
    const s = VIRTUAL_SURNAMES[rng.int(0, VIRTUAL_SURNAMES.length - 1)];
    const g1 = VIRTUAL_GIVEN_1[rng.int(0, VIRTUAL_GIVEN_1.length - 1)];
    const g2 = VIRTUAL_GIVEN_2[rng.int(0, VIRTUAL_GIVEN_2.length - 1)];
    if (g1 === g2) continue;
    const cand = `${s}${g1}${g2}`;
    if (!existingNames.has(cand)) {
      name = cand;
      break;
    }
  }

  const isPitcher = position === 'SP' || position === 'RP' || position === 'CL';
  const age = rng.int(22, 29);
  const ability = rng.int(58, 66);
  const potential = Math.max(ability + 4, rng.int(67, 77));
  const minSal = getKboMinSalaryBillion(next.season);
  const salary = Number(Math.max(minSal, 0.45).toFixed(2));
  const pid = `virt-exp-${position}-${Date.now()}-${rng.int(100, 999)}`;
  const rosterTier = options?.rosterTier ?? '2군';

  const newPl: Player = {
    id: pid,
    permanentId: `KBO-EXP-FA-${pid}`,
    originType: 'virtual',
    name,
    teamId: '신생',
    category: '국내',
    role: isPitcher ? '투수' : '타자',
    position,
    pitchRole: isPitcher ? (position === 'SP' ? '선발' : position === 'CL' ? '마무리' : '중간') : undefined,
    age,
    birthYear: next.season - age,
    birthDate: `${next.season - age}-${String(rng.int(1, 12)).padStart(2, '0')}-${String(rng.int(1, 28)).padStart(2, '0')}`,
    nationality: '한국',
    heightCm: rng.int(175, 190),
    weightKg: rng.int(75, 96),
    throws: rng.next() < 0.28 ? 'L' : 'R',
    bats: rng.next() < 0.35 ? 'L' : 'R',
    ability,
    potential,
    abilityStatus: '확정',
    form: 0,
    fatigue: 0,
    lastPitchedRound: 0,
    consecutiveAppearances: 0,
    rosterTier,
    gameDayActive: rosterTier === '1군',
    militaryStatus: age >= 24 ? '군필' : '미필',
    contract: {
      status: '확정',
      currency: 'KRW',
      years: 1,
      yearsRemaining: 1,
      annualSalary: salary,
      signingBonus: 0,
      totalValue: salary,
      startSeason: next.season,
      endSeason: next.season,
      isFAEligible: false,
      faGrade: null,
      note: '2027 제11구단 독립리그·미계약 육성 영입',
    },
    injury: null,
    morale: '보통',
    dissatisfaction: 0,
    trainingFocus: null,
    serviceYears: Math.max(1, age - 21),
    clubTenureSeasons: 1,
    seasonRatingDelta: 0,
    lastEvaluatedAtTeamGames: 0,
    stats: isPitcher ? emptyPitcherStats(false) : emptyBatterStats(false),
    postseasonStats: isPitcher ? emptyPitcherStats(false) : emptyBatterStats(false),
  };

  if (!isPitcher) ensurePlayerPositionProficiencyInPlace(newPl);
  ensurePlayerOotpRatingsInPlace(newPl);
  syncLegacyRatingsFromOotpInPlace(newPl, true);
  next.players[newPl.id] = newPl;
  ensurePlayerUniformNumberUniqueInPlace(next.players, newPl, []);
  enforceOvrPotInvariantInPlace(next.players);

  next.rngState = rng.getState();
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, createdPlayer: newPl, backupSnapshot };
}

export interface ExpansionRosterReadinessReport {
  ready: boolean;
  totalOwned: number;
  firstTeamCount: number;
  futuresCount: number;
  counts: {
    catchers: number;
    infielders: number;
    outfielders: number;
    starters: number;
    relievers: number;
    benchBatters: number;
  };
  checks: { key: string; label: string; passed: boolean; detail: string }[];
  missingGuides: string[];
}

/**
 * 창단 구단 개막 전 선수단 구성 완비 여부 검증 (§10, §12)
 */
export function validateExpansionRosterReadiness(career: CareerSave): ExpansionRosterReadinessReport {
  const clubPlayers = Object.values(career.players).filter(
    (p) =>
      p.teamId === '신생' &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== 'FA' &&
      p.rosterTier !== '제외후보' &&
      !isMilitaryServing(p.militaryStatus)
  );
  const officialOwned = clubPlayers.filter((p) => p.rosterTier === '1군' || p.rosterTier === '2군');
  const firstTeam = clubPlayers.filter((p) => p.rosterTier === '1군');
  const futuresTeam = clubPlayers.filter((p) => p.rosterTier === '2군' || p.rosterTier === '육성');

  const catchers = clubPlayers.filter((p) => p.role === '타자' && p.position === 'C').length;
  const infielders = clubPlayers.filter((p) => p.role === '타자' && ['1B', '2B', '3B', 'SS'].includes(p.position)).length;
  const outfielders = clubPlayers.filter((p) => p.role === '타자' && ['LF', 'CF', 'RF'].includes(p.position)).length;
  const starters = clubPlayers.filter((p) => p.role === '투수' && (p.position === 'SP' || p.pitchRole === '선발')).length;
  const relievers = clubPlayers.filter((p) => p.role === '투수' && p.position !== 'SP' && p.pitchRole !== '선발').length;
  const allBatters = clubPlayers.filter((p) => p.role === '타자').length;
  const benchBatters = Math.max(0, allBatters - 9);

  const checks = [
    {
      key: 'catchers',
      label: '포수 확보 (최소 2명)',
      passed: catchers >= 2,
      detail: `현재 ${catchers}명`,
    },
    {
      key: 'infielders',
      label: '내야수 확보 (최소 5명)',
      passed: infielders >= 5,
      detail: `현재 ${infielders}명`,
    },
    {
      key: 'outfielders',
      label: '외야수 확보 (최소 4명)',
      passed: outfielders >= 4,
      detail: `현재 ${outfielders}명`,
    },
    {
      key: 'starters',
      label: '선발투수 확보 (최소 5명)',
      passed: starters >= 5,
      detail: `현재 ${starters}명`,
    },
    {
      key: 'relievers',
      label: '불펜투수 확보 (최소 6명)',
      passed: relievers >= 6,
      detail: `현재 ${relievers}명`,
    },
    {
      key: 'bench',
      label: '후보 야수 확보 (타자 최소 12명)',
      passed: allBatters >= 12,
      detail: `타자 총 ${allBatters}명 (주전 9 + 후보 ${benchBatters})`,
    },
    {
      key: 'futures',
      label: '2군 선수단 확보 (최소 5명)',
      passed: futuresTeam.length >= 5,
      detail: `2군/육성 ${futuresTeam.length}명`,
    },
    {
      key: 'official_cap',
      label: `소속선수 보유 한도 준수 (최대 ${KBO_EQUAL_OFFICIAL_ROSTER_LIMIT}명)`,
      passed: officialOwned.length <= KBO_EQUAL_OFFICIAL_ROSTER_LIMIT,
      detail: `현재 ${officialOwned.length}/${KBO_EQUAL_OFFICIAL_ROSTER_LIMIT}명`,
    },
    {
      key: 'first_cap',
      label: `1군 기본 등록 한도 준수 (기존 구단 동일 최대 ${KBO_EQUAL_FIRST_TEAM_REGISTERED_LIMIT}명 · 특례 없음)`,
      passed: firstTeam.length <= KBO_EQUAL_FIRST_TEAM_REGISTERED_LIMIT && firstTeam.length >= 18,
      detail: `현재 1군 ${firstTeam.length}/${KBO_EQUAL_FIRST_TEAM_REGISTERED_LIMIT}명`,
    },
  ];

  const missingGuides = checks.filter((c) => !c.passed).map((c) => `${c.label} (${c.detail})`);

  return {
    ready: checks.every((c) => c.passed),
    totalOwned: officialOwned.length,
    firstTeamCount: firstTeam.length,
    futuresCount: futuresTeam.length,
    counts: { catchers, infielders, outfielders, starters, relievers, benchBatters },
    checks,
    missingGuides,
  };
}

/**
 * 창단 준비 단계 이동 (이전/다음 이동 시 기확정 거래 중복 처리 방지)
 */
export function setExpansionSetupStep(
  career: CareerSave,
  nextStep: ExpansionWizardStepId,
  markCompleted?: ExpansionWizardStepId
): CareerSave {
  if (!career.expansion) return career;
  const next = cloneCareerState(career);
  if (markCompleted && !next.expansion!.completedSteps.includes(markCompleted)) {
    next.expansion!.completedSteps.push(markCompleted);
  }
  next.expansion!.currentStep = nextStep;
  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * 창단 1군(최대 30명)/2군 자동 편성 및 라인업·로테이션 최적화 도우미 (사용자 클릭 시에만 실행)
 */
export function autoOrganizeExpansionRosterAndLineup(career: CareerSave): CareerSave {
  if (!career.expansion) return career;
  const next = cloneCareerState(career);
  const clubPlayers = Object.values(next.players)
    .filter(
      (p) =>
        p.teamId === '신생' &&
        (p.rosterTier === '1군' || p.rosterTier === '2군') &&
        !isMilitaryServing(p.militaryStatus)
    )
    .sort((a, b) => b.ability - a.ability || b.potential - a.potential);

  const pitchers = clubPlayers.filter((p) => p.role === '투수');
  const batters = clubPlayers.filter((p) => p.role === '타자');

  // 1군 등록 30명 균형 배치 (투수 15 + 타자 15, 포수 최소 2명 포함) · 당일 출장 28명은 아래에서 확정
  // 선수단이 적으면 개막 필수 조건인 2군 5명을 먼저 남기고 1군을 28~29명으로 편성
  const firstTarget = Math.min(
    KBO_EQUAL_FIRST_TEAM_REGISTERED_LIMIT,
    Math.max(KBO_EQUAL_FIRST_TEAM_ACTIVE_LIMIT, clubPlayers.length - 5)
  );
  const firstIds = new Set<string>();
  const catchers = batters.filter((b) => b.position === 'C');
  for (const c of catchers.slice(0, 2)) firstIds.add(c.id);
  for (const b of batters) {
    if (firstIds.size >= Math.floor(firstTarget / 2)) break;
    firstIds.add(b.id);
  }
  const sps = pitchers.filter((p) => p.position === 'SP' || p.pitchRole === '선발');
  for (const sp of sps.slice(0, 5)) firstIds.add(sp.id);
  for (const pt of pitchers) {
    if (firstIds.size >= firstTarget) break;
    firstIds.add(pt.id);
  }

  for (const p of clubPlayers) {
    const is1 = firstIds.has(p.id);
    p.rosterTier = is1 ? '1군' : '2군';
    p.gameDayActive = is1;
  }

  const ts = next.teams['신생'];
  const firstPitchers = clubPlayers.filter((p) => p.role === '투수' && p.rosterTier === '1군');
  const rot = [
    ...firstPitchers.filter((p) => p.position === 'SP' || p.pitchRole === '선발'),
    ...firstPitchers.filter((p) => p.position !== 'SP' && p.pitchRole !== '선발'),
  ].slice(0, 5);
  ts.rotationOrder = rot.map((p) => p.id);
  ts.bullpenOrder = firstPitchers.filter((p) => !ts.rotationOrder.includes(p.id)).map((p) => p.id);

  const firstBatters = clubPlayers
    .filter((p) => p.role === '타자' && p.rosterTier === '1군')
    .sort((a, b) => b.ability - a.ability || b.potential - a.potential);
  const top9 = firstBatters.slice(0, 9);
  ts.lineupOrder = top9.map((p) => p.id);
  ts.lineupPositions = solveUniqueLineupPositions(top9, {});
  const starterSet = new Set(ts.lineupOrder);
  ts.benchOrder = clubPlayers
    .filter((p) => p.role === '타자' && p.rosterTier === '1군' && !starterSet.has(p.id))
    .map((p) => p.id);
  reconcileTeamLineupPositionsInPlace(next, '신생');
  assignTeamBullpenRolesInPlace(next, '신생', { forceReassign: true });
  normalizeGameDayActiveInPlace(next, '신생', { fill: true });
  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * 21단계: 2027 창단 스프링캠프 실행 (유망주 소폭 성장 및 컨디션 정비)
 */
export function runExpansionSpringCamp(career: CareerSave): CareerSave {
  if (!career.expansion) return career;
  const next = cloneCareerState(career);
  if (!next.expansion!.completedSteps.includes('SPRING_CAMP')) {
    const rng = new SeededRng((next.rngState || next.seed) + 202702);
    for (const p of Object.values(next.players)) {
      if (p.teamId !== '신생') continue;
      p.fatigue = 0;
      p.form = Math.min(3, Math.max(0, p.form + 1));
      if (p.age <= 24 && p.ability < p.potential && rng.next() < 0.35) {
        p.ability = Math.min(p.potential, p.ability + 1);
      }
    }
    next.expansion!.completedSteps.push('SPRING_CAMP');
    next.currentDate = '2027-03-05';
    next.rngState = rng.getState();
    pushNews(next, {
      date: '2027-03-05',
      category: '구단사건',
      eventType: 'SPRING_CAMP',
      headline: `[2027 스프링캠프 종료] ${next.expansion!.profile.name}, 창단 첫 캠프 완주`,
      body: `체력 정비와 팀 전술 호흡 맞추기를 마치고 시범경기 체제에 돌입합니다.`,
      teamId: '신생',
      articleTeamId: '신생',
      isHighlight: false,
    });
  }
  next.expansion!.currentStep = 'EXHIBITION';
  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * 22단계: 2027 창단 시범경기 10경기 시뮬레이션 (정규시즌 성적과 완전 분리)
 */
export function runExpansionExhibitionSeries(career: CareerSave): CareerSave {
  if (!career.expansion) return career;
  const next = cloneCareerState(career);
  if (!next.expansion!.exhibitionSummary) {
    const rng = new SeededRng((next.rngState || next.seed) + 202703);
    const my1st = Object.values(next.players).filter((p) => p.teamId === '신생' && p.rosterTier === '1군');
    const avgOvr =
      my1st.length > 0 ? my1st.reduce((s, p) => s + p.ability, 0) / my1st.length : 68;
    const winProb = Math.max(0.28, Math.min(0.68, 0.44 + (avgOvr - 68) * 0.02));
    let wins = 0;
    let losses = 0;
    let draws = 0;
    for (let g = 0; g < 10; g++) {
      const r = rng.next();
      if (r < 0.07) draws += 1;
      else if (r < 0.07 + winProb * 0.93) wins += 1;
      else losses += 1;
    }
    const mvp = [...my1st].sort((a, b) => b.ability - a.ability)[0];
    next.expansion!.exhibitionSummary = {
      wins,
      losses,
      draws,
      mvpName: mvp?.name ?? '팀 MVP',
      completedAt: new Date().toISOString(),
    };
    if (!next.expansion!.completedSteps.includes('EXHIBITION')) {
      next.expansion!.completedSteps.push('EXHIBITION');
    }
    next.currentDate = '2027-03-22';
    next.rngState = rng.getState();
    pushNews(next, {
      date: '2027-03-22',
      category: '경기·시리즈',
      headline: `[2027 시범경기 마감] ${next.expansion!.profile.name} ${wins}승 ${losses}패${draws > 0 ? ` ${draws}무` : ''} · MVP ${mvp?.name ?? '-'}`,
      body: `창단 첫 시범경기 10경기를 마치고 대망의 2027 KBO 정규시즌 개막전을 앞두고 있습니다.`,
      teamId: '신생',
      isHighlight: true,
    });
  }
  next.expansion!.currentStep = 'OPENING_DAY';
  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * 23단계: 2027 KBO 정규시즌 즉시 개막 승인 (1군 엔트리 30명 · 보유 68명 · 정상 라인업 최종 검증)
 */
export function launchExpansion2027RegularSeason(career: CareerSave): {
  nextCareer: CareerSave;
  backupSnapshot: CareerSave;
} {
  if (!career.expansion) throw new Error('창단 모드 세이브가 아닙니다.');
  const readiness = validateExpansionRosterReadiness(career);
  if (!readiness.ready) {
    throw new Error(`개막 준비 미충족 항목이 있습니다: ${readiness.missingGuides.join(' / ')}`);
  }

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const ts = next.teams['신생'];
  if (!ts.lineupOrder || ts.lineupOrder.length < 9 || !ts.rotationOrder || ts.rotationOrder.length < 5) {
    const organized = autoOrganizeExpansionRosterAndLineup(next);
    next.teams['신생'] = organized.teams['신생'];
    for (const [id, pl] of Object.entries(organized.players)) {
      if (pl.teamId === '신생') next.players[id] = pl;
    }
  }
  reconcileTeamLineupPositionsInPlace(next, '신생');
  assignTeamBullpenRolesInPlace(next, '신생', { forceReassign: false });

  // 개막 전 미계약 잔여 공식 KBO FA를 기존 10개 구단(원소속 잔류 · AI 영입)으로 일괄 정리하여 스타 선수 무소속 방치 방지
  resolveRemainingAiFaCompetitionInPlace(next, '2027-03-20');
  const minSal2027 = getKboMinSalaryBillion(next.season);
  for (const p of Object.values(next.players)) {
    if (p.category !== '국내' || p.rosterTier !== 'FA' || p.releasedAfter2026) continue;
    if (isMilitaryServing(p.militaryStatus)) continue;
    const origTeam = p.formerTeamId && p.formerTeamId !== '신생' ? p.formerTeamId : p.teamId;
    if (!origTeam || origTeam === '신생') continue;
    const fallbackSalary = Number(
      Math.max(minSal2027, p.contract.annualSalary || p.previousAnnualSalary || 1.2).toFixed(2)
    );
    p.teamId = origTeam;
    p.rosterTier = p.ability >= 68 ? '1군' : '2군';
    p.gameDayActive = p.rosterTier === '1군';
    p.signedAsFaSeason = next.season;
    p.contract = {
      ...p.contract,
      status: '확정',
      currency: 'KRW',
      years: 1,
      yearsRemaining: 1,
      annualSalary: fallbackSalary,
      signingBonus: 0,
      totalValue: fallbackSalary,
      startSeason: next.season,
      endSeason: next.season,
      isFAEligible: false,
      faGrade: null,
      note: `${next.season}시즌 개막 전 원소속 구단 잔류 계약`,
    };
  }
  for (const aiTid of STANDARD_TEAM_IDS) {
    reconcileTeamLineupPositionsInPlace(next, aiTid);
    assignTeamBullpenRolesInPlace(next, aiTid, { forceReassign: false });
  }

  // 레거시 세이브 호환: 패치 전 2027 창단 초기 드래프트(18픽)를 이미 완료한 세이브가 정규시즌 돌입 시 차기 2028 드래프트(2년차 특례 123픽 · 신생 13장, 2027-09-15 개막)로 자동 전환 (18픽 중복 지급 차단)
  if (next.draftState?.completed && next.draftState.season === 2027) {
    next.expansion!.initialDraftCompleted = true;
    if (!next.draftCompletedSeasons) next.draftCompletedSeasons = [];
    if (!next.draftCompletedSeasons.includes(2027)) next.draftCompletedSeasons.push(2027);
    const order2028: TeamId[] = ['신생', ...INITIAL_VIRTUAL_DRAFT_ORDER_2028];
    next.draftClassYear = 2028;
    next.draftState = createFreshDraftState(2028, next.seed + 2028, order2028, {
      isExpansion11: true,
      expansionPrivilegeOverride: 'SECOND_YEAR',
    });
    next.draftState.candidates = integrateAmateurAndOverseasIntoDraftCandidates(
      next,
      next.draftState.candidates,
      2028
    );
    injectUndraftedUlsanPlayersIntoDraft(next, next.draftState);
    ensureDraftPickProvenanceInPlace(next);
  }
  if (!next.expansion!.completedSteps.includes('OPENING_DAY')) {
    next.expansion!.completedSteps.push('OPENING_DAY');
  }
  next.phase = 'REGULAR_SEASON';
  next.currentDate = '2027-03-27';
  next.gamesPlayed = 0;
  next.currentSeriesIndex = 0;
  next.totalRegularGames = 140;

  pushNews(next, {
    date: '2027-03-27',
    category: '경기·시리즈',
    eventType: 'OPENING_DAY',
    importance: 'major',
    headline: `[2027 KBO 개막] 제11구단 ${next.expansion!.profile.name}, 역사적인 첫 1군 정규시즌 출격!`,
    body: `11구단 140경기(총 770경기) 체제의 2027 KBO 정규시즌이 개막했습니다. ${next.expansion!.profile.name}은 기존 10구단과 동일한 1군 엔트리(30명 등록·28명 출장) 규정으로 당당히 첫 시즌에 도전합니다.`,
    teamId: '신생',
    articleTeamId: '신생',
    recordHighlight: '2027 1군 개막전',
    isHighlight: true,
  });

  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot };
}
