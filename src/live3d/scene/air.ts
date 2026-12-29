/**
 * 3D 중계 — 바람·구름·시간 (모든 셰이더가 함께 쓰는 값 한 벌)
 * 나무·깃발·유니폼·구름 그림자가 같은 바람을 받는다. 화면 표시 전용 — 타구 판정과는 관계없다.
 */
import * as THREE from 'three';

export const air = {
  uTime: { value: 0 },
  /** 바람 세기 0(없음) ~ 1.6(강풍) */
  uWind: { value: 0.4 },
  /** 구름 그림자: xy = 흘러간 거리(m), z = 짙기 */
  uCloud: { value: new THREE.Vector3(0, 0, 0) },
};

export interface AirState {
  wind: number;
  /** 구름 그림자 짙기 */
  cloud: number;
}

/** 날씨 → 바람 세기·구름 그림자 */
export function airOf(weather: string | undefined, dome: boolean, night: boolean): AirState {
  if (dome) return { wind: 0, cloud: 0 };
  const wind = weather === '강풍' ? 1.5 : weather === '소나기' ? 0.9 : weather === '안개' ? 0.15 : 0.45;
  // 해가 난 낮에만 구름 그림자가 생김 (흐린 날은 그림자 자체가 없음)
  const cloud = night || weather === '흐림' || weather === '소나기' || weather === '안개' ? 0 : weather === '강풍' ? 0.26 : 0.2;
  return { wind, cloud };
}

export function advanceAir(dt: number, s: AirState): void {
  // 셰이더의 소수점 정밀도가 떨어지지 않게 한 시간마다 처음으로
  air.uTime.value = (air.uTime.value + dt) % 3600;
  air.uWind.value += (s.wind - air.uWind.value) * Math.min(1, dt * 2);
  const c = air.uCloud.value;
  const v = 2.2 + s.wind * 5;
  c.x = (c.x + dt * v) % 5200;
  c.y = (c.y + dt * v * 0.35) % 5200;
  c.z += (s.cloud - c.z) * Math.min(1, dt);
}

/** 나무 정점: 높을수록 크게 흔들림 (인스턴스 위치마다 박자가 다름). H = 모델 좌표에서 잰 높이 0~1 */
export const TREE_SWAY = /* glsl */ `#include <begin_vertex>
{
  vec2 at = vec2(0.0);
  #ifdef USE_INSTANCING
  at = instanceMatrix[3].xz;
  #endif
  float h = clamp(position.y, 0.0, 1.2);
  float w = sin(uTime * 1.3 + at.x * 0.07 + at.y * 0.05) + 0.45 * sin(uTime * 3.1 + at.x * 0.31 + position.y * 4.0);
  transformed.x += w * h * h * 0.022 * uWind;
  transformed.z += w * h * h * 0.012 * uWind;
}`;
export const AIR_PARS = 'uniform float uTime;\nuniform float uWind;\n';
