/**
 * 3D 중계 — 관중
 *
 * 좌석 하나에 한 명씩, 실제 사람 비율의 모델 여섯 체형(청년·체격 큰 남성·긴 머리/단발 여성·어린이·장년층)을 앉힌다.
 * - 가까운 구역 = 정밀 모델 · 중간 = 저폴리 모델 · 먼 구역 = 같은 모델을 찍은 사람 빌보드 (crowdField)
 * - 동작은 미리 구운 정점 애니메이션 텍스처를 GPU 가 읽음: 뼈대 계산 없음 · 사람마다 시작 시각·빠르기·동작이 다름 (crowdPoses · crowdShader)
 * - 응원석: 1루 쪽 = 홈 팬, 3루 쪽 = 원정 팬, 외야 = 섞임 · 플레이 결과마다 두 응원석이 다르게 반응 (crowdReact)
 * - 채우는 정도 = 경기 관중 수 계산식과 같은 점유율 (attendance)
 * 표시 전용 — 경기 결과와 무관.
 */
import React, { useContext, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { FieldDimensions } from '../fieldGeometry';
import { isStandPhi, STAND_DEPTH_M, standPoint } from './Stadium';
import { PlaybackContext } from './playbackState';
import { uniformLettering } from '../assetRegistry';
import { CrowdField, type CrowdLodSettings, type CrowdPerson, type InstanceFill } from './crowdField';
import { createCrowdUniforms } from './crowdShader';
import { chantLevel, crowdMoments, REACT, type CrowdMoment } from './crowdReact';

interface CrowdProps {
  dims: FieldDimensions;
  /** 최대 관중 수 (화질별 상한 × 점유율은 내부에서 계산) */
  maxCount: number;
  /** 거리별 단계 설정 (화질별) */
  lod: CrowdLodSettings;
  /** 관중석 점유율 0~1 */
  occupancy: number;
  homeColor: string;
  awayColor: string;
  homeTeamId: string;
  /** 원정 구단 (관중 원정 유니폼 색) */
  awayTeamId?: string;
  /** 구장 모델 좌석 위치 (x, y, z 반복) — 없으면 절차 관중석 */
  seats?: Float32Array | null;
  /** 좌석 위치를 올릴 높이 (바닥 면에서 뽑은 자리 = 앉은 엉덩이 높이) */
  seatLift?: number;
  isPostseason?: boolean;
  /** 경기가 끝났을 때 이긴 쪽 */
  winner?: 'home' | 'away' | null;
}

/** 결정적 난수 */
function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 절차 관중석 좌석 격자 (구장 모델이 없을 때): 줄 간격 0.85m · 좌석 간격 0.55m */
function proceduralSeats(dims: FieldDimensions): Float32Array {
  const out: number[] = [];
  const rows = Math.round(STAND_DEPTH_M / 0.85);
  for (let row = 0; row < rows; row++) {
    const depth = (row + 0.5) / rows;
    let phi = -180;
    while (phi < 180) {
      const p = standPoint(dims, phi, depth);
      const r = Math.max(20, Math.hypot(p[0], p[2]));
      if (isStandPhi(phi)) out.push(p[0], p[1] + 0.42, p[2]);
      phi += ((0.55 / r) * 180) / Math.PI;
    }
  }
  return new Float32Array(out);
}

/** 관중을 방위(15도)·높이·거리 구역으로 나눔 — 구역마다 따로 그려 화면 밖 관중은 GPU 로 보내지 않음 */
export function crowdSectors<T extends { m: THREE.Matrix4 }>(items: T[]): T[][] {
  const map = new Map<string, T[]>();
  for (const it of items) {
    const e = it.m.elements;
    const k = `${Math.floor(((Math.atan2(e[12], -e[14]) * 180) / Math.PI + 180) / 15) % 24}:${e[13] > 12 ? 1 : 0}:${Math.min(3, Math.floor(Math.hypot(e[12], e[14]) / 22))}`;
    const list = map.get(k);
    if (list) list.push(it);
    else map.set(k, [it]);
  }
  return [...map.values()];
}

/** 관중 옷에 쓸 구단 색: 멀리서 검게 보이는 짙은 색(남색 등)은 같은 색조로 밝힘 (무채색 구단은 유지) */
export function crowdTeamColor(primary: string): THREE.Color {
  const hsl = { h: 0, s: 0, l: 0 };
  const c = new THREE.Color(primary);
  c.getHSL(hsl, THREE.SRGBColorSpace);
  if (hsl.s < 0.12) return c;
  return c.setHSL(hsl.h, Math.max(hsl.s, 0.6), Math.max(hsl.l, 0.32), THREE.SRGBColorSpace);
}

/** 원정 팬 색이 홈 팬 색과 거의 같으면 더 밝게 해서 응원석이 구분되게 함 */
export function crowdTeamColors(homePrimary: string, awayPrimary: string): { home: THREE.Color; away: THREE.Color } {
  const home = crowdTeamColor(homePrimary);
  const away = crowdTeamColor(awayPrimary);
  const a = home.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
  const b = away.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
  if (Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b) < 0.16) {
    const hsl = { h: 0, s: 0, l: 0 };
    away.getHSL(hsl, THREE.SRGBColorSpace);
    away.setHSL(hsl.h, hsl.s, Math.min(0.72, hsl.l + 0.2), THREE.SRGBColorSpace);
  }
  return { home, away };
}

/**
 * 관중 옷: 팬 대부분이 구단 색 상의를 입음
 * - jersey 구단 색 상의 + 흰 소매 · accent 구단 색 상의 + 포인트 색 소매 · tee 구단 색 티셔츠 · white 흰 홈 유니폼 + 구단 색 소매
 */
function fanKits(teamId: string | undefined, primary: string, team: THREE.Color) {
  const accent = new THREE.Color(uniformLettering(teamId, true, primary).stroke);
  return {
    jersey: { body: team, trim: new THREE.Color('#eef0f2') },
    accent: { body: team, trim: accent },
    tee: { body: team, trim: team },
    white: { body: new THREE.Color('#f1f2f4'), trim: team },
  };
}

/** 어깨가 겹치지 않는 옆 간격 · 앞뒤 줄 간격 (m) */
const SIDE_GAP = 0.44;

/** 좌석 고르기 · 응원 팀 · 체형 · 옷 색 */
export function placeCrowd(seats: Float32Array, occupancy: number, maxCount: number, homeColor: string, awayColor: string, homeTeamId?: string, awayTeamId?: string): CrowdPerson[] {
  const n = Math.floor(seats.length / 3);
  const rnd = makeRng(24680 + n);
  // 1) 너무 붙은 좌석은 하나만 사용 (사람끼리 겹치지 않게) + 가중치: 내야·아래쪽 줄 우선
  const grid = new Map<string, number[]>();
  const cellOf = (v: number) => Math.floor(v / 0.9);
  const near = (x: number, y: number, z: number, fn: (j: number) => boolean): boolean => {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of grid.get(`${cellOf(x) + a},${cellOf(z) + b}`) ?? []) if (Math.abs(seats[j * 3 + 1] - y) < 0.5 && fn(j)) return true;
    return false;
  };
  const cand: { i: number; w: number }[] = [];
  for (let i = 0; i < n; i++) {
    const x = seats[i * 3];
    const y = seats[i * 3 + 1];
    const z = seats[i * 3 + 2];
    if (near(x, y, z, (j) => Math.hypot(seats[j * 3] - x, seats[j * 3 + 2] - z) < SIDE_GAP)) continue;
    const k = `${cellOf(x)},${cellOf(z)}`;
    const list = grid.get(k);
    if (list) list.push(i);
    else grid.set(k, [i]);
    const phi = Math.abs((Math.atan2(x, -z) * 180) / Math.PI);
    const infield = phi > 48 ? 1 : 0.55 + (phi / 48) * 0.25;
    const low = 1.2 - Math.min(1, Math.max(0, y / 40)) * 0.55;
    cand.push({ i, w: infield * low });
  }
  if (!cand.length) return [];
  const occ = Math.max(0, Math.min(1, occupancy));
  // 점유율이 정확히 맞도록 가중치의 배수를 찾음 (꽉 찬 구역은 1 에서 멈춤)
  let lo = 0;
  let hi = 12;
  for (let k = 0; k < 24; k++) {
    const mid = (lo + hi) / 2;
    if (cand.reduce((s, c) => s + Math.min(1, c.w * mid), 0) / cand.length < occ) lo = mid;
    else hi = mid;
  }
  let chosen = cand.filter((c) => rnd() < Math.min(1, c.w * hi));
  // 화질별 상한: 넘치면 고르게 솎아냄
  if (chosen.length > maxCount) {
    const step = chosen.length / maxCount;
    const thin: typeof chosen = [];
    for (let f = 0; f < chosen.length && thin.length < maxCount; f += step) thin.push(chosen[Math.floor(f)]);
    chosen = thin;
  }

  const team = crowdTeamColors(homeColor, awayColor);
  const kits = { home: fanKits(homeTeamId, homeColor, team.home), away: fanKits(awayTeamId, awayColor, team.away) };
  // 일반 외출복
  const casual = ['#f3f4f6', '#1f2937', '#9ca3af', '#3b5b8c', '#16181d', '#d8d2c4', '#6e2a2f', '#4a5a3a', '#e6d59a', '#2f6f6a', '#8a6a3c', '#b9c7d9', '#c98f8f'].map((c) => new THREE.Color(c));
  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const out: CrowdPerson[] = [];
  for (const c of chosen) {
    const x = seats[c.i * 3];
    const y = seats[c.i * 3 + 1];
    const z = seats[c.i * 3 + 2];
    const phi = (Math.atan2(x, -z) * 180) / Math.PI;
    const aphi = Math.abs(phi);
    // 응원석: 1루 쪽 홈 · 3루 쪽 원정 · 외야와 홈 뒤는 섞임
    const r = rnd();
    let fan = 0;
    if (aphi < 42) fan = x >= 0 ? (r < 0.72 ? 1 : r < 0.92 ? -1 : 0) : r < 0.42 ? 1 : r < 0.92 ? -1 : 0;
    else if (aphi > 158) fan = r < 0.58 ? 1 : r < 0.82 ? -1 : 0;
    else if (x >= 0) fan = r < 0.92 ? 1 : r < 0.95 ? -1 : 0;
    else fan = r < 0.82 ? -1 : r < 0.93 ? 1 : 0;
    const cheer = fan !== 0 && aphi > 62 && aphi < 122 && (x >= 0 ? fan > 0 : fan < 0);
    // 체형: 응원석은 젊은 층이, 홈 뒤는 가족·장년층이 많음
    const rb = rnd();
    const body = cheer
      ? rb < 0.36 ? 0 : rb < 0.47 ? 1 : rb < 0.72 ? 2 : rb < 0.9 ? 3 : rb < 0.95 ? 4 : 5
      : rb < 0.3 ? 0 : rb < 0.44 ? 1 : rb < 0.61 ? 2 : rb < 0.77 ? 3 : rb < 0.88 ? 4 : 5;
    const col = new THREE.Color();
    const trim = new THREE.Color();
    const r2 = rnd();
    if (fan !== 0 && rnd() > (cheer ? 0.05 : 0.15)) {
      // 팀 팬: 구단 색 상의 (흰 소매 · 포인트 소매 · 티셔츠) · 일부는 흰 홈 유니폼
      const k = fan > 0 ? kits.home : kits.away;
      const kit = r2 < 0.32 ? k.jersey : r2 < 0.57 ? k.accent : r2 < 0.92 ? k.tee : k.white;
      col.copy(kit.body).offsetHSL(0, 0, (rnd() - 0.5) * 0.06);
      trim.copy(kit.trim);
    } else {
      col.copy(casual[Math.floor(rnd() * casual.length)]).offsetHSL((rnd() - 0.5) * 0.04, 0, (rnd() - 0.5) * 0.08);
      trim.copy(col);
      trim.r = -Math.max(1e-4, trim.r); // 외출복 표시 (셰이더가 가슴 글자를 넣지 않음)
    }
    pos.set(x, y, z);
    // 좌석 줄과 나란히 앉음: 바로 옆자리로 줄 방향을 재고, 그라운드 쪽을 앞으로 함 (옆자리가 없으면 내야 중심)
    const look = Math.atan2(-x, -(z + 22));
    let face = look;
    let best = 0.95;
    near(x, y, z, (j) => {
      const dx = seats[j * 3] - x;
      const dz = seats[j * 3 + 2] - z;
      const d = Math.hypot(dx, dz);
      if (j !== c.i && d < best && Math.abs(seats[j * 3 + 1] - y) < 0.12) {
        best = d;
        const a = Math.atan2(-dz, dx);
        const turn = (v: number) => Math.atan2(Math.sin(v - look), Math.cos(v - look));
        const t = Math.abs(turn(a)) < Math.abs(turn(a + Math.PI)) ? turn(a) : turn(a + Math.PI);
        // 줄 방향과 내야 중심이 많이 어긋나는 외야 끝자리는 조금만 그라운드 쪽으로 돌아앉음
        face = look + t * (Math.abs(t) < 1.1 ? 0.78 : 0);
      }
      return false;
    });
    // 앞에 한 단 낮은 줄이 없으면 맨 앞줄
    const front = !near(x, y - 0.35, z, (j) => (seats[j * 3] - x) * Math.sin(face) + (seats[j * 3 + 2] - z) * Math.cos(face) > 0.45 && seats[j * 3 + 1] < y - 0.08);
    q.setFromAxisAngle(up, face + (rnd() - 0.5) * 0.16);
    const s = 0.96 + rnd() * 0.08;
    sc.set(s * (0.96 + rnd() * 0.08), s, s);
    out.push({ m: new THREE.Matrix4().compose(pos, q, sc), c: col, trim, fan, id: rnd() * 997, body, cheer, front });
  }
  return out;
}

/** 공통 모델을 함께 쓰면서 사람별 위치·옷·번호만 따로 갖는 묶음 */
const fillInstances: InstanceFill = (base, material, items, scale) => {
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(base.attributes)) g.setAttribute(k, a);
  g.setIndex(base.index);
  const look = new Float32Array(items.length * 4);
  const trim = new Float32Array(items.length * 3);
  const mesh = new THREE.InstancedMesh(g, material, items.length);
  const m = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const box = new THREE.Box3();
  items.forEach((p, i) => {
    m.copy(p.m);
    if (scale) {
      const [w, h] = scale(p);
      m.scale(v.set(w, h, w));
    }
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, p.c);
    look.set([p.id, p.fan, p.body, (p.cheer ? 1 : 0) + (p.front ? 2 : 0)], i * 4);
    trim.set([p.trim.r, p.trim.g, p.trim.b], i * 3);
    box.expandByPoint(v.setFromMatrixPosition(p.m));
  });
  g.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 4));
  g.setAttribute('aTrim', new THREE.InstancedBufferAttribute(trim, 3));
  // 일어서서 뛰며 팔을 든 높이까지
  mesh.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  mesh.boundingSphere.radius += 2;
  mesh.userData.crowd = true;
  return mesh;
};

/** 관중 (정밀 · 저폴리 · 빌보드 세 단계) */
export const Crowd: React.FC<CrowdProps> = ({ dims, maxCount, lod, occupancy, homeColor, awayColor, homeTeamId, awayTeamId, seats, seatLift = 0, isPostseason = false, winner = null }) => {
  const pb = useContext(PlaybackContext);
  const uniforms = useMemo(() => createCrowdUniforms(), []);
  useEffect(() => {
    const team = crowdTeamColors(homeColor, awayColor);
    uniforms.uHome.value.copy(team.home);
    uniforms.uAway.value.copy(team.away);
  }, [homeColor, awayColor, uniforms]);

  const seatList = useMemo(() => {
    if (!seats || seats.length < 3) return proceduralSeats(dims);
    if (!seatLift) return seats;
    const s = new Float32Array(seats);
    for (let i = 1; i < s.length; i += 3) s[i] += seatLift;
    return s;
  }, [seats, seatLift, dims]);
  const field = useMemo(
    () => new CrowdField(crowdSectors(placeCrowd(seatList, occupancy, maxCount, homeColor, awayColor, homeTeamId, awayTeamId)), uniforms, lod, fillInstances),
    [seatList, occupancy, maxCount, homeColor, awayColor, homeTeamId, awayTeamId, uniforms, lod]
  );
  useEffect(() => () => field.dispose(), [field]);

  // 재생 장면에서 반응할 순간을 뽑아 차례로 넘겨 줌
  const run = useRef<{ key: string; list: CrowdMoment[]; next: number; t: number }>({ key: '', list: [], next: 0, t: 0 });
  useFrame((state, dt) => {
    const now = state.clock.elapsedTime;
    uniforms.uTime.value = now;
    field.update(state.gl, state.camera as THREE.PerspectiveCamera, state.gl.domElement.height);
    const st = pb?.current;
    if (!st) return;
    const s = st.script;
    const homeBats = s.offenseTeamId === homeTeamId;
    const r = run.current;
    if (r.key !== s.key || st.t < r.t - 0.05) {
      run.current = { key: s.key, list: crowdMoments(s), next: 0, t: st.t };
      if (winner && s.caption.some((c) => c.text === '경기 종료')) {
        react(uniforms.uReact.value, winner === 'home', REACT.big, now + 0.3, 20, 1);
        react(uniforms.uReact.value, winner !== 'home', REACT.bad, now + 0.3, 6, 0.8);
      }
    }
    const cur = run.current;
    cur.t = st.t;
    while (cur.next < cur.list.length && cur.list[cur.next].t <= st.t) {
      const m = cur.list[cur.next++];
      react(uniforms.uReact.value, (m.side === 'offense') === homeBats, m.kind, now, m.sec, m.power);
    }
    // 응원단 구호: 공격 팀 응원석이 따라 하고, 공수가 바뀌면 서서히 옮겨 감
    const level = winner ? 0 : chantLevel(s, isPostseason);
    const k = Math.min(1, dt * 0.35);
    const c = uniforms.uChant.value;
    c.x += ((homeBats ? level : 0) - c.x) * k;
    c.y += ((homeBats ? 0 : level) - c.y) * k;
  });

  return <primitive object={field.group} />;
};

/** 새 반응을 넣고, 방금까지의 반응은 이어서 사그라지게 둠 (약한 반응이 센 반응을 덮지 않음) */
export function react(slots: THREE.Vector4[], home: boolean, kind: number, now: number, sec: number, power: number): void {
  const i = home ? 0 : 2;
  const rank = [0, 2, 4, 1, 3];
  const cur = slots[i + 1];
  if (cur.x > 0 && now < cur.y + cur.z * 0.8 && rank[kind] < rank[cur.x]) return;
  slots[i].copy(cur);
  cur.set(kind, now, sec, power);
}
