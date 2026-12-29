/**
 * 3D 중계 — 외야 담장 글자 광고 (표시 전용)
 *
 * 실제 구장의 외야 담장은 컬러 판을 이어 붙인 것이 아니라, 짙은 담장 위에 흰 글자 상호를 간격을 두고 적은 형태다.
 * 구장별 담장 색·글자 간격은 공개 사진을 보고 정했고, 상호는 모두 가상 후원사다.
 */
import * as THREE from 'three';
import { applySurface } from './shellPbr';

export interface FenceLetters {
  /** 담장 색 */
  wall: string;
  /** 상호 사이 간격 (m) */
  gap: number;
  /** 글자 띠 아래 끝 높이 · 글자 높이 (m) */
  y0: number;
  h: number;
  /** 글자 색 (기본 흰색) */
  ink?: string;
}

type Mark = [name: string, style: string, color?: string];
const MARKS: Mark[] = [
  ['해성은행', '800 {} "Malgun Gothic"'],
  ['SPEED MOTORS', 'italic 900 {} Arial'],
  ['청운소다', '900 {} "Malgun Gothic"'],
  ['BEXON', '900 {} "Arial Black", Arial'],
  ['오션링크 물류', '700 {} "Malgun Gothic"'],
  ['블루웨이브 통신', '700 {} "Malgun Gothic"'],
  ['VELOS', 'italic 900 {} "Arial Black", Arial'],
  ['한마루식품', '800 {} "Batang", serif'],
  ['NEXORA 에너지', '800 {} Arial, "Malgun Gothic"', '#ffd34d'],
  ['REXON SPORTS', '900 {} Arial'],
  ['NEXONIC', '700 {} "Trebuchet MS", Arial'],
  ['넥소라테크', '800 {} "Malgun Gothic"'],
  ['VANTIS', '700 {} Georgia, serif'],
  ['VEXTRON', 'italic 800 {} Verdana, Arial'],
];
/** 상호 1칸: 그림에서의 위치와 가로:세로 비 */
interface Cell {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  aspect: number;
}

const ROW = 96;
const W = 2048;
const H = ROW * 7;
const atlases = new Map<string, { tex: THREE.Texture | null; cells: Cell[] }>();
function atlas(ink: string): { tex: THREE.Texture | null; cells: Cell[] } {
  const hit = atlases.get(ink);
  if (hit) return hit;
  const cells: Cell[] = [];
  let tex: THREE.Texture | null = null;
  const c = typeof document === 'undefined' ? null : document.createElement('canvas');
  const g = c?.getContext('2d') ?? null;
  if (c && g) {
    c.width = W;
    c.height = H;
    g.textBaseline = 'middle';
  }
  MARKS.forEach(([name, style, color], i) => {
    const x = (i % 2) * (W / 2) + 8;
    const y = Math.floor(i / 2) * ROW;
    let w = name.length * 74;
    if (g) {
      g.font = style.replace('{}', '86px');
      const icon = i % 3 !== 1;
      const tx = icon ? 84 : 0;
      w = Math.min(W / 2 - 24, tx + g.measureText(name).width + 4);
      g.fillStyle = color ?? ink;
      g.strokeStyle = color ?? ink;
      if (icon) drawIcon(g, i, x + 38, y + ROW / 2);
      g.fillText(name, x + tx, y + ROW / 2 + 4, W / 2 - 24 - tx);
    }
    cells.push({ u0: x / W, u1: (x + w) / W, v0: 1 - (y + ROW) / H, v1: 1 - y / H, aspect: w / ROW });
  });
  if (c) {
    tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
  }
  const a = { tex, cells };
  atlases.set(ink, a);
  return a;
}
/** 상호 앞 작은 표식 (단순 도형) */
function drawIcon(g: CanvasRenderingContext2D, i: number, x: number, y: number): void {
  const r = 27;
  g.lineWidth = 9;
  g.beginPath();
  if (i % 4 === 0) g.arc(x, y, r - 4, 0.6, Math.PI * 1.75);
  else if (i % 4 === 2) {
    g.moveTo(x - r, y + r * 0.7);
    g.lineTo(x, y - r * 0.8);
    g.lineTo(x + r, y + r * 0.7);
  } else if (i % 4 === 3) g.rect(x - r + 5, y - r + 5, 2 * r - 10, 2 * r - 10);
  else {
    g.moveTo(x - r, y + 8);
    g.quadraticCurveTo(x - r / 2, y - r, x, y);
    g.quadraticCurveTo(x + r / 2, y + r, x + r, y - 8);
  }
  g.stroke();
}

/** 담장 안쪽 면의 한 점 (s = 좌측 폴에서부터 거리, out 만큼 바깥으로) */
export type FenceAt = (s: number) => { x: number; z: number; top: number };

/**
 * 담장 글자 광고 만들기. skip 구간(배경막·유리벽 등)에는 놓지 않는다.
 * 결과 = 글자 메시 하나 (재질 1개) — 컬러 판보다 그리는 횟수가 적음
 */
export function buildFenceLetters(at: FenceAt, total: number, o: FenceLetters, skip: [number, number][] = []): THREE.Mesh {
  const { tex, cells } = atlas(o.ink ?? '#f3f4f1');
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let s = o.gap;
  for (let n = 0; s < total; n++) {
    const c = cells[n % cells.length];
    const w = c.aspect * o.h;
    const bad = skip.find(([a, b]) => s + w > a && s < b);
    if (bad) {
      s = bad[1] + o.gap * 0.5;
      n--;
      continue;
    }
    if (s + w > total - o.gap * 0.5) break;
    const steps = Math.max(2, Math.ceil(w / 1.2));
    for (let j = 0; j <= steps; j++) {
      const p = at(s + (w * j) / steps);
      const y0 = Math.min(o.y0, p.top - o.h - 0.12);
      const u = c.u0 + ((c.u1 - c.u0) * j) / steps;
      const b = pos.length / 3;
      pos.push(p.x, y0, p.z, p.x, y0 + o.h, p.z);
      uv.push(u, c.v0, u, c.v1);
      if (j) idx.push(b - 2, b, b - 1, b - 1, b, b + 1);
    }
    s += w + o.gap;
  }
  const g = geometry(pos, uv, idx);
  const m = applySurface(
    new THREE.MeshStandardMaterial({ name: 'fence_letters', map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    'print'
  );
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'Fence_Letters';
  mesh.receiveShadow = true;
  return mesh;
}

/** 담장 안쪽 면을 한 색 쿠션으로 덮음 (맨 위 노란 줄은 남김) */
export function buildFenceSkin(at: FenceAt, total: number, color: string): THREE.Mesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const steps = Math.ceil(total);
  for (let j = 0; j <= steps; j++) {
    const s = (total * j) / steps;
    const p = at(s);
    const b = pos.length / 3;
    pos.push(p.x, 0, p.z, p.x, p.top - 0.1, p.z);
    uv.push(s / 4, 0, s / 4, 0.6);
    if (j) idx.push(b - 2, b, b - 1, b - 1, b, b + 1);
  }
  const mesh = new THREE.Mesh(geometry(pos, uv, idx), applySurface(new THREE.MeshStandardMaterial({ name: 'fence_skin', color, side: THREE.DoubleSide }), 'padding'));
  mesh.name = 'Fence_Skin';
  mesh.receiveShadow = true;
  return mesh;
}
function geometry(pos: number[], uv: number[], idx: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 외야석 위에 세운 컬러 광고판 (중견수 기준 각도·거리) */
export interface StandBoard {
  deg: number;
  r: number;
  /** 맨 아래 판의 아래 끝 높이 */
  y: number;
  w: number;
  /** 위로 쌓은 판 수 */
  stack: number;
}
export function buildStandBoards(list: StandBoard[], ads: THREE.Texture[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Stand_Boards';
  const frame = applySurface(new THREE.MeshStandardMaterial({ name: 'board_frame', color: '#2b2e33' }), 'pole');
  let k = 0;
  for (const b of list) {
    const a = (b.deg * Math.PI) / 180;
    const h = b.w / 4;
    const step = h + 0.35;
    const g = new THREE.Group();
    g.position.set(Math.sin(a) * b.r, 0, -Math.cos(a) * b.r);
    g.rotation.y = -a;
    for (let i = 0; i < b.stack; i++) {
      const back = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.3, h + 0.3, 0.35), frame);
      back.position.set(0, b.y + step * i + h / 2, -0.2);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(b.w, h), applySurface(new THREE.MeshStandardMaterial({ name: 'board_ad', map: ads[k++ % Math.max(1, ads.length)] ?? null }), 'print'));
      face.position.set(0, b.y + step * i + h / 2, 0.02);
      g.add(back, face);
    }
    for (const e of [-0.32, 0.32]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, b.y + step * b.stack, 0.3), frame);
      post.position.set(b.w * e, (b.y + step * b.stack) / 2, -0.5);
      g.add(post);
    }
    group.add(g);
  }
  return group;
}
