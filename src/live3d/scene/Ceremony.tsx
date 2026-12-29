/**
 * 3D 중계 — 한국시리즈 우승 트로피 세레머니 무대 (표시 전용)
 * 아치 배경판(가운데가 뚫림)·단상 = 사용자 제공 그림 · 트로피 = 사용자 제공 모델 · 색종이·불꽃 기둥과 연기·샴페인 물줄기.
 * 모든 움직임은 재생 시각(st.t)으로 계산해 배속·일시정지와 맞는다. 후원사 이름은 넣지 않는다.
 */
import React, { useContext, useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Live3DTeamLook } from '../types';
import { LIVE3D_ASSET_BASE } from '../assetRegistry';
import { resolvePublicAssetUrl } from '../../utils/assetUrl';
import { CEREMONY, STAGE, trophyAt } from '../broadcast/ceremonyPlan';
import { air } from './air';
import { disposeTree } from './ceremonyProps';
import { loadTrophy } from './glbAssets';
import { PlaybackContext } from './playbackState';
import { fireworkColors } from '../teamPalette';

const NAVY = '#0b1b42';

/** 아치 배경판 그림(2000×667)에서 판의 가장자리 — 바깥 흰 바탕과 가운데 하얀 부분을 도려내는 선 */
const ARCH_OUTER: [number, number][] = [[7, 649], [66, 487], [127, 330], [54, 174], [399, 173], [459, 137], [513, 110], [567, 86], [621, 66], [675, 49], [729, 34], [783, 23], [837, 15], [891, 8], [945, 5], [999, 4], [1053, 5], [1107, 9], [1161, 16], [1215, 25], [1269, 36], [1323, 51], [1377, 68], [1431, 88], [1485, 111], [1539, 138], [1600, 173], [1944, 174], [1873, 330], [1933, 487], [1991, 649]];
const ARCH_INNER: [number, number][] = [[1525, 649], [1525, 382], [1470, 346], [1417, 320], [1365, 300], [1312, 286], [1260, 274], [1208, 265], [1155, 259], [1103, 254], [1050, 252], [998, 251], [946, 252], [893, 254], [841, 259], [788, 265], [736, 274], [684, 284], [631, 299], [579, 318], [526, 344], [467, 382], [467, 649]];

const TEXTURES = { arch: 'arch', top: 'stage_top', front: 'stage_front' } as const;
const textureUrl = (k: keyof typeof TEXTURES) => resolvePublicAssetUrl(`${LIVE3D_ASSET_BASE}/ceremony/${TEXTURES[k]}.jpg`);

/** 우승이 정해지면 시상식 전에 모델과 그림을 미리 받아 둠 */
export function preloadCeremony(): void {
  void loadTrophy();
  for (const k of Object.keys(TEXTURES) as (keyof typeof TEXTURES)[]) new Image().src = textureUrl(k);
}

interface Built {
  group: THREE.Group;
  update(t: number): void;
  dispose(): void;
}

function buildStage(gl: THREE.WebGLRenderer): Built {
  const group = new THREE.Group();
  group.name = 'CeremonyStage';
  const loader = new THREE.TextureLoader();
  const load = (k: keyof typeof TEXTURES) => {
    const t = loader.load(textureUrl(k));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  // 밤에도 인쇄가 읽히게 그림 자체를 조금 밝힘
  const print = (map: THREE.Texture, k: number) => new THREE.MeshStandardMaterial({ map, roughness: 0.62, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: k });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], p: [number, number, number]) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(...p);
    o.castShadow = o.receiveShadow = true;
    group.add(o);
    return o;
  };
  const navy = new THREE.MeshStandardMaterial({ color: NAVY, roughness: 0.7 });
  const top = new THREE.MeshStandardMaterial({ map: load('top'), roughness: 0.85 });
  const front = print(load('front'), 0.25);
  const box = (w: number, y: number, z0: number, z1: number) => add(new THREE.BoxGeometry(w, y, z0 - z1), [navy, navy, top, navy, navy, navy], [0, y / 2, (z0 + z1) / 2]);
  box(STAGE.width, STAGE.low.y, STAGE.low.z0, STAGE.low.z1);
  box(STAGE.width, STAGE.high.y, STAGE.high.z0, STAGE.high.z1);
  box(STAGE.podium.w, STAGE.podium.y, STAGE.podium.z0, STAGE.podium.z1);
  /** 앞면 인쇄의 일부(u0~u1)를 붙임 */
  const strip = (x0: number, x1: number, y: number, z: number, u0: number, u1: number) => {
    const g = new THREE.PlaneGeometry(x1 - x0, y);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + (u1 - u0) * uv.getX(i));
    add(g, front, [(x0 + x1) / 2, y / 2, z + 0.012]);
  };
  strip(-STAGE.podium.w / 2, STAGE.podium.w / 2, STAGE.podium.y, STAGE.podium.z0, 0, 1);
  // 긴 단상은 양 끝 무늬의 비율을 살리고 사이는 바탕색 부분을 늘임 (글자는 연단에 있음)
  const e = STAGE.low.y * 2.4;
  const half = STAGE.width / 2;
  strip(-half, -half + e, STAGE.low.y, STAGE.low.z0, 0, 0.14);
  strip(-half + e, half - e, STAGE.low.y, STAGE.low.z0, 0.16, 0.28);
  strip(half - e, half, STAGE.low.y, STAGE.low.z0, 0.86, 1);

  // 아치 배경판: 그림의 테두리를 따라 잘라 낸 판 (가운데는 뚫려 뒤가 보임)
  const A = STAGE.arch;
  const k = (A.half * 2) / 1984;
  const at = ([x, y]: [number, number]) => new THREE.Vector2((x - 999) * k, (649 - y) * k);
  const shape = new THREE.Shape([...ARCH_OUTER, ...ARCH_INNER].map(at));
  const face = new THREE.ShapeGeometry(shape);
  const uv = face.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) / k + 999) / 2000, 1 - (649 - uv.getY(i) / k) / 667);
  add(face, print(load('arch'), 0.3), [0, 0, A.z]);
  const frame = new THREE.MeshStandardMaterial({ color: '#9aa5b8', roughness: 0.4, metalness: 0.5 });
  add(new THREE.ExtrudeGeometry(shape, { depth: 0.36, bevelEnabled: false }), [navy, frame], [0, 0, A.z - 0.37]);

  // 모델은 여러 번 쓰므로 무대를 치울 때 떼어 내기만 함
  const trophy = new THREE.Group();
  group.add(trophy);
  // 금속이 검게 보이지 않게 조명 상자 반사를 입힘
  const pmrem = new THREE.PMREMGenerator(gl);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.03);
  room.dispose();
  pmrem.dispose();
  void loadTrophy().then((m) => {
    if (!m) return;
    m.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!mat) return;
      mat.envMap = env.texture;
      mat.envMapIntensity = 1.15;
      mat.needsUpdate = true;
    });
    trophy.add(m);
  });
  return {
    group,
    update(t) {
      trophy.position.set(...trophyAt(t));
      trophy.rotation.set(-0.05 * Math.sin(t * 2.2), 0.12 * Math.sin(t * 1.1), 0.05 * Math.sin(t * 1.7));
    },
    dispose() {
      group.remove(trophy);
      trophy.clear();
      env.dispose();
      disposeTree(group);
    },
  };
}

// ─────────────────────────── 입자 ───────────────────────────

const WINDOW = /* glsl */ `
uniform float uT;
uniform vec4 uWin;
float on(float te){ return (te>uWin.x&&te<uWin.y)||(te>uWin.z&&te<uWin.w) ? 1.0 : 0.0; }
`;
const WIN = new THREE.Vector4(CEREMONY.jets[0][0], CEREMONY.jets[0][1], CEREMONY.jets[1][0], CEREMONY.jets[1][1]);
const TAIL = `#include <tonemapping_fragment>\n#include <colorspace_fragment>`;

/** 아치 뒤에서 비스듬히 뿜는 불꽃 기둥 자리 */
const JETS = [-8.7, -7, -5.4, 5.4, 7, 8.7].map((x) => ({ x, tilt: x * 0.06 }));

function jets(n: number, color: string): THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const seed = new Float32Array(n * 2 * 4);
  const jet = new Float32Array(n * 2 * 3);
  for (let i = 0; i < n; i++) {
    const s = [Math.random(), Math.random(), Math.random(), Math.random()];
    const j = JETS[i % JETS.length];
    for (const e of [0, 1]) {
      seed.set(s, (i * 2 + e) * 4);
      jet.set([j.x, j.tilt, e], (i * 2 + e) * 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  g.setAttribute('aJet', new THREE.BufferAttribute(jet, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uWin: { value: WIN }, uTeam: { value: new THREE.Color(color) } },
    vertexShader: `${WINDOW}
uniform vec3 uTeam; attribute vec4 aSeed; attribute vec3 aJet; varying vec4 vC;
void main(){
  float L=0.75+aSeed.x*0.55;
  float age=mod(uT+aSeed.y*L,L);
  float te=uT-age;
  // 꼬리 = 조금 전 위치
  float a=max(0.0,age-aJet.z*(0.035+0.03*aSeed.z));
  float an=aJet.y+(aSeed.z-0.5)*0.34;
  float sp=15.0+aSeed.w*8.0;
  float d=(1.0-exp(-1.1*a))/1.1;
  vec3 v=vec3(sin(an)*sp,cos(an)*sp,(fract(aSeed.w*7.0)-0.5)*3.0);
  vec3 p=vec3(aJet.x,1.2,${(STAGE.arch.z - 1.3).toFixed(2)})+v*d+vec3(0.0,-4.9*a*a,0.0);
  float k=1.0-age/L;
  vC=vec4(mix(aSeed.x>0.45?uTeam:vec3(1.0,0.36,0.06),vec3(1.0,0.8,0.5),k*k*0.55),on(te)*min(1.0,k*2.2)*(aJet.z>0.5?0.15:1.0));
  gl_Position=vC.a<0.004?vec4(2.0,2.0,2.0,1.0):projectionMatrix*modelViewMatrix*vec4(p,1.0);
}`,
    fragmentShader: `varying vec4 vC; void main(){ gl_FragColor=vec4(vC.rgb*0.8,vC.a*0.75); 
${TAIL}
}`,
  });
  const o = new THREE.LineSegments(g, m);
  o.frustumCulled = false;
  o.renderOrder = 6;
  return o;
}

/** 불꽃 기둥의 밝은 심지와 연기 (둥근 점) */
function puffs(n: number, smoke: boolean): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const seed = new Float32Array(n * 4);
  const jet = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    seed.set([Math.random(), i / n, Math.random(), Math.random()], i * 4);
    const j = JETS[i % JETS.length];
    jet.set([j.x, j.tilt], i * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  g.setAttribute('aJet', new THREE.BufferAttribute(jet, 2));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uWin: { value: WIN }, uScale: { value: 600 }, uLight: { value: 1 } },
    vertexShader: `${WINDOW}
uniform float uScale; attribute vec4 aSeed; attribute vec2 aJet; varying float vA;
void main(){
  float L=${smoke ? '4.2' : '0.42'};
  float age=mod(uT+aSeed.y*L,L);
  float u=age/L;
  float an=aJet.y+(aSeed.x-0.5)*${smoke ? '0.3' : '0.1'};
  float d=${smoke ? '(1.0-exp(-1.5*age))*(6.0+aSeed.z*4.0)' : 'age*17.0'};
  vec3 p=vec3(aJet.x,1.2,${(STAGE.arch.z - 1.5).toFixed(2)})+vec3(sin(an),cos(an),0.0)*d;
  ${smoke ? 'p+=vec3((aSeed.w-0.35)*age*0.9,age*0.35,-aSeed.x*1.5);' : ''}
  vA=on(uT-age)*${smoke ? 'smoothstep(0.0,0.08,u)*(1.0-u)*(1.0-u)*0.5' : '(1.0-u)*0.5'};
  vec4 mv=modelViewMatrix*vec4(p,1.0);
  gl_PointSize=vA<0.003?0.0:uScale*(${smoke ? '1.1+u*4.2' : '0.55+u*0.5'})/max(0.1,-mv.z);
  gl_Position=projectionMatrix*mv;
}`,
    fragmentShader: `uniform float uLight; varying float vA; void main(){ float r=length(gl_PointCoord-0.5)*2.0; float a=vA*smoothstep(1.0,0.0,r); if(a<0.003) discard; gl_FragColor=vec4(${smoke ? 'vec3(0.72,0.75,0.8)*uLight' : 'vec3(1.0,0.62,0.28)'},a); 
${TAIL}
}`,
  });
  const o = new THREE.Points(g, m);
  o.frustumCulled = false;
  o.renderOrder = smoke ? 4 : 5;
  return o;
}

/** 색종이: 양옆 대포에서 터져 흩날리며 내려와 잔디에 쌓임 */
function confetti(n: number, colors: string[]): THREE.InstancedMesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
  const base = new THREE.PlaneGeometry(0.055, 0.1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = base.index;
  g.setAttribute('position', base.getAttribute('position'));
  g.instanceCount = n;
  const a = new Float32Array(n * 4);
  const b = new Float32Array(n * 4);
  const col = new Float32Array(n * 3);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    a.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
    b.set([i % 2 ? -1 : 1, [CEREMONY.lift1, CEREMONY.lift1 + 2.6, 14.6][Math.floor(Math.random() * 2.7)] + Math.random() * 0.9, Math.random(), Math.random()], i * 4);
    c.set(colors[Math.floor(Math.random() * colors.length)]);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('aA', new THREE.InstancedBufferAttribute(a, 4));
  g.setAttribute('aB', new THREE.InstancedBufferAttribute(b, 4));
  g.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 3));
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uT: { value: 0 }, uLight: { value: 1 }, uWind: air.uWind },
    vertexShader: `
uniform float uT; uniform float uWind; attribute vec4 aA; attribute vec4 aB; attribute vec3 aCol; varying vec3 vC; varying float vS;
mat3 rot(vec3 k,float t){ float c=cos(t),s=sin(t),q=1.0-c; return mat3(c+k.x*k.x*q,k.x*k.y*q+k.z*s,k.x*k.z*q-k.y*s,k.x*k.y*q-k.z*s,c+k.y*k.y*q,k.y*k.z*q+k.x*s,k.x*k.z*q+k.y*s,k.y*k.z*q-k.x*s,c+k.z*k.z*q); }
void main(){
  float t=uT-aB.y;
  if(t<0.0){ gl_Position=vec4(2.0,2.0,2.0,1.0); return; }
  // 대포로 쏘아 올린 뒤 공기 저항으로 곧 멈추고, 종이처럼 천천히 내려옴
  float e=1.0-exp(-2.6*t);
  vec3 o=vec3(aB.x*9.4,0.9,-25.0);
  vec3 to=vec3(-aB.x*(aA.x*15.0-1.5),6.5+aA.y*5.5,(aA.z-0.42)*15.0);
  vec3 p=o+to*e;
  float fall=(0.85+aA.w*0.85)*max(0.0,t-0.45);
  p.y-=fall;
  float w=aA.x*40.0;
  p.x+=(sin(t*1.7+w)*0.35+t*uWind*0.25)*min(1.0,t); p.z+=cos(t*1.4+w*1.7)*0.3*min(1.0,t);
  float down=step(p.y,0.03+aB.z*0.01);
  p.y=max(p.y,0.03+aB.z*0.01);
  vec3 k=normalize(vec3(aA.y-0.5,aA.z-0.5,aA.w-0.5)+0.001);
  mat3 R=down>0.5?mat3(1.0,0.0,0.0, 0.0,0.0,-1.0, 0.0,1.0,0.0):rot(k,t*(5.0+aB.w*7.0)+w);
  vec3 q=R*position;
  vec3 nn=R*vec3(0.0,0.0,1.0);
  vS=0.62+0.38*abs(nn.y*0.75+nn.z*0.5);
  vC=aCol;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p+q,1.0);
}`,
    fragmentShader: `uniform float uLight; varying vec3 vC; varying float vS; void main(){ gl_FragColor=vec4(vC*vS*uLight,1.0); 
${TAIL}
}`,
  });
  const o = new THREE.InstancedMesh(g, m, n);
  o.frustumCulled = false;
  return o as unknown as THREE.InstancedMesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
}

/** 샴페인: 병 입구에서 뿜은 물방울 (병이 움직이는 대로 계산) */
class Spray {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private p: Float32Array;
  private v: Float32Array;
  private life: Float32Array;
  private head = 0;
  private due = 0;
  constructor(private n: number, tex: THREE.Texture) {
    this.p = new Float32Array(n * 3).fill(-50);
    this.v = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ map: tex, color: '#f3f6fb', size: 0.095, transparent: true, opacity: 0.75, depthWrite: false }));
    this.points.frustumCulled = false;
  }
  step(dt: number, t: number, nozzles: Iterable<{ p: THREE.Vector3; d: THREE.Vector3; k: number }>): void {
    const live = [...nozzles].filter((z) => z.k > 0.02);
    this.due += dt * live.length * 110;
    const m = Math.min(this.n, Math.floor(this.due));
    this.due -= m;
    for (let i = 0; i < m && live.length; i++) {
      const z = live[i % live.length];
      const k = this.head++ % this.n;
      const sp = (4.6 + Math.random() * 2.6) * z.k;
      const back = Math.random() * dt;
      for (let a = 0; a < 3; a++) {
        const vv = z.d.getComponent(a) * sp + (Math.random() - 0.5) * 1.1;
        this.v[k * 3 + a] = vv;
        this.p[k * 3 + a] = z.p.getComponent(a) + vv * back;
      }
      this.life[k] = 0.9 + Math.random() * 0.4;
    }
    for (let k = 0; k < this.n; k++) {
      if (this.life[k] <= 0) continue;
      this.life[k] -= dt;
      this.v[k * 3 + 1] -= 9.8 * dt;
      for (let a = 0; a < 3; a++) this.p[k * 3 + a] += this.v[k * 3 + a] * dt;
      if (this.life[k] <= 0 || this.p[k * 3 + 1] < 0) {
        this.life[k] = 0;
        this.p[k * 3 + 1] = -50;
      }
    }
    this.points.geometry.getAttribute('position').needsUpdate = true;
  }
}
function dotTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,.7)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

export const Ceremony: React.FC<{ team: Live3DTeamLook; tier: 'low' | 'medium' | 'high' | 'ultra'; night: boolean }> = ({ team, tier, night }) => {
  const pb = useContext(PlaybackContext);
  const gl = useThree((s) => s.gl);
  const built = useMemo(() => buildStage(gl), [gl]);
  useEffect(() => () => built.dispose(), [built]);
  const fx = useMemo(() => {
    const k = tier === 'low' ? 0.35 : tier === 'medium' ? 0.65 : 1;
    const tex = dotTexture();
    const [main, pair] = fireworkColors(team);
    const colors = [main, main, pair, '#ffffff', '#e8c25a'];
    return { jets: jets(Math.round(3600 * k), main), core: puffs(150, false), smoke: puffs(Math.round(150 * k), true), paper: confetti(Math.round(2600 * k), colors), spray: new Spray(Math.round(1700 * k), tex), tex };
  }, [tier, team.teamId, team.primary, team.secondary]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () => () => {
      for (const o of [fx.jets, fx.core, fx.smoke, fx.paper, fx.spray.points]) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
      fx.tex.dispose();
    },
    [fx]
  );
  useFrame(({ gl, camera }) => {
    if (!pb) return;
    const st = pb.current;
    const t = st.t;
    built.update(t);
    const cam = camera as THREE.PerspectiveCamera;
    const scale = gl.domElement.height / (2 * Math.tan((cam.fov * Math.PI) / 360));
    for (const o of [fx.jets, fx.core, fx.smoke, fx.paper]) o.material.uniforms.uT.value = t;
    fx.core.material.uniforms.uScale.value = fx.smoke.material.uniforms.uScale.value = scale;
    fx.smoke.material.uniforms.uLight.value = night ? 0.62 : 1;
    fx.paper.material.uniforms.uLight.value = night ? 0.85 : 1;
    const spraying = t > CEREMONY.spray0 && t < CEREMONY.spray1;
    fx.spray.step(Math.min(0.05, st.step), t, spraying && st.nozzles ? st.nozzles.values() : []);
  });
  return (
    <group>
      <primitive object={built.group} />
      <primitive object={fx.jets} />
      <primitive object={fx.core} />
      <primitive object={fx.smoke} />
      <primitive object={fx.paper} />
      <primitive object={fx.spray.points} />
    </group>
  );
};
