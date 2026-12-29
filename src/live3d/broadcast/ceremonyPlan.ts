/**
 * 한국시리즈 우승 트로피 세레머니 — 배치와 시간표 (순수 함수 · 표시 전용)
 * 선수(장면 스크립트)·무대·트로피·카메라가 모두 이 값 하나를 보고 움직여 서로 어긋나지 않는다.
 * 좌표: 홈 플레이트가 원점, 마운드 뒤 잔디에 무대를 세우고 홈 쪽(+Z)을 바라본다.
 */
import type { Vec3 } from '../fieldGeometry';

/** 단상: 앞줄·뒷줄 두 단, 앞쪽 가운데에 트로피를 드는 작은 연단 */
export const STAGE = {
  width: 16.4,
  low: { y: 0.42, z0: -24.9, z1: -26.7 },
  high: { y: 0.84, z0: -26.7, z1: -28.9 },
  podium: { y: 0.4, w: 5.4, z0: -22.1, z1: -24.3 },
  arch: { z: -29.5, half: 9.2 },
} as const;

/** 재생 시각 (초) */
export const CEREMONY = {
  /** 하나·둘·셋 */
  pumps: [3.7, 4.3, 4.9],
  lift0: 5.35,
  lift1: 5.95,
  /** 불꽃 기둥이 솟는 구간 */
  jets: [
    [5.85, 9.6],
    [14.6, 19.6],
  ] as const,
  spray0: 6.9,
  spray1: 15.2,
  end: 25,
} as const;

const smooth = (t: number, a: number, b: number): number => {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** 트로피 받침 바닥의 위치 */
export function trophyAt(t: number): Vec3 {
  const z = (STAGE.podium.z0 + STAGE.podium.z1) / 2;
  const up = smooth(t, CEREMONY.lift0, CEREMONY.lift1);
  let dip = 0;
  for (const p of CEREMONY.pumps) dip += Math.max(0, Math.sin(Math.min(1, Math.max(0, (t - p) / 0.5)) * Math.PI)) * 0.14;
  // 든 뒤에는 환호에 맞춰 천천히 들썩임 (점점 잦아듦)
  const wave = up * Math.sin((t - CEREMONY.lift1) * 4.4) * 0.04 * (t < 13 ? 1 : 0.5);
  return [0, STAGE.podium.y + 0.8 + dip + (1.06 - dip) * up + wave, z + 0.42 - 0.26 * up];
}
/** 트로피를 받치는 손목 위치 (트로피 바닥 기준) — side: 왼쪽(+X) 1 · 오른쪽 -1 */
export const trophyGrip = (side: 1 | -1, outer = false): Vec3 => [side * (outer ? 0.2 : 0.17), outer ? 0.02 : -0.02, outer ? -0.05 : 0.02];

/** 트로피를 든 세 사람 (가운데 = 주장) */
export const LIFTERS = ['T:0', 'T:1', 'T:2'] as const;
export const PLAYER_COUNT = 26;

/** 선수 자리 (번호순): 0 주장, 1·2 함께 드는 두 선수, 이어서 앞줄·뒷줄·잔디 */
export function playerSpot(i: number): { pos: Vec3; row: 'podium' | 'low' | 'high' | 'grass' } {
  const pz = (STAGE.podium.z0 + STAGE.podium.z1) / 2;
  if (i < 3) return { pos: [i === 0 ? 0 : i === 1 ? 0.62 : -0.62, STAGE.podium.y, pz - (i ? 0.02 : 0)], row: 'podium' };
  if (i < 13) {
    const k = i - 3;
    const side = k % 2 ? -1 : 1;
    return { pos: [side * (1.3 + Math.floor(k / 2) * 1.16 + ((k * 0.37) % 0.3)), STAGE.low.y, -25.85 + (k % 3) * 0.24], row: 'low' };
  }
  if (i < 22) return { pos: [(i - 17) * 1.32 + ((i * 0.29) % 0.3) - 0.15, STAGE.high.y, -27.8 + (i % 2) * 0.35], row: 'high' };
  const side = i % 2 ? -1 : 1;
  return { pos: [side * (i < 24 ? 3.3 : 4.7), 0, i < 24 ? -22.4 : -23.2], row: 'grass' };
}
/** 샴페인을 터뜨리는 선수 (번호) */
export const hasBottle = (i: number): boolean => i >= 3 && (i % 2 === 1 || i >= 22);
