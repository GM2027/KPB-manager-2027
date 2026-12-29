/**
 * 3D 중계 — 방송 카메라 (렌더링하는 카메라는 항상 한 대)
 *
 * 경기 이벤트 → Broadcast Director(연출 결정) → Camera State Machine(전환 관리) → Camera Rig(위치·초점) 순으로 이어진다.
 */
import React, { useContext, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { direct, type DirectorOptions, type GameSituation } from '../broadcast/director';
import { CameraStateMachine } from '../broadcast/stateMachine';
import { Damped, guardPose, parkShot } from '../broadcast/cameraRig';
import type { FieldDimensions, Vec3 } from '../fieldGeometry';
import type { CameraShot } from '../types';
import { PlaybackContext } from './playbackState';

/** 카메라 종류별 따라붙는 시간 (초): 위치 · 시선 · 화각 */
const EASE: Partial<Record<CameraShot, [number, number, number]>> = {
  infield: [0.7, 0.24, 0.5],
  relay: [0.7, 0.2, 0.45],
  outfield: [0.6, 0.16, 0.5],
  homerun: [0.6, 0.14, 0.6],
  landing: [0.8, 0.22, 0.6],
  foul: [0.5, 0.16, 0.4],
  fielder: [0.6, 0.22, 0.5],
  runner: [0.42, 0.16, 0.5],
  path: [0.2, 0.2, 0.2],
};

export interface BroadcastCameraProps {
  enabled: boolean;
  dome?: boolean;
  dims: FieldDimensions;
  park: string | null;
  homeTeamId: string;
  options: DirectorOptions;
  /** 이번 장면 직전의 경기 상황 */
  situation: React.MutableRefObject<GameSituation>;
}

export const BroadcastCamera: React.FC<BroadcastCameraProps> = ({ enabled, dome, dims, park, homeTeamId, options, situation }) => {
  const pb = useContext(PlaybackContext);
  const { camera, scene } = useThree();
  const machine = useMemo(() => new CameraStateMachine(), []);
  const v = useMemo(
    () => ({
      d: Array.from({ length: 7 }, () => new Damped(0)),
      look: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      eye: new THREE.Vector3(),
      at: new THREE.Vector3(),
      up: new THREE.Vector3(0, 1, 0),
    }),
    []
  );
  const run = useRef<{ key: string; opt: DirectorOptions | null; serial: number; shot: CameraShot | null; ball: Vec3 | null; speed: number; seg: number }>({ key: '', opt: null, serial: -1, shot: null, ball: null, speed: 0, seg: -1 });

  useFrame((state, dtRaw) => {
    if (!pb || !enabled) return;
    const st = pb.current;
    const now = state.clock.elapsedTime;
    const dt = Math.min(0.1, dtRaw);
    const r = run.current;
    const script = st.script;
    const cam = camera as THREE.PerspectiveCamera;

    // ── 연출 결정 ──
    const key = `${script.key}|${st.switchedAtMs}`;
    if (r.key !== key || r.opt !== options) {
      const fresh = r.key !== key;
      r.key = key;
      r.opt = options;
      machine.load(direct(script, situation.current, options).filter((x) => fresh || x.t > st.t));
    }
    let shot: CameraShot;
    let follow: string | undefined;
    let base: number | undefined;
    let pos: Vec3 | undefined;
    let cut: boolean;
    let since: number;
    const override = st.cameraOverride;
    const seg = st.replay && st.plan ? st.plan.segments[st.segment ?? 0] : null;
    if (seg) {
      ({ shot, follow, base, pos } = seg);
      cut = r.seg !== st.switchedAtMs;
      since = (performance.now() - st.switchedAtMs) / 1000;
      r.serial = -1;
    } else if (override && override !== 'free') {
      shot = override;
      cut = r.shot !== shot;
      since = 9;
      r.serial = -1;
    } else {
      machine.update(st.t, now);
      const c = machine.current;
      ({ shot, follow, base, pos } = c);
      cut = r.serial !== machine.serial && (c.cut || r.serial < 0);
      since = now - machine.since;
      r.serial = machine.serial;
    }
    r.seg = seg ? st.switchedAtMs : -1;
    if (r.shot === null) cut = true;

    // ── 위치 ──
    const ball = st.ballPos;
    if (ball && r.ball && st.step > 1e-4) {
      const sp = Math.hypot(ball[0] - r.ball[0], ball[1] - r.ball[1], ball[2] - r.ball[2]) / st.step;
      r.speed += (Math.min(60, sp) - r.speed) * Math.min(1, dt * 3);
    }
    r.ball = ball;
    const batter = script.cast.find((c) => c.role === 'B');
    const batterPos = batter ? st.actorPos.get(batter.actorId) : null;
    const actor = follow && follow !== 'ball' ? st.actorPos.get(follow) ?? null : null;
    const live = script.cast.map((c) => st.actorPos.get(c.actorId)).filter((p): p is Vec3 => Boolean(p));
    const spec = guardPose(
      parkShot(shot, {
        ball,
        actor: actor ?? (shot === 'runner' ? batterPos ?? null : null),
        batterX: batterPos && Math.abs(batterPos[0]) < 3 ? Math.sign(batterPos[0]) * 0.95 : -0.95,
        aspect: cam.aspect,
        dome,
        base,
        pos,
        since,
        offenseHome: script.offenseTeamId === homeTeamId,
        ballSpeed: r.speed,
        dims,
        park,
      }),
      dims,
      shot === 'broadcast' || shot === 'aerial' ? [] : live
    );
    const goal = [...spec.pos, ...spec.target, spec.fov];
    // 빠른 배속에서는 그만큼 빨리 따라붙어 공을 놓치지 않게
    const quick = Math.max(1, st.rate) ** 0.8;
    const ez = EASE[shot] ?? [0.45, 0.25, 0.45];
    v.d.forEach((d, i) => (cut ? d.set(goal[i]) : d.to(goal[i], ez[i < 3 ? 0 : i < 6 ? 1 : 2], dt * quick)));
    const p = v.d.map((d) => d.value);
    v.eye.set(p[0], Math.max(0.5, p[1]), p[2]);
    v.q.setFromRotationMatrix(v.look.lookAt(v.eye, v.at.set(p[3], p[4], p[5]), v.up));
    cam.position.copy(v.eye);
    // 시선은 사원수 보간으로 한 번 더 부드럽게 (컷이면 바로)
    if (cut) cam.quaternion.copy(v.q);
    else cam.quaternion.slerp(v.q, 1 - Math.exp(-22 * quick * dt));
    // 담장을 넘긴 순간에만 아주 살짝 흔들림
    if (shot === 'landing' && script.summary.outcome === 'hr' && since < 0.5) cam.rotateX(Math.sin(since * 60) * 0.0012 * (1 - since * 2));
    if (Math.abs(cam.fov - p[6]) > 0.01) {
      cam.fov = p[6];
      cam.updateProjectionMatrix();
    }
    r.shot = shot;
    // 후처리(배경 흐림)가 읽는 값
    scene.userData.lens = spec.blur && st.rate <= 2 ? { focus: spec.focus ?? 10, blur: spec.blur } : null;
    st.shot = shot;
    st.cameraState = seg ? 'REPLAY' : machine.state;
  });
  return null;
};
