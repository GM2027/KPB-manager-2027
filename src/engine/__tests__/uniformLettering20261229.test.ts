/**
 * 유니폼 자수 글자: 이름·번호 배치와 한글 조합, 셰이더 연결 검증 (표시 전용)
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { decomposeHangul, layoutName, layoutNumber } from '../../live3d/scene/lettering';

// 자모 분리
assert.deepEqual(decomposeHangul('김'), ['ㄱ', 'ㅣ', 'ㅁ']);
assert.deepEqual(decomposeHangul('뷁'), ['ㅂ', 'ㅞ', 'ㄹㄱ']);
assert.deepEqual(decomposeHangul('호'), ['ㅎ', 'ㅗ', '']);
assert.equal(decomposeHangul('A'), null);

const ASPECT = (1.4 - 1.115) / 0.31;
type Spot = ReturnType<typeof layoutName>;
const numbers = [[0.6], [0.69, 0.49], [0.69, 0.69], [0.71, 0.71]].map((w) => ({ w, at: layoutNumber(w) }));
for (let n = 1; n <= 9; n++) {
  const w = Array.from({ length: n }, () => 0.97);
  const at: Spot = layoutName(w);
  assert.equal(at.length, n);
  // 왼쪽 → 오른쪽 순서, 좌우 대칭, 등 폭 안
  for (let i = 1; i < n; i++) {
    assert.ok(at[i].x > at[i - 1].x, '글자 순서');
    const gap = Math.hypot(at[i].x - at[i - 1].x, at[i].y - at[i - 1].y) - w[i] * at[i].h;
    assert.ok(gap > 0.012, `이름 글자가 겹치지 않음 ${n}자 ${gap.toFixed(3)}`);
  }
  assert.ok(Math.abs(at[0].x + at[n - 1].x - 1) < 1e-9, '가운데 정렬');
  assert.ok(at[0].x - at[0].h / 2 > 0.02 && at[n - 1].x + at[n - 1].h / 2 < 0.98, '등 폭 안');
  // 아치: 가운데가 가장 높음 (y 는 아래로 커짐)
  if (n > 2) assert.ok(at[0].y > at[Math.floor(n / 2)].y, '아치형');
  assert.ok(at.every((p) => p.y - p.h / 2 > 0), '목 쪽으로 넘치지 않음');
  // 이름과 번호가 겹치지 않음 (가로로 만나는 글자끼리)
  for (const num of numbers) {
    const left = num.at[0].x - (num.w[0] * num.at[0].h) / 2;
    const right = 1 - left;
    const top = num.at[0].y - num.at[0].h / 2;
    for (const p of at) {
      const half = (p.h * (Math.cos(p.angle) + Math.abs(Math.sin(p.angle)))) / 2;
      if (p.x + half < left || p.x - half > right) continue;
      assert.ok(p.y + half < top, `이름과 번호 간격 ${n}자`);
    }
  }
}
for (const { w, at } of numbers) {
  const end = at[at.length - 1];
  assert.ok(end.y + end.h / 2 < ASPECT, '번호가 영역 아래로 넘치지 않음');
  assert.ok(Math.abs(at[0].x - (w[0] * at[0].h) / 2 + (end.x + (w[w.length - 1] * end.h) / 2) - 1) < 1e-9, '번호 가운데 정렬');
}
// 이름은 번호보다 작지만 읽을 수 있는 크기
const nameH = layoutName([0.97, 0.97, 0.97])[0].h;
assert.ok(nameH / numbers[0].at[0].h > 0.35 && nameH / numbers[0].at[0].h < 0.5, '이름·번호 비율');

// 연결: 본체·테두리 색은 셰이더 값, 굴곡은 법선으로
const src = fs.readFileSync('src/live3d/scene/uniformMaterial.ts', 'utf8');
for (const key of ['uInk: col(d.number.fill)', 'uInkEdge: col(d.number.stroke)', 'getTangentFrame', 'backLettering(kit.back.name, kit.back.number)', 'back?.release()']) assert.ok(src.includes(key), key);
for (const f of ['lettering_num.webp', 'lettering_han.webp']) assert.ok(fs.statSync(`public/live3d/uniforms/${f}`).size < 500_000, f);
console.log('uniformLettering20261229 OK');