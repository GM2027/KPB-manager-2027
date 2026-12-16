import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import type { BatterStats, CareerSave, PitcherStats, Player } from '../../types/kbo';
import { LiveBaseballGame } from '../liveGameEngine';
import { migrateAndValidateCareerSave } from '../salaryCapEngine';
import { applyLiveUserGameResult, prepareLiveUserGame, simulateNextRegularGame } from '../simulator';
import { emptyBatterStats, repairPitcherSeasonStatsFromLedgerInPlace } from '../stats';

/** 사용자 구단 경기 1개를 실시간 중계로 끝까지 진행하고, 결과를 고친 뒤(선택) 반영 */
function playLiveGame(
  career: CareerSave,
  tweak?: (result: ReturnType<LiveBaseballGame['getResult']>, userIsAway: boolean) => void
): CareerSave {
  for (let i = 0; i < 6; i++) {
    const prepared = prepareLiveUserGame(career);
    if (!prepared) {
      career = simulateNextRegularGame(career).nextCareer;
      continue;
    }
    const g = new LiveBaseballGame(prepared.input, career.playerTeamId, prepared.seed);
    g.runToEnd();
    assert.ok(g.isFinal);
    const result = g.getResult();
    tweak?.(result, g.awayTeam === career.playerTeamId);
    return applyLiveUserGameResult(career, result).nextCareer;
  }
  throw new Error('사용자 구단 경기를 찾지 못했습니다');
}

/**
 * 1) 제보: 마무리 투수 세이브가 13개에서 갑자기 2개로 줄고, 이후 세이브도 이어지지 않음.
 * 원인: 투타겸업이 아닌 투수가 타석에 서면(지명타자 해제 등) 시즌 투수 기록이 타자 기록으로 바뀌었다가 초기화됨.
 */
function testPitcherBattingKeepsPitchingStats() {
  let career = createNewCareer({ teamId: '한화', gmName: '세이브', seed: 1216 });
  career.phase = 'REGULAR_SEASON';
  const team = career.playerTeamId;
  const closer = Object.values(career.players).find(
    (p) => p.teamId === team && p.role === '투수' && !p.isTwoWay && p.rosterTier === '1군' && p.pitchRole === '마무리'
  ) as Player;
  assert.ok(closer, '마무리 투수');
  const seeded: PitcherStats = {
    G: 30, GS: 0, outs: 90, W: 2, L: 1, HLD: 0, SV: 13, H: 20, BB: 8, SO: 35, ER: 7, R: 8, HR: 2, PC: 480, isSynthetic: false,
  };
  closer.stats = { ...seeded };

  const batter = Object.values(career.players).find(
    (p) => p.teamId === team && p.role === '타자' && !p.isTwoWay && p.rosterTier === '1군'
  ) as Player;
  assert.ok(batter, '타자');
  const seededBat: BatterStats = { ...emptyBatterStats(false), G: 20, PA: 80, AB: 70, H: 21, HR: 3, R: 9, RBI: 11, TB: 33 };
  batter.stats = { ...seededBat };

  career = playLiveGame(career, (result, userIsAway) => {
    const bats = userIsAway ? result.awayBatters : result.homeBatters;
    const pits = userIsAway ? result.awayPitchers : result.homePitchers;
    // 마무리 투수가 타석에 선 기록 (지명타자 해제 상황)
    bats.push({ ...bats[0], playerId: closer.id, name: closer.name, PA: 1, AB: 1, H: 0, B2: 0, B3: 0, HR: 0, BB: 0, HBP: 0, SF: 0, SO: 1, R: 0, RBI: 0, SB: 0 });
    // 순수 타자가 마운드에 오른 기록 (0이닝, 실점 없음)
    pits.push({ ...pits[pits.length - 1], playerId: batter.id, name: batter.name, GS: 0, outs: 0, W: 0, L: 0, HLD: 0, SV: 0, H: 0, BB: 0, SO: 0, ER: 0, R: 0, HR: 0, PC: 1, BS: 0, QS: 0, QSP: 0, CG: 0, SHO: 0, NH: 0, PG: 0 });
  });

  const c = career.players[closer.id];
  assert.ok(c.stats && 'outs' in c.stats, '마무리 투수의 시즌 기록은 계속 투수 기록이어야 함');
  const ps = c.stats as PitcherStats;
  assert.ok((ps.SV ?? 0) >= 13, `세이브 유지 (현재 ${ps.SV})`);
  assert.ok((ps.G ?? 0) >= 30 && (ps.outs ?? 0) >= 90, `등판·이닝 유지 (G ${ps.G}, outs ${ps.outs})`);

  const b = career.players[batter.id];
  assert.ok(b.stats && 'AB' in b.stats, '타자의 시즌 기록은 계속 타자 기록이어야 함');
  const bs = b.stats as BatterStats;
  assert.ok((bs.AB ?? 0) >= 70 && (bs.H ?? 0) >= 21, '타자 기록 유지');
  console.log(`  ✓ 투수 타석·타자 등판 후에도 시즌 기록 유지 (${closer.name} ${ps.SV}세이브)`);
}

/** 2) 이미 기록이 지워진 저장: 불러올 때 이번 시즌 박스스코어 합계로 복구, 정상 기록은 그대로 */
function testRepairFromLedger() {
  let career = createNewCareer({ teamId: 'LG', gmName: '복구', seed: 77 });
  career.phase = 'REGULAR_SEASON';
  for (let i = 0; i < 12; i++) career = simulateNextRegularGame(career).nextCareer;
  career = playLiveGame(career);
  career = playLiveGame(career);

  // 정상 저장에서는 아무것도 바꾸지 않아야 함 (오탐 없음)
  const clean = structuredClone(career);
  assert.deepEqual(repairPitcherSeasonStatsFromLedgerInPlace(clean), [], '정상 기록은 복구 대상 아님');
  assert.deepEqual(clean.players, career.players);

  // 등판 기록이 있는 투수 찾기
  const appearances = new Map<string, number>();
  for (const g of career.gamesLedger) {
    if (!g.boxscore || g.isPostseason) continue;
    for (const l of [...g.boxscore.awayPitchers, ...g.boxscore.homePitchers]) appearances.set(l.playerId, (appearances.get(l.playerId) ?? 0) + 1);
  }
  const victims = [...appearances.entries()]
    .filter(([id, n]) => n >= 3 && career.players[id]?.role === '투수' && !career.players[id]?.isTwoWay)
    .slice(0, 2)
    .map(([id]) => id);
  assert.equal(victims.length, 2, '등판 3회 이상 투수 2명');
  const expected = victims.map((id) => JSON.parse(JSON.stringify(career.players[id].stats)) as PitcherStats);

  const broken = structuredClone(career);
  // 예전 버그 상태 재현: ① 타자 기록으로 바뀐 경우 ② 빈 투수 기록에서 1경기만 다시 쌓인 경우
  broken.players[victims[0]].stats = emptyBatterStats(false);
  broken.players[victims[1]].stats = { ...(expected[1] as PitcherStats), G: 1, SV: 0, outs: 3, W: 0, L: 0, HLD: 0 };

  const { career: fixed, warnings } = migrateAndValidateCareerSave(broken);
  victims.forEach((id, i) => {
    const st = fixed.players[id].stats as PitcherStats;
    assert.ok('outs' in st, '투수 기록으로 복구');
    for (const k of ['G', 'GS', 'outs', 'W', 'L', 'HLD', 'SV', 'H', 'BB', 'SO', 'ER', 'R', 'HR'] as const) {
      assert.equal(st[k], expected[i][k], `${fixed.players[id].name} ${k} 복구`);
    }
  });
  assert.ok(warnings.some((w) => w.includes('시즌 투수 기록 복구 2명')), '복구 안내');
  console.log(`  ✓ 지워진 시즌 투수 기록 박스스코어로 복구 (${warnings.find((w) => w.includes('투수 기록 복구'))})`);
}

testPitcherBattingKeepsPitchingStats();
testRepairFromLedger();
console.log('userReports20261216: all passed');
