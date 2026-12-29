/**
 * 3D 중계 — 구장 외부 경관 (지형·건물·도로·나무·차량·체육시설)
 *
 * 배치는 exterior/generate.ts 가 고정 씨앗으로 계산하고, 여기서는 인스턴싱으로 그리기만 한다.
 * 구장·화질별 결과를 캐시해 다시 들어와도 새로 만들지 않는다. 방향별로 나눠 두어 화면 밖은 그리지 않는다.
 */
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { EXTERIOR_LIMITS, generateExterior, GROUND_Y, terrainRadius, toPolar, type Building, type ExteriorData, type ExteriorTier, type Tree } from '../exterior/generate';
import { growTree } from '../exterior/lsystem';
import { air, AIR_PARS, TREE_SWAY } from './air';
import { hashSeed, makeRng } from '../exterior/noise';
import { exteriorPresetFor, type Species } from '../exterior/presets';
import { applySurface } from './shellPbr';

const night = { value: 0 };
const CZ = -40;
const SECTORS = 8;

/** 밤 정도 0~1 (노을은 창문이 조금 켜짐) */
export function setExteriorNight(v: number): void {
  night.value = v;
  // 야간 조명탑은 구장 안만 비추므로, 바깥 경관은 어둡게 (재질은 구장끼리 함께 씀)
  const k = 1 - 0.72 * v;
  cache.forEach((e) => {
    e.glow.visible = v > 0.05;
    e.group.traverse((o) => {
      const m = (o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).material as THREE.MeshStandardMaterial) : null;
      if (!m) return;
      if (!dayColor.has(m)) dayColor.set(m, m.color.clone());
      m.color.copy(dayColor.get(m)!).multiplyScalar(k);
    });
  });
}
const dayColor = new WeakMap<THREE.Material, THREE.Color>();

// ─────────────────────────── 재질 (모든 구장이 함께 씀) ───────────────────────────

const FACADE_VERT = /* glsl */ `#include <common>
attribute vec3 iDim;
attribute vec3 iInfo; // 종류, 씨앗, 벽 색
varying vec3 vWall;
varying vec3 vSide;
varying vec3 vDim;
varying vec3 vInfo;`;
const FACADE_FRAG = /* glsl */ `#include <common>
uniform float uNight;
varying vec3 vWall;
varying vec3 vSide;
varying vec3 vDim;
varying vec3 vInfo;
float bRough = 0.9, bMetal = 0.0;
vec3 bGlow = vec3(0.0);
float bHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void facade(inout vec3 col) {
  float kind = vInfo.x, seed = vInfo.y, tone = vInfo.z;
  // 벽 색: 아파트는 흰색·베이지·연회색, 상가는 벽돌·회색·크림, 사무동은 짙은 유리
  vec3 wall = kind < 0.5 ? mix(vec3(0.60, 0.58, 0.54), vec3(0.72, 0.71, 0.69), tone)
    : kind < 1.5 ? mix(vec3(0.20, 0.23, 0.27), vec3(0.42, 0.44, 0.46), tone)
    : kind < 2.5 ? (tone < 0.33 ? vec3(0.38, 0.24, 0.18) : tone < 0.66 ? vec3(0.50, 0.49, 0.46) : vec3(0.62, 0.55, 0.44))
    : vec3(0.55, 0.55, 0.54);
  vec3 an = abs(vSide);
  float up = vWall.y;
  if (an.y > 0.5 || (kind > 2.5 && kind < 3.5)) {
    col = an.y > 0.5 ? (tone > 0.6 && kind > 1.5 ? vec3(0.16, 0.30, 0.22) : vec3(0.34, 0.35, 0.34)) : wall;
    return;
  }
  bool narrow = an.x > 0.5;
  float across = (narrow ? vWall.z : vWall.x);
  float width = narrow ? vDim.z : vDim.x;
  vec2 cell = kind < 0.5 ? vec2(3.6, 2.9) : kind < 1.5 ? vec2(1.7, 3.7) : kind > 3.5 ? vec2(5.0, 7.0) : vec2(2.8, 3.4);
  cell.x = width / max(1.0, floor(width / cell.x));
  vec2 g = vec2(across + width * 0.5, up) / cell;
  vec2 id = floor(g), f = fract(g);
  // 멀어서 창 하나가 점보다 작아지면 평균 색으로 (번쩍임 방지)
  vec2 px = fwidth(g);
  float far = smoothstep(0.35, 0.9, max(px.x, px.y));
  vec2 open = kind < 0.5 ? vec2(0.80, 0.62) : kind < 1.5 ? vec2(0.90, 0.72) : vec2(0.66, 0.50);
  vec2 e = max(px, 0.02);
  vec2 lo = (1.0 - open) * 0.5;
  vec2 w2 = smoothstep(lo - e, lo + e, f) * (1.0 - smoothstep(1.0 - lo - e, 1.0 - lo + e, f));
  float win = mix(w2.x * w2.y, open.x * open.y, far);
  // 아파트 좁은 옆면은 거의 막힌 벽
  if (kind < 0.5 && narrow) win *= abs(across) < 1.8 ? 0.8 : 0.0;
  // 맨 위 난간 · 1층
  win *= step(up, vDim.y - 1.2);
  float shop = kind > 1.5 && kind < 2.5 && up < 3.6 ? 1.0 : 0.0;
  float r = bHash(id + floor(seed * 7.0) + (narrow ? 41.0 : 0.0) + (vSide.x + vSide.z) * 9.0);
  vec3 glass = mix(vec3(0.05, 0.075, 0.10), vec3(0.16, 0.20, 0.24), mix(r, 0.5, far));
  // 층 사이 띠 (아파트 발코니 · 상가 간판 띠)
  float band = kind < 0.5 ? 0.08 * (1.0 - smoothstep(0.08, 0.14, f.y)) * (1.0 - far) : 0.0;
  // 아파트 옆면 색 띠 (단지마다 다름)
  if (kind < 0.5 && narrow && up > vDim.y * 0.72) wall = mix(wall, fract(seed) < 0.5 ? vec3(0.22, 0.30, 0.42) : vec3(0.45, 0.30, 0.22), 0.55);
  col = mix(wall * (1.0 - band), glass, win);
  bRough = mix(0.88, 0.16, win);
  bMetal = mix(0.0, 0.15, win);
  // 밤: 집집마다 다른 창문 불빛
  float rate = kind < 0.5 ? 0.34 : kind < 1.5 ? 0.24 : 0.18;
  float lit = mix(step(1.0 - rate, r), rate, far);
  vec3 lamp = fract(r * 17.0) < 0.7 ? vec3(1.0, 0.74, 0.44) : vec3(0.80, 0.90, 1.0);
  bGlow = lamp * win * lit * (0.10 + 0.22 * fract(r * 53.0)) * uNight;
  if (shop > 0.5) {
    vec3 sign = 0.5 + 0.5 * cos(6.283 * (vec3(0.0, 0.33, 0.67) + floor(across / 6.0) * 0.37 + seed));
    float board = step(2.5, up);
    col = mix(col, mix(vec3(0.5), sign, 0.55) * 0.5, board * 0.8);
    bGlow += sign * board * 0.3 * uNight;
  }
}`;

let facadeMat: THREE.MeshStandardMaterial | null = null;
function facadeMaterial(): THREE.MeshStandardMaterial {
  if (facadeMat) return facadeMat;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = night;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', FACADE_VERT).replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
  vWall = position * iDim; vSide = normal; vDim = iDim; vInfo = iInfo;`
    );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', FACADE_FRAG)
      .replace(
        '#include <map_fragment>',
        `facade(diffuseColor.rgb);
  diffuseColor.rgb *= diffuse;
  // 건물 밑동과 건물 사이의 접촉 음영
  diffuseColor.rgb *= mix(0.5, 1.0, smoothstep(0.0, 14.0, vWall.y + (vInfo.x > 2.5 && vInfo.x < 3.5 ? 20.0 : 0.0)));`
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = bRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = bMetal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += bGlow;');
  };
  m.customProgramCacheKey = () => 'kpb-facade';
  return (facadeMat = m);
}

let terrainMat: THREE.MeshStandardMaterial | null = null;
/** 지형: 평지는 콘크리트·흙 결, 산은 짙은 숲 빛의 매끈한 능선 */
function terrainMaterial(): THREE.MeshStandardMaterial {
  if (terrainMat) return terrainMat;
  const m = applySurface(new THREE.MeshStandardMaterial({ vertexColors: true }), 'brick');
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    base.call(m, sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aForest;\nattribute float aFold;\nvarying float vForest;\nvarying float vFold;\nvarying float vPlaza;\nvarying vec3 vLand;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vForest = aForest; vFold = aFold; vPlaza = color.g; vLand = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying float vForest;
varying float vFold; // + 능선, - 골짜기
varying float vPlaza;
varying vec3 vLand;
vec2 cHash(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float cNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cHash(i).x, cHash(i + vec2(1.0, 0.0)).x, f.x), mix(cHash(i + vec2(0.0, 1.0)).x, cHash(i + vec2(1.0, 1.0)).x, f.x), f.y);
}
// 평지: 구장 둘레는 보도블록 광장 → 잔디 띠 → 옅은 풀이 섞인 땅 (vPlaza = 광장 안쪽 반지름)
void plaza(inout vec3 col) {
  float r = length(vLand.xz + vec2(0.0, 40.0)), R = vPlaza * 500.0;
  vec3 stone = vec3(0.36, 0.345, 0.32);
  vec2 q = vLand.xz / 1.2, e = fwidth(q);
  float show = 1.0 - smoothstep(0.12, 0.5, max(e.x, e.y));
  vec2 g = abs(fract(q) - 0.5);
  stone *= 1.0 - 0.28 * show * step(0.46, max(g.x, g.y));
  stone *= 0.94 + 0.1 * mix(0.5, cHash(floor(q)).x, show);
  // 방사형 · 동심원 띠
  float ang = atan(vLand.x, -vLand.z - 40.0);
  float band = min(abs(fract((r - R) / 18.0) - 0.5) * 18.0, abs(fract(ang * 5.73) - 0.5) * r / 5.73);
  stone = mix(stone, vec3(0.24, 0.225, 0.21), 1.0 - smoothstep(0.5, 0.9 + e.x, band));
  float w = cNoise(vLand.xz / 38.0) * 0.6 + cNoise(vLand.xz / 11.0) * 0.4;
  vec3 lawn = vec3(0.115, 0.165, 0.062) * (0.82 + 0.36 * w);
  // 45도마다 출입 동선이 잔디 띠를 가로지름
  float gate = abs(fract(ang / 0.7853982 + 0.5) - 0.5) * 0.7853982 * r;
  float bed = smoothstep(R + 8.6, R + 9.0 + e.x, r) * (1.0 - smoothstep(R + 27.0, R + 27.4 + e.x, r)) * smoothstep(9.6, 10.0 + e.x, gate);
  vec3 town = mix(vec3(0.225, 0.225, 0.19), lawn, 0.45 + 0.4 * w);
  col = mix(mix(stone, lawn, bed), town, smoothstep(R + 34.0, R + 35.0 + e.x, r));
}
void canopy(inout vec3 col) {
  if (vForest < 0.99) plaza(col);
  if (vForest < 0.01) return;
  // 짙은 초록의 매끈한 산: 낱개 나무·바위 없이, 멀리서 본 숲의 고운 결과 넓은 색 흐름만
  vec2 p = vLand.xz;
  float px = max(length(dFdx(p)), length(dFdy(p)));
  float wide = cNoise(p / 210.0 + 7.0) * 0.6 + cNoise(p / 74.0 + 19.0) * 0.4;
  float n1 = 1.0 - smoothstep(4.0, 12.0, px), n2 = 1.0 - smoothstep(1.2, 4.0, px);
  float grain = mix(0.5, cNoise(p / 7.0 + 3.0), n1) * 0.55 + mix(0.5, cNoise(p / 2.6), n2) * 0.45;
  vec3 leaf = mix(vec3(0.026, 0.052, 0.022), vec3(0.060, 0.092, 0.032), wide);
  leaf *= 0.80 + 0.40 * grain;
  // 골짜기는 조금 어둡고 능선은 조금 밝게
  leaf *= clamp(1.0 + vFold * 0.30, 0.7, 1.22);
  // 산기슭은 밝은 풀밭·밭으로 자연스럽게 이어짐
  leaf = mix(vec3(0.085, 0.125, 0.042) * (0.85 + 0.3 * grain), leaf, smoothstep(2.0, 16.0, vLand.y));
  col = mix(col, leaf, smoothstep(0.0, 1.0, vForest));
}`
      )
      .replace('#include <color_fragment>', '#include <color_fragment>\n  canopy(diffuseColor.rgb);\n  diffuseColor.rgb *= diffuse;')
      .replace('#include <lights_physical_fragment>', '// 숲은 벽돌 결 대신 매끈한 지형 면으로\n  normal = normalize(mix(normal, normalize(vNormal), vForest));\n#include <lights_physical_fragment>')
      // 멀리 있는 산일수록 공기 색이 섞여 푸르고 흐려짐
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, vForest * 0.24 * smoothstep(520.0, 1250.0, vFogDepth));
#endif
#include <fog_fragment>`);
  };
  m.customProgramCacheKey = () => 'kpb-land';
  return (terrainMat = m);
}

const LANE = /* glsl */ `
  {
    float side = abs(vUv.x - 0.5) * uWide;
    float lane = uWide * 0.25;
    float aa = fwidth(vUv.x) * uWide + 0.02;
    float line = 1.0 - smoothstep(0.08, 0.08 + aa, abs(side - 0.18));
    vec3 paint = vec3(0.62, 0.45, 0.08);
    float dash = step(fract(vUv.y / 8.0), 0.45) * (1.0 - smoothstep(0.07, 0.07 + aa, abs(side - lane)));
    float edge = 1.0 - smoothstep(0.08, 0.08 + aa, abs(side - uWide * 0.5 + 0.5));
    diffuseColor.rgb = mix(diffuseColor.rgb, paint, line * 0.8);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62), max(dash, edge) * 0.8);
  }`;
const roadMats = new Map<string, THREE.MeshStandardMaterial>();
function roadMaterial(kind: string, wide: number): THREE.MeshStandardMaterial {
  const key = `${kind}${wide}`;
  let m = roadMats.get(key);
  if (m) return m;
  m = applySurface(new THREE.MeshStandardMaterial({ color: kind === 'rail' ? '#5c544b' : kind === 'path' ? '#a29580' : kind === 'river' ? '#4a6468' : '#55575a', side: THREE.DoubleSide }), kind === 'river' ? 'glass' : kind === 'path' || kind === 'rail' ? 'concrete' : 'asphalt');
  if (kind === 'road' || kind === 'highway') {
    const base = m.onBeforeCompile;
    m.defines = { ...m.defines, USE_UV: '' };
    m.onBeforeCompile = (sh, r) => {
      base.call(m, sh, r);
      sh.uniforms.uWide = { value: wide };
      sh.fragmentShader = `uniform float uWide;\n${sh.fragmentShader}`.replace('#include <alphamap_fragment>', `${LANE}\n#include <alphamap_fragment>`);
    };
    m.customProgramCacheKey = () => 'kpb-road';
  }
  roadMats.set(key, m);
  return m;
}

/** 발광 재질: 낮에는 꺼지고 밤에만 빛남 */
const glowUniform = (m: THREE.MeshStandardMaterial, expr: string, key: string) => {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = night;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += ${expr};`);
  };
  m.customProgramCacheKey = () => key;
  return m;
};

// ─────────────────────────── 나무 ───────────────────────────

const KEEP_NORMAL = '#include <normal_fragment_begin>\n  normal = normalize(vNormal);';
const LEAF_COLOR: Record<Species, [string, string]> = { pine: ['#2b4526', '#46633a'], zelkova: ['#3a5726', '#5f7c3c'], ginkgo: ['#50692d', '#768a40'] };

/** 잎 뭉치 그림 (가까운 나무의 잎 판) */
function leafTexture(species: Species): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const rnd = makeRng(hashSeed(`leaf-${species}`));
  for (let i = 0; i < 260; i++) {
    const a = rnd() * 6.283;
    const r = Math.sqrt(rnd()) * 54;
    const v = 150 + rnd() * 105;
    g.strokeStyle = g.fillStyle = `rgb(${v},${v},${v})`;
    g.save();
    g.translate(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
    g.rotate(rnd() * 6.283);
    if (species === 'pine') g.fillRect(-9, -0.9, 18, 1.8);
    else {
      g.beginPath();
      g.ellipse(0, 0, 6.5, 3.6, 0, 0, 6.283);
      g.fill();
    }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 먼 나무 그림판: 같은 L-System 골격을 옆에서 그린 그림 (수종 3칸) */
function billboardTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S * 3;
  c.height = S;
  const g = c.getContext('2d')!;
  (['pine', 'zelkova', 'ginkgo'] as Species[]).forEach((sp, k) => {
    const t = growTree(sp);
    const rnd = makeRng(hashSeed(`board-${sp}`));
    const px = (x: number) => S * k + S / 2 + x * S * 0.86;
    const py = (y: number) => S - 3 - y * S * 0.86;
    g.save();
    g.beginPath();
    g.rect(S * k + 2, 0, S - 4, S);
    g.clip();
    g.strokeStyle = '#4a3c2e';
    for (const b of t.branches) {
      g.lineWidth = Math.max(1.2, b.ra * S * 1.6);
      g.beginPath();
      g.moveTo(px(b.a[0]), py(b.a[1]));
      g.lineTo(px(b.b[0]), py(b.b[1]));
      g.stroke();
    }
    const [lo, hi] = LEAF_COLOR[sp].map((h) => new THREE.Color(h));
    const col = new THREE.Color();
    // 뒤쪽 잎은 어둡게, 앞·위쪽 잎은 밝게 → 덩어리감
    for (const l of [...t.leaves].sort((a, b) => a.p[2] - b.p[2]))
      for (let i = 0; i < 26; i++) {
        const a = rnd() * 6.283;
        const r = Math.sqrt(rnd()) * l.size * 0.62;
        const x = l.p[0] + Math.cos(a) * r;
        const y = l.p[1] + Math.sin(a) * r * 0.8;
        col.copy(lo).lerp(hi, Math.min(1, Math.max(0, 0.35 + l.p[2] * 0.9 + (y - 0.6) * 0.5 + (rnd() - 0.5) * 0.7)));
        g.fillStyle = `#${col.getHexString()}`;
        const q = S * (sp === 'pine' ? 0.011 : 0.014) * (0.7 + rnd() * 0.7);
        g.beginPath();
        g.ellipse(px(x), py(y), q * 1.5, q, rnd() * 3.14, 0, 6.283);
        g.fill();
      }
    g.restore();
  });
  // 투명한 곳의 색도 잎 색으로 채워 축소 시 검은 테두리가 생기지 않게
  const im = g.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < im.data.length; i += 4)
    if (im.data[i + 3] < 8) {
      im.data[i] = 46;
      im.data[i + 1] = 62;
      im.data[i + 2] = 34;
      im.data[i + 3] = 1;
    }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 2;
  return t;
}

interface TreeAssets {
  near: Record<Species, { wood: THREE.BufferGeometry; leaf: THREE.BufferGeometry; leafMat: THREE.MeshStandardMaterial }>;
  woodMat: THREE.MeshStandardMaterial;
  board: THREE.BufferGeometry;
  boardMat: THREE.MeshStandardMaterial;
}
let treeAssets: TreeAssets | null = null;

function nearGeometry(species: Species): { wood: THREE.BufferGeometry; leaf: THREE.BufferGeometry } {
  const t = growTree(species);
  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion();
  // 굵은 가지부터, 가는 가지는 잎에 가려지므로 생략
  const thick = [...t.branches].sort((a, b) => b.ra - a.ra).slice(0, 44);
  const wood = thick.map((b) => {
    const a = new THREE.Vector3(...b.a);
    const d = new THREE.Vector3(...b.b).sub(a);
    const g = new THREE.CylinderGeometry(b.rb, b.ra, d.length(), b.ra > 0.02 ? 5 : 3, 1, true);
    g.translate(0, d.length() / 2, 0);
    g.applyQuaternion(q.setFromUnitVectors(up, d.normalize()));
    return g.translate(a.x, a.y, a.z);
  });
  const step = Math.max(1, Math.floor(t.leaves.length / 70));
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const rnd = makeRng(hashSeed(`card-${species}`));
  const c = new THREE.Vector3(0, 0.6, 0);
  t.leaves.forEach((l, i) => {
    if (i % step) return;
    const p = new THREE.Vector3(...l.p);
    // 법선은 나무 가운데에서 바깥으로 → 잎 판이 아니라 둥근 덩어리처럼 음영이 생김
    const n = p.clone().sub(c).setY(p.y - c.y + 0.15).normalize();
    for (let k = 0; k < 2; k++) {
      q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 1.4, rnd() * 3.14 + k * 1.57, (rnd() - 0.5) * 1.2));
      const s = l.size * Math.sqrt(step) * 0.62;
      const base = pos.length / 3;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const v = new THREE.Vector3(x * s, y * s, 0).applyQuaternion(q).add(p);
        pos.push(v.x, v.y, v.z);
        nor.push(n.x, n.y, n.z);
        uv.push((x + 1) / 2, (y + 1) / 2);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  });
  const leaf = new THREE.BufferGeometry();
  leaf.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  leaf.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  leaf.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  leaf.setIndex(idx);
  return { wood: mergeGeometries(wood)!, leaf };
}

function getTreeAssets(): TreeAssets {
  if (treeAssets) return treeAssets;
  const near = {} as TreeAssets['near'];
  for (const sp of ['pine', 'zelkova', 'ginkgo'] as Species[]) {
    near[sp] = {
      ...nearGeometry(sp),
      leafMat: new THREE.MeshStandardMaterial({ map: leafTexture(sp), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.95 }),
    };
  }
  // 그림판: 십자로 세운 두 장, 법선은 위쪽으로 기울여 하늘빛을 받게
  const board = new THREE.BufferGeometry();
  const P: number[] = [];
  const N: number[] = [];
  const U: number[] = [];
  const I: number[] = [];
  for (let k = 0; k < 2; k++) {
    const b = P.length / 3;
    for (const [x, y] of [[-0.58, 0], [0.58, 0], [0.58, 1.16], [-0.58, 1.16]]) {
      P.push(k ? 0 : x, y, k ? x : 0);
      N.push(k ? 0 : x, 0.9, k ? x : 0);
      U.push((x / 1.16 + 0.5) / 3, y / 1.16);
    }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  board.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  board.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  board.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  board.setIndex(I);
  const boardMat = new THREE.MeshStandardMaterial({ map: billboardTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 });
  for (const sp of ['pine', 'zelkova', 'ginkgo'] as Species[]) {
    near[sp].leafMat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uTime: air.uTime, uWind: air.uWind });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${AIR_PARS}`).replace('#include <begin_vertex>', TREE_SWAY);
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', KEEP_NORMAL);
    };
    near[sp].leafMat.customProgramCacheKey = () => 'kpb-leaf';
  }
  boardMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTime: air.uTime, uWind: air.uWind });
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', KEEP_NORMAL);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float iKind;\n${AIR_PARS}`)
      .replace('#include <begin_vertex>', TREE_SWAY)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv.x += iKind / 3.0;');
  };
  boardMat.customProgramCacheKey = () => 'kpb-treeboard';
  treeAssets = { near, woodMat: applySurface(new THREE.MeshStandardMaterial({ color: '#5b4a3a' }), 'brick'), board, boardMat };
  return treeAssets;
}

// ─────────────────────────── 메시 만들기 ───────────────────────────

const M = new THREE.Matrix4();
const Q = new THREE.Quaternion();
const V = new THREE.Vector3();
const S3 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

const sectorOf = (o: { x: number; z: number }) => Math.floor(((toPolar(o.x, o.z)[0] + 360) % 360) / (360 / SECTORS)) % SECTORS;
/** 방향별 묶음 → 화면 밖 묶음은 통째로 그리지 않음 (Frustum Culling) */
function bySector<T extends { x: number; z: number }>(list: T[]): T[][] {
  const out: T[][] = Array.from({ length: SECTORS }, () => []);
  for (const o of list) out[sectorOf(o)].push(o);
  return out.filter((l) => l.length);
}

function instanced<T extends { x: number; y: number; z: number; yaw: number }>(geo: THREE.BufferGeometry, mat: THREE.Material, list: T[], scale: (o: T) => [number, number, number], name: string): THREE.InstancedMesh {
  const inst = new THREE.InstancedMesh(geo, mat, list.length);
  list.forEach((o, i) => {
    M.compose(V.set(o.x, o.y, o.z), Q.setFromAxisAngle(UP, o.yaw), S3.set(...scale(o)));
    inst.setMatrixAt(i, M);
  });
  inst.computeBoundingSphere();
  inst.name = name;
  inst.matrixAutoUpdate = false;
  return inst;
}

const unitBox = (() => {
  const g = new THREE.BoxGeometry(1, 1, 1);
  g.translate(0, 0.5, 0);
  return g;
})();

function buildingMeshes(list: Building[]): THREE.InstancedMesh[] {
  return bySector(list).map((part) => {
    const g = unitBox.clone();
    g.setAttribute('iDim', new THREE.InstancedBufferAttribute(Float32Array.from(part.flatMap((b) => [b.w, b.h, b.d])), 3));
    g.setAttribute('iInfo', new THREE.InstancedBufferAttribute(Float32Array.from(part.flatMap((b) => [b.kind, b.seed, b.tone])), 3));
    return instanced(g, facadeMaterial(), part, (b) => [b.w, b.h, b.d], 'Ext_Buildings');
  });
}

function treeMeshes(list: Tree[]): THREE.Object3D[] {
  const A = getTreeAssets();
  const col = new THREE.Color();
  const out: THREE.Object3D[] = [];
  const kinds: Species[] = ['pine', 'zelkova', 'ginkgo'];
  for (const part of bySector(list.filter((t) => !t.near))) {
    const g = A.board.clone();
    g.setAttribute('iKind', new THREE.InstancedBufferAttribute(Float32Array.from(part.map((t) => kinds.indexOf(t.species))), 1));
    const m = instanced(g, A.boardMat, part, (t) => [t.h * (0.85 + t.tone * 0.3), t.h, t.h * (0.85 + t.tone * 0.3)], 'Ext_TreeBoards');
    part.forEach((t, i) => m.setColorAt(i, col.setScalar(0.8 + t.tone * 0.4)));
    out.push(m);
  }
  for (const sp of kinds) {
    const part = list.filter((t) => t.near && t.species === sp);
    if (!part.length) continue;
    const a = A.near[sp];
    out.push(instanced(a.wood, A.woodMat, part, (t) => [t.h, t.h, t.h], 'Ext_TreeWood'));
    const leaf = instanced(a.leaf, a.leafMat, part, (t) => [t.h, t.h, t.h], 'Ext_TreeLeaves');
    const [lo, hi] = LEAF_COLOR[sp].map((h) => new THREE.Color(h).multiplyScalar(1.4));
    part.forEach((t, i) => leaf.setColorAt(i, col.copy(lo).lerp(hi, t.tone)));
    out.push(leaf);
  }
  return out;
}

function terrainMesh(d: ExteriorData, rings: number, sectors: number): THREE.Mesh {
  const pos: number[] = [];
  const col: number[] = [];
  const wood: number[] = [];
  const fold: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const u = i / rings;
    const r = terrainRadius(u);
    for (let j = 0; j <= sectors; j++) {
      const a = (j / sectors) * Math.PI * 2;
      const x = Math.sin(a) * r;
      const z = CZ - Math.cos(a) * r;
      const h = d.hillAt(x, z);
      pos.push(x, d.height(x, z), z);
      wood.push(Math.min(1, Math.max(0, (h - 3) / 14)));
      // 둘레 평균보다 높으면 능선, 낮으면 골짜기
      const D = 34;
      fold.push(h > 2 ? Math.max(-1, Math.min(1, (h - (d.hillAt(x + D, z) + d.hillAt(x - D, z) + d.hillAt(x, z + D) + d.hillAt(x, z - D)) / 4) / 5)) : 0);
      col.push(0, d.plaza / 500, 0);
      if (i && j) {
        const p = i * (sectors + 1) + j;
        const q = p - sectors - 1;
        idx.push(q - 1, q, p, q - 1, p, p - 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aForest', new THREE.Float32BufferAttribute(wood, 1));
  g.setAttribute('aFold', new THREE.Float32BufferAttribute(fold, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, terrainMaterial());
  m.name = 'Ext_Terrain';
  return m;
}

/** 시가지 바닥: 이면도로와 단지·상가 땅을 한 번에 그림 */
function townMeshes(d: ExteriorData): THREE.Mesh[] {
  const quad = (list: { x: number; z: number; yaw: number; w: number; d: number; tint: THREE.Color }[], lift: number, mat: THREE.Material, name: string): THREE.Mesh => {
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const N = 5;
    for (const q of list) {
      const c = Math.cos(q.yaw);
      const s = Math.sin(q.yaw);
      const base = pos.length / 3;
      for (let i = 0; i <= N; i++)
        for (let j = 0; j <= 1; j++) {
          const u = (i / N - 0.5) * q.w;
          const v = (j - 0.5) * q.d;
          const x = q.x + u * c + v * s;
          const z = q.z - u * s + v * c;
          pos.push(x, d.height(x, z) + lift, z);
          col.push(q.tint.r, q.tint.g, q.tint.b);
          if (i && j) {
            const p = base + i * 2 + 1;
            idx.push(p - 3, p - 2, p - 1, p - 2, p, p - 1);
          }
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.name = name;
    return m;
  };
  const tint = { apt: new THREE.Color('#5f7046'), downtown: new THREE.Color('#9a978f'), mixed: new THREE.Color('#8f8b81'), low: new THREE.Color('#8b8677') };
  const road = new THREE.Color('#6b6c6c');
  return [
    quad(d.pads.map((p) => ({ ...p, tint: tint[p.kind] })), 0.07, groundMat(), 'Ext_Pads'),
    quad(d.streets.map((t) => ({ x: (t.x0 + t.x1) / 2, z: (t.z0 + t.z1) / 2, yaw: -Math.atan2(t.z1 - t.z0, t.x1 - t.x0), w: Math.hypot(t.x1 - t.x0, t.z1 - t.z0) + t.w, d: t.w, tint: road })), 0.11, groundMat(), 'Ext_Streets'),
  ];
}

function ribbon(pts: [number, number, number][], half: number, offset = 0, drop = 0): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let run = 0;
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    const nx = -(b[2] - a[2]) / l;
    const nz = (b[0] - a[0]) / l;
    if (i) run += Math.hypot(p[0] - pts[i - 1][0], p[2] - pts[i - 1][2]);
    for (const s of [-1, 1]) {
      pos.push(p[0] + nx * (offset + s * half), p[1] - drop, p[2] + nz * (offset + s * half));
      uv.push(s < 0 ? 0 : 1, run);
    }
    if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** 길을 따라 세운 낮은 벽 (고가도로 난간) */
function rail(pts: [number, number, number][], offset: number, h: number, down: number): THREE.BufferGeometry {
  const g = ribbon(pts, 0, offset);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + (i % 2 ? h : -down));
  g.computeVertexNormals();
  return g;
}

let concrete: THREE.MeshStandardMaterial | null = null;
let steel: THREE.MeshStandardMaterial | null = null;
let roofMat: THREE.MeshStandardMaterial | null = null;
let turf: THREE.MeshStandardMaterial | null = null;
const concreteMat = () => (concrete ??= applySurface(new THREE.MeshStandardMaterial({ color: '#a9a9a3', side: THREE.DoubleSide }), 'concrete'));
let groundM: THREE.MeshStandardMaterial | null = null;
const groundMat = () => (groundM ??= applySurface(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 'concrete'));
const steelMat = () => (steel ??= applySurface(new THREE.MeshStandardMaterial({ color: '#8b9198' }), 'metal'));

function landmarkMeshes(d: ExteriorData, out: THREE.Group): void {
  for (const l of d.landmarks) {
    const [w, dp, h] = l.mark.size;
    const g = new THREE.Group();
    g.position.set(l.x, l.y, l.z);
    g.rotation.y = l.yaw;
    if (l.mark.kind === 'bowl') {
      // 종합운동장: 타원 관중석 그릇 + 바깥 기둥 + 지붕 띠
      const prof = [
        [0.62, 0],
        [0.64, 0.12],
        [0.94, 0.94],
        [1, 1],
        [1, 0.86],
        [0.95, 0],
      ].map(([r, y]) => new THREE.Vector2(r, y));
      const bowl = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), concreteMat());
      bowl.scale.set(w / 2, h, dp / 2);
      const field = new THREE.Mesh(new THREE.CircleGeometry(0.62, 40).rotateX(-Math.PI / 2), (turf ??= applySurface(new THREE.MeshStandardMaterial({ color: '#4f6638' }), 'brick')));
      field.scale.set(w / 2, 1, dp / 2);
      field.position.y = 0.6;
      const canopy = new THREE.Mesh(new THREE.TorusGeometry(0.97, 0.06, 4, 56).rotateX(Math.PI / 2).scale(1, 0.35, 1), steelMat());
      canopy.scale.set(w / 2, w / 2, dp / 2);
      canopy.position.y = h * 1.06;
      g.add(bowl, field, canopy);
    } else if (l.mark.kind === 'hall') {
      // 체육관: 둥근 지붕
      const roof = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 8, 0, Math.PI * 2, 0, Math.PI / 2), (roofMat ??= applySurface(new THREE.MeshStandardMaterial({ color: '#b9c0c4' }), 'metal')));
      roof.scale.set(w / 2, h * 0.5, dp / 2);
      roof.position.y = h * 0.5;
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0), concreteMat());
      wall.scale.set(w / 2, h * 0.5, dp / 2);
      g.add(wall, roof);
    } else if (l.mark.kind === 'spire') {
      // 초고층 건물: 위로 갈수록 좁아지는 층
      const steps: Building[] = [0, 1, 2, 3, 4].map((i) => {
        const k = 1 - i * 0.15 - i * i * 0.012;
        return { x: 0, y: (h / 5) * i, z: 0, yaw: 0, w: w * k, h: h / 5 + 0.2, d: dp * k, kind: 1, seed: 3.3 + i, tone: 0.9 };
      });
      g.add(...buildingMeshes(steps));
    } else {
      const lawn = new THREE.Mesh(new THREE.CircleGeometry(1, 30).rotateX(-Math.PI / 2), (turf ??= applySurface(new THREE.MeshStandardMaterial({ color: '#4f6638' }), 'brick')));
      lawn.scale.set(w / 2, 1, dp / 2);
      lawn.position.y = 0.1;
      g.add(lawn);
    }
    g.traverse((o) => (o.name = 'Ext_Landmark'));
    out.add(g);
  }
}

function glowSprite(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.18, 'rgba(255,255,255,.42)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

interface Entry {
  group: THREE.Group;
  glow: THREE.Points;
}
const cache = new Map<string, Entry>();
const KEEP = 4;

function buildExterior(id: string, tier: ExteriorTier, shellKey: string | null, stadiumName: string): Entry {
  const { preset } = exteriorPresetFor(shellKey, stadiumName);
  const d = generateExterior(id, preset, tier);
  const group = new THREE.Group();
  group.name = 'Exterior';
  group.add(terrainMesh(d, EXTERIOR_LIMITS[tier].rings, EXTERIOR_LIMITS[tier].sectors));
  group.add(...townMeshes(d));
  group.add(...buildingMeshes(d.buildings));
  group.add(...treeMeshes(d.trees));
  for (const r of d.roads) {
    const m = new THREE.Mesh(ribbon(r.pts, r.width / 2), roadMaterial(r.kind, r.width));
    group.add(m);
    if (r.kind === 'highway') {
      const side = [-1, 1].map((s) => rail(r.pts, (s * r.width) / 2, 1, 1.4));
      group.add(new THREE.Mesh(mergeGeometries([...side, ribbon(r.pts, r.width / 2, 0, 1.3)])!, concreteMat()));
    } else if (r.kind === 'rail') {
      group.add(new THREE.Mesh(mergeGeometries([-4.2, -2.8, 2.8, 4.2].map((o) => ribbon(r.pts, 0.12, o, -0.18)))!, steelMat()));
    } else if (r.kind === 'road') {
      group.add(new THREE.Mesh(mergeGeometries([-1, 1].map((s) => ribbon(r.pts, 1.6, s * (r.width / 2 + 1.6), -0.12)))!, concreteMat()));
    }
  }
  if (d.piers.length) group.add(instanced(new THREE.CylinderGeometry(1, 1.15, 1, 10).translate(0, 0.5, 0), concreteMat(), d.piers.map((p) => ({ ...p, yaw: 0 })), (p) => [1, p.h, 1], 'Ext_Piers'));
  if (d.lamps.length) {
    const pole = mergeGeometries([new THREE.CylinderGeometry(0.07, 0.12, 8, 5).translate(0, 4, 0), new THREE.BoxGeometry(0.1, 0.1, 2.4).translate(0, 8, 1.1)])!;
    group.add(instanced(pole, steelMat(), d.lamps, () => [1, 1, 1], 'Ext_LampPoles'));
    group.add(instanced(new THREE.BoxGeometry(0.4, 0.14, 1).translate(0, 7.95, 2), lampHead(), d.lamps, () => [1, 1, 1], 'Ext_LampHeads'));
  }
  if (d.cars.length) {
    const cars = instanced(carGeometry(), carMaterial(), d.cars, (c) => (c.big ? [1.35, 2, 2.3] : [1, 1, 1]), 'Ext_Cars');
    const paint = ['#d9dadb', '#1d1f22', '#8c9196', '#f1f1ee', '#3a4a63', '#7c2a28', '#55595c'];
    const c = new THREE.Color();
    d.cars.forEach((o, i) => cars.setColorAt(i, c.set(o.big ? '#3f7a4c' : paint[Math.floor(o.tone * paint.length) % paint.length])));
    group.add(cars);
  }
  // 불빛 번짐: 가로등과 고층 건물 항공등을 점 하나로 한 번에 그림
  const pts: number[] = [];
  const cols: number[] = [];
  for (const l of d.lamps) {
    pts.push(l.x + Math.sin(l.yaw) * 2, l.y + 7.9, l.z + Math.cos(l.yaw) * 2);
    cols.push(1, 0.78, 0.5);
  }
  for (const b of d.buildings)
    if (b.kind === 1 && b.h > 70) {
      pts.push(b.x, b.y + b.h + 2, b.z);
      cols.push(1, 0.12, 0.08);
    }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  pg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const glow = new THREE.Points(pg, glowPoints());
  glow.name = 'Ext_Glow';
  glow.visible = night.value > 0.05;
  group.add(glow);
  landmarkMeshes(d, group);
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    o.matrixAutoUpdate = false;
  });
  return { group, glow };
}

let pointMat: THREE.PointsMaterial | null = null;
const glowPoints = () =>
  (pointMat ??= new THREE.PointsMaterial({ size: 9, map: glowSprite(), vertexColors: true, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
let headMat: THREE.MeshStandardMaterial | null = null;
const lampHead = () => (headMat ??= glowUniform(new THREE.MeshStandardMaterial({ color: '#c9ccd0', roughness: 0.5 }), 'vec3(1.0, 0.8, 0.52) * 2.2 * uNight', 'kpb-lamp'));

let carGeo: THREE.BufferGeometry | null = null;
function carGeometry(): THREE.BufferGeometry {
  if (carGeo) return carGeo;
  const part = (w: number, h: number, l: number, y: number, z: number, tint: [number, number, number]) => {
    const g = new THREE.BoxGeometry(w, h, l).translate(0, y, z);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => tint).flat(), 3));
    return g;
  };
  // 차체 · 유리 · 바퀴 그림자
  carGeo = mergeGeometries([part(1.85, 0.62, 4.5, 0.62, 0, [1, 1, 1]), part(1.6, 0.52, 2.4, 1.18, -0.2, [0.12, 0.14, 0.17]), part(1.9, 0.3, 3.6, 0.2, 0, [0.04, 0.04, 0.04])])!;
  return carGeo;
}
let carMat: THREE.MeshStandardMaterial | null = null;
function carMaterial(): THREE.MeshStandardMaterial {
  if (carMat) return carMat;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.35 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = night;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCar;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCar = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;\nvarying vec3 vCar;').replace(
      '#include <emissivemap_fragment>',
      `if (abs(vCar.x) > 0.5 && vCar.y > 0.45 && vCar.y < 0.8) totalEmissiveRadiance += vCar.z > 2.24 ? vec3(1.0, 0.95, 0.82) * 2.0 * uNight : vCar.z < -2.24 ? vec3(1.0, 0.05, 0.03) * 1.2 * uNight : vec3(0.0);`
    );
  };
  m.customProgramCacheKey = () => 'kpb-car';
  return (carMat = m);
}

/** 구장·화질별 캐시 (최근 것만 남기고 오래된 구장은 정리) */
function getExterior(shellKey: string | null, stadiumName: string, tier: ExteriorTier): Entry {
  const { id } = exteriorPresetFor(shellKey, stadiumName);
  const key = `${id}|${tier}`;
  let e = cache.get(key);
  if (e) cache.delete(key);
  else e = buildExterior(id, tier, shellKey, stadiumName);
  cache.set(key, e);
  if (cache.size > KEEP) {
    const [old, v] = cache.entries().next().value!;
    cache.delete(old);
    v.group.traverse((o) => {
      const m = o as THREE.Mesh;
      // 나무 모델처럼 여러 구장이 함께 쓰는 형상은 남김
      if (m.isMesh && m.geometry && !/TreeWood|TreeLeaves|Cars/.test(m.name)) m.geometry.dispose();
      if ((m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).dispose();
    });
    v.glow.geometry.dispose();
  }
  return e;
}

export const Exterior: React.FC<{ shellKey: string | null; stadiumName: string; tier: ExteriorTier; night: number }> = ({ shellKey, stadiumName, tier, night: n }) => {
  const entry = useMemo(() => getExterior(shellKey, stadiumName, tier), [shellKey, stadiumName, tier]);
  useEffect(() => setExteriorNight(n), [n, entry]);
  return <primitive object={entry.group} dispose={null} />;
};

export { GROUND_Y };
