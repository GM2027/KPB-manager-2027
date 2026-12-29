/**
 * 3D 중계 — PBR 텍스처 묶음 (색 c · 법선 n · ORM = AO/거칠기/금속)
 *
 * 구장이 달라도 같은 파일을 함께 쓴다. 재질은 텍스처가 아니라 공용 uniform 을 참조하므로
 * 화질을 바꾸면 여기서 한 번만 바꿔 끼우면 모든 재질에 반영된다.
 */
import * as THREE from 'three';
import { resolvePublicAssetUrl } from '../../utils/assetUrl';

export type PbrTier = 'low' | 'medium' | 'high';
export type PbrSet = 'grass' | 'dirt' | 'concrete' | 'plastic' | 'padding' | 'metal' | 'asphalt' | 'rubber' | 'print';
export type PbrChannel = 'c' | 'n' | 'orm';

const TIER_SIZE: Record<PbrTier, number> = { low: 512, medium: 1024, high: 2048 };
/** 원본 최대 해상도 (멀리 있는 재질은 512 로 충분) */
const MAX_SIZE: Record<PbrSet, number> = { grass: 2048, dirt: 2048, concrete: 1024, plastic: 512, padding: 512, metal: 512, asphalt: 512, rubber: 512, print: 512 };
/** 색 맵의 평균 (선형) — 맵을 평균으로 나눠 '결'만 쓰고 색은 재질 색을 따른다 */
export const PBR_MEAN: Record<PbrSet, [number, number, number]> = {
  grass: [0.0786, 0.129, 0.0274],
  dirt: [0.2053, 0.0841, 0.0356],
  concrete: [0.5417, 0.5236, 0.4886],
  plastic: [0.8043, 0.8043, 0.8043],
  padding: [0.7813, 0.7813, 0.7813],
  metal: [0.6761, 0.6761, 0.6915],
  asphalt: [0.0631, 0.0637, 0.0657],
  rubber: [0.7994, 0.7797, 0.7391],
  print: [1, 1, 1],
};

export function pbrUrl(set: PbrSet, ch: PbrChannel, tier: PbrTier): string {
  return `/live3d/textures/pbr/${set}_${ch}_${Math.min(TIER_SIZE[tier], MAX_SIZE[set])}.jpg`;
}

interface Slot {
  uniform: { value: THREE.Texture };
  set: PbrSet;
  ch: PbrChannel;
  url: string;
}
const slots = new Map<string, Slot>();
let tier: PbrTier = 'medium';

/** 불러오기 전에 쓰는 1칸짜리 텍스처 (검은 화면이 번쩍이지 않게) */
function placeholder(set: PbrSet, ch: PbrChannel): THREE.Texture {
  const s = (v: number) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
  const px = ch === 'n' ? [128, 128, 255] : ch === 'orm' ? [255, 217, 0] : PBR_MEAN[set].map(s);
  const t = new THREE.DataTexture(new Uint8Array([...px, 255]), 1, 1);
  if (ch === 'c') t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function load(slot: Slot): void {
  const url = pbrUrl(slot.set, slot.ch, tier);
  if (slot.url === url || typeof document === 'undefined') return;
  slot.url = url;
  new THREE.TextureLoader().load(
    resolvePublicAssetUrl(url),
    (t) => {
      if (slot.url !== url) return t.dispose();
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = slot.ch === 'c' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      // 비스듬히 볼 때 선명도: 색 맵만 높게 (굴곡·거칠기는 가까운 곳에서만 읽음)
      t.anisotropy = tier === 'low' ? 2 : slot.ch === 'c' ? 4 : 2;
      const old = slot.uniform.value;
      slot.uniform.value = t;
      old.dispose();
    },
    undefined,
    () => undefined // 못 불러오면 단색 유지
  );
}

/** 공용 텍스처 uniform (같은 이름은 항상 같은 객체) */
export function pbrTexture(set: PbrSet, ch: PbrChannel): { value: THREE.Texture } {
  const key = `${set}_${ch}`;
  let s = slots.get(key);
  if (!s) {
    s = { uniform: { value: placeholder(set, ch) }, set, ch, url: '' };
    slots.set(key, s);
    load(s);
  }
  return s.uniform;
}

type Listener = (t: PbrTier) => void;
const listeners = new Set<Listener>();
export function onPbrTier(fn: Listener): void {
  listeners.add(fn);
}
export function pbrTier(): PbrTier {
  return tier;
}
/** 화질 단계: 낮음 512 · 보통 1024 · 높음 이상 2048 */
export function setPbrTier(quality: 'low' | 'medium' | 'high' | 'ultra'): void {
  const next: PbrTier = quality === 'ultra' ? 'high' : quality;
  if (next === tier) return;
  tier = next;
  slots.forEach(load);
  listeners.forEach((f) => f(next));
}
