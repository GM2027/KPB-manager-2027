import React, { useSyncExternalStore } from 'react';
import { resolvePublicAssetUrl } from '../utils/assetUrl';
import {
  getCustomAwardIconsSnapshot,
  subscribeCustomAwardIcons,
} from '../utils/customAwardIconRegistry';

export const KBO_OFFICIAL_LOGO_PNG_URL = '/logos/KPB.png';

interface KboOfficialLogoProps {
  /** 'full' renders the official KPB logo at horizontal header proportions; 'emblem' fills a square badge container */
  variant?: 'full' | 'emblem';
  className?: string;
  /** Render inside a crisp official white pill so KPB Navy (#002561) stays vivid on dark backgrounds */
  pill?: boolean;
}

/**
 * KPB 공식 로고(public/logos/KPB.png) 렌더링 컴포넌트.
 * 다크/라이트 테마 모두에서 공식 KPB 네이비(#002561) 시인성을 보장합니다.
 */
export const KboOfficialLogo: React.FC<KboOfficialLogoProps> = ({
  variant = 'emblem',
  className = '',
  pill = true,
}) => {
  const customAwards = useSyncExternalStore(
    subscribeCustomAwardIcons,
    getCustomAwardIconsSnapshot,
    getCustomAwardIconsSnapshot
  );
  const logoSrc = customAwards.league_logo || resolvePublicAssetUrl(KBO_OFFICIAL_LOGO_PNG_URL);

  if (variant === 'full') {
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 ${
          pill
            ? 'rounded-lg bg-white/95 dark:bg-white px-2 py-1 shadow-sm ring-1 ring-slate-900/10'
            : ''
        } ${className}`}
        title="KPB 공식 로고"
      >
        <img
          src={logoSrc}
          alt="KPB 공식 로고"
          className="h-7 sm:h-8 w-auto object-contain select-none"
          draggable={false}
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 overflow-hidden ${
        pill
          ? 'rounded-lg bg-white/95 dark:bg-white p-0.5 shadow-sm ring-1 ring-slate-900/15'
          : ''
      } ${className}`}
      title="KPB 공식 로고"
    >
      <img
        src={logoSrc}
        alt="KPB 공식 로고"
        className="w-full h-full object-contain select-none"
        draggable={false}
      />
    </span>
  );
};
