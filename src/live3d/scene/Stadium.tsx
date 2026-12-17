/**
 * 3D 중계 — 절차적 야구장 (규격: 베이스 간 27.43m, 마운드 18.44m, 구장별 담장 거리·높이)
 */
import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { resolvePublicAssetUrl } from '../../utils/assetUrl';
import { GRASS_TEXTURE_URLS } from '../assetRegistry';
import {
  BASE_DISTANCE_M,
  boundaryRadius,
  fenceDistanceAt,
  FIRST_BASE,
  MOUND_DISTANCE_M,
  MOUND_HEIGHT_M,
  polarToField,
  SECOND_BASE,
  THIRD_BASE,
  type FieldDimensions,
  type Vec3,
} from '../fieldGeometry';

export const STAND_DEPTH_M = 34;
export const STAND_RISE_M = 19;
export const STAND_GAP_DEG = 9; // 중앙 백스크린

/** 지면 좌표(x, z) → Shape 좌표 (XY 평면, -π/2 회전 후 XZ) */
function sp(x: number, z: number): THREE.Vector2 {
  return new THREE.Vector2(x, -z);
}

function flatMesh(shape: THREE.Shape, y: number): THREE.BufferGeometry {
  const g = new THREE.ShapeGeometry(shape, 24);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g;
}

function boundaryPoints(dims: FieldDimensions, step = 1.5): { phi: number; r: number }[] {
  const out: { phi: number; r: number }[] = [];
  for (let phi = -180; phi <= 180 + 1e-6; phi += step) out.push({ phi, r: boundaryRadius(dims, phi) });
  return out;
}

function wallHeightAt(dims: FieldDimensions, phi: number): number {
  return Math.abs(phi) <= 45 ? dims.fenceHeightM : 1.4;
}

function stripeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#3f8a3a' : '#357a31';
    ctx.fillRect(0, i * 32, 256, 32);
  }
  // 잔디 결 노이즈
  const img = ctx.getImageData(0, 0, 256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 14;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n * 0.5;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(14, 14);
  t.rotation = Math.PI / 4;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * 그라운드 전체 위에서 본 텍스처 (지면 좌표 1:1 매핑)
 *  · 외야·내야 잔디: 중견수 방향 줄무늬 / 파울 지역: 파울라인과 나란한 줄무늬
 *  · 내야 흙 호(투수판 중심 28.96m) · 주로 · 베이스 주변 잔디 컷아웃 · 홈 원 · 마운드 원
 *  · 경고 트랙 · 코치스 박스
 */
/** 잔디 사진 텍스처 (사용자 제공: 진한 잔디 · 밝은 잔디 → 줄무늬 두 색) */
export interface GrassImages {
  light: HTMLImageElement;
  dark: HTMLImageElement;
  /** 흙 사진 (사용자 제공) — 내야 흙·주로·홈/마운드 원·경고 트랙 */
  dirt?: HTMLImageElement;
}
/** 흙 사진 한 장이 덮는 실제 크기 (m) */
const DIRT_TILE_M = 3;
/** 사진 한 장이 덮는 실제 크기 (m) */
const GRASS_TILE_M = 2.4;
let grassImagesPromise: Promise<GrassImages> | null = null;
function loadGrassImages(): Promise<GrassImages> {
  if (!grassImagesPromise) {
    const one = (url: string) =>
      new Promise<HTMLImageElement>((res, rej) => {
        const img = new Image();
        img.onload = () => res(img);
        img.onerror = rej;
        img.src = resolvePublicAssetUrl(url);
      });
    grassImagesPromise = Promise.all([
      one(GRASS_TEXTURE_URLS.light),
      one(GRASS_TEXTURE_URLS.dark),
      one(GRASS_TEXTURE_URLS.dirt).catch(() => undefined),
    ]).then(([light, dark, dirt]) => ({ light, dark, dirt }));
    grassImagesPromise.catch(() => {
      grassImagesPromise = null;
    });
  }
  return grassImagesPromise;
}

export interface FieldTextureResult {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
}

function noiseCanvas(size: number, amp: number, seed: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  let s = seed;
  for (let i = 0; i < img.data.length; i += 4) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const v = 128 + ((s / 4294967296) - 0.5) * amp;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function fieldTexture(dims: FieldDimensions, maxPx: number, grass?: GrassImages | null): FieldTextureResult {
  const pts = boundaryPoints(dims, 1);
  let minX = 0;
  let maxX = 0;
  let minZ = 0;
  let maxZ = 0;
  for (const p of pts) {
    const rad = (p.phi * Math.PI) / 180;
    const x = Math.sin(rad) * p.r;
    const z = -Math.cos(rad) * p.r;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  minX -= 2;
  maxX += 2;
  minZ -= 2;
  maxZ += 2;
  const W = maxX - minX;
  const H = maxZ - minZ;
  const s = Math.min(maxPx / W, maxPx / H);
  const c = document.createElement('canvas');
  c.width = Math.ceil(W * s);
  c.height = Math.ceil(H * s);
  const ctx = c.getContext('2d')!;
  // 캔버스 좌표 = 지면 (x, z) — 1 단위 = 1m
  ctx.setTransform(s, 0, 0, s, -minX * s, -minZ * s);

  const LIGHT = '#5a9c41';
  const DARK = '#4a8935';
  const DIRT = '#b6713f';
  const TRACK = '#a5643a';
  const STRIPE = dims.grassStripeM ?? 5;
  const BIG = 400;

  // 사진 잔디가 있으면 줄무늬를 사진 패턴으로 칠함 (1 단위 = 1m 좌표계 기준 크기)
  const pattern = (img: HTMLImageElement | undefined, fallback: string, tileM = GRASS_TILE_M): string | CanvasPattern => {
    if (!img) return fallback;
    const p = ctx.createPattern(img, 'repeat');
    if (!p) return fallback;
    p.setTransform(new DOMMatrix().scale(tileM / img.width, tileM / img.height));
    return p;
  };
  const lightFill = pattern(grass?.light, LIGHT);
  const darkFill = pattern(grass?.dark, DARK);
  const dirtFill = pattern(grass?.dirt, DIRT, DIRT_TILE_M);
  const stripes = (rot: number) => {
    ctx.save();
    ctx.rotate(rot);
    for (let k = -BIG / STRIPE; k < BIG / STRIPE; k++) {
      ctx.fillStyle = k % 2 === 0 ? lightFill : darkFill;
      if (rot === 0) ctx.fillRect(k * STRIPE, -BIG, STRIPE, BIG * 2);
      else ctx.fillRect(-BIG, k * STRIPE, BIG * 2, STRIPE);
      if (k % 2 !== 0 && dims.grassContrast) {
        // 구장별 줄무늬 대비: 진한 줄을 더 어둡게
        ctx.fillStyle = `rgba(10,40,5,${dims.grassContrast})`;
        if (rot === 0) ctx.fillRect(k * STRIPE, -BIG, STRIPE, BIG * 2);
        else ctx.fillRect(-BIG, k * STRIPE, BIG * 2, STRIPE);
      }
      if (dims.grassLift) {
        // 구장별 잔디 밝기: 밝은 연두빛을 얇게 덧칠
        ctx.fillStyle = `rgba(170,225,120,${dims.grassLift})`;
        if (rot === 0) ctx.fillRect(k * STRIPE, -BIG, STRIPE, BIG * 2);
        else ctx.fillRect(-BIG, k * STRIPE, BIG * 2, STRIPE);
      }
    }
    ctx.restore();
  };
  const wedge = () => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-BIG, -BIG);
    ctx.lineTo(BIG, -BIG);
    ctx.closePath();
  };

  // 1) 파울 지역 (파울라인과 나란한 줄무늬) — 왼쪽 / 오른쪽
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(side < 0 ? -BIG : 0, -BIG, BIG, BIG * 2);
    ctx.clip();
    stripes(dims.grassPattern === 'straight' ? 0 : side < 0 ? Math.PI / 4 : -Math.PI / 4);
    ctx.restore();
  }
  // 2) 페어 지역 (중견수 방향 줄무늬)
  ctx.save();
  wedge();
  ctx.clip();
  stripes(0);
  ctx.restore();

  // 3) 경고 트랙
  ctx.beginPath();
  for (let phi = -52; phi <= 52; phi += 1) {
    const p = polarToField(phi, boundaryRadius(dims, phi) + 0.5);
    if (phi === -52) ctx.moveTo(p[0], p[2]);
    else ctx.lineTo(p[0], p[2]);
  }
  for (let phi = 52; phi >= -52; phi -= 1) {
    const p = polarToField(phi, boundaryRadius(dims, phi) - 4.6);
    ctx.lineTo(p[0], p[2]);
  }
  ctx.closePath();
  ctx.fillStyle = grass?.dirt ? dirtFill : TRACK;
  ctx.fill();
  if (grass?.dirt) {
    // 경고 트랙은 내야 흙보다 약간 어둡게
    ctx.fillStyle = 'rgba(40,20,8,0.12)';
    ctx.fill();
  }
  if (dims.trackTint) {
    // 구장 고유 트랙 색 (KT 위즈 파크: 붉은 워닝트랙)
    ctx.fillStyle = dims.trackTint;
    ctx.fill();
  }

  // 4) 내야 흙 (투수판 중심 반경 28.96m 호, 파울라인과 만나는 지점까지)
  const R = 28.96;
  const M = MOUND_DISTANCE_M;
  const tLine = M * Math.SQRT1_2 + Math.sqrt(M * M * 0.5 - (M * M - R * R));
  const aL = Math.atan2(-tLine * Math.SQRT1_2 + M, -tLine * Math.SQRT1_2); // 3루쪽 끝 (캔버스 각도, 중심 = 마운드)
  const aR = Math.atan2(-tLine * Math.SQRT1_2 + M, tLine * Math.SQRT1_2);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-tLine * Math.SQRT1_2, -tLine * Math.SQRT1_2);
  ctx.arc(0, -M, R, aL, aR, false);
  ctx.closePath();
  ctx.fillStyle = dirtFill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,40,18,0.35)';
  ctx.lineWidth = 0.14;
  ctx.beginPath();
  ctx.arc(0, -M, R, aL, aR, false);
  ctx.stroke();

  // 5) 주로 (홈 ~ 내야 흙 끝, 파울라인 중심 폭 1.83m)
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.rotate(side < 0 ? (-3 * Math.PI) / 4 : -Math.PI / 4);
    ctx.fillStyle = dirtFill;
    ctx.fillRect(-1, -0.92, tLine + 1, 1.84);
    ctx.restore();
  }

  // 6) 내야 잔디 (베이스 라인에서 0.91m 안쪽 사각형) + 베이스 컷아웃
  const half = BASE_DISTANCE_M * Math.SQRT1_2;
  const k = half - 0.91 * Math.SQRT2;
  const cz = -half;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, cz + k);
  ctx.lineTo(k, cz);
  ctx.lineTo(0, cz - k);
  ctx.lineTo(-k, cz);
  ctx.closePath();
  ctx.clip();
  stripes(0);
  ctx.fillStyle = dirtFill;
  for (const b of [FIRST_BASE, SECOND_BASE, THIRD_BASE]) {
    ctx.beginPath();
    ctx.arc(b[0], b[2], 4.0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(70,40,18,0.3)';
  ctx.lineWidth = 0.12;
  ctx.beginPath();
  ctx.moveTo(0, cz + k);
  ctx.lineTo(k, cz);
  ctx.lineTo(0, cz - k);
  ctx.lineTo(-k, cz);
  ctx.closePath();
  ctx.stroke();

  // 7) 홈 원 · 마운드 원
  ctx.fillStyle = dirtFill;
  ctx.beginPath();
  ctx.arc(0, -0.3, dims.homeDirtRadiusM ?? 3.96, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -M, 2.74, 0, Math.PI * 2);
  ctx.fill();

  // 8) 코치스 박스 (1·3루 파울 지역, 파울라인에서 4.57m · 길이 6.1m · 꺾임 3.05m)
  ctx.strokeStyle = '#f4f4ee';
  ctx.lineWidth = 0.1;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.rotate(side < 0 ? (-3 * Math.PI) / 4 : -Math.PI / 4);
    // 로컬 +x = 파울라인 방향, 파울 지역 = 3루 쪽은 -y, 1루 쪽은 +y
    const o = side < 0 ? -4.57 : 4.57;
    const back = side < 0 ? 3.05 : -3.05;
    ctx.beginPath();
    ctx.moveTo(19.0, o + back);
    ctx.lineTo(19.0, o);
    ctx.lineTo(25.1, o);
    ctx.lineTo(25.1, o + back);
    ctx.stroke();
    ctx.restore();
  }

  // 9) 잔디·흙 결 노이즈
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const pat = ctx.createPattern(noiseCanvas(256, 70, 7), 'repeat');
  if (pat) {
    ctx.globalAlpha = grass ? 0.18 : 0.45;
    ctx.globalCompositeOperation = 'soft-light';
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  // ShapeGeometry UV = (x, -z) [m] → 캔버스 (x - minX, z - minZ)
  map.repeat.set(1 / W, 1 / H);
  map.offset.set(-minX / W, maxZ / H);
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;

  const bump = new THREE.CanvasTexture(noiseCanvas(256, 255, 3));
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(0.7, 0.7);
  return { map, bump };
}

function dirtTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#a86a3d';
  ctx.fillRect(0, 0, 128, 128);
  const img = ctx.getImageData(0, 0, 128, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 26;
    img.data[i] += n;
    img.data[i + 1] += n * 0.8;
    img.data[i + 2] += n * 0.6;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(20, 20);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function seatTexture(primary: string, secondary: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const base = new THREE.Color(primary).lerp(new THREE.Color('#2b3444'), 0.35);
  const alt = new THREE.Color(secondary).lerp(new THREE.Color('#3b4454'), 0.5);
  for (let i = 0; i < 32; i++) {
    ctx.fillStyle = `#${(i % 8 < 5 ? base : alt).getHexString()}`;
    ctx.fillRect(0, i * 8, 64, 6);
    ctx.fillStyle = '#1b2029';
    ctx.fillRect(0, i * 8 + 6, 64, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(60, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface StadiumProps {
  dims: FieldDimensions;
  isDome: boolean;
  night: boolean;
  homePrimary: string;
  homeSecondary: string;
  scoreboardTexture: THREE.Texture | null;
  shadows: boolean;
  /** 사용자 제공 베이스·홈플레이트·투수판 모델 (없으면 절차 도형) */
  fieldModels?: { base: THREE.Object3D | null; homePlate: THREE.Object3D | null; rubber: THREE.Object3D | null } | null;
  /** 구장 3D 모델 사용 중 — 절차 관중석·외벽·조명탑·바깥 지면·백스크린 숨김 */
  shellLoaded?: boolean;
  /** 실제 크기 구장 모델: 담장·폴·백스크린·전광판·더그아웃·불펜을 모델 것으로 (절차 것 숨김) */
  shellNative?: boolean;
  /** 그라운드 텍스처 최대 해상도 (화질 설정) */
  fieldTexSize?: number;
}

/** 관중석 표면의 한 점 (phi, depth 0~1) */
export function standPoint(dims: FieldDimensions, phi: number, depth: number): Vec3 {
  const r0 = boundaryRadius(dims, phi) + 2.5;
  const h0 = wallHeightAt(dims, phi) + 0.8;
  const r = r0 + STAND_DEPTH_M * depth;
  const y = h0 + STAND_RISE_M * depth;
  const rad = (phi * Math.PI) / 180;
  return [Math.sin(rad) * r, y, -Math.cos(rad) * r];
}

export function isStandPhi(phi: number): boolean {
  return Math.abs(phi) > STAND_GAP_DEG;
}

export const Stadium: React.FC<StadiumProps> = ({ dims, isDome, night, homePrimary, homeSecondary, scoreboardTexture, shadows, fieldModels, shellLoaded, shellNative = false, fieldTexSize = 4096 }) => {
  const pieces = useMemo(() => {
    if (!fieldModels) return null;
    const bases = [FIRST_BASE, SECOND_BASE, THIRD_BASE].map((b) => {
      if (!fieldModels.base) return null;
      const o = fieldModels.base.clone(true);
      o.position.set(b[0], 0, b[2]);
      o.rotation.y = Math.PI / 4;
      return o;
    });
    let plate: THREE.Object3D | null = null;
    if (fieldModels.homePlate) {
      // 홈플레이트 뾰족한 꼭짓점 = 원점(포수 쪽), 앞변은 투수 쪽
      plate = fieldModels.homePlate.clone(true);
      plate.position.set(0, 0, -(fieldModels.homePlate.userData.depth ?? 0.43) / 2);
    }
    let rubber: THREE.Object3D | null = null;
    if (fieldModels.rubber) {
      rubber = fieldModels.rubber.clone(true);
      rubber.position.set(0, MOUND_HEIGHT_M, -MOUND_DISTANCE_M);
    }
    return { bases, plate, rubber };
  }, [fieldModels]);
  const res = useMemo(() => {
    const disposables: { dispose: () => void }[] = [];
    const grassTex = stripeTexture();
    const dirtTex = dirtTexture();
    const seatTex = seatTexture(homePrimary, homeSecondary);
    const ground = fieldTexture(dims, fieldTexSize);
    disposables.push(grassTex, dirtTex, seatTex, ground.map, ground.bump);

    const grassMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95 });
    const groundMat = new THREE.MeshStandardMaterial({ map: ground.map, bumpMap: ground.bump, bumpScale: 0.9, roughness: 0.96 });
    disposables.push(groundMat);
    const dirtMat = new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 1 });
    const chalk = new THREE.MeshStandardMaterial({ color: '#f5f5f0', roughness: 0.6 });
    const wallMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(homeSecondary).lerp(new THREE.Color('#0d3b2a'), 0.6), roughness: 0.8, side: THREE.DoubleSide });
    const seatMat = new THREE.MeshStandardMaterial({ map: seatTex, roughness: 0.9, side: THREE.DoubleSide });
    const concrete = new THREE.MeshStandardMaterial({ color: '#6b7280', roughness: 0.9, side: THREE.DoubleSide });
    const yellow = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.5, emissive: new THREE.Color('#5a4500') });
    const dark = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.8 });
    disposables.push(grassMat, dirtMat, chalk, wallMat, seatMat, concrete, yellow, dark);

    const pts = boundaryPoints(dims);
    // 필드 전체 (잔디)
    const fieldShape = new THREE.Shape();
    pts.forEach((p, i) => {
      const rad = (p.phi * Math.PI) / 180;
      const v = sp(Math.sin(rad) * p.r, -Math.cos(rad) * p.r);
      if (i === 0) fieldShape.moveTo(v.x, v.y);
      else fieldShape.lineTo(v.x, v.y);
    });
    const fieldGeo = flatMesh(fieldShape, 0);

    // 내야 흙 (투수판 중심 반경 28.96m 호 + 파울라인)
    const R = 28.96;
    const dirtShape = new THREE.Shape();
    dirtShape.moveTo(0, 0);
    for (let th = -45; th <= 45; th += 1.5) {
      const c = MOUND_DISTANCE_M * Math.cos((th * Math.PI) / 180);
      const t = c + Math.sqrt(Math.max(0, c * c - MOUND_DISTANCE_M * MOUND_DISTANCE_M + R * R));
      const p = polarToField(th, t);
      const v = sp(p[0] + Math.sign(p[0]) * 1.2, p[2]);
      dirtShape.lineTo(v.x, v.y);
    }
    dirtShape.lineTo(0, 0);
    const dirtGeo = flatMesh(dirtShape, 0.01);

    // 내야 잔디 (다이아몬드 안쪽)
    const center: Vec3 = [0, 0, -BASE_DISTANCE_M * Math.SQRT1_2];
    const inset = (p: Vec3, k: number): THREE.Vector2 => sp(center[0] + (p[0] - center[0]) * k, center[2] + (p[2] - center[2]) * k);
    const ig = new THREE.Shape();
    const h0 = inset([0, 0, -1.2], 1);
    ig.moveTo(h0.x, h0.y);
    for (const p of [FIRST_BASE, SECOND_BASE, THIRD_BASE]) {
      const v = inset(p, 0.86);
      ig.lineTo(v.x, v.y);
    }
    ig.lineTo(h0.x, h0.y);
    const infieldGrassGeo = flatMesh(ig, 0.02);

    // 홈 주변 흙 원 · 마운드
    const homeCircle = new THREE.CircleGeometry(4.0, 32);
    homeCircle.rotateX(-Math.PI / 2);
    homeCircle.translate(0, 0.025, -0.4);
    const mound = new THREE.CylinderGeometry(1.6, 2.74, MOUND_HEIGHT_M, 32);
    mound.translate(0, MOUND_HEIGHT_M / 2, -MOUND_DISTANCE_M);

    // 경고 트랙 (외야 담장 앞 4.5m)
    const trackShape = new THREE.Shape();
    const trackPts: THREE.Vector2[] = [];
    const trackIn: THREE.Vector2[] = [];
    for (let th = -45; th <= 45; th += 1.5) {
      const f = fenceDistanceAt(dims, th);
      const a = polarToField(th, f);
      const b = polarToField(th, f - 4.5);
      trackPts.push(sp(a[0], a[2]));
      trackIn.push(sp(b[0], b[2]));
    }
    trackShape.moveTo(trackPts[0].x, trackPts[0].y);
    trackPts.forEach((v) => trackShape.lineTo(v.x, v.y));
    [...trackIn].reverse().forEach((v) => trackShape.lineTo(v.x, v.y));
    const trackGeo = flatMesh(trackShape, 0.015);

    // 파울라인 (홈 → 폴)
    const lines: THREE.BufferGeometry[] = [];
    for (const th of [-45, 45]) {
      const L = fenceDistanceAt(dims, th);
      const g = new THREE.PlaneGeometry(0.09, L);
      g.rotateX(-Math.PI / 2);
      g.translate(0, 0.03, -L / 2);
      g.rotateY((-th * Math.PI) / 180);
      lines.push(g);
    }
    // 포수석 라인 (타석 뒤 모서리에서 2.44m · 폭 1.09m)
    for (const [w, d, x, z] of [
      [0.06, 2.44, -0.545, 0.83 + 1.22],
      [0.06, 2.44, 0.545, 0.83 + 1.22],
      [1.15, 0.06, 0, 0.83 + 2.44],
    ]) {
      const g = new THREE.PlaneGeometry(w, d);
      g.rotateX(-Math.PI / 2);
      g.translate(x, 0.035, z);
      lines.push(g);
    }
    // 타석 라인
    for (const sx of [-1, 1]) {
      const cx = sx * 0.95;
      for (const [w, d, x, z] of [
        [1.22, 0.06, cx, -1.0],
        [1.22, 0.06, cx, 0.83],
        [0.06, 1.83, cx - 0.61, -0.08],
        [0.06, 1.83, cx + 0.61, -0.08],
      ]) {
        const g = new THREE.PlaneGeometry(w, d);
        g.rotateX(-Math.PI / 2);
        g.translate(x, 0.035, z);
        lines.push(g);
      }
    }
    // 베이스·홈플레이트·투수판
    const baseGeo = new THREE.BoxGeometry(0.38, 0.08, 0.38);
    const plateShape = new THREE.Shape();
    plateShape.moveTo(-0.216, 0);
    plateShape.lineTo(0.216, 0);
    plateShape.lineTo(0.216, 0.216);
    plateShape.lineTo(0, 0.432);
    plateShape.lineTo(-0.216, 0.216);
    plateShape.lineTo(-0.216, 0);
    const plateGeo = flatMesh(plateShape, 0.04);
    plateGeo.translate(0, 0, 0);
    const rubberGeo = new THREE.BoxGeometry(0.61, 0.04, 0.15);
    rubberGeo.translate(0, MOUND_HEIGHT_M + 0.02, -MOUND_DISTANCE_M);

    // 담장 (경계 전체) — 페어 지역 = 구장 담장 높이, 파울 지역 = 1.4m
    const wallPos: number[] = [];
    const wallIdx: number[] = [];
    pts.forEach((p, i) => {
      const rad = (p.phi * Math.PI) / 180;
      const x = Math.sin(rad) * p.r;
      const z = -Math.cos(rad) * p.r;
      wallPos.push(x, 0, z, x, wallHeightAt(dims, p.phi), z);
      if (i > 0) {
        const a = (i - 1) * 2;
        const b = i * 2;
        wallIdx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    });
    const wallGeo = new THREE.BufferGeometry();
    wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallPos, 3));
    wallGeo.setIndex(wallIdx);
    wallGeo.computeVertexNormals();

    // 담장 상단 노란 라인 (페어 지역)
    const capPos: number[] = [];
    const capIdx: number[] = [];
    const fair = pts.filter((p) => Math.abs(p.phi) <= 45);
    fair.forEach((p, i) => {
      const rad = (p.phi * Math.PI) / 180;
      const x = Math.sin(rad) * p.r;
      const z = -Math.cos(rad) * p.r;
      const y = dims.fenceHeightM;
      capPos.push(x, y - 0.18, z, x, y + 0.02, z);
      if (i > 0) {
        const a = (i - 1) * 2;
        const b = i * 2;
        capIdx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    });
    const capGeo = new THREE.BufferGeometry();
    capGeo.setAttribute('position', new THREE.Float32BufferAttribute(capPos.map((v, i) => (i % 3 === 0 || i % 3 === 2 ? v * 0.998 : v)), 3));
    capGeo.setIndex(capIdx);
    capGeo.computeVertexNormals();

    // 관중석 (경사면) — 백스크린 구간 제외
    const standPos: number[] = [];
    const standUv: number[] = [];
    const standIdx: number[] = [];
    let vi = 0;
    const segs: { phi: number }[][] = [[], []];
    for (const p of pts) {
      if (p.phi < -STAND_GAP_DEG) segs[0].push(p);
      else if (p.phi > STAND_GAP_DEG) segs[1].push(p);
    }
    // -180 과 +180 은 같은 지점(백스톱) → 두 구간을 이어 하나의 띠로
    const ordered = [...segs[1], ...segs[0].map((p) => ({ phi: p.phi + 360 }))];
    ordered.forEach((p, i) => {
      const phi = p.phi > 180 ? p.phi - 360 : p.phi;
      const a = standPoint(dims, phi, 0);
      const b = standPoint(dims, phi, 1);
      standPos.push(...a, ...b);
      standUv.push(i / 6, 0, i / 6, 1);
      if (i > 0) {
        const s = vi - 2;
        standIdx.push(s, vi, s + 1, vi, vi + 1, s + 1);
      }
      vi += 2;
    });
    const standGeo = new THREE.BufferGeometry();
    standGeo.setAttribute('position', new THREE.Float32BufferAttribute(standPos, 3));
    standGeo.setAttribute('uv', new THREE.Float32BufferAttribute(standUv, 2));
    standGeo.setIndex(standIdx);
    standGeo.computeVertexNormals();
    seatTex.repeat.set(1, 1);

    // 관중석 뒤 외벽
    const backPos: number[] = [];
    const backIdx: number[] = [];
    ordered.forEach((p, i) => {
      const phi = p.phi > 180 ? p.phi - 360 : p.phi;
      const b = standPoint(dims, phi, 1);
      backPos.push(b[0], b[1], b[2], b[0], b[1] + 4, b[2]);
      if (i > 0) {
        const a = (i - 1) * 2;
        const c = i * 2;
        backIdx.push(a, c, a + 1, c, c + 1, a + 1);
      }
    });
    const backGeo = new THREE.BufferGeometry();
    backGeo.setAttribute('position', new THREE.Float32BufferAttribute(backPos, 3));
    backGeo.setIndex(backIdx);
    backGeo.computeVertexNormals();

    // 바깥 지면
    const outer = new THREE.CircleGeometry(420, 48);
    outer.rotateX(-Math.PI / 2);
    outer.translate(0, -0.05, -40);

    // 폴
    const poles = [-45, 45].map((th) => {
      const p = polarToField(th, fenceDistanceAt(dims, th) + 0.3);
      const h = dims.fenceHeightM + 18;
      const g = new THREE.CylinderGeometry(0.18, 0.22, h, 10);
      g.translate(p[0], h / 2, p[2]);
      return g;
    });

    // 백스크린
    const cfR = fenceDistanceAt(dims, 0);
    const eyeGeo = new THREE.BoxGeometry(2 * cfR * Math.tan((STAND_GAP_DEG * Math.PI) / 180), 14, 1);
    eyeGeo.translate(0, 7, -cfR - 4);

    // 전광판 (백스크린 위)
    const boardGeo = new THREE.PlaneGeometry(36, 15);
    boardGeo.translate(0, 31, -cfR - 6);
    const boardFrame = new THREE.BoxGeometry(38, 17, 1.2);
    boardFrame.translate(0, 31, -cfR - 6.8);
    const boardLegs = new THREE.BoxGeometry(30, 22, 0.8);
    boardLegs.translate(0, 11, -cfR - 7);

    // 더그아웃 (홈 = 1루 쪽, 원정 = 3루 쪽)
    const dugouts: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      const phi = side * 112;
      const r = boundaryRadius(dims, phi);
      const rad = (phi * Math.PI) / 180;
      const cx = Math.sin(rad) * (r + 1.5);
      const cz = -Math.cos(rad) * (r + 1.5);
      const roof = new THREE.BoxGeometry(14, 0.3, 3.4);
      roof.translate(0, 1.5, 0);
      const back = new THREE.BoxGeometry(14, 2.6, 0.3);
      back.translate(0, 0.2, 1.6);
      const bench = new THREE.BoxGeometry(12, 0.45, 0.6);
      bench.translate(0, -0.6, 1.0);
      const floor = new THREE.BoxGeometry(14, 0.2, 3.4);
      floor.translate(0, -1.1, 0);
      for (const g of [roof, back, bench, floor]) {
        // 파울라인과 평행하게 (로컬 +Z = 그라운드 바깥쪽)
        g.rotateY(side > 0 ? Math.PI / 4 : -Math.PI / 4);
        g.translate(cx, 0, cz);
        dugouts.push(g);
      }
    }

    // 불펜 (파울 지역 · 좌우 외야 쪽)
    const pens: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) {
      const along = polarToField(side * 45, 68);
      const perp: Vec3 = [side * Math.SQRT1_2 * 8.5, 0, Math.SQRT1_2 * 8.5];
      const g = new THREE.CircleGeometry(3.2, 20);
      g.rotateX(-Math.PI / 2);
      g.translate(along[0] + perp[0], 0.02, along[2] + perp[2]);
      pens.push(g);
    }

    // 조명탑 (6기)
    const towers: { pole: THREE.BufferGeometry; panel: THREE.BufferGeometry; pos: Vec3 }[] = [];
    for (const phi of [-150, -95, -40, 40, 95, 150]) {
      const top = standPoint(dims, phi, 1);
      const h = 26;
      const pole = new THREE.CylinderGeometry(0.4, 0.6, h, 8);
      pole.translate(top[0], top[1] + h / 2, top[2]);
      const panel = new THREE.BoxGeometry(9, 4.5, 0.6);
      panel.lookAt(new THREE.Vector3(-top[0], 0, -top[2] - 40));
      panel.translate(top[0], top[1] + h + 2, top[2]);
      towers.push({ pole, panel, pos: [top[0], top[1] + h + 2, top[2]] });
    }

    const geos = [
      fieldGeo,
      dirtGeo,
      infieldGrassGeo,
      homeCircle,
      mound,
      trackGeo,
      ...lines,
      baseGeo,
      plateGeo,
      rubberGeo,
      wallGeo,
      capGeo,
      standGeo,
      backGeo,
      outer,
      ...poles,
      eyeGeo,
      boardGeo,
      boardFrame,
      boardLegs,
      ...dugouts,
      ...pens,
      ...towers.flatMap((t) => [t.pole, t.panel]),
    ];
    disposables.push(...geos);
    const linesMerged = lines;
    return {
      disposables,
      mats: { grassMat, groundMat, dirtMat, chalk, wallMat, seatMat, concrete, yellow, dark },
      fieldGeo,
      dirtGeo,
      infieldGrassGeo,
      homeCircle,
      mound,
      trackGeo,
      lines: linesMerged,
      baseGeo,
      plateGeo,
      rubberGeo,
      wallGeo,
      capGeo,
      standGeo,
      backGeo,
      outer,
      poles,
      eyeGeo,
      boardGeo,
      boardFrame,
      boardLegs,
      dugouts,
      pens,
      towers,
      cfR,
    };
  }, [dims, homePrimary, homeSecondary, fieldTexSize]);

  useEffect(() => () => res.disposables.forEach((d) => d.dispose()), [res]);

  // 잔디 사진을 불러오면 그라운드 텍스처를 사진 잔디로 다시 그림 (실패 시 기존 단색 줄무늬 유지)
  useEffect(() => {
    let alive = true;
    let made: THREE.Texture | null = null;
    let madeDirt: THREE.Texture | null = null;
    loadGrassImages()
      .then((grass) => {
        if (!alive) return;
        const next = fieldTexture(dims, fieldTexSize, grass);
        next.bump.dispose();
        made = next.map;
        res.mats.groundMat.map = next.map;
        res.mats.groundMat.needsUpdate = true;
        // 마운드·불펜 흙도 사진으로
        if (grass.dirt) {
          const dt = new THREE.Texture(grass.dirt);
          dt.wrapS = dt.wrapT = THREE.RepeatWrapping;
          dt.repeat.set(2, 2);
          dt.colorSpace = THREE.SRGBColorSpace;
          dt.anisotropy = 8;
          dt.needsUpdate = true;
          madeDirt = dt;
          res.mats.dirtMat.map = dt;
          res.mats.dirtMat.needsUpdate = true;
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
      made?.dispose();
      madeDirt?.dispose();
    };
  }, [res, dims, fieldTexSize]);

  const panelMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: night ? '#fffbe8' : '#d1d5db',
        emissive: new THREE.Color(night ? '#fff6d0' : '#000000'),
        emissiveIntensity: night ? 2.2 : 0,
      }),
    [night]
  );
  useEffect(() => () => panelMat.dispose(), [panelMat]);

  const boardMat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ color: '#ffffff', map: scoreboardTexture ?? null, toneMapped: false });
    return m;
  }, [scoreboardTexture]);
  useEffect(() => () => boardMat.dispose(), [boardMat]);

  const { mats } = res;
  return (
    <group>
      {!shellLoaded && (
        <mesh geometry={res.outer} receiveShadow>
          <meshStandardMaterial color={night ? '#151a22' : '#5b6b52'} roughness={1} />
        </mesh>
      )}
      {/* 그라운드: 잔디 줄무늬·내야 흙·트랙·컷아웃을 한 장의 텍스처로 */}
      <mesh geometry={res.fieldGeo} material={mats.groundMat} receiveShadow={shadows} />
      <mesh geometry={res.mound} material={mats.dirtMat} receiveShadow={shadows} castShadow={shadows} />
      {!shellNative &&
        res.pens.map((g, i) => <mesh key={`pen${i}`} geometry={g} material={mats.dirtMat} receiveShadow={shadows} />)}
      {res.lines.map((g, i) => (
        <mesh key={`l${i}`} geometry={g} material={mats.chalk} />
      ))}
      {[FIRST_BASE, SECOND_BASE, THIRD_BASE].map((b, i) =>
        pieces?.bases[i] ? (
          <primitive key={`b${i}`} object={pieces.bases[i]!} />
        ) : (
          <mesh key={`b${i}`} geometry={res.baseGeo} material={mats.chalk} position={[b[0], 0.04, b[2]]} rotation={[0, Math.PI / 4, 0]} castShadow={shadows} />
        )
      )}
      {pieces?.plate ? <primitive object={pieces.plate} /> : <mesh geometry={res.plateGeo} material={mats.chalk} />}
      {pieces?.rubber ? <primitive object={pieces.rubber} /> : <mesh geometry={res.rubberGeo} material={mats.chalk} />}
      {!shellNative && <mesh geometry={res.wallGeo} material={mats.wallMat} receiveShadow={shadows} castShadow={shadows} />}
      {!shellNative && <mesh geometry={res.capGeo} material={mats.yellow} />}
      {!shellLoaded && <mesh geometry={res.standGeo} material={mats.seatMat} receiveShadow={shadows} />}
      {!shellLoaded && <mesh geometry={res.backGeo} material={mats.concrete} />}
      {!shellNative && (
        <>
          {res.poles.map((g, i) => (
            <mesh key={`p${i}`} geometry={g} material={mats.yellow} castShadow={shadows} />
          ))}
          <mesh geometry={res.eyeGeo} material={mats.dark} />
          <mesh geometry={res.boardLegs} material={mats.dark} />
          <mesh geometry={res.boardFrame} material={mats.dark} />
          <mesh geometry={res.boardGeo} material={boardMat} />
          {res.dugouts.map((g, i) => (
            <mesh key={`d${i}`} geometry={g} material={mats.dark} castShadow={shadows} receiveShadow={shadows} />
          ))}
        </>
      )}
      {!isDome &&
        !shellLoaded &&
        res.towers.map((t, i) => (
          <group key={`t${i}`}>
            <mesh geometry={t.pole} material={mats.concrete} />
            <mesh geometry={t.panel} material={panelMat} />
          </group>
        ))}
      {isDome && !shellLoaded && <DomeRoof />}
    </group>
  );
};

const DomeRoof: React.FC = () => {
  const geo = useMemo(() => {
    const g = new THREE.SphereGeometry(175, 48, 16, 0, Math.PI * 2, 0, Math.PI * 0.42);
    g.scale(1, 0.42, 1);
    g.translate(0, 8, -45);
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo}>
      <meshStandardMaterial color="#b9c0c9" roughness={0.9} side={THREE.BackSide} emissive="#3a4150" emissiveIntensity={0.6} />
    </mesh>
  );
};

/** 전광판 캔버스 텍스처 (점수·이닝·카운트) */
export function drawScoreboard(
  canvas: HTMLCanvasElement,
  data: {
    awayName: string;
    homeName: string;
    awayColor: string;
    homeColor: string;
    linescore: { away: (number | null)[]; home: (number | null)[] };
    awayRuns: number;
    homeRuns: number;
    awayHits: number;
    homeHits: number;
    balls: number;
    strikes: number;
    outs: number;
    inning: number;
    half: 'top' | 'bottom';
    stadiumName: string;
    message?: string;
  }
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = '#05070b';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#0d1522';
  ctx.fillRect(8, 8, W - 16, H - 16);
  ctx.font = 'bold 26px sans-serif';
  ctx.fillStyle = '#fbbf24';
  ctx.textAlign = 'left';
  ctx.fillText(data.stadiumName, 24, 42);
  const cols = Math.max(9, data.linescore.away.length, data.linescore.home.length);
  const x0 = 200;
  const cw = Math.min(40, (W - x0 - 170) / cols);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'center';
  for (let i = 0; i < cols; i++) ctx.fillText(String(i + 1), x0 + cw * i + cw / 2, 84);
  ctx.fillText('R', x0 + cw * cols + 30, 84);
  ctx.fillText('H', x0 + cw * cols + 80, 84);
  const rows: [string, string, (number | null)[], number, number][] = [
    [data.awayName, data.awayColor, data.linescore.away, data.awayRuns, data.awayHits],
    [data.homeName, data.homeColor, data.linescore.home, data.homeRuns, data.homeHits],
  ];
  rows.forEach(([name, color, inn, r, h], ri) => {
    const y = 126 + ri * 46;
    ctx.fillStyle = color;
    ctx.fillRect(24, y - 28, 10, 34);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(name, 44, y);
    ctx.textAlign = 'center';
    ctx.font = 'bold 26px monospace';
    for (let i = 0; i < cols; i++) {
      const v = inn[i];
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(v === undefined ? '' : v === null ? 'X' : String(v), x0 + cw * i + cw / 2, y);
    }
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 30px monospace';
    ctx.fillText(String(r), x0 + cw * cols + 30, y);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(String(h), x0 + cw * cols + 80, y);
  });
  // 카운트
  const dots = (label: string, n: number, max: number, color: string, x: number) => {
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x, 238);
    for (let i = 0; i < max; i++) {
      ctx.beginPath();
      ctx.arc(x + 34 + i * 26, 231, 9, 0, Math.PI * 2);
      ctx.fillStyle = i < n ? color : '#1e293b';
      ctx.fill();
    }
  };
  dots('B', data.balls, 3, '#22c55e', 24);
  dots('S', data.strikes, 2, '#facc15', 150);
  dots('O', data.outs, 2, '#ef4444', 250);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(data.message ?? `${data.inning}회${data.half === 'top' ? '초' : '말'}`, W - 24, 240);
}

/** 초대형 가로형 전광판(빅보드 · 인천 SSG 랜더스필드) 화면 데이터 — 3D 표시 전용 (경기 상태를 읽기만 함) */
export interface BigboardData {
  awayName: string;
  homeName: string;
  awayColor: string;
  homeColor: string;
  homeTeamId: string;
  linescore: { away: (number | null)[]; home: (number | null)[] };
  awayRuns: number;
  homeRuns: number;
  awayHits: number;
  homeHits: number;
  balls: number;
  strikes: number;
  outs: number;
  inning: number;
  half: 'top' | 'bottom';
  isFinal: boolean;
  batter: { name: string; number: number | null; line?: string } | null;
  pitcher: { name: string; number: number | null; line?: string; pitchCount: number } | null;
  lastPitch: { kmh: number; type: string } | null;
  bases: [boolean, boolean, boolean];
  /** 홈런·득점·투수 교체·경기 종료 등 연출 문구 (엔진 배너) */
  banner: { kind: string; title: string; subtitle?: string } | null;
}

/**
 * 빅보드 화면 (가로 1280 × 세로 362 ≈ LED 63.4 × 18m 비율): 이닝별 점수·팀 표시·타자/투수 프로필·타율/평균자책점·
 * 구속·투구 수·볼카운트·주자 상황 + 홈런·득점·선수 교체·승리 연출
 */
export function drawBigboard(canvas: HTMLCanvasElement, d: BigboardData): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = '#04060a';
  ctx.fillRect(0, 0, W, H);
  // 상단 SSG 레드 띠
  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, '#9b0a20');
  grad.addColorStop(0.5, '#ce0e2d');
  grad.addColorStop(1, '#9b0a20');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 34);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.fillText('INCHEON SSG LANDERS FIELD', 18, 25);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd34d';
  ctx.fillText(d.isFinal ? 'FINAL' : `${d.inning}회${d.half === 'top' ? '초' : '말'}`, W - 18, 25);

  // ── 왼쪽: 이닝별 점수판 (팀 배지 = 구단 색 원 + 약칭) ──
  const L = 560;
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(10, 44, L, 168);
  const cols = Math.max(9, d.linescore.away.length, d.linescore.home.length);
  const x0 = 150;
  const cw = Math.min(30, (L - x0 - 90) / cols);
  ctx.font = 'bold 17px sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'center';
  for (let i = 0; i < cols; i++) ctx.fillText(String(i + 1), x0 + cw * i + cw / 2, 68);
  ctx.fillText('R', x0 + cw * cols + 24, 68);
  ctx.fillText('H', x0 + cw * cols + 62, 68);
  const rows: [string, string, (number | null)[], number, number][] = [
    [d.awayName, d.awayColor, d.linescore.away, d.awayRuns, d.awayHits],
    [d.homeName, d.homeColor, d.linescore.home, d.homeRuns, d.homeHits],
  ];
  rows.forEach(([name, color, inn, r, h], ri) => {
    const y = 112 + ri * 58;
    ctx.beginPath();
    ctx.arc(38, y - 10, 19, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(name.slice(0, 2), 38, y - 5);
    ctx.textAlign = 'left';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(name, 64, y, x0 - 70);
    ctx.textAlign = 'center';
    ctx.font = 'bold 21px monospace';
    for (let i = 0; i < cols; i++) {
      const v = inn[i];
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(v === undefined ? '' : v === null ? 'X' : String(v), x0 + cw * i + cw / 2, y);
    }
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 27px monospace';
    ctx.fillText(String(r), x0 + cw * cols + 24, y);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 22px monospace';
    ctx.fillText(String(h), x0 + cw * cols + 62, y);
  });

  // ── 아래 왼쪽: 볼카운트 · 주자 상황 ──
  const dots = (label: string, n: number, max: number, color: string, x: number) => {
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x, 262);
    for (let i = 0; i < max; i++) {
      ctx.beginPath();
      ctx.arc(x + 32 + i * 24, 255, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = i < n ? color : '#1e293b';
      ctx.fill();
    }
  };
  dots('B', d.balls, 3, '#22c55e', 24);
  dots('S', d.strikes, 2, '#facc15', 140);
  dots('O', d.outs, 2, '#ef4444', 232);
  const bx = 400;
  const by = 268;
  const base = (x: number, y: number, on: boolean) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = on ? '#facc15' : '#1e293b';
    ctx.fillRect(-10, -10, 20, 20);
    ctx.restore();
  };
  base(bx + 30, by - 22, d.bases[0]);
  base(bx, by - 52, d.bases[1]);
  base(bx - 30, by - 22, d.bases[2]);
  ctx.font = 'bold 16px sans-serif';
  ctx.fillStyle = '#64748b';
  ctx.textAlign = 'center';
  ctx.fillText('주자', bx, by + 18);
  if (d.lastPitch) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 34px monospace';
    ctx.fillText(`${Math.round(d.lastPitch.kmh)}`, 24, 330);
    ctx.font = 'bold 18px sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`km/h  ${d.lastPitch.type}`, 92, 328, 470);
  }

  // ── 오른쪽: 타자·투수 프로필 ──
  const card = (x: number, y: number, label: string, labelColor: string, p: { name: string; number: number | null; line?: string } | null, extra?: string) => {
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(x, y, W - x - 10, 140);
    ctx.fillStyle = labelColor;
    ctx.fillRect(x, y, 8, 140);
    ctx.textAlign = 'left';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillStyle = labelColor;
    ctx.fillText(label, x + 22, y + 30);
    if (!p) return;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText(`${p.number !== null ? `${p.number}  ` : ''}${p.name}`, x + 22, y + 82, W - x - 50);
    ctx.font = 'bold 24px sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText([p.line, extra].filter(Boolean).join('   '), x + 22, y + 122, W - x - 50);
  };
  const R = 590;
  card(R, 44, 'BATTER  타자', '#38bdf8', d.batter);
  card(R, 196, 'PITCHER  투수', '#f87171', d.pitcher, d.pitcher ? `투구 수 ${d.pitcher.pitchCount}` : undefined);

  // ── 연출: 홈런·득점·선수 교체·경기 종료 (SSG 홈 승리 = SSG LANDERS WIN) ──
  const b = d.banner;
  let big: { text: string; sub?: string; color: string } | null = null;
  if (d.isFinal && d.homeTeamId === 'SSG' && d.homeRuns > d.awayRuns) big = { text: 'SSG LANDERS WIN', sub: `${d.awayName} ${d.awayRuns} : ${d.homeRuns} ${d.homeName}`, color: '#ffd34d' };
  else if (b?.kind === 'homerun') big = { text: 'HOME RUN!', sub: b.subtitle ?? b.title, color: '#ffd34d' };
  else if (b?.kind === 'walkoff') big = { text: 'WALK-OFF!', sub: b.subtitle ?? b.title, color: '#ffd34d' };
  else if (b?.kind === 'score' || b?.kind === 'big_hit') big = { text: '득점!', sub: b.subtitle ?? b.title, color: '#ffffff' };
  else if (b?.kind === 'pitching_change') big = { text: '선수 교체', sub: b.subtitle ?? b.title, color: '#ffffff' };
  if (big) {
    ctx.fillStyle = 'rgba(160,8,28,0.92)';
    ctx.fillRect(0, 34, W, H - 34);
    ctx.textAlign = 'center';
    ctx.fillStyle = big.color;
    ctx.font = 'italic 900 108px sans-serif';
    ctx.fillText(big.text, W / 2, 200, W - 60);
    if (big.sub) {
      ctx.font = 'bold 34px sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(big.sub, W / 2, 280, W - 60);
    }
  }
}

/** 사직야구장 전광판 화면 데이터 — 3D 표시 전용 (경기 상태를 읽기만 함) */
export interface SajikBoardData {
  awayName: string;
  homeName: string;
  awayColor: string;
  homeColor: string;
  linescore: { away: (number | null)[]; home: (number | null)[] };
  awayRuns: number;
  homeRuns: number;
  awayHits: number;
  homeHits: number;
  awayErrors: number;
  homeErrors: number;
  balls: number;
  strikes: number;
  outs: number;
  inning: number;
  half: 'top' | 'bottom';
  isFinal: boolean;
  /** 수비 팀 이름 · 수비 위치 → 이름 */
  defenseName: string;
  fielders: Record<string, string>;
  /** 공격 팀 이름 · 타순 (현재 타자 = batterIndex) */
  offenseName: string;
  lineup: { name: string; pos: string; avg?: string }[];
  batterIndex: number;
  batter: { name: string; number: number | null; pos?: string; today?: string; season?: string } | null;
  pitcher: { name: string; number: number | null; line?: string; pitchCount: number } | null;
  lastPitchKmh: number | null;
  bases: [boolean, boolean, boolean];
}

/**
 * 사직(부산 타이탄즈) 전광판 둘레 광고 — 좌: 타이탄버거(빨강)·마린카드(남색) / 우: 오션캐슬·부산항공(남색) /
 *  아래: 마린홈쇼핑(빨강) · BUSAN TITANS(남색 사선 띠) · 웨이보마트(빨강). 모두 가상 광고주.
 */
function drawSajikSideAndBottomAds(ctx: CanvasRenderingContext2D, W: number, H: number, SIDE: number, BOT: number): void {
  const RED = '#c8202b';
  const NAVY = '#1b2f6b';
  const pw = SIDE - 16;
  const colH = H - BOT - 20;
  const half = (colH - 8) / 2;
  const box = (x: number, y: number, w: number, h: number, fill: string) => {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, fill);
    g.addColorStop(1, shadeHex(fill, -0.28));
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  };
  const label = (s: string, cx: number, y: number, maxW: number, size: number) => {
    ctx.font = `900 ${size}px "Malgun Gothic", sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(s, cx, y, maxW);
  };
  const sub = (s: string, cx: number, y: number, maxW: number) => {
    ctx.font = 'bold 12px "Arial", sans-serif';
    ctx.fillStyle = '#dbe4ff';
    ctx.textAlign = 'center';
    ctx.fillText(s, cx, y, maxW);
  };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // 아이콘 (흰 선화)
  const stroke = (w = 4) => {
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = w;
  };
  const iconBurger = (cx: number, cy: number) => {
    stroke();
    ctx.beginPath();
    ctx.arc(cx, cy - 4, 24, Math.PI, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy + 6);
    ctx.lineTo(cx + 26, cy + 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy + 15);
    ctx.quadraticCurveTo(cx - 12, cy + 9, cx, cy + 15);
    ctx.quadraticCurveTo(cx + 12, cy + 21, cx + 24, cy + 15);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy + 24);
    ctx.lineTo(cx + 24, cy + 24);
    ctx.quadraticCurveTo(cx + 24, cy + 32, cx + 16, cy + 32);
    ctx.lineTo(cx - 16, cy + 32);
    ctx.quadraticCurveTo(cx - 24, cy + 32, cx - 24, cy + 24);
    ctx.stroke();
    for (const dx of [-10, 0, 10]) {
      ctx.beginPath();
      ctx.arc(cx + dx, cy - 14 + (dx ? 4 : 0), 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  const iconCard = (cx: number, cy: number) => {
    stroke();
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.22);
    ctx.strokeRect(-30, -19, 60, 38);
    ctx.fillRect(-30, -9, 60, 6);
    ctx.fillRect(-22, 7, 18, 4);
    ctx.restore();
  };
  const iconBuilding = (cx: number, cy: number) => {
    stroke(3);
    ctx.strokeRect(cx - 14, cy - 26, 14, 50);
    ctx.strokeRect(cx, cy - 12, 14, 36);
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy - 26);
    ctx.lineTo(cx - 7, cy - 34);
    ctx.lineTo(cx, cy - 26);
    ctx.stroke();
    for (let r = 0; r < 4; r++) for (let k = 0; k < 2; k++) ctx.fillRect(cx - 11 + k * 6, cy - 20 + r * 10, 3, 5);
    for (let r = 0; r < 3; r++) ctx.fillRect(cx + 5, cy - 6 + r * 10, 4, 5);
    ctx.beginPath();
    ctx.moveTo(cx - 32, cy + 28);
    ctx.quadraticCurveTo(cx, cy + 18, cx + 32, cy + 28);
    ctx.stroke();
  };
  const iconWing = (cx: number, cy: number) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx - 34, cy + 20);
    ctx.quadraticCurveTo(cx - 4, cy - 4, cx + 34, cy - 24);
    ctx.quadraticCurveTo(cx + 12, cy + 4, cx - 18, cy + 22);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy + 26);
    ctx.quadraticCurveTo(cx + 6, cy + 16, cx + 30, cy - 2);
    ctx.quadraticCurveTo(cx + 14, cy + 18, cx - 8, cy + 28);
    ctx.closePath();
    ctx.fill();
  };
  const iconBag = (cx: number, cy: number) => {
    stroke(3.5);
    ctx.strokeRect(cx - 15, cy - 10, 30, 26);
    ctx.beginPath();
    ctx.arc(cx, cy - 10, 8, Math.PI, 0);
    ctx.stroke();
  };
  const iconCart = (cx: number, cy: number) => {
    stroke(3.5);
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy - 14);
    ctx.lineTo(cx - 13, cy - 14);
    ctx.lineTo(cx - 7, cy + 8);
    ctx.lineTo(cx + 16, cy + 8);
    ctx.lineTo(cx + 20, cy - 8);
    ctx.lineTo(cx - 10, cy - 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx - 4, cy + 15, 3, 0, Math.PI * 2);
    ctx.arc(cx + 13, cy + 15, 3, 0, Math.PI * 2);
    ctx.fill();
  };

  // 왼쪽 열
  const lx = 8;
  box(lx, 10, pw, half, RED);
  iconBurger(lx + pw / 2, 10 + half * 0.36);
  label('타이탄', lx + pw / 2, 10 + half * 0.7, pw - 10, 26);
  label('버거', lx + pw / 2, 10 + half * 0.7 + 30, pw - 10, 26);
  const ly2 = 10 + half + 8;
  box(lx, ly2, pw, half, NAVY);
  iconCard(lx + pw / 2, ly2 + half * 0.34);
  label('마린', lx + pw / 2, ly2 + half * 0.7, pw - 10, 26);
  label('카드', lx + pw / 2, ly2 + half * 0.7 + 30, pw - 10, 26);
  // 오른쪽 열
  const rx = W - SIDE + 8;
  box(rx, 10, pw, half, NAVY);
  iconBuilding(rx + pw / 2, 10 + half * 0.3);
  label('오션캐슬', rx + pw / 2, 10 + half * 0.68, pw - 10, 22);
  sub('OCEAN CASTLE', rx + pw / 2, 10 + half * 0.68 + 22, pw - 10);
  box(rx, ly2, pw, half, NAVY);
  iconWing(rx + pw / 2, ly2 + half * 0.32);
  label('부산항공', rx + pw / 2, ly2 + half * 0.68, pw - 10, 22);
  sub('BUSAN AIR', rx + pw / 2, ly2 + half * 0.68 + 22, pw - 10);

  // 아래 광고 띠: 빨강 | 남색 사선 띠(BUSAN TITANS) | 빨강
  const by = H - BOT + 2;
  const bh = BOT - 10;
  const sideW = W * 0.33;
  box(8, by, sideW, bh, RED);
  box(W - 8 - sideW, by, sideW, bh, RED);
  const midX0 = 8 + sideW;
  const midX1 = W - 8 - sideW;
  box(midX0, by, midX1 - midX0, bh, NAVY);
  // 가운데 띠 양끝 사선 줄무늬 (흰·빨강)
  const slash = (x: number, color: string, w: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + 14, by);
    ctx.lineTo(x + 14 + w, by);
    ctx.lineTo(x + w, by + bh);
    ctx.lineTo(x, by + bh);
    ctx.closePath();
    ctx.fill();
  };
  slash(midX0 + 8, '#ffffff', 7);
  slash(midX0 + 22, RED, 7);
  slash(midX1 - 36, RED, 7);
  slash(midX1 - 22, '#ffffff', 7);
  ctx.font = 'italic 900 34px "Arial Black", "Arial", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText('BUSAN TITANS', (midX0 + midX1) / 2, by + bh * 0.72, midX1 - midX0 - 90);
  iconBag(8 + sideW * 0.2, by + bh / 2 - 2);
  label('마린홈쇼핑', 8 + sideW * 0.58, by + bh * 0.74, sideW * 0.62, 34);
  iconCart(W - 8 - sideW * 0.8, by + bh / 2 - 2);
  label('웨이보마트', W - 8 - sideW * 0.42, by + bh * 0.74, sideW * 0.62, 34);
  ctx.restore();
}

/** #rrggbb 밝기 조정 (amt -1~1) */
function shadeHex(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, '0')).join('')}`;
}

const SAJIK_POS_LABEL: Record<string, string> = { P: '투', C: '포', '1B': '1', '2B': '2', '3B': '3', SS: '유', LF: '좌', CF: '중', RF: '우', DH: '지' };

/**
 * 사직야구장 전광판 (가로 1332 × 세로 600 ≈ 원본 모델 전광판 40.6 × 18.1m 비율)
 * 좌우 빨간 세로 광고판 · 아래 광고 띠 · 화면: 수비 라인업(다이아몬드)·투수 정보 | 타자 등번호·이름·오늘/시즌 기록 | 공격 팀 타순·타율 ·
 * 아래 볼카운트·이닝별 점수(R H E)·구속
 */
export function drawSajikBoard(canvas: HTMLCanvasElement, d: SajikBoardData): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  const RED = '#e0523f';
  ctx.fillStyle = '#0b0b0d';
  ctx.fillRect(0, 0, W, H);
  const txt = (s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left') => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(s, x, y);
  };
  // ── 좌우 세로 광고판 2칸씩 · 아래 광고 띠 (가상 리그 · 가상 광고주) ──
  const SIDE = 118;
  const BOT = 64;
  drawSajikSideAndBottomAds(ctx, W, H, SIDE, BOT);

  // ── 화면 영역 ──
  const X0 = SIDE + 4;
  const X1 = W - SIDE - 4;
  const Y1 = H - BOT - 8;
  ctx.fillStyle = '#05070c';
  ctx.fillRect(X0, 10, X1 - X0, Y1 - 10);
  const panel = (x: number, y: number, w: number, h: number, fill = '#121a2c') => {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
  };

  // 왼쪽: 수비 라인업 다이아몬드 + 투수 정보
  const LW = 250;
  const lx = X0 + 8;
  panel(lx, 18, LW, 30, '#1d3f9a');
  txt(`${d.defenseName} 수비 라인업`, lx + LW / 2, 41, 'bold 21px sans-serif', '#ffffff', 'center');
  panel(lx, 52, LW, 186, '#2f7a3a');
  ctx.fillStyle = '#b9875a';
  ctx.beginPath();
  const cx = lx + LW / 2;
  ctx.moveTo(cx, 230);
  ctx.lineTo(cx + 58, 172);
  ctx.lineTo(cx, 114);
  ctx.lineTo(cx - 58, 172);
  ctx.closePath();
  ctx.fill();
  const spots: Record<string, [number, number]> = {
    LF: [-82, 84], CF: [0, 68], RF: [82, 84], SS: [-44, 130], '2B': [44, 130], '3B': [-86, 178], '1B': [86, 178], P: [0, 178], C: [0, 230],
  };
  for (const [pos, [dx, dy]] of Object.entries(spots)) {
    const nm = d.fielders[pos];
    if (!nm) continue;
    txt(nm, cx + dx, dy, 'bold 19px sans-serif', '#ffffff', 'center');
  }
  panel(lx, 242, LW, 30, '#1d3f9a');
  txt('투수 정보', lx + LW / 2, 265, 'bold 21px sans-serif', '#ffffff', 'center');
  panel(lx, 276, LW, 96);
  if (d.pitcher) {
    txt(`${d.pitcher.number ?? ''}  ${d.pitcher.name}`, lx + LW / 2, 306, 'bold 28px sans-serif', '#fde047', 'center');
    txt(`투구수 ${d.pitcher.pitchCount}`, lx + LW / 2, 336, 'bold 22px sans-serif', '#e2e8f0', 'center');
    if (d.pitcher.line) txt(d.pitcher.line, lx + LW / 2, 362, 'bold 20px sans-serif', '#93c5fd', 'center');
  }

  // 오른쪽: 공격 팀 타순
  const RW = 262;
  const rx = X1 - 8 - RW;
  panel(rx, 18, RW, 30, RED);
  txt(`${d.offenseName} 라인업`, rx + RW / 2, 41, 'bold 21px sans-serif', '#ffffff', 'center');
  panel(rx, 52, RW, 320);
  const rowH = 320 / 9;
  d.lineup.slice(0, 9).forEach((r, i) => {
    const y = 52 + rowH * i;
    if (i === d.batterIndex) panel(rx, y, RW, rowH, '#7a1d14');
    const yy = y + rowH * 0.72;
    txt(String(i + 1), rx + 10, yy, 'bold 21px sans-serif', '#fde047');
    txt(r.name, rx + 36, yy, 'bold 21px sans-serif', '#ffffff');
    txt(SAJIK_POS_LABEL[r.pos] ?? r.pos, rx + 168, yy, 'bold 19px sans-serif', '#93c5fd', 'center');
    if (r.avg) txt(r.avg, rx + RW - 10, yy, 'bold 20px monospace', '#fde047', 'right');
  });

  // 가운데: 타자
  const mx = lx + LW + 12;
  const MW = rx - 12 - mx;
  panel(mx, 18, MW, 354, '#160c0c');
  ctx.strokeStyle = RED;
  ctx.lineWidth = 4;
  ctx.strokeRect(mx + 2, 20, MW - 4, 350);
  if (d.batter) {
    txt(d.batter.number != null ? String(d.batter.number) : '', mx + MW * 0.26, 146, 'bold 120px sans-serif', RED, 'center');
    txt(d.batter.name, mx + MW * 0.62, 132, 'bold 68px sans-serif', '#ffffff', 'center');
    if (d.batter.pos) txt(d.batter.pos, mx + MW * 0.62, 66, 'bold 24px sans-serif', '#cbd5e1', 'center');
    panel(mx + 24, 178, MW - 48, 30, '#3a3a3a');
    txt('오늘의 기록', mx + MW / 2, 201, 'bold 22px sans-serif', '#ffffff', 'center');
    txt(d.batter.today ?? '첫 타석', mx + MW / 2, 246, 'bold 34px sans-serif', '#fde047', 'center');
    panel(mx + 24, 270, MW - 48, 30, '#3a3a3a');
    txt('시즌 기록', mx + MW / 2, 293, 'bold 22px sans-serif', '#ffffff', 'center');
    txt(d.batter.season ?? '-', mx + MW / 2, 340, 'bold 32px sans-serif', '#fde047', 'center');
  } else {
    txt(d.isFinal ? 'GAME SET' : `${d.inning}회${d.half === 'top' ? '초' : '말'}`, mx + MW / 2, 220, 'bold 72px sans-serif', '#ffffff', 'center');
  }

  // 아래: 볼카운트 · 이닝별 점수 · 구속
  const ly = 380;
  const lh = Y1 - ly;
  panel(X0 + 8, ly, X1 - X0 - 16, lh, '#0a0f0a');
  const dot = (label: string, n: number, max: number, color: string, x: number) => {
    txt(label, x, ly + 40, 'bold 30px sans-serif', '#ffffff');
    for (let i = 0; i < max; i++) {
      ctx.beginPath();
      ctx.arc(x + 42 + i * 30, ly + 30, 11, 0, Math.PI * 2);
      ctx.fillStyle = i < n ? color : '#24301f';
      ctx.fill();
    }
  };
  dot('B', d.balls, 3, '#22c55e', X0 + 20);
  // S·O 는 아래 줄
  const dot2 = (label: string, n: number, max: number, color: string, y: number) => {
    txt(label, X0 + 20, y, 'bold 30px sans-serif', '#ffffff');
    for (let i = 0; i < max; i++) {
      ctx.beginPath();
      ctx.arc(X0 + 62 + i * 30, y - 10, 11, 0, Math.PI * 2);
      ctx.fillStyle = i < n ? color : '#24301f';
      ctx.fill();
    }
  };
  dot2('S', d.strikes, 2, '#facc15', ly + 86);
  dot2('O', d.outs, 2, '#ef4444', ly + 132);
  // 이닝별 점수
  const cols = Math.max(12, d.linescore.away.length, d.linescore.home.length);
  const sx = X0 + 270;
  const ex = X1 - 230;
  const cw = (ex - sx) / (cols + 3);
  for (let i = 0; i < cols; i++) txt(String(i + 1), sx + cw * (i + 0.5), ly + 32, 'bold 24px sans-serif', '#94a3b8', 'center');
  ['R', 'H', 'E'].forEach((k, j) => txt(k, sx + cw * (cols + j + 0.5), ly + 32, 'bold 24px sans-serif', '#fde047', 'center'));
  const rows: [string, string, (number | null)[], number, number, number][] = [
    [d.awayName, d.awayColor, d.linescore.away, d.awayRuns, d.awayHits, d.awayErrors],
    [d.homeName, d.homeColor, d.linescore.home, d.homeRuns, d.homeHits, d.homeErrors],
  ];
  rows.forEach(([name, color, inn, r, h, e], ri) => {
    const y = ly + 80 + ri * 46;
    ctx.fillStyle = color;
    ctx.fillRect(sx - 104, y - 30, 8, 38);
    txt(name, sx - 88, y, 'bold 30px sans-serif', '#ffffff');
    for (let i = 0; i < cols; i++) {
      const v = inn[i];
      txt(v === undefined ? '' : v === null ? 'X' : String(v), sx + cw * (i + 0.5), y, 'bold 30px monospace', '#7dff7d', 'center');
    }
    [r, h, e].forEach((v, j) => txt(String(v), sx + cw * (cols + j + 0.5), y, 'bold 30px monospace', j === 0 ? '#fde047' : '#ffffff', 'center'));
  });
  // 구속 · 주자
  const kx = X1 - 214;
  panel(kx, ly + 8, 198, lh - 16, '#123a1b');
  txt('BALL SPEED', kx + 99, ly + 36, 'bold 20px sans-serif', '#ffffff', 'center');
  txt(d.lastPitchKmh ? String(Math.round(d.lastPitchKmh)) : '-', kx + 80, ly + 96, 'bold 56px monospace', '#fde047', 'center');
  txt('km/h', kx + 166, ly + 96, 'bold 20px sans-serif', '#ffffff', 'center');
  const base = (on: boolean, x: number, y: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = on ? '#fde047' : '#2a3a2a';
    ctx.fillRect(-9, -9, 18, 18);
    ctx.restore();
  };
  base(d.bases[1], kx + 99, ly + 114);
  base(d.bases[2], kx + 79, ly + 134);
  base(d.bases[0], kx + 119, ly + 134);
  // 이닝 표시
  txt(d.isFinal ? 'FINAL' : `${d.inning}회${d.half === 'top' ? '초' : '말'}`, sx - 52, ly + 32, 'bold 24px sans-serif', '#fde047', 'center');
}