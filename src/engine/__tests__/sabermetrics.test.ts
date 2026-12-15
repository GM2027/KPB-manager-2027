/**
 * 세이버 지표 검증 — 리그 평균 선수는 wRC+·OPS+·ERA+ ≈ 100, FIP ≈ 리그 ERA
 *   npx tsx src/engine/__tests__/sabermetrics.test.ts
 */
import assert from 'node:assert/strict';
import type { BatterStats, PitcherStats, Player } from '../../types/kbo';
import { computeBatterSaber, computePitcherSaber, computeSaberLeagueEnv } from '../sabermetrics';
import { emptyBatterStats, emptyPitcherStats } from '../stats';

function bat(o: Partial<BatterStats>): BatterStats {
  const b = { ...emptyBatterStats(false), ...o };
  b.TB = (b.H ?? 0) + (b.B2 ?? 0) + 2 * (b.B3 ?? 0) + 3 * (b.HR ?? 0);
  return b;
}
function pit(o: Partial<PitcherStats>): PitcherStats {
  return { ...emptyPitcherStats(false), ...o };
}
const mk = (id: string, role: '타자' | '투수', stats: BatterStats | PitcherStats) => ({ id, role, stats }) as unknown as Player;

// 같은 성적 타자 10명 + 강타자 1명 + 약타자 1명 (강·약 대칭)
const avgB = { PA: 500, AB: 440, H: 120, B2: 22, B3: 2, HR: 12, BB: 48, HBP: 6, SF: 6, SO: 90, R: 60 };
const players: Record<string, Player> = {};
for (let i = 0; i < 10; i++) players[`b${i}`] = mk(`b${i}`, '타자', bat(avgB));
players.star = mk('star', '타자', bat({ PA: 500, AB: 420, H: 140, B2: 30, B3: 2, HR: 35, BB: 70, HBP: 4, SF: 6, SO: 95, R: 100 }));
players.weak = mk('weak', '타자', bat({ PA: 300, AB: 280, H: 60, B2: 8, B3: 1, HR: 1, BB: 15, HBP: 2, SF: 3, SO: 70, R: 25 }));
const avgP = { outs: 450, ER: 70, HR: 15, BB: 50, SO: 120, H: 150 };
for (let i = 0; i < 8; i++) players[`p${i}`] = mk(`p${i}`, '투수', pit(avgP));
players.ace = mk('ace', '투수', pit({ outs: 540, ER: 45, HR: 8, BB: 35, SO: 200, H: 130 }));

const env = computeSaberLeagueEnv(players);
assert.ok(env, 'league env');
assert.equal(computeSaberLeagueEnv(players), env, 'cached env');

const a = computeBatterSaber(bat(avgB), env);
const s = computeBatterSaber(bat({ PA: 500, AB: 420, H: 140, B2: 30, B3: 2, HR: 35, BB: 70, HBP: 4, SF: 6, SO: 95 }), env);
const w = computeBatterSaber(bat({ PA: 300, AB: 280, H: 60, B2: 8, B3: 1, HR: 1, BB: 15, HBP: 2, SF: 3, SO: 70 }), env);
console.log('env', env, '\navg', a, '\nstar', s, '\nweak', w);
assert.ok(Math.abs((a.wRCPlus ?? 0) - 100) < 12, `avg wRC+ ≈ 100 (${a.wRCPlus})`);
assert.ok(Math.abs((a.opsPlus ?? 0) - 100) < 12, `avg OPS+ ≈ 100 (${a.opsPlus})`);
assert.ok((s.wRCPlus ?? 0) > 150 && (s.opsPlus ?? 0) > 150, 'star well above average');
assert.ok((w.wRCPlus ?? 999) < 70, 'weak below average');
assert.ok(Math.abs((a.wOBA ?? 0) - env!.OBP) < 0.02, 'avg wOBA ≈ league OBP');
assert.ok((a.ISO ?? 0) > 0.1 && (a.BABIP ?? 0) > 0.25 && (a.BABIP ?? 0) < 0.36, 'ISO/BABIP sane');

const ap = computePitcherSaber(pit(avgP), env);
const ace = computePitcherSaber(pit({ outs: 540, ER: 45, HR: 8, BB: 35, SO: 200, H: 130 }), env);
console.log('avgP', ap, '\nace', ace);
assert.ok(Math.abs((ap.FIP ?? 0) - env!.ERA) < 0.5, 'avg FIP ≈ league ERA');
assert.ok(Math.abs((ap.eraPlus ?? 0) - 100) < 15, 'avg ERA+ ≈ 100');
assert.ok((ace.FIP ?? 9) < env!.ERA - 1 && (ace.eraPlus ?? 0) > 130, 'ace well above average');
assert.ok(Math.abs((ace.k9 ?? 0) - 10) < 0.01, 'K/9');

// 빈 성적 · 리그 환경 없음 → null (오류 없음)
assert.equal(computeSaberLeagueEnv({}), null);
assert.equal(computeBatterSaber(bat({}), null).wRCPlus, null);
assert.equal(computePitcherSaber(pit({}), null).FIP, null);
console.log('sabermetrics.test passed');
