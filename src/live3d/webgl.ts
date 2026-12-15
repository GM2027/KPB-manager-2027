/** WebGL 지원 여부 (three.js 를 불러오지 않고 확인 — 미지원 시 2D 문자 중계로 대체) */
let cached: boolean | null = null;

export function isWebGLAvailable(): boolean {
  if (cached !== null) return cached;
  try {
    if (typeof document === 'undefined') return (cached = false);
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    cached = Boolean(gl);
    const lose = gl?.getExtension('WEBGL_lose_context');
    lose?.loseContext();
  } catch {
    cached = false;
  }
  return cached;
}

export type Live3DQuality = 'low' | 'medium' | 'high' | 'ultra';

export function defaultLive3DQuality(): Live3DQuality {
  if (typeof navigator === 'undefined') return 'medium';
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency ?? 4;
  if (mobile || cores <= 4) return 'low';
  return 'medium';
}
