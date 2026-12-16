import { ExpansionClubAssets, ExpansionClubProfile } from '../types/kbo';
import { processUploadedImageFile } from './customTeamLogoRegistry';

let activeExpansionProfile: ExpansionClubProfile | null = null;
const listeners = new Set<() => void>();

export function getActiveExpansionProfile(): ExpansionClubProfile | null {
  return activeExpansionProfile;
}

export function subscribeExpansionProfile(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyExpansionProfileListeners(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  }
}

export function setActiveExpansionProfileInternal(profile: ExpansionClubProfile | null): void {
  activeExpansionProfile = profile ? structuredClone(profile) : null;
  notifyExpansionProfileListeners();
}

/**
 * HEX 색상 -> RGB 문자열 ("R G B") 변환 (Tailwind / CSS custom properties용)
 */
export function hexToRgbTriplet(hex: string, fallback = '14 165 233'): string {
  const clean = (hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `${r} ${g} ${b}`;
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `${r} ${g} ${b}`;
  }
  return fallback;
}

/**
 * HEX 색상 밝기 판별 (텍스트 대비색 자동 선택)
 */
/** WCAG 상대 휘도 (0~1) */
export function relativeLuminanceHex(hex: string): number {
  const parts = hexToRgbTriplet(hex, '15 23 42').split(' ').map(Number);
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(parts[0]) + 0.7152 * lin(parts[1]) + 0.0722 * lin(parts[2]);
}

/** 배경색 위 글자색: 흰색·짙은 남색 중 대비율(WCAG)이 더 높은 쪽 (노랑·골드 계열은 어두운 글자) */
export function getContrastTextHex(hex: string): string {
  const L = relativeLuminanceHex(hex);
  const vsWhite = 1.05 / (L + 0.05);
  const vsDark = (L + 0.05) / (relativeLuminanceHex('#0F172A') + 0.05);
  return vsDark > vsWhite ? '#0F172A' : '#FFFFFF';
}

/**
 * SVG 보안 검증 및 정화 (XSS 방지: script, foreignObject, on* 이벤트, javascript: 차단)
 */
export function sanitizeSvgMarkup(rawSvg: string): string {
  const trimmed = rawSvg.trim();
  if (!/<svg[\s>]/i.test(trimmed)) {
    throw new Error('올바른 SVG 이미지 파일이 아닙니다.');
  }
  const cleaned = trimmed
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[\s\S]*?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:href|xlink:href)\s*=\s*["']\s*javascript:[^"']*["']/gi, '');
  if (!/<svg[\s>]/i.test(cleaned)) {
    throw new Error('보안 검증 후 유효한 SVG 구조를 찾을 수 없습니다.');
  }
  return cleaned;
}

/**
 * 구단 창단용 이미지 업로드 처리 (PNG/JPG/WebP/SVG, SVG 보안 검증, 투명 PNG·비율 유지)
 */
export async function processExpansionAssetFile(
  file: File,
  kind: keyof ExpansionClubAssets
): Promise<string> {
  const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml'];
  if (!allowed.includes(file.type)) {
    throw new Error('PNG, JPG, WebP, SVG 형식의 이미지만 업로드할 수 있습니다.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('이미지 파일 크기는 최대 10MB 이하여야 합니다.');
  }

  if (file.type === 'image/svg+xml') {
    const text = await file.text();
    const safeSvg = sanitizeSvgMarkup(text);
    if (safeSvg.length > 180_000) {
      throw new Error('SVG 파일 용량이 너무 큽니다 (180KB 이하 권장).');
    }
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(safeSvg)}`;
  }

  const isUniformOrMascot =
    kind === 'homeUniformUrl' ||
    kind === 'awayUniformUrl' ||
    kind === 'specialUniformUrl' ||
    kind === 'mascotUrl';
  const isWordmark = kind === 'wordmarkUrl';
  return processUploadedImageFile(file, {
    maxWidth: isWordmark ? 420 : isUniformOrMascot ? 320 : 256,
    maxHeight: isWordmark ? 180 : isUniformOrMascot ? 360 : 256,
    preferPng: true,
  });
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * 사용자 미등록 시 구단명·약칭·대표 색상을 활용한 기본 SVG 로고/유니폼/마스코트 생성
 */
export function buildDefaultExpansionLogoDataUrl(
  profile: Pick<ExpansionClubProfile, 'name' | 'englishName' | 'shortName' | 'primaryColor' | 'secondaryColor' | 'accentColor'>,
  variant: 'main' | 'sub' | 'cap' | 'wordmark' = 'main'
): string {
  const p = profile.primaryColor || '#0EA5E9';
  const s = profile.secondaryColor || '#0F172A';
  const a = profile.accentColor || '#F59E0B';
  const mono = escapeXml((profile.shortName || 'EXP').slice(0, 3).toUpperCase());
  const eng = escapeXml((profile.englishName || 'KBO 11TH CLUB').slice(0, 18).toUpperCase());
  const full = escapeXml((profile.name || '신생 구단').slice(0, 14));

  if (variant === 'wordmark') {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 96" width="320" height="96">
      <rect x="4" y="8" width="312" height="80" rx="16" fill="${s}" stroke="${a}" stroke-width="3"/>
      <text x="160" y="54" text-anchor="middle" fill="#FFFFFF" font-family="Pretendard,Arial,sans-serif" font-weight="900" font-size="30" letter-spacing="1">${full}</text>
      <text x="160" y="76" text-anchor="middle" fill="${a}" font-family="Arial,sans-serif" font-weight="800" font-size="11" letter-spacing="3">${eng}</text>
    </svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  if (variant === 'cap') {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
      <circle cx="64" cy="64" r="56" fill="${s}" stroke="${p}" stroke-width="6"/>
      <text x="64" y="76" text-anchor="middle" fill="${a}" font-family="Pretendard,Arial,sans-serif" font-weight="900" font-size="${mono.length >= 3 ? 34 : 44}">${mono}</text>
    </svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  if (variant === 'sub') {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
      <polygon points="64,8 118,38 118,90 64,120 10,90 10,38" fill="${p}" stroke="${a}" stroke-width="4"/>
      <text x="64" y="72" text-anchor="middle" fill="#FFFFFF" font-family="Pretendard,Arial,sans-serif" font-weight="900" font-size="${mono.length >= 3 ? 28 : 36}">${mono}</text>
      <text x="64" y="96" text-anchor="middle" fill="${a}" font-family="Arial,sans-serif" font-weight="800" font-size="10">EST.2027</text>
    </svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="160" height="160">
    <defs>
      <linearGradient id="expShield" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${p}"/>
        <stop offset="100%" stop-color="${s}"/>
      </linearGradient>
    </defs>
    <path d="M22 18 H138 V82 C138 118 80 144 80 144 C80 144 22 118 22 82 Z" fill="url(#expShield)" stroke="${a}" stroke-width="5"/>
    <path d="M32 28 H128 V80 C128 109 80 132 80 132 C80 132 32 109 32 80 Z" fill="none" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="2"/>
    <text x="80" y="84" text-anchor="middle" fill="#FFFFFF" font-family="Pretendard,Arial,sans-serif" font-weight="900" font-size="${mono.length >= 3 ? 34 : 44}">${mono}</text>
    <text x="80" y="109" text-anchor="middle" fill="${a}" font-family="Arial,sans-serif" font-weight="800" font-size="11" letter-spacing="1.5">${eng.slice(0, 12)}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function buildDefaultExpansionUniformDataUrl(
  profile: Pick<ExpansionClubProfile, 'shortName' | 'primaryColor' | 'secondaryColor' | 'accentColor'>,
  edition: 'home' | 'away' | 'special'
): string {
  const p = profile.primaryColor || '#0EA5E9';
  const s = profile.secondaryColor || '#0F172A';
  const a = profile.accentColor || '#F59E0B';
  const base = edition === 'home' ? '#F8FAFC' : edition === 'away' ? s : p;
  const trim = edition === 'home' ? p : edition === 'away' ? p : a;
  const textFill = edition === 'home' ? p : '#FFFFFF';
  const mono = escapeXml((profile.shortName || 'EXP').slice(0, 3));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 180" width="160" height="180">
    <path d="M44 20 L62 14 L80 28 L98 14 L116 20 L146 52 L126 76 L114 66 L114 166 H46 V66 L34 76 L14 52 Z" fill="${base}" stroke="${trim}" stroke-width="4" stroke-linejoin="round"/>
    <line x1="80" y1="28" x2="80" y2="166" stroke="${trim}" stroke-width="2.5"/>
    <path d="M62 14 L80 34 L98 14" fill="none" stroke="${trim}" stroke-width="4"/>
    <text x="80" y="92" text-anchor="middle" fill="${textFill}" font-family="Pretendard,Arial,sans-serif" font-weight="900" font-size="22">${mono}</text>
    <text x="80" y="138" text-anchor="middle" fill="${a}" font-family="monospace" font-weight="900" font-size="16">27</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
