/**
 * 3D 중계 — 홈런 축포 (표시 전용 · 경기 상태와 무관)
 * 축포 신호(sounds 'fireworks' · 공이 담장을 넘는 순간)가 울릴 때 외야 관중석 너머에서 폭죽이 연달아 솟아 터진다.
 * 발사체 = 꼬리 불꽃이 남는 점 · 폭발 = 사방으로 퍼지며 중력으로 처지고 서서히 사라지는 불꽃 (가산 혼합)
 */
import React, { useContext, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { PlaybackContext } from './playbackState';

const PALETTE = ['#ff4d4d', '#ffd34d', '#4dd2ff', '#7dff7d', '#ff7df0', '#ffffff', '#ff9a3d'];
const GRAVITY = -9.8;

interface Shell {
  t0: number;
  from: THREE.Vector3;
  apex: THREE.Vector3;
  rise: number;
  color: THREE.Color;
  color2: THREE.Color;
  burstAt: number;
  sparks: number;
  start: number;
}

/** 원형 불꽃 점 텍스처 */
function sparkTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.85)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const Fireworks: React.FC<{
  /** 값이 바뀔 때마다 한 번 축포 (0 = 없음) */
  trigger: number;
  /** 중앙 담장 거리 (m) — 발사 위치 = 담장 너머 */
  centerM: number;
  /** 한 번에 쏘는 폭죽 수 · 폭죽당 불꽃 수 (화질별) */
  shells: number;
  sparks: number;
  /** 돔구장: 지붕 아래에서 낮고 작게 */
  indoor?: boolean;
}> = ({ trigger, centerM, shells, sparks, indoor }) => {
  const pb = useContext(PlaybackContext);
  const MAX = shells * (sparks + 24);
  const tex = useMemo(sparkTexture, []);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
    g.setDrawRange(0, 0);
    return g;
  }, [MAX]);
  const mat = useMemo(
    () =>
      new THREE.PointsMaterial({
        size: 4,
        map: tex,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
        fog: false,
        toneMapped: false,
      }),
    [tex]
  );
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
    [geo, mat, tex]
  );
  /** 불꽃별 방향(단위 벡터)·속도 배율 — 고정 난수 */
  const dirs = useMemo(() => {
    const d = new Float32Array(sparks * 4);
    for (let i = 0; i < sparks; i++) {
      // 구 위 고른 분포 (피보나치) + 약간 흔들림
      const y = 1 - (2 * (i + 0.5)) / sparks;
      const r = Math.sqrt(1 - y * y);
      const th = i * 2.399963;
      d[i * 4] = Math.cos(th) * r;
      d[i * 4 + 1] = y;
      d[i * 4 + 2] = Math.sin(th) * r;
      d[i * 4 + 3] = 0.85 + ((i * 7919) % 31) / 100;
    }
    return d;
  }, [sparks]);
  const list = useRef<Shell[]>([]);
  const clock = useRef(0);
  const last = useRef(trigger);

  useEffect(() => {
    if (!trigger || trigger === last.current) return;
    last.current = trigger;
    const now = clock.current;
    const R = indoor ? centerM * 0.8 : centerM + 28;
    for (let i = 0; i < shells; i++) {
      // 좌중간 ~ 우중간 담장 너머, 0.3초 간격으로 차례로 발사
      const ang = THREE.MathUtils.degToRad(-38 + (76 * (((i * 3) % shells) + 0.5)) / shells + (Math.random() - 0.5) * 8);
      const from = new THREE.Vector3(Math.sin(ang) * R, 12, -Math.cos(ang) * R);
      if (indoor) from.y = 5;
      const apex = from.clone().multiplyScalar(0.92);
      apex.y = indoor ? 21 + Math.random() * 7 : 58 + Math.random() * 26;
      const c1 = new THREE.Color(PALETTE[(i * 3 + Math.floor(Math.random() * 7)) % PALETTE.length]);
      const c2 = new THREE.Color(PALETTE[(i * 5 + 2) % PALETTE.length]);
      list.current.push({ t0: now + i * 0.3 + Math.random() * 0.08, from, apex, rise: 0.95 + Math.random() * 0.15, color: c1, color2: c2, burstAt: 0, sparks, start: 0 });
    }
  }, [trigger, centerM, shells, sparks, indoor]);

  useFrame((_, dt) => {
    // 재생 시간에 맞춰 움직여 배속·끊김에도 축포 화면 안에서 터짐 (장면이 끝난 뒤에는 실제 시간)
    const step = pb?.current.step ?? 0;
    clock.current += step > 0 ? step : Math.min(dt, 0.1);
    const now = clock.current;
    const L = list.current;
    if (!L.length) {
      if (geo.drawRange.count) geo.setDrawRange(0, 0);
      return;
    }
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const col = geo.getAttribute('color') as THREE.BufferAttribute;
    const P = pos.array as Float32Array;
    const C = col.array as Float32Array;
    let n = 0;
    const put = (x: number, y: number, z: number, c: THREE.Color, k: number) => {
      if (n >= MAX) return;
      P[n * 3] = x;
      P[n * 3 + 1] = y;
      P[n * 3 + 2] = z;
      C[n * 3] = c.r * k;
      C[n * 3 + 1] = c.g * k;
      C[n * 3 + 2] = c.b * k;
      n++;
    };
    const LIFE = 2.6;
    const warm = new THREE.Color('#ffd9a0');
    for (let s = L.length - 1; s >= 0; s--) {
      const sh = L[s];
      const t = now - sh.t0;
      if (t < 0) continue;
      if (t < sh.rise) {
        // 상승: 감속하며 꼭대기로 · 이어진 꼬리 불꽃
        const u = t / sh.rise;
        const e = 1 - (1 - u) * (1 - u);
        for (let k = 0; k < 20; k++) {
          const uk = Math.max(0, e - k * 0.007);
          put(
            THREE.MathUtils.lerp(sh.from.x, sh.apex.x, uk),
            THREE.MathUtils.lerp(sh.from.y, sh.apex.y, uk),
            THREE.MathUtils.lerp(sh.from.z, sh.apex.z, uk),
            warm,
            (1 - k / 20) * 0.8
          );
        }
        continue;
      }
      const b = t - sh.rise;
      if (b > LIFE) {
        L.splice(s, 1);
        continue;
      }
      // 폭발: 초속 ~32m 로 퍼지고 공기 저항으로 감속 · 중력으로 처짐 · 끝에 반짝이며 사라짐
      const drag = (1 - Math.exp(-1.6 * b)) / 1.6;
      const fall = 0.5 * GRAVITY * 0.35 * b * b;
      const fade = Math.max(0, 1 - b / LIFE);
      const twinkle = b > LIFE * 0.6 ? 0.55 + 0.45 * Math.sin(now * 40 + s) : 1;
      for (let i = 0; i < sh.sparks; i++) {
        const sp = (indoor ? 13 : 32) * dirs[i * 4 + 3] * drag;
        const c = i % 3 === 0 ? sh.color2 : sh.color;
        put(sh.apex.x + dirs[i * 4] * sp, sh.apex.y + dirs[i * 4 + 1] * sp + fall, sh.apex.z + dirs[i * 4 + 2] * sp, c, fade * fade * twinkle * 1.6);
      }
      // 처음 0.15초 섬광
      if (b < 0.15) for (let k = 0; k < 8; k++) put(sh.apex.x, sh.apex.y, sh.apex.z, warm, 2 - b * 10);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    geo.setDrawRange(0, n);
    geo.computeBoundingSphere();
  });

  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={5} />;
};
