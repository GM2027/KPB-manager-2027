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
import { air } from './air';
import { cloneSkinned, makeBackDecal, playerUniformMaterial, type GlbAssets } from './glbAssets';
import { isLoopingClip } from './rig';
import { resolveUniformKit } from '../uniformKit';
import { modularUniform } from './uniformMaterial';
import { gloveMatrix, thumbSide, wearGlove, type WornGlove } from './gloveFit';
import { BAT_CLIPS } from './Figure';
import { dressBat } from './batWood';
import { LIFTERS, CEREMONY, trophyAt, trophyGrip } from '../broadcast/ceremonyPlan';
import { BOTTLE_TIP, disposeTree, makeBottle, makeMedal } from './ceremonyProps';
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

/** 공을 눈으로 좇는 동작 (고개만 살짝 돌림) */
const GAZE_CLIPS = new Set<ClipName>(['idle', 'field_ready', 'run', 'jog', 'walk', 'catch_fly']);
/** 서서 숨 쉬는 동작 */
const BREATH_CLIPS = new Set<ClipName>(['idle', 'field_ready', 'pitch_set', 'bat_stance', 'lead', 'umpire_stance', 'umpire_ready', 'catcher_squat']);
const GAZE_YAW = 1.05;

/** 모션 위에 덧붙이는 뼈: 다음 프레임 모션 계산 전에 원래 값으로 되돌림 (쌓이지 않게) */
interface ExtraBone {
  bone: THREE.Object3D;
  base: THREE.Quaternion;
  dirty: boolean;
}
const touch = (b: ExtraBone): void => {
  if (b.dirty) return;
  b.base.copy(b.bone.quaternion);
  b.dirty = true;
};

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
    const extra = (n: string): ExtraBone | null => {
      const bone = bones.get(n);
      return bone ? { bone, base: new THREE.Quaternion(), dirty: false } : null;
    };
    const spine = extra('Spine1');
    const neck = extra('Neck');
    const head = extra('Head');
    const gloveFore = extra(side + 'ForeArm');
    root.updateMatrixWorld(true);
    // 다리: 발목이 땅 아래로 내려가면 무릎을 굽혀 올림 (Foot IK)
    const legs = (['Left', 'Right'] as const).map((k) => ({ up: extra(k + 'UpLeg'), low: extra(k + 'Leg'), foot: extra(k + 'Foot'), rest: bones.get(k + 'Foot')?.getWorldPosition(new THREE.Vector3()).y ?? 0.1 }));
    const extras = [spine, neck, head, gloveFore, ...legs.flatMap((l) => [l.up, l.low, l.foot])].filter((b): b is ExtraBone => b !== null);
    const armOf = (k: 'Left' | 'Right') => ({ arm: bones.get(k + 'Arm') ?? null, fore: bones.get(k + 'ForeArm') ?? null, hand: bones.get(k + 'Hand') ?? null });
    const arms = { left: armOf('Left'), right: armOf('Right') };
    const chest = bones.get('Spine2') ?? null;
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
    const chestBone = bones.get('Spine2');
    const chestRest = chestBone ? new THREE.Matrix4().copy(chestBone.matrixWorld).invert().multiply(model.matrixWorld) : null;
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
    return { arms, chest, chestRest, root, mirror, model, bat, glove, worn: worn as WornGlove | null, gloveHand, bottomArm, topArm, ballInHand, wristRest, grip: grip ? grip.clone() : null, helmet, gear, gearMats, fingers, spine, neck, head, gloveFore, legs, extras, feet: { p: new Float32Array(6), speed: 0, visible: false, at: -1 } };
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

  const flap = useRef<{ value: number } | null>(null);
  // 유니폼 재질
  useEffect(() => {
    const umpire = member.side === 'umpire';
    const kit = resolveUniformKit({ team, isHome, person: member.person, umpire, body: body ? bodyKey : null });
    const suit = modular ? modularUniform(kit, assets.normalMap) : null;
    flap.current = suit?.flap ?? null;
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
    if (built.bat) {
      dressBat(built.bat, member.person?.id);
      built.bat.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = shadows) : null));
    }
    return () => {
      uni?.dispose();
      suit?.dispose();
    };
  }, [built, body, bodyKey, bodyUrl, modular, team?.teamId, team?.primary, team?.secondary, team?.shortName, isHome, member.side, member.person?.id, member.person?.name, member.person?.number, shadows, assets.normalMap]);

  // 우승 세레머니 소품: 메달 · 샴페인 병
  const props = useRef<{ bottle: THREE.Object3D | null }>({ bottle: null });
  const prop = member.prop;
  useEffect(() => {
    if (!prop) return;
    const { root, chest } = built;
    const made: THREE.Object3D[] = [];
    if (chest) {
      // 기본 자세의 가슴 앞에 두고 가슴 뼈를 따라 움직임
      const medal = makeMedal(team?.primary ?? '#1d4ed8');
      const holder = new THREE.Group();
      holder.matrixAutoUpdate = false;
      const rest = built.chestRest;
      if (rest) holder.matrix.copy(rest).multiply(new THREE.Matrix4().makeTranslation(0, 1.2, 0.125));
      holder.add(medal);
      chest.add(holder);
      made.push(holder);
    }
    if (prop === 'bottle') {
      const b = makeBottle();
      b.visible = false;
      root.add(b);
      made.push(b);
      props.current.bottle = b;
    }
    return () => {
      for (const o of made) {
        o.removeFromParent();
        disposeTree(o);
      }
      props.current.bottle = null;
    };
  }, [built, prop, member.actorId, team?.teamId, team?.primary, team?.shortName]);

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
  const twins = useRef(new Map<THREE.AnimationAction, THREE.AnimationAction>());
  useEffect(
    () => () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(built.model);
      cache.current.clear();
      twins.current.clear();
      blend.current = { to: null, from: new Map(), u: 1, T: 1 };
    },
    [mixer, built]
  );

  const armSlot = member.person?.armSlot;
  /** 지금 재생 중인 동작을 처음부터 다시 할 때: 똑같은 두 번째 동작으로 이어 붙여 툭 튀지 않게 */
  const twin = (a: THREE.AnimationAction): THREE.AnimationAction => {
    const pair = twins.current.get(a);
    if (pair) return pair;
    const b = mixer.clipAction(a.getClip().clone());
    b.setLoop(a.loop, a.repetitions);
    b.clampWhenFinished = a.clampWhenFinished;
    b.timeScale = a.timeScale;
    twins.current.set(a, b);
    twins.current.set(b, a);
    return b;
  };
  /** 동작 섞기: 지금 보이는 비율 그대로에서 새 동작으로 옮겨 감 (전환 도중에 또 바뀌어도 튀지 않음) */
  const blend = useRef<{ to: THREE.AnimationAction | null; from: Map<THREE.AnimationAction, number>; u: number; T: number }>({ to: null, from: new Map(), u: 1, T: 1 });
  const blendTo = (to: THREE.AnimationAction, T: number) => {
    const b = blend.current;
    const from = new Map<THREE.AnimationAction, number>();
    for (const a of [...b.from.keys(), ...(b.to ? [b.to] : [])]) if (a.getEffectiveWeight() > 0.001) from.set(a, a.getEffectiveWeight());
    const alone = from.size === 0;
    if (!from.has(to)) to.setEffectiveWeight(alone ? 1 : 0);
    to.play();
    blend.current = { to, from, u: alone ? 1 : 0, T };
  };
  const stepBlend = (dt: number) => {
    const b = blend.current;
    if (!b.to || b.u >= 1) return;
    b.u = Math.min(1, b.u + dt / b.T);
    const k = b.u * b.u * (3 - 2 * b.u);
    for (const [a, w] of b.from) if (a !== b.to) a.setEffectiveWeight(w * (1 - k));
    const w0 = b.from.get(b.to) ?? 0;
    b.to.setEffectiveWeight(w0 + (1 - w0) * k);
    if (b.u >= 1) {
      for (const a of b.from.keys()) if (a !== b.to) a.stop();
      b.from.clear();
    }
  };
  const showing = (a: THREE.AnimationAction) => blend.current.to === a || blend.current.from.has(a);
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

  const state = useRef<{ clip: ClipName | null; since: number; pos: THREE.Vector3 | null; yaw: number; lastTarget: THREE.Vector3 | null; action: THREE.AnimationAction | null; speed: number; grip: number; settled: boolean; wrist: number; sceneAt: number; gaze: number; gazeYaw: number; gazeUp: number; phase: number; turn: number; back: { from: THREE.Vector3; t0: number; T: number } | null }>({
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
    gaze: 0,
    gazeYaw: 0,
    gazeUp: 0,
    phase: Math.random() * 6,
    turn: 0,
    back: null,
  });

  useEffect(() => {
    // 수비 = 글러브 착용(속에 든 손만 가림), 타격·주루·심판 = 글러브 없이 원래 손
    built.worn?.setWorn(member.side === 'defense');
  }, [built, member.side]);

  useFrame((view, dtRaw) => {
    if (!pb) return;
    const st = pb.current;
    const dt = Math.min(0.1, dtRaw);
    const track = st.script.actors.find((a) => a.actorId === member.actorId);
    const root = built.root;
    const feet = built.feet;
    if (!st.feet) st.feet = new Map();
    st.feet.set(member.actorId, feet);
    feet.visible = false;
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
      const cut = st.snapAtMs === st.switchedAtMs;
      if (s.sceneAt !== st.switchedAtMs) {
        // 새 장면: 앞 플레이에서 멀리 나가 있던 야수·주자는 미끄러지지 않고 제자리로 뛰어 돌아감
        const d = s.pos.distanceTo(_target);
        const free = (member.side === 'defense' && member.role !== 'P' && member.role !== 'C') || (member.side === 'offense' && member.role === 'R') || member.side === 'umpire';
        s.back = free && !cut && d > 1 && d < 25 ? { from: s.pos.clone(), t0: t, T: THREE.MathUtils.clamp(d / 5.5, 0.6, 1.5) } : null;
      }
      if (s.back) {
        const u = (t - s.back.t0) / s.back.T;
        if (u >= 1 || u < 0) s.back = null;
        else _target.lerpVectors(s.back.from, _target, u * u * (3 - 2 * u));
      }
      const fresh = !s.back && performance.now() - st.switchedAtMs < 650;
      // 빠른 배속에서는 그만큼 빨리 따라붙어 공과 어긋나지 않게
      const quick = Math.max(1, st.step / Math.max(1e-3, dt));
      s.pos.lerp(_target, 1 - Math.exp(-(fresh ? 7 : 28) * quick * dt));
      // 멀리 떨어졌거나 리플레이로 시각이 건너뛴 첫 프레임은 바로 그 자리로
      if (s.pos.distanceTo(_target) > 25 || (cut && s.sceneAt !== st.switchedAtMs)) s.pos.copy(_target);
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
      // 몸 돌리기: 회전 속도도 이어지게 (임계 감쇠)
      const w = 13 * quick;
      const h = Math.min(dt, 0.05);
      for (let left = dt; left > 1e-5; left -= h) {
        const e = Math.min(h, left);
        const f = 1 + w * e;
        const goal = s.yaw + dy;
        s.turn = (s.turn + w * w * e * dy) / (f * f);
        s.yaw += s.turn * e;
        dy = goal - s.yaw;
      }
      root.rotation.y = s.yaw;
      s.lastTarget = s.lastTarget ? s.lastTarget.copy(_target) : _target.clone();
    }
    const planned = sampleClip(track.keys, t);
    const going = s.back && planned && isLoopingClip(planned.clip) ? s.back : null;
    const c = going ? { clip: (going.T >= 1.1 ? 'run' : 'jog') as ClipName, since: going.t0, lead: undefined } : planned;
    // 새 장면이 앞 장면과 같은 동작·같은 시작 시각이어도 (던지는 도중 다음 투구로 넘긴 경우) 한 번짜리 동작은 처음부터 다시
    const newScene = s.sceneAt !== st.switchedAtMs;
    s.sceneAt = st.switchedAtMs;
    if (c && (c.clip !== s.clip || c.since !== s.since || (newScene && !isLoopingClip(c.clip)))) {
      const again = c.clip === s.clip;
      const next0 = resolve(c.clip);
      // 송구처럼 준비 시간이 그때그때 다른 동작은 핵심 순간이 제때 오도록 시작 지점을 옮김
      const plan = CLIP_MOTION_MAP[c.clip]?.sync;
      const next = next0 && c.lead !== undefined && plan !== undefined ? { ...next0, offset: next0.offset + (plan - c.lead) * next0.action.timeScale } : next0;
      const playing = Boolean(next && s.action && (s.action === next.action || s.action === twins.current.get(next.action)));
      const cont = CLIP_MOTION_MAP[c.clip]?.continueFrom;
      // 같은 반복 동작(달리기·대기·타격 준비)이 이어지면 끊지 않고 계속
      const keepPlaying = playing && Boolean((s.clip && cont?.includes(s.clip)) || (isLoopingClip(c.clip) && (again || next!.action.getClip() === s.action!.getClip())));
      // 아직 화면에 남아 있는 동작을 처음부터 다시 해야 하면 쌍둥이 동작으로
      const flow = Boolean(next && isLoopingClip(c.clip) && showing(next.action));
      if (next && !keepPlaying && !flow && showing(next.action)) next.action = twin(next.action);
      if (next && !keepPlaying) {
        if (!flow) next.action.reset();
        // (바로 아래 mixer.update 가 이번 프레임 몫을 더하므로 그만큼 뺀 시각에서 시작)
        if (!flow) next.action.time = Math.min(next.action.getClip().duration, next.offset + (t - c.since - st.step) * next.action.timeScale);
        blendTo(next.action, newScene ? 0.45 : isLoopingClip(c.clip) ? 0.36 : 0.26);
        s.action = next.action;
      }
      s.clip = c.clip;
      s.since = c.since;
      s.settled = false;
      if (built.bat) built.bat.visible = member.side === 'offense' && BAT_CLIPS.has(c.clip);
      setFingers(built.bat?.visible || (member.side === 'offense' && (c.clip === 'run' || c.clip === 'jog')) || (member.prop && member.prop !== 'medal') || c.clip === 'cheer' || c.clip === 'umpire_call' || c.clip === 'umpire_out' || c.clip === 'umpire_punch' ? 'grip' : member.side === 'defense' ? 'ball' : 'relax');
    }
    // 달리기 재생 속도 = 실제 이동 속도
    const cm = s.clip ? CLIP_MOTION_MAP[s.clip] : undefined;
    if (s.action && cm?.motion === 'run') {
      s.action.timeScale = THREE.MathUtils.clamp(s.speed / RUN_REF_SPEED, 0.55, 1.45);
    } else if (s.action && (s.clip === 'walk' || s.clip === 'jog')) {
      // 발이 미끄러지지 않게 걸음 빠르기 = 이동 빠르기
      s.action.timeScale = THREE.MathUtils.clamp(s.speed / (s.clip === 'walk' ? 1.5 : 4.2), 0.2, 1.5);
    }
    for (const b of built.extras)
      if (b.dirty) {
        b.bone.quaternion.copy(b.base);
        b.dirty = false;
      }
    stepBlend(st.step);
    mixer.update(st.step);

    // 서 있는 자세(idle)에서는 손목을 곧게 폄 (자연스럽게 0.4초에 걸쳐)
    s.wrist = THREE.MathUtils.clamp(s.wrist + (s.clip === 'idle' ? dt : -dt) / 0.4, 0, 1);
    if (s.wrist > 0) for (const w of built.wristRest) w.bone.quaternion.slerp(w.rest, s.wrist);

    // 투구 마무리 동작이 끝나면 마지막 프레임(팔을 든 자세)에 멈춰 있지 않고 차렷 자세로 돌아감
    const thrown = s.clip === 'throw' && c?.clip === 'throw' && t > c.since + (c.lead ?? 0.42) + 0.7;
    if ((s.clip === 'pitch_follow' || thrown) && !s.settled && s.action && (thrown || s.action.time >= s.action.getClip().duration - 1e-3)) {
      const rest = resolve('idle');
      if (rest && rest.action !== s.action) {
        if (!showing(rest.action)) rest.action.reset();
        blendTo(rest.action, 0.5);
        s.action = rest.action;
      }
      s.settled = true;
    }

    // ── 모션 위에 덧붙이는 움직임 (화면에 작게 보이는 선수는 생략) ──
    const cam = view.camera as THREE.PerspectiveCamera;
    const tall = PLAYER_TARGET_HEIGHT_M / Math.max(0.1, cam.position.distanceTo(root.position) * 2 * Math.tan((cam.fov * Math.PI) / 360));
    const detail = root.visible && tall > 0.07;
    if (flap.current) flap.current.value = Math.min(1, (s.speed / 7) * 0.8 + air.uWind.value * 0.16);
    const lying = s.clip === 'slide' || s.clip === 'slide_head';
    if (detail) {
      root.updateMatrixWorld(true);
      // 숨쉬기
      if (built.spine && s.clip && BREATH_CLIPS.has(s.clip)) {
        touch(built.spine);
        built.spine.bone.rotateX(Math.sin(air.uTime.value * 1.7 + s.phase) * 0.014);
      }
      // 시선: 고개가 공을 따라감
      const ball = st.ballPos;
      const want = Boolean(ball && s.clip && GAZE_CLIPS.has(s.clip) && member.role !== 'T');
      if (want && ball && built.head) {
        built.head.bone.getWorldPosition(_a);
        const gx = ball[0] - _a.x;
        const gz = ball[2] - _a.z;
        const flat = Math.hypot(gx, gz);
        let turn = Math.atan2(gx, gz) - s.yaw;
        while (turn > Math.PI) turn -= Math.PI * 2;
        while (turn < -Math.PI) turn += Math.PI * 2;
        // 등 뒤의 공은 억지로 돌아보지 않음
        const seen = flat > 0.8 && Math.abs(turn) < 2.2;
        const k = 1 - Math.exp(-9 * Math.max(dt, st.step));
        s.gazeYaw += ((seen ? THREE.MathUtils.clamp(turn, -GAZE_YAW, GAZE_YAW) : 0) - s.gazeYaw) * k;
        s.gazeUp += ((seen ? THREE.MathUtils.clamp(Math.atan2(ball[1] - _a.y, flat) - 0.2, 0, 0.6) : 0) - s.gazeUp) * k;
      }
      s.gaze += ((want ? 1 : 0) - s.gaze) * (1 - Math.exp(-6 * dt));
      if (s.gaze > 0.02 && built.head && built.neck) {
        const f = s.yaw + s.gazeYaw * 0.5;
        for (const [b, share] of [[built.neck, 0.35], [built.head, 0.55]] as const) {
          touch(b);
          _dir.set(-Math.cos(f), 0, Math.sin(f));
          const q = new THREE.Quaternion().setFromAxisAngle(_dir, s.gazeUp * share * s.gaze);
          q.multiply(new THREE.Quaternion().setFromAxisAngle(_Y, s.gazeYaw * share * s.gaze));
          rotateBoneWorld(b.bone, q);
        }
      }
      // 포구 충격: 글러브가 공에 밀렸다가 돌아옴
      const hit = st.caught;
      if (hit && member.side === 'defense' && built.gloveFore && member.role !== 'C') {
        const u = (t - hit.t) / 0.24;
        if (u >= 0 && u < 1 && Math.hypot(hit.pos[0] - root.position.x, hit.pos[2] - root.position.z) < 1.7) {
          touch(built.gloveFore);
          _dir.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw));
          rotateBoneWorld(built.gloveFore.bone, new THREE.Quaternion().setFromAxisAngle(_dir, Math.sin(Math.PI * Math.sqrt(u)) * (1 - u) * 0.38));
        }
      }
      // 발이 땅에 박히지 않게
      if (!lying)
        for (const l of built.legs) {
          if (!l.up || !l.low || !l.foot) continue;
          l.foot.bone.getWorldPosition(_target);
          const sink = root.position.y + l.rest * 0.9 - _target.y;
          if (sink < 0.012) continue;
          touch(l.up);
          touch(l.low);
          touch(l.foot);
          _target.y += Math.min(0.3, sink);
          solveArmIK(l.up.bone, l.low.bone, l.foot.bone, _target.clone(), 1);
        }
    }
    feet.visible = root.visible;
    feet.speed = s.speed;
    feet.at = st.frame ?? 0;
    built.legs.forEach((l, i) => {
      if (l.foot) _target.setFromMatrixPosition(l.foot.bone.matrixWorld);
      feet.p.set([_target.x, _target.y, _target.z], i * 3);
    });

    // 우승 세레머니: 트로피는 손이 물건을 따라가고, 샴페인 병은 손을 따라감
    if (prop && st.script.ceremony && root.visible) {
      const { left, right } = built.arms;
      const reach = (a: typeof left, x: number, y: number, z: number, w: number) => {
        if (w > 0.01 && a.arm && a.fore && a.hand) solveArmIK(a.arm, a.fore, a.hand, new THREE.Vector3(x, y, z), w);
      };
      root.updateMatrixWorld(true);
      if (prop === 'trophy') {
        const o = trophyAt(t);
        const n = LIFTERS.indexOf(member.actorId as (typeof LIFTERS)[number]);
        const w = n === 0 ? 1 : THREE.MathUtils.smoothstep(t, CEREMONY.lift0 - 0.35, CEREMONY.lift0 + 0.15);
        for (const side of n === 0 ? ([1, -1] as const) : ([n === 1 ? 1 : -1] as const)) {
          const g = trophyGrip(side, n !== 0);
          // 가운데 선수는 양손, 옆 선수는 트로피에 가까운 손
          reach(n === 0 ? (side === 1 ? left : right) : n === 1 ? right : left, o[0] + g[0], o[1] + g[1], o[2] + g[2], w);
        }
      } else if (prop === 'bottle' && props.current.bottle && built.topArm.hand) {
        const b = props.current.bottle;
        b.visible = s.clip === 'spray';
        if (!st.nozzles) st.nozzles = new Map();
        if (!b.visible) st.nozzles.delete(member.actorId);
        else {
          const x = root.position.x;
          _dir.set(-Math.sign(x || 1) * Math.min(0.75, Math.abs(x) * 0.16) + Math.sin(t * 13 + s.phase) * 0.16, 1, 0.3 + Math.sin(t * 9 + s.phase * 2) * 0.12).normalize();
          _a.copy(built.ballInHand);
          built.topArm.hand.localToWorld(_a);
          let z = st.nozzles.get(member.actorId);
          if (!z) st.nozzles.set(member.actorId, (z = { p: new THREE.Vector3(), d: new THREE.Vector3(), k: 0 }));
          z.p.copy(_a).addScaledVector(_dir, BOTTLE_TIP);
          z.d.copy(_dir);
          // 흔들어 뿜는 세기
          z.k = 0.7 + 0.3 * Math.sin(t * 5 + s.phase * 3);
          b.position.copy(root.worldToLocal(_a));
          b.quaternion.copy(root.quaternion).invert().multiply(_q1.setFromUnitVectors(_Y, _dir));
        }
      }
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

    // 뜬공: 떨어지는 자리로 글러브를 맞추고, 잡은 뒤에는 공이 글러브를 따라감
    if (member.side === 'defense' && member.role !== 'C' && built.glove && arm && fore && hand) {
      const got = st.script.events.find((e) => e.type === 'catch' && e.actorId === member.actorId && t > e.t - 0.4 && t < e.t + 0.55);
      if (got?.pos && st.script.summary.ballCaughtInAir) {
        const reach = s.clip === 'catch_fly' ? THREE.MathUtils.smoothstep(t, got.t - 0.3, got.t - 0.03) * (1 - THREE.MathUtils.smoothstep(t, got.t + 0.05, got.t + 0.3)) : 0;
        for (let i = 0; i < 2 && reach > 0.01; i++) {
          root.updateMatrixWorld(true);
          built.glove.getWorldPosition(_P);
          hand.getWorldPosition(_W);
          solveArmIK(arm, fore, hand, new THREE.Vector3(got.pos[0], got.pos[1], got.pos[2]).sub(_P).add(_W), reach);
        }
        if (t >= got.t) {
          root.updateMatrixWorld(true);
          built.glove.getWorldPosition(_P);
          st.gloveHold = { key: st.script.key, t, t0: got.t, t1: got.t + 0.55, pos: [_P.x, _P.y, _P.z] };
          if (t < got.t + 0.41) st.ballMesh?.position.copy(_P);
        }
      }
    }

    // 송구 받기: 날아온 공은 글러브 안으로 들어가고, 다시 던지기 전까지 글러브에 있음
    const rc = st.script.receives?.find((r) => r.actorId === member.actorId && t >= r.t - 0.4 && t <= r.until);
    if (rc && root.visible) {
      const gl = built.glove ?? built.gloveHand;
      if (gl) {
        root.updateMatrixWorld(true);
        gl.getWorldPosition(_a);
        st.receive = { key: st.script.key, t, t0: rc.t, t1: rc.until, pos: [_a.x, _a.y, _a.z] };
        if (t >= rc.t) st.ballMesh?.position.copy(_a);
      }
    }

    // 송구: 공이 글러브에서 던지는 손으로 옮겨지고, 손을 떠나는 순간까지 손안에 있음
    const th = st.script.throwHolds?.find((h) => h.actorId === member.actorId && t >= h.tGot && t <= h.tRelease);
    if (th && root.visible && built.topArm.hand) {
      root.updateMatrixWorld(true);
      _a.copy(built.ballInHand);
      built.topArm.hand.localToWorld(_a);
      const gl = built.glove ?? built.gloveHand;
      if (gl) _a.lerp(gl.getWorldPosition(_b), 1 - THREE.MathUtils.smoothstep(t, th.tMove, th.tMove + (th.tRelease - th.tMove) * 0.35));
      // 달려온 선수가 공보다 조금 늦으면 공이 글러브로 빨려 드는 거리를 부드럽게
      const u = THREE.MathUtils.smoothstep(t, th.tGot, th.tGot + 0.12);
      if (u < 1 && st.ballPos) _a.lerp(_b.set(st.ballPos[0], st.ballPos[1], st.ballPos[2]), 1 - u);
      st.throwHold = { key: st.script.key, t, t0: th.tGot, t1: th.tRelease, pos: [_a.x, _a.y, _a.z] };
      st.ballMesh?.position.copy(_a);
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
          // 공이 꽂히는 순간 미트가 뒤로 밀림
          const u = (t - pf.tMitt) / 0.2;
          if (u > 0 && u < 1) to.z += Math.sin(Math.PI * Math.sqrt(u)) * (1 - u) * 0.09;
          solveArmIK(arm, fore, hand, to, i ? 1 : reach);
          if (reach < 0.999) break;
        }
      }
    }
  });

  return <primitive object={built.root} />;
};
