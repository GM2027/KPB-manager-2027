/**
 * 3D 중계 에셋 등록부
 *
 * 현재 상태 (2026-12-15):
 * - 선수·심판 모델: 외부 GLB 에셋 없음 → 코드로 생성한 "임시(절차적) 관절 모델" 사용 (scene/rig.ts)
 * - 야구장·관중·전광판: 코드로 생성한 절차적 지오메트리 (외부 파일 없음)
 * - 효과음: Web Audio API 합성음 (audioManager, 외부 음원 없음)
 *
 * 최종 GLB 모델 교체 규약:
 * - public/models/ 아래에 실제 파일을 추가한 뒤 아래 PLAYER_MODEL_ASSETS 에 경로를 등록한다.
 *   (존재하지 않는 경로는 등록하지 않는다)
 * - GLB 스켈레톤 본 이름은 rig.ts 의 JOINTS 와 같거나 boneMap 으로 대응시킨다.
 * - 애니메이션 이름은 ClipName 과 같거나 clipMap 으로 대응시킨다.
 * - GLB 로더 연결은 실제 에셋 확보 후 구현·검증한다 (현재는 미구현).
 */
import type { ClipName } from './types';

export interface PlayerModelAsset {
  url: string;
  scale?: number;
  boneMap?: Record<string, string>;
  clipMap?: Partial<Record<ClipName, string>>;
}

export type ModelKind = 'player' | 'catcher' | 'umpire';

/** 등록된 GLB 모델 (현재 없음) */
export const PLAYER_MODEL_ASSETS: Partial<Record<ModelKind, PlayerModelAsset>> = {};

export function getPlayerModelAsset(kind: ModelKind): PlayerModelAsset | null {
  return PLAYER_MODEL_ASSETS[kind] ?? null;
}

export const LIVE3D_ASSET_STATUS = {
  playerModel: Object.keys(PLAYER_MODEL_ASSETS).length > 0 ? 'glb' : 'procedural-temporary',
  stadium: 'procedural',
  crowd: 'procedural-instanced',
  sound: 'webaudio-synth',
} as const;
