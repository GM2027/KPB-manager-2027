/**
 * 3D 중계 — 모듈형 유니폼 재질 (상의·하의·모자)
 *
 * 무늬를 모델의 기본 자세 좌표(m)로 셰이더에서 직접 그린다. 옷 메시는 스켈레톤을 따라 움직이고 무늬 좌표는
 * 기본 자세에 고정되므로 어떤 동작에서도 옷에 붙어 있다. 글자·로고만 작은 캔버스 텍스처로 올린다.
 */
import * as THREE from 'three';
import { resolvePublicAssetUrl } from '../../utils/assetUrl';
import type { UniformKit } from '../uniformKit';
import { air } from './air';
import { backLettering, disposeLettering, loadLetterAtlas, paintNumber } from './lettering';

/** 옷감 바탕 (R = 신발 영역, G = 속티·벨트·신발 어두운 부분, B = 신발 명암) */
const CLOTH_URL = '/live3d/uniforms/athlete_cloth.jpg';

// 글자·로고 영역 (기본 자세, m)
const BACK = { x: 0.155, y0: 1.115, y1: 1.4 };
const CHEST = { x: 0.15, y0: 1.055, y1: 1.285 };
const CAP = { x: 0.032, y0: 1.622, y1: 1.686 };
const SLEEVE = { cx: 0.226, cy: 1.238, cz: -0.064, dx: 0.369, dy: -0.929, size: 0.078 };

let cloth: THREE.Texture | null = null;
function clothTexture(): THREE.Texture {
  if (!cloth) {
    cloth = new THREE.TextureLoader().load(resolvePublicAssetUrl(CLOTH_URL));
    cloth.flipY = false;
    cloth.anisotropy = 4;
  }
  return cloth;
}
let blank: THREE.DataTexture | null = null;
function blankTexture(): THREE.Texture {
  if (!blank) {
    blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    blank.needsUpdate = true;
  }
  return blank;
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture | null {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d');
  if (!g) return null;
  draw(g);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

const BLOCK_FONT = '"Arial Black","Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
const SCRIPT_FONT = '"Brush Script MT","Segoe Script","Snell Roundhand",cursive';

/** 가슴 글자 + 왼쪽 아래 작은 앞 번호 */
function makeChestDecal(word: NonNullable<UniformKit['design']['word']>, num: number | null, ink: { fill: string; stroke: string }): THREE.CanvasTexture | null {
  const W = 640;
  const H = Math.round((W * (CHEST.y1 - CHEST.y0)) / (2 * CHEST.x));
  return canvasTexture(W, H, (g) => {
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const script = word.style === 'script';
    const chars = Array.from(word.text);
    let size = script ? 190 : 118;
    const font = () => (g.font = script ? `italic 700 ${size}px ${SCRIPT_FONT}` : `900 ${size}px ${BLOCK_FONT}`);
    font();
    const maxW = W * (script ? 0.86 : 0.94);
    const w0 = g.measureText(word.text).width;
    if (w0 > maxW) {
      size = (size * maxW) / w0;
      font();
    }
    const paint = (text: string, x: number, y: number) => {
      g.lineWidth = Math.max(9, size * 0.14);
      g.strokeStyle = word.stroke;
      g.strokeText(text, x, y);
    };
    const fill = (text: string, x: number, y: number) => {
      g.fillStyle = word.fill;
      g.fillText(text, x, y);
    };
    const cy = H * 0.27;
    if (word.style === 'arch') {
      // 글자마다 위치·기울기를 달리해 완만한 아치로 (외곽선을 모두 먼저 그려 겹침 방지)
      const widths = chars.map((c) => g.measureText(c).width);
      const total = widths.reduce((a, b) => a + b, 0);
      const R = W * 1.05;
      g.textAlign = 'center';
      for (const pass of [paint, fill]) {
        let x = -total / 2;
        chars.forEach((c, i) => {
          const a = (x + widths[i] / 2) / R;
          g.save();
          g.translate(W / 2 + Math.sin(a) * R, cy - 12 + (1 - Math.cos(a)) * R);
          g.rotate(a);
          pass(c, 0, 0);
          g.restore();
          x += widths[i];
        });
      }
    } else {
      g.save();
      g.textAlign = 'center';
      g.translate(W / 2, cy);
      if (script) {
        g.rotate(-0.09);
        // 필기체 아래 꼬리 밑줄
        const w = Math.min(maxW, w0) / 2;
        g.beginPath();
        g.moveTo(w * 0.98, size * 0.3);
        g.quadraticCurveTo(0, size * 0.42, -w * 0.72, size * 0.62);
        g.quadraticCurveTo(-w * 0.1, size * 0.56, w * 0.98, size * 0.3);
        g.lineWidth = 9;
        g.strokeStyle = word.stroke;
        g.stroke();
        g.fillStyle = word.fill;
        g.fill();
      }
      paint(word.text, 0, 0);
      fill(word.text, 0, 0);
      g.restore();
    }
    if (num != null) {
      // 입은 사람 왼쪽 배 (화면 오른쪽) — 등번호와 같은 자수 숫자
      paintNumber(g, num, W * 0.76, H * 0.77, 88, ink.fill, ink.stroke);
    }
  });
}

/** 모자 앞 글자 (구단별 1장 공유) */
const capCache = new Map<string, THREE.Texture | null>();
function capMarkTexture(m: UniformKit['design']['capMark']): THREE.Texture | null {
  if (!m.text) return null;
  const key = `${m.text}|${m.fill}|${m.stroke}`;
  if (!capCache.has(key)) {
    capCache.set(
      key,
      canvasTexture(192, 192, (g) => {
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.lineJoin = 'round';
        g.font = `900 150px Georgia,"Times New Roman","Malgun Gothic",serif`;
        g.lineWidth = 20;
        g.strokeStyle = m.stroke;
        g.strokeText(m.text, 96, 100);
        g.fillStyle = m.fill;
        g.fillText(m.text, 96, 100);
      })
    );
  }
  return capCache.get(key) ?? null;
}

/** 구단 로고 → 정사각 투명 텍스처 (구단별 1장 공유). 앞 주소가 안 열리면 다음 주소, 모두 실패하면 null */
const logoCache = new Map<string, Promise<THREE.Texture | null>>();
function logoTexture(urls: string[]): Promise<THREE.Texture | null> {
  const key = urls.join('|');
  let p = logoCache.get(key);
  if (!p) {
    p = (async () => {
      for (const u of urls) {
        const img = await new Promise<HTMLImageElement | null>((res) => {
          const el = new Image();
          el.crossOrigin = 'anonymous';
          el.onload = () => res(el);
          el.onerror = () => res(null);
          el.src = resolvePublicAssetUrl(u);
        });
        if (!img) continue;
        const S = 256;
        const w = img.naturalWidth || S;
        const h = img.naturalHeight || S;
        const k = (S - 8) / Math.max(w, h);
        return canvasTexture(S, S, (g) => g.drawImage(img, (S - w * k) / 2, (S - h * k) / 2, w * k, h * k));
      }
      return null;
    })().catch(() => null);
    logoCache.set(key, p);
  }
  return p;
}

export function disposeUniformTextures(): void {
  disposeLettering();
  for (const p of logoCache.values()) p.then((t) => t?.dispose()).catch(() => undefined);
  logoCache.clear();
  for (const t of capCache.values()) t?.dispose();
  capCache.clear();
  cloth?.dispose();
  cloth = null;
  blank?.dispose();
  blank = null;
}

const f = (n: number) => n.toFixed(4);
const FRAG_PARS = /* glsl */ `#include <common>
uniform float uPart, uPin, uCuff, uPiping, uPantStripe;
uniform vec3 uShirt, uSleeve, uPants, uPinC, uTrim, uTrim2, uUnder, uBelt, uShoe, uCap, uBill, uInk, uInkEdge;
uniform sampler2D uBack, uChest, uCapMark, uLogo;
varying vec3 vRestPos;
varying vec3 vRestN;
varying vec2 vRawUv;
// 부드러운 가장자리의 띠: |d| < w 이면 1
// 자수 글자: xy = 표면 기울기, z = 덮음, w = 테두리 실
vec4 gLetter = vec4(0.0);
float band(float d, float w) { float a = max(fwidth(d), 0.0003); return 1.0 - smoothstep(w - a, w + a, abs(d)); }
vec4 decal(sampler2D t, vec2 uv) { return all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0))) ? texture2D(t, uv) : vec4(0.0); }
`;
const FRAG_MAP = /* glsl */ `
gLetter = vec4(0.0);
{
  vec3 p = vRestPos;
  vec3 n = normalize(vRestN);
  float side = p.x < 0.0 ? -1.0 : 1.0;
  float ax = abs(p.x);
  vec3 c;
  float shade = 1.0;
  if (uPart < 1.5) {
    vec3 cl = texture2D(map, vMapUv).rgb;
    float dark = smoothstep(0.35, 0.65, cl.g);
    if (uPart < 0.5) {
      // ── 상의 ──
      vec3 A = vec3(0.191, 1.325, -0.063);
      vec3 D = vec3(0.3693, -0.9292, -0.0117);
      vec3 q = vec3(ax, p.y, p.z) - A;
      float al = dot(q, D);
      vec3 rad = q - D * al;
      // 팔 구멍 선 (배색 소매는 목으로 올라가는 래글런 선)
      float setIn = ax - (0.166 + (1.40 - p.y) * 0.075);
      float raglan = ax - (0.072 + (1.445 - p.y) * 0.44);
      bool contrast = distance(uShirt, uSleeve) > 0.02;
      float hole = contrast ? raglan : setIn;
      float inSleeve = p.y > 1.10 ? smoothstep(-0.0006, 0.0006, hole) : (al > 0.02 && ax > 0.2 ? 1.0 : 0.0);
      c = mix(uShirt, uSleeve, inSleeve);
      if (uPin > 0.5) {
        float torso = atan(p.x, p.z + 0.045) * 0.155;
        float arm = atan(rad.z, dot(rad, vec3(0.9292, 0.3693, 0.0))) * 0.07;
        float s = mix(torso, arm, step(0.5, inSleeve));
        float px = length(fwidth(p.xz)) * 0.7;
        float d = abs(fract(s / 0.0195 + 0.5) - 0.5) * 0.0195;
        float w = 0.0009;
        c = mix(c, uPinC, (1.0 - smoothstep(w, w + max(px, 0.0004), d)) * clamp(w * 2.6 / max(px, 0.0004), 0.25, 1.0));
      }
      shade *= 1.0 - 0.16 * band(hole, 0.0009) * step(1.12, p.y);
      // 소매 끝 줄
      if (uCuff > 0.5) {
        c = mix(c, uTrim, band(al - 0.197, 0.0062) * step(0.2, ax));
        if (uCuff > 1.5) c = mix(c, uTrim2, band(al - 0.1845, 0.0032) * step(0.2, ax));
      }
      // V 옷깃 (앞) · 뒤 옷깃
      float front = step(-0.03, p.z);
      float v = p.y - (1.350 + 1.32 * ax);
      if (front > 0.5 && ax < 0.10) {
        c = mix(c, uTrim, band(v + 0.0085, 0.0062));
        c = mix(c, uTrim2, band(v + 0.0195, 0.0026));
      }
      // 앞단: 봉제선·단추·파이핑
      if (n.z > 0.05 && v < -0.012) {
        if (uPiping > 0.5) c = mix(c, uTrim, band(ax - 0.0185, 0.0022));
        else shade *= 1.0 - 0.13 * band(p.x + 0.0135, 0.0007);
        float by = mod(p.y - 0.985, 0.072) - 0.036;
        float r = length(vec2(p.x, by));
        c = mix(c, mix(uShirt, vec3(1.0), 0.55), 1.0 - smoothstep(0.0044, 0.0052, r));
        shade *= 1.0 - 0.32 * band(r - 0.0050, 0.0007);
      }
      // 가슴 글자·앞 번호
      if (n.z > 0.12) {
        vec4 t = decal(uChest, vec2((p.x + ${f(CHEST.x)}) / ${f(2 * CHEST.x)}, (p.y - ${f(CHEST.y0)}) / ${f(CHEST.y1 - CHEST.y0)}));
        c = mix(c, t.rgb, t.a);
      }
      // 등 이름·번호
      if (n.z < -0.25) {
        vec4 t = decal(uBack, vec2((${f(BACK.x)} - p.x) / ${f(2 * BACK.x)}, (p.y - ${f(BACK.y0)}) / ${f(BACK.y1 - BACK.y0)}));
        c = mix(c, mix(uInk, uInkEdge, t.r), t.a);
        gLetter = vec4((t.gb * 2.0 - 1.0) * t.a, t.a, t.r);
      }
      // 양 소매 구단 로고
      if (dot(vec2(n.x * side, n.y), vec2(${f(-SLEEVE.dy)}, ${f(SLEEVE.dx)})) > 0.4 && ax > 0.17) {
        vec2 sl = vec2(ax - ${f(SLEEVE.cx)}, p.y - ${f(SLEEVE.cy)});
        vec4 t = decal(uLogo, vec2(0.5 - side * (p.z - (${f(SLEEVE.cz)})) / ${f(SLEEVE.size)}, 0.5 - dot(sl, vec2(${f(SLEEVE.dx)}, ${f(SLEEVE.dy)})) / ${f(SLEEVE.size)}));
        c = mix(c, t.rgb, t.a);
      }
      c = mix(c, uUnder, dark);
    } else {
      // ── 하의·신발 ──
      c = uPants;
      // 다리 중심선 (기본 자세에서 무릎 아래로 벌어지고 뒤로 빠짐)
      float cx = 0.096 + max(0.0, 0.74 - p.y) * 0.19;
      float cz = -0.030 - 0.053 * (1.0 - smoothstep(0.22, 0.58, p.y));
      if (uPin > 0.5) {
        float s = p.y > 0.83 ? atan(p.x, p.z + 0.03) * 0.15 : atan(ax - cx, p.z - cz) * 0.078;
        float px = length(fwidth(p.xz)) * 0.7;
        float d = abs(fract(s / 0.0195 + 0.5) - 0.5) * 0.0195;
        c = mix(c, uPinC, (1.0 - smoothstep(0.0009, 0.0009 + max(px, 0.0004), d)) * clamp(0.0023 / max(px, 0.0004), 0.25, 1.0));
      }
      if (uPantStripe > 0.5 && ax - cx > 0.012 && p.y < 0.965) {
        float zc = cz;
        c = mix(c, uTrim, band(p.z - zc, 0.0075));
        c = mix(c, uTrim2, band(abs(p.z - zc) - 0.0125, 0.0018));
      }
      float shoe = smoothstep(0.35, 0.65, cl.r);
      vec3 sc = mix(vec3(cl.b), uShoe * (0.45 + cl.b * 1.1), dark);
      c = mix(mix(c, uBelt, dark), sc, shoe);
    }
  } else {
    // ── 모자 ── (vRawUv.y: 0~1 돔, 1.25 꼭지, 2~3 챙 윗면, 4~5 챙 아랫면)
    float k = vRawUv.y;
    if (k < 1.1) {
      c = uCap;
      float seam = (fract(vRawUv.x * 6.0) - 0.5) / 6.0 * 0.62;
      float cr = max(0.05, 1.0 - k);
      shade *= 1.0 - 0.2 * band(seam * cr, 0.0008) ;
      float ey = length(vec2((fract(vRawUv.x * 6.0 + 0.5) - 0.5) / 6.0 * 0.62 * cr, (k - 0.62) * 0.1));
      shade *= 1.0 - 0.45 * band(ey - 0.0022, 0.0010);
      if (n.z > 0.1 && p.z > 0.0) {
        vec4 t = decal(uCapMark, vec2((p.x - 0.003 + ${f(CAP.x)}) / ${f(2 * CAP.x)}, (p.y - ${f(CAP.y0)}) / ${f(CAP.y1 - CAP.y0)}));
        c = mix(c, t.rgb, t.a);
      }
    } else {
      c = uBill;
      if (k > 1.9 && k < 3.5) for (int i = 1; i <= 4; i++) shade *= 1.0 - 0.1 * band((k - 2.0) - float(i) * 0.2, 0.012);
      if (k > 3.9) shade *= 0.75;
    }
  }
  diffuseColor.rgb = c * shade;
}
`;

/** 글자 표면의 굴곡 (몸에 붙은 좌표계 → 동작 중에도 옷과 함께 돎) */
const FRAG_NORMAL = /* glsl */ `#include <normal_fragment_maps>
#ifdef USE_NORMALMAP_TANGENTSPACE
{
  mat3 lt = getTangentFrame(-vViewPosition, normal, vec2(-vRestPos.x, vRestPos.y));
  if (gLetter.z > 0.0) normal = normalize(normal + (lt[0] * gLetter.x + lt[1] * gLetter.y) * 0.85);
}
#endif
`;
/** 실 광택: 테두리 실은 천보다 조금 매끈함 */
const FRAG_ROUGH = /* glsl */ `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, mix(0.78, 0.56, gLetter.w), gLetter.z);
`;

/** 옷자락: 몸판·소매 끝·바짓단이 움직임과 바람에 따라 잔물결침 (뼈대 변형 전에 적용 → 동작과 함께 움직임) */
const CLOTH = /* glsl */ `#include <begin_vertex>
vRestPos = position;
vRestN = normal;
vRawUv = uv;
if (uPart < 1.5) {
  float t = uTime * (7.0 + 5.0 * uFlap);
  float ripple = sin(position.y * 46.0 + position.x * 21.0 - t) + 0.6 * sin(position.x * 38.0 - position.z * 27.0 + t * 0.7);
  transformed += normal * ripple * (0.0007 + 0.0032 * uFlap);
}`;

export interface ModularUniform {
  /** 옷 펄럭임 0~1 (달리는 속도와 바람) */
  flap: { value: number };
  jersey: THREE.MeshStandardMaterial;
  pants: THREE.MeshStandardMaterial;
  cap: THREE.MeshStandardMaterial;
  dispose(): void;
}

/** 선수 1명분 유니폼 재질 (셰이더 프로그램은 모든 선수가 공유하고 색·글자 값만 다름) */
export function modularUniform(kit: UniformKit, normalMap: THREE.Texture | null): ModularUniform {
  const d = kit.design;
  const back = kit.back ? backLettering(kit.back.name, kit.back.number) : null;
  let chest: THREE.Texture | null = null;
  const col = (c: string) => ({ value: new THREE.Color(c) });
  const tex = (t: THREE.Texture | null) => ({ value: t ?? blankTexture() });
  const shared = {
    uPin: { value: d.pin ? 1 : 0 },
    uCuff: { value: d.cuff },
    uPiping: { value: d.piping ? 1 : 0 },
    uPantStripe: { value: d.pantStripe ? 1 : 0 },
    uShirt: col(d.shirt),
    uSleeve: col(d.sleeve),
    uPants: col(d.pants),
    uPinC: col(d.pin ?? '#ffffff'),
    uTrim: col(d.trim),
    uTrim2: col(d.trim2),
    uUnder: col(d.under),
    uBelt: col(d.belt),
    uShoe: col(d.shoe),
    uCap: col(d.cap),
    uBill: col(d.bill),
    uBack: tex(null),
    uInk: col(d.number.fill),
    uInkEdge: col(d.number.stroke),
    uChest: tex(null),
    uCapMark: tex(kit.customLogo ? null : capMarkTexture(d.capMark)),
    uLogo: tex(null),
    uTime: air.uTime,
    uFlap: { value: 0 },
  };
  let alive = true;
  back?.ready.then((t) => alive && (shared.uBack.value = t)).catch(() => undefined);
  if (d.word)
    loadLetterAtlas().then(() => {
      if (alive) chest = makeChestDecal(d.word!, kit.back?.number ?? null, d.number);
      if (chest) shared.uChest.value = chest;
    });
  if (kit.logoUrls.length)
    logoTexture(kit.logoUrls).then((t) => {
      if (!alive || !t) return;
      shared.uLogo.value = t;
      // 로고를 바꾼 구단(에디터·로스터 패치·창단)은 모자에도 그 로고
      if (kit.customLogo) shared.uCapMark.value = t;
    });
  const build = (part: number) => {
    const cap = part === 2;
    const mat = new THREE.MeshStandardMaterial({ map: clothTexture(), normalMap: cap ? null : normalMap, normalScale: new THREE.Vector2(1, -1), roughness: cap ? 0.75 : 0.84, metalness: 0, side: THREE.DoubleSide });
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared, { uPart: { value: part } });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRestPos;\nvarying vec3 vRestN;\nvarying vec2 vRawUv;\nuniform float uTime, uFlap;\nuniform float uPart;')
        .replace('#include <begin_vertex>', CLOTH);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', FRAG_PARS)
        .replace('#include <map_fragment>', FRAG_MAP)
        .replace('#include <roughnessmap_fragment>', FRAG_ROUGH)
        .replace('#include <normal_fragment_maps>', FRAG_NORMAL);
    };
    mat.customProgramCacheKey = () => 'kpb-modular-uniform';
    return mat;
  };
  const mats = [build(0), build(1), build(2)];
  return {
    flap: shared.uFlap,
    jersey: mats[0],
    pants: mats[1],
    cap: mats[2],
    dispose() {
      alive = false;
      mats.forEach((m) => m.dispose());
      back?.release();
      chest?.dispose();
    },
  };
}
