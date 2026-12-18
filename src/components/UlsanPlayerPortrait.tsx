import React, { useState, useSyncExternalStore } from 'react';
import { resolveUlsanPortraitUrl } from '../data/ulsanWhalesPortraits';
import {
  getCustomPatchPortraitsVersion,
  renderPlayerSilhouetteDataUrl,
  subscribeCustomPatchPortraits,
} from '../engine/playerPortraitEngine';
import { UlsanWhalesPlayer } from '../types/kbo';

/** 울산 웨일즈 소속 선수 프로필 사진 (사진이 없거나 불러오지 못하면 울산 유니폼 기본 실루엣) */
export const UlsanPlayerPortrait: React.FC<{
  player: Pick<UlsanWhalesPlayer, 'id' | 'name' | 'uniformNumber'>;
  className?: string;
}> = ({ player, className = 'w-11 h-12' }) => {
  useSyncExternalStore(
    subscribeCustomPatchPortraits,
    getCustomPatchPortraitsVersion,
    getCustomPatchPortraitsVersion
  );
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const photo = resolveUlsanPortraitUrl(player);
  const usePhoto = photo !== null && photo !== failedSrc;
  return (
    <img
      src={usePhoto ? photo : renderPlayerSilhouetteDataUrl('울산', player.uniformNumber)}
      alt={`${player.name} 선수 프로필`}
      loading="lazy"
      decoding="async"
      onError={() => usePhoto && setFailedSrc(photo)}
      className={`${className} shrink-0 object-contain object-bottom bg-transparent select-none`}
    />
  );
};
