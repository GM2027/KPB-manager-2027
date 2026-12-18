import {
  StadiumDimensions,
  StadiumEntity,
  StadiumExpansionProjectId,
  StadiumFacilitiesMap,
  StadiumFacilityKey,
  StadiumParkFactors,
  StadiumTurfType,
  StadiumType,
  TeamId,
  TicketDayContext,
  TicketPricingConfig,
  TicketSeatTierKey,
} from '../types/kbo';
import { ALL_TEAM_IDS, KBO_TEAMS } from './kboTeams';

export interface StadiumDesignCatalogEntry {
  designId: string;
  teamId: TeamId;
  category: 'EXISTING' | 'REMODEL' | 'OPEN' | 'PREMIUM' | 'DOME';
  name: string;
  subtitle: string;
  stadiumType: StadiumType;
  imagePath: string;
  baseCapacity: number;
  minCapacity: number;
  maxCapacity: number;
  baseCostBillion: number;
  buildDays: number;
  annualMaintenanceBillion: number;
  expectedAnnualRevenueBillion: number;
  facilityGrade: number;
  defaultDimensions: StadiumDimensions;
  defaultTurf: StadiumTurfType;
  parkFactors: StadiumParkFactors;
  pros: string[];
  cons: string[];
}

export interface StadiumFacilityCatalogMeta {
  key: StadiumFacilityKey;
  label: string;
  category: '경기장' | '관중·상업' | '선수단';
  description: string;
  maintenanceBaseBillion: number;
  upgradeBaseBillion: number;
  upgradeDays: number;
  effectSummary: string;
}

export interface StadiumExpansionCatalogMeta {
  id: StadiumExpansionProjectId;
  label: string;
  description: string;
  costBillion: number;
  durationDays: number;
  capacityDelta: number;
  seatReductionDuringWork: number;
  requiresTemporaryVenue: boolean;
  facilityBoosts: Partial<Record<StadiumFacilityKey, number>>;
  agingReduction: number;
  fanSatisfactionBoost: number;
  requiresExpandableSite?: boolean;
  requiresOutdoorNoRoof?: boolean;
  targetStadiumType?: StadiumType;
  isFenceProject?: boolean;
}

export interface TicketSeatTierMeta {
  key: TicketSeatTierKey;
  label: string;
  defaultPriceKrw: number;
  minPriceKrw: number;
  maxPriceKrw: number;
  defaultShare: number;
  description: string;
}

export const TEAM_STADIUM_ASSET_CODE: Record<TeamId, string> = {
  LG: 'lg',
  두산: 'doosan',
  한화: 'hanwha',
  삼성: 'samsung',
  KIA: 'kia',
  SSG: 'ssg',
  KT: 'kt',
  롯데: 'lotte',
  NC: 'nc',
  키움: 'kiwoom',
  신생: 'expansion',
};

export const KBO_STADIUM_SPEC_LIMITS = {
  /** 창단 초기 홈구장 수용 인원 범위 (좌석 · 신구장 증축/신축 시 최대 38,000석까지 확장 가능) */
  expansionCapacity: { min: 12000, max: 30000, step: 500 },
  /** 리그 전체 구장 수용 인원 범위 (신구장 건설·증축 포함) */
  leagueCapacity: { min: 12000, max: 38000, step: 500 },
  /** KBO 공식 외야 좌측 폴대 거리 (m) */
  leftM: { min: 94, max: 106, step: 1 },
  /** KBO 공식 외야 중앙 거리 (m) */
  centerM: { min: 118, max: 128, step: 1 },
  /** KBO 공식 외야 우측 폴대 거리 (m) */
  rightM: { min: 94, max: 106, step: 1 },
  /** KBO 공식 외야 좌중간·우중간 거리 (m) */
  alleyM: { min: 107, max: 122, step: 1 },
  /** KBO 공식 외야 펜스 높이 (m) */
  fenceHeightM: { min: 2.0, max: 5.5, step: 0.1 },
  /** 좌측·우측 외야 거리 최대 비대칭 허용차 (m) */
  maxCornerAsymmetryM: 6,
  /** 중앙 외야는 좌·우 외야 중 긴 쪽보다 최소 14m 이상 깊어야 함 */
  minCenterLeadOverCornerM: 14,
} as const;

export function sanitizeStadiumDimensionsInput(input: {
  leftM: number;
  centerM: number;
  rightM: number;
  fenceHeightM: number;
  leftCenterM?: number;
  rightCenterM?: number;
}): {
  leftM: number;
  leftCenterM: number;
  centerM: number;
  rightCenterM: number;
  rightM: number;
  fenceHeightM: number;
} {
  const clampVal = (v: number, lo: number, hi: number, fallback: number) =>
    Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;

  let leftM = Number(
    clampVal(input.leftM, KBO_STADIUM_SPEC_LIMITS.leftM.min, KBO_STADIUM_SPEC_LIMITS.leftM.max, 99).toFixed(1)
  );
  let rightM = Number(
    clampVal(input.rightM, KBO_STADIUM_SPEC_LIMITS.rightM.min, KBO_STADIUM_SPEC_LIMITS.rightM.max, 99).toFixed(1)
  );

  // 좌/우 비대칭이 허용 한도(6m)를 초과하면 중앙값 기준으로 대칭 보정
  if (Math.abs(leftM - rightM) > KBO_STADIUM_SPEC_LIMITS.maxCornerAsymmetryM) {
    const mid = (leftM + rightM) / 2;
    const halfMax = KBO_STADIUM_SPEC_LIMITS.maxCornerAsymmetryM / 2;
    if (leftM > rightM) {
      leftM = Number(Math.min(KBO_STADIUM_SPEC_LIMITS.leftM.max, mid + halfMax).toFixed(1));
      rightM = Number(Math.max(KBO_STADIUM_SPEC_LIMITS.rightM.min, mid - halfMax).toFixed(1));
    } else {
      rightM = Number(Math.min(KBO_STADIUM_SPEC_LIMITS.rightM.max, mid + halfMax).toFixed(1));
      leftM = Number(Math.max(KBO_STADIUM_SPEC_LIMITS.leftM.min, mid - halfMax).toFixed(1));
    }
  }

  const minAllowedCenter = Math.max(
    KBO_STADIUM_SPEC_LIMITS.centerM.min,
    Math.max(leftM, rightM) + KBO_STADIUM_SPEC_LIMITS.minCenterLeadOverCornerM
  );
  const centerM = Number(
    clampVal(input.centerM, minAllowedCenter, KBO_STADIUM_SPEC_LIMITS.centerM.max, 122).toFixed(1)
  );
  const fenceHeightM = Number(
    clampVal(
      input.fenceHeightM,
      KBO_STADIUM_SPEC_LIMITS.fenceHeightM.min,
      KBO_STADIUM_SPEC_LIMITS.fenceHeightM.max,
      3.2
    ).toFixed(1)
  );

  const defaultLcf = Math.round((leftM + centerM) / 2 + 4);
  const defaultRcf = Math.round((rightM + centerM) / 2 + 4);
  const leftCenterM = Number(
    clampVal(
      input.leftCenterM ?? defaultLcf,
      KBO_STADIUM_SPEC_LIMITS.alleyM.min,
      KBO_STADIUM_SPEC_LIMITS.alleyM.max,
      defaultLcf
    ).toFixed(1)
  );
  const rightCenterM = Number(
    clampVal(
      input.rightCenterM ?? defaultRcf,
      KBO_STADIUM_SPEC_LIMITS.alleyM.min,
      KBO_STADIUM_SPEC_LIMITS.alleyM.max,
      defaultRcf
    ).toFixed(1)
  );

  return { leftM, leftCenterM, centerM, rightCenterM, rightM, fenceHeightM };
}

export function validateStadiumSpecRules(spec: {
  capacity?: number;
  capacityRange?: { min: number; max: number };
  leftM: number;
  centerM: number;
  rightM: number;
  fenceHeightM: number;
}): string[] {
  const errs: string[] = [];
  const capRange = spec.capacityRange ?? KBO_STADIUM_SPEC_LIMITS.expansionCapacity;
  if (spec.capacity !== undefined) {
    if (!Number.isFinite(spec.capacity) || spec.capacity < capRange.min || spec.capacity > capRange.max) {
      errs.push(
        `홈구장 수용 인원은 ${capRange.min.toLocaleString()}석 ~ ${capRange.max.toLocaleString()}석 범위로 설정해 주세요.`
      );
    }
  }
  if (
    !Number.isFinite(spec.leftM) ||
    spec.leftM < KBO_STADIUM_SPEC_LIMITS.leftM.min ||
    spec.leftM > KBO_STADIUM_SPEC_LIMITS.leftM.max
  ) {
    errs.push(
      `좌측 외야 거리는 ${KBO_STADIUM_SPEC_LIMITS.leftM.min}m ~ ${KBO_STADIUM_SPEC_LIMITS.leftM.max}m 범위로 입력해 주세요.`
    );
  }
  if (
    !Number.isFinite(spec.rightM) ||
    spec.rightM < KBO_STADIUM_SPEC_LIMITS.rightM.min ||
    spec.rightM > KBO_STADIUM_SPEC_LIMITS.rightM.max
  ) {
    errs.push(
      `우측 외야 거리는 ${KBO_STADIUM_SPEC_LIMITS.rightM.min}m ~ ${KBO_STADIUM_SPEC_LIMITS.rightM.max}m 범위로 입력해 주세요.`
    );
  }
  if (
    !Number.isFinite(spec.centerM) ||
    spec.centerM < KBO_STADIUM_SPEC_LIMITS.centerM.min ||
    spec.centerM > KBO_STADIUM_SPEC_LIMITS.centerM.max
  ) {
    errs.push(
      `중앙 외야 거리는 ${KBO_STADIUM_SPEC_LIMITS.centerM.min}m ~ ${KBO_STADIUM_SPEC_LIMITS.centerM.max}m 범위로 입력해 주세요.`
    );
  }
  if (
    !Number.isFinite(spec.fenceHeightM) ||
    spec.fenceHeightM < KBO_STADIUM_SPEC_LIMITS.fenceHeightM.min ||
    spec.fenceHeightM > KBO_STADIUM_SPEC_LIMITS.fenceHeightM.max
  ) {
    errs.push(
      `외야 펜스 높이는 ${KBO_STADIUM_SPEC_LIMITS.fenceHeightM.min.toFixed(1)}m ~ ${KBO_STADIUM_SPEC_LIMITS.fenceHeightM.max.toFixed(1)}m 범위로 입력해 주세요.`
    );
  }
  if (
    Number.isFinite(spec.leftM) &&
    Number.isFinite(spec.rightM) &&
    Math.abs(spec.leftM - spec.rightM) > KBO_STADIUM_SPEC_LIMITS.maxCornerAsymmetryM
  ) {
    errs.push(
      `좌·우 외야 거리 차이는 최대 ${KBO_STADIUM_SPEC_LIMITS.maxCornerAsymmetryM}m 이내여야 합니다. (현재 차이 ${Math.abs(spec.leftM - spec.rightM).toFixed(1)}m)`
    );
  }
  if (
    Number.isFinite(spec.leftM) &&
    Number.isFinite(spec.rightM) &&
    Number.isFinite(spec.centerM) &&
    spec.centerM < Math.max(spec.leftM, spec.rightM) + KBO_STADIUM_SPEC_LIMITS.minCenterLeadOverCornerM
  ) {
    errs.push(
      `중앙 외야 거리는 좌·우측 중 긴 쪽보다 최소 ${KBO_STADIUM_SPEC_LIMITS.minCenterLeadOverCornerM}m 이상 길어야 합니다.`
    );
  }
  return errs;
}

export interface ExpansionStadiumPreset {
  id: string;
  group: '기본' | '신구장';
  label: string;
  subtitle: string;
  stadiumType: StadiumType;
  isDome: boolean;
  imagePath: string;
  recommendedCapacity: number;
  dimensions: {
    leftM: number;
    centerM: number;
    rightM: number;
    fenceHeightM: number;
  };
  facilityGrade: number;
  description: string;
}

/**
 * 나만의 구단 전용 홈구장 카탈로그 6종 (창단 초기 선택 기본 구장 3종 + 창단 후 신축 업그레이드용 신구장 3종)
 */
export const EXPANSION_STADIUM_PRESETS: readonly ExpansionStadiumPreset[] = [
  {
    id: 'expansion-base-1',
    group: '기본',
    label: '모던 원형 아레나',
    subtitle: '부분지붕형 · 세련된 실버 캐노피 & 대형 LED 전광판',
    stadiumType: '부분지붕형',
    isDome: false,
    imagePath: '/stadiums/expansion/base-1.webp',
    recommendedCapacity: 22000,
    dimensions: { leftM: 99, centerM: 122, rightM: 99, fenceHeightM: 3.2 },
    facilityGrade: 83,
    description: '전 구역 캐노피 지붕과 2층 스카이박스를 갖춘 균형 잡힌 현대식 기본 구장',
  },
  {
    id: 'expansion-base-2',
    group: '기본',
    label: '클래식 시민 야구장',
    subtitle: '개방형 · 전통 철탑 조명 & 정통 콘크리트 볼파크',
    stadiumType: '개방형',
    isDome: false,
    imagePath: '/stadiums/expansion/base-2.webp',
    recommendedCapacity: 16500,
    dimensions: { leftM: 98, centerM: 120, rightM: 98, fenceHeightM: 3.0 },
    facilityGrade: 77,
    description: '기존 시립 야구장을 개보수해 빠르게 창단 시즌을 치르는 전통 지역 밀착형 구장',
  },
  {
    id: 'expansion-base-3',
    group: '기본',
    label: '트래디셔널 블루 볼파크',
    subtitle: '개방형 · 와이드 외야 & 친환경 수목 콘코스',
    stadiumType: '개방형',
    isDome: false,
    imagePath: '/stadiums/expansion/base-3.webp',
    recommendedCapacity: 20000,
    dimensions: { leftM: 99, centerM: 121, rightM: 99, fenceHeightM: 3.1 },
    facilityGrade: 81,
    description: '탁 트인 개방형 시야와 넓은 진입 광장을 갖춘 쾌적한 도심형 야외 볼파크',
  },
  {
    id: 'expansion-new-1',
    group: '신구장',
    label: '퓨처리스틱 웨이브 아레나',
    subtitle: '부분지붕형 · 곡선 글래스 캐노피 & 미래지향 파사드',
    stadiumType: '부분지붕형',
    isDome: false,
    imagePath: '/stadiums/expansion/new-1.webp',
    recommendedCapacity: 26000,
    dimensions: { leftM: 99, centerM: 122, rightM: 99, fenceHeightM: 3.2 },
    facilityGrade: 92,
    description: '유선형 유리 지붕과 개방형 상업 콘코스가 어우러진 랜드마크 신축 구장',
  },
  {
    id: 'expansion-new-2',
    group: '신구장',
    label: '프리미엄 시그니처 볼파크',
    subtitle: '부분지붕형 · 대형 윙 캐노피 & 복합 쇼핑·F&B 몰',
    stadiumType: '부분지붕형',
    isDome: false,
    imagePath: '/stadiums/expansion/new-2.webp',
    recommendedCapacity: 28500,
    dimensions: { leftM: 98, centerM: 121, rightM: 98, fenceHeightM: 2.9 },
    facilityGrade: 95,
    description: '스카이박스·테라스·복합 라운지를 극대화한 프리미엄 신축 복합 스타디움',
  },
  {
    id: 'expansion-new-3',
    group: '신구장',
    label: '그랜드 스카이 돔',
    subtitle: '돔구장 · 전천후 대형 아치 돔 (우천취소 0%)',
    stadiumType: '돔구장',
    isDome: true,
    imagePath: '/stadiums/expansion/new-3.webp',
    recommendedCapacity: 30000,
    dimensions: { leftM: 100, centerM: 122, rightM: 100, fenceHeightM: 3.6 },
    facilityGrade: 98,
    description: '우천 취소 없이 사계절 쾌적한 관람과 대형 이벤트를 소화하는 최상급 돔구장',
  },
];

/** 창단 초기 선택 가능한 기본 구장 3종 */
export const EXPANSION_BASE_STADIUM_PRESETS: readonly ExpansionStadiumPreset[] =
  EXPANSION_STADIUM_PRESETS.filter((p) => p.group === '기본');

/** 창단 후 '구장 관리 → 신구장 건설'에서 업그레이드 가능한 신구장 3종 */
export const EXPANSION_NEW_STADIUM_PRESETS: readonly ExpansionStadiumPreset[] =
  EXPANSION_STADIUM_PRESETS.filter((p) => p.group === '신구장');

export function findExpansionStadiumPreset(
  presetId?: string | null,
  options?: { baseOnly?: boolean }
): ExpansionStadiumPreset {
  const pool = options?.baseOnly ? EXPANSION_BASE_STADIUM_PRESETS : EXPANSION_STADIUM_PRESETS;
  return pool.find((p) => p.id === presetId) ?? pool[0];
}

export const INITIAL_TEAM_STADIUM_ID: Record<TeamId, string> = {
  LG: 'STADIUM_JAMSIL',
  두산: 'STADIUM_JAMSIL',
  한화: 'STADIUM_DAEJEON_BALLPARK',
  삼성: 'STADIUM_DAEGU_LAPARK',
  KIA: 'STADIUM_GWANGJU_CHAMPIONS',
  SSG: 'STADIUM_INCHEON_LANDERS',
  KT: 'STADIUM_SUWON_WIZ',
  롯데: 'STADIUM_BUSAN_SAJIK',
  NC: 'STADIUM_CHANGWON_NCPARK',
  키움: 'STADIUM_SEOUL_GOCHEOK',
  신생: 'STADIUM_EXPANSION_HOME',
};

export const STADIUM_FACILITY_CATALOG: StadiumFacilityCatalogMeta[] = [
  {
    key: 'ground',
    label: '그라운드',
    category: '경기장',
    description: '천연/인조 잔디, 배수 시스템, 내야 흙 상태 관리',
    maintenanceBaseBillion: 0.45,
    upgradeBaseBillion: 1.8,
    upgradeDays: 14,
    effectSummary: '우천 대응력 소폭 향상 · 경기 품질 안정화',
  },
  {
    key: 'seating',
    label: '관중석',
    category: '관중·상업',
    description: '관람 시야, 좌석 간격, 컵홀더 및 의자 노후 관리',
    maintenanceBaseBillion: 0.55,
    upgradeBaseBillion: 2.2,
    upgradeDays: 18,
    effectSummary: '팬 만족도 및 재방문율 상승',
  },
  {
    key: 'scoreboard',
    label: '전광판',
    category: '관중·상업',
    description: '대형 UHD 전광판, 트랙맨 데이터 표출, 리본 보드',
    maintenanceBaseBillion: 0.4,
    upgradeBaseBillion: 2.8,
    upgradeDays: 20,
    effectSummary: '광고 수익 및 직관 몰입감 상승',
  },
  {
    key: 'lighting',
    label: '조명시설',
    category: '경기장',
    description: '고효율 LED 스포츠 조명 및 야간 경기 연출 시스템',
    maintenanceBaseBillion: 0.35,
    upgradeBaseBillion: 1.6,
    upgradeDays: 12,
    effectSummary: '전기료 소폭 절감 및 야간 경기 만족도 개선',
  },
  {
    key: 'amenities',
    label: '관중 편의시설',
    category: '관중·상업',
    description: '화장실, 수유실, 동선 안내, 입장 게이트, 키즈존',
    maintenanceBaseBillion: 0.45,
    upgradeBaseBillion: 1.9,
    upgradeDays: 16,
    effectSummary: '가족 단위 관중 수요 및 팬 만족도 향상',
  },
  {
    key: 'concessions',
    label: '식음료 시설',
    category: '관중·상업',
    description: 'F&B 매장, 모바일 오더, 푸드코트 및 구장 특화 먹거리',
    maintenanceBaseBillion: 0.4,
    upgradeBaseBillion: 2.0,
    upgradeDays: 16,
    effectSummary: '객단가(식음료 매출) 증가',
  },
  {
    key: 'lockerRoom',
    label: '선수단 라커룸',
    category: '선수단',
    description: '홈/원정 클럽하우스, 휴식 라운지, 전력분석실',
    maintenanceBaseBillion: 0.35,
    upgradeBaseBillion: 2.1,
    upgradeDays: 18,
    effectSummary: '선수단 사기 안정 및 FA 영입 매력 소폭 상승',
  },
  {
    key: 'indoorTraining',
    label: '실내 훈련장',
    category: '선수단',
    description: '실내 배팅 케이지, 불펜 랩, 우천 시 훈련 공간',
    maintenanceBaseBillion: 0.4,
    upgradeBaseBillion: 2.5,
    upgradeDays: 21,
    effectSummary: '유망주 훈련 효율 소폭 보정 (과도한 스탯 왜곡 없음)',
  },
  {
    key: 'weightRoom',
    label: '웨이트 트레이닝 시설',
    category: '선수단',
    description: '최신 컨디셔닝 장비 및 피로 관리 스트렝스 룸',
    maintenanceBaseBillion: 0.35,
    upgradeBaseBillion: 1.9,
    upgradeDays: 15,
    effectSummary: '장기 레이스 체력 유지 소폭 보조',
  },
  {
    key: 'medicalRehab',
    label: '재활 및 의료시설',
    category: '선수단',
    description: '물리치료실, 크라이오테라피, 초음파·재활 장비',
    maintenanceBaseBillion: 0.45,
    upgradeBaseBillion: 2.6,
    upgradeDays: 20,
    effectSummary: '부상 발생 확률 및 회복 기간 소폭 완화 (밸런스 제한)',
  },
  {
    key: 'bullpen',
    label: '불펜 시설',
    category: '경기장',
    description: '투수 워밍업 마운드, 트랙맨 투구 측정 및 냉난방 쉼터',
    maintenanceBaseBillion: 0.3,
    upgradeBaseBillion: 1.4,
    upgradeDays: 12,
    effectSummary: '불펜 투수 피로 누적 소폭 완화',
  },
  {
    key: 'premiumSeats',
    label: '프리미엄 좌석',
    category: '관중·상업',
    description: '테이블석, 중앙 탁자석, VIP 라운지 및 스카이박스',
    maintenanceBaseBillion: 0.5,
    upgradeBaseBillion: 3.2,
    upgradeDays: 24,
    effectSummary: 'VIP·스카이박스 객단가 및 기업 스폰서 수익 상승',
  },
  {
    key: 'hvac',
    label: '냉난방 시설',
    category: '관중·상업',
    description: '구장 공조·쿨링포그·실내 라운지 냉난방 제어 시스템',
    maintenanceBaseBillion: 0.45,
    upgradeBaseBillion: 2.1,
    upgradeDays: 16,
    effectSummary: '혹서기·초봄 팬 만족도 유지 및 에너지 효율 개선',
  },
];

export const TICKET_SEAT_TIERS: TicketSeatTierMeta[] = [
  {
    key: 'general',
    label: '일반석',
    defaultPriceKrw: 16000,
    minPriceKrw: 8000,
    maxPriceKrw: 35000,
    defaultShare: 0.34,
    description: '내야 상단 및 일반 지정석',
  },
  {
    key: 'cheering',
    label: '응원석',
    defaultPriceKrw: 20000,
    minPriceKrw: 10000,
    maxPriceKrw: 42000,
    defaultShare: 0.22,
    description: '1·3루 응원단상 인접 열기 구역',
  },
  {
    key: 'outfield',
    label: '외야석',
    defaultPriceKrw: 12000,
    minPriceKrw: 6000,
    maxPriceKrw: 26000,
    defaultShare: 0.24,
    description: '외야 지정석·잔디석·홈런존',
  },
  {
    key: 'table',
    label: '테이블석',
    defaultPriceKrw: 46000,
    minPriceKrw: 25000,
    maxPriceKrw: 95000,
    defaultShare: 0.1,
    description: '내야 2~4인 테이블 좌석',
  },
  {
    key: 'premium',
    label: '프리미엄석',
    defaultPriceKrw: 68000,
    minPriceKrw: 38000,
    maxPriceKrw: 140000,
    defaultShare: 0.055,
    description: '포수 후면 중앙 프리미엄 존',
  },
  {
    key: 'vip',
    label: 'VIP석',
    defaultPriceKrw: 98000,
    minPriceKrw: 55000,
    maxPriceKrw: 210000,
    defaultShare: 0.03,
    description: '전용 라운지·케이터링 포함 VIP 좌석',
  },
  {
    key: 'skybox',
    label: '스카이박스',
    defaultPriceKrw: 165000,
    minPriceKrw: 90000,
    maxPriceKrw: 350000,
    defaultShare: 0.015,
    description: '기업·단체 프라이빗 스위트 (1인 환산 단가)',
  },
];

export const DEFAULT_TICKET_CONTEXT_MULTIPLIERS: Record<TicketDayContext, number> = {
  평일: 1.0,
  주말: 1.18,
  특별경기: 1.32,
  포스트시즌: 1.65,
};

export const STADIUM_EXPANSION_CATALOG: StadiumExpansionCatalogMeta[] = [
  {
    id: 'seats_1000',
    label: '관중석 1,000석 증축',
    description: '내야·외야 유휴 공간에 1,000석 규모 관중석을 추가합니다.',
    costBillion: 4.5,
    durationDays: 28,
    capacityDelta: 1000,
    seatReductionDuringWork: 800,
    requiresTemporaryVenue: false,
    facilityBoosts: { seating: 5 },
    agingReduction: 2,
    fanSatisfactionBoost: 2,
    requiresExpandableSite: true,
  },
  {
    id: 'seats_3000',
    label: '관중석 3,000석 증축',
    description: '내·외야 스탠드 구조를 보강해 3,000석을 확장합니다.',
    costBillion: 11.5,
    durationDays: 56,
    capacityDelta: 3000,
    seatReductionDuringWork: 2200,
    requiresTemporaryVenue: false,
    facilityBoosts: { seating: 9, amenities: 4 },
    agingReduction: 4,
    fanSatisfactionBoost: 4,
    requiresExpandableSite: true,
  },
  {
    id: 'seats_5000',
    label: '관중석 5,000석 증축',
    description: '대규모 구조 보강과 함께 5,000석 관중석을 신설합니다.',
    costBillion: 20.0,
    durationDays: 84,
    capacityDelta: 5000,
    seatReductionDuringWork: 4200,
    requiresTemporaryVenue: true,
    facilityBoosts: { seating: 14, amenities: 6, concessions: 5 },
    agingReduction: 6,
    fanSatisfactionBoost: 6,
    requiresExpandableSite: true,
  },
  {
    id: 'upper_deck',
    label: '상층 관중석 신설',
    description: '상층부 스카이 덱 관중석을 추가해 대형 경기 수용력을 높입니다.',
    costBillion: 16.0,
    durationDays: 70,
    capacityDelta: 3500,
    seatReductionDuringWork: 2800,
    requiresTemporaryVenue: false,
    facilityBoosts: { seating: 12, lighting: 5 },
    agingReduction: 5,
    fanSatisfactionBoost: 5,
    requiresExpandableSite: true,
  },
  {
    id: 'outfield_expand',
    label: '외야 관중석 확장',
    description: '외야 잔디석·테라스석·홈런존을 확장해 응원 문화를 강화합니다.',
    costBillion: 8.5,
    durationDays: 42,
    capacityDelta: 2200,
    seatReductionDuringWork: 1600,
    requiresTemporaryVenue: false,
    facilityBoosts: { seating: 7, concessions: 6 },
    agingReduction: 3,
    fanSatisfactionBoost: 5,
    requiresExpandableSite: true,
  },
  {
    id: 'premium_seats_add',
    label: '프리미엄 좌석 추가',
    description: '포수 후면 테이블석·VIP 라운지·스카이박스를 확충합니다.',
    costBillion: 9.0,
    durationDays: 40,
    capacityDelta: 450,
    seatReductionDuringWork: 900,
    requiresTemporaryVenue: false,
    facilityBoosts: { premiumSeats: 16, concessions: 5 },
    agingReduction: 3,
    fanSatisfactionBoost: 4,
  },
  {
    id: 'scoreboard_replace',
    label: '전광판 교체',
    description: '초대형 초대화면 UHD LED 전광판과 리본 보드로 전면 교체합니다.',
    costBillion: 6.5,
    durationDays: 30,
    capacityDelta: 0,
    seatReductionDuringWork: 300,
    requiresTemporaryVenue: false,
    facilityBoosts: { scoreboard: 22, lighting: 4 },
    agingReduction: 4,
    fanSatisfactionBoost: 5,
  },
  {
    id: 'roof_upgrade',
    label: '지붕 설치 및 개선',
    description: '내야 캐노피 지붕 확장 및 햇빛·우천 차단 구조를 설치합니다.',
    costBillion: 18.0,
    durationDays: 75,
    capacityDelta: 0,
    seatReductionDuringWork: 2600,
    requiresTemporaryVenue: false,
    facilityBoosts: { seating: 8, amenities: 8, hvac: 10 },
    agingReduction: 7,
    fanSatisfactionBoost: 7,
    requiresOutdoorNoRoof: true,
    targetStadiumType: '부분지붕형',
  },
  {
    id: 'facade_remodel',
    label: '구장 외벽 리모델링',
    description: '구장 외관 파사드, 야간 경관 조명 및 구단 상징 광장을 새단장합니다.',
    costBillion: 9.5,
    durationDays: 45,
    capacityDelta: 0,
    seatReductionDuringWork: 400,
    requiresTemporaryVenue: false,
    facilityBoosts: { amenities: 10, lighting: 8, concessions: 5 },
    agingReduction: 12,
    fanSatisfactionBoost: 6,
  },
  {
    id: 'fence_reconfigure',
    label: '펜스 구조 변경',
    description: '외야 펜스 거리·높이를 팀 전력에 맞게 재배치합니다 (파크팩터 연동).',
    costBillion: 5.0,
    durationDays: 24,
    capacityDelta: 0,
    seatReductionDuringWork: 600,
    requiresTemporaryVenue: false,
    facilityBoosts: { ground: 8, bullpen: 5 },
    agingReduction: 2,
    fanSatisfactionBoost: 2,
    isFenceProject: true,
  },
  {
    id: 'grand_remodel',
    label: '대규모 종합 리모델링',
    description: '그라운드·관중석·클럽하우스·의료·전광판을 전면 현대화합니다.',
    costBillion: 32.0,
    durationDays: 105,
    capacityDelta: 1800,
    seatReductionDuringWork: 5000,
    requiresTemporaryVenue: true,
    facilityBoosts: {
      ground: 15,
      seating: 16,
      scoreboard: 15,
      lighting: 12,
      amenities: 16,
      concessions: 14,
      lockerRoom: 16,
      indoorTraining: 14,
      weightRoom: 12,
      medicalRehab: 14,
      bullpen: 12,
      premiumSeats: 16,
      hvac: 14,
    },
    agingReduction: 30,
    fanSatisfactionBoost: 12,
  },
];

/**
 * 펜스 규격·구장 유형·잔디로부터 7개 세부 파크팩터(100=리그 평균, 88~114 안전 클램프) 산출
 */
export function computeParkFactorsFromSpec(
  dim: StadiumDimensions,
  stadiumType: StadiumType,
  turfType: StadiumTurfType
): StadiumParkFactors {
  const clampPf = (v: number) => Math.round(Math.max(88, Math.min(114, v)));
  const clampHrPf = (v: number) => Math.round(Math.max(85, Math.min(116, v)));
  const avgCorner = (dim.leftM + dim.rightM) / 2;
  const avgAlley = (dim.leftCenterM + dim.rightCenterM) / 2;
  const cf = dim.centerM;
  const fh = dim.fenceHeightM;

  // KBO 표준 기준: 좌우 99m, 좌우중간 114m, 중앙 122m, 펜스 3.0m
  const cornerDelta = 99 - avgCorner; // +면 짧아서 타자친화
  const alleyDelta = 114 - avgAlley;
  const cfDelta = 122 - cf;
  const heightDelta = 3.0 - fh; // +면 낮아서 홈런 증가
  const domeAdj = stadiumType === '돔구장' || stadiumType === '개폐식돔' ? -1.2 : 0;
  const turfHitAdj = turfType === '인조잔디' ? 1.8 : turfType === '하이브리드잔디' ? 0.8 : 0;

  const hr = clampHrPf(100 + cornerDelta * 2.1 + alleyDelta * 1.1 + cfDelta * 0.7 + heightDelta * 2.4 + domeAdj);
  // 좌타자는 우측/우중간 영향, 우타자는 좌측/좌중간 영향
  const hrLhb = clampHrPf(
    100 + (99 - dim.rightM) * 2.4 + (114 - dim.rightCenterM) * 1.2 + heightDelta * 2.6 + domeAdj
  );
  const hrRhb = clampHrPf(
    100 + (99 - dim.leftM) * 2.4 + (114 - dim.leftCenterM) * 1.2 + heightDelta * 2.6 + domeAdj
  );
  const doubles = clampPf(100 + (avgAlley - 114) * 0.75 + (cf - 122) * 0.35 + turfHitAdj + (fh - 3.0) * 1.2);
  const triples = clampPf(100 + (avgAlley - 114) * 1.3 + (cf - 122) * 1.1 + turfHitAdj * 0.8);
  const hits = clampPf(100 + (avgAlley - 114) * 0.25 + turfHitAdj + (hr - 100) * 0.25);
  const runs = clampPf(100 + (hr - 100) * 0.55 + (hits - 100) * 0.35 + (doubles - 100) * 0.2 + domeAdj * 0.5);

  return { runs, hits, doubles, triples, hr, hrLhb, hrRhb };
}

function makeFacilities(baseGrade: number, baseCond: number, overrides?: Partial<Record<StadiumFacilityKey, Partial<{ grade: number; condition: number }>>>): StadiumFacilitiesMap {
  const clamp = (v: number) => Math.max(15, Math.min(100, Math.round(v)));
  const map = {} as StadiumFacilitiesMap;
  for (const meta of STADIUM_FACILITY_CATALOG) {
    const ov = overrides?.[meta.key];
    map[meta.key] = {
      grade: clamp(ov?.grade ?? baseGrade),
      condition: clamp(ov?.condition ?? baseCond),
    };
  }
  return map;
}

/**
 * 2027 시즌 기준 KBO 10개 구단 실제 홈구장 초기 마스터 데이터 (잠실은 LG·두산 공동 사용 1개 물리 구장)
 * - 확인 가능한 공식 제원(개장연도, 수용인원, 펜스 규격, 잔디)을 반영하며,
 *   운영 수치(시설 세부등급, 유지비, 임대료, 노후도 등)는 시뮬레이션 운영 추정치로 구분 표기합니다.
 */
export function buildInitialKboStadiums(): Record<string, StadiumEntity> {
  const specs: Array<Omit<StadiumEntity, 'parkFactors' | 'constructionSeatReduction'>> = [
    {
      stadiumId: 'STADIUM_JAMSIL',
      designId: 'design-jamsil-existing',
      name: '잠실야구장',
      officialBaseName: '서울종합운동장 야구장 (잠실)',
      namingSponsor: null,
      namingRightsAnnualBillion: 0,
      homeTeams: ['LG', '두산'],
      city: '서울특별시 송파구',
      openedYear: 1982,
      stadiumType: '개방형',
      maxCapacity: 23750,
      siteMaxCapacity: 25500,
      canAddRoof: false,
      canExpandSeats: true,
      dimensions: {
        leftM: 100,
        leftCenterM: 120,
        centerM: 125,
        rightCenterM: 120,
        rightM: 100,
        fenceHeightM: 2.6,
        asymmetryNote: '국내 최대 규모 외야(좌우중간 120m · 중앙 125m) — 대표적 투수친화 구장',
      },
      turfType: '천연잔디',
      ownershipType: '공동 위탁운영',
      clubRevenueShareRate: 0.72,
      annualRentBillion: 2.8,
      facilityGrade: 62,
      aging: 68,
      fanSatisfaction: 74,
      annualMaintenanceBillion: 4.8,
      imagePath: '/stadiums/lg/existing.jpg',
      facilities: makeFacilities(62, 66, {
        ground: { grade: 76, condition: 78 },
        seating: { grade: 56, condition: 60 },
        lockerRoom: { grade: 54, condition: 58 },
        amenities: { grade: 55, condition: 58 },
        premiumSeats: { grade: 58, condition: 64 },
        hvac: { grade: 50, condition: 55 },
      }),
      dataSourceNote: '개장(1982)·좌석(23,750석)·규격(100/120/125m)은 공식 제원 기준, 세부 시설·운영비 수치는 시뮬레이션 운영값',
    },
    {
      stadiumId: 'STADIUM_DAEJEON_BALLPARK',
      designId: 'design-hanwha-existing',
      name: '대전 한화생명 볼파크',
      officialBaseName: '대전 한화생명 볼파크',
      namingSponsor: '한화생명',
      namingRightsAnnualBillion: 4.8,
      namingRightsEndSeason: 2049,
      homeTeams: ['한화'],
      city: '대전광역시 중구',
      openedYear: 2025,
      stadiumType: '부분지붕형',
      maxCapacity: 20007,
      siteMaxCapacity: 24500,
      canAddRoof: true,
      canExpandSeats: true,
      dimensions: {
        leftM: 99,
        leftCenterM: 115,
        centerM: 122,
        rightCenterM: 112,
        rightM: 95,
        fenceHeightM: 4.2,
        asymmetryNote: '우측 95m + 8m 대형 몬스터월 비대칭 펜스 · 인피니티풀·복층 불펜 구비',
      },
      turfType: '천연잔디',
      ownershipType: '시립 위탁운영',
      clubRevenueShareRate: 0.88,
      annualRentBillion: 1.8,
      facilityGrade: 91,
      aging: 8,
      fanSatisfaction: 92,
      annualMaintenanceBillion: 4.4,
      imagePath: '/stadiums/hanwha/existing.jpg',
      facilities: makeFacilities(90, 95, {
        ground: { grade: 93, condition: 96 },
        scoreboard: { grade: 94, condition: 97 },
        bullpen: { grade: 95, condition: 97 },
        premiumSeats: { grade: 92, condition: 96 },
        concessions: { grade: 91, condition: 95 },
      }),
      dataSourceNote: '개장(2025)·좌석(20,007석)·우측 95m/8m 몬스터월 비대칭 규격은 공식 발표 기준, 운영 재무 항목은 시뮬레이션 추정값',
    },
    {
      stadiumId: 'STADIUM_DAEGU_LAPARK',
      designId: 'design-samsung-existing',
      name: '대구 삼성 라이온즈 파크',
      officialBaseName: '대구 삼성 라이온즈 파크',
      namingSponsor: '삼성',
      namingRightsAnnualBillion: 3.5,
      namingRightsEndSeason: 2041,
      homeTeams: ['삼성'],
      city: '대구광역시 수성구',
      openedYear: 2016,
      stadiumType: '부분지붕형',
      maxCapacity: 24000,
      siteMaxCapacity: 28000,
      canAddRoof: true,
      canExpandSeats: true,
      dimensions: {
        leftM: 99.5,
        leftCenterM: 107,
        centerM: 122.5,
        rightCenterM: 107,
        rightM: 99.5,
        fenceHeightM: 3.2,
        asymmetryNote: '국내 유일 팔각형 직선 외야(좌우중간 107m) — 대표적 타자·홈런 친화 구장',
      },
      turfType: '천연잔디',
      ownershipType: '시립 위탁운영',
      clubRevenueShareRate: 0.85,
      annualRentBillion: 2.0,
      facilityGrade: 83,
      aging: 28,
      fanSatisfaction: 86,
      annualMaintenanceBillion: 4.2,
      imagePath: '/stadiums/samsung/existing.jpg',
      facilities: makeFacilities(83, 82, {
        seating: { grade: 86, condition: 84 },
        scoreboard: { grade: 85, condition: 84 },
        concessions: { grade: 84, condition: 83 },
      }),
      dataSourceNote: '개장(2016)·좌석(24,000석)·팔각형 외야(99.5/107/122.5m)는 공식 제원 기준, 세부 운영 항목은 시뮬레이션 추정값',
    },
    {
      stadiumId: 'STADIUM_GWANGJU_CHAMPIONS',
      designId: 'design-kia-existing',
      name: '광주-기아 챔피언스 필드',
      officialBaseName: '광주-기아 챔피언스 필드',
      namingSponsor: '기아',
      namingRightsAnnualBillion: 3.2,
      namingRightsEndSeason: 2039,
      homeTeams: ['KIA'],
      city: '광주광역시 북구',
      openedYear: 2014,
      stadiumType: '개방형',
      maxCapacity: 20500,
      siteMaxCapacity: 25000,
      canAddRoof: true,
      canExpandSeats: true,
      dimensions: {
        leftM: 99,
        leftCenterM: 116,
        centerM: 121,
        rightCenterM: 116,
        rightM: 99,
        fenceHeightM: 2.6,
        asymmetryNote: '친환경 개방형 콘코스 · 내야 스탠드 근접 시야',
      },
      turfType: '천연잔디',
      ownershipType: '시립 위탁운영',
      clubRevenueShareRate: 0.84,
      annualRentBillion: 1.7,
      facilityGrade: 80,
      aging: 32,
      fanSatisfaction: 84,
      annualMaintenanceBillion: 3.9,
      imagePath: '/stadiums/kia/existing.jpg',
      facilities: makeFacilities(80, 80, {
        ground: { grade: 84, condition: 82 },
        seating: { grade: 82, condition: 81 },
      }),
      dataSourceNote: '개장(2014)·좌석(20,500석)·규격(99/116/121m)은 공식 제원 기준, 운영비·시설등급은 시뮬레이션 추정값',
    },
    {
      stadiumId: 'STADIUM_INCHEON_LANDERS',
      designId: 'design-ssg-existing',
      name: '인천 SSG 랜더스필드',
      officialBaseName: '인천 SSG 랜더스필드 (문학)',
      namingSponsor: 'SSG',
      namingRightsAnnualBillion: 3.0,
      namingRightsEndSeason: 2028,
      homeTeams: ['SSG'],
      city: '인천광역시 미추홀구',
      openedYear: 2002,
      stadiumType: '부분지붕형',
      maxCapacity: 23000,
      siteMaxCapacity: 26500,
      canAddRoof: true,
      canExpandSeats: true,
      dimensions: {
        leftM: 95,
        leftCenterM: 115,
        centerM: 120,
        rightCenterM: 115,
        rightM: 95,
        fenceHeightM: 2.8,
        asymmetryNote: '짧은 좌우 폴대(95m) · 국내 대표 장타·홈런 구장 · 초대형 빅보드',
      },
      turfType: '천연잔디',
      ownershipType: '시립 위탁운영',
      clubRevenueShareRate: 0.82,
      annualRentBillion: 2.1,
      facilityGrade: 77,
      aging: 48,
      fanSatisfaction: 82,
      annualMaintenanceBillion: 4.1,
      imagePath: '/stadiums/ssg/existing.jpg',
      facilities: makeFacilities(76, 75, {
        scoreboard: { grade: 90, condition: 88 },
        concessions: { grade: 85, condition: 84 },
        lockerRoom: { grade: 82, condition: 82 },
        seating: { grade: 72, condition: 71 },
      }),
      dataSourceNote: '개장(2002)·좌석(23,000석)·규격(95/115/120m)은 공식 제원 기준, 세부 운영 수치는 시뮬레이션 추정값',
    },
    {
      stadiumId: 'STADIUM_SUWON_WIZ',
      designId: 'design-kt-existing',
      name: '수원 KT 위즈 파크',
      officialBaseName: '수원 KT 위즈 파크',
      namingSponsor: 'KT',
      namingRightsAnnualBillion: 2.8,
      namingRightsEndSeason: 2038,
      homeTeams: ['KT'],
      city: '경기도 수원시 장안구',
      openedYear: 1989,
      stadiumType: '개방형',
      maxCapacity: 18700,
      siteMaxCapacity: 23500,
      canAddRoof: true,
      canExpandSeats: true,
      dimensions: {
        leftM: 98,
        leftCenterM: 115,
        centerM: 120,
        rightCenterM: 115,
        rightM: 98,
        fenceHeightM: 4.0,
        asymmetryNote: '2015년 대대적 리모델링 재개장 · 워터페스티벌 및 외야 하이파이브존',
      },
      turfType: '천연잔디',
      ownershipType: '시립 위탁운영',
      clubRevenueShareRate: 0.83,
      annualRentBillion: 1.5,
      facilityGrade: 78,
      aging: 38,
      fanSatisfaction: 82,
      annualMaintenanceBillion: 3.6,
      imagePath: '/stadiums/kt/existing.jpg',
      facilities: makeFacilities(78, 79, {
        concessions: { grade: 84, condition: 84 },
        amenities: { grade: 81, condition: 80 },
      }),
      dataSourceNote: '원개장(1989·2015 리모델링)·좌석(18,700석)·규격(98/115/120m) 공식 제원 기준, 세부 운영 수치는 추정값',
    },
    {
      stadiumId: 'STADIUM_BUSAN_SAJIK',
      designId: 'design-lotte-existing',
      name: '사직야구장',
      officialBaseName: '부산 사직야구장',
      namingSponsor: null,
      namingRightsAnnualBillion: 0,
      homeTeams: ['롯데'],
      city: '부산광역시 동래구',
      openedYear: 1985,
      stadiumType: '개방형',
      maxCapacity: 22669,
      siteMaxCapacity: 26000,
      canAddRoof: false,
      canExpandSeats: true,
      dimensions: {
        leftM: 95.8,
        leftCenterM: 114,
        centerM: 120.5,
        rightCenterM: 114,
        rightM: 95.8,
        fenceHeightM: 4.8,
        asymmetryNote: '2022년 외야 확장·높은 펜스(4.8m) 조정 · 구도 부산의 상징',
      },
      turfType: '천연잔디',
      ownershipType: '시립 위탁운영',
      clubRevenueShareRate: 0.78,
      annualRentBillion: 1.9,
      facilityGrade: 63,
      aging: 65,
      fanSatisfaction: 77,
      annualMaintenanceBillion: 4.3,
      imagePath: '/stadiums/lotte/existing.jpg',
      facilities: makeFacilities(63, 65, {
        ground: { grade: 74, condition: 75 },
        seating: { grade: 58, condition: 60 },
        amenities: { grade: 56, condition: 59 },
        lockerRoom: { grade: 58, condition: 61 },
        hvac: { grade: 52, condition: 56 },
      }),
      dataSourceNote: '개장(1985)·좌석(22,669석)·규격(95.8/120.5m·4.8m 펜스) 공식 제원 기준, 세부 운영 수치는 시뮬레이션 추정값',
    },
    {
      stadiumId: 'STADIUM_CHANGWON_NCPARK',
      designId: 'design-nc-existing',
      name: '창원 NC파크',
      officialBaseName: '창원 NC파크',
      namingSponsor: 'NC소프트',
      namingRightsAnnualBillion: 2.6,
      namingRightsEndSeason: 2044,
      homeTeams: ['NC'],
      city: '경상남도 창원시 마산회원구',
      openedYear: 2019,
      stadiumType: '부분지붕형',
      maxCapacity: 17891,
      siteMaxCapacity: 22500,
      canAddRoof: true,
      canExpandSeats: true,
      dimensions: {
        leftM: 101,
        leftCenterM: 116,
        centerM: 122,
        rightCenterM: 116,
        rightM: 101,
        fenceHeightM: 3.3,
        asymmetryNote: 'MLB식 개방형 콘코스 · 탁 트인 시야와 쾌적한 최신식 관중 동선',
      },
      turfType: '천연잔디',
      ownershipType: '시립 위탁운영',
      clubRevenueShareRate: 0.85,
      annualRentBillion: 1.5,
      facilityGrade: 88,
      aging: 18,
      fanSatisfaction: 89,
      annualMaintenanceBillion: 3.8,
      imagePath: '/stadiums/nc/existing.jpg',
      facilities: makeFacilities(88, 90, {
        amenities: { grade: 91, condition: 92 },
        seating: { grade: 90, condition: 91 },
        lockerRoom: { grade: 89, condition: 90 },
      }),
      dataSourceNote: '개장(2019)·좌석(17,891석)·규격(101/116/122m) 공식 제원 기준, 세부 운영 수치는 시뮬레이션 추정값',
    },
    {
      stadiumId: 'STADIUM_SEOUL_GOCHEOK',
      designId: 'design-kiwoom-existing',
      name: '고척스카이돔',
      officialBaseName: '고척스카이돔',
      namingSponsor: null,
      namingRightsAnnualBillion: 0,
      homeTeams: ['키움'],
      city: '서울특별시 구로구',
      openedYear: 2015,
      stadiumType: '돔구장',
      maxCapacity: 16000,
      siteMaxCapacity: 17500,
      canAddRoof: false,
      canExpandSeats: false,
      dimensions: {
        leftM: 99,
        leftCenterM: 114,
        centerM: 122,
        rightCenterM: 114,
        rightM: 99,
        fenceHeightM: 4.0,
        asymmetryNote: '국내 최초 완전 폐쇄형 돔구장 (우천취소 0% · 인조잔디 · 부지 협소로 대규모 증축 제한)',
      },
      turfType: '인조잔디',
      ownershipType: '시립 위탁운영',
      clubRevenueShareRate: 0.76,
      annualRentBillion: 2.3,
      facilityGrade: 82,
      aging: 26,
      fanSatisfaction: 81,
      annualMaintenanceBillion: 5.1,
      imagePath: '/stadiums/kiwoom/existing.jpg',
      facilities: makeFacilities(82, 83, {
        hvac: { grade: 91, condition: 90 },
        lighting: { grade: 88, condition: 88 },
        seating: { grade: 74, condition: 78 },
        amenities: { grade: 75, condition: 79 },
      }),
      dataSourceNote: '개장(2015)·좌석(16,000석)·돔구장/인조잔디/규격(99/114/122m·4m 펜스) 공식 제원 기준, 세부 운영 수치는 추정값',
    },
    {
      stadiumId: 'STADIUM_EXPANSION_HOME',
      designId: 'design-expansion-base-1',
      name: '제11구단 홈 볼파크',
      officialBaseName: '제11구단 홈 볼파크',
      namingSponsor: null,
      namingRightsAnnualBillion: 0,
      homeTeams: ['신생'],
      city: '대한민국',
      openedYear: 2027,
      stadiumType: '부분지붕형',
      maxCapacity: 22000,
      siteMaxCapacity: 32000,
      canAddRoof: true,
      canExpandSeats: true,
      dimensions: {
        leftM: 99,
        leftCenterM: 115,
        centerM: 122,
        rightCenterM: 115,
        rightM: 99,
        fenceHeightM: 3.2,
        asymmetryNote: '2027 제11구단 창단 홈구장 (확장 및 25,000석+ 증축·신축 가능)',
      },
      turfType: '천연잔디',
      ownershipType: '시립 위탁운영',
      clubRevenueShareRate: 0.78,
      annualRentBillion: 1.8,
      facilityGrade: 83,
      aging: 5,
      fanSatisfaction: 84,
      annualMaintenanceBillion: 4.2,
      imagePath: '/stadiums/expansion/base-1.webp',
      facilities: makeFacilities(82, 86),
      dataSourceNote: '2027 제11구단 창단 시 사용자 선택 구장·규격·수용 인원으로 자동 동기화',
    },
  ];

  const result: Record<string, StadiumEntity> = {};
  for (const s of specs) {
    result[s.stadiumId] = {
      ...s,
      parkFactors: computeParkFactorsFromSpec(s.dimensions, s.stadiumType, s.turfType),
      constructionSeatReduction: 0,
      temporaryVenueName: null,
    };
  }
  return result;
}

const TEAM_NEW_STADIUM_NAMES: Record<TeamId, [string, string, string]> = {
  LG: ['잠실 트윈스 아레나 파크', '서울 트윈스 프리미엄 볼파크', '잠실 트윈스 그랜드 파크'],
  두산: ['서울 베어스 헤리티지 파크', '잠실 베어스 시그니처 파크', '서울 베어스 그랜드 돔'],
  한화: ['대전 이글스 에코 파크', '한화 이글스 플래그십 볼파크', '대전 이글스 스카이 돔'],
  삼성: ['대구 라이온즈 블루 파크', '삼성 라이온즈 로열 아레나', '대구 라이온즈 크리스탈 돔'],
  KIA: ['광주 타이거즈 빅토리 파크', 'KIA 타이거즈 임페리얼 필드', '광주 타이거즈 그랜드 필드'],
  SSG: ['인천 랜더스 하버 파크', 'SSG 랜더스 시그니처 아레나', '청라 스타필드 돔구장'],
  KT: ['수원 위즈 매직 파크', 'KT 위즈 스마트 프리미엄 파크', '수원 위즈 아레나 파크'],
  롯데: ['부산 자이언츠 마린 파크', '사직 자이언츠 프레스티지 파크', '부산 오션 시그니처 파크'],
  NC: ['창원 다이노스 베이 파크', 'NC 다이노스 넥스트젠 파크', '창원 다이노스 퓨처 파크'],
  키움: ['서울 히어로즈 메트로 파크', '키움 히어로즈 프리미어 볼파크', '서울 히어로즈 뉴 스카이돔'],
  신생: ['퓨처리스틱 웨이브 아레나', '프리미엄 시그니처 볼파크', '그랜드 스카이 돔'],
};

/** 디자인 C(new-3)가 실제 돔·개폐식돔 외관인 구단 (전 구단 개폐식 돔/돔구장 에셋 적용) */
const DOME_VISUAL_THIRD_TEAMS = new Set<TeamId>(ALL_TEAM_IDS);

/**
 * 10개 구단 × 3종 고유 신구장 디자인 카탈로그 (사용자 제작 정적 WebP 에셋과 designId로 1:1 매핑)
 */
export function buildStadiumDesignCatalog(): StadiumDesignCatalogEntry[] {
  const catalog: StadiumDesignCatalogEntry[] = [];
  for (const tid of ALL_TEAM_IDS) {
    const code = TEAM_STADIUM_ASSET_CODE[tid];
    const teamName = KBO_TEAMS[tid].shortName;
    const [openName, premiumName, flagshipName] = TEAM_NEW_STADIUM_NAMES[tid];
    const isThirdDomeVisual = DOME_VISUAL_THIRD_TEAMS.has(tid);
    const isKiwoom = tid === '키움';

    const openDim: StadiumDimensions = {
      leftM: 99,
      leftCenterM: 115,
      centerM: 122,
      rightCenterM: 115,
      rightM: 99,
      fenceHeightM: 3.0,
    };
    const premDim: StadiumDimensions = {
      leftM: 98,
      leftCenterM: 113,
      centerM: 121,
      rightCenterM: 113,
      rightM: 98,
      fenceHeightM: 2.9,
    };
    const domeDim: StadiumDimensions = {
      leftM: 100,
      leftCenterM: 116,
      centerM: 122,
      rightCenterM: 116,
      rightM: 100,
      fenceHeightM: 3.6,
    };

    const isExpansionTeam = tid === '신생';
    const stadiumImgExt = isExpansionTeam ? 'webp' : 'jpg';
    const firstType: StadiumType = isKiwoom || isExpansionTeam ? '부분지붕형' : '개방형';
    const firstSubtitle = isExpansionTeam
      ? '곡선 글래스 캐노피 & 미래지향 파사드 랜드마크 신축 구장'
      : isKiwoom
      ? `${teamName} 전용 현대식 캐노피 볼파크 (디자인 A)`
      : `${teamName} 전용 차세대 개방형 볼파크 (디자인 A)`;

    const secondSubtitle = isExpansionTeam
      ? '대형 윙 캐노피 & 복합 쇼핑·F&B 몰 프리미엄 신축 스타디움'
      : `${teamName} 전용 프리미엄 복합 스타디움 (디자인 B)`;

    const thirdType: StadiumType =
      isKiwoom || isExpansionTeam ? '돔구장' : isThirdDomeVisual ? '개폐식돔' : '부분지붕형';
    const thirdSubtitle = isExpansionTeam
      ? '전천후 대형 아치 돔구장 (우천취소 0% · 최상급 복합 아레나)'
      : isKiwoom
      ? `${teamName} 전용 전천후 차세대 스카이돔 (디자인 C)`
      : isThirdDomeVisual
      ? `${teamName} 전용 전천후 개폐식 돔구장 (디자인 C)`
      : `${teamName} 전용 플래그십 대형 캐노피 볼파크 (디자인 C · 3단계 돔 전환 가능)`;

    catalog.push(
      {
        designId: `design-${code}-new-1`,
        teamId: tid,
        category: 'OPEN',
        name: openName,
        subtitle: firstSubtitle,
        stadiumType: firstType,
        imagePath: `/stadiums/${code}/new-1.${stadiumImgExt}`,
        baseCapacity: 25000,
        minCapacity: 20000,
        maxCapacity: 32000,
        baseCostBillion: isKiwoom ? 160 : 145,
        buildDays: isKiwoom ? 450 : 420,
        annualMaintenanceBillion: isKiwoom ? 5.3 : 5.0,
        expectedAnnualRevenueBillion: isKiwoom ? 45.0 : 42.5,
        facilityGrade: 91,
        defaultDimensions: openDim,
        defaultTurf: '천연잔디',
        parkFactors: computeParkFactorsFromSpec(openDim, firstType, '천연잔디'),
        pros: isKiwoom
          ? ['합리적 건설비와 짧은 공사 기간', '대형 파사드 캐노피로 쾌적한 관람 환경', '균형 잡힌 KBO 표준 파크팩터']
          : ['합리적 건설비와 짧은 공사 기간', '천연잔디·개방형 콘코스로 높은 팬 친화성', '균형 잡힌 KBO 표준 파크팩터'],
        cons: ['우천 취소 리스크 일부 존재', '완전 돔구장 대비 혹서기 변수'],
      },
      {
        designId: `design-${code}-new-2`,
        teamId: tid,
        category: 'PREMIUM',
        name: premiumName,
        subtitle: secondSubtitle,
        stadiumType: '부분지붕형',
        imagePath: `/stadiums/${code}/new-2.${stadiumImgExt}`,
        baseCapacity: 28500,
        minCapacity: 22000,
        maxCapacity: 35000,
        baseCostBillion: 210,
        buildDays: 540,
        annualMaintenanceBillion: 6.2,
        expectedAnnualRevenueBillion: 54.0,
        facilityGrade: 95,
        defaultDimensions: premDim,
        defaultTurf: '하이브리드잔디',
        parkFactors: computeParkFactorsFromSpec(premDim, '부분지붕형', '하이브리드잔디'),
        pros: ['VIP·스카이박스·F&B 복합 매출 극대화', '대형 캐노피 지붕으로 쾌적한 관람 환경', '최상위 선수단 훈련·의료 인프라'],
        cons: ['중상급 건설비 및 유지비 부담', '약간 타자친화적인 외야 규격'],
      },
      {
        designId: `design-${code}-new-3`,
        teamId: tid,
        category: 'DOME',
        name: flagshipName,
        subtitle: thirdSubtitle,
        stadiumType: thirdType,
        imagePath: `/stadiums/${code}/new-3.${stadiumImgExt}`,
        baseCapacity: 30000,
        minCapacity: 23000,
        maxCapacity: 38000,
        baseCostBillion: isThirdDomeVisual ? 285 : 245,
        buildDays: isThirdDomeVisual ? 680 : 600,
        annualMaintenanceBillion: isThirdDomeVisual ? 7.8 : 6.8,
        expectedAnnualRevenueBillion: isThirdDomeVisual ? 64.0 : 60.0,
        facilityGrade: isThirdDomeVisual ? 98 : 97,
        defaultDimensions: domeDim,
        defaultTurf: '하이브리드잔디',
        parkFactors: computeParkFactorsFromSpec(domeDim, thirdType, '하이브리드잔디'),
        pros: isThirdDomeVisual
          ? ['우천 취소 0% · 전천후 쾌적한 냉난방', '비시즌 대형 행사·콘서트 등 부가 수익 극대화', '리그 최고 수준의 구단 브랜드·명명권 가치']
          : ['30,000석급 초대형 관중 수용력과 최상급 스카이박스', '대형 부분지붕과 탁 트인 시야의 랜드마크 직관 경험', '리그 최고 수준의 구단 브랜드·명명권 가치 (3단계에서 돔 전환 가능)'],
        cons: isThirdDomeVisual
          ? ['가장 높은 총사업비 및 긴 공사 기간', '연간 냉난방·유지비 지출이 큼']
          : ['높은 총사업비 및 긴 공사 기간', '완전 돔구장 대비 우천 취소 변수 일부 존재'],
      }
    );
  }
  return catalog;
}

export const STADIUM_DESIGN_CATALOG: StadiumDesignCatalogEntry[] = buildStadiumDesignCatalog();

export function getTeamStadiumDesigns(teamId: TeamId): StadiumDesignCatalogEntry[] {
  return STADIUM_DESIGN_CATALOG.filter((d) => d.teamId === teamId);
}

export function findStadiumDesignById(designId: string): StadiumDesignCatalogEntry | undefined {
  return STADIUM_DESIGN_CATALOG.find((d) => d.designId === designId);
}

export function createDefaultTicketPricing(teamId: TeamId): TicketPricingConfig {
  const demand = KBO_TEAMS[teamId]?.ticketDemandMultiplier ?? 1.0;
  const basePricesKrw = {} as Record<TicketSeatTierKey, number>;
  const seatShares = {} as Record<TicketSeatTierKey, number>;
  for (const tier of TICKET_SEAT_TIERS) {
    basePricesKrw[tier.key] = Math.round((tier.defaultPriceKrw * (0.94 + demand * 0.06)) / 500) * 500;
    seatShares[tier.key] = tier.defaultShare;
  }
  return {
    basePricesKrw,
    contextMultipliers: { ...DEFAULT_TICKET_CONTEXT_MULTIPLIERS },
    seatShares,
  };
}
