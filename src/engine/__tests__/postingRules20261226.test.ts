/** 해외 포스팅 규정: 신청 기간·승인·30일 협상·재신청·한도·이전 세이브 호환 */
import { setThreeSeasonRecord } from './overseasRecordFixture';
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { CareerSave, Player } from '../../types/kbo';
import { advanceCalendarToDate } from '../calendarAdvanceEngine';
import { advanceGameDateByDays } from '../calendarEngine';
import { processOffseasonOtherClubMlbPostings } from '../franchiseSystems';
import { getPostingRolloverBlocker, getPostingWindow, hasPlayerAttemptedMlbPosting } from '../postingRules';
import { confirmAwardsCeremonyAndEnterOffseason } from '../kboAwardsEngine';
import { SeededRng } from '../rng';
import {
  claimPostingFeeToCash,
  decideMlbPostingApproval,
  enterNextSeasonOffseason,
  evaluateMlbPostingReadiness,
  getClubSeasonMlbPostingRecords,
  getExternalFaMarket,
  requestMlbPosting,
  resolveMlbPosting,
  shouldStayForPostingWindow,
  submitMlbPosting,
} from '../transactions';

const base = createNewCareer({ teamId: '한화', gmName: '포스팅규정', seed: 1226, skipPreGameEditor: true });
base.phase = 'OFFSEASON';
base.currentDate = '2027-11-10';
base.gamesPlayed = 144;
const clubPlayers = Object.values(base.players).filter(
  (p) => p.teamId === '한화' && p.category === '국내' && p.rosterTier === '1군' && p.militaryStatus !== '복무 중'
);
const setStar = (p: Player, ability = 90, age = 26) =>
  Object.assign(setThreeSeasonRecord(p, 2027, '최상위'), { serviceYears: 7, registrationDays: 1015, ability, potential: 95, age, injury: null });
const [starA, starB] = clubPlayers;
for (const p of clubPlayers) p.serviceYears = Math.min(p.serviceYears, 5), (p.registrationDays = Math.min(p.registrationDays ?? 0, 700));
for (const p of [starA, starB]) {
  setStar(p);
  Object.assign(p.contract, { yearsRemaining: 3, isFAEligible: false, status: '확정', endSeason: 2030 });
}
const at = (iso: string, src: CareerSave = base): CareerSave => Object.assign(structuredClone(src), { currentDate: iso });
const headlines = (c: CareerSave) => (c.newsFeed ?? []).map((n) => n.headline);

// 1. 신청 기간 11/1 ~ 12/5 (양 끝 날 포함)
{
  assert.throws(() => requestMlbPosting(at('2027-10-31'), starA.id), /11월 1일 ~ 12월 5일/);
  assert.throws(() => requestMlbPosting(at('2027-12-06'), starA.id), /2028-11-01부터/);
  assert.equal(requestMlbPosting(at('2027-11-01'), starA.id).nextCareer.postingRecords[0].status, '심사중');
  assert.equal(requestMlbPosting(at('2027-12-05'), starA.id).nextCareer.postingRecords[0].status, '심사중');
  assert.throws(() => requestMlbPosting(at('2027-11-10'), clubPlayers[5].id), /7시즌/);
}

// 2. 신청 → 단장 승인 필수 → 공시·30일 협상. 단계마다 뉴스
const requested = requestMlbPosting(base, starA.id).nextCareer;
{
  assert.equal(requested.players[starA.id].postedThisYear ?? false, false, '승인 전에는 공시되지 않음');
  assert.equal(getClubSeasonMlbPostingRecords(requested).length, 0, '승인 전에는 구단 한도를 차지하지 않음');
  assert.ok(headlines(requested)[0].includes('포스팅 신청'));
  assert.throws(() => requestMlbPosting(requested, starA.id), /이미 접수/);

  const denied = decideMlbPostingApproval(requested, requested.postingRecords[0].id, false).nextCareer;
  assert.equal(denied.postingRecords[0].status, '승인거절');
  assert.equal(denied.players[starA.id].teamId, '한화');
  assert.equal(denied.players[starA.id].rosterTier, '1군');
  assert.ok(headlines(denied)[0].includes('포스팅 불허'));
  assert.equal(evaluateMlbPostingReadiness(denied.players[starA.id], denied).eligible, true, '거절은 실패 기록이 아님');
}
const approved = decideMlbPostingApproval(requested, requested.postingRecords[0].id, true).nextCareer;
{
  const rec = approved.postingRecords[0];
  assert.deepEqual([rec.status, rec.announcedDate, rec.deadlineDate], ['협상중', '2027-11-11', '2027-12-11']);
  assert.ok(rec.offersExpectedDate! > rec.announcedDate && rec.offersExpectedDate! < rec.deadlineDate);
  assert.equal(rec.offers.length, 0, '결과는 협상 기간에 나온다');
  assert.ok(headlines(approved)[0].includes('포스팅 승인'));
  assert.throws(() => submitMlbPosting(approved, starB.id), /이적 한도\(1명\)/);
}

// 3. 날짜 진행 → 제안 도착에서 멈춤 → 단장이 수락해야 계약
const withOffers = (want: '메이저계약' | '마이너계약' | null, src: CareerSave) => {
  for (let i = 0; i < 80; i++) {
    const c = structuredClone(src);
    c.rngState = (c.rngState + i * 7919) >>> 0;
    const res = advanceCalendarToDate(c, '2027-12-31');
    const rec = res.nextCareer.postingRecords.find((r) => r.playerId === starA.id)!;
    if ((rec.offers[0]?.contractTier ?? null) === want) return { res, rec };
  }
  throw new Error('no seed for ' + want);
};
{
  // 다른 이유(FA·트레이드 제안)로 먼저 멈출 수 있으므로 하루 단위 함수로 제안 도착일까지 진행
  let c = structuredClone(approved);
  for (let i = 0; i < 40 && !c.postingRecords[0].offersChecked; i++) c = advanceGameDateByDays(c, 14).nextCareer;
  assert.equal(c.currentDate, c.postingRecords[0].offersExpectedDate, '제안 도착일을 건너뛰지 않음');
}
const goTo = (src: CareerSave, days = 60) => {
  let c = src;
  for (let i = 0; i < days && c.postingRecords.find((r) => r.playerId === starA.id)!.status === '협상중'; i++) {
    c = advanceGameDateByDays(c, 14).nextCareer;
  }
  return c;
};
const offered = (level: '최상위' | '좋음' | '부진', want: '메이저계약' | '마이너계약' | null) => {
  for (let i = 0; i < 80; i++) {
    const c = structuredClone(approved);
    setThreeSeasonRecord(c.players[starA.id], 2027, level).ability = level === '부진' ? 95 : 80; // OVR은 영향 없음
    c.rngState = (c.rngState + i * 7919) >>> 0;
    let n = c;
    while (!n.postingRecords[0].offersChecked) n = advanceGameDateByDays(n, 14).nextCareer;
    if ((n.postingRecords[0].offers[0]?.contractTier ?? null) === want) return n;
  }
  throw new Error('no seed for ' + want);
};
const major = offered('최상위', '메이저계약');
{
  assert.ok(headlines(major).some((h) => h.includes('메이저리그 계약 제안')));
  assert.match(getPostingRolloverBlocker(major) ?? '', /결정을 기다리고/);
  assert.throws(() => enterNextSeasonOffseason(major), /결정을 기다리고/, '결정하지 않고 새 시즌으로 넘어갈 수 없음');
  const signed = resolveMlbPosting(major, major.postingRecords[0].id, 0).nextCareer;
  assert.equal(signed.players[starA.id].rosterTier, '해외이적');
  assert.ok(headlines(signed)[0].includes('진출 확정'));
  // 이적료는 이번 시즌에 쓰지 않고, 새 시즌 예산 배정 뒤에 자동으로 더해져 다음 시즌에 쓴다
  assert.throws(() => claimPostingFeeToCash(signed, signed.postingRecords[0].id), /다음 시즌 운영 예산/);
  const fee = Number(((signed.postingRecords[0].feePaidUsd * 1350) / 100_000_000).toFixed(2));
  assert.ok(fee > 0);
  const near = (a: number | null, b: number, msg: string) => assert.ok(Math.abs((a ?? 0) - b) < 0.02, `${msg}: ${a} / ${b}`);
  const noFee = structuredClone(signed);
  noFee.postingRecords[0].feePaidUsd = 0;
  const plain = enterNextSeasonOffseason(noFee).nextCareer;
  const rolled = enterNextSeasonOffseason(signed).nextCareer;
  near(rolled.finances.cashBalanceBillion, (plain.finances.cashBalanceBillion ?? 0) + fee, '새 시즌 자금에 이적료 추가');
  assert.equal(rolled.finances.postingRevenueBillion, fee, '새 시즌 수입으로 기록');
  assert.equal(rolled.clubFinances?.['한화']?.cashBalanceBillion, rolled.finances.cashBalanceBillion);
  const paidRec = rolled.postingRecords.find((r) => r.playerId === starA.id)!;
  assert.ok(paidRec.fundsClaimedToCash);
  assert.throws(() => claimPostingFeeToCash(rolled, paidRec.id), /이미/, '중복 수령 불가');
  // 이전 버전에서 먼저 편입해 둔 세이브: 남은 금액이 반환되지 않고 새 시즌으로 이월
  const early = structuredClone(signed);
  early.finances.cashBalanceBillion = (early.finances.cashBalanceBillion ?? 0) + fee;
  early.postingRecords[0].fundsClaimedToCash = true;
  early.postingRecords[0].convertedCashBillion = fee;
  near(enterNextSeasonOffseason(early).nextCareer.finances.cashBalanceBillion, (plain.finances.cashBalanceBillion ?? 0) + fee, '먼저 편입한 이적료 이월');
  // 이미 다 써 버린 이적료는 다시 주지 않음
  const spent = structuredClone(early);
  spent.finances.cashBalanceBillion = 0;
  const spentPlain = structuredClone(noFee);
  spentPlain.finances.cashBalanceBillion = 0;
  near(enterNextSeasonOffseason(spent).nextCareer.finances.cashBalanceBillion, enterNextSeasonOffseason(spentPlain).nextCareer.finances.cashBalanceBillion ?? 0, '쓴 금액은 이월 없음');
  assert.throws(() => submitMlbPosting(signed, starB.id), /이적 한도\(1명\)/, '1명이 이적하면 같은 오프시즌 추가 불가');
  assert.equal(getPostingRolloverBlocker(signed), null);
}

// 4. 마이너리그 계약
{
  const minor = offered('좋음', '마이너계약');
  const offer = minor.postingRecords[0].offers[0];
  assert.equal(offer.postingFeeUsd, Math.round(offer.guaranteedUsdMillions * 250_000), '이적료는 계약금의 25%');
  const signed = resolveMlbPosting(minor, minor.postingRecords[0].id, 0).nextCareer;
  const exp = signed.mlbExports!.find((m) => m.playerName === starA.name)!;
  assert.equal(exp.contractTier, '마이너계약');
  assert.equal(exp.status, '마이너 AAA');
}

// 4-2. OVR이 아니라 최근 3시즌 성적: 성적이 나쁘면 OVR이 높아도 제안이 없고, AI 구단 선수도 포스팅에 나서지 않음
{
  for (const want of ['메이저계약', '마이너계약'] as const) assert.throws(() => offered('부진', want), /no seed/);
  const c = structuredClone(base);
  const p = c.players[starA.id];
  const chance = () => {
    const r = evaluateMlbPostingReadiness(p, c);
    return r.acceptanceChancePct + (r.minorLeagueChancePct ?? 0);
  };
  setThreeSeasonRecord(p, 2027, '부진').ability = 99;
  assert.equal(chance(), 0);
  setThreeSeasonRecord(p, 2027, '최상위').ability = 60;
  assert.ok(chance() > 0);
  p.historicalSeasons = p.historicalSeasons!.slice(0, 1);
  assert.equal(chance(), 0, '한 시즌 반짝 성적으로는 제안이 없음');
  setThreeSeasonRecord(p, 2024, '최상위');
  assert.equal(chance(), 0, '3시즌보다 오래된 성적은 보지 않음');

  for (let i = 1; i <= 12; i++) {
    const a = at('2027-11-08');
    for (const q of Object.values(a.players)) if (q.category === '국내') setThreeSeasonRecord(q, 2027, '부진');
    const ai = Object.values(a.players).find((q) => q.teamId === 'KT' && q.category === '국내' && q.rosterTier === '1군')!;
    setThreeSeasonRecord(setStar(ai, 95), 2027, '부진').overseasInterest = '적극희망';
    Object.assign(ai.contract, { yearsRemaining: 3, isFAEligible: false, status: '확정' });
    assert.equal(processOffseasonOtherClubMlbPostings(a, new SeededRng(i * 97), { seasonKey: 2027, postingDate: '2027-11-08' }).length, 0);
  }
}

// 5. 30일 안에 계약 못 하면 원소속 복귀, 다음 해 11월 1일부터 재신청
{
  for (const src of [major, offered('부진', null)]) {
    const failed = goTo(src);
    const rec = failed.postingRecords.find((r) => r.playerId === starA.id)!;
    assert.equal(rec.status, '협상결렬');
    assert.equal(rec.resolvedDate, rec.deadlineDate);
    assert.equal(failed.players[starA.id].teamId, '한화');
    assert.equal(failed.players[starA.id].rosterTier, '1군');
    assert.ok(headlines(failed).some((h) => h.includes('포스팅 결렬')));
    assert.throws(() => requestMlbPosting(at('2027-12-05', failed), starA.id), /2028-11-01부터 다시 신청/);

    const rolled = enterNextSeasonOffseason(failed).nextCareer;
    assert.equal(rolled.season, 2028);
    assert.throws(() => requestMlbPosting(rolled, starA.id), /다시 신청|신청 기간/);
    const nextNov = structuredClone(rolled);
    nextNov.offseasonRolledOverSeason = undefined;
    nextNov.currentDate = '2028-11-01';
    setStar(nextNov.players[starA.id]);
    Object.assign(nextNov.players[starA.id].contract, { yearsRemaining: 2, isFAEligible: false, status: '확정' });
    nextNov.players[starA.id].rosterTier = '1군';
    assert.equal(hasPlayerAttemptedMlbPosting(nextNov, nextNov.players[starA.id]), false);
    assert.equal(requestMlbPosting(nextNov, starA.id).nextCareer.postingRecords[0].status, '심사중');
  }
}

// 6. 승인 대기 신청은 12/5에 멈추고, 넘기면 자동 종료 (자동 승인 없음)
{
  let c = requestMlbPosting(at('2027-11-30'), starA.id).nextCareer;
  assert.match(getPostingRolloverBlocker(c) ?? '', /승인을 기다리고/);
  c = advanceGameDateByDays(c, 14).nextCareer;
  assert.equal(c.currentDate, '2027-12-05');
  assert.equal(c.postingRecords[0].status, '심사중');
  c = advanceGameDateByDays(c, 1).nextCareer;
  assert.equal(c.postingRecords[0].status, '승인거절');
  assert.equal(c.players[starA.id].rosterTier, '1군');
}

// 7. 시상식 직후 신청 기간 유지 판단
{
  assert.equal(shouldStayForPostingWindow(base), true, '도전할 만한 선수가 있으면 신청 기간에 머문다');
  const none = structuredClone(base);
  for (const id of [starA.id, starB.id]) Object.assign(none.players[id], { serviceYears: 3, registrationDays: 400 });
  assert.equal(shouldStayForPostingWindow(none), false, '대상이 없으면 종전처럼 바로 새해로');
  assert.equal(shouldStayForPostingWindow(at('2027-12-10')), false);
}

// 7-2. 실제 흐름: 한국시리즈가 10월에 끝나도 시상식을 마치면 신청 기간이 열려 바로 신청할 수 있음
{
  const oct = at('2027-10-22');
  oct.pendingAwardsCeremonySeason = 2027;
  const n = confirmAwardsCeremonyAndEnterOffseason(oct).nextCareer;
  assert.equal(n.currentDate, '2027-11-12');
  assert.equal(shouldStayForPostingWindow(n), true);
  assert.equal(requestMlbPosting(n, starA.id).nextCareer.postingRecords[0].status, '심사중');
  // 이미 11월 이후면 날짜를 되돌리지 않음
  assert.equal(confirmAwardsCeremonyAndEnterOffseason(at('2027-11-20')).nextCareer.currentDate, '2027-11-20');
  // 시상식을 이미 마치고 10월에 멈춰 있는 세이브도 11월 1일로 이동 가능
  let stuck = at('2027-10-22');
  for (let i = 0; i < 20 && stuck.currentDate! < '2027-11-01'; i++) {
    stuck = advanceCalendarToDate(stuck, '2027-11-01').nextCareer;
  }
  assert.equal(stuck.currentDate, '2027-11-01');
  assert.equal(getPostingWindow(stuck).isOpen, true);
}

// 8. AI 구단도 신청 기간에 공시하고 30일 안에 결과
{
  let resolved = 0;
  for (let i = 1; i <= 12; i++) {
    const c = at('2027-11-08');
    const ai = Object.values(c.players).find((p) => p.teamId === 'KT' && p.category === '국내' && p.rosterTier === '1군')!;
    setStar(ai, 92);
    Object.assign(ai.contract, { yearsRemaining: 3, isFAEligible: false, status: '확정' });
    const posted = processOffseasonOtherClubMlbPostings(c, new SeededRng(i * 97), { seasonKey: 2027, postingDate: '2027-11-08' });
    if (posted.length === 0) continue;
    const rec = c.postingRecords[0];
    assert.equal(rec.status, '협상중');
    assert.notEqual(c.players[posted[0].id].rosterTier, '해외이적', '공시 즉시 이적하지 않음');
    let n: CareerSave = c;
    while (n.postingRecords.find((r) => r.id === rec.id)!.status === '협상중') n = advanceGameDateByDays(n, 14).nextCareer;
    const done = n.postingRecords.find((r) => r.id === rec.id)!;
    assert.ok(['계약성사', '협상결렬'].includes(done.status));
    assert.ok(done.resolvedDate! <= done.deadlineDate);
    assert.equal(n.players[rec.playerId].rosterTier, done.status === '계약성사' ? '해외이적' : '1군');
    resolved++;
  }
  assert.ok(resolved > 0);
}

// 8-2. 해를 넘긴 뒤 결렬이 확정돼도 다음 11월에는 다시 신청 가능 (1년 더 막히지 않음)
{
  const c = structuredClone(approved);
  c.season = 2028;
  c.offseasonRolledOverSeason = 2028;
  c.currentDate = '2028-01-10';
  c.players[starA.id].postedThisYear = false;
  const failed = resolveMlbPosting(c, c.postingRecords[0].id, null).nextCareer;
  assert.equal(hasPlayerAttemptedMlbPosting(failed, failed.players[starA.id]), true);
  failed.offseasonRolledOverSeason = undefined;
  failed.currentDate = '2028-11-01';
  assert.equal(hasPlayerAttemptedMlbPosting(failed, failed.players[starA.id]), false);
}

// 9. 이전 세이브: 새 필드 없는 '협상중' 기록은 날짜가 지나도 자동 종료되지 않고, 단장이 그대로 마무리
{
  const legacy = structuredClone(base);
  legacy.players[starA.id].postedThisYear = true;
  legacy.players[starA.id].mlbPostingAttempted = true;
  legacy.postingRecords = [
    {
      id: 'legacy-1',
      playerId: starA.id,
      playerName: starA.name,
      teamId: '한화',
      cycleSeason: 2027,
      requestedDate: '2027-11-05',
      announcedDate: '2027-11-06 08:00 EST',
      deadlineDate: '2027-12-06 17:00 EST',
      offers: [{ mlbTeam: 'Los Angeles Monarchs', years: 4, guaranteedUsdMillions: 40, postingFeeUsd: 7_625_000 }],
      status: '협상중',
      feePaidUsd: 0,
    },
  ];
  assert.equal(getPostingRolloverBlocker(legacy), null);
  let c = legacy;
  while (c.currentDate! < '2027-12-20') c = advanceGameDateByDays(c, 14).nextCareer;
  assert.equal(c.postingRecords[0].status, '협상중');
  assert.equal(resolveMlbPosting(c, 'legacy-1', 0).nextCareer.players[starA.id].rosterTier, '해외이적');

  // 지난 시즌 실패 이력만 남은 세이브의 선수는 이번 신청 기간에 다시 도전 가능
  const oldFail = structuredClone(base);
  oldFail.players[starA.id].mlbPostingAttempted = true;
  oldFail.postingRecords = [{ ...legacy.postingRecords[0], cycleSeason: 2026, requestedDate: '2026-11-05', status: '협상결렬', offers: [] }];
  assert.equal(evaluateMlbPostingReadiness(oldFail.players[starA.id], oldFail).eligible, true);
  // JSON 저장·불러오기 왕복
  assert.deepEqual(JSON.parse(JSON.stringify(approved)).postingRecords, approved.postingRecords);
  assert.equal(getPostingWindow(base).isOpen, true);
}

// 10. 포스팅으로 나갔다 돌아온 선수는 FA 시장에서 빠지지 않음
{
  const c = structuredClone(base);
  const p = Object.values(c.players).find((x) => x.teamId === 'KT' && x.category === '국내' && x.rosterTier === '1군')!;
  Object.assign(p, { rosterTier: 'FA', formerTeamId: 'KT', serviceYears: 9 });
  Object.assign(p.contract, { status: 'FA', yearsRemaining: 0, isFAEligible: true });
  c.postingRecords = [{ ...approved.postingRecords[0], id: 'x', playerId: p.id, teamId: 'KT', status: '계약성사', cycleSeason: 2022 }];
  c.amateurAndOverseas = {
    ...(c.amateurAndOverseas as object),
    overseasPlayers: [{ sourceKboPlayerId: p.id, status: 'KBO복귀완료' }],
  } as unknown as CareerSave['amateurAndOverseas'];
  assert.ok(getExternalFaMarket(c).some((x) => x.player.id === p.id));
}

void withOffers;
console.log('postingRules20261226.test.ts: ALL PASSED');
