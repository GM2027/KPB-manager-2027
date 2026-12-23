import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import {
  CareerSave,
  GmCareerProfile,
  GmCareerStintRecord,
  GmJobOffer,
  GmOwnerPersonality,
  GmPendingContractOffer,
  GmSeasonArchiveEntry,
  TeamId,
} from '../types/kbo';
import { getCareerCurrentIsoDate } from './ageEngine';
import { cloneCareerState } from './cloneCareerState';
import { getTeamOwnerBudgetCapBillion } from './deepFranchise';
import { computeStandings } from './stats';

const TEAM_OWNER_PERSONALITIES: Record<TeamId, GmOwnerPersonality> = {
  LG: '우승 지향',
  한화: '우승 지향',
  SSG: '우승 지향',
  삼성: '균형형',
  KIA: '우승 지향',
  두산: '균형형',
  KT: '균형형',
  롯데: '우승 지향',
  NC: '재정 중시',
  키움: '육성 지향',
  신생: '육성 지향',
};

export function getClubOwnerPersonality(teamId: TeamId): GmOwnerPersonality {
  return TEAM_OWNER_PERSONALITIES[teamId] ?? '균형형';
}

export function computeClubAveragePowerOvr(career: CareerSave, teamId: TeamId): number {
  const active = Object.values(career.players)
    .filter((p) => p.teamId === teamId && p.rosterTier === '1군')
    .sort((a, b) => b.ability - a.ability)
    .slice(0, 26);
  if (active.length === 0) return 68;
  const avg = active.reduce((sum, p) => sum + p.ability, 0) / active.length;
  return Number(avg.toFixed(1));
}

export function computeGmHallOfFameScore(profile: GmCareerProfile): number {
  const totalGames = profile.careerWins + profile.careerLosses;
  const winPct = totalGames > 0 ? profile.careerWins / totalGames : 0.5;
  const champPts = profile.championships * 26;
  const psPts = profile.postseasonAppearances * 6;
  const tenurePts = Math.min(20, profile.totalSeasonsManaged * 2.5);
  const winPts = Math.max(0, Math.min(22, Math.round((winPct - 0.44) * 110)));
  const repPts = Math.round(profile.reputation * 0.16);
  return Math.max(0, Math.min(100, Math.round(champPts + psPts + tenurePts + winPts + repPts)));
}

export function evaluateGmHallOfFameTitle(profile: GmCareerProfile): {
  inducted: boolean;
  score: number;
  title: string;
} {
  const score = computeGmHallOfFameScore(profile);
  const totalGames = profile.careerWins + profile.careerLosses;
  const winPct = totalGames > 0 ? profile.careerWins / totalGames : 0;
  const inducted =
    Boolean(profile.hallOfFameInducted) ||
    profile.championships >= 3 ||
    (profile.totalSeasonsManaged >= 7 && profile.championships >= 1 && winPct >= 0.53) ||
    score >= 82;

  let title = '현역 프런트 단장';
  if (profile.championships >= 4) title = '왕조 건설의 전설적 명단장';
  else if (profile.championships >= 2) title = '챔피언십 제조기 명예의 전당 단장';
  else if (inducted) title = 'KPB 프런트 명예의 전당 헌액 단장';
  else if (profile.reputation >= 80) title = '리그 최정상급 엘리트 단장';
  else if (profile.reputation >= 65) title = '검증된 리그 상위권 단장';
  else if (profile.employmentStatus === '무직') title = '차기 구단 물색 중인 FA 단장';
  return { inducted, score, title };
}

/**
 * 기존 세이브 및 신규 세이브 모두 안전하게 단장 커리어 상태를 초기화·보정합니다.
 */
export function ensureGmCareerState(career: CareerSave): GmCareerProfile {
  if (!career.gmCareer) {
    const startSeason = career.season;
    const contractYears = 3;
    const clubName = KBO_TEAMS[career.playerTeamId]?.name ?? career.playerTeamId;
    career.gmCareer = {
      contractYears,
      contractStartSeason: startSeason,
      contractEndSeason: startSeason + contractYears - 1,
      yearsInCurrentClub: 1,
      totalSeasonsManaged: 0,
      careerWins: 0,
      careerLosses: 0,
      careerDraws: 0,
      postseasonAppearances: 0,
      championships: 0,
      reputation: 58,
      mediaEvaluation: 60,
      employmentStatus: career.ownerEval?.isFired ? '무직' : '재임중',
      unemployedSinceSeason: career.ownerEval?.isFired ? career.season : undefined,
      stints: [
        {
          teamId: career.playerTeamId,
          teamName: clubName,
          startSeason,
          seasons: 0,
          wins: 0,
          losses: 0,
          draws: 0,
          postseasonAppearances: 0,
          championships: 0,
          finalStatus: career.ownerEval?.isFired ? '경질' : '재임중',
        },
      ],
      seasonArchive: [],
      pendingExtensionOffer: null,
      interviewCount: 0,
    };
  }
  const gc = career.gmCareer;
  gc.contractYears = Math.max(2, Math.min(5, gc.contractYears || 3));
  gc.reputation = Math.max(5, Math.min(100, Math.round(gc.reputation ?? 58)));
  gc.mediaEvaluation = Math.max(5, Math.min(100, Math.round(gc.mediaEvaluation ?? 60)));
  if (!Array.isArray(gc.stints) || gc.stints.length === 0) {
    gc.stints = [
      {
        teamId: career.playerTeamId,
        teamName: KBO_TEAMS[career.playerTeamId]?.name ?? career.playerTeamId,
        startSeason: gc.contractStartSeason || career.season,
        seasons: gc.yearsInCurrentClub,
        wins: gc.careerWins,
        losses: gc.careerLosses,
        draws: gc.careerDraws,
        postseasonAppearances: gc.postseasonAppearances,
        championships: gc.championships,
        finalStatus: gc.employmentStatus === '무직' ? '경질' : '재임중',
      },
    ];
  }
  if (!Array.isArray(gc.seasonArchive)) gc.seasonArchive = [];
  const hof = evaluateGmHallOfFameTitle(gc);
  gc.hallOfFameScore = hof.score;
  if (hof.inducted && !gc.hallOfFameInducted) {
    gc.hallOfFameInducted = true;
    gc.hallOfFameSeason = career.season;
  }
  gc.hallOfFameTitle = hof.title;
  return gc;
}

/**
 * 구단주 6번째 평가 축: 선수 영입(FA · 외국인 · 아시아쿼터) 및 트레이드 성과 평가 (0..10)
 */
export function computeAcquisitionAndTradeScore(
  career: CareerSave,
  teamId: TeamId
): { score: number; highlight?: string; concern?: string } {
  const recentAcq = Object.values(career.players).filter(
    (p) =>
      p.teamId === teamId &&
      (p.rosterTier === '1군' || p.rosterTier === '2군') &&
      (p.acquiredSeason === career.season || p.signedAsFaSeason === career.season)
  );

  if (recentAcq.length === 0) {
    return { score: 6 };
  }

  let valueSum = 0;
  let standoutCount = 0;
  let bustCount = 0;
  for (const p of recentAcq) {
    const ab = p.ability;
    if (ab >= 78) {
      valueSum += 2.2;
      standoutCount += 1;
    } else if (ab >= 73) {
      valueSum += 1.2;
    } else if (ab >= 68) {
      valueSum += 0.4;
    } else {
      valueSum -= 1.0;
      bustCount += 1;
    }
  }

  const avgVal = valueSum / recentAcq.length;
  const raw = Math.round(5.5 + avgVal * 2.1 + Math.min(2, standoutCount * 0.7) - Math.min(2.5, bustCount * 0.9));
  const score = Math.max(1, Math.min(10, raw));

  const highlight =
    score >= 8
      ? `선수 영입·트레이드 성과 우수 (신규 합류 핵심 전력 ${standoutCount}명 활약)`
      : undefined;
  const concern =
    score <= 3
      ? `신규 영입·트레이드 전력 기여도 미흡 (${bustCount}명 기대치 하회)`
      : undefined;

  return { score, highlight, concern };
}

/**
 * 타 구단 단장 영입 제안 생성 (계약 기간 2~5년 · 운영 예산 · 구단 목표 · 현재 전력 · 구단주 성향 포함)
 */
export function buildEnhancedGmJobOffers(
  career: CareerSave,
  reason: '경질후제안' | '무직제안' | '타구단스카우트'
): GmJobOffer[] {
  const gc = ensureGmCareerState(career);
  const standings = computeStandings(career.gamesLedger, getActiveTeamIds(career));
  const activeTeams = getActiveTeamIds(career).filter((t) => t !== career.playerTeamId);

  const resolveTeamRank = (tid: TeamId): number => {
    const row = standings.find((s) => s.teamId === tid);
    if (row && row.games > 0) return row.rank;
    return KBO_TEAMS[tid]?.prevRank2025 ?? 5;
  };

  const sorted = [...activeTeams].sort((a, b) => {
    const ra = resolveTeamRank(a);
    const rb = resolveTeamRank(b);
    // 평판이 높은 단장은 상위·중위권 강팀 오퍼도 수신, 경질/초기 상태는 리빌딩 하위권 구단 오퍼 우선
    if (reason === '타구단스카우트' && gc.reputation >= 74) {
      return ra - rb;
    }
    return rb - ra;
  });

  const count = reason === '타구단스카우트' ? 2 : 3;
  return sorted.slice(0, count).map((tid, idx) => {
    const rank = resolveTeamRank(tid);
    const powerOvr = computeClubAveragePowerOvr(career, tid);
    const ownerPersonality = getClubOwnerPersonality(tid);
    const budgetBillion = getTeamOwnerBudgetCapBillion(tid);
    const contractYears = Math.max(
      2,
      Math.min(
        5,
        gc.reputation >= 80 ? 4 + (idx === 0 ? 1 : 0) : gc.reputation >= 65 ? 3 + (idx === 0 ? 1 : 0) : 2 + (idx % 2)
      )
    );
    const targetRankLabel =
      rank <= 3
        ? '한국시리즈 우승 도전 (3강 이상)'
        : rank <= 6
        ? '포스트시즌(5강) 진출'
        : ownerPersonality === '육성 지향'
        ? '리빌딩 기반 구축 및 6위권 도약'
        : '중위권 도약(6위 이상)';

    const clubName = KBO_TEAMS[tid]?.name ?? tid;
    const pitchMessage =
      reason === '타구단스카우트'
        ? `${clubName} 구단주(${ownerPersonality})가 귀하의 높은 단장 평판(${gc.reputation})을 높이 평가해 ${contractYears}년 파격 조건으로 단장 영입을 제안했습니다.`
        : reason === '무직제안'
        ? `${clubName} 구단주(${ownerPersonality})가 새 프런트 사령탑으로 ${contractYears}년 계약을 공식 제안했습니다. (예산 ${budgetBillion}억 · 현재 1군 평균 OVR ${powerOvr})`
        : `${clubName} 구단주(${ownerPersonality})가 팀 체질 개선을 위해 ${contractYears}년 신임 단장직을 공식 제안했습니다.`;

    return {
      id: `gm-offer-${career.season}-${tid}-${reason}`,
      teamId: tid,
      contractYears,
      budgetBillion,
      targetRankLabel,
      pitchMessage,
      ownerPersonality,
      currentPowerOvr: powerOvr,
      prevSeasonRank: rank,
      offerReason: reason,
    };
  });
}

/**
 * 시즌 종료 구단주 평가 직후 단장 커리어 기록 갱신 · 재계약/연장 제안 · 타 구단 스카우트 오퍼 생성
 * (계약 연장과 이직은 절대 자동 확정하지 않고 반드시 사용자 승인 대기 상태로 등록)
 */
export function recordGmSeasonEvaluationInPlace(
  next: CareerSave,
  params: {
    grade: 'S' | 'A' | 'B' | 'C' | 'F';
    verdict: string;
    totalScore: number;
    acquisitionScore: number;
    isFired: boolean;
  }
): void {
  const gc = ensureGmCareerState(next);
  // 동일 시즌 중복 기록 방지
  if (gc.seasonArchive.some((a) => a.season === next.season)) return;

  const teamId = next.playerTeamId;
  const standings = computeStandings(next.gamesLedger, getActiveTeamIds(next));
  const row = standings.find((r) => r.teamId === teamId);
  const wins = row?.wins ?? 0;
  const losses = row?.losses ?? 0;
  const draws = row?.draws ?? 0;
  const rank = row?.rank ?? 5;
  const madePs = rank <= 5;
  const champion = next.postseason?.champion === teamId;

  gc.totalSeasonsManaged += 1;
  gc.careerWins += wins;
  gc.careerLosses += losses;
  gc.careerDraws += draws;
  if (madePs) gc.postseasonAppearances += 1;
  if (champion) gc.championships += 1;

  const activeStint = gc.stints[gc.stints.length - 1];
  if (activeStint && activeStint.teamId === teamId && activeStint.finalStatus === '재임중') {
    activeStint.seasons += 1;
    activeStint.wins += wins;
    activeStint.losses += losses;
    activeStint.draws += draws;
    if (madePs) activeStint.postseasonAppearances += 1;
    if (champion) activeStint.championships += 1;
    gc.yearsInCurrentClub = activeStint.seasons;
  } else {
    const stint: GmCareerStintRecord = {
      teamId,
      teamName: KBO_TEAMS[teamId]?.name ?? teamId,
      startSeason: next.season,
      seasons: 1,
      wins,
      losses,
      draws,
      postseasonAppearances: madePs ? 1 : 0,
      championships: champion ? 1 : 0,
      finalStatus: '재임중',
    };
    gc.stints.push(stint);
    gc.yearsInCurrentClub = 1;
  }

  const archiveEntry: GmSeasonArchiveEntry = {
    season: next.season,
    teamId,
    rank,
    wins,
    losses,
    draws,
    ownerGrade: params.grade,
    totalScore: params.totalScore,
    acquisitionScore: params.acquisitionScore,
    verdict: params.verdict,
    champion,
  };
  gc.seasonArchive.unshift(archiveEntry);

  const repDelta =
    champion
      ? 14
      : params.grade === 'S'
      ? 10
      : params.grade === 'A'
      ? 6
      : params.grade === 'B'
      ? 2
      : params.grade === 'C'
      ? -5
      : -14;
  gc.reputation = Math.max(5, Math.min(100, gc.reputation + repDelta));

  // 명예의 전당 판정 갱신
  const hof = evaluateGmHallOfFameTitle(gc);
  gc.hallOfFameScore = hof.score;
  gc.hallOfFameTitle = hof.title;
  if (hof.inducted && !gc.hallOfFameInducted) {
    gc.hallOfFameInducted = true;
    gc.hallOfFameSeason = next.season;
  }

  // 경질 / 계약 연장 / 타 구단 스카우트 오퍼 생성 (모두 사용자 승인 필수!)
  const remainingYearsAfterSeason = gc.contractEndSeason - next.season;
  if (params.isFired) {
    if (gc.stints[gc.stints.length - 1]) {
      gc.stints[gc.stints.length - 1].finalStatus = '경질';
      gc.stints[gc.stints.length - 1].endSeason = next.season;
    }
    gc.employmentStatus = '무직';
    gc.unemployedSinceSeason = next.season;
    gc.pendingExtensionOffer = null;
    next.gmJobOffers = buildEnhancedGmJobOffers(next, '경질후제안');
    return;
  }

  // 계약 만료 임박(잔여 0~1년) 또는 S/A 고성과 시 구단주 재계약/연장 제안 생성 (사용자 승인 대기)
  if (remainingYearsAfterSeason <= 0 || ((params.grade === 'S' || params.grade === 'A') && remainingYearsAfterSeason <= 1)) {
    const offerType: '연장' | '재계약' = remainingYearsAfterSeason <= 0 ? '재계약' : '연장';
    const offerYears =
      champion || params.grade === 'S' ? 5 : params.grade === 'A' ? 4 : params.grade === 'B' ? 3 : 2;
    const clubName = KBO_TEAMS[teamId]?.name ?? teamId;
    const budget = getTeamOwnerBudgetCapBillion(teamId);
    const pendingOffer: GmPendingContractOffer = {
      id: `gm-ext-${next.season}-${teamId}`,
      season: next.season,
      teamId,
      offerType,
      contractYears: offerYears,
      budgetBillion: budget,
      targetRankLabel: next.ownerEval?.targetRankLabel ?? '포스트시즌(5강) 진출',
      message: `${clubName} 구단주가 ${params.grade}등급 시즌 성과를 바탕으로 ${offerYears}년 단장 ${offerType}을 공식 제안했습니다. 단장의 최종 승인 후 확정됩니다.`,
      responded: false,
    };
    gc.pendingExtensionOffer = pendingOffer;
  }

  // 고평판(68+) 또는 계약 만료 시 타 구단 스카우트 영입 제안도 함께 제공 (사용자 선택권 보장)
  if (gc.reputation >= 68 || remainingYearsAfterSeason <= 0) {
    next.gmJobOffers = buildEnhancedGmJobOffers(next, '타구단스카우트');
  }
}

/**
 * 사용자 최종 승인: 현 소속 구단 단장 재계약 / 연장 제안 수락 또는 거절
 */
export function respondToGmExtensionOffer(
  career: CareerSave,
  accept: boolean
): { nextCareer: CareerSave; backupSnapshot: CareerSave; message: string } {
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const gc = ensureGmCareerState(next);
  const offer = gc.pendingExtensionOffer;
  if (!offer || offer.responded) {
    throw new Error('대기 중인 단장 재계약·연장 제안이 없습니다.');
  }

  const clubName = KBO_TEAMS[offer.teamId]?.name ?? offer.teamId;
  const dateStr = getCareerCurrentIsoDate(next);

  if (accept) {
    const newStart = next.season + (next.phase === 'OFFSEASON' && next.offseasonRolledOverSeason === next.season ? 0 : 1);
    gc.contractYears = Math.max(2, Math.min(5, offer.contractYears));
    gc.contractStartSeason = newStart;
    gc.contractEndSeason = newStart + gc.contractYears - 1;
    gc.employmentStatus = '재임중';
    gc.pendingExtensionOffer = null;
    if (next.ownerEval) {
      next.ownerEval.ownerTrust = Math.min(100, next.ownerEval.ownerTrust + 8);
      next.ownerEval.isFired = false;
    }
    const msg = `${clubName}과(와) ${gc.contractYears}년 단장 ${offer.offerType}(${gc.contractStartSeason}~${gc.contractEndSeason})을 최종 승인·체결했습니다.`;
    next.transactionLogs.unshift({
      id: `tx-gm-ext-${Date.now()}`,
      date: dateStr,
      type: '계약',
      teamId: offer.teamId,
      summary: msg,
    });
    next.updatedAt = new Date().toISOString();
    return { nextCareer: next, backupSnapshot, message: msg };
  }

  // 거절 시: 계약 만료 시점이라면 무직(FA 단장) 상태로 전환해 타 구단 제안 탐색 가능
  gc.pendingExtensionOffer = null;
  const remaining = gc.contractEndSeason - next.season;
  if (remaining <= 0) {
    const curStint = gc.stints[gc.stints.length - 1];
    if (curStint && curStint.finalStatus === '재임중') {
      curStint.finalStatus = '계약만료';
      curStint.endSeason = next.season;
    }
    gc.employmentStatus = '무직';
    gc.unemployedSinceSeason = next.season;
    next.gmJobOffers = buildEnhancedGmJobOffers(next, '무직제안');
    const msg = `${clubName}의 ${offer.offerType} 제안을 정중히 거절하고 자유계약(무직) 단장 시장에 나섰습니다. 타 구단 제안을 검토할 수 있습니다.`;
    next.updatedAt = new Date().toISOString();
    return { nextCareer: next, backupSnapshot, message: msg };
  }

  const msg = `${clubName}의 조기 연장 제안을 보류하고 현 계약(${gc.contractEndSeason}시즌까지)을 유지합니다.`;
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, message: msg };
}

/**
 * 경질 또는 계약 만료 후 게임을 종료하지 않고 무직 상태에서 새 구단 영입 제안 갱신
 */
export function refreshUnemployedGmJobOffers(
  career: CareerSave
): { nextCareer: CareerSave; backupSnapshot: CareerSave; offers: GmJobOffer[] } {
  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const gc = ensureGmCareerState(next);
  if (gc.employmentStatus !== '무직' && !next.ownerEval?.isFired) {
    next.gmJobOffers = buildEnhancedGmJobOffers(next, '타구단스카우트');
  } else {
    gc.employmentStatus = '무직';
    gc.unemployedSinceSeason = gc.unemployedSinceSeason ?? next.season;
    next.gmJobOffers = buildEnhancedGmJobOffers(next, '무직제안');
  }
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, offers: next.gmJobOffers };
}

/**
 * 단장 이직 확정 시 커리어 이력(stints · 계약기간 2~5년 · 재임상태) 동기화
 */
export function recordGmClubTransferInPlace(
  next: CareerSave,
  oldTeamId: TeamId,
  newTeamId: TeamId,
  contractYears: number
): void {
  const gc = ensureGmCareerState(next);
  const lastStint = gc.stints[gc.stints.length - 1];
  if (lastStint && lastStint.teamId === oldTeamId && lastStint.finalStatus === '재임중') {
    lastStint.finalStatus = next.ownerEval?.isFired ? '경질' : '이직';
    lastStint.endSeason = next.season;
  }

  const yrs = Math.max(2, Math.min(5, contractYears || 3));
  gc.contractYears = yrs;
  gc.contractStartSeason = next.season;
  gc.contractEndSeason = next.season + yrs - 1;
  gc.yearsInCurrentClub = 1;
  gc.employmentStatus = '재임중';
  gc.unemployedSinceSeason = undefined;
  gc.pendingExtensionOffer = null;
  gc.stints.push({
    teamId: newTeamId,
    teamName: KBO_TEAMS[newTeamId]?.name ?? newTeamId,
    startSeason: next.season,
    seasons: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    postseasonAppearances: 0,
    championships: 0,
    finalStatus: '재임중',
  });
}
