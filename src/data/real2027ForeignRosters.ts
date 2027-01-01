import { calculateKoreanFullAge, parseIsoDate } from '../engine/ageEngine';
import { isMilitaryServing } from '../engine/militaryEngine';
import {
  ensurePlayerOotpRatingsInPlace,
  syncPitchSummaryFromOotpInPlace,
} from '../engine/ootpRatingsEngine';
import { ensurePlayerPositionProficiencyInPlace } from '../engine/positionEngine';
import { emptyBatterStats, emptyPitcherStats } from '../engine/stats';
import { REAL_KBO_RETIRED_NUMBERS } from './playerMetadata';
import {
  CareerBatterStats,
  CareerPitcherStats,
  CareerSave,
  PitchTypeName,
  Player,
  PlayerTeamHistoryEntry,
  Position,
  TeamId,
  V18BattingRatings,
  V18PitchingRatings,
  V18SeasonStatRecord,
} from '../types/kbo';

export interface Real2027ForeignDepartureSpec {
  v18SourceId: string;
  teamId: TeamId;
  name: string;
  targetTier: '제외후보' | '해외이적';
  releaseDate: string;
  releaseNote: string;
  overseasDestination?: string;
}

export interface Real2027ForeignRetainUpdateSpec {
  v18SourceId: string;
  teamId: TeamId;
  name: string;
  ability?: number;
  potential?: number;
  annualSalaryUsd: number;
  signingBonusUsd: number;
  totalValueUsd: number;
  years?: number;
  endSeason?: number;
  contractNote: string;
  /** 발표 전 이 게임이 쓰던 계약 문구 (기존 세이브 정정용) */
  previousNote?: string;
  kboAdaptation?: number;
}

export interface Real2027ForeignAdditionSpec {
  id: string;
  teamId: TeamId;
  name: string;
  isVirtual?: boolean;
  category: '외국인' | '아시아쿼터';
  role: '투수' | '타자';
  position: Position;
  pitchRole?: Player['pitchRole'];
  secondaryPositions?: Position[];
  birthDate: string;
  heightCm: number;
  weightKg: number;
  throws: 'L' | 'R';
  bats: 'L' | 'R' | 'S';
  nationality: string;
  previousLeagueClub: string;
  ability: number;
  potential: number;
  years: number;
  annualSalaryUsd: number;
  signingBonusUsd: number;
  totalValueUsd: number;
  contractNote: string;
  kboAdaptation: number;
  foreignAdaptationProfile: NonNullable<Player['foreignAdaptationProfile']>;
  preferredUniformNumber?: number;
  battingRatings?: V18BattingRatings;
  pitchingRatings?: V18PitchingRatings;
  /** 보도·공식 스카우팅으로 확인된 구속·구종 프로필 (선택) */
  verifiedPitchProfile?: {
    avgVelocityKmh: number;
    maxVelocityKmh: number;
    pitches: readonly { name: PitchTypeName; cur: number; pot: number; usagePct: number }[];
  };
  careerTeamHistory: PlayerTeamHistoryEntry[];
  historicalSeasons?: V18SeasonStatRecord[];
  careerPitcherStats?: CareerPitcherStats;
  careerBatterStats?: CareerBatterStats;
}

/**
 * 2026시즌 종료 후 이탈(재계약 포기 · 보류 제외 · MLB/NPB 이적)한 구단별 외국인·아시아쿼터 명단
 * - 2026년 12월 9일 기준 KBO 공식 보류선수 공시 및 구단 발표 반영
 */
export const REAL_2027_FOREIGN_DEPARTURES: readonly Real2027ForeignDepartureSpec[] = [
  // LG
  {
    v18SourceId: 'v15-0034',
    teamId: 'LG',
    name: '치리노즈',
    targetTier: '제외후보',
    releaseDate: '2026-11-30',
    releaseNote: '2026시즌 중 교체 이탈 · LG 2027 외국인 투수 트리스턴 백 영입',
  },
  {
    v18SourceId: 'v15-0021',
    teamId: 'LG',
    name: '웰즈',
    targetTier: '제외후보',
    releaseDate: '2026-08-15',
    releaseNote: '2026시즌 중 부상 교체 이탈 · LG 아시아쿼터 준 케네딘 대체 영입 및 2027 재계약',
  },
  // 한화
  {
    v18SourceId: 'v15-0079',
    teamId: '한화',
    name: '에르난데즈',
    targetTier: '제외후보',
    releaseDate: '2026-11-30',
    releaseNote: '2026시즌 중 교체 이탈 · 한화 2027 외국인 투수 트로우 왓센 영입',
  },
  {
    v18SourceId: '2026-HH-24',
    teamId: '한화',
    name: '화이토',
    targetTier: '제외후보',
    releaseDate: '2026-11-30',
    releaseNote: '2026시즌 종료 후 보류 제외 · 한화 2027 외국인 투수 제신 숄튼즈 영입',
  },
  {
    v18SourceId: '2026-HH-30',
    teamId: '한화',
    name: '페라저',
    targetTier: '제외후보',
    releaseDate: '2026-12-23',
    releaseNote: '2026시즌 종료 후 결별 · 한화 2027 외국인 타자 스튜어트 페어차일 영입',
  },
  // SSG
  {
    v18SourceId: 'v15-0157',
    teamId: 'SSG',
    name: '화이토',
    targetTier: '제외후보',
    releaseDate: '2026-11-30',
    releaseNote: '2026시즌 중 교체 이탈 · SSG 2027 페드라 아빌로 다년 재계약',
  },
  {
    v18SourceId: 'v15-0156',
    teamId: 'SSG',
    name: '베니지아누',
    targetTier: '제외후보',
    releaseDate: '2026-11-30',
    releaseNote: '2026시즌 중 교체 이탈 · SSG 2027 외국인 투수 라이안 리차드센 영입',
  },
  {
    v18SourceId: '2026-SSG-27',
    teamId: 'SSG',
    name: '에레디오',
    targetTier: '제외후보',
    releaseDate: '2026-12-05',
    releaseNote: '2026시즌 종료 후 결별 · SSG 2027 외국인 타자 리즈 하인스 영입',
  },
  {
    v18SourceId: 'v15-0155',
    teamId: 'SSG',
    name: '타케도',
    targetTier: '제외후보',
    releaseDate: '2026-11-30',
    releaseNote: '2026시즌 종료 후 보류 제외 · SSG 2027 아시아쿼터 이와시토 다이킨 영입',
  },
  // 삼성
  {
    v18SourceId: 'v15-0200',
    teamId: '삼성',
    name: '매눙',
    targetTier: '제외후보',
    releaseDate: '2026-03-25',
    releaseNote: '2026시즌 개막 직전 부상 이탈 (대체 크리즈 페댁 시즌 종료 후 JPB 지바 웨이브스 이적 · 2027 1자리 공석)',
  },
  {
    v18SourceId: 'v15-0201',
    teamId: '삼성',
    name: '미야진',
    targetTier: '제외후보',
    releaseDate: '2026-11-30',
    releaseNote: '2026시즌 종료 후 결별 · 삼성 2027 아시아쿼터 젝 오러클룬 영입',
  },
  // NC
  {
    v18SourceId: 'v15-0283',
    teamId: 'NC',
    name: '라일린',
    targetTier: '해외이적',
    releaseDate: '2026-12-03',
    releaseNote: '2026시즌 종료 후 APB 뉴욕 메트로스 이적 (2년 최대 700만 달러)',
    overseasDestination: 'APB 뉴욕 메트로스',
  },
  {
    v18SourceId: 'v15-0284',
    teamId: 'NC',
    name: '테일렌',
    targetTier: '제외후보',
    releaseDate: '2026-11-30',
    releaseNote: '2026시즌 종료 후 보류 제외 · NC 2027 외국인 전면 교체 진행',
  },
  // KT
  {
    v18SourceId: 'v15-0328',
    teamId: 'KT',
    name: '보쉴린',
    targetTier: '제외후보',
    releaseDate: '2026-11-30',
    releaseNote: '2026시즌 중 교체 이탈 · KT 2027 데이비즈 대니알 재계약',
  },
  {
    v18SourceId: 'v15-0329',
    teamId: 'KT',
    name: '사우아',
    targetTier: '제외후보',
    releaseDate: '2026-11-30',
    releaseNote: '2026시즌 중 교체 이탈 (후임 로건 앨런 보류 제외 · 2027 1자리 공석)',
  },
  {
    v18SourceId: '2026-KT-11',
    teamId: 'KT',
    name: '스기모트',
    targetTier: '해외이적',
    releaseDate: '2026-11-30',
    releaseNote: '2026시즌 홀드왕 활약 후 JPB 후쿠오카 팔콘스 이적 · KT 2027 아시아쿼터 루이즈 소푸 영입',
    overseasDestination: 'JPB 후쿠오카 팔콘스',
  },
  // 롯데
  {
    v18SourceId: 'v15-0405',
    teamId: '롯데',
    name: '쿄야머',
    targetTier: '제외후보',
    releaseDate: '2026-06-15',
    releaseNote: '2026시즌 중 교체 이탈 · 롯데 아시아쿼터 이이무로 쇼토 영입 및 2027 재계약',
  },
  // KIA
  {
    v18SourceId: 'v15-0481',
    teamId: 'KIA',
    name: '데이르',
    targetTier: '제외후보',
    releaseDate: '2026-06-20',
    releaseNote: '2026시즌 중 교체 이탈 · KIA 아시아쿼터 시라카워 케이수 영입 및 2027 재계약',
  },
  // 두산
  {
    v18SourceId: '2026-OB-39',
    teamId: '두산',
    name: '잭로고',
    targetTier: '제외후보',
    releaseDate: '2026-11-30',
    releaseNote: '2026시즌 종료 후 보류 제외 · 두산 2027 외국인 투수 호소 수아레스 영입',
  },
  {
    v18SourceId: 'v15-0533',
    teamId: '두산',
    name: '플렉슨',
    targetTier: '제외후보',
    releaseDate: '2026-11-30',
    releaseNote: '2026시즌 중 교체 이탈 (후임 웨스 벤자민 보류 제외 · 2027 외국인 전면 재편)',
  },
  {
    v18SourceId: 'v15-0560',
    teamId: '두산',
    name: '카메룬',
    targetTier: '제외후보',
    releaseDate: '2026-11-30',
    releaseNote: '2026시즌 중 교체 이탈 (후임 유니오 세베리노 보류 제외 · 2027 외국인 타자 공석)',
  },
  {
    v18SourceId: 'v15-0532',
    teamId: '두산',
    name: '타무로',
    targetTier: '제외후보',
    releaseDate: '2026-11-30',
    releaseNote: '2026시즌 중 교체 이탈 · 두산 아시아쿼터 타카도 타쿠트 2027 재계약',
  },
  // 키움
  {
    v18SourceId: 'v15-0579',
    teamId: '키움',
    name: '와일즈',
    targetTier: '제외후보',
    releaseDate: '2026-11-30',
    releaseNote: '2026시즌 종료 후 결별 · 키움 2027 외국인 타자 2명 체제(데이비센·히우로) 확정',
  },
  {
    v18SourceId: 'v15-0581',
    teamId: '키움',
    name: '유트',
    targetTier: '제외후보',
    releaseDate: '2026-11-30',
    releaseNote: '2026시즌 종료 후 보류 제외 · 키움 2027 아시아쿼터 후쿠타닌 코진 영입',
  },
];

/** 게임 DB 작성 뒤 재계약이 발표된 외국인: 예전 '보류권 유지' 계약 그대로인 개막 전 세이브만 발표 조건으로 교체 */
export function applyAnnounced2027ForeignRenewalsInPlace(career: CareerSave): void {
  if (career.season !== 2027 || career.gamesPlayed > 0) return;
  for (const upd of REAL_2027_FOREIGN_RETAIN_UPDATES) {
    if (!upd.previousNote) continue;
    for (const p of Object.values(career.players)) {
      if (p.teamId !== upd.teamId || p.contract?.note !== upd.previousNote) continue;
      if (p.contract.status !== '확정' || career.editorOriginals?.players?.[p.id]) continue;
      p.contract = {
        ...p.contract,
        annualSalary: upd.annualSalaryUsd,
        signingBonus: upd.signingBonusUsd,
        totalValue: upd.totalValueUsd,
        note: upd.contractNote,
      };
    }
  }
}

/**
 * 2027시즌 재계약 확정 또는 보류권 유지 기존 외국인·아시아쿼터 계약·능력치 최신화
 */
export const REAL_2027_FOREIGN_RETAIN_UPDATES: readonly Real2027ForeignRetainUpdateSpec[] = [
  // LG
  {
    v18SourceId: '2026-LG-30',
    teamId: 'LG',
    name: '톨허스토',
    ability: 82,
    potential: 84,
    annualSalaryUsd: 900_000,
    signingBonusUsd: 300_000,
    totalValueUsd: 1_200_000,
    contractNote: '2027 LG 트윈스 재계약 확정 (총액 120만 달러)',
    kboAdaptation: 88,
  },
  {
    v18SourceId: '2026-LG-23',
    teamId: 'LG',
    name: '오스턴',
    annualSalaryUsd: 1_600_000,
    signingBonusUsd: 400_000,
    totalValueUsd: 2_000_000,
    contractNote: '2027 LG 트윈스 재계약 확정 (총액 200만 달러)',
    kboAdaptation: 96,
  },
  // 한화
  {
    v18SourceId: 'v15-0080',
    teamId: '한화',
    name: '왕옌창',
    annualSalaryUsd: 250_000,
    signingBonusUsd: 50_000,
    totalValueUsd: 300_000,
    contractNote: '2027 한화 이글스 아시아쿼터 재계약 확정 (총액 30만 달러)',
    kboAdaptation: 90,
  },
  // 삼성 (2026-12-17 재계약 공식 발표 반영)
  {
    v18SourceId: '2026-SS-75',
    teamId: '삼성',
    name: '후라드',
    annualSalaryUsd: 1_300_000,
    signingBonusUsd: 300_000,
    totalValueUsd: 1_700_000,
    contractNote: '2027 삼성 라이온즈 재계약 확정 (최대 170만 달러 · 보장 160만 / 인센티브 10만)',
    previousNote: '2027 삼성 라이온즈 보류권 유지 (통합우승 에이스 · 총액 170만 달러 기준)',
    kboAdaptation: 94,
  },
  {
    v18SourceId: '2026-SS-0',
    teamId: '삼성',
    name: '디아스',
    annualSalaryUsd: 1_200_000,
    signingBonusUsd: 200_000,
    totalValueUsd: 1_400_000,
    contractNote: '2027 삼성 라이온즈 재계약 확정 (총액 140만 달러 전액 보장)',
    previousNote: '2027 삼성 라이온즈 보류권 유지 (통합우승 4번타자 · 총액 160만 달러 기준)',
    kboAdaptation: 94,
  },
  // NC
  {
    v18SourceId: '2026-NC-11',
    teamId: 'NC',
    name: '토도',
    ability: 72,
    potential: 75,
    annualSalaryUsd: 170_000,
    signingBonusUsd: 40_000,
    totalValueUsd: 210_000,
    contractNote: '2027 NC 다이노스 아시아쿼터 재계약 확정 (총액 21만 달러 · 2026 규정이닝 8승)',
    kboAdaptation: 88,
  },
  // KT
  {
    v18SourceId: '2026-KT-34',
    teamId: 'KT',
    name: '힐리어도',
    ability: 89,
    potential: 89,
    annualSalaryUsd: 1_200_000,
    signingBonusUsd: 300_000,
    totalValueUsd: 1_500_000,
    contractNote: '2027 KT 위즈 재계약 확정 (총액 150만 달러 · 2026 44홈런 139타점 타점왕·외야수 GG)',
    kboAdaptation: 92,
  },
  // 롯데
  {
    v18SourceId: '2026-LT-29',
    teamId: '롯데',
    name: '레이예즈',
    ability: 90,
    potential: 90,
    annualSalaryUsd: 1_400_000,
    signingBonusUsd: 400_000,
    totalValueUsd: 1_800_000,
    contractNote: '2027 롯데 자이언츠 재계약 확정 (총액 180만 달러 · 2026 211안타 KBO 신기록·외야수 GG)',
    kboAdaptation: 96,
  },
  {
    v18SourceId: 'v15-0392',
    teamId: '롯데',
    name: '로드리게즈',
    annualSalaryUsd: 1_050_000,
    signingBonusUsd: 250_000,
    totalValueUsd: 1_300_000,
    contractNote: '2027 롯데 자이언츠 재계약 확정 (총액 130만 달러 · 2026 10승 선발)',
    previousNote: '2027 롯데 자이언츠 보류권 유지 (2026 10승 선발 · 재계약 추진)',
    kboAdaptation: 86,
  },
  {
    v18SourceId: 'v15-0401',
    teamId: '롯데',
    name: '비슬린',
    annualSalaryUsd: 900_000,
    signingBonusUsd: 200_000,
    totalValueUsd: 1_100_000,
    contractNote: '2027 롯데 자이언츠 재계약 확정 (총액 110만 달러 · 2026 10승 159K)',
    previousNote: '2027 롯데 자이언츠 보류권 유지 (2026 10승 159K)',
    kboAdaptation: 82,
  },
  // KIA
  {
    v18SourceId: 'v15-0451',
    teamId: 'KIA',
    name: '네이르',
    annualSalaryUsd: 1_600_000,
    signingBonusUsd: 200_000,
    totalValueUsd: 1_800_000,
    contractNote: '2027 KIA 타이거즈 재계약 확정 (총액 180만 달러 · 2026 183이닝 13승 ERA 3.49)',
    previousNote: '2027 KIA 타이거즈 보류권 유지 (2026 183이닝 13승 ERA 3.49 · 재계약 추진)',
    kboAdaptation: 95,
  },
  {
    v18SourceId: '2026-HT-33',
    teamId: 'KIA',
    name: '올렌',
    annualSalaryUsd: 1_300_000,
    signingBonusUsd: 200_000,
    totalValueUsd: 1_500_000,
    contractNote: '2027 KIA 타이거즈 재계약 확정 (총액 150만 달러 · 2026 178이닝 11승 ERA 3.13)',
    previousNote: '2027 KIA 타이거즈 보류권 유지 (2026 178이닝 11승 ERA 3.13 · 재계약 추진)',
    kboAdaptation: 92,
  },
  {
    v18SourceId: '2026-HT-26',
    teamId: 'KIA',
    name: '카스트라',
    annualSalaryUsd: 1_100_000,
    signingBonusUsd: 200_000,
    totalValueUsd: 1_300_000,
    contractNote: '2027 KIA 타이거즈 재계약 확정 (총액 130만 달러 · 2026 타율 .327 21홈런 OPS .928)',
    previousNote: '2027 KIA 타이거즈 보류권 유지 (2026 타율 .327 21홈런 OPS .928 · 재계약 추진)',
    kboAdaptation: 90,
  },
  // 키움
  {
    v18SourceId: 'v15-0577',
    teamId: '키움',
    name: '알칸타로',
    annualSalaryUsd: 900_000,
    signingBonusUsd: 200_000,
    totalValueUsd: 1_100_000,
    contractNote: '2027 키움 히어로즈 재계약 확정 (총액 110만 달러 · 2026 155.2이닝)',
    kboAdaptation: 94,
  },
  {
    v18SourceId: 'v15-0295',
    teamId: '키움',
    name: '데이비센',
    annualSalaryUsd: 850_000,
    signingBonusUsd: 250_000,
    totalValueUsd: 1_100_000,
    contractNote: '2027 키움 히어로즈 재계약 확정 (총액 110만 달러 · 2026 후반기 20홈런)',
    kboAdaptation: 94,
  },
];

/**
 * 2027시즌 신규 영입 · 2026 시즌 중 대체 합류 후 2027 재계약 확정 실존 외국인·아시아쿼터 18인
 */
export const REAL_2027_FOREIGN_ADDITIONS: readonly Real2027ForeignAdditionSpec[] = [
  // 1. LG 트리스턴 백
  {
    id: '2027-LG-BECK',
    teamId: 'LG',
    name: '트리스턴 백',
    category: '외국인',
    role: '투수',
    position: 'SP',
    pitchRole: '선발',
    birthDate: '1996-06-24',
    heightCm: 193,
    weightKg: 88,
    throws: 'R',
    bats: 'R',
    nationality: '미국',
    previousLeagueClub: 'APB 샌프란시스코 골든스 · AAA 새크라멘토',
    ability: 81,
    potential: 83,
    years: 1,
    annualSalaryUsd: 578_000,
    signingBonusUsd: 300_000,
    totalValueUsd: 878_000,
    contractNote: '2027 LG 트윈스 신규 영입 확정 (총액 87만 8,000달러 · 계약금 30만/연봉 57.8만)',
    kboAdaptation: 72,
    foreignAdaptationProfile: '표준',
    preferredUniformNumber: 46,
    pitchingRatings: {
      stuff: 84,
      control: 80,
      hr_prevention: 79,
      stamina_proxy: 80,
      run_prevention: 81,
      traffic_control: 80,
      clutch: 78,
      injury_resistance: 74,
      overall_pitching: 81,
    },
    careerTeamHistory: [
      { teamLabel: 'San Francisco Goldens (APB)', fromSeason: 2023, toSeason: 2026, league: 'MLB', mlbTeamName: 'San Francisco Goldens' },
      { teamLabel: 'LG 트윈스', teamId: 'LG', fromSeason: 2027, toSeason: 2027, note: '2027 신규 외국인 투수' },
    ],
  },
  // 2. LG 준 케네딘 (AQ)
  {
    id: '2027-LG-KENNEDY',
    teamId: 'LG',
    name: '준 케네딘',
    category: '아시아쿼터',
    role: '투수',
    position: 'RP',
    pitchRole: '필승조',
    birthDate: '1994-09-20',
    heightCm: 203,
    weightKg: 100,
    throws: 'L',
    bats: 'L',
    nationality: '호주',
    previousLeagueClub: 'ABL 멜버른 에이시스 · KBO LG 트윈스',
    ability: 73,
    potential: 74,
    years: 1,
    annualSalaryUsd: 150_000,
    signingBonusUsd: 50_000,
    totalValueUsd: 200_000,
    contractNote: '2027 LG 트윈스 아시아쿼터 재계약 확정 (총액 20만 달러 · 2026 23G 10홀드 ERA 3.80)',
    kboAdaptation: 86,
    foreignAdaptationProfile: '빠른적응',
    preferredUniformNumber: 54,
    pitchingRatings: {
      stuff: 76,
      control: 74,
      hr_prevention: 74,
      stamina_proxy: 46,
      run_prevention: 75,
      traffic_control: 77,
      clutch: 76,
      injury_resistance: 78,
      overall_pitching: 73,
    },
    careerTeamHistory: [
      { teamLabel: 'LG 트윈스', teamId: 'LG', fromSeason: 2026, toSeason: 2027, note: '2026 대체 아시아쿼터 합류 · 2027 재계약' },
    ],
    historicalSeasons: [
      { season: 2026, team: 'LG', G: 23, IP: '23.2', W: 1, L: 2, SV: 0, HLD: 10, ER: 10, ERA: 3.8, WHIP: 1.06, SO: 23, BB: 9, H: 16, HR: 2 },
    ],
    careerPitcherStats: { seasons: 1, G: 23, W: 1, L: 2, SV: 0, HLD: 10, outs: 71, ER: 10, H: 16, BB: 9, SO: 23 },
  },
  // 3. 한화 트로우 왓센
  {
    id: '2027-HH-WATSON',
    teamId: '한화',
    name: '트로우 왓센',
    category: '외국인',
    role: '투수',
    position: 'SP',
    pitchRole: '선발',
    birthDate: '1997-06-11',
    heightCm: 188,
    weightKg: 86,
    throws: 'R',
    bats: 'R',
    nationality: '미국',
    previousLeagueClub: 'AAA 버팔로 바이슨스 (토론토 산하)',
    ability: 81,
    potential: 83,
    years: 1,
    annualSalaryUsd: 700_000,
    signingBonusUsd: 300_000,
    totalValueUsd: 1_000_000,
    contractNote: '2027 한화 이글스 신규 영입 확정 (총액 100만 달러 · 최고 157km/h 우완)',
    kboAdaptation: 72,
    foreignAdaptationProfile: '표준',
    preferredUniformNumber: 40,
    pitchingRatings: {
      stuff: 87,
      control: 75,
      hr_prevention: 79,
      stamina_proxy: 78,
      run_prevention: 80,
      traffic_control: 78,
      clutch: 79,
      injury_resistance: 78,
      overall_pitching: 81,
    },
    careerTeamHistory: [
      { teamLabel: '한화 이글스', teamId: '한화', fromSeason: 2027, toSeason: 2027, note: '2027 신규 외국인 투수' },
    ],
  },
  // 4. 한화 제신 숄튼즈
  {
    id: '2027-HH-SCHOLTENS',
    teamId: '한화',
    name: '제신 숄튼즈',
    category: '외국인',
    role: '투수',
    position: 'SP',
    pitchRole: '선발',
    birthDate: '1994-04-06',
    heightCm: 193,
    weightKg: 104,
    throws: 'R',
    bats: 'R',
    nationality: '미국',
    previousLeagueClub: 'APB 탬파베이 선레이즈 · APB 시카고 사우스사이더스',
    ability: 82,
    potential: 83,
    years: 1,
    annualSalaryUsd: 750_000,
    signingBonusUsd: 125_000,
    totalValueUsd: 875_000,
    contractNote: '2027 한화 이글스 신규 영입 확정 (총액 87만 5,000달러 · 2026 APB 탬파베이 5승 ERA 4.34)',
    kboAdaptation: 74,
    foreignAdaptationProfile: '빠른적응',
    preferredUniformNumber: 55,
    pitchingRatings: {
      stuff: 83,
      control: 83,
      hr_prevention: 81,
      stamina_proxy: 82,
      run_prevention: 82,
      traffic_control: 82,
      clutch: 80,
      injury_resistance: 80,
      overall_pitching: 82,
    },
    careerTeamHistory: [
      { teamLabel: 'Chicago Southsiders (APB)', fromSeason: 2023, toSeason: 2023, league: 'MLB', mlbTeamName: 'Chicago Southsiders' },
      { teamLabel: 'Tampa Bay Sunrays (APB)', fromSeason: 2026, toSeason: 2026, league: 'MLB', mlbTeamName: 'Tampa Bay Sunrays' },
      { teamLabel: '한화 이글스', teamId: '한화', fromSeason: 2027, toSeason: 2027, note: '2027 신규 외국인 투수' },
    ],
  },
  // 5. SSG 페드라 아빌로
  {
    id: '2027-SSG-AVILA',
    teamId: 'SSG',
    name: '페드라 아빌로',
    category: '외국인',
    role: '투수',
    position: 'SP',
    pitchRole: '선발',
    birthDate: '1997-01-14',
    heightCm: 180,
    weightKg: 77,
    throws: 'R',
    bats: 'R',
    nationality: '베네수엘라',
    previousLeagueClub: 'APB 클리블랜드 센티널스 · KBO SSG 랜더스',
    ability: 88,
    potential: 88,
    years: 2,
    annualSalaryUsd: 1_400_000,
    signingBonusUsd: 300_000,
    totalValueUsd: 3_100_000,
    contractNote: '2027~2028 SSG 랜더스 2년 다년 재계약 확정 (최대 총액 310만 달러 · 2026 9승 2패 ERA 1.44)',
    kboAdaptation: 96,
    foreignAdaptationProfile: '빠른적응',
    preferredUniformNumber: 33,
    pitchingRatings: {
      stuff: 90,
      control: 84,
      hr_prevention: 87,
      stamina_proxy: 86,
      run_prevention: 91,
      traffic_control: 88,
      clutch: 88,
      injury_resistance: 82,
      overall_pitching: 88,
    },
    careerTeamHistory: [
      { teamLabel: 'San Diego Navigators (APB)', fromSeason: 2019, toSeason: 2024, league: 'MLB', mlbTeamName: 'San Diego Navigators' },
      { teamLabel: 'Cleveland Sentinels (APB)', fromSeason: 2024, toSeason: 2024, league: 'MLB', mlbTeamName: 'Cleveland Sentinels' },
      { teamLabel: 'SSG 랜더스', teamId: 'SSG', fromSeason: 2026, toSeason: 2027, note: '2026 대체 합류 ERA 1.44 · 2027~2028 2년 다년 재계약' },
    ],
    historicalSeasons: [
      { season: 2026, team: 'SSG', G: 14, IP: '93.2', W: 9, L: 2, SV: 0, HLD: 0, ER: 15, ERA: 1.44, WHIP: 1.0, SO: 93, BB: 24, H: 70, HR: 4 },
    ],
    careerPitcherStats: { seasons: 1, G: 14, W: 9, L: 2, SV: 0, HLD: 0, outs: 281, ER: 15, H: 70, BB: 24, SO: 93 },
  },
  // 6. SSG 라이안 리차드센
  {
    id: '2027-SSG-RICHARDSON',
    teamId: 'SSG',
    name: '라이안 리차드센',
    category: '외국인',
    role: '투수',
    position: 'SP',
    pitchRole: '선발',
    birthDate: '2000-01-18',
    heightCm: 188,
    weightKg: 93,
    throws: 'R',
    bats: 'S',
    nationality: '미국',
    previousLeagueClub: 'APB 신시내티 리버맨 · APB 밀워키 파운더스',
    ability: 80,
    potential: 83,
    years: 1,
    annualSalaryUsd: 800_000,
    signingBonusUsd: 200_000,
    totalValueUsd: 1_000_000,
    contractNote: '2027 SSG 랜더스 신규 영입 확정 (총액 100만 달러)',
    kboAdaptation: 70,
    foreignAdaptationProfile: '표준',
    preferredUniformNumber: 44,
    pitchingRatings: {
      stuff: 85,
      control: 74,
      hr_prevention: 78,
      stamina_proxy: 79,
      run_prevention: 79,
      traffic_control: 76,
      clutch: 77,
      injury_resistance: 78,
      overall_pitching: 80,
    },
    careerTeamHistory: [
      { teamLabel: 'Cincinnati Rivermen (APB)', fromSeason: 2023, toSeason: 2026, league: 'MLB', mlbTeamName: 'Cincinnati Rivermen' },
      { teamLabel: 'SSG 랜더스', teamId: 'SSG', fromSeason: 2027, toSeason: 2027, note: '2027 신규 외국인 투수' },
    ],
  },
  // 7. SSG 리즈 하인스
  {
    id: '2027-SSG-HINDS',
    teamId: 'SSG',
    name: '리즈 하인스',
    category: '외국인',
    role: '타자',
    position: 'RF',
    secondaryPositions: ['LF', 'CF', 'DH'],
    birthDate: '2000-09-05',
    heightCm: 193,
    weightKg: 98,
    throws: 'R',
    bats: 'R',
    nationality: '미국',
    previousLeagueClub: 'APB 신시내티 리버맨 · AAA 루이빌 배츠',
    ability: 81,
    potential: 84,
    years: 1,
    annualSalaryUsd: 700_000,
    signingBonusUsd: 178_000,
    totalValueUsd: 878_000,
    contractNote: '2027 SSG 랜더스 신규 영입 확정 (총액 87만 8,000달러 · 호타준족 외야 거포)',
    kboAdaptation: 70,
    foreignAdaptationProfile: '표준',
    preferredUniformNumber: 27,
    battingRatings: {
      contact: 74,
      power: 88,
      discipline: 72,
      avoid_k: 62,
      steal_production: 78,
      availability: 80,
      fielding: 78,
      arm: 85,
      speed: 80,
      injury_resistance: 79,
      overall_offense: 82,
    },
    careerTeamHistory: [
      { teamLabel: 'Cincinnati Rivermen (APB)', fromSeason: 2024, toSeason: 2026, league: 'MLB', mlbTeamName: 'Cincinnati Rivermen' },
      { teamLabel: 'SSG 랜더스', teamId: 'SSG', fromSeason: 2027, toSeason: 2027, note: '2027 신규 외국인 타자' },
    ],
  },
  // 8. SSG 이와시토 다이킨 (AQ)
  {
    id: '2027-SSG-IWASHITA',
    teamId: 'SSG',
    name: '이와시토 다이킨',
    category: '아시아쿼터',
    role: '투수',
    position: 'RP',
    pitchRole: '필승조',
    birthDate: '1996-10-02',
    heightCm: 181,
    weightKg: 88,
    throws: 'R',
    bats: 'R',
    nationality: '일본',
    previousLeagueClub: 'JPB 지바 웨이브스 마린스 · 일본 독립리그 MVP',
    ability: 71,
    potential: 73,
    years: 1,
    annualSalaryUsd: 120_000,
    signingBonusUsd: 30_000,
    totalValueUsd: 150_000,
    contractNote: '2027 SSG 랜더스 아시아쿼터 신규 영입 확정 (총액 15만 달러)',
    kboAdaptation: 76,
    foreignAdaptationProfile: '빠른적응',
    preferredUniformNumber: 46,
    pitchingRatings: {
      stuff: 74,
      control: 71,
      hr_prevention: 71,
      stamina_proxy: 54,
      run_prevention: 72,
      traffic_control: 72,
      clutch: 73,
      injury_resistance: 75,
      overall_pitching: 71,
    },
    careerTeamHistory: [
      { teamLabel: 'SSG 랜더스', teamId: 'SSG', fromSeason: 2027, toSeason: 2027, note: '2027 신규 아시아쿼터 투수' },
    ],
  },
  // 9. 삼성 브라이언 마타 (2026-12-18 영입 공식 발표 · 총액 90만 달러)
  {
    id: '2027-SS-MATA',
    teamId: '삼성',
    name: '브라이언 마타',
    category: '외국인',
    role: '투수',
    position: 'SP',
    pitchRole: '선발',
    birthDate: '1999-05-03',
    heightCm: 190,
    weightKg: 101,
    throws: 'R',
    bats: 'R',
    nationality: '베네수엘라',
    previousLeagueClub: 'JPB 도쿄 오렌지스 · APB 보스턴 하버러스 산하 AAA',
    ability: 81,
    potential: 85,
    years: 1,
    annualSalaryUsd: 650_000,
    signingBonusUsd: 100_000,
    totalValueUsd: 900_000,
    contractNote: '2027 삼성 라이온즈 신규 외국인 영입 확정 (총액 90만 달러 · 계약금 10만/연봉 65만/인센티브 15만)',
    kboAdaptation: 76,
    foreignAdaptationProfile: '빠른적응',
    preferredUniformNumber: 46,
    pitchingRatings: {
      stuff: 88,
      control: 77,
      hr_prevention: 80,
      stamina_proxy: 78,
      run_prevention: 81,
      traffic_control: 79,
      clutch: 80,
      injury_resistance: 72,
      overall_pitching: 81,
    },
    verifiedPitchProfile: {
      avgVelocityKmh: 153.2,
      maxVelocityKmh: 160,
      pitches: [
        { name: '포심', cur: 87, pot: 90, usagePct: 44 },
        { name: '슬라이더', cur: 84, pot: 87, usagePct: 24 },
        { name: '체인지업', cur: 78, pot: 82, usagePct: 14 },
        { name: '투심', cur: 81, pot: 84, usagePct: 10 },
        { name: '커브', cur: 75, pot: 79, usagePct: 8 },
      ],
    },
    careerTeamHistory: [
      {
        teamLabel: 'Boston Harborers (MiLB)',
        fromSeason: 2016,
        toSeason: 2025,
        league: 'MLB',
        mlbTeamName: 'Boston Harborers',
        note: '보스턴 산하 마이너 통산 150G(101선발) 32승 30패 ERA 3.67',
      },
      {
        teamLabel: '도쿄 오렌지스 (JPB)',
        fromSeason: 2026,
        toSeason: 2026,
        note: '2026 JPB 1군 7G 34IP 2승 1패 ERA 2.65 · 2군 16G 73IP 6승 3패 ERA 2.59',
      },
      {
        teamLabel: '삼성 라이온즈',
        teamId: '삼성',
        fromSeason: 2027,
        toSeason: 2027,
        note: '2027 신규 외국인 투수 영입 확정 (총액 90만 달러)',
      },
    ],
  },
  // 10. 삼성 젝 오러클룬 (AQ)
  {
    id: '2027-SS-OLOUGHLIN',
    teamId: '삼성',
    name: '젝 오러클룬',
    category: '아시아쿼터',
    role: '투수',
    position: 'SP',
    pitchRole: '선발',
    birthDate: '2000-03-14',
    heightCm: 196,
    weightKg: 100,
    throws: 'L',
    bats: 'L',
    nationality: '호주',
    previousLeagueClub: 'APB 새크라멘토 오크스 · 2026 삼성 대체 외국인 투수',
    ability: 72,
    potential: 75,
    years: 1,
    annualSalaryUsd: 150_000,
    signingBonusUsd: 50_000,
    totalValueUsd: 200_000,
    contractNote: '2027 삼성 라이온즈 아시아쿼터 영입 확정 (총액 20만 달러 · 2026 삼성 17G 5승 81K)',
    kboAdaptation: 86,
    foreignAdaptationProfile: '빠른적응',
    preferredUniformNumber: 43,
    pitchingRatings: {
      stuff: 75,
      control: 70,
      hr_prevention: 72,
      stamina_proxy: 76,
      run_prevention: 72,
      traffic_control: 71,
      clutch: 72,
      injury_resistance: 78,
      overall_pitching: 72,
    },
    careerTeamHistory: [
      { teamLabel: 'Sacramento Oaks (APB)', fromSeason: 2024, toSeason: 2024, league: 'MLB', mlbTeamName: 'Sacramento Oaks' },
      { teamLabel: '삼성 라이온즈', teamId: '삼성', fromSeason: 2026, toSeason: 2027, note: '2026 대체 외국인 투수 · 2027 아시아쿼터 복귀' },
    ],
    historicalSeasons: [
      { season: 2026, team: '삼성', G: 17, IP: '83.1', W: 5, L: 5, SV: 0, HLD: 0, ER: 45, ERA: 4.86, WHIP: 1.42, SO: 81, BB: 34, H: 84, HR: 9 },
    ],
    careerPitcherStats: { seasons: 1, G: 17, W: 5, L: 5, SV: 0, HLD: 0, outs: 250, ER: 45, H: 84, BB: 34, SO: 81 },
  },
  // 10. KT 데이비즈 대니알
  {
    id: '2027-KT-DANIEL',
    teamId: 'KT',
    name: '데이비즈 대니알',
    category: '외국인',
    role: '투수',
    position: 'SP',
    pitchRole: '선발',
    birthDate: '1997-06-11',
    heightCm: 185,
    weightKg: 86,
    throws: 'R',
    bats: 'R',
    nationality: '미국',
    previousLeagueClub: 'APB 애너하임 헤일로스 · KBO KT 위즈',
    ability: 84,
    potential: 86,
    years: 1,
    annualSalaryUsd: 1_000_000,
    signingBonusUsd: 200_000,
    totalValueUsd: 1_200_000,
    contractNote: '2027 KT 위즈 재계약 확정 (총액 120만 달러 · 2026 10G 5승 2패 ERA 2.13)',
    kboAdaptation: 90,
    foreignAdaptationProfile: '빠른적응',
    preferredUniformNumber: 40,
    pitchingRatings: {
      stuff: 87,
      control: 83,
      hr_prevention: 84,
      stamina_proxy: 82,
      run_prevention: 86,
      traffic_control: 84,
      clutch: 85,
      injury_resistance: 80,
      overall_pitching: 84,
    },
    careerTeamHistory: [
      { teamLabel: 'Anaheim Halos (APB)', fromSeason: 2023, toSeason: 2024, league: 'MLB', mlbTeamName: 'Anaheim Halos' },
      { teamLabel: 'KT 위즈', teamId: 'KT', fromSeason: 2026, toSeason: 2027, note: '2026 대체 합류 ERA 2.13 · 2027 재계약' },
    ],
    historicalSeasons: [
      { season: 2026, team: 'KT', G: 10, IP: '59.0', W: 5, L: 2, SV: 0, HLD: 0, ER: 14, ERA: 2.13, WHIP: 1.03, SO: 74, BB: 16, H: 45, HR: 4 },
    ],
    careerPitcherStats: { seasons: 1, G: 10, W: 5, L: 2, SV: 0, HLD: 0, outs: 177, ER: 14, H: 45, BB: 16, SO: 74 },
  },
  // 11. KT 루이즈 소푸 (AQ)
  {
    id: '2027-KT-THORPE',
    teamId: 'KT',
    name: '루이즈 소푸',
    category: '아시아쿼터',
    role: '투수',
    position: 'RP',
    pitchRole: '필승조',
    birthDate: '1995-11-23',
    heightCm: 185,
    weightKg: 93,
    throws: 'L',
    bats: 'R',
    nationality: '호주',
    previousLeagueClub: 'APB 미네소타 프로스트 · ABL 멜버른 에이시스',
    ability: 73,
    potential: 75,
    years: 1,
    annualSalaryUsd: 160_000,
    signingBonusUsd: 40_000,
    totalValueUsd: 200_000,
    contractNote: '2027 KT 위즈 아시아쿼터 신규 영입 확정 (총액 20만 달러 · 호주 좌완)',
    kboAdaptation: 76,
    foreignAdaptationProfile: '빠른적응',
    preferredUniformNumber: 45,
    pitchingRatings: {
      stuff: 76,
      control: 71,
      hr_prevention: 73,
      stamina_proxy: 58,
      run_prevention: 74,
      traffic_control: 73,
      clutch: 74,
      injury_resistance: 75,
      overall_pitching: 73,
    },
    careerTeamHistory: [
      { teamLabel: 'Minnesota Frosts (APB)', fromSeason: 2019, toSeason: 2021, league: 'MLB', mlbTeamName: 'Minnesota Frosts' },
      { teamLabel: 'KT 위즈', teamId: 'KT', fromSeason: 2027, toSeason: 2027, note: '2027 신규 아시아쿼터 투수' },
    ],
  },
  // 12. 롯데 이이무로 쇼토 (AQ)
  {
    id: '2027-LT-IIMURA',
    teamId: '롯데',
    name: '이이무로 쇼토',
    category: '아시아쿼터',
    role: '투수',
    position: 'RP',
    pitchRole: '필승조',
    birthDate: '1998-04-28',
    heightCm: 180,
    weightKg: 84,
    throws: 'R',
    bats: 'R',
    nationality: '일본',
    previousLeagueClub: '일본 사회인야구 · KBO 롯데 자이언츠',
    ability: 69,
    potential: 71,
    years: 1,
    annualSalaryUsd: 160_000,
    signingBonusUsd: 40_000,
    totalValueUsd: 200_000,
    contractNote: '2027 롯데 자이언츠 아시아쿼터 재계약 확정 (총액 20만 달러 · 2026 34G 6세이브 8홀드)',
    kboAdaptation: 84,
    foreignAdaptationProfile: '표준',
    preferredUniformNumber: 45,
    pitchingRatings: {
      stuff: 73,
      control: 68,
      hr_prevention: 68,
      stamina_proxy: 48,
      run_prevention: 69,
      traffic_control: 69,
      clutch: 72,
      injury_resistance: 77,
      overall_pitching: 69,
    },
    careerTeamHistory: [
      { teamLabel: '롯데 자이언츠', teamId: '롯데', fromSeason: 2026, toSeason: 2027, note: '2026 대체 아시아쿼터 합류 · 2027 재계약' },
    ],
    historicalSeasons: [
      { season: 2026, team: '롯데', G: 34, IP: '35.1', W: 2, L: 4, SV: 6, HLD: 8, ER: 24, ERA: 6.11, WHIP: 1.58, SO: 34, BB: 18, H: 38, HR: 5 },
    ],
    careerPitcherStats: { seasons: 1, G: 34, W: 2, L: 4, SV: 6, HLD: 8, outs: 106, ER: 24, H: 38, BB: 18, SO: 34 },
  },
  // 13. KIA 시라카워 케이수 (AQ)
  {
    id: '2027-HT-SHIRAKAWA',
    teamId: 'KIA',
    name: '시라카워 케이수',
    category: '아시아쿼터',
    role: '투수',
    position: 'SP',
    pitchRole: '선발',
    birthDate: '2001-06-04',
    heightCm: 180,
    weightKg: 82,
    throws: 'R',
    bats: 'R',
    nationality: '일본',
    previousLeagueClub: '일본 독립리그 도쿠시마 · KBO SSG·두산·KIA',
    ability: 72,
    potential: 75,
    years: 1,
    annualSalaryUsd: 170_000,
    signingBonusUsd: 30_000,
    totalValueUsd: 200_000,
    contractNote: '2027 KIA 타이거즈 아시아쿼터 재계약 확정 (총액 20만 달러 · 2026 18G 83.1이닝 ERA 4.75)',
    kboAdaptation: 90,
    foreignAdaptationProfile: '빠른적응',
    preferredUniformNumber: 43,
    pitchingRatings: {
      stuff: 77,
      control: 67,
      hr_prevention: 72,
      stamina_proxy: 74,
      run_prevention: 72,
      traffic_control: 70,
      clutch: 75,
      injury_resistance: 78,
      overall_pitching: 72,
    },
    careerTeamHistory: [
      { teamLabel: 'SSG 랜더스', teamId: 'SSG', fromSeason: 2024, toSeason: 2024, note: '6주 대체 외국인 투수' },
      { teamLabel: '두산 베어스', teamId: '두산', fromSeason: 2024, toSeason: 2024, note: '6주 대체 외국인 투수' },
      { teamLabel: 'KIA 타이거즈', teamId: 'KIA', fromSeason: 2026, toSeason: 2027, note: '2026 대체 아시아쿼터 합류 · 2027 재계약' },
    ],
    historicalSeasons: [
      { season: 2026, team: 'KIA', G: 18, IP: '83.1', W: 4, L: 5, SV: 0, HLD: 0, ER: 44, ERA: 4.75, WHIP: 1.43, SO: 78, BB: 39, H: 80, HR: 7 },
    ],
    careerPitcherStats: { seasons: 2, G: 30, W: 8, L: 10, SV: 0, HLD: 0, outs: 423, ER: 80, H: 141, BB: 70, SO: 124 },
  },
  // 14. 두산 호소 수아레스
  {
    id: '2027-OB-SUAREZ',
    teamId: '두산',
    name: '호소 수아레스',
    category: '외국인',
    role: '투수',
    position: 'SP',
    pitchRole: '선발',
    birthDate: '1998-01-03',
    heightCm: 178,
    weightKg: 102,
    throws: 'L',
    bats: 'L',
    nationality: '베네수엘라',
    previousLeagueClub: 'APB 애너하임 헤일로스 · APB 애틀랜타 피닉스',
    ability: 82,
    potential: 84,
    years: 1,
    annualSalaryUsd: 875_000,
    signingBonusUsd: 125_000,
    totalValueUsd: 1_000_000,
    contractNote: '2027 두산 베어스 신규 영입 확정 (총액 100만 달러 · APB 8시즌 151경기 좌완 선발)',
    kboAdaptation: 74,
    foreignAdaptationProfile: '표준',
    preferredUniformNumber: 1,
    pitchingRatings: {
      stuff: 84,
      control: 79,
      hr_prevention: 81,
      stamina_proxy: 82,
      run_prevention: 82,
      traffic_control: 80,
      clutch: 80,
      injury_resistance: 79,
      overall_pitching: 82,
    },
    careerTeamHistory: [
      { teamLabel: 'Anaheim Halos (APB)', fromSeason: 2019, toSeason: 2024, league: 'MLB', mlbTeamName: 'Anaheim Halos' },
      { teamLabel: 'Atlanta Phoenixes (APB)', fromSeason: 2025, toSeason: 2026, league: 'MLB', mlbTeamName: 'Atlanta Phoenixes' },
      { teamLabel: '두산 베어스', teamId: '두산', fromSeason: 2027, toSeason: 2027, note: '2027 신규 외국인 좌완 선발' },
    ],
  },
  // 15. 두산 타카도 타쿠트 (AQ)
  {
    id: '2027-OB-TAKADA',
    teamId: '두산',
    name: '타카도 타쿠트',
    category: '아시아쿼터',
    role: '투수',
    position: 'RP',
    pitchRole: '필승조',
    birthDate: '2002-09-18',
    heightCm: 179,
    weightKg: 82,
    throws: 'L',
    bats: 'L',
    nationality: '일본',
    previousLeagueClub: '일본 독립리그 · KBO 두산 베어스',
    ability: 73,
    potential: 77,
    years: 1,
    annualSalaryUsd: 180_000,
    signingBonusUsd: 40_000,
    totalValueUsd: 220_000,
    contractNote: '2027 두산 베어스 아시아쿼터 재계약 확정 (총액 22만 달러 · 2026 39G 3승 8홀드 ERA 3.21)',
    kboAdaptation: 88,
    foreignAdaptationProfile: '빠른적응',
    preferredUniformNumber: 45,
    pitchingRatings: {
      stuff: 78,
      control: 72,
      hr_prevention: 73,
      stamina_proxy: 52,
      run_prevention: 76,
      traffic_control: 74,
      clutch: 75,
      injury_resistance: 80,
      overall_pitching: 73,
    },
    careerTeamHistory: [
      { teamLabel: '두산 베어스', teamId: '두산', fromSeason: 2026, toSeason: 2027, note: '2026 역대 최연소 외국인 · 2027 재계약' },
    ],
    historicalSeasons: [
      { season: 2026, team: '두산', G: 39, IP: '42.0', W: 3, L: 1, SV: 0, HLD: 8, ER: 15, ERA: 3.21, WHIP: 1.21, SO: 46, BB: 17, H: 34, HR: 3 },
    ],
    careerPitcherStats: { seasons: 1, G: 39, W: 3, L: 1, SV: 0, HLD: 8, outs: 126, ER: 15, H: 34, BB: 17, SO: 46 },
  },
  // 16. 키움 케스틴 히우로
  {
    id: '2027-WO-HIURA',
    teamId: '키움',
    name: '케스틴 히우로',
    category: '외국인',
    role: '타자',
    position: '2B',
    secondaryPositions: ['1B', 'DH', 'LF'],
    birthDate: '1996-08-02',
    heightCm: 183,
    weightKg: 90,
    throws: 'R',
    bats: 'R',
    nationality: '미국',
    previousLeagueClub: 'APB 밀워키 파운더스 · KBO 키움 히어로즈',
    ability: 79,
    potential: 81,
    years: 1,
    annualSalaryUsd: 650_000,
    signingBonusUsd: 150_000,
    totalValueUsd: 800_000,
    contractNote: '2027 키움 히어로즈 재계약 확정 (총액 80만 달러 · 2026 72G 타율 .272 13홈런 OPS .811)',
    kboAdaptation: 86,
    foreignAdaptationProfile: '빠른적응',
    preferredUniformNumber: 18,
    battingRatings: {
      contact: 77,
      power: 84,
      discipline: 76,
      avoid_k: 64,
      steal_production: 66,
      availability: 79,
      fielding: 69,
      arm: 71,
      speed: 70,
      injury_resistance: 78,
      overall_offense: 81,
    },
    careerTeamHistory: [
      { teamLabel: 'Milwaukee Founders (APB)', fromSeason: 2019, toSeason: 2022, league: 'MLB', mlbTeamName: 'Milwaukee Founders' },
      { teamLabel: 'Anaheim Halos (APB)', fromSeason: 2024, toSeason: 2024, league: 'MLB', mlbTeamName: 'Anaheim Halos' },
      { teamLabel: '키움 히어로즈', teamId: '키움', fromSeason: 2026, toSeason: 2027, note: '2026 대체 합류 13홈런 · 2027 재계약' },
    ],
    historicalSeasons: [
      { season: 2026, team: '키움', G: 72, PA: 292, AB: 257, H: 70, HR: 13, RBI: 46, R: 41, BB: 28, SO: 76, SB: 5, AVG: 0.272, OBP: 0.353, SLG: 0.459, OPS: 0.811 },
    ],
    careerBatterStats: { seasons: 1, G: 72, PA: 292, AB: 257, H: 70, HR: 13, RBI: 46, R: 41, BB: 28, SB: 5 },
  },
  // 17. 키움 후쿠타닌 코진 (AQ)
  {
    id: '2027-WO-FUKUTANI',
    teamId: '키움',
    name: '후쿠타닌 코진',
    category: '아시아쿼터',
    role: '투수',
    position: 'SP',
    pitchRole: '선발',
    birthDate: '1991-01-09',
    heightCm: 183,
    weightKg: 94,
    throws: 'R',
    bats: 'R',
    nationality: '일본',
    previousLeagueClub: 'JPB 나고야 와이번스 · JPB 홋카이도 닛폰햄 삿포로 노스스타즈',
    ability: 72,
    potential: 72,
    years: 1,
    annualSalaryUsd: 200_000,
    signingBonusUsd: 0,
    totalValueUsd: 200_000,
    contractNote: '2027 키움 히어로즈 아시아쿼터 신규 영입 확정 (연봉 20만 달러 · JPB 통산 304경기)',
    kboAdaptation: 78,
    foreignAdaptationProfile: '빠른적응',
    preferredUniformNumber: 41,
    pitchingRatings: {
      stuff: 73,
      control: 76,
      hr_prevention: 73,
      stamina_proxy: 74,
      run_prevention: 73,
      traffic_control: 74,
      clutch: 75,
      injury_resistance: 75,
      overall_pitching: 72,
    },
    careerTeamHistory: [
      { teamLabel: '키움 히어로즈', teamId: '키움', fromSeason: 2027, toSeason: 2027, note: '2027 신규 아시아쿼터 베테랑 우완' },
    ],
  },
  // 18. 한화 스튜어트 페어차일 (2026-12-23 영입 공식 발표 · 총액 80만 달러)
  {
    id: '2027-HH-FAIRCHILD',
    teamId: '한화',
    name: '스튜어트 페어차일',
    category: '외국인',
    role: '타자',
    position: 'CF',
    secondaryPositions: ['LF', 'RF', 'DH'],
    birthDate: '1996-03-17',
    heightCm: 183,
    weightKg: 93,
    throws: 'R',
    bats: 'R',
    nationality: '미국',
    previousLeagueClub: 'APB 신시내티 리버맨 · APB 애틀랜타 피닉스 산하 AAA',
    ability: 80,
    potential: 82,
    years: 1,
    annualSalaryUsd: 400_000,
    signingBonusUsd: 100_000,
    totalValueUsd: 800_000,
    contractNote: '2027 한화 이글스 신규 영입 확정 (총액 80만 달러 · 계약금 10만/연봉 40만/옵션 30만 · 공수겸장 중견수)',
    kboAdaptation: 74,
    foreignAdaptationProfile: '빠른적응',
    preferredUniformNumber: 30,
    battingRatings: {
      contact: 77,
      power: 79,
      discipline: 78,
      avoid_k: 72,
      steal_production: 82,
      availability: 81,
      fielding: 85,
      arm: 80,
      speed: 82,
      injury_resistance: 79,
      overall_offense: 79,
    },
    careerTeamHistory: [
      { teamLabel: 'Arizona Canyons (APB)', fromSeason: 2021, toSeason: 2021, league: 'MLB', mlbTeamName: 'Arizona Canyons' },
      { teamLabel: 'Cincinnati Rivermen (APB)', fromSeason: 2022, toSeason: 2024, league: 'MLB', mlbTeamName: 'Cincinnati Rivermen' },
      { teamLabel: 'Atlanta Phoenixes (APB)', fromSeason: 2025, toSeason: 2025, league: 'MLB', mlbTeamName: 'Atlanta Phoenixes' },
      { teamLabel: '한화 이글스', teamId: '한화', fromSeason: 2027, toSeason: 2027, note: '2027 신규 외국인 외야수 (2026-12-23 영입 확정)' },
    ],
  },
  // 19. KT 마이클 로렌즌 (2026-12-22 영입 공식 발표 · 총액 100만 달러)
  {
    id: '2027-KT-LORENZEN',
    teamId: 'KT',
    name: '마이클 로렌즌',
    category: '외국인',
    role: '투수',
    position: 'SP',
    pitchRole: '선발',
    birthDate: '1992-01-04',
    heightCm: 191,
    weightKg: 95,
    throws: 'R',
    bats: 'R',
    nationality: '미국',
    previousLeagueClub: 'APB 캔자스시티 크라운스 · APB 텍사스 론스타즈',
    ability: 84,
    potential: 84,
    years: 1,
    annualSalaryUsd: 800_000,
    signingBonusUsd: 200_000,
    totalValueUsd: 1_000_000,
    contractNote: '2027 KT 위즈 신규 영입 확정 (총액 100만 달러 · 계약금 20만/연봉 80만 · APB 통산 57승 올스타 우완 · 시즌 중 이적료 옵트아웃 조항 포함)',
    kboAdaptation: 76,
    foreignAdaptationProfile: '빠른적응',
    preferredUniformNumber: 21,
    pitchingRatings: {
      stuff: 85,
      control: 81,
      hr_prevention: 83,
      stamina_proxy: 84,
      run_prevention: 84,
      traffic_control: 82,
      clutch: 84,
      injury_resistance: 82,
      overall_pitching: 84,
    },
    verifiedPitchProfile: {
      avgVelocityKmh: 150.5,
      maxVelocityKmh: 156,
      pitches: [
        { name: '포심', cur: 84, pot: 84, usagePct: 33 },
        { name: '싱커', cur: 83, pot: 83, usagePct: 22 },
        { name: '체인지업', cur: 84, pot: 84, usagePct: 20 },
        { name: '슬라이더', cur: 82, pot: 82, usagePct: 15 },
        { name: '커터', cur: 79, pot: 79, usagePct: 10 },
      ],
    },
    careerTeamHistory: [
      { teamLabel: 'Cincinnati Rivermen (APB)', fromSeason: 2015, toSeason: 2021, league: 'MLB', mlbTeamName: 'Cincinnati Rivermen' },
      { teamLabel: 'Anaheim Halos (APB)', fromSeason: 2022, toSeason: 2022, league: 'MLB', mlbTeamName: 'Anaheim Halos' },
      { teamLabel: 'Detroit Motorcars (APB)', fromSeason: 2023, toSeason: 2023, league: 'MLB', mlbTeamName: 'Detroit Motorcars' },
      { teamLabel: 'Philadelphia Libertys (APB)', fromSeason: 2023, toSeason: 2023, league: 'MLB', mlbTeamName: 'Philadelphia Libertys' },
      { teamLabel: 'Texas Lonestars (APB)', fromSeason: 2024, toSeason: 2024, league: 'MLB', mlbTeamName: 'Texas Lonestars' },
      { teamLabel: 'Kansas City Crowns (APB)', fromSeason: 2024, toSeason: 2026, league: 'MLB', mlbTeamName: 'Kansas City Crowns' },
      { teamLabel: 'KT 위즈', teamId: 'KT', fromSeason: 2027, toSeason: 2027, note: '2027 신규 외국인 선발 (2026-12-22 영입 확정)' },
    ],
  },
  // 20. NC 제이슨 알렉산도 (2026-12-18 영입 공식 발표 · 총액 90만 달러)
  {
    id: '2027-NC-ALEXANDER',
    teamId: 'NC',
    name: '제이슨 알렉산도',
    category: '외국인',
    role: '투수',
    position: 'SP',
    pitchRole: '선발',
    birthDate: '1993-03-01',
    heightCm: 188,
    weightKg: 102,
    throws: 'R',
    bats: 'R',
    nationality: '미국',
    previousLeagueClub: 'APB 휴스턴 오비터스 · APB 밀워키 파운더스',
    ability: 80,
    potential: 82,
    years: 1,
    annualSalaryUsd: 560_000,
    signingBonusUsd: 140_000,
    totalValueUsd: 900_000,
    contractNote: '2027 NC 다이노스 신규 영입 확정 (총액 90만 달러 · 계약금 14만/연봉 56만/옵션 20만 · 제구·땅볼 유도형 우완)',
    kboAdaptation: 74,
    foreignAdaptationProfile: '빠른적응',
    preferredUniformNumber: 44,
    pitchingRatings: {
      stuff: 79,
      control: 83,
      hr_prevention: 82,
      stamina_proxy: 80,
      run_prevention: 80,
      traffic_control: 82,
      clutch: 79,
      injury_resistance: 80,
      overall_pitching: 80,
    },
    verifiedPitchProfile: {
      avgVelocityKmh: 147.0,
      maxVelocityKmh: 152,
      pitches: [
        { name: '투심', cur: 83, pot: 85, usagePct: 35 },
        { name: '커터', cur: 80, pot: 82, usagePct: 22 },
        { name: '스위퍼', cur: 81, pot: 83, usagePct: 18 },
        { name: '체인지업', cur: 80, pot: 82, usagePct: 15 },
        { name: '포심', cur: 77, pot: 79, usagePct: 10 },
      ],
    },
    careerTeamHistory: [
      { teamLabel: 'Milwaukee Founders (APB)', fromSeason: 2022, toSeason: 2022, league: 'MLB', mlbTeamName: 'Milwaukee Founders' },
      { teamLabel: 'Houston Orbiters (APB)', fromSeason: 2025, toSeason: 2026, league: 'MLB', mlbTeamName: 'Houston Orbiters' },
      { teamLabel: 'NC 다이노스', teamId: 'NC', fromSeason: 2027, toSeason: 2027, note: '2027 신규 외국인 투수 (2026-12-18 영입 확정)' },
    ],
  },
  // 21. NC 에드워드 줄리안 (2026-12-18 영입 공식 발표 · 총액 100만 달러)
  {
    id: '2027-NC-JULIEN',
    teamId: 'NC',
    name: '에드워드 줄리안',
    category: '외국인',
    role: '타자',
    position: '1B',
    secondaryPositions: ['2B', 'DH'],
    birthDate: '1999-04-30',
    heightCm: 185,
    weightKg: 88,
    throws: 'R',
    bats: 'L',
    nationality: '캐나다',
    previousLeagueClub: 'APB 미네소타 프로스트 · APB 콜로라도 서밋츠',
    ability: 82,
    potential: 85,
    years: 1,
    annualSalaryUsd: 800_000,
    signingBonusUsd: 200_000,
    totalValueUsd: 1_000_000,
    contractNote: '2027 NC 다이노스 신규 영입 확정 (총액 100만 달러 · 계약금 20만/연봉 80만 · 선구안·장타 겸비 좌타 거포)',
    kboAdaptation: 74,
    foreignAdaptationProfile: '빠른적응',
    preferredUniformNumber: 34,
    battingRatings: {
      contact: 79,
      power: 84,
      discipline: 88,
      avoid_k: 68,
      steal_production: 64,
      availability: 81,
      fielding: 74,
      arm: 74,
      speed: 68,
      injury_resistance: 81,
      overall_offense: 83,
    },
    careerTeamHistory: [
      { teamLabel: 'Minnesota Frosts (APB)', fromSeason: 2023, toSeason: 2025, league: 'MLB', mlbTeamName: 'Minnesota Frosts' },
      { teamLabel: 'Colorado Summits (APB)', fromSeason: 2026, toSeason: 2026, league: 'MLB', mlbTeamName: 'Colorado Summits' },
      { teamLabel: 'NC 다이노스', teamId: 'NC', fromSeason: 2027, toSeason: 2027, note: '2027 신규 외국인 타자 (2026-12-18 영입 확정)' },
    ],
  },
  // 22. NC 제이준 우드포도 (2026-12-28 영입 공식 발표 · 총액 90만 달러)
  {
    id: '2027-NC-SP2',
    teamId: 'NC',
    name: '제이준 우드포도',
    category: '외국인',
    role: '투수',
    position: 'SP',
    pitchRole: '선발',
    birthDate: '1996-10-28',
    heightCm: 193,
    weightKg: 97,
    throws: 'R',
    bats: 'R',
    nationality: '미국',
    previousLeagueClub: 'APB 탬파베이 선레이즈 · APB 시카고 레이크프론트',
    ability: 79,
    potential: 81,
    years: 1,
    annualSalaryUsd: 560_000,
    signingBonusUsd: 140_000,
    totalValueUsd: 900_000,
    contractNote: '2027 NC 다이노스 신규 영입 확정 (총액 90만 달러 · 계약금 14만/연봉 56만/옵션 20만 · 투심 주무기 우완)',
    kboAdaptation: 73,
    foreignAdaptationProfile: '표준',
    preferredUniformNumber: 40,
    pitchingRatings: {
      stuff: 79,
      control: 79,
      hr_prevention: 80,
      stamina_proxy: 79,
      run_prevention: 79,
      traffic_control: 79,
      clutch: 78,
      injury_resistance: 80,
      overall_pitching: 79,
    },
    verifiedPitchProfile: {
      avgVelocityKmh: 149.0,
      maxVelocityKmh: 153,
      pitches: [
        { name: '투심', cur: 82, pot: 84, usagePct: 35 },
        { name: '커터', cur: 79, pot: 81, usagePct: 18 },
        { name: '슬라이더', cur: 79, pot: 81, usagePct: 17 },
        { name: '포심', cur: 77, pot: 79, usagePct: 12 },
        { name: '스플리터', cur: 77, pot: 80, usagePct: 10 },
        { name: '커브', cur: 75, pot: 77, usagePct: 8 },
      ],
    },
    careerTeamHistory: [
      { teamLabel: 'St. Louis Archers (APB)', fromSeason: 2020, toSeason: 2023, league: 'MLB', mlbTeamName: 'St. Louis Archers' },
      { teamLabel: 'Milwaukee Founders (APB)', fromSeason: 2026, toSeason: 2026, league: 'MLB', mlbTeamName: 'Milwaukee Founders' },
      { teamLabel: 'Chicago Lakefront (APB)', fromSeason: 2026, toSeason: 2026, league: 'MLB', mlbTeamName: 'Chicago Lakefront' },
      { teamLabel: 'Tampa Bay Sunrays (APB)', fromSeason: 2026, toSeason: 2026, league: 'MLB', mlbTeamName: 'Tampa Bay Sunrays' },
      { teamLabel: 'NC 다이노스', teamId: 'NC', fromSeason: 2027, toSeason: 2027, note: '2027 신규 외국인 투수 (2026-12-28 영입 확정)' },
    ],
  },
];

/**
 * 2027시즌 개막 시점(2027-01-01 기준) 미영입 공석 구단(두산 2)을 KBO 3+1 정원에 맞춰 자동 충원하는 가상 외국인 2인
 * - 두산의 남은 투수·타자는 구단 공식 발표 전이라 가상 선수를 유지. 발표되면 REAL_2027_FOREIGN_ADDITIONS에 추가하고 여기서 제거
 * - KBO 신규 외국인 상한($1,000,000) 및 동일 보직 최대 2명 규정 준수
 * - originType: 'virtual'로 등록되어 국가별 비중복 가상 프로필 이미지 자동 배정
 */
export const REAL_2027_VACANT_SLOT_VIRTUAL_FOREIGNS: readonly Real2027ForeignAdditionSpec[] = [
  // 두산 (투수 1 + 타자 1 충원 → 호소 수아레스·타일렌 해밀틴·라파알 크루스 + 타카도 타쿠트)
  {
    id: 'vfor-2027-OB-SP1',
    teamId: '두산',
    name: '타일렌 해밀틴',
    isVirtual: true,
    category: '외국인',
    role: '투수',
    position: 'SP',
    pitchRole: '선발',
    birthDate: '1999-02-11',
    heightCm: 193,
    weightKg: 96,
    throws: 'R',
    bats: 'R',
    nationality: '미국',
    previousLeagueClub: 'AAA 오클라호마시티 코메츠 (LA 모나크스 산하)',
    ability: 79,
    potential: 83,
    years: 1,
    annualSalaryUsd: 700_000,
    signingBonusUsd: 220_000,
    totalValueUsd: 920_000,
    contractNote: '2027 두산 베어스 신규 가상 외국인 영입 (총액 92만 달러 · 파워 우완 선발)',
    kboAdaptation: 70,
    foreignAdaptationProfile: '표준',
    preferredUniformNumber: 48,
    pitchingRatings: {
      stuff: 84,
      control: 75,
      hr_prevention: 78,
      stamina_proxy: 79,
      run_prevention: 79,
      traffic_control: 77,
      clutch: 77,
      injury_resistance: 78,
      overall_pitching: 79,
    },
    careerTeamHistory: [
      { teamLabel: '두산 베어스', teamId: '두산', fromSeason: 2027, toSeason: 2027, note: '2027 가상 외국인 투수 영입' },
    ],
  },
  {
    id: 'vfor-2027-OB-RF1',
    teamId: '두산',
    name: '라파알 크루스',
    isVirtual: true,
    category: '외국인',
    role: '타자',
    position: 'RF',
    secondaryPositions: ['LF', 'CF', 'DH'],
    birthDate: '1997-05-19',
    heightCm: 188,
    weightKg: 95,
    throws: 'R',
    bats: 'R',
    nationality: '도미니카공화국',
    previousLeagueClub: 'AAA 그위넷 스트라이퍼스 (애틀랜타 산하)',
    ability: 81,
    potential: 83,
    years: 1,
    annualSalaryUsd: 700_000,
    signingBonusUsd: 250_000,
    totalValueUsd: 950_000,
    contractNote: '2027 두산 베어스 신규 가상 외국인 영입 (총액 95만 달러 · 코너 외야 거포)',
    kboAdaptation: 72,
    foreignAdaptationProfile: '빠른적응',
    preferredUniformNumber: 33,
    battingRatings: {
      contact: 79,
      power: 84,
      discipline: 76,
      avoid_k: 73,
      steal_production: 70,
      availability: 82,
      fielding: 77,
      arm: 83,
      speed: 74,
      injury_resistance: 80,
      overall_offense: 82,
    },
    careerTeamHistory: [
      { teamLabel: '두산 베어스', teamId: '두산', fromSeason: 2027, toSeason: 2027, note: '2027 가상 외국인 타자 영입' },
    ],
  },
];

function allocateTeamUniformNumber(
  players: Record<string, Player>,
  teamId: TeamId,
  preferred?: number
): number {
  const retired = new Set<number>(REAL_KBO_RETIRED_NUMBERS[teamId] ?? []);
  const used = new Set<number>();
  for (const p of Object.values(players)) {
    if (
      p.teamId === teamId &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== '제외후보' &&
      p.rosterTier !== 'FA' &&
      typeof p.uniformNumber === 'number'
    ) {
      used.add(p.uniformNumber);
    }
  }
  if (typeof preferred === 'number' && !used.has(preferred) && !retired.has(preferred)) {
    return preferred;
  }
  for (let n = 40; n <= 69; n++) {
    if (!used.has(n) && !retired.has(n)) return n;
  }
  for (let n = 1; n <= 99; n++) {
    if (!used.has(n) && !retired.has(n)) return n;
  }
  return 99;
}

export function buildReal2027ForeignPlayer(
  spec: Real2027ForeignAdditionSpec,
  players: Record<string, Player>
): Player {
  const parsed = parseIsoDate(spec.birthDate);
  const birthYear = parsed?.year ?? 1997;
  const age = calculateKoreanFullAge(spec.birthDate, '2027-01-01') ?? Math.max(18, 2027 - birthYear - 1);
  const endSeason = 2027 + Math.max(1, spec.years) - 1;
  const uniformNumber = allocateTeamUniformNumber(players, spec.teamId, spec.preferredUniformNumber);

  const player: Player = {
    id: spec.id,
    v18SourceId: spec.id,
    originType: spec.isVirtual ? 'virtual' : 'real',
    name: spec.name,
    teamId: spec.teamId,
    category: spec.category,
    role: spec.role,
    position: spec.position,
    pitchRole: spec.role === '투수' ? (spec.pitchRole ?? (spec.position === 'SP' ? '선발' : '필승조')) : undefined,
    secondaryPositions: spec.role === '타자' ? spec.secondaryPositions : undefined,
    age,
    birthYear,
    birthDate: spec.birthDate,
    heightCm: spec.heightCm,
    weightKg: spec.weightKg,
    bats: spec.bats,
    throws: spec.throws,
    school: null,
    debutYear: spec.historicalSeasons && spec.historicalSeasons.length > 0 ? 2026 : 2027,
    draftYear: null,
    militaryStatus: '해당 없음',
    militaryNote: '외국인/아시아쿼터 선수 (병역 해당 없음)',
    dataVerification: {
      verifiedAt: '2026-12-09',
      bioSource: '2027 KBO 구단 공식 발표 및 보류선수 공시 (2026-12-09 기준)',
    },
    ability: spec.ability,
    potential: Math.max(spec.ability, spec.potential),
    abilityStatus: '확정',
    form: 0,
    fatigue: 0,
    lastPitchedRound: 0,
    consecutiveAppearances: 0,
    rosterTier: '1군',
    gameDayActive: true,
    contract: {
      status: '확정',
      currency: 'USD',
      years: spec.years,
      yearsRemaining: spec.years,
      annualSalary: spec.annualSalaryUsd,
      signingBonus: spec.signingBonusUsd,
      totalValue: spec.totalValueUsd,
      startSeason: 2027,
      endSeason,
      isFAEligible: false,
      faGrade: null,
      note: spec.contractNote,
    },
    injury: null,
    morale: '보통',
    trainingFocus: null,
    serviceYears: spec.historicalSeasons && spec.historicalSeasons.length > 0 ? 1 : 0,
    registrationDays: spec.historicalSeasons && spec.historicalSeasons.length > 0 ? 145 : 0,
    clubTenureSeasons: spec.historicalSeasons && spec.historicalSeasons.length > 0 ? 1 : 0,
    careerSeasons: spec.careerPitcherStats?.seasons ?? spec.careerBatterStats?.seasons ?? 1,
    careerStats: spec.careerPitcherStats ?? spec.careerBatterStats,
    careerHits: spec.careerBatterStats?.H,
    careerHR: spec.careerBatterStats?.HR,
    careerWins: spec.careerPitcherStats?.W,
    careerSO: spec.careerPitcherStats?.SO,
    careerTeamHistory: spec.careerTeamHistory.map((e) => ({ ...e })),
    historicalSeasons: spec.historicalSeasons ? spec.historicalSeasons.map((s) => ({ ...s })) : undefined,
    previousLeagueClub: spec.previousLeagueClub,
    isOneClubMan: false,
    uniformNumber,
    nationality: spec.nationality,
    kboAdaptation: spec.kboAdaptation,
    foreignAdaptationProfile: spec.foreignAdaptationProfile,
    recent3YrScore: spec.ability,
    seasonRatingDelta: 0,
    lastEvaluatedAtTeamGames: 0,
    stats: spec.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false),
    postseasonStats: spec.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false),
    v18Ratings: {
      overall: spec.ability,
      potential: Math.max(spec.ability, spec.potential),
      batting: spec.battingRatings ? { ...spec.battingRatings } : null,
      pitching: spec.pitchingRatings ? { ...spec.pitchingRatings } : null,
    },
    acquisitionInfo: {
      type: spec.category === '아시아쿼터' ? '아시아쿼터' : '외국인',
      draftYear: 2027,
      label: spec.isVirtual
        ? '2027 가상 외국인 영입'
        : spec.category === '아시아쿼터'
          ? '2027 아시아쿼터'
          : '2027 외국인',
    },
    growthCurveProfile: age >= 32 ? '철강왕' : '표준',
  };

  if (player.role === '타자') {
    ensurePlayerPositionProficiencyInPlace(player);
  }
  ensurePlayerOotpRatingsInPlace(player);
  if (spec.verifiedPitchProfile && player.ootpRatings?.pitching) {
    player.ootpRatings.pitching.avgVelocityKmh = spec.verifiedPitchProfile.avgVelocityKmh;
    player.ootpRatings.pitching.maxVelocityKmh = spec.verifiedPitchProfile.maxVelocityKmh;
    player.ootpRatings.pitching.pitches = spec.verifiedPitchProfile.pitches.map((pt) => ({
      name: pt.name,
      cur: pt.cur,
      pot: pt.pot,
      usagePct: pt.usagePct,
      source: 'verified',
    }));
    syncPitchSummaryFromOotpInPlace(player);
  }
  return player;
}

/**
 * 신규 커리어 생성 시(buildAll10TeamsFromV18Dataset) 10개 구단 외국인·아시아쿼터를
 * 2026년 12월 9일 기준 2027시즌 실제 현실 로스터로 반영합니다.
 */
export function applyReal2027ForeignRostersToRawPlayersInPlace(players: Record<string, Player>): void {
  // 1) 2026 종료 후 이탈/교체/해외이적 선수 비활성화 (히스토리/초상화 참조는 유지)
  for (const dep of REAL_2027_FOREIGN_DEPARTURES) {
    const p =
      players[dep.v18SourceId] ??
      Object.values(players).find(
        (x) =>
          (x.v18SourceId === dep.v18SourceId || (x.teamId === dep.teamId && x.name === dep.name)) &&
          x.category !== '국내'
      );
    if (!p) continue;
    p.formerTeamId = dep.teamId;
    p.rosterTier = dep.targetTier;
    p.gameDayActive = false;
    p.uniformNumber = undefined;
    p.releasedAfter2026 = true;
    p.releaseDate = dep.releaseDate;
    p.releaseNote = dep.releaseNote;
    p.contract = {
      ...p.contract,
      status: '만료',
      yearsRemaining: 0,
      isFAEligible: false,
      note: dep.releaseNote,
    };
  }

  // 2) 2027 재계약 확정 및 보류권 유지 선수 계약·능력치 최신화
  for (const upd of REAL_2027_FOREIGN_RETAIN_UPDATES) {
    const p =
      players[upd.v18SourceId] ??
      Object.values(players).find(
        (x) =>
          (x.v18SourceId === upd.v18SourceId || (x.teamId === upd.teamId && x.name === upd.name)) &&
          x.category !== '국내'
      );
    if (!p) continue;
    if (typeof upd.ability === 'number') {
      p.ability = upd.ability;
    }
    if (typeof upd.potential === 'number') {
      p.potential = Math.max(p.ability, upd.potential);
    }
    if (p.v18Ratings) {
      p.v18Ratings.overall = p.ability;
      p.v18Ratings.potential = p.potential;
    }
    if (p.v18Evaluation) {
      p.v18Evaluation.ovr = p.ability;
      p.v18Evaluation.pot = p.potential;
    }
    const years = upd.years ?? 1;
    const endSeason = upd.endSeason ?? 2027 + years - 1;
    p.contract = {
      status: '확정',
      currency: 'USD',
      years,
      yearsRemaining: years,
      annualSalary: upd.annualSalaryUsd,
      signingBonus: upd.signingBonusUsd,
      totalValue: upd.totalValueUsd,
      startSeason: 2027,
      endSeason,
      isFAEligible: false,
      faGrade: null,
      note: upd.contractNote,
    };
    if (typeof upd.kboAdaptation === 'number') {
      p.kboAdaptation = upd.kboAdaptation;
    }
    p.ootpRatings = undefined;
    ensurePlayerOotpRatingsInPlace(p);
  }

  // 3) 2027 신규 영입 및 2026 중도 합류 재계약 외국인·아시아쿼터 18인 추가
  for (const spec of REAL_2027_FOREIGN_ADDITIONS) {
    if (players[spec.id]) continue;
    players[spec.id] = buildReal2027ForeignPlayer(spec, players);
  }

  // 4) 공석 구단(두산 2) 가상 외국인 자동 충원 (10개 구단 전원 3+1 완비)
  for (const spec of REAL_2027_VACANT_SLOT_VIRTUAL_FOREIGNS) {
    if (players[spec.id]) continue;
    players[spec.id] = buildReal2027ForeignPlayer(spec, players);
  }
}

/**
 * 개막 전(gamesPlayed === 0) 세이브 마이그레이션 직후 구단별 1군 28명(선발5·불펜8·라인업9·벤치6) 및
 * KBO 정식 등록선수 68명 정원, 고아 1군 투수/야수 방지 규칙을 엄격히 보정합니다.
 */
export function rebalancePreSeason2027ClubRosterInPlace(
  career: CareerSave,
  teamIds?: TeamId[]
): void {
  const targets = teamIds ?? (Object.keys(career.teams) as TeamId[]);
  for (const tid of targets) {
    const ts = career.teams[tid];
    if (!ts) continue;

    const isEligiblePlayer = (id: string, role?: '투수' | '타자') => {
      const p = career.players[id];
      return Boolean(
        p &&
          p.teamId === tid &&
          (!role || p.role === role) &&
          (p.rosterTier === '1군' || p.rosterTier === '2군') &&
          !isMilitaryServing(p.militaryStatus)
      );
    };

    const dedupe = (ids: string[], role?: '투수' | '타자') => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const id of ids) {
        if (!seen.has(id) && isEligiblePlayer(id, role)) {
          seen.add(id);
          out.push(id);
        }
      }
      return out;
    };

    ts.rotationOrder = dedupe(ts.rotationOrder ?? [], '투수');
    const rotSet = new Set(ts.rotationOrder);
    ts.bullpenOrder = dedupe(ts.bullpenOrder ?? [], '투수').filter((id) => !rotSet.has(id));
    ts.lineupOrder = dedupe(ts.lineupOrder ?? [], '타자');
    const luSet = new Set(ts.lineupOrder);
    ts.benchOrder = dedupe(ts.benchOrder ?? [], '타자').filter((id) => !luSet.has(id));

    const activeTeamPitchers = Object.values(career.players)
      .filter(
        (p) =>
          p.teamId === tid &&
          p.role === '투수' &&
          (p.rosterTier === '1군' || p.rosterTier === '2군') &&
          !isMilitaryServing(p.militaryStatus) &&
          !p.injury
      )
      .sort(
        (a, b) =>
          b.ability + (b.category !== '국내' ? 6 : 0) - (a.ability + (a.category !== '국내' ? 6 : 0))
      );

    if (ts.rotationOrder.length > 5) {
      ts.rotationOrder.sort((a, b) => {
        const pa = career.players[a];
        const pb = career.players[b];
        const sa = (pa?.ability ?? 0) + (pa?.category === '외국인' ? 8 : pa?.category === '아시아쿼터' ? 4 : 0);
        const sb = (pb?.ability ?? 0) + (pb?.category === '외국인' ? 8 : pb?.category === '아시아쿼터' ? 4 : 0);
        return sb - sa;
      });
      const overflow = ts.rotationOrder.splice(5);
      for (const pid of overflow) {
        if (!ts.bullpenOrder.includes(pid)) ts.bullpenOrder.push(pid);
      }
    }
    while (ts.rotationOrder.length < 5) {
      const nextSp = activeTeamPitchers.find(
        (p) => !ts.rotationOrder.includes(p.id) && !ts.bullpenOrder.includes(p.id)
      );
      if (!nextSp) break;
      nextSp.position = 'SP';
      nextSp.pitchRole = '선발';
      ts.rotationOrder.push(nextSp.id);
    }

    if (ts.bullpenOrder.length > 8) {
      ts.bullpenOrder.sort((a, b) => {
        const pa = career.players[a];
        const pb = career.players[b];
        const sa =
          (pa?.ability ?? 0) +
          (pa?.category === '외국인' ? 8 : pa?.category === '아시아쿼터' ? 6 : 0) +
          (pa?.position === 'CL' ? 5 : 0);
        const sb =
          (pb?.ability ?? 0) +
          (pb?.category === '외국인' ? 8 : pb?.category === '아시아쿼터' ? 6 : 0) +
          (pb?.position === 'CL' ? 5 : 0);
        return sb - sa;
      });
      const demoted = ts.bullpenOrder.splice(8);
      for (const pid of demoted) {
        const pl = career.players[pid];
        if (pl) {
          pl.rosterTier = '2군';
          pl.gameDayActive = false;
        }
      }
    }
    while (ts.bullpenOrder.length < 8) {
      const nextRp = activeTeamPitchers.find(
        (p) => !ts.rotationOrder.includes(p.id) && !ts.bullpenOrder.includes(p.id)
      );
      if (!nextRp) break;
      if (nextRp.position === 'SP') {
        nextRp.position = 'RP';
        nextRp.pitchRole = '중간';
      }
      ts.bullpenOrder.push(nextRp.id);
    }

    const activeTeamHitters = Object.values(career.players)
      .filter(
        (p) =>
          p.teamId === tid &&
          p.role === '타자' &&
          (p.rosterTier === '1군' || p.rosterTier === '2군') &&
          !isMilitaryServing(p.militaryStatus) &&
          !p.injury
      )
      .sort(
        (a, b) =>
          b.ability + (b.category !== '국내' ? 6 : 0) - (a.ability + (a.category !== '국내' ? 6 : 0))
      );

    if (ts.lineupOrder.length > 9) {
      const overflowLu = ts.lineupOrder.splice(9);
      for (const hid of overflowLu) {
        if (!ts.benchOrder.includes(hid)) ts.benchOrder.unshift(hid);
      }
    }
    while (ts.lineupOrder.length < 9) {
      const nextBat =
        ts.benchOrder
          .map((id) => career.players[id])
          .find((p): p is Player => Boolean(p && !ts.lineupOrder.includes(p.id))) ??
        activeTeamHitters.find(
          (p) => !ts.lineupOrder.includes(p.id) && !ts.benchOrder.includes(p.id)
        );
      if (!nextBat) break;
      ts.benchOrder = ts.benchOrder.filter((id) => id !== nextBat.id);
      ts.lineupOrder.push(nextBat.id);
    }

    if (ts.benchOrder.length > 6) {
      ts.benchOrder.sort((a, b) => {
        const pa = career.players[a];
        const pb = career.players[b];
        const sa =
          (pa?.ability ?? 0) +
          (pa?.category !== '국내' ? 10 : 0) +
          (pa?.position === 'C' ? 4 : 0);
        const sb =
          (pb?.ability ?? 0) +
          (pb?.category !== '국내' ? 10 : 0) +
          (pb?.position === 'C' ? 4 : 0);
        return sb - sa;
      });
      const demotedBench = ts.benchOrder.splice(6);
      for (const hid of demotedBench) {
        const pl = career.players[hid];
        if (pl) {
          pl.rosterTier = '2군';
          pl.gameDayActive = false;
        }
      }
    }
    while (ts.benchOrder.length < 6) {
      const nextBench = activeTeamHitters.find(
        (p) => !ts.lineupOrder.includes(p.id) && !ts.benchOrder.includes(p.id)
      );
      if (!nextBench) break;
      ts.benchOrder.push(nextBench.id);
    }

    // 1군 엔트리(28명)와 실제 rosterTier/gameDayActive 완전 동기화 (고아 1군 선수 제거)
    const activeOrderIds = new Set<string>([
      ...ts.rotationOrder,
      ...ts.bullpenOrder,
      ...ts.lineupOrder,
      ...ts.benchOrder,
    ]);
    for (const p of Object.values(career.players)) {
      if (p.teamId !== tid) continue;
      if (activeOrderIds.has(p.id)) {
        p.rosterTier = '1군';
        p.gameDayActive = !p.injury;
      } else if (p.rosterTier === '1군') {
        p.rosterTier = '2군';
        p.gameDayActive = false;
      }
    }

    // KBO 정식 등록선수 68명 정원 준수 (초과 시 최하위 2군 국내 자원을 육성선수로 전환)
    const officialPlayers = Object.values(career.players).filter(
      (p) =>
        p.teamId === tid &&
        (p.rosterTier === '1군' || p.rosterTier === '2군') &&
        !isMilitaryServing(p.militaryStatus)
    );
    if (officialPlayers.length > 68) {
      const overflowCount = officialPlayers.length - 68;
      const trimCands = officialPlayers
        .filter((p) => p.rosterTier === '2군' && p.category === '국내')
        .sort((a, b) => a.ability + a.potential * 0.4 - (b.ability + b.potential * 0.4));
      for (const dp of trimCands.slice(0, overflowCount)) {
        dp.rosterTier = '육성';
        dp.gameDayActive = false;
      }
    }
  }
}

/**
 * 개막 전(gamesPlayed === 0 && season === 2027) 기존 세이브에서 공석 외국인 슬롯(3명 미만)이 남아있는 구단에
 * 가상 외국인을 안전 충원합니다.
 */
export function migrateFillVacant2027ForeignSlotsInPlace(career: CareerSave): boolean {
  if (career.season !== 2027 || career.gamesPlayed > 0) return false;
  let changed = false;
  const touchedTeams = new Set<TeamId>();

  const isActiveRegularForeign = (p: Player, tid: TeamId) =>
    p.teamId === tid &&
    p.category === '외국인' &&
    p.rosterTier !== '은퇴' &&
    p.rosterTier !== '해외이적' &&
    p.rosterTier !== '제외후보' &&
    p.rosterTier !== 'FA';

  for (const spec of REAL_2027_VACANT_SLOT_VIRTUAL_FOREIGNS) {
    if (career.players[spec.id]) continue;
    const activeRegs = Object.values(career.players).filter((p) =>
      isActiveRegularForeign(p, spec.teamId)
    );
    if (activeRegs.length >= 3) continue;
    const sameRoleCount = activeRegs.filter((p) => p.role === spec.role).length;
    if (sameRoleCount >= 2) continue;

    const created = buildReal2027ForeignPlayer(spec, career.players);
    career.players[created.id] = created;
    changed = true;
    touchedTeams.add(spec.teamId);

    const ts = career.teams[spec.teamId];
    if (ts) {
      if (created.role === '투수') {
        if (!ts.rotationOrder.includes(created.id)) {
          ts.rotationOrder.unshift(created.id);
        }
      } else if (!ts.lineupOrder.includes(created.id) && !ts.benchOrder.includes(created.id)) {
        ts.benchOrder.unshift(created.id);
      }
    }
  }

  if (touchedTeams.size > 0) {
    rebalancePreSeason2027ClubRosterInPlace(career, Array.from(touchedTeams));
  }

  return changed;
}

/**
 * 개막 전(gamesPlayed === 0 && season === 2027) 기존 세이브에서
 * 삼성(대구 레오스) 가상 외국인 투수(vfor-2027-SS-SP1 · 브랜둔 켈렌)를 제거하고
 * 실제 영입 외국인 투수 브라이언 마타(2027-SS-MATA)로 안전 교체합니다.
 */
export function migrateSamsungBryanMata2027InPlace(career: CareerSave): boolean {
  if (career.season !== 2027 || career.gamesPlayed > 0) return false;
  const mataSpec = REAL_2027_FOREIGN_ADDITIONS.find((s) => s.id === '2027-SS-MATA');
  if (!mataSpec) return false;

  const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
  const hasUserSignedSamsungForeign = (career.transactionLogs ?? []).some(
    (log) =>
      log.teamId === '삼성' &&
      (log.summary.includes('외국인 영입') || log.summary.includes('아시아쿼터 영입'))
  );
  if (hasUserSignedSamsungForeign) return false;

  const virtualId = 'vfor-2027-SS-SP1';
  const existingVirtual = career.players[virtualId];
  if (existingVirtual && editorTouchedIds.has(virtualId)) return false;

  let changed = false;
  if (existingVirtual) {
    delete career.players[virtualId];
    const ts = career.teams['삼성'];
    if (ts) {
      ts.rotationOrder = (ts.rotationOrder ?? []).filter((id) => id !== virtualId);
      ts.bullpenOrder = (ts.bullpenOrder ?? []).filter((id) => id !== virtualId);
      ts.lineupOrder = (ts.lineupOrder ?? []).filter((id) => id !== virtualId);
      ts.benchOrder = (ts.benchOrder ?? []).filter((id) => id !== virtualId);
      if (ts.lineupPositions) delete ts.lineupPositions[virtualId];
    }
    changed = true;
  }

  const alreadyHasMata =
    Boolean(career.players[mataSpec.id]) ||
    Object.values(career.players).some(
      (p) =>
        p.teamId === '삼성' &&
        p.name === mataSpec.name &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.rosterTier !== '제외후보'
    );

  if (!alreadyHasMata) {
    const activeSamsungRegularForeigns = Object.values(career.players).filter(
      (p) =>
        p.teamId === '삼성' &&
        p.category === '외국인' &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.rosterTier !== '제외후보' &&
        p.rosterTier !== 'FA'
    );
    if (activeSamsungRegularForeigns.length < 3) {
      const created = buildReal2027ForeignPlayer(mataSpec, career.players);
      career.players[created.id] = created;
      const ts = career.teams['삼성'];
      if (ts && !ts.rotationOrder.includes(created.id)) {
        ts.rotationOrder.unshift(created.id);
      }
      changed = true;
    }
  }

  if (changed) {
    rebalancePreSeason2027ClubRosterInPlace(career, ['삼성']);
  }
  return changed;
}

/**
 * 개막 전(gamesPlayed === 0 && season === 2027) 기존 세이브에
 * 2026-12-24 기준 신규 외국인 계약(KT 마이클 로렌즌 · 한화 스튜어트 페어차일/페라저 결별 ·
 * NC 제이슨 알렉산도·에드워드 줄리안 · 삼성 후라드/디아스 재계약 확정)을 안전 반영합니다.
 */
export function migrateDec242027ForeignUpdatesInPlace(career: CareerSave): TeamId[] {
  if (career.season !== 2027 || career.gamesPlayed > 0) return [];
  const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));
  const touchedTeams = new Set<TeamId>();

  const hasUserSignedForTeam = (tid: TeamId) =>
    (career.transactionLogs ?? []).some(
      (log) =>
        log.teamId === tid &&
        (log.summary.includes('외국인 영입') || log.summary.includes('아시아쿼터 영입'))
    );

  const removeFromTeamOrders = (tid: TeamId, pid: string) => {
    const ts = career.teams[tid];
    if (!ts) return;
    ts.rotationOrder = (ts.rotationOrder ?? []).filter((id) => id !== pid);
    ts.bullpenOrder = (ts.bullpenOrder ?? []).filter((id) => id !== pid);
    ts.lineupOrder = (ts.lineupOrder ?? []).filter((id) => id !== pid);
    ts.benchOrder = (ts.benchOrder ?? []).filter((id) => id !== pid);
    if (ts.lineupPositions) delete ts.lineupPositions[pid];
  };

  const countActiveRegularForeigns = (tid: TeamId) =>
    Object.values(career.players).filter(
      (p) =>
        p.teamId === tid &&
        p.category === '외국인' &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.rosterTier !== '제외후보' &&
        p.rosterTier !== 'FA'
    ).length;

  const ensureAdded = (specId: string) => {
    const spec = REAL_2027_FOREIGN_ADDITIONS.find((s) => s.id === specId);
    if (!spec) return;
    if (career.players[spec.id]) return;
    const alreadySameName = Object.values(career.players).some(
      (p) =>
        p.teamId === spec.teamId &&
        p.name === spec.name &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.rosterTier !== '제외후보'
    );
    if (alreadySameName) return;
    if (countActiveRegularForeigns(spec.teamId) >= 3) return;
    const created = buildReal2027ForeignPlayer(spec, career.players);
    career.players[created.id] = created;
    const ts = career.teams[spec.teamId];
    if (ts) {
      if (created.role === '투수') {
        if (!ts.rotationOrder.includes(created.id)) ts.rotationOrder.unshift(created.id);
      } else if (!ts.lineupOrder.includes(created.id) && !ts.benchOrder.includes(created.id)) {
        ts.benchOrder.unshift(created.id);
      }
    }
    touchedTeams.add(spec.teamId);
  };

  // 1) KT: 가상 투수 vfor-2027-KT-SP1 제거 -> 마이클 로렌즌(2027-KT-LORENZEN)
  if (!hasUserSignedForTeam('KT')) {
    const vKt = career.players['vfor-2027-KT-SP1'];
    if (vKt && !editorTouchedIds.has(vKt.id)) {
      delete career.players[vKt.id];
      removeFromTeamOrders('KT', vKt.id);
      touchedTeams.add('KT');
    }
    ensureAdded('2027-KT-LORENZEN');
  }

  // 2) 한화: 페라저(2026-HH-30) 결별 처리 -> 스튜어트 페어차일(2027-HH-FAIRCHILD)
  if (!hasUserSignedForTeam('한화')) {
    const peraza =
      career.players['2026-HH-30'] ??
      Object.values(career.players).find(
        (x) => x.teamId === '한화' && x.name === '페라저' && x.category === '외국인'
      );
    const depSpec = REAL_2027_FOREIGN_DEPARTURES.find((d) => d.v18SourceId === '2026-HH-30');
    if (
      peraza &&
      depSpec &&
      !editorTouchedIds.has(peraza.id) &&
      peraza.rosterTier !== '제외후보' &&
      peraza.rosterTier !== '해외이적' &&
      peraza.rosterTier !== '은퇴'
    ) {
      peraza.formerTeamId = '한화';
      peraza.rosterTier = depSpec.targetTier;
      peraza.gameDayActive = false;
      peraza.uniformNumber = undefined;
      peraza.releasedAfter2026 = true;
      peraza.releaseDate = depSpec.releaseDate;
      peraza.releaseNote = depSpec.releaseNote;
      peraza.contract = {
        ...peraza.contract,
        status: '만료',
        yearsRemaining: 0,
        isFAEligible: false,
        note: depSpec.releaseNote,
      };
      removeFromTeamOrders('한화', peraza.id);
      touchedTeams.add('한화');
    }
    ensureAdded('2027-HH-FAIRCHILD');
  }

  // 3) NC: 가상 투수 vfor-2027-NC-SP2 & 가상 타자 vfor-2027-NC-1B1 제거 -> 제이슨 알렉산도 & 에드워드 줄리안
  if (!hasUserSignedForTeam('NC')) {
    for (const vid of ['vfor-2027-NC-SP2', 'vfor-2027-NC-1B1']) {
      const vp = career.players[vid];
      if (vp && !editorTouchedIds.has(vp.id)) {
        delete career.players[vid];
        removeFromTeamOrders('NC', vid);
        touchedTeams.add('NC');
      }
    }
    ensureAdded('2027-NC-ALEXANDER');
    ensureAdded('2027-NC-JULIEN');
  }

  // 4) 삼성 후라드·디아스 재계약 확정 갱신
  applyAnnounced2027ForeignRenewalsInPlace(career);

  const touchedList = Array.from(touchedTeams);
  if (touchedList.length > 0) {
    rebalancePreSeason2027ClubRosterInPlace(career, touchedList);
  }
  return touchedList;
}

/**
 * 개막 전 기존 세이브의 NC 가상 외국인 투수를 2026-12-28 영입 발표된 제이준 우드포도으로 교체 (멱등)
 * - 가상 투수를 에디터로 고쳤거나, 내보냈거나, NC가 게임 안에서 외국인을 직접 영입한 세이브는 유지
 * - 선발·불펜 순서는 가상 투수가 있던 자리를 그대로 이어받음
 */
export function migrateJan012027ForeignUpdatesInPlace(career: CareerSave): boolean {
  if (career.season !== 2027 || career.gamesPlayed > 0) return false;
  const spec = REAL_2027_FOREIGN_ADDITIONS.find((s) => s.id === '2027-NC-SP2');
  const old = career.players['vfor-2027-NC-SP1'];
  if (!spec || !old || career.players[spec.id]) return false;
  if (old.teamId !== 'NC' || !['1군', '2군'].includes(old.rosterTier) || career.editorOriginals?.players?.[old.id]) return false;
  const signedInGame = (career.transactionLogs ?? []).some(
    (log) => log.teamId === 'NC' && (log.summary.includes('외국인 영입') || log.summary.includes('아시아쿼터 영입'))
  );
  if (signedInGame) return false;

  delete career.players[old.id];
  const created = buildReal2027ForeignPlayer(spec, career.players);
  created.rosterTier = old.rosterTier;
  created.gameDayActive = old.gameDayActive;
  // 새 게임에서 받는 것과 같은 고유 번호 (이미 쓰는 번호면 선수 id 기반)
  const newGameId = 'KBO-PL-308013';
  created.permanentId = Object.values(career.players).some((p) => p.permanentId === newGameId) ? `KBO-PL-${spec.id}` : newGameId;
  career.players[created.id] = created;
  const ts = career.teams['NC'];
  if (ts) {
    ts.rotationOrder = ts.rotationOrder.map((id) => (id === old.id ? created.id : id));
    ts.bullpenOrder = ts.bullpenOrder.map((id) => (id === old.id ? created.id : id));
  }
  return true;
}

/**
 * 개막 전(gamesPlayed === 0 && season === 2027) 기존 세이브에 대한 1회 안전 마이그레이션
 */
export function migratePreSeason2027RealForeignRostersInPlace(career: CareerSave): boolean {
  if (career.season !== 2027 || career.gamesPlayed > 0) return false;
  const editorTouchedIds = new Set(Object.keys(career.editorOriginals?.players ?? {}));

  // 사용자가 이미 에디터로 외국인을 건드렸거나 직접 외국인 계약을 진행한 세이브면 비파괴 보존
  const hasUserSignedForeign = (career.transactionLogs ?? []).some(
    (log) =>
      log.teamId === career.playerTeamId &&
      (log.summary.includes('외국인 영입') || log.summary.includes('아시아쿼터 영입'))
  );
  if (hasUserSignedForeign) return false;

  const departedIds = new Set<string>();
  for (const dep of REAL_2027_FOREIGN_DEPARTURES) {
    const p =
      career.players[dep.v18SourceId] ??
      Object.values(career.players).find(
        (x) =>
          (x.v18SourceId === dep.v18SourceId || (x.teamId === dep.teamId && x.name === dep.name)) &&
          x.category !== '국내'
      );
    if (!p || editorTouchedIds.has(p.id)) continue;
    p.formerTeamId = dep.teamId;
    p.rosterTier = dep.targetTier;
    p.gameDayActive = false;
    p.uniformNumber = undefined;
    p.releasedAfter2026 = true;
    p.releaseDate = dep.releaseDate;
    p.releaseNote = dep.releaseNote;
    p.contract = {
      ...p.contract,
      status: '만료',
      yearsRemaining: 0,
      isFAEligible: false,
      note: dep.releaseNote,
    };
    departedIds.add(p.id);
  }

  for (const upd of REAL_2027_FOREIGN_RETAIN_UPDATES) {
    const p =
      career.players[upd.v18SourceId] ??
      Object.values(career.players).find(
        (x) =>
          (x.v18SourceId === upd.v18SourceId || (x.teamId === upd.teamId && x.name === upd.name)) &&
          x.category !== '국내'
      );
    if (!p || editorTouchedIds.has(p.id)) continue;
    if (typeof upd.ability === 'number') p.ability = upd.ability;
    if (typeof upd.potential === 'number') p.potential = Math.max(p.ability, upd.potential);
    if (p.v18Ratings) {
      p.v18Ratings.overall = p.ability;
      p.v18Ratings.potential = p.potential;
    }
    const years = upd.years ?? 1;
    const endSeason = upd.endSeason ?? 2027 + years - 1;
    p.contract = {
      status: '확정',
      currency: 'USD',
      years,
      yearsRemaining: years,
      annualSalary: upd.annualSalaryUsd,
      signingBonus: upd.signingBonusUsd,
      totalValue: upd.totalValueUsd,
      startSeason: 2027,
      endSeason,
      isFAEligible: false,
      faGrade: null,
      note: upd.contractNote,
    };
    if (typeof upd.kboAdaptation === 'number') p.kboAdaptation = upd.kboAdaptation;
    p.ootpRatings = undefined;
    ensurePlayerOotpRatingsInPlace(p);
  }

  const addedByTeam = new Map<TeamId, Player[]>();
  for (const spec of REAL_2027_FOREIGN_ADDITIONS) {
    if (career.players[spec.id]) continue;
    const alreadySameName = Object.values(career.players).some(
      (x) =>
        x.teamId === spec.teamId &&
        x.name === spec.name &&
        x.rosterTier !== '은퇴' &&
        x.rosterTier !== '해외이적' &&
        x.rosterTier !== '제외후보'
    );
    if (alreadySameName) continue;
    const created = buildReal2027ForeignPlayer(spec, career.players);
    career.players[created.id] = created;
    const list = addedByTeam.get(spec.teamId) ?? [];
    list.push(created);
    addedByTeam.set(spec.teamId, list);
  }

  // 팀별 이탈자 정리 및 신규 외국인 로테이션/불펜/라인업 안전 편입
  for (const [tid, ts] of Object.entries(career.teams) as [TeamId, CareerSave['teams'][TeamId]][]) {
    if (!ts) continue;
    ts.lineupOrder = ts.lineupOrder.filter((id) => !departedIds.has(id));
    ts.benchOrder = ts.benchOrder.filter((id) => !departedIds.has(id));
    ts.rotationOrder = ts.rotationOrder.filter((id) => !departedIds.has(id));
    ts.bullpenOrder = ts.bullpenOrder.filter((id) => !departedIds.has(id));
    if (ts.lineupPositions) {
      for (const did of departedIds) delete ts.lineupPositions[did];
    }

    const added = addedByTeam.get(tid) ?? [];
    for (const p of added) {
      if (p.role === '투수') {
        if (p.position === 'SP' && !ts.rotationOrder.includes(p.id)) {
          ts.rotationOrder.push(p.id);
        } else if (!ts.bullpenOrder.includes(p.id)) {
          ts.bullpenOrder.push(p.id);
        }
      } else if (!ts.lineupOrder.includes(p.id) && !ts.benchOrder.includes(p.id)) {
        ts.benchOrder.unshift(p.id);
      }
    }

    // 로테이션 5인 / 불펜 8인 / 라인업 9인 / 벤치 6인 / 1군 28명 / 정식 68명 일괄 보정
    rebalancePreSeason2027ClubRosterInPlace(career, [tid]);
  }

  return true;
}
