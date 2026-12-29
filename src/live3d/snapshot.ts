/**
 * 3D 중계 — 경기 엔진 상태의 읽기 전용 스냅샷
 * LiveBaseballGame 의 공개 상태만 읽어 순수 데이터로 복사한다 (엔진 메서드 호출로 상태를 바꾸지 않음).
 */
import { stadiumNameForShellMatch } from './stadiumAlias';
import { expectedOccupancy } from './attendance';
import { PLAYER_COUNT } from './broadcast/ceremonyPlan';
import { KBO_TEAMS } from '../data/kboTeams';
import type { LiveBaseballGame } from '../engine/liveGameEngine';
import { getEffectiveTeamStadium } from '../engine/stadiumCustomEngine';
import { getPitcherArmSlot } from '../engine/editorEngine';
import { getPlayerSeasonBatterStats, getPlayerSeasonPitcherStats } from '../engine/stats';
import type { Player } from '../types/kbo';
import { getActiveExpansionProfile } from '../utils/expansionClubRegistry';
import {
  CHANGWON_PARK_DIMENSIONS,
  GOCHEOK_SKYDOME_DIMENSIONS,
  HANWHA_BALLPARK_DIMENSIONS,
  JAMSIL_DIMENSIONS,
  KIA_CHAMPIONS_FIELD_DIMENSIONS,
  KT_WIZ_PARK_DIMENSIONS,
  SAJIK_STADIUM_DIMENSIONS,
  SAMSUNG_LIONS_PARK_DIMENSIONS,
  SSG_LANDERS_FIELD_DIMENSIONS,
  resolveFieldDimensions,
} from './fieldGeometry';
import type { Hand, Live3DBoardLineupRow, Live3DBody, Live3DPerson, Live3DSnapshot, Live3DTeamLook } from './types';

function throwsHand(p: Player): Hand {
  const rep = p.pitchRepertoire?.throws;
  if (typeof rep === 'string' && rep.startsWith('좌')) return 'L';
  if (p.throws === 'L') return 'L';
  return 'R';
}

function batsHand(p: Player): Hand | 'S' {
  if (p.bats === 'L') return 'L';
  if (p.bats === 'S') return 'S';
  if (p.bats === 'R') return 'R';
  const prof = p.battingProfile?.bats;
  if (prof === '좌타') return 'L';
  if (prof === '양타') return 'S';
  return 'R';
}

/**
 * 외국인·아시아쿼터 선수의 3D 체형 모델 (사용자 지정 규칙)
 * - 한국·일본·대만 = 기본 선수 모델 / 미국·캐나다·호주·유럽 = foreign_w / 쿠바를 뺀 중남미 = foreign_l / 쿠바·그 외 = foreign_b
 *   (프로필 사진도 쿠바 묶음에 흑인 선수 사진이 들어 있음 → 사진과 같은 기준)
 * - FOREIGN_BODY_OVERRIDES 에 선수 id 를 넣으면 개별 지정이 우선
 */
const BODY_W = /미국|캐나다|호주|네덜란드|독일|이탈리아|영국|스페인|프랑스|체코|스웨덴|뉴질랜드/;
const BODY_L = /도미니카|베네수엘라|푸에르토리코|멕시코|파나마|콜롬비아|니카라과|브라질|아르헨티나|온두라스|페루/;
const FOREIGN_BODY_OVERRIDES: Record<string, Live3DBody | 'default'> = {};
export function foreignBody(p: Player): Live3DBody | undefined {
  const o = FOREIGN_BODY_OVERRIDES[p.id];
  if (o) return o === 'default' ? undefined : o;
  if (p.category !== '외국인' && p.category !== '아시아쿼터') return undefined;
  const nat = (p.nationality || '').trim();
  if (nat === '한국' || nat === '대한민국' || nat === '일본' || nat === '대만') return undefined;
  if (BODY_W.test(nat)) return 'foreign_w';
  if (BODY_L.test(nat)) return 'foreign_l';
  return 'foreign_b';
}

/** 투구 궤적에 쓰는 구종 능력·무브먼트·제구 (읽기 전용) */
function pitchingTraits(p: Player): Live3DPerson['pitching'] {
  const o = p.ootpRatings?.pitching;
  const grades: Record<string, number> = {};
  for (const x of p.pitchRepertoire?.pitches ?? []) if (Number.isFinite(x.grade)) grades[x.name] = x.grade;
  for (const x of o?.pitches ?? []) if (Number.isFinite(x.cur)) grades[x.name] = x.cur;
  return { grades, movement: o?.movement?.cur ?? p.pitchRepertoire?.breakingSharpness, control: o?.control?.cur ?? p.pitchRepertoire?.command };
}

/** 투수 피로 0~1 — 엔진의 구속 저하와 같은 기준(선발 85구·불펜 22구부터 70구에 걸쳐) */
export function pitcherFatigue(pitchCount: number, isStarter: boolean): number {
  return Math.min(1, Math.max(0, pitchCount - (isStarter ? 85 : 22)) / 70);
}

export function toPerson(p: Player | null | undefined): Live3DPerson | null {
  if (!p) return null;
  return {
    id: p.id,
    name: p.name,
    number: typeof p.uniformNumber === 'number' ? p.uniformNumber : null,
    throws: throwsHand(p),
    bats: batsHand(p),
    armSlot: p.role === '투수' ? getPitcherArmSlot(p) || undefined : undefined,
    body: foreignBody(p),
    pitching: p.role === '투수' ? pitchingTraits(p) : undefined,
  };
}

export function teamLook(teamId: string): Live3DTeamLook {
  if (teamId === '신생') {
    const prof = getActiveExpansionProfile();
    if (prof) {
      return { teamId, shortName: prof.shortName, primary: prof.primaryColor, secondary: prof.secondaryColor };
    }
  }
  const t = (KBO_TEAMS as Record<string, { shortName?: string; primaryColor?: string; secondaryColor?: string }>)[teamId];
  return {
    teamId,
    shortName: t?.shortName ?? teamId,
    primary: t?.primaryColor ?? '#334155',
    secondary: t?.secondaryColor ?? '#0f172a',
  };
}

/** 주간/야간 기본값: 주말·공휴일 성격의 경기 외에는 KBO 정규시즌 대부분이 야간 경기(18:30) */
export function defaultIsNight(dateStr: string | undefined, isDome: boolean): boolean {
  if (isDome) return true;
  if (!dateStr) return true;
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return true;
  const dow = d.getDay();
  const month = d.getMonth() + 1;
  // 3~5월·9월 이후 일요일은 낮 경기(14:00) 비중이 높음
  if (dow === 0 && (month <= 5 || month >= 9)) return false;
  return true;
}

/** 이 팀이 지금 경기를 이기면 한국시리즈 우승인지 (저장된 시리즈 승수만 읽음) */
export function clinchesKoreanSeries(career: LiveBaseballGame['input']['career'] | undefined, winner: string): boolean {
  const s = career?.postseason?.currentSeries;
  if (!s || s.round !== 'KOREAN_SERIES' || s.winnerTeam) return false;
  if (s.higherSeedTeam === winner) return s.higherWins + 1 >= s.winsRequiredHigher;
  if (s.lowerSeedTeam === winner) return s.lowerWins + 1 >= s.winsRequiredLower;
  return false;
}

/** 단상에 설 선수: 주장 → 오늘 뛴 선수 → 나머지 1군 */
function championOf(g: LiveBaseballGame): Live3DSnapshot['champion'] {
  if (!g.isFinal || g.awayRuns === g.homeRuns || !g.input.isPostseason) return undefined;
  const side = g.homeRuns > g.awayRuns ? g.home : g.away;
  const career = g.input.career;
  if (!clinchesKoreanSeries(career, side.teamId)) return undefined;
  const lead = career.teams?.[side.teamId]?.leadership;
  const club = Object.values(career.players).filter((p) => p.teamId === side.teamId && p.rosterTier === '1군' && !p.injury);
  const captain = club.find((p) => p.id === (lead?.actingCaptainPlayerId ?? lead?.captainPlayerId));
  const list = [captain, ...side.activeLineup.map((x) => x.player), ...side.pitchers.map((x) => x.player), ...club];
  const seen = new Set<string>();
  const players: Live3DPerson[] = [];
  for (const p of list) {
    const person = p && !seen.has(p.id) ? toPerson(p) : null;
    if (!person) continue;
    seen.add(person.id);
    players.push(person);
    if (players.length >= PLAYER_COUNT) break;
  }
  // 저장된 승수는 이 경기 전까지이므로 이번 승리를 더함
  const s = career.postseason.currentSeries!;
  const high = s.higherSeedTeam === side.teamId;
  return {
    team: teamLook(side.teamId),
    season: career.season,
    players,
    wins: (high ? s.higherWins : s.lowerWins) + 1,
    losses: high ? s.lowerWins : s.higherWins,
    captain: captain?.name,
  };
}

interface StadiumInfoCache {
  key: string;
  value: Live3DSnapshot['stadium'];
}
let stadiumCache: StadiumInfoCache | null = null;

function stadiumInfo(g: LiveBaseballGame, stadiumName: string, date?: string, round?: number): Live3DSnapshot['stadium'] {
  const season = typeof g.input.career?.season === 'number' ? g.input.career.season : undefined;
  const key = `${g.homeTeam}|${g.awayTeam}|${stadiumName}|${season ?? ''}|${date ?? ''}|${round ?? ''}|${g.input.isPostseason ? 1 : 0}`;
  if (stadiumCache?.key === key) return stadiumCache.value;
  let isDome = Boolean(g.input.isDome);
  let capacity = 20000;
  let fenceProfile: string | undefined;
  try {
    const st = getEffectiveTeamStadium(g.input.career, g.homeTeam);
    isDome = isDome || st.isDome;
    capacity = st.capacity;
    fenceProfile = st.fenceProfile;
  } catch {
    // 구장 정보를 읽지 못해도 3D 중계는 표준 규격으로 진행
  }
  // 3D 관중석 점유율: 경기 관중 수 계산과 같은 식 (인기·라이벌전·요일·순위·날씨·포스트시즌 · 읽기 전용)
  const occupancy = expectedOccupancy(g.input.career, { homeTeam: g.homeTeam, awayTeam: g.awayTeam, date, round, isPostseason: Boolean(g.input.isPostseason), weather: g.input.weather });
  const n = stadiumNameForShellMatch(stadiumName);
  const realBallpark = !isDome && (n.includes('한화생명볼파크') || (n.includes('대전') && n.includes('볼파크')));
  const lionsPark = !isDome && (n.includes('라이온즈파크') || n.includes('대구'));
  const wizPark = !isDome && (n.includes('위즈파크') || n.includes('케이티위즈') || n.includes('수원'));
  const championsField = !isDome && n.includes('챔피언스필드') && (n.includes('광주') || n.includes('기아'));
  const jamsil = !isDome && n.includes('잠실');
  const landersField = !isDome && (n.includes('랜더스필드') || n.includes('문학') || n.includes('인천'));
  const sajik = !isDome && (n.includes('사직야구장') || n.includes('사직'));
  const gocheok = n.includes('고척');
  const changwon = !isDome && (n.includes('창원NC') || n.includes('창원엔씨') || n.includes('창원랩터스'));
  // 에디터·구장관리에서 구장명을 자유 수정해도 제2구장·중립 구장이 아니면 StadiumShell과 동일한 홈 구단 3D 실측 규격 유지
  const isSecondaryOrNeutral = /(제2|포항|울산|청주|군산|중립|올스타)/.test(n);
  const fallbackByTeam = !isSecondaryOrNeutral
    ? g.homeTeam === '키움'
      ? GOCHEOK_SKYDOME_DIMENSIONS
      : !isDome && g.homeTeam === 'SSG'
        ? SSG_LANDERS_FIELD_DIMENSIONS
        : !isDome && g.homeTeam === '롯데'
          ? SAJIK_STADIUM_DIMENSIONS
          : !isDome && (g.homeTeam === 'LG' || g.homeTeam === '두산')
            ? JAMSIL_DIMENSIONS
            : !isDome && g.homeTeam === '한화'
              ? HANWHA_BALLPARK_DIMENSIONS
              : !isDome && g.homeTeam === '삼성'
                ? SAMSUNG_LIONS_PARK_DIMENSIONS
                : !isDome && g.homeTeam === 'KT'
                  ? KT_WIZ_PARK_DIMENSIONS
                  : !isDome && g.homeTeam === 'KIA'
                    ? KIA_CHAMPIONS_FIELD_DIMENSIONS
                    : !isDome && g.homeTeam === 'NC'
                      ? CHANGWON_PARK_DIMENSIONS
                      : null
    : null;
  const dims = gocheok
    ? GOCHEOK_SKYDOME_DIMENSIONS
    : landersField
    ? SSG_LANDERS_FIELD_DIMENSIONS
    : sajik
    ? SAJIK_STADIUM_DIMENSIONS
    : jamsil
    ? JAMSIL_DIMENSIONS
    : realBallpark
    ? HANWHA_BALLPARK_DIMENSIONS
    : lionsPark
      ? SAMSUNG_LIONS_PARK_DIMENSIONS
      : wizPark
        ? KT_WIZ_PARK_DIMENSIONS
        : championsField
          ? KIA_CHAMPIONS_FIELD_DIMENSIONS
          : changwon
            ? CHANGWON_PARK_DIMENSIONS
            : fallbackByTeam ?? resolveFieldDimensions(fenceProfile);
  const value = { name: stadiumName, isDome, capacity, occupancy, dims, season };
  stadiumCache = { key, value };
  return value;
}

/** 전광판용 타자 시즌 성적 (읽기 전용) */
function batterLine(p: Player | null | undefined, post: boolean): string | undefined {
  if (!p) return undefined;
  const b = getPlayerSeasonBatterStats(p, post);
  if (!b || !b.AB) return undefined;
  const avg = (b.H ?? 0) / b.AB;
  return `타율 ${avg.toFixed(3).replace(/^0/, '')} · ${b.HR ?? 0}홈런`;
}

/** 전광판용 시즌 타율 문자열 (읽기 전용 · 기록 없으면 undefined) */
function seasonAvg(p: Player | null | undefined, post: boolean): string | undefined {
  if (!p) return undefined;
  const b = getPlayerSeasonBatterStats(p, post);
  if (!b || !b.AB) return undefined;
  return ((b.H ?? 0) / b.AB).toFixed(3).replace(/^0/, '');
}

/** 전광판 타순 (사직 전광판 · 읽기 전용) */
function boardLineup(side: LiveBaseballGame['away'], post: boolean): Live3DBoardLineupRow[] {
  return side.activeLineup.map((s) => ({ name: s.player.name, pos: String(s.pos), avg: seasonAvg(s.player, post) }));
}

/** 전광판용 투수 시즌 성적 (읽기 전용) */
function pitcherLine(p: Player | null | undefined, post: boolean): string | undefined {
  if (!p) return undefined;
  const s = getPlayerSeasonPitcherStats(p, post);
  if (!s || !s.outs) return undefined;
  return `평균자책점 ${(((s.ER ?? 0) * 27) / s.outs).toFixed(2)}`;
}

export function buildLive3DSnapshot(g: LiveBaseballGame, ctx: { stadiumName: string; date?: string; round?: number }): Live3DSnapshot {
  const def = g.fieldingSide;
  const fielders: Record<string, Live3DPerson> = {};
  for (const slot of def.activeLineup) {
    if (slot.pos === 'DH') continue;
    const person = toPerson(slot.player);
    if (person) fielders[slot.pos] = person;
  }
  const pitcher = toPerson(g.currentPitcher?.player);
  if (pitcher) fielders.P = pitcher;
  const runner = (r: { batterId: string } | null) => (r ? toPerson(g.lookupPlayer(r.batterId)) : null);
  const stadium = stadiumInfo(g, ctx.stadiumName, ctx.date, ctx.round);
  const batterPlayer = g.phase === 'HALF_END' || g.isFinal ? null : g.currentBatterSlot?.player ?? null;
  return {
    version: g.version,
    away: teamLook(g.awayTeam),
    home: teamLook(g.homeTeam),
    awayRuns: g.awayRuns,
    homeRuns: g.homeRuns,
    awayHits: g.awayHits,
    homeHits: g.homeHits,
    inning: g.inning,
    half: g.half,
    outs: g.outs,
    balls: g.balls,
    strikes: g.strikes,
    phase: g.phase,
    isFinal: g.isFinal,
    alignment: g.defenseAlignment,
    fielders,
    batter: g.phase === 'HALF_END' || g.isFinal ? null : toPerson(g.currentBatterSlot?.player),
    bases: [runner(g.base1), runner(g.base2), runner(g.base3)],
    pitcherPitchCount: g.currentPitcher?.line?.PC ?? 0,
    pitcherFatigue: pitcherFatigue(g.currentPitcher?.line?.PC ?? 0, g.currentPitcher?.line?.GS === 1),
    boardInfo: {
      pitcher,
      batterLine: batterLine(batterPlayer, Boolean(g.input.isPostseason)),
      pitcherLine: pitcherLine(g.currentPitcher?.player ?? null, Boolean(g.input.isPostseason)),
      batterToday: (() => {
        const l = batterPlayer ? g.battingSide.batterMap.get(batterPlayer.id) : undefined;
        if (!l) return undefined;
        return `${l.AB}타수 ${l.H}안타` + (l.RBI ? ` ${l.RBI}타점` : '') + (l.HR ? ` ${l.HR}홈런` : '');
      })(),
      lineups: { away: boardLineup(g.away, Boolean(g.input.isPostseason)), home: boardLineup(g.home, Boolean(g.input.isPostseason)) },
      awayErrors: g.away.errors,
      homeErrors: g.home.errors,
    },
    lastPitch: g.lastRevealedPitch ? { ...g.lastRevealedPitch } : null,
    lastPlay: g.lastPlay
      ? { ...g.lastPlay, scoredRunnerIds: [...g.lastPlay.scoredRunnerIds], battedBall: g.lastPlay.battedBall ? { ...g.lastPlay.battedBall } : null }
      : null,
    lastPickoff: g.lastPickoff ? { ...g.lastPickoff } : null,
    banner: g.banner ? { ...g.banner } : null,
    linescore: g.getLinescore(),
    stadium,
    isNightDefault: defaultIsNight(ctx.date, stadium.isDome),
    weather: g.input.weather?.condition,
    isPostseason: Boolean(g.input.isPostseason),
    champion: championOf(g),
    month: Number(/^\d{4}-(\d{2})/.exec(ctx.date ?? '')?.[1]) || undefined,
  };
}
