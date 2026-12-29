/**
 * 3D 중계 — 먼 관중용 빌보드 (실제 관중 모델을 찍어 만든 사람 그림)
 *
 * 정밀 모델 여섯 체형 × 동작 14가지 × 2프레임 × 방향 3(앞·옆·뒤)을 처음 한 번 그려 텍스처 한 장에 모은다.
 * 한 장은 피부·머리·바지처럼 정해진 색, 다른 한 장은 상의·구단 색·소매가 들어갈 자리의 밝기 → 사람마다 옷 색을 따로 입힌다.
 */
import * as THREE from 'three';
import { BODIES, PART, type BodyMesh } from './crowdBody';
import { CLIPS, VAT_FRAMES } from './crowdPoses';
import { CROWD_LOGIC, type CrowdUniforms } from './crowdShader';

const CELL_W = 64;
const CELL_H = 96;
const COLS = CLIPS.length * 2;
const VIEWS = 3;
const ROWS = BODIES.length * VIEWS;
/** 그림 한 칸이 담는 실제 크기 (m) · 아래 끝 높이 */
const WORLD_H = 2.25;
const WORLD_W = (WORLD_H * CELL_W) / CELL_H;
const WORLD_Y0 = -0.46;

export interface ImpostorAtlas {
  fixed: THREE.Texture;
  cloth: THREE.Texture;
  dispose(): void;
}

export function renderImpostorAtlas(gl: THREE.WebGLRenderer, bodies: { body: BodyMesh; geometry: THREE.BufferGeometry; vat: THREE.DataTexture }[]): ImpostorAtlas {
  const target = new THREE.WebGLRenderTarget(COLS * CELL_W, ROWS * CELL_H, {
    count: 2,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    type: THREE.UnsignedByteType,
    depthBuffer: true,
  });
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.DoubleSide,
    uniforms: { uVat: { value: null }, uRow: { value: 0 }, uTurn: { value: 0 }, uSkirt: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform highp sampler2D uVat; uniform int uRow; uniform float uTurn;
      in float aPart; out float vPart; out vec3 vN; out vec2 vT;
      void main() {
        vec4 a = texelFetch(uVat, ivec2(gl_VertexID, uRow), 0);
        float f = floor(a.w / 4096.0);
        vec2 e = vec2(f, a.w - f * 4096.0) / 4095.0 * 2.0 - 1.0;
        vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y));
        if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0);
        vec3 p = a.xyz;
        // 응원봉·타월은 그 동작에서만, 모자는 접어서 뺌
        int clip = uRow / ${VAT_FRAMES};
        bool stick = clip == ${CLIPS.findIndex((c) => c.name === 'sit_stick')} || clip == ${CLIPS.findIndex((c) => c.name === 'stand_stick')};
        bool towel = clip == ${CLIPS.findIndex((c) => c.name === 'stand_towel')};
        if ((aPart == ${PART.stick}.0 && !stick) || (aPart == ${PART.towel}.0 && !towel) || aPart == ${PART.cap}.0) p = vec3(0.0, 0.25, 0.0);
        float s = sin(uTurn), c = cos(uTurn);
        p.xz = vec2(c * p.x + s * p.z, c * p.z - s * p.x);
        n.xz = vec2(c * n.x + s * n.z, c * n.z - s * n.x);
        vPart = aPart; vN = n; vT = uv;
        gl_Position = vec4(p.x / ${(WORLD_W / 2).toFixed(4)}, (p.y - ${WORLD_Y0.toFixed(2)}) / ${(WORLD_H / 2).toFixed(4)} - 1.0, -p.z * 0.4, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      in float vPart; in vec3 vN; in vec2 vT; uniform float uSkirt;
      layout(location = 0) out vec4 oFixed; layout(location = 1) out vec4 oCloth;
      void main() {
        vec3 n = normalize(vN);
        float sh = 0.66 + 0.42 * max(0.0, dot(n, normalize(vec3(0.35, 0.8, 0.5)))) - 0.1 * max(0.0, -n.y);
        float p = floor(vPart + 0.5);
        vec3 fixedC = vec3(0.0), cloth = vec3(0.0);
        if (p == ${PART.shirt}.0) cloth.r = sh;
        else if (p == ${PART.sleeve}.0) cloth.b = sh;
        else if (p == ${PART.stick}.0 || p == ${PART.towel}.0) cloth.g = sh;
        else if (p == ${PART.hair}.0) fixedC = vec3(0.03, 0.024, 0.02) * sh;
        else if (p == ${PART.pants}.0) fixedC = vec3(0.07, 0.085, 0.13) * sh;
        else if (p == ${PART.shin}.0) fixedC = (uSkirt > 0.5 ? vec3(0.72, 0.5, 0.38) : vec3(0.07, 0.085, 0.13)) * sh;
        else if (p == ${PART.shoe}.0) fixedC = vec3(0.25) * sh;
        else {
          fixedC = vec3(0.74, 0.51, 0.385) * sh;
          // 눈·입 그늘
          if (p == ${PART.face}.0 && vT.x > 0.15 && vT.x < 0.85) {
            if (abs(vT.y - 0.5) < 0.09 && abs(abs(vT.x - 0.5) - 0.17) < 0.09) fixedC *= 0.5;
            if (abs(vT.y - 0.21) < 0.045 && abs(vT.x - 0.5) < 0.11) fixedC *= vec3(0.86, 0.66, 0.66);
          }
        }
        oFixed = vec4(sqrt(fixedC), 1.0);
        oCloth = vec4(cloth * 0.8, 1.0);
      }`,
  });
  const scene = new THREE.Scene();
  const mesh = new THREE.Mesh(bodies[0].geometry, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const cam = new THREE.Camera();
  const state = {
    target: gl.getRenderTarget(),
    auto: gl.autoClear,
    shadow: gl.shadowMap.autoUpdate,
    need: gl.shadowMap.needsUpdate,
    color: gl.getClearColor(new THREE.Color()),
    alpha: gl.getClearAlpha(),
  };
  gl.shadowMap.autoUpdate = false;
  gl.shadowMap.needsUpdate = false;
  gl.setClearColor(0x000000, 0);
  gl.setRenderTarget(target);
  target.scissorTest = false;
  target.viewport.set(0, 0, target.width, target.height);
  gl.setRenderTarget(target);
  gl.clear();
  gl.autoClear = false;
  target.texture.generateMipmaps = false;
  target.textures.forEach((t) => (t.generateMipmaps = false));
  const total = bodies.length * VIEWS * COLS;
  let k = 0;
  bodies.forEach((b, bi) => {
    mesh.geometry = b.geometry;
    mat.uniforms.uVat.value = b.vat;
    mat.uniforms.uSkirt.value = b.body.shape.skirt || b.body.shape.name === 'child' ? 1 : 0;
    for (let v = 0; v < VIEWS; v++) {
      mat.uniforms.uTurn.value = v === 0 ? 0 : v === 1 ? Math.PI * 0.42 : Math.PI;
      for (let c = 0; c < COLS; c++) {
        mat.uniforms.uRow.value = Math.floor(c / 2) * VAT_FRAMES + (c % 2 ? Math.floor(VAT_FRAMES * 0.7) : Math.floor(VAT_FRAMES * 0.2));
        mat.uniformsNeedUpdate = true;
        target.viewport.set(c * CELL_W, (bi * VIEWS + v) * CELL_H, CELL_W, CELL_H);
        // 마지막 칸을 그린 뒤 작은 그림(밉맵)을 만듦
        if (++k === total) target.textures.forEach((t) => (t.generateMipmaps = true));
        gl.setRenderTarget(target);
        gl.render(scene, cam);
      }
    }
  });
  gl.setRenderTarget(state.target);
  gl.autoClear = state.auto;
  gl.shadowMap.autoUpdate = state.shadow;
  gl.shadowMap.needsUpdate = state.need;
  gl.setClearColor(state.color, state.alpha);
  mat.dispose();
  return { fixed: target.textures[0], cloth: target.textures[1], dispose: () => target.dispose() };
}

/** 빌보드 판 (정점 4개 · 가운데 = 좌석) */
export function impostorGeometry(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const x = WORLD_W / 2;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-x, WORLD_Y0, 0, x, WORLD_Y0, 0, -x, WORLD_Y0 + WORLD_H, 0, x, WORLD_Y0 + WORLD_H, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  g.setIndex([0, 1, 3, 0, 3, 2]);
  return g;
}

export function impostorMaterial(uniforms: CrowdUniforms, atlas: ImpostorAtlas): THREE.Material {
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide });
  m.name = 'crowd_far';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, { uFixed: { value: atlas.fixed }, uCloth: { value: atlas.cloth } });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vCrowd; varying vec3 vTrim; varying vec3 vTeam; varying vec2 vCell; varying vec3 vTint;\n${CROWD_LOGIC}`)
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `
        vec3 seat = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec3 face = normalize(instanceMatrix[2].xyz);
        float sy = length(instanceMatrix[1].xyz);
        vec3 toCam = normalize(cameraPosition - seat - vec3(0.0, 0.5, 0.0));
        vec3 flatCam = normalize(vec3(toCam.x, 0.0, toCam.z) + vec3(1e-4, 0.0, 0.0));
        vec3 right = vec3(flatCam.z, 0.0, -flatCam.x);
        // 위에서 내려다볼 때는 판을 조금 눕혀 납작해 보이지 않게
        vec3 upv = normalize(mix(vec3(0.0, 1.0, 0.0), cross(toCam, right), 0.75));
        float facing = dot(vec2(face.x, face.z), flatCam.xz);
        float side = dot(vec2(face.x, face.z), right.xz);
        float view = facing > 0.55 ? 0.0 : facing > -0.45 ? 1.0 : 2.0;
        float flip = view == 1.0 && side < 0.0 ? -1.0 : 1.0;
        int cA; int cB; float cK;
        crowdAction(cA, cB, cK);
        int clip = cK > 0.5 ? cB : cA;
        float frame = float(clip) * 2.0 + step(0.45, crowdPhase(clip));
        vec2 q = vec2(flip > 0.0 ? uv.x : 1.0 - uv.x, uv.y);
        vCell = (vec2(frame, aLook.z * ${VIEWS}.0 + view) + q) / vec2(${COLS}.0, ${ROWS}.0);
        vCrowd = vec3(1.0);
        #ifdef USE_INSTANCING_COLOR
        vCrowd = instanceColor;
        #endif
        vTrim = trimTone(); vTeam = teamTone();
        vTint = vec3(0.78 + 0.4 * hash1(aLook.x * 3.3));
        vec3 crowdWorld = seat + right * position.x * sy + upv * position.y * sy;
        vec3 objectNormal = vec3(0.0, 0.0, 1.0);`
      )
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = (viewMatrix * vec4(normalize(face * 0.6 + vec3(0.0, 0.7, 0.0)), 0.0)).xyz;')
      .replace('#include <begin_vertex>', 'vec3 transformed = position;')
      .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix * vec4(crowdWorld, 1.0);\ngl_Position = projectionMatrix * mvPosition;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCrowd; varying vec3 vTrim; varying vec3 vTeam; varying vec2 vCell; varying vec3 vTint;\nuniform sampler2D uFixed; uniform sampler2D uCloth;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        vec4 fx = texture2D(uFixed, vCell);
        if (fx.a < 0.42) discard;
        vec3 fc = fx.rgb / fx.a;
        vec3 cl = texture2D(uCloth, vCell).rgb / fx.a / 0.8;
        diffuseColor.rgb = fc * fc * vTint + cl.r * vCrowd + cl.g * vTeam + cl.b * vTrim;`
      )
      // 판의 앞뒷면과 무관하게 같은 밝기
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
  };
  m.customProgramCacheKey = () => 'kpb-crowd-far-v6';
  return m;
}
