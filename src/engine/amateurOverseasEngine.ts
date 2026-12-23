import { cloneCareerState } from './cloneCareerState';
import { getKboFirstTeamLimits } from './expansionRules';
import {
  AMATEUR_POSITIONS,
  buildVerifiedOverseasBaseline,
  KOREAN_AMATEUR_TOURNAMENTS,
  KOREAN_HIGH_SCHOOLS,
  KOREAN_UNIVERSITIES,
  mapKboPlayerMilitaryToOverseas,
  MLB_30_CLUBS_SEED,
  VIRTUAL_FIRST_NAMES,
  VIRTUAL_LAST_NAMES,
} from '../data/amateurAndOverseasData';
import { resolveCandidateHandedness } from '../utils/handedness';
import { KBO_TEAMS } from '../data/kboTeams';
import {
  allocateTeamUniformNumber,
  ensurePlayerUniformNumberUniqueInPlace,
} from '../data/playerMetadata';
import { resetPlayerSeasonStatsInPlace } from './departedPlayerCleanup';
import { adjustAiClubFinancesInPlace } from './clubFinancesEngine';
import { getFoggedRatingBounds } from './scoutingFogEngine';
import { applyCollegeReadinessToEntryOvr, convertAmateurAbilityToProEntry } from './ratingEvaluationEngine';
import {
  AmateurAndOverseasState,
  AmateurProspect,
  AmateurTournamentResult,
  CareerSave,
  DraftCandidate,
  MlbClubScoutingBudget,
  OverseasLeagueLevel,
  OverseasPlayerRecord,
  OverseasSeasonStatLine,
  Player,
  PlayerTeamHistoryEntry,
  Position,
  TeamId,
} from '../types/kbo';
import {
  calculateKoreanFullAge,
  generateVirtualBirthDate,
  getCareerCurrentIsoDate,
  syncEntityAgeInPlace,
} from './ageEngine';
import {
  allocatePermanentPlayerId,
  ensureGlobalPlayerRegistryInPlace,
  isDuplicatePlayerIdentity,
} from './playerRegistry';
import {
  appendPlayerMlbHistoryInPlace,
  appendPlayerTeamHistoryInPlace,
  generateOverseasReturnRumorsInPlace,
  isMlbHistoryEntry,
  selectAnnualTopAmateurProspectsInPlace,
} from './leagueLifeEngine';
import { findRealPlayerClubProfile } from '../data/realKboHistories';
import { recordLeagueAcquisitionInPlace } from './leagueAcquisitionsEngine';
import {
  ensurePlayerOotpRatingsInPlace,
  reconcilePlayerOotpRatingsWithOvrPotInPlace,
} from './ootpRatingsEngine';
import { syncSeasonRookieEligibilityInPlace } from './kboAwardsEngine';
import {
  archiveOverseasSeasonByLevelInPlace,
  determineInitialOverseasLeague,
  ensureOverseasProgressionFieldsInPlace,
  evaluateCompletedOverseasSeason,
  executeMlbClubTransferInPlace,
  daysSinceJoinedOverseasClub,
  OVERSEAS_TRADE_COOLDOWN_DAYS,
  inferClubRosterCompetition,
  normalizeOverseasLeagueLevel,
  processBiweeklyOverseasProgressionInPlace,
  resolveLastRealOverseasClubAndLeague,
  syncOverseasClubsIntoCareerHistoryInPlace,
} from './overseasProgressionEngine';
import { SeededRng } from './rng';
import { getCurrentCareerDate } from './salaryCapEngine';
import { emptyBatterStats, emptyPitcherStats } from './stats';

function addYearsIso(isoDate: string, years: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const ny = (y || 2026) + years;
  const mm = String(m || 1).padStart(2, '0');
  const dd = String(d || 1).padStart(2, '0');
  return `${ny}-${mm}-${dd}`;
}

function addMonthsIso(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const baseMonthIndex = ((y || 2026) * 12) + ((m || 1) - 1) + months;
  const ny = Math.floor(baseMonthIndex / 12);
  const nm = (baseMonthIndex % 12) + 1;
  const maxDay = nm === 2 ? 28 : [4, 6, 9, 11].includes(nm) ? 30 : 31;
  const nd = Math.min(d || 1, maxDay);
  return `${ny}-${String(nm).padStart(2, '0')}-${String(nd).padStart(2, '0')}`;
}

function computeEarliestKboSeasonFromEligibleDate(
  eligibleDate: string | null,
  currentIsoDate: string
): number {
  const curYear = Number(currentIsoDate.slice(0, 4)) || 2027;
  if (!eligibleDate) {
    // 지금 당장 해외 생활을 접더라도 2년 유예기간 경과 후 신인 드래프트 참가 필요 (2027 기준 최소 2029시즌)
    return Math.max(2029, curYear + 2);
  }
  const eligYear = Number(eligibleDate.slice(0, 4)) || curYear + 2;
  const eligMmDd = eligibleDate.slice(5, 10);
  // 9월 1일(신인 드래프트 참가 기준일) 이후 유예가 만료되면 차기 연도 시즌부터 KBO 출전 가능
  return eligMmDd > '09-01' ? eligYear + 1 : eligYear;
}

function compareIsoDate(a: string, b: string): number {
  return a.localeCompare(b);
}

function daysBetweenIso(fromIso: string, toIso: string): number {
  const t1 = Date.parse(fromIso);
  const t2 = Date.parse(toIso);
  if (Number.isNaN(t1) || Number.isNaN(t2)) return 0;
  return Math.max(0, Math.round((t2 - t1) / (1000 * 60 * 60 * 24)));
}

function pickPositionWeighted(rng: SeededRng): { position: Position; role: '투수' | '타자' } {
  const total = AMATEUR_POSITIONS.reduce((s, x) => s + x.weight, 0);
  let r = rng.int(1, total);
  for (const item of AMATEUR_POSITIONS) {
    r -= item.weight;
    if (r <= 0) return { position: item.position, role: item.role };
  }
  return { position: 'SP', role: '투수' };
}

function generateVirtualAmateurProspect(
  career: CareerSave,
  rng: SeededRng,
  schoolType: '고교' | '대학',
  grade: 1 | 2 | 3 | 4,
  season: number,
  preferredSchoolName?: string
): AmateurProspect {
  const schools = schoolType === '고교' ? KOREAN_HIGH_SCHOOLS : KOREAN_UNIVERSITIES;
  let name = `${rng.pick(VIRTUAL_LAST_NAMES)}${rng.pick(VIRTUAL_FIRST_NAMES)}`;
  let schoolName = preferredSchoolName ?? rng.pick(schools);
  let birthYear: number;
  let birthDate: string;
  if (schoolType === '고교') {
    // 고교 학년별 현실 출생구간(4~12월 또는 익년 1~3월) — 고3 드래프트 시 항상 만 18~19세 보장
    const isEarlyYear = rng.next() < 0.25;
    birthYear = isEarlyYear ? season - (15 + grade) : season - (16 + grade);
    const month = isEarlyYear ? rng.int(1, 3) : rng.int(4, 12);
    const maxDay = month === 2 ? 28 : [4, 6, 9, 11].includes(month) ? 30 : 31;
    const day = rng.int(1, Math.min(maxDay, isEarlyYear && month === 3 ? 20 : maxDay));
    birthDate = `${birthYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  } else {
    const targetAge = 19 + grade;
    birthYear = season - targetAge;
    birthDate = generateVirtualBirthDate(rng, birthYear);
  }
  const fallbackAge = schoolType === '고교' ? 15 + grade : 19 + grade;
  const age = calculateKoreanFullAge(birthDate, getCareerCurrentIsoDate(career)) ?? fallbackAge;

  // Avoid exact same (name, birthYear, school) duplicate AND prevent virtual amateur prospects
  // from colliding with active/verified MLB·overseas star names (e.g. 배지훈, 이정휘, 김하승 등)
  const reservedOverseasNames = new Set<string>([
    '이정휘',
    '김하승',
    '김혜승',
    '배지훈',
    '장현섭',
    '심준식',
    '엄형철',
    '송성민',
    '박효진',
    '고우식',
    ...(career.amateurAndOverseas?.overseasPlayers ?? []).map((o) => o.name),
  ]);
  let guard = 0;
  while (
    guard < 24 &&
    (reservedOverseasNames.has(name) ||
      isDuplicatePlayerIdentity(career, { name, birthYear, school: schoolName }))
  ) {
    name = `${rng.pick(VIRTUAL_LAST_NAMES)}${rng.pick(VIRTUAL_FIRST_NAMES)}`;
    schoolName = rng.pick(schools);
    guard += 1;
  }

  const { position, role } = pickPositionWeighted(rng);
  const eliteRoll = rng.next();
  // Unified KBO scale: POT 90+ is ultra-rare (~1.5% of HS amateurs), unproven amateur OVR strictly <= 57
  // 한국 아마야구 현실 반영: 초특급 천장(86~92)은 고졸 중심, 대졸은 높은 완성도(OVR)·소폭 완만한 천장(최대 86) 분포
  const rawBasePot =
    eliteRoll > 0.985
      ? rng.int(90, 92)
      : eliteRoll > 0.90
      ? rng.int(81, 87)
      : eliteRoll > 0.65
      ? rng.int(74, 80)
      : eliteRoll > 0.30
      ? rng.int(67, 73)
      : rng.int(60, 66);
  const basePot =
    schoolType === '대학'
      ? Math.max(
          58,
          Math.min(86, rawBasePot - (rawBasePot >= 85 ? 4 : rawBasePot >= 79 ? 2 : 0))
        )
      : rawBasePot;

  const gradeMaturity = schoolType === '고교' ? (grade - 1) * 3 : 6 + (grade - 1) * 2.5;
  const ability = Math.max(
    38,
    Math.min(57, Math.min(basePot - 6, Math.round(basePot - 32 + gradeMaturity + rng.int(-3, 3))))
  );

  const fastballKmh =
    role === '투수'
      ? Number(
          Math.min(
            157,
            Math.max(137, 138 + (basePot - 68) * 0.58 + (grade - 1) * 1.3 + rng.next() * 2.5)
          ).toFixed(1)
        )
      : undefined;
  const batPowerGrade =
    role === '타자' ? Math.max(45, Math.min(95, Math.round(basePot - 4 + rng.int(-8, 6)))) : undefined;
  const batContactGrade =
    role === '타자' ? Math.max(48, Math.min(95, Math.round(basePot - 2 + rng.int(-6, 7)))) : undefined;

  const draftEligibleSeason =
    schoolType === '고교'
      ? season + Math.max(0, 3 - grade)
      : season + Math.max(0, 4 - grade);
  const isEarlyDraftEligible = schoolType === '대학' && grade === 2 && basePot >= 82;

  const permanentId = allocatePermanentPlayerId(career, 'KBO-AMA');

  // Initial MLB interest only for top-tier prospects (ability + potential + velocity/power)
  const rawScoutAppeal =
    (basePot - 78) * 4.5 +
    (fastballKmh && fastballKmh >= 150 ? (fastballKmh - 149) * 5 : 0) +
    (batPowerGrade && batPowerGrade >= 82 ? (batPowerGrade - 81) * 3 : 0);
  const overseasInterestLevel =
    rawScoutAppeal > 18 && (schoolType === '고교' ? grade >= 2 : grade >= 3)
      ? Math.max(0, Math.min(92, Math.round(rawScoutAppeal + rng.int(-8, 10))))
      : 0;
  const playerOverseasDesire =
    overseasInterestLevel > 25 ? rng.int(35, 88) : rng.int(10, 45);

  const interestedMlbClubs: AmateurProspect['interestedMlbClubs'] = [];
  if (overseasInterestLevel >= 35) {
    const clubCount = overseasInterestLevel >= 65 ? 3 : overseasInterestLevel >= 50 ? 2 : 1;
    const pool = [...MLB_30_CLUBS_SEED].sort(() => rng.next() - 0.5).slice(0, clubCount);
    for (const c of pool) {
      const bonusUsd = Math.round(
        (250000 + Math.max(0, basePot - 82) * 145000 + rng.int(0, 180000)) / 10000
      ) * 10000;
      interestedMlbClubs.push({
        clubName: c.clubName,
        interestScore: Math.min(96, overseasInterestLevel + rng.int(-5, 8)),
        offeredBonusUsd: Math.min(2200000, bonusUsd),
      });
    }
  }

  const prospectHand = resolveCandidateHandedness({
    permanentId,
    name,
    birthYear,
    schoolName,
    role,
    position,
  });

  return {
    permanentId,
    name,
    birthYear,
    birthDate,
    age,
    role,
    position,
    throws: prospectHand.throws,
    bats: prospectHand.bats,
    schoolType,
    schoolName,
    grade,
    ability,
    potential: basePot,
    fastballKmh,
    batPowerGrade,
    batContactGrade,
    seasonG: 0,
    seasonStatSummary: '시즌 개막 대기',
    projectedDraftRank: 99,
    draftEligibleSeason,
    isEarlyDraftEligible,
    careerPath: '재학중',
    overseasInterestLevel,
    playerOverseasDesire,
    guardianConsentReady: age >= 18 || rng.next() > 0.28,
    overseasStatus: overseasInterestLevel >= 40 ? '관심' : '없음',
    interestedMlbClubs,
  };
}

function recomputeProjectedDraftRanksInPlace(state: AmateurAndOverseasState, season: number): void {
  const eligible = state.prospects
    .filter(
      (p) =>
        p.careerPath !== '해외프로계약' &&
        p.careerPath !== '은퇴' &&
        !p.draftedToTeamId &&
        (p.schoolType === '고교'
          ? p.grade >= 3
          : p.draftEligibleSeason <= season || p.isEarlyDraftEligible)
    )
    .sort((a, b) => {
      const rankScore = (p: AmateurProspect) =>
        p.potential * 0.72 +
        p.ability * 0.28 +
        (p.role === '투수' ? 1.8 : 0) +
        (p.position === 'SP' ? 1.0 : p.position === 'SS' || p.position === 'C' || p.position === 'CF' ? 0.6 : 0) +
        (p.fastballKmh ? (p.fastballKmh - 144) * 0.45 : 0) -
        (p.schoolType === '대학' && p.grade >= 4 ? 1.0 : 0);
      return rankScore(b) - rankScore(a);
    });

  eligible.forEach((p, idx) => {
    p.projectedDraftRank = idx + 1;
  });

  // Also rank underclassmen for scouting board clarity (starting from 101+)
  const underclass = state.prospects
    .filter((p) => !eligible.includes(p))
    .sort((a, b) => b.potential * 0.7 + b.ability * 0.3 - (a.potential * 0.7 + a.ability * 0.3));
  underclass.forEach((p, idx) => {
    p.projectedDraftRank = 101 + idx;
  });
}

function pushNewsSafe(
  career: CareerSave,
  article: {
    date: string;
    category: '이적·계약' | 'MLB소식' | '국제·병역' | '구단사건' | '수상·이달의선수';
    headline: string;
    body: string;
    teamId?: TeamId;
    isHighlight?: boolean;
  }
): void {
  career.newsFeed = [
    {
      id: `news-ao-${Date.now()}-${Math.floor(Math.random() * 100000)}`,
      season:
        career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season
          ? career.season + 1
          : career.season,
      ...article,
    },
    ...(career.newsFeed ?? []),
  ].slice(0, 120);
}

const BOGUS_KBO_EXPORT_NOTE_RE = /^KBO에서 .+ 진출 \(.+ 시작 · .+\)$/;
const START_LEAGUE_SUFFIX_RE = /\s*\((?:APB|MLB|AAA|AA|High-A|Single-A|Rookie)\s*시작(?:\s*·\s*[^)]+)?\)$/;

export function sanitizeOverseasTransferHistoryNotesInPlace(ov: OverseasPlayerRecord): boolean {
  if (!Array.isArray(ov.transferHistory) || ov.transferHistory.length === 0) return false;
  let changed = false;
  const cleaned: typeof ov.transferHistory = [];
  for (const ev of ov.transferHistory) {
    const note = (ev.note ?? '').trim();
    if (BOGUS_KBO_EXPORT_NOTE_RE.test(note)) {
      changed = true;
      continue;
    }
    const stripped = note.replace(START_LEAGUE_SUFFIX_RE, '').trim();
    if (stripped !== note) {
      cleaned.push({ ...ev, note: stripped });
      changed = true;
    } else {
      cleaned.push(ev);
    }
  }
  if (changed) {
    ov.transferHistory = cleaned;
  }
  return changed;
}

/**
 * 기존 세이브와 완전 호환: 날짜/경기/계약/드래프트/시즌을 자동 진행하지 않고
 * 아마추어 야구 · MLB 30개 구단 스카우팅 · 해외파 상태를 안전하게 초기화한다.
 */
export function ensureAmateurAndOverseasStateInPlace(career: CareerSave): AmateurAndOverseasState {
  ensureGlobalPlayerRegistryInPlace(career);

  if (!career.amateurAndOverseas) {
    const rng = new SeededRng((career.seed || 2026) * 19 + 409);
    const mlbClubBudgets: MlbClubScoutingBudget[] = MLB_30_CLUBS_SEED.map((c) => ({ ...c }));
    const prospects: AmateurProspect[] = [];

    const buildBalancedSchoolQueue = (schools: string[], total: number): string[] => {
      const queue: string[] = [];
      while (queue.length < total) {
        const shuffled = [...schools];
        for (let i = shuffled.length - 1; i > 0; i -= 1) {
          const j = rng.int(0, i);
          [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
        }
        queue.push(...shuffled);
      }
      return queue.slice(0, total);
    };

    // 고교 1~3학년 60명 (3학년 24, 2학년 20, 1학년 16) — 전국 24개 고교에 균형 배분 (학교당 최소 2명)
    const hsSchoolsQueue = buildBalancedSchoolQueue(KOREAN_HIGH_SCHOOLS, 60);
    let hsIdx = 0;
    const hsCounts: [1 | 2 | 3, number][] = [
      [3, 24],
      [2, 20],
      [1, 16],
    ];
    for (const [grade, count] of hsCounts) {
      for (let i = 0; i < count; i++) {
        prospects.push(
          generateVirtualAmateurProspect(career, rng, '고교', grade, career.season, hsSchoolsQueue[hsIdx++])
        );
      }
    }

    // 대학 1~4학년 40명 (4학년 14, 3학년 10, 2학년 8, 1학년 8) — 전국 14개 대학에 균형 배분
    const colSchoolsQueue = buildBalancedSchoolQueue(KOREAN_UNIVERSITIES, 40);
    let colIdx = 0;
    const colCounts: [1 | 2 | 3 | 4, number][] = [
      [4, 14],
      [3, 10],
      [2, 8],
      [1, 8],
    ];
    for (const [grade, count] of colCounts) {
      for (let i = 0; i < count; i++) {
        prospects.push(
          generateVirtualAmateurProspect(career, rng, '대학', grade, career.season, colSchoolsQueue[colIdx++])
        );
      }
    }

    const overseasPlayers = buildVerifiedOverseasBaseline(career.season);
    const state: AmateurAndOverseasState = {
      schemaVersion: 1,
      initializedSeason: career.season,
      mlbClubBudgets,
      prospects,
      tournamentResults: [],
      overseasPlayers,
      overseasAmateurSigningsBySeason: {},
    };
    recomputeProjectedDraftRanksInPlace(state, career.season);
    career.amateurAndOverseas = state;
  }

  // Sync any KBO players already exported to MLB (via posting or season export) without duplicating
  const state = career.amateurAndOverseas;
  const existingPermIds = new Set(state.overseasPlayers.map((o) => o.permanentId));
  const existingNameYearKeys = new Set(
    state.overseasPlayers.map((o) => `${o.name}|${o.birthYear}`)
  );
  for (const p of Object.values(career.players)) {
    if (p.rosterTier !== '해외이적') continue;
    const permId = p.permanentId ?? p.id;
    const pBirthYear = p.birthYear ?? career.season - p.age;
    if (existingPermIds.has(permId) || existingNameYearKeys.has(`${p.name}|${pBirthYear}`)) continue;
    const mlbRec = (career.mlbExports ?? []).find(
      (m) => m.permanentId === permId || m.playerName === p.name
    );
    const isDomestic = p.category === '국내';
    if (!isDomestic) continue; // 해외파 한국인 선수 현황 관리 대상 (국내 출신 해외 진출자)
    const lastMlbHist = [...(p.careerTeamHistory ?? [])].reverse().find(isMlbHistoryEntry);
    const clubName = mlbRec?.mlbTeam ?? lastMlbHist?.mlbTeamName ?? lastMlbHist?.teamLabel;
    if (!clubName) continue; // 실제 MLB 계약 구단 기록 없이 임의 구단(예: LA 다저스) 이력 생성 금지
    const annualUsdK = Math.round(((mlbRec?.guaranteedUsdMillions ?? 12) / Math.max(1, mlbRec?.contractYears ?? 3)) * 1000);
    const isOverseasFa = mlbRec?.exportRoute === '해외FA';
    const resolvedOriginCategory: OverseasPlayerRecord['originCategory'] = isOverseasFa
      ? 'KBO출신(해외FA)'
      : 'KBO출신(포스팅)';
    const startCfg = determineInitialOverseasLeague({
      originCategory: resolvedOriginCategory,
      age: p.age,
      ability: p.ability,
      potential: p.potential,
      annualSalaryUsdThousands: annualUsdK,
      guaranteedUsdMillions: mlbRec?.guaranteedUsdMillions,
      clubName,
    });
    const routeLabel = isOverseasFa ? '해외 FA' : '포스팅';
    const transferNote = mlbRec
      ? `APB ${routeLabel} ${mlbRec.contractYears}년 $${mlbRec.guaranteedUsdMillions}M 계약`
      : '';
    const mappedMilitary = mapKboPlayerMilitaryToOverseas(p);
    const origTeamId = p.formerTeamId ?? p.teamId;
    const origShort = KBO_TEAMS[origTeamId]?.shortName ?? origTeamId;
    state.overseasPlayers.push({
      permanentId: permId,
      sourceKboPlayerId: p.id,
      name: p.name,
      birthYear: p.birthYear ?? career.season - p.age,
      birthDate: p.birthDate ?? null,
      age: p.age,
      role: p.role,
      position: p.position,
      ability: p.ability,
      potential: p.potential,
      originCategory: resolvedOriginCategory,
      originalKboTeamId: origTeamId,
      league: startCfg.league,
      clubName,
      contractYearsRemaining: mlbRec?.contractYears ?? 3,
      contractStartSeason: mlbRec?.seasonExported ?? career.season,
      annualSalaryUsdThousands: annualUsdK,
      contractType: startCfg.contractType,
      minorOptionsRemaining: startCfg.minorOptionsRemaining,
      rosterCompetition: startCfg.rosterCompetition,
      status: '현역',
      militaryStatus: mappedMilitary.militaryStatus,
      militaryNote: mappedMilitary.militaryNote,
      returnRestrictionActive: false,
      returnRestrictionNote: isOverseasFa
        ? `KBO 해외 FA 진출(전 소속 ${origShort}) — 완전 FA 신분으로 국내 복귀 시 원소속 제한 없이 전 구단 자유 계약 가능`
        : `KBO 포스팅 진출(${origShort} 원소속) — 임의탈퇴 신분으로 국내 복귀 시 원소속 구단(${origShort}) 단독 복귀권 적용`,
      currentSeasonStats: {
        season: mlbRec?.seasonExported ?? career.season,
        league: startCfg.league,
        clubName,
        g: 0,
        ...(p.role === '타자'
          ? { pa: 0, ab: 0, avg: 0, obp: 0, h: 0, hr: 0, rbi: 0, sb: 0, ops: 0 }
          : { w: 0, l: 0, era: 0, whip: 0, ip: 0, so: 0, hld: 0, sv: 0 }),
      },
      seasonHistory: [],
      transferHistory: [
        {
          date: mlbRec?.lastUpdatedDate ?? `${career.season}-01-15`,
          season: mlbRec?.seasonExported ?? career.season,
          eventType: '계약',
          fromClub: KBO_TEAMS[p.formerTeamId ?? p.teamId].name,
          toClub: `${clubName} (${startCfg.league})`,
          toLeague: startCfg.league,
          note: transferNote,
        },
      ],
      mlbDebutSeason: startCfg.league === 'MLB' ? (mlbRec?.seasonExported ?? career.season) : undefined,
    });
    existingPermIds.add(permId);
    existingNameYearKeys.add(`${p.name}|${pBirthYear}`);
  }

  // 기존 세이브 포함 모든 해외파 선수 레코드를 6단계 MLB/마이너리그 구조로 무손실 보정 + 기존 불필요 진출 문구 정리 + 병역 상태 정합성 동기화
  const verifiedBaselineList = buildVerifiedOverseasBaseline(career.season);
  const verifiedByPerm = new Map(verifiedBaselineList.map((b) => [b.permanentId, b]));
  const verifiedByName = new Map(verifiedBaselineList.map((b) => [b.name, b]));
  const domesticPlayersList = Object.values(career.players).filter((p) => p.category === '국내');

  // 기존 세이브에 누락된 공식 해외 직행 선수(예: 박효진 KBO-OVR-0010)를 중복 없이 자동 합류
  const activeKboNameSet = new Set(
    Object.values(career.players)
      .filter((p) => p.rosterTier !== '은퇴' && p.rosterTier !== '해외이적')
      .map((p) => p.name)
  );
  const currentOvPermIds = new Set(state.overseasPlayers.map((o) => o.permanentId));
  const currentOvNames = new Set(state.overseasPlayers.map((o) => o.name));
  for (const baseOv of verifiedBaselineList) {
    if (baseOv.originCategory !== '아마추어직행') continue;
    if (currentOvPermIds.has(baseOv.permanentId) || currentOvNames.has(baseOv.name)) continue;
    if (activeKboNameSet.has(baseOv.name)) continue;
    const clonedBase = structuredClone(baseOv);
    ensureOverseasProgressionFieldsInPlace(clonedBase, career.season);
    state.overseasPlayers.push(clonedBase);
    currentOvPermIds.add(clonedBase.permanentId);
    currentOvNames.add(clonedBase.name);
  }

  for (const ov of state.overseasPlayers) {
    ensureOverseasProgressionFieldsInPlace(ov, career.season);
    sanitizeOverseasTransferHistoryNotesInPlace(ov);

    // 1) 실존 해외파 검증 베이스라인(이정휘·김하승·김혜승·장현섭 면제, 송성민 군필, 배지훈·박효진 병역 연기·제107조 안내 등) 보정
    const baseVerified = verifiedByPerm.get(ov.permanentId) ?? verifiedByName.get(ov.name);
    if (baseVerified?.contractType === '메이저보장' && ov.league === 'MLB' && !ov.contractType) {
      ov.contractType = '메이저보장';
    }
    if (baseVerified?.militaryDeferralReason && !ov.militaryDeferralReason) {
      ov.militaryDeferralReason = baseVerified.militaryDeferralReason;
    }
    if (baseVerified?.militaryStatus) {
      const isResolvedBase = baseVerified.militaryStatus === '면제' || baseVerified.militaryStatus === '군필';
      if (!ov.militaryStatus || (isResolvedBase && ov.militaryStatus === '미필')) {
        ov.militaryStatus = baseVerified.militaryStatus;
        if (!ov.militaryNote && baseVerified.militaryNote) {
          ov.militaryNote = baseVerified.militaryNote;
        }
      } else if (
        ov.militaryStatus === '미필' &&
        baseVerified.militaryNote &&
        (!ov.militaryNote || ov.militaryNote === '미필')
      ) {
        ov.militaryNote = baseVerified.militaryNote;
      }
    }
    if (
      ov.originCategory === '아마추어직행' &&
      baseVerified?.returnRestrictionNote &&
      !ov.returnRestrictionNote.includes('병역 의무 해결')
    ) {
      ov.returnRestrictionNote = baseVerified.returnRestrictionNote;
    }

    // 2) KBO 출신 MLB 진출 선수: 원본 KBO Player의 군필·면제·예술체육요원 병역 상태 자동 동기화
    const srcKbo =
      (ov.sourceKboPlayerId ? career.players[ov.sourceKboPlayerId] : undefined) ??
      domesticPlayersList.find(
        (p) =>
          (p.permanentId && p.permanentId === ov.permanentId) ||
          (p.name === ov.name && p.birthYear === ov.birthYear)
      );
    if (srcKbo) {
      const mapped = mapKboPlayerMilitaryToOverseas(srcKbo);
      if (mapped.militaryStatus) {
        const isResolvedSrc = mapped.militaryStatus === '면제' || mapped.militaryStatus === '군필';
        if (!ov.militaryStatus || (isResolvedSrc && ov.militaryStatus !== mapped.militaryStatus)) {
          ov.militaryStatus = mapped.militaryStatus;
        }
        if (mapped.militaryNote && (!ov.militaryNote || isResolvedSrc)) {
          ov.militaryNote = mapped.militaryNote;
        }
      }
    }
  }

  // KBO 현역/2군/상무/FA 로스터와 해외 진출 목록 간 중복 등록 원천 차단
  deduplicateKboAndOverseasInPlace(career);

  return state;
}

// =============================================================================
// 1. KBO 규약 제107조 — 국내 복귀 자격 심사 및 우회 영입 차단
// =============================================================================

export interface DomesticReturnAudit {
  canSignOriginalClub: boolean;
  canApplyRookieDraft: boolean;
  blockedByArticle107: boolean;
  /** 아마추어 해외 직행 미필·복무중 선수에게 유예기간 중 병역 의무 해결이 필요한지 여부 */
  requiresMilitaryResolution: boolean;
  /** 병역 미해결(미필·복무중)로 인해 KBO 신인 드래프트 참가·활동이 제한되는지 여부 */
  blockedByMilitaryDuty: boolean;
  /** KBO 출전 가능 최소 시즌 (예: 2029) */
  earliestKboSeason: number | null;
  /** 병역 의무 해결 요구 상세 안내 */
  militaryRequirementNote: string | null;
  daysRemaining: number;
  domesticEligibleDate: string | null;
  reason: string;
}

export function evaluateOverseasReturnEligibility(
  ov: OverseasPlayerRecord,
  currentIsoDate: string
): DomesticReturnAudit {
  // 기존 KBO 소속 선수의 해외 진출 복귀 (포스팅/FA/임의탈퇴) vs 아마추어 직행 구분
  if (ov.originCategory !== '아마추어직행') {
    if (ov.status === '은퇴' || ov.status === 'KBO복귀완료') {
      return {
        canSignOriginalClub: false,
        canApplyRookieDraft: false,
        blockedByArticle107: false,
        requiresMilitaryResolution: false,
        blockedByMilitaryDuty: false,
        earliestKboSeason: null,
        militaryRequirementNote: null,
        daysRemaining: 0,
        domesticEligibleDate: null,
        reason: ov.status === '은퇴' ? '현역 은퇴 선수' : '이미 KBO 복귀 완료',
      };
    }
    const isOverseasFaOrigin = ov.originCategory === 'KBO출신(해외FA)';
    const stillUnderOverseasContract = ov.contractYearsRemaining > 0 && ov.status !== '방출대기' && ov.league !== 'FA/방출';
    if (stillUnderOverseasContract) {
      return {
        canSignOriginalClub: false,
        canApplyRookieDraft: false,
        blockedByArticle107: false,
        requiresMilitaryResolution: false,
        blockedByMilitaryDuty: false,
        earliestKboSeason: null,
        militaryRequirementNote: null,
        daysRemaining: 0,
        domesticEligibleDate: ov.overseasContractEndDate ?? null,
        reason: isOverseasFaOrigin
          ? `해외 구단(${ov.clubName}) 계약 기간 중 (잔여 ${ov.contractYearsRemaining}년) — 해외 FA 진출자로 계약 종료·방출 시 KBO 전 구단 자유 복귀 가능`
          : `해외 구단(${ov.clubName}) 계약 기간 중 (잔여 ${ov.contractYearsRemaining}년) — 계약 종료 또는 방출 시 원소속 구단(${ov.originalKboTeamId ? KBO_TEAMS[ov.originalKboTeamId].shortName : '자유'}) 단독 복귀 가능`,
      };
    }
    return {
      canSignOriginalClub: true,
      canApplyRookieDraft: false,
      blockedByArticle107: false,
      requiresMilitaryResolution: false,
      blockedByMilitaryDuty: false,
      earliestKboSeason: Number(currentIsoDate.slice(0, 4)) || null,
      militaryRequirementNote: null,
      daysRemaining: 0,
      domesticEligibleDate: currentIsoDate,
      reason: isOverseasFaOrigin
        ? 'KBO 해외 FA 진출 선수 복귀 자격 충족 — 원소속 제한 없이 KBO 전 구단 자유 계약 가능 (신인 드래프트 불필요)'
        : ov.originalKboTeamId
          ? `KBO 포스팅 진출 선수 복귀 자격 충족 — 원소속 구단 ${KBO_TEAMS[ov.originalKboTeamId].name} 단독 복귀 계약 가능 (신인 드래프트 불필요)`
          : 'KBO 출신 해외파 복귀 자격 충족 — 자유 계약 가능',
    };
  }

  // 아마추어 해외 직행 선수 (배지훈·박효진·심준식 등)
  // 1) KBO 규약 제107조 2년 유예기간 규정 + 신인 드래프트 참가 의무
  // 2) 병역 의무 해결 필요 (영주권 추진 등으로 병역 연기 상태라도 유예기간 중 현역·사회복무요원 등 군 문제 해결 필수)
  if (ov.status === '은퇴' || ov.status === 'KBO복귀완료') {
    return {
      canSignOriginalClub: false,
      canApplyRookieDraft: false,
      blockedByArticle107: false,
      requiresMilitaryResolution: false,
      blockedByMilitaryDuty: false,
      earliestKboSeason: null,
      militaryRequirementNote: null,
      daysRemaining: 0,
      domesticEligibleDate: ov.domesticEligibleDate ?? null,
      reason: ov.status === '은퇴' ? '현역 은퇴 선수' : '이미 KBO 복귀 완료',
    };
  }

  const isMilitaryDischargedByDate =
    ov.militaryStatus === '복무중' &&
    Boolean(ov.militaryServiceEndDate) &&
    compareIsoDate(currentIsoDate, ov.militaryServiceEndDate!) >= 0;
  const isMilitaryResolved =
    ov.militaryStatus === '군필' || ov.militaryStatus === '면제' || isMilitaryDischargedByDate;
  const requiresMilitaryResolution = !isMilitaryResolved;
  const blockedByMilitaryDuty = requiresMilitaryResolution;

  const militaryRequirementNote = !requiresMilitaryResolution
    ? null
    : ov.militaryStatus === '복무중'
      ? `병역 의무 이행 중 (${ov.militaryServiceType ?? '현역/사회복무요원'} · 전역 예정 ${ov.militaryServiceEndDate ?? '미정'}) — 전역 후 KBO 활동 가능`
      : `병역 미필 (${ov.militaryDeferralReason ?? '미국 영주권 추진 등으로 병역 연기'}) — KBO 활동을 위해 유예기간 동안 현역·사회복무요원 등으로 군 문제 해결 필수`;

  if (!ov.overseasContractEndDate) {
    const earliestSeason = computeEarliestKboSeasonFromEligibleDate(null, currentIsoDate);
    return {
      canSignOriginalClub: false,
      canApplyRookieDraft: false,
      blockedByArticle107: true,
      requiresMilitaryResolution,
      blockedByMilitaryDuty,
      earliestKboSeason: earliestSeason,
      militaryRequirementNote,
      daysRemaining: 730,
      domesticEligibleDate: null,
      reason: `해외 구단(${ov.clubName}) 소속 현역 — 지금 해외 생활을 종료해도 KBO 규약 제107조 2년 유예(최소 ${earliestSeason}시즌~) 후 신인 드래프트 참가 필요${requiresMilitaryResolution ? ' · 유예기간 중 병역 의무(현역·사회복무요원) 해결 필수' : ''}`,
    };
  }

  const eligibleDate = ov.domesticEligibleDate ?? addYearsIso(ov.overseasContractEndDate, 2);
  const earliestSeason = computeEarliestKboSeasonFromEligibleDate(eligibleDate, currentIsoDate);
  if (compareIsoDate(currentIsoDate, eligibleDate) < 0) {
    const daysRem = daysBetweenIso(currentIsoDate, eligibleDate);
    return {
      canSignOriginalClub: false,
      canApplyRookieDraft: false,
      blockedByArticle107: true,
      requiresMilitaryResolution,
      blockedByMilitaryDuty,
      earliestKboSeason: earliestSeason,
      militaryRequirementNote,
      daysRemaining: daysRem,
      domesticEligibleDate: eligibleDate,
      reason: `KBO 규약 제107조 2년 유예기간 중 (해외 계약 종료 ${ov.overseasContractEndDate} → 국내 가능일 ${eligibleDate}, 잔여 ${daysRem}일 · 최소 ${earliestSeason}시즌~) — 정식·육성선수 우회 영입 전면 금지${requiresMilitaryResolution ? ' · 유예기간 중 병역 의무 해결 필요' : ''}`,
    };
  }

  if (blockedByMilitaryDuty) {
    return {
      canSignOriginalClub: false,
      canApplyRookieDraft: false,
      blockedByArticle107: false,
      requiresMilitaryResolution: true,
      blockedByMilitaryDuty: true,
      earliestKboSeason: Math.max(
        earliestSeason,
        ov.militaryServiceEndDate
          ? computeEarliestKboSeasonFromEligibleDate(ov.militaryServiceEndDate, currentIsoDate)
          : earliestSeason
      ),
      militaryRequirementNote,
      daysRemaining: 0,
      domesticEligibleDate: eligibleDate,
      reason: `2년 유예기간은 만료(${eligibleDate})되었으나 병역 의무 미해결 — KBO 활동을 위해 현역·사회복무요원 등으로 군 문제를 해결해야 신인 드래프트 참가 가능`,
    };
  }

  return {
    canSignOriginalClub: false,
    canApplyRookieDraft: true,
    blockedByArticle107: false,
    requiresMilitaryResolution: false,
    blockedByMilitaryDuty: false,
    earliestKboSeason: earliestSeason,
    militaryRequirementNote: null,
    daysRemaining: 0,
    domesticEligibleDate: eligibleDate,
    reason: `KBO 규약 제107조 2년 유예 만료(${eligibleDate}) 및 병역 의무 해결 완료 — ${earliestSeason} KBO 신인 드래프트 참가 신청 및 지명 가능`,
  };
}

/**
 * 정식선수·육성선수·자유계약(해외 복귀 시장 포함)을 통한 KBO 규약 제107조 우회 영입 차단 검사
 */
export function assertNotBlockedByArticle107(
  career: CareerSave,
  playerName: string,
  permanentId?: string
): void {
  const state = career.amateurAndOverseas;
  if (!state) return;
  const isoDate = getCurrentCareerDate(career).isoDate;
  const match = state.overseasPlayers.find(
    (ov) =>
      (permanentId && ov.permanentId === permanentId) ||
      (ov.name === playerName && ov.originCategory === '아마추어직행')
  );
  if (!match) return;
  if (match.status === 'KBO복귀완료' || match.status === '은퇴') return;
  const audit = evaluateOverseasReturnEligibility(match, isoDate);

  if (match.originCategory === '아마추어직행') {
    if (audit.blockedByArticle107) {
      throw new Error(
        `[KBO 규약 제107조 · 2년 유예기간 위반] ${match.name} 선수는 고교 졸업 후 해외 직행 선수로, 해외 계약 종료 후 2년 유예기간(${audit.domesticEligibleDate ?? `최소 ${audit.earliestKboSeason ?? 2029}시즌~`})을 거쳐 KBO 신인 드래프트로만 입단할 수 있습니다.`
      );
    }
    if (audit.blockedByMilitaryDuty) {
      throw new Error(
        `[KBO 복귀 병역 의무 미해결] ${match.name} 선수는 KBO 활동을 위해 유예기간 중 현역·사회복무요원 등으로 병역 의무를 해결해야 합니다.`
      );
    }
    throw new Error(
      `[KBO 규약 제107조 위반] 고교 졸업 후 해외 직행 선수(${match.name})는 자유계약·정식·육성 우회 영입이 불가하며, KBO 신인 드래프트 지명을 통해서만 입단할 수 있습니다.`
    );
  }
}

/**
 * 해외파 신인 드래프트 참가 신청 및 자격 심사 (참가 기준일 + 마감일 + 제107조 2년 유예 + 병역 의무 해결 검증)
 */
export function applyOverseasPlayerForDraft(
  career: CareerSave,
  permanentId: string
): { nextCareer: CareerSave; approved: boolean; message: string } {
  const next = cloneCareerState(career);
  const state = ensureAmateurAndOverseasStateInPlace(next);
  const ov = state.overseasPlayers.find((o) => o.permanentId === permanentId);
  if (!ov) throw new Error('대상 해외파 선수를 찾을 수 없습니다.');

  if (ov.status === '은퇴') {
    throw new Error(`${ov.name} 선수는 이미 은퇴하여 KBO 신인 드래프트에 참가 신청할 수 없습니다.`);
  }
  if (ov.status === 'KBO복귀완료') {
    throw new Error(`${ov.name} 선수는 이미 KBO 리그에 복귀 완료된 선수입니다.`);
  }

  const currentIso = getCurrentCareerDate(next).isoDate;
  const activeDraftSeason = next.draftState?.season ?? next.season + 1;
  const targetSeason = next.draftState.completed
    ? Math.max(next.season + 1, activeDraftSeason + 1)
    : activeDraftSeason;
  // KBO 신인 드래프트(targetSeason)는 직전 해(targetSeason - 1) 9월 개최 · targetSeason 시즌 개막(4월 1일) 출전 기준
  const draftHoldingYear = targetSeason - 1;
  const eligibilityRefDate = `${targetSeason}-04-01`;
  const applicationDeadlineDate = `${draftHoldingYear}-08-20`;
  const audit = evaluateOverseasReturnEligibility(ov, eligibilityRefDate);

  let approved = true;
  let reviewReason = `${targetSeason} KBO 신인 드래프트 참가 자격 심사 통과 (2년 유예 만료 · 병역 의무 해결 · 기준일 ${eligibilityRefDate})`;

  if (ov.originCategory !== '아마추어직행') {
    approved = false;
    reviewReason = `기존 KBO 소속 해외 진출 선수(${ov.originalKboTeamId ? KBO_TEAMS[ov.originalKboTeamId].shortName : '원소속'})는 신인 드래프트가 아닌 원소속 구단 복귀 절차 대상입니다.`;
  } else if (audit.blockedByArticle107) {
    approved = false;
    reviewReason = audit.reason;
  } else if (audit.blockedByMilitaryDuty) {
    approved = false;
    reviewReason = audit.militaryRequirementNote ?? audit.reason;
  } else if (!audit.canApplyRookieDraft) {
    approved = false;
    reviewReason = audit.reason;
  } else if (
    compareIsoDate(currentIso, applicationDeadlineDate) > 0 ||
    (!next.draftState.completed && next.draftState.picks.length > 0 && next.draftState.season === targetSeason)
  ) {
    approved = false;
    reviewReason = `${targetSeason} 신인 드래프트 참가 신청 마감일(${applicationDeadlineDate})이 경과했거나 이미 드래프트 지명이 진행 중입니다. 차기 연도 드래프트로 신청하세요.`;
  }

  ov.draftApplication = {
    targetSeason,
    appliedDate: currentIso,
    eligibilityRefDate,
    applicationDeadlineDate,
    approved,
    reviewReason,
  };

  if (approved) {
    ov.status = '국내복귀신청';
    // Add to draft candidates ONLY if draft matches targetSeason, has not started picks yet & not already present
    if (
      !next.draftState.completed &&
      next.draftState.picks.length === 0 &&
      next.draftState.season === targetSeason
    ) {
      const alreadyInPool = next.draftState.candidates.some(
        (c) => c.permanentId === ov.permanentId || (c.name === ov.name && c.isOverseasReturnee)
      );
      if (!alreadyInPool) {
        const maxId = next.draftState.candidates.reduce((m, c) => Math.max(m, c.id), 150);
        const ovScoutOvr = Math.round(
          getFoggedRatingBounds(`${next.careerId}:draft-ov:${ov.permanentId}:ovr`, ov.ability, 4).midpoint
        );
        const ovScoutPot = Math.max(
          ovScoutOvr,
          Math.round(
            getFoggedRatingBounds(`${next.careerId}:draft-ov:${ov.permanentId}:pot`, ov.potential, 5).midpoint
          )
        );
        const ovSourcePlayer = ov.sourceKboPlayerId ? next.players[ov.sourceKboPlayerId] : undefined;
        const ovHand = resolveCandidateHandedness({
          permanentId: ov.permanentId,
          name: ov.name,
          birthYear: ov.birthYear,
          school: `${ov.clubName}(해외파)`,
          role: ov.role,
          position: ov.position,
          throws: ovSourcePlayer?.throws,
          bats: ovSourcePlayer?.bats,
        });
        const newCand: DraftCandidate = {
          id: maxId + 1,
          permanentId: ov.permanentId,
          birthYear: ov.birthYear,
          birthDate: ov.birthDate,
          throws: ovHand.throws,
          bats: ovHand.bats,
          name: ov.name,
          age: ov.age,
          originType: '독립리그',
          school: `${ov.clubName}(해외파)`,
          role: ov.role,
          position: ov.position,
          ability: ov.ability,
          potential: ov.potential,
          scoutedAbility: ovScoutOvr,
          scoutedPotential: ovScoutPot,
          scoutAccuracy: '보통',
          scoutGrade: ov.ability >= 76 ? 'S' : ov.ability >= 71 ? 'A+' : 'A',
          scoutTag: '해외파 드래프트 복귀',
          amateurSummary: `해외파 복귀 신청 (${ov.clubName} · ${ov.league}) — KBO 규약 제107조 2년 제한 만료`,
          signingBonusBillion: Number(Math.max(1.0, (ov.ability - 62) * 0.2).toFixed(1)),
          isOverseasReturnee: true,
          overseasReturnNote: reviewReason,
        };
        next.draftState.candidates.unshift(newCand);
      }
    }

    pushNewsSafe(next, {
      date: currentIso,
      category: '국제·병역',
      headline: `[국내 복귀 선언] 해외파 ${ov.name}(전 ${ov.clubName}), ${targetSeason} KBO 신인 드래프트 참가 신청 승인`,
      body: `${ov.name}(${ov.position} · ${ov.age}세) 선수가 KBO 규약 제107조 국내 복귀 제한 기간을 마치고 ${targetSeason} KBO 신인 드래프트 자격 심사를 통과했습니다.`,
      isHighlight: true,
    });
  }

  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, approved, message: reviewReason };
}

/**
 * KBO 현역/2군/육성/상무/FA 선수단과 해외 진출 선수 목록 간 중복 등록을 원천 차단한다.
 * 이미 KBO에 복귀 등록된 선수는 해외 진출 목록에서 자동 제거(KBO복귀완료 처리)하고
 * 해외 복귀 영입 풀에서도 중복 노출을 막는다.
 */
export function deduplicateKboAndOverseasInPlace(career: CareerSave): number {
  const state = career.amateurAndOverseas;
  if (!state) return 0;

  const activeKboByPerm = new Map<string, Player>();
  const activeKboByNameYear = new Map<string, Player>();
  const activeKboNames = new Set<string>();

  for (const p of Object.values(career.players ?? {})) {
    if (p.rosterTier === '은퇴' || p.rosterTier === '해외이적' || p.rosterTier === '제외후보') continue;
    if (p.permanentId) activeKboByPerm.set(p.permanentId, p);
    if (p.birthYear) activeKboByNameYear.set(`${p.name}|${p.birthYear}`, p);
    activeKboNames.add(p.name);
  }

  let cleaned = 0;
  for (const ov of state.overseasPlayers) {
    if (ov.status === 'KBO복귀완료' || ov.status === '은퇴') continue;
    const matched =
      (ov.sourceKboPlayerId &&
        career.players[ov.sourceKboPlayerId] &&
        career.players[ov.sourceKboPlayerId].rosterTier !== '해외이적' &&
        career.players[ov.sourceKboPlayerId].rosterTier !== '은퇴' &&
        career.players[ov.sourceKboPlayerId].rosterTier !== '제외후보'
        ? career.players[ov.sourceKboPlayerId]
        : undefined) ??
      activeKboByPerm.get(ov.permanentId) ??
      activeKboByNameYear.get(`${ov.name}|${ov.birthYear}`);

    if (matched) {
      ov.status = 'KBO복귀완료';
      ov.league = 'FA/방출';
      ov.sourceKboPlayerId = matched.id;
      cleaned += 1;
    }
  }

  if (career.overseasReturnPool && career.overseasReturnPool.length > 0) {
    const before = career.overseasReturnPool.length;
    const ovByName = new Map<string, OverseasPlayerRecord[]>();
    for (const ov of state.overseasPlayers) {
      const list = ovByName.get(ov.name) ?? [];
      list.push(ov);
      ovByName.set(ov.name, list);
    }
    career.overseasReturnPool = career.overseasReturnPool.filter((cand) => {
      if (cand.signed) return true;
      const matchedOv = (ovByName.get(cand.playerName) ?? []).find(
        (ov) => !cand.originalKboTeamId || ov.originalKboTeamId === cand.originalKboTeamId
      );
      if (matchedOv) {
        if (matchedOv.status === 'KBO복귀완료') return false;
        if (activeKboByPerm.has(matchedOv.permanentId)) return false;
        if (activeKboByNameYear.has(`${matchedOv.name}|${matchedOv.birthYear}`)) return false;
        return true;
      }
      const candBirthYear = career.season - cand.age;
      if (activeKboByNameYear.has(`${cand.playerName}|${candBirthYear}`)) return false;
      if (activeKboByNameYear.has(`${cand.playerName}|${candBirthYear - 1}`)) return false;
      if (activeKboByNameYear.has(`${cand.playerName}|${candBirthYear + 1}`)) return false;
      return true;
    });
    if (career.overseasReturnPool.length !== before) cleaned += 1;
  }

  return cleaned;
}

/**
 * 해외 진출 선수가 KBO 구단으로 복귀할 때 소속팀·계약·1군 선수단 로스터·통산 경력·해외 상태를
 * 단일 트랜잭션으로 일괄 갱신하고 KBO↔해외 중복 등록을 차단한다.
 */
export function completeOverseasReturnToKboInPlace(
  career: CareerSave,
  ov: OverseasPlayerRecord,
  teamId: TeamId,
  opts: {
    years: number;
    annualBillion: number;
    signingBonusBillion?: number;
    isoDate: string;
    notePrefix?: string;
  }
): { player: Player; totalBillion: number } {
  const { years, annualBillion, isoDate } = opts;
  const signingBonusBillion =
    opts.signingBonusBillion ?? Number((annualBillion * 0.45).toFixed(1));
  const totalBillion = Number((annualBillion * years + signingBonusBillion).toFixed(1));
  const contractStartSeason =
    career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season
      ? career.season + 1
      : career.season;
  const refIso = isoDate || getCareerCurrentIsoDate(career);

  const existing =
    (ov.sourceKboPlayerId && career.players[ov.sourceKboPlayerId]) ||
    Object.values(career.players).find(
      (p) => p.permanentId === ov.permanentId || (p.name === ov.name && p.birthYear === ov.birthYear)
    );

  const departureSeason =
    ov.mlbDebutSeason ??
    (ov.seasonHistory.length > 0
      ? Math.min(...ov.seasonHistory.map((s) => s.season))
      : Math.max(2020, career.season - 2));

  const { clubName: prevClubLabel, league: prevLeagueLabel } = resolveLastRealOverseasClubAndLeague(ov);

  const extraRetiredNumbers = Array.from(
    new Set<number>([
      ...(career.leagueHistory?.retiredNumbers ?? [])
        .filter((r) => r.teamId === teamId)
        .map((r) => r.number),
      ...(career.retirementCeremonies ?? [])
        .filter((r) => r.teamId === teamId && r.numberRetired && typeof r.uniformNumber === 'number')
        .map((r) => r.uniformNumber!),
    ])
  );

  const dateIsoNow = getCareerCurrentIsoDate(career);
  const { maxRegistered: max1stReg, maxGameDayActive: max1stActive } = getKboFirstTeamLimits(career, dateIsoNow);
  const cur1stPlayers = Object.values(career.players).filter(
    (pl) => pl.teamId === teamId && pl.rosterTier === '1군' && pl.id !== existing?.id
  );
  const canJoinFirstTeam = cur1stPlayers.length < max1stReg;
  const canBeGameDayActive =
    canJoinFirstTeam && cur1stPlayers.filter((pl) => pl.gameDayActive).length < max1stActive;

  let player: Player;
  if (existing) {
    if (existing.rosterTier === '해외이적' && career.phase !== 'OFFSEASON') {
      resetPlayerSeasonStatsInPlace(existing);
    }
    existing.teamId = teamId;
    existing.formerTeamId = undefined;
    existing.rosterTier = canJoinFirstTeam ? '1군' : '2군';
    existing.gameDayActive = canBeGameDayActive;
    existing.isReserveListed = true;
    if (existing.uniformNumber === undefined) {
      existing.uniformNumber = allocateTeamUniformNumber(
        career.players,
        teamId,
        false,
        undefined,
        extraRetiredNumbers
      );
    }
    ensurePlayerUniformNumberUniqueInPlace(career.players, existing, extraRetiredNumbers);
    existing.birthDate = existing.birthDate ?? ov.birthDate ?? null;
    existing.birthYear = existing.birthYear ?? ov.birthYear;
    existing.age = ov.age;
    existing.ability = ov.ability;
    existing.potential = Math.max(existing.potential, ov.potential);
    existing.previousLeagueClub = `${prevLeagueLabel} ${prevClubLabel}`;
    if (ov.militaryStatus === '면제' && existing.militaryStatus !== '군필' && existing.militaryStatus !== '예술·체육요원') {
      existing.militaryStatus = '면제';
      if (ov.militaryNote) existing.militaryNote = ov.militaryNote;
    } else if (ov.militaryStatus === '군필') {
      existing.militaryStatus = '군필';
      if (ov.militaryNote) existing.militaryNote = ov.militaryNote;
    } else if (!existing.militaryStatus && ov.militaryStatus) {
      existing.militaryStatus = ov.militaryStatus === '복무중' ? '복무 중' : ov.militaryStatus;
      if (ov.militaryNote) existing.militaryNote = ov.militaryNote;
    }
    existing.contract = {
      status: '확정',
      currency: 'KRW',
      years,
      yearsRemaining: years,
      startSeason: contractStartSeason,
      endSeason: contractStartSeason + years - 1,
      annualSalary: annualBillion,
      signingBonus: signingBonusBillion,
      totalValue: totalBillion,
      note: `${contractStartSeason} ${opts.notePrefix ?? '해외파 원소속 복귀'} (${prevClubLabel} → ${KBO_TEAMS[teamId].shortName})`,
    };
    if (!existing.careerTeamHistory) existing.careerTeamHistory = [];
    if (
      (prevLeagueLabel === 'MLB' || Boolean(ov.mlbDebutSeason)) &&
      !existing.careerTeamHistory.some(isMlbHistoryEntry)
    ) {
      appendPlayerMlbHistoryInPlace(
        existing,
        prevClubLabel,
        departureSeason,
        Math.max(departureSeason, career.season - 1),
        'APB/마이너 활약'
      );
    }
    syncOverseasClubsIntoCareerHistoryInPlace(existing.careerTeamHistory, ov, contractStartSeason);
    appendPlayerTeamHistoryInPlace(existing, teamId, contractStartSeason, '해외파 KBO 원소속 복귀');
    player = existing;
  } else {
    const pid = `${teamId}-RET-${ov.permanentId}`;
    const realProf = findRealPlayerClubProfile(ov.name, ov.originalKboTeamId ?? teamId);
    const hasStructuredOverseasStints =
      ov.seasonHistory.length > 0 || (ov.transferHistory?.length ?? 0) > 0;
    const baseHistory: PlayerTeamHistoryEntry[] = realProf
      ? realProf.history.map((h) => ({ ...h, league: h.league ?? (h.teamId ? 'KBO' : undefined) }))
      : [
          ...(ov.originalKboTeamId
            ? [
                {
                  teamLabel: KBO_TEAMS[ov.originalKboTeamId].name,
                  teamId: ov.originalKboTeamId,
                  league: 'KBO' as const,
                  fromSeason: Math.max(2012, departureSeason - 5),
                  toSeason: Math.max(2012, departureSeason - 1),
                },
              ]
            : []),
          ...(!hasStructuredOverseasStints
            ? [
                {
                  teamLabel: prevClubLabel,
                  league: prevLeagueLabel === 'MLB' || Boolean(ov.mlbDebutSeason) ? ('MLB' as const) : ('해외' as const),
                  mlbTeamName: prevLeagueLabel === 'MLB' || Boolean(ov.mlbDebutSeason) ? prevClubLabel : undefined,
                  fromSeason: departureSeason,
                  toSeason: Math.max(departureSeason, career.season - 1),
                  note: `${prevLeagueLabel} 진출`,
                },
              ]
            : []),
        ];
    // 시뮬레이션 중 거친 MLB/마이너 타 구단 이적 경력 모두 병합
    syncOverseasClubsIntoCareerHistoryInPlace(baseHistory, ov, contractStartSeason);
    const lastHist = baseHistory[baseHistory.length - 1];
    if (lastHist && !lastHist.toSeason) {
      lastHist.toSeason = Math.max(lastHist.fromSeason, contractStartSeason - 1);
    }
    baseHistory.push({
      teamLabel: KBO_TEAMS[teamId].name,
      teamId,
      league: 'KBO',
      fromSeason: contractStartSeason,
      transferDate: refIso,
      moveType: '해외파 복귀',
      note: '해외파 KBO 원소속 복귀',
    });

    player = {
      id: pid,
      originType: ov.isVerifiedRealPlayer ? 'real' : 'virtual',
      permanentId: ov.permanentId,
      birthYear: ov.birthYear,
      birthDate: ov.birthDate ?? null,
      name: ov.name,
      teamId,
      category: '국내',
      nationality: '한국',
      militaryStatus:
        ov.militaryStatus === '복무중'
          ? '복무 중'
          : ov.militaryStatus ?? '미확인',
      militaryNote: ov.militaryNote,
      previousLeagueClub: `${prevLeagueLabel} ${prevClubLabel}`,
      role: ov.role,
      position: ov.position,
      pitchRole:
        ov.role === '투수'
          ? ov.position === 'SP'
            ? '선발'
            : ov.position === 'CL'
              ? '마무리'
              : '필승조'
          : undefined,
      age: ov.age,
      ability: ov.ability,
      potential: ov.potential,
      abilityStatus: '확정',
      form: 1,
      fatigue: 0,
      lastPitchedRound: 0,
      consecutiveAppearances: 0,
      rosterTier: canJoinFirstTeam ? '1군' : '2군',
      gameDayActive: canBeGameDayActive,
      uniformNumber: allocateTeamUniformNumber(
        career.players,
        teamId,
        false,
        undefined,
        extraRetiredNumbers
      ),
      isReserveListed: true,
      clubTenureSeasons: 1,
      contract: {
        status: '확정',
        currency: 'KRW',
        years,
        yearsRemaining: years,
        startSeason: contractStartSeason,
        endSeason: contractStartSeason + years - 1,
        annualSalary: annualBillion,
        signingBonus: signingBonusBillion,
        totalValue: totalBillion,
        note: `${contractStartSeason} ${opts.notePrefix ?? '해외파 원소속 복귀'} (${prevClubLabel})`,
      },
      injury: null,
      morale: '만족',
      trainingFocus: null,
      serviceYears: 7,
      seasonRatingDelta: 0,
      lastEvaluatedAtTeamGames: 0,
      careerTeamHistory: baseHistory,
      isOneClubMan:
        new Set(baseHistory.map((h) => h.teamId).filter((t): t is TeamId => Boolean(t))).size <= 1,
      stats: ov.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false),
      postseasonStats: ov.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false),
    };
    career.players[pid] = player;
    ensurePlayerUniformNumberUniqueInPlace(career.players, player, extraRetiredNumbers);
  }

  // 복귀 구단 1군 로스터(불펜/선발/벤치)에 자동 등록 (실제 1군 배정된 경우에만, 중복 추가 방지)
  const ts = career.teams[teamId];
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
        ts.benchOrder.push(player.id);
      }
    }
  }

  // 세부능력치(OVR/POT 재정렬 포함) 및 신인왕 자격(해외 프로 경력 제외) 즉시 동기화
  ensurePlayerOotpRatingsInPlace(player);
  reconcilePlayerOotpRatingsWithOvrPotInPlace(player);
  syncSeasonRookieEligibilityInPlace(career);

  // 해외파 상태 자동 종료 및 KBO 선수 연결
  ov.status = 'KBO복귀완료';
  ov.league = 'FA/방출';
  ov.sourceKboPlayerId = player.id;
  ov.transferHistory.unshift({
    date: refIso,
    season: career.season,
    eventType: 'KBO복귀',
    fromClub: prevClubLabel,
    toClub: KBO_TEAMS[teamId].name,
    fromLeague: prevLeagueLabel,
    note: `${KBO_TEAMS[teamId].name} ${years}년 총액 ${totalBillion}억 원 복귀 계약`,
  });

  if (career.overseasReturnPool) {
    const matchedCand = career.overseasReturnPool.find(
      (c) => (c.permanentId && c.permanentId === ov.permanentId) || c.playerName === ov.name
    );
    if (matchedCand) {
      matchedCand.signed = true;
      matchedCand.signedTeamId = teamId;
      matchedCand.signedSeason = contractStartSeason;
      matchedCand.signedDate = refIso;
      matchedCand.signedTotalBillion = totalBillion;
      matchedCand.signedYears = years;
    }
  }

  recordLeagueAcquisitionInPlace(
    career,
    {
      dedupeKey: `overseas-return-${contractStartSeason}-${ov.permanentId}-${teamId}`,
      season: contractStartSeason,
      date: refIso,
      category: 'FA',
      playerId: player.id,
      playerName: ov.name,
      position: ov.position,
      previousTeamLabel: `${prevLeagueLabel} ${prevClubLabel}`,
      acquiringTeamId: teamId,
      contractAmountLabel: `${years}년 ${totalBillion}억 원`,
      note: opts.notePrefix ?? '해외파 KBO 복귀',
    },
    { pushNewsAlert: false }
  );

  pushNewsSafe(career, {
    date: refIso,
    category: '이적·계약',
    headline: `[국내 복귀 확정] ${KBO_TEAMS[teamId].shortName}, 해외파 ${ov.name}과 ${years}년 ${totalBillion}억 원 복귀 계약`,
    body: `${prevClubLabel}(${prevLeagueLabel})에서 활약한 ${ov.name}(${ov.position}) 선수가 KBO 구단 ${KBO_TEAMS[teamId].name} 복귀 및 ${player.rosterTier === '1군' ? '1군 합류를 확정했습니다.' : '2군 등록 후 합류를 확정했습니다.'}`,
    teamId,
    isHighlight: true,
  });

  return { player, totalBillion };
}

/**
 * KBO 출신 해외 진출자(원소속 구단 복귀 대상) 국내 복귀 계약 처리
 */
export function signEligibleKboAlumniReturnee(
  career: CareerSave,
  permanentId: string
): { nextCareer: CareerSave; message: string } {
  const next = cloneCareerState(career);
  const state = ensureAmateurAndOverseasStateInPlace(next);
  const ov = state.overseasPlayers.find((o) => o.permanentId === permanentId);
  if (!ov) throw new Error('대상 해외파 선수를 찾을 수 없습니다.');

  const isoDate = getCurrentCareerDate(next).isoDate;
  const audit = evaluateOverseasReturnEligibility(ov, isoDate);
  if (!audit.canSignOriginalClub) {
    throw new Error(audit.reason);
  }
  // 포스팅·임의탈퇴 진출자는 원소속 구단 단독 복귀권 적용 / 해외 FA 진출자는 KBO 전 구단 자유 계약 허용
  const isOverseasFaOrigin = ov.originCategory === 'KBO출신(해외FA)';
  if (!isOverseasFaOrigin && ov.originalKboTeamId && ov.originalKboTeamId !== next.playerTeamId) {
    throw new Error(
      `포스팅 진출 선수 ${ov.name}의 KBO 원소속 구단은 ${KBO_TEAMS[ov.originalKboTeamId].name}입니다. 타 구단은 임의 영입할 수 없습니다.`
    );
  }

  const teamId = next.playerTeamId;
  const annualBillion = Number(Math.max(3.5, (ov.ability - 66) * 0.72).toFixed(1));
  const years = ov.age >= 35 ? (ov.ability >= 80 ? 2 : 1) : ov.age >= 34 ? 2 : 4;
  const signingBonusBillion = Number((annualBillion * 0.5).toFixed(1));
  if (
    next.finances.cashBalanceBillion !== null &&
    next.finances.cashBalanceBillion < signingBonusBillion
  ) {
    throw new Error(`해외 복귀 계약금(${signingBonusBillion}억 원)이 부족합니다.`);
  }
  if (next.finances.cashBalanceBillion !== null) {
    next.finances.cashBalanceBillion = Number(
      (next.finances.cashBalanceBillion - signingBonusBillion).toFixed(2)
    );
    next.finances.krwCashPaidBillion = Number(
      ((next.finances.krwCashPaidBillion ?? 0) + signingBonusBillion).toFixed(2)
    );
    next.finances.signingBonusPaidBillion = Number(
      ((next.finances.signingBonusPaidBillion ?? 0) + signingBonusBillion).toFixed(2)
    );
    next.finances.seasonExpenseBillion = Number(
      (next.finances.seasonExpenseBillion + signingBonusBillion).toFixed(2)
    );
  } else {
    next.finances.krwUnpaidBillion = Number(
      (next.finances.krwUnpaidBillion + signingBonusBillion).toFixed(2)
    );
    if (signingBonusBillion > 0) {
      next.finances.obligations = next.finances.obligations ?? [];
      next.finances.obligations.push({
        id: `ob-contract-bonus-returnee-${ov.permanentId}-${Date.now()}`,
        label: `${ov.name} 해외파 원소속 복귀 계약금 (${years}년)`,
        currency: 'KRW',
        amount: signingBonusBillion,
        paidAmount: 0,
      });
    }
  }

  const { totalBillion } = completeOverseasReturnToKboInPlace(next, ov, teamId, {
    years,
    annualBillion,
    signingBonusBillion,
    isoDate,
    notePrefix: '해외파 원소속 복귀',
  });

  next.updatedAt = new Date().toISOString();
  return {
    nextCareer: next,
    message: `${ov.name} 선수가 ${KBO_TEAMS[teamId].name}로 ${years}년 총 ${totalBillion}억 원에 복귀했습니다!`,
  };
}

// =============================================================================
// 2. BIWEEKLY & MONTHLY AUTOMATED UPDATE (OVERSEAS 6-TIER + AMATEUR TOURNAMENTS + MLB SCOUTING)
//    - 해외 리그 전체 경기 시뮬레이션 금지 -> 해외파 선수 성적 및 6단계 승격/강등만 경량 자동 산출
//    - 해외파 승격·강등·성적은 14일 주기로 overseasProgressionEngine에서 처리
// =============================================================================

function runScheduledAmateurTournamentInPlace(
  career: CareerSave,
  state: AmateurAndOverseasState,
  rng: SeededRng,
  monthNum: number,
  isoDate: string
): void {
  const dueSpecs = KOREAN_AMATEUR_TOURNAMENTS.filter((sp) => {
    const expectedId = `ama-tourn-${career.season}-${sp.key}`;
    return (
      sp.month === monthNum &&
      !state.tournamentResults.some(
        (r) =>
          r.id === expectedId ||
          (r.season === career.season &&
            (r.tournamentName === sp.name || r.tournamentName === `${career.season} ${sp.name}`))
      )
    );
  });

  for (const spec of dueSpecs) {
    const pool = state.prospects.filter(
      (p) =>
        p.schoolType === spec.category &&
        p.careerPath === '재학중' &&
        !p.draftedToTeamId
    );
    if (pool.length < 4) continue;

    // 1) 학교별 전력 정규화(유망주 인원수 단순 합산 방지) + 당해 시즌 연속 입상 피로도/전력노출 보정 + 단판 토너먼트 브래킷 시뮬레이션
    const bySchool = new Map<string, AmateurProspect[]>();
    for (const p of pool) {
      const list = bySchool.get(p.schoolName);
      if (list) list.push(p);
      else bySchool.set(p.schoolName, [p]);
    }

    const sameSeasonSameCat = state.tournamentResults.filter(
      (r) => r.season === career.season && r.category === spec.category
    );
    const prevTournament = sameSeasonSameCat[0];

    interface SchoolBracketNode {
      school: string;
      strength: number;
    }

    const schoolNodes: SchoolBracketNode[] = [];
    for (const [school, members] of bySchool.entries()) {
      const topTalents = [...members]
        .map((p) => p.ability * 0.6 + p.potential * 0.4)
        .sort((a, b) => b - a)
        .slice(0, 3);
      const avgTopTalent =
        topTalents.reduce((acc, v) => acc + v, 0) / Math.max(1, topTalents.length);
      // 학교별 유망주 수 차이에 의한 과도한 편향 방지 (상한 +2.5)
      const depthEdge = Math.min(2.5, Math.max(0, members.length - 1) * 0.8);

      const priorTitles = sameSeasonSameCat.filter((r) => r.championSchool === school).length;
      const priorRunnerUps = sameSeasonSameCat.filter((r) => r.runnerUpSchool === school).length;
      const wasPrevFinalist =
        prevTournament !== undefined &&
        (prevTournament.championSchool === school || prevTournament.runnerUpSchool === school);

      // 고교 투구수 제한·에이스 피로 누적 및 상대 전력 분석 반영
      const repeatFatiguePenalty =
        priorTitles * 5.5 + priorRunnerUps * 2.8 + (wasPrevFinalist ? 3.5 : 0);
      const tournForm = (rng.next() + rng.next() - 1) * 7.5;
      const strength =
        50 + (avgTopTalent - 62) * 0.35 + depthEdge - repeatFatiguePenalty + tournForm;

      schoolNodes.push({ school, strength });
    }

    // Fisher-Yates 셔플로 매 대회 대진표 추첨
    for (let i = schoolNodes.length - 1; i > 0; i -= 1) {
      const j = rng.int(0, i);
      [schoolNodes[i], schoolNodes[j]] = [schoolNodes[j], schoolNodes[i]];
    }

    const playMatch = (a: SchoolBracketNode, b: SchoolBracketNode): [SchoolBracketNode, SchoolBracketNode] => {
      const winProbA = 1 / (1 + Math.exp(-(a.strength - b.strength) / 11));
      return rng.next() < winProbA ? [a, b] : [b, a];
    };

    let championSchool = spec.category === '고교' ? '덕수고' : '연세대';
    let runnerUpSchool = spec.category === '고교' ? '서울고' : '고려대';

    if (schoolNodes.length >= 2) {
      let round = [...schoolNodes];
      // 2의 거듭제곱(최대 16강)으로 맞추는 1회전(예선) 진행
      let targetPower = 2;
      while (targetPower * 2 <= round.length && targetPower * 2 <= 16) {
        targetPower *= 2;
      }
      if (round.length > targetPower) {
        const playInMatches = round.length - targetPower;
        const nextRound: SchoolBracketNode[] = [];
        for (let i = 0; i < playInMatches; i += 1) {
          const [w] = playMatch(round[i * 2], round[i * 2 + 1]);
          nextRound.push(w);
        }
        for (let i = playInMatches * 2; i < round.length; i += 1) {
          nextRound.push(round[i]);
        }
        round = nextRound;
      }

      // 16강 → 8강 → 4강 → 결승 단판 토너먼트
      while (round.length > 2) {
        const nextRound: SchoolBracketNode[] = [];
        for (let i = 0; i < round.length; i += 2) {
          if (i + 1 < round.length) {
            const [w] = playMatch(round[i], round[i + 1]);
            nextRound.push(w);
          } else {
            nextRound.push(round[i]);
          }
        }
        round = nextRound;
      }

      const [champ, runnerUp] = playMatch(round[0], round[1]);
      championSchool = champ.school;
      runnerUpSchool = runnerUp.school;
    } else if (schoolNodes.length === 1) {
      championSchool = schoolNodes[0].school;
      const fallbackPool = spec.category === '고교' ? KOREAN_HIGH_SCHOOLS : KOREAN_UNIVERSITIES;
      runnerUpSchool =
        fallbackPool.find((s) => s !== championSchool) ?? runnerUpSchool;
    }

    // 2) 대회 참가 선수별 단일 대회 활약도 산출 및 시즌 성적 갱신
    const standouts: AmateurProspect[] = [];
    const tournMvpScoreMap = new Map<string, number>();

    for (const p of pool) {
      const isFinalist = p.schoolName === championSchool || p.schoolName === runnerUpSchool;
      const playedG = isFinalist ? rng.int(4, 6) : rng.int(1, 4);
      p.seasonG += playedG;

      const tournRoll = rng.int(-6, 12);
      const perfBoost =
        (p.schoolName === championSchool ? 5 : p.schoolName === runnerUpSchool ? 3 : 0) +
        tournRoll;

      const priorMvpCount = sameSeasonSameCat.filter(
        (r) => r.mvpPermanentId === p.permanentId
      ).length;
      const gradeBonus = p.grade >= 3 ? 2.5 : p.grade === 2 ? 1.0 : -1.5;
      const tournMvpScore =
        perfBoost * 2.2 +
        (p.ability - 50) * 0.35 +
        (p.potential - 70) * 0.15 +
        gradeBonus +
        rng.next() * 8 -
        priorMvpCount * 14;
      tournMvpScoreMap.set(p.permanentId, tournMvpScore);

      if (p.role === '타자') {
        const avg = Number(Math.max(0.21, Math.min(0.46, 0.275 + (p.ability - 54) * 0.0045 + perfBoost * 0.003)).toFixed(3));
        const hr = (p.battingLine?.hr ?? 0) + Math.max(0, Math.round((p.batPowerGrade ?? 68) / 38 + (perfBoost > 9 ? 1 : 0) - rng.next() * 1.4));
        const rbi = (p.battingLine?.rbi ?? 0) + Math.max(1, Math.round(playedG * (0.65 + avg)));
        const sb = (p.battingLine?.sb ?? 0) + rng.int(0, 3);
        const ops = Number(Math.min(1.25, avg * 2.55 + hr * 0.025 + 0.08).toFixed(3));
        p.battingLine = { avg, hr, rbi, sb, ops };
        p.seasonStatSummary = `${p.seasonG}G 타율 ${avg.toFixed(3)} ${hr}홈런 ${rbi}타점 OPS ${ops.toFixed(3)}`;
      } else {
        const addIp = Number((playedG * (2.6 + rng.next() * 2.2)).toFixed(1));
        const ip = Number(((p.pitchingLine?.ip ?? 0) + addIp).toFixed(1));
        const era = Number(Math.max(0.75, Math.min(5.2, 2.85 - (p.ability - 56) * 0.075 - perfBoost * 0.04)).toFixed(2));
        const w = (p.pitchingLine?.w ?? 0) + (perfBoost >= 8 ? 2 : perfBoost >= 2 ? 1 : 0);
        const l = (p.pitchingLine?.l ?? 0) + (perfBoost < 0 ? 1 : 0);
        const so = (p.pitchingLine?.so ?? 0) + Math.round(addIp * (1.05 + (p.potential - 75) * 0.015));
        p.pitchingLine = { w, l, era, ip, so };
        p.seasonStatSummary = `${p.seasonG}G ${w}승 ${l}패 ERA ${era.toFixed(2)} ${ip}IP ${so}K${p.fastballKmh ? ` (최고 ${p.fastballKmh}km/h)` : ''}`;
      }

      if (perfBoost >= 10) {
        standouts.push(p);
        const amateurOvrCap = p.schoolType === '고교' ? 58 : 60;
        p.ability = Math.min(amateurOvrCap, p.potential - 1, p.ability + 1);
        // Tournament breakout raises MLB interest for high-ceiling prospects
        if (p.potential >= 83 && p.overseasStatus !== '계약확정') {
          p.overseasInterestLevel = Math.min(98, p.overseasInterestLevel + Math.round(6 * spec.importanceWeight));
          p.youthIntlNote = `${spec.name} 맹활약으로 스카우트 평가 상승`;
        }
      }
    }

    // 3) 우승팀 소속 선수 중 '이번 대회 실제 활약 점수' 기반으로 MVP 선정 (동일 선수 독식 방지)
    const mvpPool = [...pool.filter((p) => p.schoolName === championSchool)].sort(
      (a, b) =>
        (tournMvpScoreMap.get(b.permanentId) ?? 0) -
        (tournMvpScoreMap.get(a.permanentId) ?? 0)
    );
    const mvp = mvpPool[0] ?? pool[0];

    standouts.sort(
      (a, b) =>
        (tournMvpScoreMap.get(b.permanentId) ?? 0) -
        (tournMvpScoreMap.get(a.permanentId) ?? 0)
    );

    const res: AmateurTournamentResult = {
      id: `ama-tourn-${career.season}-${spec.key}`,
      season: career.season,
      month: monthNum,
      category: spec.category,
      tournamentName: `${career.season} ${spec.name}`,
      championSchool,
      runnerUpSchool,
      mvpPermanentId: mvp.permanentId,
      mvpName: mvp.name,
      mvpSchool: mvp.schoolName,
      mvpPosition: mvp.position,
      mvpStatLine: mvp.seasonStatSummary,
      standoutProspectIds: standouts.slice(0, 5).map((s) => s.permanentId),
      summary: `${championSchool} 우승(준우승 ${runnerUpSchool}) · 대회 MVP ${mvp.name}(${mvp.schoolName} ${mvp.grade}학년 · ${mvp.position}) — ${mvp.seasonStatSummary}`,
    };

    state.tournamentResults.unshift(res);
    pushNewsSafe(career, {
      date: isoDate,
      category: '수상·이달의선수',
      headline: `[${spec.category}야구] ${championSchool}, ${career.season} ${spec.name} 우승 · MVP ${mvp.name}`,
      body: `${res.summary}. 주요 활약을 펼친 유망주들의 KBO 드래프트 예상 순위와 해외 스카우팅 평가가 갱신되었습니다.`,
    });
  }
}

function processMlbAmateurScoutingAndSigningsInPlace(
  career: CareerSave,
  state: AmateurAndOverseasState,
  rng: SeededRng,
  monthNum: number,
  isoDate: string
): void {
  const signedCount = state.overseasAmateurSigningsBySeason[career.season] ?? 0;
  // 연간 고교·대학 아마추어 MLB 직행은 기본 최대 1명 (잠재력 92+ 세대급 유망주가 겹친 해에만 예외적으로 최대 2명)
  const baseMaxAnnualSignings = 1;

  const candidates = state.prospects
    .filter(
      (p) =>
        p.careerPath === '재학중' &&
        !p.draftedToTeamId &&
        p.overseasStatus !== '계약확정' &&
        p.potential >= 87 &&
        ((p.schoolType === '고교' && p.grade === 3) || (p.schoolType === '대학' && p.grade >= 3))
    )
    .sort((a, b) => b.overseasInterestLevel + b.potential - (a.overseasInterestLevel + a.potential));

  let currentSigned = signedCount;

  for (const p of candidates.slice(0, 6)) {
    // Advance MLB club interest smoothly based on ability, potential, age, and international youth performance
    const boost = rng.int(-3, 5) + (p.fastballKmh && p.fastballKmh >= 153 ? 3 : 0);
    p.overseasInterestLevel = Math.max(0, Math.min(99, p.overseasInterestLevel + boost));

    if (p.interestedMlbClubs.length === 0 && p.overseasInterestLevel >= 52) {
      const club = rng.pick(
        state.mlbClubBudgets.filter(
          (b) => b.remainingBonusPoolUsd >= 400000 && (b.focusRole === '균형' || b.focusRole === p.role)
        )
      ) ?? state.mlbClubBudgets[0];
      p.interestedMlbClubs.push({
        clubName: club.clubName,
        interestScore: p.overseasInterestLevel,
        offeredBonusUsd: Math.min(club.remainingBonusPoolUsd, Math.round((300000 + (p.potential - 85) * 140000) / 10000) * 10000),
      });
    }

    const topOffer = p.interestedMlbClubs.sort((a, b) => b.offeredBonusUsd - a.offeredBonusUsd)[0];
    if (!topOffer) continue;

    // Status progression: 없음 -> 관심 -> 협상 -> 계약임박 -> 계약확정
    // 계약 확정 전에는 신인 후보에서 임의로 삭제하지 않음!
    if (p.overseasInterestLevel >= 84 && p.playerOverseasDesire >= 74 && monthNum >= 6) {
      p.overseasStatus = '계약임박';
    } else if (p.overseasInterestLevel >= 66 && p.playerOverseasDesire >= 58) {
      p.overseasStatus = '협상';
    } else if (p.overseasInterestLevel >= 46) {
      p.overseasStatus = '관심';
    }

    // Attempt final signing ONLY in Jul-Aug (before KBO draft), within realistic 0~1(2) annual cap, MLB age >= 17 & guardian consent met
    const meetsLegalAge = p.age >= 17 && (p.age >= 19 || p.guardianConsentReady);
    const clubBudget = state.mlbClubBudgets.find((b) => b.clubName === topOffer.clubName);
    const hasBudget = Boolean(clubBudget && clubBudget.remainingBonusPoolUsd >= topOffer.offeredBonusUsd);
    const maxAnnualForProspect = p.potential >= 92 ? 2 : baseMaxAnnualSignings;
    const domesticPreferencePenalty = p.projectedDraftRank <= 5 ? 0.24 : 0.14;
    const signProb = Math.min(
      0.38,
      (p.playerOverseasDesire / 100) * 0.36 +
        (topOffer.offeredBonusUsd >= 1100000 ? 0.16 : 0.06) -
        domesticPreferencePenalty
    );

    if (
      p.overseasStatus === '계약임박' &&
      monthNum >= 7 &&
      monthNum <= 8 &&
      currentSigned < maxAnnualForProspect &&
      meetsLegalAge &&
      hasBudget &&
      rng.next() < Math.max(0.04, signProb)
    ) {
      // Finalize MLB International Amateur Contract!
      p.overseasStatus = '계약확정';
      p.careerPath = '해외프로계약';
      p.signedMlbClub = topOffer.clubName;
      p.signedBonusUsd = topOffer.offeredBonusUsd;
      p.signedSeason = career.season;
      if (clubBudget) {
        clubBudget.remainingBonusPoolUsd = Math.max(0, clubBudget.remainingBonusPoolUsd - topOffer.offeredBonusUsd);
      }
      currentSigned += 1;
      state.overseasAmateurSigningsBySeason[career.season] = currentSigned;

      // Remove from upcoming KBO draft candidates ONLY IF draft has not started picks yet
      if (!career.draftState.completed && career.draftState.picks.length === 0) {
        career.draftState.candidates = career.draftState.candidates.filter(
          (c) => c.permanentId !== p.permanentId
        );
      }

      // Create OverseasPlayerRecord preserving the EXACT permanentId (never duplicate!)
      if (!state.overseasPlayers.some((o) => o.permanentId === p.permanentId)) {
        const startCfg = determineInitialOverseasLeague({
          originCategory: '아마추어직행',
          age: p.age,
          ability: p.ability,
          potential: p.potential,
          schoolType: p.schoolType,
          clubName: topOffer.clubName,
        });
        const createdOv: OverseasPlayerRecord = {
          permanentId: p.permanentId,
          name: p.name,
          birthYear: p.birthYear,
          birthDate: p.birthDate,
          age: p.age,
          militaryStatus: '미필',
          militaryNote: '아마추어 해외 직행 (미필)',
          role: p.role,
          position: p.position,
          ability: p.ability,
          potential: p.potential,
          originCategory: '아마추어직행',
          originalKboTeamId: null,
          league: startCfg.league,
          clubName: topOffer.clubName,
          contractYearsRemaining: 6,
          annualSalaryUsdThousands: 75,
          signingBonusUsd: topOffer.offeredBonusUsd,
          contractType: startCfg.contractType,
          minorOptionsRemaining: startCfg.minorOptionsRemaining,
          rosterCompetition: startCfg.rosterCompetition,
          status: '현역',
          returnRestrictionActive: false,
          returnRestrictionNote: `아마추어 해외 직행 (${p.schoolName} → ${topOffer.clubName}) — 해외 계약 종료 후 KBO 규약 제107조 2년 제한 적용`,
          currentSeasonStats: {
            season: career.season,
            league: startCfg.league,
            clubName: topOffer.clubName,
            g: 0,
            ...(p.role === '타자'
              ? { pa: 0, ab: 0, avg: 0, obp: 0, h: 0, hr: 0, rbi: 0, sb: 0, ops: 0 }
              : { w: 0, l: 0, era: 0, whip: 0, ip: 0, so: 0, hld: 0, sv: 0 }),
          },
          seasonHistory: [],
          transferHistory: [
            {
              date: isoDate,
              season: career.season,
              eventType: '계약',
              fromClub: p.schoolName,
              toClub: `${topOffer.clubName} (${startCfg.league})`,
              toLeague: startCfg.league,
              note: `APB 국제 아마추어 계약 확정 (${startCfg.league} 시작 · 계약금 $${topOffer.offeredBonusUsd.toLocaleString()})`,
            },
          ],
        };
        ensureOverseasProgressionFieldsInPlace(createdOv, career.season);
        state.overseasPlayers.unshift(createdOv);
      }

      pushNewsSafe(career, {
        date: isoDate,
        category: 'MLB소식',
        headline: `[해외 직행 확정] ${p.schoolName} ${p.name}(${p.position}), ${topOffer.clubName}과 $${Math.round(topOffer.offeredBonusUsd / 10000)}만 달러 계약`,
        body: `초고교급/대어급 유망주 ${p.name}(${p.schoolName} ${p.grade}학년 · 잠재 ${p.potential})이 APB ${topOffer.clubName}과 국제 아마추어 계약을 확정해 ${career.season} KBO 신인 드래프트 대상에서 제외됐습니다. (고유 ID ${p.permanentId} 유지)`,
        isHighlight: true,
      });
    }
  }
}

/**
 * 아마추어 해외 직행 선수의 2년 유예기간 중 병역 의무 이행(현역·사회복무요원 입대 및 전역) 자동 처리
 */
function processOverseasReturneeMilitaryObligationInPlace(
  career: CareerSave,
  state: AmateurAndOverseasState,
  rng: SeededRng,
  isoDate: string
): void {
  const season = Number(isoDate.slice(0, 4)) || career.season;
  for (const ov of state.overseasPlayers) {
    if (ov.status === '은퇴' || ov.status === 'KBO복귀완료') continue;
    if (ov.originCategory !== '아마추어직행') continue;

    // 1) 유예기간 중 병역 복무 완료(전역) 판정
    if (
      ov.militaryStatus === '복무중' &&
      ov.militaryServiceEndDate &&
      compareIsoDate(isoDate, ov.militaryServiceEndDate) >= 0
    ) {
      const srvType = ov.militaryServiceType ?? '현역';
      ov.militaryStatus = '군필';
      ov.militaryNote = `KBO 복귀 유예기간 중 ${srvType} 병역 의무 이행 완료 (${ov.militaryServiceEndDate} 전역)`;
      ov.transferHistory.unshift({
        date: ov.militaryServiceEndDate,
        season,
        eventType: '병역전역',
        fromClub: `${srvType} 복무`,
        toClub: '병역 의무 해결 (군필)',
        note: `유예기간 중 ${srvType} 병역 의무 이행 완료 — KBO 신인 드래프트 참가 병역 요건 충족`,
      });
      pushNewsSafe(career, {
        date: isoDate,
        category: '국제·병역',
        headline: `[병역 의무 해결] 해외 직행파 ${ov.name}, ${srvType} 전역 — KBO 신인 드래프트 참가 자격 요건 충족`,
        body: `${ov.name}(${ov.position} · 만 ${ov.age}세) 선수가 2년 유예기간 중 ${srvType} 병역 의무를 마치고 전역했습니다. 유예기간 만료 시 KBO 신인 드래프트 참가가 가능합니다.`,
        isHighlight: true,
      });
      continue;
    }

    // 2) 해외 계약 종료(방출대기)된 미필 해외 직행 선수는 KBO 복귀를 위해 유예기간 중 현역/사회복무요원 입대
    if (
      ov.status === '방출대기' &&
      ov.overseasContractEndDate &&
      (!ov.militaryStatus || ov.militaryStatus === '미필')
    ) {
      const startIso =
        compareIsoDate(isoDate, ov.overseasContractEndDate) >= 0
          ? isoDate
          : ov.overseasContractEndDate;
      const srvType: '현역' | '사회복무요원' = rng.next() < 0.65 ? '현역' : '사회복무요원';
      const serviceMonths = srvType === '현역' ? 18 : 21;
      const endIso = addMonthsIso(startIso, serviceMonths);
      ov.militaryStatus = '복무중';
      ov.militaryServiceType = srvType;
      ov.militaryServiceStartDate = startIso;
      ov.militaryServiceEndDate = endIso;
      ov.militaryNote = `KBO 복귀 유예기간 중 ${srvType} 복무 중 (${startIso} 입대 · ${endIso} 전역 예정)`;
      ov.transferHistory.unshift({
        date: startIso,
        season,
        eventType: '병역입대',
        fromClub: 'FA/방출 (국외 체류 연기 종료)',
        toClub: `${srvType} 복무`,
        note: `KBO 복귀를 위해 2년 유예기간 내 ${srvType} 병역 의무 이행 개시 (전역 예정 ${endIso})`,
      });
      pushNewsSafe(career, {
        date: isoDate,
        category: '국제·병역',
        headline: `[병역 의무 이행] 해외 직행파 ${ov.name}, KBO 복귀 유예기간 중 ${srvType} 입대`,
        body: `해외 계약을 종료한 ${ov.name}(${ov.position} · 만 ${ov.age}세) 선수가 KBO 복귀 요건을 충족하기 위해 2년 유예기간 동안 ${srvType} 병역 의무를 이행합니다. (전역 예정 ${endIso})`,
        isHighlight: true,
      });
    }
  }
}

/**
 * 시리즈 종료 시 호출되는 월별 자동 처리 진입점 (동일 월 중복 실행 차단)
 */
export function processMonthlyAmateurAndOverseasInPlace(
  career: CareerSave,
  rng: SeededRng,
  isoDate: string
): void {
  const state = ensureAmateurAndOverseasStateInPlace(career);
  // 14일 주기 MLB/마이너리그 6단계 자동 성적·승격·강등·재활·트레이드 처리
  processBiweeklyOverseasProgressionInPlace(career, rng, isoDate);

  const monthKey = isoDate.slice(0, 7); // YYYY-MM
  const monthNum = Number(isoDate.slice(5, 7)) || 4;
  if (state.lastMonthlyProcessedKey === monthKey) return;
  state.lastMonthlyProcessedKey = monthKey;

  // 1.5) 해외 직행 유예기간 중 병역 의무 이행(입대/전역) 자동 갱신
  processOverseasReturneeMilitaryObligationInPlace(career, state, rng, isoDate);

  // 2) 고교·대학 전국대회 자동 진행 및 스카우팅 갱신
  runScheduledAmateurTournamentInPlace(career, state, rng, monthNum, isoDate);

  // 3) MLB 30개 구단 해외 아마추어 스카우팅 및 계약 확정 (연 0~3명)
  processMlbAmateurScoutingAndSigningsInPlace(career, state, rng, monthNum, isoDate);

  // 4) 드래프트 예상 순위 갱신 + 고교/대학 최대어·초청명단 및 해외파 국내 복귀설 갱신 (#16, #21)
  recomputeProjectedDraftRanksInPlace(state, career.season);
  selectAnnualTopAmateurProspectsInPlace(career, monthNum === 8);
  generateOverseasReturnRumorsInPlace(career);
}

// =============================================================================
// 3. ROOKIE DRAFT INTEGRATION (150-PLAYER POOL, ZERO DUPLICATES, NO MID-DRAFT REGEN)
// =============================================================================

export function integrateAmateurAndOverseasIntoDraftCandidates(
  career: CareerSave,
  baseCandidates: DraftCandidate[],
  season: number
): DraftCandidate[] {
  const state = ensureAmateurAndOverseasStateInPlace(career);
  const usedPermIds = new Set<string>();
  const usedTuples = new Set<string>();
  const merged: DraftCandidate[] = [];
  let nextId = 1;

  // 1) Auto-enroll eligible amateur-direct overseas returnees who cleared Article 107 (2yr grace) + military duty
  const seasonRefDate = `${season}-04-01`;
  const currentIso = getCurrentCareerDate(career).isoDate;
  for (const ov of state.overseasPlayers) {
    if (ov.originCategory !== '아마추어직행') continue;
    if (ov.status === 'KBO복귀완료' || ov.status === '은퇴') continue;
    const isReleasedOrPriorApplicant =
      ov.status === '방출대기' ||
      (ov.status === '국내복귀신청' &&
        Boolean(ov.draftApplication?.approved) &&
        (ov.draftApplication?.targetSeason ?? 0) < season);
    if (!isReleasedOrPriorApplicant) continue;
    const audit = evaluateOverseasReturnEligibility(ov, seasonRefDate);
    if (!audit.canApplyRookieDraft) continue;
    ov.status = '국내복귀신청';
    ov.draftApplication = {
      targetSeason: season,
      appliedDate: currentIso,
      eligibilityRefDate: seasonRefDate,
      applicationDeadlineDate: `${season - 1}-08-20`,
      approved: true,
      reviewReason: `${season} KBO 신인 드래프트 참가 자격 심사 통과 (2년 유예 만료 · 병역 의무 해결 · 기준일 ${seasonRefDate})`,
    };
  }

  // 1b) Approved overseas returnees applying for KBO Draft
  const approvedOverseas = state.overseasPlayers.filter(
    (ov) =>
      ov.originCategory === '아마추어직행' &&
      ov.status === '국내복귀신청' &&
      ov.draftApplication?.approved &&
      ov.draftApplication.targetSeason === season
  );

  for (const ov of approvedOverseas) {
    if (usedPermIds.has(ov.permanentId)) continue;
    usedPermIds.add(ov.permanentId);
    const ovSourcePlayer = ov.sourceKboPlayerId ? career.players[ov.sourceKboPlayerId] : undefined;
    const ovHand = resolveCandidateHandedness({
      permanentId: ov.permanentId,
      name: ov.name,
      birthYear: ov.birthYear,
      school: `${ov.clubName}(해외파복귀)`,
      role: ov.role,
      position: ov.position,
      throws: ovSourcePlayer?.throws,
      bats: ovSourcePlayer?.bats,
    });
    merged.push({
      id: nextId++,
      permanentId: ov.permanentId,
      birthYear: ov.birthYear,
      birthDate: ov.birthDate,
      throws: ovHand.throws,
      bats: ovHand.bats,
      name: ov.name,
      age: ov.age,
      originType: '독립리그',
      school: `${ov.clubName}(해외파복귀)`,
      role: ov.role,
      position: ov.position,
      ability: ov.ability,
      potential: ov.potential,
      scoutedAbility: Math.round(
        getFoggedRatingBounds(`${career.careerId}:draft-ov:${ov.permanentId}:ovr`, ov.ability, 4).midpoint
      ),
      scoutedPotential: Math.max(
        Math.round(
          getFoggedRatingBounds(`${career.careerId}:draft-ov:${ov.permanentId}:ovr`, ov.ability, 4).midpoint
        ),
        Math.round(
          getFoggedRatingBounds(`${career.careerId}:draft-ov:${ov.permanentId}:pot`, ov.potential, 5).midpoint
        )
      ),
      scoutAccuracy: '보통',
      scoutGrade: ov.ability >= 76 ? 'S' : ov.ability >= 70 ? 'A+' : 'A',
      scoutTag: '해외파 드래프트 복귀',
      amateurSummary: `해외파 복귀 (${ov.clubName} · ${ov.league}) — KBO 규약 제107조 심사 통과`,
      signingBonusBillion: Number(Math.max(1.0, (ov.ability - 62) * 0.22).toFixed(1)),
      isOverseasReturnee: true,
      overseasReturnNote: ov.draftApplication?.reviewReason,
    });
  }

  // 1c) 극희귀 투타겸업(이도류) 신인이 가상 드래프트 풀에서 생성된 경우 150명 상한에 밀리지 않도록 최우선 보존
  const rareTwoWayCandidates = baseCandidates.filter((c) => c.isTwoWay);
  for (const c of rareTwoWayCandidates) {
    const permId = c.permanentId ?? allocatePermanentPlayerId(career, 'KBO-AMA');
    if (usedPermIds.has(permId)) continue;
    const tuple = `${c.name}|${c.birthYear ?? season - c.age}|${c.school}`;
    if (usedTuples.has(tuple)) continue;
    usedPermIds.add(permId);
    usedTuples.add(tuple);
    merged.push({
      ...c,
      id: nextId++,
      permanentId: permId,
      birthYear: c.birthYear ?? season - c.age,
    });
  }

  // 2) Eligible HS 3학년 / College 4학년 (+ Early Draft 2학년) NOT signed abroad
  // 주의: season은 차기 입단 연도(예: 2028)일 수 있으므로 대학 3학년(draftEligibleSeason === career.season + 1)이 조기 편입되지 않도록
  //       고교 3학년 / 대학 4학년(또는 얼리드래프트 대상 / 현재 개최 연도 기준 자격자)만 엄격 선별
  const draftHoldSeason = Math.min(season, career.season);
  const eligibleAmateurs = state.prospects
    .filter(
      (p) =>
        p.overseasStatus !== '계약확정' &&
        p.careerPath !== '해외프로계약' &&
        p.careerPath !== '은퇴' &&
        !p.draftedToTeamId &&
        (p.schoolType === '고교'
          ? p.grade >= 3
          : p.grade >= 4 || p.isEarlyDraftEligible || p.draftEligibleSeason <= draftHoldSeason)
    )
    .sort((a, b) => a.projectedDraftRank - b.projectedDraftRank);

  for (const p of eligibleAmateurs) {
    if (merged.length >= 150) break;
    if (usedPermIds.has(p.permanentId)) continue;
    const tuple = `${p.name}|${p.birthYear}|${p.schoolName}`;
    if (usedTuples.has(tuple)) continue;
    usedPermIds.add(p.permanentId);
    usedTuples.add(tuple);

    const grade: DraftCandidate['scoutGrade'] =
      p.potential >= 88
        ? 'S'
        : p.potential >= 84
        ? 'A+'
        : p.potential >= 80
        ? 'A'
        : p.potential >= 76
        ? 'B+'
        : p.potential >= 72
        ? 'B'
        : 'C';

    // 아마추어 능력치 → KBO 입단 시점 프로 OVR 환산 (POT 유지 · 아마추어 DB 원본 값은 변경하지 않음)
    const entryOrigin = p.schoolType === '고교' ? ('고졸' as const) : ('대학' as const);
    const proEntryAbility = applyCollegeReadinessToEntryOvr(
      convertAmateurAbilityToProEntry(p.ability, entryOrigin),
      entryOrigin,
      p.potential
    );
    const amaScoutOvr = Math.round(
      getFoggedRatingBounds(`${career.careerId}:draft-ama:${p.permanentId}:ovr`, proEntryAbility, 4).midpoint
    );
    const amaScoutPot = Math.max(
      amaScoutOvr,
      Math.round(
        getFoggedRatingBounds(`${career.careerId}:draft-ama:${p.permanentId}:pot`, p.potential, 5).midpoint
      )
    );

    const amaHand = resolveCandidateHandedness({
      permanentId: p.permanentId,
      name: p.name,
      birthYear: p.birthYear,
      schoolName: p.schoolName,
      role: p.role,
      position: p.position,
      throws: p.throws,
      bats: p.bats,
    });

    merged.push({
      id: nextId++,
      permanentId: p.permanentId,
      birthYear: p.birthYear,
      birthDate: p.birthDate,
      throws: amaHand.throws,
      bats: amaHand.bats,
      name: p.name,
      age: p.schoolType === '고교' ? Math.max(18, p.age) : p.age,
      originType: p.schoolType === '고교' ? '고졸' : '대학',
      school: p.schoolName,
      role: p.role,
      position: p.position,
      ability: proEntryAbility,
      potential: p.potential,
      scoutedAbility: amaScoutOvr,
      scoutedPotential: amaScoutPot,
      scoutAccuracy: '보통',
      scoutGrade: grade,
      scoutTag: p.overseasStatus !== '없음' ? `APB ${p.overseasStatus}` : p.isEarlyDraftEligible ? '대학 얼리' : undefined,
      amateurSummary: `${p.schoolName} ${p.grade}학년 · ${p.seasonStatSummary}`,
      signingBonusBillion: Number(Math.max(0.3, Math.min(3.5, (p.potential - 72) * 0.16)).toFixed(1)),
    });
  }

  // 3) Top up from existing 150-player draft pool generator to keep full 150 candidates
  const signedAbroadIds = new Set(
    state.prospects.filter((p) => p.overseasStatus === '계약확정').map((p) => p.permanentId)
  );
  for (const c of baseCandidates) {
    if (merged.length >= 150) break;
    const permId = c.permanentId ?? allocatePermanentPlayerId(career, 'KBO-AMA');
    if (signedAbroadIds.has(permId) || usedPermIds.has(permId)) continue;
    const tuple = `${c.name}|${c.birthYear ?? season - c.age}|${c.school}`;
    if (usedTuples.has(tuple)) continue;
    usedPermIds.add(permId);
    usedTuples.add(tuple);
    merged.push({
      ...c,
      id: nextId++,
      permanentId: permId,
      birthYear: c.birthYear ?? season - c.age,
    });
  }

  return merged;
}

export function markAmateurOrOverseasDraftedInPlace(
  career: CareerSave,
  permanentId: string | undefined,
  teamId: TeamId,
  season: number
): void {
  if (!permanentId || !career.amateurAndOverseas) return;
  const state = career.amateurAndOverseas;
  const pr = state.prospects.find((p) => p.permanentId === permanentId);
  if (pr) {
    pr.careerPath = 'KBO드래프트참가';
    pr.draftedToTeamId = teamId;
    pr.draftedSeason = season;
  }
  const ov = state.overseasPlayers.find((o) => o.permanentId === permanentId);
  if (ov) {
    const draftEventYear = Math.min(career.season, season - 1);
    ov.status = 'KBO복귀완료';
    ov.transferHistory.unshift({
      date: `${draftEventYear}-09-15`,
      season,
      eventType: 'KBO복귀',
      fromClub: ov.clubName,
      toClub: KBO_TEAMS[teamId].name,
      note: `${season} KBO 신인 드래프트 ${KBO_TEAMS[teamId].shortName} 지명으로 국내 복귀 완료`,
    });
  }
}

// =============================================================================
// 4. SEASON TRANSITION (GRADE PROMOTION, CAREER PATHS, OVERSEAS AGING & RELEASES)
// =============================================================================

export function advanceAmateurAndOverseasSeasonInPlace(
  career: CareerSave,
  rng: SeededRng
): void {
  const state = ensureAmateurAndOverseasStateInPlace(career);
  const newSeason = career.season;
  const prevSeason = newSeason - 1;
  const isoDate = `${newSeason}-03-01`;

  // 1) Reset MLB 30-club bonus pools for new international signing period
  for (const club of state.mlbClubBudgets) {
    club.remainingBonusPoolUsd = club.maxBonusPoolUsd;
  }

  // 2) Advance Amateur Prospects (graduation paths, college entry preserving permanentId, grade promotion)
  const nextProspects: AmateurProspect[] = [];
  for (const p of state.prospects) {
    if (p.draftedToTeamId || p.careerPath === '해외프로계약' || p.careerPath === '은퇴') {
      continue; // Already entered KBO, overseas pro, or retired
    }

    syncEntityAgeInPlace(p, isoDate);
    p.seasonG = 0;
    p.seasonStatSummary = `${newSeason} 시즌 대기`;
    p.battingLine = undefined;
    p.pitchingLine = undefined;

    if (p.schoolType === '고교') {
      if (p.grade < 3) {
        p.grade = (p.grade + 1) as 1 | 2 | 3;
        p.ability = Math.min(58, p.potential - 4, p.ability + rng.int(1, 3));
        if (p.fastballKmh) p.fastballKmh = Number(Math.min(158, p.fastballKmh + rng.next() * 1.4).toFixed(1));
        nextProspects.push(p);
      } else {
        // 고교 3학년 미지명 졸업생 진로 선택 (국내대학진학은 동일 permanentId 유지!)
        const roll = rng.next();
        if (roll < 0.62) {
          p.schoolType = '대학';
          p.schoolName = rng.pick(KOREAN_UNIVERSITIES);
          p.grade = 1;
          p.careerPath = '재학중';
          p.draftEligibleSeason = newSeason + 3;
          p.isEarlyDraftEligible = false;
          p.ability = Math.min(59, p.potential - 4, p.ability + rng.int(1, 2));
          p.youthIntlNote = `${prevSeason} 고교 졸업 후 ${p.schoolName} 진학 (고유 ID 유지 · 차기 드래프트 재도전)`;
          nextProspects.push(p);
        } else if (roll < 0.72) {
          p.careerPath = '해외대학진학';
        } else if (roll < 0.88) {
          p.careerPath = '독립리그';
        } else {
          p.careerPath = '은퇴';
        }
      }
    } else {
      // 대학
      if (p.grade < 4) {
        p.grade = (p.grade + 1) as 1 | 2 | 3 | 4;
        p.ability = Math.min(60, p.potential - 3, p.ability + rng.int(1, 2));
        p.isEarlyDraftEligible = p.grade === 2 && p.potential >= 82;
        nextProspects.push(p);
      } else {
        // 대학 4학년 미지명 -> 독립리그 재도전 또는 은퇴
        p.careerPath = rng.next() < 0.55 ? '독립리그' : '은퇴';
      }
    }
  }

  // Add incoming fresh HS 1학년 (20명) & College 1학년 (8명) — 인원이 적은 학교 우선 보충으로 다년차 편중 방지
  const pickBalancedSchool = (schools: string[], schoolType: '고교' | '대학'): string => {
    const counts = new Map<string, number>();
    for (const s of schools) counts.set(s, 0);
    for (const p of nextProspects) {
      if (p.schoolType === schoolType && p.careerPath === '재학중' && !p.draftedToTeamId) {
        counts.set(p.schoolName, (counts.get(p.schoolName) ?? 0) + 1);
      }
    }
    const minCount = Math.min(...counts.values());
    const candidates = schools.filter((s) => (counts.get(s) ?? 0) <= minCount + 1);
    return rng.pick(candidates.length > 0 ? candidates : schools);
  };

  for (let i = 0; i < 20; i++) {
    const school = pickBalancedSchool(KOREAN_HIGH_SCHOOLS, '고교');
    nextProspects.push(generateVirtualAmateurProspect(career, rng, '고교', 1, newSeason, school));
  }
  for (let i = 0; i < 8; i++) {
    const school = pickBalancedSchool(KOREAN_UNIVERSITIES, '대학');
    nextProspects.push(generateVirtualAmateurProspect(career, rng, '대학', 1, newSeason, school));
  }
  state.prospects = nextProspects;
  recomputeProjectedDraftRanksInPlace(state, newSeason);

  // 3) Advance Overseas Players (evaluate previous season performance -> archive -> MLB trades, minor demotions, FA transfers, releases & KBO returns)
  const markOverseasReleased = (
    ov: OverseasPlayerRecord,
    endDate: string,
    reasonNote: string,
    headline: string,
    bodyPrefix: string
  ) => {
    const oldClub = ov.clubName;
    const oldLeague = normalizeOverseasLeagueLevel(ov.league);
    ov.league = 'FA/방출';
    ov.status = '방출대기';
    ov.contractYearsRemaining = 0;
    ov.overseasContractEndDate = endDate;
    if (ov.originCategory === '아마추어직행') {
      const eligDate = addYearsIso(endDate, 2);
      ov.domesticEligibleDate = eligDate;
      ov.returnRestrictionActive = compareIsoDate(isoDate, eligDate) < 0;
      ov.returnRestrictionNote = `해외 계약 종료(${endDate}) — KBO 규약 제107조 2년 제한 적용 (국내 계약·드래프트 가능일: ${eligDate})`;
    } else {
      ov.domesticEligibleDate = isoDate;
      ov.returnRestrictionActive = false;
      ov.returnRestrictionNote =
        ov.originCategory === 'KBO출신(해외FA)'
          ? `해외 계약 종료(${endDate}) — 해외 FA 진출자로 KBO 전 구단 자유 복귀 가능`
          : `해외 계약 종료(${endDate}) — 포스팅 원소속 구단(${ov.originalKboTeamId ? KBO_TEAMS[ov.originalKboTeamId].shortName : '자유'}) 단독 복귀 가능`;
    }
    ov.transferHistory.unshift({
      date: endDate,
      season: prevSeason,
      eventType: '방출',
      fromClub: oldClub === 'FA/방출' ? 'FA/방출' : `${oldClub} (${oldLeague})`,
      toClub: 'FA/방출',
      fromLeague: oldLeague,
      toLeague: 'FA/방출',
      note: `${reasonNote} (${ov.returnRestrictionNote})`,
    });
    pushNewsSafe(career, {
      date: isoDate,
      category: 'MLB소식',
      headline,
      body: `${bodyPrefix} ${ov.returnRestrictionNote}`,
      isHighlight: true,
    });
  };

  for (const ov of state.overseasPlayers) {
    if (ov.status === '은퇴' || ov.status === 'KBO복귀완료') continue;

    // 오프시즌(11~12월)에 차기 시즌(newSeason) 시작 계약으로 신규 MLB/해외 진출한 선수는
    // 데뷔 전 롤오버에서 계약 연수 차감·부진 누적·트레이드·방출을 건너뛰고 새 시즌 출전 준비만 수행
    const isUpcomingDebutSigning =
      (ov.contractStartSeason !== undefined && ov.contractStartSeason >= newSeason && (ov.currentSeasonStats?.g ?? 0) === 0) ||
      (ov.transferHistory?.[0]?.eventType === '계약' &&
        (ov.transferHistory[0].season ?? 0) >= newSeason &&
        (ov.currentSeasonStats?.g ?? 0) === 0);
    if (isUpcomingDebutSigning) {
      syncEntityAgeInPlace(ov, isoDate);
      if (ov.currentSeasonStats) {
        ov.currentSeasonStats.season = newSeason;
        ov.currentSeasonStats.league = ov.league;
        ov.currentSeasonStats.clubName = ov.clubName;
      }
      continue;
    }

    // 직전 시즌 성적 평가 (아카이브 전에 반드시 측정!)
    const prevEval = evaluateCompletedOverseasSeason(ov);
    const prevNormLeague = normalizeOverseasLeagueLevel(ov.league);

    if (
      prevEval.grade === '부진' ||
      prevEval.grade === '극심부진' ||
      (ov.originCategory !== '아마추어직행' &&
        prevNormLeague !== 'MLB' &&
        prevNormLeague !== 'FA/방출' &&
        prevEval.grade !== '호성적')
    ) {
      ov.slumpSeasonsCount = (ov.slumpSeasonsCount ?? 0) + 1;
    } else if (prevEval.playedMlb && (prevEval.grade === '호성적' || prevEval.grade === '무난')) {
      ov.slumpSeasonsCount = 0;
    }

    archiveOverseasSeasonByLevelInPlace(ov, newSeason);
    syncEntityAgeInPlace(ov, isoDate);

    // 성장 / 노쇠화 + 직전 시즌 활약도 반영
    if (ov.age <= 25 && ov.ability < ov.potential) {
      ov.ability = Math.min(ov.potential, ov.ability + rng.int(1, 4));
    } else if (ov.age >= 33) {
      ov.ability = Math.max(55, ov.ability - rng.int(1, 3));
    }
    if (prevEval.playedMlb && prevEval.grade === '호성적' && ov.age <= 31) {
      ov.ability = Math.min(ov.potential, ov.ability + 1);
    } else if (prevEval.grade === '극심부진') {
      ov.ability = Math.max(58, ov.ability - (ov.age >= 31 ? 2 : 1));
    }

    // Retirement check
    if (ov.age >= 39 || (ov.age >= 36 && ov.ability <= 64 && rng.next() < 0.45)) {
      ov.status = '은퇴';
      ov.transferHistory.unshift({
        date: isoDate,
        season: newSeason,
        eventType: '은퇴',
        fromClub: ov.clubName,
        toClub: '은퇴',
        note: `만 ${ov.age}세 해외 커리어 마감 및 현역 은퇴`,
      });
      pushNewsSafe(career, {
        date: isoDate,
        category: 'MLB소식',
        headline: `[해외파 은퇴] ${ov.name}(전 ${ov.clubName}), 현역 유니폼 벗는다`,
        body: `${ov.name}(${ov.age}세 · ${ov.position}) 선수가 해외 무대 여정을 마무리하고 은퇴를 선언했습니다.`,
      });
      continue;
    }

    // Contract countdown
    if (ov.contractYearsRemaining > 0) {
      ov.contractYearsRemaining = Math.max(0, ov.contractYearsRemaining - 1);
    }

    const endDate = `${prevSeason}-11-05`;

    // =========================================================================
    // PATH A: 계약 잔여 현역 선수 -> 부진 시 마이너 강등/논텐더/옵트아웃 + MLB 윈터미팅 트레이드
    // =========================================================================
    if (ov.contractYearsRemaining > 0 && ov.status === '현역' && ov.league !== 'FA/방출') {
      const curLv = normalizeOverseasLeagueLevel(ov.league);
      const isStrugglingMlb =
        curLv === 'MLB' &&
        (prevEval.grade === '극심부진' ||
          (prevEval.grade === '부진' &&
            ((ov.slumpSeasonsCount ?? 0) >= 2 || ov.rosterCompetition === '치열')));

      if (isStrugglingMlb) {
        const canOptionToAaa =
          (ov.minorOptionsRemaining ?? 0) > 0 || ov.contractType !== '메이저보장';
        if (canOptionToAaa) {
          if ((ov.minorOptionsRemaining ?? 0) > 0) {
            ov.minorOptionsRemaining = Math.max(0, (ov.minorOptionsRemaining ?? 1) - 1);
            ov.optionUsedSeason = newSeason;
          }
          ov.league = 'AAA';
          ov.daysAtCurrentLevel = 0;
          ov.seasonStatsByLevel = {
            AAA: {
              ...ov.currentSeasonStats,
              season: newSeason,
              league: 'AAA',
              clubName: ov.clubName,
              g: 0,
            },
          };
          ov.currentSeasonStats = { ...ov.seasonStatsByLevel.AAA! };
          ov.transferHistory.unshift({
            date: isoDate,
            season: newSeason,
            eventType: '강등',
            fromClub: `${ov.clubName} (APB)`,
            toClub: `${ov.clubName} (AAA)`,
            fromLeague: 'MLB',
            toLeague: 'AAA',
            note: `전 시즌 부진(${prevEval.summary}) 여파로 스프링캠프 마이너(AAA) 배정`,
          });
          pushNewsSafe(career, {
            date: isoDate,
            category: 'MLB소식',
            headline: `[마이너리그 배정] ${ov.name}(${ov.clubName}), 부진 여파로 AAA에서 시즌 출발`,
            body: `전 시즌 ${prevEval.summary}로 고전한 ${ov.name}(${ov.position}) 선수가 ${newSeason}시즌을 트리플A(AAA)에서 시작합니다.`,
            isHighlight: true,
          });
        } else if (
          !(ov.contractType === '메이저보장' && ov.contractYearsRemaining >= 2) &&
          ((ov.slumpSeasonsCount ?? 0) >= 2 ||
            (prevEval.grade === '극심부진' && ov.annualSalaryUsdThousands <= 9000 && rng.next() < 0.62))
        ) {
          markOverseasReleased(
            ov,
            endDate,
            `${ov.clubName} 성적 부진(${prevEval.summary}) 논텐더·방출`,
            `[APB 논텐더·방출] ${ov.name}(전 ${ov.clubName}), 성적 부진 결별 — KBO 복귀·타팀 이적 주목`,
            `전 시즌 ${prevEval.summary}로 부진했던 ${ov.name}(${ov.age}세 · ${ov.position}) 선수가 ${ov.clubName}와 결별했습니다.`
          );
        } else if (
          daysSinceJoinedOverseasClub(ov, isoDate) >= OVERSEAS_TRADE_COOLDOWN_DAYS &&
          rng.next() < 0.2
        ) {
          // 고액 보장 스타 부진 시 타 구단으로 분위기 쇄신 트레이드
          const destPool = MLB_30_CLUBS_SEED.filter((c) => c.clubName !== ov.clubName);
          const newClub = rng.pick(destPool).clubName;
          const oldClub = ov.clubName;
          executeMlbClubTransferInPlace(career, ov, rng, newClub, isoDate, {
            eventType: '트레이드',
            targetLeague: 'MLB',
            note: `전 시즌 부진(${prevEval.summary}) 후 ${oldClub} → ${newClub} 분위기 쇄신 트레이드`,
            headline: `[APB 윈터미팅 트레이드] ${ov.name}, ${oldClub} 떠나 ${newClub}에서 반등 도전`,
            body: `전 시즌 ${prevEval.summary}로 아쉬움을 남긴 ${ov.name}(${ov.position}) 선수가 트레이드를 통해 ${newClub} 유니폼을 입고 재기에 나섭니다.`,
            isHighlight: true,
          });
        }
      } else if (
        curLv !== 'MLB' &&
        ov.originCategory !== '아마추어직행' &&
        ((ov.slumpSeasonsCount ?? 0) >= 2 ||
          (prevEval.grade === '극심부진' && ov.age >= 30))
      ) {
        // KBO 출신이 마이너리그에서 2시즌 이상 정체/부진 시 상호 계약 해지(옵트아웃)로 KBO 복귀 추진
        const optOutProb = (ov.slumpSeasonsCount ?? 0) >= 2 ? 0.65 : 0.48;
        if (rng.next() < optOutProb) {
          markOverseasReleased(
            ov,
            endDate,
            `${ov.clubName}(${curLv}) 마이너 장기 정체 옵트아웃/계약 해지 (${prevEval.summary})`,
            `[해외파 KBO 복귀 추진] ${ov.name}, ${ov.clubName}(${curLv}) 결별 후 국내 복귀 가닥`,
            `${ov.clubName} 산하 ${curLv}에서 빅리그 승격에 어려움을 겪은 ${ov.name}(${ov.age}세 · ${ov.position}) 선수가 옵트아웃을 행사해 KBO 복귀를 추진합니다.`
          );
        }
      }

      // 여전히 계약 잔여 현역인 선수: MLB 윈터미팅 트레이드 검토
      if (ov.status === '현역') {
        const afterLv = normalizeOverseasLeagueLevel(ov.league);
        if (afterLv !== 'FA/방출') {
          const blockedAaa =
            afterLv === 'AAA' && ov.rosterCompetition === '치열' && ov.ability >= 75;
          const winterTradeProb = blockedAaa
            ? 0.12
            : ov.contractYearsRemaining === 1
              ? 0.07
              : 0.03;
          if (
            daysSinceJoinedOverseasClub(ov, isoDate) >= OVERSEAS_TRADE_COOLDOWN_DAYS &&
            rng.next() < winterTradeProb
          ) {
            const destPool = blockedAaa
              ? MLB_30_CLUBS_SEED.filter(
                  (c) => c.clubName !== ov.clubName && inferClubRosterCompetition(c.clubName) !== '치열'
                )
              : MLB_30_CLUBS_SEED.filter((c) => c.clubName !== ov.clubName);
            const newClub = rng.pick(destPool.length > 0 ? destPool : MLB_30_CLUBS_SEED.filter((c) => c.clubName !== ov.clubName)).clubName;
            const oldClub = ov.clubName;
            const nextTier = blockedAaa && ov.ability >= 77 ? 'MLB' : (afterLv as 'MLB' | 'AAA' | 'AA' | 'High-A' | 'Single-A' | 'Rookie');
            executeMlbClubTransferInPlace(career, ov, rng, newClub, isoDate, {
              eventType: '트레이드',
              targetLeague: nextTier,
              note: `APB 윈터미팅 트레이드 (${oldClub} ${afterLv} → ${newClub} ${nextTier})`,
              headline: `[APB 윈터미팅 트레이드] ${ov.name}, ${oldClub} → ${newClub}(${nextTier}) 전격 이적`,
              body: `${ov.name}(${ov.position} · 만 ${ov.age}세) 선수가 오프시즌 트레이드로 ${oldClub}을 떠나 ${newClub}(${nextTier})에 새 둥지를 틀었습니다.`,
              isHighlight: afterLv === 'MLB' || nextTier === 'MLB',
            });
          }
        }
      }
    }

    // =========================================================================
    // PATH B: 계약 만료 현역 선수 -> 성적 기반 MLB FA 타팀 이적 / 마이너 재도전 / KBO 복귀 결정
    // =========================================================================
    if (ov.contractYearsRemaining === 0 && ov.status === '현역') {
      const curLv = normalizeOverseasLeagueLevel(ov.league);
      const goodMlbYear =
        curLv === 'MLB' &&
        (prevEval.grade === '호성적' ||
          prevEval.grade === '무난' ||
          (prevEval.grade === '표본부족' && ov.ability >= 80));

      if (goodMlbYear && ov.ability >= 75) {
        // 호성적/무난 MLB 시즌 -> 높은 확률로 MLB FA 다년/단년 계약 (약 45%는 타 구단 이적, 합류 1년 반 미만이면 25%)
        const kboHomeReturnRoll =
          ov.originCategory !== '아마추어직행' && ov.age >= 33
            ? 0.22
            : ov.originCategory !== '아마추어직행' && prevEval.grade === '무난' && ov.age >= 32
              ? 0.10
              : 0.02;
        if (rng.next() < kboHomeReturnRoll) {
          markOverseasReleased(
            ov,
            endDate,
            `${ov.clubName} 계약 만료 후 KBO 복귀 의사 표명 (${prevEval.summary})`,
            `[해외파 국내 복귀 선언] ${ov.name}(전 ${ov.clubName}), APB FA 대신 KBO 복귀 가닥`,
            `${ov.clubName}와 계약이 만료된 ${ov.name}(${ov.age}세 · ${ov.position}) 선수가 국내 무대 복귀를 타진하고 있습니다.`
          );
        } else {
          const extYears =
            prevEval.grade === '호성적' && ov.age <= 30
              ? rng.int(3, 5)
              : ov.age >= 33
                ? rng.int(1, 2)
                : rng.int(2, 4);
          const newSalaryK = Math.round(
            Math.max(
              2500,
              (ov.ability - 72) * (prevEval.grade === '호성적' ? 1450 : 950) + rng.int(-800, 1200)
            )
          );
          const otherClubs = MLB_30_CLUBS_SEED.filter((c) => c.clubName !== ov.clubName);
          const moved =
            rng.next() <
            (daysSinceJoinedOverseasClub(ov, isoDate) < OVERSEAS_TRADE_COOLDOWN_DAYS ? 0.25 : 0.45);
          const newClub = moved ? rng.pick(otherClubs).clubName : ov.clubName;
          const oldClub = ov.clubName;
          const totalM = ((newSalaryK * extYears) / 1000).toFixed(1);
          executeMlbClubTransferInPlace(career, ov, rng, newClub, isoDate, {
            eventType: moved ? '이적' : '재계약',
            targetLeague: 'MLB',
            contractYearsRemaining: extYears,
            annualSalaryUsdThousands: newSalaryK,
            contractType: '메이저보장',
            minorOptionsRemaining: ov.age >= 29 || newSalaryK >= 8000 ? 0 : 1,
            note: `${newClub} APB ${extYears}년 총액 $${totalM}M ${moved ? 'FA 이적' : '재계약'} (${prevEval.summary})`,
            headline: moved
              ? `[APB FA 이적] ${ov.name}, ${oldClub} 떠나 ${newClub}과 ${extYears}년 $${totalM}M 계약`
              : `[APB FA 재계약] ${ov.name}, ${newClub}과 ${extYears}년 $${totalM}M 잔류 합의`,
            body: `전 시즌 ${prevEval.summary}를 기록한 ${ov.name}(${ov.position}) 선수가 ${newClub}과 ${extYears}년 총액 $${totalM}M 규모의 메이저 계약을 체결했습니다.`,
            isHighlight: true,
          });
        }
      } else {
        // 부진한 MLB 시즌 또는 마이너리그(AAA/AA)에서 계약 만료 -> KBO 복귀 vs MLB 타 구단 스플릿/마이너 재도전
        let releaseToKboProb = 0.45;
        if (ov.originCategory === '아마추어직행') {
          releaseToKboProb =
            ov.age <= 25 && ov.potential >= 80 && prevEval.grade !== '극심부진' ? 0.25 : 0.65;
        } else {
          if (prevEval.grade === '극심부진' || (ov.slumpSeasonsCount ?? 0) >= 2) {
            releaseToKboProb = 0.68;
          } else if (prevEval.grade === '부진' && ov.age >= 31) {
            releaseToKboProb = 0.55;
          } else if (prevEval.grade === '부진') {
            releaseToKboProb = 0.42;
          } else {
            releaseToKboProb = 0.28;
          }
        }

        if (rng.next() < releaseToKboProb) {
          markOverseasReleased(
            ov,
            endDate,
            `${ov.clubName} 계약 만료·방출 (${prevEval.summary})`,
            `[해외 구단 결별] ${ov.name}(전 ${ov.clubName}), 계약 종료 — KBO 복귀 여부 주목`,
            `전 시즌 ${prevEval.summary}를 기록한 ${ov.name}(${ov.age}세 · ${ov.position}) 선수가 ${ov.clubName}와 결별했습니다.`
          );
        } else {
          // MLB 타 구단 스플릿/마이너 1년 재도전 계약
          const preferred = MLB_30_CLUBS_SEED.filter(
            (c) => c.clubName !== ov.clubName && inferClubRosterCompetition(c.clubName) !== '치열'
          );
          const moved =
            rng.next() <
            (daysSinceJoinedOverseasClub(ov, isoDate) < OVERSEAS_TRADE_COOLDOWN_DAYS ? 0.3 : 0.5);
          const newClub = moved
            ? rng.pick(preferred.length > 0 ? preferred : MLB_30_CLUBS_SEED.filter((c) => c.clubName !== ov.clubName)).clubName
            : ov.clubName;
          const oldClub = ov.clubName;
          const targetLv: 'MLB' | 'AAA' | 'AA' =
            ov.ability >= 80 && prevEval.grade !== '극심부진' && inferClubRosterCompetition(newClub) === '여유'
              ? 'MLB'
              : ov.ability >= 71
                ? 'AAA'
                : 'AA';
          const reboundSalaryK = targetLv === 'MLB' ? rng.int(1800, 3500) : rng.int(450, 1200);
          executeMlbClubTransferInPlace(career, ov, rng, newClub, isoDate, {
            eventType: moved ? '이적' : '재계약',
            targetLeague: targetLv,
            contractYearsRemaining: 1,
            annualSalaryUsdThousands: reboundSalaryK,
            contractType: targetLv === 'MLB' ? '스플릿' : '마이너계약',
            minorOptionsRemaining: 2,
            note: `${newClub}(${targetLv}) 1년 스플릿·마이너 재도전 계약 (${prevEval.summary})`,
            headline: moved
              ? `[APB 재도전 이적] ${ov.name}, ${oldClub} 떠나 ${newClub}(${targetLv})과 1년 계약`
              : `[APB 재도전 계약] ${ov.name}, ${newClub}(${targetLv})과 1년 재계약`,
            body: `전 시즌 ${prevEval.summary}로 아쉬웠던 ${ov.name}(${ov.position}) 선수가 ${newClub} 산하 ${targetLv}에서 빅리그 재도전에 나섭니다.`,
            isHighlight: true,
          });
        }
      }
    }

    // Re-evaluate restriction status if already released
    if (ov.overseasContractEndDate && ov.domesticEligibleDate) {
      ov.returnRestrictionActive = compareIsoDate(isoDate, ov.domesticEligibleDate) < 0;
    }

    // =========================================================================
    // PATH C: 방출대기 선수 -> AI 원소속 구단 KBO 자동 복귀 (또는 젊은 선수의 막판 MLB 마이너 계약)
    //   (사용자 구단 원소속 해외파는 '국내 복귀 · 제107조' 및 '해외 복귀 시장'에서 사용자가 직접 영입!)
    //   (해외 FA 진출자는 원소속 독점 귀속이 아니므로 AI 원소속 자동 복귀에서 제외하여
    //    전 구단 자유 복귀 시장(overseasReturnPool)에서 사용자·AI가 공정하게 영입 가능하도록 유지)
    // =========================================================================
    if (ov.status === '방출대기') {
      if (
        ov.originCategory !== '아마추어직행' &&
        ov.originCategory !== 'KBO출신(해외FA)' &&
        !ov.returnRestrictionActive &&
        ov.originalKboTeamId &&
        ov.originalKboTeamId !== career.playerTeamId &&
        ov.ability >= 66 &&
        ov.age <= 37
      ) {
        const lateMlbChance =
          ov.age <= 30 && ov.ability >= 77 && (ov.slumpSeasonsCount ?? 0) <= 1 ? 0.18 : 0;
        if (lateMlbChance > 0 && rng.next() < lateMlbChance) {
          const destPool = MLB_30_CLUBS_SEED.filter(
            (c) => c.clubName !== ov.clubName && inferClubRosterCompetition(c.clubName) !== '치열'
          );
          const newClub = rng.pick(destPool.length > 0 ? destPool : MLB_30_CLUBS_SEED).clubName;
          executeMlbClubTransferInPlace(career, ov, rng, newClub, isoDate, {
            eventType: '재계약',
            targetLeague: 'AAA',
            contractYearsRemaining: 1,
            annualSalaryUsdThousands: 900,
            contractType: '마이너계약',
            minorOptionsRemaining: 2,
            note: `방출 후 ${newClub}(AAA) 스프링캠프 초청 마이너 계약`,
            headline: `[APB 마이너 계약] ${ov.name}, ${newClub}(AAA) 초청선수로 빅리그 재도전`,
            body: `방출 신분이던 ${ov.name}(${ov.position}) 선수가 ${newClub}과 마이너리그 계약을 맺고 재도전을 선택했습니다.`,
            isHighlight: false,
          });
        } else if (rng.next() < (ov.age >= 31 || (ov.slumpSeasonsCount ?? 0) >= 2 ? 0.95 : 0.82)) {
          const returnTeamId = ov.originalKboTeamId;
          const years = ov.age >= 34 ? 2 : 4;
          const annualBillion = Math.max(4, Math.min(28, Number(((ov.ability - 62) * 0.85).toFixed(1))));
          const signingBonusBillion = Number((annualBillion * 0.4).toFixed(1));
          completeOverseasReturnToKboInPlace(career, ov, returnTeamId, {
            years,
            annualBillion,
            signingBonusBillion,
            isoDate,
            notePrefix: '해외파 원소속 자동 복귀',
          });
          if (signingBonusBillion > 0) {
            adjustAiClubFinancesInPlace(career, returnTeamId, -signingBonusBillion);
          }
        }
      }
    }
  }

  // 시즌 전환 시점에도 아마추어 해외 직행 유예기간 중 병역 의무 이행(입대·전역) 동기화
  processOverseasReturneeMilitaryObligationInPlace(career, state, rng, isoDate);
}

export function toggleAmateurProspectWatchlist(
  career: CareerSave,
  permanentId: string
): CareerSave {
  const next = cloneCareerState(career);
  const state = ensureAmateurAndOverseasStateInPlace(next);
  const target = state.prospects.find((p) => p.permanentId === permanentId);
  if (target) {
    target.watchlisted = !target.watchlisted;
  }
  next.updatedAt = new Date().toISOString();
  return next;
}
