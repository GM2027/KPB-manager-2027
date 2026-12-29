/**
 * 3D 중계 — 야구공(궤적·그림자·잔상)
 */
import React, { useContext, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Vec3 } from '../fieldGeometry';
import { solvePitch } from '../pitchPhysics';
import type { BallKey, CameraShot } from '../types';
import { createRibbon, smoothAt } from './ballRibbon';
import { PlaybackContext, sampleBall, type PlaybackState } from './playbackState';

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

/** 계획된 송구 시작점 */
const relPos = (st: PlaybackState, t: number): Vec3 => sampleBall(st.script.ball, t) ?? [0, 0, 0];

/** 궤적 선을 보여 주는 카메라 (클로즈업·타구 추적에서는 몸을 가로지르는 선이 되므로 숨김) */
const PATH_SHOTS = new Set<CameraShot>(['broadcast', 'catcher', 'first', 'third', 'aerial']);
const PATH_STYLE = { size: 0.0034, max: 0.06, tail: 0.14 };
const TRAIL_STYLE = { size: 0.0032, max: 0.12, tail: 0 };

/** 투구 궤적(구종과 관계없이 흰색 · 사용자 요청): 릴리스부터 공까지 이어지는 부드러운 띠 */
export const PitchPath: React.FC = () => {
  const pb = useContext(PlaybackContext);
  const { camera } = useThree();
  const ribbon = useMemo(() => createRibbon(96), []);
  useEffect(() => () => ribbon.dispose(), [ribbon]);
  useFrame(() => {
    const st = pb?.current;
    const f = st?.script.pitchFlight;
    const path = st?.flight?.path;
    ribbon.mesh.visible = false;
    if (!st || !f || !path || path.length < 2 || st.t < f.tRelease || (st.shot && !PATH_SHOTS.has(st.shot))) return;
    const end = path[path.length - 1].t;
    const gone = (st.t - end) / PATH_HOLD;
    if (gone >= 1) return;
    const head = Math.min(end, st.t);
    const at = (u: number) => sampleBall(path, f.tRelease + (head - f.tRelease) * u) ?? path[0].pos;
    // 도착하고 잠깐 그대로 두었다가 던진 쪽부터 지움
    ribbon.update(at, camera as THREE.PerspectiveCamera, PATH_STYLE, 1, Math.max(0, (gone - 0.35) / 0.65));
  });
  return <primitive object={ribbon.mesh} />;
};

export const Ball: React.FC<{ trail: boolean; shadows: boolean; model?: THREE.Object3D | null }> = ({ trail, shadows, model }) => {
  const modelClone = useMemo(() => (model ? model.clone(true) : null), [model]);
  const pb = useContext(PlaybackContext);
  const ball = useRef<THREE.Mesh>(null);
  const blob = useRef<THREE.Mesh>(null);
  const { camera } = useThree();
  const ribbon = useMemo(() => createRibbon(48), []);
  const hist = useRef<{ p: Vec3; t: number }[]>([]);
  useEffect(() => () => ribbon.dispose(), [ribbon]);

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
    // 뜬공을 잡은 뒤: 던지기 전까지 공은 글러브 안에 (마지막에 던지는 자리로 이어짐)
    const gh = st.gloveHold;
    if (p && gh && gh.key === st.script.key && st.t >= gh.t0 && st.t < gh.t1 && Math.abs(gh.t - st.t) < 0.25) {
      const u = Math.max(0, 1 - (gh.t1 - st.t) / 0.14);
      p = [gh.pos[0] + (p[0] - gh.pos[0]) * u, gh.pos[1] + (p[1] - gh.pos[1]) * u, gh.pos[2] + (p[2] - gh.pos[2]) * u];
      hist.current = [];
    }
    // 송구 받기: 마지막 0.28초 동안 궤적이 실제 글러브 위치로 모이고, 받은 뒤에는 글러브 안에
    const rc = st.receive;
    if (p && rc && rc.key === st.script.key && st.t <= rc.t1 && st.t > rc.t0 - 0.28 && Math.abs(rc.t - st.t) < 0.25) {
      if (st.t >= rc.t0) {
        p = rc.pos;
        hist.current = [];
      } else {
        const u = 1 - (rc.t0 - st.t) / 0.28;
        const k = u * u * (3 - 2 * u);
        const e = relPos(st, rc.t0);
        p = [p[0] + (rc.pos[0] - e[0]) * k, p[1] + (rc.pos[1] - e[1]) * k, p[2] + (rc.pos[2] - e[2]) * k];
      }
    }
    // 야수 송구: 쥐고 있는 동안은 손을 따라가고, 놓은 뒤 0.2초 동안 손 위치에서 송구 궤적으로 이어짐
    const hd = st.throwHold;
    if (p && hd && hd.key === st.script.key && st.t >= hd.t0 && st.t < hd.t1 + 0.2 && (st.t <= hd.t1 ? Math.abs(hd.t - st.t) : hd.t1 - hd.t) < 0.25) {
      const u = st.t <= hd.t1 ? 0 : (st.t - hd.t1) / 0.2;
      const k = 1 - u * u * (3 - 2 * u);
      p = [p[0] + (hd.pos[0] - relPos(st, hd.t1)[0]) * k, p[1] + (hd.pos[1] - relPos(st, hd.t1)[1]) * k, p[2] + (hd.pos[2] - relPos(st, hd.t1)[2]) * k];
      if (st.t <= hd.t1) {
        p = hd.pos;
        hist.current = [];
      }
    }
    st.ballPos = p;
    const m = ball.current;
    const b = blob.current;
    if (!m || !b) return;
    st.ballMesh = m;
    if (!p) {
      m.visible = false;
      b.visible = false;
      ribbon.mesh.visible = false;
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
    const H = hist.current;
    const prev = H[H.length - 1];
    if (prev && (st.t < prev.t || Math.hypot(p[0] - prev.p[0], p[1] - prev.p[1], p[2] - prev.p[2]) > 12)) H.length = 0;
    if (trail && (!prev || st.t > prev.t)) H.push({ p, t: st.t });
    // 재생 시각 0.32초 분량. 빠른 배속에서는 장면이 성기므로 조금 더 길게
    const keep = 0.32 * Math.max(1, st.rate * 0.6);
    while (H.length && st.t - H[0].t > keep) H.shift();
    const len = H.length > 2 ? Math.hypot(p[0] - H[0].p[0], p[1] - H[0].p[1], p[2] - H[0].p[2]) : 0;
    // 투구 궤적이 보이는 동안에는 겹쳐 그리지 않음. 굴러가는 느린 공은 잔상 없음
    const pitched = pf && st.t >= pf.tRelease && st.t <= pf.tPlate && (!st.shot || PATH_SHOTS.has(st.shot));
    if (trail && !pitched && len > 1.2) {
      const pts = H.map((h) => h.p);
      ribbon.update((u) => smoothAt(pts, u), camera as THREE.PerspectiveCamera, TRAIL_STYLE, 0.75 * Math.min(1, (len - 1.2) / 3), 0);
    } else ribbon.mesh.visible = false;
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
      <primitive object={ribbon.mesh} />
    </group>
  );
};

export { computeShot } from '../broadcast/cameraRig';
