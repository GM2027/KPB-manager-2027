import React, { useEffect, useState } from 'react';
import { Award } from 'lucide-react';
import { KBO_TEAMS } from '../data/kboTeams';
import { TeamId } from '../types/kbo';
import { resolvePublicAssetUrl } from '../utils/assetUrl';

/** KPB 영구결번 골드·네이비 원형 아이콘 (투명 배경 PNG 원본 유지) */
export const KBO_RETIRED_NUMBER_PNG_URL = '/logos/retired_number_icon.png?v=2';

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function parseHexColor(hex?: string | null): Rgb | null {
  if (!hex) return null;
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(cleaned)) {
    return {
      r: parseInt(cleaned[0] + cleaned[0], 16),
      g: parseInt(cleaned[1] + cleaned[1], 16),
      b: parseInt(cleaned[2] + cleaned[2], 16),
    };
  }
  if (/^[0-9a-f]{6}$/i.test(cleaned)) {
    return {
      r: parseInt(cleaned.slice(0, 2), 16),
      g: parseInt(cleaned.slice(2, 4), 16),
      b: parseInt(cleaned.slice(4, 6), 16),
    };
  }
  return null;
}

function relativeLuminance({ r, g, b }: Rgb): number {
  const srgb = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

function blendRgb(a: Rgb, b: Rgb, weightB: number): Rgb {
  const w = Math.max(0, Math.min(1, weightB));
  return {
    r: Math.round(a.r * (1 - w) + b.r * w),
    g: Math.round(a.g * (1 - w) + b.g * w),
    b: Math.round(a.b * (1 - w) + b.b * w),
  };
}

function toRgba({ r, g, b }: Rgb, alpha: number): string {
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const WHITE_RGB: Rgb = { r: 255, g: 255, b: 255 };
const GOLD_FALLBACK_RGB: Rgb = { r: 234, g: 179, b: 8 };

/**
 * 구단 데이터(KBO_TEAMS)의 대표 색상(primaryColor)·보조 색상(secondaryColor/accentColor)을
 * 읽어 중심부가 밝고 바깥쪽으로 갈수록 자연스럽게 투명해지는 후광용 CSS 변수를 생성합니다.
 */
export function resolveRetiredNumberGlowVars(teamId?: TeamId | null): Record<string, string> {
  const club = teamId ? KBO_TEAMS[teamId] : undefined;
  const rawPrimary = parseHexColor(club?.primaryColor) ?? GOLD_FALLBACK_RGB;
  const rawSecondary = parseHexColor(club?.secondaryColor);
  const rawAccent = parseHexColor(club?.accentColor);

  // 초암색 대표 컬러(예: 블랙 계열)는 구단 보조/포인트 컬러와 조화시켜 후광 시인성을 확보
  const primaryLum = relativeLuminance(rawPrimary);
  const basePrimary =
    primaryLum < 0.035 && rawAccent && relativeLuminance(rawAccent) > 0.05
      ? blendRgb(rawPrimary, rawAccent, 0.78)
      : primaryLum < 0.06
        ? blendRgb(rawPrimary, WHITE_RGB, 0.26)
        : rawPrimary;

  // 보조 색상이 지나치게 어두우면 구단 포인트 컬러 또는 대표 색상의 부드러운 톤을 보조 후광으로 사용
  const secLum = rawSecondary ? relativeLuminance(rawSecondary) : 0;
  const baseSecondary =
    rawSecondary && secLum >= 0.055
      ? rawSecondary
      : rawAccent && relativeLuminance(rawAccent) >= 0.055
        ? rawAccent
        : blendRgb(basePrimary, WHITE_RGB, 0.18);

  const brightCore = blendRgb(basePrimary, WHITE_RGB, 0.28);

  return {
    '--rn-glow-core': toRgba(brightCore, 0.68),
    '--rn-glow-primary': toRgba(basePrimary, 0.46),
    '--rn-glow-secondary': toRgba(baseSecondary, 0.26),
    '--rn-glow-rim': toRgba(brightCore, 0.42),
  };
}

interface RetiredNumberIconProps {
  teamId?: TeamId | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  alt?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg' | 'xl', string> = {
  xs: 'w-4 h-4',
  sm: 'w-6 h-6',
  md: 'w-9 h-9',
  lg: 'w-12 h-12',
  xl: 'w-16 h-16',
};

/**
 * KPB 영구결번 원형 아이콘 + 구단별 고유 색상 방사형 후광 효과 컴포넌트
 * - 원본 블랙·골드 투명 PNG의 색상/형태는 변경하지 않고 아이콘 뒤 가상 요소에만 발광 효과를 적용
 * - 아이콘 자체는 움직이거나 확대하지 않으며, CSS opacity 기반 3.6초 호흡 애니메이션 및 prefers-reduced-motion 지원
 */
export const RetiredNumberIcon: React.FC<RetiredNumberIconProps> = ({
  teamId,
  size = 'md',
  className = '',
  alt,
}) => {
  const src = resolvePublicAssetUrl(KBO_RETIRED_NUMBER_PNG_URL);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const dims = SIZE_CLASSES[size];
  const glowStyle = resolveRetiredNumberGlowVars(teamId) as React.CSSProperties;
  const clubName = teamId && KBO_TEAMS[teamId] ? KBO_TEAMS[teamId].name : 'KPB';
  const label = alt ?? `${clubName} 영구결번 아이콘`;

  if (failed) {
    return (
      <span
        className={`retired-number-icon-glow ${dims} shrink-0 ${className}`}
        style={glowStyle}
        data-testid="retired-number-icon"
        data-team-id={teamId ?? ''}
      >
        <Award className="relative z-[1] w-full h-full text-amber-400" aria-label={label} />
      </span>
    );
  }

  return (
    <span
      className={`retired-number-icon-glow ${dims} shrink-0 select-none ${className}`}
      style={glowStyle}
      data-testid="retired-number-icon"
      data-team-id={teamId ?? ''}
    >
      <img
        src={src}
        alt={label}
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => setFailed(true)}
        className="w-full h-full object-contain select-none"
      />
    </span>
  );
};
