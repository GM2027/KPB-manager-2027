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
      name: '이경태',
      ability: 86,
      contractYears: 3,
      annualSalaryBillion: 5,
      signingBonusBillion: 3,
      careerNote: '가상 지도자 · 프로 통산 지휘 경력 다수',
    },
    {
      role: '수석코치',
      name: '조인웅',
      ability: 85,
      contractYears: 2,
      annualSalaryBillion: 2.0,
      signingBonusBillion: 0.6,
      careerNote: '가상 지도자 · 프로 코치 경력',
    },
    {
      role: '투수코치',
      name: '윤수운',
      ability: 83,
      contractYears: 2,
      annualSalaryBillion: 2.0,
      signingBonusBillion: 0.6,
      careerNote: '가상 지도자 · 선수 출신 코치',
    },
    {
      role: '타격코치',
      name: '김용엽',
      ability: 78,
      contractYears: 2,
      annualSalaryBillion: 1.5,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
    {
      role: '배터리코치',
      name: '도요카와 다이스케',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.7,
      signingBonusBillion: 0.5,
      nationality: '일본',
      careerNote: '가상 지도자 · 프로 코치 경력',
    },
    {
      role: '수비코치',
      name: '심한수',
      ability: 77,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.4,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
  ],
  한화: [
    {
      role: '감독',
      name: '정종영',
      ability: 89,
      contractYears: 3,
      annualSalaryBillion: 5,
      signingBonusBillion: 5,
      careerNote: '가상 지도자 · 육성형 감독',
    },
    {
      role: '수석코치',
      name: '신유엽',
      ability: 79,
      contractYears: 2,
      annualSalaryBillion: 1.9,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 프로 코치 경력',
    },
    {
      role: '투수코치',
      name: '홍상석',
      ability: 78,
      contractYears: 2,
      annualSalaryBillion: 1.8,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
    {
      role: '타격코치',
      name: '이재성',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.4,
      careerNote: '가상 지도자 · 프로 코치 경력',
    },
    {
      role: '배터리코치',
      name: '유동율',
      ability: 75,
      contractYears: 2,
      annualSalaryBillion: 1.3,
      signingBonusBillion: 0.4,
      careerNote: '가상 지도자 · 선수 출신 코치',
    },
    {
      role: '수비코치',
      name: '차대혁',
      ability: 79,
      contractYears: 2,
      annualSalaryBillion: 1.2,
      signingBonusBillion: 0.3,
      careerNote: '가상 지도자 · 선수 출신 코치',
    },
  ],
  SSG: [
    {
      role: '감독',
      name: '유영식',
      ability: 81,
      contractYears: 2,
      annualSalaryBillion: 3.5,
      signingBonusBillion: 1,
      careerNote: '가상 지도자 · 퓨처스 감독 출신',
    },
    {
      role: '수석코치',
      name: '김찬수',
      ability: 79,
      contractYears: 2,
      annualSalaryBillion: 1.8,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
    {
      role: '투수코치',
      name: '김대우',
      ability: 82,
      contractYears: 2,
      annualSalaryBillion: 1.8,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
    {
      role: '타격코치',
      name: '김호후',
      ability: 77,
      contractYears: 2,
      annualSalaryBillion: 1.6,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
    {
      role: '배터리코치',
      name: '미나세 겐지',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.8,
      signingBonusBillion: 0.5,
      nationality: '일본',
      careerNote: '가상 지도자 · 프로 코치 경력',
    },
    {
      role: '수비코치',
      name: '김세우',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.3,
      signingBonusBillion: 0.4,
      careerNote: '가상 지도자 · 선수 출신 코치',
    },
  ],
  삼성: [
    {
      role: '감독',
      name: '홍선원',
      ability: 81,
      contractYears: 3,
      annualSalaryBillion: 5,
      signingBonusBillion: 2,
      careerNote: '가상 지도자 · 육성형 감독',
    },
    {
      role: '수석코치',
      name: '임유환',
      ability: 87,
      contractYears: 2,
      annualSalaryBillion: 2.0,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 선수 출신 코치',
    },
    {
      role: '투수코치',
      name: '정태진',
      ability: 83,
      contractYears: 2,
      annualSalaryBillion: 1.6,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 프로 코치 경력',
    },
    {
      role: '타격코치',
      name: '구로사와 마사키',
      ability: 83,
      contractYears: 2,
      annualSalaryBillion: 2.0,
      signingBonusBillion: 0.6,
      nationality: '일본',
      careerNote: '가상 지도자 · 프로 코치 경력',
    },
    {
      role: '배터리코치',
      name: '임호엽',
      ability: 82,
      contractYears: 2,
      annualSalaryBillion: 1.3,
      signingBonusBillion: 0.3,
      careerNote: '가상 지도자 · 선수 출신 코치',
    },
    {
      role: '수비코치',
      name: '손정형',
      ability: 81,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.4,
      careerNote: '가상 지도자 · 프로 코치 경력',
    },
  ],
  NC: [
    {
      role: '감독',
      name: '이건윤',
      ability: 80,
      contractYears: 3,
      annualSalaryBillion: 3,
      signingBonusBillion: 1,
      careerNote: '가상 지도자 · 프로 통산 지휘 경력 다수',
    },
    {
      role: '수석코치',
      name: '한석율',
      ability: 79,
      contractYears: 2,
      annualSalaryBillion: 1.7,
      signingBonusBillion: 0.4,
      careerNote: '가상 지도자 · 프로 코치 경력',
    },
    {
      role: '투수코치',
      name: '홍준영',
      ability: 78,
      contractYears: 2,
      annualSalaryBillion: 1.5,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
    {
      role: '타격코치',
      name: '신동기',
      ability: 74,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.4,
      careerNote: '가상 지도자 · 프로 코치 경력',
    },
    {
      role: '배터리코치',
      name: '김효태',
      ability: 83,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.4,
      careerNote: '가상 지도자 · 선수 출신 코치',
    },
    {
      role: '수비코치',
      name: '안한석',
      ability: 77,
      contractYears: 2,
      annualSalaryBillion: 1.2,
      signingBonusBillion: 0.3,
      careerNote: '가상 지도자 · 프로 코치 경력',
    },
  ],
  KT: [
    {
      role: '감독',
      name: '곽기웅',
      ability: 88,
      contractYears: 3,
      annualSalaryBillion: 8,
      signingBonusBillion: 10,
      careerNote: '가상 지도자 · 육성형 감독',
    },
    {
      role: '수석코치',
      name: '하종수',
      ability: 82,
      contractYears: 2,
      annualSalaryBillion: 1.9,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 프로 코치 경력',
    },
    {
      role: '투수코치',
      name: '김혁운',
      ability: 81,
      contractYears: 2,
      annualSalaryBillion: 1.6,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 선수 출신 코치',
    },
    {
      role: '타격코치',
      name: '신경범',
      ability: 79,
      contractYears: 2,
      annualSalaryBillion: 1.5,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 선수 출신 코치',
    },
    {
      role: '배터리코치',
      name: '진지원',
      ability: 78,
      contractYears: 2,
      annualSalaryBillion: 1.3,
      signingBonusBillion: 0.4,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
    {
      role: '수비코치',
      name: '노유규',
      ability: 82,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.4,
      careerNote: '가상 지도자 · 프로 코치 경력',
    },
  ],
  롯데: [
    {
      role: '감독',
      name: '허영섭',
      ability: 83,
      contractYears: 3,
      annualSalaryBillion: 5,
      signingBonusBillion: 5,
      careerNote: '가상 지도자 · 퓨처스 감독 출신',
    },
    {
      role: '수석코치',
      name: '손상혁',
      ability: 79,
      contractYears: 2,
      annualSalaryBillion: 1.8,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
    {
      role: '투수코치',
      name: '문민하',
      ability: 82,
      contractYears: 2,
      annualSalaryBillion: 1.5,
      signingBonusBillion: 0.4,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
    {
      role: '타격코치',
      name: '김선훈',
      ability: 77,
      contractYears: 2,
      annualSalaryBillion: 1.6,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
    {
      role: '배터리코치',
      name: '임유태',
      ability: 77,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.4,
      careerNote: '가상 지도자 · 프로 코치 경력',
    },
    {
      role: '수비코치',
      name: '박시빈',
      ability: 76,
      contractYears: 2,
      annualSalaryBillion: 1.3,
      signingBonusBillion: 0.3,
      careerNote: '가상 지도자 · 프로 코치 경력',
    },
  ],
  KIA: [
    {
      role: '감독',
      name: '남주완',
      ability: 85,
      contractYears: 3,
      annualSalaryBillion: 4.5,
      signingBonusBillion: 2,
      careerNote: '가상 지도자 · 프로 통산 지휘 경력 다수',
    },
    {
      role: '수석코치',
      name: '한지웅',
      ability: 83,
      contractYears: 2,
      annualSalaryBillion: 1.9,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 선수 출신 코치',
    },
    {
      role: '투수코치',
      name: '오윤성',
      ability: 78,
      contractYears: 2,
      annualSalaryBillion: 1.6,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
    {
      role: '타격코치',
      name: '황승식',
      ability: 82,
      contractYears: 2,
      annualSalaryBillion: 1.5,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
    {
      role: '배터리코치',
      name: '심형웅',
      ability: 81,
      contractYears: 2,
      annualSalaryBillion: 1.3,
      signingBonusBillion: 0.3,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
    {
      role: '수비코치',
      name: '허선엽',
      ability: 77,
      contractYears: 2,
      annualSalaryBillion: 1.3,
      signingBonusBillion: 0.3,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
  ],
  두산: [
    {
      role: '감독',
      name: '정승웅',
      ability: 85,
      contractYears: 3,
      annualSalaryBillion: 4,
      signingBonusBillion: 1.5,
      careerNote: '가상 지도자 · 퓨처스 감독 출신',
    },
    {
      role: '수석코치',
      name: '김건찬',
      ability: 82,
      contractYears: 2,
      annualSalaryBillion: 1.9,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 프로 코치 경력',
    },
    {
      role: '투수코치',
      name: '서준섭',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.5,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
    {
      role: '타격코치',
      name: '손현서',
      ability: 78,
      contractYears: 2,
      annualSalaryBillion: 1.8,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 선수 출신 코치',
    },
    {
      role: '배터리코치',
      name: '김호민',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.5,
      signingBonusBillion: 0.4,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
    {
      role: '수비코치',
      name: '김정웅',
      ability: 84,
      contractYears: 2,
      annualSalaryBillion: 1.5,
      signingBonusBillion: 0.4,
      careerNote: '가상 지도자 · 프로 코치 경력',
    },
  ],
  키움: [
    {
      role: '감독',
      name: '서서민',
      ability: 73,
      contractYears: 2,
      annualSalaryBillion: 2.5,
      signingBonusBillion: 0.5,
      careerNote: '가상 지도자 · 퓨처스 감독 출신',
    },
    {
      role: '수석코치',
      name: '장범진',
      ability: 77,
      contractYears: 2,
      annualSalaryBillion: 1.6,
      signingBonusBillion: 0.4,
      careerNote: '가상 지도자 · 프로 코치 경력',
    },
    {
      role: '투수코치',
      name: '송유빈',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.4,
      careerNote: '가상 지도자 · 선수 출신 코치',
    },
    {
      role: '타격코치',
      name: '민인범',
      ability: 80,
      contractYears: 2,
      annualSalaryBillion: 1.4,
      signingBonusBillion: 0.4,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
    {
      role: '배터리코치',
      name: '오도범',
      ability: 75,
      contractYears: 2,
      annualSalaryBillion: 1.1,
      signingBonusBillion: 0.3,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
    {
      role: '수비코치',
      name: '백재영',
      ability: 77,
      contractYears: 2,
      annualSalaryBillion: 1.2,
      signingBonusBillion: 0.3,
      careerNote: '가상 지도자 · 퓨처스 코치 출신',
    },
  ],
  신생: [],
};

// v4.60.30 마스터 세이브 보존용 한화 코칭스태프 ((실명 삭제)·(실명 삭제)·(실명 삭제) + 배터리·수비코치)
export const HANWHA_MASTER_COACHES: CoachSeed[] = [
  {
    role: '감독',
    name: '구경범',
    ability: 88,
    contractYears: 3,
    annualSalaryBillion: 4,
    signingBonusBillion: 3,
    careerNote: '가상 지도자 · 퓨처스 감독 출신',
  },
  {
    role: '수석코치',
    name: '강준기',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 1.9,
    signingBonusBillion: 0.5,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '투수코치',
    name: '차용운',
    ability: 86,
    contractYears: 2,
    annualSalaryBillion: 2,
    signingBonusBillion: 1,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '타격코치',
    name: '이원민',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 2,
    signingBonusBillion: 1,
    careerNote: '가상 지도자 · 선수 출신 코치',
  },
  {
    role: '배터리코치',
    name: '정철빈',
    ability: 81,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '수비코치',
    name: '서준엽',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 1.2,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 선수 출신 코치',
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
  // ===================== FA 감독 (11명, 실존 인물 · 현장 활동 지도자만) =====================
  {
    role: '감독',
    name: '문정웅',
    ability: 83,
    contractYears: 3,
    annualSalaryBillion: 6.0,
    signingBonusBillion: 3.0,
    careerNote: '가상 지도자 · 퓨처스 감독 출신',
  },
  {
    role: '감독',
    name: '이범기',
    ability: 84,
    contractYears: 3,
    annualSalaryBillion: 5.0,
    signingBonusBillion: 2.0,
    careerNote: '가상 지도자 · 육성형 감독',
  },
  {
    role: '감독',
    name: '허세기',
    ability: 81,
    contractYears: 3,
    annualSalaryBillion: 4.5,
    signingBonusBillion: 2.0,
    careerNote: '가상 지도자 · 퓨처스 감독 출신',
  },
  {
    role: '감독',
    name: '김시기',
    ability: 85,
    contractYears: 2,
    annualSalaryBillion: 3.5,
    signingBonusBillion: 1.0,
    careerNote: '가상 지도자 · 프로 통산 지휘 경력 다수',
  },
  {
    role: '감독',
    name: '남주호',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 3.5,
    signingBonusBillion: 1.0,
    careerNote: '가상 지도자 · 육성형 감독',
  },
  {
    role: '감독',
    name: '백현열',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 3.0,
    signingBonusBillion: 0.8,
    careerNote: '가상 지도자 · 퓨처스 감독 출신',
  },
  {
    role: '감독',
    name: '마이클 랭포드',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 3.6,
    signingBonusBillion: 1.0,
    nationality: '베네수엘라',
    careerNote: '가상 지도자 · 육성형 감독',
  },
  {
    role: '감독',
    name: '정성민',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 3.0,
    signingBonusBillion: 0.8,
    careerNote: '가상 지도자 · 프로 통산 지휘 경력 다수',
  },
  {
    role: '감독',
    name: '배수환',
    ability: 75,
    contractYears: 2,
    annualSalaryBillion: 3.5,
    signingBonusBillion: 1.0,
    careerNote: '가상 지도자 · 육성형 감독',
  },
  {
    role: '감독',
    name: '로버트 위트모어',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 3.2,
    signingBonusBillion: 0.8,
    nationality: '미국',
    careerNote: '가상 지도자 · 프로 통산 지휘 경력 다수',
  },
  {
    role: '감독',
    name: '김은찬',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 2.5,
    signingBonusBillion: 0.5,
    careerNote: '가상 지도자 · 퓨처스 감독 출신',
  },

  // ===================== FA 수석코치 (13명, 실존 인물) =====================
  {
    role: '수석코치',
    name: '서찬건',
    ability: 81,
    contractYears: 2,
    annualSalaryBillion: 2.0,
    signingBonusBillion: 0.5,
    careerNote: '가상 지도자 · 선수 출신 코치',
  },
  {
    role: '수석코치',
    name: '장한하',
    ability: 84,
    contractYears: 2,
    annualSalaryBillion: 2.0,
    signingBonusBillion: 0.5,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '수석코치',
    name: '구경우',
    ability: 81,
    contractYears: 2,
    annualSalaryBillion: 2.0,
    signingBonusBillion: 0.5,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '수석코치',
    name: '안정준',
    ability: 85,
    contractYears: 2,
    annualSalaryBillion: 1.9,
    signingBonusBillion: 0.5,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '수석코치',
    name: '김수빈',
    ability: 81,
    contractYears: 2,
    annualSalaryBillion: 1.8,
    signingBonusBillion: 0.5,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '수석코치',
    name: '하수석',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.8,
    signingBonusBillion: 0.5,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '수석코치',
    name: '양재민',
    ability: 81,
    contractYears: 2,
    annualSalaryBillion: 1.8,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '수석코치',
    name: '곽혁태',
    ability: 83,
    contractYears: 2,
    annualSalaryBillion: 1.8,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 선수 출신 코치',
  },
  {
    role: '수석코치',
    name: '홍승훈',
    ability: 77,
    contractYears: 2,
    annualSalaryBillion: 1.7,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '수석코치',
    name: '신대건',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 1.7,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '수석코치',
    name: '김서열',
    ability: 82,
    contractYears: 2,
    annualSalaryBillion: 1.7,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '수석코치',
    name: '이기재',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.7,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 선수 출신 코치',
  },
  {
    role: '수석코치',
    name: '최호원',
    ability: 76,
    contractYears: 2,
    annualSalaryBillion: 1.6,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 선수 출신 코치',
  },
  {
    role: '수석코치',
    name: '고현후',
    ability: 77,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },

  // ===================== FA 투수코치 (15명, 실존 인물) =====================
  {
    role: '투수코치',
    name: '도요카와 히로노리',
    ability: 86,
    contractYears: 2,
    annualSalaryBillion: 2.3,
    signingBonusBillion: 0.6,
    nationality: '일본',
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '투수코치',
    name: '배도원',
    ability: 86,
    contractYears: 2,
    annualSalaryBillion: 2.0,
    signingBonusBillion: 0.5,
    careerNote: '가상 지도자 · 선수 출신 코치',
  },
  {
    role: '투수코치',
    name: '구로사와 가즈키',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.9,
    signingBonusBillion: 0.5,
    nationality: '일본',
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '투수코치',
    name: '황한식',
    ability: 84,
    contractYears: 2,
    annualSalaryBillion: 1.7,
    signingBonusBillion: 0.5,
    careerNote: '가상 지도자 · 선수 출신 코치',
  },
  {
    role: '투수코치',
    name: '전호석',
    ability: 82,
    contractYears: 2,
    annualSalaryBillion: 1.6,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '투수코치',
    name: '심경하',
    ability: 83,
    contractYears: 2,
    annualSalaryBillion: 1.6,
    signingBonusBillion: 0.5,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '투수코치',
    name: '최준석',
    ability: 76,
    contractYears: 2,
    annualSalaryBillion: 1.6,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 선수 출신 코치',
  },
  {
    role: '투수코치',
    name: '김우민',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.6,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '투수코치',
    name: '홍수열',
    ability: 77,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '투수코치',
    name: '우도민',
    ability: 81,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '투수코치',
    name: '한철근',
    ability: 75,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '투수코치',
    name: '서성훈',
    ability: 75,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 선수 출신 코치',
  },
  {
    role: '투수코치',
    name: '유훈수',
    ability: 82,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '투수코치',
    name: '장진규',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '투수코치',
    name: '김철종',
    ability: 82,
    contractYears: 2,
    annualSalaryBillion: 1.4,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '투수코치',
    name: '주정근',
    ability: 77,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },

  // ===================== FA 타격코치 (15명, 실존 인물) =====================
  {
    role: '타격코치',
    name: '이종윤',
    ability: 86,
    contractYears: 2,
    annualSalaryBillion: 2.0,
    signingBonusBillion: 0.6,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '타격코치',
    name: '김혁열',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 2.0,
    signingBonusBillion: 0.8,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '타격코치',
    name: '구로사와 료헤이',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.9,
    signingBonusBillion: 0.5,
    nationality: '일본',
    careerNote: '가상 지도자 · 선수 출신 코치',
  },
  {
    role: '타격코치',
    name: '장유엽',
    ability: 77,
    contractYears: 2,
    annualSalaryBillion: 1.6,
    signingBonusBillion: 0.5,
    careerNote: '가상 지도자 · 선수 출신 코치',
  },
  {
    role: '타격코치',
    name: '주선윤',
    ability: 77,
    contractYears: 2,
    annualSalaryBillion: 1.6,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '타격코치',
    name: '홍세찬',
    ability: 84,
    contractYears: 2,
    annualSalaryBillion: 1.7,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '타격코치',
    name: '김원혁',
    ability: 77,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 선수 출신 코치',
  },
  {
    role: '타격코치',
    name: '남인진',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.5,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '타격코치',
    name: '김진우',
    ability: 82,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '타격코치',
    name: '전철근',
    ability: 83,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 선수 출신 코치',
  },
  {
    role: '타격코치',
    name: '유기규',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.4,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '타격코치',
    name: '정형원',
    ability: 76,
    contractYears: 2,
    annualSalaryBillion: 1.4,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 선수 출신 코치',
  },
  {
    role: '타격코치',
    name: '남재진',
    ability: 76,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '타격코치',
    name: '안서민',
    ability: 77,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '타격코치',
    name: '안재민',
    ability: 74,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 선수 출신 코치',
  },

  // ===================== FA 배터리코치 (10명, 실존 인물) =====================
  {
    role: '배터리코치',
    name: '김인하',
    ability: 83,
    contractYears: 2,
    annualSalaryBillion: 2.0,
    signingBonusBillion: 0.6,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '배터리코치',
    name: '사쿠라이 료헤이',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.8,
    signingBonusBillion: 0.5,
    nationality: '일본',
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '배터리코치',
    name: '손성호',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '배터리코치',
    name: '권재영',
    ability: 81,
    contractYears: 2,
    annualSalaryBillion: 1.4,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '배터리코치',
    name: '차상형',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '배터리코치',
    name: '손유식',
    ability: 81,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '배터리코치',
    name: '문주규',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 1.2,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '배터리코치',
    name: '신태윤',
    ability: 81,
    contractYears: 2,
    annualSalaryBillion: 1.2,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '배터리코치',
    name: '윤진식',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.2,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '배터리코치',
    name: '이효완',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.2,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },

  // ===================== FA 수비코치 (10명, 실존 인물) =====================
  // (김민재 전 코치는 2026년 1월 별세로 제외 — REMOVED_REAL_COACH_NAMES 참고)
  {
    role: '3루코치',
    name: '손진율',
    ability: 77,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '3루코치',
    name: '김한환',
    ability: 83,
    contractYears: 2,
    annualSalaryBillion: 1.4,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '3루코치',
    name: '백하우',
    ability: 81,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '수비코치',
    name: '한범철',
    ability: 82,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 선수 출신 코치',
  },
  {
    role: '3루코치',
    name: '임규민',
    ability: 83,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '수비코치',
    name: '장기종',
    ability: 82,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 선수 출신 코치',
  },
  {
    role: '수비코치',
    name: '신하후',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.2,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '주루코치',
    name: '오도윤',
    ability: 76,
    contractYears: 2,
    annualSalaryBillion: 1.2,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '수비코치',
    name: '성원완',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.2,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '수비코치',
    name: '서유규',
    ability: 77,
    contractYears: 2,
    annualSalaryBillion: 1.1,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
];

// 추가 실존 국내·해외 지도자 스카우팅 풀 (스카우트 요청 시 가상 인물 대신 실제 야구인 영입 후보 발굴)
export const EXTRA_REAL_SCOUT_COACH_SEEDS: CoachSeed[] = [
  {
    role: '감독',
    name: '전시호',
    ability: 86,
    contractYears: 2,
    annualSalaryBillion: 3.8,
    signingBonusBillion: 1.2,
    careerNote: '가상 지도자 · 프로 통산 지휘 경력 다수',
  },
  {
    role: '감독',
    name: '이효섭',
    ability: 82,
    contractYears: 2,
    annualSalaryBillion: 3.0,
    signingBonusBillion: 0.8,
    careerNote: '가상 지도자 · 육성형 감독',
  },
  {
    role: '감독',
    name: '유서기',
    ability: 77,
    contractYears: 2,
    annualSalaryBillion: 2.8,
    signingBonusBillion: 0.6,
    careerNote: '가상 지도자 · 퓨처스 감독 출신',
  },
  {
    role: '감독',
    name: '미나세 히로노리',
    ability: 86,
    contractYears: 2,
    annualSalaryBillion: 5.5,
    signingBonusBillion: 2.0,
    nationality: '일본',
    careerNote: '가상 지도자 · 프로 통산 지휘 경력 다수',
  },
  {
    role: '수석코치',
    name: '하선준',
    ability: 83,
    contractYears: 2,
    annualSalaryBillion: 1.7,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 선수 출신 코치',
  },
  {
    role: '수석코치',
    name: '윤효범',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.7,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '수석코치',
    name: '고도엽',
    ability: 79,
    contractYears: 2,
    annualSalaryBillion: 1.5,
    signingBonusBillion: 0.4,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '투수코치',
    name: '전도완',
    ability: 85,
    contractYears: 2,
    annualSalaryBillion: 1.8,
    signingBonusBillion: 0.5,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '투수코치',
    name: '김용현',
    ability: 78,
    contractYears: 2,
    annualSalaryBillion: 1.4,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '투수코치',
    name: '마이클 브룩필드',
    ability: 85,
    contractYears: 2,
    annualSalaryBillion: 2.1,
    signingBonusBillion: 0.5,
    nationality: '네덜란드',
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '투수코치',
    name: '문진완',
    ability: 80,
    contractYears: 2,
    annualSalaryBillion: 1.3,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '배터리코치',
    name: '우대열',
    ability: 83,
    contractYears: 2,
    annualSalaryBillion: 1.8,
    signingBonusBillion: 0.5,
    careerNote: '가상 지도자 · 퓨처스 코치 출신',
  },
  {
    role: '배터리코치',
    name: '황혁영',
    ability: 75,
    contractYears: 2,
    annualSalaryBillion: 1.2,
    signingBonusBillion: 0.3,
    careerNote: '가상 지도자 · 프로 코치 경력',
  },
  {
    role: '배터리코치',
    name: '아키즈키 가즈키',
    ability: 88,
    contractYears: 2,
    annualSalaryBillion: 2.3,
    signingBonusBillion: 0.6,
    nationality: '일본',
    careerNote: '가상 지도자 · 선수 출신 코치',
  },
];

const COACH_STYLE_MAP: Record<
  string,
  { style: NonNullable<Coach['tacticalStyle']>; specialty: NonNullable<Coach['devSpecialty']>; tactOffset?: number; devOffset?: number }
> = {} as Record<
  string,
  { style: NonNullable<Coach['tacticalStyle']>; specialty: NonNullable<Coach['devSpecialty']>; tactOffset?: number; devOffset?: number }
>;

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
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
  '김민재', // 전 롯데 드림팀 총괄코치 · 2026년 1월 14일 별세
  // 2026-12 사용자 요청: 현장 지도자로 활동하지 않는 인물 제외 (고령 원로 · 방송/예능 · 야구계 이탈 · 근황 미확인 외국인)
  '김인식',
  '김성근',
  '트레이 힐만',
  '맷 윌리엄스',
  '스콧 쿨바',
  '양준혁',
  '박용택',
  '이대호',
  '__removed_real_name__',
  '정근우',
  '이택근',
  '정수근',
]);

function isPurgedCoach(c: Coach): boolean {
  // 게임 내 은퇴 선수 출신 코치(동명이인)는 이름만으로 제거하지 않음
  const nameRemoved = REMOVED_REAL_COACH_NAMES.has(c.name) && !c.formerPlayerPermanentId;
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
  // NC 2026-05-26 보직 개편: (실명 삭제) 1군 투수코치 → 투수 QC, (실명 삭제) QC → 1군 투수코치
  { teamId: 'NC', role: '투수코치', fromName: '__removed_real_name__', toName: '조서율' },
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
  { name: '문기운', from: '수비코치', oldNote: 'FA · 전 LG·삼성 내야수비·작전주루코치' },
  { name: '진범후', from: '수비코치', oldNote: '실존 · 2027 한화 퓨처스 1루·외야 수비코치 (전 NC 코치)' },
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

  // 2. 현역 구단(10구단 + 11구단 창단 시 신생 포함)에 남아 있는 레거시 가상 감독/코치도 동일 보직 실존 FA 지도자로 자동 교체
  const activeRealNames = new Set<string>();
  for (const tid of activeTeams) {
    for (const c of career.coaches[tid] ?? []) {
      if (!isPurgedCoach(c)) {
        activeRealNames.add(c.name);
      }
    }
  }

  // 기존 세이브에 11구단('신생') 코치 등이 FA 풀에 중복 복제되어 남아 있던 경우 자동 정리
  career.faCoaches = career.faCoaches.filter((c) => !activeRealNames.has(c.name));

  const allRealPool: CoachSeed[] = [...REAL_FA_COACH_SEEDS, ...EXTRA_REAL_SCOUT_COACH_SEEDS];

  for (const tid of activeTeams) {
    const staff = career.coaches[tid] ?? [];
    for (let i = 0; i < staff.length; i++) {
      const c = staff[i];
      if (!isPurgedCoach(c)) continue;

      const faCandidate: Coach | undefined = career.faCoaches
        .filter((fc) => fc.role === c.role && !activeRealNames.has(fc.name))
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
  const existingFaNames = new Set(career.faCoaches.map((c) => c.name));
  for (const seed of REAL_FA_COACH_SEEDS) {
    if (activeRealNames.has(seed.name) || existingFaNames.has(seed.name)) continue;
    career.faCoaches.push(toCoach(seed, 'FA', `fa-real-${seed.role}-${seed.name}`, false, false));
    existingFaNames.add(seed.name);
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

  // 실제 보직 변경(NC (실명 삭제) 등)을 먼저 반영해야 같은 인물이 새 보직으로 올 수 있음
  applyRealStaffRoleUpdatesInPlace(career);

  const activeNames = new Set<string>(
    activeTeams.flatMap((tid) => (career.coaches[tid] ?? []).map((c) => c.name))
  );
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
  const activeNames = new Set<string>(
    activeTeams.flatMap((tid) => (career.coaches[tid] ?? []).map((c) => c.name))
  );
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
