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
 * - 야구장: 사용자 제공 구장 모델(public/live3d/stadiums, 8개 구장)을 담장 규격에 맞춰 변형해 관중석·외관으로 사용
 *   (고척·대전 및 모델 없는 구장, 저화질 설정은 절차적 구장). 베이스·홈플레이트·투수판도 사용자 제공 모델
 * - 관중: 인스턴스 인물 지오메트리 (구장 모델의 관중석 면에 배치) · 전광판: 절차적
 * - 효과음: Web Audio API 합성음 (audioManager)
 *
 * 원본(수십~100MB)은 저장소에 넣지 않으며, 변환 결과만 public/live3d 아래에 둔다.
 * 파일이 없거나 불러오기에 실패하면 자동으로 절차적 임시 모델(scene/rig.ts)로 표시한다.
 */
import type { ClipName, Live3DBody } from './types';

export const LIVE3D_ASSET_BASE = '/live3d';

export const PLAYER_MODEL_URL = `${LIVE3D_ASSET_BASE}/models/player.glb`;
/**
 * 모듈형 선수 모델 (사용자 제공 선수 몸 + 분리된 유니폼). 뼈대는 player.glb 와 같고 손가락 뼈만 추가 → 기존 모션 그대로 사용.
 * 메시: Jersey(상의)·Pants(하의·신발) = 스켈레톤에 스키닝 / Cap(모자) = 머리 뼈에 고정 / Skin(옷 밖으로 보이는 몸) / Scalp(모자 속 두피).
 * 옷에 덮이는 몸은 파일에서 제외해 유니폼을 뚫고 나오지 않는다.
 */
export const ATHLETE_MODEL_URL = `${LIVE3D_ASSET_BASE}/models/athlete.glb`;
export const MOTIONS_URL = `${LIVE3D_ASSET_BASE}/anims/motions.json`;
export const EQUIPMENT_URLS = {
  bat: `${LIVE3D_ASSET_BASE}/models/bat.glb`,
  glove: `${LIVE3D_ASSET_BASE}/models/glove.glb`,
  ball: `${LIVE3D_ASSET_BASE}/models/ball.glb`,
  helmet: `${LIVE3D_ASSET_BASE}/models/helmet.glb`,
  catcherMask: `${LIVE3D_ASSET_BASE}/models/catcher_mask.glb`,
  chestProtector: `${LIVE3D_ASSET_BASE}/models/chest_protector.glb`,
  legGuard: `${LIVE3D_ASSET_BASE}/models/leg_guards.glb`,
  base: `${LIVE3D_ASSET_BASE}/models/base.glb`,
  homePlate: `${LIVE3D_ASSET_BASE}/models/homeplate.glb`,
  rubber: `${LIVE3D_ASSET_BASE}/models/rubber.glb`,
} as const;

/** 한국시리즈 우승 트로피 (사용자 제공 · 웹용으로 가볍게 변환) — 우승이 정해진 뒤에만 불러옴 */
export const TROPHY_MODEL_URL = `${LIVE3D_ASSET_BASE}/models/trophy.glb`;

/** 외국인 선수 전용 모델 (사용자 제공 · 엉덩이 높이를 기본 모델에 맞춰 변환) — 현재 NC 유니폼만 제공 */
export const FOREIGN_BODY_URLS = {
  foreign_w: `${LIVE3D_ASSET_BASE}/models/player_foreign_w.glb`,
  foreign_b: `${LIVE3D_ASSET_BASE}/models/player_foreign_b.glb`,
} as const;
/** 외국인 선수용 모듈형 모델 (기본 선수 모델과 같은 뼈대 → 구단 유니폼·모션·글러브를 그대로 씀) */
export const ATHLETE_BODY_URLS: Record<Live3DBody, string> = {
  foreign_w: `${LIVE3D_ASSET_BASE}/models/athlete_white.glb`,
  foreign_b: `${LIVE3D_ASSET_BASE}/models/athlete_black.glb`,
  foreign_l: `${LIVE3D_ASSET_BASE}/models/athlete_latin.glb`,
};
const FOREIGN_UNIFORM_TEAMS: Record<string, string> = { NC: 'nc' };
/** 외국인 모델 유니폼 텍스처 (해당 구단 유니폼이 없으면 null → 기본 선수 모델 사용) */
export function foreignUniformUrl(teamId: string | null | undefined, body: Live3DBody): string | null {
  if (!(body in FOREIGN_BODY_URLS)) return null;
  const key = teamId ? FOREIGN_UNIFORM_TEAMS[teamId] : undefined;
  if (!key) return null;
  return `${LIVE3D_ASSET_BASE}/uniforms/${key}_${body}.jpg`;
}

/** 그라운드 잔디 사진 (사용자 제공: 밝은 줄무늬 · 진한 줄무늬) */
export const GRASS_TEXTURE_URLS = {
  light: `${LIVE3D_ASSET_BASE}/textures/grass_light.jpg`,
  dark: `${LIVE3D_ASSET_BASE}/textures/grass_dark.jpg`,
  /** 흙 (사용자 제공) */
  dirt: `${LIVE3D_ASSET_BASE}/textures/dirt.jpg`,
} as const;

/** 관중 모델 (사용자 제공: 의자에 앉은 4인 1조 · 2종) */
export const CROWD_MODEL_URLS = [`${LIVE3D_ASSET_BASE}/models/crowd_a.glb`, `${LIVE3D_ASSET_BASE}/models/crowd_b.glb`] as const;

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
/** 등번호·이름 색 (글자 채움·외곽선) — 유니폼 바탕색 기준 */
export interface UniformLettering {
  fill: string;
  stroke: string;
}
const UNIFORM_LETTERING: Record<string, UniformLettering> = {
  lg_home: { fill: '#16161a', stroke: '#c30452' },
  lg_away: { fill: '#ffffff', stroke: '#c30452' },
  kt_home: { fill: '#16161a', stroke: '#e2231a' },
  kt_away: { fill: '#ffffff', stroke: '#e2231a' },
  nc_home: { fill: '#1d2d5c', stroke: '#c7a86a' },
  nc_away: { fill: '#d8bb7c', stroke: '#ffffff' },
  ssg_home: { fill: '#ce0e2d', stroke: '#5c0614' },
  ssg_away: { fill: '#ffffff', stroke: '#5c0614' },
  kia_home: { fill: '#16161a', stroke: '#ea0029' },
  kia_away: { fill: '#ffffff', stroke: '#16161a' },
  doosan_home: { fill: '#131230', stroke: '#ed1c24' },
  doosan_away: { fill: '#ffffff', stroke: '#ed1c24' },
  lotte_home: { fill: '#d00f31', stroke: '#041e42' },
  lotte_away: { fill: '#ffffff', stroke: '#d00f31' },
  samsung_home: { fill: '#074ca1', stroke: '#ffffff' },
  samsung_away: { fill: '#ffffff', stroke: '#0a2a66' },
  kiwoom_home: { fill: '#570514', stroke: '#d8b4ba' },
  kiwoom_away: { fill: '#ffffff', stroke: '#2a0008' },
  hanwha_home: { fill: '#ff6600', stroke: '#16161a' },
  hanwha_away: { fill: '#ffffff', stroke: '#16161a' },
};
/** 등번호·이름 색 (신생 구단 = 범용 유니폼 위에 구단 대표색) */
export function uniformLettering(teamId: string | null | undefined, home: boolean, primary?: string): UniformLettering {
  const key = teamId ? UNIFORM_KEYS[teamId] : undefined;
  const hit = key ? UNIFORM_LETTERING[`${key}_${home ? 'home' : 'away'}`] : undefined;
  return hit ?? { fill: primary || '#1b2a4a', stroke: '#ffffff' };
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
  // 송구: 같은 모션의 앞발을 내딛고 던지는 구간만 사용 (다리를 드는 앞부분은 건너뜀)
  throw: { motion: 'pitch', sync: 0.42 },
  catcher_squat: { motion: 'catcher' },
  run: { motion: 'run' },
  // jog · walk 는 전력 질주를 느리게 튼 것이 아니라 따로 만든 걸음 (rig.ts)
};

export const LIVE3D_ASSET_STATUS = {
  playerModel: 'glb',
  stadium: 'glb-shell+procedural',
  crowd: 'procedural-instanced',
  sound: 'webaudio-synth',
} as const;

export const LIVE3D_ASSET_CREDITS = '선수·장비·구장 3D 모델: 사용자 제공(Meshy AI 생성) · 모션: 사용자 제공(Mixamo·Meshy)';
