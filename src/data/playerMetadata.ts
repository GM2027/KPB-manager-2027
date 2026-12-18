import { legacyFnv } from './legacyNameSeeds';
import { KBO_OFFICIAL_HANDEDNESS } from './kboOfficialHandedness';
import { emptyBatterStats, emptyPitcherStats } from '../engine/stats';
import {
  BatterStats,
  CareerBatterStats,
  CareerPitcherStats,
  CareerSave,
  HiddenTrait,
  PitcherStats,
  Player,
  PlayerAcquisitionInfo,
  PlayerContract,
  PlayerGrowthCurveProfile,
  Position,
  TeamId,
  V18SeasonStatRecord,
} from '../types/kbo';
import { ALL_TEAM_IDS, KBO_TEAMS, TEAM_IDS } from './kboTeams';

/**
 * 국적별 국기 이모지 및 표시 유틸
 */
export const NATIONALITY_FLAGS: Record<string, string> = {
  한국: '🇰🇷',
  미국: '🇺🇸',
  베네수엘라: '🇻🇪',
  도미니카: '🇩🇴',
  도미니카공화국: '🇩🇴',
  쿠바: '🇨🇺',
  파나마: '🇵🇦',
  푸에르토리코: '🇵🇷',
  콜롬비아: '🇨🇴',
  멕시코: '🇲🇽',
  캐나다: '🇨🇦',
  호주: '🇦🇺',
  일본: '🇯🇵',
  대만: '🇹🇼',
  네덜란드: '🇳🇱',
};

export function getNationalityDisplay(nationality?: string): { flag: string; label: string } {
  const nat = nationality ?? '한국';
  return {
    flag: NATIONALITY_FLAGS[nat] ?? '🌐',
    label: nat,
  };
}

/**
 * 2026 KBO 10개 구단 실존 외국인·아시아쿼터 선수 국적 매핑
 */
export const REAL_FOREIGN_NATIONALITIES: Record<string, string> = {
  // LG
  '세풀데나스 말로켈': '베네수엘라',
  말로켈: '베네수엘라',
  '크레켈 에스칼턴': '미국',
  에스칼턴: '미국',
  '덴데나스 오캄웰': '미국',
  덴데나스: '미국',
  '비야윅 이바라': '호주',
  이바라: '호주',
  '설리라 오스녜스': '미국',
  벡: '미국',
  '로스라일 펜데인': '호주',
  펜데인: '호주',
  // 한화
  '애버라 위트레알': '베네수엘라',
  위트레알: '베네수엘라',
  '랭번 세풀번': '미국',
  캐스란테: '베네수엘라',
  '설리베다 캐스란테': '베네수엘라',
  랴오쯔양: '대만',
  '웰스턴 웰데인': '미국',
  웰데인: '미국',
  '오스로브 세풀로브': '미국',
  세풀로브: '미국',
  // SSG
  '던즐리 세풀번': '미국',
  세풀번: '미국',
  '베일녜스 웰포': '미국',
  웰포: '미국',
  '페냐리 카르로브': '쿠바',
  카르로브: '쿠바',
  '스톤턴 홀웰스': '일본',
  스톤턴: '일본',
  하야쿠라: '일본',
  '베일먼 페냐랜더': '베네수엘라',
  페냐랜더: '베네수엘라',
  '던모어 애버모어': '미국',
  애버모어: '미국',
  '몬타레알 애시필드': '미국',
  애시필드: '미국',
  '던데나스 애버포드': '일본',
  던데나스: '일본',
  // 삼성
  '손다스턴 로스로우': '파나마',
  로스로우: '파나마',
  '던너 하그포': '호주',
  하그포: '호주',
  '애시스턴 피츠포': '미국',
  피츠포: '미국',
  '스톤녜스 캐스턴': '도미니카공화국',
  캐스턴: '도미니카공화국',
  '사쿠노스케 페냐브리지': '일본',
  사쿠노스케: '일본',
  // NC
  '그레이베다 애시로우': '미국',
  그레이베다: '미국',
  '던웨이 엘리웨이': '캐나다',
  엘리웨이: '캐나다',
  '애시스턴 펜로우': '미국',
  펜로우: '미국',
  '하그라 크레웨이': '일본',
  아오미야: '일본',
  // KT
  '애시스턴 하트웰': '미국',
  하트웰: '미국',
  '비야필드 던라일': '미국',
  던라일: '미국',
  '하그웰스 오캄이크': '미국',
  오캄이크: '미국',
  '하야하라 에스칼라': '일본',
  '하야하라 히이시로': '일본',
  하야하라: '일본',
  '웰브리지 랭로사': '미국',
  랭로사: '미국',
  '하그포드 카르랜더': '호주',
  카르랜더: '호주',
  // 롯데
  '엘리포 위트모어': '도미니카공화국',
  위트모어: '도미니카공화국',
  '노스내시 에스칼이크': '미국',
  에스칼이크: '미국',
  '몬타로브 덴웨이': '베네수엘라',
  덴웨이: '베네수엘라',
  '메리윅 하트란테': '일본',
  메리윅: '일본',
  츠키미야: '일본',
  '그레이라 홀웰스': '일본',
  그레이라: '일본',
  // KIA
  '비야웨더 홀리': '미국',
  홀리: '미국',
  '하트이크 손다로브': '미국',
  손다로브: '미국',
  '이바로브 오캄리': '베네수엘라',
  오캄리: '베네수엘라',
  '오캄모어 펜윅': '호주',
  펜윅: '호주',
  '칼로사 로스턴': '일본',
  칼로사: '일본',
  // 두산
  '던너 포트베다': '미국',
  몬타로사: '미국',
  '캘러레알 리드버그': '미국',
  리드버그: '미국',
  '메리레알 카르필드': '미국',
  카르필드: '미국',
  '리드스트 던켈': '일본',
  리드스트: '일본',
  키리하라: '일본',
  '오스라일 엘리즐리': '베네수엘라',
  엘리즐리: '베네수엘라',
  '노스포 엘리버그': '일본',
  노스포: '일본',
  // 키움
  '오캄라 노스라일': '도미니카공화국',
  노스라일: '도미니카공화국',
  '던턴 페냐웰스': '미국',
  페냐웰스: '미국',
  '엘리내시 말로웨더': '미국',
  말로웨더: '미국',
  '베일란테 히이조노': '일본',
  히이조노: '일본',
  '메리리 크레녜스': '미국',
  크레녜스: '미국',
  '스톤레알 몬타번': '일본',
  스톤레알: '일본',
};

export function resolveRealForeignNationality(
  playerName: string,
  category: '국내' | '외국인' | '아시아쿼터',
  sourceNationality?: string | null
): string {
  if (category === '국내') return '한국';
  const cleanName = (playerName ?? '').trim();
  const known = REAL_FOREIGN_NATIONALITIES[cleanName];
  if (known) return known;
  const src = (sourceNationality ?? '').trim();
  if (src && src !== '아시아쿼터' && src !== '외국인' && src !== '미확인') {
    if (src === '도미니카') return '도미니카공화국';
    return src;
  }
  return category === '아시아쿼터' ? '일본' : '미국';
}

/**
 * 2026 KBO 10개 구단 실존 외국인·아시아쿼터 선수 직전 리그 및 소속 구단
 */
export const REAL_FOREIGN_PREVIOUS_CLUBS: Record<string, string> = {
  // LG
  '세풀데나스 말로켈': 'MLB 마이애미 말린스 · AAA 잭슨빌 점보슈림프',
  말로켈: 'MLB 마이애미 말린스 · AAA 잭슨빌 점보슈림프',
  '크레켈 에스칼턴': 'AAA 버팔로 바이슨스 (토론토 산하)',
  에스칼턴: 'AAA 버팔로 바이슨스 (토론토 산하)',
  '덴데나스 오캄웰': 'MLB 샌프란시스코 자이언츠 · AAA 새크라멘토',
  덴데나스: 'MLB 샌프란시스코 자이언츠 · AAA 새크라멘토',
  '비야윅 이바라': 'ABL 멜버른 에이시스 · AA 위치타 (미네소타 산하)',
  이바라: 'ABL 멜버른 에이시스 · AA 위치타 (미네소타 산하)',
  '설리라 오스녜스': 'MLB 샌프란시스코 자이언츠 · AAA 새크라멘토',
  '로스라일 펜데인': 'ABL 멜버른 에이시스 · KBO LG 트윈스',
  // 한화
  '애버라 위트레알': 'AAA 톨레도 머드헨스 (디트로이트 산하)',
  '랭번 세풀번': 'MLB 텍사스 레인저스 · AAA 라운드록 익스프레스',
  '한화:세풀번': 'MLB 텍사스 레인저스 · AAA 라운드록 익스프레스',
  캐스란테: 'AAA 아이오와 컵스 (시카고 컵스 산하)',
  '설리베다 캐스란테': 'AAA 아이오와 컵스 (시카고 컵스 산하)',
  랴오쯔양: 'NPB 도호쿠 라쿠텐 골든이글스 (2군)',
  '웰스턴 웰데인': 'AAA 버팔로 바이슨스 (토론토 산하)',
  '오스로브 세풀로브': 'MLB 탬파베이 레이스 · MLB 시카고 화이트삭스',
  // SSG
  '던즐리 세풀번': 'MLB 밀워키 브루어스 · AAA 내슈빌 사운즈',
  'SSG:세풀번': 'MLB 밀워키 브루어스 · AAA 내슈빌 사운즈',
  세풀번: 'MLB 밀워키 브루어스 · AAA 내슈빌 사운즈',
  '베일녜스 웰포': 'MLB 마이애미 말린스 · AAA 잭슨빌 점보슈림프',
  웰포: 'MLB 마이애미 말린스 · AAA 잭슨빌 점보슈림프',
  '페냐리 카르로브': 'MLB 애틀랜타 브레이브스 · KBO SSG',
  카르로브: 'MLB 애틀랜타 브레이브스 · KBO SSG',
  '스톤턴 홀웰스': 'NPB 후쿠오카 소프트뱅크 호크스',
  스톤턴: 'NPB 후쿠오카 소프트뱅크 호크스',
  '베일먼 페냐랜더': 'MLB 클리블랜드 가디언스 · KBO SSG 랜더스',
  '던모어 애버모어': 'MLB 신시내티 레즈 · MLB 밀워키 브루어스',
  '몬타레알 애시필드': 'MLB 신시내티 레즈 · AAA 루이빌 배츠',
  '던데나스 애버포드': 'NPB 치바 롯데 마린스 · 일본 독립리그 MVP',
  // 삼성
  '손다스턴 로스로우': 'MLB 뉴욕 메츠 · KBO 키움 히어로즈',
  로스로우: 'MLB 뉴욕 메츠 · KBO 키움 히어로즈',
  '던너 하그포': 'MLB 오클랜드 애슬레틱스 · AAA 라스베이거스',
  하그포: 'MLB 오클랜드 애슬레틱스 · AAA 라스베이거스',
  '스톤녜스 캐스턴': 'MLB 마이애미 말린스 · LMB 멕시코시티',
  캐스턴: 'MLB 마이애미 말린스 · LMB 멕시코시티',
  '사쿠노스케 페냐브리지': 'NPB 요코하마 DeNA 베이스타스 (2군)',
  사쿠노스케: 'NPB 요코하마 DeNA 베이스타스 (2군)',
  // NC
  '그레이베다 애시로우': 'AAA 아이오와 컵스 (시카고 컵스 산하)',
  그레이베다: 'AAA 아이오와 컵스 (시카고 컵스 산하)',
  '던웨이 엘리웨이': 'AAA 오마하 스톰체이서스 (캔자스시티 산하)',
  엘리웨이: 'AAA 오마하 스톰체이서스 (캔자스시티 산하)',
  '애시스턴 펜로우': 'NPB 히로시마 도요 카프 · MLB 시카고 화이트삭스',
  펜로우: 'NPB 히로시마 도요 카프 · MLB 시카고 화이트삭스',
  '하그라 크레웨이': 'NPB 요미우리 자이언츠',
  아오미야: 'NPB 요미우리 자이언츠',
  // KT
  '애시스턴 하트웰': 'MLB 캔자스시티 로열스 · AAA 오클라호마시티',
  하트웰: 'MLB 캔자스시티 로열스 · AAA 오클라호마시티',
  '비야필드 던라일': 'MLB 미네소타 트윈스 · AAA 세인트폴 세인츠',
  던라일: 'MLB 미네소타 트윈스 · AAA 세인트폴 세인츠',
  '하그웰스 오캄이크': 'MLB 콜로라도 로키스 · AAA 앨버커키',
  오캄이크: 'MLB 콜로라도 로키스 · AAA 앨버커키',
  '하야하라 에스칼라': 'NPB 독립리그 도쿠시마 인디고삭스',
  하야하라: 'NPB 독립리그 도쿠시마 인디고삭스',
  '웰브리지 랭로사': 'MLB LA 에인절스 · KBO KT 위즈',
  '하그포드 카르랜더': 'MLB 미네소타 트윈스 · ABL 멜버른 에이시스',
  // 롯데
  '엘리포 위트모어': 'NPB 도쿄 야쿠르트 스왈로스 · MLB 밀워키',
  위트모어: 'NPB 도쿄 야쿠르트 스왈로스 · MLB 밀워키',
  '노스내시 에스칼이크': 'NPB 한신 타이거스 · MLB 토론토 블루제이스',
  에스칼이크: 'NPB 한신 타이거스 · MLB 토론토 블루제이스',
  '몬타로브 덴웨이': 'MLB 디트로이트 타이거스 · AAA 샬럿 나이츠',
  덴웨이: 'MLB 디트로이트 타이거스 · AAA 샬럿 나이츠',
  '메리윅 하트란테': 'NPB 요코하마 DeNA 베이스타스',
  메리윅: 'NPB 요코하마 DeNA 베이스타스',
  '그레이라 홀웰스': '일본 사회인야구 · KBO 롯데 자이언츠',
  // KIA
  '비야웨더 홀리': 'MLB 세인트루이스 카디널스 · AAA 멤피스 레드버즈',
  홀리: 'MLB 세인트루이스 카디널스 · AAA 멤피스 레드버즈',
  '하트이크 손다로브': 'MLB 마이애미 말린스 · AAA 잭슨빌 점보슈림프',
  손다로브: 'MLB 마이애미 말린스 · AAA 잭슨빌 점보슈림프',
  '이바로브 오캄리': 'MLB 콜로라도 로키스 · LMB 멕시코리그',
  오캄리: 'MLB 콜로라도 로키스 · LMB 멕시코리그',
  '오캄모어 펜윅': 'ABL 멜버른 에이시스 · AAA 엘파소 (샌디에이고 산하)',
  펜윅: 'ABL 멜버른 에이시스 · AAA 엘파소 (샌디에이고 산하)',
  '칼로사 로스턴': '일본 독립리그 도쿠시마 · KBO SSG·두산·KIA',
  // 두산
  '던너 포트베다': 'MLB 로스앤젤레스 다저스 · AAA 오클라호마시티',
  몬타로사: 'MLB 로스앤젤레스 다저스 · AAA 오클라호마시티',
  '캘러레알 리드버그': 'MLB 시카고 화이트삭스 · KBO 두산 베어스',
  리드버그: 'MLB 시카고 화이트삭스 · KBO 두산 베어스',
  '메리레알 카르필드': 'MLB 오클랜드 애슬레틱스 · AAA 라스베이거스',
  카르필드: 'MLB 오클랜드 애슬레틱스 · AAA 라스베이거스',
  '리드스트 던켈': 'NPB 사이타마 세이부 라이온즈',
  리드스트: 'NPB 사이타마 세이부 라이온즈',
  '오스라일 엘리즐리': 'MLB LA 에인절스 · MLB 애틀랜타 브레이브스',
  '노스포 엘리버그': '일본 독립리그 · KBO 두산 베어스',
  // 키움
  '오캄라 노스라일': 'NPB 한신 타이거스 · KBO 두산 베어스',
  노스라일: 'NPB 한신 타이거스 · KBO 두산 베어스',
  '던턴 페냐웰스': 'AAA 더럼 불스 (탬파베이 산하)',
  페냐웰스: 'AAA 더럼 불스 (탬파베이 산하)',
  '엘리내시 말로웨더': 'MLB 샌프란시스코 자이언츠 · AAA 새크라멘토',
  말로웨더: 'MLB 샌프란시스코 자이언츠 · AAA 새크라멘토',
  '베일란테 히이조노': 'NPB 도쿄 야쿠르트 스왈로스',
  히이조노: 'NPB 도쿄 야쿠르트 스왈로스',
  '메리리 크레녜스': 'MLB 밀워키 브루어스 · KBO 키움 히어로즈',
  '스톤레알 몬타번': 'NPB 주니치 드래곤즈 · NPB 홋카이도 닛폰햄 파이터스',
};

/**
 * 2026 KBO 타 구단 개막 주전 9인 실존 자연 포지션 + 고유 선발 수비 위치 매핑 (한 자리에 한 포지션, DH는 타 포지션 겸임 가능)
 */
export const REAL_KBO_HITTER_POSITIONS: Record<
  TeamId,
  Record<string, { position: Position; lineupPos?: Position }>
> = {
  한화: {
    양겸종: { position: 'LF', lineupPos: 'LF' },
    캐스란테: { position: 'RF', lineupPos: 'RF' },
    조유민: { position: '3B', lineupPos: '3B' },
    남정민: { position: 'DH', lineupPos: 'DH' },
    차시한: { position: '1B', lineupPos: '1B' },
    안상수: { position: 'C', lineupPos: 'C' },
    김로완: { position: '2B', lineupPos: '2B' },
    이호규: { position: 'CF', lineupPos: 'CF' },
    안민태: { position: 'SS', lineupPos: 'SS' },
  },
  LG: {
    박하엽: { position: 'RF', lineupPos: 'RF' },
    이동기: { position: 'LF', lineupPos: 'LF' },
    이은혁: { position: '3B', lineupPos: '3B' },
    덴데나스: { position: '1B', lineupPos: '1B' },
    서현찬: { position: 'C', lineupPos: 'C' },
    황효현: { position: 'SS', lineupPos: 'SS' },
    백예섭: { position: 'CF', lineupPos: 'CF' },
    손호철: { position: '2B', lineupPos: '2B' },
    고형석: { position: '3B', lineupPos: 'DH' },
  },
  두산: {
    정훈식: { position: 'CF', lineupPos: 'CF' },
    김태열: { position: 'LF', lineupPos: 'LF' },
    박찬윤: { position: 'C', lineupPos: 'C' },
    한재결: { position: '1B', lineupPos: '1B' },
    카르필드: { position: 'RF', lineupPos: 'RF' },
    배유종: { position: '2B', lineupPos: '2B' },
    김진규: { position: 'SS', lineupPos: 'SS' },
    허세근: { position: '3B', lineupPos: '3B' },
    정지현: { position: 'LF', lineupPos: 'DH' },
  },
  KT: {
    성호오: { position: 'CF', lineupPos: 'CF' },
    김유석: { position: 'DH', lineupPos: 'DH' },
    박강완: { position: 'RF', lineupPos: 'RF' },
    정선하: { position: 'C', lineupPos: 'C' },
    서지하: { position: '3B', lineupPos: '3B' },
    오캄이크: { position: 'LF', lineupPos: 'LF' },
    이세환: { position: 'SS', lineupPos: 'SS' },
    이은엽: { position: '2B', lineupPos: '2B' },
    이휘진: { position: 'LF', lineupPos: 'LF' },
    이세현: { position: '1B', lineupPos: '1B' },
  },
  키움: {
    김진엽: { position: 'CF', lineupPos: 'CF' },
    한승교: { position: 'SS', lineupPos: 'SS' },
    말로웨더: { position: '1B', lineupPos: '1B' },
    박우완: { position: '3B', lineupPos: '3B' },
    최윤수: { position: 'LF', lineupPos: 'DH' },
    박동교: { position: 'RF', lineupPos: 'RF' },
    조도교: { position: 'C', lineupPos: 'C' },
    김인서: { position: '2B', lineupPos: '2B' },
    정하섭: { position: 'LF', lineupPos: 'LF' },
  },
  SSG: {
    이도엽: { position: 'CF', lineupPos: 'CF' },
    이나빈: { position: 'SS', lineupPos: 'SS' },
    이율: { position: '3B', lineupPos: '3B' },
    성태훈: { position: 'LF', lineupPos: 'LF' },
    '몬타레알 애시필드': { position: 'RF', lineupPos: 'RF' },
    카르로브: { position: 'LF', lineupPos: 'LF' },
    정인규: { position: 'DH', lineupPos: 'DH' },
    한준식: { position: '1B', lineupPos: '1B' },
    김수현: { position: 'RF', lineupPos: 'RF' },
    최동오: { position: 'C', lineupPos: 'C' },
    김윤규: { position: '2B', lineupPos: '2B' },
  },
  NC: {
    민범영: { position: '2B', lineupPos: '2B' },
    박진서: { position: 'SS', lineupPos: 'SS' },
    심규완: { position: 'RF', lineupPos: 'RF' },
    펜로우: { position: '1B', lineupPos: '1B' },
    권수오: { position: 'LF', lineupPos: 'LF' },
    윤진혁: { position: '3B', lineupPos: '3B' },
    정효태: { position: '3B', lineupPos: 'DH' },
    김승겸: { position: 'C', lineupPos: 'C' },
    한영윤: { position: 'CF', lineupPos: 'CF' },
  },
  KIA: {
    김결빈: { position: '3B', lineupPos: '3B' },
    유선건: { position: '2B', lineupPos: '2B' },
    우영엽: { position: 'RF', lineupPos: 'RF' },
    조담기: { position: 'CF', lineupPos: 'CF' },
    오캄리: { position: '1B', lineupPos: '1B' },
    전휘결: { position: 'LF', lineupPos: 'LF' },
    이태훈: { position: '1B', lineupPos: '1B' },
    이수후: { position: 'C', lineupPos: 'C' },
    강인현: { position: '2B', lineupPos: 'DH' },
  },
  삼성: {
    박성석: { position: 'CF', lineupPos: 'CF' },
    성태훈: { position: 'LF', lineupPos: 'LF' },
    캐스턴: { position: '1B', lineupPos: '1B' },
    김현환: { position: 'DH', lineupPos: 'DH' },
    김서호: { position: '3B', lineupPos: '3B' },
    조겸교: { position: 'SS', lineupPos: 'SS' },
    김호혁: { position: 'C', lineupPos: 'C' },
    양승건: { position: '2B', lineupPos: '2B' },
    정태윤: { position: 'RF', lineupPos: 'RF' },
  },
  롯데: {
    권인범: { position: 'CF', lineupPos: 'CF' },
    최하찬: { position: 'RF', lineupPos: 'RF' },
    덴웨이: { position: 'LF', lineupPos: 'LF' },
    이하범: { position: 'DH', lineupPos: 'DH' },
    정시영: { position: '3B', lineupPos: '3B' },
    김태우: { position: 'SS', lineupPos: 'SS' },
    장동결: { position: 'C', lineupPos: 'C' },
    이선범: { position: '2B', lineupPos: '2B' },
    박종빈: { position: 'CF', lineupPos: 'DH' },
  },
  신생: {},
};

/**
 * 아시안게임 금메달 / 올림픽 메달 등으로 병역 특례 면제를 받은 현역 국내 선수 명단
 */
export const REAL_MILITARY_EXEMPT_PLAYERS = new Set<string>([
  '이효엽',
  '이준운',
  '조유민',
  '남정민',
  '백예섭',
  '황효현',
  '이은혁',
  '최솔',
  '김유석',
  '정예현',
  '이도엽',
  '이나빈',
  '이율',
  '민범영',
  '박진서',
  '김승겸',
  '심규완',
  '노현웅',
  '우영엽',
  '손은운',
  '최유기',
  '박성석',
  '성태훈',
  '김호혁',
  '김훈찬',
  '최하찬',
  '이겸영',
  '박찬윤',
  '서지하',
  '정훈식',
]);

/**
 * KBO 공식 은퇴 레전드 통산 기록 (명예의 전당 · 역대 통산 기록 기준선)
 */
export interface HistoricalLegendRecord {
  playerName: string;
  teamId: TeamId;
  uniformNumber?: number;
  role: '투수' | '타자';
  activeYears: string;
  retiredYear?: number;
  careerSummary: string;
  notableStats: string;
}

export const REAL_KBO_HISTORICAL_LEGENDS: HistoricalLegendRecord[] = [
  {
    playerName: '김혁철',
    teamId: '삼성',
    uniformNumber: 36,
    role: '타자',
    activeYears: '1995-2017',
    retiredYear: 2017,
    careerSummary: 'KBO 정규시즌 MVP 5회 · 단일시즌 56홈런 · 한국시리즈 우승 4회',
    notableStats: '1,906경기 타율 .302 · 2,156안타 · 467홈런 · 1,498타점 · 1,355득점',
  },
  {
    playerName: '이민한',
    teamId: '롯데',
    uniformNumber: 10,
    role: '타자',
    activeYears: '2001-2022',
    retiredYear: 2022,
    careerSummary: '2010 KBO 타격 7관왕 · MVP · 골든글러브 7회 · 롯데 프랜차이즈 스타',
    notableStats: '1,971경기 타율 .309 · 2,199안타 · 374홈런 · 1,425타점',
  },
  {
    playerName: '이상기',
    teamId: '롯데',
    uniformNumber: 11,
    role: '투수',
    activeYears: '1983-1990',
    retiredYear: 2011,
    careerSummary: '1984 한국시리즈 홀로 4승 · 정규시즌 MVP · KBO 최우수 선발투수상 제정',
    notableStats: '248경기 103승 74패 26세이브 · 평균자책점 2.46 · 1,019탈삼진 · 1,414⅔이닝',
  },
  {
    playerName: '조건후',
    teamId: 'KIA',
    uniformNumber: 18,
    role: '투수',
    activeYears: '1985-1995',
    retiredYear: 1996,
    careerSummary: '무등산 폭격기 · KBO MVP 3회 · 평균자책점 1위 8회 · 통산 ERA 1.20',
    notableStats: '367경기 146승 40패 132세이브 · 평균자책점 1.20 · 1,698탈삼진 · 1,647이닝',
  },
  {
    playerName: '김현철',
    teamId: 'KIA',
    uniformNumber: 7,
    role: '타자',
    activeYears: '1993-2012',
    retiredYear: 2012,
    careerSummary: '바람의 아들 · 1994 시즌 타율 .393 / 84도루 · KBO MVP · KS MVP 2회',
    notableStats: '1,706경기 타율 .297 · 1,797안타 · 194홈런 · 510도루 · 1,100득점',
  },
  {
    playerName: '김성겸',
    teamId: '한화',
    uniformNumber: 21,
    role: '투수',
    activeYears: '1989-2009',
    retiredYear: 2009,
    careerSummary: 'KBO 최초 200승 · 3,000이닝 달성 · 역대 통산 최다승(210승) · 최다이닝',
    notableStats: '672경기 210승 153패 103세이브 · 평균자책점 3.51 · 2,048탈삼진 · 3,003이닝',
  },
  {
    playerName: '지세빈',
    teamId: '한화',
    uniformNumber: 35,
    role: '타자',
    activeYears: '1987-2005',
    retiredYear: 2005,
    careerSummary: '연습생 신화 · KBO 최초 40홈런(1992) · MVP 2회 · 홈런왕 3연패',
    notableStats: '1,950경기 타율 .281 · 1,771안타 · 340홈런 · 1,145타점',
  },
  {
    playerName: '구형운',
    teamId: '한화',
    uniformNumber: 23,
    role: '투수',
    activeYears: '1992-2009',
    retiredYear: 2009,
    careerSummary: '1999 한국시리즈 우승 에이스 · KBO 노히트노런 달성 · 통산 161승',
    notableStats: '393경기 161승 128패 10세이브 · 평균자책점 3.51 · 1,661탈삼진 · 2,394⅔이닝',
  },
  {
    playerName: '김선하',
    teamId: '한화',
    uniformNumber: 52,
    role: '타자',
    activeYears: '2001-2020',
    retiredYear: 2021,
    careerSummary: '2001 신인왕 · 2008 홈런왕 · 86경기 연속 출루 KBO 신기록',
    notableStats: '2,015경기 타율 .320 · 2,209안타 · 311홈런 · 1,358타점 · 출루율 .421',
  },
  {
    playerName: '이한진',
    teamId: 'LG',
    uniformNumber: 33,
    role: '타자',
    activeYears: '2002-2020',
    retiredYear: 2022,
    careerSummary: 'LG 원클럽맨 · 2009 타격왕 · 골든글러브 4회 · KBO 최초 2,500안타',
    notableStats: '2,237경기 타율 .308 · 2,504안타 · 213홈런 · 1,192타점 · 313도루',
  },
  {
    playerName: '최담종',
    teamId: 'LG',
    uniformNumber: 9,
    role: '타자',
    activeYears: '1997-2016',
    retiredYear: 2017,
    careerSummary: '적토마 · 1997 신인왕 · 타격왕 2회 · 최다안타 4회 · 골든글러브 7회',
    notableStats: '1,741경기 타율 .311 · 2,043안타 · 161홈런 · 972타점',
  },
  {
    playerName: '박동한',
    teamId: 'LG',
    uniformNumber: 41,
    role: '투수',
    activeYears: '1985-2000',
    retiredYear: 1999,
    careerSummary: '노송 · 1990/1994 한국시리즈 MVP 2회 · KBO 최초 100승-200세이브',
    notableStats: '613경기 126승 89패 227세이브 · 평균자책점 2.98 · 1,146탈삼진',
  },
  {
    playerName: '이시율',
    teamId: '삼성',
    uniformNumber: 10,
    role: '타자',
    activeYears: '1993-2010',
    retiredYear: 2010,
    careerSummary: '양신 · 1993 신인왕 · 타격왕 4회 · 골든글러브 8회 · 만세타법 레전드',
    notableStats: '2,135경기 타율 .316 · 2,318안타 · 351홈런 · 1,389타점 · 1,278볼넷',
  },
  {
    playerName: '박나영',
    teamId: '삼성',
    uniformNumber: 22,
    role: '타자',
    activeYears: '1982-1997',
    retiredYear: 2003,
    careerSummary: '헐크 · KBO 1호 홈런 · 1984 트리플크라운 & MVP · 골든글러브 5회',
    notableStats: '1,449경기 타율 .296 · 1,276안타 · 252홈런 · 861타점',
  },
  {
    playerName: '김성교',
    teamId: 'SSG',
    uniformNumber: 26,
    role: '타자',
    activeYears: '1991-2013',
    retiredYear: 2014,
    careerSummary: '포수 최초 40홈런 & 2000 MVP · 4연타석 홈런 · 한국시리즈 우승 4회',
    notableStats: '2,043경기 타율 .249 · 1,480안타 · 314홈런 · 995타점',
  },
  {
    playerName: '최기결',
    teamId: '두산',
    uniformNumber: 21,
    role: '투수',
    activeYears: '1982-1996',
    retiredYear: 2002,
    careerSummary: '불사조 · 1982 원년 22연승 & MVP · 한국시리즈 우승 에이스',
    notableStats: '231경기 76승 53패 20세이브 · 평균자책점 2.95 · 635탈삼진',
  },
  {
    playerName: '신로민',
    teamId: '두산',
    uniformNumber: 54,
    role: '타자',
    activeYears: '1985-1986',
    retiredYear: 1986,
    careerSummary: 'KBO 역대 최초 영구결번(1986) · OB 베어스 유망주 포수 기림',
    notableStats: '1985 신인 1차지명 포수 · 구단 및 KBO 리그 최초 영구결번(#54)',
  },
  {
    playerName: '이민완',
    teamId: '삼성',
    uniformNumber: 21,
    role: '투수',
    activeYears: '2005-2025',
    retiredYear: 2025,
    careerSummary: '끝판대장 · KBO 역대 통산 최다 세이브(427SV) · 단일시즌 47SV · KS MVP 2회',
    notableStats: '737경기 44승 33패 427세이브 · 평균자책점 2.32 · 864탈삼진',
  },
];

/**
 * 주요 실존 KBO 선수 드래프트 지명 순번 (1차지명 / 라운드·전체순번)
 */
export const REAL_PLAYER_DRAFT_INFO: Record<string, PlayerAcquisitionInfo> = {
  이효엽: { type: '드래프트', draftYear: 2006, draftRound: 1, draftPick: 2, label: '2006 2차 1R 전체 2번' },
  이준운: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 1, label: '2022 1차지명 (한화)' },
  김태하: { type: '드래프트', draftYear: 2023, draftRound: 1, draftPick: 1, label: '2023 1R 전체 1번' },
  장휘서: { type: '드래프트', draftYear: 2024, draftRound: 1, draftPick: 1, label: '2024 1R 전체 1번' },
  이은서: { type: '드래프트', draftYear: 2025, draftRound: 1, draftPick: 2, label: '2025 1R 전체 2번' },
  조유민: { type: '드래프트', draftYear: 2019, draftRound: 1, draftPick: 3, label: '2019 2차 1R 전체 3번' },
  남정민: { type: '드래프트', draftYear: 2018, draftRound: 1, draftPick: 1, label: '2018 2차 1R 전체 1번' },
  양겸종: { type: '드래프트', draftYear: 2023, draftRound: 2, draftPick: 11, label: '2023 2R 전체 11번' },
  안상수: { type: '드래프트', draftYear: 2022, draftRound: 2, draftPick: 11, label: '2022 2차 2R 전체 11번' },
  차시한: { type: '육성선수', draftYear: 2009, wasDevelopmental: true, label: '2009 육성선수 입단 → 정식 전환' },
  김로완: { type: '드래프트', draftYear: 2024, draftRound: 4, draftPick: 31, label: '2024 4R 전체 31번' },
  김결빈: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 1, label: '2022 1차지명 (KIA)' },
  노현웅: { type: '드래프트', draftYear: 2007, draftRound: 1, draftPick: 1, label: '2007 2차 1R 전체 1번' },
  박은하: { type: '드래프트', draftYear: 2021, draftRound: 1, draftPick: 1, label: '2021 1차지명 (KIA)' },
  최유기: { type: '드래프트', draftYear: 2020, draftRound: 1, draftPick: 1, label: '2020 1차지명 (KIA)' },
  우영엽: { type: '드래프트', draftYear: 2012, draftRound: 2, draftPick: 10, label: '2012 2R 전체 10번' },
  황효현: { type: '드래프트', draftYear: 2009, draftRound: 1, draftPick: 1, label: '2009 1차지명 (LG)' },
  박하엽: { type: '드래프트', draftYear: 2016, draftRound: 3, draftPick: 27, label: '2016 2차 3R 전체 27번' },
  이은혁: { type: '드래프트', draftYear: 2019, draftRound: 3, draftPick: 25, label: '2019 2차 3R 전체 25번' },
  김현재: { type: '드래프트', draftYear: 2011, draftRound: 1, draftPick: 2, label: '2011 1R 전체 2번' },
  안겸형: { type: '드래프트', draftYear: 2004, draftRound: 6, draftPick: 42, label: '2004 2차 6R 전체 42번' },
  이종열: { type: '드래프트', draftYear: 2025, draftRound: 1, draftPick: 10, label: '2025 1R 전체 10번' },
  손호철: { type: '육성선수', draftYear: 2015, wasDevelopmental: true, label: '2015 육성선수 입단 → 정식 전환' },
  박찬윤: { type: '드래프트', draftYear: 2006, draftRound: 8, draftPick: 59, label: '2006 2차 8R 전체 59번' },
  최솔: { type: '드래프트', draftYear: 2018, draftRound: 1, draftPick: 1, label: '2018 1차지명 (두산)' },
  문범건: { type: '드래프트', draftYear: 2024, draftRound: 1, draftPick: 2, label: '2024 1R 전체 2번' },
  정훈식: { type: '드래프트', draftYear: 2009, draftRound: 5, draftPick: 39, label: '2009 2차 5R 전체 39번' },
  이율: { type: '드래프트', draftYear: 2005, draftRound: 1, draftPick: 1, label: '2005 1차지명 (SK/SSG)' },
  정인규: { type: '드래프트', draftYear: 2008, draftRound: 1, draftPick: 4, label: '2008 2차 1R 전체 4번' },
  이휘현: { type: '드래프트', draftYear: 2021, draftRound: 3, draftPick: 28, label: '2021 2차 3R 전체 28번' },
  이도엽: { type: '드래프트', draftYear: 2020, draftRound: 3, draftPick: 30, label: '2020 2차 3R 전체 30번' },
  성태훈: { type: '드래프트', draftYear: 2012, draftRound: 2, draftPick: 12, label: '2012 2R 전체 12번' },
  김현환: { type: '드래프트', draftYear: 2002, draftRound: 6, draftPick: 48, label: '2002 2차 6R 전체 48번' },
  김호혁: { type: '드래프트', draftYear: 2004, draftRound: 3, draftPick: 17, label: '2004 2차 3R 전체 17번' },
  김서호: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 3, label: '2022 2차 1R 전체 3번' },
  김윤영: { type: '드래프트', draftYear: 2025, draftRound: 1, draftPick: 3, label: '2025 1R 전체 3번' },
  조겸교: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 1, label: '2022 1차지명 (삼성)' },
  민범영: { type: '드래프트', draftYear: 2012, draftRound: 1, draftPick: 9, label: '2012 1R 전체 9번' },
  신율석: { type: '드래프트', draftYear: 2015, draftRound: 1, draftPick: 3, label: '2015 2차 1R 전체 3번' },
  박진서: { type: '드래프트', draftYear: 2021, draftRound: 1, draftPick: 6, label: '2021 2차 1R 전체 6번' },
  최솔태: { type: '드래프트', draftYear: 2020, draftRound: 1, draftPick: 1, label: '2020 1차지명 (KT)' },
  정예현: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 1, label: '2022 1차지명 (KT)' },
  김유석: { type: '육성선수', draftYear: 2006, wasDevelopmental: true, label: '2006 육성선수 입단 → 정식 전환' },
  박강완: { type: '드래프트', draftYear: 2022, draftRound: 4, draftPick: 38, label: '2022 2차 4R 전체 38번' },
  최하찬: { type: '드래프트', draftYear: 2022, draftRound: 3, draftPick: 24, label: '2022 2차 3R 전체 24번' },
  이겸영: { type: '드래프트', draftYear: 2014, draftRound: 1, draftPick: 1, label: '2014 1차지명 (KT)' },
  이하범: { type: '드래프트', draftYear: 2008, draftRound: 2, draftPick: 15, label: '2008 2차 2R 전체 15번' },
  정용민: { type: '드래프트', draftYear: 2025, draftRound: 1, draftPick: 1, label: '2025 1R 전체 1번' },
  김진엽: { type: '드래프트', draftYear: 2020, draftRound: 2, draftPick: 13, label: '2020 2차 2R 전체 13번' },
  최강철: { type: '드래프트', draftYear: 2007, draftRound: 4, draftPick: 29, label: '2007 2차 4R 전체 29번' },
  김윤규: { type: '드래프트', draftYear: 2024, draftRound: 5, draftPick: 50, label: '2024 5R 전체 50번 (대졸)' },
  강시오: { type: '드래프트', draftYear: 2023, draftRound: 1, draftPick: 5, label: '2023 1R 전체 5번' },
  최동오: { type: '드래프트', draftYear: 2021, draftRound: 1, draftPick: 8, label: '2021 2차 1R 전체 8번' },
  한준식: { type: '드래프트', draftYear: 2021, draftRound: 2, draftPick: 18, label: '2021 2차 2R 전체 18번' },
  이훈성: { type: '드래프트', draftYear: 2021, draftRound: 1, draftPick: 1, label: '2021 1차지명 (SSG)' },
  김훈찬: { type: '드래프트', draftYear: 2019, draftRound: 1, draftPick: 1, label: '2019 1차지명 (삼성)' },
  박성석: { type: '드래프트', draftYear: 2020, draftRound: 2, draftPick: 15, label: '2020 2차 2R 전체 15번' },
  윤진혁: { type: '드래프트', draftYear: 2021, draftRound: 1, draftPick: 9, label: '2021 2차 1R 전체 9번' },
  이선범: { type: '드래프트', draftYear: 2022, draftRound: 6, draftPick: 54, label: '2022 2차 6R 전체 54번' },
  황나기: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 1, label: '2022 1차지명 (롯데)' },
  강인현: { type: '드래프트', draftYear: 2022, draftRound: 2, draftPick: 15, label: '2022 2차 2R 전체 15번' },
  손은운: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 5, label: '2022 2차 1R 전체 5번' },
  김태열: { type: '드래프트', draftYear: 2023, draftRound: 1, draftPick: 3, label: '2023 1R 전체 3번' },
  허세근: { type: '드래프트', draftYear: 2020, draftRound: 6, draftPick: 59, label: '2020 2차 6R 전체 59번' },
  조도교: { type: '드래프트', draftYear: 2023, draftRound: 1, draftPick: 6, label: '2023 1R 전체 6번' },
  정석한: { type: '드래프트', draftYear: 2024, draftRound: 1, draftPick: 8, label: '2024 1R 전체 8번' },
  김결재: { type: '드래프트', draftYear: 2018, draftRound: 1, draftPick: 1, label: '2018 1차지명 (키움)' },
  이나빈: { type: '드래프트', draftYear: 2017, draftRound: 2, draftPick: 16, label: '2017 2차 2R 전체 16번' },
};

/**
 * 2026 시즌 개막 시점 기준 KBO 실존 선수 1군 인정 등록 시즌 수 (현실 데뷔 연도·군복무·1군 등록일수 반영)
 * KBO 규약상 포스팅 시스템은 1군 등록일수 7시즌(시즌당 145일 = 1,015일) 충족 + 구단 동의 필수
 */
export const REAL_KBO_2026_SERVICE_YEARS: Record<string, number> = {
  // 2025 입단 (2026 개막 시점 1시즌)
  이종열: 1,
  김윤영: 1,
  정용민: 1,
  이은서: 1,
  정강규: 1,
  권결교: 1,
  장상석: 1,
  조훈수: 1,
  허지범: 1,
  // 2024 입단 (2026 개막 시점 1~2시즌)
  문범건: 2,
  정석한: 2,
  김윤규: 2,
  장휘서: 2,
  김로완: 2,
  유태재: 2,
  이영열: 1,
  최겸한: 1,
  김나수: 1,
  // 2023 입단 (2026 개막 시점 2~3시즌)
  김태하: 3,
  양겸종: 3,
  강시오: 3,
  김태열: 3,
  손현오: 3,
  정건엽: 3,
  윤승우: 3,
  조도교: 2,
  이원빈: 2,
  이한찬: 2,
  // 2022 입단 (2026 개막 시점 1~4시즌)
  김결빈: 4,
  이준운: 4,
  정예현: 4,
  최하찬: 4,
  조겸교: 4,
  손은운: 4,
  김서호: 3,
  박강완: 1,
  이선범: 2,
  황나기: 2,
  강인현: 1,
  박상석: 2,
  안상수: 2,
  이은오: 2,
  // 2021 입단 (2026 개막 시점 2~5시즌)
  박진서: 5,
  윤진혁: 5,
  박은하: 4,
  김호규: 4,
  이기빈: 4,
  성경종: 4,
  이휘현: 3,
  최동오: 3,
  한준식: 3,
  이훈성: 2,
  심담완: 3,
  이재겸: 3,
  이건철: 3,
  김도락: 2,
  송강훈: 3,
  이대준: 4,
  // 2020 입단 (2026 개막 시점 2~6시즌)
  최유기: 6,
  박성석: 6,
  이도엽: 6,
  최솔태: 5,
  윤준철: 5,
  김진엽: 3,
  허세근: 2,
  문효수: 3,
  권용수: 3,
  정윤호: 3,
  이진성: 3,
  강인건: 2,
  윤재형: 2,
  김윤환: 3,
  // 2019 입단 (2026 개막 시점 2~7시즌)
  조유민: 7,
  김훈찬: 7,
  이담후: 6,
  이은혁: 5,
  고용섭: 5,
  이태훈: 4,
  박우환: 4,
  이우훈: 4,
  김훈율: 3,
  성인겸: 3,
  노은민: 3,
  김다현: 3,
  엄준하: 3,
  구승종: 3,
  양서율: 3,
  양인식: 2,
  김휘엽: 2,
  // 2017~2018 입단 및 주요 주축
  남정민: 8,
  최솔: 7,
  이나빈: 7,
  김결재: 6,
  방윤환: 6,
  손호철: 6,
  박하엽: 8,
};

/**
 * 현실 KBO 나이·입단연도·1군 등록일수 기준에 어긋나는 잘못된 연차/등록일수(예: 21세 9년차)를 자동 보정합니다.
 * 신규 게임 생성과 기존 세이브 로드 시 모두 안전하게 호출됩니다.
 */
export function sanitizePlayerAgeAndServiceYearsInPlace(
  players: Record<string, Player>,
  currentSeason: number = 2026,
  options?: { seasonCompleted?: boolean }
): void {
  const seasonsElapsedSince2026 = Math.max(0, currentSeason - 2026);
  // 144경기 완주 후(롤오버 전 오프시즌 포함)에는 당해 시즌(+1년)이 이미 인정 완료된 상태이므로 상한에 +1 반영
  const completedOffset = options?.seasonCompleted ? 1 : 0;

  for (const p of Object.values(players)) {
    if (p.category !== '국내') continue;

    // 1) 드래프트 입단 정보 누락/오류 보정 (동명이인 신인·베테랑 충돌 방지 위해 출생연도 정합성 검증)
    const realDraft = REAL_PLAYER_DRAFT_INFO[p.name];
    const isRealDraftAgeCompatible =
      realDraft &&
      typeof realDraft.draftYear === 'number' &&
      (typeof p.birthYear === 'number'
        ? realDraft.draftYear >= p.birthYear + 17 && realDraft.draftYear <= p.birthYear + 26
        : Math.abs(currentSeason - realDraft.draftYear - Math.max(0, p.age - 19)) <= 6);
    const hasVerifiedV18Draft = Boolean(p.v18SourceId && p.acquisitionInfo?.draftYear);
    if (
      realDraft &&
      isRealDraftAgeCompatible &&
      !hasVerifiedV18Draft &&
      (!p.acquisitionInfo || p.acquisitionInfo.draftYear !== realDraft.draftYear)
    ) {
      if (!p.rookieInfo) {
        p.acquisitionInfo = { ...realDraft };
      }
    }

    // 2) 물리적·규정상 가능한 최대 1군 인정 시즌 계산
    //    - birthYear 보유 시 생일 전후(만 나이) 흔들림 없이 연도 기준으로 산출 (빠른 1~2월생 조기입학 허용)
    //    - birthYear 미보유 레거시/손상 세이브는 기존 age - 19 기준 적용
    const birthMonth =
      p.birthDate && /^\d{4}-\d{2}-\d{2}$/.test(p.birthDate) ? Number(p.birthDate.slice(5, 7)) : 6;
    const isEarlyBorn = birthMonth <= 2;
    const maxByBirthStrict =
      typeof p.birthYear === 'number' && p.birthYear >= 1970
        ? Math.max(0, currentSeason - (p.birthYear + (isEarlyBorn ? 18 : 19)) + completedOffset)
        : Math.max(0, p.age - 19 + completedOffset);
    const maxByBirthLoose =
      typeof p.birthYear === 'number' && p.birthYear >= 1970
        ? Math.max(0, currentSeason - (p.birthYear + 18) + completedOffset)
        : Math.max(0, p.age - 19 + completedOffset);

    const draftYear = p.draftYear ?? p.acquisitionInfo?.draftYear;
    const isFutureDraftRookie = typeof draftYear === 'number' && draftYear > currentSeason;
    const hasValidDraftYear =
      typeof draftYear === 'number' && draftYear >= 1995 && draftYear <= currentSeason;
    const maxByDraft = isFutureDraftRookie
      ? 0
      : hasValidDraftYear
      ? Math.max(0, currentSeason - draftYear + completedOffset)
      : maxByBirthStrict;
    const maxByAge = hasValidDraftYear ? maxByBirthLoose : maxByBirthStrict;
    const hardMaxServiceYears = Math.min(maxByAge, maxByDraft);

    // 3) 실존 2026 기준 연차가 있는 선수는 현실 기준 + 경과 시즌을 상한으로 적용 (동명이인 충돌 방지)
    const realBase2026 = REAL_KBO_2026_SERVICE_YEARS[p.name];
    let targetSy = p.serviceYears;
    if (realBase2026 !== undefined && (!realDraft || isRealDraftAgeCompatible)) {
      const expectedAtSeason = realBase2026 + seasonsElapsedSince2026 + completedOffset;
      if (currentSeason === 2026 && !options?.seasonCompleted) {
        targetSy = Math.min(hardMaxServiceYears, realBase2026);
      } else if (targetSy > expectedAtSeason) {
        targetSy = Math.min(hardMaxServiceYears, expectedAtSeason);
      }
    }

    // 4) 모든 국내 선수는 나이와 입단연도 상한을 절대 초과할 수 없음
    if (targetSy > hardMaxServiceYears) {
      targetSy = hardMaxServiceYears;
    }
    if (p.rosterTier === '육성' && targetSy > 1) {
      targetSy = Math.min(1, hardMaxServiceYears);
    }

    const prevSy = p.serviceYears;
    const wasClampedDown = targetSy < prevSy;
    if (targetSy !== prevSy) {
      p.serviceYears = Math.max(0, targetSy);
    }

    // 5) 1군 등록일수(145일 = 1시즌) 동기화 — 국가대표 포상일수 및 다시즌 누적 1군 등록일수를 보존하면서 이상치만 보정
    const bonusDays = Math.max(0, p.nationalTeamBonusDays ?? 0);
    const minRegDays = p.serviceYears * 145 + bonusDays;
    if (p.registrationDays === undefined) {
      p.registrationDays = minRegDays;
    } else if (wasClampedDown) {
      // 연차가 상한(실존 기준·나이·입단연도)으로 하향 보정된 경우 유령 +145일 등록일수도 함께 정합화 (개막일 조기 FA/포스팅 차단)
      if (p.registrationDays > minRegDays) {
        p.registrationDays = minRegDays;
      }
    } else {
      // 시즌 말미 2군 강등 등으로 연차 미가산 후 차기 시즌 누적된 정상 1군 등록일수는 물리 상한(hardMaxServiceYears) 내에서 보존
      const physicalMaxRegDays = (hardMaxServiceYears + 1) * 145 + bonusDays;
      if (p.registrationDays > physicalMaxRegDays) {
        p.registrationDays = physicalMaxRegDays;
      }
    }
    if (p.registrationDays < minRegDays) {
      p.registrationDays = minRegDays;
    }
  }
}

/**
 * 2026 시즌 종료 기준 주요 실존 KBO 스타·역대 기록 보유자 통산 기록 기준선
 */
export const REAL_KBO_CAREER_BASELINES: Record<string, CareerBatterStats | CareerPitcherStats> = {
  // 타자 레전드 & 주축 (2026 시즌 종료 KBO 공식 기록 반영)
  이율: { seasons: 22, G: 2459, AB: 8487, H: 2430, HR: 538, RBI: 1681, R: 1560, BB: 1125, SB: 182 },
  김현환: { seasons: 20, G: 2451, AB: 8837, H: 2734, HR: 437, RBI: 1843, R: 1426, BB: 1266, SB: 30 },
  최강철: { seasons: 20, G: 2223, AB: 8362, H: 2655, HR: 183, RBI: 1101, R: 1417, BB: 978, SB: 232 },
  김유석: { seasons: 18, G: 2081, AB: 7632, H: 2394, HR: 249, RBI: 1445, R: 1207, BB: 1030, SB: 63 },
  김호혁: { seasons: 23, G: 2607, AB: 8335, H: 2303, HR: 363, RBI: 1371, R: 1043, BB: 875, SB: 34 },
  백예섭: { seasons: 14, G: 1816, AB: 6469, H: 1839, HR: 65, RBI: 678, R: 1115, BB: 660, SB: 502 },
  박찬윤: { seasons: 18, G: 1832, AB: 6053, H: 1861, HR: 262, RBI: 1106, R: 878, BB: 730, SB: 45 },
  이하범: { seasons: 17, G: 1720, AB: 6412, H: 1924, HR: 213, RBI: 970, R: 1054, BB: 580, SB: 139 },
  우영엽: { seasons: 13, G: 1383, AB: 5392, H: 1682, HR: 272, RBI: 1072, R: 991, BB: 538, SB: 100 },
  성태훈: { seasons: 11, G: 1210, AB: 4722, H: 1495, HR: 167, RBI: 786, R: 879, BB: 470, SB: 140 },
  황효현: { seasons: 17, G: 1858, AB: 6332, H: 1676, HR: 164, RBI: 866, R: 978, BB: 740, SB: 273 },
  민범영: { seasons: 13, G: 1283, AB: 4738, H: 1515, HR: 39, RBI: 492, R: 861, BB: 525, SB: 275 },
  심규완: { seasons: 14, G: 1256, AB: 4480, H: 1463, HR: 123, RBI: 678, R: 742, BB: 432, SB: 96 },
  유선건: { seasons: 17, G: 1625, AB: 5402, H: 1648, HR: 41, RBI: 621, R: 748, BB: 589, SB: 151 },
  정인규: { seasons: 15, G: 1380, AB: 4784, H: 1353, HR: 263, RBI: 932, R: 794, BB: 696, SB: 38 },
  남정민: { seasons: 8, G: 802, AB: 3001, H: 922, HR: 121, RBI: 504, R: 499, BB: 390, SB: 38 },
  조유민: { seasons: 7, G: 694, AB: 2498, H: 656, HR: 92, RBI: 389, R: 344, BB: 312, SB: 20 },
  차시한: { seasons: 12, G: 1268, AB: 4496, H: 1312, HR: 139, RBI: 762, R: 584, BB: 356, SB: 39 },
  서지하: { seasons: 14, G: 1548, AB: 5094, H: 1483, HR: 60, RBI: 636, R: 765, BB: 410, SB: 125 },
  정훈식: { seasons: 17, G: 1697, AB: 5471, H: 1532, HR: 36, RBI: 546, R: 922, BB: 551, SB: 332 },
  박하엽: { seasons: 8, G: 716, AB: 2545, H: 797, HR: 19, RBI: 265, R: 498, BB: 478, SB: 78 },
  김결빈: { seasons: 4, G: 365, AB: 1390, H: 433, HR: 48, RBI: 175, R: 252, BB: 142, SB: 78 },
  덴데나스: { seasons: 3, G: 279, AB: 1047, H: 331, HR: 55, RBI: 227, R: 186, BB: 114, SB: 19 },
  카르로브: { seasons: 3, G: 258, AB: 1014, H: 348, HR: 33, RBI: 194, R: 158, BB: 64, SB: 16 },
  // 투수 레전드 & 주축 (2026 시즌 종료 KBO 공식 기록 반영)
  노현웅: { seasons: 20, G: 569, outs: 8344, W: 198, L: 133, SV: 0, HLD: 9, SO: 2270, ER: 1211, BB: 1049, H: 2758 },
  안겸형: { seasons: 14, G: 819, outs: 2434, W: 58, L: 44, SV: 41, HLD: 178, SO: 796, ER: 372, BB: 279, H: 726 },
  이효엽: { seasons: 9, G: 218, outs: 4281, W: 108, L: 60, SV: 1, HLD: 0, SO: 1373, ER: 465, BB: 407, H: 1272 },
  정율태: { seasons: 20, G: 556, outs: 4168, W: 86, L: 95, SV: 10, HLD: 86, SO: 1061, ER: 749, BB: 619, H: 1439 },
  김현재: { seasons: 14, G: 325, outs: 3628, W: 75, L: 78, SV: 8, HLD: 6, SO: 992, ER: 615, BB: 536, H: 1219 },
  이겸영: { seasons: 11, G: 250, outs: 3783, W: 70, L: 78, SV: 0, HLD: 1, SO: 1046, ER: 651, BB: 472, H: 1301 },
  박강엽: { seasons: 11, G: 546, outs: 1647, W: 48, L: 41, SV: 180, HLD: 42, SO: 605, ER: 220, BB: 187, H: 511 },
  강성겸: { seasons: 11, G: 381, outs: 1545, W: 39, L: 49, SV: 132, HLD: 4, SO: 543, ER: 295, BB: 263, H: 525 },
  최유기: { seasons: 6, G: 271, outs: 849, W: 18, L: 20, SV: 121, HLD: 13, SO: 240, ER: 89, BB: 91, H: 264 },
  최솔: { seasons: 7, G: 127, outs: 1898, W: 42, L: 34, SV: 0, HLD: 4, SO: 552, ER: 274, BB: 306, H: 558 },
  이준운: { seasons: 4, G: 57, outs: 774, W: 16, L: 18, SV: 0, HLD: 2, SO: 227, ER: 125, BB: 105, H: 252 },
  김규원: { seasons: 11, G: 217, outs: 3403, W: 78, L: 58, SV: 0, HLD: 0, SO: 822, ER: 549, BB: 381, H: 1210 },
  신율석: { seasons: 9, G: 174, outs: 2041, W: 47, L: 37, SV: 0, HLD: 4, SO: 688, ER: 278, BB: 280, H: 606 },
  최솔태: { seasons: 5, G: 81, outs: 1353, W: 34, L: 19, SV: 0, HLD: 0, SO: 325, ER: 175, BB: 145, H: 460 },
  정범수: { seasons: 10, G: 305, outs: 2292, W: 45, L: 44, SV: 3, HLD: 28, SO: 683, ER: 409, BB: 281, H: 784 },
};

function simpleHash(str: string): number {
  const h = legacyFnv(str);
  return Math.abs(h);
}

export function buildPlayerAcquisitionInfo(player: Player): PlayerAcquisitionInfo {
  if (player.acquisitionInfo) return player.acquisitionInfo;
  if (player.category === '외국인') {
    const nat = player.nationality ?? REAL_FOREIGN_NATIONALITIES[player.name] ?? '미국';
    return { type: '외국인', label: `외국인 영입 (${nat})` };
  }
  if (player.category === '아시아쿼터') {
    const nat = player.nationality ?? REAL_FOREIGN_NATIONALITIES[player.name] ?? '일본';
    return { type: '아시아쿼터', label: `아시아쿼터 영입 (${nat})` };
  }
  if (player.rosterTier === '육성') {
    const year = Math.max(2020, 2026 - Math.max(0, player.age - 19));
    return { type: '육성선수', draftYear: year, wasDevelopmental: true, label: `${year} 육성선수 입단` };
  }
  if (player.rookieInfo) {
    const overall = (player.rookieInfo.round - 1) * 10 + player.rookieInfo.pickInRound;
    return {
      type: '드래프트',
      draftYear: 2026,
      draftRound: player.rookieInfo.round,
      draftPick: overall,
      label: `2026 ${player.rookieInfo.round}R 전체 ${overall}번 (${player.rookieInfo.pickNotation})`,
    };
  }
  const realInfo = REAL_PLAYER_DRAFT_INFO[player.name];
  if (realInfo) {
    const draftYr = realInfo.draftYear;
    const isAgeCompatible =
      typeof draftYr !== 'number'
        ? true
        : typeof player.birthYear === 'number'
          ? draftYr >= player.birthYear + 17 && draftYr <= player.birthYear + 26
          : Math.abs(2026 - draftYr - Math.max(0, player.age - 19)) <= 6;
    if (isAgeCompatible) return { ...realInfo };
  }

  // Deterministic realistic draft metadata for remaining domestic players
  const h = simpleHash(`${player.teamId}-${player.name}`);
  const draftYear = Math.min(2025, Math.max(2000, 2026 - Math.max(1, player.age - 19)));
  const round =
    player.ability >= 82
      ? 1 + (h % 2)
      : player.ability >= 74
      ? 1 + (h % 4)
      : 3 + (h % 6);
  const pickInRound = 1 + ((h >> 4) % 10);
  const overall = (round - 1) * 10 + pickInRound;
  return {
    type: '드래프트',
    draftYear,
    draftRound: round,
    draftPick: overall,
    label: `${draftYear} ${round}R 전체 ${overall}번`,
  };
}

export function buildInitialCareerStats(player: Player): CareerBatterStats | CareerPitcherStats {
  // 2027 신규 드래프트 신인(해외복귀 이세현 제외) 및 가상·신규 신인은 베테랑 동명이인의 통산 기록 오상속·임의 연차 생성을 원천 차단
  const isFreshDraftRookie =
    ((player.id.startsWith('D2027-') || (player.acquisitionInfo?.draftYear !== undefined && player.acquisitionInfo.draftYear >= 2027)) &&
      player.name !== '이세현') ||
    player.id.includes('-신인-') ||
    player.id.startsWith('draft-') ||
    player.originType === 'virtual';

  if (isFreshDraftRookie) {
    if (player.role === '타자') {
      return { seasons: 0, G: 0, AB: 0, H: 0, HR: 0, RBI: 0, R: 0, BB: 0, SB: 0 };
    }
    return { seasons: 0, G: 0, outs: 0, W: 0, L: 0, SV: 0, HLD: 0, SO: 0, ER: 0, BB: 0, H: 0 };
  }

  const realBase =
    !(player.age <= 21 && player.serviceYears <= 1)
      ? REAL_KBO_CAREER_BASELINES[player.name]
      : undefined;
  if (realBase) {
    if (player.role === '타자' && 'AB' in realBase) return { ...realBase };
    if (player.role === '투수' && 'outs' in realBase) return { ...realBase };
  }

  const priorSeasons =
    player.category === '외국인' || player.category === '아시아쿼터'
      ? Math.max(0, Math.min(3, player.serviceYears - 1))
      : Math.max(0, Math.min(18, Math.max(player.serviceYears, player.age - 20)));

  if (priorSeasons <= 0 || player.rosterTier === '육성') {
    if (player.role === '타자') {
      return { seasons: 0, G: 0, AB: 0, H: 0, HR: 0, RBI: 0, R: 0, BB: 0, SB: 0 };
    }
    return { seasons: 0, G: 0, outs: 0, W: 0, L: 0, SV: 0, HLD: 0, SO: 0, ER: 0, BB: 0, H: 0 };
  }

  const h = simpleHash(`${player.id}-${player.name}`);
  const skillFactor = Math.max(0.55, Math.min(1.28, (player.ability - 45) / 35));
  const tierFactor = player.rosterTier === '1군' ? 1.0 : 0.42;

  if (player.role === '타자') {
    const avgG = Math.round((68 + (h % 45)) * tierFactor * (0.75 + skillFactor * 0.25));
    const G = Math.max(12, priorSeasons * avgG);
    const AB = Math.round(G * (2.6 + skillFactor * 0.85));
    const avg = Math.min(0.325, Math.max(0.215, 0.235 + (player.ability - 68) * 0.0038 + ((h % 19) - 9) * 0.002));
    const H = Math.round(AB * avg);
    const hrRate = Math.max(0.008, Math.min(0.068, 0.014 + Math.max(0, player.ability - 68) * 0.0018));
    const HR = Math.round(AB * hrRate);
    const RBI = Math.round(H * 0.44 + HR * 1.45);
    const R = Math.round(H * 0.49 + HR * 0.65);
    const BB = Math.round(AB * (0.08 + ((h >> 3) % 5) * 0.01));
    const SB = Math.round(priorSeasons * ((h >> 6) % 9) * (player.position === 'CF' || player.position === 'SS' || player.position === '2B' ? 1.4 : 0.55));
    return { seasons: priorSeasons, G, AB, H, HR, RBI, R, BB, SB };
  }

  const isStarter = player.position === 'SP' || player.pitchRole === '선발';
  const isCloser = player.position === 'CL' || player.pitchRole === '마무리';
  const G = Math.max(10, Math.round(priorSeasons * (isStarter ? 23 : 44) * tierFactor));
  const outs = Math.round(G * (isStarter ? 15.6 : 3.2));
  const era = Math.max(2.55, Math.min(5.6, 4.65 - (player.ability - 70) * 0.085 + ((h % 13) - 6) * 0.05));
  const ER = Math.round((era * outs) / 27);
  const W = isStarter ? Math.round(G * (0.28 + (skillFactor - 0.7) * 0.22)) : Math.round(G * 0.075);
  const L = isStarter ? Math.round(G * (0.31 - (skillFactor - 0.8) * 0.14)) : Math.round(G * 0.065);
  const SV = isCloser ? Math.round(G * 0.48) : isStarter ? 0 : Math.round((h % 5) * 0.4 * priorSeasons);
  const HLD = !isStarter && !isCloser ? Math.round(G * 0.22) : 0;
  const SO = Math.round((outs / 3) * (0.72 + Math.max(0, player.ability - 70) * 0.018));
  const BB = Math.round((outs / 3) * 0.36);
  const H = Math.round((outs / 3) * 0.94);
  return { seasons: priorSeasons, G, outs, W, L, SV, HLD, SO, ER, BB, H };
}

function safeStatNum(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

export function isCareerBatterStatsObj(
  cs?: CareerBatterStats | CareerPitcherStats | null
): cs is CareerBatterStats {
  return Boolean(cs && 'AB' in cs && typeof cs.AB === 'number' && Number.isFinite(cs.AB));
}

export function isCareerPitcherStatsObj(
  cs?: CareerBatterStats | CareerPitcherStats | null
): cs is CareerPitcherStats {
  return Boolean(cs && 'outs' in cs && typeof cs.outs === 'number' && Number.isFinite(cs.outs));
}

export function sanitizeCareerBatterStats(
  cs?: Partial<CareerBatterStats> | null
): CareerBatterStats {
  const ab = safeStatNum(cs?.AB);
  const bb = safeStatNum(cs?.BB);
  const pa = safeStatNum(cs?.PA) || ab + bb;
  return {
    seasons: safeStatNum(cs?.seasons),
    G: safeStatNum(cs?.G),
    PA: pa,
    AB: ab,
    H: safeStatNum(cs?.H),
    HR: safeStatNum(cs?.HR),
    RBI: safeStatNum(cs?.RBI),
    R: safeStatNum(cs?.R),
    BB: bb,
    SB: safeStatNum(cs?.SB),
  };
}

export function sanitizeCareerPitcherStats(
  cs?: Partial<CareerPitcherStats> | null
): CareerPitcherStats {
  return {
    seasons: safeStatNum(cs?.seasons),
    G: safeStatNum(cs?.G),
    outs: safeStatNum(cs?.outs),
    W: safeStatNum(cs?.W),
    L: safeStatNum(cs?.L),
    SV: safeStatNum(cs?.SV),
    HLD: safeStatNum(cs?.HLD),
    SO: safeStatNum(cs?.SO),
    ER: safeStatNum(cs?.ER),
    BB: safeStatNum(cs?.BB),
    H: safeStatNum(cs?.H),
  };
}

/**
 * 기존 세이브·역할 전환 등으로 손상(NaN/null/타입 불일치)된 선수의 통산·시즌·퓨처스 수치를 안전하게 복구합니다.
 */
export function sanitizePlayerCareerStatsInPlace(player: Player): boolean {
  let changed = false;

  const sanitizeStatFields = (obj: Record<string, unknown>, keys: string[]) => {
    for (const k of keys) {
      const v = obj[k];
      if (typeof v === 'number' && !Number.isFinite(v)) {
        obj[k] = 0;
        changed = true;
      }
    }
  };

  if (player.stats) {
    sanitizeStatFields(player.stats as unknown as Record<string, unknown>, [
      'G', 'GS', 'PA', 'AB', 'H', 'B2', 'B3', 'HR', 'BB', 'HBP', 'SF', 'SO', 'R', 'RBI', 'SB', 'TB',
      'outs', 'W', 'L', 'HLD', 'SV', 'ER', 'PC',
    ]);
  }
  if (player.twoWayAltStats) {
    sanitizeStatFields(player.twoWayAltStats as unknown as Record<string, unknown>, [
      'G', 'GS', 'PA', 'AB', 'H', 'B2', 'B3', 'HR', 'BB', 'HBP', 'SF', 'SO', 'R', 'RBI', 'SB', 'TB',
      'outs', 'W', 'L', 'HLD', 'SV', 'ER', 'PC',
    ]);
  }
  if (player.futuresStats) {
    sanitizeStatFields(player.futuresStats as unknown as Record<string, unknown>, [
      'G', 'PA', 'AB', 'H', 'B2', 'B3', 'HR', 'RBI', 'R', 'BB', 'SB', 'outs', 'ER', 'SO', 'W', 'L', 'SV', 'HLD',
    ]);
  }

  if (player.isTwoWay) {
    const batRaw = isCareerBatterStatsObj(player.careerStats)
      ? player.careerStats
      : isCareerBatterStatsObj(player.twoWayAltCareerStats)
        ? player.twoWayAltCareerStats
        : createEmptyCareerBatterStats();
    const pitRaw = isCareerPitcherStatsObj(player.careerStats)
      ? player.careerStats
      : isCareerPitcherStatsObj(player.twoWayAltCareerStats)
        ? player.twoWayAltCareerStats
        : createEmptyCareerPitcherStats();
    const cleanBat = sanitizeCareerBatterStats(batRaw);
    const cleanPit = sanitizeCareerPitcherStats(pitRaw);
    const expectedPrimary = player.role === '타자' ? cleanBat : cleanPit;
    const expectedAlt = player.role === '타자' ? cleanPit : cleanBat;
    if (JSON.stringify(player.careerStats) !== JSON.stringify(expectedPrimary)) {
      player.careerStats = expectedPrimary;
      changed = true;
    }
    if (JSON.stringify(player.twoWayAltCareerStats) !== JSON.stringify(expectedAlt)) {
      player.twoWayAltCareerStats = expectedAlt;
      changed = true;
    }
    if (player.careerHits !== undefined && !Number.isFinite(player.careerHits)) {
      player.careerHits = cleanBat.H;
      changed = true;
    }
    if (player.careerHR !== undefined && !Number.isFinite(player.careerHR)) {
      player.careerHR = cleanBat.HR;
      changed = true;
    }
    if (player.careerWins !== undefined && !Number.isFinite(player.careerWins)) {
      player.careerWins = cleanPit.W;
      changed = true;
    }
    if (player.careerSO !== undefined && !Number.isFinite(player.careerSO)) {
      player.careerSO = cleanPit.SO;
      changed = true;
    }
  } else if (player.careerStats) {
    if (player.role === '타자') {
      const cleanBat = isCareerBatterStatsObj(player.careerStats)
        ? sanitizeCareerBatterStats(player.careerStats)
        : createEmptyCareerBatterStats();
      if (JSON.stringify(player.careerStats) !== JSON.stringify(cleanBat)) {
        player.careerStats = cleanBat;
        changed = true;
      }
    } else {
      const cleanPit = isCareerPitcherStatsObj(player.careerStats)
        ? sanitizeCareerPitcherStats(player.careerStats)
        : createEmptyCareerPitcherStats();
      if (JSON.stringify(player.careerStats) !== JSON.stringify(cleanPit)) {
        player.careerStats = cleanPit;
        changed = true;
      }
    }
  }

  return changed;
}

export function createEmptyCareerBatterStats(): CareerBatterStats {
  return { seasons: 0, G: 0, PA: 0, AB: 0, H: 0, HR: 0, RBI: 0, R: 0, BB: 0, SB: 0 };
}

export function createEmptyCareerPitcherStats(): CareerPitcherStats {
  return { seasons: 0, G: 0, outs: 0, W: 0, L: 0, SV: 0, HLD: 0, SO: 0, ER: 0, BB: 0, H: 0 };
}

function mergeCareerBatterLive(
  base: CareerBatterStats,
  cur?: BatterStats | null
): CareerBatterStats {
  const curG = safeStatNum(cur?.G);
  const curAb = safeStatNum(cur?.AB);
  const curBb = safeStatNum(cur?.BB);
  const curHbp = safeStatNum(cur?.HBP);
  const curSf = safeStatNum(cur?.SF);
  const baseAb = safeStatNum(base.AB);
  const baseBb = safeStatNum(base.BB);
  const basePa = safeStatNum(base.PA) || baseAb + baseBb;
  const curPa = safeStatNum(cur?.PA) || curAb + curBb + curHbp + curSf;
  return {
    seasons: safeStatNum(base.seasons) + (curG > 0 ? 1 : 0),
    G: safeStatNum(base.G) + curG,
    PA: basePa + curPa,
    AB: baseAb + curAb,
    H: safeStatNum(base.H) + safeStatNum(cur?.H),
    HR: safeStatNum(base.HR) + safeStatNum(cur?.HR),
    RBI: safeStatNum(base.RBI) + safeStatNum(cur?.RBI),
    R: safeStatNum(base.R) + safeStatNum(cur?.R),
    BB: baseBb + curBb,
    SB: safeStatNum(base.SB) + safeStatNum(cur?.SB),
  };
}

function mergeCareerPitcherLive(
  base: CareerPitcherStats,
  cur?: PitcherStats | null
): CareerPitcherStats {
  const curG = safeStatNum(cur?.G);
  return {
    seasons: safeStatNum(base.seasons) + (curG > 0 ? 1 : 0),
    G: safeStatNum(base.G) + curG,
    outs: safeStatNum(base.outs) + safeStatNum(cur?.outs),
    W: safeStatNum(base.W) + safeStatNum(cur?.W),
    L: safeStatNum(base.L) + safeStatNum(cur?.L),
    SV: safeStatNum(base.SV) + safeStatNum(cur?.SV),
    HLD: safeStatNum(base.HLD) + safeStatNum(cur?.HLD),
    SO: safeStatNum(base.SO) + safeStatNum(cur?.SO),
    ER: safeStatNum(base.ER) + safeStatNum(cur?.ER),
    BB: safeStatNum(base.BB) + safeStatNum(cur?.BB),
    H: safeStatNum(base.H) + safeStatNum(cur?.H),
  };
}

/**
 * 투타겸업(Two-Way) 선수의 타격·투구 양면 실시간 통산 기록 동시 산출 (역할 전환 및 기존 세이브 NaN 원천 차단)
 */
export function getTwoWayLiveCareerStats(player: Player): {
  batting: CareerBatterStats;
  pitching: CareerPitcherStats;
} {
  const baseBat: CareerBatterStats = isCareerBatterStatsObj(player.careerStats)
    ? player.careerStats
    : isCareerBatterStatsObj(player.twoWayAltCareerStats)
      ? player.twoWayAltCareerStats
      : createEmptyCareerBatterStats();
  const basePit: CareerPitcherStats = isCareerPitcherStatsObj(player.careerStats)
    ? player.careerStats
    : isCareerPitcherStatsObj(player.twoWayAltCareerStats)
      ? player.twoWayAltCareerStats
      : createEmptyCareerPitcherStats();

  const curBat: BatterStats | null =
    player.role === '타자' && player.stats && 'AB' in player.stats
      ? (player.stats as BatterStats)
      : player.twoWayAltStats && 'AB' in player.twoWayAltStats
        ? (player.twoWayAltStats as BatterStats)
        : null;
  const curPit: PitcherStats | null =
    player.role === '투수' && player.stats && 'outs' in player.stats
      ? (player.stats as PitcherStats)
      : player.twoWayAltStats && 'outs' in player.twoWayAltStats
        ? (player.twoWayAltStats as PitcherStats)
        : null;

  return {
    batting: mergeCareerBatterLive(baseBat, curBat),
    pitching: mergeCareerPitcherLive(basePit, curPit),
  };
}

/**
 * 실시간 KBO 통산 기록 (이전 시즌 누적 + 현재 시즌 진행 중 성적 합산)
 * - 투타겸업 역할 전환 등으로 careerStats 타입이 현재 role과 불일치해도 NaN 없이 안전하게 산출합니다.
 */
export function getLiveCareerStats(player: Player): CareerBatterStats | CareerPitcherStats {
  if (player.role === '타자') {
    const rawBase = player.careerStats ?? buildInitialCareerStats(player);
    const b = isCareerBatterStatsObj(rawBase)
      ? rawBase
      : isCareerBatterStatsObj(player.twoWayAltCareerStats)
        ? player.twoWayAltCareerStats
        : createEmptyCareerBatterStats();
    const cur = player.stats && 'AB' in player.stats ? (player.stats as BatterStats) : null;
    return mergeCareerBatterLive(b, cur);
  }
  const rawBase = player.careerStats ?? buildInitialCareerStats(player);
  const p = isCareerPitcherStatsObj(rawBase)
    ? rawBase
    : isCareerPitcherStatsObj(player.twoWayAltCareerStats)
      ? player.twoWayAltCareerStats
      : createEmptyCareerPitcherStats();
  const cur = player.stats && 'outs' in player.stats ? (player.stats as PitcherStats) : null;
  return mergeCareerPitcherLive(p, cur);
}

/**
 * 통산 타율·출루율·장타율·OPS (2루타·3루타·사구 반영)
 * 통산 누적에는 2루타·3루타가 없으므로 연도별 기록에서 장타 비율·사구 비율을 구해 통산 전체에 적용합니다.
 */
export function computeCareerBattingRates(player: Player): { avg: number; obp: number; slg: number; ops: number } {
  const tot = (
    player.role === '타자' ? getLiveCareerStats(player) : getTwoWayLiveCareerStats(player).batting
  ) as CareerBatterStats;
  const cur =
    player.role === '타자'
      ? player.stats && 'AB' in player.stats
        ? (player.stats as BatterStats)
        : null
      : player.twoWayAltStats && 'AB' in player.twoWayAltStats
        ? (player.twoWayAltStats as BatterStats)
        : null;
  const rows = (player.role === '타자' ? player.historicalSeasons : player.twoWayAltHistoricalSeasons) ?? [];
  const curAb = safeStatNum(cur?.AB);
  let extraBases = 0;
  let nonHrHits = 0;
  let hbpSum = 0;
  let hbpPa = 0;
  for (const row of rows) {
    const ab = safeStatNum(row.AB);
    const h = safeStatNum(row.H);
    const hr = safeStatNum(row.HR);
    if (ab <= 0) continue;
    // 현재 시즌이 이미 연도별 기록에 들어간 경우 중복 집계 방지
    if (cur && curAb > 0 && ab === curAb && h === safeStatNum(cur.H)) continue;
    let extra: number | null = null;
    if (typeof row.B2 === 'number' || typeof row.B3 === 'number') {
      extra = safeStatNum(row.B2) + 2 * safeStatNum(row.B3);
    } else if (typeof row.SLG === 'number' && row.SLG > 0) {
      extra = Math.max(0, row.SLG * ab - h - 3 * hr);
    }
    if (extra !== null && h > 0) {
      extraBases += extra;
      nonHrHits += Math.max(0, h - hr);
    }
    const pa = safeStatNum(row.PA);
    if (pa > 0 && typeof row.OBP === 'number' && row.OBP > 0) {
      hbpSum += Math.max(0, Math.round(row.OBP * pa) - h - safeStatNum(row.BB));
      hbpPa += pa;
    }
  }
  if (cur && curAb > 0) {
    extraBases += safeStatNum(cur.B2) + 2 * safeStatNum(cur.B3);
    nonHrHits += Math.max(0, safeStatNum(cur.H) - safeStatNum(cur.HR));
    hbpSum += safeStatNum(cur.HBP);
    hbpPa += safeStatNum(cur.PA) || curAb + safeStatNum(cur.BB);
  }
  const extraRate = nonHrHits > 0 ? Math.min(0.6, extraBases / nonHrHits) : 0.24;
  const ab = safeStatNum(tot.AB);
  const h = safeStatNum(tot.H);
  const hr = safeStatNum(tot.HR);
  const bb = safeStatNum(tot.BB);
  const pa = Math.max(safeStatNum(tot.PA), ab + bb);
  const hbp = hbpPa > 0 ? Math.round((hbpSum / hbpPa) * pa) : 0;
  const tb = h + 3 * hr + extraRate * Math.max(0, h - hr);
  const avg = ab > 0 ? h / ab : 0;
  const obpDenom = Math.max(pa, ab + bb + hbp);
  const obp = obpDenom > 0 ? (h + bb + hbp) / obpDenom : 0;
  const slg = ab > 0 ? tb / ab : 0;
  return { avg, obp, slg, ops: obp + slg };
}

function buildHistoricalBatterRowFromStats(
  player: Player,
  season: number,
  teamShort: string,
  bs: BatterStats | undefined
): V18SeasonStatRecord | null {
  const g = safeStatNum(bs?.G);
  const pa = safeStatNum(bs?.PA);
  const ab = safeStatNum(bs?.AB);
  if (g <= 0 && pa <= 0 && ab <= 0) return null;

  const h = safeStatNum(bs?.H);
  const b2 = safeStatNum(bs?.B2);
  const b3 = safeStatNum(bs?.B3);
  const hr = safeStatNum(bs?.HR);
  const rbi = safeStatNum(bs?.RBI);
  const r = safeStatNum(bs?.R);
  const bb = safeStatNum(bs?.BB);
  const hbp = safeStatNum(bs?.HBP);
  const so = safeStatNum(bs?.SO);
  const sb = safeStatNum(bs?.SB);
  const tb = safeStatNum(bs?.TB) || h + b2 + b3 * 2 + hr * 3;
  const effPa = Math.max(pa, ab + bb + hbp);
  const avg = ab > 0 ? Number((h / ab).toFixed(3)) : 0;
  const obp = effPa > 0 ? Number(((h + bb + hbp) / effPa).toFixed(3)) : 0;
  const slg = ab > 0 ? Number((tb / ab).toFixed(3)) : 0;
  const ops = Number((obp + slg).toFixed(3));

  return {
    season,
    playerId: player.kboOfficialId ?? player.id,
    team: teamShort,
    G: g,
    PA: effPa,
    AB: ab,
    R: r,
    H: h,
    B2: b2,
    B3: b3,
    HR: hr,
    RBI: rbi,
    BB: bb,
    SO: so,
    SB: sb,
    AVG: avg,
    OBP: obp,
    SLG: slg,
    OPS: ops,
  };
}

function buildHistoricalPitcherRowFromStats(
  player: Player,
  season: number,
  teamShort: string,
  ps: PitcherStats | undefined
): V18SeasonStatRecord | null {
  const g = safeStatNum(ps?.G);
  const outs = safeStatNum(ps?.outs);
  if (g <= 0 && outs <= 0) return null;

  const w = safeStatNum(ps?.W);
  const l = safeStatNum(ps?.L);
  const sv = safeStatNum(ps?.SV);
  const hld = safeStatNum(ps?.HLD);
  const so = safeStatNum(ps?.SO);
  const er = safeStatNum(ps?.ER);
  const bb = safeStatNum(ps?.BB);
  const h = safeStatNum(ps?.H);
  const ipStr = `${Math.floor(outs / 3)}.${outs % 3}`;
  const era = outs > 0 ? Number(((er * 27) / outs).toFixed(2)) : 0;
  const whip = outs > 0 ? Number((((h + bb) * 3) / outs).toFixed(2)) : 0;

  return {
    season,
    playerId: player.kboOfficialId ?? player.id,
    team: teamShort,
    G: g,
    W: w,
    L: l,
    SV: sv,
    HLD: hld,
    IP: ipStr,
    SO: so,
    ER: er,
    BB: bb,
    H: h,
    ERA: era,
    WHIP: whip,
  };
}

/**
 * 완료된 시즌(2027, 2028, 2029...)의 KBO 1군 공식 성적을 player.historicalSeasons에 1회 기록(동일 시즌 중복 방지·최신순 정렬)
 * - 투타겸업(isTwoWay) 선수는 보조 역할(twoWayAltStats) 성적도 twoWayAltHistoricalSeasons에 함께 보존합니다.
 */
export function recordCompletedSeasonToHistoricalSeasonsInPlace(
  player: Player,
  season: number
): boolean {
  if (!Number.isFinite(season) || season < 2000) return false;

  const teamIdForSeason: TeamId =
    (player.rosterTier === '해외이적' || player.rosterTier === 'FA') && player.formerTeamId
      ? player.formerTeamId
      : player.teamId;
  const teamShort = KBO_TEAMS[teamIdForSeason]?.shortName ?? teamIdForSeason;

  const primaryRecord =
    player.role === '타자'
      ? buildHistoricalBatterRowFromStats(player, season, teamShort, player.stats as BatterStats | undefined)
      : buildHistoricalPitcherRowFromStats(player, season, teamShort, player.stats as PitcherStats | undefined);

  let recordedAny = false;
  if (primaryRecord) {
    const prev = (player.historicalSeasons ?? []).filter((row) => row.season !== season);
    player.historicalSeasons = [primaryRecord, ...prev].sort(
      (a, b) => b.season - a.season || (b.stintOrder ?? 1) - (a.stintOrder ?? 1)
    );
    recordedAny = true;
  }

  if (player.isTwoWay && player.twoWayAltStats) {
    const altRecord =
      player.role === '타자'
        ? 'outs' in player.twoWayAltStats
          ? buildHistoricalPitcherRowFromStats(player, season, teamShort, player.twoWayAltStats as PitcherStats)
          : null
        : 'AB' in player.twoWayAltStats
          ? buildHistoricalBatterRowFromStats(player, season, teamShort, player.twoWayAltStats as BatterStats)
          : null;
    if (altRecord) {
      const prevAlt = (player.twoWayAltHistoricalSeasons ?? []).filter((row) => row.season !== season);
      player.twoWayAltHistoricalSeasons = [altRecord, ...prevAlt].sort(
        (a, b) => b.season - a.season || (b.stintOrder ?? 1) - (a.stintOrder ?? 1)
      );
      recordedAny = true;
    }
  }

  return recordedAny;
}

/**
 * 전체 선수단의 해당 시즌 KBO 1군 공식 성적을 historicalSeasons에 일괄 기록 (중복 안전)
 */
export function archiveCareerSeasonStatsToHistoricalInPlace(
  career: CareerSave,
  season: number = career.season
): number {
  let recorded = 0;
  for (const p of Object.values(career.players)) {
    if (recordCompletedSeasonToHistoricalSeasonsInPlace(p, season)) {
      recorded++;
    }
  }
  if (recorded > 0) {
    const locked = new Set(career.lockedHistoricalSeasons ?? []);
    locked.add(season);
    career.lockedHistoricalSeasons = Array.from(locked).sort((a, b) => a - b);
  }
  return recorded;
}

/**
 * 시즌 종료 후 다음 시즌으로 넘어갈 때 현재 시즌 기록을 영구 통산 기록 및 연도별 공식 성적에 합산
 */
export function commitSeasonStatsToCareer(player: Player, finishedSeason?: number): void {
  if (typeof finishedSeason === 'number') {
    recordCompletedSeasonToHistoricalSeasonsInPlace(player, finishedSeason);
  }
  if (player.isTwoWay) {
    const dual = getTwoWayLiveCareerStats(player);
    if (player.role === '타자') {
      player.careerStats = dual.batting;
      player.twoWayAltCareerStats = dual.pitching;
      player.careerSeasons = Math.max(dual.batting.seasons, dual.pitching.seasons);
      player.careerHits = dual.batting.H;
      player.careerHR = dual.batting.HR;
      player.careerWins = dual.pitching.W;
      player.careerSO = dual.pitching.SO;
    } else {
      player.careerStats = dual.pitching;
      player.twoWayAltCareerStats = dual.batting;
      player.careerSeasons = Math.max(dual.batting.seasons, dual.pitching.seasons);
      player.careerWins = dual.pitching.W;
      player.careerSO = dual.pitching.SO;
      player.careerHits = dual.batting.H;
      player.careerHR = dual.batting.HR;
    }
    if (player.twoWayAltStats) {
      player.twoWayAltStats = undefined;
    }
    return;
  }
  const live = getLiveCareerStats(player);
  player.careerStats = live;
  player.careerSeasons = live.seasons;
  if (player.role === '타자') {
    const lb = live as CareerBatterStats;
    player.careerHits = lb.H;
    player.careerHR = lb.HR;
  } else {
    const lp = live as CareerPitcherStats;
    player.careerWins = lp.W;
    player.careerSO = lp.SO;
  }
}

export function ensurePlayerRichMetadata(player: Player): void {
  if (!player.nationality) {
    if (player.category === '외국인' || player.category === '아시아쿼터') {
      player.nationality =
        REAL_FOREIGN_NATIONALITIES[player.name] ??
        (player.category === '아시아쿼터' ? '일본' : '미국');
    } else {
      player.nationality = '한국';
    }
  }
  if ((player.category === '외국인' || player.category === '아시아쿼터') && !player.previousLeagueClub) {
    player.previousLeagueClub =
      REAL_FOREIGN_PREVIOUS_CLUBS[`${player.teamId}:${player.name}`] ??
      REAL_FOREIGN_PREVIOUS_CLUBS[player.name] ??
      (player.category === '아시아쿼터'
        ? player.nationality === '호주'
          ? 'ABL 호주 프로야구리그'
          : player.nationality === '대만'
          ? 'CPBL 대만 프로야구'
          : 'NPB 일본 프로야구'
        : 'AAA 마이너리그 (미국)');
  }
  if (player.category !== '국내') {
    player.militaryStatus = '해당 없음';
  } else if (!player.militaryStatus) {
    // 확인되지 않은 실제 국내 선수는 임의로 미필/군필 추정하지 않고 미확인 처리
    player.militaryStatus = '미확인';
  }
  if (!player.acquisitionInfo) {
    player.acquisitionInfo = buildPlayerAcquisitionInfo(player);
  }
  if (!player.careerStats) {
    const base = buildInitialCareerStats(player);
    player.careerStats = base;
    player.careerSeasons = base.seasons;
    if (player.role === '타자') {
      player.careerHits = (base as CareerBatterStats).H;
      player.careerHR = (base as CareerBatterStats).HR;
    } else {
      player.careerWins = (base as CareerPitcherStats).W;
      player.careerSO = (base as CareerPitcherStats).SO;
    }
  }
  // 신규 생성 외국인·신인·육성·복귀 선수 포함 모든 선수의 투타(throws/bats) 누락 방지
  // 실존 KBO 타자·투수는 임의 해시보다 공식 검증 테이블을 최우선 적용
  const verifiedBatHand =
    player.role === '타자' && player.originType !== 'virtual'
      ? lookupRealKboBatterHandedness(player.name, player.teamId, player.id)
      : undefined;
  const officialHand = player.originType !== 'virtual' ? officialHandedness(player.id) : undefined;
  // 비어 있을 때만 채움 (에디터 수정값 보존 · 기존 세이브 교정은 ensureDeepFranchiseState에서 미수정 선수만 처리)
  if (officialHand) {
    if (!player.throws) player.throws = officialHand[0];
    if (!player.bats) player.bats = officialHand[1];
  }
  if (verifiedBatHand) {
    if (!player.bats) player.bats = verifiedBatHand.bats;
    if (!player.throws) player.throws = verifiedBatHand.throws;
  }
  const verifiedPitHand =
    player.role === '투수' && player.originType !== 'virtual'
      ? lookupRealKboPitcherHandedness(player.name, player.teamId, player.id)
      : undefined;
  if (verifiedPitHand) {
    if (!player.throws) player.throws = verifiedPitHand.throws;
    if (!player.bats) player.bats = verifiedPitHand.bats ?? verifiedPitHand.throws;
  }

  if (!player.throws || !player.bats) {
    const seedStr = `${player.permanentId || player.id}::${player.name}`;
    const h = legacyFnv(seedStr);
    const u = h >>> 0;
    if (player.role === '투수') {
      if (!player.throws) {
        const repT = player.pitchRepertoire?.throws;
        player.throws = repT ? (repT.includes('좌') ? 'L' : 'R') : u % 10 < 3 ? 'L' : 'R';
      }
      if (!player.bats) {
        const profB = player.battingProfile?.bats;
        player.bats = profB
          ? profB === '좌타'
            ? 'L'
            : profB === '양타'
              ? 'S'
              : 'R'
          : player.throws === 'L'
            ? 'L'
            : 'R';
      }
    } else {
      if (!player.bats) {
        const profB = player.battingProfile?.bats;
        if (profB) {
          player.bats = profB === '좌타' ? 'L' : profB === '양타' ? 'S' : 'R';
        } else {
          const r = u % 100;
          player.bats = r < 34 ? 'L' : r < 35 ? 'S' : 'R';
        }
      }
      if (!player.throws) {
        const canThrowLeft =
          player.position === '1B' ||
          player.position === 'LF' ||
          player.position === 'CF' ||
          player.position === 'RF' ||
          player.position === 'DH';
        player.throws = canThrowLeft && player.bats === 'L' && ((u >>> 8) % 10) < 6 ? 'L' : 'R';
      }
    }
  }
}

/**
 * 실제 KBO 10개 구단 주요 타자(1군·핵심 2군·외국인·복귀파) 공식 투타(throws/bats) 검증 테이블.
 * - v18 원천 데이터에 bats/throws가 비어 있는 실존 선수에게 임의 해시가 부여되어 좌타/우타가 반대로 표기되는 오류를 근절한다.
 */
export const REAL_KBO_BATTER_HANDEDNESS: Record<
  string,
  { throws: 'L' | 'R'; bats: 'L' | 'R' | 'S' }
> = {
  // LG 트윈스
  민혁락: { throws: 'R', bats: 'L' },
  서현찬: { throws: 'R', bats: 'R' },
  도은근: { throws: 'R', bats: 'R' },
  고형석: { throws: 'R', bats: 'R' },
  이은혁: { throws: 'R', bats: 'L' },
  김찬현: { throws: 'R', bats: 'R' },
  황강후: { throws: 'R', bats: 'R' },
  손호철: { throws: 'R', bats: 'L' },
  덴데나스: { throws: 'R', bats: 'R' },
  황효현: { throws: 'R', bats: 'L' },
  진종엽: { throws: 'R', bats: 'L' },
  이동기: { throws: 'L', bats: 'L' },
  백예섭: { throws: 'R', bats: 'L' },
  김훈율: { throws: 'R', bats: 'R' },
  곽태윤: { throws: 'R', bats: 'R' },
  박하엽: { throws: 'R', bats: 'L' },
  송강훈: { throws: 'R', bats: 'L' },
  김윤진: { throws: 'R', bats: 'R' },
  김경재: { throws: 'L', bats: 'L' },
  권준엽: { throws: 'R', bats: 'L' },
  이인오: { throws: 'R', bats: 'R' },
  이도근: { throws: 'R', bats: 'R' },
  장동락: { throws: 'R', bats: 'R' },
  차진결: { throws: 'L', bats: 'L' },
  서영철: { throws: 'R', bats: 'R' },
  최결열: { throws: 'R', bats: 'R' },
  허도교: { throws: 'R', bats: 'R' },
  최유식: { throws: 'L', bats: 'L' },
  박다락: { throws: 'R', bats: 'R' },
  김원근: { throws: 'R', bats: 'R' },
  윤훈호: { throws: 'R', bats: 'R' },

  // 한화 이글스
  신호규: { throws: 'R', bats: 'L' },
  주호근: { throws: 'R', bats: 'R' },
  안상수: { throws: 'R', bats: 'R' },
  남정민: { throws: 'R', bats: 'L' },
  조유민: { throws: 'R', bats: 'R' },
  손석완: { throws: 'R', bats: 'R' },
  안민태: { throws: 'R', bats: 'R' },
  김원석: { throws: 'R', bats: 'L' },
  차시한: { throws: 'R', bats: 'R' },
  한규종: { throws: 'R', bats: 'R' },
  김로완: { throws: 'R', bats: 'L' },
  배동범: { throws: 'R', bats: 'R' },
  양겸종: { throws: 'R', bats: 'L' },
  백나건: { throws: 'R', bats: 'L' },
  이다: { throws: 'R', bats: 'R' },
  이호규: { throws: 'R', bats: 'R' },
  박시식: { throws: 'L', bats: 'L' },
  캐스란테: { throws: 'R', bats: 'S' },
  방윤환: { throws: 'R', bats: 'L' },
  김기후: { throws: 'R', bats: 'R' },
  정윤호: { throws: 'R', bats: 'L' },
  정로한: { throws: 'L', bats: 'L' },
  윤현재: { throws: 'R', bats: 'L' },
  한승민: { throws: 'R', bats: 'R' },
  박인웅: { throws: 'R', bats: 'L' },
  이나엽: { throws: 'R', bats: 'R' },
  윤솔철: { throws: 'R', bats: 'R' },
  김호규: { throws: 'R', bats: 'R' },
  박태식: { throws: 'R', bats: 'R' },
  김훈후: { throws: 'R', bats: 'L' },
  송용한: { throws: 'L', bats: 'L' },
  김찬성: { throws: 'R', bats: 'R' },
  양겸운: { throws: 'R', bats: 'R' },

  // KIA 타이거즈
  강종교: { throws: 'R', bats: 'L' },
  유서건: { throws: 'R', bats: 'R' },
  이수후: { throws: 'R', bats: 'L' },
  김결빈: { throws: 'R', bats: 'R' },
  유선건: { throws: 'R', bats: 'R' },
  펜윅: { throws: 'R', bats: 'R' },
  이강형: { throws: 'R', bats: 'L' },
  이태훈: { throws: 'R', bats: 'R' },
  전휘결: { throws: 'L', bats: 'L' },
  강인현: { throws: 'R', bats: 'R' },
  김수기: { throws: 'R', bats: 'L' },
  이나운: { throws: 'R', bats: 'L' },
  김결근: { throws: 'R', bats: 'R' },
  조담기: { throws: 'R', bats: 'R' },
  우영엽: { throws: 'L', bats: 'L' },
  조훈수: { throws: 'R', bats: 'L' },
  김준윤: { throws: 'L', bats: 'L' },
  오캄리: { throws: 'R', bats: 'L' },
  이겸식: { throws: 'R', bats: 'R' },
  김다현: { throws: 'R', bats: 'L' },
  황예운: { throws: 'R', bats: 'L' },
  김종서: { throws: 'R', bats: 'L' },
  소크라테스: { throws: 'L', bats: 'L' },
  정은락: { throws: 'R', bats: 'L' },
  장기한: { throws: 'R', bats: 'L' },
  김한서: { throws: 'R', bats: 'R' },
  정휘규: { throws: 'R', bats: 'R' },
  홍기현: { throws: 'R', bats: 'L' },
  박태: { throws: 'R', bats: 'L' },
  한도우: { throws: 'R', bats: 'L' },
  윤수서: { throws: 'R', bats: 'R' },
  전휘민: { throws: 'R', bats: 'R' },

  // NC 다이노스
  최강철: { throws: 'R', bats: 'L' },
  김승겸: { throws: 'R', bats: 'R' },
  정형환: { throws: 'R', bats: 'R' },
  박진서: { throws: 'R', bats: 'S' },
  전기철: { throws: 'R', bats: 'R' },
  윤진혁: { throws: 'R', bats: 'R' },
  민범영: { throws: 'R', bats: 'L' },
  정효태: { throws: 'R', bats: 'R' },
  최경준: { throws: 'R', bats: 'R' },
  이재근: { throws: 'R', bats: 'L' },
  권수오: { throws: 'R', bats: 'R' },
  심규완: { throws: 'R', bats: 'R' },
  최겸윤: { throws: 'R', bats: 'R' },
  한영윤: { throws: 'R', bats: 'R' },
  이석건: { throws: 'R', bats: 'L' },
  김은오: { throws: 'R', bats: 'L' },
  윤재형: { throws: 'L', bats: 'L' },
  임결현: { throws: 'R', bats: 'L' },
  김윤범: { throws: 'R', bats: 'R' },
  안철성: { throws: 'R', bats: 'R' },
  박예하: { throws: 'L', bats: 'L' },
  이유결: { throws: 'L', bats: 'L' },
  정승훈: { throws: 'R', bats: 'R' },
  이선건: { throws: 'R', bats: 'R' },
  진우현: { throws: 'R', bats: 'R' },
  박세빈: { throws: 'R', bats: 'R' },
  정지열: { throws: 'R', bats: 'R' },
  엄유영: { throws: 'R', bats: 'R' },
  이용엽: { throws: 'R', bats: 'R' },
  고담엽: { throws: 'L', bats: 'L' },

  // SSG 랜더스
  이훈운: { throws: 'R', bats: 'R' },
  최동오: { throws: 'R', bats: 'R' },
  한준식: { throws: 'R', bats: 'R' },
  이나빈: { throws: 'R', bats: 'L' },
  최기우: { throws: 'R', bats: 'R' },
  김윤규: { throws: 'R', bats: 'L' },
  이율: { throws: 'R', bats: 'R' },
  정인규: { throws: 'R', bats: 'L' },
  오태종: { throws: 'R', bats: 'R' },
  카르로브: { throws: 'L', bats: 'R' },
  김수현: { throws: 'R', bats: 'R' },
  이도엽: { throws: 'L', bats: 'L' },
  허대재: { throws: 'R', bats: 'R' },
  이서기: { throws: 'L', bats: 'L' },
  김철준: { throws: 'R', bats: 'L' },
  최예수: { throws: 'R', bats: 'R' },
  최진성: { throws: 'R', bats: 'R' },
  최상민: { throws: 'L', bats: 'L' },
  차대건: { throws: 'R', bats: 'R' },
  최경찬: { throws: 'R', bats: 'L' },
  김정범: { throws: 'R', bats: 'L' },
  장윤혁: { throws: 'R', bats: 'R' },
  이형율: { throws: 'R', bats: 'R' },
  이세영: { throws: 'R', bats: 'L' },
  최선한: { throws: 'R', bats: 'R' },
  이다락: { throws: 'R', bats: 'R' },
  권결교: { throws: 'R', bats: 'R' },
  임건기: { throws: 'R', bats: 'R' },
  구승종: { throws: 'R', bats: 'L' },
  김주한: { throws: 'L', bats: 'L' },
  안윤석: { throws: 'R', bats: 'R' },

  // 삼성 라이온즈
  김호혁: { throws: 'R', bats: 'R' },
  엄준하: { throws: 'R', bats: 'R' },
  이경섭: { throws: 'R', bats: 'L' },
  김서호: { throws: 'R', bats: 'L' },
  캐스턴: { throws: 'L', bats: 'L' },
  양승건: { throws: 'R', bats: 'L' },
  조겸교: { throws: 'R', bats: 'R' },
  홍강엽: { throws: 'R', bats: 'R' },
  성태훈: { throws: 'R', bats: 'L' },
  정태윤: { throws: 'L', bats: 'L' },
  박성석: { throws: 'R', bats: 'L' },
  이건우: { throws: 'R', bats: 'R' },
  강솔수: { throws: 'R', bats: 'R' },
  김유겸: { throws: 'R', bats: 'L' },
  박용윤: { throws: 'R', bats: 'R' },
  김현환: { throws: 'R', bats: 'L' },
  이대준: { throws: 'L', bats: 'L' },
  정민식: { throws: 'R', bats: 'R' },
  김상결: { throws: 'R', bats: 'R' },
  김정훈: { throws: 'R', bats: 'L' },
  '김정훈(타)': { throws: 'R', bats: 'L' },
  임동우: { throws: 'R', bats: 'R' },
  배강규: { throws: 'R', bats: 'R' },
  최주종: { throws: 'R', bats: 'L' },
  박성형: { throws: 'R', bats: 'L' },
  강진식: { throws: 'R', bats: 'R' },
  정태한: { throws: 'R', bats: 'R' },
  김원진: { throws: 'R', bats: 'R' },
  이형하: { throws: 'R', bats: 'L' },
  김종진: { throws: 'R', bats: 'R' },
  이진식: { throws: 'R', bats: 'L' },
  민율석: { throws: 'L', bats: 'L' },
  주세섭: { throws: 'R', bats: 'R' },

  // 키움 히어로즈
  펜로우: { throws: 'R', bats: 'R' },
  조도교: { throws: 'R', bats: 'R' },
  이준윤: { throws: 'R', bats: 'R' },
  김석겸: { throws: 'R', bats: 'L' },
  서용규: { throws: 'R', bats: 'L' },
  김인서: { throws: 'R', bats: 'R' },
  박우완: { throws: 'R', bats: 'L' },
  김결운: { throws: 'R', bats: 'R' },
  말로웨더: { throws: 'L', bats: 'L' },
  김진엽: { throws: 'R', bats: 'L' },
  박동교: { throws: 'R', bats: 'R' },
  박율철: { throws: 'L', bats: 'L' },
  이로윤: { throws: 'L', bats: 'L' },
  윤주우: { throws: 'R', bats: 'L' },
  한승교: { throws: 'R', bats: 'L' },
  오하열: { throws: 'L', bats: 'L' },
  김로겸: { throws: 'R', bats: 'L' },
  오나서: { throws: 'R', bats: 'R' },
  오로윤: { throws: 'L', bats: 'L' },
  허지범: { throws: 'R', bats: 'L' },
  김결철: { throws: 'R', bats: 'R' },
  권은형: { throws: 'R', bats: 'L' },
  강주준: { throws: 'R', bats: 'L' },
  최윤수: { throws: 'R', bats: 'R' },
  양인식: { throws: 'R', bats: 'L' },
  이원빈: { throws: 'R', bats: 'R' },
  권현형: { throws: 'R', bats: 'R' },
  정하섭: { throws: 'R', bats: 'R' },
  심담완: { throws: 'R', bats: 'R' },
  윤범식: { throws: 'R', bats: 'R' },
  김은환: { throws: 'R', bats: 'R' },
  윤찬호: { throws: 'R', bats: 'R' },
  석인엽: { throws: 'R', bats: 'R' },

  // KT 위즈
  정선하: { throws: 'R', bats: 'R' },
  이영열: { throws: 'R', bats: 'R' },
  이시혁: { throws: 'R', bats: 'R' },
  김범태: { throws: 'R', bats: 'L' },
  이세환: { throws: 'R', bats: 'R' },
  김태근: { throws: 'R', bats: 'L' },
  이준빈: { throws: 'R', bats: 'R' },
  이은엽: { throws: 'R', bats: 'R' },
  배호석: { throws: 'R', bats: 'R' },
  서지하: { throws: 'R', bats: 'R' },
  오캄이크: { throws: 'L', bats: 'L' },
  'KT:신기수': { throws: 'L', bats: 'L' },
  '두산:신기수': { throws: 'R', bats: 'R' },
  'KT:김태열': { throws: 'R', bats: 'R' },
  '두산:김태열': { throws: 'R', bats: 'L' },
  신기수: { throws: 'L', bats: 'L' },
  김유석: { throws: 'R', bats: 'L' },
  성호오: { throws: 'R', bats: 'R' },
  박강완: { throws: 'R', bats: 'R' },
  최상영: { throws: 'R', bats: 'L' },
  이은진: { throws: 'R', bats: 'L' },
  이용영: { throws: 'R', bats: 'L' },
  이휘진: { throws: 'R', bats: 'L' },
  이세현: { throws: 'R', bats: 'L' },
  진동겸: { throws: 'R', bats: 'R' },
  오재일: { throws: 'L', bats: 'L' },
  문효수: { throws: 'R', bats: 'R' },
  로하스: { throws: 'R', bats: 'S' },
  천동결: { throws: 'R', bats: 'L' },
  송우종: { throws: 'R', bats: 'L' },
  김인완: { throws: 'R', bats: 'R' },
  변우교: { throws: 'L', bats: 'L' },
  김정완: { throws: 'R', bats: 'R' },
  최혁재: { throws: 'L', bats: 'L' },
  최규수: { throws: 'R', bats: 'L' },

  // 롯데 자이언츠
  이재겸: { throws: 'R', bats: 'R' },
  장동결: { throws: 'R', bats: 'R' },
  장강열: { throws: 'R', bats: 'L' },
  김결후: { throws: 'R', bats: 'R' },
  전경엽: { throws: 'R', bats: 'L' },
  서훈율: { throws: 'R', bats: 'L' },
  홍형근: { throws: 'R', bats: 'L' },
  김준혁: { throws: 'R', bats: 'L' },
  김태우: { throws: 'R', bats: 'R' },
  김효환: { throws: 'R', bats: 'R' },
  이선범: { throws: 'R', bats: 'R' },
  덴웨이: { throws: 'R', bats: 'S' },
  정시영: { throws: 'R', bats: 'R' },
  최하찬: { throws: 'R', bats: 'R' },
  박종빈: { throws: 'R', bats: 'L' },
  이하범: { throws: 'R', bats: 'R' },
  권인범: { throws: 'R', bats: 'L' },
  유시락: { throws: 'R', bats: 'L' },
  김주철: { throws: 'R', bats: 'R' },
  김승락: { throws: 'R', bats: 'R' },
  오도우: { throws: 'R', bats: 'L' },
  김성형: { throws: 'R', bats: 'R' },
  양서율: { throws: 'L', bats: 'L' },
  박건: { throws: 'R', bats: 'L' },
  노호환: { throws: 'R', bats: 'R' },
  정시성: { throws: 'R', bats: 'R' },
  안영엽: { throws: 'R', bats: 'R' },

  // 두산 베어스
  이윤후: { throws: 'R', bats: 'R' },
  추하완: { throws: 'R', bats: 'R' },
  박찬윤: { throws: 'R', bats: 'R' },
  배유종: { throws: 'R', bats: 'R' },
  장상석: { throws: 'R', bats: 'R' },
  이훈윤: { throws: 'R', bats: 'R' },
  김진규: { throws: 'R', bats: 'R' },
  김혁수: { throws: 'R', bats: 'L' },
  한재결: { throws: 'R', bats: 'R' },
  허세근: { throws: 'R', bats: 'L' },
  임영종: { throws: 'R', bats: 'R' },
  김태열: { throws: 'R', bats: 'L' },
  이규기: { throws: 'L', bats: 'L' },
  황강운: { throws: 'R', bats: 'L' },
  정훈식: { throws: 'L', bats: 'L' },
  정지현: { throws: 'L', bats: 'L' },
  카르필드: { throws: 'R', bats: 'R' },
  김솔열: { throws: 'R', bats: 'L' },
  성인겸: { throws: 'R', bats: 'R' },
  황유서: { throws: 'R', bats: 'R' },
  신윤성: { throws: 'R', bats: 'R' },
  김동성: { throws: 'R', bats: 'R' },
  고훈서: { throws: 'R', bats: 'R' },
  전강훈: { throws: 'L', bats: 'L' },
  김율재: { throws: 'L', bats: 'L' },
  유용완: { throws: 'R', bats: 'R' },
  이로재: { throws: 'R', bats: 'R' },

  // 해외파·복귀 주요 타자
  문영식: { throws: 'R', bats: 'L' },
  김호식: { throws: 'R', bats: 'R' },
  신종웅: { throws: 'R', bats: 'L' },
  이철훈: { throws: 'R', bats: 'L' },
  // 2026~2027 신인·2군·육성·상무 주요 타자 투타 보강
  민효훈: { throws: 'R', bats: 'L' },
  노현웅: { throws: 'R', bats: 'L' },
  최철오: { throws: 'R', bats: 'L' },
  전진교: { throws: 'R', bats: 'L' },
  이결섭: { throws: 'R', bats: 'R' },
  '이결섭(2004)': { throws: 'R', bats: 'R' },
  '유선건(2008)': { throws: 'R', bats: 'R' },
  '정휘규(2008)': { throws: 'R', bats: 'R' },
  현윤규: { throws: 'R', bats: 'R' },
  김휘결: { throws: 'R', bats: 'R' },
  박서민: { throws: 'R', bats: 'R' },
  김율근: { throws: 'R', bats: 'R' },
  윤민성: { throws: 'R', bats: 'R' },
  김서열: { throws: 'R', bats: 'R' },
  곽다후: { throws: 'R', bats: 'R' },
  김겸: { throws: 'R', bats: 'R' },
  김하: { throws: 'R', bats: 'L' },
  권준윤: { throws: 'R', bats: 'R' },
  안지결: { throws: 'R', bats: 'R' },
  송훈건: { throws: 'R', bats: 'L' },
  정주재: { throws: 'L', bats: 'L' },
  김나빈: { throws: 'R', bats: 'R' },
  하시수: { throws: 'L', bats: 'L' },
  김수오: { throws: 'R', bats: 'R' },
  강승결: { throws: 'R', bats: 'R' },
  강로열: { throws: 'R', bats: 'R' },
};

/**
 * 실제 KBO 10개 구단 투수 공식 투구손·팔각도(우투/좌투/우사/우언) 검증 테이블.
 * - 동명이인(예: 키움 홍호엽 좌투 vs SSG 홍호엽 우투, 키움 정용민 좌투 vs 두산 정용민 우투)은 `${teamId}:${name}` 키로 우선 구분한다.
 */
export const REAL_KBO_PITCHER_HANDEDNESS: Record<
  string,
  { throws: 'L' | 'R'; delivery: '우투' | '좌투' | '우사' | '우언'; bats?: 'L' | 'R' | 'S' }
> = {
  // === 동명이인 구단별 우선 매핑 ===
  '키움:홍호엽': { throws: 'L', delivery: '좌투' },
  'SSG:홍호엽': { throws: 'R', delivery: '우투' },
  '키움:정용민': { throws: 'L', delivery: '좌투' },
  '두산:정용민': { throws: 'R', delivery: '우투' },
  'SSG:강인건': { throws: 'L', delivery: '좌투' },
  'NC:강인건': { throws: 'R', delivery: '우투' },
  '삼성:김주한': { throws: 'L', delivery: '좌투' },
  '두산:김주한': { throws: 'R', delivery: '우투' },

  // === LG 트윈스 ===
  송나혁: { throws: 'L', delivery: '좌투' },
  이바라: { throws: 'L', delivery: '좌투' },
  민찬기: { throws: 'L', delivery: '좌투' },
  이형현: { throws: 'L', delivery: '좌투' },
  조수범: { throws: 'L', delivery: '좌투' },
  정영율: { throws: 'L', delivery: '좌투' },
  김정오: { throws: 'L', delivery: '좌투' },
  배호혁: { throws: 'R', delivery: '우사' },
  윤승우: { throws: 'R', delivery: '우사' },
  김도락: { throws: 'R', delivery: '우사' },
  이유서: { throws: 'R', delivery: '우투' },
  지효운: { throws: 'R', delivery: '우투' },
  에스칼턴: { throws: 'R', delivery: '우투' },
  김현재: { throws: 'R', delivery: '우투' },
  이종열: { throws: 'R', delivery: '우투' },
  김한건: { throws: 'R', delivery: '우투' },
  안겸형: { throws: 'R', delivery: '우투' },
  박현성: { throws: 'R', delivery: '우투' },
  말로켈: { throws: 'R', delivery: '우투' },
  윤재형: { throws: 'R', delivery: '우투' },
  고유현: { throws: 'R', delivery: '우투' },
  최대현: { throws: 'R', delivery: '우투' },
  김범겸: { throws: 'R', delivery: '우투' },
  남태완: { throws: 'R', delivery: '우투' },
  문철서: { throws: 'R', delivery: '우투' },
  신범호: { throws: 'R', delivery: '우투' },
  김민오: { throws: 'R', delivery: '우투' },
  김인우: { throws: 'R', delivery: '우투' },
  오영율: { throws: 'R', delivery: '우투' },
  노규율: { throws: 'R', delivery: '우투' },
  김진근: { throws: 'R', delivery: '우투' },
  황혁한: { throws: 'R', delivery: '우투' },
  노범석: { throws: 'R', delivery: '우투' },
  김원재: { throws: 'R', delivery: '우투' },
  오도우: { throws: 'R', delivery: '우투' },

  // === 한화 이글스 ===
  이효엽: { throws: 'L', delivery: '좌투', bats: 'R' },
  랴오쯔양: { throws: 'L', delivery: '좌투' },
  장휘서: { throws: 'L', delivery: '좌투' },
  서석식: { throws: 'L', delivery: '좌투' },
  이건철: { throws: 'L', delivery: '좌투' },
  황범기: { throws: 'L', delivery: '좌투' },
  천규현: { throws: 'L', delivery: '좌투' },
  정범수: { throws: 'R', delivery: '우사' },
  김승윤: { throws: 'R', delivery: '우사' },
  하기성: { throws: 'R', delivery: '우사' },
  세풀번: { throws: 'R', delivery: '우투' },
  이준운: { throws: 'R', delivery: '우투' },
  위트레알: { throws: 'R', delivery: '우투' },
  최나빈: { throws: 'R', delivery: '우투' },
  김상빈: { throws: 'R', delivery: '우투' },
  김태하: { throws: 'R', delivery: '우투' },
  백다운: { throws: 'R', delivery: '우투' },
  임시준: { throws: 'R', delivery: '우투' },
  안호환: { throws: 'R', delivery: '우투' },
  이은서: { throws: 'R', delivery: '우투' },
  서은건: { throws: 'R', delivery: '우투' },
  박동겸: { throws: 'R', delivery: '우투' },
  이우형: { throws: 'R', delivery: '우투' },
  이현재: { throws: 'R', delivery: '우투' },
  한재철: { throws: 'R', delivery: '우투' },
  조범빈: { throws: 'R', delivery: '우투' },
  남로종: { throws: 'R', delivery: '우투' },
  '서예찬(2002)': { throws: 'R', delivery: '우투' },
  '서예찬(2003)': { throws: 'R', delivery: '우투' },
  백시형: { throws: 'R', delivery: '우투' },
  김상환: { throws: 'R', delivery: '우투' },
  이재수: { throws: 'R', delivery: '우투' },

  // === SSG 랜더스 ===
  김호빈: { throws: 'L', delivery: '좌투' },
  웰포: { throws: 'L', delivery: '좌투' },
  정민빈: { throws: 'L', delivery: '좌투' },
  이훈성: { throws: 'L', delivery: '좌투' },
  김주윤: { throws: 'L', delivery: '좌투' },
  백결훈: { throws: 'L', delivery: '좌투' },
  김혁완: { throws: 'L', delivery: '좌투' },
  송영열: { throws: 'L', delivery: '좌투' },
  최주철: { throws: 'R', delivery: '우언' },
  김유섭: { throws: 'R', delivery: '우사' },
  박승운: { throws: 'R', delivery: '우사' },
  이휘현: { throws: 'R', delivery: '우투' },
  최한: { throws: 'R', delivery: '우투' },
  이결섭: { throws: 'R', delivery: '우투' },
  이도성: { throws: 'R', delivery: '우투' },
  정율태: { throws: 'R', delivery: '우투' },
  김효근: { throws: 'R', delivery: '우투' },
  강시오: { throws: 'R', delivery: '우투' },
  윤원규: { throws: 'R', delivery: '우투' },
  홍휘완: { throws: 'R', delivery: '우투' },
  윤담영: { throws: 'R', delivery: '우투' },
  김수근: { throws: 'R', delivery: '우투' },
  손효찬: { throws: 'R', delivery: '우투' },
  박승혁: { throws: 'R', delivery: '우투' },
  정건엽: { throws: 'R', delivery: '우투' },
  하야쿠라: { throws: 'R', delivery: '우투' },
  한진규: { throws: 'R', delivery: '우투' },

  // === 삼성 라이온즈 ===
  김윤영: { throws: 'L', delivery: '좌투' },
  김호규: { throws: 'L', delivery: '좌투' },
  '김호규(좌)': { throws: 'L', delivery: '좌투' },
  '김호규(우)': { throws: 'R', delivery: '우투' },
  김정영: { throws: 'L', delivery: '좌투' },
  박석빈: { throws: 'L', delivery: '좌투' },
  안강민: { throws: 'R', delivery: '우사' },
  방현: { throws: 'R', delivery: '우사' },
  이성재: { throws: 'R', delivery: '우사' },
  로스로우: { throws: 'R', delivery: '우투' },
  김훈찬: { throws: 'R', delivery: '우투' },
  권예완: { throws: 'R', delivery: '우투' },
  박강엽: { throws: 'R', delivery: '우투' },
  전기범: { throws: 'R', delivery: '우투' },
  피츠포: { throws: 'R', delivery: '우투' },
  김규원: { throws: 'R', delivery: '우투' },
  윤찬빈: { throws: 'R', delivery: '우투' },
  이한찬: { throws: 'R', delivery: '우투' },
  오상민: { throws: 'R', delivery: '우투' },
  이진성: { throws: 'R', delivery: '우투' },
  김나수: { throws: 'R', delivery: '우투' },
  사쿠노스케: { throws: 'R', delivery: '우투' },
  박석식: { throws: 'R', delivery: '우투' },
  심민수: { throws: 'R', delivery: '우투' },
  이동호: { throws: 'R', delivery: '우투' },
  '김정훈(투)': { throws: 'R', delivery: '우투' },
  유솔건: { throws: 'R', delivery: '우투' },

  // === NC 다이노스 ===
  신율석: { throws: 'L', delivery: '좌투' },
  이담후: { throws: 'L', delivery: '좌투' },
  남선오: { throws: 'L', delivery: '좌투' },
  고상겸: { throws: 'L', delivery: '좌투' },
  김지교: { throws: 'L', delivery: '좌투' },
  박원완: { throws: 'L', delivery: '좌투' },
  심훈찬: { throws: 'R', delivery: '우사' },
  그레이베다: { throws: 'R', delivery: '우투' },
  임철원: { throws: 'R', delivery: '우투' },
  김시석: { throws: 'R', delivery: '우투' },
  전유호: { throws: 'R', delivery: '우투' },
  이나율: { throws: 'R', delivery: '우투' },
  엘리웨이: { throws: 'R', delivery: '우투' },
  아오미야: { throws: 'R', delivery: '우투' },
  최건후: { throws: 'R', delivery: '우투' },
  이시오: { throws: 'R', delivery: '우투' },
  김나섭: { throws: 'R', delivery: '우투' },
  양건교: { throws: 'R', delivery: '우투' },
  김재기: { throws: 'R', delivery: '우투' },
  홍민후: { throws: 'R', delivery: '우투' },
  김결근: { throws: 'R', delivery: '우투' },
  김정훈: { throws: 'R', delivery: '우투' },
  엄재후: { throws: 'R', delivery: '우투' },
  김도식: { throws: 'R', delivery: '우투' },
  한선혁: { throws: 'R', delivery: '우투' },
  김철호: { throws: 'R', delivery: '우투' },
  고성하: { throws: 'R', delivery: '우투' },
  고강성: { throws: 'R', delivery: '우투' },
  방서우: { throws: 'R', delivery: '우투' },

  // === KT 위즈 ===
  권결오: { throws: 'L', delivery: '좌투' },
  이다철: { throws: 'L', delivery: '좌투' },
  이태후: { throws: 'L', delivery: '좌투' },
  김재엽: { throws: 'R', delivery: '우언' },
  이현원: { throws: 'R', delivery: '우사' },
  송은혁: { throws: 'R', delivery: '우사' },
  정예현: { throws: 'R', delivery: '우투' },
  최솔태: { throws: 'R', delivery: '우투' },
  던라일: { throws: 'R', delivery: '우투' },
  김수민: { throws: 'R', delivery: '우투' },
  하트웰: { throws: 'R', delivery: '우투' },
  도나민: { throws: 'R', delivery: '우투' },
  이우훈: { throws: 'R', delivery: '우투' },
  서영철: { throws: 'R', delivery: '우투' },
  김유: { throws: 'R', delivery: '우투' },
  최종겸: { throws: 'R', delivery: '우투' },
  전영환: { throws: 'R', delivery: '우투' },
  김다결: { throws: 'R', delivery: '우투' },
  하야하라: { throws: 'R', delivery: '우투' },
  신결원: { throws: 'R', delivery: '우투' },
  이훈윤: { throws: 'R', delivery: '우투' },
  박원환: { throws: 'R', delivery: '우투' },
  김우: { throws: 'R', delivery: '우투' },
  유태재: { throws: 'R', delivery: '우투' },
  하겸식: { throws: 'R', delivery: '우투' },
  심규완: { throws: 'R', delivery: '우투' },
  조경섭: { throws: 'R', delivery: '우투' },

  // === 롯데 자이언츠 ===
  이기빈: { throws: 'L', delivery: '좌투' },
  윤민철: { throws: 'L', delivery: '좌투' },
  김휘태: { throws: 'L', delivery: '좌투' },
  김훈범: { throws: 'L', delivery: '좌투' },
  이나철: { throws: 'L', delivery: '좌투' },
  김다서: { throws: 'R', delivery: '우사' },
  위트모어: { throws: 'R', delivery: '우투' },
  강성겸: { throws: 'R', delivery: '우투' },
  이겸영: { throws: 'R', delivery: '우투' },
  에스칼이크: { throws: 'R', delivery: '우투' },
  윤준철: { throws: 'R', delivery: '우투' },
  박세교: { throws: 'R', delivery: '우투' },
  엄다태: { throws: 'R', delivery: '우투' },
  김상후: { throws: 'R', delivery: '우투' },
  김범열: { throws: 'R', delivery: '우투' },
  김세환: { throws: 'R', delivery: '우투' },
  서결호: { throws: 'R', delivery: '우투' },
  이대열: { throws: 'R', delivery: '우투' },
  츠키미야: { throws: 'R', delivery: '우투' },
  염도빈: { throws: 'R', delivery: '우투' },
  이세환: { throws: 'R', delivery: '우투' },
  허하윤: { throws: 'R', delivery: '우투' },
  최겸한: { throws: 'R', delivery: '우투' },
  이용혁: { throws: 'R', delivery: '우투' },
  김경민: { throws: 'R', delivery: '우투' },
  구기하: { throws: 'R', delivery: '우투' },
  황나기: { throws: 'R', delivery: '우투' },
  방용근: { throws: 'R', delivery: '우투' },
  박세락: { throws: 'R', delivery: '우투' },

  // === KIA 타이거즈 ===
  노현웅: { throws: 'L', delivery: '좌투' },
  김겸엽: { throws: 'L', delivery: '좌투' },
  손현오: { throws: 'L', delivery: '좌투' },
  박종웅: { throws: 'L', delivery: '좌투' },
  박은하: { throws: 'L', delivery: '좌투' },
  노은민: { throws: 'L', delivery: '좌투' },
  배세락: { throws: 'L', delivery: '좌투' },
  강현준: { throws: 'L', delivery: '좌투' },
  손은운: { throws: 'L', delivery: '좌투' },
  정우현: { throws: 'L', delivery: '좌투' },
  박시환: { throws: 'R', delivery: '우사' },
  홀리: { throws: 'R', delivery: '우투' },
  손다로브: { throws: 'R', delivery: '우투' },
  박경교: { throws: 'R', delivery: '우투' },
  이원하: { throws: 'R', delivery: '우투' },
  황휘웅: { throws: 'R', delivery: '우투' },
  구태락: { throws: 'R', delivery: '우투' },
  최유기: { throws: 'R', delivery: '우투' },
  배다석: { throws: 'R', delivery: '우투' },
  백윤규: { throws: 'R', delivery: '우투' },
  김유석: { throws: 'R', delivery: '우투' },
  박상석: { throws: 'R', delivery: '우투' },
  홍하열: { throws: 'R', delivery: '우투' },
  정강규: { throws: 'R', delivery: '우투' },
  최준락: { throws: 'R', delivery: '우투' },
  고로후: { throws: 'R', delivery: '우투' },
  최원윤: { throws: 'R', delivery: '우투' },
  전경겸: { throws: 'R', delivery: '우투' },
  문영규: { throws: 'R', delivery: '우투' },
  김동기: { throws: 'R', delivery: '우투' },
  강철식: { throws: 'R', delivery: '우투' },
  정휘규: { throws: 'R', delivery: '우투' },

  // === 두산 베어스 ===
  몬타로사: { throws: 'L', delivery: '좌투' },
  김상결: { throws: 'L', delivery: '좌투' },
  성경종: { throws: 'L', delivery: '좌투' },
  차진하: { throws: 'L', delivery: '좌투' },
  이규재: { throws: 'L', delivery: '좌투' },
  진동식: { throws: 'L', delivery: '좌투' },
  이영서: { throws: 'R', delivery: '우사' },
  이휘진: { throws: 'R', delivery: '우사' },
  최솔: { throws: 'R', delivery: '우투' },
  문범건: { throws: 'R', delivery: '우투' },
  박시교: { throws: 'R', delivery: '우투' },
  리드버그: { throws: 'R', delivery: '우투' },
  구예오: { throws: 'R', delivery: '우투' },
  이석하: { throws: 'R', delivery: '우투' },
  김훈식: { throws: 'R', delivery: '우투' },
  장나엽: { throws: 'R', delivery: '우투' },
  전겸진: { throws: 'R', delivery: '우투' },
  조솔민: { throws: 'R', delivery: '우투' },
  석대범: { throws: 'R', delivery: '우투' },
  김윤환: { throws: 'R', delivery: '우투' },
  하도겸: { throws: 'R', delivery: '우투' },
  강기혁: { throws: 'R', delivery: '우투' },
  이형한: { throws: 'R', delivery: '우투' },
  차한현: { throws: 'R', delivery: '우투' },
  윤서하: { throws: 'R', delivery: '우투' },
  키리하라: { throws: 'R', delivery: '우투' },
  이은오: { throws: 'R', delivery: '우투' },

  // === 키움 히어로즈 ===
  최결윤: { throws: 'L', delivery: '좌투' },
  조태범: { throws: 'L', delivery: '좌투' },
  신효락: { throws: 'L', delivery: '좌투' },
  허시민: { throws: 'L', delivery: '좌투' },
  김결재: { throws: 'R', delivery: '우투' },
  노스라일: { throws: 'R', delivery: '우투' },
  페냐웰스: { throws: 'R', delivery: '우투' },
  서은혁: { throws: 'R', delivery: '우투' },
  최로찬: { throws: 'R', delivery: '우투' },
  정석한: { throws: 'R', delivery: '우투' },
  이주태: { throws: 'R', delivery: '우투' },
  히이조노: { throws: 'R', delivery: '우투' },
  유범웅: { throws: 'R', delivery: '우투' },
  김태영: { throws: 'R', delivery: '우투' },
  박철완: { throws: 'R', delivery: '우투' },
  김재후: { throws: 'R', delivery: '우투' },
  정로재: { throws: 'R', delivery: '우투' },
  최도호: { throws: 'R', delivery: '우투' },
  권정철: { throws: 'R', delivery: '우투' },
  조유섭: { throws: 'R', delivery: '우투' },
  최종영: { throws: 'R', delivery: '우투' },
  이석호: { throws: 'R', delivery: '우투' },
  이인오: { throws: 'R', delivery: '우투' },
  김서영: { throws: 'R', delivery: '우투' },
  한건형: { throws: 'R', delivery: '우투' },
  박휘우: { throws: 'R', delivery: '우투' },
  송하오: { throws: 'R', delivery: '우투' },
  // 2026~2027 신인·2군·육성·상무 주요 투수 투구손·팔각도 보강
  차호엽: { throws: 'L', delivery: '좌투' },
  윤범식: { throws: 'R', delivery: '우투' },
  박호율: { throws: 'L', delivery: '좌투' },
  김인오: { throws: 'R', delivery: '우투' },
  박규율: { throws: 'L', delivery: '좌투' },
  정영기: { throws: 'R', delivery: '우투' },
  박인현: { throws: 'R', delivery: '우투' },
  // SSG 2027 1R 8순위 구민호: 좌투좌타
  구민호: { throws: 'L', delivery: '좌투', bats: 'L' },
  윤경한: { throws: 'R', delivery: '우투' },
  허석호: { throws: 'R', delivery: '우투' },
  정훈완: { throws: 'R', delivery: '우투' },
  진유서: { throws: 'R', delivery: '우투' },
  임진종: { throws: 'R', delivery: '우투' },
  권우겸: { throws: 'L', delivery: '좌투' },
  최민열: { throws: 'R', delivery: '우투' },
  김도운: { throws: 'L', delivery: '좌투' },
  김민윤: { throws: 'R', delivery: '우투' },
  배율윤: { throws: 'L', delivery: '좌투' },
  최은서: { throws: 'L', delivery: '좌투' },
  박다혁: { throws: 'L', delivery: '좌투' },
  안담진: { throws: 'R', delivery: '우투' },
  박다원: { throws: 'L', delivery: '좌투' },
  염담우: { throws: 'R', delivery: '우투' },
  이철기: { throws: 'R', delivery: '우투' },
  이한태: { throws: 'R', delivery: '우투' },
  전형호: { throws: 'R', delivery: '우투' },
  최동웅: { throws: 'R', delivery: '우투' },
  오현원: { throws: 'R', delivery: '우투' },
  'LG:김도락': { throws: 'R', delivery: '우사' },
  'KT:이현원': { throws: 'R', delivery: '우사' },
  '삼성:안강민': { throws: 'R', delivery: '우사' },
  'KT:도나민': { throws: 'R', delivery: '우사' },
  '김유석(2007)': { throws: 'R', delivery: '우투' },
};

/**
 * 실제 KBO 10개 구단 핵심·특색 선수 현실 특성(hiddenTrait) 및 성장곡선 검증 테이블
 */
export const REAL_KBO_PLAYER_TRAITS: Record<
  string,
  { hiddenTrait: HiddenTrait; growthCurveProfile?: PlayerGrowthCurveProfile }
> = {
  // 철강왕 (연속 출장·이닝 이터)
  백예섭: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  덴웨이: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  캐스턴: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  김현환: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  김호혁: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  'KIA:노현웅': { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  'KT:김유석': { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  이나빈: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  정율태: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  로스로우: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  김재엽: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  서석식: { hiddenTrait: '철강왕' },
  안겸형: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },

  // 큰경기강세 (포스트시즌·국제대회 강심장)
  김결빈: { hiddenTrait: '큰경기강세', growthCurveProfile: '조기개화' },
  박찬윤: { hiddenTrait: '큰경기강세', growthCurveProfile: '철강왕' },
  이율: { hiddenTrait: '큰경기강세', growthCurveProfile: '철강왕' },
  김결재: { hiddenTrait: '큰경기강세' },
  덴데나스: { hiddenTrait: '큰경기강세' },
  홀리: { hiddenTrait: '큰경기강세' },
  정예현: { hiddenTrait: '큰경기강세', growthCurveProfile: '조기개화' },
  이휘현: { hiddenTrait: '큰경기강세', growthCurveProfile: '조기개화' },
  문범건: { hiddenTrait: '큰경기강세', growthCurveProfile: '조기개화' },
  최솔: { hiddenTrait: '큰경기강세' },
  이효엽: { hiddenTrait: '큰경기강세', growthCurveProfile: '철강왕' },
  조유민: { hiddenTrait: '큰경기강세' },
  김윤영: { hiddenTrait: '큰경기강세', growthCurveProfile: '조기개화' },

  // 클러치히터 (득점권·결승타 해결사)
  남정민: { hiddenTrait: '클러치히터' },
  우영엽: { hiddenTrait: '클러치히터' },
  심규완: { hiddenTrait: '클러치히터' },
  민범영: { hiddenTrait: '클러치히터' },
  카르로브: { hiddenTrait: '클러치히터' },
  오캄이크: { hiddenTrait: '클러치히터' },
  오캄리: { hiddenTrait: '클러치히터' },
  펜로우: { hiddenTrait: '클러치히터' },
  박강완: { hiddenTrait: '클러치히터', growthCurveProfile: '조기개화' },
  김효환: { hiddenTrait: '클러치히터' },
  이은혁: { hiddenTrait: '클러치히터' },
  안상수: { hiddenTrait: '클러치히터', growthCurveProfile: '조기개화' },
  박진서: { hiddenTrait: '클러치히터' },
  차시한: { hiddenTrait: '클러치히터' },
  캐스란테: { hiddenTrait: '클러치히터' },

  // 멘탈에이스 (위기관리·마무리·에이스 강심장)
  이유서: { hiddenTrait: '멘탈에이스' },
  지효운: { hiddenTrait: '멘탈에이스' },
  최솔태: { hiddenTrait: '멘탈에이스' },
  박경교: { hiddenTrait: '멘탈에이스' },
  박강엽: { hiddenTrait: '멘탈에이스' },
  그레이베다: { hiddenTrait: '멘탈에이스' },
  손다로브: { hiddenTrait: '멘탈에이스' },
  송나혁: { hiddenTrait: '멘탈에이스' },
  김현재: { hiddenTrait: '멘탈에이스' },
  구예오: { hiddenTrait: '멘탈에이스' },
  황휘웅: { hiddenTrait: '멘탈에이스', growthCurveProfile: '조기개화' },
  박시교: { hiddenTrait: '멘탈에이스', growthCurveProfile: '조기개화' },
  윤준철: { hiddenTrait: '멘탈에이스' },
  엄다태: { hiddenTrait: '멘탈에이스' },
  '삼성:김주한': { hiddenTrait: '멘탈에이스' },
  랴오쯔양: { hiddenTrait: '멘탈에이스' },

  // 유리몸 (부상 이력 주의)
  신율석: { hiddenTrait: '유리몸' },
  정범수: { hiddenTrait: '유리몸' },
  백다운: { hiddenTrait: '유리몸' },
  김진엽: { hiddenTrait: '유리몸' },
  손현오: { hiddenTrait: '유리몸' },
  리드버그: { hiddenTrait: '유리몸' },
  김호빈: { hiddenTrait: '유리몸' },

  // 꾸준함 (안정적 컨택·수비·불펜 뎁스)
  서지하: { hiddenTrait: '꾸준함', growthCurveProfile: '철강왕' },
  유선건: { hiddenTrait: '꾸준함', growthCurveProfile: '철강왕' },
  이동기: { hiddenTrait: '꾸준함' },
  정태윤: { hiddenTrait: '꾸준함' },
  손호철: { hiddenTrait: '꾸준함' },
  김진규: { hiddenTrait: '꾸준함' },
  이도엽: { hiddenTrait: '꾸준함' },
  박성석: { hiddenTrait: '꾸준함' },
  고형석: { hiddenTrait: '꾸준함' },
  이우훈: { hiddenTrait: '꾸준함' },
  최한: { hiddenTrait: '꾸준함' },
  양승건: { hiddenTrait: '꾸준함' },
  김태우: { hiddenTrait: '꾸준함' },
  몬타로사: { hiddenTrait: '꾸준함' },
  노스라일: { hiddenTrait: '꾸준함' },
  위트모어: { hiddenTrait: '꾸준함' },
  에스칼턴: { hiddenTrait: '꾸준함' },
  이원하: { hiddenTrait: '꾸준함' },
  이도성: { hiddenTrait: '꾸준함' },
  이석하: { hiddenTrait: '꾸준함' },

  // 분위기메이커 (팀 리더십·에너지)
  황효현: { hiddenTrait: '분위기메이커' },
  권인범: { hiddenTrait: '분위기메이커' },
  강성겸: { hiddenTrait: '분위기메이커' },
  양겸종: { hiddenTrait: '분위기메이커', growthCurveProfile: '조기개화' },
  김승겸: { hiddenTrait: '분위기메이커' },
  장상석: { hiddenTrait: '분위기메이커', growthCurveProfile: '조기개화' },
  안민태: { hiddenTrait: '분위기메이커' },
  서용규: { hiddenTrait: '분위기메이커' },

  // 슬로우스타터 (기복·후반기 반등형)
  김규원: { hiddenTrait: '슬로우스타터' },
  이겸영: { hiddenTrait: '슬로우스타터' },
  박은하: { hiddenTrait: '슬로우스타터' },
  김태하: { hiddenTrait: '슬로우스타터' },
  이은서: { hiddenTrait: '슬로우스타터' },
  김서호: { hiddenTrait: '슬로우스타터' },
  최하찬: { hiddenTrait: '슬로우스타터' },
  이나율: { hiddenTrait: '슬로우스타터' },
  이준운: { hiddenTrait: '슬로우스타터' },

  // 좌투킬러 / 우투킬러 (플래툰·매치업 강점)
  박시식: { hiddenTrait: '좌투킬러' },
  배동범: { hiddenTrait: '좌투킬러' },
  'KT:이휘진': { hiddenTrait: '좌투킬러' },
  김훈율: { hiddenTrait: '좌투킬러' },
  김찬현: { hiddenTrait: '좌투킬러' },
  조겸교: { hiddenTrait: '좌투킬러' },
  윤진혁: { hiddenTrait: '좌투킬러' },
  전경엽: { hiddenTrait: '우투킬러' },
  장강열: { hiddenTrait: '우투킬러' },
  김혁수: { hiddenTrait: '우투킬러' },
  '두산:김태열': { hiddenTrait: '우투킬러' },
  김태근: { hiddenTrait: '우투킬러' },
  이수후: { hiddenTrait: '우투킬러' },
  조훈수: { hiddenTrait: '우투킬러', growthCurveProfile: '조기개화' },
  방윤환: { hiddenTrait: '우투킬러' },
  김윤규: { hiddenTrait: '우투킬러' },
  조도교: { hiddenTrait: '우투킬러' },
};

export function lookupRealKboPlayerTrait(
  player: Pick<Player, 'name' | 'teamId' | 'role' | 'originType'> & { id?: string }
): { hiddenTrait: HiddenTrait; growthCurveProfile?: PlayerGrowthCurveProfile } | undefined {
  if (player.originType === 'virtual') return undefined;
  if (player.id?.startsWith('D2027-')) return undefined;
  const spec =
    REAL_KBO_PLAYER_TRAITS[`${player.teamId}:${player.name}`] ??
    REAL_KBO_PLAYER_TRAITS[player.name];
  if (!spec) return undefined;
  const batterOnly: HiddenTrait[] = ['클러치히터', '좌투킬러', '우투킬러'];
  const pitcherOnly: HiddenTrait[] = ['멘탈에이스'];
  if (player.role === '투수' && batterOnly.includes(spec.hiddenTrait)) return undefined;
  if (player.role === '타자' && pitcherOnly.includes(spec.hiddenTrait)) return undefined;
  return spec;
}

type HandednessDelivery = '우투' | '좌투' | '우사' | '우언';
function officialHandedness(playerId?: string) {
  return playerId ? KBO_OFFICIAL_HANDEDNESS[playerId] : undefined;
}

export function lookupRealKboBatterHandedness(
  name: string,
  teamId?: TeamId,
  playerId?: string
): { throws: 'L' | 'R'; bats: 'L' | 'R' | 'S' } | undefined {
  // KBO 공식 프로필 "투타" 전수 조사 결과(선수 고유 ID 기준)를 최우선 적용
  const off = officialHandedness(playerId);
  if (off) return { throws: off[0], bats: off[1] };
  if (teamId) {
    const byTeam = REAL_KBO_BATTER_HANDEDNESS[`${teamId}:${name}`];
    if (byTeam) return byTeam;
  }
  return REAL_KBO_BATTER_HANDEDNESS[name];
}

export function lookupRealKboPitcherHandedness(
  name: string,
  teamId?: TeamId,
  playerId?: string
): { throws: 'L' | 'R'; delivery: HandednessDelivery; bats?: 'L' | 'R' | 'S' } | undefined {
  const legacy =
    (teamId ? REAL_KBO_PITCHER_HANDEDNESS[`${teamId}:${name}`] : undefined) ?? REAL_KBO_PITCHER_HANDEDNESS[name];
  const off = officialHandedness(playerId);
  if (!off) return legacy;
  const [throws, bats, arm] = off;
  // 투구 폼: 공식 언더/사이드 표기 우선, 같은 투구 방향이면 기존 세부 분류(우사·우언) 유지
  let delivery: HandednessDelivery;
  if (arm !== '투' && throws === 'R') {
    delivery = legacy?.delivery === '우사' ? '우사' : arm === '사' ? '우사' : '우언';
  } else if (legacy && legacy.throws === throws) {
    delivery = legacy.delivery;
  } else {
    delivery = throws === 'L' ? '좌투' : '우투';
  }
  return { throws, delivery, bats };
}

/**
 * 구단별 영구결번 목록 (신규 등번호 자동 배정 시 충돌 방지)
 */
export const REAL_KBO_RETIRED_NUMBERS: Record<TeamId, number[]> = {
  한화: [21, 23, 35, 52],
  LG: [9, 33, 41],
  SSG: [26],
  삼성: [10, 21, 22, 36],
  NC: [],
  KT: [],
  롯데: [10, 11],
  KIA: [7, 18],
  두산: [21, 54],
  키움: [],
  신생: [],
};

/**
 * 2026 KBO 공식 등록 선수 기준 10개 구단 실존 선수 등번호 매핑 (koreabaseball.com 전수 검증)
 */
export const REAL_KBO_UNIFORM_NUMBERS: Record<TeamId, Record<string, number>> = {
  LG: {
    정영율: 0,
    김현재: 1,
    이은혁: 2,
    이도근: 3,
    손호철: 4,
    허도교: 5,
    고형석: 6,
    송강훈: 7,
    이동기: 8,
    황효현: 10,
    조수범: 11,
    김인우: 12,
    민찬기: 13,
    박다락: 14,
    황강후: 15,
    김민오: 16,
    백예섭: 17,
    배호혁: 18,
    이유서: 19,
    김도락: 20,
    이형현: 21,
    덴데나스: 23,
    최유식: 24,
    신범호: 25,
    노규율: 26,
    서현찬: 27,
    백경원: 28,
    송나혁: 29,
    에스칼턴: 30,
    남태완: 31,
    김범겸: 32,
    노범석: 34,
    김원근: 35,
    이인오: 36,
    김한건: 37,
    김정오: 38,
    안겸형: 42,
    오도우: 43,
    민혁락: 44,
    박현성: 45,
    말로켈: 46,
    김진근: 48,
    김원재: 49,
    고유현: 50,
    박하엽: 51,
    곽태윤: 52,
    진종엽: 53,
    지효운: 54,
    김훈율: 55,
    김찬현: 56,
    황혁한: 57,
    윤재형: 58,
    전경근: 60,
    최대현: 61,
    서영철: 62,
    도은근: 63,
    문철서: 65,
    최결열: 66,
    이종열: 67,
    이바라: 68,
    노찬민: 69,
    윤훈호: 87,
  },
  한화: {
    이준운: 1,
    박태식: 2,
    이휘진: 3,
    김원석: 5,
    안민태: 7,
    조유민: 8,
    정윤호: 9,
    이호규: 10,
    정범수: 11,
    위트레알: 12,
    주호근: 13,
    박동겸: 16,
    정로한: 17,
    이우형: 18,
    랴오쯔양: 19,
    곽태윤: 20,
    차시한: 22,
    세풀번: 24,
    배동범: 25,
    안호환: 27,
    장휘서: 29,
    캐스란테: 30,
    천규현: 31,
    신호규: 32,
    이나엽: 33,
    김상환: 34,
    한규종: 36,
    김기후: 37,
    임시준: 38,
    남로종: 39,
    한재철: 40,
    박시식: 41,
    한승민: 42,
    방윤환: 43,
    김태하: 44,
    하기성: 45,
    조범빈: 46,
    백시형: 47,
    이현재: 48,
    서은건: 49,
    남정민: 50,
    양겸종: 51,
    백다운: 53,
    백나건: 54,
    김승윤: 55,
    서석식: 57,
    김상빈: 58,
    안상수: 59,
    이은서: 61,
    손석완: 63,
    황범기: 64,
    이다: 65,
    최나빈: 66,
    이재수: 67,
    강동결: 69,
    김훈후: 93,
    양겸운: 94,
    김로완: 95,
    '서예찬(2003)': 96,
    서예찬: 96,
    김지성: 97,
    윤솔철: 98,
    이효엽: 99,
  },
  SSG: {
    최한: 1,
    이나빈: 2,
    김윤규: 3,
    김혁완: 4,
    성태훈: 5,
    최경찬: 7,
    장윤혁: 8,
    김주한: 9,
    최진성: 10,
    박승운: 12,
    이율: 14,
    이다락: 15,
    김효근: 16,
    한준식: 18,
    이휘현: 19,
    최동오: 20,
    손효찬: 21,
    윤원규: 22,
    하야쿠라: 23,
    김정범: 24,
    이세영: 25,
    카르로브: 27,
    홍휘완: 28,
    김호빈: 29,
    윤담영: 30,
    안철성: 31,
    정인규: 32,
    김주윤: 34,
    이서기: 35,
    임건기: 36,
    김수현: 37,
    정율태: 38,
    이훈성: 39,
    웰포: 41,
    이도성: 42,
    정민빈: 43,
    정담식: 45,
    최철오: 46,
    김철준: 47,
    서철완: 49,
    박승혁: 51,
    최선한: 53,
    이도엽: 54,
    세풀번: 55,
    이훈운: 56,
    강인건: 57,
    백결훈: 59,
    송영열: 60,
    이형율: 63,
    구승종: 64,
    전진교: 65,
    강시오: 92,
    차대건: 97,
    한진규: 98,
  },
  삼성: {
    캐스턴: 0,
    이한찬: 1,
    이경섭: 2,
    정태한: 3,
    김나수: 4,
    성태훈: 5,
    김원진: 6,
    조겸교: 7,
    주세섭: 8,
    황유서: 9,
    권예완: 11,
    김종진: 12,
    박용윤: 13,
    최주종: 14,
    사쿠노스케: 15,
    양승건: 16,
    전기범: 17,
    김훈찬: 18,
    방현: 19,
    김규원: 20,
    김상결: 23,
    엄준하: 24,
    '김정훈(타)': 25,
    '김호규(우)': 26,
    '김정훈(투)': 27,
    김주한: 28,
    김정영: 29,
    김서호: 30,
    김유겸: 31,
    이건우: 32,
    김현환: 34,
    이형하: 35,
    이성재: 37,
    안강민: 38,
    정태윤: 39,
    민율석: 40,
    유솔건: 41,
    오상민: 42,
    이대준: 44,
    박석빈: 45,
    강진식: 46,
    김호혁: 47,
    이동호: 48,
    배강규: 50,
    박성형: 51,
    김은오: 52,
    이진식: 53,
    김윤영: 55,
    '김호규(좌)': 57,
    박성석: 58,
    윤찬빈: 60,
    홍강엽: 61,
    박강엽: 62,
    박석식: 65,
    강솔수: 66,
    황규철: 67,
    최태엽: 68,
    임진종: 69,
    로스로우: 75,
  },
  NC: {
    고성하: 1,
    민범영: 2,
    그레이베다: 3,
    김하: 4,
    정효태: 5,
    최경준: 6,
    박진서: 7,
    이선건: 9,
    김다현: 10,
    아오미야: 11,
    전기철: 13,
    이재근: 14,
    이석건: 16,
    이담후: 17,
    김시석: 18,
    이시오: 19,
    임철원: 21,
    정형환: 22,
    한영윤: 23,
    김승겸: 25,
    김지교: 26,
    고상겸: 29,
    남선오: 30,
    정지열: 31,
    이용엽: 32,
    박예하: 33,
    임결현: 34,
    정승훈: 35,
    권수오: 36,
    심규완: 37,
    전유호: 40,
    엄재후: 41,
    엄유영: 42,
    이나율: 43,
    윤진혁: 44,
    김도식: 46,
    한선혁: 47,
    이유결: 49,
    심훈찬: 51,
    김겸: 52,
    윤재형: 53,
    최건후: 54,
    최겸윤: 55,
    김철호: 56,
    홍민후: 57,
    신율석: 59,
    김재기: 60,
    양건교: 61,
    원석기: 62,
    고강성: 63,
    김나섭: 64,
    진우현: 65,
    엘리웨이: 66,
    박원완: 67,
    김정훈: 69,
  },
  KT: {
    변우교: 0,
    김재엽: 1,
    신결원: 2,
    이휘진: 3,
    이은엽: 4,
    김인완: 5,
    안지결: 6,
    이세환: 7,
    송우종: 8,
    김태근: 9,
    김유석: 10,
    하야하라: 11,
    이현원: 12,
    서지하: 13,
    이태후: 14,
    한승율: 15,
    박원환: 16,
    송은혁: 17,
    김다결: 18,
    김수민: 19,
    조경섭: 21,
    정선하: 22,
    박강완: 23,
    이준빈: 24,
    서영철: 26,
    성호오: 27,
    이다철: 29,
    최솔태: 30,
    하트웰: 32,
    이은진: 33,
    오캄이크: 34,
    전영환: 35,
    던라일: 36,
    최종겸: 37,
    김유: 38,
    오도우: 40,
    이우훈: 41,
    이영열: 42,
    김태열: 44,
    이시혁: 45,
    권결오: 47,
    김정완: 50,
    이용영: 51,
    김범태: 52,
    신기수: 53,
    하겸식: 54,
    문효수: 55,
    배호석: 56,
    정예현: 60,
    도나민: 61,
    유태재: 63,
    표승담: 64,
    곽태윤: 65,
    이훈윤: 66,
    최상영: 67,
    양겸준: 68,
    김예율: 97,
  },
  롯데: {
    권인범: 0,
    김다서: 1,
    장강열: 2,
    정시성: 3,
    김성형: 5,
    이선범: 6,
    박종빈: 7,
    이하범: 8,
    노호환: 12,
    김태우: 13,
    이기빈: 15,
    김결후: 16,
    허하윤: 17,
    김범열: 19,
    이겸영: 21,
    김세환: 22,
    에스칼이크: 23,
    이세환: 24,
    김효환: 25,
    김승락: 26,
    장동결: 27,
    이재겸: 28,
    덴웨이: 29,
    유시락: 30,
    위트모어: 31,
    손도환: 32,
    정시영: 33,
    강성겸: 34,
    전휘열: 35,
    엄다태: 36,
    황나기: 37,
    김휘태: 38,
    차호엽: 40,
    김훈범: 41,
    김주철: 42,
    박세교: 43,
    염도빈: 44,
    김상후: 45,
    츠키미야: 48,
    박세락: 49,
    양서율: 50,
    전경엽: 51,
    서훈율: 52,
    홍형근: 53,
    이대열: 54,
    방용근: 55,
    윤준철: 56,
    윤민철: 57,
    이용혁: 58,
    이나철: 59,
    김준혁: 60,
    안영엽: 63,
    오도우: 64,
    김인오: 67,
    최하찬: 91,
    정주재: 95,
  },
  KIA: {
    박종웅: 0,
    김준윤: 1,
    박태: 2,
    문영규: 4,
    김결빈: 5,
    이겸식: 8,
    윤수서: 9,
    정강규: 10,
    이원하: 11,
    김종서: 12,
    손현오: 13,
    황예운: 14,
    조훈수: 15,
    강인현: 16,
    박시환: 19,
    배세락: 20,
    정우현: 21,
    정은락: 22,
    한도우: 23,
    이수후: 25,
    오캄리: 26,
    조담기: 27,
    이태훈: 29,
    강종교: 30,
    전휘민: 31,
    펜윅: 32,
    손다로브: 33,
    김한서: 34,
    장기한: 35,
    김수기: 36,
    김결근: 37,
    최원윤: 38,
    손은운: 39,
    홀리: 40,
    박상석: 41,
    유서건: 42,
    강철식: 43,
    구태락: 44,
    윤현우: 45,
    전경겸: 46,
    우영엽: 47,
    박은하: 48,
    김겸엽: 49,
    이강형: 50,
    박경교: 51,
    배다석: 52,
    노은민: 53,
    노현웅: 54,
    최준락: 55,
    전휘결: 56,
    이나운: 57,
    허석호: 58,
    홍하열: 60,
    백윤규: 61,
    최유기: 62,
    황휘웅: 65,
    김동기: 66,
    고로후: 67,
    강현준: 69,
  },
  두산: {
    이영서: 1,
    김태열: 2,
    고훈서: 3,
    허세근: 6,
    김진규: 7,
    황강운: 9,
    신기수: 10,
    전강훈: 11,
    임영종: 13,
    김율재: 14,
    진유서: 15,
    이석하: 16,
    석대범: 17,
    키리하라: 18,
    김결근: 19,
    이윤후: 22,
    배유종: 23,
    카르필드: 24,
    박찬윤: 25,
    유용완: 26,
    김동성: 27,
    성경종: 28,
    김상결: 29,
    정훈식: 31,
    성인겸: 32,
    이규기: 33,
    김솔열: 34,
    이훈윤: 37,
    몬타로사: 39,
    차한현: 40,
    정훈완: 41,
    김윤환: 42,
    윤서하: 43,
    장나엽: 45,
    조솔민: 46,
    최솔: 47,
    전겸진: 49,
    구예오: 50,
    정지현: 51,
    장상석: 52,
    한재결: 53,
    이규재: 56,
    하도겸: 59,
    이휘진: 61,
    김혁수: 62,
    문범건: 63,
    김훈식: 65,
    김율근: 66,
    추하완: 67,
    박시교: 68,
    리드버그: 77,
    이형한: 95,
  },
  키움: {
    한승교: 1,
    김진엽: 2,
    김윤범: 4,
    홍호엽: 8,
    김인서: 9,
    김석겸: 10,
    조도교: 12,
    정용민: 13,
    서용규: 14,
    오하열: 15,
    박율철: 17,
    조유섭: 18,
    유범웅: 19,
    정로재: 20,
    이인오: 21,
    말로웨더: 22,
    윤찬호: 25,
    민효훈: 26,
    이로윤: 27,
    최결윤: 28,
    박철완: 31,
    이준윤: 32,
    펜로우: 34,
    박동교: 36,
    이주태: 37,
    현윤규: 38,
    권현형: 39,
    김태영: 40,
    김결재: 41,
    최동웅: 42,
    김결운: 43,
    이원빈: 44,
    허시민: 45,
    김재후: 46,
    히이조노: 48,
    최도호: 49,
    서은혁: 50,
    박우완: 53,
    노스라일: 54,
    윤범식: 56,
    오로윤: 57,
    노현웅: 60,
    최종영: 61,
    정석한: 62,
    오현원: 64,
    구태락: 66,
    이석호: 69,
    석인엽: 86,
    정하섭: 87,
    허지범: 92,
    김결철: 93,
    김서영: 94,
    신효락: 95,
  },
  신생: {},
};

/**
 * KBO 공식 선수 ID(kboOfficialId) 기반 2026 실존 등번호 매핑 (동명이인 정확 구분용)
 */
export const REAL_KBO_UNIFORM_NUMBERS_BY_KBO_ID: Record<string, { teamId: TeamId; number: number }> = {
  '50007': { teamId: 'SSG', number: 53 },
  '50030': { teamId: 'KT', number: 30 },
  '50036': { teamId: '키움', number: 11 },
  '50054': { teamId: 'LG', number: 53 },
  '50066': { teamId: 'KT', number: 55 },
  '50092': { teamId: 'NC', number: 31 },
  '50106': { teamId: 'LG', number: 54 },
  '50108': { teamId: 'LG', number: 24 },
  '50126': { teamId: 'LG', number: 26 },
  '50150': { teamId: '롯데', number: 33 },
  '50157': { teamId: 'LG', number: 47 },
  '50167': { teamId: '키움', number: 2 },
  '50204': { teamId: '두산', number: 37 },
  '50205': { teamId: '두산', number: 57 },
  '50206': { teamId: '두산', number: 40 },
  '50208': { teamId: '두산', number: 6 },
  '50211': { teamId: '두산', number: 93 },
  '50234': { teamId: '두산', number: 77 },
  '50244': { teamId: '두산', number: 44 },
  '50262': { teamId: '두산', number: 43 },
  '50357': { teamId: '키움', number: 57 },
  '50393': { teamId: '키움', number: 65 },
  '50430': { teamId: '삼성', number: 65 },
  '50458': { teamId: '삼성', number: 58 },
  '50464': { teamId: '삼성', number: 28 },
  '50500': { teamId: '롯데', number: 0 },
  '50556': { teamId: '롯데', number: 56 },
  '50592': { teamId: 'SSG', number: 7 },
  '50596': { teamId: '롯데', number: 38 },
  '50600': { teamId: 'NC', number: 10 },
  '50604': { teamId: 'KIA', number: 4 },
  '50641': { teamId: 'KIA', number: 38 },
  '50650': { teamId: 'SSG', number: 67 },
  '50657': { teamId: 'KIA', number: 2 },
  '50662': { teamId: 'KIA', number: 62 },
  '50704': { teamId: '한화', number: 9 },
  '50705': { teamId: '한화', number: 55 },
  '50707': { teamId: '한화', number: 41 },
  '50709': { teamId: '한화', number: 63 },
  '50710': { teamId: '한화', number: 40 },
  '50726': { teamId: 'KT', number: 59 },
  '50812': { teamId: 'SSG', number: 57 },
  '50820': { teamId: 'SSG', number: 47 },
  '50840': { teamId: 'SSG', number: 8 },
  '50854': { teamId: 'SSG', number: 54 },
  '50859': { teamId: 'KT', number: 47 },
  '50868': { teamId: 'SSG', number: 45 },
  '50901': { teamId: 'KT', number: 50 },
  '50902': { teamId: 'NC', number: 13 },
  '50903': { teamId: 'NC', number: 35 },
  '50904': { teamId: 'LG', number: 40 },
  '50992': { teamId: 'NC', number: 60 },
  '50996': { teamId: 'NC', number: 53 },
  '51003': { teamId: 'KT', number: 52 },
  '51013': { teamId: 'KT', number: 67 },
  '51057': { teamId: 'KT', number: 62 },
  '51058': { teamId: 'KT', number: 2 },
  '51060': { teamId: 'KT', number: 39 },
  '51097': { teamId: '두산', number: 20 },
  '51100': { teamId: 'LG', number: 7 },
  '51111': { teamId: 'LG', number: 13 },
  '51143': { teamId: 'KIA', number: 59 },
  '51154': { teamId: 'LG', number: 45 },
  '51163': { teamId: 'LG', number: 48 },
  '51203': { teamId: '두산', number: 62 },
  '51230': { teamId: '두산', number: 4 },
  '51264': { teamId: '두산', number: 28 },
  '51298': { teamId: '두산', number: 5 },
  '51301': { teamId: '키움', number: 21 },
  '51303': { teamId: '키움', number: 35 },
  '51344': { teamId: 'NC', number: 44 },
  '51407': { teamId: '삼성', number: 50 },
  '51417': { teamId: '삼성', number: 44 },
  '51454': { teamId: '삼성', number: 57 },
  '51460': { teamId: '삼성', number: 17 },
  '51516': { teamId: '롯데', number: 15 },
  '51526': { teamId: 'LG', number: 20 },
  '51528': { teamId: '롯데', number: 28 },
  '51551': { teamId: '롯데', number: 51 },
  '51586': { teamId: '롯데', number: 66 },
  '51594': { teamId: '롯데', number: 59 },
  '51640': { teamId: 'KIA', number: 24 },
  '51648': { teamId: 'KIA', number: 48 },
  '51702': { teamId: 'SSG', number: 90 },
  '51761': { teamId: '키움', number: 61 },
  '51762': { teamId: '한화', number: 32 },
  '51764': { teamId: '한화', number: 2 },
  '51809': { teamId: 'SSG', number: 98 },
  '51865': { teamId: 'SSG', number: 20 },
  '51867': { teamId: 'SSG', number: 39 },
  '51868': { teamId: 'SSG', number: 18 },
  '51895': { teamId: 'SSG', number: 21 },
  '51897': { teamId: 'SSG', number: 19 },
  '51903': { teamId: 'NC', number: 42 },
  '51907': { teamId: 'NC', number: 7 },
  '51948': { teamId: 'NC', number: 48 },
  '51991': { teamId: 'NC', number: 65 },
  '51994': { teamId: 'KIA', number: 55 },
  '51996': { teamId: 'NC', number: 6 },
  '52001': { teamId: 'KT', number: 23 },
  '52003': { teamId: 'KT', number: 15 },
  '52007': { teamId: 'KT', number: 92 },
  '52008': { teamId: 'KT', number: 69 },
  '52043': { teamId: '두산', number: 48 },
  '52060': { teamId: 'KT', number: 60 },
  '52063': { teamId: 'KT', number: 48 },
  '52065': { teamId: 'KT', number: 93 },
  '52103': { teamId: 'LG', number: 3 },
  '52121': { teamId: 'LG', number: 56 },
  '52149': { teamId: 'LG', number: 38 },
  '52154': { teamId: 'LG', number: 63 },
  '52202': { teamId: '두산', number: 65 },
  '52204': { teamId: '두산', number: 29 },
  '52206': { teamId: '두산', number: 42 },
  '52208': { teamId: '두산', number: 58 },
  '52267': { teamId: '두산', number: 11 },
  '52295': { teamId: 'KT', number: 64 },
  '52305': { teamId: '키움', number: 87 },
  '52348': { teamId: '키움', number: 43 },
  '52392': { teamId: '키움', number: 91 },
  '52395': { teamId: '키움', number: 95 },
  '52397': { teamId: '키움', number: 85 },
  '52415': { teamId: '삼성', number: 7 },
  '52424': { teamId: '삼성', number: 8 },
  '52430': { teamId: '삼성', number: 30 },
  '52504': { teamId: '롯데', number: 50 },
  '52514': { teamId: '롯데', number: 5 },
  '52516': { teamId: '롯데', number: 12 },
  '52530': { teamId: '롯데', number: 37 },
  '52568': { teamId: '롯데', number: 6 },
  '52591': { teamId: '롯데', number: 91 },
  '52605': { teamId: 'KIA', number: 5 },
  '52628': { teamId: 'KIA', number: 31 },
  '52634': { teamId: 'KIA', number: 50 },
  '52639': { teamId: 'KIA', number: 39 },
  '52641': { teamId: 'KIA', number: 41 },
  '52667': { teamId: 'KIA', number: 16 },
  '52701': { teamId: '한화', number: 1 },
  '52710': { teamId: '한화', number: 6 },
  '52731': { teamId: '한화', number: 96 },
  '52764': { teamId: '한화', number: 59 },
  '52765': { teamId: '한화', number: 65 },
  '52769': { teamId: '한화', number: 17 },
  '52803': { teamId: 'SSG', number: 36 },
  '52807': { teamId: 'SSG', number: 63 },
  '52809': { teamId: 'SSG', number: 28 },
  '52844': { teamId: 'SSG', number: 61 },
  '52867': { teamId: 'SSG', number: 12 },
  '52868': { teamId: 'SSG', number: 4 },
  '52902': { teamId: 'NC', number: 19 },
  '52903': { teamId: 'NC', number: 47 },
  '52992': { teamId: 'NC', number: 40 },
  '52995': { teamId: 'NC', number: 1 },
  '53005': { teamId: 'KT', number: 95 },
  '53029': { teamId: 'KT', number: 61 },
  '53036': { teamId: 'KT', number: 9 },
  '53049': { teamId: 'KT', number: 98 },
  '53057': { teamId: 'KT', number: 57 },
  '53058': { teamId: 'KT', number: 58 },
  '53103': { teamId: 'LG', number: 0 },
  '53123': { teamId: 'LG', number: 23 },
  '53204': { teamId: '두산', number: 26 },
  '53259': { teamId: '두산', number: 59 },
  '53296': { teamId: '두산', number: 27 },
  '53305': { teamId: '키움', number: 56 },
  '53312': { teamId: '키움', number: 12 },
  '53344': { teamId: '키움', number: 44 },
  '53375': { teamId: '삼성', number: 75 },
  '53400': { teamId: '삼성', number: 14 },
  '53404': { teamId: '두산', number: 14 },
  '53411': { teamId: '삼성', number: 12 },
  '53428': { teamId: '삼성', number: 54 },
  '53455': { teamId: '삼성', number: 1 },
  '53540': { teamId: '롯데', number: 47 },
  '53554': { teamId: '두산', number: 2 },
  '53562': { teamId: '롯데', number: 45 },
  '53568': { teamId: '롯데', number: 4 },
  '53609': { teamId: 'KIA', number: 0 },
  '53613': { teamId: 'KIA', number: 13 },
  '53615': { teamId: 'KIA', number: 66 },
  '53659': { teamId: 'KIA', number: 9 },
  '53703': { teamId: '한화', number: 67 },
  '53705': { teamId: '한화', number: 3 },
  '53706': { teamId: '한화', number: 39 },
  '53754': { teamId: '한화', number: 44 },
  '53764': { teamId: '한화', number: 51 },
  '53827': { teamId: 'SSG', number: 27 },
  '53865': { teamId: 'SSG', number: 48 },
  '53892': { teamId: 'SSG', number: 92 },
  '53893': { teamId: 'SSG', number: 5 },
  '53919': { teamId: 'NC', number: 43 },
  '53989': { teamId: 'NC', number: 12 },
  '53996': { teamId: 'NC', number: 28 },
  '54010': { teamId: 'KT', number: 96 },
  '54014': { teamId: 'KT', number: 49 },
  '54063': { teamId: 'KT', number: 63 },
  '54097': { teamId: 'KT', number: 44 },
  '54156': { teamId: 'LG', number: 15 },
  '54164': { teamId: 'LG', number: 64 },
  '54166': { teamId: 'LG', number: 66 },
  '54214': { teamId: '두산', number: 9 },
  '54219': { teamId: '두산', number: 67 },
  '54236': { teamId: '두산', number: 3 },
  '54263': { teamId: '두산', number: 63 },
  '54303': { teamId: '키움', number: 72 },
  '54307': { teamId: '키움', number: 33 },
  '54319': { teamId: '키움', number: 19 },
  '54362': { teamId: '키움', number: 62 },
  '54394': { teamId: '키움', number: 86 },
  '54400': { teamId: '삼성', number: 0 },
  '54404': { teamId: '삼성', number: 4 },
  '54503': { teamId: '롯데', number: 58 },
  '54529': { teamId: '롯데', number: 29 },
  '54537': { teamId: '롯데', number: 57 },
  '54598': { teamId: '롯데', number: 30 },
  '54610': { teamId: 'KIA', number: 65 },
  '54640': { teamId: 'KIA', number: 40 },
  '54702': { teamId: '한화', number: 48 },
  '54705': { teamId: '한화', number: 46 },
  '54729': { teamId: '한화', number: 29 },
  '54730': { teamId: '한화', number: 30 },
  '54768': { teamId: '한화', number: 57 },
  '54795': { teamId: '한화', number: 95 },
  '54806': { teamId: 'SSG', number: 9 },
  '54808': { teamId: 'SSG', number: 68 },
  '54812': { teamId: 'SSG', number: 3 },
  '54843': { teamId: 'KIA', number: 63 },
  '54903': { teamId: 'NC', number: 64 },
  '54904': { teamId: 'NC', number: 46 },
  '54906': { teamId: 'NC', number: 63 },
  '54910': { teamId: 'NC', number: 15 },
  '54944': { teamId: '키움', number: 34 },
  '55010': { teamId: 'KT', number: 99 },
  '55040': { teamId: 'KT', number: 40 },
  '55121': { teamId: 'LG', number: 58 },
  '55130': { teamId: 'LG', number: 30 },
  '55146': { teamId: 'LG', number: 46 },
  '55160': { teamId: 'LG', number: 87 },
  '55163': { teamId: 'LG', number: 35 },
  '55167': { teamId: 'LG', number: 67 },
  '55221': { teamId: '두산', number: 95 },
  '55239': { teamId: '두산', number: 39 },
  '55252': { teamId: '두산', number: 52 },
  '55267': { teamId: 'KIA', number: 67 },
  '55268': { teamId: '두산', number: 68 },
  '55301': { teamId: '키움', number: 42 },
  '55313': { teamId: '키움', number: 13 },
  '55339': { teamId: '키움', number: 39 },
  '55348': { teamId: 'LG', number: 68 },
  '55359': { teamId: '키움', number: 59 },
  '55370': { teamId: '키움', number: 60 },
  '55371': { teamId: '키움', number: 0 },
  '55377': { teamId: '키움', number: 64 },
  '55382': { teamId: '키움', number: 69 },
  '55392': { teamId: '키움', number: 92 },
  '55393': { teamId: '키움', number: 93 },
  '55394': { teamId: '키움', number: 94 },
  '55396': { teamId: '키움', number: 96 },
  '55397': { teamId: '키움', number: 97 },
  '55417': { teamId: '삼성', number: 64 },
  '55420': { teamId: '삼성', number: 63 },
  '55425': { teamId: '삼성', number: 56 },
  '55435': { teamId: '삼성', number: 35 },
  '55438': { teamId: '삼성', number: 6 },
  '55440': { teamId: '삼성', number: 40 },
  '55455': { teamId: '삼성', number: 55 },
  '55502': { teamId: '롯데', number: 64 },
  '55503': { teamId: '롯데', number: 40 },
  '55507': { teamId: '롯데', number: 14 },
  '55509': { teamId: '롯데', number: 69 },
  '55530': { teamId: '롯데', number: 60 },
  '55534': { teamId: '롯데', number: 68 },
  '55563': { teamId: '롯데', number: 26 },
  '55610': { teamId: 'KIA', number: 10 },
  '55631': { teamId: 'KIA', number: 6 },
  '55632': { teamId: 'KIA', number: 58 },
  '55633': { teamId: 'KIA', number: 33 },
  '55636': { teamId: 'KIA', number: 15 },
  '55646': { teamId: 'KIA', number: 46 },
  '55659': { teamId: '한화', number: 47 },
  '55706': { teamId: '한화', number: 4 },
  '55743': { teamId: '한화', number: 61 },
  '55764': { teamId: '한화', number: 64 },
  '55767': { teamId: '한화', number: 36 },
  '55798': { teamId: '한화', number: 98 },
  '55855': { teamId: 'SSG', number: 55 },
  '55860': { teamId: 'SSG', number: 60 },
  '55894': { teamId: 'SSG', number: 65 },
  '55895': { teamId: 'SSG', number: 9 },
  '55896': { teamId: 'SSG', number: 2 },
  '55897': { teamId: 'SSG', number: 97 },
  '55903': { teamId: 'NC', number: 3 },
  '55912': { teamId: 'KT', number: 43 },
  '55917': { teamId: 'NC', number: 62 },
  '55926': { teamId: 'KIA', number: 12 },
  '55995': { teamId: 'NC', number: 69 },
  '56002': { teamId: 'KT', number: 36 },
  '56005': { teamId: 'KT', number: 65 },
  '56006': { teamId: 'KT', number: 6 },
  '56011': { teamId: 'KT', number: 11 },
  '56032': { teamId: 'KT', number: 32 },
  '56034': { teamId: 'KT', number: 34 },
  '56036': { teamId: 'KT', number: 36 },
  '56066': { teamId: 'KT', number: 66 },
  '56068': { teamId: 'KT', number: 68 },
  '56097': { teamId: 'KT', number: 97 },
  '56103': { teamId: 'LG', number: 59 },
  '56143': { teamId: 'LG', number: 43 },
  '56149': { teamId: 'LG', number: 49 },
  '56159': { teamId: 'LG', number: 60 },
  '56165': { teamId: 'LG', number: 65 },
  '56168': { teamId: 'LG', number: 68 },
  '56169': { teamId: 'LG', number: 69 },
  '56212': { teamId: '두산', number: 12 },
  '56215': { teamId: '두산', number: 15 },
  '56218': { teamId: '두산', number: 18 },
  '56236': { teamId: '두산', number: 36 },
  '56241': { teamId: '두산', number: 41 },
  '56251': { teamId: '두산', number: 24 },
  '56266': { teamId: '두산', number: 66 },
  '56304': { teamId: '키움', number: 4 },
  '56305': { teamId: '키움', number: 22 },
  '56312': { teamId: '키움', number: 30 },
  '56318': { teamId: '키움', number: 18 },
  '56322': { teamId: '키움', number: 22 },
  '56326': { teamId: '키움', number: 26 },
  '56337': { teamId: '키움', number: 37 },
  '56338': { teamId: '키움', number: 38 },
  '56345': { teamId: '키움', number: 45 },
  '56348': { teamId: '키움', number: 48 },
  '56366': { teamId: '키움', number: 66 },
  '56415': { teamId: '삼성', number: 15 },
  '56441': { teamId: '삼성', number: 41 },
  '56459': { teamId: '삼성', number: 59 },
  '56460': { teamId: '삼성', number: 60 },
  '56467': { teamId: '삼성', number: 67 },
  '56468': { teamId: '삼성', number: 68 },
  '56469': { teamId: '삼성', number: 69 },
  '56474': { teamId: '삼성', number: 74 },
  '56503': { teamId: '롯데', number: 39 },
  '56523': { teamId: '롯데', number: 23 },
  '56531': { teamId: '롯데', number: 31 },
  '56536': { teamId: '롯데', number: 36 },
  '56540': { teamId: '롯데', number: 62 },
  '56543': { teamId: '롯데', number: 32 },
  '56548': { teamId: '롯데', number: 48 },
  '56554': { teamId: '롯데', number: 54 },
  '56563': { teamId: '롯데', number: 63 },
  '56567': { teamId: '롯데', number: 67 },
  '56595': { teamId: '롯데', number: 95 },
  '56626': { teamId: 'KIA', number: 26 },
  '56632': { teamId: 'KIA', number: 32 },
  '56633': { teamId: 'KIA', number: 32 },
  '56634': { teamId: 'KIA', number: 28 },
  '56637': { teamId: 'KIA', number: 37 },
  '56645': { teamId: 'KIA', number: 45 },
  '56664': { teamId: 'KIA', number: 64 },
  '56703': { teamId: '한화', number: 3 },
  '56704': { teamId: '한화', number: 4 },
  '56705': { teamId: '한화', number: 5 },
  '56706': { teamId: '한화', number: 6 },
  '56707': { teamId: '한화', number: 7 },
  '56708': { teamId: '한화', number: 60 },
  '56709': { teamId: '한화', number: 68 },
  '56712': { teamId: '한화', number: 12 },
  '56719': { teamId: '한화', number: 19 },
  '56724': { teamId: '한화', number: 24 },
  '56754': { teamId: '한화', number: 54 },
  '56769': { teamId: '한화', number: 69 },
  '56793': { teamId: '한화', number: 93 },
  '56794': { teamId: '한화', number: 94 },
  '56797': { teamId: '한화', number: 97 },
  '56799': { teamId: '한화', number: 12 },
  '56801': { teamId: 'SSG', number: 33 },
  '56807': { teamId: 'SSG', number: 66 },
  '56808': { teamId: 'SSG', number: 0 },
  '56811': { teamId: 'SSG', number: 62 },
  '56823': { teamId: 'SSG', number: 23 },
  '56840': { teamId: 'SSG', number: 40 },
  '56841': { teamId: 'SSG', number: 41 },
  '56846': { teamId: 'SSG', number: 46 },
  '56849': { teamId: 'SSG', number: 49 },
  '56855': { teamId: 'SSG', number: 55 },
  '56904': { teamId: 'NC', number: 4 },
  '56909': { teamId: 'NC', number: 9 },
  '56911': { teamId: 'NC', number: 11 },
  '56932': { teamId: 'NC', number: 32 },
  '56949': { teamId: 'NC', number: 49 },
  '56950': { teamId: 'NC', number: 50 },
  '56952': { teamId: 'NC', number: 52 },
  '56966': { teamId: 'NC', number: 66 },
  '56967': { teamId: 'NC', number: 67 },
  '59906': { teamId: '롯데', number: 30 },
  '59915': { teamId: '롯데', number: 2 },
  '60146': { teamId: '삼성', number: 26 },
  '60263': { teamId: 'NC', number: 51 },
  '60337': { teamId: 'KIA', number: 69 },
  '60558': { teamId: 'SSG', number: 37 },
  '60768': { teamId: 'KIA', number: 44 },
  '61101': { teamId: 'LG', number: 1 },
  '61102': { teamId: '롯데', number: 27 },
  '61145': { teamId: 'LG', number: 21 },
  '61268': { teamId: '삼성', number: 19 },
  '61353': { teamId: 'KIA', number: 57 },
  '61404': { teamId: '삼성', number: 32 },
  '61643': { teamId: 'KIA', number: 52 },
  '61666': { teamId: 'KT', number: 35 },
  '61895': { teamId: 'SSG', number: 22 },
  '62234': { teamId: '삼성', number: 16 },
  '62244': { teamId: '삼성', number: 52 },
  '62332': { teamId: '키움', number: 32 },
  '62360': { teamId: '삼성', number: 27 },
  '62363': { teamId: '롯데', number: 1 },
  '62404': { teamId: '삼성', number: 5 },
  '62415': { teamId: 'LG', number: 17 },
  '62528': { teamId: '롯데', number: 34 },
  '62558': { teamId: 'LG', number: 44 },
  '62700': { teamId: 'KIA', number: 30 },
  '62754': { teamId: '삼성', number: 38 },
  '62802': { teamId: '롯데', number: 53 },
  '62864': { teamId: 'SSG', number: 24 },
  '62869': { teamId: 'SSG', number: 42 },
  '62895': { teamId: 'SSG', number: 35 },
  '62907': { teamId: 'NC', number: 2 },
  '62931': { teamId: '롯데', number: 52 },
  '62934': { teamId: 'SSG', number: 31 },
  '62947': { teamId: 'KIA', number: 47 },
  '62951': { teamId: '한화', number: 16 },
  '63123': { teamId: '두산', number: 23 },
  '63145': { teamId: 'LG', number: 25 },
  '63202': { teamId: '삼성', number: 46 },
  '63248': { teamId: 'LG', number: 11 },
  '63257': { teamId: '두산', number: 33 },
  '63260': { teamId: 'NC', number: 55 },
  '63342': { teamId: 'KIA', number: 11 },
  '63492': { teamId: '삼성', number: 45 },
  '63512': { teamId: '키움', number: 40 },
  '63543': { teamId: '롯데', number: 22 },
  '63722': { teamId: 'KT', number: 45 },
  '63765': { teamId: '한화', number: 38 },
  '63894': { teamId: 'KIA', number: 21 },
  '63950': { teamId: 'LG', number: 50 },
  '63959': { teamId: 'NC', number: 30 },
  '63963': { teamId: 'NC', number: 36 },
  '64001': { teamId: 'KT', number: 1 },
  '64004': { teamId: 'KT', number: 53 },
  '64006': { teamId: '한화', number: 7 },
  '64007': { teamId: 'KT', number: 24 },
  '64021': { teamId: '롯데', number: 21 },
  '64022': { teamId: 'NC', number: 22 },
  '64101': { teamId: 'NC', number: 33 },
  '64115': { teamId: 'KT', number: 56 },
  '64153': { teamId: '두산', number: 53 },
  '64166': { teamId: 'KT', number: 27 },
  '64340': { teamId: '키움', number: 29 },
  '64346': { teamId: '키움', number: 17 },
  '64350': { teamId: '키움', number: 50 },
  '64468': { teamId: '삼성', number: 9 },
  '64504': { teamId: 'KT', number: 4 },
  '64560': { teamId: 'KIA', number: 8 },
  '64580': { teamId: 'NC', number: 21 },
  '64596': { teamId: 'LG', number: 0 },
  '64646': { teamId: '두산', number: 7 },
  '64768': { teamId: 'KT', number: 54 },
  '64793': { teamId: 'LG', number: 62 },
  '64861': { teamId: 'SSG', number: 16 },
  '64984': { teamId: '키움', number: 1 },
  '64995': { teamId: 'NC', number: 61 },
  '65040': { teamId: '삼성', number: 25 },
  '65048': { teamId: 'KT', number: 26 },
  '65056': { teamId: '한화', number: 11 },
  '65060': { teamId: 'KT', number: 38 },
  '65062': { teamId: '삼성', number: 62 },
  '65109': { teamId: 'LG', number: 61 },
  '65117': { teamId: '한화', number: 18 },
  '65132': { teamId: '삼성', number: 2 },
  '65207': { teamId: 'LG', number: 4 },
  '65269': { teamId: '두산', number: 10 },
  '65320': { teamId: '삼성', number: 20 },
  '65343': { teamId: 'SSG', number: 43 },
  '65411': { teamId: 'LG', number: 57 },
  '65464': { teamId: 'KIA', number: 23 },
  '65516': { teamId: 'KT', number: 19 },
  '65522': { teamId: '롯데', number: 19 },
  '65586': { teamId: '삼성', number: 61 },
  '65610': { teamId: 'KIA', number: 34 },
  '65616': { teamId: '한화', number: 27 },
  '65639': { teamId: '두산', number: 17 },
  '65653': { teamId: 'KIA', number: 27 },
  '65665': { teamId: 'KIA', number: 20 },
  '65703': { teamId: '한화', number: 5 },
  '65707': { teamId: '한화', number: 66 },
  '65764': { teamId: '한화', number: 53 },
  '65769': { teamId: 'KIA', number: 49 },
  '65898': { teamId: '키움', number: 10 },
  '65933': { teamId: 'NC', number: 59 },
  '65949': { teamId: 'NC', number: 41 },
  '66018': { teamId: '키움', number: 49 },
  '66047': { teamId: '롯데', number: 41 },
  '66064': { teamId: 'KT', number: 20 },
  '66108': { teamId: 'LG', number: 51 },
  '66112': { teamId: '두산', number: 22 },
  '66145': { teamId: 'LG', number: 12 },
  '66162': { teamId: 'LG', number: 5 },
  '66209': { teamId: '두산', number: 51 },
  '66233': { teamId: '두산', number: 34 },
  '66291': { teamId: '두산', number: 50 },
  '66354': { teamId: 'KIA', number: 22 },
  '66409': { teamId: '삼성', number: 13 },
  '66606': { teamId: 'KT', number: 3 },
  '66609': { teamId: 'KIA', number: 51 },
  '66614': { teamId: 'KIA', number: 14 },
  '66657': { teamId: '한화', number: 10 },
  '66662': { teamId: 'SSG', number: 25 },
  '66704': { teamId: '한화', number: 25 },
  '66706': { teamId: 'KT', number: 51 },
  '66707': { teamId: '한화', number: 42 },
  '66858': { teamId: 'SSG', number: 51 },
  '66864': { teamId: 'SSG', number: 10 },
  '66920': { teamId: 'NC', number: 26 },
  '66965': { teamId: 'NC', number: 16 },
  '67005': { teamId: '삼성', number: 51 },
  '67006': { teamId: 'KT', number: 8 },
  '67048': { teamId: 'KT', number: 21 },
  '67116': { teamId: '키움', number: 31 },
  '67119': { teamId: 'LG', number: 19 },
  '67123': { teamId: 'SSG', number: 44 },
  '67143': { teamId: 'LG', number: 29 },
  '67207': { teamId: '두산', number: 13 },
  '67246': { teamId: '두산', number: 46 },
  '67263': { teamId: '두산', number: 61 },
  '67266': { teamId: '두산', number: 1 },
  '67391': { teamId: '키움', number: 28 },
  '67419': { teamId: 'KT', number: 18 },
  '67421': { teamId: '삼성', number: 11 },
  '67449': { teamId: '삼성', number: 39 },
  '67504': { teamId: 'LG', number: 14 },
  '67539': { teamId: '롯데', number: 43 },
  '67588': { teamId: '롯데', number: 55 },
  '67603': { teamId: '키움', number: 47 },
  '67609': { teamId: 'KIA', number: 1 },
  '67610': { teamId: 'KIA', number: 35 },
  '67644': { teamId: 'KT', number: 33 },
  '67703': { teamId: '한화', number: 58 },
  '67807': { teamId: 'KT', number: 0 },
  '67828': { teamId: '키움', number: 8 },
  '67893': { teamId: 'SSG', number: 2 },
  '67905': { teamId: 'NC', number: 23 },
  '67954': { teamId: 'NC', number: 54 },
  '68036': { teamId: '롯데', number: 49 },
  '68043': { teamId: 'SSG', number: 1 },
  '68050': { teamId: '한화', number: 50 },
  '68089': { teamId: 'KT', number: 42 },
  '68092': { teamId: 'SSG', number: 34 },
  '68106': { teamId: 'LG', number: 52 },
  '68110': { teamId: 'LG', number: 55 },
  '68119': { teamId: 'LG', number: 8 },
  '68130': { teamId: '롯데', number: 35 },
  '68159': { teamId: 'LG', number: 34 },
  '68200': { teamId: '두산', number: 19 },
  '68205': { teamId: '롯데', number: 13 },
  '68220': { teamId: '두산', number: 47 },
  '68242': { teamId: '롯데', number: 65 },
  '68249': { teamId: '두산', number: 49 },
  '68260': { teamId: '롯데', number: 17 },
  '68269': { teamId: '두산', number: 56 },
  '68341': { teamId: '키움', number: 41 },
  '68362': { teamId: '키움', number: 27 },
  '68403': { teamId: '삼성', number: 48 },
  '68415': { teamId: '삼성', number: 42 },
  '68419': { teamId: 'LG', number: 16 },
  '68463': { teamId: '삼성', number: 31 },
  '68501': { teamId: '삼성', number: 37 },
  '68504': { teamId: 'KIA', number: 36 },
  '68507': { teamId: '롯데', number: 7 },
  '68518': { teamId: '롯데', number: 42 },
  '68525': { teamId: '롯데', number: 25 },
  '68529': { teamId: '롯데', number: 46 },
  '68619': { teamId: 'KIA', number: 19 },
  '68639': { teamId: 'NC', number: 29 },
  '68646': { teamId: 'KIA', number: 25 },
  '68700': { teamId: '한화', number: 37 },
  '68743': { teamId: '한화', number: 43 },
  '68830': { teamId: '두산', number: 16 },
  '68856': { teamId: 'SSG', number: 30 },
  '68868': { teamId: 'SSG', number: 7 },
  '68869': { teamId: 'LG', number: 46 },
  '68896': { teamId: 'KT', number: 17 },
  '68900': { teamId: 'NC', number: 17 },
  '68902': { teamId: 'NC', number: 18 },
  '68904': { teamId: 'NC', number: 34 },
  '68912': { teamId: 'NC', number: 25 },
  '68928': { teamId: 'KIA', number: 61 },
  '69041': { teamId: 'KT', number: 41 },
  '69045': { teamId: '키움', number: 54 },
  '69047': { teamId: 'KT', number: 29 },
  '69054': { teamId: 'KT', number: 37 },
  '69064': { teamId: 'KT', number: 5 },
  '69100': { teamId: 'LG', number: 6 },
  '69102': { teamId: 'LG', number: 2 },
  '69105': { teamId: 'LG', number: 36 },
  '69108': { teamId: 'LG', number: 32 },
  '69113': { teamId: 'KT', number: 14 },
  '69134': { teamId: 'LG', number: 31 },
  '69159': { teamId: 'LG', number: 18 },
  '69168': { teamId: 'LG', number: 39 },
  '69205': { teamId: '한화', number: 31 },
  '69213': { teamId: '한화', number: 49 },
  '69238': { teamId: '두산', number: 32 },
  '69332': { teamId: '키움', number: 25 },
  '69360': { teamId: '키움', number: 20 },
  '69367': { teamId: '키움', number: 67 },
  '69403': { teamId: '삼성', number: 53 },
  '69416': { teamId: '삼성', number: 3 },
  '69418': { teamId: '삼성', number: 66 },
  '69428': { teamId: '삼성', number: 23 },
  '69442': { teamId: '삼성', number: 24 },
  '69446': { teamId: '삼성', number: 18 },
  '69508': { teamId: '롯데', number: 3 },
  '69516': { teamId: 'KIA', number: 17 },
  '69517': { teamId: '롯데', number: 2 },
  '69594': { teamId: '롯데', number: 44 },
  '69620': { teamId: 'KIA', number: 53 },
  '69636': { teamId: 'KIA', number: 56 },
  '69645': { teamId: '한화', number: 28 },
  '69727': { teamId: 'KIA', number: 29 },
  '69737': { teamId: '한화', number: 8 },
  '69745': { teamId: 'KIA', number: 60 },
  '69766': { teamId: '한화', number: 33 },
  '69767': { teamId: '한화', number: 34 },
  '69804': { teamId: 'SSG', number: 15 },
  '69825': { teamId: 'SSG', number: 64 },
  '69839': { teamId: 'SSG', number: 59 },
  '69962': { teamId: 'NC', number: 45 },
  '69969': { teamId: 'NC', number: 57 },
  '69974': { teamId: '한화', number: 45 },
  '69992': { teamId: 'NC', number: 14 },
  '69994': { teamId: 'NC', number: 56 },
  '69995': { teamId: 'NC', number: 5 },
  '72443': { teamId: '삼성', number: 34 },
  '73117': { teamId: 'KT', number: 12 },
  '73211': { teamId: 'SSG', number: 38 },
  '74163': { teamId: '키움', number: 15 },
  '74540': { teamId: '삼성', number: 47 },
  '75847': { teamId: 'SSG', number: 14 },
  '75867': { teamId: 'LG', number: 42 },
  '76118': { teamId: '키움', number: 46 },
  '76225': { teamId: 'KIA', number: 43 },
  '76232': { teamId: '두산', number: 25 },
  '76267': { teamId: '키움', number: 53 },
  '76290': { teamId: 'KT', number: 10 },
  '76430': { teamId: '롯데', number: 24 },
  '76715': { teamId: '한화', number: 99 },
  '76812': { teamId: '한화', number: 20 },
  '77211': { teamId: '두산', number: 45 },
  '77263': { teamId: 'LG', number: 37 },
  '77318': { teamId: 'LG', number: 28 },
  '77446': { teamId: '삼성', number: 29 },
  '77532': { teamId: '두산', number: 24 },
  '77564': { teamId: '롯데', number: 16 },
  '77637': { teamId: 'KIA', number: 54 },
  '77829': { teamId: 'SSG', number: 29 },
  '78122': { teamId: 'KIA', number: 42 },
  '78135': { teamId: '키움', number: 36 },
  '78168': { teamId: '키움', number: 14 },
  '78224': { teamId: 'SSG', number: 32 },
  '78288': { teamId: '한화', number: 13 },
  '78513': { teamId: '롯데', number: 8 },
  '78548': { teamId: 'KT', number: 22 },
  '78603': { teamId: 'KIA', number: 3 },
  '79109': { teamId: 'LG', number: 10 },
  '79140': { teamId: 'KT', number: 16 },
  '79192': { teamId: '한화', number: 22 },
  '79215': { teamId: 'NC', number: 37 },
  '79231': { teamId: '두산', number: 31 },
  '79240': { teamId: 'KT', number: 13 },
  '79365': { teamId: 'LG', number: 27 },
  '79402': { teamId: 'KT', number: 7 },
  '79456': { teamId: 'SSG', number: 56 },
  '79608': { teamId: '키움', number: 9 },
};

/**
 * 2026 기준 실존 주요 베테랑/주전 선수 연 나이 보정 (은퇴·성장 현실화)
 */
export const REAL_KBO_PLAYER_AGES: Record<TeamId, Record<string, number>> = {
  한화: {},
  LG: {
    박하엽: 33,
    이동기: 29,
    이은혁: 26,
    덴데나스: 33,
    서현찬: 36,
    황효현: 36,
    백예섭: 36,
    손호철: 30,
    고형석: 29,
    말로켈: 32,
    에스칼턴: 27,
    김현재: 34,
    남태완: 30,
    안겸형: 41,
    지효운: 29,
    최대현: 31,
    이종열: 21,
  },
  두산: {
    정훈식: 36,
    김태열: 22,
    박찬윤: 39,
    한재결: 35,
    카르필드: 29,
    배유종: 32,
    김진규: 31,
    허세근: 25,
    정지현: 33,
    리드버그: 32,
    몬타로사: 30,
    최솔: 27,
    이휘진: 32,
    문범건: 21,
    김상결: 23,
    이영서: 28,
    장나엽: 37,
  },
  KT: {
    성호오: 31,
    김유석: 38,
    박강완: 23,
    정선하: 36,
    서지하: 36,
    오캄이크: 32,
    이세환: 36,
    이은엽: 34,
    이휘진: 29,
    최솔태: 25,
    하트웰: 27,
    던라일: 32,
    정예현: 23,
    서영철: 34,
    김유: 31,
    전영환: 33,
  },
  키움: {
    김진엽: 25,
    한승교: 31,
    말로웨더: 31,
    박우완: 38,
    최윤수: 31,
    박동교: 37,
    조도교: 22,
    김인서: 36,
    정하섭: 27,
    노스라일: 34,
    페냐웰스: 28,
    서은혁: 31,
    최결윤: 28,
    이인오: 26,
    김태영: 32,
    정석한: 21,
  },
  SSG: {
    이도엽: 29,
    이나빈: 28,
    이율: 39,
    카르로브: 35,
    정인규: 38,
    한준식: 24,
    김수현: 35,
    최동오: 24,
    김윤규: 23,
    세풀번: 31,
    웰포: 29,
    이도성: 37,
    이훈성: 24,
    이휘현: 24,
    정율태: 42,
    정민빈: 30,
    강시오: 22,
  },
  NC: {
    민범영: 33,
    박진서: 24,
    심규완: 36,
    펜로우: 35,
    권수오: 36,
    윤진혁: 24,
    정효태: 30,
    김승겸: 27,
    한영윤: 32,
    신율석: 29,
    엄재후: 30,
    남선오: 36,
    최건후: 28,
    양건교: 31,
  },
  KIA: {
    김결빈: 23,
    유선건: 37,
    우영엽: 37,
    조담기: 34,
    전휘결: 30,
    이태훈: 26,
    이수후: 27,
    강인현: 23,
    홀리: 33,
    손다로브: 32,
    노현웅: 38,
    박은하: 24,
    최유기: 25,
    박경교: 30,
    이원하: 32,
    손은운: 23,
  },
  삼성: {
    박성석: 25,
    성태훈: 33,
    캐스턴: 30,
    김현환: 43,
    김서호: 23,
    조겸교: 23,
    김호혁: 41,
    양승건: 32,
    정태윤: 27,
    로스로우: 30,
    김규원: 29,
    김호규: 24,
    박강엽: 36,
    김윤영: 20,
    권예완: 28,
    안강민: 33,
  },
  롯데: {
    권인범: 29,
    최하찬: 23,
    덴웨이: 32,
    이하범: 40,
    정시영: 32,
    김태우: 27,
    장동결: 34,
    이선범: 23,
    박종빈: 27,
    이겸영: 31,
    황나기: 23,
    강성겸: 33,
    윤준철: 25,
    최로찬: 27,
    방용근: 27,
  },
  신생: {},
};

export interface RealContractOverride {
  years: number;
  yearsRemaining: number;
  annualSalary: number; // 억 KRW or USD
  signingBonus: number;
  totalValue: number;
  currency: 'KRW' | 'USD';
  note: string;
  optionType?: PlayerContract['optionType'];
  optionYearSalary?: number;
}

/**
 * 2026 KBO 10개 구단 현실 다년계약 / FA 계약 기간 반영
 */
export const REAL_KBO_CONTRACTS: Record<TeamId, Record<string, RealContractOverride>> = {
  한화: {
    이효엽: { years: 8, yearsRemaining: 6, annualSalary: 20, signingBonus: 0, totalValue: 170, currency: 'KRW', note: '8년 170억 비FA 다년계약 (잔여 6년)' },
    차시한: { years: 6, yearsRemaining: 3, annualSalary: 15, signingBonus: 0, totalValue: 90, currency: 'KRW', note: '6년 90억 FA 다년계약 (잔여 3년)' },
    정범수: { years: 4, yearsRemaining: 3, annualSalary: 12, signingBonus: 30, totalValue: 78, currency: 'KRW', note: '4년 78억 FA 다년계약 (잔여 3년)' },
    안민태: { years: 4, yearsRemaining: 3, annualSalary: 8, signingBonus: 18, totalValue: 50, currency: 'KRW', note: '4년 50억 FA 다년계약 (잔여 3년)' },
    남정민: { years: 4, yearsRemaining: 4, annualSalary: 15, signingBonus: 40, totalValue: 100, currency: 'KRW', note: '4년 100억 FA 다년계약 (잔여 4년)' },
    주호근: { years: 5, yearsRemaining: 1, annualSalary: 8, signingBonus: 14, totalValue: 54, currency: 'KRW', note: '5년 54억 FA 계약 (최종년)' },
  },
  LG: {
    황효현: { years: 6, yearsRemaining: 4, annualSalary: 16, signingBonus: 28, totalValue: 124, currency: 'KRW', note: '6년 124억 FA 다년계약 (잔여 4년)' },
    김현재: { years: 4, yearsRemaining: 2, annualSalary: 10, signingBonus: 10, totalValue: 50, currency: 'KRW', note: '4년 50억 FA 다년계약 (잔여 2년)' },
    서현찬: { years: 4, yearsRemaining: 1, annualSalary: 11, signingBonus: 21, totalValue: 65, currency: 'KRW', note: '4년 65억 FA 계약 (최종년)' },
    백예섭: { years: 4, yearsRemaining: 3, annualSalary: 10, signingBonus: 20, totalValue: 60, currency: 'KRW', note: '4년 60억 FA 다년계약 (잔여 3년)' },
    안겸형: { years: 2, yearsRemaining: 1, annualSalary: 3.5, signingBonus: 1, totalValue: 8, currency: 'KRW', note: '2년 8억 FA 계약 (잔여 1년)' },
    덴데나스: { years: 1, yearsRemaining: 1, annualSalary: 1400000, signingBonus: 300000, totalValue: 1700000, currency: 'USD', note: '외국인 재계약 ($1,700,000)' },
    말로켈: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
    에스칼턴: { years: 1, yearsRemaining: 1, annualSalary: 700000, signingBonus: 200000, totalValue: 900000, currency: 'USD', note: '외국인 1년 계약 ($900,000)' },
  },
  두산: {
    박찬윤: { years: 6, yearsRemaining: 3, annualSalary: 20, signingBonus: 32, totalValue: 152, currency: 'KRW', note: '4+2년 152억 FA 다년계약 (잔여 3년)', optionType: '선수옵션', optionYearSalary: 18 },
    한재결: { years: 6, yearsRemaining: 4, annualSalary: 10, signingBonus: 18, totalValue: 78, currency: 'KRW', note: '4+2년 78억 FA 다년계약 (잔여 4년)', optionType: '구단옵션', optionYearSalary: 9 },
    정훈식: { years: 6, yearsRemaining: 1, annualSalary: 7, signingBonus: 14, totalValue: 56, currency: 'KRW', note: '6년 56억 FA 계약 (최종년)' },
    김진규: { years: 4, yearsRemaining: 4, annualSalary: 11, signingBonus: 20, totalValue: 64, currency: 'KRW', note: '4년 64억 FA 다년계약 (잔여 4년)' },
    리드버그: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
    몬타로사: { years: 1, yearsRemaining: 1, annualSalary: 650000, signingBonus: 150000, totalValue: 800000, currency: 'USD', note: '외국인 1년 계약 ($800,000)' },
    카르필드: { years: 1, yearsRemaining: 1, annualSalary: 700000, signingBonus: 200000, totalValue: 900000, currency: 'USD', note: '외국인 1년 계약 ($900,000)' },
  },
  KT: {
    서지하: { years: 4, yearsRemaining: 3, annualSalary: 6, signingBonus: 16, totalValue: 40, currency: 'KRW', note: '4년 40억 FA 다년계약 (잔여 3년)' },
    김유석: { years: 4, yearsRemaining: 3, annualSalary: 9, signingBonus: 12, totalValue: 48, currency: 'KRW', note: '4년 48억 FA 다년계약 (잔여 3년)' },
    정선하: { years: 4, yearsRemaining: 2, annualSalary: 7, signingBonus: 14, totalValue: 42, currency: 'KRW', note: '4년 42억 FA 다년계약 (잔여 2년)' },
    이세환: { years: 4, yearsRemaining: 1, annualSalary: 5, signingBonus: 9, totalValue: 29, currency: 'KRW', note: '4년 29억 FA 계약 (최종년)' },
    김유: { years: 4, yearsRemaining: 2, annualSalary: 3.5, signingBonus: 2, totalValue: 16, currency: 'KRW', note: '2+2년 16억 FA 다년계약 (잔여 2년)' },
    오캄이크: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
    하트웰: { years: 1, yearsRemaining: 1, annualSalary: 750000, signingBonus: 200000, totalValue: 950000, currency: 'USD', note: '외국인 1년 계약 ($950,000)' },
  },
  SSG: {
    이율: { years: 4, yearsRemaining: 3, annualSalary: 20, signingBonus: 30, totalValue: 110, currency: 'KRW', note: '4년 110억 FA 다년계약 (잔여 3년)' },
    이도성: { years: 5, yearsRemaining: 1, annualSalary: 9, signingBonus: 10, totalValue: 55, currency: 'KRW', note: '5년 55억 비FA 다년계약 (최종년)' },
    정율태: { years: 3, yearsRemaining: 2, annualSalary: 6, signingBonus: 7, totalValue: 25, currency: 'KRW', note: '2+1년 25억 FA 다년계약 (잔여 2년)' },
    정인규: { years: 2, yearsRemaining: 2, annualSalary: 8, signingBonus: 6, totalValue: 22, currency: 'KRW', note: '2년 22억 FA 다년계약 (잔여 2년)' },
    카르로브: { years: 1, yearsRemaining: 1, annualSalary: 1600000, signingBonus: 200000, totalValue: 1800000, currency: 'USD', note: '외국인 재계약 ($1,800,000)' },
    세풀번: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
  },
  삼성: {
    성태훈: { years: 5, yearsRemaining: 1, annualSalary: 20, signingBonus: 20, totalValue: 120, currency: 'KRW', note: '5년 120억 비FA 다년계약 (최종년)' },
    김규원: { years: 4, yearsRemaining: 3, annualSalary: 11, signingBonus: 26, totalValue: 70, currency: 'KRW', note: '4년 70억 FA 다년계약 (잔여 3년)' },
    김호혁: { years: 2, yearsRemaining: 2, annualSalary: 3, signingBonus: 10, totalValue: 20, currency: 'KRW', note: '2년 최대 20억 FA 계약 (2026~2027 · 연봉 3억)' },
    박강엽: { years: 4, yearsRemaining: 2, annualSalary: 9.5, signingBonus: 20, totalValue: 58, currency: 'KRW', note: '4년 58억 FA 다년계약 (잔여 2년)' },
    양승건: { years: 4, yearsRemaining: 3, annualSalary: 5, signingBonus: 6, totalValue: 26, currency: 'KRW', note: '4년 26억 FA 다년계약 (잔여 3년)' },
    김현환: { years: 2, yearsRemaining: 1, annualSalary: 10, signingBonus: 2, totalValue: 22, currency: 'KRW', note: '2년 22억 베테랑 계약 (최종년)' },
    로스로우: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
    캐스턴: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
  },
  NC: {
    민범영: { years: 8, yearsRemaining: 5, annualSalary: 14, signingBonus: 28, totalValue: 140, currency: 'KRW', note: '5+3년 140억 FA 다년계약 (잔여 5년)' },
    심규완: { years: 6, yearsRemaining: 2, annualSalary: 13, signingBonus: 22, totalValue: 100, currency: 'KRW', note: '6년 100억 FA 다년계약 (잔여 2년)' },
    신율석: { years: 6, yearsRemaining: 4, annualSalary: 18, signingBonus: 24, totalValue: 132, currency: 'KRW', note: '6년 132억 비FA 다년계약 (잔여 4년)' },
    남선오: { years: 3, yearsRemaining: 2, annualSalary: 3.5, signingBonus: 1.5, totalValue: 12, currency: 'KRW', note: '3년 12억 FA 다년계약 (잔여 2년)' },
    펜로우: { years: 2, yearsRemaining: 1, annualSalary: 1200000, signingBonus: 300000, totalValue: 1500000, currency: 'USD', note: '외국인 1+1년 계약 ($1,500,000)' },
  },
  KIA: {
    우영엽: { years: 6, yearsRemaining: 2, annualSalary: 18, signingBonus: 42, totalValue: 150, currency: 'KRW', note: '6년 150억 FA 다년계약 (잔여 2년)' },
    유선건: { years: 3, yearsRemaining: 1, annualSalary: 8, signingBonus: 6, totalValue: 30, currency: 'KRW', note: '3년 30억 FA 계약 (최종년)' },
    노현웅: { years: 4, yearsRemaining: 2, annualSalary: 9, signingBonus: 9, totalValue: 45, currency: 'KRW', note: '4년 45억 FA 다년계약 (잔여 2년)' },
    유서건: { years: 3, yearsRemaining: 1, annualSalary: 7, signingBonus: 4, totalValue: 25, currency: 'KRW', note: '3년 25억 비FA 다년계약 (최종년)' },
    홀리: { years: 1, yearsRemaining: 1, annualSalary: 1600000, signingBonus: 200000, totalValue: 1800000, currency: 'USD', note: '외국인 재계약 ($1,800,000)' },
    손다로브: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
  },
  롯데: {
    장동결: { years: 4, yearsRemaining: 1, annualSalary: 12, signingBonus: 32, totalValue: 80, currency: 'KRW', note: '4년 80억 FA 계약 (최종년)' },
    이겸영: { years: 5, yearsRemaining: 2, annualSalary: 15, signingBonus: 15, totalValue: 90, currency: 'KRW', note: '5년 90억 비FA 다년계약 (잔여 2년)' },
    이하범: { years: 4, yearsRemaining: 2, annualSalary: 9.5, signingBonus: 9, totalValue: 47, currency: 'KRW', note: '4년 47억 FA 다년계약 (잔여 2년)' },
    강성겸: { years: 4, yearsRemaining: 3, annualSalary: 9, signingBonus: 18, totalValue: 54, currency: 'KRW', note: '4년 54억 FA 다년계약 (잔여 3년)' },
    덴웨이: { years: 1, yearsRemaining: 1, annualSalary: 1000000, signingBonus: 250000, totalValue: 1250000, currency: 'USD', note: '외국인 재계약 ($1,250,000)' },
    위트모어: { years: 1, yearsRemaining: 1, annualSalary: 750000, signingBonus: 200000, totalValue: 950000, currency: 'USD', note: '외국인 1년 계약 ($950,000)' },
  },
  키움: {
    김인서: { years: 6, yearsRemaining: 4, annualSalary: 9, signingBonus: 18, totalValue: 72, currency: 'KRW', note: '4+2년 72억 FA 다년계약 (잔여 4년)' },
    박우완: { years: 3, yearsRemaining: 2, annualSalary: 3.5, signingBonus: 1.5, totalValue: 12, currency: 'KRW', note: '2+1년 12억 다년계약 (잔여 2년)' },
    박동교: { years: 4, yearsRemaining: 1, annualSalary: 4, signingBonus: 4, totalValue: 20, currency: 'KRW', note: '4년 20억 퓨처스 FA 계약 (최종년)' },
    노스라일: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
    페냐웰스: { years: 1, yearsRemaining: 1, annualSalary: 650000, signingBonus: 200000, totalValue: 850000, currency: 'USD', note: '외국인 1년 계약 ($850,000)' },
  },
  신생: {},
};

export interface DevelopmentalSeed {
  name: string;
  role: '투수' | '타자';
  position: Position;
  pitchRole?: Player['pitchRole'];
  age: number;
  ability: number;
  potential: number;
  uniformNumber: number;
}

/**
 * 10개 구단 육성선수 명단 (현실적인 육성선수 능력치 50~57, 잠재력 67~79 / 희소 원석 80~82 · 등번호 101~139)
 */
export const DEVELOPMENTAL_PLAYERS_SEED: Record<TeamId, DevelopmentalSeed[]> = {
  한화: [
    { name: '조범빈', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 53, potential: 73, uniformNumber: 101 },
    { name: '윤범식', role: '투수', position: 'SP', pitchRole: '선발', age: 20, ability: 52, potential: 77, uniformNumber: 102 },
    { name: '송용한', role: '타자', position: 'CF', age: 22, ability: 54, potential: 72, uniformNumber: 103 },
    { name: '안원형', role: '타자', position: 'C', age: 20, ability: 51, potential: 75, uniformNumber: 104 },
  ],
  LG: [
    { name: '차진결', role: '타자', position: 'RF', age: 20, ability: 54, potential: 78, uniformNumber: 101 },
    { name: '노범석', role: '투수', position: 'RP', pitchRole: '중간', age: 23, ability: 55, potential: 72, uniformNumber: 102 },
    { name: '오영율', role: '투수', position: 'SP', pitchRole: '선발', age: 20, ability: 53, potential: 80, uniformNumber: 103 },
    { name: '김수오', role: '타자', position: '2B', age: 22, ability: 52, potential: 71, uniformNumber: 104 },
  ],
  SSG: [
    { name: '김주한', role: '타자', position: 'LF', age: 20, ability: 53, potential: 76, uniformNumber: 101 },
    { name: '김세원', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 52, potential: 74, uniformNumber: 102 },
    { name: '송영열', role: '투수', position: 'SP', pitchRole: '선발', age: 20, ability: 51, potential: 75, uniformNumber: 103 },
    { name: '전진교', role: '타자', position: 'SS', age: 21, ability: 53, potential: 73, uniformNumber: 104 },
  ],
  삼성: [
    { name: '최민열', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 53, potential: 74, uniformNumber: 101 },
    { name: '권우겸', role: '투수', position: 'SP', pitchRole: '선발', age: 22, ability: 54, potential: 75, uniformNumber: 102 },
    { name: '민율석', role: '타자', position: 'RF', age: 20, ability: 53, potential: 79, uniformNumber: 103 },
    { name: '이형하', role: '타자', position: '3B', age: 20, ability: 54, potential: 78, uniformNumber: 104 },
  ],
  NC: [
    { name: '고성하', role: '투수', position: 'SP', pitchRole: '선발', age: 22, ability: 54, potential: 75, uniformNumber: 101 },
    { name: '김도서', role: '타자', position: '2B', age: 23, ability: 55, potential: 71, uniformNumber: 102 },
    { name: '김나성', role: '타자', position: '1B', age: 20, ability: 52, potential: 74, uniformNumber: 103 },
    { name: '허대진', role: '투수', position: 'RP', pitchRole: '추격조', age: 21, ability: 51, potential: 73, uniformNumber: 104 },
  ],
  KT: [
    { name: '오도우', role: '투수', position: 'SP', pitchRole: '선발', age: 20, ability: 55, potential: 81, uniformNumber: 101 },
    { name: '심규완', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 52, potential: 73, uniformNumber: 102 },
    { name: '권준윤', role: '타자', position: 'SS', age: 20, ability: 53, potential: 75, uniformNumber: 103 },
    { name: '송훈건', role: '타자', position: '3B', age: 22, ability: 52, potential: 72, uniformNumber: 104 },
  ],
  롯데: [
    { name: '이용혁', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 54, potential: 76, uniformNumber: 101 },
    { name: '손강성', role: '투수', position: 'SP', pitchRole: '선발', age: 22, ability: 53, potential: 74, uniformNumber: 102 },
    { name: '이결철', role: '타자', position: '2B', age: 21, ability: 52, potential: 73, uniformNumber: 103 },
    { name: '이동석', role: '타자', position: 'CF', age: 20, ability: 53, potential: 75, uniformNumber: 104 },
  ],
  KIA: [
    { name: '황휘웅', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 54, potential: 75, uniformNumber: 101 },
    { name: '김민윤', role: '투수', position: 'SP', pitchRole: '선발', age: 22, ability: 53, potential: 73, uniformNumber: 102 },
    { name: '조훈수', role: '타자', position: 'CF', age: 20, ability: 53, potential: 78, uniformNumber: 103 },
    { name: '윤수서', role: '타자', position: '3B', age: 22, ability: 54, potential: 74, uniformNumber: 104 },
  ],
  두산: [
    { name: '진동식', role: '투수', position: 'SP', pitchRole: '선발', age: 21, ability: 54, potential: 76, uniformNumber: 101 },
    { name: '고훈서', role: '타자', position: '3B', age: 21, ability: 54, potential: 78, uniformNumber: 102 },
    { name: '신윤성', role: '타자', position: '2B', age: 21, ability: 53, potential: 75, uniformNumber: 103 },
    { name: '차진하', role: '투수', position: 'RP', pitchRole: '중간', age: 22, ability: 53, potential: 72, uniformNumber: 104 },
  ],
  키움: [
    { name: '김도운', role: '투수', position: 'SP', pitchRole: '선발', age: 20, ability: 54, potential: 80, uniformNumber: 101 },
    { name: '허지범', role: '타자', position: 'SS', age: 20, ability: 54, potential: 78, uniformNumber: 102 },
    { name: '권현형', role: '타자', position: '2B', age: 20, ability: 53, potential: 76, uniformNumber: 103 },
    { name: '이한태', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 51, potential: 73, uniformNumber: 104 },
  ],
  신생: [],
};

/**
 * 구단 내 충돌 없는 등번호 배정 (정식선수: 0~99 영구결번 제외 / 육성선수: 101~139)
 */
export function allocateTeamUniformNumber(
  players: Record<string, Player>,
  teamId: TeamId,
  isDevelopmental: boolean,
  preferred?: number,
  extraRetiredNumbers?: number[]
): number {
  const retired = new Set<number>([
    ...(REAL_KBO_RETIRED_NUMBERS[teamId] ?? []),
    ...(extraRetiredNumbers ?? []),
  ]);
  const used = new Set<number>();
  for (const p of Object.values(players)) {
    if (
      p.teamId === teamId &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== 'FA' &&
      p.rosterTier !== '제외후보' &&
      p.uniformNumber !== undefined
    ) {
      used.add(p.uniformNumber);
    }
  }

  if (isDevelopmental) {
    if (preferred !== undefined && preferred >= 101 && preferred <= 149 && !used.has(preferred)) {
      return preferred;
    }
    for (let n = 101; n <= 199; n++) {
      if (!used.has(n)) return n;
    }
    let fallbackDev = 200;
    while (used.has(fallbackDev)) fallbackDev++;
    return fallbackDev;
  }

  if (
    preferred !== undefined &&
    preferred >= 0 &&
    preferred <= 99 &&
    !retired.has(preferred) &&
    !used.has(preferred)
  ) {
    return preferred;
  }

  // Prefer realistic KBO numbers 1..99 then 0
  for (let n = 1; n <= 99; n++) {
    if (!retired.has(n) && !used.has(n)) return n;
  }
  if (!retired.has(0) && !used.has(0)) return 0;
  // 0~99 두 자리 번호가 모두 소진된 다시즌 대규모 로스터에서는 실제 KBO 2군·육성 번호대(100~199)로 비중복 배정
  for (let n = 100; n <= 199; n++) {
    if (!used.has(n)) return n;
  }
  let fallbackNum = 200;
  while (used.has(fallbackNum)) fallbackNum++;
  return fallbackNum;
}

/**
 * 구단 합류·이적·FA·보상선수·드래프트 직후 동일 구단 내 등번호 중복 또는 영구결번 충돌이 있으면 즉시 빈 번호로 조정합니다.
 */
export function ensurePlayerUniformNumberUniqueInPlace(
  players: Record<string, Player>,
  player: Player,
  extraRetiredNumbers?: number[]
): boolean {
  if (
    player.rosterTier === '은퇴' ||
    player.rosterTier === '해외이적' ||
    player.rosterTier === 'FA' ||
    player.rosterTier === '제외후보'
  ) {
    return false;
  }
  const retired = new Set<number>([
    ...(REAL_KBO_RETIRED_NUMBERS[player.teamId] ?? []),
    ...(extraRetiredNumbers ?? []),
  ]);
  const cur = player.uniformNumber;
  const missingNumber = cur === undefined;
  const hasRetiredConflict = cur !== undefined && retired.has(cur) && !wearsOwnRetiredNumber(player);
  const hasTeammateConflict =
    cur !== undefined &&
    Object.values(players).some(
      (other) =>
        other.id !== player.id &&
        other.teamId === player.teamId &&
        other.rosterTier !== '은퇴' &&
        other.rosterTier !== '해외이적' &&
        other.rosterTier !== 'FA' &&
        other.rosterTier !== '제외후보' &&
        other.uniformNumber === cur
    );
  if (!missingNumber && !hasRetiredConflict && !hasTeammateConflict) return false;

  const prevNum = cur;
  player.uniformNumber = undefined;
  const nextNum = allocateTeamUniformNumber(
    players,
    player.teamId,
    player.rosterTier === '육성',
    undefined,
    extraRetiredNumbers
  );
  player.uniformNumber = nextNum;
  if (prevNum !== undefined && prevNum !== nextNum) {
    player.uniformChangeNote = `등번호 중복 조정 (#${prevNum} → #${nextNum})`;
  }
  return true;
}

/**
 * 전 10개 구단의 현역 선수단 내 등번호 중복을 일괄 정리합니다 (구단 재직 기간·1군·기량 우선권 유지).
 */
export function deduplicateAllTeamsUniformNumbersInPlace(
  players: Record<string, Player>,
  extraRetiredByTeam?: Partial<Record<TeamId, number[]>>
): number {
  let fixed = 0;
  for (const tid of ALL_TEAM_IDS) {
    const extra = extraRetiredByTeam?.[tid];
    const retired = new Set<number>([...(REAL_KBO_RETIRED_NUMBERS[tid] ?? []), ...(extra ?? [])]);
    const clubActive = Object.values(players)
      .filter(
        (p) =>
          p.teamId === tid &&
          p.rosterTier !== '은퇴' &&
          p.rosterTier !== '해외이적' &&
          p.rosterTier !== 'FA' &&
          p.rosterTier !== '제외후보' &&
          typeof p.uniformNumber === 'number'
      )
      .sort((a, b) => {
        // 기존 재직 선수·1군 핵심 우선 보존, 신규 이적/신인 후순위 재배정
        const tenureDiff = (b.clubTenureSeasons ?? 0) - (a.clubTenureSeasons ?? 0);
        if (tenureDiff !== 0) return tenureDiff;
        const tierScore = (p: Player) => (p.rosterTier === '1군' ? 3 : p.rosterTier === '2군' ? 2 : 1);
        const tierDiff = tierScore(b) - tierScore(a);
        if (tierDiff !== 0) return tierDiff;
        return b.ability - a.ability;
      });

    const seen = new Set<number>();
    for (const p of clubActive) {
      const num = p.uniformNumber!;
      if ((retired.has(num) && !wearsOwnRetiredNumber(p)) || seen.has(num)) {
        const prevNum = num;
        p.uniformNumber = undefined;
        const nextNum = allocateTeamUniformNumber(players, tid, p.rosterTier === '육성', undefined, extra);
        p.uniformNumber = nextNum;
        if (prevNum !== nextNum) {
          p.uniformChangeNote = `등번호 중복 조정 (#${prevNum} → #${nextNum})`;
        }
        seen.add(nextNum);
        fixed++;
      } else {
        seen.add(num);
      }
    }
  }
  return fixed;
}

/** 자신의 번호가 영구결번된 현역 선수인지 (그 번호를 계속 착용) */
function wearsOwnRetiredNumber(p: Player): boolean {
  const h = p.honoredRetiredNumber;
  return Boolean(h && h.teamId === p.teamId && h.number === p.uniformNumber);
}

/**
 * 영구결번(KBO 실존 영구결번 + 단장 지정 영구결번)을 현역 선수가 착용하고 있는 경우 즉시 빈 번호로 재배정합니다.
 */
export function enforceNoRetiredUniformNumbers(
  players: Record<string, Player>,
  extraRetiredByTeam?: Partial<Record<TeamId, number[]>>
): number {
  let reassigned = 0;
  for (const tid of ALL_TEAM_IDS) {
    const retired = new Set<number>([
      ...(REAL_KBO_RETIRED_NUMBERS[tid] ?? []),
      ...(extraRetiredByTeam?.[tid] ?? []),
    ]);
    if (retired.size === 0) continue;
    const extraArr = Array.from(retired);
    for (const p of Object.values(players)) {
      if (
        p.teamId === tid &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        p.rosterTier !== 'FA' &&
        p.rosterTier !== '제외후보' &&
        p.rosterTier !== '육성' &&
        p.uniformNumber !== undefined &&
        retired.has(p.uniformNumber) &&
        !wearsOwnRetiredNumber(p)
      ) {
        p.uniformNumber = allocateTeamUniformNumber(players, tid, false, undefined, extraArr);
        reassigned++;
      }
    }
  }
  return reassigned;
}

/**
 * 10개 구단 전체에 육성선수 4명씩 추가 (이름 충돌 방지)
 */
export function appendTeamDevelopmentalSquad(
  players: Record<string, Player>,
  tid: TeamId,
  targetSeason = 2026
): void {
  const existingTeamNames = new Set(
    Object.values(players)
      .filter((p) => p.teamId === tid)
      .map((p) => p.name)
  );
  const devMinSalary = targetSeason >= 2027 ? 0.33 : 0.3;

  const seeds = DEVELOPMENTAL_PLAYERS_SEED[tid] ?? [];
  seeds.forEach((s, idx) => {
    if (existingTeamNames.has(s.name)) return;
    const pid = `${tid}-육성-${idx + 1}-${s.name}`;
    const num = allocateTeamUniformNumber(players, tid, true, s.uniformNumber);
    const estDraftYear = Math.max(2022, targetSeason - Math.max(0, s.age - 19));
    // 시드 값(OVR 51~55 · POT 71~81)을 서열은 유지한 채 육성선수 수준(OVR 47~51 · POT 62~72)으로 환산
    const devAbility = s.ability - 4;
    const devPotential = Math.max(devAbility + 8, s.potential - 9);
    players[pid] = {
      id: pid,
      name: s.name,
      teamId: tid,
      category: '국내',
      role: s.role,
      position: s.position,
      pitchRole: s.pitchRole,
      age: s.age,
      ability: devAbility,
      potential: devPotential,
      abilityStatus: '확정',
      form: 0,
      fatigue: 0,
      lastPitchedRound: 0,
      consecutiveAppearances: 0,
      rosterTier: '육성',
      gameDayActive: false,
      uniformNumber: num,
      nationality: '한국',
      acquisitionInfo: {
        type: '육성선수',
        draftYear: estDraftYear,
        wasDevelopmental: true,
        label: `${estDraftYear} 육성선수 입단`,
      },
      contract: {
        status: '확정',
        currency: 'KRW',
        years: 1,
        yearsRemaining: 1,
        annualSalary: devMinSalary,
        signingBonus: 0,
        totalValue: devMinSalary,
        startSeason: targetSeason,
        endSeason: targetSeason,
        note: '육성선수 계약 (정식선수 전환 시 1군 등록 가능)',
      },
      injury: null,
      morale: '보통',
      trainingFocus: null,
      serviceYears: 0,
      seasonRatingDelta: 0,
      lastEvaluatedAtTeamGames: 0,
      stats: s.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false),
      postseasonStats: s.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false),
    };
    ensurePlayerRichMetadata(players[pid]);
    existingTeamNames.add(s.name);
  });
}

/**
 * 10개 구단 실존 선수에게 현실 나이, 현실 계약 기간, 고유 등번호 및 육성선수를 일괄 반영합니다.
 * 마스터 v4.60.30 한화 세이브 보존 모드에서는 한화의 확정 게임 계약 및 미확인 원자료 규칙을 유지합니다.
 */
export function applyRealPlayerMetadataAndNumbers(
  players: Record<string, Player>,
  options: {
    preserveHanwhaMasterContracts: boolean;
    preserveExistingContractsAndAges?: boolean;
    skipDevelopmentalBackfill?: boolean;
    season?: number;
    seasonCompleted?: boolean;
  }
): void {
  const targetSeason = options.season ?? 2026;
  // 1) Append developmental squad for all 10 teams if not yet present
  if (!options.skipDevelopmentalBackfill) {
    for (const tid of TEAM_IDS) {
      // 2027 보류명단 추가 선수(정원 초과로 육성 등록)는 기존 육성선수단 보충 여부 판단에서 제외
      const hasDev = Object.values(players).some(
        (p) => p.teamId === tid && p.rosterTier === '육성' && !p.id.startsWith('reserve2027-')
      );
      if (!hasDev) {
        appendTeamDevelopmentalSquad(players, tid, targetSeason);
      }
    }
  }

  // 2) Apply realistic ages & realistic multi-year contracts (only during initial setup; never clobber in-game mutations or young rookie homonyms)
  if (!options.preserveExistingContractsAndAges) {
  for (const p of Object.values(players)) {
    const isYoungDraftOrDevRookie =
      p.id.startsWith('D2027-') ||
      p.id.startsWith('dev-') ||
      Boolean(p.rookieInfo) ||
      p.rosterTier === '육성';
    const realAge = REAL_KBO_PLAYER_AGES[p.teamId]?.[p.name];
    const hasVerifiedAge = Boolean(p.birthDate || p.v18SourceId);
    const isHomonymAgeMismatch =
      realAge !== undefined &&
      (isYoungDraftOrDevRookie || (hasVerifiedAge && Math.abs((p.age ?? realAge) - realAge) >= 6));
    if (
      realAge !== undefined &&
      !isHomonymAgeMismatch &&
      !(options.preserveHanwhaMasterContracts && p.teamId === '한화')
    ) {
      if (!p.birthDate) {
        p.age = realAge;
      }
      if (p.category === '국내' && !p.v18SourceId) {
        const realSy = REAL_KBO_2026_SERVICE_YEARS[p.name];
        if (realSy !== undefined) {
          p.serviceYears = realSy;
        } else {
          const refAge = p.age ?? realAge;
          // 입단연도·나이 상한 내 현실적 연차 산정 (예전 Math.max 버그로 21세 9년차 등이 발생하던 문제 근절)
          const maxPossible = Math.max(0, refAge - 19);
          const estimated = p.rosterTier === '1군'
            ? Math.max(0, Math.min(maxPossible, refAge - 21))
            : Math.max(0, Math.min(maxPossible, refAge - 22));
          p.serviceYears = Math.min(maxPossible, Math.max(estimated, Math.min(p.serviceYears, maxPossible)));
        }
      }
    }

    const contractOverride = REAL_KBO_CONTRACTS[p.teamId]?.[p.name];
    const isAlreadyFaOrDeparted =
      p.rosterTier === 'FA' ||
      p.rosterTier === '은퇴' ||
      p.rosterTier === '해외이적' ||
      p.rosterTier === '제외후보' ||
      p.contract.status === 'FA';
    const hasConfirmedModernMultiYear =
      (p.contract.years ?? 1) > 1 &&
      typeof p.contract.endSeason === 'number' &&
      p.contract.endSeason >= targetSeason;
    // 신인·육성 동명이인, 2027 FA 승인 선수, 이미 2027 DB에 반영된 다년계약(예: 이도성 ~2029)은 2026 기준 시드로 덮어쓰지 않음
    if (
      contractOverride &&
      !isHomonymAgeMismatch &&
      !isYoungDraftOrDevRookie &&
      !isAlreadyFaOrDeparted &&
      !hasConfirmedModernMultiYear
    ) {
      if (options.preserveHanwhaMasterContracts && p.teamId === '한화') {
        // Keep v4.60.30 master contract status intact, only enrich years/note where already multi-year or unconfirmed
        if (p.contract.status === '미확인' || p.name === '이효엽') {
          p.contract.years = contractOverride.years;
          p.contract.yearsRemaining = contractOverride.yearsRemaining;
          if (p.name !== '이효엽') {
            p.contract.note = `${contractOverride.note} (기존 계약 유지)`;
          }
        }
      } else {
        const isV18OneYearForeign =
          Boolean(p.v18SourceId) &&
          p.category !== '국내' &&
          contractOverride.years <= 1 &&
          (p.contract.totalValue ?? 0) > 0;
        const overrideEndSeason = 2026 + contractOverride.yearsRemaining - 1;
        const overrideStartSeason = overrideEndSeason - contractOverride.years + 1;
        const effectiveRemaining = overrideEndSeason - targetSeason + 1;
        if (!isV18OneYearForeign && effectiveRemaining > 0) {
          p.contract = {
            ...p.contract,
            status: '확정',
            currency: contractOverride.currency,
            years: contractOverride.years,
            yearsRemaining: effectiveRemaining,
            startSeason: overrideStartSeason,
            endSeason: overrideEndSeason,
            annualSalary: contractOverride.annualSalary,
            signingBonus: contractOverride.signingBonus,
            totalValue: contractOverride.totalValue,
            note: contractOverride.note,
            optionType: contractOverride.optionType ?? p.contract.optionType,
            optionYearSalary: contractOverride.optionYearSalary ?? p.contract.optionYearSalary,
          };
        }
      }
    } else if (
      p.contract.annualSalary === 0 &&
      p.contract.totalValue === 0 &&
      !(options.preserveHanwhaMasterContracts && p.teamId === '한화')
    ) {
      // Realistic 1-year KBO baseline salary for non-multi-year players
      if (p.category === '외국인') {
        const usd = Math.min(1_000_000, Math.max(600_000, Math.round((500_000 + (p.ability - 65) * 20_000) / 50_000) * 50_000));
        p.contract = {
          ...p.contract,
          currency: 'USD',
          years: 1,
          yearsRemaining: 1,
          annualSalary: Math.round(usd * 0.8),
          signingBonus: Math.round(usd * 0.2),
          totalValue: usd,
          note: `외국인 1년 계약 ($${usd.toLocaleString()})`,
        };
      } else if (p.category === '아시아쿼터') {
        p.contract = {
          ...p.contract,
          currency: 'USD',
          years: 1,
          yearsRemaining: 1,
          annualSalary: 150000,
          signingBonus: 0,
          totalValue: 150000,
          note: '아시아쿼터 1년 계약 ($150,000)',
        };
      } else {
        const sal =
          p.rosterTier === '1군'
            ? Number(Math.max(0.6, Math.min(8.0, 0.5 + Math.max(0, p.ability - 68) * 0.25 + p.serviceYears * 0.18)).toFixed(2))
            : p.rosterTier === '육성'
            ? 0.3
            : 0.4;
        p.contract = {
          ...p.contract,
          currency: 'KRW',
          years: 1,
          yearsRemaining: 1,
          annualSalary: sal,
          signingBonus: 0,
          totalValue: sal,
          note: p.rosterTier === '1군' ? `1년 연봉계약 (${sal.toFixed(2)}억)` : p.contract.note,
        };
      }
      // Always populate realistic contract start/end season years
      if (p.contract.years > 0 && p.contract.yearsRemaining > 0) {
        const endSeason = targetSeason + p.contract.yearsRemaining - 1;
        const startSeason = endSeason - p.contract.years + 1;
        if (p.contract.startSeason === undefined) p.contract.startSeason = startSeason;
        if (p.contract.endSeason === undefined) p.contract.endSeason = endSeason;
      }
    }
  }
  }

  // 2.5) 전 구단 국내 선수 나이·입단연도·1군 등록일수(145일=1시즌) 정합성 최종 검증
  if (!options.preserveExistingContractsAndAges) {
    sanitizePlayerAgeAndServiceYearsInPlace(players, targetSeason, {
      seasonCompleted: options.seasonCompleted,
    });
  }

  // 3) Assign unique uniform numbers per team (preferring verified 2026 KBO official numbers, avoiding retired numbers)
  reassignVerifiedUniformNumbersInPlace(players);

  // 4) Populate nationality, draft/developmental acquisitionInfo & KBO career baseline stats for all players
  for (const p of Object.values(players)) {
    ensurePlayerRichMetadata(p);
  }

  // 5) 최종 일괄 정합성 보정 (나이·입단연도·연차·1군 등록일수 100% 일치 보장)
  sanitizePlayerAgeAndServiceYearsInPlace(players, targetSeason, {
    seasonCompleted: options.seasonCompleted,
  });
}

/**
 * 선수의 KBO 공식 2026 실존 등번호 조회 (kboOfficialId 우선 -> 구단+이름 매핑)
 */
export function resolveVerifiedRealUniformNumber(p: Player): number | undefined {
  if (p.kboOfficialId) {
    const byId = REAL_KBO_UNIFORM_NUMBERS_BY_KBO_ID[p.kboOfficialId];
    if (byId && byId.teamId === p.teamId) {
      return byId.number;
    }
  }
  // kboOfficialId가 없는 신인·육성·가상 동명이인(예: KIA 신인 유선건 D2027-043)이 베테랑 등번호(#3)를 이름으로 오상속하지 않도록 차단
  if (
    p.id.startsWith('D2027-') ||
    p.id.includes('-신인-') ||
    p.id.includes('-육성-') ||
    p.id.startsWith('draft-') ||
    p.originType === 'virtual'
  ) {
    return undefined;
  }
  const byName = REAL_KBO_UNIFORM_NUMBERS[p.teamId]?.[p.name];
  if (byName !== undefined) return byName;
  return undefined;
}

/**
 * 10개 구단 현역 선수 등번호를 2026 KBO 공식 등록 등번호 기준으로 중복·영구결번 없이 정렬 배정합니다.
 * - editorTouchedIds에 포함된 사용자 직접 편집 선수의 등번호는 최우선 보존합니다.
 * - 육성선수는 KBO 규정(101~139), 일반 선수는 0~99(영구결번 제외)로 중복 없이 배정합니다.
 */
export function reassignVerifiedUniformNumbersInPlace(
  players: Record<string, Player>,
  options?: { editorTouchedIds?: Set<string> }
): number {
  const editorTouched = options?.editorTouchedIds;
  let updatedCount = 0;

  for (const tid of TEAM_IDS) {
    const teamPlayers = Object.values(players)
      .filter(
        (p) =>
          p.teamId === tid &&
          p.rosterTier !== '은퇴' &&
          p.rosterTier !== '해외이적' &&
          p.rosterTier !== 'FA' &&
          p.rosterTier !== '제외후보'
      )
      .sort((a, b) => {
        const aEdit = editorTouched?.has(a.id) ? 0 : 1;
        const bEdit = editorTouched?.has(b.id) ? 0 : 1;
        if (aEdit !== bEdit) return aEdit - bEdit;
        const tierOrder = (t: Player['rosterTier']) =>
          t === '1군' ? 0 : t === '2군' ? 1 : t === '대기' ? 2 : t === 'FA' ? 3 : 4;
        const tDiff = tierOrder(a.rosterTier) - tierOrder(b.rosterTier);
        if (tDiff !== 0) return tDiff;
        const aHasReal = resolveVerifiedRealUniformNumber(a) !== undefined ? 0 : 1;
        const bHasReal = resolveVerifiedRealUniformNumber(b) !== undefined ? 0 : 1;
        if (aHasReal !== bHasReal) return aHasReal - bHasReal;
        return b.ability - a.ability;
      });

    const retired = new Set(REAL_KBO_RETIRED_NUMBERS[tid] ?? []);
    const assigned = new Set<number>();
    const prevById = new Map<string, number | undefined>();
    const lockedIds = new Set<string>();

    for (const p of teamPlayers) {
      prevById.set(p.id, p.uniformNumber);
    }

    // Pass 1: 사용자 에디터 편집 선수 등번호 우선 고정
    if (editorTouched && editorTouched.size > 0) {
      for (const p of teamPlayers) {
        if (!editorTouched.has(p.id)) continue;
        const cur = p.uniformNumber;
        if (p.rosterTier === '육성') {
          if (cur !== undefined && cur >= 101 && cur <= 139 && !assigned.has(cur)) {
            assigned.add(cur);
            lockedIds.add(p.id);
          }
        } else if (cur !== undefined && cur >= 0 && cur <= 99 && !retired.has(cur) && !assigned.has(cur)) {
          assigned.add(cur);
          lockedIds.add(p.id);
        }
      }
    }

    // Pass 2: 2026 KBO 공식 검증 등번호 우선 배정 (동명이인은 kboOfficialId 우선)
    for (const p of teamPlayers) {
      if (lockedIds.has(p.id) || p.rosterTier === '육성') continue;
      const realNum = resolveVerifiedRealUniformNumber(p);
      if (realNum !== undefined && realNum >= 0 && realNum <= 99 && !retired.has(realNum) && !assigned.has(realNum)) {
        p.uniformNumber = realNum;
        assigned.add(realNum);
        lockedIds.add(p.id);
      }
    }

    // Pass 3: 검증 매핑에 없는 일반 선수 중 기존 유효 등번호가 충돌하지 않으면 유지
    for (const p of teamPlayers) {
      if (lockedIds.has(p.id) || p.rosterTier === '육성') continue;
      const cur = p.uniformNumber;
      if (cur !== undefined && cur >= 0 && cur <= 99 && !retired.has(cur) && !assigned.has(cur)) {
        assigned.add(cur);
        lockedIds.add(p.id);
      } else {
        p.uniformNumber = undefined;
      }
    }

    // Pass 4: 잔여 미배정 일반 선수(1..99, 0) 및 육성선수(101..139) 배정
    for (const p of teamPlayers) {
      if (lockedIds.has(p.id)) continue;
      if (p.rosterTier === '육성') {
        const cur = p.uniformNumber;
        if (cur !== undefined && cur >= 101 && cur <= 139 && !assigned.has(cur)) {
          assigned.add(cur);
        } else {
          let nextDev = 101;
          while (assigned.has(nextDev)) nextDev++;
          p.uniformNumber = nextDev;
          assigned.add(nextDev);
        }
        lockedIds.add(p.id);
        continue;
      }
      let pick: number | undefined;
      for (let n = 1; n <= 99; n++) {
        if (!retired.has(n) && !assigned.has(n)) {
          pick = n;
          break;
        }
      }
      if (pick === undefined && !retired.has(0) && !assigned.has(0)) pick = 0;
      if (pick === undefined) {
        let extra = 100;
        while (assigned.has(extra) || retired.has(extra)) extra++;
        pick = extra;
      }
      p.uniformNumber = pick;
      assigned.add(p.uniformNumber);
      lockedIds.add(p.id);
    }

    for (const p of teamPlayers) {
      if (prevById.get(p.id) !== p.uniformNumber) updatedCount++;
    }
  }

  return updatedCount;
}
