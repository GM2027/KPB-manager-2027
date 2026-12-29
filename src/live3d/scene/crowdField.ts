/**
 * 3D 중계 — 관중 배치 묶음: 구역마다 정밀·저폴리·빌보드 세 단계를 갖고, 화면에 보이는 크기에 맞춰 하나만 그린다.
 */
import * as THREE from 'three';
import { BODIES, buildBody, type BodyMesh } from './crowdBody';
import { bakeVat, CLIPS, VAT_FRAMES } from './crowdPoses';
import { crowdMeshMaterial, faceAtlas, type CrowdUniforms } from './crowdShader';
import { impostorGeometry, impostorMaterial, renderImpostorAtlas, type ImpostorAtlas } from './crowdImpostor';

export interface CrowdPerson {
  m: THREE.Matrix4;
  c: THREE.Color;
  trim: THREE.Color;
  /** 1 홈 · -1 원정 · 0 중립 */
  fan: number;
  id: number;
  /** 체형 번호 (BODIES) */
  body: number;
  /** 응원석(응원단 앞)인지 */
  cheer: boolean;
  /** 맨 앞줄 (바로 앞이 담장) */
  front: boolean;
}

export interface Baked {
  body: BodyMesh;
  geometry: THREE.BufferGeometry;
  vat: THREE.DataTexture;
}
/** 모델과 구운 동작은 한 번만 만들어 모든 경기가 함께 씀 */
const baked = new Map<string, Baked>();
export function bakedBody(index: number, level: 'near' | 'mid'): Baked {
  const key = `${level}:${index}`;
  const hit = baked.get(key);
  if (hit) return hit;
  const body = buildBody(BODIES[index], level);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(body.position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(body.normal, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(body.uv, 2));
  geometry.setAttribute('aPart', new THREE.BufferAttribute(body.part, 1));
  geometry.setIndex(body.index);
  const vat = new THREE.DataTexture(bakeVat(body), body.count, CLIPS.length * VAT_FRAMES, THREE.RGBAFormat, THREE.FloatType);
  vat.minFilter = vat.magFilter = THREE.NearestFilter;
  vat.needsUpdate = true;
  const out = { body, geometry, vat };
  baked.set(key, out);
  return out;
}
/** 저폴리 단계에서 쓰는 체형 (둘로 줄여 그리는 횟수를 아낌 · 키와 폭은 사람마다 다시 맞춤) */
const MID_OF = [0, 0, 1, 1, 1, 0];
const MID_BODY = [0, 2];

let face: THREE.Texture | null = null;

interface Sector {
  center: THREE.Vector3;
  radius: number;
  near: THREE.InstancedMesh[];
  mid: THREE.InstancedMesh[];
  far: THREE.InstancedMesh | null;
  level: 0 | 1 | 2;
  people: number;
}

export interface CrowdLodSettings {
  /** 화면에서 사람(1.2m)이 이 픽셀 수 이상이면 정밀 · 저폴리 모델 */
  nearPx: number;
  midPx: number;
  /** 정밀 모델로 그릴 최대 인원 */
  nearMax: number;
  pbr: boolean;
}

export type InstanceFill = (geometry: THREE.BufferGeometry, material: THREE.Material, items: CrowdPerson[], scale?: (p: CrowdPerson) => [number, number]) => THREE.InstancedMesh;

export class CrowdField {
  readonly group = new THREE.Group();
  private sectors: Sector[] = [];
  private materials: THREE.Material[] = [];
  private farMat: THREE.Material | null = null;
  private farGeo = impostorGeometry();
  private farItems: CrowdPerson[][] = [];
  private atlas: ImpostorAtlas | null = null;

  constructor(
    sectors: CrowdPerson[][],
    private uniforms: CrowdUniforms,
    private lod: CrowdLodSettings,
    private fill: InstanceFill
  ) {
    this.group.name = 'Crowd';
    this.group.userData.field = this;
    face ??= faceAtlas();
    const mats = new Map<string, THREE.Material>();
    const mat = (index: number, level: 'near' | 'mid') => {
      const k = `${level}${index}`;
      let m = mats.get(k);
      if (!m) {
        m = crowdMeshMaterial(uniforms, bakedBody(index, level).vat, face, level === 'near', lod.pbr && level === 'near');
        mats.set(k, m);
        this.materials.push(m);
      }
      return m;
    };
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    for (const items of sectors) {
      box.makeEmpty();
      for (const p of items) box.expandByPoint(v.setFromMatrixPosition(p.m));
      const s: Sector = { center: box.getCenter(new THREE.Vector3()), radius: box.getSize(v).length() / 2, near: [], mid: [], far: null, level: 1, people: items.length };
      if (lod.nearMax > 0) {
        BODIES.forEach((_, b) => {
          const list = items.filter((p) => p.body === b);
          if (list.length) s.near.push(this.add(fill(bakedBody(b, 'near').geometry, mat(b, 'near'), list), 'Crowd_near'));
        });
      }
      MID_BODY.forEach((b, k) => {
        const list = items.filter((p) => MID_OF[p.body] === k);
        const base = BODIES[b];
        if (list.length)
          s.mid.push(
            this.add(
              fill(bakedBody(b, 'mid').geometry, mat(b, 'mid'), list, (p) => {
                const t = BODIES[p.body];
                return [(t.waist * 0.5 + t.shoulder * 0.5) / (base.waist * 0.5 + base.shoulder * 0.5), t.h / base.h];
              }),
              'Crowd_mid'
            )
          );
      });
      this.sectors.push(s);
      this.farItems.push(items);
    }
  }

  private add(m: THREE.InstancedMesh, name: string): THREE.InstancedMesh {
    m.name = name;
    m.visible = false;
    m.matrixAutoUpdate = false;
    this.group.add(m);
    return m;
  }

  /** 빌보드 그림은 렌더러가 있어야 만들 수 있어 첫 프레임에 준비 */
  private prepareFar(gl: THREE.WebGLRenderer): void {
    if (this.farMat) return;
    this.atlas = sharedAtlas(gl);
    this.farMat = impostorMaterial(this.uniforms, this.atlas);
    this.materials.push(this.farMat);
    this.sectors.forEach((s, i) => {
      s.far = this.add(this.fill(this.farGeo, this.farMat!, this.farItems[i]), 'Crowd_far');
    });
  }

  /** 화면에 보이는 크기로 단계를 고름 (경계에서 깜박이지 않게 여유를 둠) */
  update(gl: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, viewportPx: number): void {
    this.prepareFar(gl);
    const k = (1.2 * viewportPx) / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const at = camera.position;
    const order = this.sectors.map((s) => ({ s, px: k / Math.max(1.5, at.distanceTo(s.center) - s.radius * 0.6) }));
    order.sort((a, b) => b.px - a.px);
    let budget = this.lod.nearMax;
    for (const { s, px } of order) {
      const hold = (min: number, on: boolean) => px >= min * (on ? 0.88 : 1.06);
      let level: 0 | 1 | 2 = hold(this.lod.nearPx, s.level === 0) && s.near.length && budget >= s.people ? 0 : hold(this.lod.midPx, s.level <= 1) ? 1 : 2;
      if (level === 2 && !s.far) level = 1;
      if (level === 0) budget -= s.people;
      s.level = level;
      for (const m of s.near) m.visible = level === 0;
      for (const m of s.mid) m.visible = level === 1;
      if (s.far) s.far.visible = level === 2;
    }
  }

  /** 지금 단계별 인원 (개발 확인용) */
  counts(): [number, number, number] {
    const n: [number, number, number] = [0, 0, 0];
    for (const s of this.sectors) n[s.level] += s.people;
    return n;
  }

  dispose(): void {
    for (const s of this.sectors) for (const m of [...s.near, ...s.mid, ...(s.far ? [s.far] : [])]) {
      // 정점 자료는 여러 묶음이 함께 쓰므로 떼어 놓고 사람별 자료만 버림
      for (const k of ['position', 'normal', 'uv', 'aPart']) m.geometry.deleteAttribute(k);
      m.geometry.setIndex(null);
      m.geometry.dispose();
      m.dispose();
    }
    for (const m of this.materials) m.dispose();
    this.farGeo.dispose();
    this.group.clear();
  }
}

const atlases = new WeakMap<THREE.WebGLRenderer, ImpostorAtlas>();
function sharedAtlas(gl: THREE.WebGLRenderer): ImpostorAtlas {
  let a = atlases.get(gl);
  if (!a) {
    a = renderImpostorAtlas(gl, BODIES.map((_, i) => bakedBody(i, 'near')));
    atlases.set(gl, a);
  }
  return a;
}
