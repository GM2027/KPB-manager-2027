/** 경기 화면 한 화면 배치: 창 크기별 배치 판단과 페이지 스크롤 금지 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { computeLiveLayout } from '../../components/liveLayout';
import { normalizeLiveSpectatorPrefs } from '../../utils/liveSpectatorPrefs';

// PC: 좌우 분할 + 투수·타자 정보 줄
for (const [w, h] of [[1920, 1080], [1366, 768], [1366, 650], [1280, 720]] as const) {
  const l = computeLiveLayout(w, h);
  assert.deepEqual([l.split, l.strip, l.short], [true, true, false], `${w}x${h}`);
}
assert.equal(computeLiveLayout(1920, 1080).oneRowDock, true);
assert.equal(computeLiveLayout(1366, 768).oneRowDock, false);
// 휴대전화 세로: 위아래 배치 · 가로: 분할
assert.deepEqual(computeLiveLayout(375, 812), { split: false, short: false, strip: false, oneRowDock: false });
assert.deepEqual(computeLiveLayout(812, 375), { split: true, short: true, strip: false, oneRowDock: true });
assert.equal(computeLiveLayout(1024, 1366).split, false, '태블릿 세로는 위아래');

// 새 탭 값도 저장되고, 예전 저장값은 그대로 읽힘
for (const rightTab of ['log', 'box', 'lineup', 'bullpen', 'zone'] as const) assert.equal(normalizeLiveSpectatorPrefs({ rightTab }).rightTab, rightTab);

const view = fs.readFileSync('src/components/LiveGameView.tsx', 'utf8');
const root = /<div ref=\{rootRef\} className="([^"]+)" data-testid="live-game-view">/.exec(view)?.[1] ?? '';
assert.ok(root.includes('h-[100dvh]') && root.includes('overflow-hidden') && !root.includes('overflow-y-auto'), '경기 화면 전체는 스크롤하지 않음');
for (const id of ['live-next-pitch-btn', 'live-more-controls', 'live-broadcast-view', 'live-pickoff', 'live-double-steal', 'live-run-to-end-btn', 'live-commit-btn', 'live-side-close', 'live-side-open', 'live-theater-btn', 'live-fullscreen-btn'])
  assert.ok(view.includes(`data-testid="${id}"`), id);
assert.ok(view.includes("e.code === 'Space'") && view.includes("e.code === 'KeyA'"), '기존 단축키 유지');

console.log('liveLayout20261229 OK');
