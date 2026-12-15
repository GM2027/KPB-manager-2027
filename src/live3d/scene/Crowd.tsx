/**
 * 3D 중계 — 인스턴싱 관중 (InstancedMesh 1회 드로우콜)
 * 관중 수 = 품질별 최대 인원 × 관중석 점유율. 함성 시 버텍스 셰이더로 일어서기·환호 동작.
 */
import React, { useContext, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { FieldDimensions } from '../fieldGeometry';
import { isStandPhi, STAND_DEPTH_M, standPoint } from './Stadium';
import { PlaybackContext } from './playbackState';

interface CrowdProps {
  dims: FieldDimensions;
  count: number;
  homeColor: string;
  awayColor: string;
}

function personGeometry(): THREE.BufferGeometry {
  const body = new THREE.CapsuleGeometry(0.2, 0.42, 1, 5);
  body.translate(0, 0.42, 0);
  const head = new THREE.SphereGeometry(0.12, 5, 4);
  head.translate(0, 0.98, 0);
  // 머리는 피부색 (vertex color 로 구분)
  const paint = (g: THREE.BufferGeometry, c: THREE.Color) => {
    const n = g.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = c.r;
      arr[i * 3 + 1] = c.g;
      arr[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    g.deleteAttribute('uv');
  };
  paint(body, new THREE.Color(1, 1, 1));
  paint(head, new THREE.Color(0.95, 0.8, 0.68));
  const merged = mergeGeometries([body.toNonIndexed(), head.toNonIndexed()]);
  body.dispose();
  head.dispose();
  return merged;
}

export const Crowd: React.FC<CrowdProps> = ({ dims, count, homeColor, awayColor }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const pb = useContext(PlaybackContext);
  const uniforms = useMemo(() => ({ uTime: { value: 0 }, uExcite: { value: 0 } }), []);
  const geometry = useMemo(() => personGeometry(), []);
  const material = useMemo(() => {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uExcite = uniforms.uExcite;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uExcite;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float ph = float(gl_InstanceID) * 1.731;
          float wave = max(0.0, sin(uTime * 7.0 + ph));
          float idle = sin(uTime * 1.3 + ph) * 0.02;
          transformed.y += idle + wave * 0.32 * uExcite;
          if (position.y > 0.75) { transformed.x += sin(uTime * 9.0 + ph) * 0.05 * uExcite; }`
        );
    };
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
    const shirts = [new THREE.Color('#e5e7eb'), new THREE.Color('#1f2937'), new THREE.Color('#9ca3af'), new THREE.Color('#2563eb')];
    // 결정적 난수 (같은 구장에서 같은 배치)
    let seed = 12345;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    let placed = 0;
    let guard = 0;
    const rows = Math.round(STAND_DEPTH_M / 0.85);
    while (placed < count && guard < count * 4) {
      guard++;
      const phi = -180 + rnd() * 360;
      if (!isStandPhi(phi)) continue;
      const row = Math.floor(rnd() * rows);
      const depth = (row + 0.5) / rows;
      const p = standPoint(dims, phi, depth);
      pos.set(p[0], p[1] - 0.15, p[2]);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-p[0], -p[2]));
      const sc = 0.92 + rnd() * 0.16;
      s.set(sc, sc, sc);
      m.compose(pos, q, s);
      mesh.setMatrixAt(placed, m);
      // 1루 쪽(+X) = 홈 응원석, 3루 쪽 = 원정 응원석
      const r = rnd();
      const fan = p[0] >= 0 ? home : away;
      if (r < 0.55) col.copy(fan).offsetHSL(0, 0, (rnd() - 0.5) * 0.12);
      else col.copy(shirts[Math.floor(rnd() * shirts.length)]);
      mesh.setColorAt(placed, col);
      placed++;
    }
    mesh.count = placed;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [dims, count, homeColor, awayColor]);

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
