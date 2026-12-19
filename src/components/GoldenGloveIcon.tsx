import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Award } from 'lucide-react';
import { resolvePublicAssetUrl } from '../utils/assetUrl';
import {
  getCustomAwardIconsSnapshot,
  subscribeCustomAwardIcons,
} from '../utils/customAwardIconRegistry';

/** KPB 골든글러브 트로피 투명 배경 이미지 (골든글러브 전용) */
export const KBO_GOLDEN_GLOVE_PNG_URL = '/logos/kbo_golden_glove.png?v=3';

interface GoldenGloveIconProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export const GoldenGloveIcon: React.FC<GoldenGloveIconProps> = ({
  size = 'sm',
  className = '',
}) => {
  const customAwards = useSyncExternalStore(
    subscribeCustomAwardIcons,
    getCustomAwardIconsSnapshot,
    getCustomAwardIconsSnapshot
  );
  const src = customAwards.golden_glove || resolvePublicAssetUrl(KBO_GOLDEN_GLOVE_PNG_URL);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const dims =
    size === 'xs'
      ? 'w-4 h-4'
      : size === 'lg'
      ? 'w-20 h-20'
      : size === 'md'
      ? 'w-7 h-7'
      : 'w-5 h-5';

  if (failed) {
    return <Award className={`${dims} text-amber-400 shrink-0 ${className}`} />;
  }

  return (
    <img
      src={src}
      alt="KBO 골든글러브"
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      draggable={false}
      className={`${dims} object-contain shrink-0 select-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.35)] ${className}`}
    />
  );
};
