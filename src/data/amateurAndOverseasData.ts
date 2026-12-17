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
  { clubName: '뉴욕 양키스', shortName: 'NYY', division: 'AL 동부', maxBonusPoolUsd: 5280000, remainingBonusPoolUsd: 5280000, focusRole: '투수' },
  { clubName: '보스턴 레드삭스', shortName: 'BOS', division: 'AL 동부', maxBonusPoolUsd: 5920000, remainingBonusPoolUsd: 5920000, focusRole: '균형' },
  { clubName: '토론토 블루제이스', shortName: 'TOR', division: 'AL 동부', maxBonusPoolUsd: 5400000, remainingBonusPoolUsd: 5400000, focusRole: '균형' },
  { clubName: '볼티모어 오리올스', shortName: 'BAL', division: 'AL 동부', maxBonusPoolUsd: 6520000, remainingBonusPoolUsd: 6520000, focusRole: '타자' },
  { clubName: '탬파베이 레이스', shortName: 'TB', division: 'AL 동부', maxBonusPoolUsd: 6260000, remainingBonusPoolUsd: 6260000, focusRole: '투수' },
  // AL Central
  { clubName: '클리블랜드 가디언스', shortName: 'CLE', division: 'AL 중부', maxBonusPoolUsd: 6520000, remainingBonusPoolUsd: 6520000, focusRole: '투수' },
  { clubName: '미네소타 트윈스', shortName: 'MIN', division: 'AL 중부', maxBonusPoolUsd: 6260000, remainingBonusPoolUsd: 6260000, focusRole: '균형' },
  { clubName: '디트로이트 타이거스', shortName: 'DET', division: 'AL 중부', maxBonusPoolUsd: 6840000, remainingBonusPoolUsd: 6840000, focusRole: '투수' },
  { clubName: '캔자스시티 로열스', shortName: 'KC', division: 'AL 중부', maxBonusPoolUsd: 6840000, remainingBonusPoolUsd: 6840000, focusRole: '타자' },
  { clubName: '시카고 화이트삭스', shortName: 'CWS', division: 'AL 중부', maxBonusPoolUsd: 6260000, remainingBonusPoolUsd: 6260000, focusRole: '타자' },
  // AL West
  { clubName: '휴스턴 애스트로스', shortName: 'HOU', division: 'AL 서부', maxBonusPoolUsd: 5150000, remainingBonusPoolUsd: 5150000, focusRole: '투수' },
  { clubName: '텍사스 레인저스', shortName: 'TEX', division: 'AL 서부', maxBonusPoolUsd: 5850000, remainingBonusPoolUsd: 5850000, focusRole: '균형' },
  { clubName: '시애틀 매리너스', shortName: 'SEA', division: 'AL 서부', maxBonusPoolUsd: 6150000, remainingBonusPoolUsd: 6150000, focusRole: '투수' },
  { clubName: 'LA 에인절스', shortName: 'LAA', division: 'AL 서부', maxBonusPoolUsd: 5850000, remainingBonusPoolUsd: 5850000, focusRole: '타자' },
  { clubName: '애슬레틱스', shortName: 'ATH', division: 'AL 서부', maxBonusPoolUsd: 7110000, remainingBonusPoolUsd: 7110000, focusRole: '균형' },
  // NL East
  { clubName: '애틀랜타 브레이브스', shortName: 'ATL', division: 'NL 동부', maxBonusPoolUsd: 5400000, remainingBonusPoolUsd: 5400000, focusRole: '투수' },
  { clubName: '필라델피아 필리스', shortName: 'PHI', division: 'NL 동부', maxBonusPoolUsd: 5400000, remainingBonusPoolUsd: 5400000, focusRole: '균형' },
  { clubName: '뉴욕 메츠', shortName: 'NYM', division: 'NL 동부', maxBonusPoolUsd: 5650000, remainingBonusPoolUsd: 5650000, focusRole: '타자' },
  { clubName: '마이애미 말린스', shortName: 'MIA', division: 'NL 동부', maxBonusPoolUsd: 6840000, remainingBonusPoolUsd: 6840000, focusRole: '투수' },
  { clubName: '워싱턴 내셔널스', shortName: 'WSH', division: 'NL 동부', maxBonusPoolUsd: 6260000, remainingBonusPoolUsd: 6260000, focusRole: '타자' },
  // NL Central
  { clubName: '시카고 컵스', shortName: 'CHC', division: 'NL 중부', maxBonusPoolUsd: 5920000, remainingBonusPoolUsd: 5920000, focusRole: '균형' },
  { clubName: '밀워키 브루어스', shortName: 'MIL', division: 'NL 중부', maxBonusPoolUsd: 6520000, remainingBonusPoolUsd: 6520000, focusRole: '투수' },
  { clubName: '세인트루이스 카디널스', shortName: 'STL', division: 'NL 중부', maxBonusPoolUsd: 6260000, remainingBonusPoolUsd: 6260000, focusRole: '균형' },
  { clubName: '신시내티 레즈', shortName: 'CIN', division: 'NL 중부', maxBonusPoolUsd: 7110000, remainingBonusPoolUsd: 7110000, focusRole: '타자' },
  { clubName: '피츠버그 파이리츠', shortName: 'PIT', division: 'NL 중부', maxBonusPoolUsd: 7110000, remainingBonusPoolUsd: 7110000, focusRole: '투수' },
  // NL West
  { clubName: 'LA 다저스', shortName: 'LAD', division: 'NL 서부', maxBonusPoolUsd: 5150000, remainingBonusPoolUsd: 5150000, focusRole: '투수' },
  { clubName: '샌디에이고 파드리스', shortName: 'SD', division: 'NL 서부', maxBonusPoolUsd: 5850000, remainingBonusPoolUsd: 5850000, focusRole: '균형' },
  { clubName: '샌프란시스코 자이언츠', shortName: 'SF', division: 'NL 서부', maxBonusPoolUsd: 5650000, remainingBonusPoolUsd: 5650000, focusRole: '타자' },
  { clubName: '애리조나 다이아몬드백스', shortName: 'ARI', division: 'NL 서부', maxBonusPoolUsd: 6520000, remainingBonusPoolUsd: 6520000, focusRole: '타자' },
  { clubName: '콜로라도 로키스', shortName: 'COL', division: 'NL 서부', maxBonusPoolUsd: 6840000, remainingBonusPoolUsd: 6840000, focusRole: '타자' },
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
 * 해외파 선수 기준선 — 가상 리그 전환(2026-12-18)
 * - 실존 해외파 선수 정보는 기본 게임에 포함하지 않고, 독립 생성한 가상 해외파 12명으로 시작합니다.
 * - 같은 시즌 값이면 항상 같은 명단(결정적 생성) · 기록·계약·이적 이력 모두 가상
 */
export function buildVerifiedOverseasBaseline(season: number): OverseasPlayerRecord[] {
  let s = 202718;
  const rnd = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];
  const NAMES = ['서윤겸', '한도율', '문태찬', '정하겸', '유시헌', '배준결', '임서후', '강율찬', '오태겸', '송민결', '홍도건', '차윤혁'];
  const SPECS: { role: '투수' | '타자'; position: Position; league: OverseasPlayerRecord['league']; club: string; ability: number; age: number; kbo: boolean }[] = [
    { role: '타자', position: 'SS', league: 'MLB', club: '시애틀 매리너스', ability: 80, age: 28, kbo: true },
    { role: '투수', position: 'SP', league: 'MLB', club: '애리조나 다이아몬드백스', ability: 79, age: 30, kbo: true },
    { role: '타자', position: 'CF', league: 'MLB', club: '탬파베이 레이스', ability: 77, age: 27, kbo: true },
    { role: '투수', position: 'RP', league: 'AAA', club: '디트로이트 타이거스', ability: 70, age: 26, kbo: false },
    { role: '타자', position: '2B', league: 'AAA', club: '피츠버그 파이리츠', ability: 69, age: 25, kbo: false },
    { role: '투수', position: 'SP', league: 'AA', club: '볼티모어 오리올스', ability: 64, age: 22, kbo: false },
    { role: '타자', position: 'C', league: 'AA', club: '캔자스시티 로열스', ability: 62, age: 23, kbo: false },
    { role: '투수', position: 'RP', league: 'High-A', club: '보스턴 레드삭스', ability: 58, age: 21, kbo: false },
    { role: '타자', position: 'RF', league: 'High-A', club: '텍사스 레인저스', ability: 57, age: 20, kbo: false },
    { role: '투수', position: 'SP', league: 'Single-A', club: '시카고 컵스', ability: 52, age: 19, kbo: false },
    { role: '투수', position: 'SP', league: 'NPB', club: '일본 프로야구 구단', ability: 74, age: 29, kbo: true },
    { role: '타자', position: '1B', league: 'NPB', club: '일본 프로야구 구단', ability: 72, age: 31, kbo: true },
  ];
  const KBO_TEAM_IDS = ['LG', '한화', 'SSG', '삼성', 'NC', 'KT', '롯데', 'KIA', '두산', '키움'] as const;
  return SPECS.map((sp, i) => {
    const birthYear = season - sp.age;
    const birthDate = `${birthYear}-${String(1 + Math.floor(rnd() * 12)).padStart(2, '0')}-${String(1 + Math.floor(rnd() * 28)).padStart(2, '0')}`;
    const originTeam = sp.kbo ? pick(KBO_TEAM_IDS) : null;
    const pitcher = sp.role === '투수';
    const lastSeason = season - 1;
    const statLine = pitcher
      ? { season: lastSeason, league: sp.league, clubName: sp.club, g: 20 + Math.floor(rnd() * 30), w: Math.floor(rnd() * 12), l: Math.floor(rnd() * 9), era: Math.round((2.8 + rnd() * 2.6) * 100) / 100, ip: 40 + Math.floor(rnd() * 120), so: 40 + Math.floor(rnd() * 120) }
      : { season: lastSeason, league: sp.league, clubName: sp.club, g: 60 + Math.floor(rnd() * 80), avg: Math.round((0.24 + rnd() * 0.07) * 1000) / 1000, h: 60 + Math.floor(rnd() * 90), hr: Math.floor(rnd() * 20), rbi: 20 + Math.floor(rnd() * 60), sb: Math.floor(rnd() * 15), ops: Math.round((0.68 + rnd() * 0.18) * 1000) / 1000 };
    const major = sp.league === 'MLB';
    return {
      permanentId: `KBO-OVR-V${String(i + 1).padStart(3, '0')}`,
      name: NAMES[i],
      birthYear,
      birthDate,
      age: calculateKoreanFullAge(birthDate, `${season}-01-01`) ?? sp.age,
      role: sp.role,
      position: sp.position,
      ability: sp.ability,
      potential: Math.min(99, sp.ability + (sp.age <= 23 ? 10 + Math.floor(rnd() * 8) : Math.floor(rnd() * 3))),
      isForeign: false,
      nationality: '한국',
      originCategory: sp.kbo ? 'KBO출신(포스팅·FA)' : '아마추어직행',
      originalKboTeamId: originTeam,
      league: sp.league,
      clubName: sp.club,
      contractYearsRemaining: 1 + Math.floor(rnd() * 3),
      annualSalaryUsdThousands: major ? 2000 + Math.floor(rnd() * 8000) : sp.league === 'NPB' ? 900 + Math.floor(rnd() * 1500) : 60 + Math.floor(rnd() * 120),
      contractType: major ? '메이저보장' : sp.league === 'NPB' ? '메이저보장' : sp.kbo ? '스플릿' : '마이너계약',
      minorOptionsRemaining: major ? 1 : 3,
      status: '현역',
      returnRestrictionActive: !sp.kbo,
      returnRestrictionNote: sp.kbo
        ? `가상 해외파 · 국내 복귀 시 원소속 구단 복귀 규정 적용`
        : '가상 해외파 · 아마추어 해외 직행 (국내 복귀 시 계약 종료 후 2년 제한)',
      currentSeasonStats: { season, league: sp.league, clubName: sp.club, g: 0 },
      seasonHistory: [statLine],
      transferHistory: [
        { date: `${lastSeason - 1}-12-15`, season: lastSeason, eventType: '계약', fromClub: sp.kbo && originTeam ? `${originTeam} (KBO)` : '아마추어', toClub: sp.club, note: '가상 해외 진출 계약' },
      ],
      mlbDebutSeason: major ? lastSeason - Math.floor(rnd() * 2) : undefined,
      militaryStatus: sp.age >= 26 ? '군필' : '미필',
      militaryNote: '가상 해외파 선수',
    } as OverseasPlayerRecord;
  });
}
