/** 우리 구단 선수 국가대표 발탁 팝업: 새 대회에서 우리 선수가 뽑힌 경우만, 한 번만 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { buildNationalCallupNotices, getNationalOverseasMembers, nationalNoticeKeys } from '../../utils/nationalCallupNotice';
import { checkAndAutoRunNationalTeamEvents, runNationalTeamTournament, settleFinishedNationalTournamentsInPlace } from '../franchiseSystems';
import { confirmAwardsCeremonyAndEnterOffseason } from '../kboAwardsEngine';
import { SeededRng } from '../rng';
import { simulateNextRegularGame } from '../simulator';
import { advanceToNextSeason } from '../transactions';
import type { CareerSave } from '../../types/kbo';

const ids = (c: { nationalTeamEvents?: { id: string }[] }) => new Set((c.nationalTeamEvents ?? []).map((e) => e.id));

const base = createNewCareer({ teamId: 'LG', gmName: '테스터', seed: 1227, skipPreGameEditor: true });
base.phase = 'REGULAR_SEASON';
const after = runNationalTeamTournament(base).nextCareer;
const ev = after.nationalTeamEvents![0];
const mine = ev.selectedPlayers.filter((s) => s.teamId === 'LG');
assert.ok(mine.length > 0, '우리 구단 발탁 선수가 있는 조건');

const notices = buildNationalCallupNotices(after, ids(base));
assert.equal(notices.length, 1);
assert.equal(notices[0].tournamentName, ev.tournamentName);
assert.deepEqual(notices[0].rows.map((r) => r.player.id), mine.map((s) => s.playerId), '우리 선수만 표시');
assert.ok(notices[0].rows.every((r) => r.dutyEndRound === after.activeNationalTeamDuty!.endRound), '결장 종료 라운드 표시');
assert.equal(buildNationalCallupNotices(after, ids(after)).length, 0, '이미 알린 대회는 다시 띄우지 않음');

// 정규시즌이 끝난 뒤 대회는 결장 없음
const late = structuredClone(base);
late.gamesPlayed = late.totalRegularGames;
const lateRows = buildNationalCallupNotices(runNationalTeamTournament(late).nextCareer, new Set()).flatMap((n) => n.rows);
assert.ok(lateRows.length > 0 && lateRows.every((r) => r.dutyEndRound === null));

// 다른 구단 선수만 뽑히면 알리지 않음
const others = structuredClone(base);
for (const p of Object.values(others.players)) if (p.teamId === 'LG') p.overseasTrainingLocation = '테스트 연수';
assert.equal(buildNationalCallupNotices(runNationalTeamTournament(others).nextCareer, new Set()).length, 0);

// 2026-12-30 소집과 결과 분리: 결과·보상·병역 특례는 대회가 끝난 뒤에만
const news = (c: CareerSave, head: string) => (c.newsFeed ?? []).filter((n) => n.headline.startsWith(head)).length;
const spoiled = (c: CareerSave) =>
  JSON.stringify([c.nationalTeamEvents, (c.newsFeed ?? []).filter((n) => n.category === '국제·병역')]).match(/준우승|\[우승\]|4강 진출|조별리그|동메달/);
{
  // 시즌 중 대회: 소집 기간 6경기가 끝나면 발표
  assert.equal(ev.pending, true);
  assert.equal(ev.compensationDaysAwarded, undefined);
  assert.equal(spoiled(after), null, '소집 때 성적이 보이지 않음');
  assert.equal(news(after, '[국제대회 결과]'), 0);
  assert.equal(notices[0].kind, '발탁');
  const pid = mine[0].playerId;
  const days = after.players[pid].nationalTeamBonusDays ?? 0;
  let c = after;
  for (let g = 0; g < 5; g++) c = simulateNextRegularGame(c).nextCareer;
  assert.equal(c.nationalTeamEvents![0].pending, true, '5경기까지는 진행 중');
  const before = nationalNoticeKeys(c);
  c = simulateNextRegularGame(c).nextCareer;
  const done = c.nationalTeamEvents![0];
  assert.ok(!done.pending && done.resultTitle && done.mvpName && done.compensationDaysAwarded! > 0);
  assert.equal(news(c, '[국제대회 결과]'), 1);
  assert.equal(c.players[pid].nationalTeamBonusDays, days + done.compensationDaysAwarded!);
  const res = buildNationalCallupNotices(c, before);
  assert.deepEqual(res.map((n) => [n.kind, n.resultTitle]), [['결과', done.resultTitle]]);
  assert.equal(buildNationalCallupNotices(c, nationalNoticeKeys(c)).length, 0);
  // 한꺼번에 여러 경기를 진행했으면 결과만 한 번
  assert.deepEqual(buildNationalCallupNotices(c, nationalNoticeKeys(base)).map((n) => n.kind), ['결과']);
}
{
  // 시즌 뒤 대회(프리미어12): 정규시즌 끝에 소집 → 시상식 뒤 발표, 시상식을 건너뛰어도 해를 넘기기 전 확정
  const c = structuredClone(base);
  c.gamesPlayed = c.totalRegularGames;
  checkAndAutoRunNationalTeamEvents(c, new SeededRng(3));
  assert.equal(c.nationalTeamEvents![0].pending, true);
  assert.equal(spoiled(c), null);
  assert.equal(buildNationalCallupNotices(c, new Set())[0].afterSeason, true);
  c.phase = 'OFFSEASON';
  const awarded = confirmAwardsCeremonyAndEnterOffseason(c).nextCareer;
  assert.ok(!awarded.nationalTeamEvents![0].pending);
  assert.equal(news(awarded, '[국제대회 결과]'), 1);
  assert.equal(c.nationalTeamEvents![0].pending, true, '원본 저장은 그대로');
  const rolled = advanceToNextSeason(c).nextCareer;
  assert.ok(!rolled.nationalTeamEvents!.find((e) => e.id === c.nationalTeamEvents![0].id)!.pending);
}
{
  // 올림픽: 병역 특례는 메달이 확정된 뒤에만 (해외파 포함)
  let medal = 0;
  for (let i = 0; i < 8; i++) {
    const c = structuredClone(base);
    c.season = 2028;
    c.rngState = 5000 + i * 7919;
    const called = runNationalTeamTournament(c).nextCareer;
    const e0 = called.nationalTeamEvents![0];
    for (const sel of e0.selectedPlayers) assert.equal(called.players[sel.playerId].militaryStatus, c.players[sel.playerId].militaryStatus);
    const end = structuredClone(called);
    end.gamesPlayed = e0.resultRound! - 1;
    assert.equal(settleFinishedNationalTournamentsInPlace(end, '2028-08-01').length, 0);
    end.gamesPlayed = e0.resultRound!;
    assert.equal(settleFinishedNationalTournamentsInPlace(end, '2028-08-01').length, 1);
    const e1 = end.nationalTeamEvents!.find((e) => e.id === e0.id)!;
    assert.ok(!e1.pending);
    if (!e1.militaryExemptionGranted) continue;
    medal++;
    for (const sel of e1.selectedPlayers) assert.ok(['군필', '면제', '해당 없음', '예술·체육요원'].includes(end.players[sel.playerId].militaryStatus ?? ''), sel.playerName);
    if (medal >= 2) break;
  }
  assert.ok(medal > 0);
}
{
  // 해외파 표시: 새 대회는 명단 그대로, 예전 저장은 설명 글에서
  const abroad = ev.overseasPlayers!;
  assert.ok(abroad.length > 0 && abroad.every((o) => o.name && o.clubName && o.position));
  assert.equal(notices[0].overseas.length, abroad.length);
  const old = { ...ev, overseasPlayers: undefined, summary: '… · 해외파 합류: 가나다(LA 다저스), 라마바(샌디에이고 파드리스 (AAA)) (해외파 병역특례: 가나다) · 소집 기간' };
  assert.deepEqual(getNationalOverseasMembers(old).map((o) => [o.name, o.clubName]), [['가나다', 'LA 다저스'], ['라마바', '샌디에이고 파드리스 (AAA)']]);
  assert.equal(getNationalOverseasMembers({ ...old, summary: '없음' }).length, 0);
}

console.log('nationalCallupNotice20261227: ALL PASSED');