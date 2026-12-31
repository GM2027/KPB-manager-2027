import { EXPANSION_REGION_PROFILES } from '../data/expansionRegionsData';
import { KBO_STADIUM_SPEC_LIMITS, sanitizeStadiumDimensionsInput } from '../data/stadiumCatalog';
import { FUTURES_TEAMS_META, KBO_TEAMS, TEAM_COORDS } from '../data/kboTeams';
import { CLUB_UNIFORM_PALETTES } from '../data/playerPortraitRegistry';
import { REAL_KBO_UNIFORM_SPECS, TEAM_UI_THEMES } from '../data/realKboHistories';
import { TEAM_ACCENT_HEX } from '../engine/newsVisualEngine';
import { ExpansionClubProfile } from '../types/kbo';
import { syncBrandingGuardWithActiveTeams } from './brandingTextGuard';
import {
  buildDefaultExpansionLogoDataUrl,
  getContrastTextHex,
  hexToRgbTriplet,
  relativeLuminanceHex,
  setActiveExpansionProfileInternal,
} from './expansionClubRegistry';

const DEFAULT_EXPANSION_TEAM_INFO = structuredClone(KBO_TEAMS['신생']);
const DEFAULT_EXPANSION_UI_THEME = structuredClone(TEAM_UI_THEMES['신생']);
const DEFAULT_EXPANSION_UNIFORM_PALETTE = structuredClone(CLUB_UNIFORM_PALETTES['신생']);
const DEFAULT_EXPANSION_UNIFORM_SPEC = structuredClone(REAL_KBO_UNIFORM_SPECS['신생']);
const DEFAULT_EXPANSION_FUTURES_META = structuredClone(FUTURES_TEAMS_META['신생']);
const DEFAULT_EXPANSION_COORDS: [number, number] = [...TEAM_COORDS['신생']];
const DEFAULT_EXPANSION_ACCENT_HEX = TEAM_ACCENT_HEX['신생'];

/**
 * 현재 활성 창단 구단 프로필을 전역 KBO_TEAMS['신생'], TEAM_UI_THEMES['신생'],
 * CLUB_UNIFORM_PALETTES['신생'], FUTURES_TEAMS_META['신생'], TEAM_COORDS['신생']에 실시간 동기화합니다.
 * - 구단명, 약칭, 연고지, 모기업, 대표 색상, 로고, 유니폼, 홈구장이 앱 전역 60+ 파일에 즉시 반영됩니다.
 * - 일반 10구단 모드로 전환 시 null을 전달하면 전역 테마·유니폼·퓨처스 메타까지 깔끔히 기본값으로 초기화됩니다.
 */
export function syncExpansionClubIdentity(profile: ExpansionClubProfile | null | undefined): void {
  const nameKey = () => {
    const t = KBO_TEAMS['신생'];
    return [t.name, t.shortName, t.stadium].join('|');
  };
  const before = nameKey();
  applyExpansionClubIdentity(profile);
  // 화면 구단명 치환 규칙이 바뀐 창단 구단명을 보호하도록 다시 맞춤
  if (nameKey() !== before) syncBrandingGuardWithActiveTeams();
}

function applyExpansionClubIdentity(profile: ExpansionClubProfile | null | undefined): void {
  if (!profile) {
    Object.assign(KBO_TEAMS['신생'], structuredClone(DEFAULT_EXPANSION_TEAM_INFO));
    Object.assign(TEAM_UI_THEMES['신생'], structuredClone(DEFAULT_EXPANSION_UI_THEME));
    delete TEAM_UI_THEMES['신생'].onPrimaryDark;
    Object.assign(CLUB_UNIFORM_PALETTES['신생'], structuredClone(DEFAULT_EXPANSION_UNIFORM_PALETTE));
    Object.assign(REAL_KBO_UNIFORM_SPECS['신생'], structuredClone(DEFAULT_EXPANSION_UNIFORM_SPEC));
    Object.assign(FUTURES_TEAMS_META['신생'], structuredClone(DEFAULT_EXPANSION_FUTURES_META));
    TEAM_COORDS['신생'] = [...DEFAULT_EXPANSION_COORDS];
    TEAM_ACCENT_HEX['신생'] = DEFAULT_EXPANSION_ACCENT_HEX;
    setActiveExpansionProfileInternal(null);
    return;
  }

  const region = EXPANSION_REGION_PROFILES[profile.regionId] ?? EXPANSION_REGION_PROFILES['기타'];
  const primary = profile.primaryColor || '#0EA5E9';
  const secondary = profile.secondaryColor || '#0F172A';
  const accent = profile.accentColor || '#F59E0B';
  const rgbComma = hexToRgbTriplet(primary, '14 165 233').replace(/\s+/g, ', ');
  const accentRgbComma = hexToRgbTriplet(accent, '245 158 11').replace(/\s+/g, ', ');
  const defaultMainLogo = buildDefaultExpansionLogoDataUrl(profile, 'main');
  const mainLogo = profile.assets?.mainLogoUrl?.trim() || defaultMainLogo;

  // 1. KBO_TEAMS['신생'] 실시간 동기화
  const dims = sanitizeStadiumDimensionsInput({
    leftM: profile.stadiumDimensions?.leftM ?? 99,
    centerM: profile.stadiumDimensions?.centerM ?? 122,
    rightM: profile.stadiumDimensions?.rightM ?? 99,
    fenceHeightM: profile.stadiumDimensions?.fenceHeightM ?? 3.2,
  });
  const avgDist = (dims.leftM + dims.centerM + dims.rightM) / 3;
  const computedParkFactor = Number(
    Math.max(0.88, Math.min(1.14, 1.0 + (106 - avgDist) * 0.015 - (dims.fenceHeightM - 3) * 0.015)).toFixed(2)
  );
  Object.assign(KBO_TEAMS['신생'], {
    id: '신생',
    name: profile.name.trim() || '제11구단 신생 클럽',
    shortName: profile.shortName.trim() || '신생',
    city: profile.cityLabel || region.name,
    stadium: profile.stadiumName.trim() || region.defaultStadiumName,
    capacity: Math.max(
      KBO_STADIUM_SPEC_LIMITS.leagueCapacity.min,
      Math.min(
        KBO_STADIUM_SPEC_LIMITS.leagueCapacity.max,
        Math.round(profile.stadiumCapacity || region.defaultStadiumCapacity)
      )
    ),
    parkFactor: computedParkFactor,
    basePopularity: Math.round(region.potentialFandomScore * 0.85),
    ticketDemandMultiplier: region.ticketRevenueMult,
    ticketPriceAvg: Math.round(17000 + region.marketSizeScore * 35),
    operatingCostPerSeriesBillion: 1.75,
    primaryColor: primary,
    secondaryColor: secondary,
    accentColor: accent,
    emblemCode: (profile.shortName || 'EX').slice(0, 3).toUpperCase(),
    logoUrls: [mainLogo],
    prevRank2025: 11,
  });

  // 2. TEAM_UI_THEMES['신생'] 실시간 동기화
  // 어두운 테마 버튼 색: 메인 컬러가 어두운 배경에서도 잘 보이면 메인 컬러 그대로, 너무 어두우면 포인트 컬러(더 밝은 쪽)
  const primaryLum = relativeLuminanceHex(primary);
  const accentLum = relativeLuminanceHex(accent);
  const useAccentInDark = primaryLum < 0.12 && accentLum > primaryLum;
  const darkButton = useAccentInDark ? accent : primary;
  Object.assign(TEAM_UI_THEMES['신생'], {
    teamId: '신생',
    primaryLight: primary,
    primaryDark: darkButton,
    secondary,
    onPrimary: getContrastTextHex(primary),
    onPrimaryDark: getContrastTextHex(darkButton),
    rgbLight: rgbComma,
    rgbDark: useAccentInDark ? accentRgbComma : rgbComma,
    bannerFrom: primary,
    bannerTo: secondary,
  });

  // 3. CLUB_UNIFORM_PALETTES['신생'] (선수 프로필 실루엣 모자·유니폼 연동)
  Object.assign(CLUB_UNIFORM_PALETTES['신생'], {
    key: '신생',
    label: profile.name.trim() || '제11구단',
    capCrown: secondary,
    capBrim: primary,
    capLogoText: (profile.shortName || 'EX').slice(0, 2).toUpperCase(),
    capLogoColor: accent,
    jerseyBase: '#f8fafc',
    jerseyPiping: primary,
    undershirt: secondary,
    bgFrom: primary,
    bgTo: secondary,
    accent,
  });

  // 4. REAL_KBO_UNIFORM_SPECS['신생']
  Object.assign(REAL_KBO_UNIFORM_SPECS['신생'], {
    homeBodyHex: '#F8FAFC',
    awayBodyHex: secondary,
    altBodyHex: primary,
    homeTrimHex: primary,
    homeStripeHex: primary,
    awayTrimHex: accent,
    altTrimHex: '#FFFFFF',
    homeWordmark: (profile.englishName || profile.shortName || 'EXPANSION').slice(0, 12).toUpperCase(),
    awayWordmark: (profile.shortName || 'KBO11').slice(0, 10).toUpperCase(),
    altWordmark: String(profile.foundedYear || 2027),
  });

  // 5. FUTURES_TEAMS_META['신생'], TEAM_COORDS['신생'], TEAM_ACCENT_HEX['신생']
  Object.assign(FUTURES_TEAMS_META['신생'], {
    officialName: `${profile.name.trim() || '신생 구단'} 2군`,
    homeCity: profile.cityLabel || region.name,
    stadium: `${profile.shortName.trim() || '신생'} 퓨처스 볼파크`,
    badgeCode: (profile.shortName || 'EX').slice(0, 2).toUpperCase(),
    badgeColor: primary,
  });
  TEAM_COORDS['신생'] = [...region.coords];
  TEAM_ACCENT_HEX['신생'] = primary;

  setActiveExpansionProfileInternal(profile);
}
