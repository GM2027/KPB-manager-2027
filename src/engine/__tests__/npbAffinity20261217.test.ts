import assert from 'node:assert/strict';
import { isNpbAffinityNationality, pickOverseasDestination } from '../foreignLifecycleEngine';
import { SeededRng } from '../rng';
import { Player } from '../../types/kbo';

// [패치 2026.12.17-1] KBO → 해외 진출 시 일본·대만 선수는 NPB 진출 확률이 높다
const mk = (nationality: string, category: Player['category']): Player =>
  ({ id: `t-${nationality}`, name: '테스트', nationality, category, age: 28, ability: 80 }) as unknown as Player;

const npbRate = (p: Player, tier: '메이저계약' | '마이너계약', withBalance: boolean) => {
  const rng = new SeededRng(2026);
  let npb = 0;
  const N = 4000;
  for (let i = 0; i < N; i++) {
    // 같은 오프시즌에 이미 NPB 진출자가 절반에 이른 상황(withBalance): 기존 균형 상한은 모든 국적에 동일 적용
    const bal = withBalance ? { totalExports: 4, npbCount: 2, mlbMajorCount: 1, mlbMinorCount: 0 } : undefined;
    if (pickOverseasDestination(p, tier, rng, bal).targetLeague === 'NPB') npb++;
  }
  return npb / N;
};

assert.equal(isNpbAffinityNationality('일본'), true);
assert.equal(isNpbAffinityNationality('대만'), true);
assert.equal(isNpbAffinityNationality('호주'), false);

const jp = mk('일본', '아시아쿼터');
const tw = mk('대만', '아시아쿼터');
const au = mk('호주', '아시아쿼터');
const us = mk('미국', '외국인');
const twRegular = mk('대만', '외국인');

for (const tier of ['메이저계약', '마이너계약'] as const) {
  const rJp = npbRate(jp, tier, false);
  const rTw = npbRate(tw, tier, false);
  const rAu = npbRate(au, tier, false);
  const rUs = npbRate(us, tier, false);
  assert.ok(rJp >= 0.7, `일본 NPB ${tier} ${rJp}`);
  assert.ok(rTw >= 0.6, `대만 NPB ${tier} ${rTw}`);
  assert.ok(rAu <= 0.5, `호주는 기존 확률 유지 ${tier} ${rAu}`);
  assert.ok(rUs <= 0.4, `미국 정규 외국인은 기존 확률 유지 ${tier} ${rUs}`);
  assert.ok(npbRate(twRegular, tier, false) >= 0.6, '대만 국적 정규 외국인도 NPB 선호');
  assert.equal(npbRate(jp, tier, true), 0, '시즌 NPB 쏠림 상한(전체 절반)은 일본 선수에도 유지');
  assert.equal(npbRate(us, tier, true), 0, '다른 국적도 기존 쏠림 상한 유지');
}

console.log('npbAffinity20261217: passed');
