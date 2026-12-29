/**
 * 3D 중계 — 원본 구장 모델에 빠진 시설 보충 (표시 전용)
 *  지붕 위 조명탑, 2층 앞 띠 전광판, 내야 끝쪽 지붕 걷어내기. 위치는 공개된 구장 사진을 보고 정한 값.
 *  각도 0 = 중견수, + = 1루 쪽. 구장 모델의 회전이 반영된 뒤(matrixWorld)에 부를 것.
 */
import * as THREE from 'three';
import { applySurface, nightLamp } from './shellPbr';

export interface LightTower {
  deg: number;
  /** 홈에서 거리 · 기둥 밑 높이 · 꼭대기 높이 (m) */
  r: number;
  y0: number;
  y1: number;
}

type P3 = [number, number, number];

/** 두 다리 기둥 + 등판 조명탑 (한 덩어리로 합침) */
export function buildLightTowers(list: LightTower[]): THREE.Group {
  const g = new THREE.Group();
  g.name = 'Stand_Light_Towers';
  const steel: number[] = [];
  const lamp: number[] = [];
  const box = (to: number[], c: THREE.Vector3, x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3, w: number, h: number, d: number) => {
    const p = (a: number, b: number, e: number): P3 => c.clone().addScaledVector(x, (a * w) / 2).addScaledVector(y, (b * h) / 2).addScaledVector(z, (e * d) / 2).toArray() as P3;
    const face = (a: P3, b: P3, e: P3, f: P3) => to.push(...a, ...b, ...e, ...a, ...e, ...f);
    face(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1));
    face(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1));
    face(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1));
    face(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1));
    face(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1));
    face(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1));
  };
  const up = new THREE.Vector3(0, 1, 0);
  for (const t of list) {
    const a = (t.deg * Math.PI) / 180;
    const at = new THREE.Vector3(Math.sin(a) * t.r, 0, -Math.cos(a) * t.r);
    const face = new THREE.Vector3(-at.x, 0, -40 - at.z).normalize(); // 마운드 뒤를 바라봄
    const side = new THREE.Vector3().crossVectors(up, face).normalize();
    const H = t.y1 - t.y0;
    const mid = (y: number, s: number, f = 0) => at.clone().addScaledVector(side, s).addScaledVector(face, f).setY(y);
    for (const s of [-2.3, 2.3]) box(steel, mid(t.y0 + H / 2, s), side, up, face, 0.55, H, 0.55);
    for (let y = t.y0 + 3; y < t.y1 - 6; y += 3.4) box(steel, mid(y, 0), side, up, face, 4.6, 0.26, 0.26);
    // 등판: 그라운드 쪽으로 14도 숙임
    const tilt = 0.24;
    const n = face.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(up, -Math.sin(tilt));
    const v = new THREE.Vector3().crossVectors(n, side).normalize();
    const c = mid(t.y1 - 2.6, 0, 0.7);
    box(steel, c, side, v, n, 11.4, 6.4, 0.3);
    for (let r = 0; r < 5; r++)
      for (let k = 0; k < 9; k++)
        box(lamp, c.clone().addScaledVector(side, (k - 4) * 1.22).addScaledVector(v, (r - 2) * 1.22).addScaledVector(n, 0.3), side, v, n, 0.92, 0.92, 0.24);
  }
  const mesh = (pos: number[], name: string, m: THREE.Material) => {
    const b = new THREE.BufferGeometry();
    b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    b.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    b.computeVertexNormals();
    const o = new THREE.Mesh(b, m);
    o.name = name;
    g.add(o);
  };
  mesh(steel, 'Tower_Steel', applySurface(new THREE.MeshStandardMaterial({ name: 'Tower_Steel', color: '#d5d8d9' }), 'pole'));
  const lm = new THREE.MeshStandardMaterial({ name: 'Tower_Lamps', color: '#eef1f3', emissive: '#fff8e6', roughness: 0.4 });
  nightLamp(lm, 0, 1.4);
  mesh(lamp, 'Tower_Lamps', lm);
  return g;
}

/** 2층 앞 띠 전광판: 띠 재질을 홈에서 광선으로 찾아 그 앞 0.3m 에 화면을 두름 */
export function buildDeckRibbon(model: THREE.Object3D, o: { material: string; y: number; h: number; from: number; to: number }, text: string, color: string): THREE.Mesh | null {
  const hit: THREE.Mesh[] = [];
  model.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.isMesh && !Array.isArray(m.material) && m.material.name === o.material) hit.push(m);
  });
  if (!hit.length) return null;
  const mats = hit.map((m) => m.material as THREE.Material);
  const sides = mats.map((m) => m.side);
  mats.forEach((m) => (m.side = THREE.DoubleSide)); // 뒷면이 보이는 판도 찾게
  const ray = new THREE.Raycaster();
  const from = new THREE.Vector3(0, o.y, -10);
  const pts: (THREE.Vector3 | null)[] = [];
  for (let d = o.from; d <= o.to; d += 1.5) {
    const a = (d * Math.PI) / 180;
    const dir = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a));
    ray.set(from, dir);
    const h = ray.intersectObjects(hit, false)[0];
    pts.push(h ? h.point.addScaledVector(dir, -0.3) : null);
  }
  mats.forEach((m, i) => (m.side = sides[i]));
  const pos: number[] = [];
  const uv: number[] = [];
  let u = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (!a || !b) continue;
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    if (l > 6) continue; // 끊긴 자리
    const y0 = o.y - o.h / 2;
    const y1 = o.y + o.h / 2;
    const u1 = u + l / 28;
    pos.push(a.x, y0, a.z, b.x, y0, b.z, b.x, y1, b.z, a.x, y0, a.z, b.x, y1, b.z, a.x, y1, a.z);
    uv.push(u, 0, u1, 0, u1, 1, u, 0, u1, 1, u, 1);
    u = u1;
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const t = ribbonTexture(text, color);
  const m = new THREE.MeshStandardMaterial({ name: 'Deck_Ribbon', color: '#ffffff', map: t, emissive: '#ffffff', emissiveMap: t, roughness: 0.5, side: THREE.DoubleSide });
  nightLamp(m, 0.45, 0.8);
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'Deck_Ribbon';
  return mesh;
}

/** 지붕 재질에서 홈 뒤쪽이 아닌 부분(|각도| < deg, 높이 > y)의 면을 걷어냄. 지운 면 수를 돌려줌 */
export function trimRoof(model: THREE.Object3D, o: { materials: string[]; deg: number; y: number }): number {
  const v = new THREE.Vector3();
  let cut = 0;
  model.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material) || !o.materials.includes(m.material.name)) return;
    const g = m.geometry.clone(); // 공유된 원본은 그대로
    const P = g.getAttribute('position');
    const ix = g.index;
    const n = ix ? ix.count : P.count;
    const keep: number[] = [];
    for (let t = 0; t < n; t += 3) {
      const tri = [0, 1, 2].map((k) => (ix ? ix.getX(t + k) : t + k));
      let x = 0;
      let z = 0;
      let low = Infinity;
      for (const i of tri) {
        v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld);
        x += v.x;
        z += v.z;
        low = Math.min(low, v.y);
      }
      const phi = Math.abs((Math.atan2(x, -z) * 180) / Math.PI);
      if (low > o.y && phi < o.deg) cut++;
      else keep.push(...tri);
    }
    g.clearGroups();
    g.setIndex(keep);
    m.geometry = g;
  });
  return cut;
}

function ribbonTexture(text: string, color: string): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 96;
  const x = c.getContext('2d')!;
  const b = x.createLinearGradient(0, 0, 2048, 0);
  b.addColorStop(0, '#0a1024');
  b.addColorStop(0.5, color);
  b.addColorStop(1, '#0a1024');
  x.fillStyle = b;
  x.fillRect(0, 0, 2048, 96);
  x.fillStyle = '#ffffff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = '800 58px "Malgun Gothic", sans-serif';
  x.fillText(text, 1024, 50, 900);
  x.globalAlpha = 0.75;
  x.fillText('PLAY BALL', 260, 50, 420);
  x.fillText('LET’S GO', 1790, 50, 420);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
