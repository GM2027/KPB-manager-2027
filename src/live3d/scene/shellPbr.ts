/**
 * 3D 중계 — 구장 시설물 PBR 재질
 *
 * 구장 모델(OBJ)의 재질 이름으로 소재를 알아내 콘크리트·금속·쿠션·플라스틱 등의 PBR 맵을 입힌다.
 * 모델마다 UV 크기가 제각각이라 결은 실제 크기(m)로 투영하고, 원래 색·광고 그림·투명 처리는 그대로 둔다.
 */
import * as THREE from 'three';
import { onPbrTier, PBR_MEAN, pbrTexture, pbrTier, type PbrSet } from './pbrTextures';

interface Surface {
  set: PbrSet;
  /** 텍스처 한 장이 덮는 크기 (m) */
  tile: number;
  /** 굴곡 · 색 결의 세기 */
  bump: number;
  tint: number;
  rough: number;
  metal: number;
  /** 하늘 반사 세기 (0 = 없음) */
  env?: number;
}

const SURFACES = {
  concrete: { set: 'concrete', tile: 3, bump: 0.7, tint: 0.7, rough: 1, metal: 0 },
  brick: { set: 'concrete', tile: 2, bump: 0.5, tint: 0.35, rough: 1, metal: 0 },
  asphalt: { set: 'asphalt', tile: 2.5, bump: 0.8, tint: 0.55, rough: 1, metal: 0 },
  metal: { set: 'metal', tile: 1.2, bump: 0.5, tint: 0.7, rough: 1, metal: 0.55, env: 0.8 },
  pole: { set: 'metal', tile: 0.8, bump: 0.4, tint: 0.4, rough: 1.15, metal: 0.1, env: 0.3 },
  net: { set: 'metal', tile: 0.5, bump: 0, tint: 0, rough: 1.5, metal: 0.15 },
  padding: { set: 'padding', tile: 1.4, bump: 1.1, tint: 0.8, rough: 1, metal: 0 },
  plastic: { set: 'plastic', tile: 0.5, bump: 0.7, tint: 0.8, rough: 1, metal: 0 },
  glass: { set: 'metal', tile: 4, bump: 0.05, tint: 0, rough: 0.25, metal: 0.1, env: 1 },
  wood: { set: 'print', tile: 0.8, bump: 0.6, tint: 0, rough: 1, metal: 0 },
  print: { set: 'print', tile: 0.7, bump: 0.45, tint: 0, rough: 1, metal: 0 },
  rubber: { set: 'rubber', tile: 0.45, bump: 0.8, tint: 0.55, rough: 1, metal: 0 },
} satisfies Record<string, Surface>;
export type SurfaceKind = keyof typeof SURFACES;

const RULES: [RegExp, SurfaceKind | 'skip'][] = [
  [/skyline|sky_|panorama|^videoboard|^vidoeboard|SK0455web|^lights_day/i, 'skip'],
  [/chain_?link|fencing|netting/i, 'net'],
  [/foul_?pole/i, 'pole'],
  [/wall_?padding/i, 'padding'],
  [/glass|^windows/i, 'glass'],
  [/metal|truss|iron|aluminum|upperbrace|corrugated|steel/i, 'metal'],
  [/parkinglot|asphalt|blacktop|^road/i, 'asphalt'],
  [/brick|masonry|facade/i, 'brick'],
  [/concrete|quartz|pillar|cement|stucco/i, 'concrete'],
  [/wood/i, 'wood'],
  [/^crowd|seat|chair/i, 'plastic'],
];
/** 재질 이름 → 소재 (모르는 이름: 그림이 있으면 인쇄물, 없으면 칠한 콘크리트) */
export function surfaceOf(name: string, hasMap: boolean): SurfaceKind | 'skip' {
  for (const [re, k] of RULES) if (re.test(name)) return k;
  return hasMap ? 'print' : 'concrete';
}

const VERT_PARS = `#include <common>
varying vec3 vPbrP;
varying vec3 vPbrN;`;
const VERT = `#include <project_vertex>
{
  vec4 q = vec4(transformed, 1.0);
  vec3 qn = objectNormal;
  #ifdef USE_INSTANCING
    q = instanceMatrix * q;
    qn = mat3(instanceMatrix) * qn;
  #endif
  vPbrP = (modelMatrix * q).xyz;
  vPbrN = mat3(modelMatrix) * qn;
}`;
const PARS = /* glsl */ `#include <common>
varying vec3 vPbrP;
varying vec3 vPbrN;
#ifdef SHELL_DETAIL
uniform sampler2D uPbrC, uPbrN, uPbrO;
uniform vec4 uPbr; // 1/크기, 굴곡, 색 결, 거칠기
uniform vec3 uPbrMean;
vec2 pUv = vec2(0.0);
vec3 pT = vec3(0.0), pB = vec3(0.0), pOrm = vec3(1.0);
#endif
`;
const MAP = /* glsl */ `#include <map_fragment>
#ifdef SHELL_DETAIL
{
  vec3 a = abs(vPbrN);
  if (a.y > max(a.x, a.z)) { pUv = vec2(vPbrP.x, -vPbrP.z); pT = vec3(1, 0, 0); pB = vec3(0, 0, -1); }
  else if (a.x > a.z) { pUv = vPbrP.zy; pT = vec3(0, 0, 1); pB = vec3(0, 1, 0); }
  else { pUv = vPbrP.xy; pT = vec3(1, 0, 0); pB = vec3(0, 1, 0); }
  pUv *= uPbr.x;
  pOrm = texture2D(uPbrO, pUv).rgb;
  // 큰 얼룩을 한 번 더 겹쳐 같은 무늬가 되풀이되어 보이지 않게
  vec3 c = texture2D(uPbrC, pUv).rgb * texture2D(uPbrC, pUv * 0.137 + 0.41).rgb / (uPbrMean * uPbrMean);
  diffuseColor.rgb *= mix(vec3(1.0), c, uPbr.z * (1.0 - 0.65 * smoothstep(0.03, 0.2, length(fwidth(vPbrP))))) * mix(1.0, pOrm.r, 0.6);
}
#endif
`;
const ROUGH = /* glsl */ `float roughnessFactor = roughness;
#ifdef SHELL_DETAIL
roughnessFactor = clamp(pOrm.g * uPbr.w, 0.05, 1.0);
#endif
`;
const NORMAL = /* glsl */ `#include <normal_fragment_maps>
#ifdef SHELL_DETAIL
{
  vec2 b = (texture2D(uPbrN, pUv).xy * 2.0 - 1.0) * uPbr.y;
  normal = normalize(normal + (viewMatrix * vec4(pT * b.x + pB * b.y, 0.0)).xyz);
}
#endif
`;

const live = new Set<THREE.MeshStandardMaterial>();
const reflective = new Set<THREE.MeshStandardMaterial>();
let env: THREE.Texture | null = null;

onPbrTier((t) =>
  live.forEach((m) => {
    if (t === 'low') delete m.defines!.SHELL_DETAIL;
    else m.defines!.SHELL_DETAIL = '';
    m.needsUpdate = true;
  })
);

/** 표준 재질에 소재를 입힘 (색·그림·투명도는 그대로) */
export function applySurface<T extends THREE.MeshStandardMaterial>(m: T, kind: SurfaceKind): T {
  const s: Surface = SURFACES[kind];
  // 인쇄물은 색 결을 쓰지 않으므로 이미 쓰는 플라스틱 색 맵을 같이 씀
  const colorSet: PbrSet = s.set === 'print' ? 'plastic' : s.set;
  m.roughness = 0.85;
  m.metalness = s.metal;
  m.defines = { ...m.defines };
  if (pbrTier() !== 'low') m.defines.SHELL_DETAIL = '';
  const u = {
    uPbrC: pbrTexture(colorSet, 'c'),
    uPbrN: pbrTexture(s.set, 'n'),
    uPbrO: pbrTexture(s.set, 'orm'),
    uPbr: { value: new THREE.Vector4(1 / s.tile, s.bump, s.tint, s.rough) },
    uPbrMean: { value: new THREE.Vector3(...PBR_MEAN[colorSet]) },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VERT_PARS).replace('#include <project_vertex>', VERT);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', PARS)
      .replace('#include <map_fragment>', MAP)
      .replace('#include <roughnessmap_fragment>', ROUGH)
      .replace('#include <normal_fragment_maps>', NORMAL);
  };
  m.customProgramCacheKey = () => 'kpb-shell';
  live.add(m);
  if (s.env) {
    reflective.add(m);
    m.envMap = env;
    m.envMapIntensity = s.env;
  }
  m.addEventListener('dispose', () => {
    live.delete(m);
    reflective.delete(m);
  });
  return m;
}

/** 금속·유리에 비칠 하늘 (하늘 사진을 그대로 함께 씀) */
export function setShellEnvironment(tex: THREE.Texture | null): void {
  if (env === tex) return;
  env = tex;
  reflective.forEach((m) => {
    m.envMap = tex;
    m.needsUpdate = true;
  });
}

/** 재질 → [낮, 밤] 밝기 */
const lamps = new Map<THREE.MeshStandardMaterial, [number, number]>();
let lampsOn = false;
/** 밤 정도 (외벽 창 불빛이 함께 씀) */
export const shellNight = { value: 0 };
/** 조명탑 등: 밤에만 빛남 */
export function setShellNight(night: boolean): void {
  lampsOn = night;
  shellNight.value = night ? 1 : 0;
  lamps.forEach((v, m) => (m.emissiveIntensity = v[night ? 1 : 0]));
}
/** 그라운드를 비추는 조명인가 (밤에 특히 밝은 등) */
export const isFloodlight = (m: THREE.Material): boolean => (lamps.get(m as THREE.MeshStandardMaterial)?.[1] ?? 0) >= 1;
/** 낮·밤 밝기가 다른 발광 재질 등록 (조명·전광 띠·실내 불빛) */
export function nightLamp(m: THREE.MeshStandardMaterial, day: number, night: number): void {
  lamps.set(m, [day, night]);
  m.emissiveIntensity = lampsOn ? night : day;
}

/** OBJ 재질(Phong) → 표준 PBR 재질. 텍스처를 바꾸는 다른 처리보다 먼저 한 번 부른다 */
export function convertShellMaterials(model: THREE.Object3D, keep: ReadonlySet<string>): void {
  const done = new Map<THREE.Material, THREE.Material>();
  const conv = (src: THREE.Material): THREE.Material => {
    const hit = done.get(src);
    if (hit) return hit;
    const p = src as THREE.MeshPhongMaterial;
    const lamp = /^lights_day/i.test(src.name);
    const kind = surfaceOf(src.name, Boolean(p.map));
    let out: THREE.Material = src;
    if (p.isMeshPhongMaterial && !keep.has(src.name) && (kind !== 'skip' || lamp)) {
      const m = new THREE.MeshStandardMaterial({
        name: p.name,
        color: p.color,
        map: p.map,
        alphaMap: p.alphaMap,
        transparent: p.transparent,
        opacity: p.opacity,
        alphaTest: p.alphaTest,
        side: p.side,
        visible: p.visible,
        depthWrite: p.depthWrite,
        emissive: p.emissive,
        emissiveMap: p.emissiveMap,
        bumpMap: p.bumpMap,
        bumpScale: p.bumpScale,
        normalMap: p.normalMap,
        roughness: 0.85,
        metalness: 0,
      });
      // 구장 밖 원본 잔디 사진은 형광빛이 강해 그라운드 잔디 톤으로 낮춤
      if (/^grass/i.test(src.name)) m.color.multiply(new THREE.Color(0.62, 0.56, 0.6));
      if (lamp) {
        m.emissive.set('#fff3d6');
        m.emissiveMap = p.map;
        nightLamp(m, 0, 1.1);
      } else applySurface(m, kind as SurfaceKind);
      p.dispose();
      out = m;
    }
    done.set(src, out);
    return out;
  };
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(conv) : conv(m.material);
  });
}
