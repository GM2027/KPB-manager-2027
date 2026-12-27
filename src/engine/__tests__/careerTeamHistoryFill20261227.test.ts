/** 통산 소속팀: 모든 선수에게 이력이 있고, 2026년까지 성적에 있는 구단이 빠지지 않음 */
import assert from 'node:assert/strict';
import { KBO_TEAMS } from '../../data/kboTeams';
import { createNewCareer } from '../../data/newGameTemplate';
import { Player, TeamId } from '../../types/kbo';
import { ensureLeagueLifeStateInPlace } from '../leagueLifeEngine';

const c = createNewCareer({ teamId: 'LG', gmName: '테스터', seed: 1227, skipPreGameEditor: true });
const idOf = (raw: string) => (raw === 'SK' ? 'SSG' : raw === '넥센' ? '키움' : KBO_TEAMS[raw as TeamId]?.id);
const missing = (p: Player) =>
  (p.historicalSeasons ?? []).flatMap((r) =>
    String(r.team ?? '')
      .split('→')
      .map((t) => idOf(t.trim()))
      .filter((t) => t && !p.careerTeamHistory!.some((h) => h.teamId === t && h.fromSeason <= r.season && (h.toSeason ?? 9999) >= r.season))
      .map((t) => `${p.name} ${t} ${r.season}`)
  );

const check = (label: string) => {
  for (const p of Object.values(c.players)) {
    assert.ok(p.careerTeamHistory?.length, `${label}: ${p.name} 소속 이력 있음`);
    assert.deepEqual(missing(p), [], `${label}: 성적에 있는 구단이 이력에 있음`);
    const h = p.careerTeamHistory!;
    for (let i = 1; i < h.length; i++) assert.ok(h[i].fromSeason >= h[i - 1].fromSeason, `${label}: ${p.name} 시간 순서`);
    if (p.rosterTier === '1군' || p.rosterTier === '2군') {
      assert.equal(h[h.length - 1].teamId, p.teamId, `${label}: ${p.name} 마지막은 현재 구단`);
      assert.equal(h[h.length - 1].toSeason, undefined);
    }
  }
};
check('새 게임');
const before = JSON.stringify(Object.values(c.players).map((p) => p.careerTeamHistory));
ensureLeagueLifeStateInPlace(c);
check('다시 불러오기');
assert.equal(JSON.stringify(Object.values(c.players).map((p) => p.careerTeamHistory)), before, '여러 번 불러와도 같음');

// 기존 세이브: 게임 안에서 이적한 뒤에도 예전 구단만 앞에 채우고 이적 이력은 유지
const moved = Object.values(c.players).find((p) => {
  const h = p.careerTeamHistory!;
  return p.rosterTier === '1군' && h.length === 2 && h.every((x) => x.league === 'KBO') && (p.historicalSeasons?.length ?? 0) > 1 && idOf(String(p.historicalSeasons![0].team)) === h[1].teamId;
})!;
assert.ok(moved);
const oldClub = moved.teamId;
const next: TeamId = oldClub === '두산' ? 'NC' : '두산';
moved.careerTeamHistory = [
  { teamLabel: KBO_TEAMS[oldClub].name, teamId: oldClub, league: 'KBO', fromSeason: 2026, toSeason: 2027, endDate: '2027-06-01' },
  { teamLabel: KBO_TEAMS[next].name, teamId: next, league: 'KBO', fromSeason: 2027, moveType: '트레이드' },
];
moved.teamId = next;
ensureLeagueLifeStateInPlace(c);
assert.deepEqual(missing(moved), []);
assert.equal(moved.careerTeamHistory!.at(-1)!.moveType, '트레이드');
assert.equal(moved.careerTeamHistory!.at(-2)!.endDate, '2027-06-01');

console.log('careerTeamHistoryFill20261227.test: ALL PASSED');
