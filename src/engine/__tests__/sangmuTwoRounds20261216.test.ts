import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  getSangmuNextRoundInfo,
  processMandatorySangmuEnlistments,
  processSangmuSecondRoundIfDue,
  toggleSangmuApplication,
} from '../franchiseSystems';
import { SeededRng } from '../rng';

// [패치 2026.12.16-21] 상무 연 2회 선발 (1차: 시즌 종료 후 → 3월 입대 · 2차: 시즌 초 → 5월 입대)
const base = createNewCareer({ teamId: 'LG', gmName: '상무2회', seed: 4401 });
base.phase = 'REGULAR_SEASON';
const Y = base.season;
const eligible = Object.values(base.players).filter(
  (p) =>
    p.teamId === 'LG' &&
    p.category === '국내' &&
    p.militaryStatus === '미필' &&
    p.age <= 27 &&
    !p.overseasTrainingLocation &&
    ['1군', '2군', '육성'].includes(p.rosterTier)
);
assert.ok(eligible.length >= 2);

// 1) 시즌 초(원서 마감 전)에는 2차 지원 접수
base.currentDate = `${Y}-03-28`;
const info2 = getSangmuNextRoundInfo(base);
assert.equal(info2.round, 2);
assert.equal(info2.applicationsClosed, false);
let c = toggleSangmuApplication(base, eligible[0].id).nextCareer;
c = toggleSangmuApplication(c, eligible[1].id).nextCareer;

// 2) 2차 원서 마감(4/5) 이후 ~ 입대 전에는 지원 변경 불가
const closed = structuredClone(c);
closed.currentDate = `${Y}-04-20`;
assert.equal(getSangmuNextRoundInfo(closed).applicationsClosed, true);
assert.throws(() => toggleSangmuApplication(closed, eligible[2]?.id ?? eligible[0].id), /마감/);

// 3) 입대일 전에는 진행되지 않고, 5/4 이후 첫 경기일에 1회 진행
const run = structuredClone(c);
run.currentDate = `${Y}-04-30`;
assert.equal(processSangmuSecondRoundIfDue(run, new SeededRng(1), `${Y}-04-30`), false);
run.currentDate = `${Y}-05-05`;
run.gamesPlayed = 30;
assert.equal(processSangmuSecondRoundIfDue(run, new SeededRng(1), `${Y}-05-05`), true);
assert.equal(processSangmuSecondRoundIfDue(run, new SeededRng(1), `${Y}-05-08`), false, 'Only once per season');
const rep = run.lastSangmuSelectionReport!;
assert.equal(rep.round, 2);
assert.equal(rep.stages?.find((s) => s.key === 'final')?.date, `${Y}-04-26`);
assert.ok(rep.selected.length >= 5 && rep.selected.length <= 9, `2nd-round intake (${rep.selected.length})`);
assert.equal(rep.forcedActiveDuty.length, 0, 'Forced active duty runs only in round 1');
for (const id of [eligible[0].id, eligible[1].id]) {
  const res = rep.applicants?.find((a) => a.playerId === id);
  assert.ok(res, 'User applicant screened in round 2');
  const p = run.players[id];
  if (res!.result === '최종 합격') {
    assert.equal(p.militaryServiceBranch, '상무');
    assert.equal(p.militaryEnlistDate, `${Y}-05-05`);
    assert.equal(p.militaryReturnSeason, Y + 2, '5월 입대 → 이듬해 11월 전역 → 다다음 시즌 개막 복귀');
    assert.equal(p.militaryReturnRound, 0);
    assert.equal(p.militaryDischargeDate, `${Y + 1}-11-03`);
  } else {
    assert.notEqual(p.militaryServiceBranch, '상무');
  }
}
const perTeam = new Map<string, number>();
for (const s of rep.selected) perTeam.set(s.teamId, (perTeam.get(s.teamId) ?? 0) + 1);
assert.ok([...perTeam.values()].every((n) => n <= 2), 'Per-team cap 2 per round');
assert.deepEqual(run.sangmuApplicantIds, []);

// 4) 2차 이후 지원은 다음 1차(이듬해 3월 입대)로
const info1 = getSangmuNextRoundInfo(run);
assert.equal(info1.round, 1);
assert.equal(info1.enlistYear, Y + 1);

// 5) 1차 선발은 연간 인원의 약 절반 + 만 28세 강제 현역 유지, 1·2차 합계는 기존 연간 규모(16~19명) 수준
const r1 = structuredClone(run);
processMandatorySangmuEnlistments(r1, new SeededRng(2), `${Y + 1}-03-05`);
const rep1 = r1.lastSangmuSelectionReport!;
assert.equal(rep1.round, 1);
assert.ok(rep1.selected.length >= 5 && rep1.selected.length <= 11, `1st-round intake (${rep1.selected.length})`);
assert.ok(rep.selected.length + rep1.selected.length <= 20, 'Annual intake stays at the previous scale');

console.log('sangmuTwoRounds20261216: passed');
