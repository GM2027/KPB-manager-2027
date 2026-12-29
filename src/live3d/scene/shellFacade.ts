/**
 * 3D 중계 — 구장 외벽·지붕 마감 (표시 전용)
 *
 * 원본 모델의 외벽 사진(미국식 벽돌 등) 대신, 구장별 마감을 셰이더로 그린다. 형상·안쪽 재질은 그대로이고
 * 바깥에서 본 벽(그라운드 가운데 반대쪽)과 위쪽 지붕 면에만 적용된다.
 * 잠실·고척·대구·광주·인천·수원은 공개된 외관 사진을 보고 정한 색·구성, 대전·창원은 외관 사진을 확인하지 못해 고른 값.
 */
import * as THREE from 'three';
import { shellNight, surfaceOf } from './shellPbr';

export interface FacadeSpec {
  /** 0 콘크리트 기둥+창 띠 · 1 세로 금속 판 · 2 석재·벽돌 + 큰 유리 · 3 위는 은색 세로 골판, 아래는 베이지 석재 + 뚫린 회랑 */
  style: 0 | 1 | 2 | 3;
  wall: string;
  /** 기둥·판 사이·줄눈 색 */
  trim: string;
  /** 1층 위 처마 띠 색 */
  accent: string;
  /** 기둥 간격 · 층 높이 (m) */
  bay: number;
  floor: number;
  /** 벽에서 유리가 차지하는 정도 0~1 */
  glass: number;
  roof: string;
  /** 지붕 금속판 이음 간격 (m) */
  seam: number;
  /** 외벽을 바꾸지 않음 (사용자 제공 외벽 사진 유지) */
  roofOnly?: boolean;
}

/** 구장 모델 폴더 → 외벽·지붕 */
export const FACADES: Record<string, FacadeSpec> = {
  jamsil_lg_original: { style: 0, wall: '#c9c5ba', trim: '#dedad0', accent: '#b9b4a8', bay: 6.4, floor: 5, glass: 0.55, roof: '#c4c8c8', seam: 1.6 },
  jamsil_doosan_original: { style: 0, wall: '#c9c5ba', trim: '#dedad0', accent: '#b9b4a8', bay: 6.4, floor: 5, glass: 0.55, roof: '#c4c8c8', seam: 1.6 },
  gocheok_original: { style: 1, wall: '#aeb4b8', trim: '#8a9196', accent: '#c9ced1', bay: 3.2, floor: 6, glass: 0.25, roof: '#c6cbce', seam: 2.4 },
  daejeon_original: { style: 2, wall: '#9a6a52', trim: '#5a4a42', accent: '#3b3d40', bay: 7.2, floor: 5.2, glass: 0.6, roof: '#8f9599', seam: 1.4 },
  daegu_original: { style: 3, wall: '#cfd4d7', trim: '#cdbb9c', accent: '#b9a888', bay: 7.2, floor: 6.4, glass: 0.45, roof: '#dde1e2', seam: 1.6 },
  sajik_original: { style: 0, wall: '#d2cec4', trim: '#e2dfd6', accent: '#b9b4a8', bay: 6, floor: 5, glass: 0.4, roof: '#d6d9d8', seam: 1.6, roofOnly: true },
  gwangju_original: { style: 1, wall: '#b7bcbe', trim: '#93999c', accent: '#d8dbdb', bay: 2.4, floor: 5.6, glass: 0.35, roof: '#d3d7d8', seam: 1.4 },
  incheon_original: { style: 0, wall: '#dcd9d1', trim: '#ebe9e3', accent: '#b5313a', bay: 8, floor: 4.8, glass: 0.7, roof: '#e2e4e3', seam: 2 },
  suwon_original: { style: 0, wall: '#d5d6d4', trim: '#a9adae', accent: '#b9322f', bay: 9, floor: 5.2, glass: 0.5, roof: '#cfd3d4', seam: 1.6 },
  changwon_original: { style: 2, wall: '#b9a78d', trim: '#7e7465', accent: '#4a4d50', bay: 8, floor: 5.2, glass: 0.65, roof: '#c9cdce', seam: 1.6 },
};

const WALL = /concrete|^brick|igl_?det|newtex|facade|pillar|shea_ramps|first_base_entrance|cladding|staging|aluminum|^color\d|^default_material|stucco|metalpanel|^dirt1|windows1/i;
const ROOF = /metalpanel|cladding|staging/i;

const PARS = /* glsl */ `
uniform vec3 fWall, fTrim, fAccent, fRoof;
uniform vec4 fDim; // 기둥 간격, 층 높이, 유리, 지붕 이음
uniform vec3 fMode; // 방식, 벽 적용, 지붕 적용
uniform float fNight;
varying float vProp;
float fRough = -1.0, fMetal = 0.0;
vec3 fGlow = vec3(0.0);
float fRand(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
/** 줄: 가운데 c, 반폭 w (화면 한 점보다 가늘면 옅어짐) */
float fLine(float x, float w, float px) { return (1.0 - smoothstep(w, w + px, abs(x))) * min(1.0, 2.0 * w / max(px, 1e-4)); }
float ang0(vec2 v) { return atan(v.x, -v.y); }
void shellFacade(inout vec3 col) {
  vec3 p = vPbrP;
  vec2 rad = vec2(p.x, p.z + 40.0);
  float r = length(rad);
  if (r < 62.0 && vProp < 0.5) return;
  vec3 dx = dFdx(p), dy = dFdy(p);
  vec3 n = normalize(cross(dx, dy));
  if (dot(n, cameraPosition - p) < 0.0) n = -n;
  float ang = atan(rad.x, -rad.y);
  float u = ang * 105.0;
  // atan 이음매에서 변화율이 튀지 않게 직접 계산
  float du = (abs(dot(dx.xz, vec2(-rad.y, rad.x))) + abs(dot(dy.xz, vec2(-rad.y, rad.x)))) / (r * r) * 105.0 + 1e-4;
  float dv = abs(dx.y) + abs(dy.y) + 1e-4;
  // 외야 가운데 높은 벽은 전광판 받침이므로 함께 철판으로
  if (vProp > 0.5 || (fMode.y > 0.5 && p.y > 9.5 && abs(ang0(rad)) < 1.0)) {
    // 전광판·조명탑 뒷면: 짙은 철판 + 가로 골 + 철골 기둥과 가새 (건물 외벽 무늬를 쓰지 않음)
    if (dot(n.xz, rad) / max(r, 1.0) < 0.2) return;
    vec2 q = vec2(dot(p.xz, normalize(vec2(-n.z, n.x))), p.y);
    vec2 e = fwidth(q) + 1e-4;
    float rib = 0.5 + 0.5 * cos(q.y * 15.7);
    col = vec3(0.165, 0.175, 0.19) * mix(0.93, 0.82 + 0.2 * rib, 1.0 - smoothstep(0.08, 0.25, e.y));
    float post = fLine((fract(q.x / 3.2) - 0.5) * 3.2, 0.13, e.x);
    float beam = fLine((fract(q.y / 2.6) - 0.5) * 2.6, 0.09, e.y);
    float brace = fLine(abs(fract(q.x / 3.2) - 0.5) * 6.4 - abs(fract(q.y / 5.2) - 0.5) * 6.4, 0.07, e.x + e.y);
    col = mix(col, vec3(0.34, 0.355, 0.37), max(max(post, beam), brace * 0.8));
    col *= 1.0 - 0.5 * fNight;
    fRough = 0.92; fMetal = 0.0;
    return;
  }
  if (abs(n.y) > 0.5) {
    if (fMode.z < 0.5 || p.y < 13.0) return;
    // 지붕: 바깥으로 뻗은 금속판 + 판 이음 + 빗물 자국
    float s = u / fDim.w, id = floor(s), f = abs(fract(s) - 0.5);
    float px = du / fDim.w;
    float seam = fLine(0.5 - f, 0.035, px);
    float dr = fwidth(r) / 9.0;
    float joint = fLine(0.5 - abs(fract(r / 9.0 + 0.5 * mod(id, 2.0)) - 0.5), 0.006, dr);
    float far = smoothstep(0.4, 1.2, px);
    float tone = mix(0.94 + 0.1 * fRand(vec2(id, floor(r / 9.0 + 0.5 * mod(id, 2.0)))), 0.99, far);
    col = fRoof * tone * (1.0 - 0.32 * seam - 0.18 * joint);
    col *= 0.95 + 0.05 * sin(u * 0.21) * sin(r * 0.13);
    col *= 1.0 - 0.45 * fNight;
    fRough = 0.48; fMetal = 0.06;
    return;
  }
  if (fMode.y < 0.5 || dot(n.xz, rad) / r < 0.2) return;
  float bay = u / fDim.x, bid = floor(bay), bx = fract(bay) - 0.5;
  float fl = p.y / fDim.y, fid = floor(fl), fy = fract(fl);
  float px = du / fDim.x, py = dv / fDim.y;
  float far = smoothstep(0.25, 0.8, max(px, py));
  float rnd = fRand(vec2(bid, fid));
  float glass = 0.0;
  if (fMode.x < 0.5) {
    // 콘크리트: 튀어나온 기둥 + 층마다 가로 띠 + 안으로 들어간 창
    float open = smoothstep(0.26, 0.26 + py, fy) * (1.0 - smoothstep(0.9 - py, 0.9, fy)) * smoothstep(0.09 - px, 0.09 + px, 0.5 - abs(bx));
    glass = open;
    float fin = fLine(0.5 - abs(bx), 0.075, px);
    float shade = smoothstep(0.62, 0.9, fy) * open;
    col = mix(fWall, fTrim, fin) * (0.93 + 0.07 * step(0.24, fy));
    col *= 1.0 - 0.22 * fLine(0.5 - abs(bx) - 0.095, 0.014, px);
    // 창틀로 셋으로 나뉨 · 일정한 간격의 계단실은 막힌 벽
    float solid = step(mod(bid, floor(2.0 + fDim.z * 8.0)), 0.5);
    glass *= 1.0 - solid;
    glass *= 1.0 - 0.75 * fLine(abs(abs(bx) - 0.14), 0.007, px);
    col = mix(col, fWall * 0.78, open * solid * 0.6);
    col = mix(col, vec3(0.045, 0.06, 0.075) * (1.0 + rnd), glass);
    col *= 1.0 - 0.45 * shade;
    col *= 0.96 + 0.08 * fRand(floor(vec2(u, p.y) / 1.3)) * (1.0 - far);
    fRough = mix(0.86, 0.14, glass);
  } else if (fMode.x < 1.5) {
    // 세로 금속 판: 잔골 + 판 이음 + 드문드문 가로로 긴 창
    float rib = 0.5 + 0.5 * cos(u * 20.9);
    float ribShow = 1.0 - smoothstep(0.1, 0.32, du * 3.3);
    col = fWall * mix(0.93, 0.84 + 0.18 * rib, ribShow);
    col *= 0.96 + 0.07 * mix(rnd, 0.5, far);
    col = mix(col, fTrim * 0.7, 0.8 * fLine(0.5 - abs(bx), 0.012, px));
    col = mix(col, fTrim * 0.75, 0.6 * fLine(min(fy, 1.0 - fy), 0.008, py));
    float band = step(0.5, mod(fid, 2.0)) * step(0.5, mod(bid, floor(3.0 + fDim.z * 12.0)));
    glass = band * smoothstep(0.34, 0.34 + py, fy) * (1.0 - smoothstep(0.74 - py, 0.74, fy)) * (1.0 - 0.8 * fLine(0.5 - abs(bx), 0.02, px));
    // 1층 유리 홀
    glass = max(glass, step(p.y, 4.4) * step(0.5, p.y) * (1.0 - 0.85 * fLine(0.5 - abs(bx), 0.03, px)));
    col = mix(col, vec3(0.05, 0.07, 0.09) * (1.0 + 0.6 * rnd), glass);
    fRough = mix(0.42, 0.12, glass); fMetal = 0.08;
  } else if (fMode.x > 2.5) {
    if (p.y > 13.4) {
      // 위: 세로 골 금속판
      float rib = 0.5 + 0.5 * cos(u * 12.5);
      col = fWall * mix(0.92, 0.78 + 0.26 * rib, 1.0 - smoothstep(0.1, 0.34, du * 2.0));
      col *= 1.0 - 0.3 * fLine(fract(u / 3.6) - 0.5, 0.012, du / 3.6);
      col *= mix(0.6, 1.0, smoothstep(13.4, 14.6, p.y)); // 돌출부 아래 그늘
      fRough = 0.4; fMetal = 0.1;
    } else {
      // 아래: 큰 석재 판 + 층마다 뚫린 회랑
      vec2 b = vec2(u / 1.2 + 0.5 * mod(floor(p.y / 0.6), 2.0), p.y / 0.6);
      float show = 1.0 - smoothstep(0.2, 0.7, max(du / 1.2, dv / 0.6));
      vec2 bf = abs(fract(b) - 0.5);
      col = fTrim * mix(1.0, 0.92 + 0.14 * fRand(floor(b)), show);
      col *= 1.0 - 0.22 * show * max(step(0.485, bf.x), step(0.47, bf.y));
      float open = smoothstep(0.13 - px, 0.13 + px, 0.5 - abs(bx)) * smoothstep(0.16, 0.16 + py, fy) * (1.0 - smoothstep(0.84 - py, 0.84, fy));
      float rail = open * (1.0 - smoothstep(0.32, 0.32 + py, fy));
      col = mix(col, vec3(0.075, 0.08, 0.085) * (1.0 + 0.5 * rnd) * mix(1.6, 0.8, fy), open);
      col = mix(col, vec3(0.4, 0.44, 0.46), rail * 0.6);
      glass = open * (1.0 - rail) * 0.8;
      fRough = 0.88;
    }
  } else {
    // 석재·벽돌 기둥 사이 큰 유리
    vec2 b = vec2(u / 0.6 + 0.5 * mod(floor(p.y / 0.3), 2.0), p.y / 0.3);
    vec2 bf = abs(fract(b) - 0.5);
    float show = 1.0 - smoothstep(0.2, 0.7, max(du / 0.6, dv / 0.3));
    col = fWall * mix(1.0, 0.86 + 0.24 * fRand(floor(b)), show);
    col = mix(col, fTrim, 0.45 * show * max(step(0.47, bf.x), step(0.44, bf.y)));
    float open = smoothstep(0.17 - px, 0.17 + px, 0.5 - abs(bx)) * smoothstep(0.1, 0.1 + py, fy) * (1.0 - smoothstep(0.86 - py, 0.86, fy));
    glass = open * step(0.5, mod(bid + fid * 2.0, floor(3.0 + fDim.z * 4.0)));
    float mull = max(fLine(abs(abs(bx) - 0.11), 0.006, px), fLine(fy - 0.6, 0.008, py));
    col = mix(col, fTrim * 0.6, open);
    col = mix(col, vec3(0.05, 0.068, 0.08) * (1.0 + rnd), glass * (1.0 - 0.85 * mull));
    glass *= 1.0 - 0.85 * mull;
    fRough = mix(0.88, 0.13, glass);
  }
  float eave = smoothstep(4.4 - dv, 4.4, p.y) * (1.0 - smoothstep(5.3, 5.3 + dv, p.y));
  col = mix(col, fAccent, eave); glass *= 1.0 - eave;
  // 밑동 음영 · 빗물 때
  col *= mix(0.72, 1.0, smoothstep(0.0, 3.5, p.y));
  col *= 1.0 - 0.55 * fNight; // 조명탑은 안쪽만 비춤
  // 밤: 복도와 홀 불빛
  float lit = mix(step(0.38, fRand(vec2(bid, fid + 7.0))), 0.62, far);
  fGlow = vec3(1.0, 0.78, 0.52) * glass * lit * 0.5 * fNight;
}
`;

/** 한 구장 모델의 재질에 외벽·지붕 마감을 덧입힘 (convertShellMaterials 다음에 한 번) */
export function dressExterior(model: THREE.Object3D, dir: string): void {
  const f = FACADES[dir];
  if (!f) return;
  const c = (h: string) => ({ value: new THREE.Color(h) });
  const common = { fWall: c(f.wall), fTrim: c(f.trim), fAccent: c(f.accent), fRoof: c(f.roof), fDim: { value: new THREE.Vector4(f.bay, f.floor, f.glass, f.seam) }, fNight: shellNight };
  const done = new Set<THREE.Material>();
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[]) {
      if (done.has(m) || !m.isMeshStandardMaterial || m.transparent || m.alphaTest > 0) continue;
      done.add(m);
      const wall = !f.roofOnly && WALL.test(m.name);
      const roof = ROOF.test(m.name);
      if ((!wall && !roof) || surfaceOf(m.name, false) === 'skip') continue;
      const base = m.onBeforeCompile;
      const mode = { value: new THREE.Vector3(f.style, wall ? 1 : 0, roof ? 1 : 0) };
      m.onBeforeCompile = (sh, r) => {
        base.call(m, sh, r);
        Object.assign(sh.uniforms, common, { fMode: mode });
        sh.vertexShader = sh.vertexShader.replace('void main() {', 'attribute float aProp;\nvarying float vProp;\nvoid main() {\n  vProp = aProp;');
        sh.fragmentShader = sh.fragmentShader
          .replace('void main() {', `${PARS}\nvoid main() {`)
          .replace('#include <color_fragment>', '#include <color_fragment>\n  shellFacade(diffuseColor.rgb);')
          .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  if (fRough >= 0.0) { roughnessFactor = fRough; metalnessFactor = fMetal; }')
          // 새 마감 면은 하늘빛을 조금만 받음 (금속 재질에서 온 면이 파랗게 물들지 않게)
          .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n  if (fRough > 0.3) { iblIrradiance *= 0.15; radiance *= 0.15; }')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += fGlow;');
      };
      m.customProgramCacheKey = () => 'kpb-facade-shell';
      m.needsUpdate = true;
    }
  });
}

/**
 * 전광판·조명탑처럼 관중석 건물과 떨어져 서 있는 구조물을 찾아 표시 (aProp = 1).
 * 맞닿은 면끼리 묶은 덩어리의 너비와 꼭대기 높이로 가림. 구장 모델의 위치·크기가 정해진 뒤에 부를 것.
 */
export function markProps(root: THREE.Object3D): void {
  const v = new THREE.Vector3();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || Array.isArray(mesh.material) || mesh.material.customProgramCacheKey() !== 'kpb-facade-shell') return;
    const P = mesh.geometry.getAttribute('position');
    const ix = mesh.geometry.index;
    const up = new Int32Array(P.count).map((_, i) => i);
    const find = (i: number): number => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    };
    const at = new Map<string, number>();
    const W = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld).toArray(W, i * 3);
      const key = `${Math.round(v.x * 8)},${Math.round(v.y * 8)},${Math.round(v.z * 8)}`;
      const j = at.get(key);
      if (j === undefined) at.set(key, i);
      else up[find(i)] = find(j);
    }
    const n = ix ? ix.count : P.count;
    const id = (t: number) => (ix ? ix.getX(t) : t);
    for (let t = 0; t < n; t += 3) {
      const a = find(id(t));
      up[find(id(t + 1))] = a;
      up[find(id(t + 2))] = a;
    }
    const box = new Map<number, THREE.Box3>();
    for (let t = 0; t < n; t++) {
      const i = id(t);
      const k = find(i);
      let b = box.get(k);
      if (!b) box.set(k, (b = new THREE.Box3()));
      b.expandByPoint(v.fromArray(W, i * 3));
    }
    const prop = new Float32Array(P.count);
    for (let i = 0; i < P.count; i++) {
      const b = box.get(find(i));
      if (b && isProp(b)) prop[i] = 1;
    }
    mesh.geometry.setAttribute('aProp', new THREE.BufferAttribute(prop, 1));
  });
}
/** 외야에 따로 선 좁고 높은 덩어리 */
export function isProp(b: THREE.Box3): boolean {
  const w = Math.hypot(b.max.x - b.min.x, b.max.z - b.min.z);
  return w < 52 && b.max.y > 14 && (b.min.z + b.max.z) / 2 < -45;
}
