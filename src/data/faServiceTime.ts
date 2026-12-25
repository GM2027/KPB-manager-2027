import type { Player } from '../types/kbo';

/** KBO 1군 등록 145일 = 1시즌 */
export const KBO_REGISTRATION_DAYS_PER_SEASON = 145;

/**
 * 대졸 7시즌 단축은 국내 4년제 대학 선수(대한야구소프트볼협회 4년 등록)에게만 적용됩니다.
 * 전문대·사이버대·해외 대학·중퇴자는 고졸과 같은 8시즌 규정을 따릅니다.
 */
const NON_FOUR_YEAR_COLLEGE_PATTERN =
  /중퇴|과학기술대|과학대|강릉영동대|동강대|여주대|송원대|재능대|김포대|세계사이버대|사이버한국외국어대|기전대|구미대|수성대|대덕대|신성대|정보대|문화대|경제대|규교리츠|큐슈|후쿠오카|시애틀|마이애미|칼리지|일본|미국/;

type CollegeSource = {
  school?: string | null;
  birthYear?: number;
  draftYear?: number | null;
};

/** '휘문고-연세대' 형식의 학력에서 국내 4년제 대학 졸업 입단 여부를 판정합니다. */
export function isFourYearCollegeEntrant(src: CollegeSource): boolean {
  const parts = (src.school ?? '').split('-').map((s) => s.trim());
  if (parts.length < 2) return false;
  const last = parts[parts.length - 1];
  if (!/(대|대학|대학교)$/.test(last) || NON_FOUR_YEAR_COLLEGE_PATTERN.test(last)) return false;
  // 재학 중 얼리 드래프트(만 21세 이하 입단)는 4년 등록을 채우지 못하므로 8시즌 규정
  if (typeof src.birthYear === 'number' && typeof src.draftYear === 'number') {
    return src.draftYear - src.birthYear >= 22;
  }
  return true;
}

/** 선수의 FA 최초 자격 취득에 필요한 인정 시즌 수 (고졸 8 · 4년제 대졸 7) */
export function getRequiredFaSeasons(
  p: Pick<Player, 'rookieInfo' | 'school' | 'birthYear' | 'draftYear' | 'acquisitionInfo'>
): 7 | 8 {
  if (p.rookieInfo) return p.rookieInfo.originType === '대학' ? 7 : 8;
  return isFourYearCollegeEntrant({
    school: p.school,
    birthYear: p.birthYear,
    draftYear: p.draftYear ?? p.acquisitionInfo?.draftYear,
  })
    ? 7
    : 8;
}

/**
 * 한 시즌 출장 기록 → 1군 등록일수 추정 (시즌당 최대 145일).
 * KBO 2027 FA 공시(2026-11-13) '신규' 자격 선수의 공식 인정 연수에 맞춰 보정한 환산식입니다.
 */
export function estimateSeasonRegistrationDays(
  role: '투수' | '타자',
  season: { g: number; pa: number; outs: number }
): number {
  const raw =
    role === '투수'
      ? Math.max(season.g * 2.9, (season.outs / 3) * 1.3)
      : Math.max(season.g * 1.5, season.pa / 2.6);
  return Math.min(KBO_REGISTRATION_DAYS_PER_SEASON, Math.max(0, raw));
}

const APBC_2023_DAYS = 10; // 2023 APBC 준우승
const WBC_2026_DAYS = 20; // 2026 WBC 8강
const AG_2026_DAYS = 25; // 2026 아시안게임 금메달 — 병역 특례 신규 대상자는 등록일수 보상 제외

/** 2026년까지 확보한 국가대표 등록일수 보상 (v18 선수 ID 기준) */
const NATIONAL_TEAM_BONUS_DAYS_BY_ID: Readonly<Record<string, number>> = {
  '2026-LG-2': WBC_2026_DAYS + AG_2026_DAYS,
  '2026-LG-4': WBC_2026_DAYS,
  '2026-LG-29': WBC_2026_DAYS,
  '2026-HH-8': APBC_2023_DAYS + WBC_2026_DAYS + AG_2026_DAYS,
  '2026-HH-51': APBC_2023_DAYS + WBC_2026_DAYS,
  'v15-0073': APBC_2023_DAYS,
  '2026-SSG-2': 25, // 2022 항저우 아시안게임 금메달 (군필)
  '2026-SSG-19': APBC_2023_DAYS + WBC_2026_DAYS + AG_2026_DAYS,
  '2026-SS-58': AG_2026_DAYS,
  '2026-NC-7': APBC_2023_DAYS + WBC_2026_DAYS + AG_2026_DAYS,
  '2026-NC-25': APBC_2023_DAYS,
  '2026-NC-44': APBC_2023_DAYS,
  'v15-0258': APBC_2023_DAYS + WBC_2026_DAYS,
  'v15-0268': APBC_2023_DAYS,
  '2026-KT-23': WBC_2026_DAYS,
  '2026-KT-30': WBC_2026_DAYS,
  '2026-KT-47': APBC_2023_DAYS,
  '2026-KT-60': WBC_2026_DAYS + AG_2026_DAYS,
  '2026-LT-28': APBC_2023_DAYS,
  '2026-LT-51': APBC_2023_DAYS,
  '2026-LT-56': APBC_2023_DAYS,
  '2026-LT-91': APBC_2023_DAYS + AG_2026_DAYS,
  '2026-HT-5': APBC_2023_DAYS + WBC_2026_DAYS,
  '2026-HT-48': APBC_2023_DAYS,
  '2026-HT-39': APBC_2023_DAYS,
  '2026-HT-62': APBC_2023_DAYS,
  '2026-OB-28': APBC_2023_DAYS,
  '2026-OB-47': APBC_2023_DAYS + WBC_2026_DAYS + AG_2026_DAYS,
};

export function getNationalTeamBonusDaysBefore2027(sourceId: string): number {
  return NATIONAL_TEAM_BONUS_DAYS_BY_ID[String(sourceId).trim()] ?? 0;
}

/**
 * 2027년 이전에 FA 계약을 맺어 4시즌 재자격 기간이 남아 있으나, 계약 기간이 그보다 짧은 실존 선수의 FA 계약 시즌.
 * (4년 이상 계약자는 계약 종료 시점과 재자격 시점이 같아 별도 표기가 필요 없음)
 */
const PRIOR_FA_CONTRACT_SEASON_BY_ID: Readonly<Record<string, number>> = {
  '2026-LG-37': 2025,
  '2026-LG-50': 2025,
  'v15-0112': 2025,
  'v15-0118': 2026,
  'v15-0134': 2025,
  'v15-0179': 2025,
  '2026-SS-32': 2025,
  '2026-SS-34': 2026,
  '2026-SS-38': 2025,
  '2026-SS-47': 2026,
  'v15-0199': 2026,
  'v15-0210': 2026,
  '2026-NC-30': 2025,
  '2026-KT-12': 2025,
  '2026-KT-45': 2026,
  '2026-LT-22': 2025,
  '2026-HT-11': 2026,
  '2026-HT-49': 2026,
  '2026-HT-54': 2026,
  'v15-0461': 2026,
  '2026-OB-45': 2025,
  'v15-0601': 2025,
};

/** FA 계약 이력이 확인된 선수의 재자격 기산 시즌을 기록합니다. (이미 기록이 있거나 FA 신분이면 유지) */
export function applyPriorFaContractSeasonInPlace(p: Player): void {
  if (typeof p.signedAsFaSeason === 'number' && p.signedAsFaSeason > 0) return;
  if (p.rosterTier === 'FA' || p.rosterTier === '은퇴' || p.rosterTier === '해외이적') return;
  const signed = PRIOR_FA_CONTRACT_SEASON_BY_ID[p.v18SourceId ?? p.id];
  if (signed === undefined) return;
  const years = Math.max(1, p.contract.years ?? 1);
  // 기산 시즌 + 계약 연수가 현재 계약 종료 시즌을 넘기면 계약 기간 계산이 바뀌므로 적용하지 않음
  if (signed + years - 1 > (p.contract.endSeason ?? 0)) return;
  p.signedAsFaSeason = signed;
}

/** 1군 기록이 공개 DB에 없는 상무 입대 선수의 입대 전 1군 등록일수 추정 (입단 연차 상한 적용) */
export function estimateSangmuRegistrationDays(
  ability: number,
  enlistedSeason: number,
  draftYear?: number | null
): number {
  const maxDays =
    typeof draftYear === 'number'
      ? Math.max(0, enlistedSeason - draftYear) * KBO_REGISTRATION_DAYS_PER_SEASON
      : 2 * KBO_REGISTRATION_DAYS_PER_SEASON;
  return Math.max(0, Math.min(maxDays, (ability - 60) * 25));
}
