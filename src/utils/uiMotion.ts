/**
 * 화면 효과(애니메이션) 켜기/끄기 공용 설정 (표시 전용)
 * - 게임 설정의 '화면 효과'와 기기의 '동작 줄이기' 중 하나라도 해당하면 효과를 줄인다.
 * - 경기 결과·선수 데이터에는 영향을 주지 않는다.
 */
import { useSyncExternalStore } from 'react';

let enabled = true;
const listeners = new Set<() => void>();

function systemReduced(): boolean {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

/** 설정에서 화면 효과를 켜거나 끈다 (기본: 켜짐) */
export function setUiAnimationsEnabled(next: boolean): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.uiMotion = next ? 'on' : 'off';
  }
  if (enabled === next) return;
  enabled = next;
  listeners.forEach((l) => l());
}

/** 효과를 줄여야 하는지 (설정에서 끔 또는 기기 '동작 줄이기') */
export function isUiMotionReduced(): boolean {
  return !enabled || systemReduced();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const mq = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : undefined;
  mq?.addEventListener?.('change', listener);
  return () => {
    listeners.delete(listener);
    mq?.removeEventListener?.('change', listener);
  };
}

export function useUiMotionReduced(): boolean {
  return useSyncExternalStore(subscribe, isUiMotionReduced, () => false);
}
