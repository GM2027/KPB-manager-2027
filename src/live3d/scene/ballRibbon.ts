/**
 * 3D 중계 — 공 궤적 띠 (투구 궤적 · 타구 잔상 공용, 흰색)
 * 빛 번짐 없이 가장자리만 매끈한 흰 띠. 시작점은 가늘고 옅고 공 쪽으로 갈수록 굵고 또렷하다.
 * 굵기는 화면에서 보이는 크기 기준이라 먼 중계 카메라와 가까운 카메라에서 고르게 보인다. 그리기 1회.
 */
import * as THREE from 'three';
import type { Vec3 } from '../fieldGeometry';

export interface RibbonStyle {
  /** 화면에서 보이는 반폭 (화면 높이에 대한 비율) */
  size: number;
  /** 가장 굵을 때의 반폭 상한 (m) */
  max: number;
  /** 시작점 쪽 밝기 (공 쪽 = 1) */
  tail: number;
}

export interface Ribbon {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** at(u): 0 = 시작점, 1 = 공. fade = 전체 밝기, cut = 시작점부터 사라진 정도(0~1) */
  update(at: (u: number) => Vec3, camera: THREE.PerspectiveCamera, style: RibbonStyle, fade: number, cut: number): void;
  dispose(): void;
}

export function createRibbon(count: number): Ribbon {
  const g = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(count * 6), 3);
  pos.setUsage(THREE.DynamicDrawUsage);
  const st = new Float32Array(count * 4);
  const idx: number[] = [];
  for (let i = 0; i < count; i++) {
    st.set([i / (count - 1), -1, i / (count - 1), 1], i * 4);
    if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  }
  g.setAttribute('position', pos);
  g.setAttribute('aSt', new THREE.BufferAttribute(st, 2));
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    uniforms: { uFade: { value: 1 }, uCut: { value: 0 }, uTail: { value: 0.2 } },
    vertexShader: /* glsl */ `attribute vec2 aSt; varying vec2 vSt; void main() { vSt = aSt; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vSt; uniform float uFade, uCut, uTail;
      void main() {
        float u = vSt.x;
        float a = 0.85 * (1.0 - smoothstep(0.45, 1.0, abs(vSt.y)));
        a *= mix(uTail, 1.0, smoothstep(0.0, 0.85, u)) * smoothstep(0.0, 0.04, u);
        // 도착 뒤: 시작점부터 공 쪽으로 스르르 지워짐
        a *= smoothstep(uCut * 1.3 - 0.3, uCut * 1.3, u);
        // 발광 효과(Bloom)가 잡는 밝기보다 살짝 아래의 흰색
        gl_FragColor = vec4(vec3(0.86), a * uFade);
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.renderOrder = 5;
  const dir = new THREE.Vector3(), eye = new THREE.Vector3(), side = new THREE.Vector3(), last = new THREE.Vector3(1, 0, 0);
  return {
    mesh,
    update(at, camera, style, fade, cut) {
      const perM = 2 * Math.tan((camera.fov * Math.PI) / 360);
      let a = at(0);
      let p = a;
      for (let i = 0; i < count; i++) {
        const u = i / (count - 1);
        const b = i < count - 1 ? at((i + 1) / (count - 1)) : p;
        dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        eye.set(camera.position.x - p[0], camera.position.y - p[1], camera.position.z - p[2]);
        side.crossVectors(dir, eye);
        // 카메라를 향해 곧장 오는 구간에서 띠가 뒤집히지 않게 직전 방향을 이어 씀
        if (side.lengthSq() < 1e-10) side.copy(last);
        else {
          side.normalize();
          if (side.dot(last) < 0 && i > 0) side.negate();
          last.copy(side);
        }
        const w = Math.min(style.max, eye.length() * perM * style.size) * (0.4 + 0.6 * u);
        pos.setXYZ(i * 2, p[0] - side.x * w, p[1] - side.y * w, p[2] - side.z * w);
        pos.setXYZ(i * 2 + 1, p[0] + side.x * w, p[1] + side.y * w, p[2] + side.z * w);
        a = p;
        p = b;
      }
      pos.needsUpdate = true;
      m.uniforms.uFade.value = fade;
      m.uniforms.uCut.value = cut;
      m.uniforms.uTail.value = style.tail;
      mesh.visible = fade > 0.01;
    },
    dispose() {
      g.dispose();
      m.dispose();
    },
  };
}

/** 여러 점을 지나는 부드러운 곡선 위의 자리 (Catmull-Rom, 끝점은 그대로) */
export function smoothAt(pts: readonly Vec3[], u: number): Vec3 {
  const n = pts.length - 1;
  if (n < 1) return pts[0];
  const x = Math.min(n, Math.max(0, u * n));
  const i = Math.min(n - 1, Math.floor(x));
  const f = x - i;
  const [p0, p1, p2, p3] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(n, i + 2)]];
  const c = (k: 0 | 1 | 2) => 0.5 * (2 * p1[k] + (p2[k] - p0[k]) * f + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * f * f + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * f * f * f);
  return [c(0), c(1), c(2)];
}
