/**
 * 3D 중계 에셋 등록부
 *
 * 현재 상태 (2026-12-15 패치 4):
 * - 선수 모델: 사용자 제공 GLB(Meshy 생성 · Mixamo 호환 24관절 리그)를 경량화한 public/live3d/models/player.glb
 *   구단별 홈·원정 유니폼은 같은 메시·UV 의 색상 텍스처만 교체 (public/live3d/uniforms/*.jpg)
 * - 모션: 사용자 제공 Mixamo/Meshy 모션 GLB 10종을 선수 리그로 리타깃해 구운 public/live3d/anims/motions.json
 *   (모션이 없는 동작 — 수비 준비·포구·송구·슬라이딩·세리머니·심판 등 — 은 절차적 클립을 같은 리그로 실시간 리타깃)
 * - 장비: 배트·글러브·공 GLB (원본 17만~320만 폴리곤 → 수천 폴리곤으로 경량화)
 * - 심판: 전용 모델 없음 → 선수 모델 + 기본 유니폼을 남색으로 재채색한 텍스처 (임시)
 * - 야구장·관중·전광판: 코드로 생성한 절차적 지오메트리 (제공된 스타디움 폴더가 비어 있음)
 * - 효과음: Web Audio API 합성음 (audioManager)
 *
 * 원본(수십~100MB)은 저장소에 넣지 않으며, 변환 결과만 public/live3d 아래에 둔다.
 * 파일이 없거나 불러오기에 실패하면 자동으로 절차적 임시 모델(scene/rig.ts)로 표시한다.
 */
import type { ClipName } from './types';

export const LIVE3D_ASSET_BASE = '/live3d';

export const PLAYER_MODEL_URL = `${LIVE3D_ASSET_BASE}/models/player.glb`;
export const MOTIONS_URL = `${LIVE3D_ASSET_BASE}/anims/motions.json`;
export const EQUIPMENT_URLS = {
  bat: `${LIVE3D_ASSET_BASE}/models/bat.glb`,
  glove: `${LIVE3D_ASSET_BASE}/models/glove.glb`,
  ball: `${LIVE3D_ASSET_BASE}/models/ball.glb`,
} as const;

/** 선수 모델 원본 키(m) → 실제 키 맞춤 배율 */
export const PLAYER_MODEL_HEIGHT_M = 1.7;
export const PLAYER_TARGET_HEIGHT_M = 1.82;

/** 구단 → 유니폼 텍스처 파일 키 */
const UNIFORM_KEYS: Record<string, string> = {
  LG: 'lg',
  KT: 'kt',
  NC: 'nc',
  SSG: 'ssg',
  KIA: 'kia',
  두산: 'doosan',
  롯데: 'lotte',
  삼성: 'samsung',
  키움: 'kiwoom',
  한화: 'hanwha',
};

/** 구단·홈/원정 유니폼 텍스처 경로 (전용 유니폼이 없는 신생 구단은 범용 유니폼) */
export function uniformTextureUrl(teamId: string | null | undefined, home: boolean): string {
  const key = teamId ? UNIFORM_KEYS[teamId] : undefined;
  if (!key) return `${LIVE3D_ASSET_BASE}/uniforms/generic.jpg`;
  return `${LIVE3D_ASSET_BASE}/uniforms/${key}_${home ? 'home' : 'away'}.jpg`;
}
export const UMPIRE_TEXTURE_URL = `${LIVE3D_ASSET_BASE}/uniforms/umpire.jpg`;
export function hasTeamUniform(teamId: string | null | undefined): boolean {
  return Boolean(teamId && UNIFORM_KEYS[teamId]);
}

/** 모션 키 (motions.json) */
export type MotionKey =
  | 'hit_idle'
  | 'hit'
  | 'swing_miss'
  | 'bunt'
  | 'pitch_over'
  | 'pitch_tq'
  | 'pitch_side'
  | 'pitch_sub'
  | 'catcher'
  | 'run';

/** 투구폼 → 투구 모션 */
export function pitchMotionForArmSlot(armSlot: string | undefined | null): MotionKey {
  if (armSlot === '오버핸드') return 'pitch_over';
  if (armSlot === '사이드암') return 'pitch_side';
  if (armSlot === '언더핸드') return 'pitch_sub';
  return 'pitch_tq';
}

/**
 * 경기 클립 → 실제 모션 대응.
 * sync: 계획(playbackPlanner)상 클립 시작부터 핵심 순간(릴리스·임팩트)까지의 시간 — 모션의 핵심 순간과 맞춘다.
 * 표에 없는 클립은 절차적 클립을 리타깃해 사용한다.
 */
export const CLIP_MOTION_MAP: Partial<Record<ClipName, { motion: MotionKey | 'pitch'; sync?: number; timeScale?: number; continueFrom?: ClipName[] }>> = {
  bat_stance: { motion: 'hit_idle' },
  swing: { motion: 'hit', sync: 0.61 },
  swing_miss: { motion: 'swing_miss', sync: 0.61 },
  bunt: { motion: 'bunt' },
  pitch_windup: { motion: 'pitch', sync: 1.55 },
  pitch_stretch: { motion: 'pitch', sync: 1.05 },
  // 릴리스 직후 '마무리' 클립은 투구 모션을 끊지 않고 이어서 재생
  pitch_follow: { motion: 'pitch', continueFrom: ['pitch_windup', 'pitch_stretch'] },
  catcher_squat: { motion: 'catcher' },
  run: { motion: 'run' },
  jog: { motion: 'run', timeScale: 0.72 },
};

export const LIVE3D_ASSET_STATUS = {
  playerModel: 'glb',
  stadium: 'procedural',
  crowd: 'procedural-instanced',
  sound: 'webaudio-synth',
} as const;

export const LIVE3D_ASSET_CREDITS = '선수·장비 3D 모델: 사용자 제공(Meshy AI 생성) · 모션: 사용자 제공(Mixamo·Meshy)';
