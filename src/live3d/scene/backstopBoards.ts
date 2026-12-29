/**
 * 3D 중계 — 포수·심판 뒤 벽의 광고 (표시 전용)
 *
 * 실제 구장(공개 사진·보도): 홈플레이트 바로 뒤 벽 가운데에 전광 띠가 있고
 * (수원은 높이 약 1.5m), 그 양옆은 짙은 쿠션 벽에 흰 글자 상호가 드문드문 이어진다.
 * 상호는 모두 가상 후원사다. 판마다 서로 다른 광고를 띄우고(사용자 요청) 일정 시간마다 한꺼번에 다음 광고로 바뀐다.
 */
import * as THREE from 'three';
import { buildFenceLetters, buildFenceSkin, type FenceAt } from './fenceLettering';
import { applySurface } from './shellPbr';

export interface BackstopSpec {
  /** 벽 쿠션 색 */
  wall: string;
  /** 전광 띠: 나란히 놓는 판 수 · 판 크기(m) */
  panels: number;
  w: number;
  h: number;
  /** 글자 색 (기본 흰색) */
  ink?: string;
}

/** [상호, 글꼴, 바탕 왼쪽, 바탕 오른쪽, 글자색] */
type LedAd = [string, string, string, string, string];
const LED_ADS: LedAd[] = [
  ['SPEED MOTORS', 'italic 900 {} Arial', '#c4121f', '#8e0a16', '#ffffff'],
  ['해성은행', '800 {} "Malgun Gothic"', '#0b4ea2', '#0a2f6b', '#ffffff'],
  ['청운소다', '900 {} "Malgun Gothic"', '#0f9d58', '#0a6b3c', '#ffffff'],
  ['BEXON', '900 {} "Arial Black", Arial', '#101216', '#2a2e36', '#ffffff'],
  ['블루웨이브 통신', '800 {} "Malgun Gothic"', '#1273d6', '#4b2fc0', '#ffffff'],
  ['한마루식품', '800 {} "Batang", serif', '#f4f1e8', '#e6dfcd', '#a3161c'],
  ['NEXORA 에너지', '800 {} Arial, "Malgun Gothic"', '#ffcb1f', '#f59d0a', '#17233f'],
  ['오션링크 물류', '800 {} "Malgun Gothic"', '#0d3b57', '#0c6f86', '#ffffff'],
  ['VELOS', 'italic 900 {} "Arial Black", Arial', '#e8541c', '#b8330c', '#ffffff'],
  ['넥소라테크', '800 {} "Malgun Gothic"', '#eef2f6', '#d3dce6', '#0b3f8f'],
  ['REXON SPORTS', '900 {} Arial', '#5a1a8c', '#321056', '#ffffff'],
  ['VANTIS', '700 {} Georgia, serif', '#0a2a3a', '#123f52', '#e9c46a'],
];
export const LED_AD_COUNT = LED_ADS.length;
/** 광고 하나가 떠 있는 시간 (초) */
const SHOW_SEC = 14;
/** 옆 판과의 광고 순서 차이 (광고 수와 서로소 → 나란한 판이 겹치지 않음) */
const STEP = 5;
const CW = 768;
const CH = 256;

let sheet: THREE.Texture | null = null;
function ledSheet(): THREE.Texture | null {
  if (sheet || typeof document === 'undefined') return sheet;
  const c = document.createElement('canvas');
  c.width = CW;
  c.height = CH * LED_ADS.length;
  const g = c.getContext('2d');
  if (!g) return null;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  LED_ADS.forEach(([name, font, a, b, ink], i) => {
    const y = i * CH;
    const bg = g.createLinearGradient(0, 0, CW, 0);
    bg.addColorStop(0, a);
    bg.addColorStop(1, b);
    g.fillStyle = bg;
    g.fillRect(0, y, CW, CH);
    g.save();
    g.beginPath();
    g.rect(0, y, CW, CH);
    g.clip();
    g.fillStyle = 'rgba(255,255,255,0.09)';
    g.beginPath();
    g.moveTo(CW * 0.7, y);
    g.lineTo(CW * 0.86, y);
    g.lineTo(CW * 0.66, y + CH);
    g.lineTo(CW * 0.5, y + CH);
    g.fill();
    g.restore();
    let px = 150;
    g.font = font.replace('{}', `${px}px`);
    px = Math.min(150, (px * (CW - 90)) / g.measureText(name).width);
    g.font = font.replace('{}', `${px}px`);
    g.fillStyle = ink;
    g.fillText(name, CW / 2, y + CH / 2 + 6);
  });
  sheet = new THREE.CanvasTexture(c);
  sheet.colorSpace = THREE.SRGBColorSpace;
  sheet.anisotropy = 8;
  return sheet;
}

/**
 * at(s, d): 그라운드에서 벽을 볼 때 왼쪽 → 오른쪽으로 잰 거리 s 의 점, d 만큼 홈 쪽으로 당김
 * center: 전광 띠 가운데의 s
 */
export function buildBackstopBoards(at: (s: number, d: number) => ReturnType<FenceAt>, total: number, center: number, o: BackstopSpec): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Backstop_Ads';
  const gap = 0.12;
  const len = o.panels * o.w + (o.panels - 1) * gap;
  const s0 = center - len / 2;
  group.add(buildFenceSkin((s) => at(s, 0.03), total, o.wall));
  const letters = buildFenceLetters((s) => at(s, 0.06), total, { wall: o.wall, gap: 2.6, y0: 0.36, h: 0.72, ink: o.ink }, [[s0 - 0.5, s0 + len + 0.5]]);
  group.add(letters);

  const strip = (from: number, to: number, y0: number, y1: number, d: number, v: number, out: { pos: number[]; uv: number[]; idx: number[] }) => {
    const steps = Math.max(2, Math.ceil((to - from) / 0.6));
    for (let j = 0; j <= steps; j++) {
      const p = at(from + ((to - from) * j) / steps, d);
      const b = out.pos.length / 3;
      out.pos.push(p.x, y0, p.z, p.x, y1, p.z);
      out.uv.push(j / steps, v, j / steps, v + 1);
      if (j) out.idx.push(b - 2, b, b - 1, b - 1, b, b + 1);
    }
  };
  const mesh = (name: string, b: { pos: number[]; uv: number[]; idx: number[] }, m: THREE.Material) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    g.setIndex(b.idx);
    g.computeVertexNormals();
    const r = new THREE.Mesh(g, m);
    r.name = name;
    group.add(r);
    return r;
  };
  const Y0 = 0.1;
  const frame = { pos: [], uv: [], idx: [] };
  strip(s0 - 0.08, s0 + len + 0.08, 0.02, Y0 + o.h + 0.07, 0.1, 0, frame);
  mesh('Backstop_Frame', frame, applySurface(new THREE.MeshStandardMaterial({ name: 'backstop_frame', color: '#14161a', side: THREE.DoubleSide }), 'pole'));

  const face = { pos: [], uv: [], idx: [] };
  for (let i = 0; i < o.panels; i++) {
    const a = s0 + i * (o.w + gap);
    strip(a, a + o.w, Y0, Y0 + o.h, 0.14, -((i * STEP) % LED_ADS.length), face);
  }
  const map = ledSheet()?.clone() ?? null;
  if (map) {
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(1, 1 / LED_ADS.length);
  }
  const led = mesh('Backstop_Led', face, new THREE.MeshBasicMaterial({ name: 'backstop_led', color: '#c9ccd2', map, side: THREE.DoubleSide }));
  if (map) {
    // 모든 판이 같은 순간에 다음 광고로 바뀜 (그림 한 장의 위치만 옮기므로 비용 없음)
    led.onBeforeRender = () => {
      const k = Math.floor(performance.now() / 1000 / SHOW_SEC) % LED_ADS.length;
      map.offset.y = 1 - (k + 1) / LED_ADS.length;
    };
  }
  return group;
}

/**
 * 원본 구장 모델에서 홈 뒤 벽을 찾아 광고를 덧댐.
 * 홈에서 뒤쪽 124° 를 2° 마다 재므로 벽이 가까운 구장(대구 11m · 고척 13m)도 빠지지 않는다.
 */
export function buildShellBackstop(model: THREE.Object3D, wallMaterial: string, rotYDeg: number, o: BackstopSpec): THREE.Group | null {
  model.updateMatrixWorld(true);
  const walls: THREE.Mesh[] = [];
  model.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.isMesh && (Array.isArray(m.material) ? m.material : [m.material]).some((x) => x.name === wallMaterial)) walls.push(m);
  });
  if (!walls.length) return null;
  const mats = walls.flatMap((w) => (Array.isArray(w.material) ? w.material : [w.material]));
  const sides = mats.map((m) => m.side);
  mats.forEach((m) => (m.side = THREE.DoubleSide));
  const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
  const ray = new THREE.Raycaster();
  const rot = (rotYDeg * Math.PI) / 180;
  const hitAt = (deg: number, y: number): THREE.Vector3 | null => {
    const a = (deg * Math.PI) / 180 - rot;
    ray.set(new THREE.Vector3(0, y, 0).applyMatrix4(model.matrixWorld), new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).transformDirection(model.matrixWorld));
    ray.far = 40;
    const h = ray.intersectObjects(walls, false)[0];
    return h ? h.point.clone().applyMatrix4(inv) : null;
  };
  const pts: { p: THREE.Vector3; top: number }[] = [];
  for (let deg = 62; deg >= -62; deg -= 2) {
    const p = hitAt(deg, 0.6);
    const last = pts[pts.length - 1];
    // 끊긴 벽(더그아웃 입구 등)을 건너뛰어 잇지 않음
    if (!p || (last && last.p.distanceTo(p) > 4)) {
      if (deg > 20) pts.length = 0;
      else if (deg < -20) break;
      if (!p) continue;
    }
    let top = 0.9;
    for (let y = 1; y <= 3; y += 0.1) {
      const q = hitAt(deg, y);
      if (!q || q.distanceTo(p.clone().setY(q.y)) > 0.4) break;
      top = y;
    }
    pts.push({ p: p.setY(0), top: top + 0.1 });
  }
  mats.forEach((m, i) => (m.side = sides[i]));
  if (pts.length < 12) return null;
  const acc = [0];
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + pts[i].p.distanceTo(pts[i - 1].p));
  const total = acc[acc.length - 1];
  const at = (s: number, d: number) => {
    let i = 1;
    while (i < acc.length - 1 && acc[i] < s) i++;
    const k = Math.min(1, Math.max(0, (s - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1])));
    const p = pts[i - 1].p.clone().lerp(pts[i].p, k);
    const r = 1 - d / Math.hypot(p.x, p.z);
    return { x: p.x * r, z: p.z * r, top: pts[i - 1].top + (pts[i].top - pts[i - 1].top) * k };
  };
  // 중계 카메라에서 타자 바로 뒤에 오도록 가운데 = 홈에서 정확히 뒤쪽
  const back = new THREE.Vector3(Math.sin(-rot), 0, Math.cos(-rot));
  let mid = 0;
  pts.forEach((q, i) => {
    if (q.p.clone().normalize().dot(back) > pts[mid].p.clone().normalize().dot(back)) mid = i;
  });
  return buildBackstopBoards(at, total, acc[mid], o);
}
