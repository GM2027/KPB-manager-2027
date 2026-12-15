/**
 * 3D 중계 — 인스턴싱 관중 (InstancedMesh 1회 드로우콜)
 * 관중 수 = 품질별 최대 인원 × 관중석 점유율.
 * - 구장 3D 모델이 있으면 모델 좌석 면 위에, 없으면 절차 관중석 경사면 위에 배치
 * - 사람 모양: 상체·머리·머리카락/모자·양팔 (부위별 색은 셰이더에서 개인마다 다르게)
 * - 함성 시 일어서기·두 팔 들기·응원 흔들기 (버텍스 셰이더)
 */
import React, { useContext, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FieldDimensions } from '../fieldGeometry';
import { isStandPhi, STAND_DEPTH_M, standPoint } from './Stadium';
import { PlaybackContext } from './playbackState';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { resolvePublicAssetUrl } from '../../utils/assetUrl';
import { CROWD_MODEL_URLS } from '../assetRegistry';

interface CrowdProps {
  dims: FieldDimensions;
  count: number;
  homeColor: string;
  awayColor: string;
  /** 구장 모델 좌석 위치 (x, y, z 반복) — 없으면 절차 관중석 */
  seats?: Float32Array | null;
}

// 부위 코드 (aPart): 0 상의 · 1 피부 · 2 머리카락/모자 · 3 팔(상의)
function personGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const tag = (g: THREE.BufferGeometry, part: number, arm = 0) => {
    const ng = g.index ? g.toNonIndexed() : g;
    const n = ng.getAttribute('position').count;
    ng.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(part), 1));
    ng.setAttribute('aArm', new THREE.BufferAttribute(new Float32Array(n).fill(arm), 1));
    ng.deleteAttribute('uv');
    parts.push(ng);
  };
  // 상체 (앉은 자세 기준, 엉덩이 = 0)
  const torso = new THREE.CapsuleGeometry(0.19, 0.36, 1, 6);
  torso.scale(1.15, 1, 0.75);
  torso.translate(0, 0.42, 0);
  tag(torso, 0);
  // 허벅지 (앞으로 뻗음)
  const lap = new THREE.BoxGeometry(0.36, 0.13, 0.36);
  lap.translate(0, 0.1, 0.16);
  tag(lap, 0);
  // 목·머리
  const head = new THREE.SphereGeometry(0.115, 7, 5);
  head.scale(1, 1.12, 1);
  head.translate(0, 0.84, 0.01);
  tag(head, 1);
  // 머리카락 / 모자 윗부분
  const hair = new THREE.SphereGeometry(0.122, 7, 3, 0, Math.PI * 2, 0, Math.PI * 0.5);
  hair.translate(0, 0.865, -0.005);
  tag(hair, 2);
  // 양팔 (어깨 피벗 기준으로 아래로 늘어뜨림)
  for (const sx of [-1, 1]) {
    const arm = new THREE.CapsuleGeometry(0.055, 0.42, 1, 4);
    arm.translate(sx * 0.255, 0.66 - 0.25, 0.05);
    tag(arm, 3, sx);
    const hand = new THREE.SphereGeometry(0.055, 4, 3);
    hand.translate(sx * 0.255, 0.66 - 0.5, 0.06);
    tag(hand, 1, sx);
  }
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

// ── 3D 모델 관중 (사용자 제공: 의자에 앉은 4인 1조 모델 2종) ──
const GROUP_PEOPLE = 4;
/** 모델 폭 1.9 → 실제 4좌석 폭 약 2.0m */
const GROUP_SCALE = 1.05;
/** 조끼리 최소 간격 (m) — 겹쳐 파묻히지 않게 */
const GROUP_MIN_GAP = 1.45;

interface CrowdModel {
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
}
let crowdModelsPromise: Promise<CrowdModel[]> | null = null;
function loadCrowdModels(): Promise<CrowdModel[]> {
  if (!crowdModelsPromise) {
    const loader = new GLTFLoader();
    crowdModelsPromise = Promise.all(
      CROWD_MODEL_URLS.map(
        (u) =>
          new Promise<CrowdModel>((res, rej) =>
            loader.load(
              resolvePublicAssetUrl(u),
              (g) => {
                let mesh: THREE.Mesh | null = null;
                g.scene.updateMatrixWorld(true);
                g.scene.traverse((o) => {
                  if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh;
                });
                if (!mesh) return rej(new Error('crowd mesh missing'));
                const m = mesh as THREE.Mesh;
                const geo = m.geometry.clone();
                geo.applyMatrix4(m.matrixWorld);
                geo.computeBoundingBox();
                // 바닥(의자 다리·발) = y 0, 가로 중심 = 0
                const bb = geo.boundingBox!;
                geo.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
                geo.scale(GROUP_SCALE, GROUP_SCALE, GROUP_SCALE);
                const src = m.material as THREE.MeshStandardMaterial;
                if (src.map) {
                  src.map.colorSpace = THREE.SRGBColorSpace;
                  src.map.anisotropy = 4;
                }
                res({ geometry: geo, material: src });
              },
              undefined,
              rej
            )
          )
      )
    );
    crowdModelsPromise.catch(() => {
      crowdModelsPromise = null;
    });
  }
  return crowdModelsPromise;
}

const ModelCrowd: React.FC<CrowdProps & { models: CrowdModel[] }> = ({ dims, count, seats, models }) => {
  const pb = useContext(PlaybackContext);
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  const groups = Math.max(1, Math.round(count / GROUP_PEOPLE));
  const perModel = Math.ceil(groups / models.length);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uExcite: { value: 0 } }), []);
  const materials = useMemo(
    () =>
      models.map(({ material }, mi) => {
        const m = material.clone();
        m.roughness = 0.9;
        m.metalness = 0;
        m.onBeforeCompile = (shader) => {
          Object.assign(shader.uniforms, uniforms);
          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              `#include <common>
              uniform float uTime;
              uniform float uExcite;
              float hash1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }`
            )
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
              float cid = float(gl_InstanceID) + ${(mi * 7919).toFixed(1)};
              float keen = smoothstep(0.25, 0.9, hash1(cid + 0.37));
              // 함성: 조 전체가 들썩 (윗몸일수록 크게)
              float lift = uExcite * keen * (0.08 + 0.06 * max(0.0, sin(uTime * 7.0 + cid * 1.73)));
              transformed.y += lift * smoothstep(0.3, 1.0, transformed.y);`
            );
        };
        m.customProgramCacheKey = () => 'kbo-crowd-model-' + mi;
        return m;
      }),
    [models, uniforms]
  );
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials]);

  useEffect(() => {
    const meshes = refs.current;
    if (meshes.some((m) => !m)) return;
    let seed = 13579;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    // 후보 위치
    const cand: [number, number, number][] = [];
    if (seats && seats.length >= 3) {
      const n = seats.length / 3;
      for (let t = 0; t < groups * 10 && cand.length < groups * 10; t++) {
        const i = Math.floor(rnd() * n) * 3;
        cand.push([seats[i], seats[i + 1] - 0.05, seats[i + 2]]);
      }
    } else {
      const rows = Math.round(STAND_DEPTH_M / 0.9);
      for (let t = 0; t < groups * 10; t++) {
        const phi = -180 + rnd() * 360;
        if (!isStandPhi(phi)) continue;
        const row = Math.floor(rnd() * rows);
        const p = standPoint(dims, phi, (row + 0.5) / rows);
        cand.push([p[0], p[1] - 0.2, p[2]]);
      }
    }
    // 간격 유지 (격자 해시)
    const cell = GROUP_MIN_GAP;
    const grid = new Map<string, [number, number, number][]>();
    const key = (x: number, y: number, z: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
    const ok = (p: [number, number, number]) => {
      const cx = Math.floor(p[0] / cell), cy = Math.floor(p[1] / cell), cz = Math.floor(p[2] / cell);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        for (const q of grid.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) {
          if (Math.hypot(q[0] - p[0], (q[1] - p[1]) * 1.6, q[2] - p[2]) < GROUP_MIN_GAP) return false;
        }
      }
      return true;
    };
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const pos = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const placed = meshes.map(() => 0);
    let total = 0;
    for (const p of cand) {
      if (total >= groups) break;
      if (!ok(p)) continue;
      const k = key(p[0], p[1], p[2]);
      const list = grid.get(k) ?? [];
      list.push(p);
      grid.set(k, list);
      const mi = total % meshes.length;
      if (placed[mi] >= perModel) continue;
      pos.set(p[0], p[1], p[2]);
      // 내야 중심(홈 앞 22m)을 바라봄
      q.setFromAxisAngle(up, Math.atan2(-p[0], -(p[2] + 22)) + (rnd() - 0.5) * 0.12);
      const s = 0.96 + rnd() * 0.08;
      sc.set(s, s, s);
      m4.compose(pos, q, sc);
      meshes[mi]!.setMatrixAt(placed[mi], m4);
      placed[mi]++;
      total++;
    }
    meshes.forEach((m, i) => {
      m!.count = placed[i];
      m!.instanceMatrix.needsUpdate = true;
      m!.computeBoundingSphere();
    });
  }, [dims, groups, perModel, seats, models]);

  useFrame((state) => {
    uniforms.uTime.value = state.clock.elapsedTime;
    uniforms.uExcite.value = pb?.current.excite ?? 0;
  });
  return (
    <>
      {models.map((m, i) => (
        <instancedMesh
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          args={[m.geometry, materials[i], perModel]}
          frustumCulled={false}
        />
      ))}
    </>
  );
};

/** 관중: 3D 모델 관중 (불러오지 못하면 기존 인스턴스 인물 관중) */
export const Crowd: React.FC<CrowdProps> = (props) => {
  const [models, setModels] = React.useState<CrowdModel[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  useEffect(() => {
    let alive = true;
    loadCrowdModels()
      .then((m) => alive && setModels(m))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);
  if (models) return <ModelCrowd {...props} models={models} />;
  if (failed) return <FigureCrowd {...props} />;
  return null;
};

/** 기존 인스턴스 인물 관중 (3D 모델 관중을 쓸 수 없을 때) */
const FigureCrowd: React.FC<CrowdProps> = ({ dims, count, homeColor, awayColor, seats }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const pb = useContext(PlaybackContext);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uExcite: { value: 0 },
      uHome: { value: new THREE.Color(homeColor) },
      uAway: { value: new THREE.Color(awayColor) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  useEffect(() => {
    uniforms.uHome.value.set(homeColor);
    uniforms.uAway.value.set(awayColor);
  }, [homeColor, awayColor, uniforms]);
  const geometry = useMemo(() => personGeometry(), []);
  const material = useMemo(() => {
    const m = new THREE.MeshLambertMaterial({ color: '#ffffff' });
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform float uExcite;
          uniform vec3 uHome;
          uniform vec3 uAway;
          attribute float aPart;
          attribute float aArm;
          varying vec3 vCrowd;
          float hash1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float id = float(gl_InstanceID);
          float h1 = hash1(id + 0.37);
          float h2 = hash1(id * 1.7 + 4.1);
          float h3 = hash1(id * 2.3 + 9.7);
          float ph = id * 1.731;
          // 함성 강도는 사람마다 다르게 (일부는 앉아서 박수만)
          float keen = smoothstep(0.25, 0.9, h2);
          float ex = uExcite * keen;
          float wave = max(0.0, sin(uTime * 6.5 + ph));
          // 일어서기
          transformed.y += ex * (0.28 + wave * 0.12) + sin(uTime * 1.2 + ph) * 0.012;
          // 팔 들기: 어깨(0.66) 기준 회전 (응원 중 = 머리 위, 평소 = 가끔 박수)
          if (abs(aArm) > 0.5) {
            vec3 sh = vec3(aArm * 0.255, 0.66, 0.05);
            vec3 d = transformed - sh;
            d.y -= ex * (0.28 + wave * 0.12);
            float lift = ex * (2.55 + sin(uTime * 9.0 + ph) * 0.35) + (1.0 - ex) * 0.35 * max(0.0, sin(uTime * 2.1 + ph * 3.0)) * step(0.8, h3);
            float ang = -aArm * lift;
            float c = cos(ang); float s = sin(ang);
            d = vec3(c * d.x - s * d.y, s * d.x + c * d.y, d.z + lift * 0.06);
            transformed = sh + d;
            transformed.y += ex * (0.28 + wave * 0.12);
          }
          // 부위별 색
          vec3 shirt = vec3(1.0);
          #ifdef USE_INSTANCING_COLOR
          shirt = instanceColor;
          #endif
          vec3 skin = mix(vec3(0.97, 0.82, 0.69), vec3(0.78, 0.58, 0.44), h1);
          vec3 hairC = mix(vec3(0.05, 0.045, 0.04), vec3(0.32, 0.22, 0.15), step(0.88, h3));
          // 모자 = 응원팀 색 (35%) / 흰 모자 (8%)
          vec3 team = transformed.x + instanceMatrix[3].x >= 0.0 ? uHome : uAway;
          vec3 cap = h3 < 0.35 ? team : (h3 < 0.43 ? vec3(0.92) : hairC);
          vCrowd = aPart < 0.5 ? shirt : (aPart < 1.5 ? skin : (aPart < 2.5 ? cap : shirt * 0.92));`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vCrowd;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = vCrowd;');
    };
    m.customProgramCacheKey = () => 'kbo-crowd-v2';
    return m;
  }, [uniforms]);

  useEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3(1, 1, 1);
    const pos = new THREE.Vector3();
    const col = new THREE.Color();
    const home = new THREE.Color(homeColor);
    const away = new THREE.Color(awayColor);
    const shirts = ['#f3f4f6', '#1f2937', '#9ca3af', '#2563eb', '#111827', '#e5e7eb', '#7f1d1d', '#365314', '#fde68a'].map((c) => new THREE.Color(c));
    // 결정적 난수 (같은 구장에서 같은 배치)
    let seed = 12345;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const up = new THREE.Vector3(0, 1, 0);
    let placed = 0;
    const put = (x: number, y: number, z: number) => {
      pos.set(x, y, z);
      // 그라운드(내야 중심)를 바라봄
      q.setFromAxisAngle(up, Math.atan2(-x, -(z + 22)) + (rnd() - 0.5) * 0.35);
      const sc = 0.9 + rnd() * 0.18;
      s.set(sc, sc, sc);
      m.compose(pos, q, s);
      mesh.setMatrixAt(placed, m);
      // 1루 쪽(+X) = 홈 응원석, 3루 쪽 = 원정 응원석 — 응원팀 유니폼 60%
      const r = rnd();
      const fan = x >= 0 ? home : away;
      if (r < 0.6) col.copy(fan).offsetHSL(0, (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.14);
      else col.copy(shirts[Math.floor(rnd() * shirts.length)]);
      mesh.setColorAt(placed, col);
      placed++;
    };
    if (seats && seats.length >= 3) {
      const n = seats.length / 3;
      // 좌석 후보에서 균등 추출 (점유율만큼)
      const step = Math.max(1, n / Math.max(1, count));
      for (let f = rnd() * step; f < n && placed < count; f += step * (0.6 + rnd() * 0.8)) {
        const i = Math.floor(f) * 3;
        put(seats[i], seats[i + 1], seats[i + 2]);
      }
    } else {
      let guard = 0;
      const rows = Math.round(STAND_DEPTH_M / 0.85);
      while (placed < count && guard < count * 4) {
        guard++;
        const phi = -180 + rnd() * 360;
        if (!isStandPhi(phi)) continue;
        const row = Math.floor(rnd() * rows);
        const depth = (row + 0.5) / rows;
        const p = standPoint(dims, phi, depth);
        put(p[0], p[1] - 0.15, p[2]);
      }
    }
    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [dims, count, homeColor, awayColor, seats]);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material]
  );

  useFrame((state) => {
    uniforms.uTime.value = state.clock.elapsedTime;
    uniforms.uExcite.value = pb?.current.excite ?? 0;
  });

  return <instancedMesh ref={ref} args={[geometry, material, Math.max(1, count)]} frustumCulled={false} />;
};
