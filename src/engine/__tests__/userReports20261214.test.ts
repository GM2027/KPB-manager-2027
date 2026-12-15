import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { CareerSave, Player } from '../../types/kbo';
import {
  canRenewCoachContract,
  extendUnresolvedCoachContractsInPlace,
  getCoachContractDemand,
  negotiateCoachOffer,
  renewCoachContract,
} from '../coachMarketEngine';
import { cloneCareerState } from '../cloneCareerState';
import { renewForeignPlayerContract, settleEarlyForeignRenewalsInPlace } from '../foreignLifecycleEngine';
import { evaluateKboOneClubManStatus, isLifetimeOneClubFaRetentionPlayer } from '../franchiseStarEngine';
import { ensureFranchiseState, executeNationalTeamTournament, getScheduledNationalTournamentsForSeason, processSangmuDischarges, retirePlayerUniformNumber } from '../franchiseSystems';
import { ESTIMATED_2027_CONTRACT_NOTE } from '../../data/verifiedSalaries';
import { applyPlayerEditToCareer, playerToEditorDraft, validatePlayerEditorDraft } from '../editorEngine';
import { exportCareerJson, importCareerJson } from '../../storage/careerStorage';
import { getPitcherSkills } from '../gamePlayEngine';
import { appendPlayerTeamHistoryInPlace } from '../leagueLifeEngine';
import { evaluateOpeningDayRookieEligibility } from '../kboAwardsEngine';
import { assumeUnknownMilitaryStatusInPlace, isMandatoryActiveDutyOverdue } from '../militaryEngine';
import { sacBuntSuccessRate } from '../ootpRatingsEngine';
import { syncCareerContractEndSeasonsInPlace } from '../contractSeasonSync';
import { SeededRng } from '../rng';
import { applyRosterPreset, saveRosterPreset } from '../rosterPresetEngine';
import { simulateNextRegularGame } from '../simulator';
import { getPlayerSeasonBatterStats, getPlayerSeasonPitcherStats } from '../stats';
import { getTeamSeasonRows } from '../teamSeasonStatsEngine';
import { advanceToNextSeason, callUpPlayer, demotePlayer, getAvailableFaCoaches, getKboFirstTeamRosterLimits, openRolledOverRegularSeason } from '../transactions';
import { isRookieGrowthProtected } from '../youngPlayerGrowth';

const base = createNewCareer({ teamId: 'LG', gmName: '제보검증', seed: 1214 });
const ACTIVE = ['1군', '2군', '육성'];
const active = (c: CareerSave) => Object.values(c.players).filter((p) => ACTIVE.includes(p.rosterTier));

function testNationalTeamPicksPositionLeaders(): void {
  for (const season of [2028, 2029, 2030, 2031]) {
    for (const spec of getScheduledNationalTournamentsForSeason(season)) {
      const c = cloneCareerState(base);
      for (const p of Object.values(c.players)) p.form = 0;
      // 리그 최고 미필 유격수를 만들어도 선발되어야 함 (컨디션 나쁨 · 같은 구단 우수 선수 다수)
      const star = active(c).find((p) => p.position === 'SS' && p.rosterTier === '1군' && p.age <= 25 && p.category === '국내')!;
      star.ability = 90;
      star.form = -3;
      star.militaryStatus = '미필';
      star.injury = null;
      const ev = executeNationalTeamTournament(c, new SeededRng(3), spec, true);
      assert.ok(ev.selectedPlayers.some((s) => s.playerId === star.id), `${spec.tournamentName}: 포지션 1위 미필 선수 선발`);
      const counts = new Map<string, number>();
      for (const s of ev.selectedPlayers) counts.set(s.playerId, (counts.get(s.playerId) ?? 0) + 1);
      assert.equal(Math.max(...counts.values()), 1, '중복 선발 없음');
    }
  }
}

function testUnknownMilitaryResolved(): void {
  const domestic = active(base).filter((p) => p.category === '국내');
  assert.equal(domestic.filter((p) => !p.militaryStatus || p.militaryStatus === '미확인').length, 0, '미확인 선수 없음');
  const p = cloneCareerState(base).players[domestic.find((x) => x.originType === 'virtual' || x.age <= 22)!.id];
  Object.assign(p, { militaryStatus: '미확인', age: 24, historicalSeasons: [], name: '테스트' });
  assumeUnknownMilitaryStatusInPlace(p, 2027);
  assert.equal(p.militaryStatus, '미필');
  p.age = 28;
  p.rosterTier = '1군';
  assert.ok(isMandatoryActiveDutyOverdue(p), '만 28세가 되면 현역 입대 대상');
  Object.assign(p, { militaryStatus: '미확인', age: 31 });
  assumeUnknownMilitaryStatusInPlace(p, 2027);
  assert.equal(p.militaryStatus, '군필');
}

function testPreDebutTradeKeepsOneClub(): void {
  const c = cloneCareerState(base);
  const p = active(c).find((x) => x.teamId === 'LG' && x.category === '국내' && x.age <= 20)!;
  const reset = (x: Player, games: number) => {
    x.teamId = 'LG';
    x.originType = 'virtual';
    x.formerTeamId = undefined;
    x.careerTeamHistory = [{ teamLabel: 'LG', teamId: 'LG', league: 'KBO', fromSeason: 2027 }];
    x.careerStats = x.role === '타자'
      ? { seasons: 0, G: games, AB: 0, H: 0, HR: 0, RBI: 0, R: 0, BB: 0, SB: 0 }
      : { seasons: 0, G: games, outs: 0, W: 0, L: 0, SV: 0, HLD: 0, SO: 0, ER: 0, BB: 0, H: 0 };
    x.twoWayAltCareerStats = undefined;
    x.twoWayAltStats = undefined;
    if (x.stats) (x.stats as { G: number }).G = 0;
  };
  const trade = (x: Player) => {
    x.teamId = 'KIA';
    appendPlayerTeamHistoryInPlace(x, 'KIA', 2027, 'LG→KIA 트레이드', { moveType: '트레이드', fromTeamId: 'LG', transferDate: '2027-05-01' });
  };
  reset(p, 0);
  trade(p);
  assert.ok(evaluateKboOneClubManStatus(p).isOneClubMan, '1군 데뷔 전 트레이드는 원클럽맨 유지');
  reset(p, 12);
  trade(p);
  assert.ok(!evaluateKboOneClubManStatus(p).isOneClubMan, '데뷔 후 트레이드는 원클럽맨 제외');
}

function testVeteranDoesNotReturnWithoutApproval(): void {
  for (const enterOffseasonFirst of [true, false]) {
    let c = cloneCareerState(base);
    const oh = Object.values(c.players).find((p) => p.name === '오지환' && p.teamId === 'LG')!;
    assert.ok(isLifetimeOneClubFaRetentionPlayer(c, oh, 'LG').isLifetimeAnchor);
    oh.rosterTier = 'FA';
    oh.formerTeamId = 'LG';
    oh.age = 37;
    oh.ability = Math.max(oh.ability, 74);
    oh.contract = { ...oh.contract, status: '만료', yearsRemaining: 0, isFAEligible: true, endSeason: 2027 };
    c.phase = 'OFFSEASON';
    c = advanceToNextSeason(c, { enterOffseasonFirst }).nextCareer;
    if (enterOffseasonFirst) c = openRolledOverRegularSeason(c).nextCareer;
    const after = c.players[oh.id];
    assert.ok(after.teamId !== 'LG' || !ACTIVE.includes(after.rosterTier), `재계약하지 않은 노장이 LG로 복귀하면 안 됨 (${after.teamId}/${after.rosterTier})`);
  }
}

function testCoachNegotiationAndMarket(): void {
  const coach = getAvailableFaCoaches(base).find((c) => c.role === '투수코치')!;
  const demand = getCoachContractDemand(coach, 'FA');
  assert.ok(negotiateCoachOffer(base, coach, 'FA', demand).result.accepted, '희망 조건은 수락');
  // 5년 최저 연봉 제안은 거절
  const low = negotiateCoachOffer(base, coach, 'FA', { years: 5, annualSalaryBillion: 0.5, signingBonusBillion: 0 });
  assert.equal(low.result.accepted, false);
  const low2 = negotiateCoachOffer(low.nextCareer, coach, 'FA', { years: 5, annualSalaryBillion: 0.5, signingBonusBillion: 0 });
  assert.equal(low2.result.broken, true);
  assert.equal(negotiateCoachOffer(low2.nextCareer, coach, 'FA', demand).result.accepted, false, '결렬 뒤에는 같은 시즌 재협상 불가');
  // 역제안 수락 가능
  const mid = negotiateCoachOffer(base, coach, 'FA', { ...demand, annualSalaryBillion: demand.annualSalaryBillion * 0.8 });
  assert.ok(mid.result.counter);
  assert.ok(negotiateCoachOffer(mid.nextCareer, coach, 'FA', mid.result.counter!).result.accepted);

  let c = cloneCareerState(base);
  c.phase = 'OFFSEASON';
  const mineBefore = c.coaches.LG.map((x) => x.name).sort();
  const years = new Map(c.coaches.LG.map((x) => [x.id, x.contractYears]));
  let moves = 0;
  for (let i = 0; i < 3; i++) {
    c = advanceToNextSeason(c, { enterOffseasonFirst: true }).nextCareer;
    if (i === 0) {
      assert.deepEqual(c.coaches.LG.map((x) => x.name).sort(), mineBefore, '사용자 구단 코치는 임의로 떠나지 않음');
      for (const x of c.coaches.LG) assert.equal(x.contractYears, Math.max(0, years.get(x.id)! - 1));
      const target = c.coaches.LG.find((x) => canRenewCoachContract(x));
      if (target) {
        const terms = getCoachContractDemand(target, '재계약');
        const renewed = renewCoachContract(c, target.id, terms).nextCareer;
        assert.ok(renewed.coaches.LG.find((x) => x.id === target.id)!.contractYears >= terms.years);
      }
    }
    const seasonMoves = (c.coachMoves ?? []).filter((m) => m.season === c.season && m.toTeamId !== 'FA');
    moves += seasonMoves.length;
    for (const [tid, staff] of Object.entries(c.coaches)) {
      if (!staff || staff.length === 0 || !c.teams[tid as 'LG']) continue;
      assert.equal(new Set(staff.map((x) => x.role)).size, staff.length, `${tid} 보직 중복 없음`);
    }
    const all = Object.values(c.coaches).flatMap((s) => (s ?? []).map((x) => x.name));
    assert.equal(new Set(all).size, all.length, '같은 코치가 두 구단에 있으면 안 됨');
    extendUnresolvedCoachContractsInPlace(c);
    assert.ok(c.coaches.LG.every((x) => x.contractYears > 0));
    c.phase = 'OFFSEASON';
  }
  assert.ok(moves >= 12, `3년간 AI 구단 코치 이동이 활발해야 함 (${moves}건)`);
}

function testEarlyForeignRenewalSettles(): void {
  const c = cloneCareerState(base);
  c.phase = 'REGULAR_SEASON';
  const f = Object.values(c.players).find((p) => p.teamId === 'LG' && p.category === '외국인' && p.role === '투수' && p.rosterTier === '1군')!;
  f.stats = undefined as unknown as Player['stats'];
  f.contract = { ...f.contract, currency: 'USD', totalValue: 900_000, years: 1, yearsRemaining: 1, startSeason: 2027, endSeason: 2027, status: '확정' };
  for (const x of Object.values(c.players)) if (x.teamId === 'LG' && x.category === '외국인' && x.id !== f.id) x.contract.totalValue = 500_000;
  c.finances.cashBalanceBillion = 200;
  const r = renewForeignPlayerContract(c, f.id).nextCareer;
  const p = r.players[f.id];
  const early = p.contract.totalValue;
  assert.equal(p.contract.earlyRenewalBaseUsd, 900_000);
  p.stats = { G: 30, GS: 30, outs: 555, W: 18, L: 4, SV: 0, HLD: 0, ER: 37, R: 40, H: 130, BB: 35, HBP: 4, SO: 220, HR: 8 } as unknown as Player['stats'];
  settleEarlyForeignRenewalsInPlace(r, 2028);
  assert.ok(p.contract.totalValue > early, `최종 성적 반영 인상 (${early} → ${p.contract.totalValue})`);
  assert.equal(p.contract.earlyRenewalBaseUsd, undefined);
  const settled = p.contract.totalValue;
  settleEarlyForeignRenewalsInPlace(r, 2028);
  assert.equal(p.contract.totalValue, settled, '재산정은 1회만');
}

function testRelieverAbilityMatters(): void {
  const rp = Object.values(base.players).find((p) => p.position === 'RP' && p.ability >= 80)!;
  const asRelief = getPitcherSkills(rp, 0, 0, 0, false);
  const asStart = getPitcherSkills(rp, 0, 0, 0, true);
  assert.ok(asRelief.control > asStart.control + 4);
  const weak = Object.values(base.players).find((p) => p.position === 'RP' && p.ability <= 66)!;
  assert.ok(Math.abs(getPitcherSkills(weak, 0, 0, 0, false).control - getPitcherSkills(weak, 0, 0, 0, true).control) < 0.01);
}

function testRookieProtection(): void {
  const p = { ...active(base).find((x) => x.category === '국내' && x.age <= 20)!, draftYear: 2027 } as Player;
  assert.equal(isRookieGrowthProtected(p, 2027), true);
  assert.equal(isRookieGrowthProtected(p, 2029), true);
  assert.equal(isRookieGrowthProtected(p, 2030), false);
}

function testRosterPreset(): void {
  let c = saveRosterPreset(base, '주전');
  const id = c.rosterPresets![0].id;
  const t0 = c.teams.LG;
  const saved = { lineup: [...t0.lineupOrder], rot: [...t0.rotationOrder], first: active(c).filter((p) => p.teamId === 'LG' && p.rosterTier === '1군').map((p) => p.id).sort() };
  // 주전 2명·선발 1명을 내리고 2군 선수를 올린 뒤 불러오면 원래대로
  const down = [saved.lineup[0], saved.lineup[4], saved.rot[1]];
  for (const pid of down) c = demotePlayer(c, pid);
  const up = active(c).filter((p) => p.teamId === 'LG' && p.rosterTier === '2군' && !p.injury && !down.includes(p.id) && p.militaryStatus !== '복무 중').slice(0, 2);
  for (const p of up) c = callUpPlayer(c, p.id);
  const r = applyRosterPreset(c, id).nextCareer;
  const now = active(r).filter((p) => p.teamId === 'LG' && p.rosterTier === '1군').map((p) => p.id).sort();
  assert.deepEqual(now, saved.first, '1군 명단 복원');
  assert.deepEqual(r.teams.LG.lineupOrder, saved.lineup, '타순 복원');
  assert.deepEqual(r.teams.LG.rotationOrder, saved.rot, '선발 복원');
  assert.equal(r.gamesPlayed, c.gamesPlayed, '경기 진행 없음');
  // 저장한 선수가 빠지거나 다쳐도 경기 가능한 명단이 나와야 함
  const broken = cloneCareerState(c);
  broken.players[saved.lineup[2]].teamId = 'KIA';
  broken.players[saved.lineup[0]].injury = { type: '햄스트링', severity: '경미', daysRemaining: 20 } as unknown as Player['injury'];
  for (const t of Object.values(broken.teams)) for (const k of ['lineupOrder', 'benchOrder', 'rotationOrder', 'bullpenOrder'] as const) t![k] = t![k].filter((x) => x !== saved.lineup[2]);
  const r2 = applyRosterPreset(broken, id).nextCareer;
  const t2 = r2.teams.LG;
  assert.equal(t2.lineupOrder.length, 9);
  assert.equal(new Set(t2.lineupOrder.map((x) => t2.lineupPositions[x])).size, 9, '수비 포지션 중복 없음');
  assert.ok(!t2.lineupOrder.includes(saved.lineup[0]) && !t2.lineupOrder.includes(saved.lineup[2]));
  const lim = getKboFirstTeamRosterLimits(r2);
  const first2 = active(r2).filter((p) => p.teamId === 'LG' && p.rosterTier === '1군');
  assert.ok(first2.length <= lim.maxRegistered && first2.filter((p) => p.gameDayActive).length <= lim.maxGameDayActive);
  r2.phase = 'REGULAR_SEASON';
  simulateNextRegularGame(r2);
}

function testTeamSeasonStatsAndHistory(): void {
  let c = cloneCareerState(base);
  c.phase = 'REGULAR_SEASON';
  for (let i = 0; i < 12; i++) c = simulateNextRegularGame(c).nextCareer;
  const rows = getTeamSeasonRows(c);
  assert.equal(rows.length, 10);
  const lg = rows.find((r) => r.teamId === 'LG')!;
  // 팀 기록은 선수 개인 기록 합과 일치 (이적이 없는 초반 경기 기준)
  let ab = 0, h = 0, outs = 0, er = 0;
  for (const p of Object.values(c.players)) {
    if (p.teamId !== 'LG') continue;
    const b = getPlayerSeasonBatterStats(p); const q = getPlayerSeasonPitcherStats(p);
    ab += b?.AB ?? 0; h += b?.H ?? 0; outs += q?.outs ?? 0; er += q?.ER ?? 0;
  }
  assert.ok(Math.abs(lg.avg! - h / ab) < 1e-9, `팀 타율 ${lg.avg} vs ${h / ab}`);
  assert.ok(Math.abs(lg.era! - (er * 27) / outs) < 1e-9);
  assert.ok(rows.every((r) => r.ops! > 0.5 && r.ops! < 1.1));
  // 집계가 없던 진행 중 세이브도 선수 기록으로 이어서 집계
  const old = cloneCareerState(c);
  delete old.teamSeasonStats;
  assert.ok(Math.abs(getTeamSeasonRows(old).find((r) => r.teamId === 'LG')!.avg! - lg.avg!) < 1e-9);
  c.phase = 'OFFSEASON';
  const n = advanceToNextSeason(c).nextCareer;
  const past = n.seasonHistory!.find((s) => s.season === c.season)!;
  assert.equal(past.standings?.length, 10);
  assert.ok(past.standings!.every((r) => typeof r.avg === 'number' && typeof r.era === 'number'));
  assert.ok(getTeamSeasonRows(n).every((r) => r.games === 0), '새 시즌은 0부터 시작');
}

function testEditorNewFields(): void {
  const pit = active(base).find((p) => p.teamId === 'LG' && p.role === '투수' && p.category === '국내' && p.throws === 'L')!;
  const d = playerToEditorDraft(pit);
  Object.assign(d, { armSlot: '언더핸드', debutYear: 2019, draftYear: 2018, school: '테스트고', militaryStatus: '복무 중', militaryServiceBranch: '현역', rosterTier: '대기' });
  const r = applyPlayerEditToCareer(base, d, 'INGAME').nextCareer;
  // 저장 후 다시 불러와도 유지
  const loaded = importCareerJson(exportCareerJson(r)).players[pit.id];
  assert.equal(loaded.pitchRepertoire!.throws, '좌언');
  assert.equal(loaded.pitchRepertoire!.armSlot, '언더핸드');
  assert.deepEqual([loaded.debutYear, loaded.draftYear, loaded.school], [2019, 2018, '테스트고']);
  assert.equal(loaded.militaryServiceBranch, '현역');
  assert.equal(loaded.rosterTier, '대기');
  const bad = { ...playerToEditorDraft(pit), debutYear: 1900 };
  assert.equal(validatePlayerEditorDraft(base, pit, bad).valid, false);
  // 새 항목을 건드리지 않으면 변경 내역이 생기지 않음
  assert.equal(validatePlayerEditorDraft(base, pit, playerToEditorDraft(pit)).diffs.length, 0);
}

function testRealisticSalaries(): void {
  const find = (c: CareerSave, team: string, name: string) => Object.values(c.players).find((p) => p.teamId === team && p.name === name)!;
  assert.equal(find(base, 'KIA', '김도영').contract.annualSalary, 8);
  // 기사로 확인한 연봉 + DB에 이미 있던 확정 연봉(다년계약 포함)은 추정으로 덮어쓰지 않음
  for (const [team, name, v] of [['KT', '안현민', 1.8], ['SSG', '조병현', 2.5], ['LG', '손주영', 2.9], ['KT', '고영표', 26], ['LG', '장현식', 15], ['NC', '손아섭', 0.5]] as const) {
    assert.equal(find(base, team, name).contract.annualSalary, v, name);
  }
  const top = Object.values(base.players)
    .filter((p) => p.category === '국내' && ['1군', '2군'].includes(p.rosterTier))
    .map((p) => p.contract.annualSalary)
    .sort((a, b) => b - a)
    .slice(0, 529);
  const avg = top.reduce((a, b) => a + b, 0) / top.length;
  assert.ok(avg > 1.4 && avg < 2.4, `리그 평균 연봉 ${avg}`);

  // 개막 전 기존 세이브: 예전 추정값만 정정, 협상한 연봉·에디터 수정 선수는 유지
  const old = cloneCareerState(base);
  const est = (p: Player, v: number, note = ESTIMATED_2027_CONTRACT_NOTE) =>
    Object.assign(p.contract, { annualSalary: v, totalValue: v, note });
  est(find(old, 'KIA', '김도영'), 22.5);
  est(find(old, 'KT', '안현민'), 11.3, '직접 협상한 계약');
  const loaded = importCareerJson(exportCareerJson(old));
  assert.equal(find(loaded, 'KIA', '김도영').contract.annualSalary, 8);
  assert.equal(find(loaded, 'KT', '안현민').contract.annualSalary, 11.3);
  // 이미 개막한 세이브는 연봉을 바꾸지 않음
  const started = cloneCareerState(old);
  started.phase = 'REGULAR_SEASON';
  const played = simulateNextRegularGame(started).nextCareer;
  assert.equal(find(importCareerJson(exportCareerJson(played)), 'KIA', '김도영').contract.annualSalary, 22.5);
}

function testMissingMilitaryPlayers(): void {
  const id = 'military2027-키움-주승우';
  assert.equal(base.players[id].militaryStatus, '복무 중');
  assert.equal(base.players[id].rosterTier, '대기');
  const old = cloneCareerState(base);
  delete old.players[id];
  const c = importCareerJson(exportCareerJson(old));
  assert.ok(c.players[id], '기존 세이브에도 추가');
  assert.equal(Object.values(importCareerJson(exportCareerJson(c)).players).filter((p) => p.name === '주승우').length, 1);
  c.gamesPlayed = 26;
  processSangmuDischarges(c, new SeededRng(1));
  assert.equal(c.players[id].rosterTier, '대기');
  c.gamesPlayed = 27;
  processSangmuDischarges(c, new SeededRng(1));
  assert.equal(c.players[id].rosterTier, '2군');
  assert.equal(c.players[id].militaryStatus, '군필');
}

function testLeeJaesangRookieIneligible(): void {
  // 2024 1군 89타석 → 60타석 초과, 2027 신인왕 후보 제외
  const p = base.players['military2027-키움-이재상'];
  const snap = evaluateOpeningDayRookieEligibility(p, 2027, base);
  assert.equal(snap.eligible, false);
  assert.equal(snap.priorPA, 89);
  // 손현기: 통산 17⅓이닝 → 기록은 반영하되 30이닝 이하라 자격 유지
  const son = evaluateOpeningDayRookieEligibility(base.players['military2027-키움-손현기'], 2027, base);
  assert.equal(son.eligible, true);
  assert.equal(son.priorOuts, 52);
}

function testPitchMixes(): void {
  const c = cloneCareerState(base);
  const pit = Object.values(c.players).find((p) => p.name === '이용찬' && p.teamId === '두산')!;
  const names = (p: Player) => p.ootpRatings!.pitching!.pitches.map((x) => x.name);
  assert.deepEqual(names(pit), ['포크볼', '포심', '커브']);
  assert.equal(pit.ootpRatings!.pitching!.avgVelocityKmh, 145.7);
  // 기존 세이브는 불러오는 즉시 반영
  const old = cloneCareerState(base);
  const op = old.players[pit.id];
  op.ootpRatings!.pitching!.pitches = ['포심', '스위퍼', '포크볼'].map((name, i) => ({ ...op.ootpRatings!.pitching!.pitches[i], name: name as '포심', source: 'estimated' }));
  Object.assign(op.ootpRatings!.pitching!, { avgVelocityKmh: 148.2, maxVelocityKmh: 152.9 });
  op.measuredPitchMixApplied = undefined;
  op.verifiedVelocityVersion = undefined;
  op.verifiedVelocityApplied = undefined;
  const lp = importCareerJson(exportCareerJson(old)).players[pit.id];
  assert.deepEqual(names(lp), ['포크볼', '포심', '커브']);
  assert.equal(lp.ootpRatings!.pitching!.avgVelocityKmh, 145.7);
  const all = Object.values(c.players).filter((p) => p.role === '투수' && p.ootpRatings?.pitching);
  assert.ok(all.every((p) => new Set(names(p)).size === names(p).length), '구종 중복 없음');
  // 훈련 등으로 바뀐 구종은 다시 불러와도 유지
  const other = all.find((p) => p.category === '국내' && p.originType !== 'virtual' && p.ootpRatings!.pitching!.pitches.every((x) => x.source === 'estimated'))!;
  other.ootpRatings!.pitching!.pitches[0].name = '투심';
  other.ootpRatings!.pitching!.pitches[1].name = '스플리터';
  const want = names(other);
  ensureFranchiseState(c);
  assert.deepEqual(names(other), want);
}

function testGmOverrideRetiredNumber(): void {
  const c0 = cloneCareerState(base);
  c0.phase = 'REGULAR_SEASON';
  const p = active(c0).find((x) => x.teamId === 'LG' && x.rosterTier === '1군' && x.category === '국내' && x.serviceYears <= 4)!;
  const num = p.uniformNumber!;
  assert.throws(() => retirePlayerUniformNumber(c0, p.name, p.position, num, '', p.id));
  let c = retirePlayerUniformNumber(c0, p.name, p.position, num, '', p.id, true).nextCareer;
  assert.ok(c.leagueHistory!.retiredNumbers.some((r) => r.teamId === 'LG' && r.number === num && r.playerName === p.name));
  // 본인은 경기 진행·저장 뒤에도 자기 번호 유지, 다른 선수는 사용 불가
  c = importCareerJson(exportCareerJson(simulateNextRegularGame(c).nextCareer));
  assert.equal(c.players[p.id].uniformNumber, num);
  assert.ok(!active(c).some((x) => x.teamId === 'LG' && x.id !== p.id && x.uniformNumber === num));
}

function testSacBuntRate(): void {
  assert.ok(Math.abs(sacBuntSuccessRate(60) - 0.78) < 1e-9);
  assert.ok(sacBuntSuccessRate(75) >= 0.88);
  assert.ok(sacBuntSuccessRate(40) < 0.66);
}

function testDischargeRosterLimitAndSummaries(): void {
  const c = cloneCareerState(base);
  const official = (t: string) => active(c).filter((p) => p.teamId === t && p.rosterTier !== '육성').length;
  for (const p of Object.values(c.players)) {
    if (p.militaryStatus === '복무 중') Object.assign(p, { militaryReturnSeason: 2027, militaryReturnRound: 0 });
  }
  processSangmuDischarges(c, new SeededRng(5));
  for (const t of Object.keys(c.teams)) if (t !== 'LG') assert.ok(official(t) <= 68, `${t} ${official(t)}`);
  // 카드에 보이는 구속·구종 = 경기에서 쓰는 값
  for (const p of active(c)) {
    const pit = p.ootpRatings?.pitching;
    if (p.role !== '투수' || !pit || !p.pitchRepertoire) continue;
    assert.equal(p.pitchRepertoire.avgVelocityKmh, pit.avgVelocityKmh, p.name);
    assert.deepEqual(p.pitchRepertoire.pitches.map((x) => x.name), pit.pitches.map((x) => x.name), p.name);
  }
  // 종료 시즌이 지난 것으로 표시되던 계약
  const q = active(c)[0];
  q.contract = { ...q.contract, status: '확정', years: 2, yearsRemaining: 1, startSeason: 2025, endSeason: 2026 };
  syncCareerContractEndSeasonsInPlace(c);
  assert.equal(q.contract.endSeason, 2027);
}

function testAnnouncedContracts(): void {
  const of = (t: string, n: string) => Object.values(base.players).find((p) => p.teamId === t && p.name === n)!;
  assert.equal(of('한화', '박상원').rosterTier, '1군');
  assert.equal(of('한화', '박상원').contract.totalValue, 27);
  assert.equal(of('키움', '하영민').contract.endSeason, 2034);
  assert.equal(of('롯데', '고승민').contract.annualSalary, 1.85);
  assert.equal(of('KIA', '네일').contract.totalValue, 1_800_000);
  // 예전 '보류권 유지' 계약이 남은 개막 전 세이브도 불러올 때 정정
  const c = cloneCareerState(base);
  const n = Object.values(c.players).find((p) => p.teamId === 'KIA' && p.name === '네일')!;
  n.contract = { ...n.contract, totalValue: 2_000_000, note: '2027 KIA 타이거즈 보류권 유지 (2026 183이닝 13승 ERA 3.49 · 재계약 추진)' };
  assert.equal(importCareerJson(exportCareerJson(c)).players[n.id].contract.totalValue, 1_800_000);
}

function testMeasuredPitchData(): void {
  const c = cloneCareerState(base);
  const of = (t: string, n: string) => Object.values(c.players).find((p) => p.teamId === t && p.name === n)!;
  const mix = (p: Player) => p.ootpRatings!.pitching!.pitches.map((x) => `${x.name}${x.usagePct}`).join(' ');
  assert.equal(of('KT', '고영표').ootpRatings!.pitching!.pitches[0].name, '체인지업');
  assert.equal(of('키움', '김성민').ootpRatings!.pitching!.avgVelocityKmh, 136);
  assert.equal(of('KIA', '성영탁').ootpRatings!.pitching!.avgVelocityKmh, 143.9);
  for (const p of active(c)) {
    const it = p.ootpRatings?.pitching?.pitches;
    if (!p.measuredPitchMixApplied || !it) continue;
    const sum = it.reduce((s, x) => s + x.usagePct, 0);
    assert.ok(sum === 100 && it.length >= 2 && it.length <= 5, `${p.name} ${mix(p)}`);
    assert.equal(new Set(it.map((x) => x.name)).size, it.length, p.name);
  }
  // 이전 버전 세이브: 1회 교체, 이후 훈련으로 바뀐 구종은 유지
  const k = of('KT', '고영표');
  const want = mix(k);
  k.measuredPitchMixApplied = undefined;
  k.ootpRatings!.pitching!.pitches = ['투심', '커브', '포심'].map((name, i) => ({ name: name as '투심', cur: 80 - i, pot: 85, usagePct: 33, source: 'estimated' }));
  const loaded = importCareerJson(exportCareerJson(c));
  assert.equal(mix(loaded.players[k.id]), want);
  loaded.players[k.id].ootpRatings!.pitching!.pitches[0].name = '스플리터';
  const again = importCareerJson(exportCareerJson(loaded));
  assert.equal(again.players[k.id].ootpRatings!.pitching!.pitches[0].name, '스플리터');
}

const tests: [string, () => void][] = [
  ['실측 구종·구속', testMeasuredPitchData],
  ['단장 직권 영구결번', testGmOverrideRetiredNumber],
  ['희생번트 성공률', testSacBuntRate],
  ['전역 정원·구종 표시·계약 종료 시즌', testDischargeRosterLimitAndSummaries],
  ['발표된 계약 반영', testAnnouncedContracts],
  ['현실 연봉 정정', testRealisticSalaries],
  ['군 복무 중 누락 선수', testMissingMilitaryPlayers],
  ['이재상 신인왕 자격 제외', testLeeJaesangRookieIneligible],
  ['투수 구종 정정', testPitchMixes],
  ['에디터 투구폼·데뷔 연도·복무 형태', testEditorNewFields],
  ['로스터 저장·불러오기', testRosterPreset],
  ['구단 기록 순위·지난 시즌 순위 저장', testTeamSeasonStatsAndHistory],
  ['국가대표 포지션 1위 선발', testNationalTeamPicksPositionLeaders],
  ['병역 미확인 처리', testUnknownMilitaryResolved],
  ['1군 데뷔 전 트레이드 원클럽맨 유지', testPreDebutTradeKeepsOneClub],
  ['재계약하지 않은 노장 무단 복귀 방지', testVeteranDoesNotReturnWithoutApproval],
  ['코치 협상·계약·이동', testCoachNegotiationAndMarket],
  ['외국인 조기 재계약 총액 재산정', testEarlyForeignRenewalSettles],
  ['불펜 능력치 효용', testRelieverAbilityMatters],
  ['신인 성장 보호 기간', testRookieProtection],
];
for (const [name, fn] of tests) {
  fn();
  console.log(`[PASS] ${name}`);
}
console.log('ALL USER REPORT TESTS PASSED');
