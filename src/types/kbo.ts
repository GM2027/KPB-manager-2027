export type TeamId =
  | 'LG'
  | '한화'
  | 'SSG'
  | '삼성'
  | 'NC'
  | 'KT'
  | '롯데'
  | 'KIA'
  | '두산'
  | '키움'
  | '신생';

export type LeagueMode = 'STANDARD_10' | 'EXPANSION_11';

export type ParentCompanyTier = '대기업' | '중견기업' | '중소기업' | '시민구단';

export type ExpansionRegionId =
  | '춘천'
  | '원주'
  | '강릉'
  | '청주'
  | '천안'
  | '전주'
  | '군산'
  | '울산'
  | '성남'
  | '용인'
  | '고양'
  | '제주'
  | '기타';

export type ExpansionClubGoal =
  | '가을야구 조기 진출'
  | '유망주 중심 리빌딩'
  | '지역 밀착 팬덤 구축'
  | '공격적 투자로 우승 도전'
  | '안정적 흑자·자립 경영';

export interface ExpansionClubAssets {
  mainLogoUrl?: string;
  subLogoUrl?: string;
  wordmarkUrl?: string;
  capLogoUrl?: string;
  homeUniformUrl?: string;
  awayUniformUrl?: string;
  specialUniformUrl?: string;
  mascotUrl?: string;
}

export interface ExpansionClubProfile {
  /** 창단 시 최초 1회 발급되는 영구 불변 고유 구단 ID (개명·연고지 이전 후에도 역사 유지) */
  franchiseId: string;
  teamId: '신생';
  foundedYear: number; // 2027
  name: string;
  englishName: string;
  shortName: string;
  regionId: ExpansionRegionId;
  customRegionName?: string;
  cityLabel: string;
  parentCompanyId?: string;
  parentCompanyName: string;
  parentCompanyTier: ParentCompanyTier;
  parentCompanyLogoUrl?: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  assets: ExpansionClubAssets;
  stadiumPresetId?: string;
  stadiumImagePath?: string;
  stadiumName: string;
  stadiumCapacity: number;
  stadiumDimensions: {
    leftM: number;
    centerM: number;
    rightM: number;
    fenceHeightM: number;
    isDome: boolean;
  };
  clubGoal: ExpansionClubGoal;
  gmName: string;
  /** 구단명·연고지·모기업 변경 이력 (고유 ID 기준 역사 보존) */
  identityHistory?: {
    season: number;
    date: string;
    name: string;
    cityLabel: string;
    parentCompanyName: string;
    note: string;
  }[];
}

export interface ExpansionApprovalVote {
  teamId: TeamId;
  approved: boolean;
  reason: string;
}

export interface ExpansionApprovalEvaluation {
  approved: boolean;
  totalScore: number;
  scores: {
    corporateFinance: number; // 0..100
    regionMarket: number; // 0..100
    stadiumReadiness: number; // 0..100
    longTermSustainability: number; // 0..100
  };
  checks: {
    key: string;
    label: string;
    passed: boolean;
    detail: string;
    remedy?: string;
  }[];
  votes: ExpansionApprovalVote[];
  approveCount: number;
  requiredApproves: number; // 7
  missingGuides: string[];
  evaluatedAt: string;
}

export interface ExpansionFinancesState {
  /** 총 창단 자금 500억 원 (모기업 별도 부담 · 연간 운영비와 완전 분리) */
  totalFoundingFundBillion: number; // 500
  kboJoinFeeBillion: number; // 30
  baseballDevelopmentFundBillion: number; // 100
  /** 가입 예치금 100억 원 (일반 지출 불가 제한 자금 · 5년 참가 자격 유지 시 반환) */
  securityDepositBillion: number; // 100
  securityDepositRestricted: boolean;
  securityDepositRefundSeason: number; // 2032 (5시즌 완주 후)
  securityDepositRefunded: boolean;
  /** 창단 특별 지명 보상금 전용 예산 100억 원 (10명 × 10억) */
  specialDraftCompBudgetBillion: number; // 100
  specialDraftCompSpentBillion: number;
  /** 초기 선수단 구성비 전용 예산 100억 원 */
  initialRosterFundBillion: number; // 100
  initialRosterFundSpentBillion: number;
  /** 훈련 시설 및 구장 준비비 70억 원 */
  facilityPrepFundBillion: number; // 70
  facilityPrepFundSpentBillion: number;
  /** 모기업 규모별 기본 연간 운영비 (110~180억) */
  baseAnnualOperatingBudgetBillion: number;
  /** 신생 구단 특별 지원금 지급 기록 (시즌별 중복 지급 방지) */
  specialSupportBySeason: Record<number, number>;
  /** 2027·2028 특별 지원금 상한 포함 연간 운영비 (최대 180억 제한) */
  effectiveAnnualOperatingBudgetBillion: number;
  foundingFeesSettled: boolean;
}

export interface ExpansionSpecialDraftPick {
  pickIndex: number; // 1..10
  fromTeamId: TeamId;
  playerId: string;
  playerName: string;
  position: Position;
  ability: number;
  potential: number;
  compensationBillion: number; // 10
  pickedAt: string;
}

export interface ExpansionSpecialDraftState {
  /** 기존 10개 구단별 20인 보호선수 ID 목록 */
  protectedByTeam: Partial<Record<TeamId, string[]>>;
  /** 구단별 1명 지명 완료 내역 (최대 10명) */
  picks: ExpansionSpecialDraftPick[];
  /** 지명 확정 완료 여부 (최초 1회만 허용) */
  completed: boolean;
  completedAt?: string;
}

export type ExpansionWizardStepId =
  | 'INDUCTION' // 10. 신임 단장 취임식
  | 'MANAGER' // 11. 초대 감독 선임
  | 'COACHES' // 12. 투수·타격 코치 선임
  | 'SPECIAL_DRAFT' // 13. 창단 특별 지명
  | 'ROOKIE_DRAFT' // 14. 신인 우선 지명 및 일반 드래프트
  | 'FA_FREE_AGENTS' // 15. FA 및 방출·미계약 선수 영입
  | 'FOREIGN_PLAYERS' // 16. 외국인 및 아시아쿼터 영입
  | 'POWER_ANALYSIS' // 17. 선수단 전력 분석
  | 'EXTRA_TRADE' // 18. 추가 트레이드 및 전력 보강
  | 'ROSTER_REGISTER' // 19. 1군 및 2군 선수단 등록
  | 'LINEUP_ROTATION' // 20. 라인업 및 선발 로테이션 설정
  | 'SPRING_CAMP' // 21. 스프링캠프
  | 'EXHIBITION' // 22. 시범경기
  | 'OPENING_DAY'; // 23. 2027 KBO 정규시즌 개막

export interface ExpansionMilestoneRecord {
  key: string;
  label: string;
  season: number;
  date: string;
  detail: string;
  playerName?: string;
}

export interface ExpansionState {
  profile: ExpansionClubProfile;
  approval: ExpansionApprovalEvaluation;
  finances: ExpansionFinancesState;
  specialDraft: ExpansionSpecialDraftState;
  /** 창단 후 2027 개막 준비 단계 (10~23단계) */
  currentStep: ExpansionWizardStepId;
  completedSteps: ExpansionWizardStepId[];
  /** 개막 전 최초 2027 드래프트 완료 여부 (정규시즌 중 차기 드래프트와 중복 방지) */
  initialDraftCompleted: boolean;
  /** 신생 구단 특별 드래프트 혜택 종료 시즌 (2029) */
  draftSpecialEndSeason: number; // 2029
  /** 일반 외국인 4명 특례 종료 시즌 (2029) */
  foreignExtraSlotEndSeason: number; // 2029
  /** 특별 지원금 종료 시즌 (2029) */
  supportEndSeason: number; // 2029
  /** 2029시즌 외국인 한도 초과 시 사용자 정리 대기 플래그 */
  foreignQuotaTrimRequired?: boolean;
  /** 2028시즌 말 특례 종료 사전 안내 완료 여부 */
  expirationNoticeSentSeason?: number;
  /** 시범경기 결과 요약 */
  exhibitionSummary?: {
    wins: number;
    losses: number;
    draws: number;
    mvpName: string;
    completedAt: string;
  };
  /** 창단 준비 단계(STEP 14) 공식 외부 FA 선수별 협상 시도 횟수 (최대 2회) */
  faNegotiationAttempts?: Record<string, number>;
  /** 창단 준비 단계(STEP 14) 협상 결렬된 공식 외부 FA 선수 ID 목록 */
  faDeclinedPlayerIds?: string[];
  /** 창단 전용 최초 기록 및 이벤트 발생 내역 (중복 발생 방지) */
  milestones: Record<string, ExpansionMilestoneRecord>;
  /** 2027~ 역대 시즌 구단 역사 기록 */
  clubSeasonRecords: {
    season: number;
    rank: number;
    wins: number;
    losses: number;
    draws: number;
    winPct: number;
    managerName: string;
    captainName?: string;
    postseasonResult?: string;
    championship?: boolean;
    attendanceAvg?: number;
    highlights: string[];
  }[];
  /** 구단 레전드·프랜차이즈·영구결번 아카이브 */
  retiredNumbers: { number: number; playerName: string; season: number; note: string }[];
  legends: { playerId: string; playerName: string; role: string; inductedSeason: number; note: string }[];
}

export type PlayerCategory = '국내' | '외국인' | '아시아쿼터';
export type PlayerRole = '투수' | '타자';
export type Position =
  | 'SP'
  | 'RP'
  | 'CL'
  | 'C'
  | '1B'
  | '2B'
  | '3B'
  | 'SS'
  | 'LF'
  | 'CF'
  | 'RF'
  | 'DH';

export type RosterTier = '1군' | '2군' | '육성' | '대기' | 'FA' | '제외후보' | '은퇴' | '해외이적';
export type MilitaryStatus =
  | '군필'
  | '미필'
  | '복무 중'
  | '상무복무' // 레거시 세이브 호환용 ('복무 중'과 동일 취급)
  | '입대 예정'
  | '예술·체육요원'
  | '면제'
  | '해당 없음'
  | '미확인';
export type TrainingFocus =
  | '타격'
  | '컨택'
  | '파워'
  | '선구안'
  | '수비'
  | '주루'
  | '구위'
  | '구속'
  | '변화구'
  | '제구'
  | '체력'
  | null;
export type MoraleState = '만족' | '보통' | '불만' | '평가 대기';
export type TeamAtmosphere = '좋음' | '보통' | '나쁨' | '평가 대기';
export type InjurySeverity = '경미' | '보통' | '장기';

export type GamePhase =
  | 'INTRO'
  | 'STAFF'
  | 'ROSTER_ANALYSIS'
  | 'REINFORCEMENT'
  | 'SPECIAL_DRAFT'
  | 'OPENING_ROSTER'
  | 'EXPANSION_SETUP'
  | 'REGULAR_SEASON'
  | 'POSTSEASON'
  | 'OFFSEASON';

export type PostseasonRound = 'NONE' | 'WILDCARD' | 'SEMI_PO' | 'PO' | 'KOREAN_SERIES' | 'FINISHED';

export interface TeamInfo {
  id: TeamId;
  name: string;
  shortName: string;
  city: string;
  stadium: string;
  capacity: number;
  parkFactor: number; // <1.0 투수친화, >1.0 타자친화
  basePopularity: number; // 0..100 초기 구단 인기도
  ticketDemandMultiplier: number; // 구단별 관중 동원 배수
  ticketPriceAvg: number; // 평균 티켓 단가 (원)
  operatingCostPerSeriesBillion: number; // 3연전당 구단 기본 운영비 (억 원)
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  emblemCode: string;
  logoUrls: string[];
  prevRank2025: number;
}

export interface BatterStats {
  G: number | null;
  PA: number | null;
  AB: number | null;
  H: number | null;
  B2: number | null;
  B3: number | null;
  HR: number | null;
  BB: number | null;
  HBP: number | null;
  SF: number | null;
  SO: number | null;
  R: number | null;
  RBI: number | null;
  SB: number | null;
  TB: number | null;
  // For Hanwha G1-3 & G7-9 partial verified counts before full boxscore completeness
  confirmedMinHR?: number;
  confirmedMinRBI?: number;
  isPartial?: boolean;
  partialNote?: string;
  isSynthetic?: boolean;
  /** 해당 포지션 정규시즌 누적 수비이닝 (2026 KBO 골든글러브 720수비이닝 기준 판정용) */
  defensiveInnings?: number;
}

export interface PitcherStats {
  G: number | null;
  GS: number | null;
  outs: number | null;
  W: number | null;
  L: number | null;
  HLD: number | null;
  SV: number | null;
  H: number | null;
  BB: number | null;
  SO: number | null;
  ER: number | null;
  R: number | null;
  HR: number | null;
  PC: number | null;
  /** 블론세이브 (세이브 상황에서 동점·역전 허용) */
  BS?: number | null;
  /** 퀄리티스타트 (선발 6이닝 이상 3자책 이하) */
  QS?: number | null;
  /** 퀄리티스타트 플러스 (선발 7이닝 이상 3자책 이하) */
  QSP?: number | null;
  /** 완투 */
  CG?: number | null;
  /** 완봉 */
  SHO?: number | null;
  /** 노히트노런 */
  NH?: number | null;
  /** 퍼펙트게임 */
  PG?: number | null;
  confirmedMinG?: boolean;
  confirmedMinOuts?: boolean;
  isPartial?: boolean;
  partialNote?: string;
  isSynthetic?: boolean;
}

export type ContractIncentiveConditionCode =
  | 'PA_450'
  | 'HR_20'
  | 'OPS_850'
  | 'IP_140'
  | 'WINS_10'
  | 'ERA_350'
  | 'SV_HLD_20'
  | 'G_100';

export interface PendingContractExtension {
  years: number;
  annualSalary: number; // in 억 KRW
  /** 연도별 연봉 구조 (억 원 · 미지정 시 매년 annualSalary 균등 적용) */
  annualSalariesByYear?: number[];
  signingBonus: number; // 비FA 다년계약은 항상 0
  /** 계약 기간 전체 옵션(인센티브) 총액 (억 원) */
  incentiveTotalBillion?: number;
  /** 시즌당 옵션(인센티브) 상한액 (억 원) */
  incentiveBonusBillion?: number;
  incentiveTarget?: string;
  incentiveConditionCode?: ContractIncentiveConditionCode;
  optionType?: '없음' | '구단옵션' | '선수옵션' | '상호옵션';
  optionYearSalary?: number;
  /** 옵션 미행사 시 지급하는 바이아웃 금액 (억 원) */
  optionBuyoutBillion?: number;
  totalValue: number; // annualSalary * years + (incentiveTotalBillion ?? 0) + signingBonus
  startSeason: number;
  endSeason: number;
  signedSeason: number;
  signedDate: string;
  isFranchiseSpecial?: boolean;
  isEarlyProspectExtension?: boolean;
  note: string;
}

export interface PlayerContract {
  status: '확정' | '미확인' | '만료' | 'FA';
  currency: 'KRW' | 'USD';
  years: number;
  yearsRemaining: number;
  annualSalary: number; // in 억 KRW or USD
  /** 연도별 연봉 구조 (억 원 · 미지정 시 annualSalary 균등 적용) */
  annualSalariesByYear?: number[];
  signingBonus: number; // in 억 KRW or USD
  totalValue: number;
  note?: string;
  isFAEligible?: boolean;
  faGrade?: 'A' | 'B' | 'C' | null;
  optionType?: '없음' | '구단옵션' | '선수옵션' | '상호옵션';
  optionYearSalary?: number;
  /** 옵션 미행사 시 지급하는 바이아웃 금액 (억 원) */
  optionBuyoutBillion?: number;
  incentiveTarget?: string;
  incentiveConditionCode?: ContractIncentiveConditionCode;
  /** 시즌당 옵션(인센티브) 지급 상한액 (억 원) */
  incentiveBonusBillion?: number;
  /** 계약 전체 기간 옵션(인센티브) 총액 (억 원, 비FA 다년계약 등 표시용) */
  incentiveTotalBillion?: number;
  incentivePaid?: boolean;
  /** 해당 시즌 확정·지급된 옵션 금액 (억 원, 공식 다년계약 보수 합산용) */
  optionBonusPaidBillion?: number;
  startSeason?: number;
  endSeason?: number;
  /** 시즌 중 미리 재계약한 외국인의 재계약 전 총액(USD) — 시즌 종료 후 최종 성적으로 총액 재산정 */
  earlyRenewalBaseUsd?: number;
  /** 당해 시즌 계약이 이미 완료된 상태에서 체결한 차기 시즌 발효 예정 연장계약 */
  pendingExtension?: PendingContractExtension;
}

export type RehabStageNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type RehabStageLabel =
  | '1. 부상 진단'
  | '2. 치료 및 회복'
  | '3. 기초 컨디션 회복'
  | '4. 개인 훈련'
  | '5. 팀 훈련 복귀'
  | '6. 2군 재활 경기'
  | '7. 1군 복귀 가능';

export type InjuryBodyPart =
  | '어깨'
  | '팔꿈치'
  | '허리'
  | '햄스트링'
  | '무릎'
  | '발목'
  | '손목·손가락'
  | '내복사근'
  | '근육 피로';

export interface PlayerInjuryHistoryEntry {
  id: string;
  season: number;
  occurredDate: string;
  returnDate?: string;
  bodyPart: InjuryBodyPart;
  description: string;
  severity: InjurySeverity;
  daysTotal: number;
  actualDaysOut?: number;
  rehabGamesPlayed: number;
  rushedReturn: boolean;
  reinjuryFlag?: boolean;
}

export interface PostInjuryRustState {
  gamesRemaining: number;
  initialGames: number;
  sharpnessPct: number; // 70..100
  recoveredFromDescription?: string;
}

export interface InjuryRecord {
  id: string;
  playerId: string;
  playerName: string;
  teamId: TeamId;
  description: string;
  severity: InjurySeverity;
  daysTotal: number;
  daysRemaining: number;
  occurredRound: number;
  occurredDate: string;
  rehabProgress?: number; // 0..100
  medicalClearance?: '재활중' | '조기복귀가능' | '완전회복';
  rushedReturn?: boolean;
  /** 마지막 집중 재활 실시일과 그 직후 잔여일수 (선수당 하루 1번 제한용) */
  lastIntensiveRehab?: { date: string; daysRemaining: number };
  /** 이번 부상에서 집중 재활로 줄인 누적 일수 (단축 한도 계산용) */
  intensiveRehabDaysCut?: number;
  /** 7단계 부상 재활 세부 상태 */
  bodyPart?: InjuryBodyPart;
  rehabStage?: RehabStageNumber;
  rehabStageLabel?: RehabStageLabel;
  estimatedReturnDate?: string;
  rehabCondition?: number; // 0..100
  reinjuryRiskPct?: number; // 0..100
  medicalOpinion?: string;
  coachOpinion?: string;
  rehabDelegated?: boolean;
  rehabGamesPlayed?: number;
  rehabGamesTarget?: number;
  /** 7단계(1군 복귀 가능) 도달 후 단장의 최종 1군 복귀 승인 대기 상태 */
  awaitingUserActivation?: boolean;
  /** 승인 대기로 지나간 경기일 수 (INJURY_ACTIVATION_WAIT_DAYS가 지나면 자동 완치 처리) */
  activationWaitDays?: number;
  /** 다치기 전 사용자 구단에서 맡던 주전 자리 (완치 복귀 때 되돌리는 데 사용) */
  startingSlot?: InjuryStartingSlot;
}

export interface InjuryStartingSlot {
  kind: 'LINEUP' | 'ROTATION';
  position?: Position;
}

export interface RookieProfile {
  draftId: number;
  pickNotation: string; // e.g. '1R 9순위'
  round: number;
  pickInRound: number;
  originType: '고졸' | '대학' | '독립리그';
  school: string;
  signingBonusBillion: number;
  amateurSummary: string;
  /** 울산 웨일즈 소속으로 지명된 선수의 울산 선수 ID (이름이 바뀌어도 같은 선수로 연결) */
  ulsanPlayerId?: string;
}

export interface FuturesPlayerStats {
  G: number;
  AB: number;
  H: number;
  HR: number;
  RBI: number;
  outs: number;
  ER: number;
  SO: number;
  W: number;
  L: number;
  PA?: number;
  B2?: number;
  B3?: number;
  BB?: number;
  R?: number;
  SB?: number;
  GS?: number;
  SV?: number;
  HLD?: number;
  H_allowed?: number;
  BB_allowed?: number;
  HR_allowed?: number;
}

export interface V18BattingRatings {
  contact: number;
  power: number;
  discipline: number;
  avoid_k: number;
  steal_production: number;
  availability: number;
  fielding: number;
  arm: number;
  speed: number;
  injury_resistance: number;
  overall_offense: number;
}

export interface V18PitchingRatings {
  stuff: number;
  control: number;
  hr_prevention: number;
  stamina_proxy: number;
  run_prevention: number;
  traffic_control: number;
  clutch: number;
  injury_resistance: number;
  overall_pitching: number;
}

export interface V18SeasonStatRecord {
  season: number;
  playerId?: string | null;
  team?: string | null;
  /** 같은 시즌 다구단 분할 성적 순서 (1: 전반/이적 전, 2: 후반/이적 후) */
  stintOrder?: number;
  /** 시즌 중 이적·분할 기록 메모 */
  transferNote?: string;
  G?: number;
  PA?: number;
  AB?: number;
  R?: number;
  H?: number;
  B2?: number;
  B3?: number;
  HR?: number;
  RBI?: number;
  BB?: number;
  SO?: number;
  SB?: number;
  AVG?: number;
  OBP?: number;
  SLG?: number;
  OPS?: number;
  ERA?: number;
  W?: number;
  L?: number;
  SV?: number;
  HLD?: number;
  IP?: string;
  ER?: number;
  WHIP?: number;
}

export interface V18EvaluationMeta {
  previous_ovr: number;
  previous_pot: number;
  ovr: number;
  pot: number;
  basis: string;
  confidence: 'low' | 'medium' | 'high' | string;
  age_used: number | null;
  draft_pick_used: number | null;
  weighted_exposure: number;
  metric_ratings: Record<string, number>;
  potential_range: [number, number];
  records: V18SeasonStatRecord[];
}

export type TradeProtectionTier =
  | '프랜차이즈 스타'
  | '구단 핵심 선수'
  | '핵심 유망주'
  | '일반 선수'
  | '전력 외 선수';

export interface CareerBatterStats {
  seasons: number;
  G: number;
  /** 이전 시즌까지 KBO 1군 통산 타석 수 (신인왕 60타석 이하 자격 판정용 정확 누적) */
  PA?: number;
  AB: number;
  H: number;
  HR: number;
  RBI: number;
  R: number;
  BB: number;
  SB: number;
}

export interface CareerPitcherStats {
  seasons: number;
  G: number;
  outs: number;
  W: number;
  L: number;
  SV: number;
  HLD: number;
  SO: number;
  ER: number;
  BB: number;
  H: number;
}

export interface PlayerAcquisitionInfo {
  type: '드래프트' | '육성선수' | '외국인' | '아시아쿼터' | 'FA/트레이드';
  draftYear?: number;
  draftRound?: number;
  draftPick?: number; // 전체 순번 또는 라운드 내 순번
  wasDevelopmental?: boolean;
  label: string; // e.g. '2024 1R 전체 1번', '2022 1차지명', '육성선수 입단', '외국인 영입 (미국)'
}

export interface PlayerAppearanceProfile {
  /** 선수 고유 ID에 영구 고정된 얼굴 시드 (시즌 경과·이적 시에도 동일 얼굴 유지) */
  faceSeed: number;
  faceShape: 'oval' | 'square' | 'diamond' | 'round';
  skinToneIndex: number; // 0..5 (국적 기반 피부톤)
  hairStyle: 'short_crop' | 'side_part' | 'textured_fringe' | 'buzz' | 'curly_taper' | 'long_flow';
  hairColor: 'jet_black' | 'dark_brown' | 'chestnut' | 'dirty_blonde' | 'salt_pepper';
  eyebrowStyle: 'thick' | 'straight' | 'arched';
  facialHair: 'none' | 'light_stubble' | 'mustache' | 'goatee' | 'short_beard';
  eyeBlack: boolean;
  glasses: 'none' | 'classic' | 'sport';
  build: 'lean' | 'athletic' | 'broad';
  /** 최초 AI 프로필 생성 시즌 (1회 생성 보장) */
  generatedAtSeason: number;
}

export interface Player {
  id: string;
  name: string;
  teamId: TeamId;
  /** FA 자격 취득으로 소속 구단에서 자동 이탈했을 때의 직전 원소속 구단 */
  formerTeamId?: TeamId;
  category: PlayerCategory;
  role: PlayerRole;
  position: Position;
  /** 투타겸업(Two-Way Player) 선수 여부 (예: 키움 하현성) */
  isTwoWay?: boolean;
  /** 투타겸업 운용 모드 ('AUTO_DUAL': 오타니식 자동 동시 투타겸업 기본값, 'MANUAL': 수동 단일 역할 전환) */
  twoWayMode?: 'AUTO_DUAL' | 'MANUAL';
  /** 투타겸업 선수의 보조 역할 포지션 (투수 운용 시 야수 포지션, 야수 운용 시 투수 포지션) */
  twoWaySecondaryPosition?: Position;
  /** 투타겸업 선수의 비활성 역할 시즌 성적 보존 */
  twoWayAltStats?: BatterStats | PitcherStats;
  /** 투타겸업 선수의 비활성 역할 포스트시즌 성적 보존 */
  twoWayAltPostseasonStats?: BatterStats | PitcherStats;
  /** 투타겸업 선수의 비활성 역할 통산 성적 보존 */
  twoWayAltCareerStats?: CareerBatterStats | CareerPitcherStats;
  /** 투타겸업 선수의 보조 역할 연도별 공식 성적 보존 */
  twoWayAltHistoricalSeasons?: V18SeasonStatRecord[];
  pitchRole?: '선발' | '마무리' | '셋업맨' | '필승조' | '중간계투' | '중간' | '추격조' | '롱릴리프' | '예비';
  /** 선발투수 전담포수 (이 투수가 선발 등판하는 경기에 지정 포수가 선발 포수로 출전) */
  personalCatcherId?: string;
  /** 사용자가 수동 지정한 투수 보직 유지 여부 */
  pitchRoleLockedByUser?: boolean;
  age: number; // 게임 내 현재 날짜·생년월일 기준 만 나이
  ability: number;
  potential: number;
  abilityStatus: '확정' | '제안' | '평가대기';
  form: number; // -5..+5
  fatigue: number; // 0..100
  lastPitchedRound: number;
  /** 최근 등판 일자 (YYYY-MM-DD · 4일 휴식/연투/장기 미등판 계산용) */
  lastPitchedDate?: string;
  /** 최근 연속 등판 일수 (연투 관리 · 부상 위험 · 불펜 보호용) */
  consecutivePitchDays?: number;
  /** 최근 3일 누적 투구 수 */
  recent3DayPitches?: number;
  /** 최근 투구 이력 (최대 10경기) */
  recentPitchLog?: {
    date: string;
    round: number;
    pitches: number;
    outs: number;
    isStarter: boolean;
  }[];
  /** 직전 등판 시 선발 운용 유형 */
  starterUsageType?: '정규선발' | '대체선발' | '임시선발' | '오프너';
  consecutiveAppearances: number;
  /** 야수/투수 최근 경기 출전 라운드 및 일자 (장기 미출전 후보 기회·로테이션 계산용) */
  lastPlayedRound?: number;
  lastPlayedDate?: string;
  /** 1군 건강한 상태에서 연속 미출전 경기 수 (후보 출전기회 · 불만도 연동) */
  benchIdleGames?: number;
  /** 유틸리티 선수 겸업 가능 보조 수비 포지션 */
  secondaryPositions?: Position[];
  /** 포지션별 수비 숙련도 (0~100 · 주 포지션/보조 포지션/훈련·반복 출전으로 상승) */
  positionProficiency?: Partial<Record<Position, number>>;
  /** 신규 수비 포지션 집중 훈련 대상 (정규/2군 훈련 주기마다 숙련도 상승, 60+ 도달 시 보조 포지션 획득) */
  positionTrainingTarget?: Position | null;
  /** 훈련·출전으로 새로 얻은 보조 포지션 (숙련도 하한 보정 대신 실제 획득 수치 사용) */
  trainedPositions?: Position[];
  /** 전향으로 바뀐 주 포지션 (실제 숙련도 사용) */
  convertedPrimaryPosition?: Position;
  /** 진행 중인 구종 개발·포지션 전향·보직 전향 */
  devProject?: PlayerDevProject | null;
  /** 구종 개발·전향 이력 (영구 보존) */
  devHistory?: PlayerDevHistoryEntry[];
  /** 보직 전향 적응 상태 */
  roleAdaptation?: PitcherRoleAdaptation;
  /** 주 포지션 전향으로 낮아진 OVR (원래 자리로 복귀하면 되찾음) */
  primaryChangeLoss?: { from: Position; ovr: number };
  /** 육성으로 구종 구성이 바뀐 투수 (불러올 때 추정 구종으로 되돌리지 않음) */
  pitchArsenalCustomized?: boolean;
  /** 시즌/통산 포지션별 수비 출전 누적 경기 수 (반복 출전 숙련도 성장 추적) */
  positionGamesPlayed?: Partial<Record<Position, number>>;
  /** 해당 오프시즌 FA 보상선수로 이적 완료된 시즌 연도 (당해 연도 재지명 자동 보호 규정용) */
  faCompensationTransferredSeason?: number;
  rosterTier: RosterTier;
  gameDayActive: boolean;
  /** 웨이버 영입 확정 일자 (YYYY-MM-DD · 60일간 재웨이버 금지 기준) */
  waiverClaimedDate?: string;
  /** 재웨이버 금지 만료 일자 (YYYY-MM-DD · 영입 후 60일) */
  reWaiverBlockedUntilDate?: string;
  /** 8월 1일 이후 웨이버 이적 시 당해 시즌 포스트시즌 출전 제한 */
  postseasonIneligibleSeason?: number;
  contract: PlayerContract;
  injury: InjuryRecord | null;
  morale: MoraleState;
  trainingFocus: TrainingFocus;
  serviceYears: number;
  postedThisYear?: boolean;
  postingBlockedUntilNextNov?: boolean;
  /** MLB 포스팅 신청 이력이 있는지 (실패한 선수는 다음 해 11월 1일부터 재신청 가능 — postingRules.ts) */
  mlbPostingAttempted?: boolean;
  seasonRatingDelta: number; // capped per season
  lastEvaluatedAtTeamGames: number;
  rookieInfo?: RookieProfile;
  stats: BatterStats | PitcherStats;
  ktSeriesBatting?: BatterStats; // exact KT 3-game record for Hanwha transparency
  postseasonStats: BatterStats | PitcherStats;
  // Extended franchise simulation attributes
  /** 실제 KBO 선수('real') vs 가상 생성 선수('virtual') 데이터 생성 로직 엄격 분리 */
  originType?: 'real' | 'virtual';
  militaryStatus?: MilitaryStatus;
  militaryNote?: string;
  militaryEnlistDate?: string; // YYYY-MM-DD
  militaryDischargeDate?: string; // YYYY-MM-DD
  militaryEnlistedSeason?: number;
  militaryEnlistedRound?: number;
  militaryReturnSeason?: number;
  militaryReturnRound?: number;
  /** 복무 형태 구분 ('상무': 상무 피닉스 퓨처스 출전·성장 / '현역': 만 28세 강제 현역 입대 등 실전 공백) */
  militaryServiceBranch?: '상무' | '현역';
  /** 게임 진행 중 병역 상태(입대·전역·국제대회 특례)가 변동되었는지 여부 (세이브 마이그레이션 보존용) */
  militaryChangedInGame?: boolean;
  /** 6주 부상 대체 외국인 선수 연결 정보 (단기 대체 영입 선수 측에 기록) */
  tempForeignReplacement?: {
    originalPlayerId: string;
    originalPlayerName: string;
    startRound: number;
    minReturnRound: number;
    startDate: string;
  } | null;
  /** 6주 부상 대체 외국인 투입으로 재활 명단에 등재된 원소속 외국인 표시 */
  rehabReplacedByPlayerId?: string | null;
  /** 공식 확인 프로필 (실제 선수의 미확인 항목은 null 유지 · 임의 생성 금지) */
  birthDate?: string | null; // YYYY-MM-DD
  heightCm?: number | null;
  weightKg?: number | null;
  bats?: 'L' | 'R' | 'S' | null;
  throws?: 'L' | 'R' | null;
  school?: string | null;
  debutYear?: number | null;
  draftYear?: number | null;
  dataVerification?: {
    verifiedAt?: string;
    militarySource?: string;
    bioSource?: string;
  };
  kboAdaptation?: number; // 0..100 for 외국인/아시아쿼터
  previousLeagueClub?: string; // e.g. 'MLB 샌프란시스코 · AAA 새크라멘토', 'NPB 소프트뱅크 호크스'
  injuryHistoryCount?: number;
  /** 선수 프로필 영구 저장 부상·재활 이력 */
  injuryHistoryRecords?: PlayerInjuryHistoryEntry[];
  /** 장기 부상 복귀 직후 실전 감각 점진 회복 상태 */
  postInjuryRust?: PostInjuryRustState | null;
  rehabGamesLeft?: number;
  recent3YrScore?: number; // 0..100 composite recent 3yr performance
  tradeRequested?: boolean;
  postingRequested?: boolean;
  /** 선수 불만도 (0~100): 0~19 만족, 20~39 보통, 40~59 불만, 60~79 높은 불만, 80~100 심각한 불만 */
  dissatisfaction?: number;
  /** 현재 활성화된 불만 원인 목록 (동일 원인 중복 방지) */
  activeDissatisfactionCauses?: DissatisfactionCause[];
  /** 마지막 단장 면담 일자 (YYYY-MM-DD · 동일 선수 30일 쿨다운) */
  lastMeetingDate?: string;
  /** 단장 면담 이후 실제 후속 조치 검증 추적 */
  pendingMeetingFollowUp?: PendingMeetingFollowUp | null;
  /** 재계약 거부 가능성 (%) — 불만 80+ 시 상승, 프랜차이즈 충성도 보정 반영 */
  reSignRefusalRiskPct?: number;
  /** 최근 2군 강등 시점의 팀 경기 수 */
  lastDemotedRound?: number;
  /** 부상 중 2군 말소 → 완치 후 1군 자동 복귀 대기 (사용자 구단 · 재등록 제한 경과 시 복귀) */
  recallAfterInjuryPending?: boolean;
  /** 자동 복귀 대기 중 유지하는 부상 전 주전 자리 */
  recallStartingSlot?: InjuryStartingSlot;
  /** 가장 최근 부상 완치 시점의 팀 경기 수 (복귀 직후 출전 불만·미등판 불만 유예) */
  lastInjuryRecoveredRound?: number;
  /** 실측 구종 사용률을 이미 반영한 투수 (1회만 적용) */
  measuredPitchMixApplied?: boolean;
  /** 본인 등번호가 영구결번으로 지정된 현역 선수 — 해당 구단에서는 은퇴할 때까지 그 번호를 계속 착용 */
  honoredRetiredNumber?: { teamId: TeamId; number: number };
  /** 해당 시즌 부상·재등록 대기로 뛸 수 없었던 경기 수 (출전율 계산에서 제외) */
  injuryMissedGames?: { season: number; games: number };
  /** 단장이 직접 '출장 제외'로 설정한 선수 (불펜 출장 명단 자동 교대에서 제외) */
  gameDayExcludedByUser?: boolean;
  /** 실제 평균 구속 보정 1회 반영 여부 (이후 성장·노쇠화·에디터 수정 보존) */
  verifiedVelocityApplied?: boolean;
  /** 실제 평균 구속 보정 완료 차수 (없으면 verifiedVelocityApplied 기준 0 또는 1) */
  verifiedVelocityVersion?: number;
  futuresStats?: FuturesPlayerStats;
  careerSeasons?: number;
  careerHits?: number;
  careerHR?: number;
  careerWins?: number;
  careerSO?: number;
  careerStats?: CareerBatterStats | CareerPitcherStats;
  nationality?: string; // e.g. '한국', '미국', '베네수엘라', '도미니카공화국', '일본', '대만', '호주'
  acquisitionInfo?: PlayerAcquisitionInfo;
  uniformNumber?: number;
  overseasTrainingReturnRound?: number;
  overseasTrainingLocation?: string;
  overseasTrainingPrevTier?: RosterTier;
  nationalTeamDuty?: NationalTeamDuty | null;
  // Deep franchise expansion (#1-#40)
  pitchRepertoire?: PitchRepertoire;
  battingProfile?: BattingProfile;
  hiddenTrait?: HiddenTrait;
  agent?: PlayerAgent;
  registrationDays?: number; // 누적 1군 등록일수 (145일 = 1시즌)
  overuse?: OveruseMetrics;
  acquiredRound?: number;
  acquiredSeason?: number;
  signedAsFaSeason?: number;
  faQualificationCount?: number;
  /** 가상·생성 선수의 영구 외형 프로필 (최초 등록 시 1회 생성, 고유 ID 기준 얼굴 유지) */
  portraitProfile?: PlayerAppearanceProfile;
  /** 사용 권한이 확보된 실존 KBO 선수 공식 프로필 이미지 URL (선택) */
  licensedPhotoUrl?: string;
  /** licensedPhotoUrl 이 에디터에서 사용자가 직접 올린 사진 (로스터 패치 사진보다 우선 표시) */
  editorPhoto?: true;
  /** 구단 합류 가상 외국인·아시아쿼터 구단 유니폼 프로필 배정 (url 빈 문자열 = 해당 구단 국적 사진 소진으로 사진 없음) */
  virtualTeamPortrait?: { teamId: TeamId; url: string };
  overseasInterest?: '없음' | '관심' | '적극희망';
  potentialTrend?: '급상승' | '안정' | '정체' | '하락';
  salaryNegotiationStatus?: '미협상' | '협상완료' | '조정신청' | '보류제외';
  demandedSalaryBillion?: number;
  isReserveListed?: boolean;
  /** 현 소속 구단 누적 등록 시즌 수 (7시즌 이상 프랜차이즈 예외 선수 자격 판정용) */
  clubTenureSeasons?: number;
  /** 육성선수 출신 유형 (고졸 육성선수 선발 제한 관리용) */
  developmentalOrigin?: '고졸' | '대졸' | '독립리그' | '방출선수';
  /** 프랜차이즈 스타 장기 연장계약 체결 여부 */
  franchiseLongTermSigned?: boolean;
  /** 은퇴 후 지도자/스카우트 재영입 완료 여부 */
  hiredPostRetirementRole?: CoachRole | '스카우트';
  /** 영구 불변 선수 고유 ID (동명이인 구분 · 해외/대학/KBO 전 생애주기 유지) */
  permanentId?: string;
  /** 출생연도 (동명이인 구분 및 MLB/KBO 연령 규정 검증용) */
  birthYear?: number;
  /** 국가대표 국제대회 참가·입상 누적 FA 보상일수 */
  nationalTeamBonusDays?: number;
  nationalTeamBonusLog?: {
    season: number;
    tournamentName: string;
    resultTitle: string;
    daysAwarded: number;
  }[];
  /** 신인 드래프트 1라운더 특별 스포트라이트 여부 */
  firstRoundSpotlight?: boolean;
  /** 통산 소속 구단 이력 (입단~현재 순서대로) */
  careerTeamHistory?: PlayerTeamHistoryEntry[];
  /** 실제 KBO 원클럽맨 여부 (해외 진출 후 원소속 복귀 포함, 타 KBO 구단 이적 이력 없음) */
  isOneClubMan?: boolean;
  /** 전년도 연봉 (억 원, 전년 대비 연봉 인상·삭감률 계산용) */
  previousAnnualSalary?: number;
  /** 역대 공식 KBO 수상 기록 (MVP · 신인왕 · 골든글러브 · 한국시리즈 MVP 등 영구 저장) */
  awardHonors?: PlayerAwardHonor[];
  /** 시즌 종료 후 정리(방출) 예정 지정 여부 */
  markedForOffseasonRelease?: boolean;
  /** 단장 지정 트레이드 불가(Untouchable) 여부 — 설정 시 트레이드 및 타 구단 AI 트레이드 제안에서 완전 제외 */
  userTradeBlocked?: boolean;
  /** 직전 시즌 개인 주요 수상 효과 (MVP / 신인왕 / 골든글러브) */
  lastSeasonAwards?: ('MVP' | '신인왕' | '골든글러브')[];
  /** KBO 올스타전 베스트12 선정 시즌 연도 목록 */
  allStarSelections?: number[];
  /** 당해 시즌 개막 기준 공식 신인왕 자격 판정 스냅샷 (매 시즌 개막·종료 후 자동 재계산) */
  rookieEligibility?: RookieEligibilitySnapshot;
  /** 최근 이적 시 등번호 중복 재배정 메모 */
  uniformChangeNote?: string;
  /** 시즌별 결정론적 커리어 흐름 (깜짝 활약 · 슬럼프 · 후반기 반등 · 평온) — 확정 후 저장 고정 */
  seasonArc?: PlayerSeasonArc;
  /** 유망주 성장 속도 · 베테랑 노쇠화 개인차 유형 */
  growthCurveProfile?: PlayerGrowthCurveProfile;
  /** 국내 젊은 선수의 1군 적응도 (0~100, 1군 출전이 쌓일수록 상승) */
  firstTeamAdaptation?: number;
  /** 연속 성장 정체 시즌 수 (2시즌 이상부터 잠재력 하락 가능) */
  stagnantSeasons?: number;
  /** 직전 시즌 전환 완료 시점 OVR (성장 정체 판정 기준) */
  growthBaselineOvr?: number;
  /** v18 재보정 DB 고유 원본 ID (중복 ID 방지 및 2024~2026 기록 연동) */
  v18SourceId?: string;
  /** 게임 내 가상 트레이드·FA·방출·웨이버 이력이 발생했는지 추적 (세이브 마이그레이션 시 가상 이적 보존용) */
  teamHistoryChangedInGame?: boolean;
  /** 2026시즌 종료 후 실제 방출(재계약 불가 · 미계약 자유계약 신분) 여부 */
  releasedAfter2026?: boolean;
  releaseDate?: string;
  releaseNote?: string;
  /** KBO 공식 홈페이지 선수 고유 ID (예: 류현준 '76715', 김도용 '52605') */
  kboOfficialId?: string;
  /** 2026 퓨처스리그 공식 확인 성적 (미확인 선수는 null 유지 · 임의 생성 금지) */
  verifiedFutures2026?: {
    season: number;
    kind: 'batting' | 'pitching' | string;
    team?: string;
    source?: string;
    scope?: string;
    values: Record<string, number>;
  } | null;
  /** 2027 KBO 공식 FA 승인 등급 (공시된 22명만 지정) */
  faApproved2027Grade?: 'A' | 'B' | 'C';
  /** v18 세부 게임 능력치 (타격/투구) */
  v18Ratings?: {
    overall: number;
    potential: number;
    batting: V18BattingRatings | null;
    pitching: V18PitchingRatings | null;
  };
  /** v18 평가 근거 · 신뢰도 · 잠재력 범위 · 2024~2026 실제 성적 */
  v18Evaluation?: V18EvaluationMeta;
  /** 적용 완료된 개별 능력치 재평가 ID (중복 적용 방지) */
  ratingAdjustmentIds?: string[];
  /** v19 통합 능력치 재평가 변경 전/후 비교 메타데이터 */
  rebalanceMeta?: {
    prevOvr: number;
    prevPot: number;
    newOvr: number;
    newPot: number;
    ovrDelta: number;
    potDelta: number;
    tier: string;
    reason: string;
  };
  /** KBO 연도별 공식 과거 시즌 성적 아카이브 (2006~2026 보존 · 2027 새 시즌 기록 0과 분리 보존) */
  historicalSeasons?: V18SeasonStatRecord[];
  /** 프랜차이즈 지수 (0~100) 캐시 및 5단계 보호 등급 */
  franchiseIndex?: number;
  protectionTier?: TradeProtectionTier;
  /** 외국인/아시아쿼터 KBO 적응 성향 및 교체/재계약 추적 */
  foreignAdaptationProfile?: '빠른적응' | '표준' | '기복' | '적응난항';
  foreignReplacementReviewFlagged?: boolean;
  foreignReSignStatus?: '미협상' | '재계약완료' | '해외복귀' | '결별';
  /** 보직 변경으로 인한 최근 불만 사유 메모 */
  roleChangeDissatisfactionNote?: string;
  /** OOTP 스타일 세부 능력치 시스템 (타격·투구·구종·수비·주루·성향·성장 이력 · 단일 진실 원천) */
  ootpRatings?: OotpPlayerRatings;
  /** 예상치 못한 스타 각성 / 일시적 상승세 상태 (기존 세이브 완전 호환 · 선택 필드) */
  unexpectedBreakout?: PlayerBreakoutState;
}

export type BreakoutArchetype =
  | '신인 돌풍'
  | '2군 발굴'
  | '백업 반란'
  | '하위라운드 기적'
  | '유망주 만개'
  | '베테랑 회춘';

export type BreakoutTrack = '임시상승세' | '장기각성';

export interface PlayerBreakoutState {
  track: BreakoutTrack;
  archetype: BreakoutArchetype;
  season: number;
  startedAtRound: number;
  startedDate: string;
  /** 점진 성장 단계 (장기각성 1..3 / 임시상승세 1..2 후 회귀 또는 전환) */
  stage: number;
  maxStages: number;
  /** 이번 각성의 누적 목표 상승분 및 현재까지 적용된 상승분 */
  targetOvrGain: number;
  targetPotGain: number;
  appliedOvrGain: number;
  appliedPotGain: number;
  lastStepRound: number;
  completed: boolean;
  /** 활약 연동 지표: 팬 인기도 보너스(0..22), 트레이드 가치 보너스(0..120), 연봉 요구액 가산비율(0..0.32), 언론 관심도(0..100) */
  popularityBonus: number;
  tradeValueBonus: number;
  salaryDemandBoostPct: number;
  mediaAttention: number;
  /** 성장 근거 요약 (나이·출전기회·실제성적·훈련·코칭) */
  summary: string;
  /** 통산 진성 장기각성 횟수 (반복 각성 원천 차단: 최대 1회) */
  lifetimeMajorBreakouts: number;
  /** 마지막 일시적 상승세 발생 시즌 (연속 시즌 반복 방지) */
  lastHotStreakSeason?: number;
}

export interface LeagueBreakoutSeasonTracker {
  season: number;
  lastEvaluatedRound: number;
  majorBreakoutsThisSeason: number;
  hotStreaksThisSeason: number;
  triggeredPlayerIds: string[];
}

export interface OotpRatingPair {
  /** 현재 능력치 (1~100) */
  cur: number;
  /** 잠재력 (1~100, pot >= cur) */
  pot: number;
}

export interface OotpBatterRatings {
  /** 인플레이 타구 안타 능력 (BABIP, 1~100) */
  babip: OotpRatingPair;
  /** 삼진 회피 능력 (1~100) */
  avoidK: OotpRatingPair;
  /** 갭 파워 — 2루타·3루타 장타 생산 (1~100) */
  gapPower: OotpRatingPair;
  /** 홈런 파워 (1~100) */
  hrPower: OotpRatingPair;
  /** 선구안 — 볼넷 유도 (1~100) */
  eye: OotpRatingPair;
  /** 좌완 투수 상대 능력 (1~100) */
  vsLHP: OotpRatingPair;
  /** 우완 투수 상대 능력 (1~100) */
  vsRHP: OotpRatingPair;
  /** 희생번트 (1~100) */
  sacBunt: number;
  /** 기습번트 (1~100) */
  buntForHit: number;
  /** 실측 지표 기반 vs 추정값 구분 */
  dataSource: 'verified' | 'estimated';
}

export interface OotpPitchItem {
  name: PitchTypeName;
  /** 구종 현재 완성도 (1~100) */
  cur: number;
  /** 구종 잠재력 (1~100) */
  pot: number;
  /** 구사율 (%) */
  usagePct: number;
  /** 확인된 실제 구종 vs 추정값 구분 */
  source: 'verified' | 'estimated';
  /** 육성으로 습득한 시즌 (실전 등판으로 완성도가 추가 성장하는 구종) */
  acquiredSeason?: number;
  /** 집중 훈련으로 얻은 구종별 강점 (선수 기본 능력치에 더해지는 값) */
  detail?: PitchDetailBonus;
  /** 실전 성장 계산에 이미 반영한 아웃카운트 */
  seenOuts?: number;
}

/** 구종별 집중 훈련 보정 (구위·제구·변화량 0~10, 구속 0~3km/h) */
export interface PitchDetailBonus {
  stuff?: number;
  control?: number;
  movement?: number;
  veloKmh?: number;
}

export type PitchDevFocus = '균형' | '구위' | '제구' | '변화량' | '구속';
export type PlayerDevKind = 'NEW_PITCH' | 'PITCH_POLISH' | 'POSITION' | 'ROLE';
export type PlayerDevOutcome = '대성공' | '성공' | '부분 성공' | '정체' | '실패' | '중단';
export type PlayerDevApprover = '단장' | 'AI구단';

/** 진행 중인 구종 개발·포지션 전향·보직 전향 (선수당 1건, 승인 후에만 생성) */
export interface PlayerDevProject {
  id: string;
  kind: PlayerDevKind;
  teamId: TeamId;
  season: number;
  startDate: string;
  approvedBy: PlayerDevApprover;
  pitchType?: PitchTypeName;
  pitchFocus?: PitchDevFocus;
  targetPosition?: Position;
  targetRole?: NonNullable<Player['pitchRole']>;
  fromLabel?: string;
  /** 시작 시점 값 (구종 완성도 · 포지션 숙련도 · 보직 적응도) */
  startValue: number;
  goalValue: number;
  /** 진행도 0~100 */
  progress: number;
  ticks: number;
  expectedTicks: number;
  suitability: number;
  successChance: number;
  speed: number;
  coachOpinion: string;
  /** 다음 훈련 주기에 진척이 멈춘 상태 */
  stalled?: boolean;
  stallCount: number;
  lastTickKey?: string;
}

/** 구종 개발·전향 이력 (영구 보존) */
export interface PlayerDevHistoryEntry {
  id: string;
  kind: PlayerDevKind | 'PITCH_REMOVE' | 'PRIMARY_CHANGE';
  season: number;
  startDate: string;
  endDate: string;
  teamId: TeamId;
  approvedBy: PlayerDevApprover;
  label: string;
  outcome: PlayerDevOutcome;
  detail: string;
}

/** 보직 전향 적응 상태 */
export interface PitcherRoleAdaptation {
  role: NonNullable<Player['pitchRole']>;
  /** 적응도 0~100 (100 미만이면 그만큼 구위·제구 소폭 감소) */
  value: number;
  /** 불펜에서 달라지는 구위 (개인차 -1.5 ~ +2) */
  bullpenStuffDelta: number;
  startedSeason: number;
  seenOuts?: number;
}

export interface OotpPitcherRatings {
  /** 구위 — 탈삼진 및 구종 위력 (1~100) */
  stuff: OotpRatingPair;
  /** 무브먼트 — 볼 끝 변화·장타/안타 억제 기반 (1~100) */
  movement: OotpRatingPair;
  /** 제구력 — 볼넷 억제 (1~100) */
  control: OotpRatingPair;
  /** 피홈런 억제 (1~100) */
  hrPrevent: OotpRatingPair;
  /** 피안타 억제 — 인플레이 타구 억제 (1~100) */
  hitPrevent: OotpRatingPair;
  /** 좌타자 상대 능력 (1~100) */
  vsLHB: OotpRatingPair;
  /** 우타자 상대 능력 (1~100) */
  vsRHB: OotpRatingPair;
  /** 투수 체력 (1~100) */
  stamina: number;
  /** 주자 견제 능력 (1~100) */
  holdRunner: number;
  /** 평균 구속 (km/h) */
  avgVelocityKmh: number;
  /** 최고 구속 (km/h) */
  maxVelocityKmh: number;
  /** 땅볼 유도율 (25~75%) */
  groundballRate: number;
  /** 구사 구종 목록 (구종별 현재/잠재/구사율/실측여부) */
  pitches: OotpPitchItem[];
  /** 구종 구성·체력·능력치 기반 선발 적합도 (0~100) */
  starterFit: number;
  /** 구종 구성·구위·능력치 기반 불펜 적합도 (0~100) */
  relieverFit: number;
  /** 실측 구종·구속 기반 vs 추정값 구분 */
  dataSource: 'verified' | 'estimated';
}

export interface OotpDefenseRatings {
  /** 내야 수비 범위 (1~100) */
  infieldRange: number;
  /** 내야 실책 방지 (1~100) */
  infieldError: number;
  /** 내야 송구 (1~100) */
  infieldArm: number;
  /** 병살 처리 능력 (1~100) */
  turnDP: number;
  /** 외야 수비 범위 (1~100) */
  outfieldRange: number;
  /** 외야 실책 방지 (1~100) */
  outfieldError: number;
  /** 외야 송구 (1~100) */
  outfieldArm: number;
  /** 포수 블로킹 (1~100) */
  catcherBlocking: number;
  /** 포수 프레이밍 (1~100) */
  catcherFraming: number;
  /** 포수 송구·도루 저지 (1~100) */
  catcherArm: number;
}

export interface OotpBaserunningRatings {
  /** 주력 (1~100) */
  speed: number;
  /** 도루 시도 성향 (1~100) */
  stealTendency: number;
  /** 도루 능력·성공률 (1~100) */
  stealAbility: number;
  /** 주루 판단력·추가 진루 (1~100) */
  baserunning: number;
}

export interface OotpPersonalityRatings {
  /** 프로의식 (1~100) */
  professionalism: number;
  /** 훈련 태도 (1~100) */
  workEthic: number;
  /** 충성심 (1~100) */
  loyalty: number;
  /** 금전 선호도 (1~100) */
  greed: number;
  /** 리더십 (1~100) */
  leadership: number;
  /** 적응력 (1~100) */
  adaptability: number;
  /** 내구성 (1~100) */
  durability: number;
}

export interface OotpGrowthHistoryEntry {
  season: number;
  date: string;
  age: number;
  prevOvr: number;
  newOvr: number;
  prevPot: number;
  newPot: number;
  changedFields: { label: string; prev: number; next: number; isPot?: boolean }[];
  reason: string;
}

export interface OotpPlayerRatings {
  version: number;
  batting: OotpBatterRatings | null;
  pitching: OotpPitcherRatings | null;
  defense: OotpDefenseRatings;
  baserunning: OotpBaserunningRatings;
  personality: OotpPersonalityRatings;
  growthHistory?: OotpGrowthHistoryEntry[];
  /** 사용자가 에디터에서 세부 능력치를 직접 수정한 경우 자동 재클램핑/오버라이드 방지 */
  userEdited?: boolean;
  /** 레거시 불펜 체력 상한 보정 1회 적용 완료 여부 (이후 체력 훈련/성장 보존) */
  bullpenStaminaCapApplied?: boolean;
  /** 실존 KBO 주력/수비 보정 1회 적용 완료 여부 (이후 노쇠화·성장 보존) */
  realToolOverridesApplied?: boolean;
  /** 최근 실제 기록과의 차이만큼 경기 계산에만 더하는 값 (engine/recordTune) */
  recordTune?: { hr: number; hit: number };
}

export type PlayerGrowthCurveProfile = '조기개화' | '표준' | '대기만성' | '철강왕';

export interface PlayerSeasonArc {
  season: number;
  kind: '깜짝활약' | '슬럼프' | '후반기반등' | '평온';
  /** 전반기(1~72G) 능력치 보정 (-2.6 ~ +2.8, 실제 능력치를 압도하지 않도록 제한) */
  firstHalfDelta: number;
  /** 후반기(73~144G) 능력치 보정 (-2.6 ~ +3.0) */
  secondHalfDelta: number;
}

export interface PlayerTeamHistoryEntry {
  teamLabel: string;
  teamId?: TeamId;
  /** 소속 리그 구분 (KBO · MLB · NPB · MiLB · 해외) */
  league?: 'KBO' | 'MLB' | 'NPB' | 'MiLB' | '해외';
  /** MLB 공식 구단 로고 매칭용 영문/한글 구단명 */
  mlbTeamName?: string;
  fromSeason: number;
  toSeason?: number;
  /** 공식 이적·입단 날짜 (YYYY-MM-DD) */
  transferDate?: string;
  /** 해당 구단 퇴단·이적·방출 날짜 (YYYY-MM-DD) */
  endDate?: string;
  /** 1군 데뷔 전에 트레이드로 떠난 구단 (영구결번 원클럽맨 심사에서 제외) */
  leftBeforeFirstTeamDebut?: boolean;
  /** 이동 유형 (입단 · 트레이드 · FA 이적 · 2차 드래프트 · 웨이버 클레임 · 자유계약 · 방출 등) */
  moveType?: string;
  note?: string;
}

export type GameDifficulty = '보통' | '어려움' | '극한' | '레전드';

export type PitchTypeName =
  | '포심'
  | '투심'
  | '커터'
  | '슬라이더'
  | '스위퍼'
  | '커브'
  | '체인지업'
  | '포크볼'
  | '스플리터'
  | '싱커'
  | '너클커브'
  | '서클체인지업'
  | '슬러브'
  | '너클볼';

export interface PitchGrade {
  name: PitchTypeName;
  grade: number; // 45..99
  usagePct: number; // %
}

/** 투구폼 (에디터에서 지정) */
export type PitchingArmSlot = '오버핸드' | '쓰리쿼터' | '사이드암' | '언더핸드';

export interface PitchRepertoire {
  throws: '우투' | '좌투' | '우언' | '우사' | '좌언' | '좌사';
  /** 사용자가 지정한 투구폼 (없으면 throws 표기만 사용) */
  armSlot?: PitchingArmSlot;
  avgVelocityKmh: number;
  maxVelocityKmh: number;
  command: number; // 제구력 45..99
  breakingSharpness: number; // 변화구 완성도 45..99
  stamina: number; // 구위 유지력 45..99
  pitches: PitchGrade[];
}

export interface BattingProfile {
  bats: '우타' | '좌타' | '양타';
  sprayTendency: '당겨치기' | '스프레이' | '밀어치기';
  pullPct: number;
  centerPct: number;
  oppoPct: number;
  vsLeftEdge: number; // -8..+8
  vsRightEdge: number; // -8..+8
  rispClutch: number; // 득점권 보정 -6..+10
  vsBreaking: number; // 변화구 대처 50..95
  /** KBO 트랙맨/스탯캐스트 타구 지표 */
  avgExitVelocityKmh?: number; // 평균 타구속도 (km/h, KBO 평균 ~141)
  maxExitVelocityKmh?: number; // 최고 타구속도 (km/h, ~165..184)
  launchAngleDeg?: number; // 평균 발사각 (도, 7..21)
  barrelPct?: number; // 배럴 타구 비율 (%, 2..19)
  hardHitPct?: number; // 강한 타구(153km/h+) 비율 (%, 24..56)
  sprintSpeedMs?: number; // 주력 스프린트 속도 (m/s, 7.4..9.3)
}

export type FranchiseStarTier = '레전드' | '핵심 프랜차이즈' | '준프랜차이즈' | '일반';

export interface FranchiseStarAssessment {
  playerId: string;
  playerName: string;
  teamId: TeamId;
  tier: FranchiseStarTier;
  /** 5단계 트레이드 보호 등급 (프랜차이즈 스타 · 구단 핵심 선수 · 핵심 유망주 · 일반 선수 · 전력 외 선수) */
  protectionTier?: TradeProtectionTier;
  /** 프랜차이즈 지수 95+ 절대 보호 여부 (자동 트레이드/AI 제안 영구 제외) */
  isHardTradeLocked?: boolean;
  score: number; // 0..100
  tenureSeasons: number;
  careerPoints: number;
  contributionPoints: number;
  popularityIndex: number; // 0..100
  annualMerchBillion: number;
  /** KBO 샐러리캡 프랜차이즈 예외 선수 지정 여부 (프랜차이즈 스타 지위와 별도 관리) */
  isSalaryCapException: boolean;
  summary: string;
}

export interface RetiredNumberReviewResult {
  playerId: string;
  playerName: string;
  teamId: TeamId;
  uniformNumber: number;
  careerWar?: number;
  tenureSeasons?: number;
  /** KBO 단일 구단 원클럽맨 여부 (MLB/해외 경력은 무관, KBO 타 구단 이적 이력 있으면 false) */
  isOneClubMan?: boolean;
  /** 선수가 KBO에서 소속된 구단 목록 */
  kboClubs?: TeamId[];
  totalScore: number; // 0..100
  careerScore: number;
  contributionScore: number;
  tenureScore: number;
  verdict: '만장일치 영구결번 추천' | '심사 통과' | '보류';
  eligible: boolean;
  reasons: string[];
}

export interface ClubLegendRecord {
  id: string;
  playerId: string;
  playerName: string;
  teamId: TeamId;
  position: Position;
  uniformNumber?: number;
  inductedSeason: number;
  tenureSeasons: number;
  franchiseTier: FranchiseStarTier;
  retiredNumberApproved: boolean;
  careerSummary: string;
  hiredAsStaffRole?: CoachRole | '스카우트';
  isHistoricalBaseline?: boolean;
}

export interface TradePlayerValuationBreakdown {
  playerId: string;
  playerName: string;
  teamId: TeamId;
  /** 순수 실력·나이·연봉 기반 시장 트레이드 지수 */
  skillMarketIndex: number;
  baseSkillScore: number;
  ageAdjustment: number;
  salaryAdjustment: number;
  contractTermAdjustment: number;
  injuryAdjustment: number;
  /** 소속 구단 프랜차이즈 상징성 평가 프리미엄 (원소속팀과 타 구단 평가 차이) */
  homeClubSymbolicPremium: number;
  /** 선수 트레이드 요청 시 소속 구단 매각 저항 완화 */
  tradeRequestRelief: number;
  /** 원소속 구단 기준 내부 평가 점수 */
  homeClubValue: number;
  /** 타 구단 기준 영입 평가 점수 */
  marketClubValue: number;
  franchiseTier: FranchiseStarTier;
  /** 트레이드 지수가 낮은 구체적 사유 목록 */
  lowValueReasons: string[];
}

export type HiddenTrait =
  | '큰경기강세'
  | '유리몸'
  | '철강왕'
  | '꾸준함'
  | '슬로우스타터'
  | '클러치히터'
  | '멘탈에이스'
  | '분위기메이커'
  | '좌투킬러'
  | '우투킬러';

export type AgentPersona =
  | '강경 협상가'
  | '장기보장 선호'
  | '우승지향 에이전트'
  | '시장가치 극대화'
  | '원클럽 충성형'
  | '해외진출 전문';

export interface PlayerAgent {
  name: string;
  agency: string;
  persona: AgentPersona;
  greedFactor: number; // 0.92..1.25
  prefersContender: boolean;
  prefersBigMarket: boolean;
  prefersPlayingTime: boolean;
  loyaltyScore: number; // 0..100
}

export interface OveruseMetrics {
  consecutiveStarts: number; // 포수·야수 연속 선발
  consecutivePitchDays: number; // 투수 연투 일수
  highPitchCountGames: number; // 선발 105구+ 등판 횟수
  recent7dPitches: number;
  riskLevel: '정상' | '주의' | '위험';
}

export interface GameWeather {
  condition: '맑음' | '흐림' | '강풍' | '안개' | '소나기' | '돔구장';
  tempC: number;
  windDir: '외야뒷바람' | '외야맞바람' | '횡풍' | '무풍';
  windKmh: number;
  hrMult: number;
  xbhMult: number;
  pitchControlDelta: number;
  summary: string;
}

export interface LeagueEnvironmentState {
  season: number;
  regime: '투고타저' | '균형' | '타고투저';
  ballCOR: number; // 공인구 반발계수 0.408..0.422
  runMultiplier: number; // 0.92..1.08
  hrMultiplier: number; // 0.86..1.16
  note: string;
}

export interface FacilityConditionState {
  stadium: number; // 0..100
  academy: number; // 0..100 (훈련장)
  medical: number; // 0..100 (의료시설)
  marketing: number; // 0..100
  lastMaintSeason: number;
}

export interface TeamLeadershipState {
  captainPlayerId: string | null;
  /** 공식 주장이 부상·군복무·국대차출·말소 등으로 이탈 시 자동 선임되는 임시 주장 */
  actingCaptainPlayerId?: string | null;
  actingCaptainReason?: string;
  veteranLeadership: number; // 40..100
  managerRelation: number; // 40..100
  rookieAdaptationBonus: number; // -2..+5
}

export type SpringCampFocusProgram =
  | '밸런스'
  | '투수구속·구위'
  | '타격장타·선구'
  | '수비·주루·기초체력'
  | '신인·유망주발굴';

export type SecondSpringCampLocation =
  | '일본 오키나와 실전캠프'
  | '일본 미야자키 구춘리그'
  | '대만 가오슝·타이난'
  | '국내 남부 자체 청백전';

export interface SpringCampMvpEntry {
  playerId: string;
  playerName: string;
  position: Position;
  ability: number;
  highlight: string;
}

export interface SpringCampPositionBattle {
  id: string;
  title: string;
  category: '선발' | '불펜' | '야수';
  leaderPlayerId: string;
  leaderName: string;
  candidates: {
    playerId: string;
    name: string;
    position: Position;
    ability: number;
    potential: number;
    age: number;
    campScore: number;
    note: string;
  }[];
  verdict: string;
}

export interface SpringCampEventLog {
  id: string;
  date: string;
  tone: 'positive' | 'warning' | 'info';
  playerId?: string;
  title: string;
  detail: string;
}

export interface SpringCampMatchBoxReport {
  inningScoresMy: number[];
  inningScoresOpp: number[];
  myHits: number;
  oppHits: number;
  myErrors: number;
  oppErrors: number;
  stadiumLabel: string;
  keyMoments: string[];
  pitchers: {
    playerId?: string;
    name: string;
    roleLabel: string;
    ip: string;
    h: number;
    r: number;
    er: number;
    bb: number;
    so: number;
    maxVeloKmh?: number;
    decision?: '승' | '패' | '홀드' | '세이브';
  }[];
  batters: {
    playerId?: string;
    name: string;
    position: string;
    ab: number;
    h: number;
    hr: number;
    rbi: number;
    bb: number;
    so: number;
    note?: string;
  }[];
  coachingNote: string;
}

export interface SpringCampPracticeMatch {
  id: string;
  matchNo: number;
  kind: '자체 청백전' | 'NPB 평가전' | 'KBO 연습경기';
  opponentLabel: string;
  opponentTeamId?: TeamId;
  myRuns: number;
  oppRuns: number;
  result: '승' | '패' | '무';
  date: string;
  pitcherLine: string;
  batterLine: string;
  note: string;
  report?: SpringCampMatchBoxReport;
}

export type StoveLeagueProgramId =
  | 'FINISH_CAMP'
  | 'DRIVELINE_LAB'
  | 'OVERSEAS_SCOUT_SHOWCASE'
  | 'VETERAN_REHAB_CENTER';

export interface StoveLeagueActionRecord {
  programId: StoveLeagueProgramId;
  title: string;
  executedDate: string;
  costBillion: number;
  summary: string;
  affectedPlayerIds: string[];
}

export interface StoveLeagueState {
  season: number;
  executedPrograms: StoveLeagueActionRecord[];
  maxProgramsPerSeason: number;
}

export interface ExhibitionGameRecord {
  id: string;
  gameNo: number;
  opponent: TeamId;
  isHome: boolean;
  myRuns: number;
  oppRuns: number;
  result: '승' | '패' | '무';
  standoutNote: string;
  date: string;
  starterName?: string;
  starterLine?: string;
  batterName?: string;
  batterLine?: string;
  mvpName?: string;
  report?: SpringCampMatchBoxReport;
}

export interface SpringCampState {
  season: number;
  location: '미국 애리조나' | '일본 오키나와' | '호주 멜버른' | '국내 제주·거제' | null;
  intensity: '고강도' | '균형' | '컨디션중심';
  focusProgram?: SpringCampFocusProgram;
  costBillion: number;
  invitedProspectIds: string[];
  campCompleted: boolean;
  exhibitionGames: ExhibitionGameRecord[];
  summaryNote?: string;
  pitcherMvp?: SpringCampMvpEntry | null;
  batterMvp?: SpringCampMvpEntry | null;
  positionBattles?: SpringCampPositionBattle[];
  campEvents?: SpringCampEventLog[];
  secondCampLocation?: SecondSpringCampLocation | null;
  secondCampCompleted?: boolean;
  secondCampCostBillion?: number;
  practiceMatches?: SpringCampPracticeMatch[];
  secondCampSummaryNote?: string;
}

export type OffseasonStep12 =
  | 'FINAL_SETTLEMENT'
  | 'OWNER_EVAL'
  | 'COACH_EVAL'
  | 'POWER_ANALYSIS'
  | 'RESERVE_AND_RELEASE'
  | 'FA_MARKET'
  | 'FOREIGN_ROSTER'
  | 'TRADE_MARKET'
  | 'SALARY_NEGOTIATION'
  | 'ROOKIE_DEVELOPMENT'
  | 'SPRING_CAMP'
  | 'OPENING_PREP';

export type OffseasonStep8 =
  | 'SETTLEMENT'
  | 'OWNER_EVAL'
  | 'COACH_STAFF'
  | 'ROSTER_CLEANUP'
  | 'PLAYER_CONTRACTS'
  | 'ROSTER_UPGRADE'
  | 'OPENING_PREP'
  | 'NEXT_SEASON_START';

export interface SalaryCapContributor {
  playerId: string;
  playerName: string;
  position: Position;
  years: number;
  rawAnnualBillion: number;
  signingBonusBillion: number;
  optionPaidBillion: number;
  baseCountedBillion: number;
  countedBillion: number;
  isException: boolean;
  clubTenureSeasons: number;
  formulaLabel: string;
}

export interface SalaryCapSummary {
  season: number;
  capBillion: number;
  capManwon: number;
  floorEnabled: boolean;
  /** 신생 구단 창단 초기 하한액 면제 마지막 시즌 (면제 중일 때만) */
  floorExemptUntilSeason?: number;
  floorBillion: number | null;
  floorManwon: number | null;
  grossTop40PayrollBillion: number;
  teamTop40PayrollBillion: number;
  franchiseExceptionPlayerId: string | null;
  franchiseExceptionPlayerName: string | null;
  franchiseExceptionSavedBillion: number;
  overCapBillion: number;
  currentStreak: number;
  exceedCount: number; // projected consecutive exceed count if season ended now
  luxuryTaxRatePct: number; // 0 | 30 | 50 | 100
  luxuryTaxBillion: number;
  draftPenaltyWarning: boolean;
  pendingDraftPenaltyForSeason: number | null;
  underFloorBillion: number;
  underFloorCurrentStreak: number;
  underFloorProjectedStreak: number;
  floorPenaltyRatePct: number; // 0 | 30 | 50 | 100
  floorPenaltyBillion: number;
  totalProjectedPenaltyBillion: number;
  topContributors: SalaryCapContributor[];
}

export interface ClubSalaryCapSeasonRecord {
  season: number;
  teamId: TeamId;
  capBillion: number;
  capManwon: number;
  floorBillion: number | null;
  floorManwon: number | null;
  grossTop40PayrollBillion: number;
  top40PayrollBillion: number;
  franchiseExceptionPlayerId: string | null;
  franchiseExceptionPlayerName: string | null;
  franchiseExceptionSavedBillion: number;
  overCapBillion: number;
  exceedStreakAfter: number;
  luxuryTaxRatePct: number;
  luxuryTaxBillion: number;
  draftPenaltyTriggered: boolean;
  draftPenaltyTargetSeason: number | null;
  draftPenaltyApplied: boolean;
  underFloorBillion: number;
  underFloorStreakAfter: number;
  floorPenaltyRatePct: number;
  floorPenaltyBillion: number;
  totalPenaltyBillion: number;
  deductedFromCash: boolean;
  settledAtDate: string;
}

export interface CompetitiveBalanceClubState {
  teamId: TeamId;
  exceedStreak: number;
  underFloorStreak: number;
  exceptionPlayerId: string | null;
  exceptionSeason: number;
  /** 최초 자동 지정(7시즌 이상 최고 산정 보수 선수) 완료 여부 */
  exceptionAutoInitialized?: boolean;
  /** 사용자가 명시적으로 예외 선수를 해제한 시즌 (해당 시즌 자동 재지정 방지) */
  exceptionManuallyClearedSeason?: number | null;
  pendingDraftPenaltyForSeason: number | null;
  appliedDraftPenaltySeasons: number[];
  totalTaxPaidBillion: number;
  totalFloorPenaltyPaidBillion: number;
}

export interface CompetitiveBalanceState {
  schemaVersion: number;
  clubs: Record<TeamId, CompetitiveBalanceClubState>;
  settledSeasons: number[];
  seasonHistory: ClubSalaryCapSeasonRecord[];
}

export interface FaProtectionPending {
  signedPlayerId: string;
  signedPlayerName: string;
  fromTeamId: TeamId;
  faGrade: 'A' | 'B';
  protectionLimit: 20 | 25;
  protectedIds: string[];
  cashCompBillion: number;
  previousAnnualSalaryBillion?: number;
  cashOnlyBillion?: number;
  contractApprovedDate?: string;
  submissionDeadlineDate?: string;
}

export interface FaCompensationPickPending {
  id: string;
  signedPlayerId: string;
  signedPlayerName: string;
  acquiringTeamId: TeamId;
  fromTeamId: TeamId;
  faGrade: 'A' | 'B';
  protectionLimit: 20 | 25;
  protectedIds: string[];
  unprotectedCandidateIds: string[];
  autoExemptCount: number;
  previousAnnualSalaryBillion: number;
  cashWithPlayerBillion: number;
  cashOnlyBillion: number;
  contractApprovedDate: string;
  rosterSubmittedDate: string;
  pickDeadlineDate: string;
}

export interface StaffPoachingOffer {
  id: string;
  date: string;
  staffType: '코치' | '스카우트' | '전력분석관';
  staffId?: string;
  staffName: string;
  currentRole: string;
  poachingTeamId: TeamId;
  offeredPosition: string;
  retainCostBillion: number;
  resolved?: boolean;
  outcome?: string;
}

export type GmOwnerPersonality = '우승 지향' | '재정 중시' | '육성 지향' | '균형형';

export interface GmJobOffer {
  id: string;
  teamId: TeamId;
  contractYears: number;
  budgetBillion: number;
  targetRankLabel: string;
  pitchMessage: string;
  ownerPersonality?: GmOwnerPersonality;
  currentPowerOvr?: number;
  prevSeasonRank?: number;
  offerReason?: '경질후제안' | '무직제안' | '타구단스카우트';
}

export interface GmCareerStintRecord {
  teamId: TeamId;
  teamName: string;
  startSeason: number;
  endSeason?: number;
  seasons: number;
  wins: number;
  losses: number;
  draws: number;
  postseasonAppearances: number;
  championships: number;
  finalStatus: '재임중' | '계약만료' | '이직' | '경질';
}

/** 시즌 결산 보고서: 선수 한 명의 요약 (시즌 종료 시점 기록 보존) */
export interface SeasonReportPlayer {
  playerId: string;
  name: string;
  position: string;
  age: number;
  uniformNumber?: number;
  war: number;
  /** [이름, 값] 형태의 시즌 기록 */
  stats: [string, string][];
}

export interface SeasonReportAcquisition {
  category: LeagueAcquisitionCategory;
  playerId?: string;
  playerName: string;
  fromLabel: string;
  contractLabel: string;
  statLine: string;
  war: number | null;
  grade: 'S' | 'A' | 'B' | 'C' | 'D' | '보류';
  comment: string;
}

/**
 * 시즌 결산 보고서 (연간 매거진 · 표시 전용 보존 기록)
 * 시즌이 넘어가면 경기 기록이 정리되므로, 넘어가기 직전의 실제 결과를 요약해 남깁니다.
 */
export interface SeasonReportArchive {
  version: 1;
  season: number;
  teamId: TeamId;
  result: 'CHAMPION' | 'RUNNER_UP' | 'POSTSEASON' | 'MIDDLE' | 'LOWER';
  teamCount: number;
  regular: ArchivedTeamSeasonRow;
  /** 전년도 성적 (기록이 없으면 null) */
  previous: ArchivedTeamSeasonRow | null;
  home: { wins: number; losses: number; draws: number };
  away: { wins: number; losses: number; draws: number };
  longestWinStreak: number;
  longestLoseStreak: number;
  months: { month: number; wins: number; losses: number; draws: number; runsScored: number; runsAllowed: number }[];
  /** 순위 변화: 우리 구단 경기 수 기준 */
  rankTrend: { games: number; date: string; rank: number; margin: number }[];
  postseason: {
    championTeamId: TeamId | null;
    ksMvpName: string | null;
    series: { round: PostseasonRound; opponent: TeamId; wins: number; losses: number; won: boolean }[];
  };
  strength: { starter: number; bullpen: number; lineup: number; bench: number };
  previousStrength: { starter: number; bullpen: number; lineup: number; bench: number } | null;
  mvp: SeasonReportPlayer | null;
  bestPitcher: SeasonReportPlayer | null;
  bestBatter: SeasonReportPlayer | null;
  bestRookie: SeasonReportPlayer | null;
  acquisitions: SeasonReportAcquisition[];
  finance: {
    revenue: number;
    expense: number;
    ticket: number;
    income: [string, number][];
    spending: [string, number][];
    attendance: number;
    homeGames: number;
    sellouts: number;
    previousRevenue: number | null;
    previousExpense: number | null;
  };
  records: { title: string; detail: string }[];
  highlights: { date: string; title: string; detail: string }[];
  manager: { name: string; score: number; grade: 'S' | 'A' | 'B' | 'C' | 'D'; points: string[] };
  gm: {
    score: number;
    grade: 'S' | 'A' | 'B' | 'C' | 'F';
    axes: [string, number, number][];
    highlights: string[];
    concerns: string[];
  };
}

export interface GmSeasonArchiveEntry {
  season: number;
  teamId: TeamId;
  rank: number;
  wins: number;
  losses: number;
  draws: number;
  ownerGrade: 'S' | 'A' | 'B' | 'C' | 'F';
  totalScore: number;
  acquisitionScore: number;
  verdict: string;
  champion: boolean;
}

export interface GmPendingContractOffer {
  id: string;
  season: number;
  teamId: TeamId;
  offerType: '연장' | '재계약';
  contractYears: number;
  budgetBillion: number;
  targetRankLabel: string;
  message: string;
  responded?: boolean;
}

export interface GmCareerProfile {
  contractYears: number; // 2~5년
  contractStartSeason: number;
  contractEndSeason: number;
  yearsInCurrentClub: number;
  totalSeasonsManaged: number;
  careerWins: number;
  careerLosses: number;
  careerDraws: number;
  postseasonAppearances: number;
  championships: number;
  reputation: number; // 0..100
  mediaEvaluation: number; // 0..100
  employmentStatus: '재임중' | '무직';
  unemployedSinceSeason?: number;
  hallOfFameInducted?: boolean;
  hallOfFameSeason?: number;
  hallOfFameScore?: number;
  hallOfFameTitle?: string;
  stints: GmCareerStintRecord[];
  seasonArchive: GmSeasonArchiveEntry[];
  pendingExtensionOffer?: GmPendingContractOffer | null;
  interviewCount?: number;
}

export type MediaInterviewTriggerType =
  | 'INAUGURATION'
  | 'BIG_FA_SIGNING'
  | 'BLOCKBUSTER_TRADE'
  | 'MANAGER_CHANGE'
  | 'KEY_PLAYER_INJURY'
  | 'WIN_STREAK'
  | 'LOSE_STREAK'
  | 'FOREIGN_REPLACEMENT'
  | 'ROOKIE_DRAFT'
  | 'POSTSEASON_RESULT'
  | 'CHAMPIONSHIP_TITLE'
  | 'GOAL_MISSED'
  | 'GM_TRANSFER_OR_FIRED';

export type MediaInterviewTone =
  | '자신감'
  | '신중함'
  | '책임 인정'
  | '선수단 보호'
  | '원론적 답변';

export interface MediaInterviewChoice {
  id: string;
  tone: MediaInterviewTone;
  text: string;
  fanDelta: number;
  ownerTrustDelta: number;
  moraleDelta: number;
  mediaDelta: number;
  reputationDelta: number;
  pressReactionHeadline: string;
  pressReactionBody: string;
}

export interface MediaInterviewEvent {
  id: string;
  templateId: string;
  triggerType: MediaInterviewTriggerType;
  triggerLabel: string;
  importance: 'major' | 'minor';
  season: number;
  date: string;
  reporterOutlet: string;
  reporterName: string;
  question: string;
  contextSummary: string;
  choices: MediaInterviewChoice[];
  answeredChoiceId?: string;
  answeredTone?: MediaInterviewTone;
  skipped?: boolean;
  resolvedDate?: string;
  impactSummary?: string;
}

export interface RetirementCeremonyRecord {
  id: string;
  season: number;
  playerId: string;
  playerName: string;
  teamId: TeamId;
  position: Position;
  uniformNumber?: number;
  age: number;
  careerSummary: string;
  ceremonyHeadline: string;
  numberRetired: boolean;
  acknowledged?: boolean;
}

export interface OverseasReturnCandidate {
  id: string;
  permanentId?: string;
  playerName: string;
  /** KBO 포스팅·임의탈퇴 진출자는 원소속 구단 ID, 해외 FA 진출자는 이전 소속 구단 참고용(자유 복귀), 고교 졸업 후 해외 직행 선수는 null */
  originalKboTeamId: TeamId | null;
  returnPath?: '포스팅·임의탈퇴복귀' | '해외FA자유복귀' | '해외직행(원소속없음)';
  role: PlayerRole;
  position: Position;
  age: number;
  ability: number;
  potential: number;
  overseasClub: string;
  overseasSummary: string;
  demandedYears: number;
  demandedTotalBillion: number;
  signed?: boolean;
  signedTeamId?: TeamId;
  signedSeason?: number;
  signedDate?: string;
  signedTotalBillion?: number;
  signedYears?: number;
}

export interface IncomingTradeOffer {
  id: string;
  fromTeamId: TeamId;
  createdDate: string;
  expiresRound: number;
  /** 상대 구단이 우리 팀에 제시하는 선수 ID 목록 */
  offerPlayerIds: string[];
  /** 상대 구단이 우리 팀에 요구하는 선수 ID 목록 */
  requestPlayerIds: string[];
  /** 상대 구단이 추가로 제시하는 현금(억 원) */
  offerCashBillion: number;
  /** 상대 구단이 함께 제안하는 신인 지명권 라운드 */
  offerDraftPickRound?: 1 | 2 | 3 | null;
  reason: string;
  aiStance: '우승도전' | '리빌딩' | '균형운영';
  status: '대기' | '수락' | '거절' | '만료';
}

export interface UlsanWhalesPlayer {
  id: string;
  name: string;
  age: number;
  birthYear?: number;
  birthDate?: string | null;
  role: PlayerRole;
  position: Position;
  pitchRole?: Player['pitchRole'];
  ability: number;
  potential: number;
  isForeign: boolean;
  nationality: string;
  previousClub: string;
  /** 국내 선수 중 KBO 신인 드래프트 참가 이력 여부 (false면 KBO 신인 드래프트를 거쳐야 이적 가능) */
  hasKboDraftHistory: boolean;
  /** 해외 진출 후 KBO 미입단 자율 선발 선수 여부 */
  isOverseasUnentered?: boolean;
  /** 국내 선수 연봉(억 원, 최저 0.30억 = 3,000만 원) */
  salaryKrwBillion: number;
  /** 외국인 선수 연봉·계약금·옵션·이적료 포함 총액(USD, 최대 $100,000) */
  totalCapUsd?: number;
  uniformNumber: number;
  /** 실제 투타 표기 (예: 우투우타 · 우사좌타 · 우언우타) */
  handedness?: string;
  heightCm?: number;
  weightKg?: number;
  scoutingNote: string;
  futuresStats?: FuturesPlayerStats;
  /** KBO 방출 후 합류한 선수의 원본 선수 ID (재영입 시 통산 기록 복원용) */
  sourcePlayerId?: string;
  /** 이적 완료 시 대상 구단 */
  transferredToTeamId?: TeamId;
  transferredSeason?: number;
  transferredDate?: string;
}

export interface UlsanWhalesTransferRecord {
  id: string;
  season: number;
  date: string;
  playerId: string;
  playerName: string;
  position: Position;
  isForeign: boolean;
  toTeamId: TeamId;
  transferFeeBillion: number;
  method: '시즌이적' | '신인드래프트';
}

/** 울산 웨일즈 시즌별 성적 요약 */
export interface UlsanWhalesSeasonSummary {
  season: number;
  wins: number;
  losses: number;
  draws: number;
  /** 남부리그 순위 */
  divisionRank: number;
  avgLeader?: string;
  hrLeader?: string;
  eraLeader?: string;
  transfersToKbo: number;
}

/** 울산 웨일즈 새 시즌 명단 변동 */
export interface UlsanWhalesRosterMoves {
  season: number;
  joined: { name: string; position: Position; reason: string }[];
  left: { name: string; position: Position; reason: string }[];
}

export interface UlsanWhalesState {
  /** 지난 시즌 성적 (최신순) */
  seasonHistory?: UlsanWhalesSeasonSummary[];
  /** 가장 최근 시즌 전환 때의 합류·이탈 명단 */
  rosterMoves?: UlsanWhalesRosterMoves;
  /** 현실 선수단 데이터 반영 개정 번호 (없으면 개정 전 세이브) */
  realRosterRevision?: number;
  /** 실제 성적 기반 능력치 반영 개정 번호 (없으면 반영 전 세이브) */
  ratingRevision?: number;
  managerName: string;
  coachesSummary: string;
  roster: UlsanWhalesPlayer[];
  seasonTransfersUsed: number; // max 5 per season
  maxTransfersPerSeason: number; // 5
  maxForeignPlayers: number; // 6
  foreignCapUsd: number; // 100000
  domesticMinSalaryBillion: number; // 0.3 (3,000만 원)
  transferHistory: UlsanWhalesTransferRecord[];
}

export type BattingOrderTier = '테이블 세터' | '클린업 트리오' | '하위 타선';

export interface OptimizedLineupSlot {
  order: number; // 1..9
  tierLabel?: BattingOrderTier;
  roleTitle: string; // e.g. '출루·기동형 리드오프'
  keyFactors: string; // e.g. '출루율, 선구안, 주력, 주루'
  playerId: string;
  playerName: string;
  naturalPosition: Position;
  assignedPosition: Position;
  bats?: '좌타' | '우타' | '양타';
  ability: number;
  form: number;
  slotScore: number; // 0..100 타순 적합도
  reason: string;
}

export interface LineupOptimizationResult {
  teamId: TeamId;
  slots: OptimizedLineupSlot[];
  lineupOrder: string[];
  lineupPositions: Record<string, Position>;
  tacticalStyle?: string;
  opponentStarterLabel?: string;
  lineupProductionScore?: number; // 0..100 전체 타선 예상 득점 생산력
  summary: string;
}

export interface NationalTeamDuty {
  tournamentName: string;
  startRound: number;
  endRound: number;
  returnDate: string;
}

/** 우리 구단 선발 라인업 체력 안배 방침 */
export type LineupRestPolicy = '주전 우선' | '균형' | '휴식 우선';

export interface DevelopmentalCandidate {
  id: string;
  name: string;
  role: PlayerRole;
  position: Position;
  age: number;
  ability: number;
  potential: number;
  originNote: string;
  signingCostBillion: number;
  coachNote: string;
  season: number;
  signed?: boolean;
  /** 능력치 분포 조정 적용 여부 (2 = 미지명 선수 수준으로 하향) */
  ratingRevision?: number;
}

export type CoachRole =
  | '감독'
  | '수석코치'
  | '투수코치'
  | '타격코치'
  | '배터리코치'
  | '수비코치'
  | 'QC코치'
  | '3루코치'
  | '주루코치'
  | '트레이닝코치';

export type CoachTacticalStyle =
  | '빅볼·공격야구'
  | '스몰볼·기동력'
  | '투수전·불펜운용'
  | '육성·데이터'
  | '밸런스';

export type CoachDevSpecialty =
  | '구속·구위'
  | '제구·변화구'
  | '장타·배럴'
  | '컨택·선구안'
  | '수비·주루'
  | '배터리·프레이밍'
  | '팀케미·관리';

export interface CoachSubRatings {
  // 감독
  tactics?: number; // 경기 전술
  lineupMgmt?: number; // 라인업·선수 활용
  pitchingChange?: number; // 투수 교체·불펜 운용
  leadership?: number; // 경기 운영·리더십 (수석코치 공용)
  // 수석코치 (리더십·선수 관리·전술 이해도 3종)
  playerManagement?: number; // 선수 관리
  tacticalUnderstanding?: number; // 전술 이해도
  // 투수코치
  stuffCoaching?: number; // 구위 지도
  controlCoaching?: number; // 제구·구종 지도
  development?: number; // 투수 성장 지도
  conditionMgmt?: number; // 컨디션·피로 관리
  // 타격코치
  contactCoaching?: number; // 컨택 지도
  powerCoaching?: number; // 장타 지도
  eyeCoaching?: number; // 선구안 지도
  slumpCare?: number; // 타자 성장·슬럼프 관리
  // 배터리코치
  framing?: number; // 프레이밍·볼배합
  pitchCalling?: number; // 투수 리드·경기운영
  catcherDefense?: number; // 도루저지·블로킹
  chemistry?: number; // 투포수 호흡
  // 수비코치
  infieldDefense?: number; // 내야 수비
  outfieldDefense?: number; // 외야 수비
  errorReduction?: number; // 실책 억제
  baseRunning?: number; // 주루·중계 플레이
  // QC코치
  dataAnalysis?: number; // 데이터 분석
  opponentScouting?: number; // 상대 전력 분석
  gamePrep?: number; // 경기 준비·게임 플랜
  feedbackCoaching?: number; // 선수 피드백
  // 3루코치
  sendJudgment?: number; // 홈 쇄도 판단
  advanceRunning?: number; // 추가 진루 유도
  situationAwareness?: number; // 상황 판단
  signExecution?: number; // 작전·사인 전달
  // 주루코치
  stealCoaching?: number; // 도루 지도
  startRead?: number; // 투수 동작·스타트 파악
  leadCoaching?: number; // 리드·귀루 지도
  runningTechnique?: number; // 베이스 러닝 기술
  // 트레이닝코치
  injuryPrevention?: number; // 부상 예방
  strengthTraining?: number; // 체력·근력 강화
  fatigueRecovery?: number; // 피로 회복
  rehabMgmt?: number; // 재활 관리
}

export interface Coach {
  id: string;
  teamId: TeamId | 'FA';
  role: CoachRole;
  name: string;
  ability: number;
  contractYears: number;
  annualSalaryBillion: number;
  signingBonusBillion: number;
  totalBillion: number;
  confirmed: boolean;
  isIncumbent?: boolean;
  isVirtual?: boolean;
  nationality?: string; // '한국' | '일본' | '미국' | '도미니카' | '쿠바'
  careerNote?: string;
  roleSummary?: string;
  tacticalStyle?: CoachTacticalStyle;
  devSpecialty?: CoachDevSpecialty;
  tacticalRating?: number; // 65..95
  developmentRating?: number; // 65..95
  subRatings?: CoachSubRatings;
  /** 시즌 중 감독 경질 시 기존 코치가 맡는 감독대행 여부 */
  isActingManager?: boolean;
  /** 은퇴 선수 출신 코치인 경우 원 선수 영구 ID */
  formerPlayerPermanentId?: string;
  /** 코치 연수 수료 출처 메모 */
  coachTrainingOrigin?: string;
  /** 원본 시드 지도자명 (에디터·로스터 패치 이름 변경 시 FA 풀 중복 재생성 방지용) */
  originalSeedName?: string;
}

export interface BoxscoreBatterLine {
  playerId: string;
  name: string;
  position: string;
  /** 타순 (1~9번) */
  battingOrder?: number;
  /** 경기 중 교체 출전(대타·대주자·대수비·부상교체) 여부 */
  isSubstitute?: boolean;
  /** 교체 투입 역할 */
  subRole?: '대타' | '대주자' | '대수비' | '부상교체';
  /** 교체 투입 이닝 */
  enteredInning?: number;
  /** 교체 대상 원선수 ID / 이름 */
  replacedPlayerId?: string;
  replacedPlayerName?: string;
  PA: number;
  AB: number;
  H: number;
  B2: number;
  B3: number;
  HR: number;
  BB: number;
  HBP: number;
  SF: number;
  SO: number;
  R: number;
  RBI: number;
  SB: number;
  TB: number;
}

export interface BoxscorePitcherLine {
  playerId: string;
  name: string;
  GS: number;
  outs: number;
  W: number;
  L: number;
  HLD: number;
  SV: number;
  H: number;
  BB: number;
  SO: number;
  ER: number;
  R: number;
  HR: number;
  PC: number;
  BS?: number;
  QS?: number;
  QSP?: number;
  CG?: number;
  SHO?: number;
  NH?: number;
  PG?: number;
  pitchRoleUsed?: string;
  starterUsageType?: '정규선발' | '대체선발' | '임시선발' | '오프너';
}

export interface KeyPerformer {
  playerName: string;
  teamId: TeamId;
  role: '타자' | '투수';
  summary: string;
}

export interface GameRecord {
  id: string;
  round: number; // 1..144 for regular season, 1001+ for postseason
  date: string;
  awayTeam: TeamId;
  homeTeam: TeamId;
  /** 경기 개최 구장 고유 ID (신구장 개장·임시구장 반영) */
  stadiumId?: string;
  /** 경기 개최 구장명 */
  stadiumName?: string;
  awayRuns: number;
  homeRuns: number;
  awayHits: number | null;
  homeHits: number | null;
  awayErrors: number | null;
  homeErrors: number | null;
  innings: {
    away: number[];
    home: (number | null)[];
  } | null;
  winner: TeamId | '무승부';
  loser: TeamId | '무승부';
  isDraw: boolean;
  isPostseason: boolean;
  postseasonRound?: PostseasonRound;
  source: string;
  isSynthetic: boolean;
  verified?: boolean;
  validationNote?: string;
  keyPerformers: KeyPerformer[];
  extraInnings?: number;
  /** 강우 등 기상 악화로 인한 콜드게임 여부 (정규시즌 5~8회 정식경기 성립 후 종료) */
  isCalledGame?: boolean;
  /** 콜드게임 종료 이닝 (5..8) */
  calledGameInning?: number;
  /** 콜드게임 사유 (예: '강우콜드') */
  calledGameReason?: string;
  isRainoutRescheduled?: boolean;
  isDoubleheader?: boolean;
  doubleheaderGameNo?: 1 | 2;
  substitutionNotes?: string[];
  isRivalryGame?: boolean;
  rivalryName?: string;
  rivalryIntensity?: number;
  rivalryEffectNote?: string;
  weather?: GameWeather;
  /** 경기 관중 수 (홈·원정·포스트시즌 전 경기 집계) */
  attendance?: number;
  /** 만원 관중(매진) 여부 */
  isSellout?: boolean;
  boxscore: {
    awayBatters: BoxscoreBatterLine[];
    homeBatters: BoxscoreBatterLine[];
    awayPitchers: BoxscorePitcherLine[];
    homePitchers: BoxscorePitcherLine[];
  } | null;
}

export type RivalryTier = '경쟁' | '격돌' | '숙적';

export interface RivalryRecord {
  id: string;
  teamA: TeamId;
  teamB: TeamId;
  name: string;
  subtitle: string;
  intensity: number; // 45..100
  isDynamic?: boolean;
  /** 사용자 단장이 중점 숙적 라이벌로 지정한 경우 */
  userFocused?: boolean;
  seasonWinsA: number;
  seasonWinsB: number;
  seasonDraws: number;
  allTimeWinsA: number;
  allTimeWinsB: number;
  allTimeDraws: number;
  lastMeetingDate?: string;
  lastMeetingNote?: string;
}

export interface ScheduledSeries {
  seriesIndex: number; // 1..48+
  startRound: number;
  endRound: number;
  dates: string[];
  matchups: { away: TeamId; home: TeamId }[]; // 5 matchups per series
  completedRounds: number; // 0..dates.length
  hasMondayRestBefore?: boolean;
  isAllStarBreakBefore?: boolean;
  isChildrenDaySeries?: boolean;
  isMakeupWindow?: boolean;
  travelDistanceKm?: number;
  rainoutCount?: number;
  doubleheaderNote?: string;
  doubleheaderMatchupKeys?: string[];
  scheduleSource?: 'OFFICIAL' | 'PROJECTED';
  postponedDates?: string[];
}

export interface StandingsRow {
  rank: number;
  isTied: boolean;
  teamId: TeamId;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  pct: number;
  gb: number;
  streak: string;
  runsScored: number;
  runsAllowed: number;
  runDiff: number;
}

export interface GrowthLog {
  id: string;
  date: string;
  round: number;
  teamId: TeamId;
  playerId: string;
  playerName: string;
  age: number;
  sampleText: string;
  prevAbility: number;
  form: number;
  delta: number;
  nextAbility: number;
  reason: string;
  trainingFocus?: TrainingFocus;
  coachContribution?: number;
  facilityContribution?: number;
  playingTimeNote?: string;
}

export interface InjuryLog {
  id: string;
  date: string;
  round: number;
  teamId: TeamId;
  playerId: string;
  playerName: string;
  severity: InjurySeverity;
  days: number;
  description: string;
}

export interface TransactionLog {
  id: string;
  date: string;
  type: '계약' | '트레이드' | '드래프트' | '엔트리' | '포스팅' | '재정' | '육성' | '면담';
  teamId: TeamId;
  summary: string;
  detail?: string;
}

export interface UnpaidObligationItem {
  id: string;
  label: string;
  currency: 'KRW' | 'USD';
  amount: number; // 억 KRW or USD
  paidAmount: number;
}

export interface SponsorContract {
  id: string;
  name: string;
  industry: string;
  tier: '프리미엄' | '메이저' | '스탠다드';
  brandCode: string;
  brandColor: string;
  brandAccent: string;
  signingBonusBillion: number;
  perSeriesBonusBillion: number;
  winBonusBillion: number;
  attendanceBonusBillion: number; // 홈 관중 75% 초과 시 시리즈 보너스
  merchBoostPct: number;
  contractYears: number;
  yearsRemaining?: number;
  status?: '계약중' | '만료';
  negotiationFocus?: '균형' | '계약금' | '승리보너스' | '관중보너스';
  description: string;
  signedDate?: string;
}

export interface ClubInvestments {
  stadiumLevel: number; // 1..5
  marketingLevel: number; // 1..5
  academyLevel: number; // 1..5
  medicalLevel: number; // 1..5
}

export type ClubFinancialHealthGrade = '풍부' | '안정' | '주의' | '긴축';

export interface ClubFinancialSnapshot {
  teamId: TeamId;
  cashBalanceBillion: number;
  ownerBudgetCapBillion: number;
  seasonRevenueBillion: number;
  seasonExpenseBillion: number;
  seasonNetBillion: number;
  ticketRevenueBillion: number;
  uniformRevenueBillion: number;
  sponsorRevenueBillion: number;
  payrollExpenseBillion: number;
  operatingExpenseBillion: number;
  lastUpdatedSeason: number;
}

export interface SeriesFinancialSummary {
  ticketBillion: number;
  uniformBillion: number;
  merchCogsBillion?: number;
  sponsorBillion: number;
  attendanceBonusBillion?: number;
  operatingCostBillion?: number;
  travelCostBillion?: number;
  payrollCostBillion?: number;
  incentiveCostBillion?: number;
  totalBillion: number;
  netBillion?: number;
  totalSpectators: number;
  homeSpectators?: number;
  awaySpectators?: number;
  isAwaySeries?: boolean;
  selloutCount?: number;
  uniformUnitsSold: number;
  rivalryName?: string;
  rivalryAttendanceBoostPct?: number;
  rivalryMerchBoostPct?: number;
}

export type TicketPricePolicy = '저가' | '표준' | '프리미엄';

export interface DeadMoneyEntry {
  id: string;
  playerId: string;
  playerName: string;
  teamId: TeamId;
  releasedDate: string;
  releasedSeason: number;
  /** 데드머니 첫 정산 시즌 (롤오버 전 오프시즌 방출 시 차기 시즌 = releasedSeason + 1) */
  firstChargeSeason?: number;
  currency: 'KRW' | 'USD';
  annualObligationBillion: number;
  remainingSeasons: number;
  totalRemainingBillion: number;
  reason: string;
}

export interface FinancesLedger {
  krwUnpaidBillion: number;
  usdUnpaid: number;
  krwCashPaidBillion: number;
  usdCashPaid: number;
  cashBalanceBillion: number | null; // null => '미확인'
  startingCashBillion?: number;
  perazaContractNote: string;
  seasonRevenueBillion: number;
  seasonExpenseBillion: number;
  operatingExpenseBillion?: number;
  travelExpenseBillion?: number;
  merchCogsBillion?: number;
  payrollPaidBillion?: number;
  incentivePaidBillion?: number;
  signingBonusPaidBillion?: number;
  optionBonusPaidBillion?: number;
  compensationPaidBillion?: number;
  compensationReceivedBillion?: number;
  deadMoneyPaidBillion?: number;
  deadMoneyEntries?: DeadMoneyEntry[];
  cumulativeDeficitBillion?: number;
  consecutiveDeficitSeasons?: number;
  spendingFrozenReason?: string | null;
  ticketRevenueBillion?: number;
  uniformRevenueBillion?: number;
  sponsorRevenueBillion?: number;
  postingRevenueBillion?: number;
  sponsor?: SponsorContract | null;
  investments?: ClubInvestments;
  /** 시설별 마지막 증축 시즌 (시설별 시즌당 최대 1단계 증축 제한) */
  facilityUpgradeSeasons?: Partial<Record<keyof ClubInvestments, number>>;
  ticketPricePolicy?: TicketPricePolicy;
  activeSpendOfferIds?: string[];
  usedSpendOfferIds?: string[];
  /** 구단 자금 집행(일회성 프로그램) 시즌 집행 횟수 및 쿨타임 키 (`season:phase:round`) */
  oneTimeSpendSeason?: number;
  oneTimeSpendSeasonCount?: number;
  oneTimeSpendLastKey?: string;
  obligations: UnpaidObligationItem[];
  facilityCondition?: FacilityConditionState;
  luxuryTaxPaidBillion?: number;
  salaryCapExceedStreak?: number;
  ownerBudgetCapBillion?: number; // 구단주 시즌 예산 한도
  maintenanceExpenseBillion?: number;
  franchiseMerchRevenueBillion?: number; // 프랜차이즈 스타 기념상품 시즌 누적 매출
}

/** 타순 고정: 순번과 수비 위치를 각각 고정할 수 있다 */
export interface LineupPin {
  playerId: string;
  /** 1~9번 */
  order?: number;
  position?: Position;
}

export interface TeamState {
  /** 사용자가 고정한 타순·수비 위치 (자동 배치가 그대로 유지) */
  lineupPins?: LineupPin[];
  /** 사용자가 직접 편성·조정한 선발 로테이션 고정 여부 (감독 추천 일괄 적용 시 덮어쓰기 방지) */
  rotationLockedByUser?: boolean;
  teamId: TeamId;
  lineupOrder: string[]; // 9 player IDs
  lineupPositions: Record<string, Position>;
  rotationOrder: string[]; // 5 pitcher IDs
  bullpenOrder: string[]; // pitcher IDs
  benchOrder: string[]; // hitter IDs
  nextStarterIdx: number;
  atmosphere: TeamAtmosphere;
  popularity: number; // 0..100
  fanSentiment?: number; // 0..100
  fanSentimentReason?: string;
  clubReputation?: number; // 구단 평판 0..100 (프랜차이즈 스타 대우·트레이드·은퇴식 반영)
  leadership?: TeamLeadershipState;
  /** 매년 새로 발표되는 구단 유니폼 에디션 */
  currentUniform?: ClubUniformEdition;
  uniformHistory?: ClubUniformEdition[];
  /** 전년도 한국시리즈 우승에 따른 차기 시즌 구단 운영 예산 보너스(%) */
  championshipBudgetBoostPct?: number;
}

export interface ClubUniformEdition {
  season: number;
  teamId: TeamId;
  editionName: string;
  homeTheme: string;
  awayTheme: string;
  altTheme: string;
  pattern: 'pinstripe' | 'raglan' | 'classic' | 'modern-stripe' | 'v-collar';
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  releasedDate: string;
  merchBoostPct: number;
  headline: string;
  /** 현실 KBO 구단 유니폼 상세 사양 */
  kitSupplier?: string;
  homeWordmark?: string;
  awayWordmark?: string;
  altWordmark?: string;
  homeBodyHex?: string;
  awayBodyHex?: string;
  altBodyHex?: string;
  homePattern?: 'pinstripe' | 'raglan' | 'classic' | 'modern-stripe' | 'v-collar';
  awayPattern?: 'pinstripe' | 'raglan' | 'classic' | 'modern-stripe' | 'v-collar';
  altPattern?: 'pinstripe' | 'raglan' | 'classic' | 'modern-stripe' | 'v-collar';
  homeStripeHex?: string;
  homeTrimHex?: string;
  awayTrimHex?: string;
  altTrimHex?: string;
  iconicNumber?: string;
}

export interface DraftCandidate {
  id: number;
  name: string;
  age: number;
  originType: '고졸' | '대학' | '독립리그';
  school: string;
  role: PlayerRole;
  position: Position;
  ability: number;
  potential: number;
  scoutedAbility?: number;
  scoutedPotential?: number;
  scoutAccuracy?: '미확인' | '보통' | '정밀';
  hiddenTrait?: string;
  scoutGrade?: 'S' | 'A+' | 'A' | 'B+' | 'B' | 'C';
  scoutTag?: string;
  amateurSummary: string;
  draftedBy?: TeamId;
  pickNotation?: string;
  signingBonusBillion: number;
  /** 영구 고유 ID (고교·대학·해외파·KBO 드래프트 전 구간 연동) */
  permanentId?: string;
  birthYear?: number;
  birthDate?: string | null;
  /** 주 사용손(투타) 정보 — 드래프트 보드 표시 및 지명 후 선수 프로필 1:1 연동 */
  bats?: Player['bats'];
  throws?: Player['throws'];
  heightCm?: number;
  weightKg?: number;
  /** 울산 웨일즈 소속 후보의 울산 선수 ID (이름이 바뀌어도 같은 선수로 연결) */
  ulsanPlayerId?: string;
  /** 해외파 복귀 신청 후 자격 심사 통과 여부 */
  isOverseasReturnee?: boolean;
  overseasReturnNote?: string;
  /** 신인 드래프트 행사장 공식 초청 선수 여부 */
  invitedToDraftCeremony?: boolean;
  /** 고교 최대어 / 대학 최대어 칭호 */
  topProspectBadge?: '고교 최대어' | '대학 최대어';
  /** 극히 희귀한 확률로 등장하는 투타겸업(이도류) 신인 여부 */
  isTwoWay?: boolean;
  /** 투타겸업 신인의 보조 포지션 (예: SP + RF/CF/1B/3B/DH) */
  twoWaySecondaryPosition?: Position;
}

export interface DraftPickProvenance {
  round: number;
  originalTeamId: TeamId;
  ownerTeamId: TeamId;
  acquiredViaTradeNote?: string;
  acquiredDate?: string;
  /** 이 지명권 트레이드가 적용될 대상 드래프트 연도 (예: 2029 KBO 신인 드래프트) */
  targetDraftSeason?: number;
}

/** 트레이드에서 주고받는 개별 신인 드래프트 지명권 (자체 + 타팀 양수 지명권 구분) */
export interface TradeDraftPickAsset {
  round: number; // 1..5 (차기 신인 드래프트 1~5라운드)
  originalTeamId: TeamId; // 원소속 구단 ID
}

export interface PendingDraftedRookieEntry {
  /** 정식 합류 대상 시즌 (예: 2027년 9월 지명된 2028 신인은 2027 시즌 종료 시 합류) */
  joinSeason: number;
  /** 드래프트 지명이 이루어진 시즌 (예: 2027) */
  draftedInSeason: number;
  /** 합류 대기 중인 지명 신인 선수 데이터 */
  player: Player;
}

export interface DraftPickSlot {
  slotIndex: number; // 1-based overall slot index
  round: number; // 0 = 특별 우선 지명, 1..11 = 일반, 101 = 추가 특별 지명
  pickInRound: number;
  pickNotation: string; // e.g. "우선-1", "1R-1", "특별-1"
  teamId: TeamId;
  kind: 'PRIORITY' | 'EXTRA_SPECIAL' | 'REGULAR';
}

export interface DraftState {
  season: number;
  completed: boolean;
  /** 신인 입단 OVR 프로 기준 환산이 적용된 풀(2026.12.11 패치 이후 생성) — v57 세이브 마이그레이션 중복 환산 방지 */
  proEntryOvrCalibrated?: boolean;
  /** 이도류(투타겸업) 신인 입단 OVR 환산 적용 풀 — v58 마이그레이션 중복 환산 방지 */
  twoWayProEntryCalibrated?: boolean;
  /** 대졸 신인 즉시전력 보정이 반영된 풀 — 기존 세이브 1회 보정 중복 방지 */
  collegeReadinessCalibrated?: boolean;
  currentRound: number; // 1..11
  currentPickInRound: number; // 1..10 (or 1..11)
  draftOrder: TeamId[]; // 10 teams (일반) or 11 teams (창단 모드)
  /** 11구단 창단 모드 전용 전체 지명 슬롯 시퀀스 (우선 2 + 1R + 특별 5 + 2~11R = 128픽 등) */
  pickSchedule?: DraftPickSlot[];
  /** pickSchedule 사용 시 현재 슬롯 인덱스 (0-based) */
  currentSlotIndex?: number;
  /** 미사용(패스/지명권 포기) 슬롯 수 */
  unusedPickCount?: number;
  /** 경쟁균형세 3년 연속 초과 제재(1R 9단계 하락)가 반영된 1라운드 전용 순서 */
  round1DraftOrder?: TeamId[];
  round1PenaltyNotes?: { teamId: TeamId; fromPick: number; toPick: number; reason: string }[];
  /** 지명권 출처(원소속 구단 vs 트레이드 획득 구단) 추적 */
  pickProvenance?: DraftPickProvenance[];
  candidates: DraftCandidate[];
  picks: {
    round: number;
    pickInRound: number;
    pickNotation: string;
    teamId: TeamId;
    originalTeamId?: TeamId;
    acquiredViaTradeNote?: string;
    candidateId: number;
    playerName: string;
    position: Position;
    ability: number;
    potential: number;
    signingBonusBillion: number;
  }[];
}

export interface PostingOffer {
  mlbTeam: string;
  years: number;
  guaranteedUsdMillions: number;
  postingFeeUsd: number;
  /** 없으면 메이저 계약 (이전 세이브 호환) */
  contractTier?: '메이저계약' | '마이너계약';
}

export interface PostingRecord {
  id: string;
  playerId: string;
  playerName: string;
  teamId: TeamId;
  /** 포스팅이 속한 시즌 사이클 (동일 오프시즌 내 시즌 롤오버 전/후 중복 신청 방지) */
  cycleSeason?: number;
  requestedDate: string;
  announcedDate: string;
  deadlineDate: string;
  offers: PostingOffer[];
  /** 심사중 = 신청 접수(단장 승인 대기), 승인거절 = 구단이 승인하지 않음 */
  status: '심사중' | '협상중' | '계약성사' | '협상결렬' | '승인거절';
  /** 2 = 신청 기간과 30일 협상 기간을 따로 관리하는 규정. 없으면 이전 세이브의 기록 */
  rulesVersion?: number;
  /** 단장이 승인한 날 */
  approvedDate?: string;
  /** 해외 구단의 제안 여부가 정해지는 날 */
  offersExpectedDate?: string;
  /** 제안 여부가 정해졌는지 */
  offersChecked?: boolean;
  /** 계약·결렬·미승인이 정해진 날 */
  resolvedDate?: string;
  acceptedOffer?: PostingOffer;
  feePaidUsd: number;
  fundsClaimedToCash?: boolean;
  convertedCashBillion?: number;
  rejectionReason?: string;
}

export interface PostseasonSeriesState {
  round: PostseasonRound;
  label: string;
  higherSeedTeam: TeamId;
  lowerSeedTeam: TeamId;
  higherSeedRank: number;
  lowerSeedRank: number;
  higherWins: number;
  lowerWins: number;
  winsRequiredHigher: number;
  winsRequiredLower: number;
  games: GameRecord[];
  winnerTeam: TeamId | null;
}

export interface ChampionRecord {
  season: number;
  championTeamId: TeamId;
  runnerUpTeamId: TeamId | null;
  seriesScore: string;
  ksMvpName: string;
  ksMvpSummary: string;
  rewardCashBillion: number;
  isHistoricalBaseline?: boolean;
  date: string;
}

export interface ChampionEventState {
  season: number;
  championTeamId: TeamId;
  runnerUpTeamId: TeamId;
  seriesScore: string;
  ksMvp: AwardEntry | null;
  isPlayerChampion: boolean;
  rewardCashBillion: number;
  popularityBoost: number;
  headline: string;
  details: string[];
  acknowledged?: boolean;
}

export interface PostseasonRosterSubmission {
  round: PostseasonRound;
  teamId: TeamId;
  playerIds: string[];
  starterRotationIds: string[];
  submittedAt: string;
}

export interface PostseasonState {
  active: boolean;
  currentRound: PostseasonRound;
  standingsSeed: TeamId[]; // top 5 teams
  seriesHistory: PostseasonSeriesState[];
  currentSeries: PostseasonSeriesState | null;
  champion: TeamId | null;
  ksMvp?: AwardEntry | null;
  championEvent?: ChampionEventState | null;
  /** 라운드별·구단별 KBO 포스트시즌 30인 출장자 명단 제출 기록 */
  rostersByRound?: Partial<Record<PostseasonRound, Partial<Record<TeamId, PostseasonRosterSubmission>>>>;
}

export interface PlayerAwardHonor {
  season: number;
  awardType: 'MVP' | '신인왕' | '골든글러브' | '한국시리즈 MVP' | '최동원상';
  label: string;
  positionLabel?: string;
  teamId: TeamId;
  normalizedScore?: number;
  statSummary: string;
}

export interface RookieEligibilitySnapshot {
  season: number;
  eligible: boolean;
  entryYear: number;
  /** 해당 시즌 포함 입단 연차 (1년차 = 당해 입단, 최대 6년차까지 자격 보유) */
  entryYearNumber: number;
  /** 이전 시즌까지 1군 통산 투구 이닝 (당해 시즌·퓨처스 제외) */
  priorInnings: number;
  /** 이전 시즌까지 1군 통산 아웃 카운트 (90아웃 = 30.0이닝) */
  priorOuts: number;
  /** 이전 시즌까지 1군 통산 타석 (당해 시즌·퓨처스 제외) */
  priorPA: number;
  hasOverseasProCareer: boolean;
  alreadyWonRookieOfYear: boolean;
  reason: string;
}

export interface RookiePressVoteEntry {
  rank: number;
  playerId: string;
  playerName: string;
  teamId: TeamId;
  position: Position;
  role: PlayerRole;
  age: number;
  entryYearNumber: number;
  war: number;
  statSummary: string;
  teamContribution: number;
  normalizedScore: number;
  totalVotePoints: number;
  firstPlaceVotes: number;
  secondPlaceVotes: number;
  thirdPlaceVotes: number;
  voteSharePct: number;
  eligibilityNote: string;
}

export interface AwardEntry {
  category: string;
  playerId: string;
  playerName: string;
  teamId: TeamId;
  statSummary: string;
  votes?: number;
  note?: string;
  /** 골든글러브 공식 포지션명 (투수, 포수, 1루수, 2루수, 3루수, 유격수, 외야수, 지명타자) */
  positionLabel?: string;
  /** 투수·타자 직접 비교용 0~100 정규시즌 정규화 평가점수 */
  normalizedScore?: number;
  /** 정규시즌 추정 WAR */
  war?: number;
  /** 기자단 AI 투표 1위표 수 */
  firstPlaceVotes?: number;
  /** 기자단 AI 투표 총점 (1위 5점 · 2위 3점 · 3위 1점) */
  votePoints?: number;
  /** 기자단 AI 투표 득표율 (%) */
  voteSharePct?: number;
  /** 기자단 투표 참여 인원 */
  voterCount?: number;
  /** KBO 공식 후보 자격 근거 */
  eligibilityNote?: string;
  /** 공식 타이틀홀더 예외 자격으로 후보 등재 여부 */
  isTitleHolderException?: boolean;
  /** 해당 부문 공식 후보 수 */
  candidateCount?: number;
}

export interface ManagerOfYearAward {
  managerName: string;
  teamId: TeamId;
  wins: number;
  losses: number;
  draws: number;
  rank: number;
  summary: string;
  votes?: number;
}

export interface MvpPressVoteEntry {
  rank: number;
  playerId: string;
  playerName: string;
  teamId: TeamId;
  position: Position;
  role: '투수' | '타자';
  war: number;
  statScore: number;
  titleLabels: string[];
  teamRank: number;
  statSummary: string;
  normalizedScore: number;
  totalVotePoints: number;
  firstPlaceVotes: number;
  voteSharePct: number;
  eligibilityNote: string;
}

export interface SeasonAwards {
  season: number;
  championTeamId?: TeamId | null;
  runnerUpTeamId?: TeamId | null;
  koreanSeriesMvp?: AwardEntry | null;
  managerOfTheYear?: ManagerOfYearAward | null;
  mvp: AwardEntry | null;
  /** 정규시즌 MVP 기자단 100인 투표 상위 결과 (1위 8점 · 2위 4점 · 3위 3점 · 4위 2점 · 5위 1점) */
  mvpPressVotes?: MvpPressVoteEntry[];
  /** 정규시즌 MVP 기자단 투표 참여 기자 수 */
  mvpPressVoterCount?: number;
  rookieOfYear: AwardEntry | null;
  /** 신인왕 기자단 AI 투표 상위 결과 (1위 5점 · 2위 3점 · 3위 1점) */
  rookiePressVotes?: RookiePressVoteEntry[];
  /** 신인왕 기자단 AI 투표 참여 기자 수 */
  rookiePressVoterCount?: number;
  choiDongWon: AwardEntry | null;
  goldenGloves: AwardEntry[];
  defenseAwards: AwardEntry[];
  battingTitles: AwardEntry[];
  pitchingTitles: AwardEntry[];
  /** 단장이 시즌 시상식 화면을 확인하고 오프시즌으로 이동했는지 여부 */
  ceremonyConfirmed?: boolean;
  ceremonyConfirmedAt?: string;
  /** 적용된 공식 시상 규정 버전 */
  officialRuleVersion?: string;
}

export interface CoachSwapReport {
  id: string;
  coachName: string;
  coachRole: CoachRole;
  slumpingPlayerId: string;
  slumpingPlayerName: string;
  slumpingForm: number;
  recommendedPlayerId: string;
  recommendedPlayerName: string;
  recommendedForm: number;
  reason: string;
  applied?: boolean;
}

export interface SeriesFeedback {
  managerName: string;
  summary: string;
  offenseNote: string;
  pitchingNote: string;
  nextSeriesFocus: string;
  rainoutNote?: string;
}

export interface SeriesReport {
  id: string;
  title: string;
  isPostseason: boolean;
  playerTeamGames: GameRecord[];
  allGamesInWindow: GameRecord[];
  newInjuries: InjuryLog[];
  newGrowths: GrowthLog[];
  financialSummary?: SeriesFinancialSummary;
  seriesFeedback?: SeriesFeedback;
  coachReports?: CoachSwapReport[];
  createdAt: string;
}

export type NewsImageTheme =
  | 'stadium'
  | 'awards'
  | 'mlb'
  | 'press'
  | 'contract'
  | 'international'
  | 'draft';

export type NewsImportance = 'normal' | 'major' | 'special';

export type NewsEventType =
  // 01. FA 계약 및 선수 영입 (4)
  | 'FA_SIGNING'
  | 'MEGA_DEAL'
  | 'FOREIGN_SIGNING'
  | 'CONTRACT_EXTENSION'
  // 02. 트레이드 (3)
  | 'TRADE'
  | 'BLOCKBUSTER_TRADE'
  | 'TRADE_RUMOR'
  // 03. 감독 및 코칭스태프 (4)
  | 'MANAGER_HIRED'
  | 'MANAGER_FIRED'
  | 'COACH_HIRED'
  | 'COACH_FIRED'
  // 04. 선수 부상 및 재활 (3)
  | 'PLAYER_INJURY'
  | 'REHABILITATION'
  | 'PLAYER_RETURN'
  // 05. 신인 드래프트 및 유망주 (5)
  | 'ROOKIE_DRAFT'
  | 'ROOKIE_SELECTION'
  | 'TOP_PROSPECT'
  | 'BREAKOUT_STAR'
  | 'ROOKIE_DEBUT'
  // 06. 한국시리즈 및 정규시즌 우승 (4)
  | 'KOREAN_SERIES_CHAMPION'
  | 'REGULAR_SEASON_CHAMPION'
  | 'POSTSEASON_CLINCH'
  | 'CHAMPIONSHIP_CELEBRATION'
  // 07. MVP 및 시상식 (5)
  | 'MVP_AWARD'
  | 'GOLDEN_GLOVE'
  | 'ROOKIE_OF_THE_YEAR'
  | 'MONTHLY_MVP'
  | 'AWARDS_CEREMONY'
  // 08. 선수 은퇴 (3)
  | 'RETIREMENT'
  | 'FRANCHISE_RETIREMENT'
  | 'RETIRED_NUMBER'
  // 09. 시즌 개막 및 종료 (4)
  | 'OPENING_DAY'
  | 'SEASON_END'
  | 'SPRING_CAMP'
  | 'STOVE_LEAGUE'
  // 10. 신규 구단 창단 (4)
  | 'EXPANSION_TEAM'
  | 'NEW_TEAM_LAUNCH'
  | 'UNIFORM_REVEAL'
  | 'NEW_STADIUM'
  // 11. 일반 뉴스 및 추가 이벤트 (12)
  | 'MATCH_RESULT'
  | 'WINNING_STREAK'
  | 'LOSING_STREAK'
  | 'MILESTONE'
  | 'NO_HITTER'
  | 'PERFECT_GAME'
  | 'PLAYER_RELEASED'
  | 'NATIONAL_TEAM'
  | 'OVERSEAS_TRANSFER'
  | 'CLUB_FINANCE'
  | 'PLAYER_UNHAPPY'
  | 'DEFAULT_NEWS';

export interface NewsArticle {
  id: string;
  date: string;
  season: number;
  category:
    | '경기·시리즈'
    | '타구단소식'
    | 'MLB소식'
    | '구단사건'
    | '이적·계약'
    | '수상·이달의선수'
    | '국제·병역'
    | '규정·웨이버';
  headline: string;
  body: string;
  /** 뉴스 발생 이벤트 고유 타입 (실사형 뉴스 이미지 51종 자동 매칭 기준) */
  eventType?: NewsEventType;
  /** 뉴스 중요도 (normal: 일반 / major: 주요 / special: 특별 그래픽 연출) */
  importance?: NewsImportance;
  teamId?: TeamId;
  secondaryTeamId?: TeamId;
  /** 트레이드·이적 발생 당시 이전 소속 구단 (현재 구단과 엄격히 분리) */
  fromTeamId?: TeamId;
  /** 트레이드·이적 발생 당시 새 소속 구단 */
  toTeamId?: TeamId;
  /** 뉴스 발생 시점의 선수 소속 구단 스냅샷 (이적 후 과거 기사 구단 혼동 방지) */
  articleTeamId?: TeamId;
  playerId?: string;
  /** 계약 금액·기간 요약 배지 (예: "4년 80억 원") */
  contractSummary?: string;
  /** 기록·수상 하이라이트 배지 (예: "통산 2,000안타", "시즌 MVP") */
  recordHighlight?: string;
  /** 영구결번 지정 등번호 */
  retiredUniformNumber?: number;
  mlbTeamName?: string;
  imageTheme?: NewsImageTheme;
  isHighlight?: boolean;
  fanSentimentImpact?: number;
  attendanceImpactPct?: number;
  ownerTrustImpact?: number;
  verifiedStats?: boolean;
}

export interface ClubEventChoice {
  id: string;
  label: string;
  effectPreview: string;
}

export interface ClubEventRecord {
  id: string;
  date: string;
  type:
    | '선수부진'
    | '깜짝성장'
    | '코치갈등'
    | '구단주투자'
    | '이달의선수'
    | '부상속보'
    | '팬여론'
    | '감독경질'
    | '구단주긴급면담'
    | '스타이적요청'
    | 'FA경쟁입찰'
    | '코치스카우트'
    | '핵심해외진출'
    | '비상운영';
  title: string;
  description: string;
  targetPlayerId?: string;
  targetTeamId?: TeamId;
  targetCoachId?: string;
  metaCostBillion?: number;
  choices?: ClubEventChoice[];
  resolved?: boolean;
  resolutionSummary?: string;
}

export type DissatisfactionLevel = '만족' | '보통' | '불만' | '높은 불만' | '심각한 불만';

export type DissatisfactionCause =
  | '출전 기회 부족'
  | '2군 강등'
  | '연봉 불만'
  | '감독 갈등'
  | '계약 문제'
  | '보직/역할 변경';

export type GmMeetingAction =
  | '출전 기회 검토'
  | '계약 협상'
  | '감독 면담'
  | '트레이드 검토';

export interface PendingMeetingFollowUp {
  action: GmMeetingAction;
  meetingDate: string;
  meetingRound: number;
  evalAfterRound: number;
  startGames: number;
  startSalary: number;
  startContractYears: number;
  startTier: RosterTier;
  resolved?: boolean;
  outcomeNote?: string;
}

export interface PlayerMeetingRecord {
  id: string;
  date: string;
  playerId: string;
  playerName: string;
  teamId: TeamId;
  action: GmMeetingAction;
  beforeScore: number;
  afterScore: number;
  causesAtMeeting: DissatisfactionCause[];
  summary: string;
}

export interface PlayerComplaint {
  id: string;
  playerId: string;
  playerName: string;
  position: Position;
  reason:
    | '출장기회'
    | '연봉불만'
    | '포스팅희망'
    | '트레이드요구'
    | '2군강등'
    | '보직변경'
    | '감독갈등'
    | '계약문제';
  severity: '경고' | '심각';
  message: string;
  createdDate: string;
  unresolvedSeries: number;
  resolved?: boolean;
  resolutionNote?: string;
  dissatisfactionScore?: number;
}

export type FuturesTeamId = TeamId | '상무' | '울산';
export type FuturesDivision = '북부리그' | '남부리그';

export interface FuturesStandingRow {
  teamId: FuturesTeamId;
  division?: FuturesDivision;
  officialName?: string;
  homeCity?: string;
  games: number;
  wins: number;
  losses: number;
  draws: number;
}

export interface OverseasTrainingRecord {
  id: string;
  season?: number;
  playerId: string;
  playerName: string;
  teamId: TeamId;
  programId: 'US_DRIVELINE' | 'JP_MIYAZAKI' | 'AUS_WINTER';
  location: string;
  costBillion: number;
  startRound: number;
  returnRound: number;
  status: '연수중' | '복귀완료';
  resultSummary?: string;
}

export interface ManagerFiringRecord {
  id: string;
  season: number;
  date: string;
  teamId: TeamId;
  firedManagerName: string;
  newManagerName: string;
  reason: string;
  rankAtFiring: number;
  winPctAtFiring: number;
}

/** 리그 코치 이동 기록 */
export interface CoachMoveRecord {
  id: string;
  season: number;
  date: string;
  coachName: string;
  role: CoachRole;
  fromTeamId: TeamId | 'FA';
  toTeamId: TeamId | 'FA';
  kind: '이적' | 'FA 영입' | '계약 종료' | '재계약';
}

/** 저장해 둔 1군·2군 로스터 구성 */
export interface RosterPreset {
  id: string;
  name: string;
  teamId: TeamId;
  savedDate: string;
  firstTeamIds: string[];
  gameDayActiveIds: string[];
  lineupOrder: string[];
  lineupPositions: Record<string, Position>;
  rotationOrder: string[];
  bullpenOrder: string[];
  benchOrder: string[];
  pitchRoles: Record<string, { role: NonNullable<Player['pitchRole']>; locked?: boolean }>;
}

/** 정규시즌 구단 누적 기록 */
export interface TeamSeasonStatTotals {
  bat: { PA: number; AB: number; H: number; HR: number; BB: number; HBP: number; SF: number; SO: number; SB: number; TB: number };
  pit: { outs: number; H: number; BB: number; SO: number; ER: number; HR: number; SV: number; HLD: number };
}

/** 시즌 순위표 + 구단 기록 1행 (기록이 없으면 null 또는 생략) */
export interface ArchivedTeamSeasonRow {
  teamId: TeamId;
  rank: number;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  pct: number;
  gb: number;
  runsScored?: number;
  runsAllowed?: number;
  avg?: number | null;
  ops?: number | null;
  hr?: number | null;
  sb?: number | null;
  era?: number | null;
  whip?: number | null;
  so?: number | null;
}

export interface SeasonHistorySummary {
  season: number;
  /** 최종 순위표와 구단 기록 (2026-12-14 패치 이후 끝난 시즌부터 저장) */
  standings?: ArchivedTeamSeasonRow[];
  regularChampionTeamId: TeamId;
  koreanSeriesChampionTeamId: TeamId | null;
  runnerUpTeamId: TeamId | null;
  playerTeamId: TeamId;
  playerTeamRank: number;
  playerTeamRecord: string;
  seasonMvpName: string;
  ksMvpName: string;
  managerOfTheYearName?: string;
  hrLeader: string;
  avgLeader: string;
  winsLeader: string;
  eraLeader: string;
}

export interface MlbExportPlayerRecord {
  id: string;
  /** 해외파 추적(overseasPlayers)과 1:1 매칭하기 위한 영구 불변 선수 ID (로스터 패치 개명 시 중복 생성 방지) */
  permanentId?: string;
  playerName: string;
  fromKboTeamId: TeamId;
  position: Position;
  role: PlayerRole;
  mlbTeam: string;
  seasonExported: number;
  contractYears: number;
  guaranteedUsdMillions: number;
  status:
    | '메이저리그 주전'
    | '메이저리그 로스터'
    | '마이너 AAA'
    | '마이너리그'
    | 'NPB 1군 주전'
    | 'NPB 1군 로스터'
    | '부상자 명단'
    | '올스타급 활약'
    | 'FA/방출';
  latestStatLine: string;
  lastUpdatedDate: string;
  mlbGames: number;
  mlbHR?: number;
  mlbAVG?: number;
  mlbWins?: number;
  mlbERA?: number;
  mlbSO?: number;
  /** 해외 진출 경로 (포스팅 / 해외FA / 외국인역수출 / 아시아쿼터역수출) */
  exportRoute?: '포스팅' | '해외FA' | '외국인역수출' | '아시아쿼터역수출';
  /** 계약 구분 (메이저 보장 계약 / 마이너리그·스프링캠프 초청 계약 / NPB 1군 계약) */
  contractTier?: '메이저계약' | '마이너계약' | 'NPB계약';
  /** 진출 리그 구분 (미지정 시 기존 세이브 호환으로 MLB 간주) */
  targetLeague?: 'MLB' | 'NPB';
  /** 외국인·아시아쿼터: 해외 구단과 재계약한 첫 시즌 (있으면 contractYears는 재계약 기간) */
  renewedSeason?: number;
  /** 외국인·아시아쿼터: 해외에서 은퇴한 시즌 */
  retiredSeason?: number;
}

export interface KboRuleItem {
  id: string;
  name: string;
  category: '경기운영' | '로스터·외국인' | '판정·장비' | 'FA·드래프트';
  description: string;
  introducedSeason: number;
  effectSummary: string;
  runEnvDelta?: number; // e.g. +0.03 타자친화, -0.03 투수친화
  extraInningCap?: number; // e.g. 11 or 12
  extraInningTiebreaker?: boolean; // 승부치기 여부
  asiaQuotaLimit?: number; // default 1, can expand to 2
  foreignSalaryCapUsd?: number; // default 4000000
}

export interface KboRuleChangeLog {
  id: string;
  season: number;
  action: '추가' | '수정' | '폐지';
  ruleName: string;
  detail: string;
}

export type NationalTeamRosterGroup = '선발투수' | '불펜투수' | '포수' | '내야수' | '외야수';

export interface NationalTeamEvent {
  id: string;
  season: number;
  tournamentName: string; // e.g. '2026 WBC', '2026 아시안게임', '2027 프리미어12', '2028 LA 올림픽'
  date: string;
  selectedPlayers: {
    playerId: string;
    playerName: string;
    teamId: TeamId;
    position: Position;
    rosterGroup?: NationalTeamRosterGroup;
    isWildcard?: boolean;
    /** 상무 피닉스 복무 중 국가대표로 발탁된 선수 여부 */
    fromSangmu?: boolean;
  }[];
  /** 포지션별 차출 정원 요약 (예: 총 24명 — 선발 5 · 불펜 7 · 포수 2 · 내야 6 · 외야 4) */
  rosterBreakdownSummary?: string;
  /** 소집만 끝나고 아직 결과가 나오지 않은 대회 (성적·보상·병역 특례는 대회가 끝날 때 확정) */
  pending?: boolean;
  /** 이 라운드를 마치면 결과 발표 (없으면 시즌 뒤 대회 → 시상식 이후) */
  resultRound?: number;
  /** 대표팀에 합류한 해외파 */
  overseasPlayers?: {
    id: string;
    name: string;
    clubName: string;
    league?: OverseasLeagueLevel;
    position?: Position;
    /** 정식 명단에서 맡은 포지션 그룹 (없으면 정원 외로 합류하던 예전 대회) */
    rosterGroup?: NationalTeamRosterGroup;
    isWildcard?: boolean;
  }[];
  resultTitle: string; // '우승' | '준우승' | '동메달' | '4강 진출' | '조별리그 탈락'
  mvpName: string;
  summary: string;
  militaryExemptionGranted?: boolean;
  isAutoCalledUp?: boolean;
  /** 대회 및 최종 성적에 따라 대표 선수단 전원에게 부여된 KBO 공식 FA 보상일수 */
  compensationDaysAwarded?: number;
  compensationRuleLabel?: string;
}

export interface WaiverPlayerItem {
  id: string;
  player: Player;
  fromTeamId: TeamId;
  waivedDate: string;
  /** 7일 영입 신청 마감일 (YYYY-MM-DD) */
  expiresDate?: string;
  /** 공식 KBO 웨이버 이적료 (기본 300만 원 = 0.003억 원) */
  claimCostBillion: number;
  /** 공식 KBO 웨이버 이적료 만원 표기 (300) */
  claimFeeManwon?: number;
  /** 7일 내 영입 신청을 접수한 구단 목록 (복수 신청 시 하위 순위 우선권) */
  claimTeamIds?: TeamId[];
  /** 승계 대상 원소속 계약 정보 */
  preservedContract?: PlayerContract;
  reason: string;
  expiresAtRound: number;
}

export type UnclaimedFreeAgentStatus =
  | '당해시즌계약금지'
  | '계약가능'
  | '독립리그'
  | '은퇴'
  | '재계약완료';

export interface UnclaimedFreeAgentItem {
  id: string;
  player: Player;
  formerTeamId: TeamId;
  waivedDate: string;
  enteredFreeAgentDate: string;
  /** 웨이버 미영입 시즌 (해당 시즌에는 KBO 계약 금지) */
  waivedSeason: number;
  /** 계약 가능 시즌 (waivedSeason + 1) */
  eligibleSeason: number;
  status: UnclaimedFreeAgentStatus;
  /** 독립리그 진출 시 소속 구단명 */
  independentClubName?: string;
  /** 은퇴 또는 독립리그 이동 사유/일자 */
  statusUpdatedDate?: string;
  statusNote?: string;
  /** 재계약 완료 시 영입 구단 */
  signedTeamId?: TeamId;
}

export interface ScoutDispatchMission {
  id: string;
  region:
    | '미국 AAA'
    | '일본 NPB 2군'
    | '중남미 윈터리그'
    | '대만 CPBL'
    | '호주 ABL'
    | '멕시코 LMB'
    | '베네수엘라 LVBP'
    | '쿠바 CNS'
    | '미국 독립리그'
    | '일본 독립리그';
  costBillion: number;
  dispatchedDate: string;
  completedRound: number;
  status: '진행중' | '완료';
  discoveredCandidate?: VirtualForeignPoolItem;
}

export interface OwnerEvaluationBreakdown {
  /** 성적 목표 달성 (최대 40점) */
  performanceScore: number;
  /** 재정 건전성 및 경쟁균형세 관리 (최대 20점) */
  financeScore: number;
  /** 유망주 육성 및 미래 전력 (최대 15점) */
  developmentScore: number;
  /** 팬 만족도 · 관중 · 라이벌전 (최대 15점) */
  fanScore: number;
  /** 선수단 기강 · 리더십 · 프랜차이즈 예우 (최대 10점) */
  leadershipScore: number;
  /** 선수 영입 및 트레이드 성과 (0..10, 6축 다면 평가 표시 및 보정용) */
  acquisitionScore?: number;
  /** 종합 점수 (0..100) */
  totalScore: number;
  projectedGrade: 'S' | 'A' | 'B' | 'C' | 'F';
  highlights: string[];
  concerns: string[];
  budgetDirective: string;
  nextSeasonBudgetDeltaPct: number;
}

export type GmInaugurationQuestionKey = 'vision' | 'contract' | 'firstTask';

export interface GmInaugurationRecord {
  season: number;
  teamId: TeamId;
  /** 질문별 선택지 id */
  answers: Partial<Record<GmInaugurationQuestionKey, string>>;
  /** 선택 조합으로 정해진 단장 칭호 (예: '우승 청부사') */
  title: string;
  appliedAt: string;
}

export interface OwnerEvaluationState {
  season: number;
  targetRank: number;
  targetRankLabel: string;
  targetProfitNote: string;
  ownerTrust: number; // 0..100
  lastSeasonGrade?: 'S' | 'A' | 'B' | 'C' | 'F';
  lastSeasonVerdict?: '장기 재계약' | '재계약' | '유임 (경고)' | '해임 통보';
  evaluationComment?: string;
  isFired?: boolean;
  breakdown?: OwnerEvaluationBreakdown;
}

// =============================================================================
// AMATEUR BASEBALL, MLB 30-CLUB INTERNATIONAL SCOUTING & OVERSEAS AUTO-MANAGER
// =============================================================================

export type AmateurCareerPath =
  | '재학중'
  | 'KBO드래프트참가'
  | '국내대학진학'
  | '해외대학진학'
  | '해외프로계약'
  | '독립리그'
  | '은퇴';

export type OverseasScoutingStatus = '없음' | '관심' | '협상' | '계약임박' | '계약확정';

export interface MlbClubScoutingBudget {
  clubName: string;
  shortName: string;
  division: string;
  maxBonusPoolUsd: number;
  remainingBonusPoolUsd: number;
  focusRole: '투수' | '타자' | '균형';
}

export interface AmateurProspect {
  permanentId: string;
  name: string;
  birthYear: number;
  birthDate?: string | null;
  age: number;
  role: PlayerRole;
  position: Position;
  /** 주 사용손(투타) 정보 */
  throws?: Player['throws'];
  bats?: Player['bats'];
  schoolType: '고교' | '대학';
  schoolName: string;
  /** 고교: 1~3학년, 대학: 1~4학년 */
  grade: 1 | 2 | 3 | 4;
  ability: number;
  potential: number;
  fastballKmh?: number;
  batPowerGrade?: number;
  batContactGrade?: number;
  seasonG: number;
  seasonStatSummary: string;
  /** 타자 간소화 시즌 성적 */
  battingLine?: { avg: number; hr: number; rbi: number; sb: number; ops: number };
  /** 투수 간소화 시즌 성적 */
  pitchingLine?: { w: number; l: number; era: number; ip: number; so: number };
  projectedDraftRank: number;
  draftEligibleSeason: number;
  isEarlyDraftEligible?: boolean;
  careerPath: AmateurCareerPath;
  /** MLB 30개 구단 종합 관심도 (0..100) */
  overseasInterestLevel: number;
  /** 선수 본인 해외 진출 의향 (0..100) */
  playerOverseasDesire: number;
  /** 미성년 계약 시 보호자 동의 및 법적 절차 충족 여부 */
  guardianConsentReady: boolean;
  overseasStatus: OverseasScoutingStatus;
  interestedMlbClubs: {
    clubName: string;
    interestScore: number;
    offeredBonusUsd: number;
  }[];
  signedMlbClub?: string;
  signedBonusUsd?: number;
  signedSeason?: number;
  youthIntlNote?: string;
  watchlisted?: boolean;
  draftedToTeamId?: TeamId;
  draftedSeason?: number;
}

export interface AmateurTournamentResult {
  id: string;
  season: number;
  month: number;
  category: '고교' | '대학';
  tournamentName: string;
  championSchool: string;
  runnerUpSchool: string;
  mvpPermanentId: string;
  mvpName: string;
  mvpSchool: string;
  mvpPosition: Position;
  mvpStatLine: string;
  standoutProspectIds: string[];
  summary: string;
}

export type OverseasLeagueLevel =
  | 'MLB'
  | 'AAA'
  | 'AA'
  | 'High-A'
  | 'Single-A'
  | 'Rookie'
  | 'A+'
  | 'A'
  | 'NPB'
  | 'NPB2군'
  | 'FA/방출';

export type OverseasCanonicalTier = 'MLB' | 'AAA' | 'AA' | 'High-A' | 'Single-A' | 'Rookie';

export interface OverseasSeasonStatLine {
  season: number;
  league: OverseasLeagueLevel;
  clubName: string;
  g: number;
  // Batter
  pa?: number;
  ab?: number;
  avg?: number;
  obp?: number;
  slg?: number;
  h?: number;
  hr?: number;
  rbi?: number;
  bb?: number;
  sb?: number;
  ops?: number;
  // Pitcher
  w?: number;
  l?: number;
  era?: number;
  whip?: number;
  ip?: number;
  so?: number;
  er?: number;
  hAllowed?: number;
  bbAllowed?: number;
  hld?: number;
  sv?: number;
}

export interface OverseasTransferEvent {
  date: string;
  season: number;
  eventType:
    | '계약'
    | '승격'
    | '강등'
    | '재활배정'
    | '이적'
    | '트레이드'
    | '재계약'
    | '방출'
    | 'MLB데뷔'
    | '국내복귀신청'
    | 'KBO복귀'
    | '병역입대'
    | '병역전역'
    | '은퇴';
  fromClub?: string;
  toClub: string;
  fromLeague?: OverseasLeagueLevel;
  toLeague?: OverseasLeagueLevel;
  note: string;
}

export interface OverseasPlayerRecord {
  permanentId: string;
  sourceKboPlayerId?: string;
  name: string;
  /** 에디터에서 지정한 프로필 사진 (URL 또는 Data URL) */
  photoUrl?: string;
  birthYear: number;
  birthDate?: string | null;
  age: number;
  role: PlayerRole;
  position: Position;
  ability: number;
  potential: number;
  /** 아마추어 해외 직행 vs 기존 KBO 소속 해외 진출(포스팅 / 해외FA / 임의탈퇴) 구분 */
  originCategory:
    | '아마추어직행'
    | 'KBO출신(포스팅)'
    | 'KBO출신(해외FA)'
    | 'KBO출신(포스팅·FA)' // 레거시 세이브 호환
    | 'KBO출신(임의탈퇴)';
  /** KBO 출신은 원소속 구단 ID, 아마추어 직행 선수는 null */
  originalKboTeamId: TeamId | null;
  league: OverseasLeagueLevel;
  clubName: string;
  contractYearsRemaining: number;
  /** 해외 계약 개시 시즌 (오프시즌 선행 계약 시 롤오버에서 데뷔 전 1년 조기 차감 방지) */
  contractStartSeason?: number;
  annualSalaryUsdThousands: number;
  signingBonusUsd?: number;
  /** 해외 계약 유형 (메이저 보장 / 스플릿 / 마이너 / 국제 아마추어) */
  contractType?: '메이저보장' | '스플릿' | '마이너계약' | '국제아마추어';
  /** 마이너리그 옵션 잔여 횟수 (0~3 · 0이면 강등 시 DFA/트레이드/방출 검토) */
  minorOptionsRemaining?: number;
  /** 당해 시즌 옵션 소진 여부 (1시즌 1회 차감) */
  optionUsedSeason?: number;
  /** 소속 구단 로스터 경쟁도 (승격·강등 기준선 보정) */
  rosterCompetition?: '여유' | '보통' | '치열';
  /** 부상 재활 배정 정보 (복귀 대상 원 소속 리그 및 잔여 재활 경기 수) */
  rehabFromLeague?: OverseasLeagueLevel;
  rehabGamesRemaining?: number;
  status: '현역' | '부상자명단' | '재활경기' | '방출대기' | '국내복귀신청' | 'KBO복귀완료' | '은퇴';
  injuryDaysRemaining?: number;
  /** 해외 계약 종료일 (ISO YYYY-MM-DD) */
  overseasContractEndDate?: string;
  /** KBO 규약 제107조 적용 국내 계약 가능일 (해외 계약 종료일 + 2년 등) */
  domesticEligibleDate?: string;
  /** 국내 복귀 제한 기간 활성 여부 */
  returnRestrictionActive: boolean;
  returnRestrictionNote: string;
  /** 해외파 신인 드래프트 참가 신청 심사 상태 */
  draftApplication?: {
    targetSeason: number;
    appliedDate: string;
    eligibilityRefDate: string;
    applicationDeadlineDate: string;
    approved: boolean;
    reviewReason: string;
  };
  /** 동일 월 중복 시뮬레이션 방지 키 (YYYY-MM) */
  lastSimulatedMonthKey?: string;
  /** 14일 주기 자동 승격·강등 마지막 검토일 (YYYY-MM-DD) */
  lastEvaluatedDate?: string;
  /** 마지막 승격·강등 이동일 (잦은 요요 이동 방지 쿨다운용) */
  lastMovementDate?: string;
  /** 현재 리그 체류 일수 */
  daysAtCurrentLevel?: number;
  currentSeasonStats: OverseasSeasonStatLine;
  /** 당해 시즌 리그 등급별 성적 분리 저장 (MLB · AAA · AA · High-A · Single-A · Rookie) */
  seasonStatsByLevel?: Partial<Record<OverseasLeagueLevel, OverseasSeasonStatLine>>;
  /** 통산 리그 등급별 누적 성적 분리 저장 */
  careerStatsByLevel?: Partial<Record<OverseasLeagueLevel, OverseasSeasonStatLine>>;
  seasonHistory: OverseasSeasonStatLine[];
  transferHistory: OverseasTransferEvent[];
  mlbDebutSeason?: number;
  isVerifiedRealPlayer?: boolean;
  /** 해외파 병역 상태 (국가대표 선발 및 입상 병역특례 · 유예기간 병역 이행 연동) */
  militaryStatus?: '미필' | '군필' | '면제' | '복무중';
  militaryNote?: string;
  /** 병역 연기 사유 (예: 미국 영주권 추진 등 국외 체류) */
  militaryDeferralReason?: string;
  /** 유예기간 중 이행 중인 병역 복무 형태 */
  militaryServiceType?: '현역' | '사회복무요원' | '상무' | '예술체육요원';
  /** 병역 복무 시작일 / 전역 예정일 (ISO YYYY-MM-DD) */
  militaryServiceStartDate?: string;
  militaryServiceEndDate?: string;
  /** 해외파 국내 복귀설 보도된 시즌 */
  returnRumorPublishedSeason?: number;
  /** 당해 시즌 컨디션/폼 편차 (슬럼프·커리어하이 시즌 현실 반영) */
  seasonFormOffset?: number;
  /** 연속 부진 시즌 수 (마이너 강등·방출·KBO 복귀 판단 근거) */
  slumpSeasonsCount?: number;
}

export interface AnnualTopAmateurRecord {
  season: number;
  topHighSchool: {
    permanentId: string;
    name: string;
    schoolName: string;
    position: Position;
    ability: number;
    potential: number;
    summary: string;
  } | null;
  topCollege: {
    permanentId: string;
    name: string;
    schoolName: string;
    position: Position;
    ability: number;
    potential: number;
    summary: string;
  } | null;
  draftInviteePermanentIds: string[];
  draftInvitees: {
    permanentId: string;
    name: string;
    schoolName: string;
    schoolType: '고교' | '대학';
    position: Position;
    projectedRank: number;
  }[];
}

export interface AmateurAndOverseasState {
  schemaVersion: number;
  initializedSeason: number;
  mlbClubBudgets: MlbClubScoutingBudget[];
  prospects: AmateurProspect[];
  tournamentResults: AmateurTournamentResult[];
  overseasPlayers: OverseasPlayerRecord[];
  /** 시즌별 해외 아마추어 계약 확정 인원 수 (연 0~3명 제한 관리) */
  overseasAmateurSigningsBySeason: Record<number, number>;
  /** 마지막 월별 자동 처리 키 (YYYY-MM) */
  lastMonthlyProcessedKey?: string;
  /** 마지막 14일 주기 MLB/마이너리그 승격·강등 처리 날짜 (YYYY-MM-DD) */
  lastBiweeklyProcessedDate?: string;
  /** 매년 선정되는 고교 최대어 · 대학 최대어 · 드래프트 현장 초청 명단 */
  annualTopProspects?: AnnualTopAmateurRecord[];
}

export interface RetiredNumberRecord {
  teamId: TeamId;
  number: number;
  playerName: string;
  position: Position;
  retiredSeason: number;
  careerSummary: string;
}

export interface HallOfFameRecord {
  playerId: string;
  playerName: string;
  teamId: TeamId;
  position: Position;
  inductedSeason: number;
  careerSummary: string;
}

export interface TrophyRecord {
  id: string;
  season: number;
  teamId: TeamId;
  title: string;
  category: '우승' | '시즌기록' | '경영' | '개인배출' | '국제대회';
  description: string;
  earnedDate: string;
}

export interface LeagueHistoryState {
  retiredNumbers: RetiredNumberRecord[];
  hallOfFame: HallOfFameRecord[];
  trophies: TrophyRecord[];
  clubRecords: { label: string; value: string; holder: string; season: number }[];
}

export type OffseasonStep =
  | 'AWARDS_AND_EVAL'
  | 'DOMESTIC_CONTRACTS'
  | 'FOREIGN_MARKET'
  | 'ROOKIE_DRAFT';

export interface VirtualForeignPoolItem {
  id: string;
  name: string;
  nationality?: string;
  previousLeagueClub?: string; // 직전 리그 및 소속 구단 (예: MLB 텍사스 · AAA 라운드록)
  overseasLeagueTier?: 'MLB_REG' | 'MLB_40MAN' | 'AAA' | 'NPB' | 'CPBL' | 'INDY';
  overseasCareerSummary?: string;
  signingDifficulty?: '낮음' | '보통' | '높음' | '매우높음';
  adaptationRisk?: '안정' | '보통' | '고위험';
  competingClubInterest?: number; // 0..100 해외/국내 타 구단 경쟁 강도
  category: '외국인' | '아시아쿼터';
  role: '투수' | '타자';
  position: 'SP' | 'RP' | 'CL' | 'RF' | 'LF' | '1B' | '3B' | 'DH';
  /** 주 사용손(투타) 정보 — 영입 전 확인 및 계약 후 선수 프로필 1:1 연동 */
  throws?: Player['throws'];
  bats?: Player['bats'];
  age: number;
  ability: number;
  potential: number;
  scoutConfidence?: '정밀' | '보통' | '불확실';
  initialAdaptation?: number;
  suggestedTotalUsd: number;
  suggestedSigningBonusUsd: number;
  suggestedSalaryUsd: number;
  scoutingNote: string;
  isVirtual?: boolean;
  /** 국가별 가상 외국인·아시아쿼터 전용 프로필 이미지 경로 (/portraits/virtual/...) */
  portraitUrl?: string;
}

export interface InjuryReturnNotice {
  playerId: string;
  playerName: string;
  date: string;
  /** 완치(1군) · 완치(2군, 자동 복귀 대기) · 완치(2군) · 1군 자동 복귀 */
  kind: 'HEALED_FIRST' | 'HEALED_WAITING' | 'HEALED_FUTURES' | 'RECALLED';
  detail: string;
}

export interface CareerSave {
  careerId: string;
  label: string;
  version: string;
  isPreservedMaster: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  gmName: string;
  playerTeamId: TeamId;
  season: number;
  phase: GamePhase;
  seed: number;
  rngState: number;
  gamesPlayed: number;
  totalRegularGames: number;
  currentSeriesIndex: number; // 0-based index into schedule
  schedule: ScheduledSeries[];
  teams: Record<TeamId, TeamState>;
  players: Record<string, Player>;
  coaches: Record<TeamId, Coach[]>;
  faCoaches?: Coach[];
  virtualForeignMarket?: VirtualForeignPoolItem[];
  championHistory?: ChampionRecord[];
  gamesLedger: GameRecord[];
  finances: FinancesLedger;
  injuryLogs: InjuryLog[];
  growthLogs: GrowthLog[];
  transactionLogs: TransactionLog[];
  draftState: DraftState;
  /** 정규시즌·포스트시즌 중 지명되어 시즌 종료(오프시즌 진입) 후 정식 합류할 신인 드래프트 선수 대기열 */
  pendingDraftedRookies?: PendingDraftedRookieEntry[];
  postingRecords: PostingRecord[];
  postseason: PostseasonState;
  awardsHistory: SeasonAwards[];
  lastSeriesReport: SeriesReport | null;
  warnings: string[];
  // Extended franchise systems
  newsFeed?: NewsArticle[];
  clubEvents?: ClubEventRecord[];
  complaints?: PlayerComplaint[];
  coachSwapReports?: CoachSwapReport[];
  futuresStandings?: Record<string, FuturesStandingRow>;
  nationalTeamEvents?: NationalTeamEvent[];
  waiverPool?: WaiverPlayerItem[];
  /** 웨이버 7일 미영입 후 자동 이동된 자유계약선수 명단 (당해 시즌 계약 제한 · 차기 시즌 해제 · 독립리그/은퇴 추적) */
  unclaimedFreeAgents?: UnclaimedFreeAgentItem[];
  scoutMissions?: ScoutDispatchMission[];
  overseasTrainings?: OverseasTrainingRecord[];
  managerFirings?: ManagerFiringRecord[];
  /** 이번 시즌 구단별 정규시즌 누적 기록 */
  teamSeasonStats?: { season: number; teams: Partial<Record<TeamId, TeamSeasonStatTotals>> };
  coachMoves?: CoachMoveRecord[];
  /** 코치 시장(계약 1년 경과·AI 구단 코치 교체)을 처리한 시즌 */
  coachMarketProcessedSeason?: number;
  /** 시즌별 코치 협상 횟수 (코치 id 기준) */
  coachNegotiations?: Record<
    string,
    {
      season: number;
      attempts: number;
      counter?: { years: number; annualSalaryBillion: number; signingBonusBillion: number };
    }
  >;
  /** 구단별 현 감독 재임 시작점 (시즌 중 교체 감독 성적 분리용) */
  managerTenures?: Partial<Record<TeamId, { managerId: string; managerName: string; season: number; startTeamGames: number }>>;
  otherClubSponsors?: Partial<Record<TeamId, string>>;
  /** KBO 10개 구단별 실시간 재정 상태 스냅샷 (보유 현금 · 시즌 수익/지출/순수지 · 예산 한도) */
  clubFinances?: Partial<Record<TeamId, ClubFinancialSnapshot>>;
  firedManagerTeamsThisSeason?: TeamId[];
  seasonHistory?: SeasonHistorySummary[];
  /** 시즌 결산 보고서 보존본 (2026-12-26 패치 이후 끝난 시즌부터 · 최근 30시즌) */
  seasonReports?: SeasonReportArchive[];
  newsAttendanceBoostPct?: number;
  /** 단장 취임식 인터랙티브 시네마틱에서 고른 선택 (단장 커리어 프로필 · 1회 반영) */
  gmInauguration?: GmInaugurationRecord;
  ownerEval?: OwnerEvaluationState;
  leagueHistory?: LeagueHistoryState;
  offseasonStep?: OffseasonStep;
  nextSeasonDraftOrder?: TeamId[];
  rainoutCount?: number;
  doubleheaderCount?: number;
  mlbExports?: MlbExportPlayerRecord[];
  activeKboRules?: KboRuleItem[];
  ruleChangeHistory?: KboRuleChangeLog[];
  developmentalMarket?: DevelopmentalCandidate[];
  /** 선발 라인업 체력 안배 방침 (미설정 = 균형) */
  lineupRestPolicy?: LineupRestPolicy;
  /** 사용자가 저장한 로스터 구성 */
  rosterPresets?: RosterPreset[];
  activeNationalTeamDuty?: {
    tournamentName: string;
    startRound: number;
    endRound: number;
    playerIds: string[];
  } | null;
  /** 우리 구단 선수 국가대표 발탁 알림 발송 이력 (키: `${season}-${대회키}` · 같은 대회 중복 알림 방지) */
  nationalTeamCallupNoticesSent?: string[];
  // Deep franchise expansion state (#1-#40)
  difficulty?: GameDifficulty;
  leagueEnv?: LeagueEnvironmentState;
  springCamp?: SpringCampState;
  stoveLeague?: StoveLeagueState;
  offseasonStep12?: OffseasonStep12;
  completedOffseasonSteps12?: OffseasonStep12[];
  /** 간소화 8단계 오프시즌 진행 상태 (단장 승인 전 자동 개막 금지) */
  offseasonStep8?: OffseasonStep8;
  completedOffseasonSteps8?: OffseasonStep8[];
  /** 다음 시즌(YYYY)으로 연도 전환을 먼저 마친 뒤 해당 시즌의 오프시즌 단장실을 진행 중인 시즌 연도 */
  offseasonRolledOverSeason?: number;
  /** 연도 전환 직전 완료된 직전 시즌의 결산 요약(오프시즌 단장실 1단계 표시용) */
  lastCompletedSeasonSettlement?: {
    season: number;
    myRank: number | null;
    myWins: number;
    myLosses: number;
    myDraws: number;
    championTeamId: TeamId | null;
    seasonRevenueBillion: number;
    seasonExpenseBillion: number;
    topBatters: {
      playerId: string;
      name: string;
      position: Position;
      nationality?: string;
      avg: string;
      hr: number;
      rbi: number;
    }[];
    topPitchers: {
      playerId: string;
      name: string;
      position: Position;
      nationality?: string;
      era: string;
      w: number;
      l: number;
      sv: number;
      ip: string;
    }[];
  };
  /** 해당 오프시즌에 AI 타 구단 오프시즌 업무가 동기화된 시즌 연도 */
  aiOffseasonProcessedSeason?: number;
  /** AI 구단 스프링캠프·특훈 육성 적용 시즌 (시즌당 1회) */
  aiCampDevelopmentSeason?: number;
  aiPostingProcessedSeason?: number;
  /** 해당 오프시즌(차기 시즌 연도 기준)에 외국인 MLB·마이너 역수출 판정이 완료된 시즌 연도 */
  foreignMlbExportProcessedSeason?: number;
  lastServiceCreditedSeason?: number;
  aiOffseasonLogSummary?: string[];
  pendingFaProtection?: FaProtectionPending | null;
  pendingFaCompensationPicks?: FaCompensationPickPending[];
  staffPoachingOffers?: StaffPoachingOffer[];
  gmJobOffers?: GmJobOffer[];
  /** 단장 커리어 · 계약 기간 · 통산 기록 · 명예의 전당 상태 */
  gmCareer?: GmCareerProfile;
  /** 대기 중인 언론 인터뷰 / 기자회견 이벤트 */
  pendingMediaInterviews?: MediaInterviewEvent[];
  /** 완료·건너뛴 언론 인터뷰 아카이브 */
  mediaInterviewHistory?: MediaInterviewEvent[];
  /** 반복 출제 방지용 사용된 인터뷰 템플릿 ID 이력 */
  usedInterviewTemplateIds?: string[];
  retirementCeremonies?: RetirementCeremonyRecord[];
  overseasReturnPool?: OverseasReturnCandidate[];
  tradeDeadlineRound?: number; // default 100 (7월 31일)
  /** 트레이드 마감 알림 및 시장 폐쇄/재개방 발송 이력 (중복 알림 방지) */
  tradeDeadlineAlertsSent?: string[];
  analyticsStaffBonus?: number; // 전력분석/스카우트 역량 0..10
  // Special Futures Clubs (상무 피닉스 현실 선수단 · 울산 웨일즈 특별 규정)
  hasSeededSangmuRoster?: boolean;
  ulsanWhales?: UlsanWhalesState;
  // 타 구단 수신 트레이드 제안 및 시즌 FA 이탈 처리 기록
  incomingTradeOffers?: IncomingTradeOffer[];
  faReleasedSeason?: number;
  // 구단 간 라이벌 관계 및 동적 열기·상대전적 상태
  rivalries?: RivalryRecord[];
  /** 단장이 해제한 라이벌 관계 id (포스트시즌 자동 생성 등으로 다시 만들어지지 않음) */
  dismissedRivalryIds?: string[];
  // KBO 경쟁균형세(샐러리캡·하한액·예외선수·연속초과·드래프트제재·시즌별 이력) 통합 상태
  competitiveBalance?: CompetitiveBalanceState;
  // 고졸 육성선수 연간 구단별 영입 횟수 추적 (키: `${season}-${teamId}`)
  highSchoolDevSigningsBySeason?: Record<string, number>;
  // 구단별 레전드 명예의 전당 (역대 및 은퇴 프랜차이즈 스타 영구 보존)
  clubLegendsHof?: ClubLegendRecord[];
  // 영구 선수 고유 ID 시퀀스 및 아마추어 야구 · 해외 스카우팅 · 해외파 통합 상태
  nextPermanentPlayerSeq?: number;
  amateurAndOverseas?: AmateurAndOverseasState;
  // 방출 선수 근황 추적
  releasedPlayersTracker?: ReleasedPlayerTrackerRecord[];
  // 은퇴선수 진로 자동 관리 추적 (프로야구 코치, 코치 연수, 지도자, 스카우트, 해설위원 등)
  retiredCareerTracker?: RetiredPlayerCareerRecord[];
  // 매년 신인 계약금 TOP 10 순위 기록
  rookieBonusRankingsBySeason?: Record<number, RookieBonusRankEntry[]>;
  // 한국시리즈 우승 보상 및 포스트시즌 모기업 특별 보너스 정산 기록 (중복 지급 방지 포함)
  championshipRewardsLog?: ChampionshipRewardRecord[];
  championshipRewardSettledSeasons?: number[];
  // 트레이드로 이동된 차기 드래프트 지명권 소유권 목록
  tradedDraftPicks?: DraftPickProvenance[];
  // 선수 불만도 주 1회 자동 평가 추적 및 단장 면담 이력
  lastDissatisfactionEvalRound?: number;
  lastDissatisfactionEvalDate?: string;
  meetingHistory?: PlayerMeetingRecord[];
  // 2026 KBO 공식 시즌 시상식 중복 방지 및 시상식 확인 대기 상태
  completedAwardsSeasons?: number[];
  pendingAwardsCeremonySeason?: number | null;
  // 구단 레전드 0.5% 희귀 트레이드 출현 판정 시즌 캐시
  legendTradeBlockSeason?: number;
  legendTradeBlockPlayerIds?: string[];
  // 수석코치 선수 불만 선행 면담 보고서
  benchCoachReports?: BenchCoachMeetingReport[];
  // 10개 구단 FA 경쟁 입찰 상태
  faCompetition?: FaCompetitionState;
  // 전체 구단 영입 현황 (확정된 FA·트레이드·외국인/아시아쿼터·신인·방출선수 영입)
  leagueAcquisitions?: LeagueAcquisitionRecord[];
  /** 게임 내부 공식 날짜 (YYYY-MM-DD · 실제 PC 날짜와 완전 분리) */
  currentDate?: string;
  /** 적용된 선수 데이터베이스 버전 ('v18_recalibrated' 등) */
  databaseVersion?: string;
  /** 실제 역사 데이터로 고정되어 재시뮬레이션이 금지된 시즌 연도 목록 (예: [2026]) */
  lockedHistoricalSeasons?: number[];
  /** 공식 일정 vs 게임 예상 일정 구분 */
  scheduleSource?: 'OFFICIAL' | 'PROJECTED';
  officialScheduleMeta?: {
    importedAt: string;
    fileName: string;
    format: 'XLSX' | 'CSV' | 'JSON';
    totalGames: number;
    preservedPlayedGames: number;
  };
  /** 이미 완료된 신인 드래프트 연도 목록 (2027 신인 중복 드래프트 방지) */
  draftCompletedSeasons?: number[];
  /** 당해 시즌 중 실시하는 신인 드래프트 지명 대상 연도 (2027시즌 중 -> 2028 신인 드래프트) */
  draftClassYear?: number;
  /** 시즌·구단별 외국인/아시아쿼터 교체 횟수 추적 (공식 규정: 일반 교체 2회 + 6주 부상 대체) */
  foreignReplacementsUsedByTeam?: Record<string, { regular: number; injury: number; asiaRegular?: number }>;
  /** 시즌별 해외 스카우트 마켓 새로고침 사용 횟수 (난이도별 상한 적용) */
  foreignMarketRefreshesUsedBySeason?: Record<string, number>;
  /** 사용자 구단이 차기 오프시즌 상무 정기 선발에 사전 지원한 선수 ID 목록 */
  sangmuApplicantIds?: string[];
  /** 최근 연도 상무 정기 선발 및 만 28세 강제 현역 입대 결과 리포트 */
  lastSangmuSelectionReport?: {
    season: number;
    date: string;
    selected: {
      playerId: string;
      name: string;
      teamId: TeamId;
      position: Position;
      age: number;
      ability: number;
    }[];
    forcedActiveDuty: {
      playerId: string;
      name: string;
      teamId: TeamId;
      position: Position;
      age: number;
    }[];
    /** [패치 2026.12.16-20] 선발 단계 일정 (원서 마감 → 1차 서류 발표 → 2차 체력검정 → 최종 합격 → 입대) */
    stages?: { key: 'apply' | 'document' | 'fitness' | 'final' | 'enlist'; label: string; date: string }[];
    /** 지원자별 단계 결과 (구 세이브에는 없음) */
    applicants?: {
      playerId: string;
      name: string;
      teamId: TeamId;
      position: Position;
      age: number;
      score: number;
      summary: string;
      result: '서류 탈락' | '체력검정 불합격' | '최종 불합격' | '최종 합격';
      reason?: string;
    }[];
    documentPassCount?: number;
    /** [패치 2026.12.16-21] 선발 회차 (1차: 시즌 종료 후 심사·3월 입대 · 2차: 시즌 초 심사·5월 입대) */
    round?: 1 | 2;
  };
  /** 상무 2차(5월 입대) 선발을 마친 시즌 (중복 실행 방지) */
  sangmuSecondRoundSeason?: number;
  /** 시즌 종료 후 프랜차이즈 지수 및 보호 등급 재평가 이력 */
  franchiseReevalLog?: { season: number; date: string; summary: string }[];
  /** 마지막 자동 FA 시장 진행 게임 날짜 (중복 실행 방지) */
  lastAutoFaDate?: string;
  /** 시즌 중 주기별 이벤트 마지막 실행 경기수 구간 (2연전 개막·휴식 시리즈로 % N === 0 누락/중복 방지) */
  lastPeriodicTickBuckets?: {
    season: number;
    monthlyMvp?: number;
    leagueGm?: number;
    devRelease?: number;
  };
  /** 시즌별 리그 전체 예상치 못한 스타 각성/일시적 상승세 추적기 (기존 세이브 호환) */
  unexpectedBreakoutTracker?: LeagueBreakoutSeasonTracker;
  /** 우천 취소 후 재편성 대기 경기 목록 */
  postponedRainoutGames?: {
    originalDate: string;
    awayTeam: TeamId;
    homeTeam: TeamId;
    rescheduledDate?: string;
    completed?: boolean;
  }[];
  // 직전 경기/시리즈 시뮬레이션 전 정규시즌 구단별 순위 (순위 상승·하락 표시용)
  previousStandingsRanks?: Partial<Record<TeamId, number>>;
  // 시즌별 선수 흐름(깜짝 활약/슬럼프/후반기 반등) 초기화 완료 시즌 (재접속 시 변동 방지)
  seasonArcInitializedSeason?: number;
  // 이전 시즌 뉴스 자동 삭제가 완료된 시즌 번호 (시즌 전환 시 1회 실행 보장)
  lastNewsPrunedForSeason?: number;
  // 이벤트 애니메이션 1회 재생 완료 키 기록 (새로고침·세이브 재로딩 시 재재생 방지)
  playedAnimations?: string[];
  /** 인게임 에디터 사용 허용 여부 (새 게임 시작 시 선택 · 설정에서 확인/관리) */
  editorEnabled?: boolean;
  /** 인게임 에디터 수정 내역 기록 */
  editorHistory?: EditorChangeLogEntry[];
  /** 사용자 구단 부상 완치·1군 복귀 알림 (단장이 확인하면 비움) */
  injuryReturnNotices?: InjuryReturnNotice[];
  /** 에디터 해고 금지 모드: 시즌 평가가 낮아도 단장이 해임되지 않음 (경고·예산 삭감은 그대로) */
  gmDismissalDisabled?: boolean;
  /** 에디터: 한 시즌 MLB 포스팅 최대 인원 (미설정 시 기본 1명) */
  maxMlbPostingsPerSeason?: number;
  /** 에디터 부상 방지 모드: 경기 중 신규 부상 발생 차단 */
  editorNoInjuries?: boolean;
  /** 에디터 트레이드 무조건 수락 모드: AI 구단이 모든 유효 트레이드 제안 수락 */
  editorForceTrades?: boolean;
  /** 에디터 스카우팅 안개 해제: 전 구단/FA 선수 실제 능력치 100% 공개 */
  editorRevealAllRatings?: boolean;
  /** 인게임 에디터 원본 복구용 스냅샷 (최초 수정 전 원본 보관 · 신규 생성 선수는 null) */
  editorOriginals?: {
    players?: Record<string, Player | null>;
    overseas?: Record<string, OverseasPlayerRecord>;
    coaches?: Record<string, Coach>;
    finances?: CareerSave['finances'];
    teamLogos?: Partial<Record<TeamId, string | null>>;
    teamNames?: Partial<Record<TeamId, { name: string; shortName: string; stadium?: string } | null>>;
  };
  /** 에디터·로스터 패치에서 사용자가 변경한 구단별 커스텀 로고 이미지 URL/Data URL (상무·울산 포함) */
  customTeamLogos?: Partial<Record<FuturesTeamId, string>>;
  /** 에디터에서 사용자가 변경한 구단명·약칭·홈구장명 (10개 구단 + 창단 구단) */
  customTeamNames?: Partial<Record<TeamId, { name: string; shortName: string; stadium?: string }>>;
  /** 시즌 단위 구단 운영 투자 프로그램 (레거시 세이브 미존재 시 투자 없음) */
  clubInvestments?: ClubInvestmentState;
  /** 시즌 운영 예산 결산·배정 기록 (전 구단, 최근 6시즌) */
  seasonBudgetLedger?: SeasonBudgetRecord[];
  /** 구단별 홈 구장 리모델링 · 돔구장 신축 · 외야 담장 파크팩터 커스터마이징 상태 */
  customStadiums?: Partial<Record<TeamId, CustomStadiumState>>;
  /** 스타디움 종합 관리·관중·입장권·시설·증축·신구장 건설·구장 역사 시스템 */
  stadiumSystem?: StadiumSystemState;
  /** 리얼 스카우팅(안개) 모드에서 스카우트 정밀 파견을 완료한 타 구단/FA 선수 ID 맵 */
  scoutedPlayerIds?: Record<string, { scoutedSeason: number; accuracy: number; date: string }>;
  /** 투수·타자 1:1 피칭랩 · 히팅랩 집중 특훈 이력 (시즌당 최대 3명) */
  playerLabRecords?: PlayerLabRecord[];
  /** 우리 구단 트레이드 블록(매물 공개) 상태 */
  tradeBlock?: TradeBlockState;
  /** 젊은 투수 선발/불펜 구분 일괄 보정 적용 여부 (1회만 실행) */
  youngPitcherRoleRevision?: number;
  /** 라커룸 팀 미팅 · 단장 긴급 기자회견 이력 및 쿨다운 */
  moraleMediaLog?: MoraleMediaActionRecord[];
  lastLockerRoomMeetingKey?: string;
  lastPressConferenceKey?: string;
  /** KBO 공식 2차 드래프트 상태 (격년제 · 35인 보호선수 · 1~3R) */
  secondaryDraft?: SecondaryDraftState;
  /** KBO 공식 올스타전 (드림 vs 나눔 베스트12 · 홈런더비 · 미스터 올스타) 역대 기록 */
  allStarHistory?: AllStarGameRecord[];
  /** 리그 모드: 기존 10구단 일반 모드 vs 제11구단 나만의 구단 창단 모드 */
  leagueMode?: LeagueMode;
  /** 현재 세이브의 활성 참가 구단 목록 (일반 10구단 / 창단 11구단) */
  activeTeamIds?: TeamId[];
  /** 나만의 구단 창단(제11구단) 전체 상태 (일반 10구단 모드에서는 undefined) */
  expansion?: ExpansionState;
  /** 레거시 30인 엔트리 특례 세이브 마이그레이션 시 29인 초과 조정 필요 안내 플래그 (선수 임의 삭제 금지) */
  expansionRosterAdjustmentRequired?: boolean;
}

export type AllStarSide = '드림' | '나눔';

export interface AllStarSelectionEntry {
  slotLabel: string;
  playerId: string;
  playerName: string;
  teamId: TeamId;
  position: Position;
  side: AllStarSide;
  voteScore: number;
  statBrief: string;
}

export interface HomeRunDerbyParticipant {
  playerId: string;
  playerName: string;
  teamId: TeamId;
  side: AllStarSide;
  seasonHr: number;
  derbyHr: number;
  isChampion: boolean;
}

export interface AllStarGameRecord {
  season: number;
  date: string;
  venue: string;
  dreamScore: number;
  nanumScore: number;
  winnerSide: AllStarSide | '무승부';
  dreamBest12: AllStarSelectionEntry[];
  nanumBest12: AllStarSelectionEntry[];
  hrDerbyParticipants: HomeRunDerbyParticipant[];
  hrDerbyChampion: HomeRunDerbyParticipant;
  mrAllStar: {
    playerId: string;
    playerName: string;
    teamId: TeamId;
    side: AllStarSide;
    position: Position;
    gameLine: string;
  };
}

export type PlayerLabProgramId =
  | 'NEW_PITCH'
  | 'DRIVELINE_VELO'
  | 'COMMAND_CLINIC'
  | 'BULK_UP_POWER'
  | 'PLATE_DISCIPLINE'
  | 'CONTACT_MECHANICS'
  | 'PITCHER_STAMINA'
  | 'BATTER_STAMINA'
  | 'SPEED_BASERUNNING'
  | 'DEFENSE_DRILL';

export interface PlayerLabRecord {
  id: string;
  season: number;
  date: string;
  playerId: string;
  playerName: string;
  position: Position;
  programId: PlayerLabProgramId;
  programLabel: string;
  pitchAdded?: string;
  costBillion: number;
  resultSummary: string;
}

export type TradeBlockPreference =
  | '유망주 패키지'
  | '즉시전력 선발'
  | '필승 불펜'
  | '타선 보강'
  | '지명권 포함';

export type TradeBlockMode = '개별 매물' | '다대일 패키지';

export interface TradeBlockState {
  playerIds: string[];
  preference: TradeBlockPreference;
  /** '개별 매물'(기본): 각 선수별 개별 오퍼 모집 / '다대일 패키지': 2~4명 묶음으로 상대 핵심 1명 영입 오퍼 모집 */
  mode?: TradeBlockMode;
  updatedDate?: string;
}

export interface MoraleMediaActionRecord {
  id: string;
  season: number;
  round: number;
  date: string;
  kind: 'LOCKER_MEETING' | 'PRESS_CONFERENCE';
  actionId: string;
  title: string;
  effectSummary: string;
}

export interface SecondaryDraftPickRecord {
  round: 1 | 2 | 3;
  overall: number;
  pickingTeamId: TeamId;
  fromTeamId?: TeamId;
  playerId?: string;
  playerName?: string;
  position?: Position;
  ability?: number;
  potential?: number;
  transferFeeBillion: number;
  passed?: boolean;
}

export interface SecondaryDraftState {
  season: number;
  stage: 'PROTECT' | 'DRAFTING' | 'COMPLETED';
  draftOrder: TeamId[];
  protectedByTeam: Partial<Record<TeamId, string[]>>;
  currentRound: 1 | 2 | 3;
  currentPickIdx: number;
  picks: SecondaryDraftPickRecord[];
  lostCountByTeam: Partial<Record<TeamId, number>>;
}

export type StadiumFenceProfile =
  | '극단투수친화'
  | '투수친화'
  | '표준'
  | '타자친화'
  | '극단타자친화';

export interface CustomStadiumState {
  stadiumName: string;
  isDome: boolean;
  domeBuiltSeason?: number;
  capacity: number;
  fenceProfile: StadiumFenceProfile;
  parkFactor: number;
  lastRemodeledSeason?: number;
}

export interface BenchCoachMeetingReport {
  id: string;
  season: number;
  date: string;
  teamId: TeamId;
  benchCoachName: string;
  playerId: string;
  playerName: string;
  beforeDissatisfaction: number;
  afterDissatisfaction: number;
  delta: number;
  summary: string;
  recommendation: string;
}

export interface FaClubBid {
  teamId: TeamId;
  years: number;
  totalBillion: number;
  annualBillion: number;
  isOriginalClub: boolean;
  submittedDate: string;
  score: number;
  note: string;
  /** 자동 입찰 엔진이 제출한 입찰 여부 (사용자 구단 자동 입찰 구분용) */
  isAutoBid?: boolean;
}

export interface MlbOverseasFaOffer {
  mlbTeam: string;
  years: number;
  guaranteedUsdMillions: number;
  /** 비교용 원화 환산 규모 (억 원, $1M ≈ 13.5억 기준) */
  krwEquivalentBillion: number;
  /** KBO 구단 입찰 점수와 직접 비교되는 선수 평가 점수 */
  score: number;
  evaluationNote: string;
  submittedDate: string;
}

export interface FaMarketNegotiation {
  playerId: string;
  playerName: string;
  formerTeamId: TeamId;
  faGrade: 'A' | 'B' | 'C';
  status: '입찰중' | '단장승인대기' | '계약완료';
  bids: FaClubBid[];
  pendingWinnerTeamId?: TeamId;
  signedTeamId?: TeamId;
  signedTotalBillion?: number;
  signedYears?: number;
  closedDate?: string;
  roundCount: number;
  /** 해외 FA 자격 충족 여부 (구단 승인 없이 MLB 직접 협상 가능) */
  mlbOverseasFaEligible?: boolean;
  /** MLB 구단 해외 FA 제안 */
  mlbOffer?: MlbOverseasFaOffer;
  /** 해외 FA MLB 협상 상태 */
  mlbStatus?: '미제안' | 'MLB제안접수' | 'MLB진출확정' | 'MLB협상결렬';
  /** 해당 FA 사이클에서 MLB 스카우팅 1차 평가를 이미 완료했는지 여부 (라운드별 무한 재추첨 방지) */
  mlbEvaluated?: boolean;
  /** MLB 계약 결렬 사유 (실패 시 KBO 잔류·국내 FA 협상 지속) */
  mlbFailureReason?: string;
  /** 해외 FA로 확정된 MLB 소속팀 */
  signedMlbTeam?: string;
  /** 해외 FA MLB 보장 총액 ($M) */
  signedMlbUsdMillions?: number;
}

export interface FaCompetitionState {
  season: number;
  round: number;
  externalSigningsByTeam: Partial<Record<TeamId, number>>;
  negotiations: Record<string, FaMarketNegotiation>;
  /** 사용자 구단도 AI 9개 구단과 함께 자동 입찰에 참여할지 여부 (기본 true · 단장 최종 승인 후 체결) */
  autoBidForUserClub?: boolean;
}

export type LeagueAcquisitionCategory =
  | 'FA'
  | '트레이드'
  | '외국인·아시아쿼터'
  | '신인'
  | '방출선수 영입';

export interface LeagueAcquisitionRecord {
  id: string;
  dedupeKey: string;
  season: number;
  date: string;
  category: LeagueAcquisitionCategory;
  playerId?: string;
  playerName: string;
  position?: Position;
  previousTeamLabel: string;
  acquiringTeamId: TeamId;
  contractAmountLabel: string;
  note?: string;
}

export type ReleasedPlayerStatus = '자유계약(무적)' | '타구단 이적' | '독립리그/울산' | '은퇴';

export interface ReleasedPlayerTrackerRecord {
  id: string;
  playerId: string;
  permanentId?: string;
  playerName: string;
  age: number;
  position: Position;
  ability: number;
  releasedFromTeamId: TeamId;
  releasedDate: string;
  releasedSeason: number;
  status: ReleasedPlayerStatus;
  currentTeamLabel: string;
  statusUpdatedDate: string;
  note?: string;
}

export type RetiredCareerPath =
  | '프로야구 코치'
  | '코치 연수'
  | '고교·대학 지도자'
  | '스카우트'
  | '프런트 직원'
  | '해설위원'
  | '야구 아카데미'
  | '개인 사업'
  | '일반 은퇴';

export interface RetiredPlayerCareerRecord {
  id: string;
  playerId: string;
  permanentId?: string;
  playerName: string;
  age: number;
  position: Position;
  retiredSeason: number;
  lastTeamId: TeamId;
  careerPath: RetiredCareerPath;
  currentAffiliation: string;
  currentRoleLabel: string;
  coachId?: string;
  coachRole?: CoachRole;
  /** 코치 연수 종료 예정 시즌 (도달 시 프로야구 코치 FA 시장 자동 편입) */
  coachTrainingUntilSeason?: number;
  isMajorPlayer?: boolean;
  careerSummary: string;
  lastUpdatedSeason: number;
  historyNotes: string[];
}

export interface RookieBonusRankEntry {
  rank: number;
  season: number;
  playerName: string;
  teamId: TeamId;
  pickNotation: string;
  position: Position;
  school: string;
  signingBonusBillion: number;
  ability: number;
  potential: number;
  note?: string;
}

export interface ChampionshipRewardRecord {
  season: number;
  championTeamId: TeamId;
  runnerUpTeamId: TeamId | null;
  postseasonRewards: {
    teamId: TeamId;
    finishLabel: '한국시리즈 우승' | '한국시리즈 준우승' | '플레이오프 진출' | '준플레이오프 진출' | '와일드카드 진출';
    parentCompanyBonusBillion: number;
  }[];
  championBudgetBoostPct: number;
  specialAchievements: string[];
  ringCeremonyHeadline: string;
  settledDate: string;
}

export interface LiveAwardCandidate {
  rank: number;
  playerId: string;
  playerName: string;
  teamId: TeamId;
  position: Position;
  role: PlayerRole;
  score: number;
  statSummary: string;
  tag?: string;
  /** 정규시즌 추정 WAR */
  war?: number;
  /** 입단 연차 (신인왕 후보 표시용, 1~6년차) */
  entryYearNumber?: number;
  /** 기자단 AI 예상 득표율 (%) */
  projectedVoteSharePct?: number;
}

export interface LiveAwardRaces {
  season: number;
  gamesPlayed: number;
  mvpTop10: LiveAwardCandidate[];
  rookieTop10: LiveAwardCandidate[];
  goldenGloveByPos: {
    positionLabel: string;
    candidates: LiveAwardCandidate[];
  }[];
}

export interface MilitaryEnlistmentCandidate {
  playerId: string;
  playerName: string;
  teamId: TeamId;
  position: Position;
  age: number;
  ability: number;
  potential: number;
  status: '입대 예정' | '상무 복무중';
  expectedEnlistDate: string;
  expectedDischargeDate: string;
  note: string;
}

export interface LeaderboardEntry {
  rank: number;
  playerId: string;
  playerName: string;
  teamId: TeamId;
  value: number;
  displayValue: string;
  qualified: boolean;
  isMinimumOnly?: boolean;
  isSynthetic: boolean;
  note?: string;
}

export interface EditorFieldDiff {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface EditorChangeLogEntry {
  id: string;
  timestamp: string;
  mode: 'PREGAME' | 'INGAME';
  targetType:
    | 'PLAYER'
    | 'NEW_PLAYER'
    | 'OVERSEAS'
    | 'FINANCES'
    | 'TEAM_LOGO'
    | 'TEAM_NAME'
    | 'COACH'
    | 'TEAM_BULK'
    | 'STADIUM'
    | 'CLUB_STATUS'
    | 'DRAFT'
    | 'RETIRED_NUMBER'
    | 'PLAYER_STATS';
  targetId: string;
  targetLabel: string;
  summary: string;
  diffs: EditorFieldDiff[];
  /** Undo 복구용 직전 스냅샷 */
  prevSnapshot?: unknown;
  /** 이 수정 전에 같은 대상을 이미 고친 적이 있는지 (오래된 내역이 목록에서 빠져도 취소가 처음 수정까지 되돌리지 않도록) */
  hadEarlierEdit?: boolean;
}

export interface PreGameEditorStore {
  version: 1;
  updatedAt: string;
  playerPatches: Record<string, Player>;
  createdPlayers: Player[];
  overseasPatches: Record<string, OverseasPlayerRecord>;
  overseasReturnedToKbo?: Record<string, TeamId>;
  clubCashOverrides: Partial<Record<TeamId, number>>;
  clubBudgetCapOverrides: Partial<Record<TeamId, number>>;
  clubFacilityOverrides: Partial<Record<TeamId, Partial<ClubInvestments>>>;
  clubTicketPolicyOverrides?: Partial<Record<TeamId, TicketPricePolicy>>;
  clubKrwUnpaidOverrides?: Partial<Record<TeamId, number>>;
  clubLogoOverrides?: Partial<Record<TeamId, string>>;
  clubNameOverrides?: Partial<Record<TeamId, { name: string; shortName: string; stadium?: string }>>;
  /** 코치 이름·능력치 수정 (코치 ID 기준 · 소속 구단 및 FA 감독·코치 포함) */
  coachPatches?: Record<string, CoachEditorPatch>;
  /** 프리게임 영구결번 수정·추가·해제 목록 */
  retiredNumberActions?: PreGameRetiredNumberPatch[];
  /** 새 게임에 해고 금지 모드 적용 */
  gmDismissalDisabled?: boolean;
  /** 새 게임에 적용할 한 시즌 MLB 포스팅 최대 인원 (미설정 시 기본 1명) */
  maxMlbPostingsPerSeason?: number;
  /** 새 게임에 부상 방지 모드 적용 */
  editorNoInjuries?: boolean;
  /** 새 게임에 트레이드 무조건 수락 모드 적용 */
  editorForceTrades?: boolean;
  /** 새 게임에 능력치 완전 공개 모드 적용 */
  editorRevealAllRatings?: boolean;
  history: EditorChangeLogEntry[];
}

/** 에디터 코치 수정 내용 (구단 소속 및 FA 감독·코치 공통) */
export interface CoachEditorPatch {
  teamId: TeamId | 'FA';
  name: string;
  ability: number;
  tacticalRating?: number;
  developmentRating?: number;
  subRatings?: CoachSubRatings;
}

/** 프리게임 에디터 영구결번 수정·추가·해제 항목 */
export type PreGameRetiredNumberPatch =
  | {
      kind: 'ADD';
      teamId: TeamId;
      number: number;
      playerName: string;
      position: Position;
      retiredSeason: number;
      careerSummary: string;
    }
  | {
      kind: 'EDIT';
      teamId: TeamId;
      number: number;
      playerName: string;
      careerSummary: string;
    }
  | {
      kind: 'REMOVE';
      teamId: TeamId;
      number: number;
    };

export interface LockedGameLineupSlot {
  playerId: string;
  position: Position;
  battingOrder: number; // 1..9
}

export interface LockedGameLineupPlan {
  season: number;
  round: number;
  date: string;
  isPostseason: boolean;
  awayTeam: TeamId;
  homeTeam: TeamId;
  /** 경기 개최 구장 고유 ID (신구장 개장·임시구장 반영) */
  stadiumId?: string;
  /** 경기 개최 구장명 */
  stadiumName?: string;
  awayStarterId: string;
  homeStarterId: string;
  awayStarterUsageType: '정규선발' | '대체선발' | '임시선발' | '오프너';
  homeStarterUsageType: '정규선발' | '대체선발' | '임시선발' | '오프너';
  awayLineup: LockedGameLineupSlot[];
  homeLineup: LockedGameLineupSlot[];
}

export type UiLayoutMode = 'auto' | 'mobile' | 'desktop';

export interface AppSettings {
  theme: 'dark' | 'light';
  showDetailedColumnsByDefault: boolean;
  /** 새 게임 시작 시 인게임 에디터 기본 허용 여부 */
  editorDefaultEnabled?: boolean;
  /** 하드코어 단장용 리얼 스카우팅(안개) 모드: 타 구단·FA 선수 능력치를 추정 범위로 표시 */
  fogOfWarScouting?: boolean;
  /** 화면 효과(애니메이션) 사용 여부 (미설정 = 켜짐) */
  uiAnimations?: boolean;
  /** 화면 UI 모드: auto(화면 크기 자동 감지 · PC는 기존 UI 그대로), mobile(모바일 전용 UI), desktop(PC UI 강제) */
  uiMode?: UiLayoutMode;
}

// =============================================================================
// STADIUM MANAGEMENT & NEW STADIUM CONSTRUCTION SYSTEM
// =============================================================================

export type StadiumSubTab =
  | 'info'
  | 'attendance'
  | 'tickets'
  | 'finance'
  | 'facilities'
  | 'expansion'
  | 'construction'
  | 'history';

export type StadiumType = '개방형' | '부분지붕형' | '개폐식돔' | '돔구장';

export type StadiumTurfType = '천연잔디' | '인조잔디' | '하이브리드잔디';

export type StadiumOwnershipType =
  | '시립 위탁운영'
  | '공동 위탁운영'
  | '구단 단독운영'
  | '민자 복합운영';

export type StadiumFacilityKey =
  | 'ground'
  | 'seating'
  | 'scoreboard'
  | 'lighting'
  | 'amenities'
  | 'concessions'
  | 'lockerRoom'
  | 'indoorTraining'
  | 'weightRoom'
  | 'medicalRehab'
  | 'bullpen'
  | 'premiumSeats'
  | 'hvac';

export type TicketSeatTierKey =
  | 'general'
  | 'cheering'
  | 'outfield'
  | 'table'
  | 'premium'
  | 'vip'
  | 'skybox';

export type TicketDayContext = '평일' | '주말' | '특별경기' | '포스트시즌';

export type StadiumExpansionProjectId =
  | 'seats_1000'
  | 'seats_3000'
  | 'seats_5000'
  | 'upper_deck'
  | 'outfield_expand'
  | 'premium_seats_add'
  | 'scoreboard_replace'
  | 'roof_upgrade'
  | 'facade_remodel'
  | 'fence_reconfigure'
  | 'grand_remodel';

export interface StadiumDimensions {
  leftM: number;
  leftCenterM: number;
  centerM: number;
  rightCenterM: number;
  rightM: number;
  fenceHeightM: number;
  /** 우측 몬스터월 등 비대칭 펜스 보조 설명 */
  asymmetryNote?: string;
}

/** 100 = KBO 리그 평균 기준 세부 파크팩터 (88~114 안전 보정) */
export interface StadiumParkFactors {
  runs: number;
  hits: number;
  doubles: number;
  triples: number;
  hr: number;
  hrLhb: number;
  hrRhb: number;
}

export interface StadiumFacilityState {
  condition: number; // 1..100 상태
  grade: number; // 1..100 등급
}

export type StadiumFacilitiesMap = Record<StadiumFacilityKey, StadiumFacilityState>;

export interface TicketPricingConfig {
  /** 평일 기준 좌석 등급별 가격 (원) */
  basePricesKrw: Record<TicketSeatTierKey, number>;
  /** 경기 유형별 가격 배율 */
  contextMultipliers: Record<TicketDayContext, number>;
  /** 좌석 비율 (합계 1.0) */
  seatShares: Record<TicketSeatTierKey, number>;
}

export interface StadiumRevenueBreakdown {
  ticketsBillion: number;
  seasonTicketsBillion: number;
  concessionsBillion: number;
  merchandiseBillion: number;
  advertisingBillion: number;
  vipSkyboxBillion: number;
  namingRightsBillion: number;
  otherOpsBillion: number;
}

export interface StadiumExpenseBreakdown {
  operationsBillion: number;
  maintenanceBillion: number;
  utilitiesBillion: number;
  rentBillion: number;
  facilityUpgradesBillion: number;
  expansionRemodelBillion: number;
  newStadiumBuildBillion: number;
  loanRepaymentBillion: number;
}

export interface StadiumFinanceLedger {
  season: number;
  revenue: StadiumRevenueBreakdown;
  expense: StadiumExpenseBreakdown;
}

export interface StadiumAttendanceRecord {
  gameId: string;
  season: number;
  date: string;
  round: number;
  homeTeam: TeamId;
  awayTeam: TeamId;
  stadiumId: string;
  spectators: number;
  effectiveCapacity: number;
  maxCapacity: number;
  occupancyPct: number;
  isSellout: boolean;
  dayContext: TicketDayContext;
  weatherLabel: string;
  grossRevenueBillion: number;
  clubShareRevenueBillion: number;
}

export interface StadiumConstructionHistoryEntry {
  id: string;
  season: number;
  date: string;
  teamId: TeamId;
  projectType: '시설개선' | '증축·리모델링' | '신구장개장' | '명명권변경' | '구장이전';
  title: string;
  costBillion: number;
  summary: string;
}

export interface StadiumMilestoneEntry {
  date: string;
  season: number;
  teamId: TeamId;
  playerName?: string;
  opponentTeamId?: TeamId;
  detail: string;
}

export interface StadiumHistoryRecord {
  stadiumId: string;
  openedDate: string;
  lastGameDate?: string;
  homeTeamsHistory: { teamId: TeamId; fromSeason: number; toSeason?: number }[];
  maxSingleGameAttendance: number;
  maxAttendanceDate?: string;
  maxAttendanceMatchup?: string;
  totalCumulativeAttendance: number;
  totalSellouts: number;
  firstHit?: StadiumMilestoneEntry;
  firstHomeRun?: StadiumMilestoneEntry;
  firstWin?: StadiumMilestoneEntry;
  koreanSeriesHosted: { season: number; championTeamId?: TeamId; games: number }[];
  championshipsWonHere: { season: number; teamId: TeamId }[];
  remodelHistory: StadiumConstructionHistoryEntry[];
  relocationHistory: { date: string; season: number; teamId: TeamId; fromStadiumName: string; toStadiumName: string }[];
  namingRightsHistory: { date: string; season: number; oldName: string; newName: string; sponsorName?: string; annualBillion?: number }[];
}

export interface StadiumEntity {
  stadiumId: string;
  designId: string;
  name: string;
  officialBaseName: string;
  namingSponsor?: string | null;
  namingRightsAnnualBillion: number;
  namingRightsEndSeason?: number;
  homeTeams: TeamId[];
  city: string;
  openedYear: number;
  stadiumType: StadiumType;
  maxCapacity: number;
  /** 부지·구조상 증축 가능한 최대 수용 인원 */
  siteMaxCapacity: number;
  /** 지붕/증축 가능 구조 플래그 */
  canAddRoof: boolean;
  canExpandSeats: boolean;
  dimensions: StadiumDimensions;
  turfType: StadiumTurfType;
  ownershipType: StadiumOwnershipType;
  /** 구단 귀속 수익 배분율 (0.55 ~ 1.0) */
  clubRevenueShareRate: number;
  /** 연간 구장 임대료 (억 원) */
  annualRentBillion: number;
  /** 종합 시설 등급 (1..100) */
  facilityGrade: number;
  /** 노후도 (0=신축 ~ 100=극심 노후) */
  aging: number;
  /** 팬 만족도 (1..100) */
  fanSatisfaction: number;
  /** 증축·리모델링 완료에 따른 누적 팬 만족도 보너스 */
  expansionFanBoost?: number;
  /** 입장권 가격 정책에 따른 팬 만족도 보정치 */
  ticketPricingFanShift?: number;
  /** 연간 기본 유지비 (억 원) */
  annualMaintenanceBillion: number;
  /** 세부 파크팩터 (100=리그 평균) */
  parkFactors: StadiumParkFactors;
  /** 정적 이미지 경로 (/stadiums/...) */
  imagePath: string;
  facilities: StadiumFacilitiesMap;
  /** 구장별 확인 데이터 출처 메모 (확인 불가 항목 임의 실제표기 방지) */
  dataSourceNote: string;
  /** 현재 공사 중 좌석 제한 수 */
  constructionSeatReduction: number;
  /** 대규모 공사 중 임시 홈구장 명칭 (null이면 정상 사용) */
  temporaryVenueName?: string | null;
  isNewBuild?: boolean;
  isRetired?: boolean;
}

export interface ActiveFacilityOrExpansionWork {
  id: string;
  teamId: TeamId;
  stadiumId: string;
  kind: 'FACILITY_MAINTENANCE' | 'FACILITY_UPGRADE' | 'EXPANSION';
  facilityKey?: StadiumFacilityKey;
  expansionId?: StadiumExpansionProjectId;
  title: string;
  costBillion: number;
  startDate: string;
  totalDays: number;
  elapsedDays: number;
  status: '진행중' | '완료';
  seatReductionDuringWork: number;
  useTemporaryVenue?: boolean;
  capacityDelta?: number;
  gradeDelta?: number;
  conditionRestore?: number;
  targetFenceDimensions?: Partial<StadiumDimensions>;
  targetStadiumType?: StadiumType;
  targetDesignImage?: string;
}

export type NewStadiumWorkflowStep =
  | 'PROPOSAL'
  | 'DESIGN'
  | 'CUSTOMIZE'
  | 'FINANCIAL_REVIEW'
  | 'OWNER_APPROVAL'
  | 'MUNICIPAL_REVIEW'
  | 'FUNDING_PLAN'
  | 'FINAL_CONFIRM'
  | 'GROUNDBREAKING'
  | 'UNDER_CONSTRUCTION'
  | 'SAFETY_INSPECTION'
  | 'OPENED';

export interface NewStadiumFundingPlan {
  ownerInvestmentBillion: number;
  municipalityGrantBillion: number;
  clubCashBillion: number;
  sponsorInvestmentBillion: number;
  loanAmountBillion: number;
  loanYears: number;
  loanInterestRatePct: number;
  annualLoanPaymentBillion: number;
}

export interface NewStadiumCustomSpec {
  stadiumName: string;
  maxCapacity: number;
  stadiumType: StadiumType;
  dimensions: StadiumDimensions;
  turfType: StadiumTurfType;
  premiumSeatRatioPct: number; // 8..28
  skyboxCount: number; // 10..60
  playerFacilityGrade: number; // 70..98
  fanAmenityGrade: number; // 70..98
  designId: string;
  namingRightsSponsor: string;
  namingRightsAnnualBillion: number;
}

export interface NewStadiumProject {
  id: string;
  teamId: TeamId;
  step: NewStadiumWorkflowStep;
  isConfirmed: boolean;
  spec: NewStadiumCustomSpec;
  totalCostBillion: number;
  estimatedAnnualMaintenanceBillion: number;
  estimatedAnnualRevenueBillion: number;
  totalBuildDays: number;
  elapsedDays: number;
  startDate?: string;
  expectedCompletionDate?: string;
  completedDate?: string;
  ownerApproval?: { approved: boolean; score: number; reason: string; reviewedDate: string };
  municipalApproval?: { approved: boolean; grantBillion: number; reason: string; reviewedDate: string };
  fundingPlan: NewStadiumFundingPlan;
  createdStadiumId?: string;
}

export interface StadiumLoanObligation {
  id: string;
  teamId: TeamId;
  stadiumId: string;
  label: string;
  principalBillion: number;
  remainingBillion: number;
  annualPaymentBillion: number;
  yearsRemaining: number;
  interestRatePct: number;
}

export interface TeamStadiumOpsState {
  teamId: TeamId;
  currentStadiumId: string;
  pricing: TicketPricingConfig;
  seasonAttendanceTotal: number;
  seasonHomeGames: number;
  seasonSellouts: number;
  cumulativeAttendance: number;
  cumulativeSellouts: number;
  maxSingleGameAttendance: number;
  maxAttendanceDate?: string;
  seasonFinance: StadiumFinanceLedger;
  pastSeasonFinances: StadiumFinanceLedger[];
  recentAttendanceLogs: StadiumAttendanceRecord[];
  activeWorks: ActiveFacilityOrExpansionWork[];
  draftNewStadiumProject?: NewStadiumProject | null;
  activeNewStadiumProject?: NewStadiumProject | null;
  loans: StadiumLoanObligation[];
  /** 개장 첫 경기 마일스톤 대기 플래그 (첫 안타·첫 홈런·첫 승리 자동 기록) */
  pendingOpeningGameStadiumId?: string | null;
  /** 마지막 신구장 완공 시즌 (AI 구단 과도한 연속 신축 방지) */
  lastNewStadiumSeason?: number;
  /** 공동 구장(잠실 등) 구단별 입장권 가격 정책 팬 만족도 보정치 */
  ticketPricingFanShift?: number;
}

export interface NewStadiumOpeningEventRecord {
  id: string;
  season: number;
  date: string;
  teamId: TeamId;
  stadiumId: string;
  stadiumName: string;
  imagePath: string;
  capacity: number;
  stadiumType: StadiumType;
  ownerSpeech: string;
  legendFirstPitchName: string;
  ceremonyHeadline: string;
  firstHitNote?: string;
  firstHrNote?: string;
  firstWinNote?: string;
  openingSellout?: boolean;
  acknowledged?: boolean;
}

export interface StadiumSystemState {
  schemaVersion: number;
  lastUpdatedDate: string;
  stadiums: Record<string, StadiumEntity>;
  teamOps: Record<TeamId, TeamStadiumOpsState>;
  histories: Record<string, StadiumHistoryRecord>;
  /** 중복 정산 방지: 이미 스타디움 수익 정산이 완료된 경기 ID 목록 */
  settledGameIds: string[];
  /** 개장 축하 연출 및 기록 큐 */
  openingEvents: NewStadiumOpeningEventRecord[];
}

export type ClubInvestmentId =
  | 'FAN_SERVICE'
  | 'COMMUNITY'
  | 'MEDICAL_PLUS'
  | 'SCOUT_NETWORK'
  | 'FUTURES_SUPPORT';

export interface ClubInvestmentState {
  levels: Partial<Record<ClubInvestmentId, number>>;
  paidSeason: Partial<Record<ClubInvestmentId, { season: number; level: number }>>;
  /** 10경기 주기 효과 중복 적용 방지 키 (`시즌:경기수`) */
  lastAppliedGames?: string;
}

export interface SeasonBudgetFactor {
  label: string;
  pct: number;
}

/** 시즌 운영 예산 결산·배정 기록 (보유 현금 다년 누적 폐지 이후) */
export interface SeasonBudgetRecord {
  /** 예산이 적용되는 시즌 */
  season: number;
  /** 결산한 직전 시즌 */
  settledSeason: number;
  teamId: TeamId;
  budgetBillion: number;
  prevBudgetBillion: number;
  /** 적자 보전 차감 후 시즌 시작 가용 예산 */
  availableBillion: number;
  returnedToParentBillion: number;
  deficitBillion: number;
  deficitClawbackBillion: number;
  parentTopUpBillion: number;
  committedPayrollBillion: number;
  settledRevenueBillion: number;
  settledExpenseBillion: number;
  settledPayrollBillion?: number;
  unpaidCarriedBillion: number;
  financialScore: number;
  financialGrade: 'S' | 'A' | 'B' | 'C' | 'D';
  financialNote: string;
  factors: SeasonBudgetFactor[];
}
