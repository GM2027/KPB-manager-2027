/**
 * 3D 중계 — 애니메이션 리타깃 (원본 뼈대 → 선수 GLB 뼈대)
 *
 * 원본(Mixamo 65관절 모션, Meshy 24관절 모션, 절차적 17관절 클립)의 매 프레임 월드 회전을
 * "바인드 자세 대비 변화량(델타)"으로 구해 대상 뼈대의 바인드 자세에 곱한다.
 *   W_tgt(t) = Yaw · D_src(t) · A · Bind_tgt,  D_src(t) = W_src(t) · Bind_src⁻¹
 *   A = 대상 바인드 뼈 방향 → 원본 바인드 뼈 방향 정렬 회전 (T자·A자 자세 차이 보정)
 * 엉덩이 높이는 발 접지(발목 최저점 = 바인드 발목 높이)로 맞춰 체형 차이로 공중에 뜨거나 파묻히지 않게 한다.
 * 이 모듈은 렌더링과 무관한 순수 계산이며, 오프라인 굽기 스크립트와 실행 중 절차 클립 변환에 함께 쓰인다.
 */
import * as THREE from 'three';

/** 대상(선수 GLB) 뼈대 — Mixamo 호환 24관절. 부모가 먼저 오도록 정렬 */
export const TARGET_BONES = [
  'Hips',
  'Spine',
  'Spine1',
  'Spine2',
  'Neck',
  'Head',
  'HeadTop_End',
  'headfront',
  'LeftShoulder',
  'LeftArm',
  'LeftForeArm',
  'LeftHand',
  'RightShoulder',
  'RightArm',
  'RightForeArm',
  'RightHand',
  'LeftUpLeg',
  'LeftLeg',
  'LeftFoot',
  'LeftToeBase',
  'RightUpLeg',
  'RightLeg',
  'RightFoot',
  'RightToeBase',
] as const;
export type TargetBone = (typeof TARGET_BONES)[number];

export const TARGET_PARENT: Record<TargetBone, TargetBone | null> = {
  Hips: null,
  Spine: 'Hips',
  Spine1: 'Spine',
  Spine2: 'Spine1',
  Neck: 'Spine2',
  Head: 'Neck',
  HeadTop_End: 'Head',
  headfront: 'Head',
  LeftShoulder: 'Spine2',
  LeftArm: 'LeftShoulder',
  LeftForeArm: 'LeftArm',
  LeftHand: 'LeftForeArm',
  RightShoulder: 'Spine2',
  RightArm: 'RightShoulder',
  RightForeArm: 'RightArm',
  RightHand: 'RightForeArm',
  LeftUpLeg: 'Hips',
  LeftLeg: 'LeftUpLeg',
  LeftFoot: 'LeftLeg',
  LeftToeBase: 'LeftFoot',
  RightUpLeg: 'Hips',
  RightLeg: 'RightUpLeg',
  RightFoot: 'RightLeg',
  RightToeBase: 'RightFoot',
};

/** 뼈 방향 계산용 자식 (대상 기준) */
export const TARGET_DIR_CHILD: Partial<Record<TargetBone, TargetBone>> = {
  Hips: 'Spine',
  Spine: 'Spine1',
  Spine1: 'Spine2',
  Spine2: 'Neck',
  Neck: 'Head',
  Head: 'HeadTop_End',
  LeftShoulder: 'LeftArm',
  LeftArm: 'LeftForeArm',
  LeftForeArm: 'LeftHand',
  RightShoulder: 'RightArm',
  RightArm: 'RightForeArm',
  RightForeArm: 'RightHand',
  LeftUpLeg: 'LeftLeg',
  LeftLeg: 'LeftFoot',
  LeftFoot: 'LeftToeBase',
  RightUpLeg: 'RightLeg',
  RightLeg: 'RightFoot',
  RightFoot: 'RightToeBase',
};

export interface BindPose {
  q: THREE.Quaternion;
  p: THREE.Vector3;
}

/** 리타깃 원본 설명 */
export interface RetargetSource {
  /** AnimationMixer 루트 */
  root: THREE.Object3D;
  clip: THREE.AnimationClip;
  /** 대상 뼈 → 원본 뼈 이름 (없으면 null = 부모 변화량을 따름) */
  map(target: TargetBone): string | null;
  bone(name: string): THREE.Object3D | null;
  bind(name: string): BindPose | null;
  /** 대상 뼈 방향 자식에 대응하는 원본 자식 이름 */
  dirChild(srcName: string): string | null;
  /** 엉덩이 뼈 이름 */
  hips: string;
}

/** 리타깃 대상(선수 GLB 인스턴스) */
export interface RetargetTarget {
  bones: Map<TargetBone, THREE.Bone>;
  bind: Map<TargetBone, BindPose>;
  /** Hips 의 부모(Armature) */
  armature: THREE.Object3D;
}

export interface RetargetOptions {
  name: string;
  fps?: number;
  start?: number;
  end?: number;
  /** 전체 방향 보정 (Y축, 라디안) */
  yaw?: number;
  /** 엉덩이 이동량 배율 */
  hipsScale?: number;
  /** 발 접지로 엉덩이 높이 결정 */
  plantFeet?: boolean;
  /** 발뿐 아니라 무릎·엉덩이도 땅에 닿게 (슬라이딩) */
  plantBody?: boolean;
  /** 접지 높이에 더할 높이 (몸을 던져 떠 있는 순간 · 화면 시각 기준) */
  air?: (t: number) => number;
  /** 수평 이동을 시작 위치 기준으로 0 에 맞춤 (기본 true) */
  zeroStart?: boolean;
  /** 수평 이동 제거 (제자리 동작) */
  inPlace?: boolean;
  /** 원본 샘플 시각 변환 (절차 클립 포즈 사이 가감속 등) */
  warp?: (t: number) => number;
  /** 좌우 반전 (좌투·좌타용): 왼쪽↔오른쪽 뼈를 바꾸고 X 방향을 반사 — 모델은 뒤집지 않아 등번호·글자가 정방향 */
  mirror?: boolean;
  /** 엉덩이 월드 위치를 그대로 옮김 (같은 체격 리그끼리 변환 — 외국인 선수 모델 등) */
  absoluteHips?: boolean;
}

/** 좌우 대응 뼈 이름 */
export function mirrorBoneName(short: TargetBone): TargetBone {
  if (short.startsWith('Left')) return ('Right' + short.slice(4)) as TargetBone;
  if (short.startsWith('Right')) return ('Left' + short.slice(5)) as TargetBone;
  return short;
}

/** X 축 반사(x → -x)에 대응하는 회전 변환 */
function reflectQ(q: THREE.Quaternion): THREE.Quaternion {
  return q.set(q.x, -q.y, -q.z, q.w);
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _s = new THREE.Vector3();

/** SkinnedMesh 바인드 자세(월드 공간) 추출 — GLTFLoader 는 bindMatrix = 단위행렬로 묶는다 */
export function bindPosesFromSkeleton(skeleton: THREE.Skeleton): Map<string, BindPose> {
  const out = new Map<string, BindPose>();
  skeleton.bones.forEach((b, i) => {
    _m.copy(skeleton.boneInverses[i]).invert();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    _m.decompose(p, q, _s);
    out.set(b.name, { p, q });
  });
  return out;
}

/** 로드된 선수 GLB 장면에서 대상 뼈대 정보 수집 (이름은 GLTFLoader 정규화: 'mixamorig:Hips' → 'mixamorigHips') */
export function collectTarget(scene: THREE.Object3D): RetargetTarget | null {
  let mesh: THREE.SkinnedMesh | null = null;
  scene.traverse((o) => {
    if (!mesh && (o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh;
  });
  if (!mesh) return null;
  const sk = (mesh as THREE.SkinnedMesh).skeleton;
  const binds = bindPosesFromSkeleton(sk);
  const bones = new Map<TargetBone, THREE.Bone>();
  const bind = new Map<TargetBone, BindPose>();
  for (const short of TARGET_BONES) {
    const b = sk.bones.find((x) => x.name === 'mixamorig' + short || x.name === short);
    if (!b) continue;
    bones.set(short, b);
    const bp = binds.get(b.name);
    if (bp) bind.set(short, bp);
  }
  // 손끝·머리끝 등 스킨에 없는 보조 노드는 현재 월드값을 바인드로 사용
  scene.updateMatrixWorld(true);
  for (const short of TARGET_BONES) {
    if (bind.has(short)) continue;
    let found: THREE.Object3D | null = null;
    scene.traverse((o) => {
      if (!found && (o.name === 'mixamorig' + short || o.name === short)) found = o;
    });
    if (found) {
      const o = found as THREE.Object3D;
      if ((o as THREE.Bone).isBone) bones.set(short, o as THREE.Bone);
      bind.set(short, { p: o.getWorldPosition(new THREE.Vector3()), q: o.getWorldQuaternion(new THREE.Quaternion()) });
    }
  }
  const hips = bones.get('Hips');
  if (!hips || !hips.parent) return null;
  return { bones, bind, armature: hips.parent };
}

function alignRotation(src: RetargetSource, tgt: RetargetTarget, short: TargetBone, srcName: string, mirror = false): THREE.Quaternion {
  const tChild = TARGET_DIR_CHILD[short];
  const sChild = src.dirChild(srcName);
  if (!tChild || !sChild) return new THREE.Quaternion();
  const tb = tgt.bind.get(short);
  const tc = tgt.bind.get(tChild);
  const sb = src.bind(srcName);
  const sc = src.bind(sChild);
  if (!tb || !tc || !sb || !sc) return new THREE.Quaternion();
  const td = tc.p.clone().sub(tb.p);
  const sd = sc.p.clone().sub(sb.p);
  if (mirror) sd.x = -sd.x;
  if (td.lengthSq() < 1e-10 || sd.lengthSq() < 1e-10) return new THREE.Quaternion();
  return new THREE.Quaternion().setFromUnitVectors(td.normalize(), sd.normalize());
}

/**
 * 원본 클립을 대상 뼈대용 AnimationClip 으로 변환.
 * 대상 뼈대 인스턴스의 자세를 프레임마다 직접 바꾸며 계산하므로, 굽기 전용 인스턴스를 넘겨야 한다.
 */
export function retargetClip(src: RetargetSource, tgt: RetargetTarget, opts: RetargetOptions): THREE.AnimationClip {
  const fps = opts.fps ?? 30;
  const start = opts.start ?? 0;
  const end = Math.min(opts.end ?? src.clip.duration, src.clip.duration);
  const yawQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), opts.yaw ?? 0);
  const hipsScale = opts.hipsScale ?? 1;
  const mixer = new THREE.AnimationMixer(src.root);
  const action = mixer.clipAction(src.clip);
  action.play();

  const order = TARGET_BONES.filter((b) => tgt.bones.has(b));
  const mapped = new Map<TargetBone, string>();
  const align = new Map<TargetBone, THREE.Quaternion>();
  const srcBindInv = new Map<TargetBone, THREE.Quaternion>();
  const mirror = Boolean(opts.mirror);
  for (const short of order) {
    const sn = src.map(mirror ? mirrorBoneName(short) : short);
    if (!sn || !src.bone(sn) || !src.bind(sn)) continue;
    mapped.set(short, sn);
    align.set(short, alignRotation(src, tgt, short, sn, mirror));
    srcBindInv.set(short, src.bind(sn)!.q.clone().invert());
  }

  const times: number[] = [];
  const quats = new Map<TargetBone, number[]>();
  order.forEach((b) => quats.set(b, []));
  const hipsPos: number[] = [];
  const delta = new Map<TargetBone, THREE.Quaternion>();
  const world = new Map<TargetBone, THREE.Quaternion>();
  const armWorldQ = new THREE.Quaternion();
  const armWorldInv = new THREE.Matrix4();
  const tgtHipsBind = tgt.bind.get('Hips')!.p;
  const ankleY = Math.min(tgt.bind.get('LeftFoot')?.p.y ?? 0.1, tgt.bind.get('RightFoot')?.p.y ?? 0.1);
  let startHips: THREE.Vector3 | null = null;

  const total = Math.max(1, Math.round((end - start) * fps));
  for (let f = 0; f <= total; f++) {
    const t = Math.min(end, start + f / fps);
    // 끝 시각을 그대로 넣으면 처음으로 되감긴 자세가 마지막 프레임이 됨
    mixer.setTime(Math.min(opts.warp ? opts.warp(t) : t, src.clip.duration - 1e-4));
    src.root.updateMatrixWorld(true);
    tgt.armature.updateMatrixWorld(true);
    tgt.armature.getWorldQuaternion(armWorldQ);
    armWorldInv.copy(tgt.armature.matrixWorld).invert();

    for (const short of order) {
      const tb = tgt.bind.get(short);
      const bone = tgt.bones.get(short)!;
      if (!tb) continue;
      const sn = mapped.get(short);
      let d: THREE.Quaternion;
      if (sn) {
        src.bone(sn)!.getWorldQuaternion(_q);
        const ds = _q.clone().multiply(srcBindInv.get(short)!);
        if (mirror) reflectQ(ds);
        d = yawQ.clone().multiply(ds).multiply(align.get(short)!);
      } else {
        // 대응 뼈가 없으면 부모 변화량을 그대로 따름
        let p = TARGET_PARENT[short];
        while (p && !delta.has(p)) p = TARGET_PARENT[p];
        d = p ? delta.get(p)!.clone() : yawQ.clone();
      }
      delta.set(short, d);
      const w = d.clone().multiply(tb.q);
      world.set(short, w);
      const parent = TARGET_PARENT[short];
      const pw = parent ? world.get(parent) ?? armWorldQ : armWorldQ;
      _q2.copy(pw).invert().multiply(w);
      bone.quaternion.copy(_q2);
    }

    // 엉덩이 위치
    const sh = src.bone(src.hips)!;
    sh.getWorldPosition(_v);
    if (!startHips) startHips = _v.clone();
    const dx = (_v.x - startHips.x) * hipsScale * (mirror ? -1 : 1);
    const dz = (_v.z - startHips.z) * hipsScale;
    const rot = new THREE.Vector3(dx, 0, dz).applyQuaternion(yawQ);
    const zero = opts.zeroStart !== false;
    const wx = opts.inPlace ? tgtHipsBind.x : (zero ? tgtHipsBind.x : 0) + rot.x;
    const wz = opts.inPlace ? tgtHipsBind.z : (zero ? tgtHipsBind.z : 0) + rot.z;
    let wy = opts.plantFeet ? tgtHipsBind.y : _v.y * hipsScale;
    if (opts.absoluteHips) {
      wy = _v.y * hipsScale;
    }
    const hipsBone = tgt.bones.get('Hips')!;
    const setHips = () => {
      const local = (opts.absoluteHips ? new THREE.Vector3(_v.x * hipsScale, wy, _v.z * hipsScale) : new THREE.Vector3(wx, wy, wz)).applyMatrix4(armWorldInv);
      hipsBone.position.copy(local);
    };
    setHips();
    if (opts.plantFeet) {
      hipsBone.updateMatrixWorld(true);
      const fl = tgt.bones.get('LeftFoot')?.getWorldPosition(new THREE.Vector3()).y ?? ankleY;
      const fr = tgt.bones.get('RightFoot')?.getWorldPosition(new THREE.Vector3()).y ?? ankleY;
      let lift = ankleY - Math.min(fl, fr);
      if (opts.plantBody) {
        // 누운 자세에서는 발목이 신발 바닥 높이보다 낮게 닿음
        const up = Math.min(1, Math.max(0, (wy - Math.min(fl, fr) - 0.2) / 0.35));
        lift = 0.05 + (ankleY - 0.05) * up - Math.min(fl, fr);
        for (const [b, r] of [['LeftLeg', 0.05], ['RightLeg', 0.05], ['Hips', 0.1]] as [TargetBone, number][]) {
          const y = tgt.bones.get(b)?.getWorldPosition(new THREE.Vector3()).y;
          if (y !== undefined) lift = Math.max(lift, r - y);
        }
      }
      wy += lift + (opts.air?.(t) ?? 0);
      setHips();
    }

    times.push(f / fps);
    for (const short of order) {
      const arr = quats.get(short)!;
      const q = tgt.bones.get(short)!.quaternion;
      // 부호 연속성 (보간 시 반대편으로 도는 현상 방지)
      const n = arr.length;
      if (n >= 4 && arr[n - 4] * q.x + arr[n - 3] * q.y + arr[n - 2] * q.z + arr[n - 1] * q.w < 0) {
        arr.push(-q.x, -q.y, -q.z, -q.w);
      } else {
        arr.push(q.x, q.y, q.z, q.w);
      }
    }
    hipsPos.push(hipsBone.position.x, hipsBone.position.y, hipsBone.position.z);
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(src.root);

  const round = (a: number[]) => a.map((x) => Math.round(x * 10000) / 10000);
  const tracks: THREE.KeyframeTrack[] = [];
  for (const short of order) {
    const bone = tgt.bones.get(short)!;
    tracks.push(new THREE.QuaternionKeyframeTrack(`${bone.name}.quaternion`, times, round(quats.get(short)!)));
  }
  tracks.push(new THREE.VectorKeyframeTrack(`${tgt.bones.get('Hips')!.name}.position`, times, round(hipsPos)));
  return new THREE.AnimationClip(opts.name, times[times.length - 1], tracks);
}

/** 대상 뼈대를 바인드 자세로 되돌림 (굽기 사이 초기화) */
export function resetTargetToBind(tgt: RetargetTarget): void {
  tgt.armature.updateMatrixWorld(true);
  const armQ = tgt.armature.getWorldQuaternion(new THREE.Quaternion());
  for (const short of TARGET_BONES) {
    const b = tgt.bones.get(short);
    const bp = tgt.bind.get(short);
    if (!b || !bp) continue;
    const parent = TARGET_PARENT[short];
    const pq = parent ? tgt.bind.get(parent)?.q ?? armQ : armQ;
    b.quaternion.copy(pq.clone().invert().multiply(bp.q));
  }
}
