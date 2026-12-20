import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  computeSangmuRoundTargetIntake,
  getSangmuNextRoundInfo,
  processMandatorySangmuEnlistments,
  processSangmuSecondRoundIfDue,
  SANGMU_ANNUAL_INTAKE_MAX,
  SANGMU_ANNUAL_INTAKE_MIN,
  SANGMU_ROSTER_MAX,
  SANGMU_ROSTER_MIN,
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

// 1) 시즌 초(원서 마감 전)에는 2차 지원 접수 · 구단별 지원 인원 제한 없음 (5명 이상 지원 가능)
base.currentDate = `${Y}-03-28`;
const info2 = getSangmuNextRoundInfo(base);
assert.equal(info2.round, 2);
assert.equal(info2.applicationsClosed, false);
assert.ok(eligible.length >= 5, 'LG must have >= 5 eligible unserved players');
let c = base;
for (let i = 0; i < 5; i++) {
  c = toggleSangmuApplication(c, eligible[i].id).nextCareer;
}
assert.equal(c.sangmuApplicantIds?.length, 5, 'No per-club application cap (5+ applicants allowed)');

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
assert.ok(rep.selected.length >= 6 && rep.selected.length <= 13, `2nd-round intake (${rep.selected.length})`);
assert.equal(rep.forcedActiveDuty.length, 0, 'Forced active duty runs only in round 1');
for (const id of eligible.slice(0, 5).map((p) => p.id)) {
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
assert.deepEqual(run.sangmuApplicantIds, []);

// 3b) 구단별 합격 인원 제한 없음 검증: 한 구단의 최상위 성적 지원자 4명이 모두 한 회차에 최종 합격 가능
const unlimitedCheck = structuredClone(base);
unlimitedCheck.currentDate = `${Y}-03-28`;
const top4 = eligible.slice(0, 4);
let uc = unlimitedCheck;
for (const p of top4) {
  uc.players[p.id].injury = null;
  uc.players[p.id].ability = 86;
  uc.players[p.id].potential = 92;
  uc.players[p.id].futuresStats = { G: 90, AB: 340, H: 132, HR: 24, RBI: 90, outs: 180, ER: 14, SO: 95, W: 10, L: 1, BB: 20, B2: 24 };
  uc = toggleSangmuApplication(uc, p.id).nextCareer;
}
const fixedScreening = new Map(
  top4.map((p) => [p.id, { score: 99, summary: '최상위 성적' }])
);
processMandatorySangmuEnlistments(uc, new SeededRng(101), `${Y}-05-05`, fixedScreening, { round: 2 });
const lgAccepted = uc.lastSangmuSelectionReport!.selected.filter((s) => s.teamId === 'LG');
assert.ok(lgAccepted.length >= 3, `구단별 합격 인원 제한 없음 — 단일 구단 3명 이상 동시 합격 가능 (got ${lgAccepted.length})`);

// 3c) '입대 예정' 상태 선수가 2차 선발에 지원해도 누락되지 않고 정상 심사됨
const plannedCheck = structuredClone(base);
plannedCheck.currentDate = `${Y}-03-28`;
const plannedPlayer = plannedCheck.players[eligible[0].id];
plannedPlayer.militaryStatus = '입대 예정';
const pcApplied = toggleSangmuApplication(plannedCheck, plannedPlayer.id).nextCareer;
processMandatorySangmuEnlistments(pcApplied, new SeededRng(202), `${Y}-05-05`, undefined, { round: 2 });
assert.ok(
  pcApplied.lastSangmuSelectionReport!.applicants?.some((a) => a.playerId === plannedPlayer.id),
  '입대 예정 지원자가 2차 선발 심사에서 누락되면 안 됨'
);

// 4) 2차 이후 지원은 다음 1차(이듬해 3월 입대)로
const info1 = getSangmuNextRoundInfo(run);
assert.equal(info1.round, 1);
assert.equal(info1.enlistYear, Y + 1);

// 5) 1차 + 2차 연간 신규 선발 15~25명 내외 · 상무 전체 선수단 25~35명 유지
const r1 = structuredClone(run);
processMandatorySangmuEnlistments(r1, new SeededRng(2), `${Y + 1}-03-05`);
const rep1 = r1.lastSangmuSelectionReport!;
assert.equal(rep1.round, 1);
assert.ok(rep1.selected.length >= 8 && rep1.selected.length <= 14, `1st-round intake (${rep1.selected.length})`);
const annualTotal = rep.selected.length + rep1.selected.length;
assert.ok(
  annualTotal >= SANGMU_ANNUAL_INTAKE_MIN && annualTotal <= SANGMU_ANNUAL_INTAKE_MAX,
  `Annual intake must stay within 15~25 (got ${annualTotal})`
);

// 정원 함수 경계값 검증 (선수단 25~35명 / 연간 15~25명)
for (const cur of [10, 15, 20, 25, 30]) {
  const t1 = computeSangmuRoundTargetIntake({ currentSangmuCount: cur, imminentDischargeCount: 0, round: 1 });
  const t2 = computeSangmuRoundTargetIntake({
    currentSangmuCount: cur + t1,
    imminentDischargeCount: Math.round(cur * 0.4),
    round: 2,
    firstRoundSelectedThisYear: t1,
  });
  assert.ok(t1 + t2 >= SANGMU_ANNUAL_INTAKE_MIN && t1 + t2 <= SANGMU_ANNUAL_INTAKE_MAX, `cur=${cur}: ${t1}+${t2}`);
  const afterRoster = cur + t1 - Math.round(cur * 0.4) + t2;
  assert.ok(afterRoster >= SANGMU_ROSTER_MIN && afterRoster <= SANGMU_ROSTER_MAX, `cur=${cur} afterRoster=${afterRoster}`);
}

console.log('sangmuTwoRounds20261216: passed');
