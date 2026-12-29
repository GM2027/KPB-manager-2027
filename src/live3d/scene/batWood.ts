/**
 * 3D 중계 — 나무 배트 재질
 * 나뭇결은 통나무를 깎아 낸 것처럼 모델 좌표의 나이테로 그린다 (이음매 없음 · 텍스처 파일 없음).
 * 선수마다 배트가 정해져 있고, 같은 배트를 쓰는 선수끼리 재질 하나를 함께 쓴다.
 */
import * as THREE from 'three';

export interface BatFinish {
  name: string;
  /** 손잡이 쪽 · 배럴 쪽 바탕색 */
  handle: string;
  barrel: string;
  /** 나이테 색 (바탕에 곱함) */
  grain: number;
  /** 나이테 촘촘함 */
  rings: number;
  /** 색이 바뀌는 자리 (0 = 노브, 1 = 배럴 끝) */
  split: number;
  /** 손잡이에 바른 송진·테이프: 0 = 없음, 1 = 송진, 2 = 테이프 */
  grip: 0 | 1 | 2;
  /** 불에 그슬린 결 */
  flame?: number;
}

export const BAT_FINISHES: readonly BatFinish[] = [
  { name: '단풍나무 원목', handle: '#c99a5f', barrel: '#c99a5f', grain: 0.3, rings: 15, split: 0.5, grip: 1 },
  { name: '물푸레 원목', handle: '#d2ab74', barrel: '#d2ab74', grain: 0.52, rings: 11, split: 0.5, grip: 0 },
  { name: '자작 원목', handle: '#dcbd8d', barrel: '#d8b683', grain: 0.24, rings: 18, split: 0.5, grip: 2 },
  { name: '원목 손잡이 · 호두색 배럴', handle: '#cfa068', barrel: '#5e3820', grain: 0.42, rings: 13, split: 0.44, grip: 1 },
  { name: '호두색', handle: '#6d4327', barrel: '#6d4327', grain: 0.48, rings: 12, split: 0.5, grip: 0 },
  { name: '체리색', handle: '#8a4326', barrel: '#7c3820', grain: 0.42, rings: 14, split: 0.5, grip: 2 },
  { name: '원목 손잡이 · 흑단색 배럴', handle: '#cb9c62', barrel: '#2c211b', grain: 0.5, rings: 13, split: 0.4, grip: 1 },
  { name: '그슬린 물푸레', handle: '#bd8a50', barrel: '#a8733e', grain: 0.6, rings: 10, split: 0.5, grip: 0, flame: 0.55 },
];

/** 선수 → 배트 번호 (경기가 바뀌어도 같음) */
export function batFinishOf(personId: string | null | undefined): number {
  let h = 2166136261;
  for (const ch of personId ?? '') h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h ^= h >>> 15;
  return (h >>> 0) % BAT_FINISHES.length;
}

const VERT = /* glsl */ `#include <begin_vertex>
vBat = vec3(position.x, position.y * uBat.x, position.z);`;

const FRAG_PARS = /* glsl */ `#include <common>
varying vec3 vBat;
uniform vec4 uBat; // 방향, 길이, 결 진하기, 촘촘함
uniform vec4 uBat2; // 색 경계, 손잡이 처리, 그슬림, 무작위
uniform vec3 uHandle, uBarrel;
float gWood = 0.0;
float bHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float bNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bHash(i), bHash(i + vec3(1, 0, 0)), f.x), mix(bHash(i + vec3(0, 1, 0)), bHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(bHash(i + vec3(0, 0, 1)), bHash(i + vec3(1, 0, 1)), f.x), mix(bHash(i + vec3(0, 1, 1)), bHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`;

const FRAG = /* glsl */ `
{
  float t = vBat.y / uBat.y + 0.5; // 0 = 노브, 1 = 배럴 끝
  vec3 p = vec3(vBat.x, vBat.y, vBat.z) / uBat.y;
  // 통나무 중심에서 비껴 깎은 나이테: 긴 방향으로 천천히 휘어 배럴에 산 모양 결이 생김
  vec2 c = p.xz + vec2(0.06 + 0.05 * uBat2.w, 0.02) + 0.012 * (vec2(bNoise(vec3(p.y * 3.0, uBat2.w * 40.0, 0.0)), bNoise(vec3(p.y * 3.0, 9.0, uBat2.w * 40.0))) - 0.5);
  float ring = length(c) * uBat.w * 13.0 + p.y * 1.1 + 0.35 * bNoise(vec3(p.xz * 60.0, p.y * 5.0));
  float saw = fract(ring);
  // 봄·여름 조직: 한쪽은 서서히 짙어지고 경계는 또렷
  float late = smoothstep(0.35, 0.92, saw) * (1.0 - smoothstep(0.94, 1.0, saw));
  // 긴 방향으로 뻗은 가는 물관
  float fiber = bNoise(vec3(p.xz * 420.0, p.y * 14.0)) * 0.6 + bNoise(vec3(p.xz * 900.0, p.y * 30.0)) * 0.4;
  float edge = smoothstep(uBat2.x - 0.012, uBat2.x + 0.012, t);
  vec3 col = mix(uHandle, uBarrel, edge);
  col *= 1.0 - uBat.z * (0.55 * late + 0.45 * smoothstep(0.5, 0.85, fiber));
  col *= 0.93 + 0.14 * bNoise(vec3(p.xz * 20.0, p.y * 6.0 + uBat2.w * 30.0));
  col = mix(col, col * vec3(0.3, 0.22, 0.17), uBat2.z * smoothstep(0.42, 0.75, bNoise(vec3(p.xz * 34.0, p.y * 9.0)) * 0.7 + late * 0.35));
  // 두 색 배트의 경계 띠
  col = mix(col, vec3(0.05, 0.035, 0.025), step(0.01, distance(uHandle, uBarrel)) * (1.0 - smoothstep(0.004, 0.007, abs(t - uBat2.x))));
  // 배럴의 낙인 (타원 테두리)
  vec2 m = vec2((t - 0.68) / 0.055, atan(vBat.x, vBat.z) / 0.62);
  float brand = 1.0 - smoothstep(0.03, 0.09, abs(length(m) - 1.0));
  col = mix(col, dot(uBarrel, vec3(0.333)) < 0.12 ? vec3(0.42, 0.3, 0.17) : vec3(0.06, 0.035, 0.02), brand * 0.7);
  float rough = 0.46 + 0.14 * fiber + 0.1 * late;
  if (uBat2.y > 0.5) {
    // 송진은 얼룩지게, 테이프는 비스듬히 감긴 자국으로
    float zone = smoothstep(0.035, 0.05, t) * (1.0 - smoothstep(0.24, 0.27, t + 0.02 * bNoise(vec3(p.xz * 50.0, 3.0))));
    float wrap = fract(t * 46.0 + atan(vBat.x, vBat.z) / 6.2832);
    vec3 g = uBat2.y > 1.5 ? vec3(0.035) * (0.75 + 0.6 * smoothstep(0.0, 0.2, wrap)) : col * vec3(0.3, 0.25, 0.22);
    float cover = uBat2.y > 1.5 ? zone : zone * (0.45 + 0.5 * bNoise(vec3(p.xz * 70.0, p.y * 40.0)));
    col = mix(col, g, cover);
    rough = mix(rough, 0.88, cover);
  }
  // 배럴에 묻은 공 자국
  col *= 1.0 - 0.16 * smoothstep(0.62, 0.8, bNoise(vec3(p.xz * 26.0, p.y * 22.0 + uBat2.w * 11.0))) * smoothstep(0.74, 0.8, t) * (1.0 - smoothstep(0.92, 0.96, t));
  diffuseColor.rgb = col;
  gWood = rough;
}
`;

const cache = new Map<string, THREE.MeshStandardMaterial>();

/** length = 모델 좌표에서 잰 배트 길이, flip = 굵은 끝이 −Y 쪽이면 true */
function woodMaterial(index: number, length: number, flip: boolean): THREE.MeshStandardMaterial {
  const key = `${index}|${length.toFixed(3)}|${flip}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const f = BAT_FINISHES[index];
  const m = new THREE.MeshStandardMaterial({ name: `bat:${f.name}`, metalness: 0, roughness: 0.55, envMapIntensity: 0.35, side: THREE.DoubleSide });
  const uniforms = {
    uBat: { value: new THREE.Vector4(flip ? -1 : 1, length, f.grain, f.rings) },
    uBat2: { value: new THREE.Vector4(f.split, f.grip, f.flame ?? 0, (index * 0.37) % 1) },
    uHandle: { value: new THREE.Color(f.handle) },
    uBarrel: { value: new THREE.Color(f.barrel) },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBat;\nuniform vec4 uBat;').replace('#include <begin_vertex>', VERT);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', FRAG_PARS)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gWood;');
  };
  m.customProgramCacheKey = () => 'kpb-bat';
  cache.set(key, m);
  return m;
}

/** 배트 모델에 이 선수의 나무 재질을 입힘 (기하는 그대로 공유) */
export function dressBat(bat: THREE.Object3D, personId: string | null | undefined): void {
  const index = batFinishOf(personId);
  bat.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const b = g.boundingBox!;
    let flip = g.userData.batFlip as boolean | undefined;
    if (flip === undefined) {
      // 굵은 끝 찾기: 양 끝 20% 구간의 평균 굵기 비교
      const pos = g.getAttribute('position');
      const h = b.max.y - b.min.y;
      const sum = [0, 0, 0, 0];
      for (let i = 0; i < pos.count; i++) {
        const y = (pos.getY(i) - b.min.y) / h;
        const end = y > 0.8 ? 0 : y < 0.2 ? 2 : -1;
        if (end < 0) continue;
        sum[end] += Math.hypot(pos.getX(i), pos.getZ(i));
        sum[end + 1] += 1;
      }
      flip = sum[2] / Math.max(1, sum[3]) > sum[0] / Math.max(1, sum[1]);
      g.userData.batFlip = flip;
    }
    mesh.material = woodMaterial(index, b.max.y - b.min.y, flip);
  });
}
