/**
 * 3D 중계 — 축포 (홈런·한국시리즈 우승 · 표시 전용 · 경기 상태와 무관)
 * 축포 신호(sounds 'fireworks')가 울릴 때 외야 관중석 너머에서 폭죽이 연달아 솟아 터진다.
 * 불꽃 하나하나가 꼬리를 끄는 가는 빛줄기: 공기 저항으로 금세 느려지고, 중력으로 처지고, 흰빛 → 구단색 → 잔불로 식는다.
 * 터진 자리에는 불빛을 받은 연기가 남아 바람에 흘러간다. 색은 구단마다 다름 (teamPalette).
 * 위치 계산은 모두 셰이더가 하므로 폭죽 수와 관계없이 CPU 부담이 거의 없다.
 */
import React, { useContext, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PlaybackContext } from './playbackState';

/** 동시에 떠 있을 수 있는 폭죽 수 */
const SLOTS = 20;
/** 꼬리 한 줄을 나눈 마디 수 */
const SEGS = 5;
const TAIL = `#include <tonemapping_fragment>\n#include <colorspace_fragment>`;

/** 모양: 국화(둥글게) · 버들(길게 흘러내림) · 별 두 겹(속이 다른 색) — 속도·공기 저항·처짐·수명·꼬리 시간 */
const KINDS = {
  peony: [62, 2.1, 5.2, 2.7, 0.2],
  willow: [44, 1.5, 6.6, 4.4, 0.75],
  double: [58, 2, 5, 3, 0.26],
} as const;
const ORDER: (keyof typeof KINDS)[] = ['double', 'willow', 'peony', 'double', 'peony', 'willow', 'double'];

const SHELL = /* glsl */ `
uniform float uT;
uniform vec4 uAt[${SLOTS}];
uniform vec4 uFrom[${SLOTS}];
uniform vec4 uK[${SLOTS}];
uniform vec3 uC1[${SLOTS}];
uniform vec3 uC2[${SLOTS}];
`;

function starField(stars: number): THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const n = SLOTS * stars * SEGS * 2;
  const dir = new Float32Array(n * 4);
  const tag = new Float32Array(n * 3);
  let k = 0;
  for (let s = 0; s < SLOTS; s++)
    for (let i = 0; i < stars; i++) {
      // 구 위 고른 분포에 흔들림을 섞음 (너무 가지런하면 그림처럼 보임)
      const y = 1 - (2 * (i + 0.5)) / stars + (Math.random() - 0.5) * 0.1;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const th = i * 2.399963 + (Math.random() - 0.5) * 0.35;
      const sp = 0.86 + Math.random() * 0.2;
      const seed = Math.random();
      for (let g = 0; g < SEGS; g++)
        for (const e of [0, 1]) {
          dir.set([Math.cos(th) * r, y, Math.sin(th) * r, sp], k * 4);
          tag.set([s, (g + e) / SEGS, seed], k * 3);
          k++;
        }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aDir', new THREE.BufferAttribute(dir, 4));
  g.setAttribute('aTag', new THREE.BufferAttribute(tag, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uT: { value: 0 },
      uAt: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4(0, 0, 0, -1e4)) },
      uFrom: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4(0, 0, 0, 1)) },
      uK: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4(1, 1, 1, 1)) },
      uTail: { value: new Array<number>(SLOTS).fill(0.2) },
      uTwo: { value: new Array<number>(SLOTS).fill(0) },
      uC1: { value: Array.from({ length: SLOTS }, () => new THREE.Color()) },
      uC2: { value: Array.from({ length: SLOTS }, () => new THREE.Color()) },
    },
    vertexShader: `${SHELL}
uniform float uTail[${SLOTS}];
uniform float uTwo[${SLOTS}];
attribute vec4 aDir; attribute vec3 aTag; varying vec4 vC;
void main(){
  int s=int(aTag.x+0.5);
  vec4 at=uAt[s]; vec4 fr=uFrom[s]; vec4 k=uK[s];
  float t=uT-at.w;
  vC=vec4(0.0);
  vec3 p=at.xyz;
  if(t<0.0&&t>-fr.w-0.02){
    // 솟는 동안: 지나온 길에 흩어지는 불티
    float te=-fr.w*aTag.z*0.98;
    float age=t-te;
    if(age>0.0&&age<0.55&&aDir.w>0.93){
      float a=max(0.0,age-aTag.y*0.05);
      float u=1.0+te/fr.w; float e=1.0-(1.0-u)*(1.0-u);
      p=mix(fr.xyz,at.xyz,e)+aDir.xyz*vec3(1.0,0.4,1.0)*a*3.2+vec3(0.0,-4.0*a*a-2.0*a,0.0);
      float f=1.0-age/0.55;
      vC=vec4(1.0,0.66,0.32,f*f*0.75*(1.0-aTag.y));
    }
  } else if(t>=0.0&&t<k.w){
    float inner=step(aTag.z,0.36)*uTwo[s];
    float L=k.w*(0.72+0.28*fract(aTag.z*17.3));
    float u=t/L;
    if(u<1.0){
      float a=max(0.0,t-aTag.y*uTail[s]*min(1.0,t*2.5));
      float d=(1.0-exp(-k.y*a))/k.y;
      // 처짐: 공기 저항 때문에 일정한 빠르기로 떨어짐
      float fall=k.z*(a-(1.0-exp(-1.3*a))/1.3);
      p=at.xyz+aDir.xyz*aDir.w*k.x*mix(1.0,0.5,inner)*d+vec3(a*a*0.25,-fall,0.0);
      vec3 col=mix(uC1[s],uC2[s],inner);
      // 흰빛으로 시작해 제 색을 내다가 붉은 잔불로 식음
      col=mix(vec3(1.0,0.95,0.86),col,smoothstep(0.02,0.3,t));
      col=mix(col,vec3(0.95,0.36,0.12)*0.55+col*0.25,smoothstep(0.66,1.0,u));
      float blink=u>0.62?0.4+0.6*step(0.42,fract(sin(floor(uT*22.0+aTag.z*91.0)*12.9898+aTag.z*78.2)*43758.5)):1.0;
      float f=(1.0-u*u)*(1.0-smoothstep(0.75,1.0,u));
      float tail=(1.0-aTag.y)*(1.0-aTag.y);
      vC=vec4(col*(1.0+0.9*exp(-t*5.0)),f*tail*blink);
    }
  }
  gl_Position=vC.a<0.004?vec4(2.0,2.0,2.0,1.0):projectionMatrix*viewMatrix*vec4(p,1.0);
}`,
    fragmentShader: `varying vec4 vC; void main(){ gl_FragColor=vec4(vC.rgb*1.35,vC.a);\n${TAIL}\n}`,
  });
  const o = new THREE.LineSegments(g, m);
  o.frustumCulled = false;
  o.renderOrder = 5;
  return o;
}

/** 터지는 순간의 섬광과 빛무리(glow) · 불빛을 받아 남는 연기 */
function clouds(per: number, glow: boolean, stars: THREE.ShaderMaterial): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const n = SLOTS * per;
  const dir = new Float32Array(n * 4);
  const slot = new Float32Array(n);
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    v.randomDirection();
    dir.set([v.x, v.y, v.z, Math.random()], i * 4);
    slot[i] = Math.floor(i / per);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aDir', new THREE.BufferAttribute(dir, 4));
  g.setAttribute('aSlot', new THREE.BufferAttribute(slot, 1));
  const u = stars.uniforms;
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uT: u.uT, uAt: u.uAt, uFrom: u.uFrom, uK: u.uK, uC1: u.uC1, uC2: u.uC2, uScale: { value: 600 }, uSize: { value: 1 } },
    vertexShader: `${SHELL}
uniform float uScale; uniform float uSize; attribute vec4 aDir; attribute float aSlot; varying vec4 vC;
void main(){
  int s=int(aSlot+0.5);
  vec4 at=uAt[s]; vec4 k=uK[s];
  float t=uT-at.w;
  vC=vec4(0.0); float size=0.0; vec3 p=at.xyz;
  ${
    glow
      ? `if(t>=0.0&&t<1.6){
    vC=vec4(mix(vec3(1.0,0.93,0.82),uC1[s],smoothstep(0.0,0.35,t)),0.55*exp(-t*9.0)+0.085*(1.0-t/1.6));
    size=(16.0+34.0*(1.0-exp(-3.0*t)))*uSize;
  }`
      : `if(t>=0.05&&t<7.0){
    float d=(1.0-exp(-1.7*t))*(5.0+aDir.w*11.0)*uSize;
    p+=aDir.xyz*d+vec3(t*1.5,-0.35*t,0.0);
    float lit=exp(-t*1.5);
    vC=vec4(vec3(0.13,0.14,0.16)+uC1[s]*0.4*lit,smoothstep(0.05,0.5,t)*(1.0-t/7.0)*(1.0-t/7.0)*0.15);
    size=(7.0+t*2.6)*uSize;
  }`
  }
  vec4 mv=viewMatrix*vec4(p,1.0);
  gl_PointSize=vC.a<0.003?0.0:uScale*size/max(0.1,-mv.z);
  gl_Position=projectionMatrix*mv;
}`,
    fragmentShader: `varying vec4 vC; void main(){ float r=length(gl_PointCoord-0.5)*2.0; float q=max(0.0,1.0-r); float a=vC.a*q*q${glow ? '' : '*(1.6-0.6*q)'}; if(a<0.002) discard; gl_FragColor=vec4(vC.rgb,a);\n${TAIL}\n}`,
  });
  const o = new THREE.Points(g, m);
  o.frustumCulled = false;
  o.renderOrder = glow ? 4 : 3;
  return o;
}

export const Fireworks: React.FC<{
  /** 값이 바뀔 때마다 한 묶음 발사 (0 = 없음) */
  trigger: number;
  /** 중앙 담장 거리 (m) — 발사 위치 = 담장 너머 */
  centerM: number;
  /** 한 번에 쏘는 폭죽 수 · 폭죽당 불꽃 수 (화질별) */
  shells: number;
  sparks: number;
  /** 구단 고유 색 (주 색 · 짝 색) */
  colors: [string, string];
  /** 돔구장: 지붕 아래에서 낮고 작게 */
  indoor?: boolean;
}> = ({ trigger, centerM, shells, sparks, colors, indoor }) => {
  const pb = useContext(PlaybackContext);
  const [main, pair] = colors;
  const fx = useMemo(() => {
    const stars = starField(sparks);
    const list = [clouds(9, false, stars.material), clouds(1, true, stars.material), stars];
    const group = new THREE.Group();
    group.name = 'Fireworks';
    group.visible = false;
    group.add(...list);
    return { group, stars, list };
  }, [sparks]);
  useEffect(
    () => () => {
      for (const o of fx.list) {
        o.geometry.dispose();
        o.material.dispose();
      }
    },
    [fx]
  );
  const next = useRef(0);
  const clock = useRef(0);
  const until = useRef(0);
  const last = useRef(trigger);

  useEffect(() => {
    if (!trigger || trigger === last.current) return;
    last.current = trigger;
    const now = clock.current;
    const R = indoor ? centerM * 0.8 : centerM + 28;
    const u = fx.stars.material.uniforms;
    const size = indoor ? 0.4 : 1;
    for (let i = 0; i < shells; i++) {
      // 좌중간 ~ 우중간 담장 너머, 0.3초 간격으로 차례로 발사
      const ang = THREE.MathUtils.degToRad(-38 + (76 * (((i * 3) % shells) + 0.5)) / shells + (Math.random() - 0.5) * 8);
      const from = new THREE.Vector3(Math.sin(ang) * R, indoor ? 5 : 12, -Math.cos(ang) * R);
      const apex = from.clone().multiplyScalar(0.92);
      apex.y = indoor ? 21 + Math.random() * 7 : 58 + Math.random() * 26;
      const rise = 0.95 + Math.random() * 0.15;
      const s = next.current++ % SLOTS;
      const kind = ORDER[(i + trigger * 2) % ORDER.length];
      const [v, drag, fall, life, tail] = KINDS[kind];
      const at = now + i * 0.3 + Math.random() * 0.08 + rise;
      u.uAt.value[s].set(apex.x, apex.y, apex.z, at);
      u.uFrom.value[s].set(from.x, from.y, from.z, rise);
      u.uK.value[s].set(v * size * (0.88 + Math.random() * 0.24), drag, fall * size, life);
      u.uTail.value[s] = tail;
      u.uTwo.value[s] = kind === 'double' ? 1 : 0;
      // 세 발에 두 발은 주 색 바탕, 한 발은 짝 색 바탕
      const flip = i % 3 === 2;
      u.uC1.value[s].set(flip ? pair : main);
      u.uC2.value[s].set(flip ? main : pair);
      until.current = Math.max(until.current, at + 7);
    }
    (fx.list[0].material as THREE.ShaderMaterial).uniforms.uSize.value = size;
    (fx.list[1].material as THREE.ShaderMaterial).uniforms.uSize.value = size;
  }, [trigger, centerM, shells, indoor, main, pair, fx]);

  useFrame(({ gl, camera }, dt) => {
    // 재생 시간에 맞춰 움직여 배속·끊김에도 축포 화면 안에서 터짐 (장면이 끝난 뒤에는 실제 시간)
    const step = pb?.current.step ?? 0;
    clock.current += step > 0 ? step : Math.min(dt, 0.1);
    fx.group.visible = clock.current < until.current;
    if (!fx.group.visible) return;
    fx.stars.material.uniforms.uT.value = clock.current;
    const scale = gl.domElement.height / (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360));
    for (const o of [fx.list[0], fx.list[1]]) (o.material as THREE.ShaderMaterial).uniforms.uScale.value = scale;
  });

  return <primitive object={fx.group} />;
};
