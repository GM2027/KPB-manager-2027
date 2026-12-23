import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { getActiveTeamIds } from '../../data/kboTeams';
import { calculateKoreanFullAge } from '../ageEngine';
import { resolveRemainingAiFaCompetitionInPlace } from '../faCompetitionEngine';
import { completeAndAdvanceOffseason8Step } from '../leagueLifeEngine';
import { simulateNextRegularSeries } from '../simulator';
import {
  getKboFirstTeamRosterLimits,
  openRolledOverRegularSeason,
  setCareerPhase,
} from '../transactions';
import type { CareerSave, Player, TeamId } from '../../types/kbo';

// 2026-12-24 시즌 전 구간 점검에서 찾은 버그 회귀 테스트

function releaseToMarket(p: Player, season: number): void {
  p.formerTeamId = p.teamId;
  p.rosterTier = 'FA';
  p.gameDayActive = false;
  p.releasedAfter2026 = true;
  p.contract = { ...p.contract, status: '만료', yearsRemaining: 0, endSeason: season - 1 };
}

function clubSize(c: CareerSave, tid: TeamId): number {
  return Object.values(c.players).filter(
    (p) => p.teamId === tid && (p.rosterTier === '1군' || p.rosterTier === '2군' || p.rosterTier === '육성')
  ).length;
}

function staleAges(c: CareerSave): number {
  return Object.values(c.players).filter((p) => {
    if (p.rosterTier === '은퇴' || !p.birthDate) return false;
    const exact = calculateKoreanFullAge(p.birthDate, c.currentDate!);
    return exact !== null && exact !== p.age;
  }).length;
}

const user: TeamId = '삼성';
const base = createNewCareer({ teamId: user, gmName: '테스트', seed: 77 });

// 1) 방출한 구단이 같은 선수를 '원소속 잔류'로 되데려가지 않는다
{
  const c = structuredClone(base);
  const victims = getActiveTeamIds(c)
    .filter((t) => t !== user)
    .flatMap((t) =>
      Object.values(c.players)
        .filter((p) => p.teamId === t && p.rosterTier === '2군' && p.category === '국내' && p.age <= 32 && p.age >= 24)
        .sort((a, b) => b.ability - a.ability)
        .slice(0, 2)
    );
  const origin = new Map(victims.map((p) => [p.id, p.teamId]));
  for (const p of victims) releaseToMarket(p, c.season);
  resolveRemainingAiFaCompetitionInPlace(c, `${c.season}-03-10`);
  const signed = victims.filter((p) => c.players[p.id].rosterTier !== 'FA');
  assert.ok(signed.length > 0, '방출 선수 일부는 다른 구단과 계약해야 함');
  for (const p of signed) assert.notEqual(c.players[p.id].teamId, origin.get(p.id), `${p.name} 방출 구단 재계약`);
}

// 2) 개막 직전 남은 방출 선수 수십 명이 한 구단에 몰리지 않고, 명단에 타 구단 선수가 없으며, 나이가 맞는다
{
  const c = structuredClone(base);
  c.phase = 'OFFSEASON';
  c.offseasonRolledOverSeason = c.season;
  const clubs = getActiveTeamIds(c).filter((t) => t !== user);
  for (const t of clubs) {
    Object.values(c.players)
      .filter((p) => p.teamId === t && p.rosterTier === '2군' && p.category === '국내' && p.age < 34 && p.ability < 65)
      .sort((a, b) => a.ability - b.ability)
      .slice(0, 6)
      .forEach((p) => releaseToMarket(p, c.season));
  }
  const o = openRolledOverRegularSeason(c).nextCareer;
  const sizes = clubs.map((t) => clubSize(o, t));
  assert.ok(Math.max(...sizes) <= 96, `한 구단 편중 영입(선수단 규모): ${sizes.join(',')}`);
  for (const t of getActiveTeamIds(o)) {
    for (const id of [...o.teams[t].benchOrder, ...o.teams[t].bullpenOrder]) {
      assert.equal(o.players[id]?.teamId, t, `${t} 명단에 타 구단 선수`);
    }
  }
  assert.equal(staleAges(o), 0, '개막 시 나이 동기화');
}

// 3) 오프시즌 단계 진행으로 날짜가 바뀌면 나이도 같은 날짜 기준이 된다
{
  const c = structuredClone(base);
  c.phase = 'OFFSEASON';
  c.offseasonRolledOverSeason = c.season;
  c.currentDate = `${c.season}-01-01`;
  const n = completeAndAdvanceOffseason8Step(c, 'SETTLEMENT').nextCareer;
  assert.notEqual(n.currentDate, c.currentDate, '단계 이동 시 날짜 진행');
  assert.equal(staleAges(n), 0, `단계 이동(${n.currentDate}) 후 나이 동기화`);
}

// 4) 시리즈가 끝난 뒤에도 출장 정원·로테이션이 유효하다
{
  let c = setCareerPhase(structuredClone(base), 'REGULAR_SEASON');
  for (let i = 0; i < 6; i++) {
    c = simulateNextRegularSeries(c).nextCareer;
    const lim = getKboFirstTeamRosterLimits(c);
    for (const t of getActiveTeamIds(c)) {
      const active = Object.values(c.players).filter(
        (p) => p.teamId === t && p.rosterTier === '1군' && p.gameDayActive
      );
      assert.ok(active.length <= lim.maxGameDayActive, `${t} 출장 ${active.length}/${lim.maxGameDayActive}`);
      if (t === user) continue;
      for (const id of c.teams[t].rotationOrder) {
        assert.equal(c.players[id].rosterTier, '1군', `${t} 로테이션 2군 선수`);
      }
    }
  }
  const ids = c.transactionLogs.map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length, '거래 기록 id 중복');
}

console.log('✅ seasonAudit20261224: 방출·개막 정리·나이·출장 정원 회귀 테스트 통과');
