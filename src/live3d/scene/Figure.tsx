/**
 * 3D 중계 — 선수·심판 1명 (임시 절차적 모델 + AnimationMixer 클립 전환)
 */
import React, { useContext, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { CastMember, ClipName, Live3DTeamLook } from '../types';
import { buildFigure, getRigClips, isLoopingClip, type FigureLook } from './rig';
import { PlaybackContext, sampleClip, sampleLook, samplePos, sampleVisible } from './playbackState';

const SKIN_TONES = ['#e8b996', '#d9a07a', '#c68a62', '#f0c8a4', '#a8714c', '#7d5236'];
export const BAT_CLIPS = new Set<ClipName>(['bat_stance', 'swing', 'swing_miss', 'check_swing', 'bunt', 'hit_by_pitch']);

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function lookForMember(member: CastMember, team: Live3DTeamLook | null, isHome: boolean): FigureLook {
  if (member.side === 'umpire') {
    return { jersey: '#1e2a44', trim: '#0f172a', pants: '#3b3f46', cap: '#111827', skin: SKIN_TONES[hash(member.actorId) % 4], number: null, name: '', kind: 'umpire', helmet: false };
  }
  const primary = team?.primary ?? '#334155';
  const secondary = team?.secondary ?? '#0f172a';
  const person = member.person;
  const id = person?.id ?? member.actorId;
  return {
    jersey: isHome ? '#f3f4f1' : primary,
    trim: isHome ? primary : '#f3f4f1',
    pants: isHome ? '#f3f4f1' : '#b9bec6',
    cap: isHome ? primary : secondary === '#ffffff' ? primary : secondary,
    skin: SKIN_TONES[hash(id) % SKIN_TONES.length],
    number: person?.number ?? null,
    name: person?.name ?? '',
    kind: member.role === 'C' ? 'catcher' : 'player',
    helmet: member.side === 'offense',
  };
}

interface FigureProps {
  member: CastMember;
  team: Live3DTeamLook | null;
  isHome: boolean;
  shadows: boolean;
}

const _target = new THREE.Vector3();

export const Figure: React.FC<FigureProps> = ({ member, team, isHome, shadows }) => {
  const pb = useContext(PlaybackContext);
  const look = useMemo(() => lookForMember(member, team, isHome), [member, team, isHome]);
  const built = useMemo(() => buildFigure(look), [look]);
  const mixer = useMemo(() => new THREE.AnimationMixer(built.mirror), [built]);
  const actions = useMemo(() => {
    const map = new Map<ClipName, THREE.AnimationAction>();
    for (const [name, clip] of getRigClips()) {
      const a = mixer.clipAction(clip);
      if (!isLoopingClip(name)) {
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
      }
      map.set(name, a);
    }
    return map;
  }, [mixer]);
  const state = useRef<{ clip: ClipName | null; since: number; pos: THREE.Vector3 | null; yaw: number; lastTarget: THREE.Vector3 | null; sceneAt: number }>({
    clip: null,
    since: 0,
    pos: null,
    yaw: 0,
    lastTarget: null,
    sceneAt: 0,
  });

  // 좌투·좌타 = 좌우 반전 (등번호는 다시 반전해 정방향 유지)
  const mirrored = member.side === 'offense'
    ? member.person?.bats === 'L'
    : member.side === 'defense' && member.person?.throws === 'L';
  useEffect(() => {
    built.mirror.scale.x = mirrored ? -1 : 1;
    built.numberPlate.scale.x = mirrored ? -1 : 1;
    built.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = shadows;
    });
    if (built.glove) built.glove.visible = member.side === 'defense';
  }, [built, mirrored, shadows, member.side]);

  useEffect(
    () => () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(built.mirror);
      (built.numberPlate.material as THREE.Material).dispose();
      built.ownedGeometries.forEach((g) => g.dispose());
    },
    [mixer, built]
  );

  useFrame((_, dtRaw) => {
    if (!pb) return;
    const st = pb.current;
    const dt = Math.min(0.1, dtRaw);
    const track = st.script.actors.find((a) => a.actorId === member.actorId);
    const root = built.root;
    if (!track) {
      root.visible = false;
      return;
    }
    const t = st.t;
    const visible = sampleVisible(track.keys, t);
    root.visible = visible;
    const p = samplePos(track.keys, t);
    if (p) {
      _target.set(p[0], p[1], p[2]);
      const s = state.current;
      if (!s.pos) s.pos = _target.clone();
      const fresh = performance.now() - st.switchedAtMs < 650;
      const quick = Math.max(1, st.step / Math.max(1e-3, dt));
      const lambda = (fresh ? 7 : 28) * quick;
      s.pos.lerp(_target, 1 - Math.exp(-lambda * dt));
      if (s.pos.distanceTo(_target) > 25) s.pos.copy(_target);
      root.position.copy(s.pos);
      st.actorPos.set(member.actorId, [s.pos.x, s.pos.y, s.pos.z]);
      // 방향: 지정된 시선 > 이동 방향
      let desiredYaw = s.yaw;
      const lookAt = sampleLook(track.keys, t);
      const moving = s.lastTarget ? _target.distanceTo(s.lastTarget) / Math.max(1e-3, dt) : 0;
      if (moving > 1.2 && s.lastTarget) {
        desiredYaw = Math.atan2(_target.x - s.lastTarget.x, _target.z - s.lastTarget.z);
      } else if (lookAt) {
        desiredYaw = Math.atan2(lookAt[0] - _target.x, lookAt[2] - _target.z);
      }
      let dy = desiredYaw - s.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      s.yaw += dy * (1 - Math.exp(-10 * dt));
      root.rotation.y = s.yaw;
      s.lastTarget = s.lastTarget ? s.lastTarget.copy(_target) : _target.clone();
    }
    // 클립 전환 (crossFade)
    const c = sampleClip(track.keys, t);
    const s = state.current;
    // 새 장면이 앞 장면과 같은 동작·같은 시작 시각이어도 한 번짜리 동작(투구 등)은 처음부터 다시
    const newScene = s.sceneAt !== st.switchedAtMs;
    s.sceneAt = st.switchedAtMs;
    if (c && (c.clip !== s.clip || c.since !== s.since || (newScene && !isLoopingClip(c.clip))) && !(c.clip === s.clip && isLoopingClip(c.clip))) {
      const next = actions.get(c.clip);
      const prev = s.clip ? actions.get(s.clip) : null;
      if (next) {
        next.reset();
        next.time = Math.min(next.getClip().duration, t - c.since - st.step);
        next.setEffectiveWeight(1);
        if (prev && prev !== next) {
          next.crossFadeFrom(prev, 0.18, false);
        }
        next.play();
      }
      s.clip = c.clip;
      s.since = c.since;
      built.bat.visible = BAT_CLIPS.has(c.clip);
    }
    mixer.update(st.step);
  });

  return <primitive object={built.root} />;
};
