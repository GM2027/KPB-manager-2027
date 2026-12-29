/**
 * 우승 세레머니 소품 — 메달·샴페인 병 (코드로 만든 모델) · 트로피는 사용자 제공 모델(TROPHY_MODEL_URL)
 */
import * as THREE from 'three';

const metal = (color: string, roughness: number) =>
  new THREE.MeshStandardMaterial({ color, metalness: 0.88, roughness, emissive: color, emissiveIntensity: 0.12 });

/** 메달: 목에 건 띠 두 줄과 금색 원판 (기본 자세 몸 앞쪽 좌표) */
export function makeMedal(ribbon: string): THREE.Group {
  const g = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: ribbon, roughness: 0.8, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const pts = [new THREE.Vector3(s * 0.085, 0.27, -0.045), new THREE.Vector3(s * 0.075, 0.2, 0.02), new THREE.Vector3(s * 0.045, 0.1, 0.04), new THREE.Vector3(s * 0.006, 0, 0.034)];
    const curve = new THREE.CatmullRomCurve3(pts);
    const pos: number[] = [];
    const idx: number[] = [];
    const n = 12;
    for (let i = 0; i <= n; i++) {
      const p = curve.getPoint(i / n);
      pos.push(p.x - 0.011, p.y, p.z, p.x + 0.011, p.y, p.z);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, cloth));
  }
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.007, 24).rotateX(Math.PI / 2), metal('#e8b84c', 0.3));
  disc.position.set(0, -0.034, 0.036);
  g.add(disc);
  return g;
}

/** 샴페인 병: 원점 = 쥐는 곳(몸통 가운데), +Y = 병 입구 */
export const BOTTLE_TIP = 0.2;
export function makeBottle(): THREE.Group {
  const g = new THREE.Group();
  const prof: [number, number][] = [[0, -0.11], [0.04, -0.11], [0.043, -0.1], [0.043, 0.03], [0.035, 0.07], [0.018, 0.11], [0.0145, 0.13], [0.0145, 0.185], [0.017, 0.187], [0.017, 0.198], [0, 0.2]];
  const glass = new THREE.MeshStandardMaterial({ color: '#12331d', roughness: 0.12, metalness: 0.1 });
  g.add(new THREE.Mesh(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 20), glass));
  const foil = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.02, 0.075, 16, 1, true), metal('#dcb457', 0.35));
  foil.position.y = 0.148;
  g.add(foil);
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.0438, 0.0438, 0.075, 20, 1, true), new THREE.MeshStandardMaterial({ color: '#efe7d2', roughness: 0.7 }));
  label.position.y = -0.035;
  g.add(label);
  return g;
}

export function disposeTree(o: THREE.Object3D): void {
  o.traverse((m) => {
    const x = m as THREE.Mesh;
    if (!x.isMesh) return;
    x.geometry.dispose();
    for (const mt of ([] as THREE.Material[]).concat(x.material)) {
      (mt as THREE.MeshStandardMaterial).map?.dispose();
      mt.dispose();
    }
  });
}
