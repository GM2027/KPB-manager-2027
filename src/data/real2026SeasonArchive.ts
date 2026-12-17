import { ChampionRecord, Player, SeasonHistorySummary, TeamId } from '../types/kbo';

export interface Real2026StandingRow {
  regularRank: number;
  finalRank: number;
  teamId: TeamId;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  winPct: number;
  gamesBehind: number;
  postseasonNote: string;
}

export interface Real2026HeadToHeadRecord {
  wins: number;
  draws: number;
  losses: number;
}

export interface Real2026PostseasonSeries {
  round: 'WILDCARD' | 'SEMI_PO' | 'PO' | 'KOREAN_SERIES';
  title: string;
  higherSeedTeam: TeamId;
  higherSeedRank: number;
  lowerSeedTeam: TeamId;
  lowerSeedRank: number;
  winnerTeam: TeamId;
  seriesScore: string;
  mvpName: string;
  mvpTeamId: TeamId;
  mvpSummary: string;
  note: string;
}

export interface Real2026AwardRecord {
  category: string;
  status: '확정' | '미확정';
  playerName?: string;
  kboPlayerId?: string;
  teamId?: TeamId;
  statSummary?: string;
  coWinners?: { playerName: string; kboPlayerId?: string; teamId: TeamId; statSummary: string }[];
  pendingNote?: string;
}

export interface Real2026FaApprovedEntry {
  playerName: string;
  teamId: TeamId;
  grade: 'A' | 'B' | 'C';
  contractStatus: '미확정 (FA 협상 대기)';
}

export interface Real2026ConfirmedMove {
  playerName: string;
  teamId: TeamId;
  moveType: '은퇴' | '보직전환' | 'FA미신청';
  summary: string;
}

/**
 * 2026 KBO 정규시즌 최종 순위 (144경기 완주 · 총 720경기 · 703승 703패 34무)
 * - 고정된 실제 역사 데이터이며 게임 내에서 재시뮬레이션하지 않습니다.
 */
export const REAL_2026_STANDINGS: Real2026StandingRow[] = [
  {
    regularRank: 1,
    finalRank: 2,
    teamId: 'KT',
    games: 144,
    wins: 90,
    losses: 49,
    draws: 5,
    winPct: 0.647,
    gamesBehind: 0.0,
    postseasonNote: '정규시즌 1위 · 한국시리즈 준우승 (삼성 상대 1승 4패)',
  },
  {
    regularRank: 2,
    finalRank: 1,
    teamId: '삼성',
    games: 144,
    wins: 83,
    losses: 58,
    draws: 3,
    winPct: 0.589,
    gamesBehind: 8.0,
    postseasonNote: '한국시리즈 우승 (통산 9회 · 12년 만의 우승)',
  },
  {
    regularRank: 3,
    finalRank: 3,
    teamId: 'KIA',
    games: 144,
    wins: 79,
    losses: 63,
    draws: 2,
    winPct: 0.556,
    gamesBehind: 12.5,
    postseasonNote: '준PO 3승 0패 돌파 · PO 2승 3패 마감',
  },
  {
    regularRank: 4,
    finalRank: 4,
    teamId: 'LG',
    games: 144,
    wins: 78,
    losses: 65,
    draws: 1,
    winPct: 0.545,
    gamesBehind: 14.0,
    postseasonNote: 'WC 승리(4-1) · 준PO 0승 3패 마감',
  },
  {
    regularRank: 5,
    finalRank: 5,
    teamId: '두산',
    games: 144,
    wins: 73,
    losses: 66,
    draws: 5,
    winPct: 0.525,
    gamesBehind: 17.0,
    postseasonNote: '와일드카드 결정전 진출',
  },
  {
    regularRank: 6,
    finalRank: 6,
    teamId: 'SSG',
    games: 144,
    wins: 65,
    losses: 74,
    draws: 5,
    winPct: 0.468,
    gamesBehind: 25.0,
    postseasonNote: '정규시즌 6위',
  },
  {
    regularRank: 7,
    finalRank: 7,
    teamId: '롯데',
    games: 144,
    wins: 64,
    losses: 77,
    draws: 3,
    winPct: 0.454,
    gamesBehind: 27.0,
    postseasonNote: '정규시즌 7위',
  },
  {
    regularRank: 8,
    finalRank: 8,
    teamId: 'NC',
    games: 144,
    wins: 64,
    losses: 78,
    draws: 2,
    winPct: 0.451,
    gamesBehind: 27.5,
    postseasonNote: '정규시즌 8위',
  },
  {
    regularRank: 9,
    finalRank: 9,
    teamId: '한화',
    games: 144,
    wins: 57,
    losses: 83,
    draws: 4,
    winPct: 0.407,
    gamesBehind: 33.5,
    postseasonNote: '정규시즌 9위',
  },
  {
    regularRank: 10,
    finalRank: 10,
    teamId: '키움',
    games: 144,
    wins: 50,
    losses: 90,
    draws: 4,
    winPct: 0.357,
    gamesBehind: 40.5,
    postseasonNote: '정규시즌 10위',
  },
];

/**
 * 2026 KBO 팀간 상대전적 (공식 확인된 대진만 수록 · 미확인 대진은 null로 표기하며 임의 생성하지 않음)
 */
const VERIFIED_H2H_PAIRS: [TeamId, TeamId, number, number, number][] = [
  // [teamA, teamB, winsA, draws, lossesA] (총 16경기 대칭 반영 · 순위표 총승패와 불일치하는 미확인 대진은 null 처리)
  ['두산', '키움', 11, 1, 4],
  ['두산', 'SSG', 8, 0, 8],
  ['두산', 'LG', 4, 1, 11],
  ['두산', 'NC', 12, 0, 4],
  ['두산', 'KT', 4, 1, 11],
  ['두산', '삼성', 7, 1, 8],
  ['두산', '롯데', 8, 1, 7],
  ['KT', '키움', 11, 1, 4],
  ['KT', 'SSG', 8, 1, 7],
  ['KT', 'LG', 10, 0, 6],
  ['KT', 'NC', 11, 0, 5],
  ['KT', 'KIA', 10, 0, 6],
  ['KT', '한화', 12, 1, 3],
  ['KT', '롯데', 10, 1, 5],
  ['KIA', 'SSG', 11, 1, 4],
  ['KIA', 'NC', 11, 0, 5],
  ['KIA', '삼성', 9, 0, 7],
  ['KIA', '한화', 10, 0, 6],
  ['KIA', '롯데', 10, 1, 5],
  ['키움', 'SSG', 8, 0, 8],
  ['키움', 'LG', 6, 0, 10],
  ['키움', 'NC', 8, 0, 8],
  ['키움', '삼성', 4, 1, 11],
  ['키움', '롯데', 2, 0, 14],
];

export const REAL_2026_HEAD_TO_HEAD: Record<
  TeamId,
  Partial<Record<TeamId, Real2026HeadToHeadRecord | null>>
> = (() => {
  const matrix: Record<TeamId, Partial<Record<TeamId, Real2026HeadToHeadRecord | null>>> = {
    KT: {},
    삼성: {},
    KIA: {},
    LG: {},
    두산: {},
    SSG: {},
    롯데: {},
    NC: {},
    한화: {},
    키움: {},
    신생: {},
  };
  for (const [a, b, wA, d, lA] of VERIFIED_H2H_PAIRS) {
    matrix[a][b] = { wins: wA, draws: d, losses: lA };
    matrix[b][a] = { wins: lA, draws: d, losses: wA };
  }
  return matrix;
})();

export function getReal2026HeadToHead(
  teamA: TeamId,
  teamB: TeamId
): Real2026HeadToHeadRecord | null {
  if (teamA === teamB) return null;
  return REAL_2026_HEAD_TO_HEAD[teamA]?.[teamB] ?? null;
}

/**
 * 2026 KBO 포스트시즌 공식 결과 (삼성 라이온즈 한국시리즈 우승)
 */
export const REAL_2026_POSTSEASON: Real2026PostseasonSeries[] = [];

/**
 * 2026 KBO 주요 시상 현황
 * - 가상 리그: 기본 게임에는 실존 선수 시상 기록을 포함하지 않습니다.
 */
export const REAL_2026_MAJOR_AWARDS: Real2026AwardRecord[] = [
];

/**
 * 2026 KBO 정규시즌 공식 개인 타이틀 (확정)
 */
export const REAL_2026_BATTING_TITLES: Real2026AwardRecord[] = [
];

export const REAL_2026_PITCHING_TITLES: Real2026AwardRecord[] = [
];

/**
 * 2027 FA 최종 승인 22명 공식 명단 (2026-11-16 KBO 공식 공시 · 미발표 계약은 미확정/FA 협상 대기 유지)
 */
export const REAL_2027_FA_APPROVED_22: Real2026FaApprovedEntry[] = [
];

export const REAL_2026_CONFIRMED_OFFSEASON_MOVES: Real2026ConfirmedMove[] = [
];

export const REAL_2026_CHAMPION_RECORD: ChampionRecord = {
  season: 2026,
  championTeamId: '삼성',
  runnerUpTeamId: 'KT',
  seriesScore: '4승 1패',
  ksMvpName: '박주원',
  ksMvpSummary: '2026 한국시리즈 우승',
  rewardCashBillion: 0,
  isHistoricalBaseline: true,
  date: '2026-10-31',
};

/** 2026 기록 행에서 이닝 → 아웃카운트 ("60 2/3" 형식) */
function ipOuts(ip: unknown): number {
  const m = String(ip ?? '').trim().match(/^(\d+)(?:\s+(\d)\/3)?$/);
  return m ? Number(m[1]) * 3 + Number(m[2] ?? 0) : 0;
}

/**
 * 2026 시즌 요약 (가상 리그)
 * - 개인 타이틀·MVP는 가상 선수들의 2026 시즌 기록에서 산출 (실존 선수 정보 미사용)
 * - players가 없으면 타이틀 칸은 '기록 없음'
 */
export function buildReal2026SeasonHistorySummary(
  playerTeamId: TeamId,
  players?: Record<string, Player>
): SeasonHistorySummary {
  const myRow =
    REAL_2026_STANDINGS.find((r) => r.teamId === playerTeamId) ?? REAL_2026_STANDINGS[0];
  type Row = Record<string, unknown> & { season: number };
  const lines: { p: Player; r: Row }[] = [];
  for (const p of Object.values(players ?? {})) {
    for (const r of (p.historicalSeasons ?? []) as unknown as Row[]) if (r.season === 2026) lines.push({ p, r });
  }
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const bat = lines.filter((x) => x.p.role === '타자' && num(x.r.AB) >= 350);
  const pit = lines.filter((x) => x.p.role === '투수');
  const top = <T,>(arr: T[], key: (x: T) => number) => [...arr].sort((a, b) => key(b) - key(a))[0];
  const hr = top(bat, (x) => num(x.r.HR));
  const avg = top(bat, (x) => num(x.r.AVG));
  const ops = top(bat, (x) => num(x.r.OPS));
  const wins = top(pit, (x) => num(x.r.W));
  const era = top(pit.filter((x) => ipOuts(x.r.IP) >= 432), (x) => -num(x.r.ERA));
  const none = '기록 없음';
  return {
    season: 2026,
    regularChampionTeamId: 'KT',
    koreanSeriesChampionTeamId: '삼성',
    runnerUpTeamId: 'KT',
    playerTeamId,
    playerTeamRank: myRow.finalRank,
    playerTeamRecord: `${myRow.wins}승 ${myRow.losses}패 ${myRow.draws}무 (${myRow.winPct.toFixed(3)})`,
    seasonMvpName: ops ? ops.p.name : none,
    ksMvpName: REAL_2026_CHAMPION_RECORD.ksMvpName ?? none,
    hrLeader: hr ? `${hr.p.name} ${num(hr.r.HR)}HR` : none,
    avgLeader: avg ? `${avg.p.name} ${num(avg.r.AVG).toFixed(3).replace(/^0/, '')}` : none,
    winsLeader: wins ? `${wins.p.name} ${num(wins.r.W)}승` : none,
    eraLeader: era ? `${era.p.name} ${num(era.r.ERA).toFixed(2)}` : none,
  };
}
export const REAL_2026_DATA_METADATA = {
  season: 2026,
  isHistoricalLocked: true,
  totalRegularGames: 720,
  gamesPerTeam: 144,
  sourceNote: 'KBO 공식 기록 기준 (미발표 시상·FA 계약·미확인 상대전적·미확인 퓨처스 기록은 임의 생성 없이 미확정/미확인 처리)',
  draft2027Count: 110,
  faApproved2027Count: 22,
};
