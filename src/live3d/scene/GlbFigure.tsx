/**
 * 3D 중계 — GLB 선수 모델 1명 (사용자 제공 모델·모션 + 절차 클립 리타깃)
 * 위치·방향·클립 결정은 절차적 Figure 와 같은 재생 스크립트를 따른다 (엔진 결과와 동일).
 */
import React, { useContext, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { CastMember, ClipName, Live3DTeamLook } from '../types';
import {
  CLIP_MOTION_MAP,
  PLAYER_MODEL_HEIGHT_M,
  PLAYER_TARGET_HEIGHT_M,
  UMPIRE_TEXTURE_URL,
  pitchMotionForArmSlot,
  uniformTextureUrl,
} from '../assetRegistry';
import { cloneSkinned, uniformMaterial, type GlbAssets } from './glbAssets';
import { isLoopingClip } from './rig';
import { BAT_CLIPS } from './Figure';
import { PlaybackContext, sampleClip, sampleLook, samplePos, sampleVisible } from './playbackState';

interface Props {
  member: CastMember;
  team: Live3DTeamLook | null;
  isHome: boolean;
  shadows: boolean;
  assets: GlbAssets;
}

interface Resolved {
  action: THREE.AnimationAction;
  offset: number;
}

const _target = new THREE.Vector3();

export const GlbFigure: React.FC<Props> = ({ member, team, isHome, shadows, assets }) => {
  const pb = useContext(PlaybackContext);

  // 좌투·좌타 = 좌우 반전 모션 (모델은 그대로 두어 유니폼 글자·등번호가 정방향)
  const mirrored = member.side === 'offense' ? member.person?.bats === 'L' : member.side === 'defense' && member.person?.throws === 'L';

  const built = useMemo(() => {
    const root = new THREE.Group();
    const scaler = new THREE.Group();
    scaler.scale.setScalar(PLAYER_TARGET_HEIGHT_M / PLAYER_MODEL_HEIGHT_M);
    const mirror = new THREE.Group();
    const model = cloneSkinned(assets.template);
    mirror.add(model);
    scaler.add(mirror);
    root.add(scaler);
    let rightHand: THREE.Object3D | null = null;
    let leftHand: THREE.Object3D | null = null;
    model.traverse((o) => {
      if (o.name === 'mixamorigRightHand') rightHand = o;
      if (o.name === 'mixamorigLeftHand') leftHand = o;
    });
    // 장비 (손 뼈는 Armature 배율 0.01 을 상속하므로 역배율 적용) — 좌타는 왼손, 좌투 글러브는 오른손
    const topHand = (mirrored ? leftHand : rightHand) as THREE.Object3D | null;
    const gloveHand = (mirrored ? rightHand : leftHand) as THREE.Object3D | null;
    const grip = mirrored ? assets.batInLeftHand : assets.batInRightHand;
    let bat: THREE.Object3D | null = null;
    if (assets.bat && topHand && grip) {
      const holder = new THREE.Group();
      holder.matrixAutoUpdate = false;
      holder.matrix.copy(grip);
      holder.add(assets.bat.clone(true));
      topHand.add(holder);
      bat = holder;
    }
    let glove: THREE.Object3D | null = null;
    if (assets.glove && gloveHand) {
      const holder = new THREE.Group();
      holder.add(assets.glove.clone(true));
      holder.scale.set(mirrored ? -100 : 100, 100, 100);
      holder.position.set(0, 9, 3);
      holder.rotation.set(0, mirrored ? -Math.PI / 2 : Math.PI / 2, 0);
      gloveHand.add(holder);
      glove = holder;
    }
    return { root, mirror, model, bat, glove };
  }, [assets, mirrored]);

  // 유니폼 재질
  useEffect(() => {
    const url = member.side === 'umpire' ? UMPIRE_TEXTURE_URL : uniformTextureUrl(team?.teamId, isHome);
    const mat = uniformMaterial(url, assets.normalMap);
    built.model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh) {
        m.material = mat;
        m.castShadow = shadows;
        m.frustumCulled = false;
      }
    });
    if (built.bat) built.bat.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = shadows) : null));
  }, [built, team?.teamId, isHome, member.side, shadows, assets.normalMap]);

  const mixer = useMemo(() => new THREE.AnimationMixer(built.model), [built]);
  const cache = useRef(new Map<string, THREE.AnimationAction>());
  useEffect(
    () => () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(built.model);
      cache.current.clear();
    },
    [mixer, built]
  );

  const armSlot = member.person?.armSlot;
  const resolve = (c: ClipName): Resolved | null => {
    const m = CLIP_MOTION_MAP[c];
    if (m) {
      const key = m.motion === 'pitch' ? pitchMotionForArmSlot(armSlot) : m.motion;
      const motion = assets.motions.get(key);
      if (motion) {
        const ts = m.timeScale ?? 1;
        const cacheKey = `m:${key}@${ts}`;
        let action = cache.current.get(cacheKey);
        if (!action) {
          const base = mirrored ? assets.mirror(motion.clip) : motion.clip;
          action = mixer.clipAction(ts === 1 ? base : base.clone());
          action.timeScale = ts;
          if (!motion.loop) {
            action.setLoop(THREE.LoopOnce, 1);
            action.clampWhenFinished = true;
          }
          cache.current.set(cacheKey, action);
        }
        const offset = m.sync != null && motion.sync != null ? Math.max(0, motion.sync - m.sync) : 0;
        return { action, offset };
      }
    }
    const proc = assets.procedural.get(c);
    if (!proc) return null;
    const cacheKey = `p:${c}`;
    let action = cache.current.get(cacheKey);
    if (!action) {
      action = mixer.clipAction(mirrored ? assets.mirror(proc) : proc);
      if (!isLoopingClip(c)) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      cache.current.set(cacheKey, action);
    }
    return { action, offset: 0 };
  };

  const state = useRef<{ clip: ClipName | null; since: number; pos: THREE.Vector3 | null; yaw: number; lastTarget: THREE.Vector3 | null; action: THREE.AnimationAction | null }>({
    clip: null,
    since: 0,
    pos: null,
    yaw: 0,
    lastTarget: null,
    action: null,
  });

  useEffect(() => {
    if (built.glove) built.glove.visible = member.side === 'defense';
  }, [built, member.side]);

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
    root.visible = sampleVisible(track.keys, t);
    const p = samplePos(track.keys, t);
    const s = state.current;
    if (p) {
      _target.set(p[0], p[1], p[2]);
      if (!s.pos) s.pos = _target.clone();
      const fresh = performance.now() - st.switchedAtMs < 650;
      s.pos.lerp(_target, 1 - Math.exp(-(fresh ? 7 : 28) * dt));
      if (s.pos.distanceTo(_target) > 25) s.pos.copy(_target);
      root.position.copy(s.pos);
      st.actorPos.set(member.actorId, [s.pos.x, s.pos.y, s.pos.z]);
      let desiredYaw = s.yaw;
      const lookAt = sampleLook(track.keys, t);
      const moving = s.lastTarget ? _target.distanceTo(s.lastTarget) / Math.max(1e-3, dt) : 0;
      if (moving > 1.2 && s.lastTarget) desiredYaw = Math.atan2(_target.x - s.lastTarget.x, _target.z - s.lastTarget.z);
      else if (lookAt) desiredYaw = Math.atan2(lookAt[0] - _target.x, lookAt[2] - _target.z);
      let dy = desiredYaw - s.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      s.yaw += dy * (1 - Math.exp(-10 * dt));
      root.rotation.y = s.yaw;
      s.lastTarget = s.lastTarget ? s.lastTarget.copy(_target) : _target.clone();
    }
    const c = sampleClip(track.keys, t);
    if (c && (c.clip !== s.clip || c.since !== s.since)) {
      const next = resolve(c.clip);
      const cont = CLIP_MOTION_MAP[c.clip]?.continueFrom;
      const keepPlaying = Boolean(next && s.action === next.action && s.clip && cont?.includes(s.clip));
      if (next && !keepPlaying) {
        const prev = s.action;
        next.action.reset();
        next.action.time = Math.max(0, Math.min(next.action.getClip().duration, next.offset + (t - c.since) * next.action.timeScale));
        next.action.setEffectiveWeight(1);
        if (prev && prev !== next.action) next.action.crossFadeFrom(prev, 0.2, false);
        next.action.play();
        s.action = next.action;
      }
      s.clip = c.clip;
      s.since = c.since;
      if (built.bat) built.bat.visible = member.side === 'offense' && BAT_CLIPS.has(c.clip);
    }
    mixer.update(dt * st.rate);
  });

  return <primitive object={built.root} />;
};
