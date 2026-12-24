import { FuturesTeamId } from '../types/kbo';
import { resolvePublicAssetUrl } from './assetUrl';

export type CustomTeamLogoMap = Partial<Record<FuturesTeamId, string>>;

let activeCustomTeamLogos: CustomTeamLogoMap = {};
const listeners = new Set<() => void>();

function shallowEqualLogoMaps(a: CustomTeamLogoMap, b: CustomTeamLogoMap): boolean {
  const keysA = Object.keys(a) as FuturesTeamId[];
  const keysB = Object.keys(b) as FuturesTeamId[];
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    if (a[k] !== b[k]) return false;
  }
  return true;
}

/**
 * 현재 활성 화면(진행 중 커리어 또는 프리게임 에디터)의 커스텀 구단 로고 맵 동기화
 * - TeamLogo / FuturesTeamLogo 컴포넌트 전체가 useSyncExternalStore로 구독하여 즉시 리렌더링됩니다.
 */
export function setActiveCustomTeamLogos(logos?: CustomTeamLogoMap | null): void {
  const next: CustomTeamLogoMap = {};
  if (logos) {
    for (const [k, v] of Object.entries(logos)) {
      if (typeof v === 'string' && v.trim().length > 0) {
        next[k as FuturesTeamId] = v.trim();
      }
    }
  }
  if (shallowEqualLogoMaps(activeCustomTeamLogos, next)) return;
  activeCustomTeamLogos = next;
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  }
}

export function getCustomTeamLogosSnapshot(): CustomTeamLogoMap {
  return activeCustomTeamLogos;
}

export function getCustomTeamLogo(teamId: FuturesTeamId): string | undefined {
  return activeCustomTeamLogos[teamId];
}

export function subscribeCustomTeamLogos(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * 이미지 URL/Data URL 유효성 검증 (보안·오타 방지)
 */
export function isValidEditorImageUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,[a-z0-9+/=\s]+$/i.test(trimmed)) {
    return true;
  }
  if (/^data:image\/svg\+xml(;charset=[^,;]+)?,/i.test(trimmed)) {
    return true;
  }
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    return true;
  }
  if (/^\/[^\s]+$/.test(trimmed)) {
    return true;
  }
  return false;
}

/** 입력한 이미지 주소가 실제로 열리는지 확인 (웹페이지 주소·차단된 이미지를 로고로 저장하는 것 방지) */
export function canLoadImageUrl(url: string, timeoutMs = 10_000): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(() => resolve(false), timeoutMs);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(true);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    img.src = resolvePublicAssetUrl(url.trim());
  });
}

const IMAGE_TYPE_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  svg: 'image/svg+xml',
};

/**
 * Diff/히스토리 표시용 짧은 이미지 라벨 생성 (긴 Base64 문자열 UI 노출 방지)
 */
export function formatEditorImageSummary(url?: string | null, fallbackLabel = '기본 이미지'): string {
  const trimmed = (url ?? '').trim();
  if (!trimmed) return fallbackLabel;
  if (/^data:image\//i.test(trimmed)) {
    const kb = Math.max(1, Math.round((trimmed.length * 0.75) / 1024));
    return `업로드 이미지 (${kb}KB)`;
  }
  if (trimmed.length > 44) {
    return `${trimmed.slice(0, 41)}...`;
  }
  return trimmed;
}

export interface ProcessImageOptions {
  maxWidth: number;
  maxHeight: number;
  maxRawFileBytes?: number;
  preferPng?: boolean;
}

/**
 * 사용자가 선택한 로컬 이미지 파일을 비율·투명 배경 유지 상태로 리사이즈·압축해 Data URL로 변환
 * - 프로필 사진(최대 320×400) / 구단 로고(최대 256×256) 모두 선명하게 유지하면서 저장 용량 최적화
 */
export async function processUploadedImageFile(
  rawFile: File,
  options: ProcessImageOptions
): Promise<string> {
  // PC 설정에 따라 파일 형식이 비어 오는 경우 확장자로 판별
  const extType = IMAGE_TYPE_BY_EXT[rawFile.name.split('.').pop()?.toLowerCase() ?? ''];
  const file = !rawFile.type && extType ? new File([rawFile], rawFile.name, { type: extType }) : rawFile;
  const maxRawBytes = options.maxRawFileBytes ?? 10 * 1024 * 1024;
  if (!file.type.startsWith('image/')) {
    throw new Error('이미지 파일(PNG, JPG, WebP, GIF, SVG)만 업로드할 수 있습니다.');
  }
  if (file.size > maxRawBytes) {
    throw new Error(`이미지 파일 용량은 최대 ${Math.round(maxRawBytes / (1024 * 1024))}MB 이하여야 합니다.`);
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('이미지 파일을 읽을 수 없습니다.'));
    };
    reader.onerror = () => reject(new Error('이미지 파일을 읽는 중 오류가 발생했습니다.'));
    reader.readAsDataURL(file);
  });

  // 가벼운 SVG는 그대로 보존 (투명도·벡터 선명도 100% 유지)
  if (file.type === 'image/svg+xml' && rawDataUrl.length <= 140_000) {
    return rawDataUrl;
  }

  // 브라우저 Canvas로 리사이즈 & 투명 배경 보존 압축
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('손상되었거나 지원하지 않는 이미지 형식입니다.'));
    el.src = rawDataUrl;
  });

  const srcW = img.naturalWidth || img.width || options.maxWidth;
  const srcH = img.naturalHeight || img.height || options.maxHeight;
  const scale = Math.min(1, options.maxWidth / srcW, options.maxHeight / srcH);
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return rawDataUrl;
  }
  ctx.clearRect(0, 0, targetW, targetH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  // WebP(투명 채널 지원) 우선 시도 -> 미지원 시 PNG 폴백 (JPEG 원본이면 WebP/JPEG)
  const isOpaqueJpeg = file.type === 'image/jpeg' || file.type === 'image/jpg';
  if (!options.preferPng) {
    const webp = canvas.toDataURL('image/webp', isOpaqueJpeg ? 0.86 : 0.9);
    if (webp.startsWith('data:image/webp')) {
      return webp;
    }
  }
  if (isOpaqueJpeg) {
    return canvas.toDataURL('image/jpeg', 0.86);
  }
  const png = canvas.toDataURL('image/png');
  // PNG가 크면 투명 지원 WebP로 경량화 (10개 구단 로고를 모두 바꿔도 브라우저 저장 한도를 넘지 않게)
  if (png.length > 90_000) {
    const webp = canvas.toDataURL('image/webp', 0.92);
    if (webp.startsWith('data:image/webp') && webp.length < png.length) {
      return webp;
    }
  }
  return png;
}
