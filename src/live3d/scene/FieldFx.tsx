/**
 * 3D 중계 — 그라운드 효과 (발밑 접촉 그림자 · 흙먼지 · 잔디 조각 · 현장음 신호)
 *
 * 입자는 미리 만든 묶음을 돌려 쓰고(Object Pooling) 한 번에 그린다. 언제 어디서 생기는지는 이미 정해진
 * 재생 장면(선수 위치·동작·공 위치)만 보고 정하므로 경기 결과와 무관하고 리플레이에서도 똑같이 나온다.
 */
import React, { useContext, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { fenceDistanceAt, SECOND_BASE, type FieldDimensions, type Vec3 } from '../fieldGeometry';
import type { SoundCue } from '../types';
import { air } from './air';
import { PlaybackContext, sampleClip } from './playbackState';

/** 화질별 입자 상한 */
export const FX_PARTICLES = { low: 0, medium: 220, high: 420, ultra: 700 } as const;
const FEET_MAX = 64;

/** 흙 위인가 (내야 흙 띠 · 마운드 · 타석 · 경고 트랙) */
export function onDirt(x: number, z: number, dims: FieldDimensions, turf = false): boolean {
  const home = Math.hypot(x, z);
  if (home < 4 || Math.hypot(x, z + 18.44) < 2.75) return true;
  const bases: Vec3[] = [[19.4, 0, -19.4], SECOND_BASE, [-19.4, 0, -19.4]];
  if (bases.some((b) => Math.hypot(x - b[0], z - b[2]) < 3.2)) return true;
  const inner = Math.abs(x) + Math.abs(z + 19.396) < 19.6;
  if (!turf && !inner && -z > Math.abs(x) - 1.5 && Math.hypot(x, z + 18.44) < 28.5) return true;
  const deg = (Math.atan2(x, -z) * 180) / Math.PI;
  return Math.abs(deg) < 45 && home > fenceDistanceAt(dims, deg) - 4.5;
}

const soft = (() => {
  let t: THREE.CanvasTexture | null = null;
  return () => {
    if (t) return t;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.45, 'rgba(255,255,255,.55)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    return (t = new THREE.CanvasTexture(c));
  };
})();

function contactShadows(): THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  g.setAttribute('aDark', new THREE.InstancedBufferAttribute(new Float32Array(FEET_MAX), 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { tSoft: { value: soft() } },
    vertexShader: /* glsl */ `attribute float aDark; varying vec2 vUv; varying float vD; void main() { vUv = uv; vD = aDark; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `varying vec2 vUv; varying float vD; uniform sampler2D tSoft; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, texture2D(tSoft, vUv).a * vD); }`,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.InstancedMesh(g, m, FEET_MAX);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.name = 'ContactShadows';
  mesh.renderOrder = 1;
  return mesh;
}

interface Grain {
  life: number;
  max: number;
  v: THREE.Vector3;
  size: number;
  grow: number;
  /** 떨어지는 조각(잔디·흙덩이)이면 중력, 먼지면 공기 저항 */
  heavy: boolean;
}

class ParticlePool {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private grains: Grain[];
  private pos: THREE.BufferAttribute;
  private look: THREE.BufferAttribute;
  private col: THREE.BufferAttribute;
  private next = 0;
  alive = 0;
  constructor(readonly size: number) {
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(size * 3), 3);
    this.look = new THREE.BufferAttribute(new Float32Array(size * 2), 2);
    this.col = new THREE.BufferAttribute(new Float32Array(size * 3), 3);
    for (const a of [this.pos, this.look, this.col]) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('aLook', this.look);
    g.setAttribute('aCol', this.col);
    const m = new THREE.ShaderMaterial({
      uniforms: { tSoft: { value: soft() }, uScale: { value: 600 }, uLight: { value: 1 } },
      vertexShader: /* glsl */ `attribute vec2 aLook; attribute vec3 aCol; uniform float uScale; varying float vA; varying vec3 vC;
        void main() { vec4 e = viewMatrix * vec4(position, 1.0); vA = aLook.y; vC = aCol; gl_Position = projectionMatrix * e; gl_PointSize = aLook.y > 0.0 ? clamp(uScale * aLook.x / -e.z, 1.0, 160.0) : 0.0; }`,
      fragmentShader: /* glsl */ `varying float vA; varying vec3 vC; uniform sampler2D tSoft; uniform float uLight; void main() { if (vA <= 0.0) discard; gl_FragColor = vec4(vC * uLight, texture2D(tSoft, gl_PointCoord).a * vA);
        #include <colorspace_fragment>
      }`,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.name = 'Particles';
    this.grains = Array.from({ length: size }, () => ({ life: 0, max: 1, v: new THREE.Vector3(), size: 0, grow: 0, heavy: false }));
  }
  emit(p: Vec3, v: Vec3, color: THREE.Color, o: { size: number; grow?: number; life: number; heavy?: boolean; spread?: number }): void {
    const i = this.next;
    this.next = (i + 1) % this.size;
    const g = this.grains[i];
    const r = () => Math.random() - 0.5;
    const k = o.spread ?? 1;
    g.life = g.max = o.life * (0.7 + Math.random() * 0.6);
    g.v.set(v[0] + r() * k, v[1] + Math.random() * k * 0.6, v[2] + r() * k);
    g.size = o.size * (0.7 + Math.random() * 0.6);
    g.grow = o.grow ?? 0;
    g.heavy = Boolean(o.heavy);
    this.pos.setXYZ(i, p[0] + r() * 0.2, p[1], p[2] + r() * 0.2);
    const s = 0.85 + Math.random() * 0.3;
    this.col.setXYZ(i, color.r * s, color.g * s, color.b * s);
    this.col.needsUpdate = true;
  }
  update(dt: number): void {
    if (dt <= 0) return;
    const wind = air.uWind.value;
    let alive = 0;
    for (let i = 0; i < this.size; i++) {
      const g = this.grains[i];
      if (g.life <= 0) continue;
      g.life -= dt;
      if (g.life <= 0) {
        this.look.setXY(i, 0, 0);
        continue;
      }
      alive += 1;
      if (g.heavy) g.v.y -= 9.8 * dt;
      else {
        g.v.multiplyScalar(Math.exp(-2.6 * dt));
        g.v.x += wind * 0.8 * dt;
      }
      const y = this.pos.getY(i) + g.v.y * dt;
      this.pos.setXYZ(i, this.pos.getX(i) + g.v.x * dt, Math.max(0.02, y), this.pos.getZ(i) + g.v.z * dt);
      if (y < 0.02) g.v.set(0, 0, 0);
      const u = g.life / g.max;
      this.look.setXY(i, g.size + g.grow * (1 - u), g.heavy ? Math.min(1, u * 3) : 0.36 * u * u);
    }
    // 살아 있는 입자가 없으면 아예 그리지 않음
    this.points.visible = alive > 0;
    if (alive || this.alive) this.pos.needsUpdate = this.look.needsUpdate = true;
    this.alive = alive;
  }
  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}

export interface FieldFxProps {
  tier: keyof typeof FX_PARTICLES;
  dims: FieldDimensions;
  turf: boolean;
  wet: boolean;
  night: boolean;
  dirt: string;
  grass: string;
  /** 현장음 (발소리·송구·슬라이딩·바운드) */
  onFoley: (cue: SoundCue, at: Vec3, volume: number) => void;
}

const _m = new THREE.Matrix4();

export const FieldFx: React.FC<FieldFxProps> = ({ tier, dims, turf, wet, night, dirt, grass, onFoley }) => {
  const pb = useContext(PlaybackContext);
  const { camera, size } = useThree();
  const shadow = useMemo(contactShadows, []);
  const pool = useMemo(() => (FX_PARTICLES[tier] ? new ParticlePool(FX_PARTICLES[tier]) : null), [tier]);
  const colors = useMemo(() => ({ dirt: new THREE.Color(dirt).lerp(new THREE.Color('#d8c2a8'), 0.35), grass: new THREE.Color(grass), chalk: new THREE.Color('#e8e4da') }), [dirt, grass]);
  useEffect(
    () => () => {
      shadow.geometry.dispose();
      shadow.material.dispose();
      shadow.dispose();
    },
    [shadow]
  );
  useEffect(() => () => pool?.dispose(), [pool]);
  const mem = useRef({ key: '', t: 0, feet: new Map<string, { down: boolean; at: number }>(), ball: null as Vec3 | null, vy: 0, throws: 0, catches: 0, slide: new Set<string>() });

  useFrame(() => {
    const st = pb?.current;
    if (!st) return;
    const cam = camera as THREE.PerspectiveCamera;
    const s = mem.current;
    const scene = `${st.script.key}|${st.switchedAtMs}`;
    if (s.key !== scene) {
      s.key = scene;
      s.ball = null;
      s.vy = 0;
      s.slide.clear();
      s.throws = st.script.events.filter((e) => e.type === 'throw' && e.t < st.t).length;
      s.catches = st.script.sounds.filter((e) => e.t < st.t).length;
    }
    const dt = st.step;
    const scale = size.height / (2 * Math.tan((cam.fov * Math.PI) / 360));
    const dark = night ? 0.5 : 0.42;

    // ── 발밑 접촉 그림자 · 디딤 ──
    const attr = shadow.geometry.getAttribute('aDark') as THREE.InstancedBufferAttribute;
    let n = 0;
    const stain = (x: number, y: number, z: number, w: number, a: number) => {
      if (n >= FEET_MAX || a < 0.02) return;
      _m.makeScale(w, 1, w).setPosition(x, y + 0.015, z);
      shadow.setMatrixAt(n, _m);
      attr.setX(n, a);
      n += 1;
    };
    for (const c of st.script.cast) {
      const p = st.actorPos.get(c.actorId);
      const feet = st.feet?.get(c.actorId);
      if (!p || (feet && !feet.visible)) continue;
      if (!feet || feet.at !== st.frame) {
        stain(p[0], p[1], p[2], 0.95, dark * 0.8);
        continue;
      }
      stain(p[0], p[1], p[2], 1.15, dark * 0.45);
      const fast = feet.speed > 3;
      for (let k = 0; k < 2; k++) {
        const x = feet.p[k * 3];
        const y = feet.p[k * 3 + 1];
        const z = feet.p[k * 3 + 2];
        const lift = Math.max(0, y - p[1] - 0.09);
        stain(x, p[1], z, 0.42 + lift * 0.6, dark * Math.max(0, 1 - lift * 2.6));
        const id = `${c.actorId}${k}`;
        const f = s.feet.get(id) ?? { down: true, at: 0 };
        s.feet.set(id, f);
        if (lift > 0.12) f.down = false;
        else if (!f.down && lift < 0.05) {
          f.down = true;
          if (!fast || dt <= 0) continue;
          const soil = onDirt(x, z, dims, turf);
          if (pool && !wet)
            for (let i = 0; i < (soil ? 4 : 2); i++)
              if (soil) pool.emit([x, p[1] + 0.05, z], [0, 0.35, 0], colors.dirt, { size: 0.14, grow: 0.5, life: 0.6, spread: 0.7 });
              else if (!turf) pool.emit([x, p[1] + 0.04, z], [0, 1.1, 0], colors.grass, { size: 0.025, life: 0.5, heavy: true, spread: 1.6 });
          if (!st.replay && Math.hypot(x - cam.position.x, z - cam.position.z) < 45) onFoley('step', [x, 0, z], soil ? 0.5 : 0.35);
        }
      }
      // 슬라이딩: 몸이 땅을 쓸고 지나가는 동안 먼지
      const track = st.script.actors.find((a) => a.actorId === c.actorId);
      const clip = track ? sampleClip(track.keys, st.t) : null;
      if (clip && (clip.clip === 'slide' || clip.clip === 'slide_head') && st.t - clip.since < 0.8) {
        const id = `${c.actorId}@${clip.since}`;
        if (!s.slide.has(id)) {
          s.slide.add(id);
          if (!st.replay) onFoley('slide', p, 0.9);
        }
        if (pool && dt > 0 && feet.speed > 0.8) {
          const count = Math.min(10, Math.ceil(dt * (wet ? 60 : 190)));
          for (let i = 0; i < count; i++)
            if (wet) pool.emit([p[0], 0.05, p[2]], [0, 1.6, 0], colors.chalk, { size: 0.05, life: 0.4, heavy: true, spread: 3 });
            else pool.emit([p[0], 0.06, p[2]], [0, 0.55, 0], colors.dirt, { size: 0.3, grow: 1.25, life: 1.15, spread: 1.9 });
        }
      }
    }
    shadow.count = n;
    shadow.instanceMatrix.needsUpdate = true;
    attr.needsUpdate = true;

    // ── 공: 바운드 · 송구 · 포구 ──
    const b = st.ballPos;
    if (b && s.ball && dt > 1e-4) {
      const vy = (b[1] - s.ball[1]) / dt;
      if (s.vy < -1.2 && vy > -0.2 && b[1] < 0.5) {
        const hard = Math.min(1, -s.vy / 14);
        const soil = onDirt(b[0], b[2], dims, turf);
        if (pool)
          for (let i = 0; i < 5 + hard * 9; i++)
            if (soil && !wet) pool.emit([b[0], 0.05, b[2]], [0, 0.6, 0], colors.dirt, { size: 0.16, grow: 0.6, life: 0.7, spread: 1.4 });
            else pool.emit([b[0], 0.05, b[2]], [0, 1.6, 0], wet ? colors.chalk : colors.grass, { size: 0.03, life: 0.55, heavy: true, spread: 2.4 });
        if (!st.replay) onFoley('bounce', b, 0.3 + hard * 0.6);
      }
      s.vy = vy;
    }
    s.ball = b;
    let thrown = 0;
    for (const e of st.script.events) if (e.type === 'throw' && e.t < st.t) thrown += 1;
    if (thrown > s.throws && b && !st.replay) onFoley('throw', b, 0.6);
    s.throws = thrown;
    let heard = 0;
    for (const e of st.script.sounds) {
      if (e.t >= st.t) break;
      heard += 1;
      if (heard <= s.catches || (e.cue !== 'glove' && e.cue !== 'mitt') || !b) continue;
      // 글러브에 꽂히는 순간: 글러브가 밀리는 신호
      st.caught = { t: e.t, pos: b };
    }
    s.catches = heard;

    if (pool) {
      pool.points.material.uniforms.uScale.value = scale;
      pool.points.material.uniforms.uLight.value = night ? 0.8 : 1;
      pool.update(dt);
    }
  });
  return (
    <>
      <primitive object={shadow} />
      {pool && <primitive object={pool.points} />}
    </>
  );
};
