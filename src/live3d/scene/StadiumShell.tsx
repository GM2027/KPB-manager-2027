/**
 * 3D 중계 — 사용자 제공 구장 3D 모델(관중석·외관) 배치
 *
 * 제공 모델은 축소 모형 비율이라 그라운드 크기가 실제와 다르다. 경기 표시 기준(베이스 27.43m·담장 거리)은
 * 절차 그라운드(Stadium.tsx)가 그대로 맡고, 모델은 '담장 바깥'만 쓴다:
 *  1) 모델의 홈플레이트를 원점·중견수 방향을 -Z 로 맞추고
 *  2) 방위각마다 모델 담장 반경(Bm)을 정점에서 자동 측정해, 우리 담장 반경(Bt)에서 관중석이 시작하도록 방사형으로 늘린다.
 *  3) 모델 그라운드(담장 안)는 절차 그라운드 아래로 내려 숨긴다.
 * 관중 배치용 좌석 위치(윗면 삼각형)도 함께 계산한다.
 */
import React, { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { resolvePublicAssetUrl } from '../../utils/assetUrl';
import { LIVE3D_ASSET_BASE } from '../assetRegistry';
import { boundaryRadius, isJamsilAltParkSeason, type FieldDimensions } from '../fieldGeometry';

interface ShellConfig {
  file: string;
  /** 모델 좌표의 홈플레이트 (x, z) */
  plate: [number, number];
  /** 중견수 방향이 -Z 에서 +X 쪽으로 돌아간 각도(도) */
  rotDeg: number;
  /** 그라운드 높이 측정 광선 시작 높이 (돔 지붕 아래에서 쏘기 · 기본 5) */
  rayY?: number;
  /** 그라운드 면이 기울어진 모델: 내야~외야 여러 점으로 평면을 맞춰 높이 기준으로 사용 */
  groundFit?: boolean;
  /**
   * 실제 크기 모델 (1 단위 = 1m, 홈 = 원점, 중견수 = -Z): 늘이지 않고 그대로 배치.
   * lodFiles = [높음·최상, 보통, 낮음] 화질별 파일
   */
  native?: { lodFiles: [string, string, string] };
  /** 홈팀 테마 (잠실 LG·두산 공용 모델: Theme_* 재질의 광고·로고·색을 홈팀 것으로 교체) */
  theme?: 'lg' | 'doosan';
  /** 초대형 가로형 전광판(빅보드) — 넓은 비율 전광판 화면(선수 정보·투구 정보·연출 포함)을 그림 */
  bigboard?: boolean;
}

const JAMSIL_FILES: [string, string, string] = ['jamsil_stadium', 'jamsil_stadium_lod1', 'jamsil_stadium_lod2'];
const JAMSIL_ALT_FILES: [string, string, string] = ['jamsil_alt_2027', 'jamsil_alt_2027_lod1', 'jamsil_alt_2027_lod2'];

/** 구장 모델 (홈플레이트 위치·방향은 위에서 내려다본 렌더로 측정) */
const SHELLS: Record<string, ShellConfig> = {
  lg: { file: 'lg', plate: [0.018, 0.284], rotDeg: 0 },
  doosan: { file: 'doosan', plate: [0.0, 0.275], rotDeg: 2 },
  kiwoom: { file: 'kiwoom', plate: [0.19, 0.634], rotDeg: 1.3, rayY: 0.1 },
  // 대전 한화생명 볼파크: Blender 절차 모델 (blender/hanwha_ballpark/generate_hanwha_ballpark.py)
  hanwha: {
    file: 'hanwha',
    plate: [-0.001, 0.581],
    rotDeg: 0,
    groundFit: true,
    native: { lodFiles: ['hanwha_ballpark', 'hanwha_ballpark_lod1', 'hanwha_ballpark_lod2'] },
  },
  nc: { file: 'nc', plate: [-0.033, 0.36], rotDeg: 0 },
  lotte: { file: 'lotte', plate: [0.0, 0.364], rotDeg: 0 },
  ssg: { file: 'ssg', plate: [-0.065, 0.183], rotDeg: 15 },
  // 광주-기아 챔피언스 필드: Blender 절차 모델 (blender/kia_champions_field/generate_kia_champions_field.py)
  kia: {
    file: 'kia',
    plate: [-0.076, 0.32],
    rotDeg: 8.5,
    native: { lodFiles: ['kia_champions_field', 'kia_champions_field_lod1', 'kia_champions_field_lod2'] },
  },
  // 수원 KT 위즈 파크: Blender 절차 모델 (blender/kt_wiz_park/generate_kt_wiz_park.py)
  kt: {
    file: 'kt',
    plate: [-0.07, 0.222],
    rotDeg: 16.5,
    native: { lodFiles: ['kt_wiz_park', 'kt_wiz_park_lod1', 'kt_wiz_park_lod2'] },
  },
  // 대구 삼성 라이온즈 파크: Blender 절차 모델 (blender/samsung_lions_park/generate_samsung_lions_park.py)
  samsung: {
    file: 'samsung',
    plate: [-0.011, 0.397],
    rotDeg: 0,
    native: { lodFiles: ['samsung_lions_park', 'samsung_lions_park_lod1', 'samsung_lions_park_lod2'] },
  },
  // 서울 잠실야구장: Blender 절차 모델 (blender/jamsil_stadium/generate_jamsil_stadium.py) — LG·두산 공용, 홈팀 테마 교체
  jamsil_lg: { file: 'jamsil_stadium', plate: [0, 0], rotDeg: 0, native: { lodFiles: JAMSIL_FILES }, theme: 'lg' },
  jamsil_doosan: { file: 'jamsil_stadium', plate: [0, 0], rotDeg: 0, native: { lodFiles: JAMSIL_FILES }, theme: 'doosan' },
  // 2027~2031 대체 구장 (잠실 올림픽주경기장 리모델링) — 별도 모델 파일
  jamsil_alt_lg: { file: 'jamsil_alt_2027', plate: [0, 0], rotDeg: 0, native: { lodFiles: JAMSIL_ALT_FILES }, theme: 'lg' },
  jamsil_alt_doosan: { file: 'jamsil_alt_2027', plate: [0, 0], rotDeg: 0, native: { lodFiles: JAMSIL_ALT_FILES }, theme: 'doosan' },
  // 인천 SSG 랜더스필드: Blender 절차 모델 (blender/ssg_landers_field/generate_ssg_landers_field.py) — 기존 'ssg' 모델 파일은 그대로 둠
  //  청라 돔구장은 개장 시즌 확정 후 별도 키(ssg_cheongna_dome)·모델 파일로 추가 (현재 미제작)
  ssg_landers: {
    file: 'ssg_landers_field',
    plate: [0, 0],
    rotDeg: 0,
    native: { lodFiles: ['ssg_landers_field', 'ssg_landers_field_lod1', 'ssg_landers_field_lod2'] },
    bigboard: true,
  },
};

/**
 * 구장 이름(+홈 구단·시즌) → 모델 키. 제2구장·중립·신생 구단 구장은 null (절차 관중석)
 * 잠실: 홈팀(LG/두산)별 테마 · 2027~2031 시즌은 대체 구장 모델. (기존 'lg'·'doosan' 모델 파일은 그대로 둠)
 */
export function stadiumShellKey(stadiumName: string, homeTeamId: string, season?: number): string | null {
  const n = stadiumName.replace(/\s/g, '');
  if (n.includes('잠실')) return `${isJamsilAltParkSeason(season) ? 'jamsil_alt' : 'jamsil'}_${homeTeamId === '두산' ? 'doosan' : 'lg'}`;
  if (n.includes('고척')) return 'kiwoom';
  if (n.includes('한화생명') || n.includes('대전')) return 'hanwha';
  if (n.includes('창원NC') || n.includes('창원엔씨')) return 'nc';
  if (n.includes('사직')) return 'lotte';
  if (n.includes('랜더스필드') || n.includes('문학')) return 'ssg_landers';
  if (n.includes('챔피언스필드') && n.includes('광주')) return 'kia';
  if (n.includes('위즈파크') || n.includes('수원')) return 'kt';
  if (n.includes('라이온즈파크') || n.includes('대구')) return 'samsung';
  return null;
}

/** 실제 크기 구장 모델 여부 (그래픽 '낮음'에서도 가벼운 LOD 로 표시) */
/** 자체 제작 구장 모델 버전 (GLB 교체 시 올림) */
const NATIVE_SHELL_VERSION = 2;

/** 초대형 가로형 전광판(빅보드) 구장 여부 */
export function isBigboardShell(key: string | null): boolean {
  return Boolean(key && SHELLS[key]?.bigboard);
}

export function isNativeShell(key: string | null): boolean {
  return Boolean(key && SHELLS[key]?.native);
}

interface StadiumThemeJson {
  theme_id: string;
  baked_into_glb?: boolean;
  colors?: Record<string, string>;
  textures?: Record<string, string>;
}

/**
 * 잠실 홈팀 테마: stadiums/jamsil_theme/<theme>_stadium_theme.json 의 재질 이름(Theme_*)별 이미지·색으로 교체.
 * GLB 에 이미 구워진 테마(baked_into_glb)는 그대로 둔다.
 */
async function applyStadiumTheme(root: THREE.Object3D, theme: string): Promise<void> {
  const base = `${LIVE3D_ASSET_BASE}/stadiums/jamsil_theme/`;
  const res = await fetch(resolvePublicAssetUrl(`${base}${theme}_stadium_theme.json?v=${NATIVE_SHELL_VERSION}`));
  if (!res.ok) throw new Error(`theme ${theme}: ${res.status}`);
  const th = (await res.json()) as StadiumThemeJson;
  const mats = new Map<string, THREE.MeshStandardMaterial[]>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (!m?.name?.startsWith('Theme_')) continue;
      const list = mats.get(m.name) ?? [];
      if (!list.includes(m as THREE.MeshStandardMaterial)) list.push(m as THREE.MeshStandardMaterial);
      mats.set(m.name, list);
    }
  });
  const loader = new THREE.TextureLoader();
  // GLB 에 이미 구워진 테마(baked_into_glb)는 이미지 교체 생략 (색은 sRGB 기준으로 항상 맞춤)
  await Promise.all(
    Object.entries(th.baked_into_glb ? {} : th.textures ?? {}).map(async ([name, rel]) => {
      const list = mats.get(name);
      if (!list) return;
      const tex = await loader.loadAsync(resolvePublicAssetUrl(`${base}${rel}?v=${NATIVE_SHELL_VERSION}`));
      // GLB 텍스처 규칙과 같게 (UV 위쪽 = v0 · sRGB · UV 반복)
      tex.flipY = false;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 4;
      for (const m of list) {
        if (m.map) m.map = tex;
        if (m.emissiveMap) m.emissiveMap = tex;
        m.needsUpdate = true;
      }
    })
  );
  for (const [name, hex] of Object.entries(th.colors ?? {})) {
    for (const m of mats.get(name) ?? []) {
      m.color?.set(hex);
      if (m.emissive && m.emissive.getHex() !== 0) m.emissive.set(hex);
    }
  }
}

const cache = new Map<string, Promise<THREE.Group>>();
function loadShell(key: string, lod = 0): Promise<THREE.Group> {
  const cfg = SHELLS[key];
  const file = cfg.native ? cfg.native.lodFiles[Math.max(0, Math.min(2, lod))] : cfg.file;
  const ck = `${key}@${file}`;
  const hit = cache.get(ck);
  if (hit) return hit;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const p = new Promise<THREE.Group>((res, rej) =>
    // 자체 제작 구장은 모델이 갱신될 때 브라우저 캐시를 무효화하도록 버전 쿼리 부착
    loader.load(resolvePublicAssetUrl(`${LIVE3D_ASSET_BASE}/stadiums/${file}.glb${cfg.native ? `?v=${NATIVE_SHELL_VERSION}` : ''}`), (g) => res(g.scene), undefined, rej)
  ).then(async (scene) => {
    // 홈팀 테마: 모델마다 별도 인스턴스(캐시 키 = 구장 키)라 한 번만 적용. 실패해도 기본(LG) 테마로 표시
    if (cfg.theme) await applyStadiumTheme(scene, cfg.theme).catch((e) => console.warn('[live3d] 구장 테마 적용 실패 — 기본 테마 사용', e));
    return scene;
  });
  p.catch(() => cache.delete(ck));
  cache.set(ck, p);
  return p;
}

export interface ShellResult {
  object: THREE.Object3D;
  /** 관중 자리: x, y, z 반복 */
  seats: Float32Array;
  dispose: () => void;
  /** 실제 크기 모델 (절차 담장·전광판·더그아웃 대신 모델 것을 사용) */
  native?: boolean;
  /** 전광판 화면 메시 (경기 전광판 텍스처를 입힘) */
  led?: THREE.Mesh | null;
  /** 관중 빌보드 구역 (관중 수에 따라 표시) */
  crowdSections?: THREE.Object3D[];
  /** 좌석 위치가 바닥(단 윗면)이면 앉은 엉덩이 높이만큼 올림 (의자 인스턴스 위치 = 좌석 면이면 0) */
  seatLift?: number;
  /** 외벽 조명 재질 (Facade_Light* — 점수 상황에 따라 색 변경) */
  facadeLights?: THREE.MeshStandardMaterial[];
  /** 점검용: 배율·방위각별 모델 담장 반경 */
  debug?: { scale: number; y0: number; bm: number[] };
}

const BIN_DEG = 2;
const GAP_M = 0.8; // 절차 담장과 모델 벽 사이 간격 (겹침 방지)

function buildShell(src: THREE.Group, cfg: ShellConfig, dims: FieldDimensions): ShellResult {
  src.updateMatrixWorld(true);
  const geos: { geo: THREE.BufferGeometry; mat: THREE.Material }[] = [];
  src.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    // 양자화된 정점 → float 월드 좌표
    const g = new THREE.BufferGeometry();
    const pos = m.geometry.getAttribute('position');
    const p = new Float32Array(pos.count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      p[i * 3] = v.x;
      p[i * 3 + 1] = v.y;
      p[i * 3 + 2] = v.z;
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const uv = m.geometry.getAttribute('uv');
    if (uv) {
      const u = new Float32Array(uv.count * 2);
      for (let i = 0; i < uv.count; i++) {
        u[i * 2] = uv.getX(i);
        u[i * 2 + 1] = uv.getY(i);
      }
      g.setAttribute('uv', new THREE.BufferAttribute(u, 2));
    }
    if (m.geometry.index) g.setIndex(Array.from(m.geometry.index.array as ArrayLike<number>));
    geos.push({ geo: g, mat: m.material as THREE.Material });
  });

  // 1) 모델 좌표 → 홈 기준 극좌표 (phi: 0 = 중견수, + = 1루 쪽)
  const rot = (cfg.rotDeg * Math.PI) / 180;
  const [px, pz] = cfg.plate;
  const toLocal = (x: number, z: number): [number, number] => {
    const dx = x - px;
    const dz = z - pz;
    // 모델 중견수 방향을 -Z 로 되돌림
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    return [dx * c - dz * s, dx * s + dz * c];
  };
  // 그라운드 높이 = 홈 주변 정점 높이 중앙값
  const near: number[] = [];
  for (const { geo } of geos) {
    const a = geo.getAttribute('position').array as Float32Array;
    for (let i = 0; i < a.length; i += 3) {
      const [x, z] = toLocal(a[i], a[i + 2]);
      if (x * x + z * z < 0.06 * 0.06) near.push(a[i + 1]);
    }
  }
  near.sort((a, b) => a - b);
  // 그라운드 높이: 홈 위에서 아래로 쏜 광선이 처음 닿는 면 (모델 바닥면·지붕 영향 없음) — 실패 시 중앙값
  let y0 = near.length ? near[Math.floor(near.length / 2)] : 0;
  {
    const rayY = cfg.rayY ?? 5;
    const rc = new THREE.Raycaster(new THREE.Vector3(px, rayY, pz), new THREE.Vector3(0, -1, 0));
    const hits: number[] = [];
    for (const { geo } of geos) {
      const tmp = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      // 홈~2루 사이 내야 여러 점 (홈 주변 흙이 낮게 파인 모델 대비)
      for (const d of [0.04, 0.08, 0.12, 0.16, 0.2, 0.24]) {
        for (const side of [-0.03, 0.03]) {
          const lx = side;
          const lz = -d;
          // 모델 회전 반영 (toLocal 의 역변환)
          const c = Math.cos(rot);
          const s = Math.sin(rot);
          rc.ray.origin.set(px + lx * c + lz * s, rayY, pz - lx * s + lz * c);
          const h = rc.intersectObject(tmp, false)[0];
          if (h) hits.push(h.point.y);
        }
      }
      (tmp.material as THREE.Material).dispose();
    }
    if (hits.length) {
      hits.sort((a, b) => a - b);
      y0 = hits[Math.floor(hits.length / 2)];
    }
  }
  // 기울어진 그라운드: y = y0 + gx·x + gz·z 평면 (기본은 수평)
  let gx = 0;
  let gz = 0;
  let gc = y0;
  if (cfg.groundFit) {
    const rayY = cfg.rayY ?? 5;
    const pts: [number, number, number][] = [];
    const rc = new THREE.Raycaster();
    const tmps = geos.map(({ geo }) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    for (let r = 0.05; r <= 0.9; r += 0.05) {
      for (let ph = -40; ph <= 40; ph += 10) {
        const lx = Math.sin((ph * Math.PI) / 180) * r;
        const lz = -Math.cos((ph * Math.PI) / 180) * r;
        const wx = px + lx * c + lz * s;
        const wz = pz - lx * s + lz * c;
        rc.set(new THREE.Vector3(wx, rayY, wz), new THREE.Vector3(0, -1, 0));
        const h = rc.intersectObjects(tmps, false)[0];
        if (h) pts.push([wx, h.point.y, wz]);
      }
    }
    tmps.forEach((m) => (m.material as THREE.Material).dispose());
    // 최소제곱 평면 → 잔차 큰 점(담장·구조물) 제외 후 다시 맞춤
    let use = pts;
    for (let iter = 0; iter < 3 && use.length >= 6; iter++) {
      let sx = 0, sz = 0, sy = 0, sxx = 0, szz = 0, sxz = 0, sxy = 0, szy = 0;
      const n = use.length;
      for (const [x, y, z] of use) {
        sx += x; sz += z; sy += y; sxx += x * x; szz += z * z; sxz += x * z; sxy += x * y; szy += z * y;
      }
      const mx = sx / n, mz = sz / n, my = sy / n;
      const cxx = sxx / n - mx * mx, czz = szz / n - mz * mz, cxz = sxz / n - mx * mz;
      const cxy = sxy / n - mx * my, czy = szy / n - mz * my;
      const det = cxx * czz - cxz * cxz;
      if (Math.abs(det) < 1e-12) break;
      gx = (cxy * czz - czy * cxz) / det;
      gz = (czy * cxx - cxy * cxz) / det;
      gc = my - gx * mx - gz * mz;
      use = pts.filter(([x, y, z]) => Math.abs(y - (gc + gx * x + gz * z)) < 0.006);
    }
    y0 = gc + gx * px + gz * pz;
  }
  const groundY = (x: number, z: number) => (cfg.groundFit ? gc + gx * x + gz * z : y0);

  // 2) 방위각별 모델 담장 반경 Bm — 그라운드보다 확실히 높은 첫 정점까지 거리
  const bins = Math.round(360 / BIN_DEG);
  const bm = new Float32Array(bins).fill(Infinity);
  const H_THR = 0.012;
  const H_MAX = 0.09; // 지붕·구조물 위쪽은 담장 판정에서 제외
  for (const { geo } of geos) {
    const a = geo.getAttribute('position').array as Float32Array;
    for (let i = 0; i < a.length; i += 3) {
      const hh = a[i + 1] - groundY(a[i], a[i + 2]);
      if (hh < H_THR || hh > H_MAX) continue;
      const [x, z] = toLocal(a[i], a[i + 2]);
      const r = Math.hypot(x, z);
      if (r < 0.06) continue;
      const phi = (Math.atan2(x, -z) * 180) / Math.PI;
      const b = ((Math.floor((phi + 180) / BIN_DEG) % bins) + bins) % bins;
      if (r < bm[b]) bm[b] = r;
    }
  }
  // 빈 칸 보간 + 이웃 중앙값으로 잡음 제거
  const filled = Array.from(bm);
  for (let i = 0; i < bins; i++) {
    if (Number.isFinite(filled[i])) continue;
    for (let k = 1; k < bins; k++) {
      const a = filled[(i - k + bins) % bins];
      const b = filled[(i + k) % bins];
      if (Number.isFinite(a) || Number.isFinite(b)) {
        filled[i] = Number.isFinite(a) ? a : b;
        break;
      }
    }
  }
  const smooth = new Float32Array(bins);
  for (let i = 0; i < bins; i++) {
    const w: number[] = [];
    for (let k = -3; k <= 3; k++) w.push(filled[(i + k + bins) % bins]);
    w.sort((a, b) => a - b);
    smooth[i] = w[3];
  }
  const bmAt = (phi: number): number => {
    const f = (phi + 180) / BIN_DEG - 0.5;
    const i0 = Math.floor(f);
    const t = f - i0;
    const a = smooth[((i0 % bins) + bins) % bins];
    const b = smooth[(((i0 + 1) % bins) + bins) % bins];
    return a + (b - a) * t;
  };
  // 배율 (m / 모델 단위) — 중견수 방향 담장 기준
  const scale = boundaryRadius(dims, 0) / Math.max(0.05, bmAt(0));

  // 3) 방사형 변형
  const seats: number[] = [];
  const out = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  let minY = Infinity;
  for (const { geo, mat } of geos) {
    const a = geo.getAttribute('position').array as Float32Array;
    const inside = new Uint8Array(a.length / 3);
    for (let i = 0, vi = 0; i < a.length; i += 3, vi++) {
      const [x, z] = toLocal(a[i], a[i + 2]);
      const r = Math.hypot(x, z);
      const phi = (Math.atan2(x, -z) * 180) / Math.PI;
      const B = bmAt(phi);
      const bt = boundaryRadius(dims, phi);
      // 높이는 수평과 같은 배율 (모델 비율 그대로 — 찌그러짐 방지)
      const gy = groundY(a[i], a[i + 2]);
      const h = (a[i + 1] - gy) * scale;
      let r2: number;
      let y2: number;
      // 그라운드 높이의 정점만 '담장 안'으로 (높은 구조물은 항상 관중석 쪽)
      if (r < B - 0.004 && a[i + 1] - gy > H_MAX) {
        // 그라운드 위 지붕(돔) — 삼각형째 버림
        inside[vi] = 2;
        r2 = r;
        y2 = h;
      } else if (r < B - 0.004 && a[i + 1] - gy < H_THR * 0.5) {
        r2 = (r * bt) / B;
        y2 = -0.6; // 모델 그라운드는 절차 그라운드 아래로
        inside[vi] = 1;
      } else {
        r2 = bt + GAP_M + Math.max(0, r - B) * scale;
        y2 = h;
      }
      const rad = (phi * Math.PI) / 180;
      a[i] = Math.sin(rad) * r2;
      a[i + 1] = y2;
      a[i + 2] = -Math.cos(rad) * r2;
      if (y2 < minY) minY = y2;
    }
    geo.getAttribute('position').needsUpdate = true;
    // 담장 안·밖을 잇는 삼각형(크게 늘어나는 조각)은 버린다
    if (geo.index) {
      const src = geo.index.array as ArrayLike<number>;
      const keep: number[] = [];
      for (let t = 0; t < src.length; t += 3) {
        const a0 = inside[src[t]];
        const a1 = inside[src[t + 1]];
        const a2 = inside[src[t + 2]];
        if (a0 === 2 || a1 === 2 || a2 === 2) continue;
        if (a0 === a1 && a1 === a2) keep.push(src[t], src[t + 1], src[t + 2]);
      }
      geo.setIndex(keep);
    }
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    // 관중 자리: 위를 향한 좌석 면 (담장 뒤 3~75m, 높이 0.6~38m)
    const idx = geo.index;
    if (idx) {
      const ia = idx.array as ArrayLike<number>;
      const A = new THREE.Vector3();
      const Bv = new THREE.Vector3();
      const C = new THREE.Vector3();
      const n = new THREE.Vector3();
      for (let t = 0; t < ia.length; t += 3) {
        const i0 = ia[t];
        const i1 = ia[t + 1];
        const i2 = ia[t + 2];
        if (inside[i0] || inside[i1] || inside[i2]) continue;
        A.fromArray(a, i0 * 3);
        Bv.fromArray(a, i1 * 3);
        C.fromArray(a, i2 * 3);
        n.subVectors(Bv, A).cross(C.clone().sub(A));
        const area = n.length() / 2;
        if (area < 0.05) continue;
        n.normalize();
        if (n.y < 0.72) continue;
        const cy = (A.y + Bv.y + C.y) / 3;
        if (cy < 0.6 || cy > 55) continue;
        const cx = (A.x + Bv.x + C.x) / 3;
        const cz = (A.z + Bv.z + C.z) / 3;
        const phi = (Math.atan2(cx, -cz) * 180) / Math.PI;
        const d = Math.hypot(cx, cz) - boundaryRadius(dims, phi);
        if (d < 3 || d > 75) continue;
        // 면적 비례 (0.7㎡ 당 1자리)
        const k = Math.min(40, Math.round(area / 0.7));
        for (let j = 0; j < k; j++) {
          let u = Math.random();
          let w = Math.random();
          if (u + w > 1) {
            u = 1 - u;
            w = 1 - w;
          }
          seats.push(A.x + (Bv.x - A.x) * u + (C.x - A.x) * w, A.y + (Bv.y - A.y) * u + (C.y - A.y) * w, A.z + (Bv.z - A.z) * u + (C.z - A.z) * w);
        }
      }
    }
    const m2 = (mat as THREE.MeshStandardMaterial).clone();
    m2.side = THREE.DoubleSide;
    if (m2.map) {
      m2.map.colorSpace = THREE.SRGBColorSpace;
      m2.map.anisotropy = 8;
    }
    m2.roughness = 0.85;
    m2.metalness = 0;
    const mesh = new THREE.Mesh(geo, m2);
    mesh.receiveShadow = true;
    out.add(mesh);
    disposables.push(geo, m2);
  }
  // 구장 바깥 지면
  const ground = new THREE.CircleGeometry(900, 48);
  ground.rotateX(-Math.PI / 2);
  ground.translate(0, Math.min(-0.7, minY - 0.4), -40);
  const gmat = new THREE.MeshStandardMaterial({ color: '#4b5444', roughness: 1 });
  out.add(new THREE.Mesh(ground, gmat));
  disposables.push(ground, gmat);
  return {
    object: out,
    seats: new Float32Array(seats),
    seatLift: 0.42,
    dispose: () => disposables.forEach((d) => d.dispose()),
    debug: { scale, y0, bm: [-180, -135, -90, -45, -20, 0, 20, 45, 90, 135].map((p) => +bmAt(p).toFixed(3)) },
  };
}

/**
 * 관중석 의자 경량화: 중계 카메라에서 보이는 면(좌석 윗면·앞턱, 등받이 앞면·윗면)만 남긴 8 삼각형 의자.
 * Blender 의자(좌석 0.44×0.38 · 등받이 뒤쪽 +Z · 높이 0.91m)와 크기가 맞을 때만 교체 (원본 36 삼각형).
 */
const CHAIR_MIN = new THREE.Vector3(-0.22, 0, -0.19);
const CHAIR_SIZE = new THREE.Vector3(0.44, 0.91, 0.415);
const liteChairs = new Map<string, THREE.BufferGeometry>();
/** box = 원본 의자 지오메트리의 로컬 범위 (압축 GLB 는 좌표가 정규화되어 있어 실제 치수 → 로컬 좌표로 변환) */
function liteChairGeometry(box: THREE.Box3): THREE.BufferGeometry {
  const key = [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z].map((v) => v.toFixed(4)).join(',');
  const hit = liteChairs.get(key);
  if (hit) return hit;
  const size = box.getSize(new THREE.Vector3());
  const toLocal = (p: [number, number, number]): [number, number, number] => [
    box.min.x + ((p[0] - CHAIR_MIN.x) / CHAIR_SIZE.x) * size.x,
    box.min.y + ((p[1] - CHAIR_MIN.y) / CHAIR_SIZE.y) * size.y,
    box.min.z + ((p[2] - CHAIR_MIN.z) / CHAIR_SIZE.z) * size.z,
  ];
  const pos: number[] = [];
  const nor: number[] = [];
  const quad = (pts: [number, number, number][], n: [number, number, number]) => {
    const [a, b, c, d] = pts.map((p) => new THREE.Vector3(...toLocal(p)));
    const cr = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    const order = cr.dot(new THREE.Vector3(...n)) >= 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    for (const v of order) {
      pos.push(v.x, v.y, v.z);
      nor.push(...n);
    }
  };
  const x = 0.22;
  quad([[-x, 0.45, -0.19], [x, 0.45, -0.19], [x, 0.45, 0.19], [-x, 0.45, 0.19]], [0, 1, 0]); // 좌석 윗면
  quad([[-x, 0.39, -0.19], [x, 0.39, -0.19], [x, 0.45, -0.19], [-x, 0.45, -0.19]], [0, 0, -1]); // 좌석 앞턱
  quad([[-x, 0.45, 0.175], [x, 0.45, 0.175], [x, 0.91, 0.175], [-x, 0.91, 0.175]], [0, 0, -1]); // 등받이 앞면
  quad([[-x, 0.91, 0.175], [x, 0.91, 0.175], [x, 0.91, 0.225], [-x, 0.91, 0.225]], [0, 1, 0]); // 등받이 윗면
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pos.length / 3) * 2).fill(0.5), 2));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  liteChairs.set(key, g);
  return g;
}
/** Blender 관중석 의자인지: 축별 비율이 0.44 : 0.91 : 0.415 (균일 배율 압축이어도 비율은 유지) */
function isBlenderChair(g: THREE.BufferGeometry): boolean {
  if (!g.boundingBox) g.computeBoundingBox();
  const s = g.boundingBox!.getSize(new THREE.Vector3());
  if (s.y <= 0) return false;
  const near = (v: number, t: number) => Math.abs(v - t) < 0.02;
  return near(s.x / s.y, CHAIR_SIZE.x / CHAIR_SIZE.y) && near(s.z / s.y, CHAIR_SIZE.z / CHAIR_SIZE.y);
}

/**
 * 실제 크기 모델: 그대로 배치. 모델의 그라운드(Field_*)는 게임 그라운드(같은 잔디·흙 사진)와 겹치므로 숨기고,
 * 관중 빌보드(Crowd_*)는 게임의 3D 관중 모델을 쓰므로 숨긴다. 관중 자리 = 좌석 인스턴스 위치.
 */
function buildNativeShell(src: THREE.Group): ShellResult {
  src.updateMatrixWorld(true);
  const seats: number[] = [];
  let led: THREE.Mesh | null = null;
  const m4 = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const treads: THREE.Mesh[] = [];
  const crowdSections: THREE.Object3D[] = [];
  const facadeLights = new Set<THREE.MeshStandardMaterial>();
  src.traverse((o) => {
    const name = o.name || '';
    if (name.startsWith('Field_')) {
      o.visible = false;
      return;
    }
    if (name.startsWith('Crowd_')) {
      // 관중 빌보드: 알파 잘라내기(정렬 문제 없음), 표시는 관중 수에 따라 (setCrowdOccupancy)
      o.visible = false;
      crowdSections.push(o);
      o.traverse((c) => {
        const cm = c as THREE.Mesh;
        if (!cm.isMesh) return;
        const mat = cm.material as THREE.MeshStandardMaterial;
        mat.transparent = false;
        mat.alphaTest = 0.5;
        mat.depthWrite = true;
        mat.needsUpdate = true;
      });
      return;
    }
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.receiveShadow = true;
    if (/^LED_Main(?:[._]\d+)?$/.test(name) || (name.startsWith('LED_Main') && !/Frame|Trim/.test(name) && !led)) led = mesh;
    if (name.startsWith('Facade_Light')) {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat && 'emissive' in mat) facadeLights.add(mat);
    }
    if (name.startsWith('Tier_')) treads.push(mesh);
    const inst = o as THREE.InstancedMesh;
    if (inst.isInstancedMesh && isBlenderChair(inst.geometry)) inst.geometry = liteChairGeometry(inst.geometry.boundingBox!.clone());
    if (inst.isInstancedMesh) {
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, m4);
        p.setFromMatrixPosition(m4).applyMatrix4(inst.matrixWorld);
        seats.push(p.x, p.y, p.z);
      }
    }
  });
  // 좌석 인스턴스가 없는 LOD: 좌석 단 윗면에서 자리 추출
  const fromChairs = seats.length > 0;
  if (!seats.length) {
    const A = new THREE.Vector3();
    const B = new THREE.Vector3();
    const C = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (const mesh of treads) {
      const pos = mesh.geometry.getAttribute('position');
      const idx = mesh.geometry.index;
      if (!idx) continue;
      for (let t = 0; t < idx.count; t += 3) {
        A.fromBufferAttribute(pos, idx.getX(t)).applyMatrix4(mesh.matrixWorld);
        B.fromBufferAttribute(pos, idx.getX(t + 1)).applyMatrix4(mesh.matrixWorld);
        C.fromBufferAttribute(pos, idx.getX(t + 2)).applyMatrix4(mesh.matrixWorld);
        n.subVectors(B, A).cross(C.clone().sub(A));
        const area = n.length() / 2;
        if (area < 0.2 || n.normalize().y < 0.9) continue;
        const k = Math.min(30, Math.round(area / 0.5));
        for (let j = 0; j < k; j++) {
          let u = Math.random();
          let w = Math.random();
          if (u + w > 1) {
            u = 1 - u;
            w = 1 - w;
          }
          seats.push(A.x + (B.x - A.x) * u + (C.x - A.x) * w, A.y + (B.y - A.y) * u + (C.y - A.y) * w, A.z + (B.z - A.z) * u + (C.z - A.z) * w);
        }
      }
    }
  }
  // 모델은 캐시에 남겨 재사용 (정리하지 않음)
  return { object: src, seats: new Float32Array(seats), seatLift: fromChairs ? 0 : 0.42, dispose: () => {}, native: true, led, crowdSections, facadeLights: [...facadeLights] };
}

/** 외벽 조명 색: 홈팀 리드 = 파랑, 추격 = 빨강, 동점 = 흰빛 (Facade_Light 메시가 있는 구장만) */
export const FACADE_LIGHT_COLORS = { leading: '#1e6bff', trailing: '#ff2a2a', tied: '#d8e6ff' } as const;
export function setFacadeLights(shell: ShellResult | null, homeRuns: number, awayRuns: number) {
  const list = shell?.facadeLights;
  if (!list || !list.length) return;
  const hex = homeRuns > awayRuns ? FACADE_LIGHT_COLORS.leading : homeRuns < awayRuns ? FACADE_LIGHT_COLORS.trailing : FACADE_LIGHT_COLORS.tied;
  for (const m of list) {
    m.emissive.set(hex);
    m.color.set(hex);
  }
}

/** 관중 빌보드 구역 표시: 점유율만큼 구역을 고르게 켬 (구역 이름 기준 고정 순서 → 매 경기 같은 배치) */
export function setCrowdOccupancy(shell: ShellResult | null, occupancy: number) {
  const list = shell?.crowdSections;
  if (!list?.length) return;
  const hash = (s: string) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return ((h >>> 0) % 1000) / 1000;
  };
  // 2026.12: 관중 그림판은 새 인스턴스 관중(Crowd.tsx)으로 교체 → 항상 숨김 (모델 파일·구역 정보는 그대로 둠)
  void hash;
  void occupancy;
  for (const o of list) o.visible = false;
}

/** 구장 모델을 불러와 담장 규격에 맞춘 결과 (점검·미리보기용) */
export async function loadStadiumShell(key: string, dims: FieldDimensions, lod = 0): Promise<ShellResult> {
  const src = await loadShell(key, lod);
  return SHELLS[key].native ? buildNativeShell(src) : buildShell(src, SHELLS[key], dims);
}

/** 구장 모델을 불러와 현재 담장 규격에 맞춘다 (실패 시 null → 절차 관중석 유지). lod: 0 높음 · 1 보통 · 2 낮음 */
export function useStadiumShell(key: string | null, dims: FieldDimensions, lod = 0): ShellResult | null {
  const [src, setSrc] = useState<THREE.Group | null>(null);
  useEffect(() => {
    setSrc(null);
    if (!key || !SHELLS[key]) return;
    let alive = true;
    loadShell(key, lod)
      .then((g) => alive && setSrc(g))
      .catch((e) => console.warn('[live3d] 구장 모델 불러오기 실패 — 절차 관중석 사용', e));
    return () => {
      alive = false;
    };
  }, [key, lod]);
  const result = useMemo(
    () => (src && key ? (SHELLS[key].native ? buildNativeShell(src) : buildShell(src, SHELLS[key], dims)) : null),
    [src, key, dims]
  );
  useEffect(() => () => result?.dispose(), [result]);
  return result;
}

export const StadiumShell: React.FC<{ shell: ShellResult }> = ({ shell }) => <primitive object={shell.object} />;
