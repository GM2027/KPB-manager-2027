import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { TEAM_IDS } from '../../data/kboTeams';
import { exportCareerJson, importCareerJson } from '../../storage/careerStorage';
import type { CareerSave, PitcherStats, PitchTypeName, Player } from '../../types/kbo';
import { cloneCareerState } from '../cloneCareerState';
import { runSpringCamp, SPRING_CAMP_LOCATIONS } from '../deepFranchise';
import { getPitcherSkills } from '../gamePlayEngine';
import { validateStartingLineup } from '../lineupValidationEngine';
import { getDevelopmentPitchingEdge, getPitchProfile } from '../pitchDevelopmentEffects';
import {
  advanceTeamDevelopmentInPlace,
  assessNewPitch,
  assessPosition,
  assessRole,
  cancelDevelopmentProject,
  changePrimaryPosition,
  getPitchRemovalBlock,
  getDisplayedSuccessChance,
  getOwnDevProject,
  getPrimaryChangeBlock,
  getRecommendedNewPitches,
  getRecommendedRoles,
  MAX_ACTIVE_DEV_PROJECTS,
  MAX_ARSENAL_SIZE,
  PRIMARY_CHANGE_PROFICIENCY,
  removePitchFromArsenal,
  startDevelopmentProject,
} from '../playerDevelopmentEngine';
import { applyPositionTrainingProgressInPlace, computeEffectiveFieldingAtPosition, getPositionProficiency } from '../positionEngine';
import { executeStoveLeagueProgram } from '../stoveLeagueSpringCampEngine';
import { updateRosterPlacement } from '../transactions';

const base = createNewCareer({ teamId: 'LG', gmName: '테스트', seed: 24 });
base.finances.cashBalanceBillion = 200;
const list = (c: CareerSave): Player[] => Object.values(c.players);
const mine = (c: CareerSave) =>
  list(c).filter((p) => p.teamId === c.playerTeamId && ['1군', '2군'].includes(p.rosterTier) && !p.injury && !p.isTwoWay && !p.overseasTrainingLocation && p.militaryStatus !== '복무 중' && p.category === '국내');
const pitchesOf = (p: Player) => p.ootpRatings!.pitching!.pitches;

/** 팀 10경기 주기 훈련 (정규시즌 연결부와 같은 순서) */
function tick(c: CareerSave, games: number) {
  applyPositionTrainingProgressInPlace(c, c.playerTeamId);
  advanceTeamDevelopmentInPlace(c, c.playerTeamId, games, `${c.season}-06-01`);
}
function runUntilDone(c: CareerSave, id: string, max = 60): CareerSave {
  const next = cloneCareerState(c);
  for (let g = 1; g <= max && next.players[id].devProject; g++) tick(next, g * 10);
  assert.ok(!next.players[id].devProject, '과제가 끝나야 함');
  return next;
}

function testChanceDiffersByPlayer() {
  const p = mine(base).find((x) => x.role === '투수' && !pitchesOf(x).some((y) => y.name === '포크볼'))!;
  const chance = (edit: (x: Player, c: CareerSave) => void, pitch: PitchTypeName = '포크볼') => {
    const c = cloneCareerState(base);
    edit(c.players[p.id], c);
    return assessNewPitch(c, c.players[p.id], pitch).successChance;
  };
  const slot = (armSlot: '오버핸드' | '언더핸드') => (x: Player) => { x.pitchRepertoire = { ...x.pitchRepertoire!, armSlot }; };
  assert.ok(chance((x) => { x.age = 20; }) > chance((x) => { x.age = 35; }), '나이');
  assert.ok(chance(slot('오버핸드')) > chance(slot('언더핸드')), '투구폼');
  assert.ok(chance((x) => { x.ootpRatings!.pitching!.avgVelocityKmh = 151; }) > chance((x) => { x.ootpRatings!.pitching!.avgVelocityKmh = 135; }), '구속');
  assert.ok(chance((x) => { x.ootpRatings!.pitching!.control.cur = 82; }) > chance((x) => { x.ootpRatings!.pitching!.control.cur = 40; }), '제구');
  assert.ok(chance((x) => { pitchesOf(x)[1].name = '스플리터'; }) > chance((x) => { pitchesOf(x)[1].name = '커브'; }), '보유 구종');
  assert.ok(chance((x) => { x.potential = Math.min(99, x.ability + 14); }) > chance((x) => { x.potential = x.ability; }), '성장 가능성');
  const coach = (v: number) => (_: Player, c: CareerSave) => {
    const k = c.coaches.LG.find((x) => x.role === '투수코치')!;
    k.subRatings = { ...k.subRatings, development: v, controlCoaching: v };
  };
  assert.ok(chance(coach(92)) > chance(coach(60)), '투수코치');
  const rec = getRecommendedNewPitches(base, p, 3);
  assert.equal(rec.length, 3);
  assert.ok(rec.every((r) => !pitchesOf(p).some((x) => x.name === r.pitch) && r.coachOpinion.length > 10), '미보유 구종만 추천');
}

function testApprovalRequiredAndNoDateChange() {
  // 승인 없이는 어떤 과제도 시작되지 않음
  const idle = cloneCareerState(base);
  for (let g = 10; g <= 140; g += 10) tick(idle, g);
  assert.ok(list(idle).filter((p) => p.teamId === 'LG').every((p) => !p.devProject && !p.devHistory?.length && !p.positionTrainingTarget), '승인 없는 훈련 없음');

  const p = mine(base).find((x) => x.role === '투수' && pitchesOf(x).length <= 4 && getRecommendedNewPitches(base, x, 1)[0]?.block === null)!;
  const pitch = getRecommendedNewPitches(base, p, 1)[0].pitch;
  const c = startDevelopmentProject(base, p.id, { kind: 'NEW_PITCH', pitch });
  assert.ok(!base.players[p.id].devProject, '원본 세이브 불변');
  assert.equal(c.players[p.id].devProject?.approvedBy, '단장');
  assert.equal(c.currentDate, base.currentDate);
  assert.equal(c.gamesPlayed, base.gamesPlayed);
  assert.equal(c.currentSeriesIndex, base.currentSeriesIndex);
  assert.equal(c.rngState, base.rngState);
  assert.equal(pitchesOf(c.players[p.id]).length, pitchesOf(p).length, '승인 직후에는 구종이 늘지 않음');
  // 동시 진행 금지
  assert.throws(() => startDevelopmentProject(c, p.id, { kind: 'PITCH_POLISH', pitch: pitchesOf(p)[0].name }), /진행 중/);
  // 타 구단 선수 금지
  const other = list(base).find((x) => x.teamId !== 'LG' && x.role === '투수' && x.rosterTier === '1군')!;
  assert.throws(() => startDevelopmentProject(base, other.id, { kind: 'NEW_PITCH', pitch }), /우리 구단/);
  // 중단해도 능력치 그대로
  const stopped = cancelDevelopmentProject(c, p.id);
  assert.equal(stopped.players[p.id].devProject, null);
  assert.equal(stopped.players[p.id].devHistory?.[0].outcome, '중단');
  assert.equal(stopped.players[p.id].ability, p.ability);
}

function testNewPitchLifecycleAndLimits() {
  const outcomes = new Set<string>();
  let learned: CareerSave | null = null;
  let learnedId = '';
  for (const p of mine(base).filter((x) => x.role === '투수')) {
    const rec = getRecommendedNewPitches(base, p, 12);
    for (const r of [rec[0], rec[rec.length - 1]]) {
      if (!r || r.block) continue;
      const done = runUntilDone(startDevelopmentProject(base, p.id, { kind: 'NEW_PITCH', pitch: r.pitch }), p.id);
      const q = done.players[p.id];
      const h = q.devHistory!.at(-1)!;
      outcomes.add(h.outcome);
      const item = pitchesOf(q).find((x) => x.name === r.pitch);
      assert.ok(q.ability >= p.ability && q.ability <= p.ability + 1, `OVR ${p.ability}→${q.ability}`);
      assert.equal(q.potential, p.potential, 'POT 유지');
      if (h.outcome === '실패') assert.equal(item, undefined, '실패하면 구종이 늘지 않음');
      else {
        assert.ok(item && item.cur <= 56 && item.cur < item.pot, `낮은 완성도로 시작 (${item?.cur}/${item?.pot})`);
        assert.equal(pitchesOf(q).reduce((s, x) => s + x.usagePct, 0), 100, '사용률 합 100');
        if (item.cur < 50 && item.pot >= 60 && p.age <= 28) { learned = done; learnedId = p.id; }
      }
    }
  }
  assert.ok(outcomes.size >= 3, `결과가 다양함: ${[...outcomes].join(', ')}`);

  // 습득 직후 제한: 같은 시즌 추가 습득 금지, 다음 시즌에도 완성도 55 전에는 금지
  assert.ok(learned);
  const c = cloneCareerState(learned!);
  const q = c.players[learnedId];
  const target = getRecommendedNewPitches(c, q, 1)[0];
  assert.match(target.block ?? '', /한 시즌에 하나/);
  c.season += 1;
  assert.match(assessNewPitch(c, q, target.pitch).block ?? '', /완성도를/);

  // 실전 등판으로 완성도 성장, 잠재 완성도를 넘지 않음
  const item = pitchesOf(q).find((x) => x.acquiredSeason !== undefined)!;
  const before = item.cur;
  const st = q.stats as PitcherStats;
  for (let g = 10; g <= 140; g += 10) {
    st.outs = (st.outs ?? 0) + 24;
    tick(c, g);
  }
  assert.ok(item.cur > before && item.cur <= item.pot, `실전 성장 ${before}→${item.cur}`);

  // 최대 구종 수
  const full = cloneCareerState(base);
  const f = full.players[learnedId];
  for (const n of ['스위퍼', '너클커브', '서클체인지업', '싱커', '커터'] as PitchTypeName[]) {
    if (pitchesOf(f).length < MAX_ARSENAL_SIZE && !pitchesOf(f).some((x) => x.name === n)) pitchesOf(f).push({ ...pitchesOf(f)[0], name: n });
  }
  assert.match(getRecommendedNewPitches(full, f, 1)[0].block ?? '', /최대/);
}

function testPolishAndRemoval() {
  const p = mine(base).find((x) => x.role === '투수' && x.age <= 28 && pitchesOf(x).length >= 4 && pitchesOf(x).some((y) => y.pot - y.cur >= 8))!;
  const pitch = pitchesOf(p).find((y) => y.pot - y.cur >= 8)!;
  let c = startDevelopmentProject(base, p.id, { kind: 'PITCH_POLISH', pitch: pitch.name, focus: '구위' });
  c = runUntilDone(c, p.id);
  const q = c.players[p.id];
  if (q.devHistory![0].outcome !== '실패') {
    const after = pitchesOf(q).find((x) => x.name === pitch.name)!;
    assert.ok((after.detail?.stuff ?? 0) > 0, '구위 집중 훈련 반영');
    assert.ok(getPitchProfile(q, after).stuff > getPitchProfile(p, pitch).stuff - 1);
    assert.ok(getDevelopmentPitchingEdge(q, true).stuff > -1.3);
  }
  // 집중 훈련 강점이 실제 경기 능력에 반영되고 상한이 있음
  const boosted = cloneCareerState(c).players[p.id];
  boosted.pitchArsenalCustomized = true;
  const plain = getPitcherSkills(boosted, 0, 0, 0, true);
  for (const x of pitchesOf(boosted)) x.detail = { stuff: 10, control: 10, movement: 10, veloKmh: 3 };
  const strong = getPitcherSkills(boosted, 0, 0, 0, true);
  assert.ok(strong.stuff > plain.stuff && strong.control > plain.control && strong.hitPrevent > plain.hitPrevent, '경기 반영');
  assert.ok(strong.stuff - plain.stuff <= 4.5, '상한');
  // 구속은 구종별로 다름
  const prof = pitchesOf(boosted).map((x) => getPitchProfile(boosted, x));
  assert.ok(prof.every((x) => x.maxKmh > x.avgKmh) && new Set(prof.map((x) => x.avgKmh)).size > 1, '구종별 평균·최고 구속');

  const removable = mine(base).filter((x) => x.role === '투수').flatMap((x) => pitchesOf(x).filter((y) => !getPitchRemovalBlock(x, y.name)).map((y) => [x, y.name] as const))[0];
  assert.ok(removable, '제외 가능한 구종');
  const [r, name] = removable;
  const cut = removePitchFromArsenal(base, r.id, name);
  assert.ok(!pitchesOf(cut.players[r.id]).some((x) => x.name === name));
  assert.equal(cut.players[r.id].ability >= r.ability && cut.players[r.id].ability <= r.ability + 1, true);
  assert.equal(cut.players[r.id].devHistory?.[0].kind, 'PITCH_REMOVE');
  const top = [...pitchesOf(r)].sort((a, b) => b.cur - a.cur)[0].name;
  assert.throws(() => removePitchFromArsenal(base, r.id, top), '주력 구종 제외 금지');
  // 불러오기 후에도 제외한 구종이 되살아나지 않음
  const loaded = importCareerJson(exportCareerJson(cut));
  assert.deepEqual(pitchesOf(loaded.players[r.id]).map((x) => x.name), pitchesOf(cut.players[r.id]).map((x) => x.name));
}

function testPositionConversion() {
  const hitters = mine(base).filter((x) => x.role === '타자');
  // 적합도 방향: 유격수는 2루가 1루보다 쉽고, 내야수의 포수 전향은 막힘
  const ss = list(base).filter((x) => x.role === '타자' && x.position === 'SS' && !x.isTwoWay && x.rosterTier === '1군');
  const mean = (pos: 'C' | '2B' | 'LF') => ss.reduce((s, x) => s + assessPosition(base, x, pos).suitability, 0) / ss.length;
  assert.ok(mean('2B') > mean('LF') && mean('LF') > mean('C'), '포지션별 적합도');
  assert.ok(ss.every((x) => assessPosition(base, x, 'C').block), '내야수의 포수 전향 제한');

  const p = hitters.find((x) => x.position !== 'C' && x.age <= 28 && (['1B', 'LF', 'RF', '2B', '3B'] as const).some((t) => {
    const a = assessPosition(base, x, t);
    return !a.block && a.proficiency < 50 && a.suitability >= 45;
  }))!;
  const target = (['1B', 'LF', 'RF', '2B', '3B'] as const).find((t) => {
    const a = assessPosition(base, p, t);
    return !a.block && a.proficiency < 50 && a.suitability >= 45;
  })!;
  const prof0 = getPositionProficiency(p, target);
  assert.ok(getPrimaryChangeBlock(base, p, target), '숙련도 부족 시 주 포지션 변경 불가');
  assert.throws(() => changePrimaryPosition(base, p.id, target), /숙련도/);

  let c = startDevelopmentProject(base, p.id, { kind: 'POSITION', position: target });
  assert.ok(!c.players[p.id].secondaryPositions?.includes(target), '훈련만으로 획득 처리되지 않음');
  const step = cloneCareerState(c);
  tick(step, 10);
  assert.ok(getPositionProficiency(step.players[p.id], target) - prof0 <= 8, '한 번에 크게 오르지 않음');
  c = runUntilDone(c, p.id);
  const q = c.players[p.id];
  const prof1 = getPositionProficiency(q, target);
  assert.ok(prof1 >= 60 && prof1 < 70, `보조 포지션 획득 숙련도 ${prof1}`);
  assert.ok(q.secondaryPositions?.includes(target));
  assert.ok(computeEffectiveFieldingAtPosition(q, target).penalty < computeEffectiveFieldingAtPosition(p, target).penalty, '숙련도가 낮을수록 수비 제한');
  assert.equal(q.ability, p.ability);
  assert.match(assessPosition(c, q, target).block ?? '', /한 시즌에 한 번/);
  // 획득 뒤 재계산해도 숙련도가 저절로 뛰지 않음
  assert.equal(getPositionProficiency(importCareerJson(exportCareerJson(c)).players[p.id], target), prof1);

  // 다음 시즌 주전급까지 훈련 → 주 포지션 변경
  c.season += 1;
  c = startDevelopmentProject(c, p.id, { kind: 'POSITION', position: target });
  c = runUntilDone(c, p.id);
  const ready = c.players[p.id];
  assert.ok(getPositionProficiency(ready, target) >= PRIMARY_CHANGE_PROFICIENCY, `주전급 숙련도 ${getPositionProficiency(ready, target)}`);
  const oldPos = ready.position;
  const oldProf = getPositionProficiency(ready, oldPos);
  const changed = changePrimaryPosition(c, p.id, target);
  const r = changed.players[p.id];
  assert.equal(r.position, target);
  assert.ok(r.secondaryPositions?.includes(oldPos));
  assert.equal(getPositionProficiency(r, oldPos), oldProf, '기존 숙련도 유지');
  assert.ok(r.ability <= ready.ability && r.ability >= ready.ability - 3 && r.potential === ready.potential, 'OVR 상승 없음·하락 3 이내');
  assert.throws(() => changePrimaryPosition(changed, p.id, oldPos), /한 시즌/);
  const loaded = importCareerJson(exportCareerJson(changed));
  assert.equal(loaded.players[p.id].position, target, '불러오기 후에도 전향 유지');
  assert.equal(loaded.players[p.id].devHistory?.length, 3);
}

function testLineupIntegration() {
  // 선발 야수의 주 포지션을 바꿔도 라인업 포지션이 겹치지 않음
  const c = cloneCareerState(base);
  const ts = c.teams.LG;
  assert.ok(validateStartingLineup(c).isValid);
  const starter = ts.lineupOrder.map((id) => c.players[id]).find((p) => ['SS', '2B', '3B'].includes(p.position) && !p.isTwoWay && !p.injury)!;
  delete ts.lineupPositions[starter.id];
  const wasValid = validateStartingLineup(c).isValid;
  starter.positionProficiency = { ...starter.positionProficiency, '1B': 85 };
  const next = changePrimaryPosition(c, starter.id, '1B');
  if (wasValid) assert.ok(validateStartingLineup(next).isValid, validateStartingLineup(next).summary);
  // 미획득 포지션 배치는 기존 라인업 검증이 경고
  const other = next.teams.LG.lineupOrder.map((id) => next.players[id]).find((p) => p.position === 'LF' || p.position === 'RF' || p.position === 'CF')!;
  const ssHolder = Object.entries(next.teams.LG.lineupPositions).find(([, pos]) => pos === 'SS')?.[0];
  const prevPos = next.teams.LG.lineupPositions[other.id];
  next.teams.LG.lineupPositions[other.id] = 'SS';
  if (ssHolder) next.teams.LG.lineupPositions[ssHolder] = prevPos;
  assert.ok(validateStartingLineup(next).unfamiliarWarnings.some((w) => w.playerId === other.id), '미획득 포지션 경고');

  // 선수단 화면의 기존 포지션 훈련 선택도 같은 과제로 연결
  const bench = mine(base).find((x) => x.role === '타자' && x.position === 'CF' && !assessPosition(base, x, '1B').block);
  if (bench) {
    const on = updateRosterPlacement(base, bench.id, { positionTrainingTarget: '1B' });
    assert.equal(on.players[bench.id].devProject?.targetPosition, '1B');
    const off = updateRosterPlacement(on, bench.id, { positionTrainingTarget: null });
    assert.ok(!off.players[bench.id].devProject && !off.players[bench.id].positionTrainingTarget);
  }
}

function testRoleConversion() {
  const pits = mine(base).filter((x) => x.role === '투수');
  const byStamina = cloneCareerState(base);
  const s = byStamina.players[pits[0].id];
  s.ootpRatings!.pitching!.stamina = 78;
  const high = assessRole(byStamina, s, '선발').suitability;
  s.ootpRatings!.pitching!.stamina = 40;
  assert.ok(high > assessRole(byStamina, s, '선발').suitability, '선발은 체력');
  s.ootpRatings!.pitching!.stuff.cur = 85;
  const stuffHigh = assessRole(byStamina, s, '마무리').suitability;
  s.ootpRatings!.pitching!.stuff.cur = 50;
  assert.ok(stuffHigh > assessRole(byStamina, s, '마무리').suitability, '마무리는 구위');

  const deltas = new Set<number>();
  let checked = 0;
  for (const p of list(base).filter((x) => x.role === '투수' && x.rosterTier === '2군' && x.position === 'SP' && !x.isTwoWay && !x.injury && x.militaryStatus !== '복무 중' && !x.overseasTrainingLocation).slice(0, 24)) {
    const c0 = cloneCareerState(base);
    c0.players[p.id].teamId = 'LG';
    if (assessRole(c0, c0.players[p.id], '중간계투').block) continue;
    let c = startDevelopmentProject(c0, p.id, { kind: 'ROLE', role: '중간계투' });
    const q = c.players[p.id];
    assert.equal(q.position, 'RP');
    assert.equal(q.ability, p.ability);
    assert.ok(q.roleAdaptation!.value < 100);
    deltas.add(q.roleAdaptation!.bullpenStuffDelta);
    if (checked++ < 6) {
      const early = getDevelopmentPitchingEdge(q, false);
      assert.ok(early.control < 0, '적응 기간에는 제구 손해');
      c = runUntilDone(c, p.id);
      assert.ok(c.players[p.id].roleAdaptation!.value > q.roleAdaptation!.value);
      assert.equal(c.players[p.id].potential, p.potential);
      assert.ok(c.players[p.id].devHistory!.length === 1);
    }
  }
  const v = [...deltas];
  assert.ok(v.some((x) => x > 0.4) && v.some((x) => x < 0), `불펜 전향 구위 변화는 개인차: ${v.slice(0, 8).join(', ')}`);

  // 불펜 → 선발: 체력을 키움
  const pen = pits.find((x) => x.rosterTier === '2군' && x.position === 'RP' && x.age <= 27 && x.ootpRatings!.pitching!.stamina < 58);
  if (pen) {
    const up = runUntilDone(startDevelopmentProject(base, pen.id, { kind: 'ROLE', role: '선발' }), pen.id);
    assert.ok(up.players[pen.id].ootpRatings!.pitching!.stamina > pen.ootpRatings!.pitching!.stamina);
    assert.equal(up.players[pen.id].ability, pen.ability);
  }
  assert.equal(getRecommendedRoles(base, pits[0]).length, 5);
}

function testCampsAndProjectLimit() {
  const p = mine(base).find((x) => x.role === '투수' && x.rosterTier === '1군' && !getRecommendedNewPitches(base, x, 1)[0]?.block)!;
  const c = startDevelopmentProject(base, p.id, { kind: 'NEW_PITCH', pitch: getRecommendedNewPitches(base, p, 1)[0].pitch });
  const camp = runSpringCamp(c, SPRING_CAMP_LOCATIONS[0].id, '컨디션중심', []).nextCareer.players[p.id];
  assert.ok((camp.devProject?.ticks ?? 99) >= 3, '스프링캠프 훈련 진척');
  const fin = executeStoveLeagueProgram(c, 'FINISH_CAMP').nextCareer.players[p.id];
  assert.ok((fin.devProject?.ticks ?? 99) >= 2, '마무리캠프 훈련 진척');

  let many = base;
  for (const x of mine(base).filter((y) => y.role === '투수')) {
    const r = getRecommendedNewPitches(many, many.players[x.id], 1)[0];
    if (r && !r.block) many = startDevelopmentProject(many, x.id, { kind: 'NEW_PITCH', pitch: r.pitch });
  }
  assert.ok(list(many).filter((x) => x.teamId === 'LG' && x.devProject).length <= MAX_ACTIVE_DEV_PROJECTS);

  // 다른 구단으로 옮기면 과제 종료
  const moved = cloneCareerState(c);
  moved.players[p.id].teamId = 'KT';
  advanceTeamDevelopmentInPlace(moved, 'KT', 10, '2027-05-01');
  assert.equal(moved.players[p.id].devProject, null);
  assert.equal(moved.players[p.id].devHistory!.at(-1)!.outcome, '중단');
}

function testOldSave() {
  const raw = JSON.parse(exportCareerJson(base));
  const s = JSON.stringify(raw);
  assert.ok(!s.includes('"devProject":{') && !s.includes('"roleAdaptation":{'), '새 필드가 없는 세이브');
  const loaded = importCareerJson(s);
  for (const p of list(base)) {
    const q = loaded.players[p.id];
    assert.equal(q.ability, p.ability);
    assert.equal(q.potential, p.potential);
    assert.equal(q.position, p.position);
  }
  // 훈련 이력이 없는 투수는 경기 능력 보정 0
  assert.ok(list(loaded).every((p) => { const e = getDevelopmentPitchingEdge(p, true); return e.stuff === 0 && e.control === 0 && e.prevent === 0; }));
}

/** 12시즌 동안 전 구단 훈련만 반복: 능력치 인플레이션·구종 과다·이력 유실이 없는지 */
function testLongRunStability() {
  const c = cloneCareerState(base);
  const active = () => list(c).filter((p) => ['1군', '2군', '육성'].includes(p.rosterTier));
  const start = new Map(active().map((p) => [p.id, [p.ability, p.potential]]));
  let entries = 0;
  for (let y = 0; y < 12; y++) {
    for (let g = 10; g <= 140; g += 10) {
      for (const p of active()) if (p.role === '투수' && 'outs' in p.stats) p.stats.outs = (p.stats.outs ?? 0) + 12;
      for (const t of TEAM_IDS) {
        applyPositionTrainingProgressInPlace(c, t);
        advanceTeamDevelopmentInPlace(c, t, g, `${c.season}-07-01`);
      }
    }
    const n = list(c).reduce((s, p) => s + (p.devHistory?.length ?? 0), 0);
    assert.ok(n > entries, '이력이 계속 쌓임');
    entries = n;
    c.season += 1;
    for (const p of list(c)) { p.seasonRatingDelta = 0; if ('outs' in p.stats) p.stats.outs = 0; }
  }
  const kinds = new Set(list(c).flatMap((p) => (p.devHistory ?? []).map((h) => h.kind)));
  assert.ok(kinds.has('NEW_PITCH') && kinds.has('POSITION') && kinds.has('ROLE') && kinds.has('PITCH_POLISH'), `AI 구단 과제 종류: ${[...kinds].join(', ')}`);
  let gain = 0;
  for (const p of active()) {
    const [ovr, pot] = start.get(p.id)!;
    gain += p.ability - ovr;
    assert.equal(p.potential, pot, `${p.id} POT 유지`);
    assert.ok(p.ability <= p.potential && p.ability >= ovr - 3 && p.ability <= ovr + 6, `${p.id} OVR ${ovr}→${p.ability}`);
    if (p.role === '투수') assert.ok(pitchesOf(p).length <= MAX_ARSENAL_SIZE && pitchesOf(p).every((x) => x.cur <= x.pot && x.cur <= 100));
  }
  assert.ok(Math.abs(gain / start.size) < 0.6, `평균 OVR 변화 ${(gain / start.size).toFixed(2)}`);
  assert.ok(list(c).every((p) => p.teamId !== 'LG' || !p.devHistory?.length), 'AI 훈련이 우리 구단에 적용되지 않음');
  const loaded = importCareerJson(exportCareerJson(c));
  assert.equal(list(loaded).reduce((s, p) => s + (p.devHistory?.length ?? 0), 0), entries, '이력 영구 저장');
  console.log(`  12시즌: 이력 ${entries}건, 평균 OVR 변화 ${(gain / start.size).toFixed(2)}`);
}

/** 패치 2026.12.24-3 회귀 */
function testRegressions() {
  // 중단한 보직 전향의 적응 감점은 서서히 사라짐
  const pit = mine(base).find((x) => x.role === '투수' && !assessRole(base, x, '롱릴리프').block)!;
  let c = cloneCareerState(cancelDevelopmentProject(startDevelopmentProject(base, pit.id, { kind: 'ROLE', role: '롱릴리프' }), pit.id));
  assert.ok(getDevelopmentPitchingEdge(c.players[pit.id], false).control < 0);
  for (let g = 10; g <= 280; g += 10) tick(c, g);
  assert.equal(c.players[pit.id].roleAdaptation!.value, 100);

  // 구속 훈련도 경기 능력에 반영
  const fast = cloneCareerState(base).players[pit.id];
  fast.pitchArsenalCustomized = true;
  const before = getPitcherSkills(fast, 0, 0, 0, true).stuff;
  for (const x of pitchesOf(fast)) x.detail = { veloKmh: 3 };
  assert.ok(getPitcherSkills(fast, 0, 0, 0, true).stuff > before);

  // 이적 전 구단의 과제는 새 과제를 막지 않고 정리됨
  const target = mine(base).find((x) => x.role === '투수' && !getRecommendedNewPitches(base, x, 1)[0]?.block)!;
  const pitch = getRecommendedNewPitches(base, target, 1)[0].pitch;
  c = cloneCareerState(startDevelopmentProject(base, target.id, { kind: 'NEW_PITCH', pitch }));
  c.players[target.id].devProject!.teamId = 'KT';
  assert.equal(getOwnDevProject(c.players[target.id]), null);
  const again = startDevelopmentProject(c, target.id, { kind: 'NEW_PITCH', pitch }).players[target.id];
  assert.equal(again.devProject?.teamId, 'LG');
  assert.equal(again.devHistory?.length, 1);

  // 투타겸업 선수가 타자로 전환해도 구종 과제 유지
  c = cloneCareerState(startDevelopmentProject(base, target.id, { kind: 'NEW_PITCH', pitch }));
  c.players[target.id].isTwoWay = true;
  c.players[target.id].role = '타자';
  advanceTeamDevelopmentInPlace(c, 'LG', 10, '2027-05-01');
  assert.ok(c.players[target.id].devProject);

  // 전향 뒤 원래 자리로 돌아오면 OVR 복구 (그 이상은 오르지 않음)
  let restored = 0;
  for (const h of mine(base).filter((x) => x.role === '타자' && x.position !== 'DH')) {
    const at = h.position === '1B' ? 'LF' : '1B';
    c = cloneCareerState(base);
    c.players[h.id].positionProficiency = { ...c.players[h.id].positionProficiency, [at]: 85 };
    c = cloneCareerState(changePrimaryPosition(c, h.id, at));
    if (c.players[h.id].ability === h.ability) continue;
    c.season += 1;
    assert.equal(changePrimaryPosition(c, h.id, h.position).players[h.id].ability, h.ability);
    if (++restored >= 3) break;
  }
  assert.ok(restored > 0);
  assert.ok(getDisplayedSuccessChance('ROLE', 0.8) < 0.8 && getDisplayedSuccessChance('NEW_PITCH', 0.88) < 0.88);
}

const cases: [string, () => void][] = [
  ['습득 확률 차이', testChanceDiffersByPlayer],
  ['승인 필수·날짜 불변', testApprovalRequiredAndNoDateChange],
  ['신규 구종·제한', testNewPitchLifecycleAndLimits],
  ['구종 강화·제외', testPolishAndRemoval],
  ['포지션 전향', testPositionConversion],
  ['라인업 연결', testLineupIntegration],
  ['보직 전향', testRoleConversion],
  ['캠프·동시 과제', testCampsAndProjectLimit],
  ['기존 세이브', testOldSave],
  ['버그 수정 회귀', testRegressions],
  ['장기 안정성', testLongRunStability],
];
let failed = 0;
for (const [name, fn] of cases) {
  const t = Date.now();
  try {
    fn();
    console.log(`[PASS] ${name} (${Date.now() - t}ms)`);
  } catch (e) {
    failed++;
    console.log(`[FAIL] ${name}: ${(e as Error).stack?.split('\n').slice(0, 6).join('\n')}`);
  }
}
if (failed > 0) process.exit(1);
console.log('[PASS] playerDevelopment20261224');
