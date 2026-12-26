import React, { useSyncExternalStore } from 'react';
import {
  APB_TEAM_META,
  JPB_TEAM_META,
  OverseasClubMeta,
  OverseasCrestMotif,
  getOverseasClubMeta,
} from '../data/overseasLeagueBranding';
import {
  applyOverseasClubVisualOverride,
  getCustomOverseasClubLogo,
  getCustomOverseasClubsVersion,
  resolveCustomOverseasClubName,
  subscribeCustomOverseasClubs,
} from '../utils/customOverseasClubRegistry';

export type MlbClubMeta = OverseasClubMeta;

export const MLB_TEAM_META: Record<string, MlbClubMeta> = APB_TEAM_META;
export const NPB_TEAM_META: Record<string, MlbClubMeta> = JPB_TEAM_META;

export function getMlbClubMeta(teamName: string): MlbClubMeta {
  return applyOverseasClubVisualOverride(
    getOverseasClubMeta(resolveCustomOverseasClubName(teamName) ?? teamName)
  );
}

/** 레거시 호환용 (외부 CDN 및 실제 NPB 로고는 더 이상 사용하지 않음) */
export function getNpbClubLogoUrls(_npbCode: string): string[] {
  return [];
}

function renderCrestMotif(motif: OverseasCrestMotif, accent: string): React.ReactNode {
  switch (motif) {
    case 'crown':
      return (
        <path
          d="M18 24 L22 14 L29 20 L32 12 L35 20 L42 14 L46 24 Z"
          fill={accent}
          fillOpacity="0.92"
        />
      );
    case 'star':
      return (
        <polygon
          points="32,10 35,17 43,17 37,22 39,29 32,25 25,29 27,22 21,17 29,17"
          fill={accent}
          fillOpacity="0.9"
        />
      );
    case 'compass':
      return (
        <g stroke={accent} strokeWidth="2" fill="none" opacity="0.9">
          <circle cx="32" cy="19" r="6" />
          <path d="M32 10 V28 M23 19 H41" strokeLinecap="round" />
        </g>
      );
    case 'bridge':
      return (
        <path
          d="M15 24 H49 M21 24 V14 M43 24 V14 M15 22 Q21 15 32 21 Q43 15 49 22"
          stroke={accent}
          strokeWidth="2.1"
          fill="none"
          strokeLinecap="round"
        />
      );
    case 'anchor':
      return (
        <g stroke={accent} strokeWidth="2.1" fill="none" strokeLinecap="round">
          <circle cx="32" cy="13" r="2.2" />
          <path d="M32 15.5 V25 M26 19 H38 M23 22 C24 26 40 26 41 22" />
        </g>
      );
    case 'wave':
      return (
        <path
          d="M16 21 Q21 14 27 20 T38 20 T48 18 M18 25 Q24 20 32 24 T46 23"
          stroke={accent}
          strokeWidth="2.2"
          fill="none"
          strokeLinecap="round"
        />
      );
    case 'wing':
      return (
        <path
          d="M15 22 C20 14 27 13 32 19 C37 13 44 14 49 22 C43 20 37 21 32 25 C27 21 21 20 15 22 Z"
          fill={accent}
          fillOpacity="0.9"
        />
      );
    case 'flame':
      return (
        <path
          d="M32 10 C37 15 39 20 36 25 C34 26 30 26 28 25 C25 20 27 15 32 10 Z"
          fill={accent}
          fillOpacity="0.9"
        />
      );
    case 'orbit':
      return (
        <g stroke={accent} strokeWidth="1.9" fill="none">
          <ellipse cx="32" cy="19" rx="13" ry="5.5" transform="rotate(-14 32 19)" />
          <circle cx="32" cy="19" r="2.8" fill={accent} />
        </g>
      );
    case 'bell':
      return (
        <path
          d="M32 11 C26 11 23 16 22 23 H42 C41 16 38 11 32 11 Z M29 24 A3 3 0 0 0 35 24"
          fill={accent}
          fillOpacity="0.9"
        />
      );
    case 'skyline':
      return (
        <path
          d="M18 25 V19 H22 V14 H27 V25 M29 25 V12 H35 V25 M37 25 V16 H42 V20 H46 V25"
          fill={accent}
          fillOpacity="0.88"
        />
      );
    case 'peak':
      return (
        <path
          d="M15 25 L26 12 L33 20 L39 14 L49 25 Z"
          fill={accent}
          fillOpacity="0.88"
        />
      );
    case 'arch':
      return (
        <path
          d="M19 25 C21 12 43 12 45 25"
          stroke={accent}
          strokeWidth="3.2"
          fill="none"
          strokeLinecap="round"
        />
      );
    case 'gear':
      return (
        <g stroke={accent} strokeWidth="2.2" fill="none">
          <circle cx="32" cy="19" r="5" />
          <path d="M32 11 V13.5 M32 24.5 V27 M24 19 H26.5 M37.5 19 H40 M26.5 13.5 L28.2 15.2 M35.8 22.8 L37.5 24.5 M37.5 13.5 L35.8 15.2 M28.2 22.8 L26.5 24.5" strokeLinecap="round" />
        </g>
      );
    case 'sun':
      return (
        <g stroke={accent} strokeWidth="2" fill="none" strokeLinecap="round">
          <circle cx="32" cy="19" r="4.5" fill={accent} />
          <path d="M32 10 V12.5 M32 25.5 V28 M23 19 H25.5 M38.5 19 H41 M25.5 12.5 L27.3 14.3 M36.7 23.7 L38.5 25.5 M38.5 12.5 L36.7 14.3 M27.3 23.7 L25.5 25.5" />
        </g>
      );
    case 'bolt':
      return (
        <polygon
          points="34,10 24,20 31,20 28,28 40,17 33,17"
          fill={accent}
          fillOpacity="0.92"
        />
      );
    case 'halo':
      return (
        <ellipse
          cx="32"
          cy="17"
          rx="12"
          ry="4.2"
          fill="none"
          stroke={accent}
          strokeWidth="2.8"
        />
      );
    case 'leaf':
      return (
        <path
          d="M32 11 C39 14 41 21 32 26 C23 21 25 14 32 11 Z M32 14 V25"
          fill={accent}
          fillOpacity="0.88"
        />
      );
    case 'stripe':
      return (
        <g stroke={accent} strokeWidth="2.4" opacity="0.88" strokeLinecap="round">
          <path d="M22 12 L22 25 M32 11 L32 25 M42 12 L42 25" />
        </g>
      );
    case 'diamond':
      return (
        <polygon
          points="32,11 41,19 32,27 23,19"
          fill="none"
          stroke={accent}
          strokeWidth="2.4"
        />
      );
    case 'circle':
      return (
        <g fill="none" stroke={accent} strokeWidth="2.2" opacity="0.9">
          <circle cx="32" cy="19" r="6.5" />
          <path d="M28 14 C30 17 30 21 28 24 M36 14 C34 17 34 21 36 24" strokeWidth="1.4" />
        </g>
      );
    case 'shield':
    default:
      return (
        <path
          d="M25 12 H39 V19 C39 23 32 26 32 26 C32 26 25 23 25 19 Z"
          fill="none"
          stroke={accent}
          strokeWidth="2.2"
        />
      );
  }
}

function renderCrestShape(
  shape: MlbClubMeta['crestShape'],
  fillUrl: string,
  strokeColor: string
): React.ReactNode {
  switch (shape) {
    case 'circle':
      return (
        <>
          <circle cx="32" cy="32" r="28" fill={fillUrl} stroke={strokeColor} strokeWidth="3" />
          <circle cx="32" cy="32" r="24" fill="none" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.2" />
        </>
      );
    case 'homeplate':
      return (
        <>
          <path
            d="M11 8 H53 V35 L32 58 L11 35 Z"
            fill={fillUrl}
            stroke={strokeColor}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M15 12 H49 V33.5 L32 52.5 L15 33.5 Z"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.22"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </>
      );
    case 'hexagon':
      return (
        <>
          <polygon
            points="32,5 56,18 56,46 32,59 8,46 8,18"
            fill={fillUrl}
            stroke={strokeColor}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <polygon
            points="32,9.5 52,20.5 52,43.5 32,54.5 12,43.5 12,20.5"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.22"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </>
      );
    case 'shield':
    default:
      return (
        <>
          <path
            d="M9 8 H55 V33 C55 47 32 59 32 59 C32 59 9 47 9 33 Z"
            fill={fillUrl}
            stroke={strokeColor}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M13 12 H51 V32 C51 43.5 32 54 32 54 C32 54 13 43.5 13 32 Z"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.22"
            strokeWidth="1.2"
          />
        </>
      );
  }
}

interface MlbTeamLogoProps {
  teamName: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export const MlbTeamLogo: React.FC<MlbTeamLogoProps> = ({ teamName, size = 'sm' }) => {
  useSyncExternalStore(
    subscribeCustomOverseasClubs,
    getCustomOverseasClubsVersion,
    getCustomOverseasClubsVersion
  );
  const meta = getMlbClubMeta(teamName);
  const customLogo = getCustomOverseasClubLogo(meta.englishName);
  const dims =
    size === 'lg'
      ? 'w-11 h-11'
      : size === 'md'
      ? 'w-8 h-8'
      : size === 'sm'
      ? 'w-6 h-6'
      : 'w-5 h-5';

  if (customLogo) {
    return (
      <div
        className={`${dims} shrink-0 flex items-center justify-center select-none`}
        title={`${meta.koreanName} (${meta.englishName} · ${meta.league})`}
      >
        <img
          src={customLogo}
          alt={`${meta.league} ${meta.koreanName}`}
          className="w-full h-full object-contain drop-shadow-sm"
          draggable={false}
        />
      </div>
    );
  }

  const safeId = meta.abbr.replace(/[^A-Za-z0-9]/g, '') || 'OVS';
  const uid = `ov-crest-${meta.league}-${safeId}`;
  const accentStroke = meta.secondaryColor === '#000000' || meta.secondaryColor === '#111827'
    ? '#E2E8F0'
    : meta.secondaryColor;

  return (
    <div
      className={`${dims} shrink-0 flex items-center justify-center select-none`}
      title={`${meta.koreanName} (${meta.englishName} · ${meta.league})`}
      aria-label={`${meta.league} ${meta.koreanName}`}
    >
      <svg viewBox="0 0 64 64" className="w-full h-full drop-shadow-sm" role="img" aria-hidden="true">
        <defs>
          <linearGradient id={uid} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={meta.primaryColor} />
            <stop offset="100%" stopColor={meta.secondaryColor} />
          </linearGradient>
        </defs>
        {renderCrestShape(meta.crestShape, `url(#${uid})`, accentStroke)}
        {renderCrestMotif(meta.motif, '#F8FAFC')}
        <text
          x="32"
          y="46"
          textAnchor="middle"
          fill="#FFFFFF"
          stroke="#0F172A"
          strokeWidth="2.4"
          paintOrder="stroke"
          fontSize={meta.abbr.length >= 3 ? '15.5' : '18.5'}
          fontWeight="900"
          letterSpacing="0.5"
          fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
        >
          {meta.abbr}
        </text>
      </svg>
    </div>
  );
};

interface OverseasLeagueLogoProps {
  league: 'APB' | 'JPB' | 'MLB' | 'NPB';
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

/** APB(북미 프로야구) / JPB(일본 프로야구) 가상 리그 공식 엠블럼 */
export const OverseasLeagueLogo: React.FC<OverseasLeagueLogoProps> = ({ league, size = 'sm' }) => {
  const isJpb = league === 'JPB' || league === 'NPB';
  const code = isJpb ? 'JPB' : 'APB';
  const title = isJpb ? 'JPB 일본 프로야구' : 'APB 북미 프로야구';
  const dims =
    size === 'lg'
      ? 'w-11 h-11'
      : size === 'md'
      ? 'w-8 h-8'
      : size === 'sm'
      ? 'w-6 h-6'
      : 'w-5 h-5';

  return (
    <div className={`${dims} shrink-0 flex items-center justify-center select-none`} title={title} aria-label={title}>
      <svg viewBox="0 0 64 64" className="w-full h-full" role="img" aria-hidden="true">
        <rect
          x="4"
          y="10"
          width="56"
          height="44"
          rx="10"
          fill={isJpb ? '#0F172A' : '#102A54'}
          stroke={isJpb ? '#F59E0B' : '#E11D48'}
          strokeWidth="3"
        />
        <path
          d={isJpb ? 'M32 10 H50 A10 10 0 0 1 60 20 V44 A10 10 0 0 1 50 54 H32 Z' : 'M34 10 H50 A10 10 0 0 1 60 20 V44 A10 10 0 0 1 50 54 H34 Z'}
          fill={isJpb ? '#B91C1C' : '#BE123C'}
          fillOpacity="0.9"
        />
        <circle cx="32" cy="23" r="6" fill="#FFFFFF" />
        <path d="M28.5 19 C30.5 21.5 30.5 24.5 28.5 27 M35.5 19 C33.5 21.5 33.5 24.5 35.5 27" stroke={isJpb ? '#B91C1C' : '#102A54'} strokeWidth="1.4" fill="none" />
        <text
          x="32"
          y="46"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="15"
          fontWeight="900"
          letterSpacing="1"
          fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
        >
          {code}
        </text>
      </svg>
    </div>
  );
};
