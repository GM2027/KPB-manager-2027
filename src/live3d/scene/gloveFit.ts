/**
 * 3D 중계 — 글러브 착용 (손 뼈에 고정 + 글러브 속 손만 가리기)
 *
 * 글러브 모델은 손 넣는 구멍이 손바닥 쪽 아래에 있는 반쯤 오므린 모양이다. 손목이 그 구멍에 오고
 * 손가락이 손가락 집 쪽, 손바닥이 포켓 쪽을 보도록 맞춘다. 글러브 안에 들어간 손바닥·손가락 삼각형만
 * 그리지 않으며, 손목·팔과 반대 손은 그대로 둔다. 글러브를 벗으면 원래 메시로 되돌린다.
 */
import * as THREE from 'three';

/** 이 높이(손목 뼈에서 손가락 쪽, cm)부터 글러브 속으로 보고 가림 */
export const GLOVE_MASK_FROM_CM = 2.5;

// 글러브 모델 좌표 (크기를 맞춘 뒤 · 중심이 원점, m)
const HOLE = new THREE.Vector3(-0.075, -0.095, 0.04); // 손 넣는 구멍의 가운데
const GLOVE_FINGERS = new THREE.Vector3(0.55, 0.65, -0.5); // 손목 → 손가락
const GLOVE_POCKET = new THREE.Vector3(-0.7, 0.5, 0.5); // 포켓이 바라보는 쪽
// 왼손 뼈 좌표 (손가락 = +Y)
const HAND_FINGERS = new THREE.Vector3(0, 1, 0);
const HAND_PALM = new THREE.Vector3(0.75, 0, -0.66);
const WRIST_AT = new THREE.Vector3(0.6, -4, 0); // 구멍 가운데가 오는 곳 (cm)

function frame(fingers: THREE.Vector3, palm: THREE.Vector3): THREE.Matrix4 {
  const y = fingers.clone().normalize();
  const p = palm.clone().addScaledVector(y, -palm.dot(y)).normalize();
  return new THREE.Matrix4().makeBasis(y, p, new THREE.Vector3().crossVectors(y, p));
}

/**
 * 손 모양에서 엄지 쪽 방향을 잰다 (손 뼈 좌표, 손가락 축에 수직).
 * 체형이 다른 모델은 손 뼈의 비틀림이 기본 모델과 달라 글러브 방향을 이 값으로 맞춘다.
 */
export function thumbSide(model: THREE.Object3D, side: 'Left' | 'Right'): THREE.Vector3 | null {
  const far: [number, number, number][] = [];
  const v = new THREE.Vector3();
  model.traverse((o) => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    eachHandVertex(mesh, side, (_i, p) => {
      if (p.y > 3 && p.y < 13) far.push([Math.hypot(p.x, p.z), p.x, p.z]);
    });
  });
  if (far.length < 12) return null;
  far.sort((a, b) => b[0] - a[0]);
  for (const [, x, z] of far.slice(0, Math.max(4, Math.round(far.length * 0.06)))) v.add(_t.set(x, 0, z));
  return v.lengthSq() > 1e-6 ? v.normalize() : null;
}

/** 글러브 → 손 뼈 변환. right = 오른손(좌투) — 왼손용을 좌우로 뒤집음. thumb = 기본 모델과 다른 손의 엄지 방향 */
export function gloveMatrix(right: boolean, catcher: boolean, thumb?: THREE.Vector3 | null): THREE.Matrix4 {
  const palm = thumb ? new THREE.Vector3().crossVectors(HAND_FINGERS, new THREE.Vector3(right ? -thumb.x : thumb.x, 0, thumb.z)) : HAND_PALM;
  const k = 100 * (catcher ? 1.03 : 0.94);
  const m = new THREE.Matrix4()
    .makeTranslation(WRIST_AT.x, WRIST_AT.y, WRIST_AT.z)
    .multiply(frame(HAND_FINGERS, palm))
    .multiply(frame(GLOVE_FINGERS, GLOVE_POCKET).transpose())
    .scale(new THREE.Vector3(k, k, k))
    .multiply(new THREE.Matrix4().makeTranslation(-HOLE.x, -HOLE.y, -HOLE.z));
  return right ? new THREE.Matrix4().makeScale(-1, 1, 1).multiply(m) : m;
}

const _t = new THREE.Vector3();
/** 한쪽 손에 붙은 정점마다 손 뼈 좌표(cm)를 알려 줌 */
function eachHandVertex(mesh: THREE.SkinnedMesh, side: 'Left' | 'Right', visit: (i: number, p: THREE.Vector3) => void): void {
  const names = mesh.skeleton.bones.map((b) => b.name.replace(/^mixamorig:?/, ''));
  const root = names.indexOf(side + 'Hand');
  if (root < 0) return;
  const toHand = mesh.skeleton.boneInverses[root].clone().multiply(mesh.bindMatrix);
  const pos = mesh.geometry.getAttribute('position');
  const ji = mesh.geometry.getAttribute('skinIndex');
  const wt = mesh.geometry.getAttribute('skinWeight');
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    let w = 0;
    for (let c = 0; c < 4; c++) if (names[ji.getComponent(i, c)].startsWith(side + 'Hand')) w += wt.getComponent(i, c);
    if (w > 0.3) visit(i, p.fromBufferAttribute(pos, i).applyMatrix4(toHand));
  }
}

const cache = new WeakMap<THREE.BufferGeometry, Map<string, THREE.BufferGeometry>>();

/**
 * 한쪽 손(손바닥·손가락)만 뺀 메시. 정점은 원본과 함께 쓰고 삼각형 목록만 따로 만든다 (선수끼리 공유).
 */
export function withoutHand(mesh: THREE.SkinnedMesh, side: 'Left' | 'Right'): THREE.BufferGeometry {
  const src = mesh.geometry;
  let per = cache.get(src);
  if (!per) cache.set(src, (per = new Map()));
  const hit = per.get(side);
  if (hit) return hit;
  const pos = src.getAttribute('position');
  const hidden = new Uint8Array(pos.count);
  let any = false;
  eachHandVertex(mesh, side, (i, p) => {
    if (p.y > GLOVE_MASK_FROM_CM) {
      hidden[i] = 1;
      any = true;
    }
  });
  if (!any) return src;
  const n = src.index ? src.index.count : pos.count;
  const at = (i: number) => (src.index ? src.index.getX(i) : i);
  const keep: number[] = [];
  for (let i = 0; i < n; i += 3) {
    const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
    if (!hidden[a] && !hidden[b] && !hidden[c]) keep.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(src.attributes)) out.setAttribute(name, attr);
  out.setIndex(keep);
  out.boundingBox = src.boundingBox;
  out.boundingSphere = src.boundingSphere;
  per.set(side, out);
  return out;
}

export interface WornGlove {
  /** 글러브를 끼면 손을 가리고, 벗으면 원래 손으로 되돌림 */
  setWorn(on: boolean): void;
}

export function wearGlove(o: { model: THREE.Object3D; glove: THREE.Object3D; side: 'Left' | 'Right' }): WornGlove {
  const parts: { mesh: THREE.SkinnedMesh; full: THREE.BufferGeometry; masked: THREE.BufferGeometry }[] = [];
  o.model.traverse((x) => {
    const mesh = x as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const masked = withoutHand(mesh, o.side);
    if (masked !== mesh.geometry) parts.push({ mesh, full: mesh.geometry, masked });
  });
  return {
    setWorn(on) {
      o.glove.visible = on;
      for (const p of parts) p.mesh.geometry = on ? p.masked : p.full;
    },
  };
}
