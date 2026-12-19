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

/**
 * KPB 명예의 전당(HALL OF FAME) 영구결번 유니폼 렌더러
 * - 업로드된 공식 크림·네이비·골드 HALL OF FAME 유니폼 PNG 위에 KPB_Retired_Legends 폰트로 등번호와 선수명을 자수 스타일로 합성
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
            <stop offset="0%" stopColor="#1B325E" />
            <stop offset="52%" stopColor="#0E2044" />
            <stop offset="100%" stopColor="#091530" />
          </linearGradient>
          <linearGradient id={`hof-gold-trim-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F5D97E" />
            <stop offset="50%" stopColor="#C8962E" />
            <stop offset="100%" stopColor="#9C6F1C" />
          </linearGradient>
          <filter id={`hof-stitch-shadow-${uid}`} x="-18%" y="-18%" width="136%" height="136%">
            <feDropShadow dx="0" dy="0.9" stdDeviation="0.65" floodColor="#091124" floodOpacity="0.32" />
          </filter>
        </defs>

        {/* 선수명 (HALL OF FAME 자수 하단 크림 등판 상단) */}
        <text
          x="50"
          y="33.5"
          textAnchor="middle"
          fill="#102244"
          stroke="rgba(247,242,226,0.88)"
          strokeWidth="0.9"
          paintOrder="stroke"
          fontSize={nameFontSize}
          fontWeight="900"
          letterSpacing={isLatinOnly ? '0.9' : '1.1'}
          className="font-retired-legends"
          filter={`url(#hof-stitch-shadow-${uid})`}
        >
          {displayName}
        </text>

        {/* 영구결번 등번호 (KPB_Retired_Legends 전용 폰트 · 네이비 + 골드 테두리 자수) */}
        <text
          x="50"
          y="67"
          textAnchor="middle"
          fill={`url(#hof-num-fill-${uid})`}
          stroke={`url(#hof-gold-trim-${uid})`}
          strokeWidth="1.9"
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
