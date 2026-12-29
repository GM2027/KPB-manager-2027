/**
 * 3D 중계 — 야구공(궤적·그림자·잔상) / 방송 카메라 연출
 */
import React, { useContext, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Vec3 } from '../fieldGeometry';
import { solvePitch } from '../pitchPhysics';
import type { BallKey, CameraShot } from '../types';
import { PlaybackContext, sampleBall, type PlaybackState } from './playbackState';

const TRAIL = 18;
/** 궤적 선이 도착 뒤 남아 있는 시간 (재생 시각 기준 초) */
const PATH_HOLD = 1.1;

/**
 * 이번 투구의 비행 경로. 릴리스 순간 실제 손 위치를 알면 그 자리에서 같은 도착점·같은 도착 시각으로 다시 계산하고,
 * 모르면(빠른 배속·간이 모델) 계획된 경로를 그대로 쓴다.
 */
function flightPath(st: PlaybackState, hand: Vec3 | null): BallKey[] {
  const f = st.script.pitchFlight!;
  const p = st.script.pitch;
  const end = f.tMitt ?? f.tPlate;
  const planned = st.script.ball.filter((k) => k.t >= f.tRelease - 1e-4 && k.t <= end + 1e-4);
  if (!hand || !p || Math.hypot(hand[0] - f.release[0], hand[1] - f.release[1], hand[2] - f.release[2]) > 0.9) return planned;
  const s = solvePitch({ pitchType: p.pitchType, velocityKmh: p.velocityKmh, from: hand, target: f.target, traits: f.traits, id: p.id });
  const k = (f.tPlate - f.tRelease) / s.duration;
  return [...s.path.map((q) => ({ t: f.tRelease + q.t * k, pos: q.pos })), ...planned.filter((q) => q.t > f.tPlate + 1e-4)];
}

const FASTBALL = new Set(['포심', '투심', '싱커', '커터']);
const OFFSPEED = new Set(['체인지업', '서클체인지업', '포크볼', '스플리터', '너클볼']);
/** 궤적 색: 속구 = 빨강, 변화구 = 하늘색, 오프스피드 = 연두 */
export function pitchPathColor(type: string | undefined): string {
  return !type || FASTBALL.has(type) ? '#ff5a4d' : OFFSPEED.has(type) ? '#9be15d' : '#4fc3f7';
}

const RIBBON = 56;
/** 투구 궤적 선: 릴리스부터 공까지 이어지는 얇은 띠 (카메라를 향함 · 그리기 1회) */
export const PitchPath: React.FC = () => {
  const pb = useContext(PlaybackContext);
  const { camera } = useThree();
  const mesh = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RIBBON * 6), 3));
    const col = new Float32Array(RIBBON * 8);
    const idx: number[] = [];
    for (let i = 0; i < RIBBON; i++) {
      for (let k = 0; k < 2; k++) col.set([1, 1, 1, 0.1 + 0.8 * (i / (RIBBON - 1))], (i * 2 + k) * 4);
      if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 4));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
    m.frustumCulled = false;
    m.visible = false;
    m.renderOrder = 5;
    return m;
  }, []);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
    [mesh]
  );
  const v = useMemo(() => ({ dir: new THREE.Vector3(), eye: new THREE.Vector3(), side: new THREE.Vector3() }), []);
  useFrame(() => {
    const st = pb?.current;
    const f = st?.script.pitchFlight;
    const path = st?.flight?.path;
    if (!st || !f || !path || path.length < 2 || st.t < f.tRelease) {
      mesh.visible = false;
      return;
    }
    const end = path[path.length - 1].t;
    const left = end + PATH_HOLD - st.t;
    if (left <= 0) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    mesh.material.opacity = Math.min(1, left / 0.4);
    mesh.material.color.set(pitchPathColor(st.script.pitch?.pitchType));
    const head = Math.min(end, st.t);
    const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const at = (i: number) => sampleBall(path, f.tRelease + ((head - f.tRelease) * i) / (RIBBON - 1)) ?? path[0].pos;
    let a = at(0);
    for (let i = 0; i < RIBBON; i++) {
      const p = at(i);
      const b = at(Math.min(RIBBON - 1, i + 1));
      v.dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      v.eye.copy(camera.position).sub(v.side.set(p[0], p[1], p[2]));
      const dist = v.eye.length();
      v.side.crossVectors(v.dir, v.eye);
      if (v.side.lengthSq() < 1e-12) v.side.set(1, 0, 0);
      // 가까운 카메라에서는 가늘게, 먼 중계 카메라에서도 보이게
      v.side.setLength(Math.min(0.045, 0.008 + dist * 0.0008));
      pos.setXYZ(i * 2, p[0] - v.side.x, p[1] - v.side.y, p[2] - v.side.z);
      pos.setXYZ(i * 2 + 1, p[0] + v.side.x, p[1] + v.side.y, p[2] + v.side.z);
      a = p;
    }
    pos.needsUpdate = true;
  });
  return <primitive object={mesh} />;
};

export const Ball: React.FC<{ trail: boolean; shadows: boolean; model?: THREE.Object3D | null }> = ({ trail, shadows, model }) => {
  const modelClone = useMemo(() => (model ? model.clone(true) : null), [model]);
  const pb = useContext(PlaybackContext);
  const ball = useRef<THREE.Mesh>(null);
  const blob = useRef<THREE.Mesh>(null);
  const trailGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(TRAIL * 3), 3));
    return g;
  }, []);
  const trailMat = useMemo(() => new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45 }), []);
  const trailLine = useMemo(() => new THREE.Line(trailGeo, trailMat), [trailGeo, trailMat]);
  const hist = useRef<Vec3[]>([]);
  useEffect(
    () => () => {
      trailGeo.dispose();
      trailMat.dispose();
    },
    [trailGeo, trailMat]
  );

  // 투구 전 공 쥐기 상태 (스크립트마다 새로): 글러브 → (두 손이 모였다 떨어지면) 던지는 손 → 릴리스 후 궤적으로 자연스럽게 이어짐
  const hold = useRef<{ scene: number; together: boolean; inHand: boolean; last: Vec3 | null; lastT: number }>({ scene: 0, together: false, inHand: false, last: null, lastT: 0 });
  const axis = useMemo(() => new THREE.Vector3(1, 0, 0), []);

  useFrame(() => {
    if (!pb) return;
    const st = pb.current;
    let p = sampleBall(st.script.ball, st.t);
    const ph = st.script.pitchHold;
    const hs = hold.current;
    // 리플레이는 같은 스크립트를 다시 재생하므로 장면 전환 시각으로 구분
    if (hs.scene !== st.switchedAtMs) {
      hs.scene = st.switchedAtMs;
      st.flight = null;
      hs.together = false;
      hs.inHand = false;
      hs.last = null;
    }
    if (ph && p) {
      const hands = st.handPos?.get(ph.actorId);
      // 손 위치가 이번 재생 시각 근처에 갱신된 경우만 사용
      const fresh = hands && Math.abs(hands.t - st.t) < 0.25;
      if (st.t < ph.tRelease && hands && fresh) {
        const d = Math.hypot(hands.glove[0] - hands.throw[0], hands.glove[1] - hands.throw[1], hands.glove[2] - hands.throw[2]);
        if (d < 0.22) hs.together = true;
        // 세트 자세에서 손이 글러브 안에 모였다가 떨어지는 순간(테이크백) 던지는 손으로 · 늦어도 릴리스 0.3초 전
        if (!hs.inHand && ((hs.together && d > 0.3) || st.t > ph.tRelease - 0.3)) hs.inHand = true;
        p = hs.inHand ? hands.throw : hands.glove;
        hs.last = p;
        hs.lastT = hands.t;
        hist.current = []; // 쥐고 있는 동안은 잔상 없음
      } else if (st.t < ph.tRelease) {
        // 손 위치를 아직 모름(첫 프레임·3D 모델 없는 선수): 공중에 띄우지 않고 릴리스까지 숨김
        p = null;
        hist.current = [];
      } else if (st.script.pitchFlight) {
        // 릴리스: 손을 떠난 바로 그 자리에서 시작하는 하나의 궤적 (이어 붙이거나 꺾지 않음)
        if (!st.flight) {
          // (손이 아주 빨라 릴리스 시각과 조금만 어긋나도 자리가 크게 달라짐 → 그때는 동작에서 잰 표준 릴리스 지점 사용)
          const at = hands && Math.abs(hands.t - ph.tRelease) < 0.008 ? hands.throw : hs.last && ph.tRelease - hs.lastT < 0.008 ? hs.last : null;
          st.flight = { key: st.script.key, path: flightPath(st, at) };
          hist.current = [];
        }
        const path = st.flight.path;
        if (st.t <= path[path.length - 1].t) p = sampleBall(path, st.t) ?? p;
      } else if (st.t < ph.tRelease + 0.1 && hs.last) {
        // 견제구: 마지막 손 위치에서 송구 궤적으로 이어 붙임 (순간 이동 방지)
        const u = (st.t - ph.tRelease) / 0.1;
        const l = hs.last;
        p = [l[0] + (p[0] - l[0]) * u, l[1] + (p[1] - l[1]) * u, l[2] + (p[2] - l[2]) * u];
      }
    }
    st.ballPos = p;
    const m = ball.current;
    const b = blob.current;
    if (!m || !b) return;
    if (!p) {
      m.visible = false;
      b.visible = false;
      trailLine.visible = false;
      hist.current = [];
      return;
    }
    m.visible = true;
    m.position.set(p[0], p[1], p[2]);
    // 실밥이 도는 방향 = 이 공의 회전축
    const pf = st.script.pitchFlight;
    if (pf && st.t >= pf.tRelease && st.t <= pf.tPlate) {
      axis.set(pf.spinAxis[0], pf.spinAxis[1], pf.spinAxis[2]);
      m.quaternion.setFromAxisAngle(axis, ((st.t - pf.tRelease) * pf.rpm * Math.PI) / 30);
    }
    // 멀리 있는 공도 보이도록 높이에 따라 약간 확대
    const sc = 1 + Math.min(2.2, Math.max(0, p[1] - 3) * 0.05);
    m.scale.setScalar(sc);
    b.visible = p[1] < 40;
    b.position.set(p[0], 0.03, p[2]);
    const bs = 0.6 + Math.min(1.4, p[1] * 0.04);
    b.scale.set(bs, bs, bs);
    ((b.material as THREE.MeshBasicMaterial).opacity = Math.max(0.08, 0.45 - p[1] * 0.012));
    if (trail) {
      hist.current.push(p);
      if (hist.current.length > TRAIL) hist.current.shift();
      const arr = trailGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < TRAIL; i++) {
        const q = hist.current[Math.max(0, hist.current.length - TRAIL + i)] ?? p;
        arr.setXYZ(i, q[0], q[1], q[2]);
      }
      arr.needsUpdate = true;
      trailGeo.computeBoundingSphere();
      trailLine.visible = hist.current.length > 2;
    } else {
      trailLine.visible = false;
    }
  });

  return (
    <group>
      <mesh ref={ball} castShadow={shadows}>
        <sphereGeometry args={[0.055, 14, 10]} />
        <meshStandardMaterial color="#ffffff" emissive="#d9d9d9" emissiveIntensity={0.35} roughness={0.4} visible={!modelClone} />
        {modelClone && <primitive object={modelClone} />}
      </mesh>
      <mesh ref={blob} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.16, 16]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.35} depthWrite={false} />
      </mesh>
      <primitive object={trailLine} />
    </group>
  );
};

interface ShotSpec {
  pos: Vec3;
  target: Vec3;
  fov: number;
}

/** 카메라 위치·시선 계산 (follow: 공 또는 선수) */
export function computeShot(shot: CameraShot, ctx: { ball: Vec3 | null; actor: Vec3 | null; batterX: number; aspect?: number; dome?: boolean }): ShotSpec {
  const ball = ctx.ball;
  // 타구·주자 추적 화면: 선수가 크게 보이도록 가까이 잡되, 세로로 긴 화면은 좌우가 잘리지 않게 넓힘
  const wide = Math.min(1.7, Math.max(1, 1.3 / (ctx.aspect && ctx.aspect > 0 ? ctx.aspect : 16 / 9)));
  switch (shot) {
    case 'broadcast': {
      // 중견수 뒤 망원 중계 카메라 — 투수·타자·포수가 화면을 채우도록 클로즈업.
      // 화면 비율에 맞춰 화각 조정 (세로 화면은 가로 폭 기준으로 타석 양쪽이 잘리지 않게)
      const aspect = ctx.aspect && ctx.aspect > 0 ? ctx.aspect : 16 / 9;
      // 실제 KBO 중계 구도: 카메라를 3루 쪽으로 살짝 비켜 투수가 화면 왼쪽 앞, 타자·포수·심판이 오른쪽,
      // 그 뒤 백스톱 광고판까지 한 화면에 들어오게 조금 넓게
      const viewH = Math.max(9.6, 7.4 / aspect); // 홈 플레이트 위치에서 보이는 세로 높이(m)
      const dist = 49.5;
      const fov = (2 * Math.atan(viewH / 2 / dist) * 180) / Math.PI;
      // 세로 화면은 시선을 낮춰 관중석 대신 투수·타자가 가운데 오게
      return { pos: [-7.5, 4.8, -52], target: [0.6, aspect < 1 ? 0.7 : 2.3, -2.5], fov };
    }
    case 'catcher':
      return { pos: [0, 1.85, 5.2], target: [0, 1.3, -18.4], fov: 27 };
    case 'batter':
      return { pos: [ctx.batterX > 0 ? -2.6 : 2.6, 1.55, -2.6], target: [ctx.batterX, 1.3, -0.2], fov: 24 };
    case 'pitcher':
      return { pos: [2.4, 2.0, -12.5], target: [0, 1.5, -18.2], fov: 25 };
    case 'infield': {
      const tgt: Vec3 = ball ? [ball[0] * 0.75, 0.5, ball[2] * 0.75 - 4] : [0, 0, -18];
      return { pos: [tgt[0] * 0.3, 17, 16], target: tgt, fov: 27 * wide };
    }
    case 'outfield': {
      const tgt: Vec3 = ball ?? [0, 2, -60];
      const d = Math.hypot(tgt[0], tgt[2]);
      return { pos: [tgt[0] * 0.12, 14 + tgt[1] * 0.25, 16], target: [tgt[0], tgt[1] * 0.85, tgt[2]], fov: Math.max(12, 31 - d * 0.15) * wide };
    }
    case 'homerun': {
      const tgt: Vec3 = ball ?? [0, 20, -100];
      return { pos: [tgt[0] * 0.08, 8 + tgt[1] * 0.2, 10], target: [tgt[0], tgt[1], tgt[2]], fov: 36 };
    }
    case 'aerial':
      // 돔구장은 지붕 아래 천장에서 내려다봄
      if (ctx.dome) return { pos: [-20, 33, 14], target: [3, 0, -46], fov: 62 };
      return { pos: [-38, 96, 62], target: [0, 0, -42], fov: 42 };
    case 'runner': {
      const a: Vec3 = ctx.actor ?? [0, 0, -19];
      return { pos: [a[0] * 0.55 + 6, 13, a[2] * 0.55 + 19], target: [a[0], 1, a[2]], fov: 25 * wide };
    }
    default:
      return { pos: [1.6, 6.2, -52], target: [0, 1, 0], fov: 13 };
  }
}

export const CameraDirector: React.FC<{ enabled: boolean; dome?: boolean }> = ({ enabled, dome }) => {
  const pb = useContext(PlaybackContext);
  const { camera } = useThree();
  const cur = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; fov: number; shot: string } | null>(null);
  const tmpPos = useMemo(() => new THREE.Vector3(), []);
  const tmpTgt = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, dtRaw) => {
    if (!pb || !enabled) return;
    const st = pb.current;
    const dt = Math.min(0.1, dtRaw);
    let shot: CameraShot = 'broadcast';
    let follow: string | undefined;
    const override = st.cameraOverride;
    if (override && override !== 'free') {
      shot = override;
    } else {
      for (const c of st.script.camera) {
        if (c.t <= st.t) {
          shot = c.shot;
          follow = c.follow;
        }
      }
      if (st.replay) {
        // 리플레이: 다른 각도
        shot = shot === 'homerun' || shot === 'outfield' ? 'aerial' : shot === 'infield' ? 'catcher' : shot;
      }
    }
    const batter = st.script.cast.find((c) => c.role === 'B');
    const batterPos = batter ? st.actorPos.get(batter.actorId) : null;
    const actor = follow && follow !== 'ball' ? st.actorPos.get(follow) ?? null : batterPos ?? null;
    const spec = computeShot(shot, { ball: st.ballPos, actor, batterX: batterPos?.[0] ?? -0.95, aspect: (camera as THREE.PerspectiveCamera).aspect, dome });
    tmpPos.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    tmpTgt.set(spec.target[0], spec.target[1], spec.target[2]);
    const persp = camera as THREE.PerspectiveCamera;
    if (!cur.current) {
      cur.current = { pos: tmpPos.clone(), target: tmpTgt.clone(), fov: spec.fov, shot };
    }
    const c = cur.current;
    // 컷 전환: 중계 카메라 ↔ 근접 카메라는 즉시 컷, 추적 카메라는 부드럽게 보간
    const hardCut = c.shot !== shot && (shot === 'broadcast' || shot === 'catcher' || shot === 'batter' || shot === 'pitcher' || c.shot === 'broadcast');
    if (hardCut) {
      c.pos.copy(tmpPos);
      c.target.copy(tmpTgt);
      c.fov = spec.fov;
    } else {
      const kp = 1 - Math.exp(-3.2 * dt);
      const kt = 1 - Math.exp(-6 * dt);
      c.pos.lerp(tmpPos, kp);
      c.target.lerp(tmpTgt, kt);
      c.fov += (spec.fov - c.fov) * kp;
    }
    c.shot = shot;
    persp.position.copy(c.pos);
    persp.lookAt(c.target);
    if (Math.abs(persp.fov - c.fov) > 0.01) {
      persp.fov = c.fov;
      persp.updateProjectionMatrix();
    }
  });
  return null;
};
