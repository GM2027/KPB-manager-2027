/**
 * 3D 중계 홈런 축포 — 홈런 효과음 신호에서만 발사 (리플레이 제외) · 표시 전용 점검
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
let passed = 0;
const t = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
};

const stage = fs.readFileSync(path.join(ROOT, 'src/live3d/Live3DStage.tsx'), 'utf8');
const fw = fs.readFileSync(path.join(ROOT, 'src/live3d/scene/Fireworks.tsx'), 'utf8');

t('축포 신호(fireworks · 홈런이 담장을 넘는 순간)에서만 축포 · 리플레이 때는 다시 쏘지 않음', () => {
  assert.ok(stage.includes("if (s.cue === 'fireworks' && !st.replay) setFireworks((v) => v + 1);"));
  assert.ok(stage.includes('<Fireworks trigger={fireworks}'));
});

t('축포는 표시 전용 (경기 상태·스냅샷을 바꾸지 않음) · 화질 낮음은 수를 줄임', () => {
  assert.ok(!/snapshot|LiveBaseballGame|save/i.test(fw.replace(/\/\*\*[\s\S]*?\*\//g, '')));
  assert.ok(stage.includes("shells={settings.quality === 'low' ? 4 : 7}"));
});

t('경기장 효과음: 파울 관중 "오~" · 홈런 축포음 · 득점 응원 북 · 관중 웅성임 (모두 효과음 설정을 따름)', () => {
  const am = fs.readFileSync(path.join(ROOT, 'src/audio/audioManager.ts'), 'utf8');
  const lv = fs.readFileSync(path.join(ROOT, 'src/components/LiveGameView.tsx'), 'utf8');
  const pl = fs.readFileSync(path.join(ROOT, 'src/live3d/playbackPlanner.ts'), 'utf8');
  for (const id of ['live_crowd_ooh', 'live_fireworks', 'live_cheer_drum']) {
    assert.ok(am.includes(`case '${id}':`), id);
    assert.ok(lv.includes(`'${id}'`), id);
  }
  assert.ok(pl.includes("tl.sound(overT, 'fireworks');") && pl.includes("'ooh', 0.7") && pl.includes("'chant'"));
  assert.ok(am.includes('public startStadiumAmbience') && am.includes('public stopStadiumAmbience'));
  assert.ok(lv.includes('audioManager.startStadiumAmbience(') && lv.includes('return () => audioManager.stopStadiumAmbience();'));
});

t('관중: 팀 팬 대부분이 구단 색 상의 (흰 소매·포인트 소매·티셔츠) · 일부 흰 홈 유니폼', () => {
  const crowd = fs.readFileSync(path.join(ROOT, 'src/live3d/scene/Crowd.tsx'), 'utf8');
  assert.ok(crowd.includes('function fanKits(') && crowd.includes("g.setAttribute('aTrim'"));
  assert.ok(crowd.includes('const kit = r2 < 0.32 ? k.jersey : r2 < 0.57 ? k.accent : r2 < 0.92 ? k.tee : k.white;'));
  assert.ok(stage.includes('awayTeamId={snapshot.away.teamId}'));
});

console.log(`homerunFireworks20261217: ${passed} passed`);
