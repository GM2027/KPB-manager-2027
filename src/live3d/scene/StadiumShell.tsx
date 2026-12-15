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
import { boundaryRadius, type FieldDimensions } from '../fieldGeometry';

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
}

/** 구장 모델 (홈플레이트 위치·방향은 위에서 내려다본 렌더로 측정) */
const SHELLS: Record<string, ShellConfig> = {
  lg: { file: 'lg', plate: [0.018, 0.284], rotDeg: 0 },
  doosan: { file: 'doosan', plate: [0.0, 0.275], rotDeg: 2 },
  kiwoom: { file: 'kiwoom', plate: [0.19, 0.634], rotDeg: 1.3, rayY: 0.1 },
  hanwha: { file: 'hanwha', plate: [-0.001, 0.581], rotDeg: 0, groundFit: true },
  nc: { file: 'nc', plate: [-0.033, 0.36], rotDeg: 0 },
  lotte: { file: 'lotte', plate: [0.0, 0.364], rotDeg: 0 },
  ssg: { file: 'ssg', plate: [-0.065, 0.183], rotDeg: 15 },
  kia: { file: 'kia', plate: [-0.076, 0.32], rotDeg: 8.5 },
  kt: { file: 'kt', plate: [-0.07, 0.222], rotDeg: 16.5 },
  samsung: { file: 'samsung', plate: [-0.011, 0.397], rotDeg: 0 },
};

/** 구장 이름(+홈 구단) → 모델 키. 제2구장·중립·신생 구단 구장은 null (절차 관중석) */
export function stadiumShellKey(stadiumName: string, homeTeamId: string): string | null {
  const n = stadiumName.replace(/\s/g, '');
  if (n.includes('잠실')) return homeTeamId === '두산' ? 'doosan' : homeTeamId === 'LG' ? 'lg' : 'lg';
  if (n.includes('고척')) return 'kiwoom';
  if (n.includes('한화생명') || n.includes('대전')) return 'hanwha';
  if (n.includes('창원NC') || n.includes('창원엔씨')) return 'nc';
  if (n.includes('사직')) return 'lotte';
  if (n.includes('랜더스필드') || n.includes('문학')) return 'ssg';
  if (n.includes('챔피언스필드') && n.includes('광주')) return 'kia';
  if (n.includes('위즈파크') || n.includes('수원')) return 'kt';
  if (n.includes('라이온즈파크') || n.includes('대구')) return 'samsung';
  return null;
}

const cache = new Map<string, Promise<THREE.Group>>();
function loadShell(key: string): Promise<THREE.Group> {
  const hit = cache.get(key);
  if (hit) return hit;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const p = new Promise<THREE.Group>((res, rej) =>
    loader.load(resolvePublicAssetUrl(`${LIVE3D_ASSET_BASE}/stadiums/${SHELLS[key].file}.glb`), (g) => res(g.scene), undefined, rej)
  );
  p.catch(() => cache.delete(key));
  cache.set(key, p);
  return p;
}

export interface ShellResult {
  object: THREE.Object3D;
  /** 관중 자리: x, y, z 반복 */
  seats: Float32Array;
  dispose: () => void;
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
      // 높이는 0.72배 — 모형 비율의 높은 1층 벽·기둥을 실제 구장 비율에 가깝게
      const gy = groundY(a[i], a[i + 2]);
      const h = (a[i + 1] - gy) * scale * 0.72;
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
        if (cy < 0.6 || cy > 38) continue;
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
    dispose: () => disposables.forEach((d) => d.dispose()),
    debug: { scale, y0, bm: [-180, -135, -90, -45, -20, 0, 20, 45, 90, 135].map((p) => +bmAt(p).toFixed(3)) },
  };
}

/** 구장 모델을 불러와 담장 규격에 맞춘 결과 (점검·미리보기용) */
export async function loadStadiumShell(key: string, dims: FieldDimensions): Promise<ShellResult> {
  return buildShell(await loadShell(key), SHELLS[key], dims);
}

/** 구장 모델을 불러와 현재 담장 규격에 맞춘다 (실패 시 null → 절차 관중석 유지) */
export function useStadiumShell(key: string | null, dims: FieldDimensions): ShellResult | null {
  const [src, setSrc] = useState<THREE.Group | null>(null);
  useEffect(() => {
    setSrc(null);
    if (!key || !SHELLS[key]) return;
    let alive = true;
    loadShell(key)
      .then((g) => alive && setSrc(g))
      .catch((e) => console.warn('[live3d] 구장 모델 불러오기 실패 — 절차 관중석 사용', e));
    return () => {
      alive = false;
    };
  }, [key]);
  const result = useMemo(() => (src && key ? buildShell(src, SHELLS[key], dims) : null), [src, key, dims]);
  useEffect(() => () => result?.dispose(), [result]);
  return result;
}

export const StadiumShell: React.FC<{ shell: ShellResult }> = ({ shell }) => <primitive object={shell.object} />;
