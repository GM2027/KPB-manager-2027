/**
 * ZIP 로스터 패치용 우승 트로피 · 골든글러브 · 올스타 · 업적 · MVP · 신인왕 · 리그 로고 커스텀 아이콘 레지스트리
 * - awards/*, icons/*, badges/*, trophies/*, logos/* 경로에서 자동 인식
 * - 모든 아이콘 컴포넌트가 useSyncExternalStore로 구독하여 패치 적용·해제 시 즉시 리렌더링됩니다.
 */

export type AwardIconKey =
  | 'trophy'
  | 'golden_glove'
  | 'allstar'
  | 'achievement'
  | 'mvp'
  | 'roy'
  | 'league_logo';

export type CustomAwardIconMap = Partial<Record<AwardIconKey, string>>;

export const AWARD_ICON_KEYS: readonly AwardIconKey[] = [
  'trophy',
  'golden_glove',
  'allstar',
  'achievement',
  'mvp',
  'roy',
  'league_logo',
] as const;

export const AWARD_ICON_EXPORT_FILENAMES: Record<AwardIconKey, string> = {
  trophy: 'kbo_korean_series_trophy',
  golden_glove: 'kbo_golden_glove',
  allstar: 'kbo_allstar_badge',
  achievement: 'club_achievement_badge',
  mvp: 'kbo_mvp_trophy',
  roy: 'kbo_roy_trophy',
  league_logo: 'KPB',
};

const AWARD_ICON_ALIAS_MAP: Record<string, AwardIconKey> = {
  // 우승 트로피
  trophy: 'trophy',
  kbo_korean_series_trophy: 'trophy',
  korean_series_trophy: 'trophy',
  ks_trophy: 'trophy',
  champion_trophy: 'trophy',
  championship_trophy: 'trophy',
  championship: 'trophy',
  korean_series: 'trophy',
  우승트로피: 'trophy',
  트로피: 'trophy',
  한국시리즈트로피: 'trophy',
  통합우승트로피: 'trophy',

  // 골든글러브
  golden_glove: 'golden_glove',
  goldenglove: 'golden_glove',
  kbo_golden_glove: 'golden_glove',
  gg: 'golden_glove',
  gg_trophy: 'golden_glove',
  골든글러브: 'golden_glove',
  골글: 'golden_glove',

  // 올스타
  allstar: 'allstar',
  all_star: 'allstar',
  kbo_allstar_badge: 'allstar',
  allstar_badge: 'allstar',
  allstar_logo: 'allstar',
  all_star_badge: 'allstar',
  올스타: 'allstar',
  올스타배지: 'allstar',
  올스타전: 'allstar',
  올스타로고: 'allstar',

  // 업적
  achievement: 'achievement',
  achievements: 'achievement',
  club_achievement_badge: 'achievement',
  achievement_badge: 'achievement',
  club_achievement: 'achievement',
  업적: 'achievement',
  구단업적: 'achievement',
  업적배지: 'achievement',
  구단업적배지: 'achievement',

  // MVP
  mvp: 'mvp',
  kbo_mvp_trophy: 'mvp',
  mvp_trophy: 'mvp',
  mvp_award: 'mvp',
  season_mvp: 'mvp',
  정규시즌mvp: 'mvp',
  시즌mvp: 'mvp',

  // 신인왕
  roy: 'roy',
  rookie: 'roy',
  rookie_of_the_year: 'roy',
  kbo_roy_trophy: 'roy',
  roy_trophy: 'roy',
  rookie_trophy: 'roy',
  신인왕: 'roy',
  신인상: 'roy',
  신인왕트로피: 'roy',

  // 리그 공식 로고
  league_logo: 'league_logo',
  league: 'league_logo',
  kbo: 'league_logo',
  kpb: 'league_logo',
  kbo_logo: 'league_logo',
  kpb_logo: 'league_logo',
  official_logo: 'league_logo',
  리그로고: 'league_logo',
  공식로고: 'league_logo',
};

let activeCustomAwardIcons: CustomAwardIconMap = {};
const listeners = new Set<() => void>();

function normalizeAwardStem(raw: string): string {
  return raw
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[\s-]+/g, '_');
}

export function resolveAwardIconKey(filePathOrStem: string): AwardIconKey | null {
  if (!filePathOrStem) return null;
  const base = filePathOrStem.split('/').pop() ?? filePathOrStem;
  const norm = normalizeAwardStem(base);
  if (!norm) return null;
  if (AWARD_ICON_ALIAS_MAP[norm]) return AWARD_ICON_ALIAS_MAP[norm];
  const compact = norm.replace(/_/g, '');
  if (AWARD_ICON_ALIAS_MAP[compact]) return AWARD_ICON_ALIAS_MAP[compact];
  return null;
}

export function isAwardIconAssetPath(entryPath: string): boolean {
  const lower = entryPath.replace(/\\/g, '/').toLowerCase();
  const inDedicatedDir =
    lower.startsWith('awards/') ||
    lower.includes('/awards/') ||
    lower.startsWith('icons/') ||
    lower.includes('/icons/') ||
    lower.startsWith('badges/') ||
    lower.includes('/badges/') ||
    lower.startsWith('trophies/') ||
    lower.includes('/trophies/');
  if (inDedicatedDir) {
    return resolveAwardIconKey(entryPath) !== null;
  }
  const inLogosDir = lower.startsWith('logos/') || lower.includes('/logos/');
  if (inLogosDir) {
    return resolveAwardIconKey(entryPath) !== null;
  }
  // 루트에 직접 넣은 표준 파일명(kbo_golden_glove.png 등)도 자동 인식
  if (!lower.includes('/')) {
    return resolveAwardIconKey(entryPath) !== null;
  }
  return false;
}

function shallowEqualAwardIcons(a: CustomAwardIconMap, b: CustomAwardIconMap): boolean {
  const keysA = Object.keys(a) as AwardIconKey[];
  const keysB = Object.keys(b) as AwardIconKey[];
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    if (a[k] !== b[k]) return false;
  }
  return true;
}

export function setActiveCustomAwardIcons(icons?: CustomAwardIconMap | null): void {
  const next: CustomAwardIconMap = {};
  if (icons) {
    for (const key of AWARD_ICON_KEYS) {
      const val = icons[key];
      if (typeof val === 'string' && val.trim().length > 0) {
        next[key] = val.trim();
      }
    }
  }
  if (shallowEqualAwardIcons(activeCustomAwardIcons, next)) return;
  activeCustomAwardIcons = next;
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  }
}

export function getCustomAwardIconsSnapshot(): CustomAwardIconMap {
  return activeCustomAwardIcons;
}

export function getCustomAwardIcon(key: AwardIconKey): string | undefined {
  return activeCustomAwardIcons[key];
}

export function subscribeCustomAwardIcons(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function countCustomAwardIcons(icons?: CustomAwardIconMap | null): number {
  if (!icons) return 0;
  let count = 0;
  for (const key of AWARD_ICON_KEYS) {
    const val = icons[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      count += 1;
    }
  }
  return count;
}
