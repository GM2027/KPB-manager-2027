/** 이름만 바꾸는 로스터 패치는 현실 개막 라인업을 유지해야 함 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { TEAM_IDS } from '../../data/kboTeams';
import { clearActiveRosterPatch, saveActiveRosterPatch } from '../../storage/rosterPatchStorage';
import { createZipBytes } from '../../utils/zipArchive';
import { parseRosterPatchZip } from '../rosterPatchEngine';

const make = () => createNewCareer({ teamId: '한화', gmName: '라인업', seed: 1226 });

async function withPatch(players: object[]) {
  const zip = createZipBytes([{ name: 'players.json', data: JSON.stringify(players) }]);
  await saveActiveRosterPatch(await parseRosterPatchZip(zip, 'names.zip'));
  try {
    return make();
  } finally {
    await clearActiveRosterPatch();
  }
}

async function main() {
  const base = make();
  const all = Object.values(base.players);

  const renamed = await withPatch(all.map((p, i) => ({ id: p.id, name: `시험${i}`, createIfMissing: false })));
  for (const tid of TEAM_IDS) {
    assert.deepEqual(renamed.teams[tid].lineupOrder, base.teams[tid].lineupOrder, `${tid} 타순 유지`);
    assert.deepEqual(renamed.teams[tid].lineupPositions, base.teams[tid].lineupPositions, `${tid} 수비 위치 유지`);
  }
  assert.ok(renamed.players[all[0].id].name.startsWith('시험'));

  // 능력치를 바꾼 구단은 기존처럼 최적 라인업으로 다시 편성 (다른 구단은 유지)
  const starter = base.teams['한화'].lineupOrder[0];
  const edited = await withPatch([{ id: starter, ability: 36, potential: 60, createIfMissing: false }]);
  assert.equal(edited.players[starter].ability, 36);
  assert.ok(!edited.teams['한화'].lineupOrder.includes(starter));
  assert.deepEqual(edited.teams['LG'].lineupOrder, base.teams['LG'].lineupOrder);

  console.log('rosterPatchLineup20261226 PASSED');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
