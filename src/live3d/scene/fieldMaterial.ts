/**
 * 3D 중계 — 그라운드 재질 (잔디·흙·경고 트랙)
 *
 * 구역은 위에서 본 마스크 한 장(R 내야 흙 · G 트랙 · B 흰 선)으로 나누고, 결은 반복 PBR 텍스처,
 * 예초 무늬는 수식으로 그린다. 무늬의 밝기는 잎이 누운 방향과 보는 방향에 따라 달라진다.
 * 모든 그라운드 재질(게임 그라운드·마운드·구장 모델의 바깥 잔디)이 같은 uniform 을 함께 쓴다.
 */
import * as THREE from 'three';
import { mowUniform, type GrassPreset } from '../grassPresets';
import { air } from './air';
import { onPbrTier, PBR_MEAN, pbrTexture, pbrTier } from './pbrTextures';

const vec = (a: readonly number[]) => `vec3(${a.map((v) => v.toFixed(5)).join(',')})`;
const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
blank.needsUpdate = true;

/** 얼룩 텍스처 한 장이 덮는 크기 (m) */
const BLOB_M = 64;
/** 되풀이되는 부드러운 얼룩 (R 큰 얼룩 11m · G 중간 2.3m · B 두 결을 섞는 자리 4.9m) — 셰이더에서 매번 계산하지 않게 한 번만 만듦 */
function blobTexture(): THREE.DataTexture {
  const N = 256;
  const data = new Uint8Array(N * N * 4);
  let seed = 20261229;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  [6, 28, 13].forEach((cells, ch) => {
    const g = Float32Array.from({ length: cells * cells }, rnd);
    const at = (x: number, y: number) => g[(y % cells) * cells + (x % cells)];
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const u = (x / N) * cells;
        const v = (y / N) * cells;
        const i = Math.floor(u);
        const j = Math.floor(v);
        const f = (u - i) * (u - i) * (3 - 2 * (u - i));
        const h = (v - j) * (v - j) * (3 - 2 * (v - j));
        const a = at(i, j) + (at(i + 1, j) - at(i, j)) * f;
        const b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * f;
        data[(y * N + x) * 4 + ch] = 255 * (a + (b - a) * h);
      }
  });
  const t = new THREE.DataTexture(data, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

const shared = {
  uBlob: { value: blobTexture() as THREE.Texture },
  uMask: { value: blank as THREE.Texture },
  /** minX, minZ, 폭, 길이 (m) */
  uMaskBox: { value: new THREE.Vector4(0, 0, 1, 1) },
  /** 외야 · 내야 · 파울 */
  uMow: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
  uUneven: { value: new THREE.Vector3() },
  uGrassTint: { value: new THREE.Color('#5c7f41') },
  uInfieldTint: { value: new THREE.Color('#638646') },
  uDirtTint: { value: new THREE.Color('#9b6a48') },
  uTrackTint: { value: new THREE.Color('#8d5e41') },
  uTurf: { value: 0 },
  uDensity: { value: 1 },
  uWet: { value: 0 },
  uCloud: air.uCloud,
  uTime: air.uTime,
  /** 젖은 땅에 비치는 하늘 색 */
  uSkyC: { value: new THREE.Color('#8d9aab') },
};

export function setFieldPreset(p: GrassPreset): void {
  [p.outfield, p.infield, p.foul ?? p.outfield].forEach((z, i) => {
    const m = mowUniform(z);
    shared.uMow.value[i].set(...m.a);
    shared.uUneven.value.setComponent(i, m.uneven);
  });
  shared.uGrassTint.value.set(p.color);
  shared.uInfieldTint.value.set(p.infieldColor);
  shared.uDirtTint.value.set(p.dirt);
  shared.uTrackTint.value.set(p.track);
  shared.uTurf.value = p.turf ? 1 : 0;
  shared.uDensity.value = p.density ?? 1;
}
export function setFieldMask(tex: THREE.Texture, box: [number, number, number, number]): void {
  shared.uMask.value = tex;
  shared.uMaskBox.value.set(...box);
}
/** 젖은 정도 (소나기) */
export function setFieldWet(v: number, sky?: string): void {
  shared.uWet.value = v;
  if (sky) shared.uSkyC.value.set(sky);
}

const VERT_PARS = `#include <common>
varying vec3 vField;
varying vec3 vFieldN;`;
const VERT = `#include <project_vertex>
vField = (modelMatrix * vec4(transformed, 1.0)).xyz;
vFieldN = normalize(mat3(modelMatrix) * objectNormal);`;

const PARS = /* glsl */ `#include <common>
varying vec3 vField;
varying vec3 vFieldN;
uniform sampler2D uMask, uBlob, uGrassC, uDirtC;
#if FIELD_TIER > 0
uniform sampler2D uGrassN, uDirtN;
#endif
#if FIELD_TIER > 1
uniform sampler2D uGrassO, uDirtO;
#endif
uniform vec4 uMaskBox;
uniform vec4 uMow[3];
uniform vec3 uUneven, uGrassTint, uInfieldTint, uDirtTint, uTrackTint;
uniform float uTurf, uDensity, uWet, uTime;
uniform vec3 uCloud, uSkyC;
float gShine = 0.0;
float gRough = 0.95;
vec3 gTilt = vec3(0.0);
float fHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float fNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(fHash(i), fHash(i + vec2(1, 0)), f.x), mix(fHash(i + vec2(0, 1)), fHash(i + vec2(1, 1)), f.x), f.y);
}
// 줄무늬 파형 -1~1. 멀어서 줄이 화면 점보다 가늘어지면 사라져 물결무늬가 생기지 않음
float fWave(float q, float fw, float uneven) {
  return clamp((sin(PI * q) + uneven) / max(0.14, PI * fw), -1.0, 1.0) * (1.0 - smoothstep(0.45, 1.1, fw));
}
// 잎이 누운 방향 d 와 보는 방향 v: 멀어지는 쪽으로 누우면 밝게 보임
float fLit(vec2 d, vec2 v) { return 0.78 + 0.45 * dot(d, v); }
float fMow(vec2 p, vec2 v, vec4 m, float uneven, float px, out vec2 lean) {
  lean = vec2(0.0);
  if (m.x < 0.5) return 0.0;
  if (m.x < 2.5) {
    vec2 d = vec2(sin(m.y), -cos(m.y)), s = vec2(cos(m.y), sin(m.y));
    float a = fWave(dot(p, s) / m.z, px / m.z, uneven);
    lean = d * a;
    if (m.x < 1.5) return a * fLit(d, v);
    float b = fWave(dot(p, d) / m.z, px / m.z, uneven);
    lean = (lean + s * b) * 0.6;
    return 0.62 * (a * fLit(d, v) + b * fLit(s, v));
  }
  if (m.x < 3.5) {
    float r = max(length(p), 1.0);
    vec2 d = p / r;
    float a = fWave(atan(p.x, -p.y) / m.z, px / (r * m.z), uneven);
    lean = d * a;
    return a * fLit(d, v);
  }
  vec2 c = p - vec2(0.0, -34.0);
  float r = max(length(c), 0.5);
  vec2 d = vec2(-c.y, c.x) / r;
  float a = fWave(r / m.z, px / m.z, uneven);
  lean = d * a;
  return a * fLit(d, v);
}
const mat2 F_ROT = mat2(0.7986, 0.6018, -0.6018, 0.7986);
// 크기와 방향이 다른 두 장을 큰 얼룩으로 섞어 반복이 보이지 않게 함.
// 섞이는 자리(0 < k < 1)에서만 두 번 읽는다. 갈림길 안에서 읽으므로 변화율(gx, gy)을 직접 넘긴다
vec3 fDetail(sampler2D t, vec2 uv, vec2 gx, vec2 gy, float k) {
#if FIELD_TIER > 0
  vec3 a = vec3(0.0), b = vec3(0.0);
  if (k < 1.0) a = textureGrad(t, uv, gx, gy).rgb;
  if (k > 0.0) b = textureGrad(t, F_ROT * uv * 0.61 + 0.37, F_ROT * gx * 0.61, F_ROT * gy * 0.61).rgb;
  return mix(a, b, k);
#else
  return textureGrad(t, uv, gx, gy).rgb;
#endif
}
#if FIELD_TIER > 0
vec2 fBump(sampler2D t, vec2 uv, vec2 gx, vec2 gy, float k) {
  if (k < 0.5) return textureGrad(t, uv, gx, gy).xy * 2.0 - 1.0;
  return (textureGrad(t, F_ROT * uv * 0.61 + 0.37, F_ROT * gx * 0.61, F_ROT * gy * 0.61).xy * 2.0 - 1.0) * F_ROT;
}
#endif
`;

const MAP = /* glsl */ `
{
  vec2 p = vField.xz;
  vec2 uv = vec2(p.x, -p.y);
  vec2 gx = dFdx(uv), gy = dFdy(uv);
  vec2 dp = abs(gx) + abs(gy);
  float px = max(dp.x, dp.y);
  vec3 toP = vField - cameraPosition;
  vec2 v = toP.xz / max(length(toP), 0.001);
  vec3 blob = texture2D(uBlob, p / ${BLOB_M.toFixed(1)}).rgb;
  float big = blob.r, mid = blob.g;
  float k = smoothstep(0.42, 0.58, blob.b);

#if defined(FIELD_GRASS)
  vec3 mk = vec3(0.0);
#elif defined(FIELD_DIRT)
  vec3 mk = vec3(1.0, 0.0, 0.0);
#else
  vec2 mu = (p - uMaskBox.xy) / uMaskBox.zw;
  vec3 mk = texture2D(uMask, vec2(mu.x, 1.0 - mu.y)).rgb;
#endif
  float dirtSum = clamp(mk.r + mk.g, 0.0, 1.0);
  bool onGrass = dirtSum < 0.995, onDirt = dirtSum > 0.005;
  bool inner = abs(p.x) + abs(p.y + 19.396) < 19.6;
  int zone = inner ? 1 : abs(p.x) < -p.y ? 0 : 2;

  // 잔디: 내야는 더 짧고 촘촘하게
  float gs = (inner ? 0.62 : 0.5) * uDensity;
  vec3 gd = vec3(1.0), grass = vec3(0.0);
  float blade = 1.0;
  vec2 lean = vec2(0.0);
  vec4 mow = zone == 0 ? uMow[0] : zone == 1 ? uMow[1] : uMow[2];
  if (onGrass) {
  gd = fDetail(uGrassC, uv * gs, gx * gs, gy * gs, k) / ${vec(PBR_MEAN.grass)};
  blade = dot(gd, vec3(0.333));
  float uneven = zone == 0 ? uUneven.x : zone == 1 ? uUneven.y : uUneven.z;
  float shade = fMow(p, v, mow, uneven, px, lean);
  grass = inner ? uInfieldTint : uGrassTint;
  // 천연잔디의 색 얼룩: 마른 쪽은 누렇게, 우거진 쪽은 짙게 (인조잔디는 거의 고름)
  float nat = 1.0 - uTurf * 0.85;
  grass *= mix(vec3(1.0), mix(vec3(0.9, 0.95, 0.9), vec3(1.11, 1.04, 0.92), big), nat);
  grass *= 1.0 + (mid - 0.5) * 0.12 * nat;
  grass *= mix(vec3(1.0), gd, inner ? 0.72 : 0.85);
  grass *= 1.0 + mow.w * shade;
  if (uTurf > 0.5) {
    // 인조잔디: 고무 충전재 알갱이와 4.57m 폭 두루마리 이음선
    float near = 1.0 - smoothstep(0.008, 0.03, px);
    grass *= 1.0 - 0.45 * near * step(0.8, fHash(floor(p * 90.0)));
    float seam = abs(fract(p.x / 4.57) - 0.5) * 4.57;
    grass *= 1.0 - 0.1 * (1.0 - smoothstep(0.012, 0.03 + px, seam)) * clamp(0.03 / px, 0.0, 1.0);
    grass *= 1.0 + 0.025 * (step(0.5, fract(p.x / 9.14)) - 0.5);
  }
  }

  // 흙
  vec3 dirt = vec3(0.0);
  vec2 dent = vec2(0.0);
  if (onDirt) {
  vec3 dd = fDetail(uDirtC, uv * 0.4, gx * 0.4, gy * 0.4, k) / ${vec(PBR_MEAN.dirt)};
  dirt = mix(uDirtTint, uTrackTint, mk.g / max(mk.r + mk.g, 0.001));
  dirt *= mix(vec3(1.0), dd, mix(0.9, 0.35, smoothstep(0.02, 0.12, px))); // 멀리서는 되풀이되는 얼룩을 줄임
  dirt *= 0.9 + 0.2 * big + 0.1 * (mid - 0.5);
#if FIELD_TIER > 1
  // 스파이크 자국: 마운드·타석·베이스 주변에 많고 그 밖에는 드묾
  if (dirtSum > 0.4 && px < 0.05) {
    float busy = max(1.0 - length(p) / 4.0, 1.0 - length(p - vec2(0.0, -18.0)) / 3.0);
    busy = max(busy, 1.0 - min(length(vec2(abs(p.x) - 19.4, p.y + 19.4)), length(p - vec2(0.0, -38.8))) / 5.0);
    vec2 g = p * 4.6, id = floor(g);
    if (fHash(id + 11.0) < 0.05 + 0.34 * max(busy, 0.0)) {
      float a = fHash(id) * 6.283;
      vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * (fract(g) - 0.5 - (vec2(fHash(id + 3.0), fHash(id + 5.0)) - 0.5) * 0.25);
      float e = length(q * vec2(2.6, 5.4));
      float inside = 1.0 - smoothstep(0.2, 1.0, e);
      dirt *= 1.0 - 0.13 * inside * (1.0 - smoothstep(0.02, 0.05, px));
      dent = q * inside * 1.6;
    }
  }
#endif
  }

  // 경계: 잎 높이에 따라 들쭉날쭉하게 섞고, 잔디 턱 밑은 살짝 그늘지게
  float d;
#if defined(FIELD_GRASS)
  d = 0.0;
#elif defined(FIELD_DIRT)
  d = 1.0;
#else
  float soft = max(0.16, min(px * 4.0, 0.45));
  float edge = 4.0 * dirtSum * (1.0 - dirtSum);
  float ragged = edge > 0.02 ? (fNoise(p * 5.0) - 0.5) * 0.4 : 0.0;
  d = smoothstep(0.5 - soft, 0.5 + soft, dirtSum + ((1.0 - blade) * 0.32 + ragged) * edge);
#endif
  vec3 c = mix(grass, dirt, d) * (1.0 - 0.22 * 4.0 * d * (1.0 - d));
  c = mix(c, vec3(0.78, 0.79, 0.75) * mix(1.0, blade, 0.35), clamp(mk.b * 1.3, 0.0, 1.0));
  gRough = mix(mix(0.93, 0.74, uTurf), 0.96, d);
#if FIELD_TIER > 0
  // 화면 한 점이 7cm 를 넘게 덮는 먼 곳은 굴곡이 보이지 않으므로 읽지 않음
  vec2 n = vec2(0.0);
  float fine = 1.0 - smoothstep(0.035, 0.07, px);
  if (fine > 0.0) {
    if (d < 0.5) n = fBump(uGrassN, uv * gs, gx * gs, gy * gs, k) * (inner ? 0.55 : 0.75) * (1.0 - uTurf * 0.35);
    else n = fBump(uDirtN, uv * 0.4, gx * 0.4, gy * 0.4, k) * 0.8 + vec2(dent.x, -dent.y);
    n *= fine;
  }
  // 누운 잎은 표면 전체가 그쪽으로 기운 것처럼 빛을 받음
  gTilt = vec3(n.x, 0.0, -n.y) + vec3(lean.x, 0.0, lean.y) * (mow.w * 0.94) * (1.0 - d);
#endif
#if FIELD_TIER > 1
  if (fine > 0.0) {
    vec2 orm = d < 0.5 ? textureGrad(uGrassO, uv * gs, gx * gs, gy * gs).rg : textureGrad(uDirtO, uv * 0.4, gx * 0.4, gy * 0.4).rg;
    c *= mix(1.0, orm.r, 0.45 * fine);
    gRough = clamp(gRough * mix(1.0, mix(0.88, 1.08, orm.g), fine), 0.0, 1.0);
  }
#endif
  float wet = uWet * mix(0.55, 1.0, d);
  c *= 1.0 - 0.32 * wet;
  // 잔디는 덜 번들거리게 (야간 조명에서 전체가 허옇게 뜨지 않도록)
  gRough -= mix(0.12, 0.38, d) * wet;
  if (wet > 0.0) {
    // 물이 고인 자리: 흙의 낮은 곳과 잔디의 큰 얼룩. 비스듬히 볼수록 하늘이 비침
    float pool = smoothstep(0.56, 0.72, mix(mid, big, 0.45)) * mix(0.35, 1.0, d) * wet;
    c *= 1.0 - 0.3 * pool;
    gRough = mix(gRough, 0.12, pool);
    float graze = 1.0 - clamp(-toP.y / max(length(toP), 0.001), 0.0, 1.0);
    gShine = (0.05 + 0.55 * pow(graze, 4.0)) * (0.22 * wet + 0.78 * pool);
    // 고인 물에만 생기는 빗방울 물결: 표면이 살짝 기울어 비친 하늘이 흔들림
    float near = 1.0 - smoothstep(22.0, 40.0, length(toP));
    if (pool * near > 0.05) {
      vec2 q = p / 0.34, cell = floor(q);
      float at = uTime * 1.6 + fHash(cell) * 9.0, turn = floor(at), life = fract(at);
      vec2 o = (fract(q) - 0.3 - 0.4 * vec2(fHash(cell + turn), fHash(cell - turn + 7.0))) * 0.34;
      float dist = length(o), w = (dist - life * 0.13) * 150.0;
      float ring = sin(w) * exp(-w * w * 0.12) * (1.0 - life) * (1.0 - life) * pool * near;
      gTilt += vec3(o.x, 0.0, o.y) / max(dist, 0.004) * ring * 0.3;
      gShine *= 1.0 + 0.35 * ring;
    }
  }
  // 흘러가는 구름의 그림자
  if (uCloud.z > 0.0) c *= 1.0 - uCloud.z * smoothstep(0.42, 0.72, texture2D(uBlob, (p + uCloud.xy) / 520.0).r);
  diffuseColor.rgb = c;
}
`;

const TIER = { low: 0, medium: 1, high: 2 } as const;
const live = new Set<THREE.MeshStandardMaterial>();
onPbrTier((t) =>
  live.forEach((m) => {
    m.defines!.FIELD_TIER = TIER[t];
    m.needsUpdate = true;
  })
);

/** kind: field = 마스크로 나눈 게임 그라운드, grass·dirt = 한 가지로 채움 */
export function fieldMaterial(kind: 'field' | 'grass' | 'dirt'): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  m.defines = { ...m.defines, FIELD_TIER: TIER[pbrTier()] };
  if (kind !== 'field') m.defines[kind === 'grass' ? 'FIELD_GRASS' : 'FIELD_DIRT'] = '';
  const maps = {
    uGrassC: pbrTexture('grass', 'c'),
    uGrassN: pbrTexture('grass', 'n'),
    uGrassO: pbrTexture('grass', 'orm'),
    uDirtC: pbrTexture('dirt', 'c'),
    uDirtN: pbrTexture('dirt', 'n'),
    uDirtO: pbrTexture('dirt', 'orm'),
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, shared, maps);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', VERT_PARS).replace('#include <project_vertex>', VERT);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', PARS)
      .replace('#include <map_fragment>', MAP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vFieldN) + gTilt, 0.0)).xyz);')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uSkyC * 0.8, clamp(gShine, 0.0, 0.75));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'kpb-field';
  live.add(m);
  m.addEventListener('dispose', () => live.delete(m));
  return m;
}
