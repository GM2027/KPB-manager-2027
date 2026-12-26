/**
 * 3D 중계 — 관중 (2026.12 전면 교체)
 *
 * 기존 관중(사용자 제공 4인 1조 모델 · 단순 인물 · 자체 제작 구장의 관중 그림판)을 모두 대신하는 단일 관중 시스템.
 * - 좌석 하나에 한 명씩 앉음: 구장 3D 모델의 좌석 위치(없으면 절차 관중석 격자)에서 관중석 점유율만큼 고름
 *   · 내야 · 아래쪽 줄이 먼저 차고 외야 · 위쪽 줄은 덜 참
 * - 2단계 상세도 · 방위 구역별 InstancedMesh (화면 밖 구역은 그리지 않음)
 *   · 홈 뒤·내야 아래쪽(중계 화면에 크게 잡히는 자리) = 상세 인물 (바지·신발·소매·모자 챙·응원봉)
 *   · 나머지 = 경량 인물
 * - 응원석: 1루 쪽 = 홈 팬, 3루 쪽 = 원정 팬, 외야 = 섞임 — 팬 대부분이 구단 색 상의 · 모자 · 응원봉
 * - 공격 팀 팬이 더 크게 반응: 함성 때 일어서서 팔을 들어 흔들고, 평소에는 일부가 박수 · 몸을 들썩임 (버텍스 셰이더)
 * 표시 전용 — 경기 결과와 무관.
 */
import React, { useContext, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FieldDimensions } from '../fieldGeometry';
import { isStandPhi, STAND_DEPTH_M, standPoint } from './Stadium';
import { PlaybackContext } from './playbackState';
import { uniformLettering } from '../assetRegistry';

interface CrowdProps {
  dims: FieldDimensions;
  /** 최대 관중 수 (화질별 상한 × 점유율은 내부에서 계산) */
  maxCount: number;
  /** 그중 상세 인물 수 상한 */
  detailCount: number;
  /** 관중석 점유율 0~1 */
  occupancy: number;
  homeColor: string;
  awayColor: string;
  homeTeamId: string;
  /** 원정 구단 (관중 원정 유니폼 색) */
  awayTeamId?: string;
  /** 구장 모델 좌석 위치 (x, y, z 반복) — 없으면 절차 관중석 */
  seats?: Float32Array | null;
  /** 좌석 위치를 올릴 높이 (바닥 면에서 뽑은 자리 = 앉은 엉덩이 높이) */
  seatLift?: number;
}

// 부위 코드 (aPart): 0 상의 · 1 피부 · 2 머리카락/모자 · 3 소매 · 4 허벅지(바지) · 5 응원봉 · 6 모자 챙 · 7 정강이·신발
function tagged(g: THREE.BufferGeometry, part: number, arm = 0): THREE.BufferGeometry {
  // 인덱스 유지 (정점 재사용 → 정점 셰이더 부담 감소)
  const ng = g;
  const n = ng.getAttribute('position').count;
  ng.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(part), 1));
  ng.setAttribute('aArm', new THREE.BufferAttribute(new Float32Array(n).fill(arm), 1));
  ng.deleteAttribute('uv');
  return ng;
}
/** 상자에서 보이지 않는 면 빼기 (면 순서: +x -x +y -y +z -z · 면마다 인덱스 6개) */
function withoutFaces(g: THREE.BufferGeometry, faces: number[]): THREE.BufferGeometry {
  const idx = Array.from(g.index!.array);
  g.setIndex(idx.filter((_, i) => !faces.includes(Math.floor(i / 6))));
  return g;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** 상세 인물 (앉은 자세, 엉덩이 = 좌석 면 y 0, 앞 = +Z) — 약 220 삼각형 */
function detailedPerson(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(tagged(box(0.34, 0.13, 0.4, 0, 0.065, 0.17), 4)); // 허벅지
  parts.push(tagged(box(0.3, 0.4, 0.12, 0, -0.19, 0.36), 7)); // 정강이
  parts.push(tagged(box(0.3, 0.07, 0.2, 0, -0.39, 0.41), 7)); // 신발
  const torso = new THREE.CylinderGeometry(0.165, 0.15, 0.46, 7);
  torso.scale(1, 1, 0.68);
  torso.translate(0, 0.33, 0);
  parts.push(tagged(torso, 0));
  const head = new THREE.SphereGeometry(0.105, 7, 5);
  head.scale(1, 1.1, 1);
  head.translate(0, 0.68, 0.01);
  parts.push(tagged(head, 1));
  const hair = new THREE.SphereGeometry(0.113, 7, 3, 0, Math.PI * 2, 0, Math.PI * 0.5);
  hair.translate(0, 0.705, 0);
  parts.push(tagged(hair, 2));
  parts.push(tagged(box(0.17, 0.018, 0.1, 0, 0.71, 0.12), 6)); // 모자 챙
  for (const sx of [-1, 1]) {
    parts.push(tagged(box(0.095, 0.25, 0.095, sx * 0.205, 0.41, 0.02), 3, sx)); // 위팔(소매)
    parts.push(tagged(box(0.08, 0.08, 0.27, sx * 0.19, 0.29, 0.14), 1, sx)); // 아래팔(맨살)
  }
  parts.push(tagged(box(0.04, 0.34, 0.04, 0.19, 0.42, 0.28), 5, 1)); // 응원봉 (오른손)
  const merged = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

/** 경량 인물 (멀리 있는 관중) — 52 삼각형 (바닥·가려진 면 제외) */
function lightPerson(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(tagged(withoutFaces(box(0.32, 0.12, 0.36, 0, 0.06, 0.17), [3, 5]), 4));
  parts.push(tagged(withoutFaces(box(0.3, 0.48, 0.21, 0, 0.32, 0), [3]), 0));
  parts.push(tagged(withoutFaces(box(0.18, 0.2, 0.18, 0, 0.67, 0.01), [2, 3]), 1));
  parts.push(tagged(withoutFaces(box(0.19, 0.06, 0.19, 0, 0.79, 0.0), [3]), 2));
  for (const sx of [-1, 1]) parts.push(tagged(withoutFaces(box(0.085, 0.34, 0.085, sx * 0.205, 0.37, 0.04), [sx > 0 ? 1 : 0, 2]), 3, sx));
  const merged = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

const VERT_HEAD = `#include <common>
uniform float uTime;
uniform float uExHome;
uniform float uExAway;
uniform vec3 uHome;
uniform vec3 uAway;
attribute float aPart;
attribute float aArm;
attribute float aFan;
attribute float aId;
attribute vec3 aTrim;
varying vec3 vCrowd;
float hash1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }`;

const VERT_BODY = `#include <begin_vertex>
float id = aId;
float h1 = hash1(id + 0.37);
float h2 = hash1(id * 1.7 + 4.1);
float h3 = hash1(id * 2.3 + 9.7);
float h4 = hash1(id * 3.1 + 1.3);
// 응원 팀별 흥분도 (공격 팀 팬이 크게 반응 · 중립 관중은 절반)
float ex = aFan > 0.5 ? uExHome : (aFan < -0.5 ? uExAway : 0.5 * max(uExHome, uExAway));
float keen = smoothstep(0.12, 0.8, h2);
float e = clamp(ex * keen * 1.25, 0.0, 1.0);
float stand = smoothstep(0.2, 0.65, e);
float wave = sin(uTime * 7.0 + id * 1.73);
bool isCap = h3 < 0.48 && aFan != 0.0 || h3 < 0.12;
bool hasStick = aFan != 0.0 && h4 < 0.38;
vec3 p = transformed;
// 모자 챙·응원봉: 해당 없는 사람은 접어서 숨김
if (aPart > 5.5 && aPart < 6.5 && !isCap) p = vec3(0.0, 0.7, 0.0);
if (aPart > 4.5 && aPart < 5.5 && !hasStick) p = vec3(0.19, 0.29, 0.2);
// 일어서기: 허벅지는 엉덩이 기준으로 세우고, 정강이는 뒤로 당김, 나머지는 위로
if (aPart > 3.5 && aPart < 4.5) {
  float th = stand * 1.5708;
  float y = p.y; float z = p.z;
  p.y = y * cos(th) - z * sin(th);
  p.z = y * sin(th) + z * cos(th);
}
if (aPart > 6.5) p.z -= stand * 0.3;
// 팔: 어깨 기준 회전 — 함성 = 머리 위로 흔들기, 평소 = 일부 박수
if (abs(aArm) > 0.5) {
  vec3 sh = vec3(aArm * 0.205, 0.53, 0.02);
  vec3 d = p - sh;
  float clap = (1.0 - e) * step(0.7, h1) * max(0.0, sin(uTime * 8.5 + id * 2.1));
  float lift = e * (2.35 + 0.45 * wave) + clap * 0.55 + (1.0 - e) * 0.05;
  float c = cos(-lift); float s = sin(-lift);
  d = vec3(d.x, c * d.y - s * d.z, s * d.y + c * d.z);
  // 함성 때 팔을 양옆으로 벌려 흔들고, 박수 땐 안으로 모음
  d.x += aArm * e * 0.12 * (0.5 + 0.5 * wave) - aArm * clap * 0.08;
  p = sh + d;
}
if (aPart < 6.5) p.y += stand * 0.45;
// 들썩임 · 숨쉬기
p.y += e * 0.06 * max(0.0, wave) + sin(uTime * 1.3 + id) * 0.008;
transformed = p;
// 색
vec3 shirt = vec3(1.0);
#ifdef USE_INSTANCING_COLOR
shirt = instanceColor;
#endif
vec3 skin = mix(vec3(0.96, 0.8, 0.67), vec3(0.74, 0.55, 0.42), h1);
vec3 hairC = mix(vec3(0.05, 0.045, 0.04), vec3(0.3, 0.21, 0.14), step(0.9, h3));
vec3 team = aFan < -0.5 ? uAway : uHome;
vec3 capC = aFan == 0.0 ? mix(vec3(0.12), vec3(0.85), step(0.06, h3)) : (h4 > 0.75 ? vec3(0.95) : team);
vec3 pants = mix(vec3(0.1, 0.12, 0.17), vec3(0.32, 0.33, 0.36), step(0.55, h2)) * (0.8 + 0.4 * h4);
vec3 stick = team * 1.25 + 0.1;
vCrowd = aPart < 0.5 ? shirt
  : aPart < 1.5 ? skin
  : aPart < 2.5 ? (isCap ? capC : hairC)
  : aPart < 3.5 ? mix(shirt * 0.94, aTrim, 0.85)
  : aPart < 4.5 ? pants
  : aPart < 5.5 ? stick
  : aPart < 6.5 ? capC * 0.9
  : pants * 0.75;`;

function crowdMaterial(uniforms: Record<string, THREE.IUniform>, key: string): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', VERT_HEAD).replace('#include <begin_vertex>', VERT_BODY);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCrowd;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vCrowd;');
  };
  m.customProgramCacheKey = () => 'kbo-crowd-v5-' + key;
  return m;
}

/** 결정적 난수 */
function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 절차 관중석 좌석 격자 (구장 모델이 없을 때): 줄 간격 0.85m · 좌석 간격 0.55m */
function proceduralSeats(dims: FieldDimensions): Float32Array {
  const out: number[] = [];
  const rows = Math.round(STAND_DEPTH_M / 0.85);
  for (let row = 0; row < rows; row++) {
    const depth = (row + 0.5) / rows;
    let phi = -180;
    while (phi < 180) {
      const p = standPoint(dims, phi, depth);
      const r = Math.max(20, Math.hypot(p[0], p[2]));
      if (isStandPhi(phi)) out.push(p[0], p[1] + 0.42, p[2]);
      phi += ((0.55 / r) * 180) / Math.PI;
    }
  }
  return new Float32Array(out);
}

interface CrowdItem {
  m: THREE.Matrix4;
  c: THREE.Color;
  trim: THREE.Color;
  fan: number;
  /** 사람마다 다른 동작·피부·모자를 정하는 번호 */
  id: number;
}
interface Placement {
  detail: CrowdItem[];
  light: CrowdItem[];
}

/** 관중을 방위(15도)·높이 구역으로 나눔 — 구역마다 따로 그려 화면 밖 관중은 GPU 로 보내지 않음 */
export function crowdSectors<T extends { m: THREE.Matrix4 }>(items: T[]): T[][] {
  const map = new Map<string, T[]>();
  for (const it of items) {
    const e = it.m.elements;
    const k = `${Math.floor(((Math.atan2(e[12], -e[14]) * 180) / Math.PI + 180) / 15) % 24}:${e[13] > 12 ? 1 : 0}`;
    const list = map.get(k);
    if (list) list.push(it);
    else map.set(k, [it]);
  }
  return [...map.values()];
}

/** 관중 옷에 쓸 구단 색: 멀리서 검게 보이는 짙은 색(남색 등)은 같은 색조로 밝힘 (무채색 구단은 유지) */
export function crowdTeamColor(primary: string): THREE.Color {
  const hsl = { h: 0, s: 0, l: 0 };
  const c = new THREE.Color(primary);
  c.getHSL(hsl, THREE.SRGBColorSpace);
  if (hsl.s < 0.12) return c;
  return c.setHSL(hsl.h, Math.max(hsl.s, 0.6), Math.max(hsl.l, 0.32), THREE.SRGBColorSpace);
}

/** 원정 팬 색이 홈 팬 색과 거의 같으면 더 밝게 해서 응원석이 구분되게 함 */
export function crowdTeamColors(homePrimary: string, awayPrimary: string): { home: THREE.Color; away: THREE.Color } {
  const home = crowdTeamColor(homePrimary);
  const away = crowdTeamColor(awayPrimary);
  const a = home.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
  const b = away.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
  if (Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b) < 0.16) {
    const hsl = { h: 0, s: 0, l: 0 };
    away.getHSL(hsl, THREE.SRGBColorSpace);
    away.setHSL(hsl.h, hsl.s, Math.min(0.72, hsl.l + 0.2), THREE.SRGBColorSpace);
  }
  return { home, away };
}

/**
 * 관중 옷: 팬 대부분이 구단 색 상의를 입음
 * - jersey 구단 색 상의 + 흰 소매 · accent 구단 색 상의 + 포인트 색 소매 · tee 구단 색 티셔츠 · white 흰 홈 유니폼 + 구단 색 소매
 */
function fanKits(teamId: string | undefined, primary: string, team: THREE.Color) {
  const accent = new THREE.Color(uniformLettering(teamId, true, primary).stroke);
  return {
    jersey: { body: team, trim: new THREE.Color('#eef0f2') },
    accent: { body: team, trim: accent },
    tee: { body: team, trim: team },
    white: { body: new THREE.Color('#f1f2f4'), trim: team },
  };
}

/** 좌석 고르기 · 응원 팀 · 옷 색 · 상세/경량 나누기 */
function placeCrowd(seats: Float32Array, occupancy: number, maxCount: number, detailCount: number, homeColor: string, awayColor: string, homeTeamId?: string, awayTeamId?: string): Placement {
  const n = Math.floor(seats.length / 3);
  const rnd = makeRng(24680 + n);
  // 1) 좌석 중복 제거 (같은 자리에 두 명 금지) + 가중치: 내야·아래쪽 줄 우선
  const cell = new Set<string>();
  const cand: { i: number; w: number; score: number }[] = [];
  for (let i = 0; i < n; i++) {
    const x = seats[i * 3];
    const y = seats[i * 3 + 1];
    const z = seats[i * 3 + 2];
    const k = `${Math.round(x / 0.5)},${Math.round(y / 0.45)},${Math.round(z / 0.5)}`;
    if (cell.has(k)) continue;
    cell.add(k);
    const phi = Math.abs((Math.atan2(x, -z) * 180) / Math.PI);
    const infield = phi > 48 ? 1 : 0.55 + (phi / 48) * 0.25;
    const low = 1.2 - Math.min(1, Math.max(0, y / 40)) * 0.55;
    cand.push({ i, w: infield * low, score: Math.hypot(x, z) + Math.max(0, y) * 1.4 });
  }
  if (!cand.length) return { detail: [], light: [] };
  const meanW = cand.reduce((s, c) => s + c.w, 0) / cand.length;
  const occ = Math.max(0, Math.min(1, occupancy));
  let chosen = cand.filter((c) => rnd() < Math.min(1, (occ * c.w) / meanW));
  // 화질별 상한: 넘치면 고르게 솎아냄
  if (chosen.length > maxCount) {
    const step = chosen.length / maxCount;
    const thin: typeof chosen = [];
    for (let f = 0; f < chosen.length && thin.length < maxCount; f += step) thin.push(chosen[Math.floor(f)]);
    chosen = thin;
  }
  // 2) 상세 인물 = 홈에서 가깝고 낮은 자리
  const byScore = [...chosen].sort((a, b) => a.score - b.score);
  const detailSet = new Set(byScore.slice(0, Math.min(detailCount, chosen.length)).map((c) => c.i));

  const team = crowdTeamColors(homeColor, awayColor);
  const kits = { home: fanKits(homeTeamId, homeColor, team.home), away: fanKits(awayTeamId, awayColor, team.away) };
  const neutral = ['#f3f4f6', '#1f2937', '#9ca3af', '#2563eb', '#111827', '#e5e7eb', '#7f1d1d', '#365314', '#fde68a', '#0f766e', '#a16207'].map((c) => new THREE.Color(c));
  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const out: Placement = { detail: [], light: [] };
  for (const c of chosen) {
    const x = seats[c.i * 3];
    const y = seats[c.i * 3 + 1];
    const z = seats[c.i * 3 + 2];
    const phi = (Math.atan2(x, -z) * 180) / Math.PI;
    // 응원석: 1루 쪽 홈 · 3루 쪽 원정 · 외야 섞임
    const r = rnd();
    let fan = 0;
    if (Math.abs(phi) < 42) fan = r < 0.62 ? 1 : r < 0.95 ? -1 : 0;
    else if (x >= 0) fan = r < 0.92 ? 1 : r < 0.96 ? -1 : 0;
    else fan = r < 0.82 ? -1 : r < 0.96 ? 1 : 0;
    const col = new THREE.Color();
    const trim = new THREE.Color();
    const r2 = rnd();
    if (fan !== 0) {
      // 팀 팬: 구단 색 상의 92% (흰 소매 32 · 포인트 소매 25 · 티셔츠 35) · 흰 홈 유니폼 8%
      const k = fan > 0 ? kits.home : kits.away;
      const kit = r2 < 0.32 ? k.jersey : r2 < 0.57 ? k.accent : r2 < 0.92 ? k.tee : k.white;
      col.copy(kit.body).offsetHSL(0, 0, (rnd() - 0.5) * 0.06);
      trim.copy(kit.trim);
    } else {
      col.copy(neutral[Math.floor(rnd() * neutral.length)]);
      trim.copy(col);
    }
    pos.set(x, y, z);
    // 내야 중심(홈 앞 22m)을 바라봄
    q.setFromAxisAngle(up, Math.atan2(-x, -(z + 22)) + (rnd() - 0.5) * 0.25);
    const s = 0.92 + rnd() * 0.14;
    sc.set(s, s, s);
    const m = new THREE.Matrix4().compose(pos, q, sc);
    (detailSet.has(c.i) ? out.detail : out.light).push({ m, c: col, trim, fan, id: detailSet.has(c.i) ? out.detail.length : 5000 + out.light.length });
  }
  return out;
}

const CrowdLayer: React.FC<{
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  items: Placement['detail'];
}> = ({ geometry, material, items }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const capacity = Math.max(1, items.length);
  // 인스턴스별 응원 팀 (1 홈 · -1 원정 · 0 중립)
  const geo = useMemo(() => {
    const g = geometry.clone();
    g.setAttribute('aFan', new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1));
    g.setAttribute('aId', new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1));
    g.setAttribute('aTrim', new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3));
    return g;
  }, [geometry, capacity]);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const fan = geo.getAttribute('aFan') as THREE.InstancedBufferAttribute;
    const ids = geo.getAttribute('aId') as THREE.InstancedBufferAttribute;
    const trim = geo.getAttribute('aTrim') as THREE.InstancedBufferAttribute;
    items.forEach((it, i) => {
      mesh.setMatrixAt(i, it.m);
      mesh.setColorAt(i, it.c);
      fan.setX(i, it.fan);
      ids.setX(i, it.id);
      trim.setXYZ(i, it.trim.r, it.trim.g, it.trim.b);
    });
    mesh.count = items.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    fan.needsUpdate = true;
    ids.needsUpdate = true;
    trim.needsUpdate = true;
    mesh.computeBoundingSphere();
    if (mesh.boundingSphere) mesh.boundingSphere.radius += 1.5; // 일어서서 팔을 든 높이까지
  }, [items, geo]);
  if (!items.length) return null;
  return <instancedMesh ref={ref} args={[geo, material, capacity]} />;
};

/** 관중 (상세 + 경량 2층) */
export const Crowd: React.FC<CrowdProps> = ({ dims, maxCount, detailCount, occupancy, homeColor, awayColor, homeTeamId, awayTeamId, seats, seatLift = 0 }) => {
  const pb = useContext(PlaybackContext);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uExHome: { value: 0 },
      uExAway: { value: 0 },
      uHome: { value: crowdTeamColor(homeColor) },
      uAway: { value: crowdTeamColor(awayColor) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  useEffect(() => {
    const team = crowdTeamColors(homeColor, awayColor);
    uniforms.uHome.value.copy(team.home);
    uniforms.uAway.value.copy(team.away);
  }, [homeColor, awayColor, uniforms]);

  const detailGeo = useMemo(() => detailedPerson(), []);
  const lightGeo = useMemo(() => lightPerson(), []);
  const detailMat = useMemo(() => crowdMaterial(uniforms, 'detail'), [uniforms]);
  const lightMat = useMemo(() => crowdMaterial(uniforms, 'light'), [uniforms]);
  useEffect(
    () => () => {
      detailGeo.dispose();
      lightGeo.dispose();
      detailMat.dispose();
      lightMat.dispose();
    },
    [detailGeo, lightGeo, detailMat, lightMat]
  );

  const seatList = useMemo(() => {
    if (!seats || seats.length < 3) return proceduralSeats(dims);
    if (!seatLift) return seats;
    const s = new Float32Array(seats);
    for (let i = 1; i < s.length; i += 3) s[i] += seatLift;
    return s;
  }, [seats, seatLift, dims]);
  const placement = useMemo(
    () => placeCrowd(seatList, occupancy, maxCount, detailCount, homeColor, awayColor, homeTeamId, awayTeamId),
    [seatList, occupancy, maxCount, detailCount, homeColor, awayColor, homeTeamId, awayTeamId]
  );

  const detailSectors = useMemo(() => crowdSectors(placement.detail), [placement]);
  const lightSectors = useMemo(() => crowdSectors(placement.light), [placement]);

  useFrame((state) => {
    uniforms.uTime.value = state.clock.elapsedTime;
    const st = pb?.current;
    const ex = st?.excite ?? 0;
    // 공격 팀 팬이 크게, 수비 팀 팬은 조금만 반응
    const homeOffense = st ? st.script.offenseTeamId === homeTeamId : true;
    uniforms.uExHome.value = ex * (homeOffense ? 1 : 0.3);
    uniforms.uExAway.value = ex * (homeOffense ? 0.3 : 1);
  });

  return (
    <>
      {detailSectors.map((items, i) => (
        <CrowdLayer key={`d${i}`} geometry={detailGeo} material={detailMat} items={items} />
      ))}
      {lightSectors.map((items, i) => (
        <CrowdLayer key={`l${i}`} geometry={lightGeo} material={lightMat} items={items} />
      ))}
    </>
  );
};
