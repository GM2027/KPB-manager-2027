import { calculateKoreanFullAge } from '../engine/ageEngine';
import { MlbClubScoutingBudget, OverseasPlayerRecord, Player, Position } from '../types/kbo';

/**
 * KBO 선수의 병역 상태(MilitaryStatus)를 해외파 추적 레코드의 militaryStatus로 무손실 변환
 * - 군필 / 면제 / 예술·체육요원 선수가 MLB 진출 후 미필로 오표기되는 버그 방지
 */
export function mapKboPlayerMilitaryToOverseas(
  player: Pick<Player, 'militaryStatus' | 'militaryNote'>
): {
  militaryStatus?: OverseasPlayerRecord['militaryStatus'];
  militaryNote?: string;
} {
  const st = player.militaryStatus;
  if (st === '군필') {
    return { militaryStatus: '군필', militaryNote: player.militaryNote || '군필' };
  }
  if (st === '면제' || st === '예술·체육요원') {
    return {
      militaryStatus: '면제',
      militaryNote:
        player.militaryNote ||
        (st === '예술·체육요원' ? '예술·체육요원 (병역 특례)' : '병역 면제'),
    };
  }
  if (st === '복무 중') {
    return { militaryStatus: '복무중', militaryNote: player.militaryNote || '군 복무 중' };
  }
  if (st === '미필' || st === '입대 예정') {
    return { militaryStatus: '미필', militaryNote: player.militaryNote };
  }
  return { militaryStatus: undefined, militaryNote: player.militaryNote };
}

export const KOREAN_HIGH_SCHOOLS: string[] = [
  '덕수고',
  '서울고',
  '장충고',
  '경기고',
  '충암고',
  '휘문고',
  '신일고',
  '경남고',
  '부산고',
  '경북고',
  '대구고',
  '대구상원고',
  '광주제일고',
  '광주진흥고',
  '전주고',
  '북일고',
  '대전고',
  '유신고',
  '야탑고',
  '인천고',
  '제물포고',
  '마산용마고',
  '세광고',
  '강릉고',
];

export const KOREAN_UNIVERSITIES: string[] = [
  '연세대',
  '고려대',
  '성균관대',
  '한양대',
  '동국대',
  '경희대',
  '중앙대',
  '건국대',
  '단국대',
  '영남대',
  '동의대',
  '원광대',
  '홍익대',
  '인하대',
];

export interface AmateurTournamentScheduleSpec {
  key: string;
  month: number;
  category: '고교' | '대학';
  name: string;
  importanceWeight: number;
}

export const KOREAN_AMATEUR_TOURNAMENTS: AmateurTournamentScheduleSpec[] = [
  { key: 'emart', month: 4, category: '고교', name: '신세계 이마트배 전국고교야구대회', importanceWeight: 1.0 },
  { key: 'golden-lion', month: 5, category: '고교', name: '황금사자기 전국고교야구대회', importanceWeight: 1.2 },
  { key: 'u-league-spring', month: 6, category: '대학', name: '대학야구 U리그 전반기 왕중왕전', importanceWeight: 1.05 },
  { key: 'blue-dragon', month: 7, category: '고교', name: '청룡기 전국고교야구선수권대회', importanceWeight: 1.25 },
  { key: 'president-cup', month: 8, category: '고교', name: '대통령배 전국고교야구대회', importanceWeight: 1.15 },
  { key: 'phoenix', month: 9, category: '고교', name: '봉황대기 전국고교야구대회', importanceWeight: 1.1 },
  { key: 'college-nationals', month: 9, category: '대학', name: '전국대학야구선수권대회', importanceWeight: 1.1 },
];

export const MLB_30_CLUBS_SEED: MlbClubScoutingBudget[] = [
  // AL East
  { clubName: '뉴욕 엠파이어스', shortName: 'NYE', division: 'AL 동부', maxBonusPoolUsd: 5280000, remainingBonusPoolUsd: 5280000, focusRole: '투수' },
  { clubName: '보스턴 하버러스', shortName: 'BSH', division: 'AL 동부', maxBonusPoolUsd: 5920000, remainingBonusPoolUsd: 5920000, focusRole: '균형' },
  { clubName: '토론토 노스윙스', shortName: 'TNW', division: 'AL 동부', maxBonusPoolUsd: 5400000, remainingBonusPoolUsd: 5400000, focusRole: '균형' },
  { clubName: '볼티모어 베이호크스', shortName: 'BBH', division: 'AL 동부', maxBonusPoolUsd: 6520000, remainingBonusPoolUsd: 6520000, focusRole: '타자' },
  { clubName: '탬파베이 선레이즈', shortName: 'TBS', division: 'AL 동부', maxBonusPoolUsd: 6260000, remainingBonusPoolUsd: 6260000, focusRole: '투수' },
  // AL Central
  { clubName: '클리블랜드 센티널스', shortName: 'CLS', division: 'AL 중부', maxBonusPoolUsd: 6520000, remainingBonusPoolUsd: 6520000, focusRole: '투수' },
  { clubName: '미네소타 프로스트', shortName: 'MNF', division: 'AL 중부', maxBonusPoolUsd: 6260000, remainingBonusPoolUsd: 6260000, focusRole: '균형' },
  { clubName: '디트로이트 모터스', shortName: 'DTM', division: 'AL 중부', maxBonusPoolUsd: 6840000, remainingBonusPoolUsd: 6840000, focusRole: '투수' },
  { clubName: '캔자스시티 크라운스', shortName: 'KCC', division: 'AL 중부', maxBonusPoolUsd: 6840000, remainingBonusPoolUsd: 6840000, focusRole: '타자' },
  { clubName: '시카고 사우스사이더스', shortName: 'CSS', division: 'AL 중부', maxBonusPoolUsd: 6260000, remainingBonusPoolUsd: 6260000, focusRole: '타자' },
  // AL West
  { clubName: '휴스턴 오비터스', shortName: 'HOB', division: 'AL 서부', maxBonusPoolUsd: 5150000, remainingBonusPoolUsd: 5150000, focusRole: '투수' },
  { clubName: '텍사스 론스타즈', shortName: 'TXL', division: 'AL 서부', maxBonusPoolUsd: 5850000, remainingBonusPoolUsd: 5850000, focusRole: '균형' },
  { clubName: '시애틀 캐스케이즈', shortName: 'SEC', division: 'AL 서부', maxBonusPoolUsd: 6150000, remainingBonusPoolUsd: 6150000, focusRole: '투수' },
  { clubName: '애너하임 헤일로스', shortName: 'ANH', division: 'AL 서부', maxBonusPoolUsd: 5850000, remainingBonusPoolUsd: 5850000, focusRole: '타자' },
  { clubName: '새크라멘토 오크스', shortName: 'SCO', division: 'AL 서부', maxBonusPoolUsd: 7110000, remainingBonusPoolUsd: 7110000, focusRole: '균형' },
  // NL East
  { clubName: '애틀랜타 피닉스', shortName: 'ATP', division: 'NL 동부', maxBonusPoolUsd: 5400000, remainingBonusPoolUsd: 5400000, focusRole: '투수' },
  { clubName: '필라델피아 리버티스', shortName: 'PHL', division: 'NL 동부', maxBonusPoolUsd: 5400000, remainingBonusPoolUsd: 5400000, focusRole: '균형' },
  { clubName: '뉴욕 메트로스', shortName: 'NYM', division: 'NL 동부', maxBonusPoolUsd: 5650000, remainingBonusPoolUsd: 5650000, focusRole: '타자' },
  { clubName: '마이애미 리프스', shortName: 'MRF', division: 'NL 동부', maxBonusPoolUsd: 6840000, remainingBonusPoolUsd: 6840000, focusRole: '투수' },
  { clubName: '워싱턴 캐피톨스', shortName: 'WCP', division: 'NL 동부', maxBonusPoolUsd: 6260000, remainingBonusPoolUsd: 6260000, focusRole: '타자' },
  // NL Central
  { clubName: '시카고 레이크프론트', shortName: 'CLF', division: 'NL 중부', maxBonusPoolUsd: 5920000, remainingBonusPoolUsd: 5920000, focusRole: '균형' },
  { clubName: '밀워키 파운더스', shortName: 'MKF', division: 'NL 중부', maxBonusPoolUsd: 6520000, remainingBonusPoolUsd: 6520000, focusRole: '투수' },
  { clubName: '세인트루이스 아처스', shortName: 'SLA', division: 'NL 중부', maxBonusPoolUsd: 6260000, remainingBonusPoolUsd: 6260000, focusRole: '균형' },
  { clubName: '신시내티 리버맨', shortName: 'CNR', division: 'NL 중부', maxBonusPoolUsd: 7110000, remainingBonusPoolUsd: 7110000, focusRole: '타자' },
  { clubName: '피츠버그 스틸맨', shortName: 'PTS', division: 'NL 중부', maxBonusPoolUsd: 7110000, remainingBonusPoolUsd: 7110000, focusRole: '투수' },
  // NL West
  { clubName: 'LA 모나크스', shortName: 'LAM', division: 'NL 서부', maxBonusPoolUsd: 5150000, remainingBonusPoolUsd: 5150000, focusRole: '투수' },
  { clubName: '샌디에이고 네비게이터스', shortName: 'SDN', division: 'NL 서부', maxBonusPoolUsd: 5850000, remainingBonusPoolUsd: 5850000, focusRole: '균형' },
  { clubName: '샌프란시스코 골든스', shortName: 'SFG', division: 'NL 서부', maxBonusPoolUsd: 5650000, remainingBonusPoolUsd: 5650000, focusRole: '타자' },
  { clubName: '애리조나 캐년스', shortName: 'AZC', division: 'NL 서부', maxBonusPoolUsd: 6520000, remainingBonusPoolUsd: 6520000, focusRole: '타자' },
  { clubName: '콜로라도 서밋츠', shortName: 'CSM', division: 'NL 서부', maxBonusPoolUsd: 6840000, remainingBonusPoolUsd: 6840000, focusRole: '타자' },
];

export const VIRTUAL_LAST_NAMES = [
  '김', '이', '박', '최', '정', '강', '조', '윤', '장', '임',
  '한', '오', '서', '신', '권', '황', '안', '송', '류', '홍',
  '전', '고', '문', '양', '손', '배', '백', '허', '유', '남',
];

export const VIRTUAL_FIRST_NAMES = [
  '도윤', '서준', '하준', '시우', '지호', '민준', '예준', '주원', '건우', '우진',
  '현우', '선우', '연우', '지훈', '준서', '유준', '태윤', '승현', '민성', '정우',
  '재원', '현준', '태양', '동현', '성민', '승우', '진우', '윤성', '영우', '찬영',
  '지환', '시현', '민재', '준혁', '서진', '도현', '경민', '재민', '준영', '태현',
];

export const AMATEUR_POSITIONS: { position: Position; role: '투수' | '타자'; weight: number }[] = [
  { position: 'SP', role: '투수', weight: 32 },
  { position: 'RP', role: '투수', weight: 20 },
  { position: 'C', role: '타자', weight: 7 },
  { position: '1B', role: '타자', weight: 4 },
  { position: '2B', role: '타자', weight: 6 },
  { position: '3B', role: '타자', weight: 7 },
  { position: 'SS', role: '타자', weight: 8 },
  { position: 'LF', role: '타자', weight: 5 },
  { position: 'CF', role: '타자', weight: 6 },
  { position: 'RF', role: '타자', weight: 5 },
];

/**
 * 실제 확인된 해외파 한국인 선수 기준선 (허위 과거 계약 이력 미생성 원칙 준수)
 */
export function buildVerifiedOverseasBaseline(season: number): OverseasPlayerRecord[] {
  const refDate = `${season}-01-01`;
  const ageOf = (dob: string, fallbackBirthYear: number) =>
    calculateKoreanFullAge(dob, refDate) ?? Math.max(18, season - fallbackBirthYear);
  return [
    {
      permanentId: 'KBO-OVR-0001',
      name: '이정휘',
      birthYear: 1998,
      birthDate: '1998-08-20',
      age: ageOf('1998-08-20', 1998),
      role: '타자',
      position: 'CF',
      ability: 87,
      potential: 91,
      originCategory: 'KBO출신(포스팅)',
      originalKboTeamId: '키움',
      league: 'MLB',
      clubName: '샌프란시스코 골든스',
      contractYearsRemaining: Math.max(1, 2029 - season + 1),
      annualSalaryUsdThousands: 18833,
      signingBonusUsd: 5000000,
      contractType: '메이저보장',
      minorOptionsRemaining: 0,
      status: '현역',
      returnRestrictionActive: false,
      returnRestrictionNote: 'KBO 포스팅 진출(키움 원소속) — 국내 복귀 시 원소속 구단(키움) 복귀 규정 적용',
      currentSeasonStats: { season, league: 'MLB', clubName: '샌프란시스코 골든스', g: 0, avg: 0, h: 0, hr: 0, rbi: 0, sb: 0, ops: 0 },
      seasonHistory: [
        { season: 2025, league: 'MLB', clubName: '샌프란시스코 골든스', g: 132, avg: 0.289, h: 151, hr: 11, rbi: 58, sb: 14, ops: 0.785 },
      ],
      transferHistory: [
        { date: '2023-12-15', season: 2024, eventType: '계약', fromClub: '키움 히어로즈', toClub: '샌프란시스코 골든스', note: 'APB 포스팅 6년 1억 1,300만 달러 계약' },
      ],
      mlbDebutSeason: 2024,
      militaryStatus: '면제',
      militaryNote: '2018 자카르타-팔렘방 아시안게임 금메달 (예술·체육요원)',
      isVerifiedRealPlayer: true,
    },
    {
      permanentId: 'KBO-OVR-0002',
      name: '김하승',
      birthYear: 1995,
      birthDate: '1995-10-17',
      age: ageOf('1995-10-17', 1995),
      role: '타자',
      position: 'SS',
      ability: 83,
      potential: 85,
      originCategory: 'KBO출신(포스팅)',
      originalKboTeamId: '키움',
      league: 'MLB',
      clubName: '디트로이트 모터스',
      contractYearsRemaining: 1,
      annualSalaryUsdThousands: 5000,
      contractType: '메이저보장',
      minorOptionsRemaining: 0,
      status: '현역',
      returnRestrictionActive: false,
      returnRestrictionNote: 'KBO 포스팅 진출(키움 원소속) — 국내 복귀 시 원소속 구단(키움) 우선협상',
      currentSeasonStats: { season, league: 'MLB', clubName: '디트로이트 모터스', g: 0, avg: 0, h: 0, hr: 0, rbi: 0, sb: 0, ops: 0 },
      seasonHistory: [
        { season: 2026, league: 'MLB', clubName: '애틀랜타 피닉스', g: 94, avg: 0.238, h: 79, hr: 9, rbi: 41, sb: 15, ops: 0.695 },
        { season: 2025, league: 'MLB', clubName: '탬파베이 선레이즈', g: 102, avg: 0.248, h: 88, hr: 11, rbi: 48, sb: 19, ops: 0.728 },
      ],
      transferHistory: [
        { date: '2021-01-01', season: 2021, eventType: '계약', fromClub: '키움 히어로즈', toClub: '샌디에이고 네비게이터스', note: 'APB 포스팅 4년 계약' },
        { date: '2025-02-01', season: 2025, eventType: '이적', fromClub: '샌디에이고 네비게이터스', toClub: '탬파베이 선레이즈', note: 'APB FA 이적 계약' },
        { date: '2026-01-15', season: 2026, eventType: '이적', fromClub: '탬파베이 선레이즈', toClub: '애틀랜타 피닉스', note: 'APB 1년 계약 합류' },
        { date: '2027-01-10', season: 2027, eventType: '이적', fromClub: '애틀랜타 피닉스', toClub: '디트로이트 모터스', note: 'APB FA 1년 보장 500만 달러 계약' },
      ],
      mlbDebutSeason: 2021,
      militaryStatus: '면제',
      militaryNote: '2018 자카르타-팔렘방 아시안게임 금메달 (예술·체육요원)',
      isVerifiedRealPlayer: true,
    },
    {
      permanentId: 'KBO-OVR-0003',
      name: '김혜승',
      birthYear: 1999,
      birthDate: '1999-01-27',
      age: ageOf('1999-01-27', 1999),
      role: '타자',
      position: '2B',
      ability: 82,
      potential: 86,
      originCategory: 'KBO출신(포스팅)',
      originalKboTeamId: '키움',
      league: 'MLB',
      clubName: 'LA 모나크스',
      contractYearsRemaining: Math.max(1, 2027 - season + 1),
      annualSalaryUsdThousands: 4167,
      contractType: '메이저보장',
      minorOptionsRemaining: 2,
      status: '현역',
      returnRestrictionActive: false,
      returnRestrictionNote: 'KBO 포스팅 진출(키움 원소속) — 국내 복귀 시 원소속 구단(키움) 복귀 규정 적용',
      currentSeasonStats: { season, league: 'MLB', clubName: 'LA 모나크스', g: 0, avg: 0, h: 0, hr: 0, rbi: 0, sb: 0, ops: 0 },
      seasonHistory: [
        { season: 2025, league: 'AAA', clubName: 'LA 모나크스', g: 92, avg: 0.284, h: 101, hr: 6, rbi: 44, sb: 28, ops: 0.774 },
      ],
      transferHistory: [
        { date: '2025-01-04', season: 2025, eventType: '계약', fromClub: '키움 히어로즈', toClub: 'LA 모나크스', note: 'APB 포스팅 3+2년 계약' },
      ],
      mlbDebutSeason: 2025,
      militaryStatus: '면제',
      militaryNote: '2022 항저우 아시안게임 금메달 (예술·체육요원)',
      isVerifiedRealPlayer: true,
    },
    {
      permanentId: 'KBO-OVR-0009',
      name: '송성민',
      birthYear: 1996,
      birthDate: '1996-08-29',
      age: ageOf('1996-08-29', 1996),
      role: '타자',
      position: '3B',
      ability: 82,
      potential: 84,
      originCategory: 'KBO출신(포스팅)',
      originalKboTeamId: '키움',
      league: 'MLB',
      clubName: '샌디에이고 네비게이터스',
      contractYearsRemaining: Math.max(1, 2029 - season + 1),
      annualSalaryUsdThousands: 3000,
      signingBonusUsd: 1000000,
      contractType: '메이저보장',
      minorOptionsRemaining: 0,
      status: '현역',
      returnRestrictionActive: false,
      returnRestrictionNote: 'KBO 포스팅 진출(키움 원소속) — 국내 복귀 시 원소속 구단(키움) 복귀 규정 적용',
      currentSeasonStats: { season, league: 'MLB', clubName: '샌디에이고 네비게이터스', g: 0, avg: 0, h: 0, hr: 0, rbi: 0, sb: 0, ops: 0 },
      seasonHistory: [
        { season: 2026, league: 'MLB', clubName: '샌디에이고 네비게이터스', g: 104, avg: 0.261, h: 89, hr: 11, rbi: 46, sb: 12, ops: 0.742 },
      ],
      transferHistory: [
        { date: '2025-12-20', season: 2026, eventType: '계약', fromClub: '키움 히어로즈', toClub: '샌디에이고 네비게이터스', note: 'APB 포스팅 4년 보장 1,500만 달러 계약' },
      ],
      mlbDebutSeason: 2026,
      militaryStatus: '군필',
      militaryNote: '상무 피닉스 전역 (군필)',
      isVerifiedRealPlayer: true,
    },
    {
      permanentId: 'KBO-OVR-0005',
      name: '배지훈',
      birthYear: 1999,
      birthDate: '1999-07-26',
      age: ageOf('1999-07-26', 1999),
      role: '타자',
      position: 'CF',
      ability: 76,
      potential: 80,
      originCategory: '아마추어직행',
      originalKboTeamId: null,
      league: 'AAA',
      clubName: '밀워키 파운더스',
      contractYearsRemaining: 1,
      annualSalaryUsdThousands: 780,
      status: '현역',
      returnRestrictionActive: false,
      returnRestrictionNote:
        '고교 졸업 후 해외 직행 (원소속팀 없음) — KBO 규약 제107조: 해외 계약 종료 후 2년 유예(최소 2029시즌~) 및 신인 드래프트 참가 + 유예기간 중 현역·사회복무요원 등 병역 의무 해결 필요',
      currentSeasonStats: { season, league: 'AAA', clubName: '밀워키 파운더스', g: 0, avg: 0, h: 0, hr: 0, rbi: 0, sb: 0, ops: 0 },
      seasonHistory: [
        { season: 2026, league: 'AAA', clubName: '밀워키 파운더스', g: 86, avg: 0.278, h: 92, hr: 5, rbi: 34, sb: 26, ops: 0.764 },
        { season: 2025, league: 'AAA', clubName: '피츠버그 스틸맨', g: 98, avg: 0.296, h: 112, hr: 6, rbi: 41, sb: 31, ops: 0.802 },
      ],
      transferHistory: [
        { date: '2018-03-10', season: 2018, eventType: '계약', fromClub: '경북고', toClub: '피츠버그 스틸맨', note: '고교 졸업 후 APB 국제 아마추어 계약' },
        { date: '2026-01-12', season: 2026, eventType: '이적', fromClub: '피츠버그 스틸맨', toClub: '뉴욕 메트로스', note: '웨이버 클레임 이적 (AAA 시러큐스)' },
        { date: '2026-08-12', season: 2026, eventType: '이적', fromClub: '뉴욕 메트로스', toClub: '밀워키 파운더스', note: '방출 후 밀워키 파운더스 합류' },
      ],
      mlbDebutSeason: 2022,
      militaryStatus: '미필',
      militaryDeferralReason: '미국 영주권 추진 등 국외 체류로 병역 연기',
      militaryNote:
        '병역 미필 (미국 영주권 추진 등으로 병역 연기 · KBO 활동을 위해 유예기간 중 현역/사회복무요원 등으로 군 문제 해결 필요)',
      isVerifiedRealPlayer: true,
    },
    {
      permanentId: 'KBO-OVR-0010',
      name: '박효진',
      birthYear: 1996,
      birthDate: '1996-04-07',
      age: ageOf('1996-04-07', 1996),
      role: '타자',
      position: '2B',
      ability: 74,
      potential: 76,
      originCategory: '아마추어직행',
      originalKboTeamId: null,
      league: 'FA/방출',
      clubName: 'FA/방출',
      contractYearsRemaining: 0,
      annualSalaryUsdThousands: 0,
      status: '방출대기',
      overseasContractEndDate: '2026-10-15',
      domesticEligibleDate: '2028-10-15',
      returnRestrictionActive: season < 2029,
      returnRestrictionNote:
        '고교 졸업 후 해외 직행 (야탑고 · 원소속팀 없음) — KBO 규약 제107조: 해외 계약 종료(2026-10-15) 후 2년 유예(최소 2029시즌~) 및 신인 드래프트 참가 + 유예기간 중 현역·사회복무요원 등 병역 의무 해결 필요',
      currentSeasonStats: { season, league: 'FA/방출', clubName: 'FA/방출', g: 0, avg: 0, h: 0, hr: 0, rbi: 0, sb: 0, ops: 0 },
      seasonHistory: [
        { season: 2025, league: 'AAA', clubName: '새크라멘토 오크스', g: 92, avg: 0.258, h: 84, hr: 7, rbi: 38, sb: 14, ops: 0.742 },
        { season: 2022, league: 'MLB', clubName: '피츠버그 스틸맨', g: 23, avg: 0.216, h: 11, hr: 2, rbi: 6, sb: 1, ops: 0.649 },
      ],
      transferHistory: [
        { date: '2014-07-03', season: 2014, eventType: '계약', fromClub: '야탑고', toClub: '뉴욕 엠파이어스', note: '고교 졸업 후 APB 국제 아마추어 계약 ($1,160,000)' },
        { date: '2021-07-26', season: 2021, eventType: '트레이드', fromClub: '뉴욕 엠파이어스', toClub: '피츠버그 스틸맨', note: 'APB 트레이드 이적 및 빅리그 출전' },
        { date: '2026-10-15', season: 2026, eventType: '방출', fromClub: '새크라멘토 오크스', toClub: 'FA/방출', note: '미국 생활 정리 · KBO 규약 제107조 2년 유예(2029시즌~) 및 병역 의무 해결 필요' },
      ],
      mlbDebutSeason: 2021,
      militaryStatus: '미필',
      militaryDeferralReason: '미국 영주권 추진 등 국외 체류로 병역 연기',
      militaryNote:
        '병역 미필 (미국 영주권 추진 등으로 병역 연기 · KBO 활동을 위해 유예기간 중 현역/사회복무요원 등으로 군 문제 해결 필요)',
      isVerifiedRealPlayer: true,
    },
    {
      permanentId: 'KBO-OVR-0006',
      name: '장현섭',
      birthYear: 2004,
      birthDate: '2004-03-14',
      age: ageOf('2004-03-14', 2004),
      role: '투수',
      position: 'SP',
      ability: 71,
      potential: 90,
      originCategory: '아마추어직행',
      originalKboTeamId: null,
      league: 'High-A',
      clubName: 'LA 모나크스',
      contractYearsRemaining: 4,
      annualSalaryUsdThousands: 90,
      signingBonusUsd: 900000,
      status: '현역',
      returnRestrictionActive: false,
      returnRestrictionNote: '아마추어 해외 직행 (마산용마고) — 해외 계약 종료 후 KBO 규약 제107조 2년 제한 적용',
      currentSeasonStats: { season, league: 'High-A', clubName: 'LA 모나크스', g: 0, w: 0, l: 0, era: 0, whip: 0, ip: 0, so: 0, hld: 0, sv: 0 },
      seasonHistory: [
        { season: 2025, league: 'Single-A', clubName: 'LA 모나크스', g: 19, w: 5, l: 3, era: 3.48, whip: 1.18, ip: 75.0, so: 98, hld: 0, sv: 0 },
      ],
      transferHistory: [
        { date: '2023-08-09', season: 2023, eventType: '계약', fromClub: '마산용마고', toClub: 'LA 모나크스', note: 'APB 국제 아마추어 계약 (계약금 $900,000)' },
      ],
      militaryStatus: '면제',
      militaryNote: '2022 항저우 아시안게임 금메달 (예술·체육요원)',
      isVerifiedRealPlayer: true,
    },
    {
      permanentId: 'KBO-OVR-0007',
      name: '심준식',
      birthYear: 2004,
      birthDate: '2004-04-09',
      age: ageOf('2004-04-09', 2004),
      role: '투수',
      position: 'SP',
      ability: 65,
      potential: 84,
      originCategory: '아마추어직행',
      originalKboTeamId: null,
      league: 'FA/방출',
      clubName: 'FA/방출',
      contractYearsRemaining: 0,
      annualSalaryUsdThousands: 0,
      signingBonusUsd: 750000,
      status: '방출대기',
      overseasContractEndDate: '2026-10-01',
      domesticEligibleDate: '2028-10-01',
      returnRestrictionActive: season < 2029,
      returnRestrictionNote: '뉴욕 메트로스 마이너 방출(2026-10-01) — KBO 규약 제107조 2년 제한 적용 (국내 드래프트 가능일: 2028-10-01)',
      currentSeasonStats: { season, league: 'FA/방출', clubName: 'FA/방출', g: 0, w: 0, l: 0, era: 0, whip: 0, ip: 0, so: 0, hld: 0, sv: 0 },
      seasonHistory: [
        { season: 2025, league: 'Rookie', clubName: '마이애미 리프스', g: 14, w: 3, l: 2, era: 3.65, whip: 1.24, ip: 49.1, so: 64, hld: 0, sv: 0 },
      ],
      transferHistory: [
        { date: '2023-01-16', season: 2023, eventType: '계약', fromClub: '덕수고', toClub: '피츠버그 스틸맨', note: 'APB 국제 아마추어 계약 ($750,000)' },
        { date: '2024-07-30', season: 2024, eventType: '트레이드', fromClub: '피츠버그 스틸맨', toClub: '마이애미 리프스', note: 'APB 마감 트레이드 이적' },
        { date: '2026-04-15', season: 2026, eventType: '이적', fromClub: '마이애미 리프스', toClub: '뉴욕 메트로스', note: '마이애미 방출 후 뉴욕 메트로스 마이너 계약' },
        { date: '2026-10-01', season: 2026, eventType: '방출', fromClub: '뉴욕 메트로스', toClub: 'FA/방출', note: '시즌 종료 후 방출 · KBO 제107조 2년 유예 적용' },
      ],
      militaryStatus: '미필',
      militaryNote: '미필',
      isVerifiedRealPlayer: true,
    },
    {
      permanentId: 'KBO-OVR-0008',
      name: '엄형철',
      birthYear: 2004,
      birthDate: '2004-04-24',
      age: ageOf('2004-04-24', 2004),
      role: '타자',
      position: 'C',
      ability: 70,
      potential: 84,
      originCategory: '아마추어직행',
      originalKboTeamId: null,
      league: 'AA',
      clubName: '캔자스시티 크라운스',
      contractYearsRemaining: 3,
      annualSalaryUsdThousands: 85,
      status: '현역',
      returnRestrictionActive: false,
      returnRestrictionNote: '아마추어 해외 직행 (경기상고) — 해외 계약 종료 후 KBO 규약 제107조 2년 제한 적용',
      currentSeasonStats: { season, league: 'AA', clubName: '캔자스시티 크라운스', g: 0, pa: 0, avg: 0, obp: 0, h: 0, hr: 0, rbi: 0, sb: 0, ops: 0 },
      seasonHistory: [
        { season: 2026, league: 'High-A', clubName: '캔자스시티 크라운스', g: 88, pa: 344, ab: 304, avg: 0.270, obp: 0.349, h: 82, hr: 11, rbi: 48, sb: 4, ops: 0.788 },
        { season: 2025, league: 'Single-A', clubName: '캔자스시티 크라운스', g: 82, pa: 328, ab: 292, avg: 0.264, obp: 0.341, h: 77, hr: 9, rbi: 43, sb: 3, ops: 0.768 },
      ],
      transferHistory: [
        { date: '2022-07-04', season: 2022, eventType: '계약', fromClub: '경기상고', toClub: '캔자스시티 크라운스', note: '고교 졸업 후 APB 국제 아마추어 계약' },
        { date: '2026-08-18', season: 2026, eventType: '승격', fromClub: '캔자스시티 크라운스 (High-A)', toClub: '캔자스시티 크라운스 (AA)', fromLeague: 'High-A', toLeague: 'AA', note: '한국인 포수 최초 마이너리그 더블A(AA) 승격' },
      ],
      militaryStatus: '미필',
      militaryNote: '미필',
      isVerifiedRealPlayer: true,
    },
  ];
}
