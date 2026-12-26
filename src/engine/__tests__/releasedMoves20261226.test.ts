/** 2026-12-26 확인: 방출 선수 새 구단 입단·은퇴, 울산→KT 이적, 예전 로스터 패치가 되돌린 소속 복구 */
import assert from 'node:assert/strict';
import { TEAM_IDS } from '../../data/kboTeams';
import { createNewCareer } from '../../data/newGameTemplate';
import { sanitizeCareerOvrPotInPlace } from '../../data/v18Importer';
import type { CareerSave, TeamId } from '../../types/kbo';

const SUNG = 'kbo-from-ulsan-ulsan-park-sungwoong-2027';
const SIGNED: [string, TeamId, TeamId, number][] = [
  ['2026-LG-11', 'LG', '키움', 12],
  ['v15-0159', 'SSG', 'LG', 0.6],
  ['v15-0503', '두산', 'SSG', 0.6],
];
const RETIRED = ['2026-SS-29', 'v15-0404'];
const ORDER_KEYS = ['lineupOrder', 'benchOrder', 'rotationOrder', 'bullpenOrder'] as const;

function checkTeams(c: CareerSave, label: string) {
  for (const tid of TEAM_IDS) {
    const ts = c.teams[tid];
    const all = ORDER_KEYS.flatMap((k) => ts[k]);
    assert.equal(new Set(all).size, all.length, `${label} ${tid} 중복 편성`);
    assert.ok(all.every((id) => c.players[id]?.teamId === tid), `${label} ${tid} 타 구단 선수 편성`);
    assert.equal(ts.lineupOrder.length, 9, `${label} ${tid} 주전 9명`);
    const official = Object.values(c.players).filter(
      (p) => p.teamId === tid && ['1군', '2군'].includes(p.rosterTier) && p.militaryStatus !== '복무 중'
    );
    assert.ok(official.length <= 68, `${label} ${tid} 정식선수 ${official.length}`);
  }
}

const fresh = createNewCareer({ teamId: '한화', gmName: '이적확인', seed: 122601, skipPreGameEditor: true });
for (const [id, , to, total] of SIGNED) {
  assert.equal(fresh.players[id].teamId, to, id);
  assert.notEqual(fresh.players[id].rosterTier, 'FA', id);
  assert.equal(fresh.players[id].contract.totalValue, total, id);
}
for (const id of RETIRED) assert.equal(fresh.players[id].rosterTier, '은퇴', id);
assert.equal(fresh.players[SUNG]?.teamId, 'KT');
assert.equal(fresh.players[SUNG].contract.annualSalary, 0.4);
assert.equal(fresh.ulsanWhales!.roster.find((p) => p.id === 'ulsan-park-sungwoong')?.transferredToTeamId, 'KT');
checkTeams(fresh, '새 게임');

/** 이번 반영 이전 상태의 세이브로 되돌림 */
function toOld(c: CareerSave): CareerSave {
  const old = structuredClone(c);
  const dropFromOrders = (id: string) => {
    for (const ts of Object.values(old.teams)) for (const k of ORDER_KEYS) ts[k] = ts[k].filter((x) => x !== id);
  };
  const back = (id: string, team: TeamId) => {
    const p = old.players[id];
    dropFromOrders(id);
    p.teamId = team;
    p.rosterTier = 'FA';
    p.formerTeamId = team;
    p.contract = { ...p.contract, status: '만료', yearsRemaining: 0 };
    p.careerTeamHistory = (p.careerTeamHistory ?? []).filter((h) => (h.fromSeason ?? 0) < 2027);
  };
  for (const [id, from] of SIGNED) back(id, from);
  back('2026-SS-29', '삼성');
  back('v15-0404', '롯데');
  dropFromOrders(SUNG);
  delete old.players[SUNG];
  delete old.ulsanWhales!.roster.find((p) => p.id === 'ulsan-park-sungwoong')!.transferredToTeamId;
  old.ulsanWhales!.transferHistory = [];
  return old;
}

for (const teamId of ['한화', '키움'] as const) {
  const old = toOld(createNewCareer({ teamId, gmName: '구세이브', seed: 122602, skipPreGameEditor: true }));
  const bullpen = JSON.stringify(old.teams.키움.bullpenOrder);
  sanitizeCareerOvrPotInPlace(old);
  for (const [id, , to] of SIGNED) assert.equal(old.players[id].teamId, to, `구세이브 ${teamId} ${id}`);
  for (const id of RETIRED) assert.equal(old.players[id].rosterTier, '은퇴');
  assert.equal(old.players[SUNG]?.teamId, 'KT');
  if (teamId === '키움') {
    assert.notEqual(old.players['2026-LG-11'].rosterTier, '1군', '사용자 구단에는 1군 밖으로 합류');
    assert.equal(JSON.stringify(old.teams.키움.bullpenOrder), bullpen, '사용자 구단 불펜은 그대로');
  }
  checkTeams(old, `구세이브 ${teamId}`);
  const count = Object.keys(old.players).length;
  sanitizeCareerOvrPotInPlace(old);
  assert.equal(Object.keys(old.players).length, count, '다시 불러와도 중복 생성 없음');
  assert.equal(old.ulsanWhales!.transferHistory.length, 1);
}

// 개막 후 세이브, 게임 안에서 이미 계약한 선수, 에디터로 수정한 선수는 그대로
const started = toOld(fresh);
started.gamesPlayed = 10;
sanitizeCareerOvrPotInPlace(started);
assert.equal(started.players['2026-LG-11'].rosterTier, 'FA');
assert.equal(started.players['2026-SS-29'].rosterTier, 'FA');
assert.equal(started.players[SUNG], undefined);

const signed = toOld(fresh);
Object.assign(signed.players['2026-LG-11'], { teamId: '한화', rosterTier: '2군' });
signed.editorOriginals = { players: { 'v15-0503': structuredClone(signed.players['v15-0503']) } } as never;
sanitizeCareerOvrPotInPlace(signed);
assert.equal(signed.players['2026-LG-11'].teamId, '한화');
assert.equal(signed.players['v15-0503'].rosterTier, 'FA');

// 예전 소속이 적힌 로스터 패치로 되돌아간 이적 선수는 복구, 게임 안 트레이드로 옮긴 선수는 유지
const reverted = structuredClone(fresh);
const REVERT: [string, TeamId, TeamId][] = [
  ['2026-LG-27', 'LG', '두산'],
  ['2026-KT-27', 'KT', '두산'],
  ['2026-HT-27', 'KIA', '키움'],
  ['2026-HT-2', 'KIA', 'LG'],
  ['2026-OB-22', '두산', 'KT'],
  ['2026-LG-11', 'LG', '키움'],
  ['v15-0159', 'SSG', 'LG'],
];
for (const [id, was, now] of REVERT) Object.assign(reverted.players[id], { teamId: was, formerTeamId: now });
const traded = structuredClone(reverted);
traded.players['2026-LG-27'].careerTeamHistory!.push({ teamLabel: 'LG', teamId: 'LG', league: 'KBO', fromSeason: 2027 });
sanitizeCareerOvrPotInPlace(reverted);
for (const [id, , now] of REVERT) assert.equal(reverted.players[id].teamId, now, `복구 ${id}`);
checkTeams(reverted, '복구');
sanitizeCareerOvrPotInPlace(traded);
assert.equal(traded.players['2026-LG-27'].teamId, 'LG', '게임 안에서 옮긴 선수는 유지');

console.log('releasedMoves20261226 PASSED');
