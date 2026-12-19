import React, { useId } from 'react';
import { KBO_TEAMS } from '../data/kboTeams';
import type { TeamId } from '../types/kbo';
import { resolvePublicAssetUrl } from '../utils/assetUrl';

export interface RetiredNumberJerseyProps {
  teamId: TeamId;
  number: number;
  playerName: string;
  selected?: boolean;
  size?: 'card' | 'ceremony';
  className?: string;
}

const JERSEY_ASSET_URL = resolvePublicAssetUrl('/logos/retired_number_jersey.png');

function parseHexRgb(hex: string): [number, number, number] | null {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    if ([r, g, b].every(Number.isFinite)) return [r, g, b];
  } else if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if ([r, g, b].every(Number.isFinite)) return [r, g, b];
  }
  return null;
}

function shadeHex(hex: string, factor: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return hex;
  const toByte = (v: number) => Math.max(0, Math.min(255, Math.round(v * factor)));
  const [r, g, b] = rgb.map(toByte);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function relativeLuminance(hex: string): number {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 0.5;
  const [r, g, b] = rgb.map((v) => v / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * KPB 명예의 전당(HALL OF FAME) 영구결번 유니폼 렌더러
 * - 공식 크림·네이비·골드 HALL OF FAME 유니폼 PNG 상단 중앙에 구단 고유 색상과 KPB_Retired_Legends 폰트로 선수명·등번호 합성
 */
export const RetiredNumberJersey: React.FC<RetiredNumberJerseyProps> = ({
  teamId,
  number,
  playerName,
  selected = false,
  size = 'card',
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const club = KBO_TEAMS[teamId];
  const primary = club.primaryColor || '#102244';
  const secondary = club.secondaryColor || '#0A1430';
  const rawAccent = club.accentColor || '#C8962E';
  // 크림 유니폼 위에서 너무 밝아 묻히는 보조색(예: KIA #F2F2F2)은 구단 보조 어두운 색(secondary)으로 테두리 보정
  const trimColor = relativeLuminance(rawAccent) > 0.76 ? secondary : rawAccent;
  const primaryTop = shadeHex(primary, 1.08);
  const primaryBottom = shadeHex(primary, 0.8);

  const numberStr = String(number);
  const cleanName = (playerName ?? '').trim();
  const isLatinOnly = /^[A-Za-z0-9.\-\s]+$/.test(cleanName);
  const displayName = isLatinOnly ? cleanName.toUpperCase() : cleanName;

  const nameFontSize = isLatinOnly
    ? displayName.length >= 11
      ? 6.1
      : displayName.length >= 8
        ? 7.2
        : 8.2
    : displayName.length >= 5
      ? 6.4
      : displayName.length === 4
        ? 7.3
        : 8.4;

  const numberFontSize =
    numberStr.length >= 3 ? 23 : numberStr.length === 2 ? 31 : 33;

  const sizeClass =
    size === 'ceremony'
      ? 'w-44 h-44 sm:w-52 sm:h-52'
      : 'w-28 h-28 sm:w-32 sm:h-32';

  const shadowClass =
    size === 'ceremony'
      ? 'drop-shadow-[0_18px_36px_rgba(250,204,21,0.34)]'
      : selected
        ? 'drop-shadow-[0_12px_22px_rgba(250,204,21,0.32)]'
        : 'drop-shadow-[0_10px_18px_rgba(0,0,0,0.62)]';

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${sizeClass} ${shadowClass} ${className}`}
      role="img"
      aria-label={`${club.shortName} 영구결번 ${number}번 ${cleanName} 유니폼`}
    >
      {selected && size === 'card' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 rounded-xl border border-amber-300/70 shadow-[0_0_20px_rgba(250,204,21,0.22)]"
        />
      )}

      <img
        src={JERSEY_ASSET_URL}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="w-full h-full object-contain pointer-events-none"
      />

      <svg
        viewBox="0 0 100 100"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
      >
        <defs>
          <linearGradient id={`hof-num-fill-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={primaryTop} />
            <stop offset="58%" stopColor={primary} />
            <stop offset="100%" stopColor={primaryBottom} />
          </linearGradient>
          <filter id={`hof-stitch-shadow-${uid}`} x="-18%" y="-18%" width="136%" height="136%">
            <feDropShadow dx="0" dy="0.85" stdDeviation="0.6" floodColor="#091124" floodOpacity="0.28" />
          </filter>
        </defs>

        {/* 선수명 (HALL OF FAME 자수 바로 아래 · 구단 고유 대표 색상) */}
        <text
          x="50"
          y="27.5"
          textAnchor="middle"
          fill={primary}
          stroke="rgba(247,242,226,0.9)"
          strokeWidth="0.95"
          paintOrder="stroke"
          fontSize={nameFontSize}
          fontWeight="900"
          letterSpacing={isLatinOnly ? '0.9' : '1.1'}
          className="font-retired-legends"
          filter={`url(#hof-stitch-shadow-${uid})`}
        >
          {displayName}
        </text>

        {/* 영구결번 등번호 (KPB_Retired_Legends 폰트 · 구단 고유 대표/보조 색상 자수) */}
        <text
          x="50"
          y="57.5"
          textAnchor="middle"
          fill={`url(#hof-num-fill-${uid})`}
          stroke={trimColor}
          strokeWidth="1.65"
          strokeLinejoin="round"
          paintOrder="stroke"
          fontSize={numberFontSize}
          fontWeight="700"
          letterSpacing={numberStr.length >= 2 ? '1.1' : '0'}
          className="font-retired-legends"
          filter={`url(#hof-stitch-shadow-${uid})`}
        >
          {numberStr}
        </text>
      </svg>
    </div>
  );
};
