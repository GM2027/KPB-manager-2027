import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { computeCareerBattingRates } from '../../data/playerMetadata';
import type { CareerSave, Player } from '../../types/kbo';
import { cloneCareerState } from '../cloneCareerState';
import { LiveBaseballGame } from '../liveGameEngine';
import { buildRecommendedPostseason30, submitPostseasonRoster } from '../postseasonRosterEngine';
import { isCatcherCapable, setPersonalCatcher } from '../pitcherRoleEngine';
import { searchAllLeaguePlayers } from '../playerRegistry';
import { dismissUserRivalry, ensureRivalryState, findRivalryBetween, toggleUserFocusRivalry } from '../rivalryEngine';
import { computeSalaryCapSummary, isExpansionFloorExempt } from '../salaryCapEngine';
import { prepareLiveUserGame, simulateNextRegularGame } from '../simulator';

const base = createNewCareer({ teamId: 'LG', gmName: '테스트', seed: 11 });
const list = (c: CareerSave): Player[] => Object.values(c.players);

/** 포스트시즌 30인 엔트리: 일반 외국인 투수 1·타자 2 구성도 등록 가능 (3명 모두 같은 포지션만 불가) */
function testPostseasonForeignOnePitcherTwoBatters() {
  const c = cloneCareerState(base);
  const foreigners = list(c).filter((p) => p.teamId === 'LG' && p.category === '외국인' && p.rosterTier === '1군');
  const pitchers = foreigners.filter((p) => p.role === '투수');
  assert.ok(pitchers.length >= 2 && foreigners.length === 3, 'LG 일반 외국인 3명 (투2·타1) 기준');
  // 투수 1명을 타자로 바꿔 투1·타2 구성으로 만든다
  const conv = pitchers[1];
  conv.role = '타자';
  conv.position = '1B';
  conv.stats = { G: 0, PA: 0, AB: 0, H: 0, B2: 0, B3: 0, HR: 0, BB: 0, HBP: 0, SF: 0, SO: 0, R: 0, RBI: 0, SB: 0, TB: 0 };
  const rec = buildRecommendedPostseason30(c, 'LG');
  const ids = [...new Set([...rec.playerIds.filter((id) => c.players[id]?.category !== '외국인'), ...foreigners.map((p) => p.id)])].slice(0, 30);
  if (!ids.includes(conv.id)) ids[ids.length - 1] = conv.id;
  const res = submitPostseasonRoster(c, 'WILDCARD', ids, rec.starterRotationIds);
  const fCount = res.submission.playerIds.filter((id) => c.players[id]?.category === '외국인').length;
  assert.equal(fCount, 3, '투1·타2 외국인 3명 모두 등록');

  // 3명 모두 타자면 거절
  const c2 = cloneCareerState(c);
  const other = c2.players[pitchers[0].id];
  other.role = '타자';
  other.position = 'LF';
  assert.throws(() => submitPostseasonRoster(c2, 'WILDCARD', ids, rec.starterRotationIds), /같은 포지션/);
}

/** 신생 구단 하한액 면제 (2031시즌까지), 기존 구단은 그대로 */
function testExpansionFloorExemption() {
  assert.equal(isExpansionFloorExempt('신생', 2027), true);
  assert.equal(isExpansionFloorExempt('신생', 2031), true);
  assert.equal(isExpansionFloorExempt('신생', 2032), false);
  assert.equal(isExpansionFloorExempt('LG', 2027), false);
  const lg = computeSalaryCapSummary(base, 'LG');
  assert.equal(lg.floorEnabled, true, '기존 구단은 하한제 그대로');
  assert.equal(lg.floorExemptUntilSeason, undefined);
}

/** 라이벌 해제 → 목록에서 빠지고 포스트시즌으로 재생성되지 않음, 중점 지정하면 다시 생김 */
function testRivalryDismiss() {
  let c = cloneCareerState(base);
  ensureRivalryState(c);
  assert.ok(findRivalryBetween(c, 'LG', '두산'));
  c = dismissUserRivalry(c, '두산').nextCareer;
  assert.equal(findRivalryBetween(c, 'LG', '두산'), null);
  assert.ok(c.dismissedRivalryIds?.length === 1);
  // 저장 후 재생성되지 않음
  const reloaded = JSON.parse(JSON.stringify(c)) as CareerSave;
  assert.equal(findRivalryBetween(reloaded, 'LG', '두산'), null);
  c = toggleUserFocusRivalry(c, '두산').nextCareer;
  assert.ok(findRivalryBetween(c, 'LG', '두산'));
  assert.equal(c.dismissedRivalryIds?.length ?? 0, 0);
}

/** 통산 OPS가 연도별 기록(2루타·3루타 포함)과 맞게 계산 */
function testCareerOps() {
  const p = list(base)
    .filter((x) => x.teamId === 'LG' && x.role === '타자' && (x.historicalSeasons ?? []).length >= 3)
    .sort((a, b) => b.ability - a.ability)[0];
  assert.ok(p, '연도별 기록 있는 타자');
  const rows = (p.historicalSeasons ?? []).filter((r) => (r.AB ?? 0) > 0 && typeof r.OPS === 'number');
  const abSum = rows.reduce((s, r) => s + (r.AB ?? 0), 0);
  const weightedOps = rows.reduce((s, r) => s + (r.OPS ?? 0) * (r.AB ?? 0), 0) / Math.max(1, abSum);
  const rates = computeCareerBattingRates(p);
  assert.ok(Math.abs(rates.ops - weightedOps) < 0.06, `통산 OPS ${rates.ops.toFixed(3)} vs 연도별 가중 ${weightedOps.toFixed(3)}`);
}

/** 더블스틸·불펜·전담포수: 실시간 경기와 일반 시뮬에서 동작 */
function testDoubleStealAndPersonalCatcher() {
  let c = cloneCareerState(base);
  c.phase = 'REGULAR_SEASON';
  // 전담포수: 다음 선발투수에게 백업 포수를 지정
  const team = c.teams.LG;
  // LG는 개막 시점 1군 포수가 1명이라 2군 포수 1명을 1군 벤치로 올림
  const minorC = list(c).find((p) => p.teamId === 'LG' && p.rosterTier === '2군' && isCatcherCapable(p))!;
  minorC.rosterTier = '1군';
  minorC.gameDayActive = true;
  team.benchOrder.push(minorC.id);
  const catchers = list(c).filter((p) => p.teamId === 'LG' && p.rosterTier === '1군' && isCatcherCapable(p));
  const starterC = team.lineupOrder
    .map((id) => c.players[id])
    .find((p) => (team.lineupPositions?.[p.id] ?? p.position) === 'C');
  const backup = catchers.find((p) => p.id !== starterC?.id);
  assert.ok(starterC && backup, '주전·백업 포수');
  for (const sid of team.rotationOrder) c = setPersonalCatcher(c, sid, backup!.id);
  assert.throws(() => setPersonalCatcher(c, team.rotationOrder[0], team.rotationOrder[1]), /포수만/);
  const before = c.gamesPlayed;
  c = simulateNextRegularGame(c).nextCareer;
  assert.ok(c.gamesPlayed > before);
  const g = c.gamesLedger.find((x) => x.awayTeam === 'LG' || x.homeTeam === 'LG');
  const box = g?.boxscore;
  const lgBatters = (g?.awayTeam === 'LG' ? box?.awayBatters : box?.homeBatters) ?? [];
  assert.ok(lgBatters.some((b) => b.playerId === backup!.id), '전담포수 선발 출전');

  // 더블스틸
  let tries = 0;
  let done = 0;
  let cc = cloneCareerState(base);
  cc.phase = 'REGULAR_SEASON';
  for (let i = 0; i < 6 && done < 3; i++) {
    const prepared = prepareLiveUserGame(cc);
    if (!prepared) {
      cc = simulateNextRegularGame(cc).nextCareer;
      continue;
    }
    const live = new LiveBaseballGame(prepared.input, 'LG', prepared.seed);
    let guard = 0;
    while (!live.isFinal && guard < 60000) {
      if (live.phase === 'PRE_PA' && live.userIsBatting && live.getTacticAvailability().doubleSteal) {
        tries += 1;
        const runsBefore = live.awayRuns + live.homeRuns;
        const outsBefore = live.outs;
        const r = live.orderDoubleSteal();
        assert.ok(r.ok, r.message);
        assert.ok(live.awayRuns + live.homeRuns >= runsBefore);
        assert.ok(live.isFinal || live.outs >= outsBefore || live.phase !== 'PRE_PA' || live.outs === 0);
        done += 1;
      }
      live.advance();
      guard += 1;
    }
    assert.ok(live.isFinal);
    cc = simulateNextRegularGame(cc).nextCareer;
  }
  assert.ok(tries > 0, '더블스틸 상황 발생');
}

/** 선수 검색 투타겸업 필터 */
function testTwoWaySearchFilter() {
  const c = cloneCareerState(base);
  const p = list(c).find((x) => x.teamId === 'LG' && x.role === '투수' && x.rosterTier === '1군')!;
  p.isTwoWay = true;
  const res = searchAllLeaguePlayers(c, {
    query: '',
    teamFilter: '전체',
    roleFilter: '전체',
    positionFilter: '투타겸업',
    tierFilter: '전체',
    sortBy: 'ability',
    fogOfWarScouting: false,
  } as Parameters<typeof searchAllLeaguePlayers>[1]);
  assert.ok(res.length >= 1);
  assert.ok(res.some((e) => e.kboPlayerId === p.id));
  assert.ok(res.every((e) => e.source !== 'KBO' || Boolean(c.players[e.kboPlayerId ?? '']?.isTwoWay)));
}

const tests: [string, () => void][] = [
  ['포스트시즌 외국인 투1·타2 등록', testPostseasonForeignOnePitcherTwoBatters],
  ['신생 구단 하한액 면제', testExpansionFloorExemption],
  ['라이벌 해제', testRivalryDismiss],
  ['통산 OPS 계산', testCareerOps],
  ['더블스틸·전담포수', testDoubleStealAndPersonalCatcher],
  ['선수 검색 투타겸업 필터', testTwoWaySearchFilter],
];
for (const [name, fn] of tests) {
  fn();
  console.log(`[PASS] ${name}`);
}
console.log('ALL USER REPORT 20261215 TESTS PASSED');
