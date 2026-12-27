import { legacyFnv } from './legacyNameSeeds';
import { REAL_COACH_ADDITIONS_20261213 } from './realCoachAdditions20261213';
import { EXTENDED_FA_COACHES_20261213, EXTENDED_STAFF_COACHES_20261213 } from './extendedStaffCoaches20261213';
import { CareerSave, Coach, CoachRole, CoachSubRatings, TeamId } from '../types/kbo';
import { getActiveTeamIds, TEAM_IDS } from './kboTeams';

export const COACH_ROLES: CoachRole[] = [
  '감독',
  '수석코치',
  '투수코치',
  '타격코치',
  '배터리코치',
  '수비코치',
  'QC코치',
  '3루코치',
  '주루코치',
  '트레이닝코치',
];

/** 2026.12.13-13에서 추가된 4개 보직 (공석이어도 불이익 없음) */
export const EXTENDED_COACH_ROLES: CoachRole[] = ['QC코치', '3루코치', '주루코치', '트레이닝코치'];

/** 감독·수석코치 승격 대상이 되는 보직인지 (트레이닝코치는 현장 지휘 계열이 아니므로 제외) */
export function isFieldPromotableCoachRole(role: CoachRole): boolean {
  return role !== '감독' && role !== '트레이닝코치';
}

export interface CoachRoleMeta {
  role: CoachRole;
  duties: string;
  impactNote: string;
  subRatingDefs: { key: keyof CoachSubRatings; label: string }[];
}

export const COACH_ROLE_METADATA: Record<CoachRole, CoachRoleMeta> = {
  감독: {
    role: '감독',
    duties: '라인업·투수 교체·경기 전술, 경기 운영·선수 활용',
    impactNote: '승부처 작전 성공률, 불펜 교체 타이밍, 팀 분위기 및 선수단 활용도 상승',
    subRatingDefs: [
      { key: 'tactics', label: '경기 전술' },
      { key: 'lineupMgmt', label: '라인업·선수활용' },
      { key: 'pitchingChange', label: '투수교체·불펜' },
      { key: 'leadership', label: '경기운영·리더십' },
    ],
  },
  수석코치: {
    role: '수석코치',
    duties: '감독 보좌, 선수단 관리, 코칭스태프 조율 (계약·트레이드는 단장 전권)',
    impactNote: '선수 불만 선행 면담·보고, 선수 불만도 및 팀 분위기 소폭 안정화, 감독 공석 시 대행·차기 감독 후보',
    subRatingDefs: [
      { key: 'leadership', label: '리더십' },
      { key: 'playerManagement', label: '선수 관리' },
      { key: 'tacticalUnderstanding', label: '전술 이해도' },
    ],
  },
  투수코치: {
    role: '투수코치',
    duties: '구위·제구·구종 지도, 투수 성장·컨디션 관리',
    impactNote: '투수진 탈삼진·제구력 보정, 투수 유망주 성장 가속 및 피로·컨디션 회복 강화',
    subRatingDefs: [
      { key: 'stuffCoaching', label: '구위 지도' },
      { key: 'controlCoaching', label: '제구·구종 지도' },
      { key: 'development', label: '투수 성장' },
      { key: 'conditionMgmt', label: '컨디션 관리' },
    ],
  },
  타격코치: {
    role: '타격코치',
    duties: '컨택·장타·선구안 지도, 타자 성장·슬럼프 관리',
    impactNote: '팀 타율·장타율·출루율 보정, 타자 성장 가속 및 슬럼프 타자 빠른 반등',
    subRatingDefs: [
      { key: 'contactCoaching', label: '컨택 지도' },
      { key: 'powerCoaching', label: '장타 지도' },
      { key: 'eyeCoaching', label: '선구안 지도' },
      { key: 'slumpCare', label: '성장·슬럼프 관리' },
    ],
  },
  배터리코치: {
    role: '배터리코치',
    duties: '포수 프레이밍·볼배합·도루저지·투포수 호흡 지도',
    impactNote: '상대 득점 억제, 투수진 제구 안정화 및 포수진 수비·볼배합 시너지',
    subRatingDefs: [
      { key: 'framing', label: '프레이밍·볼배합' },
      { key: 'pitchCalling', label: '투수 리드' },
      { key: 'catcherDefense', label: '도루저지·블로킹' },
      { key: 'chemistry', label: '배터리 호흡' },
    ],
  },
  수비코치: {
    role: '수비코치',
    duties: '내야·외야 수비 범위·실책 억제·주루 및 중계 플레이 지도',
    impactNote: '인플레이 타구 실점 억제, 실책 감소 및 기동력·주루 플레이 효율 강화',
    subRatingDefs: [
      { key: 'infieldDefense', label: '내야 수비' },
      { key: 'outfieldDefense', label: '외야 수비' },
      { key: 'errorReduction', label: '실책 억제' },
      { key: 'baseRunning', label: '주루·중계' },
    ],
  },
  QC코치: {
    role: 'QC코치',
    duties: '데이터 분석, 상대 전력 분석, 경기 준비와 선수 피드백',
    impactNote: '경기 준비 완성도에 따라 타격·투구 경기력 소폭 보정 (공석이면 보정 없음)',
    subRatingDefs: [
      { key: 'dataAnalysis', label: '데이터 분석' },
      { key: 'opponentScouting', label: '상대 전력 분석' },
      { key: 'gamePrep', label: '경기 준비' },
      { key: 'feedbackCoaching', label: '선수 피드백' },
    ],
  },
  '3루코치': {
    role: '3루코치',
    duties: '3루 주루 지시, 홈 쇄도 판단, 작전·사인 전달',
    impactNote: '안타 때 주자의 득점·추가 진루와 희생플라이·진루타 득점 확률 소폭 보정 (공석이면 보정 없음)',
    subRatingDefs: [
      { key: 'sendJudgment', label: '홈 쇄도 판단' },
      { key: 'advanceRunning', label: '추가 진루 유도' },
      { key: 'situationAwareness', label: '상황 판단' },
      { key: 'signExecution', label: '작전·사인 전달' },
    ],
  },
  주루코치: {
    role: '주루코치',
    duties: '1루 주루 지시, 도루·리드·스타트와 베이스 러닝 지도',
    impactNote: '도루 성공률과 1루 주자의 3루 진루 확률 소폭 보정 (공석이면 보정 없음)',
    subRatingDefs: [
      { key: 'stealCoaching', label: '도루 지도' },
      { key: 'startRead', label: '스타트·투수 동작 파악' },
      { key: 'leadCoaching', label: '리드·귀루' },
      { key: 'runningTechnique', label: '베이스 러닝' },
    ],
  },
  트레이닝코치: {
    role: '트레이닝코치',
    duties: '부상 예방, 체력·근력 강화, 피로 회복, 재활 관리',
    impactNote: '경기 중 부상 확률과 부상 기간, 일일 피로 회복량 소폭 보정 (공석이면 보정 없음)',
    subRatingDefs: [
      { key: 'injuryPrevention', label: '부상 예방' },
      { key: 'strengthTraining', label: '체력·근력 강화' },
      { key: 'fatigueRecovery', label: '피로 회복' },
      { key: 'rehabMgmt', label: '재활 관리' },
    ],
  },
};

/** 신규 보직 시드 (1·3루·QC·트레이닝코치 공통 2년 계약) */
function toExtendedStaffSeed(
  role: CoachRole,
  name: string,
  ability: number,
  careerNote: string,
  nationality?: string
): CoachSeed {
  return {
    role,
    name,
    ability,
    contractYears: 2,
    annualSalaryBillion: 0.6,
    signingBonusBillion: 0.1,
    careerNote,
    ...(nationality ? { nationality } : {}),
  };
}

export interface CoachSeed {
  role: CoachRole;
  name: string;
  ability: number;
  contractYears: number;
  annualSalaryBillion: number;
  signingBonusBillion: number;
  careerNote: string;
  nationality?: string;
  isVirtual?: boolean;
  subOverrides?: Partial<CoachSubRatings>;
}

// 2027 KBO 10개 구단 최신 실제 감독·수석·투수·타격·배터리·수비 코칭스태프 (60명 전원 실존 인물, 중복 없음)
// QC·3루·주루·트레이닝코치 40명은 extendedStaffCoaches20261213.ts에서 아래 목록 뒤에 합쳐집니다.
export const REAL_2026_TEAM_COACHES: Record<TeamId, CoachSeed[]> = {
  LG: [
    {
      role: '감독',
      name: '염경열',
      ability: 87,
      contractYears: 3,
      annualSalaryBillion: 5,
      signingBonusBillion: 3,
      careerNote: '2027 LG 트윈스 감독 · 2023·2025 통합 우승 사령탑',
    },
    {
      role: '수석코치',
      name: '김정진',
      ability: 84,
      contractYears: 2,
      annualSalaryBillion: 2.0,
      signingBonusBillion: 0.6,
      careerNote: '2027 LG 1군 수석코치 · 데이터 분석·작전 보좌 및 선수단 조율 전문가',
    },
    {
      role: '투수코치',
      name: '손현',
      ability: 83,
      contractYears: 2,
      annualSalaryBillion: 2.0,
      signingBonusBillion: 0.6,
      careerNote: '2027 LG 1군 QC·투수총괄코치 (전 키움 감독 · 전 한화 단장)',
    },
    {
      role: '타격코치',
      name: '송지문',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.5,
      signingBonusBillion: 0.5,
      careerNote: '2027 LG 1군 타격코치',
    },
    {
      role: '배터리코치',
      name: '스즈킨 후미히라',
      ability: 82,
      contractYears: 2,
      annualSalaryBillion: 1.7,
      signingBonusBillion: 0.5,
      nationality: '일본',
      careerNote: '2027 LG 1군 배터리코치 (일본 JPB 간사이 바이슨스·나고야 와이번스 출신 포수 육성 전문가)',
    },
    {
      role: '수비코치',
      name: '김일강',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.4,
      careerNote: '2027 LG 1군 QC·수비코치 (내야 시프트·실책 최소화 전문가)',
    },
  ],
  한화: [
    {
      role: '감독',
      name: '류지환',
      ability: 87,
      contractYears: 3,
      annualSalaryBillion: 5,
      signingBonusBillion: 5,
      careerNote: '2027 한화 이글스 신임 감독 (3년 20억 · 전 LG 감독/국가대표 감독)',
    },
    {
      role: '수석코치',
      name: '강인건',
      ability: 81,
      contractYears: 2,
      annualSalaryBillion: 1.9,
      signingBonusBillion: 0.5,
      careerNote: '2027 한화 1군 수석코치 (전 NC 감독 · 국가대표 배터리코치 역임)',
    },
    {
      role: '투수코치',
      name: '김광준',
      ability: 81,
      contractYears: 2,
      annualSalaryBillion: 1.8,
      signingBonusBillion: 0.5,
      careerNote: '2027 한화 1군 투수코치 (전 LG 우승 투수코치)',
    },
    {
      role: '타격코치',
      name: '김경',
      ability: 78,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.4,
      careerNote: '2027 한화 1군 타격코치 (전 KT·두산 타격코치)',
    },
    {
      role: '배터리코치',
      name: '이재완',
      ability: 78,
      contractYears: 2,
      annualSalaryBillion: 1.3,
      signingBonusBillion: 0.4,
      careerNote: '2027 한화 1군 배터리코치 (SK·SSG 왕조 주전 포수 출신)',
    },
    {
      role: '수비코치',
      name: '김우식',
      ability: 78,
      contractYears: 2,
      annualSalaryBillion: 1.2,
      signingBonusBillion: 0.3,
      careerNote: '2027 한화 1군 수비코치 (내야 수비 기본기·중계 플레이 강화)',
    },
  ],
  SSG: [
    {
      role: '감독',
      name: '이숭영',
      ability: 79,
      contractYears: 2,
      annualSalaryBillion: 3.5,
      signingBonusBillion: 1,
      careerNote: '2027 SSG 랜더스 감독',
    },
    {
      role: '수석코치',
      name: '송신용',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.8,
      signingBonusBillion: 0.5,
      careerNote: '2027 SSG 1군 수석코치 · 선수단 관리 및 투수·벤치 운영 총괄 보좌',
    },
    {
      role: '투수코치',
      name: '경헌후',
      ability: 81,
      contractYears: 2,
      annualSalaryBillion: 1.8,
      signingBonusBillion: 0.5,
      careerNote: '2027 SSG 1군 메인 투수코치',
    },
    {
      role: '타격코치',
      name: '홍세원',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.6,
      signingBonusBillion: 0.5,
      careerNote: '2027 SSG 1군 타격코치 (전 KIA 타격코치 · 공격력 재건 합류)',
    },
    {
      role: '배터리코치',
      name: '세리자워 유진',
      ability: 84,
      contractYears: 2,
      annualSalaryBillion: 1.8,
      signingBonusBillion: 0.5,
      nationality: '일본',
      careerNote: '2027 SSG 1군 배터리코치 (일본 JPB·KBO 다수 구단 포수 육성 명장)',
    },
    {
      role: '수비코치',
      name: '조동철',
      ability: 79,
      contractYears: 2,
      annualSalaryBillion: 1.3,
      signingBonusBillion: 0.4,
      careerNote: '2027 SSG 1군 메인 수비코치 (삼성 왕조 멀티 내야수 출신)',
    },
  ],
  삼성: [
    {
      role: '감독',
      name: '박진문',
      ability: 84,
      contractYears: 3,
      annualSalaryBillion: 5,
      signingBonusBillion: 2,
      careerNote: '2027 삼성 라이온즈 감독 · 2026 한국시리즈 우승 사령탑',
    },
    {
      role: '수석코치',
      name: '최일연',
      ability: 84,
      contractYears: 2,
      annualSalaryBillion: 2.0,
      signingBonusBillion: 0.5,
      careerNote: '2027 삼성 1군 수석·투수총괄코치 (대표팀·KBO 최고 권위 지도자)',
    },
    {
      role: '투수코치',
      name: '박석준',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.6,
      signingBonusBillion: 0.5,
      careerNote: '2027 삼성 1군 투수·불펜코치 (구위·불펜 운용 전담)',
    },
    {
      role: '타격코치',
      name: '무라카민 타카유킨',
      ability: 83,
      contractYears: 2,
      annualSalaryBillion: 2.0,
      signingBonusBillion: 0.6,
      nationality: '일본',
      careerNote: '2027 삼성 1군 메인 타격코치 (전 JPB 후쿠오카 팔콘스 1군 타격코치)',
    },
    {
      role: '배터리코치',
      name: '이흥준',
      ability: 79,
      contractYears: 2,
      annualSalaryBillion: 1.3,
      signingBonusBillion: 0.3,
      careerNote: '2027 삼성 1군 배터리코치 (두산·SSG 포수 출신 · 젊은 포수진 육성)',
    },
    {
      role: '수비코치',
      name: '손주일',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.4,
      careerNote: '2027 삼성 1군 수비코치 (내야 안정성·더블플레이 완성도 지도)',
    },
  ],
  NC: [
    {
      role: '감독',
      name: '이호진',
      ability: 80,
      contractYears: 3,
      annualSalaryBillion: 3,
      signingBonusBillion: 1,
      careerNote: '2027 NC 다이노스 감독',
    },
    {
      role: '수석코치',
      name: '서재준',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.7,
      signingBonusBillion: 0.4,
      careerNote: '2027 NC 1군 수석코치 · APB·대표팀 경험 기반 선수 관리·분위기 조율',
    },
    {
      role: '투수코치',
      name: '이용호',
      ability: 79,
      contractYears: 2,
      annualSalaryBillion: 1.5,
      signingBonusBillion: 0.5,
      careerNote: '2027 NC 1군 투수코치 (2026-05 QC코치에서 승격 · 전 롯데 1군 투수코치)',
    },
    {
      role: '타격코치',
      name: '조영현',
      ability: 78,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.4,
      careerNote: '2027 NC 1군 메인 타격코치',
    },
    {
      role: '배터리코치',
      name: '김상현',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.4,
      careerNote: '2027 NC 1군 배터리코치 (전 KIA 국가대표 포수·배터리코치)',
    },
    {
      role: '수비코치',
      name: '지석현',
      ability: 78,
      contractYears: 2,
      annualSalaryBillion: 1.2,
      signingBonusBillion: 0.3,
      careerNote: '2027 NC 1군 수비코치 (내야 유틸리티·안정적 풋워크 지도)',
    },
  ],
  KT: [
    {
      role: '감독',
      name: '이강찬',
      ability: 87,
      contractYears: 3,
      annualSalaryBillion: 8,
      signingBonusBillion: 10,
      careerNote: '2027 KT 위즈 감독 (3년 34억 재계약 · 2021 통합 우승·2026 정규시즌 1위)',
    },
    {
      role: '수석코치',
      name: '김태하',
      ability: 82,
      contractYears: 2,
      annualSalaryBillion: 1.9,
      signingBonusBillion: 0.5,
      careerNote: '2027 KT 1군 수석코치 · 이강찬 감독 보좌 및 투타 코칭스태프 총괄 조율',
    },
    {
      role: '투수코치',
      name: '제춘준',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.6,
      signingBonusBillion: 0.5,
      careerNote: '2027 KT 1군 투수코치',
    },
    {
      role: '타격코치',
      name: '유한진',
      ability: 79,
      contractYears: 2,
      annualSalaryBillion: 1.5,
      signingBonusBillion: 0.5,
      careerNote: '2027 KT 1군 타격코치 (KT 통합 우승 주장 출신)',
    },
    {
      role: '배터리코치',
      name: '장재종',
      ability: 79,
      contractYears: 2,
      annualSalaryBillion: 1.3,
      signingBonusBillion: 0.4,
      careerNote: '2027 KT 1군 배터리코치 (베테랑 포수 지도·볼배합 전담)',
    },
    {
      role: '수비코치',
      name: '박기현',
      ability: 81,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.4,
      careerNote: '2027 KT 1군 수비코치 (안정적 유격·키스톤 수비 조직력 구축)',
    },
  ],
  롯데: [
    {
      role: '감독',
      name: '이동우',
      ability: 82,
      contractYears: 3,
      annualSalaryBillion: 5,
      signingBonusBillion: 5,
      careerNote: '2027 롯데 자이언츠 신임 감독 (3년 20억 · 2020 NC 통합 우승 사령탑)',
    },
    {
      role: '수석코치',
      name: '허문휘',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.8,
      signingBonusBillion: 0.5,
      careerNote: '2027 롯데 1군 수석코치 겸 타격 어드바이저 (전 롯데 감독 · 키움 수석 역임)',
    },
    {
      role: '투수코치',
      name: '임경원',
      ability: 79,
      contractYears: 2,
      annualSalaryBillion: 1.5,
      signingBonusBillion: 0.4,
      careerNote: '2027 롯데 1군 메인 투수코치 (롯데 프랜차이즈 홀드왕 출신)',
    },
    {
      role: '타격코치',
      name: '이병균',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.6,
      signingBonusBillion: 0.5,
      careerNote: '2027 롯데 1군 타격코치',
    },
    {
      role: '배터리코치',
      name: '용덕하',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.4,
      careerNote: '2027 롯데 1군 배터리코치 (전 NC·두산 포수 및 배터리코치)',
    },
    {
      role: '수비코치',
      name: '김민승',
      ability: 78,
      contractYears: 2,
      annualSalaryBillion: 1.3,
      signingBonusBillion: 0.3,
      careerNote: '2027 롯데 1군 수비코치 (LG·롯데 내야 멀티 베테랑 출신)',
    },
  ],
  KIA: [
    {
      role: '감독',
      name: '이범후',
      ability: 84,
      contractYears: 3,
      annualSalaryBillion: 4.5,
      signingBonusBillion: 2,
      careerNote: '2027 KIA 타이거즈 감독 · 2024 통합 우승 사령탑',
    },
    {
      role: '수석코치',
      name: '손승준',
      ability: 81,
      contractYears: 2,
      annualSalaryBillion: 1.9,
      signingBonusBillion: 0.5,
      careerNote: '2027 KIA 1군 수석코치 (KBO 세이브왕 4회 · 선수단 신뢰·소통 강점)',
    },
    {
      role: '투수코치',
      name: '이동준',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.6,
      signingBonusBillion: 0.5,
      careerNote: '2027 KIA 1군 메인 투수코치',
    },
    {
      role: '타격코치',
      name: '김주철',
      ability: 79,
      contractYears: 2,
      annualSalaryBillion: 1.5,
      signingBonusBillion: 0.5,
      careerNote: '2027 KIA 1군 타격·QC코치',
    },
    {
      role: '배터리코치',
      name: '이해찬',
      ability: 78,
      contractYears: 2,
      annualSalaryBillion: 1.3,
      signingBonusBillion: 0.3,
      careerNote: '2027 KIA 1군 배터리코치 (KT·한화 포수 출신)',
    },
    {
      role: '수비코치',
      name: '박기민',
      ability: 79,
      contractYears: 2,
      annualSalaryBillion: 1.3,
      signingBonusBillion: 0.3,
      careerNote: '2027 KIA 1군 수비코치 (내·외야 수비 포지셔닝 전문가)',
    },
  ],
  두산: [
    {
      role: '감독',
      name: '김원현',
      ability: 83,
      contractYears: 3,
      annualSalaryBillion: 4,
      signingBonusBillion: 1.5,
      careerNote: '2027 두산 베어스 감독 (SSG 와이어 투 와이어 통합 우승 감독)',
    },
    {
      role: '수석코치',
      name: '홍원규',
      ability: 82,
      contractYears: 2,
      annualSalaryBillion: 1.9,
      signingBonusBillion: 0.5,
      careerNote: '2027 두산 1군 수석코치 (전 키움 감독 · 전략 보좌 및 선수단 조율)',
    },
    {
      role: '투수코치',
      name: '정재현',
      ability: 79,
      contractYears: 2,
      annualSalaryBillion: 1.5,
      signingBonusBillion: 0.5,
      careerNote: '2027 두산 1군 투수코치 (두산 레전드 셋업·마무리 출신)',
    },
    {
      role: '타격코치',
      name: '이진윤',
      ability: 81,
      contractYears: 2,
      annualSalaryBillion: 1.8,
      signingBonusBillion: 0.5,
      careerNote: '2027 두산 1·2군 타격 총괄코치',
    },
    {
      role: '배터리코치',
      name: '조인승',
      ability: 81,
      contractYears: 2,
      annualSalaryBillion: 1.5,
      signingBonusBillion: 0.4,
      careerNote: '2027 두산 1군 배터리코치 (앉아쏴 레전드 포수 · 도루저지/리드 지도)',
    },
    {
      role: '수비코치',
      name: '손시현',
      ability: 82,
      contractYears: 2,
      annualSalaryBillion: 1.5,
      signingBonusBillion: 0.4,
      careerNote: '2027 두산 1군 수비코치 (골든글러브 유격수 출신 내야 수비 명장)',
    },
  ],
  키움: [
    {
      role: '감독',
      name: '설종준',
      ability: 77,
      contractYears: 2,
      annualSalaryBillion: 2.5,
      signingBonusBillion: 0.5,
      careerNote: '2027 키움 히어로즈 감독',
    },
    {
      role: '수석코치',
      name: '강병석',
      ability: 79,
      contractYears: 2,
      annualSalaryBillion: 1.6,
      signingBonusBillion: 0.4,
      careerNote: '2027 키움 1군 수석코치 (전 SSG·키움 타격코치 · 젊은 선수단 밀착 관리)',
    },
    {
      role: '투수코치',
      name: '김수강',
      ability: 78,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.4,
      careerNote: '2027 키움 투수 총괄코치 (현대 왕조 다승왕 출신)',
    },
    {
      role: '타격코치',
      name: '이성연',
      ability: 78,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.4,
      careerNote: '2027 키움 1군 타격코치 (전 SSG·한화 거포 타격 지도자)',
    },
    {
      role: '배터리코치',
      name: '박도훈',
      ability: 76,
      contractYears: 2,
      annualSalaryBillion: 1.1,
      signingBonusBillion: 0.3,
      careerNote: '2027 키움 1군 배터리코치 (젊은 투수진·포수진 육성 전담)',
    },
    {
      role: '수비코치',
      name: '유재선',
      ability: 78,
      contractYears: 2,
      annualSalaryBillion: 1.2,
      signingBonusBillion: 0.3,
      careerNote: '2027 키움 1군 수비·작전·주루코치',
    },
  ],
  신생: [],
};

// v4.60.30 마스터 세이브 보존용 한화 코칭스태프 (류지환·양상민·장종현 + 배터리·수비코치)
export const HANWHA_MASTER_COACHES: CoachSeed[] = [
  {
    role: '감독',
    name: '류지환',
    ability: 87,
    contractYears: 3,
    annualSalaryBillion: 4,
    signingBonusBillion: 3,
    careerNote: '한화 이글스 감독 (마스터 v4.60.30 확정 · 전 LG 감독/국가대표 감독)',
  },
  {
    role: '수석코치',
    name: '양승준',
    ability: 82,
    contractYears: 2,
    annualSalaryBillion: 1.9,
    signingBonusBillion: 0.5,
    careerNote: '한화 1군 수석코치 · 감독 보좌·선수단 관리·코칭스태프 조율',
  },
  {
    role: '투수코치',
    name: '양상민',
    ability: 82,
    contractYears: 2,
    annualSalaryBillion: 2,
    signingBonusBillion: 1,
    careerNote: '한화 1군 투수코치 (마스터 v4.60.30 확정)',
  },
  {
    role: '타격코치',
    name: '장종현',
    ability: 81,
    contractYears: 2,
    annualSalaryBillion: 2,
    signingBonusBillion: 1,
    careerNote: '한화 1군 타격코치 (마스터 v4.60.30 확정 · KBO 레전드)',
  },
  {
    role: '배터리코치',
    name: '김정문',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.4,
    careerNote: '한화 1군 배터리코치 (허인수·최재현 배터리 호흡 및 볼배합 지도)',
  },
  {
    role: '수비코치',
    name: '김우식',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 1.2,
    signingBonusBillion: 0.3,
    careerNote: '한화 1군 수비코치 (내·외야 수비 범위 및 주루 지도)',
  },
];

// 100% 실존 인물 FA 감독·수석·투수·타격·배터리·수비 코치 풀 (가상 인물 0명)
/** 추가 명단의 연봉은 기존 FA 지도자 시세(능력치 77~79 → 1.2~1.4억)에 맞춰 산정 */
function toAdditionalCoachSeed([role, name, ability, careerNote, nationality]: (typeof REAL_COACH_ADDITIONS_20261213)[number]): CoachSeed {
  const isManager = role === '감독';
  return {
    role,
    name,
    ability,
    contractYears: 2,
    annualSalaryBillion: isManager ? 2.5 : Number((0.8 + Math.max(0, ability - 72) * 0.08).toFixed(1)),
    signingBonusBillion: isManager ? 0.5 : ability >= 76 ? 0.3 : 0.2,
    careerNote,
    ...(nationality ? { nationality } : {}),
  };
}

export const REAL_FA_COACH_SEEDS: CoachSeed[] = [
  ...REAL_COACH_ADDITIONS_20261213.map(toAdditionalCoachSeed),
  ...EXTENDED_FA_COACHES_20261213.map(([role, name, ability, careerNote, nationality]) =>
    toExtendedStaffSeed(role, name, ability, careerNote, nationality)
  ),
  // ===================== FA 감독 (10명, 실존 인물 · 현장 활동 지도자만) =====================
  {
    role: '감독',
    name: '김태현',
    ability: 85,
    contractYears: 3,
    annualSalaryBillion: 6.0,
    signingBonusBillion: 3.0,
    careerNote: 'FA · 전 두산·롯데 감독 (7년 연속 한국시리즈 진출 · 한국시리즈 3회 우승)',
  },
  {
    role: '감독',
    name: '김경민',
    ability: 84,
    contractYears: 3,
    annualSalaryBillion: 5.0,
    signingBonusBillion: 2.0,
    careerNote: 'FA · 전 두산·NC·한화 감독 (2008 베이징 올림픽 전승 금메달 사령탑)',
  },
  {
    role: '감독',
    name: '류중인',
    ability: 84,
    contractYears: 3,
    annualSalaryBillion: 4.5,
    signingBonusBillion: 2.0,
    careerNote: 'FA · 전 삼성·LG·국가대표 감독 (삼성 통합 4연패 왕조 사령탑)',
  },
  {
    role: '감독',
    name: '김기탁',
    ability: 81,
    contractYears: 2,
    annualSalaryBillion: 3.5,
    signingBonusBillion: 1.0,
    careerNote: 'FA · 전 LG·KIA 감독 (2017 KIA 타이거즈 통합 우승 사령탑)',
  },
  {
    role: '감독',
    name: '양상민',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 3.5,
    signingBonusBillion: 1.0,
    careerNote: 'FA · 전 LG·롯데 감독 · 전 한화 투수코치 (투수 육성·리빌딩 전문가)',
  },
  {
    role: '감독',
    name: '허삼용',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 3.0,
    signingBonusBillion: 0.8,
    careerNote: 'FA · 전 삼성 라이온즈 감독 (전력분석·데이터 야구 전문가)',
  },
  {
    role: '감독',
    name: '카를로즈 수베노',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 3.6,
    signingBonusBillion: 1.0,
    nationality: '베네수엘라',
    careerNote: 'FA(베네수엘라) · 전 한화 이글스 감독 · 수비 시프트·리빌딩 전문가',
  },
  {
    role: '감독',
    name: '조원욱',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 3.0,
    signingBonusBillion: 0.8,
    careerNote: 'FA · 전 롯데 자이언츠 감독 · 전 SSG 수석코치',
  },
  {
    role: '감독',
    name: '이승열',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 3.5,
    signingBonusBillion: 1.0,
    careerNote: 'FA · 전 두산 베어스 감독 (KBO 국민타자 · MVP 5회)',
  },
  {
    role: '감독',
    name: '래린 서준',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 3.2,
    signingBonusBillion: 0.8,
    nationality: '미국',
    careerNote: 'FA(미국) · 전 롯데 자이언츠 감독 · 전 현대 홈런왕 출신 육성형 감독',
  },

  // ===================== FA 수석코치 (13명, 실존 인물) =====================
  {
    role: '수석코치',
    name: '진갑영',
    ability: 83,
    contractYears: 2,
    annualSalaryBillion: 2.0,
    signingBonusBillion: 0.5,
    careerNote: 'FA · 전 KIA 수석코치 · 삼성 왕조 우승 포수 출신 베테랑 리더',
  },
  {
    role: '수석코치',
    name: '조계훈',
    ability: 83,
    contractYears: 2,
    annualSalaryBillion: 2.0,
    signingBonusBillion: 0.5,
    careerNote: 'FA · 전 삼성·LG·KIA 수석코치 및 KBO 전력강화위원장',
  },
  {
    role: '수석코치',
    name: '박종환',
    ability: 83,
    contractYears: 2,
    annualSalaryBillion: 2.0,
    signingBonusBillion: 0.5,
    careerNote: 'FA · 전 LG 감독 · 한화/두산 육성 총괄 및 수석코치 경력 베테랑',
  },
  {
    role: '수석코치',
    name: '양승준',
    ability: 82,
    contractYears: 2,
    annualSalaryBillion: 1.9,
    signingBonusBillion: 0.5,
    careerNote: 'FA · 전 한화·NC 수석코치 · 선수단 관리 및 코칭스태프 조율 베테랑',
  },
  {
    role: '수석코치',
    name: '정대훈',
    ability: 81,
    contractYears: 2,
    annualSalaryBillion: 1.8,
    signingBonusBillion: 0.5,
    careerNote: 'FA · 전 삼성 수석코치 · 베이징 올림픽 금메달 마무리 출신',
  },
  {
    role: '수석코치',
    name: '조성훈',
    ability: 81,
    contractYears: 2,
    annualSalaryBillion: 1.8,
    signingBonusBillion: 0.5,
    careerNote: 'FA · 전 두산 감독대행·수석코치 · 부드러운 소통 리더십',
  },
  {
    role: '수석코치',
    name: '김성준',
    ability: 81,
    contractYears: 2,
    annualSalaryBillion: 1.8,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 히어로즈·SK 수석코치 · 선수단 관리·전술 보좌 베테랑',
  },
  {
    role: '수석코치',
    name: '김평후',
    ability: 81,
    contractYears: 2,
    annualSalaryBillion: 1.8,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 삼성·NC·키움 수석/작전주루 총괄 · 선수단 결속력 강점',
  },
  {
    role: '수석코치',
    name: '강석철',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.7,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 롯데·두산 수석코치 · 선수단 기강 및 벤치 보좌 전문가',
  },
  {
    role: '수석코치',
    name: '최태완',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.7,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 LG·삼성 수석코치 · 철인 리더십 및 라커룸 소통 강점',
  },
  {
    role: '수석코치',
    name: '정경백',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.7,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 한화·SSG 수석코치 · 타선 운영 보좌 및 라커룸 리더십',
  },
  {
    role: '수석코치',
    name: '강성욱',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.7,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 삼성·두산 수석/배터리 참모 · 투수 교체 및 경기 운영 보좌',
  },
  {
    role: '수석코치',
    name: '전형동',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.6,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 두산·SK·NC 작전·수석코치 · 세밀한 벤치 작전 및 선수 소통 강점',
  },
  {
    role: '수석코치',
    name: '오연',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 키움 1군 수석코치 · 젊은 선수단 육성·소통 특화',
  },

  // ===================== FA 투수코치 (15명, 실존 인물) =====================
  {
    role: '투수코치',
    name: '오치아우 에이진',
    ability: 85,
    contractYears: 2,
    annualSalaryBillion: 2.3,
    signingBonusBillion: 0.6,
    nationality: '일본',
    careerNote: 'FA(일본) · 전 삼성 왕조·나고야 와이번스 투수총괄코치 (KBO 최고 외국인 투수코치 명장)',
  },
  {
    role: '투수코치',
    name: '정민찬',
    ability: 82,
    contractYears: 2,
    annualSalaryBillion: 2.0,
    signingBonusBillion: 0.5,
    careerNote: 'FA · 전 한화 투수코치/단장 · 국가대표 투수코치 (통산 161승)',
  },
  {
    role: '투수코치',
    name: '모리야머 료진',
    ability: 82,
    contractYears: 2,
    annualSalaryBillion: 1.9,
    signingBonusBillion: 0.5,
    nationality: '일본',
    careerNote: 'FA(일본) · 전 후쿠오카 팔콘스·삼성 투수 육성 총괄 지도자',
  },
  {
    role: '투수코치',
    name: '송진욱',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.7,
    signingBonusBillion: 0.5,
    careerNote: 'FA · 전 한화 1군 투수코치 (KBO 역대 최다 210승 레전드)',
  },
  {
    role: '투수코치',
    name: '최상동',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.6,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 LG·삼성 투수 총괄코치',
  },
  {
    role: '투수코치',
    name: '김상재',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.6,
    signingBonusBillion: 0.5,
    careerNote: 'FA · 전 롯데·SK 1군 메인 투수코치',
  },
  {
    role: '투수코치',
    name: '정명완',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.6,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 KT·두산 투수코치 (한국시리즈 노히트노런 레전드)',
  },
  {
    role: '투수코치',
    name: '구대승',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.6,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 한화·뉴욕 메트로스·질롱코리아 감독 (대성불패 · 좌완 투수 멘토)',
  },
  {
    role: '투수코치',
    name: '김경탁',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 NC 1군 투수코치·투수 QC코치 (LG·SK 투수 육성 전문가)',
  },
  {
    role: '투수코치',
    name: '배영서',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 KIA·롯데·두산 1군 투수코치 (2004 MVP)',
  },
  {
    role: '투수코치',
    name: '장진영',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 LG 1군 투수코치',
  },
  {
    role: '투수코치',
    name: '권명찬',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 두산·KT 투수코치',
  },
  {
    role: '투수코치',
    name: '봉중건',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 SSG 투수코치 · WBC 국가대표 좌완 에이스 출신',
  },
  {
    role: '투수코치',
    name: '정우란',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 한화 불펜코치 (KBO 투수 최다 등판 레전드)',
  },
  {
    role: '투수코치',
    name: '이상호',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 1.4,
    signingBonusBillion: 0.3,
    careerNote: 'FA · 전 LG 투수코치 (야생마 · 좌완 육성 전문가)',
  },
  {
    role: '투수코치',
    name: '조규재',
    ability: 77,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.3,
    careerNote: 'FA · 전 키움·SK 투수코치',
  },

  // ===================== FA 타격코치 (15명, 실존 인물) =====================
  {
    role: '타격코치',
    name: '이종빈',
    ability: 83,
    contractYears: 2,
    annualSalaryBillion: 2.0,
    signingBonusBillion: 0.6,
    careerNote: 'FA · 전 LG·KT·국가대표 코치 (바람의 아들 · 타격·주루 멀티 지도자)',
  },
  {
    role: '타격코치',
    name: '장종현',
    ability: 82,
    contractYears: 2,
    annualSalaryBillion: 2.0,
    signingBonusBillion: 0.8,
    careerNote: 'FA · 전 한화·롯데 1군 타격코치 (KBO 원조 거포 · MVP 2회)',
  },
  {
    role: '타격코치',
    name: '고준 고진',
    ability: 82,
    contractYears: 2,
    annualSalaryBillion: 1.9,
    signingBonusBillion: 0.5,
    nationality: '일본',
    careerNote: 'FA(일본) · 전 두산·삼성 1군 타격·수비코치 (정교한 타격 메커니즘 지도)',
  },
  {
    role: '타격코치',
    name: '박한준',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.6,
    signingBonusBillion: 0.5,
    careerNote: 'FA · 전 삼성 1군 타격코치 (16년 연속 세 자릿수 안타 레전드)',
  },
  {
    role: '타격코치',
    name: '박흥석',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.6,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 KIA·삼성·롯데 타격코치 및 수석코치',
  },
  {
    role: '타격코치',
    name: '이순찬',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.7,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 LG 감독·국가대표 타격코치 (골든글러브 5회 · 타격 분석 권위자)',
  },
  {
    role: '타격코치',
    name: '모창문',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 LG 1군 타격코치',
  },
  {
    role: '타격코치',
    name: '김민후',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.5,
    careerNote: 'FA · 전 한화·LG 타격·수비코치',
  },
  {
    role: '타격코치',
    name: '김용준',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 LG·현대 타격코치 (타격 이론·교정 전문가)',
  },
  {
    role: '타격코치',
    name: '박정건',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 두산·SSG 타격코치 (가을남자 · 클러치 장타 지도)',
  },
  {
    role: '타격코치',
    name: '임현',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 1.4,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 SSG 1군 타격코치',
  },
  {
    role: '타격코치',
    name: '심재한',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 1.4,
    signingBonusBillion: 0.3,
    careerNote: 'FA · 전 키움 타격코치 (전 KIA 타이거즈 단장)',
  },
  {
    role: '타격코치',
    name: '장성후',
    ability: 77,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.3,
    careerNote: 'FA · KBO 통산 2,100안타 정교한 좌타 지도 후보',
  },
  {
    role: '타격코치',
    name: '김태원',
    ability: 77,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.3,
    careerNote: 'FA · 전 키움 1군 타격코치',
  },
  {
    role: '타격코치',
    name: '전민서',
    ability: 77,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.3,
    careerNote: 'FA · 전 NC 1군 타격코치',
  },

  // ===================== FA 배터리코치 (10명, 실존 인물) =====================
  {
    role: '배터리코치',
    name: '박경원',
    ability: 86,
    contractYears: 2,
    annualSalaryBillion: 2.0,
    signingBonusBillion: 0.6,
    careerNote: 'FA · 전 LG·SK 배터리코치 (KBO 레전드 포수 · 볼배합·프레이밍 최고 권위)',
  },
  {
    role: '배터리코치',
    name: '나카무로 다케신',
    ability: 83,
    contractYears: 2,
    annualSalaryBillion: 1.8,
    signingBonusBillion: 0.5,
    nationality: '일본',
    careerNote: 'FA(일본) · 전 KIA·나고야 와이번스 배터리코치 (섬세한 볼배합·포수 수비 지도)',
  },
  {
    role: '배터리코치',
    name: '최기민',
    ability: 81,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 KT·롯데·국가대표 배터리코치 (투수 리드 전문가)',
  },
  {
    role: '배터리코치',
    name: '채상범',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.4,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 삼성 1군 배터리·야수총괄코치',
  },
  {
    role: '배터리코치',
    name: '김정문',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 한화·LG 1군 배터리코치',
  },
  {
    role: '배터리코치',
    name: '정상후',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.3,
    careerNote: 'FA · 전 롯데·LG 배터리코치 (강한 송구·도루저지 지도)',
  },
  {
    role: '배터리코치',
    name: '윤수경',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 1.2,
    signingBonusBillion: 0.3,
    careerNote: 'FA · 전 NC 배터리코치 (젊은 포수 볼배합·데이터 지도)',
  },
  {
    role: '배터리코치',
    name: '이도혁',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 1.2,
    signingBonusBillion: 0.3,
    careerNote: 'FA · 전 한화·NC 배터리코치',
  },
  {
    role: '배터리코치',
    name: '신경훈',
    ability: 77,
    contractYears: 2,
    annualSalaryBillion: 1.2,
    signingBonusBillion: 0.3,
    careerNote: 'FA · 전 한화 배터리코치 (베테랑 포수 육성)',
  },
  {
    role: '배터리코치',
    name: '최경찬',
    ability: 77,
    contractYears: 2,
    annualSalaryBillion: 1.2,
    signingBonusBillion: 0.3,
    careerNote: 'FA · 전 LG 1군 배터리코치',
  },

  // ===================== FA 수비코치 (10명, 실존 인물) =====================
  // (김민제 전 코치는 2026년 1월 별세로 제외 — REMOVED_REAL_COACH_NAMES 참고)
  {
    role: '3루코치',
    name: '고영문',
    ability: 81,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 두산·롯데 1군 수비·주루코치 (넓은 수비 범위·기동력 야구)',
  },
  {
    role: '3루코치',
    name: '김재준',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.4,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 2026 APBC 대표팀 작전·3루코치 (전 한화 1군 3루코치 · LG·삼성 코치)',
  },
  {
    role: '3루코치',
    name: '정수승',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.3,
    careerNote: 'FA · 전 LG·KT·두산 외야수비 및 주루코치',
  },
  {
    role: '수비코치',
    name: '문규훈',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.4,
    careerNote: 'FA · 전 롯데 1군 수비코치 (내야 수비 안정화 담당)',
  },
  {
    role: '3루코치',
    name: '진종준',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.3,
    careerNote: 'FA · 전 한화·NC 작전·주루·수비코치',
  },
  {
    role: '수비코치',
    name: '손지훈',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.3,
    careerNote: 'FA · 전 두산·SK 내야수비코치',
  },
  {
    role: '수비코치',
    name: '윤진후',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 1.2,
    signingBonusBillion: 0.3,
    careerNote: 'FA · 전 LG 1군 수비코치 (내야 기본기·핸들링 특화)',
  },
  {
    role: '주루코치',
    name: '김종후',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 1.2,
    signingBonusBillion: 0.3,
    careerNote: 'FA · 전 NC 외야수비·작전주루코치 (도루왕 출신)',
  },
  {
    role: '수비코치',
    name: '박재성',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 1.2,
    signingBonusBillion: 0.3,
    careerNote: 'FA · 전 SSG 외야수비·작전주루 및 퓨처스 감독',
  },
  {
    role: '수비코치',
    name: '권도용',
    ability: 77,
    contractYears: 2,
    annualSalaryBillion: 1.1,
    signingBonusBillion: 0.3,
    careerNote: 'FA · 전 키움 1군 수비코치 (젊은 야수진 기본기·중계 플레이 지도)',
  },
];

// 추가 실존 국내·해외 지도자 스카우팅 풀 (스카우트 요청 시 가상 인물 대신 실제 야구인 영입 후보 발굴)
export const EXTRA_REAL_SCOUT_COACH_SEEDS: CoachSeed[] = [
  {
    role: '감독',
    name: '김시재',
    ability: 82,
    contractYears: 2,
    annualSalaryBillion: 3.8,
    signingBonusBillion: 1.2,
    careerNote: '실존(한국) · 전 현대·히어로즈·롯데 감독 · KBO 통산 124승 투수 레전드',
  },
  {
    role: '감독',
    name: '유승완',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 3.0,
    signingBonusBillion: 0.8,
    careerNote: '실존(한국) · 전 한화 감독 · 경찰 야구단 초대 사령탑 (육성 명장)',
  },
  {
    role: '감독',
    name: '최원후',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 2.8,
    signingBonusBillion: 0.6,
    careerNote: '실존(한국) · 전 한화 이글스 감독 · 데이터·퓨처스 육성 전문가',
  },
  {
    role: '감독',
    name: '구리야머 히데킨',
    ability: 86,
    contractYears: 2,
    annualSalaryBillion: 5.5,
    signingBonusBillion: 2.0,
    nationality: '일본',
    careerNote: '실존(일본) · 2023 WBC 일본 우승 감독 · 전 JPB 닛폰햄 우승 사령탑',
  },
  {
    role: '수석코치',
    name: '김한서',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.7,
    signingBonusBillion: 0.4,
    careerNote: '실존(한국) · 전 삼성 감독 · 두산 수석코치 역임',
  },
  {
    role: '수석코치',
    name: '이대준',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.7,
    signingBonusBillion: 0.4,
    careerNote: '실존(한국) · 전 한화 수석코치 · KIA/SK 투수코치 역임',
  },
  {
    role: '수석코치',
    name: '김강문',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: '실존(한국) · SK·SSG 왕조 짐승 외야수 · 2022 KS MVP · NC 총괄 코디네이터',
  },
  {
    role: '투수코치',
    name: '정민탁',
    ability: 82,
    contractYears: 2,
    annualSalaryBillion: 1.8,
    signingBonusBillion: 0.5,
    careerNote: '실존(한국) · 전 한화·롯데·히어로즈 투수코치 (현대 왕조 20승 에이스)',
  },
  {
    role: '투수코치',
    name: '박명훈',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.4,
    signingBonusBillion: 0.3,
    careerNote: '실존(한국) · 전 NC·두산·LG 강속구 에이스 출신 투수 지도자',
  },
  {
    role: '투수코치',
    name: '룩 밴덴헐코',
    ability: 83,
    contractYears: 2,
    annualSalaryBillion: 2.1,
    signingBonusBillion: 0.5,
    nationality: '네덜란드',
    careerNote: '실존(네덜란드) · 전 삼성·후쿠오카 팔콘스 우승 에이스 · 바이오메카닉스 피칭 멘토',
  },
  {
    role: '투수코치',
    name: '유원성',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.3,
    careerNote: '실존(한국) · 전 한화·LG·NC 불펜 투수 출신 코치',
  },
  {
    role: '배터리코치',
    name: '김동서',
    ability: 84,
    contractYears: 2,
    annualSalaryBillion: 1.8,
    signingBonusBillion: 0.5,
    careerNote: '실존(한국) · 골든글러브 포수 7회 · 전 LG·현대·키움 레전드 포수 및 배터리 지도자',
  },
  {
    role: '배터리코치',
    name: '강귀탁',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 1.2,
    signingBonusBillion: 0.3,
    careerNote: '실존(한국) · 전 KIA·키움 배터리코치 (현대 왕조 포수 출신)',
  },
  {
    role: '배터리코치',
    name: '이준 쓰토모',
    ability: 85,
    contractYears: 2,
    annualSalaryBillion: 2.3,
    signingBonusBillion: 0.6,
    nationality: '일본',
    careerNote: '실존(일본) · 전 두산 수석코치 · JPB 사이타마 킹스·지바 웨이브스 우승 명포수·감독',
  },
];

const COACH_STYLE_MAP: Record<
  string,
  { style: NonNullable<Coach['tacticalStyle']>; specialty: NonNullable<Coach['devSpecialty']>; tactOffset?: number; devOffset?: number }
> = {
  염경열: { style: '스몰볼·기동력', specialty: '수비·주루', tactOffset: 4, devOffset: 2 },
  김경민: { style: '밸런스', specialty: '팀케미·관리', tactOffset: 3, devOffset: 1 },
  류지환: { style: '육성·데이터', specialty: '수비·주루', tactOffset: 4, devOffset: 4 },
  이숭영: { style: '빅볼·공격야구', specialty: '장타·배럴', tactOffset: 1, devOffset: 2 },
  박진문: { style: '스몰볼·기동력', specialty: '수비·주루', tactOffset: 3, devOffset: 3 },
  이호진: { style: '빅볼·공격야구', specialty: '장타·배럴', tactOffset: 1, devOffset: 3 },
  이강찬: { style: '투수전·불펜운용', specialty: '구속·구위', tactOffset: 5, devOffset: 3 },
  김태현: { style: '빅볼·공격야구', specialty: '팀케미·관리', tactOffset: 5, devOffset: 0 },
  이동우: { style: '육성·데이터', specialty: '팀케미·관리', tactOffset: 3, devOffset: 3 },
  이범후: { style: '빅볼·공격야구', specialty: '컨택·선구안', tactOffset: 3, devOffset: 3 },
  김원현: { style: '투수전·불펜운용', specialty: '제구·변화구', tactOffset: 3, devOffset: 3 },
  설종준: { style: '육성·데이터', specialty: '팀케미·관리', tactOffset: 0, devOffset: 4 },
  김인석: { style: '밸런스', specialty: '팀케미·관리', tactOffset: 4, devOffset: 3 },
  류중인: { style: '밸런스', specialty: '팀케미·관리', tactOffset: 4, devOffset: 2 },
  김성건: { style: '스몰볼·기동력', specialty: '제구·변화구', tactOffset: 5, devOffset: 3 },
  '트레우 힐먼': { style: '빅볼·공격야구', specialty: '팀케미·관리', tactOffset: 3, devOffset: 3 },
  '구리야머 히데킨': { style: '육성·데이터', specialty: '팀케미·관리', tactOffset: 5, devOffset: 4 },
  손현: { style: '투수전·불펜운용', specialty: '제구·변화구', tactOffset: 3, devOffset: 4 },
  양상민: { style: '투수전·불펜운용', specialty: '제구·변화구', tactOffset: 2, devOffset: 4 },
  최일연: { style: '투수전·불펜운용', specialty: '구속·구위', tactOffset: 2, devOffset: 5 },
  '오치아우 에이진': { style: '투수전·불펜운용', specialty: '구속·구위', tactOffset: 3, devOffset: 5 },
  '무라카민 타카유킨': { style: '빅볼·공격야구', specialty: '장타·배럴', tactOffset: 2, devOffset: 4 },
  장종현: { style: '빅볼·공격야구', specialty: '장타·배럴', tactOffset: 1, devOffset: 4 },
  이종빈: { style: '스몰볼·기동력', specialty: '수비·주루', tactOffset: 2, devOffset: 4 },
  정민찬: { style: '투수전·불펜운용', specialty: '제구·변화구', tactOffset: 2, devOffset: 4 },
  박경원: { style: '투수전·불펜운용', specialty: '배터리·프레이밍', tactOffset: 3, devOffset: 5 },
  '세리자워 유진': { style: '투수전·불펜운용', specialty: '배터리·프레이밍', tactOffset: 3, devOffset: 5 },
  '스즈킨 후미히라': { style: '투수전·불펜운용', specialty: '배터리·프레이밍', tactOffset: 2, devOffset: 4 },
  '나카무로 다케신': { style: '투수전·불펜운용', specialty: '배터리·프레이밍', tactOffset: 2, devOffset: 4 },
  '이준 쓰토모': { style: '투수전·불펜운용', specialty: '배터리·프레이밍', tactOffset: 4, devOffset: 5 },
  손시현: { style: '스몰볼·기동력', specialty: '수비·주루', tactOffset: 2, devOffset: 4 },
};

function hashSeed(str: string): number {
  const h = legacyFnv(str);
  return Math.abs(h);
}

export function buildCoachSubRatings(
  role: CoachRole,
  ability: number,
  name: string,
  overrides?: Partial<CoachSubRatings>
): CoachSubRatings {
  const h = hashSeed(`${role}-${name}`);
  const clamp = (v: number) => Math.max(58, Math.min(97, Math.round(v)));
  const off = (shift: number) => ((h >> shift) % 9) - 4; // -4..+4

  let base: CoachSubRatings;
  if (role === '감독') {
    base = {
      tactics: clamp(ability + off(0)),
      lineupMgmt: clamp(ability + off(4)),
      pitchingChange: clamp(ability + off(8)),
      leadership: clamp(ability + off(12) + 1),
    };
  } else if (role === '수석코치') {
    // 수석코치 능력치는 리더십, 선수 관리, 전술 이해도 3가지만 사용
    base = {
      leadership: clamp(ability + off(0) + 1),
      playerManagement: clamp(ability + off(4) + 1),
      tacticalUnderstanding: clamp(ability + off(8)),
    };
  } else if (role === '투수코치') {
    base = {
      stuffCoaching: clamp(ability + off(0)),
      controlCoaching: clamp(ability + off(4) + 1),
      development: clamp(ability + off(8)),
      conditionMgmt: clamp(ability + off(12)),
    };
  } else if (role === '타격코치') {
    base = {
      contactCoaching: clamp(ability + off(0) + 1),
      powerCoaching: clamp(ability + off(4)),
      eyeCoaching: clamp(ability + off(8)),
      slumpCare: clamp(ability + off(12)),
    };
  } else if (role === '배터리코치') {
    base = {
      framing: clamp(ability + off(0) + 1),
      pitchCalling: clamp(ability + off(4) + 1),
      catcherDefense: clamp(ability + off(8)),
      chemistry: clamp(ability + off(12)),
    };
  } else if (role === 'QC코치') {
    base = {
      dataAnalysis: clamp(ability + off(0) + 1),
      opponentScouting: clamp(ability + off(4)),
      gamePrep: clamp(ability + off(8)),
      feedbackCoaching: clamp(ability + off(12)),
    };
  } else if (role === '3루코치') {
    base = {
      sendJudgment: clamp(ability + off(0) + 1),
      advanceRunning: clamp(ability + off(4)),
      situationAwareness: clamp(ability + off(8)),
      signExecution: clamp(ability + off(12)),
    };
  } else if (role === '주루코치') {
    base = {
      stealCoaching: clamp(ability + off(0) + 1),
      startRead: clamp(ability + off(4)),
      leadCoaching: clamp(ability + off(8)),
      runningTechnique: clamp(ability + off(12)),
    };
  } else if (role === '트레이닝코치') {
    base = {
      injuryPrevention: clamp(ability + off(0) + 1),
      strengthTraining: clamp(ability + off(4)),
      fatigueRecovery: clamp(ability + off(8)),
      rehabMgmt: clamp(ability + off(12)),
    };
  } else {
    base = {
      infieldDefense: clamp(ability + off(0) + 1),
      outfieldDefense: clamp(ability + off(4)),
      errorReduction: clamp(ability + off(8) + 1),
      baseRunning: clamp(ability + off(12)),
    };
  }

  return overrides ? { ...base, ...overrides } : base;
}

export function toCoach(
  seed: CoachSeed,
  teamId: TeamId | 'FA',
  idSuffix: string,
  confirmed: boolean,
  isIncumbent: boolean
): Coach {
  const totalBillion = Number(
    (seed.contractYears * seed.annualSalaryBillion + seed.signingBonusBillion).toFixed(2)
  );
  const preset = COACH_STYLE_MAP[seed.name];
  const defaultStyle: NonNullable<Coach['tacticalStyle']> =
    seed.role === '투수코치' || seed.role === '배터리코치'
      ? '투수전·불펜운용'
      : seed.role === '타격코치'
      ? '빅볼·공격야구'
      : seed.role === '수비코치' || seed.role === '3루코치' || seed.role === '주루코치'
      ? '스몰볼·기동력'
      : seed.role === 'QC코치'
      ? '육성·데이터'
      : '밸런스';
  const defaultSpec: NonNullable<Coach['devSpecialty']> =
    seed.role === '투수코치'
      ? '제구·변화구'
      : seed.role === '타격코치'
      ? '컨택·선구안'
      : seed.role === '배터리코치'
      ? '배터리·프레이밍'
      : seed.role === '수비코치' || seed.role === '3루코치' || seed.role === '주루코치'
      ? '수비·주루'
      : '팀케미·관리';

  return {
    id: `coach-${idSuffix}`,
    teamId,
    role: seed.role,
    name: seed.name,
    originalSeedName: seed.name,
    ability: seed.ability,
    contractYears: seed.contractYears,
    annualSalaryBillion: seed.annualSalaryBillion,
    signingBonusBillion: seed.signingBonusBillion,
    totalBillion,
    confirmed,
    isIncumbent,
    isVirtual: false,
    nationality: seed.nationality ?? '한국',
    careerNote: seed.careerNote,
    roleSummary: COACH_ROLE_METADATA[seed.role].duties,
    tacticalStyle: preset?.style ?? defaultStyle,
    devSpecialty: preset?.specialty ?? defaultSpec,
    tacticalRating: Math.min(96, Math.max(62, seed.ability + (preset?.tactOffset ?? 0))),
    developmentRating: Math.min(96, Math.max(62, seed.ability + (preset?.devOffset ?? 1))),
    subRatings: buildCoachSubRatings(seed.role, seed.ability, seed.name, seed.subOverrides),
  };
}

/**
 * 실존 국내·해외 야구 지도자 추가 스카우팅 (가상 인물 미생성 · 실제 야구인 풀에서만 발굴)
 */
export function scoutAdditionalRealCoaches(
  seedNum: number,
  existingNames: Set<string>,
  count = 6
): Coach[] {
  const allRealPool: CoachSeed[] = [
    ...EXTRA_REAL_SCOUT_COACH_SEEDS,
    ...REAL_FA_COACH_SEEDS,
  ];
  const available = allRealPool.filter((s) => !existingNames.has(s.name));
  if (available.length === 0) return [];

  // 해외 실존 명장과 국내 실존 레전드를 균형 있게 우선 발굴하고 능력치 내림차순 정렬
  const intl = available.filter((s) => s.nationality && s.nationality !== '한국');
  const dom = available.filter((s) => !s.nationality || s.nationality === '한국');
  const ordered: CoachSeed[] = [];
  let iIdx = Math.abs(seedNum) % Math.max(1, intl.length);
  let dIdx = Math.abs(seedNum) % Math.max(1, dom.length);
  const pickedNames = new Set<string>();

  while (ordered.length < count && pickedNames.size < available.length) {
    if (intl.length > 0 && ordered.length % 3 === 0) {
      const c = intl[iIdx % intl.length];
      iIdx++;
      if (!pickedNames.has(c.name)) {
        pickedNames.add(c.name);
        ordered.push(c);
        continue;
      }
    }
    if (dom.length > 0) {
      const c = dom[dIdx % dom.length];
      dIdx++;
      if (!pickedNames.has(c.name)) {
        pickedNames.add(c.name);
        ordered.push(c);
        continue;
      }
    }
    const fallback = available.find((s) => !pickedNames.has(s.name));
    if (!fallback) break;
    pickedNames.add(fallback.name);
    ordered.push(fallback);
  }

  return ordered
    .sort((a, b) => b.ability - a.ability || a.name.localeCompare(b.name, 'ko'))
    .map((seed, idx) => {
      existingNames.add(seed.name);
      return toCoach(seed, 'FA', `real-scout-${seedNum}-${idx}-${seed.name}`, false, false);
    });
}

/**
 * 하위 호환 별칭 (기존 가상 코치 생성 대신 100% 실존 인물 추가 스카우트로 동작)
 */
export function generateFreshVirtualCoaches(
  seedNum: number,
  existingNames: Set<string>,
  count = COACH_ROLES.length
): Coach[] {
  return scoutAdditionalRealCoaches(seedNum, existingNames, count);
}

export function buildInitialCoachesForMode(isPreservedMaster: boolean): {
  coaches: Record<TeamId, Coach[]>;
  faCoaches: Coach[];
} {
  const coaches: Record<TeamId, Coach[]> = {} as never;
  const activeNames = new Set<string>();

  for (const tid of TEAM_IDS) {
    const seeds =
      tid === '한화' && isPreservedMaster ? HANWHA_MASTER_COACHES : REAL_2026_TEAM_COACHES[tid];
    coaches[tid] = seeds.map((seed, idx) => {
      activeNames.add(seed.name);
      return toCoach(seed, tid, `${tid}-${seed.role}-${idx}`, true, true);
    });
  }

  // Exclude anyone already actively employed on one of the 10 teams so no person is duplicated
  const faCoaches: Coach[] = REAL_FA_COACH_SEEDS.filter((seed) => !activeNames.has(seed.name))
    .map((seed, idx) => toCoach(seed, 'FA', `fa-${seed.role}-${idx}-${seed.name}`, false, false))
    .sort((a, b) => b.ability - a.ability || a.name.localeCompare(b.name, 'ko'));

  return { coaches, faCoaches };
}

/**
 * 실존 인물 지도자 중 별세 또는 지도자 활동에서 완전히 물러나 지도자 풀에서 제외한 인물.
 * 기존 세이브를 불러올 때 FA 지도자 시장에서 제거되고, 구단에 고용되어 있으면
 * 같은 보직의 실존 FA 지도자로 자동 교체됩니다. (가상 코치 정리와 같은 경로)
 */
export const REMOVED_REAL_COACH_NAMES: ReadonlySet<string> = new Set<string>([
  '김민제', // 전 롯데 드림팀 총괄코치 · 2026년 1월 14일 별세
  // 2026-12 사용자 요청: 현장 지도자로 활동하지 않는 인물 제외 (고령 원로 · 방송/예능 · 야구계 이탈 · 근황 미확인 외국인)
  '김인석',
  '김성건',
  '트레우 힐먼',
  '멧 윌리엄즈',
  '스쿳 쿨버',
  '양준현',
  '박용태',
  '이대후',
  '김태규',
  '정근욱',
  '이택건',
  '정수건',
  '김종군', // 2026-12-26 사용자 요청
]);

/** 로스터 패치로 원래 이름이 되돌아온 세이브에서도 제외되도록 이름 해시로 비교 (패치 이름도 같은 값이 나옴) */
const REMOVED_MANAGER_NAME_HASHES: ReadonlySet<number> = new Set([legacyFnv('감독-김종군')]);

function isPurgedCoach(c: Coach): boolean {
  // 게임 내 은퇴 선수 출신 코치(동명이인)는 이름만으로 제거하지 않음
  const nameRemoved =
    (REMOVED_REAL_COACH_NAMES.has(c.name) || REMOVED_MANAGER_NAME_HASHES.has(legacyFnv(`감독-${c.name}`))) &&
    !c.formerPlayerPermanentId;
  return Boolean(c.isVirtual) || (c.careerNote ?? '').startsWith('가상(') || nameRemoved;
}

/**
 * 기존 세이브의 가상 감독/코치 및 제외 대상 실존 지도자 제거, 최신 실존 FA 지도자 풀 자동 보충
 */
/**
 * 실제 구단 발표로 바뀐 1군 보직 (기존 세이브에도 반영).
 * - 사용자 구단은 직접 운영 중인 스태프이므로 건드리지 않음
 * - 개막 전부터 그대로 남아 있는 원래 코치(isIncumbent)만 교체
 */
const REAL_STAFF_ROLE_UPDATES: readonly { teamId: TeamId; role: CoachRole; fromName: string; toName: string }[] = [
  // NC 2026-05-26 보직 개편: 김경탁 1군 투수코치 → 투수 QC, 이용호 QC → 1군 투수코치
  { teamId: 'NC', role: '투수코치', fromName: '김경탁', toName: '이용호' },
];

function applyRealStaffRoleUpdatesInPlace(career: CareerSave): void {
  const allNames = () =>
    new Set(getActiveTeamIds(career).flatMap((tid) => (career.coaches[tid] ?? []).map((c) => c.name)));
  for (const u of REAL_STAFF_ROLE_UPDATES) {
    if (career.playerTeamId === u.teamId) continue;
    const staff = career.coaches[u.teamId];
    if (!staff) continue;
    const idx = staff.findIndex((c) => c.role === u.role && c.name === u.fromName && c.isIncumbent);
    if (idx < 0 || allNames().has(u.toName)) continue;
    const newSeed = REAL_2026_TEAM_COACHES[u.teamId]?.find((s) => s.role === u.role && s.name === u.toName);
    if (!newSeed) continue;
    const old = staff[idx];
    // 같은 슬롯 id 유지 (coach- 접두어는 toCoach가 다시 붙임)
    staff[idx] = toCoach(newSeed, u.teamId, old.id.replace(/^coach-/, ''), true, true);
    career.faCoaches = (career.faCoaches ?? []).filter((c) => c.name !== u.toName);
    const oldSeed = REAL_FA_COACH_SEEDS.find((s) => s.name === u.fromName);
    if (oldSeed && !career.faCoaches.some((c) => c.name === u.fromName)) {
      career.faCoaches.push(toCoach(oldSeed, 'FA', `fa-real-${oldSeed.role}-${oldSeed.name}`, false, false));
    }
  }
}

/**
 * 실제 직함이 3루·1루 코치인 FA 지도자의 보직 정정 (2026.12.14-7, 기존 세이브에도 반영).
 * FA 시장에 원래 이력 그대로 남아 있는 인물만 바꾸고, 구단에 고용된 코치는 건드리지 않음
 */
const FA_ROLE_CORRECTIONS: readonly { name: string; from: CoachRole; oldNote: string }[] = [
  { name: '김재준', from: '수비코치', oldNote: 'FA · 전 LG·삼성 내야수비·작전주루코치' },
  { name: '전상준', from: '수비코치', oldNote: '실존 · 2027 한화 퓨처스 1루·외야 수비코치 (전 NC 코치)' },
];

function applyFaRoleCorrectionsInPlace(career: CareerSave): void {
  career.faCoaches = (career.faCoaches ?? []).map((c) => {
    const fix = FA_ROLE_CORRECTIONS.find((f) => f.name === c.name && f.from === c.role && f.oldNote === c.careerNote);
    const seed = fix && REAL_FA_COACH_SEEDS.find((s) => s.name === c.name);
    if (!seed) return c;
    // 능력치·요구 조건은 세이브 값을 유지하고 보직과 세부 능력만 새 보직에 맞춤
    const base = toCoach({ ...seed, ability: c.ability }, 'FA', c.id, false, false);
    return {
      ...base,
      contractYears: c.contractYears,
      annualSalaryBillion: c.annualSalaryBillion,
      signingBonusBillion: c.signingBonusBillion,
      totalBillion: c.totalBillion,
    };
  });
}

let cachedSeedLookup: {
  allKnownSeedNames: Set<string>;
  uniqueNoteToSeedName: Map<string, string>;
} | null = null;

function getCoachSeedLookup() {
  if (cachedSeedLookup) return cachedSeedLookup;
  const allKnownSeedNames = new Set<string>();
  const noteToNames = new Map<string, Set<string>>();

  const register = (seed: CoachSeed) => {
    allKnownSeedNames.add(seed.name);
    const note = seed.careerNote?.trim();
    if (note) {
      let set = noteToNames.get(note);
      if (!set) {
        set = new Set<string>();
        noteToNames.set(note, set);
      }
      set.add(seed.name);
    }
  };

  for (const tid of TEAM_IDS) {
    for (const s of REAL_2026_TEAM_COACHES[tid] ?? []) register(s);
  }
  for (const s of HANWHA_MASTER_COACHES) register(s);
  for (const s of REAL_FA_COACH_SEEDS) register(s);
  for (const s of EXTRA_REAL_SCOUT_COACH_SEEDS) register(s);

  const uniqueNoteToSeedName = new Map<string, string>();
  for (const [note, names] of noteToNames.entries()) {
    if (names.size === 1) {
      uniqueNoteToSeedName.set(note, [...names][0]);
    }
  }
  cachedSeedLookup = { allKnownSeedNames, uniqueNoteToSeedName };
  return cachedSeedLookup;
}

/** 게임 기본 데이터에 있는 감독·코치의 원래 이름인지 */
export function isKnownCoachSeedName(name: string | undefined): boolean {
  return Boolean(name) && getCoachSeedLookup().allKnownSeedNames.has(name!.normalize('NFC').trim());
}

/**
 * 코치의 원본 시드 지도자명을 역추적합니다.
 * - 에디터(프리게임/인게임)나 로스터 패치로 이름이 변경된 코치가 FA 풀에 원본 이름으로 중복 복제되는 것을 차단합니다.
 */
export function resolveOriginalCoachSeedName(coach: Coach, career?: CareerSave): string | null {
  if (coach.originalSeedName) return coach.originalSeedName;

  const editorOrig = career?.editorOriginals?.coaches?.[coach.id];
  if (editorOrig?.name) return editorOrig.name;

  if (career?.editorHistory && career.editorHistory.length > 0) {
    for (let i = career.editorHistory.length - 1; i >= 0; i -= 1) {
      const entry = career.editorHistory[i];
      if (entry.targetType === 'COACH' && entry.targetId === coach.id) {
        const prev = entry.prevSnapshot as { name?: string } | undefined;
        if (prev?.name) return prev.name;
      }
    }
  }

  // 1) 초기 구단 슬롯 ID: coach-{teamId}-{role}-{idx}
  const slotMatch = /^coach-([^-]+)-([^-]+)-(\d+)$/.exec(coach.id);
  if (slotMatch) {
    const [, rawTid, rawRole, rawIdx] = slotMatch;
    const idx = Number(rawIdx);
    const tid = rawTid as TeamId;
    const teamSeeds = REAL_2026_TEAM_COACHES[tid];
    const seed = teamSeeds?.[idx];
    if (seed && seed.role === rawRole) return seed.name;
    if (tid === '한화') {
      const masterSeed = HANWHA_MASTER_COACHES[idx];
      if (masterSeed && masterSeed.role === rawRole) return masterSeed.name;
    }
  }

  // 2) 마이그레이션 슬롯 ID: coach-{teamId}-{role}-migrated
  const migMatch = /^coach-([^-]+)-([^-]+)-migrated$/.exec(coach.id);
  if (migMatch) {
    const [, rawTid, rawRole] = migMatch;
    const seed = REAL_2026_TEAM_COACHES[rawTid as TeamId]?.find((s) => s.role === rawRole);
    if (seed) return seed.name;
  }

  const { allKnownSeedNames, uniqueNoteToSeedName } = getCoachSeedLookup();

  // 3) FA/스카우트/마이그레이션 ID 끝자리 -{seed.name}
  const lastDash = coach.id.lastIndexOf('-');
  if (lastDash >= 0 && lastDash < coach.id.length - 1) {
    const tail = coach.id.slice(lastDash + 1);
    if (allKnownSeedNames.has(tail)) return tail;
  }

  // 4) 고유 이력(careerNote) 지문 일치 (프리게임 에디터 수정 후 타 구단 이적 등에도 추적)
  const note = coach.careerNote?.trim();
  if (note) {
    const byNote = uniqueNoteToSeedName.get(note);
    if (byNote) return byNote;
  }

  return allKnownSeedNames.has(coach.name) ? coach.name : null;
}

/**
 * 현재 리그(구단 소속 및 선택적으로 FA 시장)에 이미 등록된 모든 코치의
 * 현재 이름과 원본 시드 이름을 모두 수집합니다.
 */
export function collectOccupiedRealCoachSeedNames(
  career: CareerSave,
  options?: { includeFa?: boolean; extraCoaches?: Coach[] }
): Set<string> {
  const includeFa = options?.includeFa ?? true;
  const occupied = new Set<string>();
  const activeTeams = getActiveTeamIds(career);
  const presentIds = new Set<string>();

  const registerCoach = (c: Coach) => {
    presentIds.add(c.id);
    if (c.name) occupied.add(c.name);
    const orig = resolveOriginalCoachSeedName(c, career);
    if (orig) occupied.add(orig);
  };

  for (const tid of activeTeams) {
    for (const c of career.coaches?.[tid] ?? []) {
      if (!isPurgedCoach(c)) registerCoach(c);
    }
  }
  if (includeFa) {
    for (const c of career.faCoaches ?? []) {
      if (!isPurgedCoach(c)) registerCoach(c);
    }
  }
  for (const c of options?.extraCoaches ?? []) {
    if (!isPurgedCoach(c)) registerCoach(c);
  }
  for (const [cid, orig] of Object.entries(career.editorOriginals?.coaches ?? {})) {
    if (orig?.name && presentIds.has(cid)) {
      occupied.add(orig.name);
    }
  }

  return occupied;
}

export function purgeVirtualCoachesAndBackfillRealInPlace(career: CareerSave): void {
  if (!career.coaches) return;
  if (!Array.isArray(career.faCoaches)) {
    career.faCoaches = [];
  }

  // 0. 실제 발표된 1군 보직 변경 반영 (NC 투수코치 등)
  applyRealStaffRoleUpdatesInPlace(career);
  applyFaRoleCorrectionsInPlace(career);

  // 1. FA 시장에서 가상 감독·코치 및 제외 대상(별세·은퇴) 지도자 전면 제거
  career.faCoaches = career.faCoaches.filter((c) => !isPurgedCoach(c));

  const activeTeams = getActiveTeamIds(career);

  // 1-1. 기존 세이브의 모든 코치에 원본 시드명(originalSeedName) 영구 보존
  for (const tid of activeTeams) {
    for (const c of career.coaches[tid] ?? []) {
      if (!c.originalSeedName) {
        const resolved = resolveOriginalCoachSeedName(c, career);
        if (resolved) c.originalSeedName = resolved;
      }
    }
  }
  for (const c of career.faCoaches) {
    if (!c.originalSeedName) {
      const resolved = resolveOriginalCoachSeedName(c, career);
      if (resolved) c.originalSeedName = resolved;
    }
  }

  // 2. 현역 구단(10구단 + 11구단 창단 시 신생 포함)에 남아 있는 레거시 가상 감독/코치도 동일 보직 실존 FA 지도자로 자동 교체
  const activeRealNames = collectOccupiedRealCoachSeedNames(career, { includeFa: false });

  // 소속 코치(에디터로 이름이 변경된 코치 포함)와 동일 인물(원본 시드명 일치)이 FA 풀에 중복 복제되어 있는 경우 즉시 정리
  const activeSeedNames = new Set(
    activeTeams.flatMap((tid) =>
      (career.coaches[tid] ?? []).map((c) => resolveOriginalCoachSeedName(c, career) ?? c.name)
    )
  );
  career.faCoaches = career.faCoaches.filter((c) => {
    const seedName = resolveOriginalCoachSeedName(c, career);
    // 이름을 바꾼 FA 코치는 구단 코치와 새 이름이 같아도 다른 사람이므로 원본 인물로만 비교
    if (seedName && seedName !== c.name) return !activeSeedNames.has(seedName);
    if (activeRealNames.has(c.name)) return false;
    if (seedName && activeRealNames.has(seedName)) return false;
    return true;
  });

  // FA 풀 내부에서도 동일 원본 시드 인물 중복 제거 (사용자 수정본 우선 유지, 자동 보충 복제본 제거)
  const seenFaSeedKeys = new Map<string, number>();
  const dedupedFa: Coach[] = [];
  for (const c of career.faCoaches) {
    const key = resolveOriginalCoachSeedName(c, career) ?? c.name;
    const prevIdx = seenFaSeedKeys.get(key);
    if (prevIdx === undefined) {
      seenFaSeedKeys.set(key, dedupedFa.length);
      dedupedFa.push(c);
    } else {
      const prev = dedupedFa[prevIdx];
      const prevIsBackfill = prev.id.startsWith('coach-fa-real-');
      const curIsBackfill = c.id.startsWith('coach-fa-real-');
      if (prevIsBackfill && !curIsBackfill) {
        dedupedFa[prevIdx] = c;
      }
    }
  }
  career.faCoaches = dedupedFa;

  const allRealPool: CoachSeed[] = [...REAL_FA_COACH_SEEDS, ...EXTRA_REAL_SCOUT_COACH_SEEDS];

  for (const tid of activeTeams) {
    const staff = career.coaches[tid] ?? [];
    for (let i = 0; i < staff.length; i++) {
      const c = staff[i];
      if (!isPurgedCoach(c)) continue;

      const faCandidate: Coach | undefined = career.faCoaches
        .filter((fc) => {
          if (fc.role !== c.role) return false;
          if (activeRealNames.has(fc.name)) return false;
          const seedName = resolveOriginalCoachSeedName(fc, career);
          return !seedName || !activeRealNames.has(seedName);
        })
        .sort((a, b) => b.ability - a.ability)[0];

      if (faCandidate) {
        career.faCoaches = career.faCoaches.filter((fc) => fc.id !== faCandidate.id);
        staff[i] = {
          ...faCandidate,
          teamId: tid,
          confirmed: true,
          isIncumbent: false,
          isVirtual: false,
        };
        activeRealNames.add(faCandidate.name);
        const orig = resolveOriginalCoachSeedName(faCandidate, career);
        if (orig) activeRealNames.add(orig);
      } else {
        const seedCandidate = allRealPool
          .filter((s) => s.role === c.role && !activeRealNames.has(s.name))
          .sort((a, b) => b.ability - a.ability)[0];
        if (seedCandidate) {
          staff[i] = toCoach(seedCandidate, tid, `${tid}-real-migrated-${seedCandidate.name}`, true, false);
          activeRealNames.add(seedCandidate.name);
        }
      }
    }
  }

  // 3. 미등록 실존 FA 지도자 시드 보충 후 능력치 내림차순 정렬
  // (로스터 패치·프리게임/인게임 에디터로 이름이 변경된 기존 코치가 소속 또는 FA에 이미 존재하면 원본 시드를 중복 재주입하지 않음)
  const occupiedAllNames = collectOccupiedRealCoachSeedNames(career, { includeFa: true });
  const existingFaIds = career.faCoaches.map((c) => c.id);
  const activeCoachIds = activeTeams.flatMap((tid) => (career.coaches[tid] ?? []).map((c) => c.id));
  for (const seed of REAL_FA_COACH_SEEDS) {
    if (occupiedAllNames.has(seed.name)) continue;
    const suffix = `-${seed.name}`;
    if (
      existingFaIds.some((id) => id.endsWith(suffix)) ||
      activeCoachIds.some((id) => id.endsWith(suffix))
    ) {
      continue;
    }
    career.faCoaches.push(toCoach(seed, 'FA', `fa-real-${seed.role}-${seed.name}`, false, false));
    occupiedAllNames.add(seed.name);
  }

  career.faCoaches.sort((a, b) => b.ability - a.ability || a.name.localeCompare(b.name, 'ko'));
}

// 신규 4보직(QC·3루·주루·트레이닝) 시드를 구단 명단 뒤에 합침
for (const tid of TEAM_IDS) {
  const extra = EXTENDED_STAFF_COACHES_20261213.filter(([t]) => t === tid).map(
    ([, role, name, ability, careerNote, nationality]) => toExtendedStaffSeed(role, name, ability, careerNote, nationality)
  );
  REAL_2026_TEAM_COACHES[tid].push(...extra);
  if (tid === '한화') HANWHA_MASTER_COACHES.push(...extra.map((s) => ({ ...s })));
}

/**
 * 기존 세이브(신규 4보직이 리그 전체에 한 명도 없는 세이브)에만 한 번 보충.
 * - 기존 코치·계약·공석은 건드리지 않고 신규 보직만 추가
 * - 이미 다른 구단·보직에서 일하는 인물은 복제하지 않고, 같은 보직의 FA 지도자로 대신 채움
 * - 보충 후 해임·이적으로 비운 자리는 다시 채우지 않음
 */
export function ensureExtendedCoachRolesInPlace(career: CareerSave): void {
  if (!career.coaches) return;
  const activeTeams = getActiveTeamIds(career);
  const isExt = (role: CoachRole) => EXTENDED_COACH_ROLES.includes(role);
  if (activeTeams.some((tid) => (career.coaches[tid] ?? []).some((c) => isExt(c.role)))) return;
  if (!activeTeams.some((tid) => (career.coaches[tid] ?? []).length > 0)) return;

  // 실제 보직 변경(NC 김경탁 등)을 먼저 반영해야 같은 인물이 새 보직으로 올 수 있음
  applyRealStaffRoleUpdatesInPlace(career);

  const activeNames = collectOccupiedRealCoachSeedNames(career, { includeFa: false });
  let fa: Coach[] = Array.isArray(career.faCoaches) ? career.faCoaches : [];

  // 예전에는 수비코치 등으로 묶여 있던 FA 주루·작전·QC 지도자를 실제 보직으로 정리
  const faSeedByName = new Map(REAL_FA_COACH_SEEDS.filter((s) => isExt(s.role)).map((s) => [s.name, s]));
  fa = fa.map((c) => {
    const seed = faSeedByName.get(c.name);
    if (!seed || c.role === '감독' || c.role === '수석코치' || c.formerPlayerPermanentId) return c;
    return {
      ...c,
      role: seed.role,
      roleSummary: COACH_ROLE_METADATA[seed.role].duties,
      subRatings: buildCoachSubRatings(seed.role, c.ability, c.name),
    };
  });

  const assigned: { tid: TeamId; coach: Coach }[] = [];
  const vacant: { tid: TeamId; role: CoachRole }[] = [];
  for (const tid of activeTeams) {
    for (const role of EXTENDED_COACH_ROLES) {
      const seed = REAL_2026_TEAM_COACHES[tid]?.find((s) => s.role === role);
      if (!seed || activeNames.has(seed.name)) {
        vacant.push({ tid, role });
        continue;
      }
      activeNames.add(seed.name);
      const coach = toCoach(seed, tid, `${tid}-${role}-migrated`, true, true);
      // FA 시장에 있던 인물이면 세이브의 능력치를 유지
      const known = fa.find((c) => c.name === seed.name);
      if (known) {
        coach.ability = known.ability;
        coach.subRatings = buildCoachSubRatings(role, known.ability, known.name);
      }
      assigned.push({ tid, coach });
    }
  }
  fa = fa.filter((c) => !activeNames.has(c.name));
  for (const { tid, role } of vacant) {
    const pick = fa.filter((c) => c.role === role).sort((a, b) => b.ability - a.ability)[0];
    if (pick) {
      fa = fa.filter((c) => c.id !== pick.id);
      activeNames.add(pick.name);
      assigned.push({ tid, coach: { ...pick, teamId: tid, confirmed: true, isIncumbent: true } });
      continue;
    }
    const seed = REAL_FA_COACH_SEEDS.filter((s) => s.role === role && !activeNames.has(s.name)).sort(
      (a, b) => b.ability - a.ability
    )[0];
    if (!seed) continue;
    activeNames.add(seed.name);
    assigned.push({ tid, coach: toCoach(seed, tid, `${tid}-${role}-migrated`, true, true) });
  }
  for (const { tid, coach } of assigned) {
    career.coaches[tid] = [...(career.coaches[tid] ?? []), coach];
  }
  for (const tid of activeTeams) {
    if (career.coaches[tid]) {
      career.coaches[tid] = [...career.coaches[tid]].sort(
        (a, b) => COACH_ROLES.indexOf(a.role) - COACH_ROLES.indexOf(b.role)
      );
    }
  }
  career.faCoaches = fa;
}

/**
 * 기존 세이브 호환 마이그레이션:
 * - 기존 5보직 코치, 계약, 기록은 일절 건드리지 않고, 수석코치가 없는 구단에만 수석코치 보충
 * - 가상 코치는 정리하고 실존 FA 코치 풀을 보충 (능력치 내림차순 유지)
 */
export function ensureBenchCoachesInPlace(career: CareerSave): void {
  if (!career.coaches) return;
  const activeTeams = getActiveTeamIds(career);
  const activeNames = collectOccupiedRealCoachSeedNames(career, { includeFa: false });
  // 구 5보직 세이브(10구단 모두 수석코치 미보유) 마이그레이션에만 원본 시드 보충 —
  // 이미 수석코치 시스템이 활성화된 세이브에서 해임·교체로 비워진 슬롯에 시드를 강제 부활시키지 않음
  const isLegacyPreBenchSave = TEAM_IDS.every(
    (tid) => !(career.coaches[tid] ?? []).some((c) => c.role === '수석코치')
  );

  for (const tid of activeTeams) {
    const list = career.coaches[tid] ?? [];
    // 이미 수석코치가 있으면 3개 전용 능력치만 안전 보정하고 기존 코치 유지
    const existingBench = list.find((c) => c.role === '수석코치');
    if (existingBench) {
      if (
        !existingBench.subRatings ||
        typeof existingBench.subRatings.playerManagement !== 'number' ||
        typeof existingBench.subRatings.tacticalUnderstanding !== 'number'
      ) {
        existingBench.subRatings = buildCoachSubRatings(
          '수석코치',
          existingBench.ability,
          existingBench.name
        );
      }
      continue;
    }

    if (!isLegacyPreBenchSave) continue;

    const seed = REAL_2026_TEAM_COACHES[tid]?.find((s) => s.role === '수석코치');
    if (!seed) continue;
    // 이미 해당 구단 감독대행 승격 등으로 현역 코칭스태프에 동일 인물이 등록되어 있으면 분신 복제 차단
    if (activeNames.has(seed.name)) continue;

    // 이미 FA 풀에 동일 이름 수석코치가 있으면 재사용하고 FA에서 제외
    const faIdx = (career.faCoaches ?? []).findIndex((c) => c.name === seed.name);
    let benchCoach: Coach;
    if (faIdx >= 0 && career.faCoaches) {
      const picked = career.faCoaches[faIdx];
      career.faCoaches.splice(faIdx, 1);
      benchCoach = {
        ...picked,
        teamId: tid,
        role: '수석코치',
        confirmed: true,
        isIncumbent: true,
        subRatings: buildCoachSubRatings('수석코치', picked.ability, picked.name),
      };
    } else {
      benchCoach = toCoach(seed, tid, `${tid}-수석코치-migrated`, true, true);
    }

    activeNames.add(benchCoach.name);
    const mgrIdx = list.findIndex((c) => c.role === '감독');
    if (mgrIdx >= 0) {
      list.splice(mgrIdx + 1, 0, benchCoach);
    } else {
      list.unshift(benchCoach);
    }
    career.coaches[tid] = list;
  }

  // QC·3루·주루·트레이닝코치가 없던 세이브에 신규 보직 보충
  ensureExtendedCoachRolesInPlace(career);

  // 레거시 가상 코치 제거 및 실존 FA 코치 풀 자동 보충
  purgeVirtualCoachesAndBackfillRealInPlace(career);
}
