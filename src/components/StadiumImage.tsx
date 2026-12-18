import React, { useEffect, useMemo, useState } from 'react';
import { Building2 } from 'lucide-react';
import { KBO_TEAMS } from '../data/kboTeams';
import { TeamId } from '../types/kbo';
import { resolvePublicAssetUrl } from '../utils/assetUrl';
import {
  getCustomStadiumImageOverride,
  subscribeCustomStadiumImages,
} from '../utils/customStadiumImageRegistry';

const loadedStadiumImageUrls = new Set<string>();
const failedStadiumImageUrls = new Set<string>();

/** 기존 세이브에 저장된 구형 10개 구단 .webp 경로를 신규 가상 스타디움 .jpg 경로로 자동 보정 */
const LEGACY_CLUB_STADIUM_WEBP_RE =
  /^(\/stadiums\/(?:lg|doosan|hanwha|samsung|kia|ssg|kt|lotte|nc|kiwoom)\/(?:existing|new-[123]))\.webp(\?.*)?$/i;

export function normalizeStadiumImagePath(rawPath: string): string {
  const trimmed = rawPath.trim();
  const m = trimmed.match(LEGACY_CLUB_STADIUM_WEBP_RE);
  if (m) return `${m[1]}.jpg${m[2] ?? ''}`;
  return trimmed;
}

export interface StadiumImageProps {
  imagePath?: string | null;
  stadiumName: string;
  teamId?: TeamId;
  stadiumType?: string;
  className?: string;
  aspectClassName?: string;
  priority?: boolean;
}

/**
 * 스타디움 정적 이미지 렌더러
 * - resolvePublicAssetUrl 경유로 로컬/GitHub Pages 경로 자동 호환
 * - 브라우저 내 로드/실패 URL 캐싱 및 loading="lazy" 적용
 * - 이미지 누락/실패 시 구단 대표 색상 기반 플레이스홀더 표시
 */
export const StadiumImage: React.FC<StadiumImageProps> = React.memo(
  ({
    imagePath,
    stadiumName,
    teamId,
    stadiumType,
    className = '',
    aspectClassName = 'h-52 sm:h-64',
    priority = false,
  }) => {
    const [patchRevision, setPatchRevision] = useState(0);
    useEffect(() => subscribeCustomStadiumImages(() => setPatchRevision((v) => v + 1)), []);

    const normalizedPath = useMemo(() => {
      if (!imagePath || !imagePath.trim()) return '';
      return normalizeStadiumImagePath(imagePath);
    }, [imagePath]);

    const customOverrideUrl = useMemo(
      () => getCustomStadiumImageOverride(normalizedPath, teamId),
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [normalizedPath, teamId, patchRevision]
    );

    const resolvedUrl = useMemo(() => {
      if (customOverrideUrl) return customOverrideUrl;
      if (!normalizedPath) return '';
      return resolvePublicAssetUrl(normalizedPath);
    }, [customOverrideUrl, normalizedPath]);
    const isFullBleedPhoto = Boolean(customOverrideUrl) || /\.jpe?g(\?.*)?$/i.test(normalizedPath);

    const [failed, setFailed] = useState<boolean>(
      () => !resolvedUrl || failedStadiumImageUrls.has(resolvedUrl)
    );
    const [loaded, setLoaded] = useState<boolean>(
      () => Boolean(resolvedUrl && loadedStadiumImageUrls.has(resolvedUrl))
    );

    useEffect(() => {
      if (!resolvedUrl) {
        setFailed(true);
        setLoaded(false);
        return;
      }
      setFailed(failedStadiumImageUrls.has(resolvedUrl));
      setLoaded(loadedStadiumImageUrls.has(resolvedUrl));
    }, [resolvedUrl]);

    const team = teamId ? KBO_TEAMS[teamId] : undefined;
    const primary = team?.primaryColor ?? '#1E293B';
    const secondary = team?.secondaryColor ?? '#475569';

    if (failed || !resolvedUrl) {
      return (
        <div
          className={`relative w-full ${aspectClassName} rounded-xl overflow-hidden flex flex-col items-center justify-center border border-slate-200 dark:border-slate-700/80 select-none ${className}`}
          style={{
            background: `radial-gradient(circle at 50% 35%, ${primary}38 0%, ${secondary}22 55%, rgba(15,23,42,0.92) 100%)`,
          }}
          role="img"
          aria-label={`${stadiumName} 구장 기본 플레이스홀더`}
        >
          <svg
            viewBox="0 0 240 120"
            className="w-40 h-20 opacity-45 mb-2"
            fill="none"
            aria-hidden="true"
          >
            <ellipse cx="120" cy="72" rx="96" ry="34" stroke="white" strokeWidth="2.5" strokeDasharray="5 4" />
            <path d="M52 72 Q120 18 188 72" stroke="white" strokeWidth="3" fill="none" />
            <polygon points="120,88 134,74 120,60 106,74" stroke="white" strokeWidth="2" fill="rgba(255,255,255,0.12)" />
          </svg>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-950/75 border border-white/15 text-white text-xs font-bold">
            <Building2 className="w-3.5 h-3.5 text-amber-300" />
            <span>{stadiumName}</span>
          </div>
          {stadiumType && (
            <span className="mt-1 text-[10px] font-semibold text-slate-300">{stadiumType}</span>
          )}
        </div>
      );
    }

    return (
      <div
        className={`relative w-full ${aspectClassName} rounded-xl overflow-hidden flex items-center justify-center border border-slate-200/80 dark:border-slate-700/80 ${className}`}
        style={{
          background: `radial-gradient(circle at 50% 42%, ${primary}28 0%, rgba(15,23,42,0.88) 72%, #090D16 100%)`,
        }}
      >
        {!loaded && (
          <div className="absolute inset-0 animate-pulse bg-slate-800/40 flex items-center justify-center">
            <Building2 className="w-7 h-7 text-slate-400/60" />
          </div>
        )}
        <img
          src={resolvedUrl}
          alt={stadiumName}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => {
            loadedStadiumImageUrls.add(resolvedUrl);
            setLoaded(true);
          }}
          onError={() => {
            failedStadiumImageUrls.add(resolvedUrl);
            setFailed(true);
          }}
          className={`w-full h-full ${
            isFullBleedPhoto
              ? 'object-cover object-center'
              : 'object-contain p-2 drop-shadow-[0_12px_24px_rgba(0,0,0,0.55)]'
          } transition-opacity duration-300 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>
    );
  }
);

StadiumImage.displayName = 'StadiumImage';
