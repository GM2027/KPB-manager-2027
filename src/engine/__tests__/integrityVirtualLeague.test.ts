/**
 * 가상 리그 전환(2026-12-18) 통합 회귀 실행기
 * - integrity.test.ts 는 보존 마스터 세이브·실존 선수 실데이터를 전제로 한 16,000줄 단일 함수 묶음입니다.
 * - 이 실행기는 같은 원본을 구간(// N.)별로 나눠 각 구간을 독립 실행하고,
 *   실패한 구간이 모두 '실존 선수 데이터 전용' 목록에 속하는지 검사합니다.
 *   → 일반 기능(시뮬레이션·재정·FA·트레이드·드래프트·세이브 등) 구간은 가상 리그에서도 반드시 통과해야 합니다.
 * - 원본 파일은 수정하지 않고 실행 시점에 임시 파일을 만들어 실행한 뒤 삭제합니다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** 실존 선수 이름·실측 기록·보존 마스터 세이브(2026 실제 진행분)를 직접 검사하는 구간 */
const REAL_DATA_ONLY_SECTIONS = new Set<number>([
  1, 8, 9, 12, 15, 24, 26, 27, 28, 29, 30, 31, 32, 34, 35, 37, 38, 42, 43, 54, 56, 57, 61, 64, 97, 99, 108, 110, 111, 112,
  113, 114, 120, 122, 123, 124, 125, 126, 128, 130, 131,
]);

const here = path.dirname(fileURLToPath(import.meta.url));
const src = fs.readFileSync(path.join(here, 'integrity.test.ts'), 'utf8');
const lines = src.split(/\r?\n/);
const start = lines.findIndex((l) => /^(async )?function runAllTests/.test(l));
let end = start + 1;
while (end < lines.length && lines[end] !== '}') end++;
if (start < 0 || end >= lines.length) throw new Error('integrity.test.ts runAllTests 구간을 찾지 못함');

const body = lines.slice(start + 1, end);
const out: string[] = [];
let open = false;
let label = 0;
const close = () =>
  `  } catch (e) { (globalThis as any).__INTEGRITY_FAILURES.push([${label}, String((e as Error)?.message ?? e).slice(0, 160).replace(/\\n/g, ' ')]); }`;
for (const l of body) {
  const m = /^  \/\/ (\d+)[\.\)] /.exec(l);
  if (m) {
    if (open) out.push(close());
    label = Number(m[1]);
    out.push(`  (globalThis as any).__INTEGRITY_SECTIONS.push(${label});`, '  try {');
    open = true;
  }
  // 구간 사이에서 공유되는 최상위 변수는 함수 범위로 끌어올림 (앞 구간 실패 시에도 다음 구간이 참조 가능)
  out.push(open ? l.replace(/^  (const|let) /, '  var ') : l);
}
if (open) out.push(close());
const generated = [...lines.slice(0, start + 1), ...out, ...lines.slice(end)].join('\n');
const tmp = path.join(here, `__integrity_sectioned_${process.pid}.generated.ts`);

(globalThis as any).__INTEGRITY_FAILURES = [] as [number, string][];
(globalThis as any).__INTEGRITY_SECTIONS = [] as number[];
process.env.KBO_INTEGRITY_SECTIONED = '1';
// 실행 중 다른 tsc 검사에 잡히지 않도록 형식 검사 제외 (실행 직후 삭제)
fs.writeFileSync(tmp, '// @ts-nocheck\n' + generated);
try {
  await import(pathToFileURL(tmp).href);
} finally {
  fs.rmSync(tmp, { force: true });
}

const failures: [number, string][] = (globalThis as any).__INTEGRITY_FAILURES;
const sections: number[] = (globalThis as any).__INTEGRITY_SECTIONS;
const unexpected = failures.filter(([n]) => !REAL_DATA_ONLY_SECTIONS.has(n));
for (const [n, msg] of failures) {
  console.log(`${REAL_DATA_ONLY_SECTIONS.has(n) ? '[SKIP]' : '[FAIL]'} integrity #${n} :: ${msg}`);
}
console.log(
  `integrity 구간 ${sections.length}개 · 통과 ${sections.length - failures.length} · 실데이터 전용 건너뜀 ${failures.length - unexpected.length} · 예상 외 실패 ${unexpected.length}`
);
if (sections.length < 100) throw new Error(`integrity 구간 인식 수가 비정상 (${sections.length})`);
if (unexpected.length > 0) {
  throw new Error(`가상 리그에서 일반 기능 구간 실패: ${unexpected.map(([n]) => n).join(', ')}`);
}
console.log('integrityVirtualLeague: ALL GENERIC SECTIONS PASSED');
