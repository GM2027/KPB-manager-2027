import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Crown, Shield, Star, Trophy } from 'lucide-react';
import { resolvePublicAssetUrl } from '../utils/assetUrl';
import {
  getCustomAwardIconsSnapshot,
  subscribeCustomAwardIcons,
} from '../utils/customAwardIconRegistry';

/** KPB 정규시즌 MVP 트로피 투명 배경 아이콘 이미지 */
export const KBO_MVP_TROPHY_PNG_URL = '/logos/kbo_mvp_trophy.png?v=3';

/** KPB 신인왕 트로피 투명 배경 아이콘 이미지 */
export const KBO_ROY_TROPHY_PNG_URL = '/logos/kbo_roy_trophy.png?v=3';

/** KBO 올스타 배지 로고 (투명 배경) */
export const KBO_ALLSTAR_BADGE_PNG_URL = '/logos/kbo_allstar_badge.png';

/** 구단 업적 배지 로고 (금빛 트로피·야구공 · 투명 배경) */
export const CLUB_ACHIEVEMENT_BADGE_PNG_URL = '/logos/club_achievement_badge.png';

interface BadgeIconProps {
  className?: string;
}

/** KBO 올스타 배지 아이콘 (이미지 로드 실패 시 별 아이콘) */
export const KboAllStarBadgeIcon: React.FC<BadgeIconProps> = ({ className = 'w-7 h-7' }) => {
  const customAwards = useSyncExternalStore(
    subscribeCustomAwardIcons,
    getCustomAwardIconsSnapshot,
    getCustomAwardIconsSnapshot
  );
  const src = customAwards.allstar || resolvePublicAssetUrl(KBO_ALLSTAR_BADGE_PNG_URL);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  if (failed) return <Star className={`${className} text-amber-300 fill-amber-300/40`} />;
  return (
    <img
      src={src}
      alt="KBO 올스타"
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      draggable={false}
      data-testid="kbo-allstar-badge-icon"
      className={`${className} object-contain shrink-0 select-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.38)]`}
    />
  );
};

/** 구단 업적 배지 아이콘 (이미지 로드 실패 시 방패 아이콘) */
export const ClubAchievementBadgeIcon: React.FC<BadgeIconProps> = ({ className = 'w-7 h-7' }) => {
  const customAwards = useSyncExternalStore(
    subscribeCustomAwardIcons,
    getCustomAwardIconsSnapshot,
    getCustomAwardIconsSnapshot
  );
  const src = customAwards.achievement || resolvePublicAssetUrl(CLUB_ACHIEVEMENT_BADGE_PNG_URL);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  if (failed) return <Shield className={`${className} text-emerald-400 fill-emerald-400/20`} />;
  return (
    <img
      src={src}
      alt="구단 업적"
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      draggable={false}
      data-testid="club-achievement-badge-icon"
      className={`${className} object-contain shrink-0 select-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.38)]`}
    />
  );
};

interface AwardTrophyIconProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const TROPHY_SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'w-4 h-4',
  sm: 'w-5 h-5',
  md: 'w-7 h-7',
  lg: 'w-20 h-20',
};

export const KboMvpTrophyIcon: React.FC<AwardTrophyIconProps> = ({
  size = 'sm',
  className = '',
}) => {
  const customAwards = useSyncExternalStore(
    subscribeCustomAwardIcons,
    getCustomAwardIconsSnapshot,
    getCustomAwardIconsSnapshot
  );
  const src = customAwards.mvp || resolvePublicAssetUrl(KBO_MVP_TROPHY_PNG_URL);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  const dims = TROPHY_SIZE_CLASSES[size];

  if (failed) {
    return <Trophy className={`${dims} text-amber-400 shrink-0 ${className}`} />;
  }

  return (
    <img
      src={src}
      alt="KBO MVP 트로피"
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      draggable={false}
      data-testid="kbo-mvp-trophy-icon"
      className={`${dims} object-contain shrink-0 select-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.38)] ${className}`}
    />
  );
};

export const KboRoyTrophyIcon: React.FC<AwardTrophyIconProps> = ({
  size = 'sm',
  className = '',
}) => {
  const customAwards = useSyncExternalStore(
    subscribeCustomAwardIcons,
    getCustomAwardIconsSnapshot,
    getCustomAwardIconsSnapshot
  );
  const src = customAwards.roy || resolvePublicAssetUrl(KBO_ROY_TROPHY_PNG_URL);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);
  const dims = TROPHY_SIZE_CLASSES[size];

  if (failed) {
    return <Crown className={`${dims} text-sky-400 shrink-0 ${className}`} />;
  }

  return (
    <img
      src={src}
      alt="KBO 신인왕 트로피"
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      draggable={false}
      data-testid="kbo-roy-trophy-icon"
      className={`${dims} object-contain shrink-0 select-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.38)] ${className}`}
    />
  );
};
