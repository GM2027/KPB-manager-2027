/**
 * 3D 중계 — 날씨와 공기 (비 · 물방울 · 깃발 · 조명탑 빛줄기 · 구름 이동)
 * 모두 GPU 에서 움직이며, 종류마다 그리기 1회. 경기 판정에는 영향을 주지 않는다.
 */
import React, { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { advanceAir, air, airOf, AIR_PARS } from './air';
import { isFloodlight } from './shellPbr';

/** 화질별 빗줄기 수 */
export const RAIN_DROPS = { low: 700, medium: 1800, high: 4200, ultra: 7000 } as const;
export type WeatherTier = keyof typeof RAIN_DROPS;

function rainMesh(count: number): THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const seed = new Float32Array(count * 8);
  for (let i = 0; i < count; i++) {
    // x·y·z 자리 + 앞쪽(0)/먼 쪽(1) 층. 줄기 끝점은 부호로 구분
    const s = [Math.random(), Math.random(), Math.random()];
    const far = i % 5 < 2 ? 1 : 0;
    seed.set([...s, far + 0.25, ...s, far + 0.75], i * 8);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 6), 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: air.uTime, uWind: air.uWind, uAhead: { value: new THREE.Vector3() }, uColor: { value: new THREE.Color('#cfd9e6') } },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; uniform vec3 uAhead; varying float vA;
      ${AIR_PARS}
      void main() {
        float far = step(1.0, aSeed.w), tail = step(0.5, fract(aSeed.w));
        vec3 box = mix(vec3(22.0, 14.0, 22.0), vec3(80.0, 30.0, 80.0), far);
        vec3 c = cameraPosition + uAhead * mix(11.0, 42.0, far);
        vec3 v = vec3(uWind * 2.6, -9.5 - aSeed.x * 2.0, uWind * 1.1);
        vec3 p = mod(aSeed.xyz * box + v * uTime - c, box) - box * 0.5 + c;
        p -= v * tail * mix(0.028, 0.075, far);
        vA = (1.0 - tail) * mix(0.34, 0.22, far) * step(0.0, p.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `varying float vA; uniform vec3 uColor; void main() { gl_FragColor = vec4(uColor, vA);
      #include <colorspace_fragment>
    }`,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const l = new THREE.LineSegments(g, m);
  l.frustumCulled = false;
  l.renderOrder = 6;
  l.name = 'Rain';
  return l;
}

/** 화질별 빗방울 튀는 자리 수 (한순간에 보이는 것은 이 중 약 1/5) */
export const RAIN_SPLASHES = { low: 0, medium: 1800, high: 6000, ultra: 9000 } as const;

/**
 * 땅에 부딪혀 튀는 빗방울: 자리마다 잔 물방울 8개가 사방으로 튀어 올랐다가 중력으로 떨어지고, 바닥에 옅은 물보라가 남음.
 * 실제처럼 0.2초 안팎에 끝나고 높이는 1~10cm. 점 하나가 한 자리의 물방울을 모두 그려 그리기는 1회.
 */
function splashMesh(count: number): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from({ length: count * 3 }, Math.random), 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: air.uTime, uCenter: { value: new THREE.Vector3() }, uArea: { value: 40 }, uScale: { value: 600 }, uColor: { value: new THREE.Color('#dfe6ee') } },
    vertexShader: /* glsl */ `
      uniform float uTime, uScale, uArea; uniform vec3 uCenter; varying float vA, vT, vK; varying vec2 vSeed;
      void main() {
        // 한 자리는 0.9초마다 한 번 맞고 처음 0.2초만 보임
        float at = uTime / 0.9 + position.y * 17.0, turn = floor(at);
        vT = fract(at) * 0.9;
        vec2 r = fract(position.xz + vec2(0.7548777, 0.5698403) * turn);
        vSeed = fract(r * 7.31 + turn * 0.137);
        // 굵은 방울은 드물고 대부분은 잘게 튐
        vK = mix(0.5, 1.0, vSeed.x * vSeed.x);
        float size = 0.28 * vK;
        vec2 xz = uCenter.xz + (r - 0.5) * uArea;
        // 마운드 위에서는 그 높이만큼 올림
        float up = 0.25 * (1.0 - smoothstep(0.6, 2.74, length(xz - vec2(0.0, -18.0))));
        vec4 e = viewMatrix * vec4(xz.x, up + size * 0.42, xz.y, 1.0);
        gl_Position = projectionMatrix * e;
        float px = uScale * size / max(0.1, -e.z);
        gl_PointSize = clamp(px, 1.0, 96.0);
        // 멀어서 점 몇 개로 뭉개지는 자리는 옅게
        vA = mix(0.55, 0.85, vSeed.y) * smoothstep(3.0, 14.0, px);
        if (vT > 0.2 || vA <= 0.0 || -e.z < 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA, vT, vK; varying vec2 vSeed; uniform vec3 uColor;
      void main() {
        // 가로 ±1, 바닥 0 ~ 위쪽 1.7 (1 = 점 크기의 절반)
        vec2 q = vec2(gl_PointCoord.x * 2.0 - 1.0, (1.0 - gl_PointCoord.y) * 2.0 - 0.16);
        float a = 0.0;
        for (int i = 0; i < 8; i++) {
          float n = float(i), h = fract(sin(n * 12.9898 + vSeed.x * 78.233 + vSeed.y * 37.719) * 43758.5453), h2 = fract(h * 91.7 + n * 0.37);
          float turn = h2 * 6.2832;
          // m/s 를 점 크기 단위로 바꾼 속도. 카메라 쪽으로 튀는 방울은 가로 이동이 짧게 보임
          vec2 v = vec2(cos(turn) * (1.0 + 4.5 * h), 2.6 + 7.6 * h * h);
          vec2 p = vec2(v.x * vT, v.y * vT - 33.0 * vT * vT);
          if (p.y < 0.0) continue;
          vec2 dir = normalize(vec2(v.x, v.y - 66.0 * vT)), o = q - p;
          // 움직이는 쪽으로 살짝 늘어난 아주 작은 방울
          float al = dot(o, dir), ac = dot(o, vec2(-dir.y, dir.x)), r = mix(0.022, 0.044, fract(h * 17.3));
          a += exp(-(ac * ac) / (r * r) - (al * al) / (r * r * 2.2)) * mix(0.35, 1.0, fract(h2 * 23.1));
        }
        // 부딪힌 순간 바닥에 퍼지는 옅은 물보라
        float w = 0.12 + vT * 2.2;
        a += 0.5 * exp(-(q.x * q.x) / (w * w) - (q.y * q.y) / 0.012) * (1.0 - smoothstep(0.0, 0.1, vT));
        a *= vA * (1.0 - smoothstep(0.1, 0.2, vT));
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor, min(a, 0.55));
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  p.renderOrder = 6;
  p.name = 'RainSplash';
  return p;
}

/** 밤 조명탑의 등 위치: 구장 모델의 등 재질을 방향별로 묶어 가운데를 구함 */
export function findLightTowers(root: THREE.Object3D): THREE.Vector3[] {
  const bins = new Map<number, { p: THREE.Vector3; n: number }>();
  const v = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    if (!mats.some(isFloodlight)) return;
    const pos = m.geometry.getAttribute('position');
    const idx = m.geometry.index;
    const groups = m.geometry.groups.length ? m.geometry.groups : [{ start: 0, count: idx ? idx.count : pos.count, materialIndex: 0 }];
    for (const g of groups) {
      if (!isFloodlight(mats[g.materialIndex ?? 0] ?? mats[0])) continue;
      const step = Math.max(1, Math.floor(g.count / 600));
      for (let i = g.start; i < g.start + g.count; i += step) {
        v.fromBufferAttribute(pos, idx ? idx.getX(i) : i).applyMatrix4(m.matrixWorld);
        if (v.y < 20) continue;
        const key = Math.round((Math.atan2(v.x, -v.z - 35) * 180) / Math.PI / 24);
        const b = bins.get(key) ?? { p: new THREE.Vector3(), n: 0 };
        b.p.add(v);
        b.n += 1;
        bins.set(key, b);
      }
    }
  });
  return [...bins.values()].filter((b) => b.n >= 3).map((b) => b.p.divideScalar(b.n)).slice(0, 10);
}

/** 조명탑에서 그라운드로 퍼지는 빛줄기 (안쪽이 빈 원뿔 · 한 덩어리) */
function shaftMesh(towers: THREE.Vector3[]): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null {
  if (!towers.length) return null;
  const L = 58;
  const parts = towers.map((p) => {
    const g = new THREE.CylinderGeometry(2.2, 15, L, 20, 1, true);
    g.translate(0, -L / 2, 0);
    const dir = new THREE.Vector3(0, 0, -38).sub(p).normalize();
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir));
    g.translate(p.x, p.y, p.z);
    return g;
  });
  const g = mergeGeometries(parts)!;
  parts.forEach((x) => x.dispose());
  const m = new THREE.ShaderMaterial({
    uniforms: { uPower: { value: 0.05 } },
    vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vN, vE; void main() { vUv = uv; vec4 e = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vE = -e.xyz; gl_Position = projectionMatrix * e; }`,
    // 가장자리로 갈수록 사라져 원뿔의 윤곽이 보이지 않음
    fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vN, vE; uniform float uPower; void main() { float f = abs(dot(normalize(vN), normalize(vE))); gl_FragColor = vec4(vec3(1.0, 0.95, 0.84) * uPower * smoothstep(0.0, 0.75, f) * vUv.y * vUv.y * smoothstep(1.0, 0.93, vUv.y), 0.0); }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'LightShafts';
  mesh.renderOrder = 4;
  return mesh;
}

/** 여러 자리(x, z)의 가장 높은 면 높이를 한꺼번에 찾음: 모든 삼각형을 한 번만 훑음 (자리마다 광선을 쏘면 수 초 걸림) */
export function topHeights(meshes: THREE.Mesh[], pts: [number, number][]): (number | null)[] {
  const CELL = 4;
  const key = (i: number, j: number) => i * 4096 + j;
  const bins = new Map<number, number[]>();
  pts.forEach(([x, z], n) => {
    const k = key(Math.floor(x / CELL), Math.floor(z / CELL));
    const b = bins.get(k);
    if (b) b.push(n);
    else bins.set(k, [n]);
  });
  const best: (number | null)[] = pts.map(() => null);
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const m of meshes) {
    const pos = m.geometry.getAttribute('position');
    const idx = m.geometry.index;
    const n = idx ? idx.count : pos.count;
    for (let i = 0; i + 2 < n; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k).applyMatrix4(m.matrixWorld);
      const [a, b, c] = v;
      if (Math.max(a.y, b.y, c.y) < 10) continue;
      const i0 = Math.floor(Math.min(a.x, b.x, c.x) / CELL);
      const i1 = Math.floor(Math.max(a.x, b.x, c.x) / CELL);
      const j0 = Math.floor(Math.min(a.z, b.z, c.z) / CELL);
      const j1 = Math.floor(Math.max(a.z, b.z, c.z) / CELL);
      const den = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
      if (Math.abs(den) < 1e-6 || i1 - i0 > 200 || j1 - j0 > 200) continue;
      for (let ci = i0; ci <= i1; ci++)
        for (let cj = j0; cj <= j1; cj++)
          for (const p of bins.get(key(ci, cj)) ?? []) {
            const [x, z] = pts[p];
            const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / den;
            const w = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / den;
            if (u < 0 || w < 0 || u + w > 1) continue;
            const y = u * a.y + w * b.y + (1 - u - w) * c.y;
            if (best[p] === null || y > best[p]!) best[p] = y;
          }
    }
  }
  return best;
}

/** 지붕·관중석 맨 위에 꽂는 깃발 자리: 세 개 한 묶음, 깃대마다 그 자리의 지붕 높이를 찾음 */
export function flagSpots(root: THREE.Object3D): THREE.Vector3[][] {
  const meshes: THREE.Mesh[] = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || !m.visible) return;
    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    if (mat.visible && !mat.transparent && mat.depthWrite) meshes.push(m);
  });
  const pts: [number, number][] = [];
  const spots: { deg: number; at: number }[] = [];
  for (const deg of [-138, -96, 96, 138]) {
    const a = (deg * Math.PI) / 180;
    const [sx, sz] = [Math.sin(a), -Math.cos(a)];
    for (let r = 58; r <= 112; r += 3) {
      spots.push({ deg, at: pts.length });
      for (const k of [-1, 0, 1]) pts.push([sx * r - sz * k * 4.2, sz * r - 35 + sx * k * 4.2]);
      for (const k of [-1.5, 1.5]) pts.push([sx * (r + k), sz * (r + k) - 35]);
    }
  }
  const y = topHeights(meshes, pts);
  const best = new Map<number, number>();
  for (const s of spots) {
    // 세 깃대와 그 앞뒤 1.5m 가 모두 비슷한 높이인 곳만 (지붕 끝에 걸치지 않게)
    const mid = y[s.at + 1];
    if (mid === null || mid < 12 || [0, 2, 3, 4].some((k) => y[s.at + k] === null || Math.abs(y[s.at + k]! - mid) > 1.6)) continue;
    const old = best.get(s.deg);
    if (old === undefined || mid > y[old + 1]! + 0.4) best.set(s.deg, s.at);
  }
  return [...best.values()].map((at) => [0, 1, 2].map((k) => new THREE.Vector3(pts[at + k][0], y[at + k]!, pts[at + k][1])));
}

const POLE_H = 7;
function flagGroup(spots: THREE.Vector3[][], colors: [string, string]): THREE.Group | null {
  if (!spots.length) return null;
  const group = new THREE.Group();
  group.name = 'Flags';
  const items: { p: THREE.Vector3; c: string }[] = [];
  for (const row of spots) [colors[0], '#f2f3f5', colors[1]].forEach((c, i) => items.push({ p: row[i], c }));
  const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.08, POLE_H + 0.3, 6).translate(0, POLE_H / 2 - 0.15, 0), new THREE.MeshStandardMaterial({ color: '#d4d7da', roughness: 0.4 }), items.length);
  const cloth = new THREE.PlaneGeometry(3, 1.9, 14, 4).translate(1.5, POLE_H - 1, 0);
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: air.uTime, uWind: air.uWind });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${AIR_PARS}`).replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      {
        // 깃대에서 멀수록 크게 물결치고, 바람이 약하면 아래로 처짐
        float u = position.x / 3.0, k = instanceMatrix[3].x + instanceMatrix[3].z, s = clamp(uWind, 0.0, 1.5);
        float sag = (1.0 - smoothstep(0.1, 1.1, s)) * u;
        transformed.z += sin(u * 7.0 - uTime * (3.0 + 5.0 * s) + k) * 0.34 * u * (0.35 + 0.65 * min(s, 1.0));
        transformed.x -= sag * 1.1;
        transformed.y += sin(u * 5.0 - uTime * 4.0 + k) * 0.08 * u - sag * 1.3;
      }`
    );
  };
  mat.customProgramCacheKey = () => 'kpb-flag';
  const flags = new THREE.InstancedMesh(cloth, mat, items.length);
  const M = new THREE.Matrix4();
  // 바람 방향(+X, 조금 +Z)으로 모두 같은 쪽을 향함
  const R = new THREE.Matrix4().makeRotationY(-0.4);
  const C = new THREE.Color();
  items.forEach((it, i) => {
    M.makeTranslation(it.p.x, it.p.y, it.p.z);
    pole.setMatrixAt(i, M);
    flags.setMatrixAt(i, M.multiply(R));
    flags.setColorAt(i, C.set(it.c));
  });
  pole.computeBoundingSphere();
  flags.computeBoundingSphere();
  flags.boundingSphere!.radius += 3;
  group.add(pole, flags);
  return group;
}

const freeObject = (o: THREE.Object3D | null) =>
  o?.traverse((x) => {
    const m = x as THREE.Mesh;
    if (!m.geometry) return;
    m.geometry.dispose();
    (m.material as THREE.Material).dispose();
    (m as unknown as THREE.InstancedMesh).dispose?.();
  });

export interface WeatherProps {
  weather?: string;
  dome: boolean;
  night: boolean;
  tier: WeatherTier;
  shell: THREE.Object3D | null;
  colors: [string, string];
}

export const Weather: React.FC<WeatherProps> = ({ weather, dome, night, tier, shell, colors }) => {
  const { scene, camera, size } = useThree();
  const state = useMemo(() => airOf(weather, dome, night), [weather, dome, night]);
  const raining = !dome && weather === '소나기';
  const rain = useMemo(() => (raining ? rainMesh(RAIN_DROPS[tier]) : null), [raining, tier]);
  const splash = useMemo(() => (raining && RAIN_SPLASHES[tier] ? splashMesh(RAIN_SPLASHES[tier]) : null), [raining, tier]);
  const shafts = useMemo(() => (shell && night && !dome && (tier === 'high' || tier === 'ultra') ? shaftMesh(findLightTowers(shell)) : null), [shell, night, dome, tier]);
  const [c0, c1] = colors;
  const flags = useMemo(() => (shell && !dome && tier !== 'low' ? flagGroup(flagSpots(shell), [c0, c1]) : null), [shell, dome, tier, c0, c1]);
  useEffect(() => () => { freeObject(rain); }, [rain]);
  useEffect(() => () => { freeObject(splash); }, [splash]);
  useEffect(() => () => { freeObject(shafts); }, [shafts]);
  useEffect(() => () => { freeObject(flags); }, [flags]);
  useEffect(() => {
    // 비·안개에는 물방울이 빛을 흩뜨려 빛줄기가 더 잘 보임
    if (shafts) shafts.material.uniforms.uPower.value = raining || weather === '안개' ? 0.34 : 0.16;
  }, [shafts, raining, weather]);
  const dir = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dtRaw) => {
    const dt = Math.min(0.1, dtRaw);
    advanceAir(dt, state);
    // 하늘의 구름이 아주 천천히 흐름 (돔은 하늘 고정)
    if (!dome && (scene.background as THREE.Texture | null)?.isTexture) scene.backgroundRotation.y = (scene.backgroundRotation.y + dt * 0.00025 * (1 + state.wind)) % (Math.PI * 2);
    if (rain) {
      camera.getWorldDirection(dir);
      rain.material.uniforms.uAhead.value.copy(dir);
      if (splash) {
        // 화면 가운데가 닿는 땅 근처에만
        const y = camera.position.y;
        const d = dir.y < -0.02 ? Math.min(70, y / -dir.y) : 40;
        splash.material.uniforms.uCenter.value.set(camera.position.x + dir.x * d, 0, camera.position.z + dir.z * d);
        // 가까이 볼 때는 좁게 모아 듬성듬성해 보이지 않게
        splash.material.uniforms.uArea.value = Math.min(46, Math.max(14, d * 1.3));
        splash.material.uniforms.uScale.value = size.height / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360));
      }
    }
  });
  return (
    <>
      {rain && <primitive object={rain} />}
      {splash && <primitive object={splash} />}
      {shafts && <primitive object={shafts} />}
      {flags && <primitive object={flags} />}
    </>
  );
};
