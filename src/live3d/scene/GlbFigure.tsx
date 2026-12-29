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
  foreignUniformUrl,
  pitchMotionForArmSlot,
} from '../assetRegistry';
import { cloneSkinned, makeBackDecal, playerUniformMaterial, type GlbAssets } from './glbAssets';
import { isLoopingClip } from './rig';
import { resolveUniformKit } from '../uniformKit';
import { modularUniform } from './uniformMaterial';
import { gloveMatrix, thumbSide, wearGlove, type WornGlove } from './gloveFit';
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
const _S = new THREE.Vector3();
const _E = new THREE.Vector3();
const _W = new THREE.Vector3();
const _T = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();

/** 뼈의 월드 회전을 delta 만큼 돌린 값으로 지역 회전 갱신 */
function rotateBoneWorld(bone: THREE.Object3D, delta: THREE.Quaternion): void {
  bone.getWorldQuaternion(_q1);
  _q1.premultiply(delta);
  if (bone.parent) {
    bone.parent.getWorldQuaternion(_q2);
    _q1.premultiply(_q2.invert());
  }
  bone.quaternion.copy(_q1);
  bone.updateMatrixWorld(true);
}

/**
 * 2관절 IK (어깨-팔꿈치-손목): 손목을 목표점으로. 팔꿈치는 현재 굽힘 방향을 유지.
 * weight 로 원래 자세와 섞는다.
 */
function solveArmIK(arm: THREE.Object3D, fore: THREE.Object3D, hand: THREE.Object3D, target: THREE.Vector3, weight: number): void {
  arm.getWorldPosition(_S);
  fore.getWorldPosition(_E);
  hand.getWorldPosition(_W);
  const la = _S.distanceTo(_E);
  const lb = _E.distanceTo(_W);
  _T.copy(_W).lerp(target, weight);
  const toT = _a.copy(_T).sub(_S);
  const d = Math.min(Math.max(toT.length(), Math.abs(la - lb) + 1e-4), la + lb - 1e-4);
  const dir = toT.normalize();
  // 팔꿈치 굽힘 방향 (현재 팔꿈치의 dir 수직 성분)
  const pole = _b.copy(_E).sub(_S);
  pole.sub(dir.clone().multiplyScalar(pole.dot(dir)));
  if (pole.lengthSq() < 1e-8) pole.set(0, -1, 0).sub(dir.clone().multiplyScalar(-dir.y));
  pole.normalize();
  const cosA = THREE.MathUtils.clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  const newE = _S.clone().add(dir.clone().multiplyScalar(la * cosA)).add(pole.multiplyScalar(la * sinA));
  rotateBoneWorld(arm, new THREE.Quaternion().setFromUnitVectors(_E.clone().sub(_S).normalize(), newE.clone().sub(_S).normalize()));
  fore.getWorldPosition(_E);
  hand.getWorldPosition(_W);
  const goal = _S.clone().add(dir.clone().multiplyScalar(d));
  rotateBoneWorld(fore, new THREE.Quaternion().setFromUnitVectors(_W.clone().sub(_E).normalize(), goal.sub(_E).normalize()));
}

/** 재질이 해당 장비 객체에 속하는지 */
function isUnder(mat: THREE.Material, obj: THREE.Object3D): boolean {
  let hit = false;
  obj.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).material === mat) hit = true;
  });
  return hit;
}

/** 손가락 굽힘 각도 (마디 1·2·3, 라디안) */
const FINGER_POSE = {
  relax: [0.22, 0.38, 0.22],
  ball: [0.5, 0.62, 0.35],
  grip: [1.15, 1.25, 0.7],
} as const;

const _M = new THREE.Matrix4();
const _Mi = new THREE.Matrix4();
const _P = new THREE.Vector3();
const _Q = new THREE.Quaternion();
const _Sc = new THREE.Vector3();
const _Y = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();

/** 달리기 모션 1주기(0.63s)가 실제 속도 약 6m/s 에 해당 — 이동 속도에 맞춰 재생 속도 조절(발 미끄러짐 감소) */
const RUN_REF_SPEED = 6;
/** 임팩트 앞뒤로 배트를 공에 맞추는 시간 (초) */
const CONTACT_WINDOW = 0.1;
const BOTTOM_GRIP_Y = -0.4; // 배트 고정 공간: 윗손 손바닥 -0.31, 아랫손 손바닥 -0.40 (m)

/**
 * 화면 밖 선수는 그리지 않음 (선수 1명 약 1만 삼각형).
 * 몸 크기의 2배 여유 — 슬라이딩·점프·팔 뻗기에도 잘리지 않게. 같은 모델은 한 번만 계산.
 */
const bodySpheres = new WeakMap<THREE.BufferGeometry, THREE.Sphere>();
function cullByBody(m: THREE.SkinnedMesh): void {
  let sphere = bodySpheres.get(m.geometry);
  if (!sphere) {
    m.updateWorldMatrix(true, true);
    m.computeBoundingSphere();
    sphere = m.boundingSphere!.clone();
    sphere.radius *= 2;
    bodySpheres.set(m.geometry, sphere);
  }
  m.boundingSphere = sphere.clone();
  m.frustumCulled = true;
}

export const GlbFigure: React.FC<Props> = ({ member, team, isHome, shadows, assets }) => {
  const pb = useContext(PlaybackContext);

  // 좌투·좌타 = 좌우 반전 모션 (모델은 그대로 두어 유니폼 글자·등번호가 정방향)
  const mirrored = member.side === 'offense' ? member.person?.bats === 'L' : member.side === 'defense' && member.person?.throws === 'L';

  // 외국인 선수 모델 (백인·흑인·라틴) — 못 불러왔으면 예전 일체형 모델(전용 유니폼이 있는 구단만) → 기본 모델 순
  const bodyKey = member.side !== 'umpire' ? member.person?.body : undefined;
  const variant = (bodyKey && assets.athleteBodies.get(bodyKey)) || null;
  const bodyUrl = bodyKey && !variant ? foreignUniformUrl(team?.teamId, bodyKey) : null;
  const body = bodyKey && bodyUrl ? assets.bodies?.get(bodyKey) ?? null : null;

  // 모듈형 선수 모델 (몸 + 상의·하의·모자 분리). 뼈대가 기본 모델과 같아 모션·장비 위치는 그대로 쓴다
  const modular = body ? null : variant ?? assets.athlete;

  const built = useMemo(() => {
    const root = new THREE.Group();
    const scaler = new THREE.Group();
    scaler.scale.setScalar(PLAYER_TARGET_HEIGHT_M / PLAYER_MODEL_HEIGHT_M);
    const mirror = new THREE.Group();
    const model = cloneSkinned(body ? body.template : modular ?? assets.template);
    mirror.add(model);
    scaler.add(mirror);
    root.add(scaler);
    let rightHand: THREE.Object3D | null = null;
    let leftHand: THREE.Object3D | null = null;
    const bones = new Map<string, THREE.Object3D>();
    const fingers: { bone: THREE.Object3D; rest: THREE.Quaternion; axis: THREE.Vector3; joint: number; right: boolean; thumb: boolean }[] = [];
    model.traverse((o) => {
      const curl = o.userData.curl as number[] | undefined;
      if (curl) fingers.push({ bone: o, rest: o.quaternion.clone(), axis: new THREE.Vector3(curl[0], curl[1], curl[2]), joint: Number(o.name.slice(-1)) - 1, right: o.name.startsWith('Right'), thumb: o.name.includes('Thumb') });
      if (o.name === 'mixamorigRightHand') rightHand = o;
      if (o.name === 'mixamorigLeftHand') leftHand = o;
      if (o.name.startsWith('mixamorig')) bones.set(o.name.slice(9), o);
    });
    // 배트 아랫손 (우타 = 왼손, 좌타 = 오른손)
    const side = mirrored ? 'Right' : 'Left';
    const bottomArm = { arm: bones.get(side + 'Arm') ?? null, fore: bones.get(side + 'ForeArm') ?? null, hand: bones.get(side + 'Hand') ?? null };
    const topArm = { hand: (mirrored ? leftHand : rightHand) as THREE.Object3D | null };
    // 손목 기본(바인드) 회전 — 서 있는 자세에서 손목을 곧게 펴는 데 사용
    const wristRest = (['LeftHand', 'RightHand'] as const)
      .map((n) => bones.get(n))
      .filter((b): b is THREE.Object3D => Boolean(b))
      .map((b) => ({ bone: b, rest: b.quaternion.clone() }));
    // 장비 (손 뼈는 Armature 배율 0.01 을 상속하므로 역배율 적용) — 좌타는 왼손, 좌투 글러브는 오른손
    const topHand = (mirrored ? leftHand : rightHand) as THREE.Object3D | null;
    const gloveHand = (mirrored ? rightHand : leftHand) as THREE.Object3D | null;
    const grip = body ? (mirrored ? body.batInLeftHand : body.batInRightHand) : mirrored ? assets.batInLeftHand : assets.batInRightHand;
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
    let worn: WornGlove | null = null;
    if (assets.glove && gloveHand) {
      const holder = new THREE.Group();
      holder.add(assets.glove.clone(true));
      holder.matrixAutoUpdate = false;
      const side = mirrored ? 'Right' : 'Left';
      // 다른 체형 리그는 손 뼈가 비틀린 정도가 달라 실제 손 모양에 맞춤
      holder.matrix.copy(gloveMatrix(mirrored, member.role === 'C', body ? thumbSide(model, side) : null));
      gloveHand.add(holder);
      glove = holder;
      worn = wearGlove({ model, glove, side });
    }
    // 보호 장비 — 기본 자세(모델 공간)의 목표 위치를 뼈 기준 변환으로 고정 (모션을 따라 움직임)
    root.updateMatrixWorld(true);
    const gearMats: THREE.MeshStandardMaterial[] = [];
    const attach = (src: THREE.Object3D | null, boneName: string, pos: [number, number, number], flipX = false, kind = '', yaw = 0, pitch = 0): THREE.Object3D | null => {
      const bone = bones.get(boneName);
      if (!src || !bone) return null;
      // 체형 모델이 다르면 해당 뼈의 기본 자세 위치 차만큼 옮김 (머리 높이가 다른 모델의 헬멧·마스크 등)
      const at = new THREE.Vector3(...pos);
      const shift = body?.boneShift?.get(boneName);
      if (shift) at.add(shift);
      const world = new THREE.Matrix4().compose(
        at,
        new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')),
        new THREE.Vector3(flipX ? -1 : 1, 1, 1)
      );
      const holder = new THREE.Group();
      holder.matrixAutoUpdate = false;
      holder.matrix.copy(new THREE.Matrix4().copy(bone.matrixWorld).invert().multiply(model.matrixWorld).multiply(world));
      const obj = src.clone(true);
      obj.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          const mat = (m.material as THREE.MeshStandardMaterial).clone();
          m.material = mat;
          gearMats.push(mat);
        }
      });
      holder.add(obj);
      holder.userData.gear = kind;
      bone.add(holder);
      return holder;
    };
    const role = member.role;
    const isCatcher = member.side === 'defense' && role === 'C';
    const isPlateUmp = member.side === 'umpire' && member.actorId === 'U:HP';
    // 포수는 챙을 뒤로 돌린 헬멧 위에 마스크를 쓴다 (타자·주자는 챙이 앞)
    const helmet =
      member.side === 'offense' && member.role !== 'T'
        ? attach(assets.helmet, 'Head', [0.006, 1.625, -0.035], mirrored, 'helmet')
        : isCatcher
          ? attach(assets.helmet, 'Head', [0.002, 1.632, -0.098], false, 'helmet', Math.PI, 0.22)
          : null;
    // 모자는 야수·심판, 헬멧은 공격·포수 (둘 다 머리 뼈에 고정). 헬멧을 못 불러오면 모자를 그대로 씀
    if (modular) {
      const cap = model.getObjectByName('Cap');
      const scalp = model.getObjectByName('Scalp');
      if (cap) cap.visible = !helmet;
      if (scalp) scalp.visible = Boolean(helmet);
    }
    const gear: THREE.Object3D[] = [];
    if (isCatcher || isPlateUmp) {
      for (const g of [
        attach(assets.catcherMask, 'Head', [0.004, 1.59, 0.045], false, 'mask'),
        attach(assets.chestProtector, 'Spine1', [0, 1.13, 0.045], false, 'chest'),
        isCatcher ? attach(assets.legGuard?.left ?? null, 'LeftLeg', [0.18, 0.33, 0.035], false, 'legL') : null,
        isCatcher ? attach(assets.legGuard?.right ?? null, 'RightLeg', [-0.175, 0.33, 0.035], false, 'legR') : null,
      ])
        if (g) gear.push(g);
    }
    // 공 쥐는 위치: 던지는 손(우투 = 오른손) 손목 뼈에서 손가락 쪽으로 약 8cm (손 뼈 좌표는 cm 단위 · 글러브와 같은 방식)
    const ballInHand = new THREE.Vector3(0, 8, 0);
    if (body) ballInHand.applyQuaternion(body.handCorr[mirrored ? 'Left' : 'Right']);
    return { root, mirror, model, bat, glove, worn: worn as WornGlove | null, gloveHand, bottomArm, topArm, ballInHand, wristRest, grip: grip ? grip.clone() : null, helmet, gear, gearMats, fingers };
  }, [assets, body, modular, mirrored, member.side, member.role, member.actorId]);

  // 장비 색: 헬멧 = 공격팀 대표색 (광택), 포수 장비 = 수비팀 대표색을 어둡게, 심판 = 검정
  useEffect(() => {
    const umpire = member.side === 'umpire';
    const base = new THREE.Color(umpire ? '#202227' : team?.primary ?? '#1f2937');
    // 모듈형 유니폼: 헬멧은 그 유니폼의 모자 색
    const helmetColor = modular && !umpire ? new THREE.Color(resolveUniformKit({ team, isHome, person: null }).design.cap) : base;
    for (const mat of built.gearMats) {
      const isHelmet = built.helmet ? isUnder(mat, built.helmet) : false;
      mat.color.copy(isHelmet ? helmetColor : base.clone().lerp(new THREE.Color('#111318'), 0.45));
      mat.roughness = isHelmet ? 0.32 : 0.6;
      mat.metalness = 0.05;
      mat.needsUpdate = true;
    }
    if (built.helmet) built.helmet.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = shadows) : null));
    for (const g of built.gear) g.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = shadows) : null));
  }, [built, modular, team?.teamId, team?.primary, team?.secondary, team?.shortName, isHome, member.side, shadows]);
  useEffect(() => () => built.gearMats.forEach((m) => m.dispose()), [built]);

  // 유니폼 재질
  useEffect(() => {
    const umpire = member.side === 'umpire';
    const kit = resolveUniformKit({ team, isHome, person: member.person, umpire, body: body ? bodyKey : null });
    const suit = modular ? modularUniform(kit, assets.normalMap) : null;
    const decal = !suit && kit.back ? makeBackDecal(kit.back.name, kit.back.number, kit.lettering.fill, kit.lettering.stroke) : null;
    const uni = suit ? null : playerUniformMaterial(kit.textureUrl, body ? body.normalMap : assets.normalMap, decal);
    built.model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      const isCap = modular != null && o.name === 'Cap';
      if (m.isSkinnedMesh || isCap) {
        // 모듈형: 옷·모자만 구단 유니폼, 피부는 모델 자체 재질
        if (uni) m.material = uni.material;
        else if (suit && o.name === 'Jersey') m.material = suit.jersey;
        else if (suit && o.name === 'Pants') m.material = suit.pants;
        else if (suit && isCap) m.material = suit.cap;
        m.castShadow = shadows;
        if (m.isSkinnedMesh) cullByBody(m);
      }
    });
    if (built.bat) built.bat.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = shadows) : null));
    return () => {
      uni?.dispose();
      suit?.dispose();
    };
  }, [built, body, bodyKey, bodyUrl, modular, team?.teamId, team?.primary, team?.secondary, team?.shortName, isHome, member.side, member.person?.name, member.person?.number, shadows, assets.normalMap]);

  /** 손가락: 배트를 쥔 두 손 · 공을 쥔 손 · 힘을 뺀 손 */
  const setFingers = (hold: 'grip' | 'ball' | 'relax') => {
    const throwRight = !mirrored;
    for (const f of built.fingers) {
      const pose = hold === 'grip' ? 'grip' : hold === 'ball' && f.right === throwRight ? 'ball' : 'relax';
      const k = f.thumb ? 0.45 : 1;
      f.bone.quaternion.copy(f.rest).multiply(_q1.setFromAxisAngle(f.axis, FINGER_POSE[pose][f.joint] * k));
    }
  };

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
          const base0 = mirrored ? assets.mirror(motion.clip) : motion.clip;
          const base = body ? body.retarget(base0) : base0;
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
    const bodyProc = body?.procedural?.get(c);
    const proc = bodyProc ?? assets.procedural.get(c);
    if (!proc) return null;
    const cacheKey = `p:${c}`;
    let action = cache.current.get(cacheKey);
    if (!action) {
      let clip: THREE.AnimationClip;
      if (bodyProc && body) clip = mirrored ? body.mirror(bodyProc) : bodyProc;
      else {
        const p0 = mirrored ? assets.mirror(proc) : proc;
        clip = body ? body.retarget(p0) : p0;
      }
      action = mixer.clipAction(clip);
      if (!isLoopingClip(c)) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      cache.current.set(cacheKey, action);
    }
    return { action, offset: 0 };
  };

  const state = useRef<{ clip: ClipName | null; since: number; pos: THREE.Vector3 | null; yaw: number; lastTarget: THREE.Vector3 | null; action: THREE.AnimationAction | null; speed: number; grip: number; settled: boolean; wrist: number; sceneAt: number }>({
    clip: null,
    since: 0,
    pos: null,
    yaw: 0,
    lastTarget: null,
    action: null,
    speed: 0,
    grip: 0,
    settled: false,
    wrist: 0,
    sceneAt: 0,
  });

  useEffect(() => {
    // 수비 = 글러브 착용(속에 든 손만 가림), 타격·주루·심판 = 글러브 없이 원래 손
    built.worn?.setWorn(member.side === 'defense');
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
      // 빠른 배속에서는 그만큼 빨리 따라붙어 공과 어긋나지 않게
      const quick = Math.max(1, st.step / Math.max(1e-3, dt));
      s.pos.lerp(_target, 1 - Math.exp(-(fresh ? 7 : 28) * quick * dt));
      // 멀리 떨어졌거나 리플레이로 시각이 건너뛴 첫 프레임은 바로 그 자리로
      if (s.pos.distanceTo(_target) > 25 || (st.snapAtMs === st.switchedAtMs && s.sceneAt !== st.switchedAtMs)) s.pos.copy(_target);
      root.position.copy(s.pos);
      st.actorPos.set(member.actorId, [s.pos.x, s.pos.y, s.pos.z]);
      let desiredYaw = s.yaw;
      const lookAt = sampleLook(track.keys, t);
      const moving = s.lastTarget ? _target.distanceTo(s.lastTarget) / Math.max(1e-3, dt) : 0;
      s.speed += (moving / Math.max(0.15, st.step / Math.max(1e-3, dt)) - s.speed) * (1 - Math.exp(-6 * dt));
      if (moving > 1.2 && s.lastTarget) desiredYaw = Math.atan2(_target.x - s.lastTarget.x, _target.z - s.lastTarget.z);
      else if (lookAt && s.clip !== 'slide' && s.clip !== 'slide_head') desiredYaw = Math.atan2(lookAt[0] - _target.x, lookAt[2] - _target.z);
      let dy = desiredYaw - s.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      s.yaw += dy * (1 - Math.exp(-10 * quick * dt));
      root.rotation.y = s.yaw;
      s.lastTarget = s.lastTarget ? s.lastTarget.copy(_target) : _target.clone();
    }
    const c = sampleClip(track.keys, t);
    // 새 장면이 앞 장면과 같은 동작·같은 시작 시각이어도 (던지는 도중 다음 투구로 넘긴 경우) 한 번짜리 동작은 처음부터 다시
    const newScene = s.sceneAt !== st.switchedAtMs;
    s.sceneAt = st.switchedAtMs;
    if (c && (c.clip !== s.clip || c.since !== s.since || (newScene && !isLoopingClip(c.clip)))) {
      const next = resolve(c.clip);
      const cont = CLIP_MOTION_MAP[c.clip]?.continueFrom;
      const keepPlaying = Boolean(next && s.action === next.action && s.clip && cont?.includes(s.clip));
      if (next && !keepPlaying) {
        const prev = s.action;
        next.action.reset();
        // (바로 아래 mixer.update 가 이번 프레임 몫을 더하므로 그만큼 뺀 시각에서 시작)
        next.action.time = Math.min(next.action.getClip().duration, next.offset + (t - c.since - st.step) * next.action.timeScale);
        next.action.setEffectiveWeight(1);
        if (prev && prev !== next.action) next.action.crossFadeFrom(prev, 0.26, false);
        next.action.play();
        s.action = next.action;
      }
      s.clip = c.clip;
      s.since = c.since;
      s.settled = false;
      if (built.bat) built.bat.visible = member.side === 'offense' && BAT_CLIPS.has(c.clip);
      setFingers(built.bat?.visible ? 'grip' : member.side === 'defense' ? 'ball' : 'relax');
    }
    // 달리기 재생 속도 = 실제 이동 속도
    const cm = s.clip ? CLIP_MOTION_MAP[s.clip] : undefined;
    if (s.action && cm?.motion === 'run') {
      s.action.timeScale = THREE.MathUtils.clamp(s.speed / RUN_REF_SPEED, 0.55, 1.45);
    }
    mixer.update(st.step);

    // 서 있는 자세(idle)에서는 손목을 곧게 폄 (자연스럽게 0.4초에 걸쳐)
    s.wrist = THREE.MathUtils.clamp(s.wrist + (s.clip === 'idle' ? dt : -dt) / 0.4, 0, 1);
    if (s.wrist > 0) for (const w of built.wristRest) w.bone.quaternion.slerp(w.rest, s.wrist);

    // 투구 마무리 동작이 끝나면 마지막 프레임(팔을 든 자세)에 멈춰 있지 않고 차렷 자세로 돌아감
    if (s.clip === 'pitch_follow' && !s.settled && s.action && s.action.time >= s.action.getClip().duration - 1e-3) {
      const rest = resolve('idle');
      if (rest && rest.action !== s.action) {
        const prev = s.action;
        rest.action.reset();
        rest.action.setEffectiveWeight(1);
        rest.action.crossFadeFrom(prev, 0.45, false);
        rest.action.play();
        s.action = rest.action;
      }
      s.settled = true;
    }

    // 투구 전 공 쥐기: 이 선수가 공을 쥔 투수면 글러브 주머니·던지는 손 위치를 매 프레임 기록 (Ball 이 따라감)
    const hold = st.script.pitchHold;
    if (hold && hold.actorId === member.actorId && root.visible && t <= hold.tRelease + 0.2 && built.topArm.hand) {
      root.updateMatrixWorld(true);
      // 손바닥·손가락 사이에 공
      _a.copy(built.ballInHand);
      built.topArm.hand.localToWorld(_a);
      const gl = built.glove ?? built.gloveHand;
      if (gl) gl.getWorldPosition(_b);
      else _b.copy(_a);
      if (!st.handPos) st.handPos = new Map();
      st.handPos.set(member.actorId, { glove: [_b.x, _b.y, _b.z], throw: [_a.x, _a.y, _a.z], t });
    }

    // 배트 방향: 윗손 고정 그립(준비 자세에서 세운 배트). 손목이 돌아 배트 끝이 땅을 향하면
    // 위로 뒤집어(어깨 뒤로 감기는 팔로스루) 눕거나 땅을 찌르지 않게 한다.
    const holdingBat = Boolean(built.bat?.visible && root.visible);
    if (holdingBat && built.bat && built.grip && built.topArm.hand) {
      const th = built.topArm.hand;
      root.updateMatrixWorld(true);
      _M.multiplyMatrices(th.matrixWorld, built.grip);
      _M.decompose(_P, _Q, _Sc);
      _dir.copy(_Y).applyQuaternion(_Q);
      if (_dir.y < 0) {
        const half = 0.43 * _Sc.y - 0.12 * _Sc.y; // 배트 중심 ~ 윗손 손바닥
        _a.copy(_P).addScaledVector(_dir, -half); // 손바닥 위치
        _b.set(_dir.x, -0.8 * _dir.y, _dir.z).normalize();
        _q1.setFromUnitVectors(_dir, _b);
        _Q.premultiply(_q1);
        _P.copy(_a).addScaledVector(_b, half);
      }
      // 맞히는 스윙: 임팩트 앞뒤 짧은 순간 배트를 공이 지나가는 지점으로 살짝 맞춤
      const pf = st.script.pitchFlight;
      if (pf?.contact && t > pf.tPlate - CONTACT_WINDOW && t < pf.tPlate + CONTACT_WINDOW) {
        let w = 1 - Math.abs(t - pf.tPlate) / CONTACT_WINDOW;
        _dir.copy(_Y).applyQuaternion(_Q);
        const half = 0.31 * _Sc.y;
        _a.copy(_P).addScaledVector(_dir, -half);
        _b.set(pf.target[0], pf.target[1], pf.target[2]).sub(_a).normalize();
        const ang = _dir.angleTo(_b);
        // 이미 크게 돌아간 뒤에는 억지로 끌어오지 않음
        w *= 1 - THREE.MathUtils.smoothstep(ang, 1, 1.9);
        if (w > 0) {
          _q1.setFromUnitVectors(_dir, _b);
          _Q.premultiply(_q2.identity().slerp(_q1, w * w * (3 - 2 * w)));
          _dir.copy(_Y).applyQuaternion(_Q);
          _P.copy(_a).addScaledVector(_dir, half);
        }
      }
      _M.compose(_P, _Q, _Sc);
      built.bat.matrix.copy(_Mi.copy(th.matrixWorld).invert().multiply(_M));
      built.bat.matrixWorldNeedsUpdate = true;
      built.bat.updateMatrixWorld(true);
    }

    // 배트를 두 손으로: 아랫손을 배트 손잡이로 (IK)
    s.grip += ((holdingBat ? 1 : 0) - s.grip) * (1 - Math.exp(-12 * dt));
    const { arm, fore, hand } = built.bottomArm;
    if (s.grip > 0.01 && built.bat && arm && fore && hand) {
      root.updateMatrixWorld(true);
      const target = new THREE.Vector3(0, BOTTOM_GRIP_Y, 0).applyMatrix4(built.bat.matrixWorld);
      // 손목 뼈 원점은 손바닥보다 약 6cm 팔꿈치 쪽
      fore.getWorldPosition(_E);
      hand.getWorldPosition(_W);
      target.sub(_W.clone().sub(_E).normalize().multiplyScalar(0.06));
      solveArmIK(arm, fore, hand, target, s.grip);
    }

    // 포수: 공이 들어오는 자리로 미트를 뻗어 받음
    const pf = st.script.pitchFlight;
    if (pf && pf.tMitt !== null && pf.mitt && member.role === 'C' && member.side === 'defense' && built.glove && arm && fore && hand) {
      const reach = THREE.MathUtils.smoothstep(t, pf.tPlate - 0.3, pf.tMitt) * (1 - THREE.MathUtils.smoothstep(t, pf.tMitt + 0.45, pf.tMitt + 0.8));
      if (reach > 0.01) {
        // 팔이 돌면 글러브 방향도 바뀌므로 두 번 맞춤
        for (let i = 0; i < 2; i++) {
          root.updateMatrixWorld(true);
          built.glove.getWorldPosition(_P);
          hand.getWorldPosition(_W);
          const to = new THREE.Vector3(pf.mitt[0], pf.mitt[1], pf.mitt[2]).sub(_P).add(_W);
          solveArmIK(arm, fore, hand, to, i ? 1 : reach);
          if (reach < 0.999) break;
        }
      }
    }
  });

  return <primitive object={built.root} />;
};
