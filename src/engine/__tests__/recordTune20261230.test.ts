import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { sanitizeCareerOvrPotInPlace } from '../../data/v18Importer';
import { getBatterSkills } from '../gamePlayEngine';
import { activeRecordTune, computeRecordTune, expectedAvg, expectedHrRate } from '../recordTune';
import type { Player } from '../../types/kbo';

// 2026-12-30 실제 기록보다 부푼 홈런·타율 보정 (예: 최근 3년 15·19·33홈런 타자가 해마다 30~40홈런)

const career = createNewCareer({ teamId: '삼성', gmName: '테스트', seed: 7 });
const recent = (p: Player) => {
  const rows = (p.historicalSeasons ?? []).filter((r) => r.season >= 2024 && r.season <= 2026 && r.AB);
  const sum = (f: 'PA' | 'AB' | 'H' | 'HR') => rows.reduce((a, r) => a + (r[f] ?? 0), 0);
  return { pa: sum('PA'), avg: sum('H') / sum('AB'), hr: sum('HR') / sum('PA') };
};
const batters = Object.values(career.players).filter(
  (p) => p.role === '타자' && p.ootpRatings?.batting && !p.ootpRatings.userEdited && p.ability >= 72 && recent(p).pa >= 900
);
assert.ok(batters.length >= 30, String(batters.length));

const rates = (p: Player) => {
  const s = getBatterSkills(p, 0, 0);
  const hr = expectedHrRate(s.hrPower);
  return { hr, avg: expectedAvg(s.babip, s.avoidK, hr) };
};
const without = (p: Player): Player => ({ ...p, ootpRatings: { ...p.ootpRatings!, recordTune: { hr: 0, hit: 0 } } });
const err = (f: (p: Player) => number) => batters.reduce((a, p) => a + Math.abs(f(p)), 0) / batters.length;

// 1) 예상 홈런·타율이 실제 기록에 뚜렷이 가까워짐
{
  const hr0 = err((p) => rates(without(p)).hr - recent(p).hr) * 600;
  const hr1 = err((p) => rates(p).hr - recent(p).hr) * 600;
  const a0 = err((p) => rates(without(p)).avg - (recent(p).avg - 0.015));
  const a1 = err((p) => rates(p).avg - (recent(p).avg - 0.015));
  console.log(`  600타석 홈런 오차 ${hr0.toFixed(1)} → ${hr1.toFixed(1)} · 타율 오차 ${a0.toFixed(4)} → ${a1.toFixed(4)}`);
  assert.ok(hr1 < hr0 * 0.8, '홈런 오차');
  assert.ok(a1 < a0 * 0.85, '타율 오차');
  // 최근 3년 600타석당 24홈런 미만인 타자를 31홈런 타자로 보지 않음
  for (const p of batters) if (recent(p).hr * 600 < 24) assert.ok(rates(p).hr * 600 < 31, `${p.id} ${(rates(p).hr * 600).toFixed(1)}`);
  // 리그 전체 안타 수준은 그대로
  const shift = batters.reduce((a, p) => a + activeRecordTune(p).hit, 0) / batters.length;
  assert.ok(Math.abs(shift) < 4, `평균 안타 보정 ${shift.toFixed(2)}`);
}

const big = [...batters].sort((a, b) => activeRecordTune(a).hr - activeRecordTune(b).hr)[0];
// 2) 성장은 그대로 반영 · 시즌이 쌓이면 보정이 줄어듦 · 에디터로 고친 선수와 신인은 보정하지 않음
{
  const p = structuredClone(big);
  const before = getBatterSkills(p, 0, 0).hrPower;
  p.ootpRatings!.batting!.hrPower.cur -= 5;
  assert.ok(Math.abs(before - getBatterSkills(p, 0, 0).hrPower - 5 * 0.76) < 1e-6);
  const t = activeRecordTune(big).hr;
  assert.ok(t < -2, String(t));
  p.historicalSeasons = [{ season: 2027, PA: 550, AB: 480, H: 150, HR: 22 }, ...(p.historicalSeasons ?? [])];
  assert.equal(activeRecordTune(p).hr, t / 2);
  p.ootpRatings!.userEdited = true;
  assert.deepEqual(activeRecordTune(p), { hr: 0, hit: 0 });
  const rookie = structuredClone(big);
  rookie.historicalSeasons = [];
  assert.deepEqual(computeRecordTune(rookie), { hr: 0, hit: 0 });
  console.log('  ✓ 성장 반영 · 시즌마다 절반 · 에디터 수정·신인 제외');
}

// 3) 예전 저장 데이터도 불러올 때 한 번 채워지고, 능력치와 OVR 은 바뀌지 않음
{
  const old = structuredClone(career);
  delete old.players[big.id].ootpRatings!.recordTune;
  sanitizeCareerOvrPotInPlace(old);
  const q = old.players[big.id];
  assert.ok(q.ootpRatings!.recordTune!.hr < -2);
  assert.equal(q.ability, big.ability);
  assert.deepEqual(q.ootpRatings!.batting, big.ootpRatings!.batting);
  const kept = structuredClone(q.ootpRatings!.recordTune);
  q.ootpRatings!.batting!.hrPower.cur -= 4;
  sanitizeCareerOvrPotInPlace(old);
  assert.deepEqual(q.ootpRatings!.recordTune, kept, '한 번 정한 값은 유지');
  console.log('  ✓ 예전 저장 데이터 적용');
}
console.log('recordTune20261230: PASSED');
