import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { exportCareerJson, importCareerJson } from '../../storage/careerStorage';
import type { CareerSave, Player, Position, TrainingFocus } from '../../types/kbo';
import {
  getTradeBlockIneligibilityReason,
  matchesTradeBlockPreference,
  setTradeBlockPreference,
  solicitTradeBlockCompetingOffers,
  togglePlayerOnTradeBlock,
  TRADE_BLOCK_PREFERENCES,
} from '../incomingTradeEngine';
import { getActiveLineupPins, setLineupPin } from '../lineupPinEngine';
import { applyOptimizedBattingLineup } from '../lineupOptimizer';
import { reconcileTeamLineupPositionsInPlace, validateStartingLineup } from '../lineupValidationEngine';
import { evolvePlayerOotpSubRatingsInPlace } from '../ootpRatingsEngine';
import { changePitcherRole, getPitcherAssignedRole } from '../pitcherRoleEngine';
import { PLAYER_LAB_PROGRAMS, runPlayerLabProgram } from '../playerLabEngine';
import { SeededRng } from '../rng';
import { simulateNextRegularGame } from '../simulator';
import { getTrainingFocusOptions, isTrainingFocusMatched } from '../trainingFocus';
import { callUpPlayer, demotePlayer, reorderLineupOrder, setLineupSlot } from '../transactions';
import { getPitcherGrowthPerfScore } from '../youngPlayerGrowth';
import { cloneCareerState } from '../cloneCareerState';

const base = createNewCareer({ teamId: 'NC', gmName: '테스트', seed: 7 });
const list = (c: CareerSave): Player[] => Object.values(c.players);

/** 희망 대가마다 조건에 맞는 매물만 오고, 같은 매물로 연속 모집해도 막히지 않는다 */
function testTradeBlockPreferences() {
  const target = list(base)
    .filter((p) => p.teamId === 'NC' && getTradeBlockIneligibilityReason(base, p) === null)
    .sort((a, b) => b.ability - a.ability)[8];
  let c = togglePlayerOnTradeBlock(base, target.id).nextCareer;
  for (const pref of TRADE_BLOCK_PREFERENCES) {
    c = setTradeBlockPreference(c, pref);
    const res = solicitTradeBlockCompetingOffers(c);
    c = res.nextCareer;
    assert.ok(res.newOffers.length >= 1, pref);
    for (const o of res.newOffers) {
      assert.ok(matchesTradeBlockPreference(pref, c.players[o.offerPlayerIds[0]]), `${pref}: 핵심 선수 조건`);
      if (pref === '지명권 포함') assert.ok(o.offerDraftPickRound, '지명권 포함 오퍼에는 지명권이 있어야 함');
    }
    const pending = c.incomingTradeOffers!.filter((o) => o.status === '대기' && o.id.startsWith('tb-offer-'));
    assert.equal(pending.length, res.newOffers.length, '이전 모집 오퍼는 만료');
  }
}

/** 적은 이닝의 부진은 비례해서만 반영하고, 하락 사유에는 주원인이 적힌다 */
function testPitcherGrowthReason() {
  assert.ok(getPitcherGrowthPerfScore(9, 1.8, 24) > getPitcherGrowthPerfScore(9, 1.8, 60));
  assert.ok(getPitcherGrowthPerfScore(1, 0.9, 24) < getPitcherGrowthPerfScore(1, 0.9, 60));
  let c: CareerSave = cloneCareerState(base);
  c.phase = 'REGULAR_SEASON';
  while (c.gamesPlayed < 30) c = simulateNextRegularGame(c).nextCareer;
  const down = c.growthLogs.filter((g) => g.delta < 0 && g.coachContribution !== undefined && g.id.startsWith('gr-r'));
  assert.ok(down.length > 0);
  for (const g of down) {
    assert.match(g.reason, /하락 주원인/);
    assert.ok(!g.reason.includes('집중훈련(+0.45)'));
  }
}

/** 순번·위치를 고정하면 자동 배치·수동 이동·부상 보충 뒤에도 유지된다 */
function testLineupPins() {
  const t0 = base.teams.NC;
  const a = t0.lineupOrder[6];
  const b = t0.lineupOrder[1];
  const aPos = t0.lineupPositions[a];
  const bPos = t0.lineupPositions[b];
  let c = setLineupPin(base, a, 'both');
  c = setLineupPin(c, b, 'position');
  let r = applyOptimizedBattingLineup(c).nextCareer;
  assert.equal(r.teams.NC.lineupOrder[6], a);
  assert.equal(r.teams.NC.lineupPositions[a], aPos);
  assert.equal(r.teams.NC.lineupPositions[b], bPos);
  assert.ok(validateStartingLineup(r, 'NC').isValid);

  // 자동 배치가 뽑지 않을 벤치 선수도 고정하면 포함
  const bench = list(base)
    .filter((p) => p.teamId === 'NC' && p.rosterTier === '1군' && p.role === '타자' && !p.injury && !t0.lineupOrder.includes(p.id))
    .sort((x, y) => x.ability - y.ability)[0];
  let d = setLineupSlot(base, 4, bench.id, 'DH');
  d = setLineupPin(d, bench.id, 'order');
  const dr = applyOptimizedBattingLineup(d).nextCareer;
  assert.equal(dr.teams.NC.lineupOrder[4], bench.id);
  assert.ok(validateStartingLineup(dr, 'NC').isValid);

  // 남의 고정 순번으로는 못 옮기고, 다른 선수를 옮겨도 고정 순번은 유지
  assert.throws(() => reorderLineupOrder(r, 0, 6), /고정/);
  const moved = reorderLineupOrder(r, 8, 0);
  assert.equal(moved.teams.NC.lineupOrder[6], a);
  assert.equal(new Set(moved.teams.NC.lineupOrder).size, 9);
  // 고정한 선수를 직접 옮기면 새 순번으로 갱신
  const self = reorderLineupOrder(r, 6, 2);
  assert.equal(self.teams.NC.lineupOrder[2], a);
  assert.equal(getActiveLineupPins(self, 'NC').find((x) => x.playerId === a)!.order, 3);
  // 고정한 위치는 다른 선수가 차지할 수 없음
  const other = r.teams.NC.lineupOrder.find((id) => id !== a && id !== b)!;
  assert.throws(() => setLineupSlot(r, r.teams.NC.lineupOrder.indexOf(other), other, aPos as Position), /고정/);

  // 앞 타순 선수가 부상으로 빠져도 고정 순번 유지
  const hurt = cloneCareerState(r);
  const victim = hurt.players[hurt.teams.NC.lineupOrder[0]];
  victim.injury = { type: 't', description: 't', severity: '경미', daysRemaining: 20 } as unknown as Player['injury'];
  reconcileTeamLineupPositionsInPlace(hurt, 'NC');
  assert.equal(hurt.teams.NC.lineupOrder[6], a);
  assert.equal(hurt.teams.NC.lineupPositions[a], aPos);

  // 건강한 야수가 9명이 안 돼도 자동 배치가 타순을 9명으로 유지
  const short = cloneCareerState(r);
  const hitters = list(short).filter((p) => p.teamId === 'NC' && p.rosterTier === '1군' && p.role === '타자');
  for (const p of hitters.slice(0, hitters.length - 7)) p.injury = victim.injury;
  assert.equal(applyOptimizedBattingLineup(short).nextCareer.teams.NC.lineupOrder.length, 9);

  // 저장·불러오기
  r = importCareerJson(exportCareerJson(r));
  assert.equal(getActiveLineupPins(r, 'NC').length, 2);
  // 은퇴하면 고정 목록에서 빠진다
  const retired = cloneCareerState(r);
  retired.players[a].rosterTier = '은퇴';
  assert.ok(!getActiveLineupPins(retired, 'NC').some((x) => x.playerId === a));
  // 고정이 없으면 기존 결과와 동일
  const plain = applyOptimizedBattingLineup(base).nextCareer;
  assert.ok(validateStartingLineup(plain, 'NC').isValid);
}

/** 1군·2군 투수 모두 보직을 바꿀 수 있고 OVR은 그대로다 */
function testPitcherRoleChange() {
  const minor = list(base).find((p) => p.teamId === 'NC' && p.role === '투수' && p.rosterTier === '2군' && p.position === 'RP')!;
  let c = changePitcherRole(base, minor.id, '선발');
  assert.equal(c.players[minor.id].position, 'SP');
  assert.equal(c.players[minor.id].pitchRole, '선발');
  assert.equal(c.players[minor.id].ability, minor.ability);
  assert.equal(base.players[minor.id].position, 'RP');
  const pen = base.teams.NC.bullpenOrder[2];
  c = changePitcherRole(base, pen, '선발');
  assert.ok(c.teams.NC.rotationOrder.includes(pen) && !c.teams.NC.bullpenOrder.includes(pen));
  const back = changePitcherRole(c, pen, '마무리');
  assert.ok(!back.teams.NC.rotationOrder.includes(pen) && back.teams.NC.bullpenOrder.includes(pen));
  assert.equal(getPitcherAssignedRole(back, back.players[pen]), '마무리');
  assert.equal(
    back.teams.NC.bullpenOrder.filter((id) => back.players[id].pitchRole === '마무리').length,
    1
  );
  assert.throws(() => changePitcherRole(base, base.teams.LG.rotationOrder[0], '마무리'));

  // 마무리는 항상 1명: 마무리를 옮기면 새 마무리가 정해지고, 2군 마무리를 콜업하면 직접 지정한 쪽이 맡는다
  const closers = (x: CareerSave) => x.teams.NC.bullpenOrder.filter((id) => x.players[id].pitchRole === '마무리');
  const others = (x: CareerSave, ids: string[]) =>
    x.teams.NC.bullpenOrder.filter((id) => !ids.includes(id)).map((id) => x.players[id].pitchRole).join();
  const oldCloser = closers(base)[0];
  const vacated = changePitcherRole(base, oldCloser, '추격조');
  assert.equal(closers(vacated).length, 1);
  assert.equal(vacated.players[oldCloser].pitchRole, '추격조');
  const season = cloneCareerState(vacated);
  season.phase = 'REGULAR_SEASON';
  const after = simulateNextRegularGame(season).nextCareer;
  assert.equal(others(after, []), others(vacated, []), '경기 뒤에도 다른 보직이 뒤섞이지 않음');
  let up = demotePlayer(changePitcherRole(base, minor.id, '마무리'), base.teams.NC.bullpenOrder[7]);
  up = cloneCareerState(callUpPlayer(up, minor.id));
  up.phase = 'REGULAR_SEASON';
  up = simulateNextRegularGame(up).nextCareer;
  assert.deepEqual(closers(up), [minor.id]);
}

/** 신인 투수가 전부 불펜으로 등록되지 않고, 기존 세이브도 한 번만 보정된다 */
function testYoungPitcherRoles() {
  const rookies = list(base).filter((p) => p.role === '투수' && p.draftYear === 2027);
  const pos = (n: string) => rookies.find((p) => p.name === n)!.position;
  for (const n of ['하현승', '박근서', '이승원', '이윤성']) assert.equal(pos(n), 'SP', n);
  for (const n of ['곽병진', '이현민', '김진호', '김규민', '박서진']) assert.equal(pos(n), 'RP', n);
  const sp = rookies.filter((p) => p.position === 'SP').length;
  assert.ok(sp >= 20 && sp <= 36, `신인 선발 ${sp}명`);

  const old = cloneCareerState(base);
  old.youngPitcherRoleRevision = undefined;
  const pick = (n: string) => list(old).find((p) => p.name === n && p.draftYear === 2027)!;
  const p1 = pick('박근서');
  p1.position = 'RP';
  p1.pitchRole = '중간';
  const locked = pick('이승원');
  locked.position = 'RP';
  locked.pitchRole = '셋업맨';
  locked.pitchRoleLockedByUser = true;
  const [ovr, pot] = [p1.ability, p1.potential];
  const loaded = importCareerJson(exportCareerJson(old));
  assert.equal(loaded.players[p1.id].position, 'SP');
  assert.deepEqual([loaded.players[p1.id].ability, loaded.players[p1.id].potential], [ovr, pot]);
  assert.equal(loaded.players[locked.id].position, 'RP', '직접 지정한 보직 유지');
  loaded.players[p1.id].position = 'RP';
  loaded.players[p1.id].pitchRole = '중간';
  assert.equal(importCareerJson(exportCareerJson(loaded)).players[p1.id].position, 'RP', '보정은 1회만');
}

/** 세부 훈련은 OVR 상승폭은 같고 해당 능력치가 더 오른다 */
function testDetailedTraining() {
  const batter = list(base).find((p) => p.role === '타자' && !p.isTwoWay && p.age <= 24 && p.potential - p.ability >= 15 && p.ootpRatings?.batting)!;
  const pitcher = list(base).find((p) => p.role === '투수' && !p.isTwoWay && p.age <= 24 && p.potential - p.ability >= 15 && p.ootpRatings?.pitching)!;
  const grow = (src: Player, f: TrainingFocus) => {
    const p = structuredClone(src);
    p.trainingFocus = f;
    assert.ok(isTrainingFocusMatched(p), String(f));
    for (let i = 0; i < 3; i++) {
      evolvePlayerOotpSubRatingsInPlace({ player: p, season: 2027, date: '2027-05-01', ovrDelta: 1, potDelta: 0, reason: 't', rng: new SeededRng(i + 3) });
    }
    assert.equal(p.ability, src.ability + 3);
    return p.ootpRatings!;
  };
  assert.ok(grow(batter, '파워').batting!.hrPower.cur > grow(batter, '컨택').batting!.hrPower.cur);
  assert.ok(grow(batter, '컨택').batting!.babip.cur > grow(batter, '파워').batting!.babip.cur);
  assert.ok(grow(batter, '선구안').batting!.eye.cur > grow(batter, '파워').batting!.eye.cur);
  assert.ok(grow(pitcher, '구속').pitching!.avgVelocityKmh > pitcher.ootpRatings!.pitching!.avgVelocityKmh);
  assert.ok(getTrainingFocusOptions(batter).includes('타격') && !getTrainingFocusOptions(batter).includes('구속'));

  for (const id of ['PITCHER_STAMINA', 'BATTER_STAMINA', 'SPEED_BASERUNNING', 'DEFENSE_DRILL'] as const) {
    const prog = PLAYER_LAB_PROGRAMS.find((x) => x.id === id)!;
    const who = list(base).find((p) => p.teamId === 'NC' && p.role === prog.role && p.rosterTier === '2군' && !p.injury && !p.overseasTrainingLocation)!;
    const r = runPlayerLabProgram(base, who.id, id);
    assert.match(r.record.resultSummary, /→/, id);
    assert.ok(r.nextCareer.players[who.id].ability >= who.ability);
    const reloaded = importCareerJson(exportCareerJson(r.nextCareer));
    if (id === 'PITCHER_STAMINA') {
      assert.equal(reloaded.players[who.id].ootpRatings!.pitching!.stamina, r.nextCareer.players[who.id].ootpRatings!.pitching!.stamina);
    }
  }
}

const tests: [string, () => void][] = [
  ['트레이드 블록 조건별 매물', testTradeBlockPreferences],
  ['타순 고정', testLineupPins],
  ['투수 보직 변경', testPitcherRoleChange],
  ['젊은 투수 선발·불펜 구분', testYoungPitcherRoles],
  ['훈련 세분화·특훈 추가', testDetailedTraining],
  ['투수 성장 판정·사유', testPitcherGrowthReason],
];
/** 가상 리그 전환(2026-12-18): 실존 선수 이름·실측 기록을 직접 검사하던 항목은 기본 로스터에 실존 선수가 없어 건너뜀 (함수는 보존 · 실데이터 개인 패치 적용 시 재사용) */
const VIRTUAL_LEAGUE_SKIP = new Set<string>([
  '젊은 투수 선발·불펜 구분',
]);
for (const [name, fn] of tests) {
  if (VIRTUAL_LEAGUE_SKIP.has(name)) {
    console.log(`[SKIP] ${name} (실존 선수 데이터 전용)`);
    continue;
  }
  fn();
  console.log(`[PASS] ${name}`);
}
console.log('ALL USER REPORT B TESTS PASSED');