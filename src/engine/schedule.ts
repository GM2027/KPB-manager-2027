import { ALL_TEAM_IDS, computeTravelDistanceKm, TEAM_IDS } from '../data/kboTeams';
import { ScheduledSeries, TeamId } from '../types/kbo';
import { SeededRng } from './rng';

export function addDaysIso(baseDate: string, days: number): string {
  const [y, m, d] = baseDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function getDayOfWeekUtc(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun, 1=Mon ... 6=Sat
}

/**
 * 현실 KBO 공식 올스타전 개최일(토요일) 반환
 * - 2026년: 실제 KBO 확정 공식일 2026-07-11 (토)
 * - 2027년 이후: 7월 둘째/중순 토요일 (7월 10일~16일 사이 토요일 · 예: 2027-07-10, 2028-07-15, 2029-07-14)
 */
export function getOfficialKboAllStarDate(season: number): string {
  if (season === 2026) return '2026-07-11';
  const base = `${season}-07-10`;
  const dow = getDayOfWeekUtc(base);
  const offsetToSat = (6 - dow + 7) % 7;
  return addDaysIso(base, offsetToSat);
}

export interface ScheduleValidationReport {
  valid: boolean;
  totalLeagueGames: number;
  gamesPerTeam: Record<TeamId, number>;
  homeGamesPerTeam: Record<TeamId, number>;
  awayGamesPerTeam: Record<TeamId, number>;
  mondayGamesCount: number;
  duplicateDateConflicts: number;
  minOpponentGames: number;
  maxOpponentGames: number;
  issues: string[];
}

/**
 * 생성/가져온 정규시즌 일정의 무결성을 검증:
 * - 팀당 144경기, 리그 전체 720경기
 * - 상대 구단별 16경기, 홈·원정 균형
 * - 월요일 원칙적 휴식일 준수
 * - 동일 날짜 중복 경기 방지
 */
export function validateScheduleIntegrity(
  schedule: ScheduledSeries[],
  activeTeams?: TeamId[]
): ScheduleValidationReport {
  const hasExpansionTeam =
    (activeTeams && activeTeams.length === 11) ||
    schedule.some((s) => s.matchups.some((m) => m.away === '신생' || m.home === '신생'));
  const teams = activeTeams ?? (hasExpansionTeam ? ALL_TEAM_IDS : TEAM_IDS);
  const is11Teams = teams.length === 11;
  const expectedLeagueGames = is11Teams ? 770 : 720;
  const expectedGamesPerTeam = is11Teams ? 140 : 144;
  const expectedHomeAway = is11Teams ? 70 : 72;
  const expectedOpponentGames = is11Teams ? 14 : 16;

  const gamesPerTeam = {} as Record<TeamId, number>;
  const homeGamesPerTeam = {} as Record<TeamId, number>;
  const awayGamesPerTeam = {} as Record<TeamId, number>;
  const pairCounts: Record<string, number> = {};
  const pairHomeCounts: Record<string, number> = {};
  const teamDateSeen = new Set<string>();

  for (const tid of teams) {
    gamesPerTeam[tid] = 0;
    homeGamesPerTeam[tid] = 0;
    awayGamesPerTeam[tid] = 0;
  }

  let totalLeagueGames = 0;
  let mondayGamesCount = 0;
  let duplicateDateConflicts = 0;
  const issues: string[] = [];

  for (const s of schedule) {
    for (const dt of s.dates) {
      if (getDayOfWeekUtc(dt) === 1 && !s.isMakeupWindow && !dt.endsWith('-05-05')) {
        mondayGamesCount += 1;
      }
      for (const m of s.matchups) {
        totalLeagueGames += 1;
        gamesPerTeam[m.away] = (gamesPerTeam[m.away] ?? 0) + 1;
        gamesPerTeam[m.home] = (gamesPerTeam[m.home] ?? 0) + 1;
        awayGamesPerTeam[m.away] = (awayGamesPerTeam[m.away] ?? 0) + 1;
        homeGamesPerTeam[m.home] = (homeGamesPerTeam[m.home] ?? 0) + 1;

        const key = [m.away, m.home].sort().join('__');
        pairCounts[key] = (pairCounts[key] ?? 0) + 1;
        const dirKey = `${m.home}::${m.away}`;
        pairHomeCounts[dirKey] = (pairHomeCounts[dirKey] ?? 0) + 1;

        const aKey = `${dt}::${m.away}`;
        const hKey = `${dt}::${m.home}`;
        if (teamDateSeen.has(aKey)) duplicateDateConflicts += 1;
        if (teamDateSeen.has(hKey)) duplicateDateConflicts += 1;
        teamDateSeen.add(aKey);
        teamDateSeen.add(hKey);
      }
    }
  }

  const pairVals = Object.values(pairCounts);
  const minOpponentGames = pairVals.length > 0 ? Math.min(...pairVals) : 0;
  const maxOpponentGames = pairVals.length > 0 ? Math.max(...pairVals) : 0;

  if (totalLeagueGames !== expectedLeagueGames) {
    issues.push(`리그 전체 경기 수 불일치: ${totalLeagueGames}경기 (기준 ${expectedLeagueGames}경기)`);
  }
  for (const tid of teams) {
    if ((gamesPerTeam[tid] ?? 0) !== expectedGamesPerTeam) {
      issues.push(`${tid} 경기 수 불일치: ${gamesPerTeam[tid]}경기 (기준 ${expectedGamesPerTeam}경기)`);
    }
    if ((homeGamesPerTeam[tid] ?? 0) !== expectedHomeAway || (awayGamesPerTeam[tid] ?? 0) !== expectedHomeAway) {
      issues.push(`${tid} 홈·원정 불균형: 홈 ${homeGamesPerTeam[tid]} / 원정 ${awayGamesPerTeam[tid]} (기준 ${expectedHomeAway}/${expectedHomeAway})`);
    }
  }
  if (minOpponentGames !== expectedOpponentGames || maxOpponentGames !== expectedOpponentGames) {
    issues.push(`상대 구단별 경기 수 불균형: ${minOpponentGames}~${maxOpponentGames}경기 (기준 ${expectedOpponentGames}경기)`);
  }
  if (is11Teams) {
    for (const a of teams) {
      for (const b of teams) {
        if (a === b) continue;
        const hCount = pairHomeCounts[`${a}::${b}`] ?? 0;
        if (hCount !== 7) {
          issues.push(`${a} vs ${b} 홈 경기 수 불일치: ${hCount}경기 (기준 7경기)`);
        }
      }
    }
  }
  if (duplicateDateConflicts > 0) {
    issues.push(`동일 날짜 중복 경기 충돌 ${duplicateDateConflicts}건`);
  }
  if (mondayGamesCount > 0) {
    issues.push(`정규 편성 월요일 경기 ${mondayGamesCount}일 포함`);
  }

  return {
    valid: issues.length === 0,
    totalLeagueGames,
    gamesPerTeam,
    homeGamesPerTeam,
    awayGamesPerTeam,
    mondayGamesCount,
    duplicateDateConflicts,
    minOpponentGames,
    maxOpponentGames,
    issues,
  };
}

/**
 * 라운드로빈 기본 라운드의 홈·원정 방향을 팀별로 번갈아 오도록 재배정 (연속 원정·연속 홈 몰림 방지)
 * - 각 라운드에서 직전 경기가 원정이었던 팀을 홈으로 (둘 다 같으면 지금까지 홈이 적은 팀을 홈으로)
 * - 순환(cycle)마다 방향을 뒤집는 기존 구조는 그대로라 상대별 홈·원정 균형(8H/8A, 7H/7A)은 유지
 * - 잠실 공동 홈구장(LG·두산) 동시 홈경기 금지 규칙 유지
 */
function rebalanceRoundRobinHomeAway(rounds: { away: TeamId; home: TeamId }[][]): void {
  const last = new Map<TeamId, 'H' | 'A'>();
  const homes = new Map<TeamId, number>();
  const wantsHome = (t: TeamId): number => {
    const l = last.get(t);
    // 직전 원정 → 홈 선호(+2), 직전 홈 → 원정 선호(-2), 누적 홈이 적을수록 소폭 홈 선호
    return (l === 'A' ? 2 : l === 'H' ? -2 : 0) - (homes.get(t) ?? 0) * 0.01;
  };
  for (const pairings of rounds) {
    for (let i = 0; i < pairings.length; i++) {
      const { away, home } = pairings[i];
      const a = away;
      const b = home;
      // a를 홈으로 할지 결정
      const aHome = wantsHome(a) > wantsHome(b);
      pairings[i] = aHome ? { away: b, home: a } : { away: a, home: b };
    }
    // 잠실 공동 홈구장(LG·두산) 동시 홈 / 동시 원정 보정 (맞대결 라운드 제외)
    const lgIdx = pairings.findIndex((p) => p.home === 'LG' || p.away === 'LG');
    const dsIdx = pairings.findIndex((p) => p.home === '두산' || p.away === '두산');
    if (lgIdx >= 0 && dsIdx >= 0 && lgIdx !== dsIdx) {
      const lgHome = pairings[lgIdx].home === 'LG';
      const dsHome = pairings[dsIdx].home === '두산';
      if (lgHome === dsHome) {
        // 방향을 바꿔도 덜 손해 보는 쪽(상대팀 선호 포함)을 뒤집는다
        const cost = (idx: number) => {
          const p = pairings[idx];
          return wantsHome(p.home) - wantsHome(p.away);
        };
        const swapIdx = cost(lgIdx) <= cost(dsIdx) ? lgIdx : dsIdx;
        pairings[swapIdx] = { away: pairings[swapIdx].home, home: pairings[swapIdx].away };
      }
    }
    for (const p of pairings) {
      last.set(p.home, 'H');
      last.set(p.away, 'A');
      homes.set(p.home, (homes.get(p.home) ?? 0) + 1);
    }
  }
}

/**
 * 실제 KBO 정규시즌 일정 엔진 (예상 일정 생성):
 * - 팀당 정확히 144경기, 리그 전체 720경기
 * - 9개 상대 구단별 정확히 16경기 (홈 8경기 · 원정 8경기 -> 총 홈 72경기 / 원정 72경기 완벽 균형)
 *   - 3연전 4순환(36시리즈 = 108경기: 상대별 홈 2시리즈 + 원정 2시리즈 = 6H/6A)
 *   - 2연전 2순환(18시리즈 = 36경기: 상대별 홈 1시리즈 + 원정 1시리즈 = 2H/2A)
 * - 개막전 주말 2연전(토·일) + 월요일 원칙적 휴식일 + 화~목 / 금~일 편성 (정규 월요일 경기 0건)
 * - 5월 5일 어린이날 특별 시리즈 & 7월 중순 올스타 휴식기(4일) 반영
 * - 구단 간 이동 거리(km) 산출 및 선수 피로도 연동
 * - 동일 날짜 중복 경기 생성 원천 차단
 */
export function generateRegularSeasonSchedule(
  seed: number,
  startDate = '2027-03-27',
  lockedFirstThreeSeries?: ScheduledSeries[],
  activeTeams: TeamId[] = TEAM_IDS
): ScheduledSeries[] {
  if (lockedFirstThreeSeries && lockedFirstThreeSeries.length > 0 && activeTeams.length === 10) {
    return generateRegularSeasonScheduleOnce(seed, startDate, lockedFirstThreeSeries, activeTeams);
  }
  // 홈·원정 연속 편성이 가장 짧은 일정 선택 (여러 대진 순서 후보 중 최장 연속 홈/원정 경기 수 최소)
  let best: ScheduledSeries[] | null = null;
  let bestScore = Infinity;
  for (let attempt = 0; attempt < 16; attempt++) {
    const sch = generateRegularSeasonScheduleOnce(seed + attempt * 7919, startDate, undefined, activeTeams);
    const score = maxHomeAwayStreakGames(sch, activeTeams);
    if (score < bestScore) {
      best = sch;
      bestScore = score;
    }
    if (bestScore <= 9) break;
  }
  return best!;
}

/** 팀별 최장 연속 홈(또는 원정) 경기 수 중 최댓값 */
export function maxHomeAwayStreakGames(schedule: ScheduledSeries[], teams: TeamId[]): number {
  let worst = 0;
  for (const t of teams) {
    let prev = '';
    let run = 0;
    for (const s of schedule) {
      const m = s.matchups.find((x) => x.home === t || x.away === t);
      if (!m) continue;
      const side = m.home === t ? 'H' : 'A';
      run = side === prev ? run + s.dates.length : s.dates.length;
      prev = side;
      if (run > worst) worst = run;
    }
  }
  return worst;
}

function generateRegularSeasonScheduleOnce(
  seed: number,
  startDate: string,
  lockedFirstThreeSeries: ScheduledSeries[] | undefined,
  activeTeams: TeamId[]
): ScheduledSeries[] {
  const rng = new SeededRng(seed + 303);

  // 기존 보존 세이브(lockedFirstThreeSeries 존재)는 하위 호환성 유지
  if (lockedFirstThreeSeries && lockedFirstThreeSeries.length > 0 && activeTeams.length === 10) {
    return generateLegacyLockedSchedule(rng, startDate, lockedFirstThreeSeries);
  }

  const is11TeamExpansion = activeTeams.length === 11;

  interface SeriesBlueprint {
    games: 2 | 3;
    matchups: { away: TeamId; home: TeamId }[];
    isMakeupWindow: boolean;
  }

  let orderedBlueprints: SeriesBlueprint[];

  if (is11TeamExpansion) {
    // 11구단 확장 리그 일정 (팀당 140경기 · 홈 70 / 원정 70 · 상대 구단별 14경기 [7H/7A] · 리그 전체 770경기):
    // - 11구단 + 1 BYE(휴식 슬롯) = 12슬롯 버거 라운드로빈 -> 11라운드 (라운드당 5경기 + 1팀 순환 휴식)
    // - 3연전 2순환 (22시리즈 = 66라운드, 상대별 3H + 3A = 6G)
    // - 2연전 4순환 (44시리즈 = 88라운드, 상대별 4H + 4A = 8G)
    // - 합계: 66시리즈 · 상대별 정확히 7H / 7A (14G) · 팀당 70H / 70A (140G) · 전체 770G · 구단별 균등 6시리즈 휴식
    const BYE = '__BYE__' as unknown as TeamId;
    const slots: TeamId[] = [...rng.shuffle(activeTeams), BYE];
    const fixed = slots[0];
    const rotating = slots.slice(1); // 11 slots
    const cycleRounds11: { away: TeamId; home: TeamId }[][] = [];

    for (let r = 0; r < 11; r++) {
      const arr = [fixed, ...rotating];
      const pairings: { away: TeamId; home: TeamId }[] = [];
      for (let i = 0; i < 6; i++) {
        const a = arr[i];
        const b = arr[11 - i];
        if (a === BYE || b === BYE) continue;
        const flipHome = (r + i) % 2 === 1;
        pairings.push(flipHome ? { away: b, home: a } : { away: a, home: b });
      }
      // 잠실 공동 홈구장(LG·두산) 동시 홈 충돌 방지
      const lgIdx = pairings.findIndex((p) => p.home === 'LG' || p.away === 'LG');
      const dsIdx = pairings.findIndex((p) => p.home === '두산' || p.away === '두산');
      if (lgIdx >= 0 && dsIdx >= 0 && lgIdx !== dsIdx) {
        const lgHome = pairings[lgIdx].home === 'LG';
        const dsHome = pairings[dsIdx].home === '두산';
        if (lgHome === dsHome) {
          const swapIdx = r % 2 === 0 ? dsIdx : lgIdx;
          pairings[swapIdx] = { away: pairings[swapIdx].home, home: pairings[swapIdx].away };
        }
      }
      cycleRounds11.push(pairings);
      const last = rotating.pop()!;
      rotating.unshift(last);
    }
    rebalanceRoundRobinHomeAway(cycleRounds11);

    const threeGameSeries: SeriesBlueprint[] = [];
    for (let cycle = 0; cycle < 2; cycle++) {
      for (let r = 0; r < 11; r++) {
        const matchups = cycleRounds11[r].map((m) =>
          cycle % 2 === 1 ? { away: m.home, home: m.away } : { ...m }
        );
        threeGameSeries.push({ games: 3, matchups, isMakeupWindow: false });
      }
    }

    const twoGameSeries: SeriesBlueprint[] = [];
    for (let cycle = 0; cycle < 4; cycle++) {
      for (let r = 0; r < 11; r++) {
        const matchups = cycleRounds11[r].map((m) =>
          cycle % 2 === 1 ? { away: m.home, home: m.away } : { ...m }
        );
        twoGameSeries.push({ games: 2, matchups, isMakeupWindow: cycle === 3 && r >= 5 });
      }
    }

    // 개막 주말 2연전(r0) -> 3연전 1순환(r1..10, r0) -> 2연전 1순환(r1..10) -> 3연전 2순환 -> 잔여 2연전
    // 동일 상대 연속 5연전 방지 + 시즌 전역에 균등한 3연전/2연전 & 순환 휴식일 배치
    orderedBlueprints = [
      twoGameSeries[0],
      ...threeGameSeries.slice(1, 11),
      threeGameSeries[0],
      ...twoGameSeries.slice(1, 11),
      ...threeGameSeries.slice(12, 22),
      threeGameSeries[11],
      ...twoGameSeries.slice(11),
    ];
  } else {
    const baseOrder = rng.shuffle(activeTeams);
    const cycleRounds: { away: TeamId; home: TeamId }[][] = [];

    const fixed = baseOrder[0];
    const rotating = baseOrder.slice(1); // 9 teams

    for (let r = 0; r < 9; r++) {
      const arr = [fixed, ...rotating];
      const pairings: { away: TeamId; home: TeamId }[] = [];
      for (let i = 0; i < 5; i++) {
        const a = arr[i];
        const b = arr[9 - i];
        const flipHome = (r + i) % 2 === 1;
        pairings.push(flipHome ? { away: b, home: a } : { away: a, home: b });
      }
      // 잠실 공동 홈구장(LG·두산) 동시 홈경기 충돌 원천 차단
      const lgIdx = pairings.findIndex((p) => p.home === 'LG' || p.away === 'LG');
      const dsIdx = pairings.findIndex((p) => p.home === '두산' || p.away === '두산');
      if (lgIdx >= 0 && dsIdx >= 0 && lgIdx !== dsIdx) {
        const lgHome = pairings[lgIdx].home === 'LG';
        const dsHome = pairings[dsIdx].home === '두산';
        if (lgHome === dsHome) {
          const swapIdx = r % 2 === 0 ? dsIdx : lgIdx;
          pairings[swapIdx] = { away: pairings[swapIdx].home, home: pairings[swapIdx].away };
        }
      }
      cycleRounds.push(pairings);
      const last = rotating.pop()!;
      rotating.unshift(last);
    }
    rebalanceRoundRobinHomeAway(cycleRounds);

    const twoGameSeries: SeriesBlueprint[] = [];
    for (let cycle = 0; cycle < 2; cycle++) {
      for (let r = 0; r < 9; r++) {
        const matchups = cycleRounds[r].map((m) =>
          cycle % 2 === 1 ? { away: m.home, home: m.away } : { ...m }
        );
        twoGameSeries.push({ games: 2, matchups, isMakeupWindow: cycle === 1 });
      }
    }

    const threeGameSeries: SeriesBlueprint[] = [];
    for (let cycle = 0; cycle < 4; cycle++) {
      for (let r = 0; r < 9; r++) {
        const matchups = cycleRounds[r].map((m) =>
          cycle % 2 === 1 ? { away: m.home, home: m.away } : { ...m }
        );
        threeGameSeries.push({ games: 3, matchups, isMakeupWindow: false });
      }
    }

    // 개막전 2연전(r0) -> 정규 3연전 36개(r1 시작해 개막 5연전 동일 상대 방지) -> 후반기 2연전 17개
    orderedBlueprints = [
      twoGameSeries[0],
      ...threeGameSeries.slice(1),
      threeGameSeries[0],
      ...twoGameSeries.slice(1),
    ];
  }

  const seasonYear = Number(startDate.slice(0, 4)) || 2027;
  const childrenDayIso = `${seasonYear}-05-05`;
  const officialAllStarSat = getOfficialKboAllStarDate(seasonYear);
  const allStarBreakStartIso = addDaysIso(officialAllStarSat, -1); // 금요일 (퓨처스 올스타 · 홈런더비)
  const secondHalfResumeIso = addDaysIso(officialAllStarSat, 3); // 화요일 (금~월 4일 올스타 브레이크 후 후반기 개막)

  const seriesList: ScheduledSeries[] = [];
  let currentDate = startDate;
  // 토요일 개막이 아닌 월요일이면 화요일로 이동
  if (getDayOfWeekUtc(currentDate) === 1) {
    currentDate = addDaysIso(currentDate, 1);
  }

  let gameRound = 1;
  let allStarInserted = false;
  const usedTeamDates = new Set<string>();

  for (let idx = 0; idx < orderedBlueprints.length; idx++) {
    const bp = orderedBlueprints[idx];
    let hasMondayRestBefore = false;
    let isAllStarBreakBefore = false;

    // 실제 KBO 공식 올스타전 날짜(7월 둘째 주 토요일) 기준 올스타 브레이크(금~월 4일 휴식 후 화요일 재개)
    const seriesEndIfPlaced = addDaysIso(currentDate, bp.games - 1);
    if (!allStarInserted && seriesEndIfPlaced >= allStarBreakStartIso) {
      currentDate =
        currentDate < secondHalfResumeIso ? secondHalfResumeIso : addDaysIso(currentDate, 4);
      while (getDayOfWeekUtc(currentDate) === 1) {
        currentDate = addDaysIso(currentDate, 1);
      }
      isAllStarBreakBefore = true;
      allStarInserted = true;
    }

    // 시리즈 내 단 하루라도 월요일(1)이 포함되지 않도록 시작일 보정
    // (어린이날 5월 5일이 월요일인 경우를 제외하고 원칙적 월요일 휴식일 적용)
    let guard = 0;
    while (guard < 7) {
      const candidateDates: string[] = [];
      for (let g = 0; g < bp.games; g++) {
        candidateDates.push(addDaysIso(currentDate, g));
      }
      const hasMonday = candidateDates.some(
        (d) => getDayOfWeekUtc(d) === 1 && d !== childrenDayIso
      );
      const hasConflict = candidateDates.some((d) =>
        bp.matchups.some(
          (m) => usedTeamDates.has(`${d}::${m.away}`) || usedTeamDates.has(`${d}::${m.home}`)
        )
      );
      if (!hasMonday && !hasConflict) {
        break;
      }
      if (getDayOfWeekUtc(currentDate) === 1) {
        hasMondayRestBefore = true;
      }
      currentDate = addDaysIso(currentDate, 1);
      guard += 1;
    }

    // 직전 날짜가 월요일이었으면 월요일 휴식 플래그 표시
    if (getDayOfWeekUtc(addDaysIso(currentDate, -1)) === 1) {
      hasMondayRestBefore = true;
    }

    const dates: string[] = [];
    for (let g = 0; g < bp.games; g++) {
      const d = addDaysIso(currentDate, g);
      dates.push(d);
      for (const m of bp.matchups) {
        usedTeamDates.add(`${d}::${m.away}`);
        usedTeamDates.add(`${d}::${m.home}`);
      }
    }

    const isChildrenDaySeries = dates.includes(childrenDayIso);
    const avgTravelKm = Math.round(
      bp.matchups.reduce((s, m) => s + computeTravelDistanceKm(m.away, m.home), 0) /
        Math.max(1, bp.matchups.length)
    );

    seriesList.push({
      seriesIndex: idx + 1,
      startRound: gameRound,
      endRound: gameRound + bp.games - 1,
      dates,
      matchups: bp.matchups,
      completedRounds: 0,
      hasMondayRestBefore,
      isAllStarBreakBefore,
      isChildrenDaySeries,
      isMakeupWindow: bp.isMakeupWindow || idx >= orderedBlueprints.length - 6,
      travelDistanceKm: avgTravelKm,
      scheduleSource: 'PROJECTED',
    });

    // 다음 시리즈 시작일 계산 (2연전 후반부에는 이동/휴식 1일 여유)
    const lastDate = dates[dates.length - 1];
    let nextDate = addDaysIso(lastDate, 1);
    if (getDayOfWeekUtc(nextDate) === 1) {
      nextDate = addDaysIso(nextDate, 1);
    } else if (
      bp.games === 2 &&
      idx > 0 &&
      idx >= orderedBlueprints.length - (is11TeamExpansion ? 6 : 14)
    ) {
      // 잔여 경기 편성 주간: 2연전 사이 이동 휴식일 반영
      nextDate = addDaysIso(nextDate, 1);
      if (getDayOfWeekUtc(nextDate) === 1) {
        nextDate = addDaysIso(nextDate, 1);
      }
    }
    currentDate = nextDate;
    gameRound += bp.games;
  }

  return seriesList;
}

/**
 * 우천 취소 경기를 향후 비어있는 잔여 경기일(또는 월요일 예비일)로 재편성한다.
 * 동일 날짜에 해당 두 팀의 중복 경기가 없는 가장 빠른 유효 날짜를 반환한다.
 */
export function findNextMakeupDate(
  schedule: ScheduledSeries[],
  awayTeam: TeamId,
  homeTeam: TeamId,
  afterDate: string
): string {
  const occupied = new Set<string>();
  let lastRegularDate = afterDate;
  for (const s of schedule) {
    for (const d of s.dates) {
      if (d > lastRegularDate) lastRegularDate = d;
      for (const m of s.matchups) {
        occupied.add(`${d}::${m.away}`);
        occupied.add(`${d}::${m.home}`);
      }
    }
  }

  // 1차: 시즌 후반(9월 이후) 두 팀 모두 경기가 없는 날 탐색
  const sepStart = `${afterDate.slice(0, 4)}-09-01`;
  let cursor = afterDate > sepStart ? addDaysIso(afterDate, 3) : sepStart;
  for (let i = 0; i < 45; i++) {
    const d = addDaysIso(cursor, i);
    if (!occupied.has(`${d}::${awayTeam}`) && !occupied.has(`${d}::${homeTeam}`)) {
      return d;
    }
  }
  return addDaysIso(lastRegularDate, 1);
}

export interface NextTeamRegularSeriesInfo {
  /** schedule 배열 내 0-based 인덱스 */
  seriesIdx: number;
  series: ScheduledSeries;
  matchup: ScheduledSeries['matchups'][number];
  opponentTeamId: TeamId;
  isHome: boolean;
  /** 현재 진행 차례 시리즈(currentSeriesIndex)가 해당 구단의 휴식(BYE) 시리즈인지 여부 */
  isPrecededByByeSeries: boolean;
  /** 현재 시점부터 다음 예정 시리즈 사이에 놓인 휴식(BYE) 시리즈 개수 */
  byeSeriesCount: number;
  /** 직전 휴식(BYE) 시리즈 날짜 목록 */
  byeSeriesDates: string[];
}

/**
 * 현재 진행 중인 시리즈(currentSeriesIndex) 기준으로 특정 구단의 다음 예정 정규시즌 매치업을 조회한다.
 * - 11구단 순환 휴식(BYE) 시리즈에 걸린 경우, 휴식 시리즈를 건너뛰어 실제 다음 예정 매치업을 반환한다.
 * - 잔여 일정에 해당 구단 경기가 더 이상 없을 때만 null을 반환한다.
 */
export function findNextRegularSeriesForTeam(
  schedule: ScheduledSeries[] | undefined,
  currentSeriesIndex: number,
  teamId: TeamId
): NextTeamRegularSeriesInfo | null {
  if (!schedule || schedule.length === 0) return null;
  let startIdx = Math.max(0, currentSeriesIndex);
  while (
    startIdx < schedule.length &&
    schedule[startIdx].completedRounds >= Math.max(1, schedule[startIdx].dates.length)
  ) {
    startIdx += 1;
  }
  if (startIdx >= schedule.length) return null;

  const byeSeriesDates: string[] = [];
  for (let i = startIdx; i < schedule.length; i += 1) {
    const s = schedule[i];
    const matchup = s.matchups.find((m) => m.away === teamId || m.home === teamId);
    if (matchup) {
      return {
        seriesIdx: i,
        series: s,
        matchup,
        opponentTeamId: matchup.away === teamId ? matchup.home : matchup.away,
        isHome: matchup.home === teamId,
        isPrecededByByeSeries: i > startIdx,
        byeSeriesCount: i - startIdx,
        byeSeriesDates,
      };
    }
    if (Array.isArray(s.dates) && s.dates.length > 0) {
      byeSeriesDates.push(...s.dates);
    }
  }
  return null;
}

/**
 * 기존 2026 보존 세이브(lockedFirstThreeSeries) 하위 호환용 생성기
 */
function generateLegacyLockedSchedule(
  rng: SeededRng,
  startDate: string,
  lockedFirstThreeSeries: ScheduledSeries[]
): ScheduledSeries[] {
  const seriesList: ScheduledSeries[] = [];
  for (let i = 0; i < lockedFirstThreeSeries.length; i++) {
    const s = lockedFirstThreeSeries[i];
    const maxKm = Math.max(
      0,
      ...s.matchups.map((m) => computeTravelDistanceKm(m.away, m.home))
    );
    seriesList.push({
      ...s,
      dates: [...s.dates],
      matchups: s.matchups.map((m) => ({ ...m })),
      hasMondayRestBefore: i > 0 && i % 2 === 1,
      travelDistanceKm: maxKm,
      scheduleSource: 'PROJECTED',
    });
  }

  const startSeriesIdx = lockedFirstThreeSeries.length + 1;
  const lastLockedDate =
    lockedFirstThreeSeries[lockedFirstThreeSeries.length - 1].dates[
      lockedFirstThreeSeries[lockedFirstThreeSeries.length - 1].dates.length - 1
    ] ?? startDate;
  let currentDate = addDaysIso(lastLockedDate, 1);
  if (getDayOfWeekUtc(currentDate) === 1) {
    currentDate = addDaysIso(currentDate, 1);
  }

  const baseOrder = rng.shuffle(TEAM_IDS);
  const cycleRounds: { away: TeamId; home: TeamId }[][] = [];
  const fixed = baseOrder[0];
  const rotating = baseOrder.slice(1);
  for (let r = 0; r < 9; r++) {
    const arr = [fixed, ...rotating];
    const pairings: { away: TeamId; home: TeamId }[] = [];
    for (let i = 0; i < 5; i++) {
      const a = arr[i];
      const b = arr[9 - i];
      const flipHome = (r + i) % 2 === 1;
      pairings.push(flipHome ? { away: b, home: a } : { away: a, home: b });
    }
    // 잠실 공동 홈구장(LG·두산) 동시 홈경기 충돌 원천 차단:
    // 맞대결이 아닌 라운드에서 LG와 두산 중 정확히 1팀만 홈이 되도록 보정하면
    // 정방향/역방향 순환 모두 잠실 동시 홈 충돌 0건 + 상대별 8H/8A(72H/72A) 완벽 균형 유지
    const lgIdx = pairings.findIndex((p) => p.home === 'LG' || p.away === 'LG');
    const dsIdx = pairings.findIndex((p) => p.home === '두산' || p.away === '두산');
    if (lgIdx >= 0 && dsIdx >= 0 && lgIdx !== dsIdx) {
      const lgHome = pairings[lgIdx].home === 'LG';
      const dsHome = pairings[dsIdx].home === '두산';
      if (lgHome === dsHome) {
        const swapIdx = r % 2 === 0 ? dsIdx : lgIdx;
        pairings[swapIdx] = { away: pairings[swapIdx].home, home: pairings[swapIdx].away };
      }
    }
    cycleRounds.push(pairings);
    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  let seriesIdx = startSeriesIdx;
  let roundCursor = 0;
  let gameRound = (startSeriesIdx - 1) * 3 + 1;

  while (seriesIdx <= 48) {
    const cycleNum = Math.floor(roundCursor / 9);
    const roundInCycle = roundCursor % 9;
    const rawMatchups = cycleRounds[roundInCycle];
    const matchups = rawMatchups.map((m) =>
      cycleNum % 2 === 1 ? { away: m.home, home: m.away } : { ...m }
    );

    let hasMondayRestBefore = false;
    let isAllStarBreakBefore = false;
    if (seriesIdx === 29) {
      currentDate = addDaysIso(currentDate, 4);
      isAllStarBreakBefore = true;
    }
    while (
      getDayOfWeekUtc(currentDate) === 1 ||
      getDayOfWeekUtc(addDaysIso(currentDate, 1)) === 1 ||
      getDayOfWeekUtc(addDaysIso(currentDate, 2)) === 1
    ) {
      if (getDayOfWeekUtc(currentDate) === 1) hasMondayRestBefore = true;
      currentDate = addDaysIso(currentDate, 1);
    }

    const d1 = currentDate;
    const d2 = addDaysIso(currentDate, 1);
    const d3 = addDaysIso(currentDate, 2);
    const avgTravelKm = Math.round(
      matchups.reduce((s, m) => s + computeTravelDistanceKm(m.away, m.home), 0) /
        Math.max(1, matchups.length)
    );

    seriesList.push({
      seriesIndex: seriesIdx,
      startRound: gameRound,
      endRound: gameRound + 2,
      dates: [d1, d2, d3],
      matchups,
      completedRounds: 0,
      hasMondayRestBefore,
      isAllStarBreakBefore,
      isMakeupWindow: seriesIdx >= 46,
      travelDistanceKm: avgTravelKm,
      scheduleSource: 'PROJECTED',
    });

    currentDate = addDaysIso(d3, 1);
    if (getDayOfWeekUtc(currentDate) === 1) {
      currentDate = addDaysIso(currentDate, 1);
    }
    seriesIdx += 1;
    gameRound += 3;
    roundCursor += 1;
  }

  return seriesList;
}
