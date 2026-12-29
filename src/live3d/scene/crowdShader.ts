/**
 * 3D 중계 — 관중 셰이더 (정점 애니메이션 텍스처 재생 · 개인별 동작 고르기 · 옷과 얼굴)
 *
 * 세 단계(정밀·저폴리·빌보드)가 같은 '동작 고르기' 식을 쓰므로, 거리가 바뀌어도 같은 사람이 같은 동작을 이어 간다.
 */
import * as THREE from 'three';
import { CLIPS, clipIndex, VAT_FRAMES } from './crowdPoses';

const C = (n: Parameters<typeof clipIndex>[0]) => `${clipIndex(n)}`;

export interface CrowdUniforms {
  [k: string]: THREE.IUniform;
  uTime: { value: number };
  /** 반응 (종류, 시작 시각, 지속 시간, 세기): 홈 직전 · 홈 지금 · 원정 직전 · 원정 지금 */
  uReact: { value: THREE.Vector4[] };
  /** 응원단 구호에 맞춰 응원하는 정도 (홈, 원정) */
  uChant: { value: THREE.Vector2 };
  uHome: { value: THREE.Color };
  uAway: { value: THREE.Color };
}
export function createCrowdUniforms(): CrowdUniforms {
  return {
    uTime: { value: 0 },
    uReact: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
    uChant: { value: new THREE.Vector2() },
    uHome: { value: new THREE.Color() },
    uAway: { value: new THREE.Color() },
  };
}

/**
 * 인스턴스 속성 aLook = (사람 번호, 진영, 체형, 응원석 1 + 맨 앞줄 2)
 * 진영: 1 홈 · -1 원정 · 0 중립
 */
export const CROWD_LOGIC = /* glsl */ `
uniform float uTime;
uniform vec4 uReact[4];
uniform vec2 uChant;
uniform vec3 uHome;
uniform vec3 uAway;
attribute vec4 aLook;
attribute vec3 aTrim;
const float CLIP_SEC[${CLIPS.length}] = float[${CLIPS.length}](${CLIPS.map((c) => c.sec.toFixed(2)).join(', ')});
float hash1(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
float inCheer() { return mod(aLook.w, 2.0); }
// 응원 도구: 막대풍선 · 타월 · 모자 · 긴 소매 · 반바지
bool hasStick() { return aLook.y != 0.0 && hash1(aLook.x * 3.1 + 1.3) < mix(0.24, 0.5, inCheer()); }
bool hasTowel() { return !hasStick() && aLook.y != 0.0 && hash1(aLook.x * 4.7 + 2.9) < 0.2; }
bool hasCap() { float h = hash1(aLook.x * 2.3 + 9.7); return aLook.y != 0.0 ? h < 0.42 : h < 0.14; }
int baseClip(float slot) {
  float h = hash1(aLook.x * 1.37 + slot * 7.77);
  return h < 0.36 ? ${C('sit')} : h < 0.56 ? ${C('sit_look')} : h < 0.72 ? ${C('sit_lean')} : h < 0.85 ? ${C('sit_eat')} : h < 0.93 ? ${C('sit')} : ${C('stand')};
}
int chantClip() {
  float h = hash1(aLook.x * 5.3 + 0.7);
  bool up = h < mix(0.3, 0.8, inCheer());
  if (hasStick()) return up ? ${C('stand_stick')} : ${C('sit_stick')};
  if (hasTowel() && up) return ${C('stand_towel')};
  return up ? ${C('stand_clap')} : ${C('sit_clap')};
}
int reactClip(float kind) {
  float h = hash1(aLook.x * 6.1 + kind * 3.3);
  if (kind > 3.5) return ${C('sit_sigh')};
  if (kind > 2.5) return h < 0.35 ? ${C('stand_clap')} : ${C('sit_clap')};
  if (kind > 1.5) return hasTowel() ? ${C('stand_towel')} : hasStick() && h < 0.6 ? ${C('stand_stick')} : h < 0.42 ? ${C('stand_jump')} : h < 0.85 ? ${C('stand_cheer')} : ${C('stand_clap')};
  return hasStick() ? (h < 0.6 ? ${C('stand_stick')} : ${C('sit_stick')}) : hasTowel() ? ${C('stand_towel')} : h < 0.34 ? ${C('stand_cheer')} : h < 0.66 ? ${C('stand_clap')} : h < 0.8 ? ${C('sit_cheer')} : ${C('sit_clap')};
}
/** 지금 동작 a → b 로 k 만큼 넘어가는 중 */
void crowdAction(out int a, out int b, out float k) {
  float id = aLook.x;
  float h1 = hash1(id + 0.37);
  float h2 = hash1(id * 1.7 + 4.1);
  float slotT = uTime / (17.0 + 9.0 * h2) + h1 * 40.0;
  float slot = floor(slotT);
  a = baseClip(slot);
  b = baseClip(slot + 1.0);
  k = smoothstep(0.975, 1.0, slotT - slot);
  // 응원단 구호: 사람마다 따라 시작하는 때가 다름
  float amount = aLook.y > 0.0 ? uChant.x : aLook.y < 0.0 ? uChant.y : 0.0;
  float join = mix(0.62, 0.95, inCheer());
  float c = h2 < join ? smoothstep(h1 * 0.94, h1 * 0.94 + 0.05, amount) : 0.0;
  if (c > 0.0) { if (k > 0.5) a = b; b = chantClip(); k = c; }
  // 플레이 결과에 대한 반응 (직전 반응이 끝나기 전에 새 반응이 와도 이어지도록 둘을 차례로)
  int at = aLook.y < 0.0 ? 2 : 0;
  for (int i = 0; i < 2; i++) {
  vec4 r = uReact[at + i];
  if (r.x < 0.5) continue;
  float share = r.x > 3.5 ? 0.42 : r.x > 2.5 ? 0.5 : r.x > 1.5 ? 0.97 : 0.78;
  if (aLook.y == 0.0) share *= r.x > 3.5 ? 0.3 : 0.55;
  if (hash1(id * 2.9 + mod(r.y, 61.0)) < share * r.w) {
    float t = uTime - r.y - h1 * 0.75;
    float dur = r.z * (0.6 + 0.8 * h2);
    float e = smoothstep(0.0, 0.32, t) * (1.0 - smoothstep(dur, dur + 0.6, t));
    if (e > 0.0) { if (k > 0.5) a = b; b = reactClip(r.x); k = e; }
  }
  }
}
bool isStand(int c) { return ${CLIPS.map((c, i) => (c.stand ? `c == ${i}` : '')).filter(Boolean).join(' || ')}; }
// 도구를 쓰지 않는 동작에서는 내려놓음
bool stickOut(int c) { return hasStick() && (c == ${C('sit_stick')} || c == ${C('stand_stick')} || c == ${C('stand_cheer')} || c == ${C('stand_jump')} || c == ${C('sit_cheer')}); }
bool towelOut(int c) { return c == ${C('stand_towel')} && hasTowel(); }
/** 동작 안에서의 위치 0~1 (사람마다 시작 시각과 빠르기가 다름) */
float crowdPhase(int c) {
  float h3 = hash1(aLook.x * 2.17 + float(c) * 1.9);
  return fract(uTime / CLIP_SEC[c] * (0.86 + 0.28 * hash1(aLook.x * 0.71 + 3.3)) + h3);
}
/** 옷 색 (머리·피부 포함) */
vec3 skinTone() { float h = hash1(aLook.x + 0.37); return h < 0.975 ? mix(vec3(0.84, 0.62, 0.49), vec3(0.62, 0.41, 0.29), h * h) : vec3(0.27, 0.15, 0.1); }
vec3 hairTone() {
  float h = hash1(aLook.x * 2.3 + 9.7);
  if (aLook.z > 4.5) return mix(vec3(0.3), vec3(0.62), h);
  return h < 0.62 ? vec3(0.018, 0.015, 0.014) : h < 0.86 ? vec3(0.06, 0.033, 0.02) : h < 0.96 ? vec3(0.16, 0.08, 0.035) : vec3(0.38, 0.24, 0.1);
}
vec3 pantsTone() {
  float h = hash1(aLook.x * 1.7 + 6.3);
  return h < 0.34 ? vec3(0.045, 0.075, 0.16) : h < 0.56 ? vec3(0.02) : h < 0.72 ? vec3(0.42, 0.36, 0.27) : h < 0.86 ? vec3(0.13, 0.14, 0.16) : vec3(0.55);
}
/** 소매 색 (음수 표시 = 구단 옷이 아닌 외출복) */
vec3 trimTone() { return abs(aTrim); }
vec3 teamTone() { return aLook.y < 0.0 ? uAway : uHome; }
vec3 capTone() { float h = hash1(aLook.x * 3.9 + 0.2); return aLook.y == 0.0 ? mix(vec3(0.03), vec3(0.5), h) : h > 0.8 ? vec3(0.85) : teamTone(); }
`;

const VAT_FETCH = /* glsl */ `
uniform highp sampler2D uVat;
vec3 unpackN(float f) {
  float a = floor(f / 4096.0);
  vec2 e = vec2(a, f - a * 4096.0) / 4095.0 * 2.0 - 1.0;
  vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y));
  if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
  return normalize(n);
}
vec3 vatAt(int clip, float phase, out vec3 n) {
  float f = phase * ${VAT_FRAMES}.0;
  int f0 = int(f) % ${VAT_FRAMES};
  vec4 a = texelFetch(uVat, ivec2(gl_VertexID, clip * ${VAT_FRAMES} + f0), 0);
  n = unpackN(a.w);
#ifdef CROWD_NEAR
  vec4 b = texelFetch(uVat, ivec2(gl_VertexID, clip * ${VAT_FRAMES} + (f0 + 1) % ${VAT_FRAMES}), 0);
  return mix(a.xyz, b.xyz, fract(f));
#else
  return a.xyz;
#endif
}
`;

/** 부위별 색: 셔츠 0 · 피부 1 · 머리 2 · 소매 3 · 바지 4 · 응원봉 5 · 모자 6 · 신발 7 · 타월 8 · 얼굴 9 · 종아리 10 · 아래팔 11 */
const PART_COLOR = /* glsl */ `
  vec3 cShirt = vec3(1.0);
  #ifdef USE_INSTANCING_COLOR
  cShirt = instanceColor;
  #endif
  vec3 cSkin = skinTone();
  bool longSleeve = hash1(aLook.x * 8.3 + 0.9) < 0.22;
  bool shorts = hash1(aLook.x * 7.1 + 5.5) < (aLook.z == 3.0 ? 0.85 : aLook.z == 4.0 ? 0.6 : 0.24);
  vCrowd = aPart < 0.5 ? cShirt
    : aPart < 1.5 ? cSkin
    : aPart < 2.5 ? hairTone()
    : aPart < 3.5 ? trimTone()
    : aPart < 4.5 ? pantsTone()
    : aPart < 5.5 ? mix(teamTone() * 1.15 + 0.03, vec3(0.9), step(0.8, hash1(aLook.x * 9.1)))
    : aPart < 6.5 ? capTone()
    : aPart < 7.5 ? mix(vec3(0.03), vec3(0.75), step(0.5, hash1(aLook.x * 5.9)))
    : aPart < 8.5 ? mix(teamTone(), vec3(0.88), step(0.72, fract(uv.x * 2.0)) )
    : aPart < 9.5 ? cSkin
    : aPart < 10.5 ? (shorts ? cSkin : pantsTone())
    : (longSleeve ? trimTone() : cSkin);
  vMark = aTrim.r < 0.0 ? cShirt : distance(aTrim, cShirt) < 0.2 ? vec3(0.86) : aTrim;
  vFace = vec4(uv, aPart < 0.5 ? 2.0 : aPart > 8.5 && aPart < 9.5 ? 1.0 : 0.0, floor(hash1(aLook.x * 6.7 + aLook.z) * 4.0) + (aLook.z == 2.0 || aLook.z == 3.0 ? 4.0 : 0.0));
`;

export function crowdMeshMaterial(uniforms: CrowdUniforms, vat: THREE.DataTexture, face: THREE.Texture | null, near: boolean, pbr: boolean): THREE.Material {
  const m = pbr ? new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86, metalness: 0 }) : new THREE.MeshLambertMaterial({ color: '#ffffff' });
  m.name = near ? 'crowd_near' : 'crowd_mid';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, { uVat: { value: vat }, uFace: { value: face } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${near ? '#define CROWD_NEAR\n' : ''}attribute float aPart;\nvarying vec3 vCrowd;\nvarying vec4 vFace;\nvarying vec3 vMark;\n${CROWD_LOGIC}${VAT_FETCH}`)
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `
        int cA; int cB; float cK;
        crowdAction(cA, cB, cK);
        vec3 objectNormal;
        vec3 crowdPos = vatAt(cK > 0.5 ? cB : cA, crowdPhase(cK > 0.5 ? cB : cA), objectNormal);
        if (cK > 0.001 && cK < 0.999) {
          vec3 nn;
          vec3 other = vatAt(cK > 0.5 ? cA : cB, crowdPhase(cK > 0.5 ? cA : cB), nn);
          crowdPos = cK > 0.5 ? mix(other, crowdPos, cK) : mix(crowdPos, other, cK);
        }
        // 맨 앞줄: 앉으면 발을 의자 밑으로 당기고, 서면 뒤로 붙어 앞 담장을 뚫지 않음
        if (aLook.w > 1.5) {
          if (isStand(cK > 0.5 ? cB : cA)) crowdPos.z -= 0.2;
          else if ((aPart > 6.5 && aPart < 7.5) || (aPart > 9.5 && aPart < 10.5)) crowdPos.z -= 0.36 * clamp((0.06 - crowdPos.y) / 0.36, 0.0, 1.15);
        }
        // 쓰지 않는 응원 도구·모자는 한 점으로 접음
        if ((aPart > 4.5 && aPart < 5.5 && !stickOut(cK > 0.5 ? cB : cA)) || (aPart > 7.5 && aPart < 8.5 && !towelOut(cK > 0.5 ? cB : cA)) || (aPart > 5.5 && aPart < 6.5 && !hasCap())) crowdPos = vec3(0.0, 0.25, 0.0);
        ${PART_COLOR}`
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = crowdPos;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCrowd;\nvarying vec4 vFace;\nvarying vec3 vMark;\nuniform sampler2D uFace;')
      .replace(
        '#include <color_fragment>',
        face
          ? /* glsl */ `#include <color_fragment>
        diffuseColor.rgb = vCrowd;
        if (vFace.z > 1.5) {
          // 유니폼: 앞 = 가슴 글자와 단추 줄 · 뒤 = 등번호
          bool back = vFace.y > 1.5;
          vec2 q = back ? vec2((0.76 - vFace.x) / 0.52, (vFace.y - 2.3) / 0.46) : vec2((vFace.x - 0.14) / 0.72, (vFace.y - 0.5) / 0.26);
          if (q.x > 0.02 && q.x < 0.98 && q.y > 0.02 && q.y < 0.98) {
            float cell = mod(floor(vFace.w + 0.5), 4.0);
            float ink = 1.0 - textureGrad(uFace, (vec2(cell, back ? 0.0 : 1.0) + q) * vec2(0.25), dFdx(vFace.xy) * 0.35, dFdy(vFace.xy) * 0.5).r;
            diffuseColor.rgb = mix(diffuseColor.rgb, vMark, ink);
          }
          if (!back && abs(vFace.x - 0.5) < 0.012) diffuseColor.rgb *= 0.72;
        } else if (vFace.z > 0.5) {
          vec2 q = clamp(vFace.xy, 0.01, 0.99);
          float cell = floor(vFace.w + 0.5);
          diffuseColor.rgb *= textureGrad(uFace, (vec2(mod(cell, 4.0), 3.0 - floor(cell / 4.0)) + q) * 0.25, dFdx(vFace.xy) * 0.25, dFdy(vFace.xy) * 0.25).rgb;
        }`
          : '#include <color_fragment>\ndiffuseColor.rgb = vCrowd;'
      );
  };
  m.customProgramCacheKey = () => `kpb-crowd-v6-${near ? 'n' : 'm'}${pbr ? 'p' : 'l'}${face ? 'f' : ''}`;
  return m;
}

/** 얼굴 여덟 가지 (피부색에 곱하는 그림: 눈·눈썹·입·볼·안경·수염) — 앞 네 칸 남성 · 뒤 네 칸 여성 */
export function faceAtlas(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8; i++) {
    const ox = (i % 4) * 128;
    const oy = Math.floor(i / 4) * 128;
    const woman = i >= 4;
    const X = (u: number) => ox + u * 128;
    const Y = (v: number) => oy + (1 - v) * 128;
    const dot = (u: number, v: number, rx: number, ry: number, color: string) => {
      g.fillStyle = color;
      g.beginPath();
      g.ellipse(X(u), Y(v), rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    };
    // 눈구멍 그늘 · 볼
    for (const e of [-1, 1]) {
      dot(0.5 + e * 0.17, 0.5, 13, 8, 'rgba(120,80,70,0.28)');
      dot(0.5 + e * 0.22, 0.34, 12, 8, woman ? 'rgba(235,120,110,0.28)' : 'rgba(215,120,100,0.14)');
      dot(0.5 + e * 0.165, 0.485, 8.5, woman ? 4.6 : 3.8, '#fbf7f2');
      dot(0.5 + e * 0.165, 0.485, 4.2, 4.6, '#1d1410');
      g.strokeStyle = woman ? '#2a1c18' : '#241a16';
      g.lineWidth = woman ? 2.6 : 1.8;
      g.beginPath();
      g.moveTo(X(0.5 + e * 0.095), Y(0.495));
      g.quadraticCurveTo(X(0.5 + e * 0.165), Y(0.545), X(0.5 + e * 0.24), Y(0.5));
      g.stroke();
      g.lineWidth = woman ? 2.4 : 4.2;
      g.strokeStyle = 'rgba(40,28,22,0.85)';
      g.beginPath();
      g.moveTo(X(0.5 + e * 0.09), Y(0.585 + (i % 2) * 0.01));
      g.quadraticCurveTo(X(0.5 + e * 0.17), Y(0.63), X(0.5 + e * 0.26), Y(0.585));
      g.stroke();
    }
    // 코 그늘 · 입
    dot(0.5, 0.345, 7, 2.6, 'rgba(120,70,60,0.4)');
    g.strokeStyle = woman ? '#b3343c' : '#8f4a44';
    g.lineWidth = woman ? 4.6 : 3.4;
    g.beginPath();
    const smile = i % 3 === 0 ? 0.035 : i % 3 === 1 ? 0.015 : 0;
    g.moveTo(X(0.405), Y(0.215 + smile));
    g.quadraticCurveTo(X(0.5), Y(0.2 - smile), X(0.595), Y(0.215 + smile));
    g.stroke();
    if (i === 1 || i === 6) {
      // 안경
      g.strokeStyle = '#23262b';
      g.lineWidth = 2.6;
      for (const e of [-1, 1]) {
        g.beginPath();
        g.ellipse(X(0.5 + e * 0.17), Y(0.485), 13.5, 11, 0, 0, Math.PI * 2);
        g.stroke();
      }
      g.beginPath();
      g.moveTo(X(0.435), Y(0.49));
      g.lineTo(X(0.565), Y(0.49));
      g.stroke();
    }
    if (i === 3) {
      // 수염 자국
      g.fillStyle = 'rgba(70,55,50,0.3)';
      g.beginPath();
      g.ellipse(X(0.5), Y(0.17), 26, 22, 0, 0, Math.PI * 2);
      g.fill();
      dot(0.5, 0.215, 11, 3.4, '#a5605a');
    }
  }
  // 유니폼 가슴 글자 · 등번호 (가상 · 흰 바탕에 검정 = 글자 자리)
  g.fillStyle = '#000';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  ['KPB', 'FIGHT', 'WIN', 'VICTORY'].forEach((w, i) => {
    g.font = `italic 900 ${Math.min(74, 210 / w.length)}px "Arial Black", Arial`;
    g.fillText(w, i * 128 + 64, 320, 116);
  });
  ['7', '10', '27', '51'].forEach((w, i) => {
    g.font = '900 108px "Arial Black", Arial';
    g.fillText(w, i * 128 + 64, 452, 112);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
