/**
 * 3D 중계 — GLB 선수 모델·모션·장비 불러오기 (한 번만 불러와 모든 선수가 공유)
 *
 * - 선수 리그(player.glb)는 SkeletonUtils.clone 으로 선수마다 복제하고, 유니폼은 텍스처만 교체한다.
 * - 사용자 제공 모션(motions.json)은 오프라인에서 이 리그로 리타깃해 구운 결과를 그대로 쓴다.
 * - 모션이 없는 동작은 절차적 클립(rig.ts)을 같은 리그로 실시간 리타깃한다.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { resolvePublicAssetUrl } from '../../utils/assetUrl';
import { ATHLETE_BODY_URLS, ATHLETE_MODEL_URL, TROPHY_MODEL_URL, EQUIPMENT_URLS, FOREIGN_BODY_URLS, MOTIONS_URL, PLAYER_MODEL_URL, type MotionKey } from '../assetRegistry';
import type { ClipName, Live3DBody } from '../types';
import {
  bindPosesFromSkeleton,
  collectTarget,
  resetTargetToBind,
  retargetClip,
  TARGET_DIR_CHILD,
  type BindPose,
  type RetargetSource,
  type RetargetTarget,
  type TargetBone,
} from './retarget';
import { buildJointRig, getRigClips, type JointName } from './rig';
import { joinGetUp, SLIDE_HOLD_S, slideAir, slideSource, slideWarp } from './slideMotion';

export interface MotionClip {
  clip: THREE.AnimationClip;
  /** 핵심 순간(릴리스·임팩트) 시각 */
  sync: number | null;
  loop: boolean;
}

export interface EquipmentModel {
  object: THREE.Object3D;
}

/** 다른 체형 모델 (외국인 선수) — 기본 리그용 클립을 이 리그로 다시 리타깃해 쓴다 */
export interface BodyVariant {
  template: THREE.Object3D;
  normalMap: THREE.Texture | null;
  /** 기본 리그 클립 → 이 리그 클립 (처음 요청 시 계산 후 보관) */
  retarget(clip: THREE.AnimationClip): THREE.AnimationClip;
  batInRightHand: THREE.Matrix4 | null;
  batInLeftHand: THREE.Matrix4 | null;
  /** 손 뼈 기준 장비 회전 보정 (기본 리그 손 좌표 → 이 리그 손 좌표) */
  handCorr: { Left: THREE.Quaternion; Right: THREE.Quaternion };
  /** 보호 장비 위치 보정: 뼈 이름(접두어 없음) → (이 리그 − 기본 리그) 기본 자세 위치 차 (m, 모델 공간) */
  boneShift: Map<string, THREE.Vector3>;
  /** 이 리그에 직접 구운 절차 클립 (기본 리그를 거쳐 다시 옮기면 팔이 T자로 남는 문제 방지) */
  procedural: Map<ClipName, THREE.AnimationClip>;
  /** 이 리그용 좌우 반전 */
  mirror: (c: THREE.AnimationClip) => THREE.AnimationClip;
}

/** 모듈형 선수 모델의 부품 이름 */
export const MODULAR_PARTS = ['Jersey', 'Pants', 'Cap', 'Skin', 'Scalp'] as const;

/** 부품이 모두 있고 기본 모델과 뼈 이름이 같은지 확인 (하나라도 빠지면 기존 일체형 모델 사용) */
export function isModularAthlete(model: THREE.Object3D, base: THREE.Object3D): boolean {
  if (!MODULAR_PARTS.every((n) => (model.getObjectByName(n) as THREE.Mesh | undefined)?.isMesh)) return false;
  let ok = true;
  base.traverse((o) => {
    if ((o as THREE.Bone).isBone && o.name.startsWith('mixamorig') && !model.getObjectByName(o.name)) ok = false;
  });
  return ok;
}

export interface GlbAssets {
  template: THREE.Object3D;
  /** 모듈형 선수 모델 (몸 + 상의·하의·모자 분리). 파일이 없으면 null → 일체형 template */
  athlete: THREE.Object3D | null;
  /** 외국인 선수용 모듈형 모델 */
  athleteBodies: Map<Live3DBody, THREE.Object3D>;
  /** 외국인 선수 체형 모델 (파일이 없으면 비어 있음 → 기본 모델) */
  bodies: Map<Live3DBody, BodyVariant>;
  normalMap: THREE.Texture | null;
  motions: Map<MotionKey, MotionClip>;
  procedural: Map<ClipName, THREE.AnimationClip>;
  /** 오른손 기준 배트 고정 변환 (준비 자세에서 두 손을 잇는 방향) */
  batInRightHand: THREE.Matrix4 | null;
  /** 좌타자용: 왼손 기준 배트 고정 변환 */
  batInLeftHand: THREE.Matrix4 | null;
  /** 좌우 반전 클립 (좌투·좌타) — 처음 요청 시 계산 후 보관 */
  mirror(clip: THREE.AnimationClip): THREE.AnimationClip;
  bat: THREE.Object3D | null;
  glove: THREE.Object3D | null;
  ball: THREE.Object3D | null;
  /** 타자·주자 헬멧 (팀 색으로 곱해 쓰는 회색조 텍스처) */
  helmet: THREE.Object3D | null;
  catcherMask: THREE.Object3D | null;
  chestProtector: THREE.Object3D | null;
  /** 다리 보호대 (왼다리 · 오른다리 1개씩) */
  legGuard: { left: THREE.Object3D; right: THREE.Object3D } | null;
  /** 그라운드 — 베이스·홈플레이트·투수판 (실측 크기, 윗면 y=0 기준) */
  field: { base: THREE.Object3D | null; homePlate: THREE.Object3D | null; rubber: THREE.Object3D | null };
}

interface MotionsFile {
  version: number;
  fps: number;
  clips: Record<string, { frames: number; tracks: { n: string; v: number[] }[] }>;
  meta: Record<string, { duration: number; sync: number | null; loop: boolean }>;
}

let pending: Promise<GlbAssets> | null = null;

function loadGltf(url: string): Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }> {
  return new Promise((res, rej) => new GLTFLoader().load(resolvePublicAssetUrl(url), (g) => res(g), undefined, rej));
}

function parseMotions(data: MotionsFile): Map<MotionKey, MotionClip> {
  const out = new Map<MotionKey, MotionClip>();
  for (const [key, c] of Object.entries(data.clips)) {
    const times = new Float32Array(c.frames);
    for (let i = 0; i < c.frames; i++) times[i] = i / data.fps;
    const tracks = c.tracks.map((tr) =>
      tr.n.endsWith('.quaternion')
        ? new THREE.QuaternionKeyframeTrack(tr.n, times, tr.v)
        : new THREE.VectorKeyframeTrack(tr.n, times, tr.v)
    );
    const meta = data.meta[key];
    out.set(key as MotionKey, { clip: new THREE.AnimationClip(key, -1, tracks), sync: meta?.sync ?? null, loop: Boolean(meta?.loop) });
  }
  return out;
}

/** 절차 리그 대응표 (대상 뼈 → 절차 관절) */
const PROC_MAP: Partial<Record<TargetBone, JointName>> = {
  Hips: 'hips',
  Spine: 'spine',
  Spine2: 'chest',
  Neck: 'neck',
  Head: 'head',
  LeftArm: 'shoulderL',
  LeftForeArm: 'elbowL',
  LeftHand: 'handL',
  RightArm: 'shoulderR',
  RightForeArm: 'elbowR',
  RightHand: 'handR',
  LeftUpLeg: 'thighL',
  LeftLeg: 'kneeL',
  LeftFoot: 'footL',
  RightUpLeg: 'thighR',
  RightLeg: 'kneeR',
  RightFoot: 'footR',
};
const PROC_DIR_CHILD: Partial<Record<JointName, JointName>> = {
  hips: 'spine',
  spine: 'chest',
  chest: 'neck',
  neck: 'head',
  shoulderL: 'elbowL',
  elbowL: 'handL',
  shoulderR: 'elbowR',
  elbowR: 'handR',
  thighL: 'kneeL',
  kneeL: 'footL',
  thighR: 'kneeR',
  kneeR: 'footR',
};

function bakeProcedural(template: THREE.Object3D): Map<ClipName, THREE.AnimationClip> {
  const out = new Map<ClipName, THREE.AnimationClip>();
  const inst = cloneSkinned(template);
  inst.updateMatrixWorld(true);
  const tgt = collectTarget(inst);
  if (!tgt) return out;
  const rig = buildJointRig();
  rig.root.updateMatrixWorld(true);
  const bind = new Map<string, BindPose>();
  for (const [name, o] of Object.entries(rig.joints)) {
    bind.set(name, { p: o.getWorldPosition(new THREE.Vector3()), q: o.getWorldQuaternion(new THREE.Quaternion()) });
  }
  const tgtLeg = tgt.bind.get('Hips')!.p.y - tgt.bind.get('LeftFoot')!.p.y;
  const srcLeg = bind.get('hips')!.p.y - bind.get('footL')!.p.y;
  for (const [name, clip] of getRigClips()) {
    const src: RetargetSource = {
      root: rig.root,
      clip,
      map: (t) => PROC_MAP[t] ?? null,
      bone: (n) => rig.joints[n as JointName] ?? null,
      bind: (n) => bind.get(n) ?? null,
      dirChild: (n) => PROC_DIR_CHILD[n as JointName] ?? null,
      hips: 'hips',
    };
    resetTargetToBind(tgt);
    out.set(name, retargetClip(src, tgt, { name, fps: 30, hipsScale: tgtLeg / srcLeg, plantFeet: true, plantBody: name === 'slide' || name === 'slide_head', inPlace: true }));
  }
  // 헤드퍼스트 슬라이딩: 사용자 제공 동작 + 일어서는 부분은 절차 동작
  const up = out.get('slide_head');
  if (up) {
    resetTargetToBind(tgt);
    const dive = retargetClip(slideSource(), tgt, { name: 'slide_head', fps: 30, start: 0, end: SLIDE_HOLD_S, plantFeet: true, plantBody: true, inPlace: true, warp: slideWarp, air: slideAir });
    out.set('slide_head', joinGetUp(dive, up, SLIDE_HOLD_S - 0.12, SLIDE_HOLD_S + 0.2));
  }
  return out;
}

/** 좌우 반전 클립 생성기 (대상 리그 → 같은 리그, 왼쪽↔오른쪽) */
function createMirrorer(template: THREE.Object3D): (clip: THREE.AnimationClip) => THREE.AnimationClip {
  const cache = new WeakMap<THREE.AnimationClip, THREE.AnimationClip>();
  let ctx: { srcInst: THREE.Object3D; tgt: RetargetTarget; byName: Map<string, THREE.Object3D>; binds: Map<string, BindPose> } | null = null;
  return (clip) => {
    const hit = cache.get(clip);
    if (hit) return hit;
    if (!ctx) {
      const srcInst = cloneSkinned(template);
      const tgt = collectTarget(cloneSkinned(template));
      let sk: THREE.Skeleton | null = null;
      srcInst.traverse((o) => {
        if (!sk && (o as THREE.SkinnedMesh).isSkinnedMesh) sk = (o as THREE.SkinnedMesh).skeleton;
      });
      const byName = new Map<string, THREE.Object3D>();
      srcInst.traverse((o) => byName.set(o.name, o));
      if (!tgt || !sk) return clip;
      ctx = { srcInst, tgt, byName, binds: bindPosesFromSkeleton(sk) };
    }
    const { srcInst, tgt, byName, binds } = ctx;
    const src: RetargetSource = {
      root: srcInst,
      clip,
      map: (t) => (binds.has('mixamorig' + t) ? 'mixamorig' + t : null),
      bone: (n) => byName.get(n) ?? null,
      bind: (n) => binds.get(n) ?? null,
      dirChild: (n) => {
        const c = TARGET_DIR_CHILD[n.replace('mixamorig', '') as TargetBone];
        return c && binds.has('mixamorig' + c) ? 'mixamorig' + c : null;
      },
      hips: 'mixamorigHips',
    };
    resetTargetToBind(tgt);
    const out = retargetClip(src, tgt, { name: clip.name + '_L', fps: 30, mirror: true });
    cache.set(clip, out);
    return out;
  };
}

function firstSkeleton(o: THREE.Object3D): THREE.Skeleton | null {
  let sk: THREE.Skeleton | null = null;
  o.traverse((x) => {
    if (!sk && (x as THREE.SkinnedMesh).isSkinnedMesh) sk = (x as THREE.SkinnedMesh).skeleton;
  });
  return sk;
}

/** 기본 리그 → 다른 체형 리그 리타깃기 (엉덩이 위치는 높이 비율로 그대로 옮김) */
function createBodyRetargeter(baseTemplate: THREE.Object3D, bodyTemplate: THREE.Object3D): (clip: THREE.AnimationClip) => THREE.AnimationClip {
  const cache = new WeakMap<THREE.AnimationClip, THREE.AnimationClip>();
  let ctx: { srcInst: THREE.Object3D; tgt: RetargetTarget; byName: Map<string, THREE.Object3D>; binds: Map<string, BindPose>; scale: number } | null = null;
  return (clip) => {
    const hit = cache.get(clip);
    if (hit) return hit;
    if (!ctx) {
      const srcInst = cloneSkinned(baseTemplate);
      const tgt = collectTarget(cloneSkinned(bodyTemplate));
      const sk = firstSkeleton(srcInst);
      if (!tgt || !sk) return clip;
      const byName = new Map<string, THREE.Object3D>();
      srcInst.traverse((o) => byName.set(o.name, o));
      const binds = bindPosesFromSkeleton(sk);
      const srcHipsY = binds.get('mixamorigHips')?.p.y ?? 1;
      const scale = (tgt.bind.get('Hips')?.p.y ?? srcHipsY) / srcHipsY;
      ctx = { srcInst, tgt, byName, binds, scale };
    }
    const { srcInst, tgt, byName, binds, scale } = ctx;
    const src: RetargetSource = {
      root: srcInst,
      clip,
      map: (t) => (binds.has('mixamorig' + t) ? 'mixamorig' + t : null),
      bone: (n) => byName.get(n) ?? null,
      bind: (n) => binds.get(n) ?? null,
      dirChild: (n) => {
        const c = TARGET_DIR_CHILD[n.replace('mixamorig', '') as TargetBone];
        return c && binds.has('mixamorig' + c) ? 'mixamorig' + c : null;
      },
      hips: 'mixamorigHips',
    };
    resetTargetToBind(tgt);
    const out = retargetClip(src, tgt, { name: clip.name + '_B', fps: 30, absoluteHips: true, hipsScale: scale });
    cache.set(clip, out);
    return out;
  };
}

function buildBodyVariant(baseTemplate: THREE.Object3D, body: THREE.Object3D, idle: THREE.AnimationClip | undefined, mirror: (c: THREE.AnimationClip) => THREE.AnimationClip): BodyVariant | null {
  const baseSk = firstSkeleton(baseTemplate);
  const bodySk = firstSkeleton(body);
  if (!baseSk || !bodySk || !bodySk.bones.some((b) => b.name === 'mixamorigHips')) return null;
  let normalMap: THREE.Texture | null = null;
  body.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh) normalMap = (m.material as THREE.MeshStandardMaterial).normalMap ?? null;
  });
  const retarget = createBodyRetargeter(baseTemplate, body);
  const bb = bindPosesFromSkeleton(baseSk);
  const tb = bindPosesFromSkeleton(bodySk);
  const corr = (side: 'Left' | 'Right') => {
    const a = bb.get('mixamorig' + side + 'Hand')?.q;
    const b = tb.get('mixamorig' + side + 'Hand')?.q;
    return a && b ? b.clone().invert().multiply(a) : new THREE.Quaternion();
  };
  const ridle = idle ? retarget(idle) : undefined;
  const boneShift = new Map<string, THREE.Vector3>();
  for (const [name, bp] of tb) {
    const ref = bb.get(name);
    if (ref && name.startsWith('mixamorig')) boneShift.set(name.slice(9), bp.p.clone().sub(ref.p));
  }
  return {
    boneShift,
    procedural: bakeProcedural(body),
    mirror: createMirrorer(body),
    template: body,
    normalMap,
    retarget,
    batInRightHand: computeBatGrip(body, ridle),
    batInLeftHand: idle ? computeBatGrip(body, retarget(mirror(idle)), true) : null,
    handCorr: { Left: corr('Left'), Right: corr('Right') },
  };
}

/** 배트: 준비 자세(hit_idle 첫 프레임)에서 아랫손→윗손 방향을 배트 축으로 삼아 윗손 기준 변환을 구한다 */
function computeBatGrip(template: THREE.Object3D, idleClip: THREE.AnimationClip | undefined, lefty = false): THREE.Matrix4 | null {
  if (!idleClip) return null;
  const inst = cloneSkinned(template);
  const tgt = collectTarget(inst);
  if (!tgt) return null;
  const mixer = new THREE.AnimationMixer(inst);
  mixer.clipAction(idleClip).play();
  mixer.setTime(0);
  inst.updateMatrixWorld(true);
  const rh = tgt.bones.get(lefty ? 'LeftHand' : 'RightHand');
  const lh = tgt.bones.get(lefty ? 'RightHand' : 'LeftHand');
  const rf = tgt.bones.get(lefty ? 'LeftForeArm' : 'RightForeArm');
  if (!rh || !lh || !rf) return null;
  const R = rh.getWorldPosition(new THREE.Vector3());
  const Lp = lh.getWorldPosition(new THREE.Vector3());
  // 손목 뼈 원점 → 손바닥 중심 (전완 방향으로 약 6cm)
  const palmR = R.clone().add(R.clone().sub(rf.getWorldPosition(new THREE.Vector3())).normalize().multiplyScalar(0.06));
  // 준비 자세: 배트를 세워 뒤쪽 어깨(포수 쪽) 위로 약 35° 기울임 — 두 손을 잇는 선(누운 배트) 대신
  const rearArm = tgt.bones.get(lefty ? 'LeftArm' : 'RightArm');
  const frontArm = tgt.bones.get(lefty ? 'RightArm' : 'LeftArm');
  const back = new THREE.Vector3();
  if (rearArm && frontArm) {
    back.copy(rearArm.getWorldPosition(new THREE.Vector3())).sub(frontArm.getWorldPosition(new THREE.Vector3()));
    back.y = 0;
    if (back.lengthSq() > 1e-6) back.normalize();
  }
  const dir = new THREE.Vector3(0, 1, 0).addScaledVector(back, 0.7).normalize();
  void Lp;
  // 배트 길이 0.86m, 손잡이 끝이 아랫손 아래 5cm
  const center = palmR.clone().add(dir.clone().multiplyScalar(0.86 / 2 - 0.12));
  const worldQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const world = new THREE.Matrix4().compose(center, worldQ, new THREE.Vector3(1, 1, 1));
  const local = new THREE.Matrix4().copy(rh.matrixWorld).invert().multiply(world);
  mixer.stopAllAction();
  return local;
}

/** 장비 GLB 를 지정 크기(긴 축)로 맞춘 그룹으로 감싼다. 배트는 굵은 쪽(배럴)이 +Y 가 되게 맞춤 */
/** 좌우 한 쌍이 한 메시로 된 보호대에서 한쪽만 떼어 냄 (side: +1 = 입은 사람 왼다리, -1 = 오른다리) */
function sideOfPair(scene: THREE.Object3D, side: 1 | -1): THREE.Object3D {
  const half = scene.clone(true);
  half.updateMatrixWorld(true);
  half.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const src = m.geometry.index ? m.geometry : m.geometry.clone();
    const pos = src.getAttribute('position');
    const n = src.index ? src.index.count : pos.count;
    const at = (i: number) => (src.index ? src.index.getX(i) : i);
    const mid = (src.boundingBox ?? (src.computeBoundingBox(), src.boundingBox!)).getCenter(new THREE.Vector3()).x;
    // 쓰는 정점만 추려 새 메시로 (잘려 나간 쪽은 남기지 않음)
    const remap = new Map<number, number>();
    const idx: number[] = [];
    for (let t = 0; t < n; t += 3) {
      const v = [at(t), at(t + 1), at(t + 2)];
      if (((pos.getX(v[0]) + pos.getX(v[1]) + pos.getX(v[2])) / 3 - mid) * side <= 0) continue;
      for (const i of v) {
        if (!remap.has(i)) remap.set(i, remap.size);
        idx.push(remap.get(i)!);
      }
    }
    const g = new THREE.BufferGeometry();
    for (const name of Object.keys(src.attributes)) {
      const a = src.getAttribute(name);
      const out = new Float32Array(remap.size * a.itemSize);
      for (const [from, to] of remap) for (let k = 0; k < a.itemSize; k++) out[to * a.itemSize + k] = a.getComponent(from, k);
      g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
    }
    g.setIndex(idx);
    m.geometry = g;
  });
  return normalizeEquipment(half, 0.5, 'gear');
}

function normalizeEquipment(scene: THREE.Object3D, size: number, kind: 'bat' | 'glove' | 'ball' | 'gear'): THREE.Object3D {
  const box = new THREE.Box3().setFromObject(scene);
  const dim = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const inner = new THREE.Group();
  scene.position.sub(center);
  inner.add(scene);
  const longest = Math.max(dim.x, dim.y, dim.z) || 1;
  inner.scale.setScalar(size / longest);
  if (kind === 'bat') {
    // 굵은 끝 판별: 양 끝 20% 구간 정점의 평균 반지름 비교
    let top = 0, topN = 0, bot = 0, botN = 0;
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const pos = m.geometry.getAttribute('position');
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i += 3) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        const r = Math.hypot(v.x - center.x, v.z - center.z);
        if (v.y > box.max.y - dim.y * 0.2) {
          top += r;
          topN++;
        } else if (v.y < box.min.y + dim.y * 0.2) {
          bot += r;
          botN++;
        }
      }
    });
    if (botN && topN && bot / botN > top / topN) inner.rotation.x = Math.PI;
  }
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = kind !== 'ball';
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat?.map) mat.map.colorSpace = THREE.SRGBColorSpace;
      if (kind === 'glove' && mat) addLeatherGrain(mat);
    }
  });
  const wrap = new THREE.Group();
  wrap.add(inner);
  return wrap;
}

/** 글러브 가죽 결: 점마다 입힌 가죽·끈 색 위에 잔주름을 모델 좌표로 그림 (텍스처 없음) */
function addLeatherGrain(mat: THREE.MeshStandardMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLeather;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeather = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vLeather;
float lhash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float lnoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(lhash(i), lhash(i + vec3(1,0,0)), f.x), mix(lhash(i + vec3(0,1,0)), lhash(i + vec3(1,1,0)), f.x), f.y), mix(mix(lhash(i + vec3(0,0,1)), lhash(i + vec3(1,0,1)), f.x), mix(lhash(i + vec3(0,1,1)), lhash(i + vec3(1,1,1)), f.x), f.y), f.z); }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{ float far = clamp(length(fwidth(vLeather)) * 22.0, 0.0, 1.0);
  float big = lnoise(vLeather * 5.0), fine = lnoise(vLeather * 46.0);
  diffuseColor.rgb *= 0.86 + 0.24 * big + (0.2 * fine - 0.1) * (1.0 - far); }`
      );
  };
  mat.customProgramCacheKey = () => 'kpb-glove-leather';
}

/** 그라운드 부품: 가로(x) 폭을 실측에 맞추고 윗면을 y = top 에 둔다 (땅속 고정 말뚝은 그라운드 아래로 숨음) */
function groundPiece(scene: THREE.Object3D, widthM: number, top: number): THREE.Object3D {
  const box = new THREE.Box3().setFromObject(scene);
  const dim = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const k = widthM / (dim.x || 1);
  // 윗면 = 정점 높이 상위 2% (말뚝·두께 영향 제외한 실제 윗면은 bbox 상단과 같음)
  scene.position.set(-center.x, -box.max.y, -center.z);
  const inner = new THREE.Group();
  inner.add(scene);
  inner.scale.setScalar(k);
  inner.position.y = top;
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.receiveShadow = true;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat?.map) mat.map.colorSpace = THREE.SRGBColorSpace;
    }
  });
  const wrap = new THREE.Group();
  wrap.add(inner);
  wrap.userData.depth = dim.z * k;
  return wrap;
}

let trophy: Promise<THREE.Object3D | null> | null = null;
/** 우승 트로피 모델: 원점 = 받침 바닥 한가운데 · 높이 TROPHY_HEIGHT (한 번만 불러옴) */
export const TROPHY_HEIGHT = 0.78;
export function loadTrophy(): Promise<THREE.Object3D | null> {
  trophy ??= loadGltf(TROPHY_MODEL_URL).then(({ scene }) => {
    const box = new THREE.Box3().setFromObject(scene);
    const k = TROPHY_HEIGHT / (box.max.y - box.min.y);
    scene.scale.setScalar(k);
    scene.position.set(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k, -((box.min.z + box.max.z) / 2) * k);
    scene.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).castShadow = true) : null));
    const g = new THREE.Group();
    g.name = 'ChampionTrophy';
    g.add(scene);
    return g;
  }).catch(() => {
    trophy = null;
    return null;
  });
  return trophy;
}

export function loadGlbAssets(): Promise<GlbAssets> {
  if (pending) return pending;
  pending = (async () => {
    const opt = (u: string) => loadGltf(u).catch(() => null);
    const variantKeys = Object.keys(ATHLETE_BODY_URLS) as Live3DBody[];
    const variantGltfs = Promise.all(variantKeys.map((k) => opt(ATHLETE_BODY_URLS[k])));
    const [helmet, mask, chest, legGuard, base, homePlate, rubber] = await Promise.all([
      opt(EQUIPMENT_URLS.helmet),
      opt(EQUIPMENT_URLS.catcherMask),
      opt(EQUIPMENT_URLS.chestProtector),
      opt(EQUIPMENT_URLS.legGuard),
      opt(EQUIPMENT_URLS.base),
      opt(EQUIPMENT_URLS.homePlate),
      opt(EQUIPMENT_URLS.rubber),
    ]);
    const [athlete, player, motionsRes, bat, glove, ball] = await Promise.all([
      opt(ATHLETE_MODEL_URL),
      loadGltf(PLAYER_MODEL_URL),
      fetch(resolvePublicAssetUrl(MOTIONS_URL)).then((r) => {
        if (!r.ok) throw new Error(`motions ${r.status}`);
        return r.json() as Promise<MotionsFile>;
      }),
      loadGltf(EQUIPMENT_URLS.bat).catch(() => null),
      loadGltf(EQUIPMENT_URLS.glove).catch(() => null),
      loadGltf(EQUIPMENT_URLS.ball).catch(() => null),
    ]);
    const template = player.scene;
    let normalMap: THREE.Texture | null = null;
    template.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isSkinnedMesh) {
        const mat = m.material as THREE.MeshStandardMaterial;
        normalMap = mat.normalMap ?? null;
      }
    });
    const motions = parseMotions(motionsRes);
    const procedural = bakeProcedural(template);
    const mirror = createMirrorer(template);
    const idle = motions.get('hit_idle')?.clip;
    const athleteBodies = new Map<Live3DBody, THREE.Object3D>();
    (await variantGltfs).forEach((g, i) => {
      if (g && isModularAthlete(g.scene, template)) athleteBodies.set(variantKeys[i], g.scene);
    });
    // 새 모델을 못 불러온 체형만 예전 일체형 모델을 내려받아 사용
    const bodyKeys = (Object.keys(FOREIGN_BODY_URLS) as (keyof typeof FOREIGN_BODY_URLS)[]).filter((k) => !athleteBodies.has(k));
    const bodyLoaded = await Promise.all(bodyKeys.map((k) => opt(FOREIGN_BODY_URLS[k])));
    const bodies = new Map<Live3DBody, BodyVariant>();
    for (const [i, key] of bodyKeys.entries()) {
      const g = bodyLoaded[i];
      if (!g) continue;
      try {
        const v = buildBodyVariant(template, g.scene, idle, mirror);
        if (v) bodies.set(key, v);
      } catch {
        // 변환 실패 시 기본 모델 사용
      }
    }
    return {
      template,
      athlete: athlete && isModularAthlete(athlete.scene, template) ? athlete.scene : null,
      athleteBodies,
      bodies,
      normalMap,
      motions,
      procedural,
      mirror,
      batInRightHand: computeBatGrip(template, idle),
      batInLeftHand: idle ? computeBatGrip(template, mirror(idle), true) : null,
      bat: bat ? normalizeEquipment(bat.scene, 0.86, 'bat') : null,
      glove: glove ? normalizeEquipment(glove.scene, 0.3, 'glove') : null,
      ball: ball ? normalizeEquipment(ball.scene, 0.11, 'ball') : null,
      helmet: helmet ? normalizeEquipment(helmet.scene, 0.3, 'gear') : null,
      catcherMask: mask ? normalizeEquipment(mask.scene, 0.29, 'gear') : null,
      chestProtector: chest ? normalizeEquipment(chest.scene, 0.5, 'gear') : null,
      legGuard: legGuard ? { left: sideOfPair(legGuard.scene, 1), right: sideOfPair(legGuard.scene, -1) } : null,
      field: {
        base: base ? groundPiece(base.scene, 0.381, 0.09) : null,
        homePlate: homePlate ? groundPiece(homePlate.scene, 0.432, 0.035) : null,
        rubber: rubber ? groundPiece(rubber.scene, 0.97, 0.03) : null,
      },
    };
  })();
  pending.catch(() => {
    pending = null;
  });
  return pending;
}

// ── 유니폼 재질 (텍스처 URL 별 1개, 모든 선수 공유) ──
const materialCache = new Map<string, THREE.MeshStandardMaterial>();
export function uniformMaterial(url: string, normalMap: THREE.Texture | null): THREE.MeshStandardMaterial {
  const hit = materialCache.get(url);
  if (hit) return hit;
  // glTF 노멀맵은 Y 축이 반대 — GLTFLoader 가 자동으로 하는 normalScale.y = -1 을 직접 만든 재질에도 적용 (얼굴 찌그러짐 방지)
  const mat = new THREE.MeshStandardMaterial({ color: '#d9d9d9', roughness: 0.82, metalness: 0, normalMap, normalScale: new THREE.Vector2(1, -1) });
  materialCache.set(url, mat);
  new THREE.TextureLoader().load(resolvePublicAssetUrl(url), (tex) => {
    tex.flipY = false; // glTF UV 규약
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    mat.map = tex;
    mat.color.set('#ffffff');
    mat.needsUpdate = true;
  });
  return mat;
}

export function disposeGlbMaterials(): void {
  for (const m of materialCache.values()) {
    m.map?.dispose();
    m.dispose();
  }
  materialCache.clear();
  for (const t of textureCache.values()) t.then((tex) => tex.dispose()).catch(() => undefined);
  textureCache.clear();
}

// ── 선수별 유니폼 재질: 공유 텍스처 + 등 부분에 등번호·이름 (정지 자세 좌표로 투영 → UV 이음새와 무관) ──
const textureCache = new Map<string, Promise<THREE.Texture>>();
function uniformTexture(url: string): Promise<THREE.Texture> {
  let p = textureCache.get(url);
  if (!p) {
    p = new THREE.TextureLoader().loadAsync(resolvePublicAssetUrl(url)).then((tex) => {
      tex.flipY = false; // glTF UV 규약
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      return tex;
    });
    textureCache.set(url, p);
  }
  return p;
}

/** 등 글자 영역 (모델 정지 자세, m) — 유니폼 텍스처에서 원래 무늬를 지운 영역 안쪽 */
const BACK_X = 0.155;
const BACK_Y0 = 1.115;
const BACK_Y1 = 1.4;

export interface PlayerUniform {
  material: THREE.MeshStandardMaterial;
  dispose(): void;
}

/** 등번호·이름 캔버스 (위: 이름, 아래: 번호) */
export function makeBackDecal(name: string, num: number | null, fill: string, stroke: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const W = 320;
  const H = Math.round((W * (BACK_Y1 - BACK_Y0)) / (2 * BACK_X));
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  if (!g) return null;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const draw = (text: string, cy: number, size: number, family: string, maxW: number, line: number) => {
    let s = size;
    g.font = `900 ${s}px ${family}`;
    const w = g.measureText(text).width;
    if (w > maxW) {
      s = Math.floor((s * maxW) / w);
      g.font = `900 ${s}px ${family}`;
    }
    g.lineWidth = line * (s / size);
    g.strokeStyle = stroke;
    g.strokeText(text, W / 2, cy);
    g.fillStyle = fill;
    g.fillText(text, W / 2, cy);
  };
  const nameText = (name || '').trim();
  if (nameText) draw(nameText, H * 0.13, Math.round(H * 0.2), '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif', W * 0.86, 6);
  if (num != null) draw(String(num), H * 0.6, Math.round(H * 0.66), '"Arial Black","Helvetica Neue",Arial,sans-serif', W * 0.92, 12);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function playerUniformMaterial(url: string, normalMap: THREE.Texture | null, decal: THREE.Texture | null): PlayerUniform {
  const mat = new THREE.MeshStandardMaterial({ color: '#d9d9d9', roughness: 0.82, metalness: 0, normalMap, normalScale: new THREE.Vector2(1, -1) });
  let alive = true;
  uniformTexture(url)
    .then((tex) => {
      if (!alive) return;
      mat.map = tex;
      mat.color.set('#ffffff');
      mat.needsUpdate = true;
    })
    .catch(() => undefined);
  if (decal) {
    const uniforms = { uBackDecal: { value: decal } };
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRestPos;\nvarying vec3 vRestN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRestPos = position;\nvRestN = normal;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uBackDecal;\nvarying vec3 vRestPos;\nvarying vec3 vRestN;')
        .replace(
          '#include <map_fragment>',
          [
            '#include <map_fragment>',
            `if (vRestN.z < -0.25 && abs(vRestPos.x) < ${BACK_X.toFixed(3)} && vRestPos.y > ${BACK_Y0.toFixed(3)} && vRestPos.y < ${BACK_Y1.toFixed(3)}) {`,
            `  vec2 duv = vec2((${BACK_X.toFixed(3)} - vRestPos.x) / ${(2 * BACK_X).toFixed(3)}, (vRestPos.y - ${BACK_Y0.toFixed(3)}) / ${(BACK_Y1 - BACK_Y0).toFixed(3)});`,
            '  vec4 dc = texture2D(uBackDecal, duv);',
            '  diffuseColor.rgb = mix(diffuseColor.rgb, dc.rgb, dc.a);',
            '}',
          ].join('\n')
        );
    };
    mat.customProgramCacheKey = () => 'kbo-back-decal';
  }
  return {
    material: mat,
    dispose() {
      alive = false;
      mat.dispose();
      decal?.dispose();
    },
  };
}

export { cloneSkinned };
