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
  '요니 치리노스': '베네수엘라',
  치리노스: '베네수엘라',
  '앤더스 톨허스트': '미국',
  톨허스트: '미국',
  '오스틴 딘': '미국',
  오스틴: '미국',
  '라클란 웰스': '호주',
  웰스: '호주',
  '트리스탄 벡': '미국',
  벡: '미국',
  '존 케네디': '호주',
  케네디: '호주',
  // 한화
  '윌켈 에르난데스': '베네수엘라',
  에르난데스: '베네수엘라',
  '오웬 화이트': '미국',
  페라자: '베네수엘라',
  '요나단 페라자': '베네수엘라',
  왕옌청: '대만',
  '트로이 왓슨': '미국',
  왓슨: '미국',
  '제시 숄튼스': '미국',
  숄튼스: '미국',
  // SSG
  '미치 화이트': '미국',
  화이트: '미국',
  '앤서니 베니지아노': '미국',
  베니지아노: '미국',
  '기예르모 에레디아': '쿠바',
  에레디아: '쿠바',
  '다케다 쇼타': '일본',
  다케다: '일본',
  타케다: '일본',
  '페드로 아빌라': '베네수엘라',
  아빌라: '베네수엘라',
  '라이언 리차드슨': '미국',
  리차드슨: '미국',
  '리스 하인즈': '미국',
  하인즈: '미국',
  '이와시타 다이키': '일본',
  이와시타: '일본',
  // 삼성
  '아리엘 후라도': '파나마',
  후라도: '파나마',
  '잭 오러클린': '호주',
  오러클린: '호주',
  '맷 매닝': '미국',
  매닝: '미국',
  '르윈 디아즈': '도미니카공화국',
  디아즈: '도미니카공화국',
  '미야지 유라': '일본',
  미야지: '일본',
  // NC
  '라일리 톰슨': '미국',
  라일리: '미국',
  '커티스 테일러': '캐나다',
  테일러: '캐나다',
  '맷 데이비슨': '미국',
  데이비슨: '미국',
  '도다 나쓰키': '일본',
  토다: '일본',
  // KT
  '맷 사우어': '미국',
  사우어: '미국',
  '케일럽 보쉴리': '미국',
  보쉴리: '미국',
  '샘 힐리어드': '미국',
  힐리어드: '미국',
  '스기모토 고키': '일본',
  '스기모토 코우키': '일본',
  스기모토: '일본',
  '데이비스 대니엘': '미국',
  대니엘: '미국',
  '루이스 소프': '호주',
  소프: '호주',
  // 롯데
  '엘빈 로드리게스': '도미니카공화국',
  로드리게스: '도미니카공화국',
  '제러미 비슬리': '미국',
  비슬리: '미국',
  '빅터 레이예스': '베네수엘라',
  레이예스: '베네수엘라',
  '교야마 마사야': '일본',
  교야마: '일본',
  쿄야마: '일본',
  '이이무라 쇼타': '일본',
  이이무라: '일본',
  // KIA
  '제임스 네일': '미국',
  네일: '미국',
  '애덤 올러': '미국',
  올러: '미국',
  '해럴드 카스트로': '베네수엘라',
  카스트로: '베네수엘라',
  '제리드 데일': '호주',
  데일: '호주',
  '시라카와 케이쇼': '일본',
  시라카와: '일본',
  // 두산
  '잭 로그': '미국',
  잭로그: '미국',
  '크리스 플렉센': '미국',
  플렉센: '미국',
  '다즈 카메론': '미국',
  카메론: '미국',
  '다무라 이치로': '일본',
  다무라: '일본',
  타무라: '일본',
  '호세 수아레즈': '베네수엘라',
  수아레즈: '베네수엘라',
  '타카다 타쿠토': '일본',
  타카다: '일본',
  // 키움
  '라울 알칸타라': '도미니카공화국',
  알칸타라: '도미니카공화국',
  '네이선 와일스': '미국',
  와일스: '미국',
  '트렌턴 브룩스': '미국',
  브룩스: '미국',
  '가나쿠보 유토': '일본',
  유토: '일본',
  '케스턴 히우라': '미국',
  히우라: '미국',
  '후쿠타니 코지': '일본',
  후쿠타니: '일본',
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
  '요니 치리노스': 'MLB 마이애미 말린스 · AAA 잭슨빌 점보슈림프',
  치리노스: 'MLB 마이애미 말린스 · AAA 잭슨빌 점보슈림프',
  '앤더스 톨허스트': 'AAA 버팔로 바이슨스 (토론토 산하)',
  톨허스트: 'AAA 버팔로 바이슨스 (토론토 산하)',
  '오스틴 딘': 'MLB 샌프란시스코 자이언츠 · AAA 새크라멘토',
  오스틴: 'MLB 샌프란시스코 자이언츠 · AAA 새크라멘토',
  '라클란 웰스': 'ABL 멜버른 에이시스 · AA 위치타 (미네소타 산하)',
  웰스: 'ABL 멜버른 에이시스 · AA 위치타 (미네소타 산하)',
  '트리스탄 벡': 'MLB 샌프란시스코 자이언츠 · AAA 새크라멘토',
  '존 케네디': 'ABL 멜버른 에이시스 · KBO LG 트윈스',
  // 한화
  '윌켈 에르난데스': 'AAA 톨레도 머드헨스 (디트로이트 산하)',
  '오웬 화이트': 'MLB 텍사스 레인저스 · AAA 라운드록 익스프레스',
  '한화:화이트': 'MLB 텍사스 레인저스 · AAA 라운드록 익스프레스',
  페라자: 'AAA 아이오와 컵스 (시카고 컵스 산하)',
  '요나단 페라자': 'AAA 아이오와 컵스 (시카고 컵스 산하)',
  왕옌청: 'NPB 도호쿠 라쿠텐 골든이글스 (2군)',
  '트로이 왓슨': 'AAA 버팔로 바이슨스 (토론토 산하)',
  '제시 숄튼스': 'MLB 탬파베이 레이스 · MLB 시카고 화이트삭스',
  // SSG
  '미치 화이트': 'MLB 밀워키 브루어스 · AAA 내슈빌 사운즈',
  'SSG:화이트': 'MLB 밀워키 브루어스 · AAA 내슈빌 사운즈',
  화이트: 'MLB 밀워키 브루어스 · AAA 내슈빌 사운즈',
  '앤서니 베니지아노': 'MLB 마이애미 말린스 · AAA 잭슨빌 점보슈림프',
  베니지아노: 'MLB 마이애미 말린스 · AAA 잭슨빌 점보슈림프',
  '기예르모 에레디아': 'MLB 애틀랜타 브레이브스 · KBO SSG',
  에레디아: 'MLB 애틀랜타 브레이브스 · KBO SSG',
  '다케다 쇼타': 'NPB 후쿠오카 소프트뱅크 호크스',
  다케다: 'NPB 후쿠오카 소프트뱅크 호크스',
  '페드로 아빌라': 'MLB 클리블랜드 가디언스 · KBO SSG 랜더스',
  '라이언 리차드슨': 'MLB 신시내티 레즈 · MLB 밀워키 브루어스',
  '리스 하인즈': 'MLB 신시내티 레즈 · AAA 루이빌 배츠',
  '이와시타 다이키': 'NPB 치바 롯데 마린스 · 일본 독립리그 MVP',
  // 삼성
  '아리엘 후라도': 'MLB 뉴욕 메츠 · KBO 키움 히어로즈',
  후라도: 'MLB 뉴욕 메츠 · KBO 키움 히어로즈',
  '잭 오러클린': 'MLB 오클랜드 애슬레틱스 · AAA 라스베이거스',
  오러클린: 'MLB 오클랜드 애슬레틱스 · AAA 라스베이거스',
  '르윈 디아즈': 'MLB 마이애미 말린스 · LMB 멕시코시티',
  디아즈: 'MLB 마이애미 말린스 · LMB 멕시코시티',
  '미야지 유라': 'NPB 요코하마 DeNA 베이스타스 (2군)',
  미야지: 'NPB 요코하마 DeNA 베이스타스 (2군)',
  // NC
  '라일리 톰슨': 'AAA 아이오와 컵스 (시카고 컵스 산하)',
  라일리: 'AAA 아이오와 컵스 (시카고 컵스 산하)',
  '커티스 테일러': 'AAA 오마하 스톰체이서스 (캔자스시티 산하)',
  테일러: 'AAA 오마하 스톰체이서스 (캔자스시티 산하)',
  '맷 데이비슨': 'NPB 히로시마 도요 카프 · MLB 시카고 화이트삭스',
  데이비슨: 'NPB 히로시마 도요 카프 · MLB 시카고 화이트삭스',
  '도다 나쓰키': 'NPB 요미우리 자이언츠',
  토다: 'NPB 요미우리 자이언츠',
  // KT
  '맷 사우어': 'MLB 캔자스시티 로열스 · AAA 오클라호마시티',
  사우어: 'MLB 캔자스시티 로열스 · AAA 오클라호마시티',
  '케일럽 보쉴리': 'MLB 미네소타 트윈스 · AAA 세인트폴 세인츠',
  보쉴리: 'MLB 미네소타 트윈스 · AAA 세인트폴 세인츠',
  '샘 힐리어드': 'MLB 콜로라도 로키스 · AAA 앨버커키',
  힐리어드: 'MLB 콜로라도 로키스 · AAA 앨버커키',
  '스기모토 고키': 'NPB 독립리그 도쿠시마 인디고삭스',
  스기모토: 'NPB 독립리그 도쿠시마 인디고삭스',
  '데이비스 대니엘': 'MLB LA 에인절스 · KBO KT 위즈',
  '루이스 소프': 'MLB 미네소타 트윈스 · ABL 멜버른 에이시스',
  // 롯데
  '엘빈 로드리게스': 'NPB 도쿄 야쿠르트 스왈로스 · MLB 밀워키',
  로드리게스: 'NPB 도쿄 야쿠르트 스왈로스 · MLB 밀워키',
  '제러미 비슬리': 'NPB 한신 타이거스 · MLB 토론토 블루제이스',
  비슬리: 'NPB 한신 타이거스 · MLB 토론토 블루제이스',
  '빅터 레이예스': 'MLB 디트로이트 타이거스 · AAA 샬럿 나이츠',
  레이예스: 'MLB 디트로이트 타이거스 · AAA 샬럿 나이츠',
  '교야마 마사야': 'NPB 요코하마 DeNA 베이스타스',
  교야마: 'NPB 요코하마 DeNA 베이스타스',
  '이이무라 쇼타': '일본 사회인야구 · KBO 롯데 자이언츠',
  // KIA
  '제임스 네일': 'MLB 세인트루이스 카디널스 · AAA 멤피스 레드버즈',
  네일: 'MLB 세인트루이스 카디널스 · AAA 멤피스 레드버즈',
  '애덤 올러': 'MLB 마이애미 말린스 · AAA 잭슨빌 점보슈림프',
  올러: 'MLB 마이애미 말린스 · AAA 잭슨빌 점보슈림프',
  '해럴드 카스트로': 'MLB 콜로라도 로키스 · LMB 멕시코리그',
  카스트로: 'MLB 콜로라도 로키스 · LMB 멕시코리그',
  '제리드 데일': 'ABL 멜버른 에이시스 · AAA 엘파소 (샌디에이고 산하)',
  데일: 'ABL 멜버른 에이시스 · AAA 엘파소 (샌디에이고 산하)',
  '시라카와 케이쇼': '일본 독립리그 도쿠시마 · KBO SSG·두산·KIA',
  // 두산
  '잭 로그': 'MLB 로스앤젤레스 다저스 · AAA 오클라호마시티',
  잭로그: 'MLB 로스앤젤레스 다저스 · AAA 오클라호마시티',
  '크리스 플렉센': 'MLB 시카고 화이트삭스 · KBO 두산 베어스',
  플렉센: 'MLB 시카고 화이트삭스 · KBO 두산 베어스',
  '다즈 카메론': 'MLB 오클랜드 애슬레틱스 · AAA 라스베이거스',
  카메론: 'MLB 오클랜드 애슬레틱스 · AAA 라스베이거스',
  '다무라 이치로': 'NPB 사이타마 세이부 라이온즈',
  다무라: 'NPB 사이타마 세이부 라이온즈',
  '호세 수아레즈': 'MLB LA 에인절스 · MLB 애틀랜타 브레이브스',
  '타카다 타쿠토': '일본 독립리그 · KBO 두산 베어스',
  // 키움
  '라울 알칸타라': 'NPB 한신 타이거스 · KBO 두산 베어스',
  알칸타라: 'NPB 한신 타이거스 · KBO 두산 베어스',
  '네이선 와일스': 'AAA 더럼 불스 (탬파베이 산하)',
  와일스: 'AAA 더럼 불스 (탬파베이 산하)',
  '트렌턴 브룩스': 'MLB 샌프란시스코 자이언츠 · AAA 새크라멘토',
  브룩스: 'MLB 샌프란시스코 자이언츠 · AAA 새크라멘토',
  '가나쿠보 유토': 'NPB 도쿄 야쿠르트 스왈로스',
  유토: 'NPB 도쿄 야쿠르트 스왈로스',
  '케스턴 히우라': 'MLB 밀워키 브루어스 · KBO 키움 히어로즈',
  '후쿠타니 코지': 'NPB 주니치 드래곤즈 · NPB 홋카이도 닛폰햄 파이터스',
};

/**
 * 2026 KBO 타 구단 개막 주전 9인 실존 자연 포지션 + 고유 선발 수비 위치 매핑 (한 자리에 한 포지션, DH는 타 포지션 겸임 가능)
 */
export const REAL_KBO_HITTER_POSITIONS: Record<
  TeamId,
  Record<string, { position: Position; lineupPos?: Position }>
> = {
  한화: {
    문현빈: { position: 'LF', lineupPos: 'LF' },
    페라자: { position: 'RF', lineupPos: 'RF' },
    노시환: { position: '3B', lineupPos: '3B' },
    강백호: { position: 'DH', lineupPos: 'DH' },
    채은성: { position: '1B', lineupPos: '1B' },
    허인서: { position: 'C', lineupPos: 'C' },
    황영묵: { position: '2B', lineupPos: '2B' },
    이진영: { position: 'CF', lineupPos: 'CF' },
    심우준: { position: 'SS', lineupPos: 'SS' },
  },
  LG: {
    홍창기: { position: 'RF', lineupPos: 'RF' },
    문성주: { position: 'LF', lineupPos: 'LF' },
    문보경: { position: '3B', lineupPos: '3B' },
    오스틴: { position: '1B', lineupPos: '1B' },
    박동원: { position: 'C', lineupPos: 'C' },
    오지환: { position: 'SS', lineupPos: 'SS' },
    박해민: { position: 'CF', lineupPos: 'CF' },
    신민재: { position: '2B', lineupPos: '2B' },
    구본혁: { position: '3B', lineupPos: 'DH' },
  },
  두산: {
    정수빈: { position: 'CF', lineupPos: 'CF' },
    김민석: { position: 'LF', lineupPos: 'LF' },
    양의지: { position: 'C', lineupPos: 'C' },
    양석환: { position: '1B', lineupPos: '1B' },
    카메론: { position: 'RF', lineupPos: 'RF' },
    강승호: { position: '2B', lineupPos: '2B' },
    박찬호: { position: 'SS', lineupPos: 'SS' },
    오명진: { position: '3B', lineupPos: '3B' },
    조수행: { position: 'LF', lineupPos: 'DH' },
  },
  KT: {
    배정대: { position: 'CF', lineupPos: 'CF' },
    김현수: { position: 'DH', lineupPos: 'DH' },
    안현민: { position: 'RF', lineupPos: 'RF' },
    장성우: { position: 'C', lineupPos: 'C' },
    허경민: { position: '3B', lineupPos: '3B' },
    힐리어드: { position: 'LF', lineupPos: 'LF' },
    김상수: { position: 'SS', lineupPos: 'SS' },
    오윤석: { position: '2B', lineupPos: '2B' },
    최원준: { position: 'LF', lineupPos: 'LF' },
    최지만: { position: '1B', lineupPos: '1B' },
  },
  키움: {
    이주형: { position: 'CF', lineupPos: 'CF' },
    김태진: { position: 'SS', lineupPos: 'SS' },
    브룩스: { position: '1B', lineupPos: '1B' },
    최주환: { position: '3B', lineupPos: '3B' },
    임지열: { position: 'LF', lineupPos: 'DH' },
    이형종: { position: 'RF', lineupPos: 'RF' },
    김건희: { position: 'C', lineupPos: 'C' },
    안치홍: { position: '2B', lineupPos: '2B' },
    박수종: { position: 'LF', lineupPos: 'LF' },
  },
  SSG: {
    최지훈: { position: 'CF', lineupPos: 'CF' },
    박성한: { position: 'SS', lineupPos: 'SS' },
    최정: { position: '3B', lineupPos: '3B' },
    구자욱: { position: 'LF', lineupPos: 'LF' },
    '리스 하인즈': { position: 'RF', lineupPos: 'RF' },
    에레디아: { position: 'LF', lineupPos: 'LF' },
    김재환: { position: 'DH', lineupPos: 'DH' },
    고명준: { position: '1B', lineupPos: '1B' },
    오태곤: { position: 'RF', lineupPos: 'RF' },
    조형우: { position: 'C', lineupPos: 'C' },
    정준재: { position: '2B', lineupPos: '2B' },
  },
  NC: {
    박민우: { position: '2B', lineupPos: '2B' },
    김주원: { position: 'SS', lineupPos: 'SS' },
    박건우: { position: 'RF', lineupPos: 'RF' },
    데이비슨: { position: '1B', lineupPos: '1B' },
    권희동: { position: 'LF', lineupPos: 'LF' },
    김휘집: { position: '3B', lineupPos: '3B' },
    서호철: { position: '3B', lineupPos: 'DH' },
    김형준: { position: 'C', lineupPos: 'C' },
    천재환: { position: 'CF', lineupPos: 'CF' },
  },
  KIA: {
    김도영: { position: '3B', lineupPos: '3B' },
    김선빈: { position: '2B', lineupPos: '2B' },
    나성범: { position: 'RF', lineupPos: 'RF' },
    김호령: { position: 'CF', lineupPos: 'CF' },
    카스트로: { position: '1B', lineupPos: '1B' },
    오선우: { position: 'LF', lineupPos: 'LF' },
    변우혁: { position: '1B', lineupPos: '1B' },
    한준수: { position: 'C', lineupPos: 'C' },
    윤도현: { position: '2B', lineupPos: 'DH' },
  },
  삼성: {
    김지찬: { position: 'CF', lineupPos: 'CF' },
    구자욱: { position: 'LF', lineupPos: 'LF' },
    디아즈: { position: '1B', lineupPos: '1B' },
    최형우: { position: 'DH', lineupPos: 'DH' },
    김영웅: { position: '3B', lineupPos: '3B' },
    이재현: { position: 'SS', lineupPos: 'SS' },
    강민호: { position: 'C', lineupPos: 'C' },
    류지혁: { position: '2B', lineupPos: '2B' },
    김성윤: { position: 'RF', lineupPos: 'RF' },
  },
  롯데: {
    황성빈: { position: 'CF', lineupPos: 'CF' },
    윤동희: { position: 'RF', lineupPos: 'RF' },
    레이예스: { position: 'LF', lineupPos: 'LF' },
    전준우: { position: 'DH', lineupPos: 'DH' },
    손호영: { position: '3B', lineupPos: '3B' },
    전민재: { position: 'SS', lineupPos: 'SS' },
    유강남: { position: 'C', lineupPos: 'C' },
    한태양: { position: '2B', lineupPos: '2B' },
    장두성: { position: 'CF', lineupPos: 'DH' },
  },
  신생: {},
};

/**
 * 아시안게임 금메달 / 올림픽 메달 등으로 병역 특례 면제를 받은 현역 국내 선수 명단
 */
export const REAL_MILITARY_EXEMPT_PLAYERS = new Set<string>([
  '류현진',
  '문동주',
  '노시환',
  '강백호',
  '박해민',
  '오지환',
  '문보경',
  '곽빈',
  '김현수',
  '박영현',
  '최지훈',
  '박성한',
  '최정',
  '박민우',
  '김주원',
  '김형준',
  '박건우',
  '양현종',
  '나성범',
  '최지민',
  '정해영',
  '김지찬',
  '구자욱',
  '강민호',
  '원태인',
  '윤동희',
  '박세웅',
  '양의지',
  '허경민',
  '정수빈',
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
    playerName: '이승엽',
    teamId: '삼성',
    uniformNumber: 36,
    role: '타자',
    activeYears: '1995-2017',
    retiredYear: 2017,
    careerSummary: 'KBO 정규시즌 MVP 5회 · 단일시즌 56홈런 · 한국시리즈 우승 4회',
    notableStats: '1,906경기 타율 .302 · 2,156안타 · 467홈런 · 1,498타점 · 1,355득점',
  },
  {
    playerName: '이대호',
    teamId: '롯데',
    uniformNumber: 10,
    role: '타자',
    activeYears: '2001-2022',
    retiredYear: 2022,
    careerSummary: '2010 KBO 타격 7관왕 · MVP · 골든글러브 7회 · 롯데 프랜차이즈 스타',
    notableStats: '1,971경기 타율 .309 · 2,199안타 · 374홈런 · 1,425타점',
  },
  {
    playerName: '최동원',
    teamId: '롯데',
    uniformNumber: 11,
    role: '투수',
    activeYears: '1983-1990',
    retiredYear: 2011,
    careerSummary: '1984 한국시리즈 홀로 4승 · 정규시즌 MVP · KBO 최동원상 제정',
    notableStats: '248경기 103승 74패 26세이브 · 평균자책점 2.46 · 1,019탈삼진 · 1,414⅔이닝',
  },
  {
    playerName: '선동열',
    teamId: 'KIA',
    uniformNumber: 18,
    role: '투수',
    activeYears: '1985-1995',
    retiredYear: 1996,
    careerSummary: '무등산 폭격기 · KBO MVP 3회 · 평균자책점 1위 8회 · 통산 ERA 1.20',
    notableStats: '367경기 146승 40패 132세이브 · 평균자책점 1.20 · 1,698탈삼진 · 1,647이닝',
  },
  {
    playerName: '이종범',
    teamId: 'KIA',
    uniformNumber: 7,
    role: '타자',
    activeYears: '1993-2012',
    retiredYear: 2012,
    careerSummary: '바람의 아들 · 1994 시즌 타율 .393 / 84도루 · KBO MVP · KS MVP 2회',
    notableStats: '1,706경기 타율 .297 · 1,797안타 · 194홈런 · 510도루 · 1,100득점',
  },
  {
    playerName: '송진우',
    teamId: '한화',
    uniformNumber: 21,
    role: '투수',
    activeYears: '1989-2009',
    retiredYear: 2009,
    careerSummary: 'KBO 최초 200승 · 3,000이닝 달성 · 역대 통산 최다승(210승) · 최다이닝',
    notableStats: '672경기 210승 153패 103세이브 · 평균자책점 3.51 · 2,048탈삼진 · 3,003이닝',
  },
  {
    playerName: '장종훈',
    teamId: '한화',
    uniformNumber: 35,
    role: '타자',
    activeYears: '1987-2005',
    retiredYear: 2005,
    careerSummary: '연습생 신화 · KBO 최초 40홈런(1992) · MVP 2회 · 홈런왕 3연패',
    notableStats: '1,950경기 타율 .281 · 1,771안타 · 340홈런 · 1,145타점',
  },
  {
    playerName: '정민철',
    teamId: '한화',
    uniformNumber: 23,
    role: '투수',
    activeYears: '1992-2009',
    retiredYear: 2009,
    careerSummary: '1999 한국시리즈 우승 에이스 · KBO 노히트노런 달성 · 통산 161승',
    notableStats: '393경기 161승 128패 10세이브 · 평균자책점 3.51 · 1,661탈삼진 · 2,394⅔이닝',
  },
  {
    playerName: '김태균',
    teamId: '한화',
    uniformNumber: 52,
    role: '타자',
    activeYears: '2001-2020',
    retiredYear: 2021,
    careerSummary: '2001 신인왕 · 2008 홈런왕 · 86경기 연속 출루 KBO 신기록',
    notableStats: '2,015경기 타율 .320 · 2,209안타 · 311홈런 · 1,358타점 · 출루율 .421',
  },
  {
    playerName: '박용택',
    teamId: 'LG',
    uniformNumber: 33,
    role: '타자',
    activeYears: '2002-2020',
    retiredYear: 2022,
    careerSummary: 'LG 원클럽맨 · 2009 타격왕 · 골든글러브 4회 · KBO 최초 2,500안타',
    notableStats: '2,237경기 타율 .308 · 2,504안타 · 213홈런 · 1,192타점 · 313도루',
  },
  {
    playerName: '이병규',
    teamId: 'LG',
    uniformNumber: 9,
    role: '타자',
    activeYears: '1997-2016',
    retiredYear: 2017,
    careerSummary: '적토마 · 1997 신인왕 · 타격왕 2회 · 최다안타 4회 · 골든글러브 7회',
    notableStats: '1,741경기 타율 .311 · 2,043안타 · 161홈런 · 972타점',
  },
  {
    playerName: '김용수',
    teamId: 'LG',
    uniformNumber: 41,
    role: '투수',
    activeYears: '1985-2000',
    retiredYear: 1999,
    careerSummary: '노송 · 1990/1994 한국시리즈 MVP 2회 · KBO 최초 100승-200세이브',
    notableStats: '613경기 126승 89패 227세이브 · 평균자책점 2.98 · 1,146탈삼진',
  },
  {
    playerName: '양준혁',
    teamId: '삼성',
    uniformNumber: 10,
    role: '타자',
    activeYears: '1993-2010',
    retiredYear: 2010,
    careerSummary: '양신 · 1993 신인왕 · 타격왕 4회 · 골든글러브 8회 · 만세타법 레전드',
    notableStats: '2,135경기 타율 .316 · 2,318안타 · 351홈런 · 1,389타점 · 1,278볼넷',
  },
  {
    playerName: '이만수',
    teamId: '삼성',
    uniformNumber: 22,
    role: '타자',
    activeYears: '1982-1997',
    retiredYear: 2003,
    careerSummary: '헐크 · KBO 1호 홈런 · 1984 트리플크라운 & MVP · 골든글러브 5회',
    notableStats: '1,449경기 타율 .296 · 1,276안타 · 252홈런 · 861타점',
  },
  {
    playerName: '박경완',
    teamId: 'SSG',
    uniformNumber: 26,
    role: '타자',
    activeYears: '1991-2013',
    retiredYear: 2014,
    careerSummary: '포수 최초 40홈런 & 2000 MVP · 4연타석 홈런 · 한국시리즈 우승 4회',
    notableStats: '2,043경기 타율 .249 · 1,480안타 · 314홈런 · 995타점',
  },
  {
    playerName: '박철순',
    teamId: '두산',
    uniformNumber: 21,
    role: '투수',
    activeYears: '1982-1996',
    retiredYear: 2002,
    careerSummary: '불사조 · 1982 원년 22연승 & MVP · 한국시리즈 우승 에이스',
    notableStats: '231경기 76승 53패 20세이브 · 평균자책점 2.95 · 635탈삼진',
  },
  {
    playerName: '김영신',
    teamId: '두산',
    uniformNumber: 54,
    role: '타자',
    activeYears: '1985-1986',
    retiredYear: 1986,
    careerSummary: 'KBO 역대 최초 영구결번(1986) · OB 베어스 유망주 포수 기림',
    notableStats: '1985 신인 1차지명 포수 · 구단 및 KBO 리그 최초 영구결번(#54)',
  },
  {
    playerName: '오승환',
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
  류현진: { type: '드래프트', draftYear: 2006, draftRound: 1, draftPick: 2, label: '2006 2차 1R 전체 2번' },
  문동주: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 1, label: '2022 1차지명 (한화)' },
  김서현: { type: '드래프트', draftYear: 2023, draftRound: 1, draftPick: 1, label: '2023 1R 전체 1번' },
  황준서: { type: '드래프트', draftYear: 2024, draftRound: 1, draftPick: 1, label: '2024 1R 전체 1번' },
  정우주: { type: '드래프트', draftYear: 2025, draftRound: 1, draftPick: 2, label: '2025 1R 전체 2번' },
  노시환: { type: '드래프트', draftYear: 2019, draftRound: 1, draftPick: 3, label: '2019 2차 1R 전체 3번' },
  강백호: { type: '드래프트', draftYear: 2018, draftRound: 1, draftPick: 1, label: '2018 2차 1R 전체 1번' },
  문현빈: { type: '드래프트', draftYear: 2023, draftRound: 2, draftPick: 11, label: '2023 2R 전체 11번' },
  허인서: { type: '드래프트', draftYear: 2022, draftRound: 2, draftPick: 11, label: '2022 2차 2R 전체 11번' },
  채은성: { type: '육성선수', draftYear: 2009, wasDevelopmental: true, label: '2009 육성선수 입단 → 정식 전환' },
  황영묵: { type: '드래프트', draftYear: 2024, draftRound: 4, draftPick: 31, label: '2024 4R 전체 31번' },
  김도영: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 1, label: '2022 1차지명 (KIA)' },
  양현종: { type: '드래프트', draftYear: 2007, draftRound: 1, draftPick: 1, label: '2007 2차 1R 전체 1번' },
  이의리: { type: '드래프트', draftYear: 2021, draftRound: 1, draftPick: 1, label: '2021 1차지명 (KIA)' },
  정해영: { type: '드래프트', draftYear: 2020, draftRound: 1, draftPick: 1, label: '2020 1차지명 (KIA)' },
  나성범: { type: '드래프트', draftYear: 2012, draftRound: 2, draftPick: 10, label: '2012 2R 전체 10번' },
  오지환: { type: '드래프트', draftYear: 2009, draftRound: 1, draftPick: 1, label: '2009 1차지명 (LG)' },
  홍창기: { type: '드래프트', draftYear: 2016, draftRound: 3, draftPick: 27, label: '2016 2차 3R 전체 27번' },
  문보경: { type: '드래프트', draftYear: 2019, draftRound: 3, draftPick: 25, label: '2019 2차 3R 전체 25번' },
  임찬규: { type: '드래프트', draftYear: 2011, draftRound: 1, draftPick: 2, label: '2011 1R 전체 2번' },
  김진성: { type: '드래프트', draftYear: 2004, draftRound: 6, draftPick: 42, label: '2004 2차 6R 전체 42번' },
  김영우: { type: '드래프트', draftYear: 2025, draftRound: 1, draftPick: 10, label: '2025 1R 전체 10번' },
  신민재: { type: '육성선수', draftYear: 2015, wasDevelopmental: true, label: '2015 육성선수 입단 → 정식 전환' },
  양의지: { type: '드래프트', draftYear: 2006, draftRound: 8, draftPick: 59, label: '2006 2차 8R 전체 59번' },
  곽빈: { type: '드래프트', draftYear: 2018, draftRound: 1, draftPick: 1, label: '2018 1차지명 (두산)' },
  김택연: { type: '드래프트', draftYear: 2024, draftRound: 1, draftPick: 2, label: '2024 1R 전체 2번' },
  정수빈: { type: '드래프트', draftYear: 2009, draftRound: 5, draftPick: 39, label: '2009 2차 5R 전체 39번' },
  최정: { type: '드래프트', draftYear: 2005, draftRound: 1, draftPick: 1, label: '2005 1차지명 (SK/SSG)' },
  김재환: { type: '드래프트', draftYear: 2008, draftRound: 1, draftPick: 4, label: '2008 2차 1R 전체 4번' },
  조병현: { type: '드래프트', draftYear: 2021, draftRound: 3, draftPick: 28, label: '2021 2차 3R 전체 28번' },
  최지훈: { type: '드래프트', draftYear: 2020, draftRound: 3, draftPick: 30, label: '2020 2차 3R 전체 30번' },
  구자욱: { type: '드래프트', draftYear: 2012, draftRound: 2, draftPick: 12, label: '2012 2R 전체 12번' },
  최형우: { type: '드래프트', draftYear: 2002, draftRound: 6, draftPick: 48, label: '2002 2차 6R 전체 48번' },
  강민호: { type: '드래프트', draftYear: 2004, draftRound: 3, draftPick: 17, label: '2004 2차 3R 전체 17번' },
  김영웅: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 3, label: '2022 2차 1R 전체 3번' },
  배찬승: { type: '드래프트', draftYear: 2025, draftRound: 1, draftPick: 3, label: '2025 1R 전체 3번' },
  이재현: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 1, label: '2022 1차지명 (삼성)' },
  박민우: { type: '드래프트', draftYear: 2012, draftRound: 1, draftPick: 9, label: '2012 1R 전체 9번' },
  구창모: { type: '드래프트', draftYear: 2015, draftRound: 1, draftPick: 3, label: '2015 2차 1R 전체 3번' },
  김주원: { type: '드래프트', draftYear: 2021, draftRound: 1, draftPick: 6, label: '2021 2차 1R 전체 6번' },
  소형준: { type: '드래프트', draftYear: 2020, draftRound: 1, draftPick: 1, label: '2020 1차지명 (KT)' },
  박영현: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 1, label: '2022 1차지명 (KT)' },
  김현수: { type: '육성선수', draftYear: 2006, wasDevelopmental: true, label: '2006 육성선수 입단 → 정식 전환' },
  안현민: { type: '드래프트', draftYear: 2022, draftRound: 4, draftPick: 38, label: '2022 2차 4R 전체 38번' },
  윤동희: { type: '드래프트', draftYear: 2022, draftRound: 3, draftPick: 24, label: '2022 2차 3R 전체 24번' },
  박세웅: { type: '드래프트', draftYear: 2014, draftRound: 1, draftPick: 1, label: '2014 1차지명 (KT)' },
  전준우: { type: '드래프트', draftYear: 2008, draftRound: 2, draftPick: 15, label: '2008 2차 2R 전체 15번' },
  정현우: { type: '드래프트', draftYear: 2025, draftRound: 1, draftPick: 1, label: '2025 1R 전체 1번' },
  이주형: { type: '드래프트', draftYear: 2020, draftRound: 2, draftPick: 13, label: '2020 2차 2R 전체 13번' },
  손아섭: { type: '드래프트', draftYear: 2007, draftRound: 4, draftPick: 29, label: '2007 2차 4R 전체 29번' },
  정준재: { type: '드래프트', draftYear: 2024, draftRound: 5, draftPick: 50, label: '2024 5R 전체 50번 (대졸)' },
  이로운: { type: '드래프트', draftYear: 2023, draftRound: 1, draftPick: 5, label: '2023 1R 전체 5번' },
  조형우: { type: '드래프트', draftYear: 2021, draftRound: 1, draftPick: 8, label: '2021 2차 1R 전체 8번' },
  고명준: { type: '드래프트', draftYear: 2021, draftRound: 2, draftPick: 18, label: '2021 2차 2R 전체 18번' },
  김건우: { type: '드래프트', draftYear: 2021, draftRound: 1, draftPick: 1, label: '2021 1차지명 (SSG)' },
  원태인: { type: '드래프트', draftYear: 2019, draftRound: 1, draftPick: 1, label: '2019 1차지명 (삼성)' },
  김지찬: { type: '드래프트', draftYear: 2020, draftRound: 2, draftPick: 15, label: '2020 2차 2R 전체 15번' },
  김휘집: { type: '드래프트', draftYear: 2021, draftRound: 1, draftPick: 9, label: '2021 2차 1R 전체 9번' },
  한태양: { type: '드래프트', draftYear: 2022, draftRound: 6, draftPick: 54, label: '2022 2차 6R 전체 54번' },
  이민석: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 1, label: '2022 1차지명 (롯데)' },
  윤도현: { type: '드래프트', draftYear: 2022, draftRound: 2, draftPick: 15, label: '2022 2차 2R 전체 15번' },
  최지민: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 5, label: '2022 2차 1R 전체 5번' },
  김민석: { type: '드래프트', draftYear: 2023, draftRound: 1, draftPick: 3, label: '2023 1R 전체 3번' },
  오명진: { type: '드래프트', draftYear: 2020, draftRound: 6, draftPick: 59, label: '2020 2차 6R 전체 59번' },
  김건희: { type: '드래프트', draftYear: 2023, draftRound: 1, draftPick: 6, label: '2023 1R 전체 6번' },
  전준표: { type: '드래프트', draftYear: 2024, draftRound: 1, draftPick: 8, label: '2024 1R 전체 8번' },
  안우진: { type: '드래프트', draftYear: 2018, draftRound: 1, draftPick: 1, label: '2018 1차지명 (키움)' },
  박성한: { type: '드래프트', draftYear: 2017, draftRound: 2, draftPick: 16, label: '2017 2차 2R 전체 16번' },
};

/**
 * 2026 시즌 개막 시점 기준 KBO 실존 선수 1군 인정 등록 시즌 수 (현실 데뷔 연도·군복무·1군 등록일수 반영)
 * KBO 규약상 포스팅 시스템은 1군 등록일수 7시즌(시즌당 145일 = 1,015일) 충족 + 구단 동의 필수
 */
export const REAL_KBO_2026_SERVICE_YEARS: Record<string, number> = {
  // 2025 입단 (2026 개막 시점 1시즌)
  김영우: 1,
  배찬승: 1,
  정현우: 1,
  정우주: 1,
  김태형: 1,
  이율예: 1,
  박준순: 1,
  박재현: 1,
  어준서: 1,
  // 2024 입단 (2026 개막 시점 1~2시즌)
  김택연: 2,
  전준표: 2,
  정준재: 2,
  황준서: 2,
  황영묵: 2,
  원상현: 2,
  조대현: 1,
  전미르: 1,
  육선엽: 1,
  // 2023 입단 (2026 개막 시점 2~3시즌)
  김서현: 3,
  문현빈: 3,
  이로운: 3,
  김민석: 3,
  윤영철: 3,
  송영진: 3,
  박명근: 3,
  김건희: 2,
  김동헌: 2,
  이호성: 2,
  // 2022 입단 (2026 개막 시점 1~4시즌)
  김도영: 4,
  문동주: 4,
  박영현: 4,
  윤동희: 4,
  이재현: 4,
  최지민: 4,
  김영웅: 3,
  안현민: 1,
  한태양: 2,
  이민석: 2,
  윤도현: 1,
  황동하: 2,
  허인서: 2,
  김유성: 2,
  // 2021 입단 (2026 개막 시점 2~5시즌)
  김주원: 5,
  김휘집: 5,
  이의리: 4,
  이승현: 4,
  김진욱: 4,
  최승용: 4,
  조병현: 3,
  조형우: 3,
  고명준: 3,
  김건우: 2,
  장재영: 3,
  손성빈: 3,
  김기중: 3,
  우강훈: 2,
  이영빈: 3,
  김현준: 4,
  // 2020 입단 (2026 개막 시점 2~6시즌)
  정해영: 6,
  김지찬: 6,
  최지훈: 6,
  소형준: 5,
  최준용: 5,
  이주형: 3,
  오명진: 2,
  강현우: 3,
  한승주: 3,
  임종찬: 3,
  황동재: 3,
  박시후: 2,
  박시원: 2,
  최지강: 3,
  // 2019 입단 (2026 개막 시점 2~7시즌)
  노시환: 7,
  원태인: 7,
  김영규: 6,
  문보경: 5,
  송명기: 5,
  변우혁: 4,
  김윤수: 4,
  손동현: 4,
  송찬의: 3,
  김대한: 3,
  김기훈: 3,
  홍종표: 3,
  김도환: 3,
  김창평: 3,
  김동혁: 3,
  원성준: 2,
  서동욱: 2,
  // 2017~2018 입단 및 주요 주축
  강백호: 8,
  곽빈: 7,
  박성한: 7,
  안우진: 6,
  정은원: 6,
  신민재: 6,
  홍창기: 8,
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
  최정: { seasons: 22, G: 2459, AB: 8487, H: 2430, HR: 538, RBI: 1681, R: 1560, BB: 1125, SB: 182 },
  최형우: { seasons: 20, G: 2451, AB: 8837, H: 2734, HR: 437, RBI: 1843, R: 1426, BB: 1266, SB: 30 },
  손아섭: { seasons: 20, G: 2223, AB: 8362, H: 2655, HR: 183, RBI: 1101, R: 1417, BB: 978, SB: 232 },
  김현수: { seasons: 18, G: 2081, AB: 7632, H: 2394, HR: 249, RBI: 1445, R: 1207, BB: 1030, SB: 63 },
  강민호: { seasons: 23, G: 2607, AB: 8335, H: 2303, HR: 363, RBI: 1371, R: 1043, BB: 875, SB: 34 },
  박해민: { seasons: 14, G: 1816, AB: 6469, H: 1839, HR: 65, RBI: 678, R: 1115, BB: 660, SB: 502 },
  양의지: { seasons: 18, G: 1832, AB: 6053, H: 1861, HR: 262, RBI: 1106, R: 878, BB: 730, SB: 45 },
  전준우: { seasons: 17, G: 1720, AB: 6412, H: 1924, HR: 213, RBI: 970, R: 1054, BB: 580, SB: 139 },
  나성범: { seasons: 13, G: 1383, AB: 5392, H: 1682, HR: 272, RBI: 1072, R: 991, BB: 538, SB: 100 },
  구자욱: { seasons: 11, G: 1210, AB: 4722, H: 1495, HR: 167, RBI: 786, R: 879, BB: 470, SB: 140 },
  오지환: { seasons: 17, G: 1858, AB: 6332, H: 1676, HR: 164, RBI: 866, R: 978, BB: 740, SB: 273 },
  박민우: { seasons: 13, G: 1283, AB: 4738, H: 1515, HR: 39, RBI: 492, R: 861, BB: 525, SB: 275 },
  박건우: { seasons: 14, G: 1256, AB: 4480, H: 1463, HR: 123, RBI: 678, R: 742, BB: 432, SB: 96 },
  김선빈: { seasons: 17, G: 1625, AB: 5402, H: 1648, HR: 41, RBI: 621, R: 748, BB: 589, SB: 151 },
  김재환: { seasons: 15, G: 1380, AB: 4784, H: 1353, HR: 263, RBI: 932, R: 794, BB: 696, SB: 38 },
  강백호: { seasons: 8, G: 802, AB: 3001, H: 922, HR: 121, RBI: 504, R: 499, BB: 390, SB: 38 },
  노시환: { seasons: 7, G: 694, AB: 2498, H: 656, HR: 92, RBI: 389, R: 344, BB: 312, SB: 20 },
  채은성: { seasons: 12, G: 1268, AB: 4496, H: 1312, HR: 139, RBI: 762, R: 584, BB: 356, SB: 39 },
  허경민: { seasons: 14, G: 1548, AB: 5094, H: 1483, HR: 60, RBI: 636, R: 765, BB: 410, SB: 125 },
  정수빈: { seasons: 17, G: 1697, AB: 5471, H: 1532, HR: 36, RBI: 546, R: 922, BB: 551, SB: 332 },
  홍창기: { seasons: 8, G: 716, AB: 2545, H: 797, HR: 19, RBI: 265, R: 498, BB: 478, SB: 78 },
  김도영: { seasons: 4, G: 365, AB: 1390, H: 433, HR: 48, RBI: 175, R: 252, BB: 142, SB: 78 },
  오스틴: { seasons: 3, G: 279, AB: 1047, H: 331, HR: 55, RBI: 227, R: 186, BB: 114, SB: 19 },
  에레디아: { seasons: 3, G: 258, AB: 1014, H: 348, HR: 33, RBI: 194, R: 158, BB: 64, SB: 16 },
  // 투수 레전드 & 주축 (2026 시즌 종료 KBO 공식 기록 반영)
  양현종: { seasons: 20, G: 569, outs: 8344, W: 198, L: 133, SV: 0, HLD: 9, SO: 2270, ER: 1211, BB: 1049, H: 2758 },
  김진성: { seasons: 14, G: 819, outs: 2434, W: 58, L: 44, SV: 41, HLD: 178, SO: 796, ER: 372, BB: 279, H: 726 },
  류현진: { seasons: 9, G: 218, outs: 4281, W: 108, L: 60, SV: 1, HLD: 0, SO: 1373, ER: 465, BB: 407, H: 1272 },
  노경은: { seasons: 20, G: 556, outs: 4168, W: 86, L: 95, SV: 10, HLD: 86, SO: 1061, ER: 749, BB: 619, H: 1439 },
  임찬규: { seasons: 14, G: 325, outs: 3628, W: 75, L: 78, SV: 8, HLD: 6, SO: 992, ER: 615, BB: 536, H: 1219 },
  박세웅: { seasons: 11, G: 250, outs: 3783, W: 70, L: 78, SV: 0, HLD: 1, SO: 1046, ER: 651, BB: 472, H: 1301 },
  김재윤: { seasons: 11, G: 546, outs: 1647, W: 48, L: 41, SV: 180, HLD: 42, SO: 605, ER: 220, BB: 187, H: 511 },
  김원중: { seasons: 11, G: 381, outs: 1545, W: 39, L: 49, SV: 132, HLD: 4, SO: 543, ER: 295, BB: 263, H: 525 },
  정해영: { seasons: 6, G: 271, outs: 849, W: 18, L: 20, SV: 121, HLD: 13, SO: 240, ER: 89, BB: 91, H: 264 },
  곽빈: { seasons: 7, G: 127, outs: 1898, W: 42, L: 34, SV: 0, HLD: 4, SO: 552, ER: 274, BB: 306, H: 558 },
  문동주: { seasons: 4, G: 57, outs: 774, W: 16, L: 18, SV: 0, HLD: 2, SO: 227, ER: 125, BB: 105, H: 252 },
  최원태: { seasons: 11, G: 217, outs: 3403, W: 78, L: 58, SV: 0, HLD: 0, SO: 822, ER: 549, BB: 381, H: 1210 },
  구창모: { seasons: 9, G: 174, outs: 2041, W: 47, L: 37, SV: 0, HLD: 4, SO: 688, ER: 278, BB: 280, H: 606 },
  소형준: { seasons: 5, G: 81, outs: 1353, W: 34, L: 19, SV: 0, HLD: 0, SO: 325, ER: 175, BB: 145, H: 460 },
  엄상백: { seasons: 10, G: 305, outs: 2292, W: 45, L: 44, SV: 3, HLD: 28, SO: 683, ER: 409, BB: 281, H: 784 },
};

function simpleHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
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
  // 2027 신규 드래프트 신인(해외복귀 최지만 제외) 및 가상·신규 신인은 베테랑 동명이인의 통산 기록 오상속·임의 연차 생성을 원천 차단
  const isFreshDraftRookie =
    ((player.id.startsWith('D2027-') || (player.acquisitionInfo?.draftYear !== undefined && player.acquisitionInfo.draftYear >= 2027)) &&
      player.name !== '최지만') ||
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
    let h = 2166136261;
    for (let i = 0; i < seedStr.length; i++) {
      h ^= seedStr.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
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
  김준태: { throws: 'R', bats: 'L' },
  박동원: { throws: 'R', bats: 'R' },
  이주헌: { throws: 'R', bats: 'R' },
  구본혁: { throws: 'R', bats: 'R' },
  문보경: { throws: 'R', bats: 'L' },
  문정빈: { throws: 'R', bats: 'R' },
  손용준: { throws: 'R', bats: 'R' },
  신민재: { throws: 'R', bats: 'L' },
  오스틴: { throws: 'R', bats: 'R' },
  오지환: { throws: 'R', bats: 'L' },
  천성호: { throws: 'R', bats: 'L' },
  문성주: { throws: 'L', bats: 'L' },
  박해민: { throws: 'R', bats: 'L' },
  송찬의: { throws: 'R', bats: 'R' },
  이재원: { throws: 'R', bats: 'R' },
  홍창기: { throws: 'R', bats: 'L' },
  이영빈: { throws: 'R', bats: 'L' },
  김범석: { throws: 'R', bats: 'R' },
  안익훈: { throws: 'L', bats: 'L' },
  최승민: { throws: 'R', bats: 'L' },
  김성진: { throws: 'R', bats: 'R' },
  최원영: { throws: 'R', bats: 'R' },
  김성우: { throws: 'R', bats: 'R' },
  박관우: { throws: 'L', bats: 'L' },
  김민수: { throws: 'R', bats: 'R' },
  김현종: { throws: 'R', bats: 'R' },
  김주성: { throws: 'R', bats: 'R' },
  함창건: { throws: 'L', bats: 'L' },
  김정율: { throws: 'R', bats: 'R' },
  추세현: { throws: 'R', bats: 'R' },
  서영준: { throws: 'R', bats: 'R' },

  // 한화 이글스
  장규현: { throws: 'R', bats: 'L' },
  최재훈: { throws: 'R', bats: 'R' },
  허인서: { throws: 'R', bats: 'R' },
  강백호: { throws: 'R', bats: 'L' },
  노시환: { throws: 'R', bats: 'R' },
  박정현: { throws: 'R', bats: 'R' },
  심우준: { throws: 'R', bats: 'R' },
  이도윤: { throws: 'R', bats: 'L' },
  채은성: { throws: 'R', bats: 'R' },
  한지윤: { throws: 'R', bats: 'R' },
  황영묵: { throws: 'R', bats: 'L' },
  김태연: { throws: 'R', bats: 'R' },
  문현빈: { throws: 'R', bats: 'L' },
  오재원: { throws: 'R', bats: 'L' },
  유민: { throws: 'R', bats: 'R' },
  이진영: { throws: 'R', bats: 'R' },
  최인호: { throws: 'L', bats: 'L' },
  페라자: { throws: 'R', bats: 'S' },
  정은원: { throws: 'R', bats: 'L' },
  이원석: { throws: 'R', bats: 'R' },
  임종찬: { throws: 'R', bats: 'L' },
  권광민: { throws: 'L', bats: 'L' },
  김인환: { throws: 'R', bats: 'L' },
  박상언: { throws: 'R', bats: 'R' },
  이상혁: { throws: 'R', bats: 'L' },
  유로결: { throws: 'R', bats: 'R' },
  배승수: { throws: 'R', bats: 'R' },
  이승현: { throws: 'R', bats: 'R' },
  정민규: { throws: 'R', bats: 'R' },
  최유빈: { throws: 'R', bats: 'L' },
  이민재: { throws: 'L', bats: 'L' },
  허관회: { throws: 'R', bats: 'R' },
  권현규: { throws: 'R', bats: 'R' },

  // KIA 타이거즈
  하주석: { throws: 'R', bats: 'L' },
  김태군: { throws: 'R', bats: 'R' },
  한준수: { throws: 'R', bats: 'L' },
  김도영: { throws: 'R', bats: 'R' },
  김선빈: { throws: 'R', bats: 'R' },
  데일: { throws: 'R', bats: 'R' },
  박상준: { throws: 'R', bats: 'L' },
  변우혁: { throws: 'R', bats: 'R' },
  오선우: { throws: 'L', bats: 'L' },
  윤도현: { throws: 'R', bats: 'R' },
  이호연: { throws: 'R', bats: 'L' },
  고종욱: { throws: 'R', bats: 'L' },
  김민규: { throws: 'R', bats: 'R' },
  김호령: { throws: 'R', bats: 'R' },
  나성범: { throws: 'L', bats: 'L' },
  박재현: { throws: 'R', bats: 'L' },
  박정우: { throws: 'L', bats: 'L' },
  카스트로: { throws: 'R', bats: 'L' },
  이창진: { throws: 'R', bats: 'R' },
  홍종표: { throws: 'R', bats: 'L' },
  김규성: { throws: 'R', bats: 'L' },
  정현창: { throws: 'R', bats: 'L' },
  소크라테스: { throws: 'L', bats: 'L' },
  주효상: { throws: 'R', bats: 'L' },
  김석환: { throws: 'R', bats: 'L' },
  황대인: { throws: 'R', bats: 'R' },
  이호민: { throws: 'R', bats: 'R' },
  노민혁: { throws: 'R', bats: 'L' },
  박민: { throws: 'R', bats: 'L' },
  최정용: { throws: 'R', bats: 'L' },
  정해원: { throws: 'R', bats: 'R' },
  한승연: { throws: 'R', bats: 'R' },

  // NC 다이노스
  손아섭: { throws: 'R', bats: 'L' },
  김형준: { throws: 'R', bats: 'R' },
  안중열: { throws: 'R', bats: 'R' },
  김주원: { throws: 'R', bats: 'S' },
  김한별: { throws: 'R', bats: 'R' },
  김휘집: { throws: 'R', bats: 'R' },
  박민우: { throws: 'R', bats: 'L' },
  서호철: { throws: 'R', bats: 'R' },
  오태양: { throws: 'R', bats: 'R' },
  최정원: { throws: 'R', bats: 'L' },
  권희동: { throws: 'R', bats: 'R' },
  박건우: { throws: 'R', bats: 'R' },
  이우성: { throws: 'R', bats: 'R' },
  천재환: { throws: 'R', bats: 'R' },
  도태훈: { throws: 'R', bats: 'L' },
  박세혁: { throws: 'R', bats: 'L' },
  박시원: { throws: 'L', bats: 'L' },
  오영수: { throws: 'R', bats: 'L' },
  박한결: { throws: 'R', bats: 'R' },
  김성욱: { throws: 'R', bats: 'R' },
  한석현: { throws: 'L', bats: 'L' },
  고준휘: { throws: 'L', bats: 'L' },
  한재환: { throws: 'R', bats: 'R' },
  신재인: { throws: 'R', bats: 'R' },
  오장한: { throws: 'R', bats: 'R' },
  김세훈: { throws: 'R', bats: 'R' },
  윤준혁: { throws: 'R', bats: 'R' },
  김정호: { throws: 'R', bats: 'R' },
  이희성: { throws: 'R', bats: 'R' },
  고승완: { throws: 'L', bats: 'L' },

  // SSG 랜더스
  이지영: { throws: 'R', bats: 'R' },
  조형우: { throws: 'R', bats: 'R' },
  고명준: { throws: 'R', bats: 'R' },
  박성한: { throws: 'R', bats: 'L' },
  석정우: { throws: 'R', bats: 'R' },
  정준재: { throws: 'R', bats: 'L' },
  최정: { throws: 'R', bats: 'R' },
  김재환: { throws: 'R', bats: 'L' },
  박지환: { throws: 'R', bats: 'R' },
  에레디아: { throws: 'L', bats: 'R' },
  오태곤: { throws: 'R', bats: 'R' },
  최지훈: { throws: 'L', bats: 'L' },
  하재훈: { throws: 'R', bats: 'R' },
  한유섬: { throws: 'L', bats: 'L' },
  전의산: { throws: 'R', bats: 'L' },
  김성현: { throws: 'R', bats: 'R' },
  안상현: { throws: 'R', bats: 'R' },
  최상민: { throws: 'L', bats: 'L' },
  홍대인: { throws: 'R', bats: 'R' },
  최준우: { throws: 'R', bats: 'L' },
  김민식: { throws: 'R', bats: 'L' },
  현원회: { throws: 'R', bats: 'R' },
  임근우: { throws: 'R', bats: 'R' },
  신범수: { throws: 'R', bats: 'L' },
  문상준: { throws: 'R', bats: 'R' },
  채현우: { throws: 'R', bats: 'R' },
  이율예: { throws: 'R', bats: 'R' },
  김태윤: { throws: 'R', bats: 'R' },
  김창평: { throws: 'R', bats: 'L' },
  이승민: { throws: 'L', bats: 'L' },
  김수윤: { throws: 'R', bats: 'R' },

  // 삼성 라이온즈
  강민호: { throws: 'R', bats: 'R' },
  김도환: { throws: 'R', bats: 'R' },
  김재성: { throws: 'R', bats: 'L' },
  김영웅: { throws: 'R', bats: 'L' },
  디아즈: { throws: 'L', bats: 'L' },
  류지혁: { throws: 'R', bats: 'L' },
  이재현: { throws: 'R', bats: 'R' },
  전병우: { throws: 'R', bats: 'R' },
  구자욱: { throws: 'R', bats: 'L' },
  김성윤: { throws: 'L', bats: 'L' },
  김지찬: { throws: 'R', bats: 'L' },
  김헌곤: { throws: 'R', bats: 'R' },
  박승규: { throws: 'R', bats: 'R' },
  윤정빈: { throws: 'R', bats: 'L' },
  이성규: { throws: 'R', bats: 'R' },
  최형우: { throws: 'R', bats: 'L' },
  김현준: { throws: 'L', bats: 'L' },
  박병호: { throws: 'R', bats: 'R' },
  이병헌: { throws: 'R', bats: 'R' },
  김태훈: { throws: 'R', bats: 'L' },
  '김태훈(타)': { throws: 'R', bats: 'L' },
  양도근: { throws: 'R', bats: 'R' },
  이창용: { throws: 'R', bats: 'R' },
  김재상: { throws: 'R', bats: 'L' },
  홍현빈: { throws: 'R', bats: 'L' },
  장승현: { throws: 'R', bats: 'R' },
  이해승: { throws: 'R', bats: 'R' },
  심재훈: { throws: 'R', bats: 'R' },
  차승준: { throws: 'R', bats: 'L' },
  박진우: { throws: 'R', bats: 'R' },
  양우현: { throws: 'R', bats: 'L' },
  함수호: { throws: 'L', bats: 'L' },
  김재혁: { throws: 'R', bats: 'R' },

  // 키움 히어로즈
  데이비슨: { throws: 'R', bats: 'R' },
  김건희: { throws: 'R', bats: 'R' },
  김재현: { throws: 'R', bats: 'R' },
  김웅빈: { throws: 'R', bats: 'L' },
  서건창: { throws: 'R', bats: 'L' },
  안치홍: { throws: 'R', bats: 'R' },
  최주환: { throws: 'R', bats: 'L' },
  박찬혁: { throws: 'R', bats: 'R' },
  브룩스: { throws: 'L', bats: 'L' },
  이주형: { throws: 'R', bats: 'L' },
  이형종: { throws: 'R', bats: 'R' },
  임병욱: { throws: 'L', bats: 'L' },
  추재현: { throws: 'L', bats: 'L' },
  송성문: { throws: 'R', bats: 'L' },
  김태진: { throws: 'R', bats: 'L' },
  이용규: { throws: 'L', bats: 'L' },
  변상권: { throws: 'R', bats: 'L' },
  고영우: { throws: 'R', bats: 'R' },
  박주홍: { throws: 'L', bats: 'L' },
  어준서: { throws: 'R', bats: 'L' },
  여동욱: { throws: 'R', bats: 'R' },
  전태현: { throws: 'R', bats: 'L' },
  박효준: { throws: 'R', bats: 'L' },
  임지열: { throws: 'R', bats: 'R' },
  원성준: { throws: 'R', bats: 'L' },
  김동헌: { throws: 'R', bats: 'R' },
  염승원: { throws: 'R', bats: 'R' },
  박수종: { throws: 'R', bats: 'R' },
  장재영: { throws: 'R', bats: 'R' },
  박성빈: { throws: 'R', bats: 'R' },
  김병휘: { throws: 'R', bats: 'R' },
  주성원: { throws: 'R', bats: 'R' },
  송지후: { throws: 'R', bats: 'R' },

  // KT 위즈
  장성우: { throws: 'R', bats: 'R' },
  조대현: { throws: 'R', bats: 'R' },
  한승택: { throws: 'R', bats: 'R' },
  권동진: { throws: 'R', bats: 'L' },
  김상수: { throws: 'R', bats: 'R' },
  류현인: { throws: 'R', bats: 'L' },
  문상철: { throws: 'R', bats: 'R' },
  오윤석: { throws: 'R', bats: 'R' },
  장준원: { throws: 'R', bats: 'R' },
  허경민: { throws: 'R', bats: 'R' },
  힐리어드: { throws: 'L', bats: 'L' },
  'KT:김민혁': { throws: 'L', bats: 'L' },
  '두산:김민혁': { throws: 'R', bats: 'R' },
  'KT:김민석': { throws: 'R', bats: 'R' },
  '두산:김민석': { throws: 'R', bats: 'L' },
  김민혁: { throws: 'L', bats: 'L' },
  김현수: { throws: 'R', bats: 'L' },
  배정대: { throws: 'R', bats: 'R' },
  안현민: { throws: 'R', bats: 'R' },
  유준규: { throws: 'R', bats: 'L' },
  이정훈: { throws: 'R', bats: 'L' },
  장진혁: { throws: 'R', bats: 'L' },
  최원준: { throws: 'R', bats: 'L' },
  최지만: { throws: 'R', bats: 'L' },
  황재균: { throws: 'R', bats: 'R' },
  오재일: { throws: 'L', bats: 'L' },
  강현우: { throws: 'R', bats: 'R' },
  로하스: { throws: 'R', bats: 'S' },
  김병준: { throws: 'R', bats: 'L' },
  안치영: { throws: 'R', bats: 'L' },
  강민성: { throws: 'R', bats: 'R' },
  이정범: { throws: 'L', bats: 'L' },
  안인산: { throws: 'R', bats: 'R' },
  최성민: { throws: 'L', bats: 'L' },
  임상우: { throws: 'R', bats: 'L' },

  // 롯데 자이언츠
  손성빈: { throws: 'R', bats: 'R' },
  유강남: { throws: 'R', bats: 'R' },
  고승민: { throws: 'R', bats: 'L' },
  김민성: { throws: 'R', bats: 'R' },
  나승엽: { throws: 'R', bats: 'L' },
  노진혁: { throws: 'R', bats: 'L' },
  박승욱: { throws: 'R', bats: 'L' },
  박찬형: { throws: 'R', bats: 'L' },
  전민재: { throws: 'R', bats: 'R' },
  한동희: { throws: 'R', bats: 'R' },
  한태양: { throws: 'R', bats: 'R' },
  레이예스: { throws: 'R', bats: 'S' },
  손호영: { throws: 'R', bats: 'R' },
  윤동희: { throws: 'R', bats: 'R' },
  장두성: { throws: 'R', bats: 'L' },
  전준우: { throws: 'R', bats: 'R' },
  황성빈: { throws: 'R', bats: 'L' },
  이호준: { throws: 'R', bats: 'L' },
  정보근: { throws: 'R', bats: 'R' },
  박재엽: { throws: 'R', bats: 'R' },
  김동현: { throws: 'R', bats: 'L' },
  김세민: { throws: 'R', bats: 'R' },
  김동혁: { throws: 'L', bats: 'L' },
  최항: { throws: 'R', bats: 'L' },
  조세진: { throws: 'R', bats: 'R' },
  신윤후: { throws: 'R', bats: 'R' },
  이서준: { throws: 'R', bats: 'R' },

  // 두산 베어스
  김기연: { throws: 'R', bats: 'R' },
  류현준: { throws: 'R', bats: 'R' },
  양의지: { throws: 'R', bats: 'R' },
  강승호: { throws: 'R', bats: 'R' },
  박준순: { throws: 'R', bats: 'R' },
  박지훈: { throws: 'R', bats: 'R' },
  박찬호: { throws: 'R', bats: 'R' },
  안재석: { throws: 'R', bats: 'L' },
  양석환: { throws: 'R', bats: 'R' },
  오명진: { throws: 'R', bats: 'L' },
  이유찬: { throws: 'R', bats: 'R' },
  김민석: { throws: 'R', bats: 'L' },
  김인태: { throws: 'L', bats: 'L' },
  전다민: { throws: 'R', bats: 'L' },
  정수빈: { throws: 'L', bats: 'L' },
  조수행: { throws: 'L', bats: 'L' },
  카메론: { throws: 'R', bats: 'R' },
  홍성호: { throws: 'R', bats: 'L' },
  김대한: { throws: 'R', bats: 'R' },
  박계범: { throws: 'R', bats: 'R' },
  여동건: { throws: 'R', bats: 'R' },
  윤준호: { throws: 'R', bats: 'R' },
  임종성: { throws: 'R', bats: 'R' },
  김동준: { throws: 'L', bats: 'L' },
  류승민: { throws: 'L', bats: 'L' },
  박민준: { throws: 'R', bats: 'R' },
  신우열: { throws: 'R', bats: 'R' },

  // 해외파·복귀 주요 타자
  이정후: { throws: 'R', bats: 'L' },
  김하성: { throws: 'R', bats: 'R' },
  김혜성: { throws: 'R', bats: 'L' },
  배지환: { throws: 'R', bats: 'L' },
  // 2026~2027 신인·2군·육성·상무 주요 타자 투타 보강
  김지석: { throws: 'R', bats: 'L' },
  양현종: { throws: 'R', bats: 'L' },
  김요셉: { throws: 'R', bats: 'L' },
  최윤석: { throws: 'R', bats: 'L' },
  김민준: { throws: 'R', bats: 'R' },
  '김민준(2004)': { throws: 'R', bats: 'R' },
  '김선빈(2008)': { throws: 'R', bats: 'R' },
  '이호민(2008)': { throws: 'R', bats: 'R' },
  최재영: { throws: 'R', bats: 'R' },
  김지우: { throws: 'R', bats: 'R' },
  설재민: { throws: 'R', bats: 'R' },
  김주오: { throws: 'R', bats: 'R' },
  박보승: { throws: 'R', bats: 'R' },
  우주로: { throws: 'R', bats: 'R' },
  황성현: { throws: 'R', bats: 'R' },
  김건: { throws: 'R', bats: 'R' },
  허윤: { throws: 'R', bats: 'L' },
  오서진: { throws: 'R', bats: 'R' },
  이강민: { throws: 'R', bats: 'R' },
  이용현: { throws: 'R', bats: 'L' },
  김한홀: { throws: 'L', bats: 'L' },
  이태경: { throws: 'R', bats: 'R' },
  배종윤: { throws: 'L', bats: 'L' },
  강민균: { throws: 'R', bats: 'R' },
  최우준: { throws: 'R', bats: 'R' },
  김규민: { throws: 'R', bats: 'R' },
};

/**
 * 실제 KBO 10개 구단 투수 공식 투구손·팔각도(우투/좌투/우사/우언) 검증 테이블.
 * - 동명이인(예: 키움 김성민 좌투 vs SSG 김성민 우투, 키움 정현우 좌투 vs 두산 정현우 우투)은 `${teamId}:${name}` 키로 우선 구분한다.
 */
export const REAL_KBO_PITCHER_HANDEDNESS: Record<
  string,
  { throws: 'L' | 'R'; delivery: '우투' | '좌투' | '우사' | '우언'; bats?: 'L' | 'R' | 'S' }
> = {
  // === 동명이인 구단별 우선 매핑 ===
  '키움:김성민': { throws: 'L', delivery: '좌투' },
  'SSG:김성민': { throws: 'R', delivery: '우투' },
  '키움:정현우': { throws: 'L', delivery: '좌투' },
  '두산:정현우': { throws: 'R', delivery: '우투' },
  'SSG:박시후': { throws: 'L', delivery: '좌투' },
  'NC:박시후': { throws: 'R', delivery: '우투' },
  '삼성:이승민': { throws: 'L', delivery: '좌투' },
  '두산:이승민': { throws: 'R', delivery: '우투' },

  // === LG 트윈스 ===
  손주영: { throws: 'L', delivery: '좌투' },
  웰스: { throws: 'L', delivery: '좌투' },
  송승기: { throws: 'L', delivery: '좌투' },
  이우찬: { throws: 'L', delivery: '좌투' },
  함덕주: { throws: 'L', delivery: '좌투' },
  김유영: { throws: 'L', delivery: '좌투' },
  조원태: { throws: 'L', delivery: '좌투' },
  정우영: { throws: 'R', delivery: '우사' },
  박명근: { throws: 'R', delivery: '우사' },
  우강훈: { throws: 'R', delivery: '우사' },
  고우석: { throws: 'R', delivery: '우투' },
  유영찬: { throws: 'R', delivery: '우투' },
  톨허스트: { throws: 'R', delivery: '우투' },
  임찬규: { throws: 'R', delivery: '우투' },
  김영우: { throws: 'R', delivery: '우투' },
  김강률: { throws: 'R', delivery: '우투' },
  김진성: { throws: 'R', delivery: '우투' },
  김진수: { throws: 'R', delivery: '우투' },
  치리노스: { throws: 'R', delivery: '우투' },
  박시원: { throws: 'R', delivery: '우투' },
  장현식: { throws: 'R', delivery: '우투' },
  백승현: { throws: 'R', delivery: '우투' },
  이지강: { throws: 'R', delivery: '우투' },
  이정용: { throws: 'R', delivery: '우투' },
  양우진: { throws: 'R', delivery: '우투' },
  배재준: { throws: 'R', delivery: '우투' },
  최지명: { throws: 'R', delivery: '우투' },
  김대현: { throws: 'R', delivery: '우투' },
  김종운: { throws: 'R', delivery: '우투' },
  이민호: { throws: 'R', delivery: '우투' },
  조건희: { throws: 'R', delivery: '우투' },
  김주온: { throws: 'R', delivery: '우투' },
  성동현: { throws: 'R', delivery: '우투' },
  권우준: { throws: 'R', delivery: '우투' },
  김동현: { throws: 'R', delivery: '우투' },

  // === 한화 이글스 ===
  류현진: { throws: 'L', delivery: '좌투', bats: 'R' },
  왕옌청: { throws: 'L', delivery: '좌투' },
  황준서: { throws: 'L', delivery: '좌투' },
  조동욱: { throws: 'L', delivery: '좌투' },
  김기중: { throws: 'L', delivery: '좌투' },
  권민규: { throws: 'L', delivery: '좌투' },
  이교훈: { throws: 'L', delivery: '좌투' },
  엄상백: { throws: 'R', delivery: '우사' },
  강재민: { throws: 'R', delivery: '우사' },
  배민서: { throws: 'R', delivery: '우사' },
  화이트: { throws: 'R', delivery: '우투' },
  문동주: { throws: 'R', delivery: '우투' },
  에르난데스: { throws: 'R', delivery: '우투' },
  주현상: { throws: 'R', delivery: '우투' },
  박상원: { throws: 'R', delivery: '우투' },
  김서현: { throws: 'R', delivery: '우투' },
  김민우: { throws: 'R', delivery: '우투' },
  김종수: { throws: 'R', delivery: '우투' },
  이민우: { throws: 'R', delivery: '우투' },
  정우주: { throws: 'R', delivery: '우투' },
  윤산흠: { throws: 'R', delivery: '우투' },
  이형범: { throws: 'R', delivery: '우투' },
  이상규: { throws: 'R', delivery: '우투' },
  원종혁: { throws: 'R', delivery: '우투' },
  김범준: { throws: 'R', delivery: '우투' },
  김도빈: { throws: 'R', delivery: '우투' },
  박재규: { throws: 'R', delivery: '우투' },
  '박준영(2002)': { throws: 'R', delivery: '우투' },
  '박준영(2003)': { throws: 'R', delivery: '우투' },
  양수호: { throws: 'R', delivery: '우투' },
  정이황: { throws: 'R', delivery: '우투' },
  한서구: { throws: 'R', delivery: '우투' },

  // === SSG 랜더스 ===
  김광현: { throws: 'L', delivery: '좌투' },
  베니지아노: { throws: 'L', delivery: '좌투' },
  김택형: { throws: 'L', delivery: '좌투' },
  김건우: { throws: 'L', delivery: '좌투' },
  한두솔: { throws: 'L', delivery: '좌투' },
  백승건: { throws: 'L', delivery: '좌투' },
  이기순: { throws: 'L', delivery: '좌투' },
  신지환: { throws: 'L', delivery: '좌투' },
  박종훈: { throws: 'R', delivery: '우언' },
  박기호: { throws: 'R', delivery: '우사' },
  윤태현: { throws: 'R', delivery: '우사' },
  조병현: { throws: 'R', delivery: '우투' },
  김민: { throws: 'R', delivery: '우투' },
  김민준: { throws: 'R', delivery: '우투' },
  문승원: { throws: 'R', delivery: '우투' },
  노경은: { throws: 'R', delivery: '우투' },
  이건욱: { throws: 'R', delivery: '우투' },
  이로운: { throws: 'R', delivery: '우투' },
  서진용: { throws: 'R', delivery: '우투' },
  전영준: { throws: 'R', delivery: '우투' },
  최민준: { throws: 'R', delivery: '우투' },
  최현석: { throws: 'R', delivery: '우투' },
  장지훈: { throws: 'R', delivery: '우투' },
  정동윤: { throws: 'R', delivery: '우투' },
  송영진: { throws: 'R', delivery: '우투' },
  타케다: { throws: 'R', delivery: '우투' },
  조요한: { throws: 'R', delivery: '우투' },

  // === 삼성 라이온즈 ===
  배찬승: { throws: 'L', delivery: '좌투' },
  이승현: { throws: 'L', delivery: '좌투' },
  '이승현(좌)': { throws: 'L', delivery: '좌투' },
  '이승현(우)': { throws: 'R', delivery: '우투' },
  백정현: { throws: 'L', delivery: '좌투' },
  이재익: { throws: 'L', delivery: '좌투' },
  임기영: { throws: 'R', delivery: '우사' },
  양현: { throws: 'R', delivery: '우사' },
  최하늘: { throws: 'R', delivery: '우사' },
  후라도: { throws: 'R', delivery: '우투' },
  원태인: { throws: 'R', delivery: '우투' },
  최지광: { throws: 'R', delivery: '우투' },
  김재윤: { throws: 'R', delivery: '우투' },
  이재희: { throws: 'R', delivery: '우투' },
  매닝: { throws: 'R', delivery: '우투' },
  최원태: { throws: 'R', delivery: '우투' },
  장찬희: { throws: 'R', delivery: '우투' },
  이호성: { throws: 'R', delivery: '우투' },
  양창섭: { throws: 'R', delivery: '우투' },
  황동재: { throws: 'R', delivery: '우투' },
  육선엽: { throws: 'R', delivery: '우투' },
  미야지: { throws: 'R', delivery: '우투' },
  홍원표: { throws: 'R', delivery: '우투' },
  김대호: { throws: 'R', delivery: '우투' },
  김무신: { throws: 'R', delivery: '우투' },
  '김태훈(투)': { throws: 'R', delivery: '우투' },
  이호범: { throws: 'R', delivery: '우투' },

  // === NC 다이노스 ===
  구창모: { throws: 'L', delivery: '좌투' },
  김영규: { throws: 'L', delivery: '좌투' },
  임정호: { throws: 'L', delivery: '좌투' },
  하준영: { throws: 'L', delivery: '좌투' },
  최성영: { throws: 'L', delivery: '좌투' },
  최요한: { throws: 'L', delivery: '좌투' },
  이재학: { throws: 'R', delivery: '우사' },
  라일리: { throws: 'R', delivery: '우투' },
  김재열: { throws: 'R', delivery: '우투' },
  신민혁: { throws: 'R', delivery: '우투' },
  이준혁: { throws: 'R', delivery: '우투' },
  신영우: { throws: 'R', delivery: '우투' },
  테일러: { throws: 'R', delivery: '우투' },
  토다: { throws: 'R', delivery: '우투' },
  김진호: { throws: 'R', delivery: '우투' },
  임지민: { throws: 'R', delivery: '우투' },
  최우석: { throws: 'R', delivery: '우투' },
  배재환: { throws: 'R', delivery: '우투' },
  김태경: { throws: 'R', delivery: '우투' },
  전사민: { throws: 'R', delivery: '우투' },
  김민규: { throws: 'R', delivery: '우투' },
  김태훈: { throws: 'R', delivery: '우투' },
  류진욱: { throws: 'R', delivery: '우투' },
  손주환: { throws: 'R', delivery: '우투' },
  조민석: { throws: 'R', delivery: '우투' },
  박지한: { throws: 'R', delivery: '우투' },
  김녹원: { throws: 'R', delivery: '우투' },
  원종해: { throws: 'R', delivery: '우투' },
  목지훈: { throws: 'R', delivery: '우투' },

  // === KT 위즈 ===
  오원석: { throws: 'L', delivery: '좌투' },
  전용주: { throws: 'L', delivery: '좌투' },
  임준형: { throws: 'L', delivery: '좌투' },
  고영표: { throws: 'R', delivery: '우언' },
  우규민: { throws: 'R', delivery: '우사' },
  이채호: { throws: 'R', delivery: '우사' },
  박영현: { throws: 'R', delivery: '우투' },
  소형준: { throws: 'R', delivery: '우투' },
  보쉴리: { throws: 'R', delivery: '우투' },
  배제성: { throws: 'R', delivery: '우투' },
  사우어: { throws: 'R', delivery: '우투' },
  김정운: { throws: 'R', delivery: '우투' },
  손동현: { throws: 'R', delivery: '우투' },
  김민수: { throws: 'R', delivery: '우투' },
  주권: { throws: 'R', delivery: '우투' },
  이상동: { throws: 'R', delivery: '우투' },
  한승혁: { throws: 'R', delivery: '우투' },
  문용익: { throws: 'R', delivery: '우투' },
  스기모토: { throws: 'R', delivery: '우투' },
  한차현: { throws: 'R', delivery: '우투' },
  박지훈: { throws: 'R', delivery: '우투' },
  최동환: { throws: 'R', delivery: '우투' },
  강건: { throws: 'R', delivery: '우투' },
  원상현: { throws: 'R', delivery: '우투' },
  조이현: { throws: 'R', delivery: '우투' },
  박건우: { throws: 'R', delivery: '우투' },
  이정현: { throws: 'R', delivery: '우투' },

  // === 롯데 자이언츠 ===
  김진욱: { throws: 'L', delivery: '좌투' },
  정현수: { throws: 'L', delivery: '좌투' },
  홍민기: { throws: 'L', delivery: '좌투' },
  박세진: { throws: 'L', delivery: '좌투' },
  송재영: { throws: 'L', delivery: '좌투' },
  한현희: { throws: 'R', delivery: '우사' },
  로드리게스: { throws: 'R', delivery: '우투' },
  김원중: { throws: 'R', delivery: '우투' },
  박세웅: { throws: 'R', delivery: '우투' },
  비슬리: { throws: 'R', delivery: '우투' },
  최준용: { throws: 'R', delivery: '우투' },
  나균안: { throws: 'R', delivery: '우투' },
  박정민: { throws: 'R', delivery: '우투' },
  이진하: { throws: 'R', delivery: '우투' },
  김강현: { throws: 'R', delivery: '우투' },
  구승민: { throws: 'R', delivery: '우투' },
  박시영: { throws: 'R', delivery: '우투' },
  이준서: { throws: 'R', delivery: '우투' },
  쿄야마: { throws: 'R', delivery: '우투' },
  박진: { throws: 'R', delivery: '우투' },
  김상수: { throws: 'R', delivery: '우투' },
  현도훈: { throws: 'R', delivery: '우투' },
  전미르: { throws: 'R', delivery: '우투' },
  박준우: { throws: 'R', delivery: '우투' },
  정성종: { throws: 'R', delivery: '우투' },
  최충연: { throws: 'R', delivery: '우투' },
  이민석: { throws: 'R', delivery: '우투' },
  윤성빈: { throws: 'R', delivery: '우투' },
  최이준: { throws: 'R', delivery: '우투' },

  // === KIA 타이거즈 ===
  양현종: { throws: 'L', delivery: '좌투' },
  김범수: { throws: 'L', delivery: '좌투' },
  윤영철: { throws: 'L', delivery: '좌투' },
  곽도규: { throws: 'L', delivery: '좌투' },
  이의리: { throws: 'L', delivery: '좌투' },
  김기훈: { throws: 'L', delivery: '좌투' },
  이준영: { throws: 'L', delivery: '좌투' },
  김대유: { throws: 'L', delivery: '좌투' },
  최지민: { throws: 'L', delivery: '좌투' },
  김사윤: { throws: 'L', delivery: '좌투' },
  윤중현: { throws: 'R', delivery: '우사' },
  네일: { throws: 'R', delivery: '우투' },
  올러: { throws: 'R', delivery: '우투' },
  전상현: { throws: 'R', delivery: '우투' },
  조상우: { throws: 'R', delivery: '우투' },
  성영탁: { throws: 'R', delivery: '우투' },
  이태양: { throws: 'R', delivery: '우투' },
  정해영: { throws: 'R', delivery: '우투' },
  홍건희: { throws: 'R', delivery: '우투' },
  김시훈: { throws: 'R', delivery: '우투' },
  김현수: { throws: 'R', delivery: '우투' },
  황동하: { throws: 'R', delivery: '우투' },
  김도현: { throws: 'R', delivery: '우투' },
  김태형: { throws: 'R', delivery: '우투' },
  한재승: { throws: 'R', delivery: '우투' },
  홍민규: { throws: 'R', delivery: '우투' },
  장재혁: { throws: 'R', delivery: '우투' },
  김정엽: { throws: 'R', delivery: '우투' },
  유지성: { throws: 'R', delivery: '우투' },
  이도현: { throws: 'R', delivery: '우투' },
  김건국: { throws: 'R', delivery: '우투' },
  이호민: { throws: 'R', delivery: '우투' },

  // === 두산 베어스 ===
  잭로그: { throws: 'L', delivery: '좌투' },
  이병헌: { throws: 'L', delivery: '좌투' },
  최승용: { throws: 'L', delivery: '좌투' },
  박지호: { throws: 'L', delivery: '좌투' },
  김호준: { throws: 'L', delivery: '좌투' },
  김무빈: { throws: 'L', delivery: '좌투' },
  박치국: { throws: 'R', delivery: '우사' },
  최원준: { throws: 'R', delivery: '우사' },
  곽빈: { throws: 'R', delivery: '우투' },
  김택연: { throws: 'R', delivery: '우투' },
  최민석: { throws: 'R', delivery: '우투' },
  플렉센: { throws: 'R', delivery: '우투' },
  이영하: { throws: 'R', delivery: '우투' },
  김정우: { throws: 'R', delivery: '우투' },
  윤태호: { throws: 'R', delivery: '우투' },
  이용찬: { throws: 'R', delivery: '우투' },
  박신지: { throws: 'R', delivery: '우투' },
  김명신: { throws: 'R', delivery: '우투' },
  박정수: { throws: 'R', delivery: '우투' },
  최지강: { throws: 'R', delivery: '우투' },
  최준호: { throws: 'R', delivery: '우투' },
  양재훈: { throws: 'R', delivery: '우투' },
  김한중: { throws: 'R', delivery: '우투' },
  최종인: { throws: 'R', delivery: '우투' },
  이주엽: { throws: 'R', delivery: '우투' },
  타무라: { throws: 'R', delivery: '우투' },
  김유성: { throws: 'R', delivery: '우투' },

  // === 키움 히어로즈 ===
  김재웅: { throws: 'L', delivery: '좌투' },
  하현승: { throws: 'L', delivery: '좌투' },
  윤석원: { throws: 'L', delivery: '좌투' },
  정다훈: { throws: 'L', delivery: '좌투' },
  안우진: { throws: 'R', delivery: '우투' },
  알칸타라: { throws: 'R', delivery: '우투' },
  와일스: { throws: 'R', delivery: '우투' },
  하영민: { throws: 'R', delivery: '우투' },
  정철원: { throws: 'R', delivery: '우투' },
  전준표: { throws: 'R', delivery: '우투' },
  박지성: { throws: 'R', delivery: '우투' },
  유토: { throws: 'R', delivery: '우투' },
  김윤하: { throws: 'R', delivery: '우투' },
  박진형: { throws: 'R', delivery: '우투' },
  오석주: { throws: 'R', delivery: '우투' },
  원종현: { throws: 'R', delivery: '우투' },
  조영건: { throws: 'R', delivery: '우투' },
  김선기: { throws: 'R', delivery: '우투' },
  박윤성: { throws: 'R', delivery: '우투' },
  박준현: { throws: 'R', delivery: '우투' },
  배동현: { throws: 'R', delivery: '우투' },
  임진묵: { throws: 'R', delivery: '우투' },
  김성진: { throws: 'R', delivery: '우투' },
  박정훈: { throws: 'R', delivery: '우투' },
  박주성: { throws: 'R', delivery: '우투' },
  김동규: { throws: 'R', delivery: '우투' },
  김연주: { throws: 'R', delivery: '우투' },
  // 2026~2027 신인·2군·육성·상무 주요 투수 투구손·팔각도 보강
  이영재: { throws: 'L', delivery: '좌투' },
  박성빈: { throws: 'R', delivery: '우투' },
  박근서: { throws: 'L', delivery: '좌투' },
  신동건: { throws: 'R', delivery: '우투' },
  이승원: { throws: 'L', delivery: '좌투' },
  윤예성: { throws: 'R', delivery: '우투' },
  김민훈: { throws: 'R', delivery: '우투' },
  // SSG 2027 1R 8순위 이윤성: 좌투좌타
  이윤성: { throws: 'L', delivery: '좌투', bats: 'L' },
  곽병진: { throws: 'R', delivery: '우투' },
  이성원: { throws: 'R', delivery: '우투' },
  서준오: { throws: 'R', delivery: '우투' },
  최주형: { throws: 'R', delivery: '우투' },
  정재훈: { throws: 'R', delivery: '우투' },
  김성경: { throws: 'L', delivery: '좌투' },
  박주혁: { throws: 'R', delivery: '우투' },
  김서준: { throws: 'L', delivery: '좌투' },
  김민주: { throws: 'R', delivery: '우투' },
  임영주: { throws: 'L', delivery: '좌투' },
  곽도현: { throws: 'L', delivery: '좌투' },
  용석민: { throws: 'L', delivery: '좌투' },
  임호윤: { throws: 'R', delivery: '우투' },
  이현민: { throws: 'L', delivery: '좌투' },
  김지율: { throws: 'R', delivery: '우투' },
  임준원: { throws: 'R', delivery: '우투' },
  손힘찬: { throws: 'R', delivery: '우투' },
  정민성: { throws: 'R', delivery: '우투' },
  이준우: { throws: 'R', delivery: '우투' },
  정세영: { throws: 'R', delivery: '우투' },
  'LG:우강훈': { throws: 'R', delivery: '우사' },
  'KT:우규민': { throws: 'R', delivery: '우사' },
  '삼성:임기영': { throws: 'R', delivery: '우사' },
  'KT:김정운': { throws: 'R', delivery: '우사' },
  '김현수(2007)': { throws: 'R', delivery: '우투' },
};

/**
 * 실제 KBO 10개 구단 핵심·특색 선수 현실 특성(hiddenTrait) 및 성장곡선 검증 테이블
 */
export const REAL_KBO_PLAYER_TRAITS: Record<
  string,
  { hiddenTrait: HiddenTrait; growthCurveProfile?: PlayerGrowthCurveProfile }
> = {
  // 철강왕 (연속 출장·이닝 이터)
  박해민: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  레이예스: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  디아즈: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  최형우: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  강민호: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  'KIA:양현종': { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  'KT:김현수': { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  박성한: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  노경은: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  후라도: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  고영표: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  조동욱: { hiddenTrait: '철강왕' },
  김진성: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },

  // 큰경기강세 (포스트시즌·국제대회 강심장)
  김도영: { hiddenTrait: '큰경기강세', growthCurveProfile: '조기개화' },
  양의지: { hiddenTrait: '큰경기강세', growthCurveProfile: '철강왕' },
  최정: { hiddenTrait: '큰경기강세', growthCurveProfile: '철강왕' },
  안우진: { hiddenTrait: '큰경기강세' },
  오스틴: { hiddenTrait: '큰경기강세' },
  네일: { hiddenTrait: '큰경기강세' },
  박영현: { hiddenTrait: '큰경기강세', growthCurveProfile: '조기개화' },
  조병현: { hiddenTrait: '큰경기강세', growthCurveProfile: '조기개화' },
  김택연: { hiddenTrait: '큰경기강세', growthCurveProfile: '조기개화' },
  곽빈: { hiddenTrait: '큰경기강세' },
  류현진: { hiddenTrait: '큰경기강세', growthCurveProfile: '철강왕' },
  노시환: { hiddenTrait: '큰경기강세' },
  배찬승: { hiddenTrait: '큰경기강세', growthCurveProfile: '조기개화' },

  // 클러치히터 (득점권·결승타 해결사)
  강백호: { hiddenTrait: '클러치히터' },
  나성범: { hiddenTrait: '클러치히터' },
  박건우: { hiddenTrait: '클러치히터' },
  박민우: { hiddenTrait: '클러치히터' },
  에레디아: { hiddenTrait: '클러치히터' },
  힐리어드: { hiddenTrait: '클러치히터' },
  카스트로: { hiddenTrait: '클러치히터' },
  데이비슨: { hiddenTrait: '클러치히터' },
  안현민: { hiddenTrait: '클러치히터', growthCurveProfile: '조기개화' },
  한동희: { hiddenTrait: '클러치히터' },
  문보경: { hiddenTrait: '클러치히터' },
  허인서: { hiddenTrait: '클러치히터', growthCurveProfile: '조기개화' },
  김주원: { hiddenTrait: '클러치히터' },
  채은성: { hiddenTrait: '클러치히터' },
  페라자: { hiddenTrait: '클러치히터' },

  // 멘탈에이스 (위기관리·마무리·에이스 강심장)
  고우석: { hiddenTrait: '멘탈에이스' },
  유영찬: { hiddenTrait: '멘탈에이스' },
  소형준: { hiddenTrait: '멘탈에이스' },
  전상현: { hiddenTrait: '멘탈에이스' },
  김재윤: { hiddenTrait: '멘탈에이스' },
  라일리: { hiddenTrait: '멘탈에이스' },
  올러: { hiddenTrait: '멘탈에이스' },
  손주영: { hiddenTrait: '멘탈에이스' },
  임찬규: { hiddenTrait: '멘탈에이스' },
  이영하: { hiddenTrait: '멘탈에이스' },
  성영탁: { hiddenTrait: '멘탈에이스', growthCurveProfile: '조기개화' },
  최민석: { hiddenTrait: '멘탈에이스', growthCurveProfile: '조기개화' },
  최준용: { hiddenTrait: '멘탈에이스' },
  박정민: { hiddenTrait: '멘탈에이스' },
  '삼성:이승민': { hiddenTrait: '멘탈에이스' },
  왕옌청: { hiddenTrait: '멘탈에이스' },

  // 유리몸 (부상 이력 주의)
  구창모: { hiddenTrait: '유리몸' },
  엄상백: { hiddenTrait: '유리몸' },
  김민우: { hiddenTrait: '유리몸' },
  이주형: { hiddenTrait: '유리몸' },
  윤영철: { hiddenTrait: '유리몸' },
  플렉센: { hiddenTrait: '유리몸' },
  김광현: { hiddenTrait: '유리몸' },

  // 꾸준함 (안정적 컨택·수비·불펜 뎁스)
  허경민: { hiddenTrait: '꾸준함', growthCurveProfile: '철강왕' },
  김선빈: { hiddenTrait: '꾸준함', growthCurveProfile: '철강왕' },
  문성주: { hiddenTrait: '꾸준함' },
  김성윤: { hiddenTrait: '꾸준함' },
  신민재: { hiddenTrait: '꾸준함' },
  박찬호: { hiddenTrait: '꾸준함' },
  최지훈: { hiddenTrait: '꾸준함' },
  김지찬: { hiddenTrait: '꾸준함' },
  구본혁: { hiddenTrait: '꾸준함' },
  손동현: { hiddenTrait: '꾸준함' },
  김민: { hiddenTrait: '꾸준함' },
  류지혁: { hiddenTrait: '꾸준함' },
  전민재: { hiddenTrait: '꾸준함' },
  잭로그: { hiddenTrait: '꾸준함' },
  알칸타라: { hiddenTrait: '꾸준함' },
  로드리게스: { hiddenTrait: '꾸준함' },
  톨허스트: { hiddenTrait: '꾸준함' },
  조상우: { hiddenTrait: '꾸준함' },
  문승원: { hiddenTrait: '꾸준함' },
  김정우: { hiddenTrait: '꾸준함' },

  // 분위기메이커 (팀 리더십·에너지)
  오지환: { hiddenTrait: '분위기메이커' },
  황성빈: { hiddenTrait: '분위기메이커' },
  김원중: { hiddenTrait: '분위기메이커' },
  문현빈: { hiddenTrait: '분위기메이커', growthCurveProfile: '조기개화' },
  김형준: { hiddenTrait: '분위기메이커' },
  박준순: { hiddenTrait: '분위기메이커', growthCurveProfile: '조기개화' },
  심우준: { hiddenTrait: '분위기메이커' },
  서건창: { hiddenTrait: '분위기메이커' },

  // 슬로우스타터 (기복·후반기 반등형)
  최원태: { hiddenTrait: '슬로우스타터' },
  박세웅: { hiddenTrait: '슬로우스타터' },
  이의리: { hiddenTrait: '슬로우스타터' },
  김서현: { hiddenTrait: '슬로우스타터' },
  정우주: { hiddenTrait: '슬로우스타터' },
  김영웅: { hiddenTrait: '슬로우스타터' },
  윤동희: { hiddenTrait: '슬로우스타터' },
  신영우: { hiddenTrait: '슬로우스타터' },
  문동주: { hiddenTrait: '슬로우스타터' },

  // 좌투킬러 / 우투킬러 (플래툰·매치업 강점)
  최인호: { hiddenTrait: '좌투킬러' },
  김태연: { hiddenTrait: '좌투킬러' },
  'KT:최원준': { hiddenTrait: '좌투킬러' },
  송찬의: { hiddenTrait: '좌투킬러' },
  문정빈: { hiddenTrait: '좌투킬러' },
  이재현: { hiddenTrait: '좌투킬러' },
  김휘집: { hiddenTrait: '좌투킬러' },
  나승엽: { hiddenTrait: '우투킬러' },
  고승민: { hiddenTrait: '우투킬러' },
  안재석: { hiddenTrait: '우투킬러' },
  '두산:김민석': { hiddenTrait: '우투킬러' },
  류현인: { hiddenTrait: '우투킬러' },
  한준수: { hiddenTrait: '우투킬러' },
  박재현: { hiddenTrait: '우투킬러', growthCurveProfile: '조기개화' },
  정은원: { hiddenTrait: '우투킬러' },
  정준재: { hiddenTrait: '우투킬러' },
  김건희: { hiddenTrait: '우투킬러' },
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
    김유영: 0,
    임찬규: 1,
    문보경: 2,
    최원영: 3,
    신민재: 4,
    김주성: 5,
    구본혁: 6,
    이영빈: 7,
    문성주: 8,
    오지환: 10,
    함덕주: 11,
    김대현: 12,
    송승기: 13,
    김정율: 14,
    손용준: 15,
    최지명: 16,
    박해민: 17,
    정우영: 18,
    고우석: 19,
    우강훈: 20,
    이우찬: 21,
    오스틴: 23,
    함창건: 24,
    배재준: 25,
    이민호: 26,
    박동원: 27,
    장시환: 28,
    손주영: 29,
    톨허스트: 30,
    이정용: 31,
    이지강: 32,
    성동현: 34,
    추세현: 35,
    김성진: 36,
    김강률: 37,
    조원태: 38,
    김진성: 42,
    김동현: 43,
    김준태: 44,
    김진수: 45,
    치리노스: 46,
    조건희: 48,
    권우준: 49,
    장현식: 50,
    홍창기: 51,
    이재원: 52,
    천성호: 53,
    유영찬: 54,
    송찬의: 55,
    문정빈: 56,
    김주온: 57,
    박시원: 58,
    박준성: 60,
    백승현: 61,
    김민수: 62,
    이주헌: 63,
    양우진: 65,
    김현종: 66,
    김영우: 67,
    웰스: 68,
    우명현: 69,
    서영준: 87,
  },
  한화: {
    문동주: 1,
    정민규: 2,
    최원준: 3,
    이도윤: 5,
    심우준: 7,
    노시환: 8,
    임종찬: 9,
    이진영: 10,
    엄상백: 11,
    에르난데스: 12,
    최재훈: 13,
    이형범: 16,
    권광민: 17,
    이상규: 18,
    왕옌청: 19,
    이재원: 20,
    채은성: 22,
    화이트: 24,
    김태연: 25,
    이민우: 27,
    황준서: 29,
    페라자: 30,
    이교훈: 31,
    장규현: 32,
    유로결: 33,
    정이황: 34,
    한지윤: 36,
    이원석: 37,
    김종수: 38,
    박재규: 39,
    김범준: 40,
    최인호: 41,
    박상언: 42,
    정은원: 43,
    김서현: 44,
    배민서: 45,
    김도빈: 46,
    양수호: 47,
    원종혁: 48,
    윤산흠: 49,
    강백호: 50,
    문현빈: 51,
    김민우: 53,
    오재원: 54,
    강재민: 55,
    조동욱: 57,
    박상원: 58,
    허인서: 59,
    정우주: 61,
    박정현: 63,
    권민규: 64,
    유민: 65,
    주현상: 66,
    한서구: 67,
    강건우: 69,
    최유빈: 93,
    권현규: 94,
    황영묵: 95,
    '박준영(2003)': 96,
    박준영: 96,
    하동준: 97,
    배승수: 98,
    류현진: 99,
  },
  SSG: {
    김민: 1,
    박성한: 2,
    정준재: 3,
    이기순: 4,
    구자욱: 5,
    최준우: 7,
    현원회: 8,
    이승민: 9,
    안상현: 10,
    윤태현: 12,
    최정: 14,
    채현우: 15,
    이건욱: 16,
    고명준: 18,
    조병현: 19,
    조형우: 20,
    장지훈: 21,
    서진용: 22,
    타케다: 23,
    김민식: 24,
    신범수: 25,
    에레디아: 27,
    전영준: 28,
    김광현: 29,
    최민준: 30,
    김성욱: 31,
    김재환: 32,
    한두솔: 34,
    한유섬: 35,
    김태윤: 36,
    오태곤: 37,
    노경은: 38,
    김건우: 39,
    베니지아노: 41,
    문승원: 42,
    김택형: 43,
    류효승: 45,
    김요셉: 46,
    전의산: 47,
    장재율: 49,
    정동윤: 51,
    문상준: 53,
    최지훈: 54,
    화이트: 55,
    이지영: 56,
    박시후: 57,
    백승건: 59,
    신지환: 60,
    임근우: 63,
    김창평: 64,
    최윤석: 65,
    이로운: 92,
    홍대인: 97,
    조요한: 98,
  },
  삼성: {
    디아즈: 0,
    이호성: 1,
    김재성: 2,
    이해승: 3,
    육선엽: 4,
    구자욱: 5,
    심재훈: 6,
    이재현: 7,
    김재혁: 8,
    박계범: 9,
    최지광: 11,
    박진우: 12,
    이성규: 13,
    김재상: 14,
    미야지: 15,
    류지혁: 16,
    이재희: 17,
    원태인: 18,
    양현: 19,
    최원태: 20,
    이병헌: 23,
    김도환: 24,
    '김태훈(타)': 25,
    '이승현(우)': 26,
    '김태훈(투)': 27,
    이승민: 28,
    백정현: 29,
    김영웅: 30,
    윤정빈: 31,
    김헌곤: 32,
    최형우: 34,
    차승준: 35,
    최하늘: 37,
    임기영: 38,
    김성윤: 39,
    함수호: 40,
    이호범: 41,
    양창섭: 42,
    김현준: 44,
    이재익: 45,
    장승현: 46,
    강민호: 47,
    김무신: 48,
    이창용: 50,
    홍현빈: 51,
    박세혁: 52,
    양우현: 53,
    배찬승: 55,
    '이승현(좌)': 57,
    김지찬: 58,
    장찬희: 60,
    전병우: 61,
    김재윤: 62,
    홍원표: 65,
    박승규: 66,
    김상호: 67,
    박용재: 68,
    정재훈: 69,
    후라도: 75,
  },
  NC: {
    김녹원: 1,
    박민우: 2,
    라일리: 3,
    허윤: 4,
    서호철: 5,
    오태양: 6,
    김주원: 7,
    신재인: 9,
    홍종표: 10,
    토다: 11,
    김한별: 13,
    최정원: 14,
    도태훈: 16,
    김영규: 17,
    신민혁: 18,
    임지민: 19,
    김재열: 21,
    안중열: 22,
    천재환: 23,
    김형준: 25,
    최성영: 26,
    하준영: 29,
    임정호: 30,
    윤준혁: 31,
    이희성: 32,
    한석현: 33,
    오영수: 34,
    한재환: 35,
    권희동: 36,
    박건우: 37,
    이준혁: 40,
    류진욱: 41,
    김정호: 42,
    신영우: 43,
    김휘집: 44,
    손주환: 46,
    조민석: 47,
    고준휘: 49,
    이재학: 51,
    김건: 52,
    박시원: 53,
    김진호: 54,
    이우성: 55,
    박지한: 56,
    전사민: 57,
    구창모: 59,
    김태경: 60,
    배재환: 61,
    신민우: 62,
    원종해: 63,
    최우석: 64,
    오장한: 65,
    테일러: 66,
    최요한: 67,
    김태훈: 69,
  },
  KT: {
    이정범: 0,
    고영표: 1,
    한차현: 2,
    최원준: 3,
    오윤석: 4,
    강민성: 5,
    이강민: 6,
    김상수: 7,
    안치영: 8,
    류현인: 9,
    김현수: 10,
    스기모토: 11,
    우규민: 12,
    허경민: 13,
    임준형: 14,
    권성준: 15,
    최동환: 16,
    이채호: 17,
    문용익: 18,
    배제성: 19,
    이정현: 21,
    장성우: 22,
    안현민: 23,
    문상철: 24,
    김민수: 26,
    배정대: 27,
    전용주: 29,
    소형준: 30,
    사우어: 32,
    이정훈: 33,
    힐리어드: 34,
    한승혁: 35,
    보쉴리: 36,
    이상동: 37,
    주권: 38,
    김동현: 40,
    손동현: 41,
    조대현: 42,
    김민석: 44,
    한승택: 45,
    오원석: 47,
    안인산: 50,
    장진혁: 51,
    권동진: 52,
    김민혁: 53,
    조이현: 54,
    강현우: 55,
    장준원: 56,
    박영현: 60,
    김정운: 61,
    원상현: 63,
    이원재: 64,
    이재원: 65,
    박지훈: 66,
    유준규: 67,
    고준혁: 68,
    김건휘: 97,
  },
  롯데: {
    황성빈: 0,
    한현희: 1,
    고승민: 2,
    신윤후: 3,
    김세민: 5,
    한태양: 6,
    장두성: 7,
    전준우: 8,
    조세진: 12,
    전민재: 13,
    김진욱: 15,
    김민성: 16,
    현도훈: 17,
    김강현: 19,
    박세웅: 21,
    구승민: 22,
    비슬리: 23,
    김상수: 24,
    한동희: 25,
    박재엽: 26,
    유강남: 27,
    손성빈: 28,
    레이예스: 29,
    이호준: 30,
    로드리게스: 31,
    정문혁: 32,
    손호영: 33,
    김원중: 34,
    김영준: 35,
    박정민: 36,
    이민석: 37,
    홍민기: 38,
    이영재: 40,
    박세진: 41,
    정보근: 42,
    나균안: 43,
    박진: 44,
    이진하: 45,
    쿄야마: 48,
    최이준: 49,
    김동혁: 50,
    나승엽: 51,
    노진혁: 52,
    박승욱: 53,
    이준서: 54,
    윤성빈: 55,
    최준용: 56,
    정현수: 57,
    박준우: 58,
    송재영: 59,
    박찬형: 60,
    이서준: 63,
    김동현: 64,
    신동건: 67,
    윤동희: 91,
    김한홀: 95,
  },
  KIA: {
    곽도규: 0,
    박정우: 1,
    박민: 2,
    유지성: 4,
    김도영: 5,
    이창진: 8,
    정해원: 9,
    김태형: 10,
    조상우: 11,
    정현창: 12,
    윤영철: 13,
    김규성: 14,
    박재현: 15,
    윤도현: 16,
    윤중현: 19,
    이준영: 20,
    김사윤: 21,
    주효상: 22,
    최정용: 23,
    한준수: 25,
    카스트로: 26,
    김호령: 27,
    변우혁: 29,
    하주석: 30,
    한승연: 31,
    데일: 32,
    올러: 33,
    황대인: 34,
    김석환: 35,
    이호연: 36,
    김민규: 37,
    장재혁: 38,
    최지민: 39,
    네일: 40,
    황동하: 41,
    김태군: 42,
    김건국: 43,
    이태양: 44,
    정찬화: 45,
    김정엽: 46,
    나성범: 47,
    이의리: 48,
    김범수: 49,
    박상준: 50,
    전상현: 51,
    홍건희: 52,
    김기훈: 53,
    양현종: 54,
    한재승: 55,
    오선우: 56,
    고종욱: 57,
    이성원: 58,
    김도현: 60,
    김시훈: 61,
    정해영: 62,
    성영탁: 65,
    이도현: 66,
    홍민규: 67,
    김대유: 69,
  },
  두산: {
    박치국: 1,
    김민석: 2,
    임종성: 3,
    오명진: 6,
    박찬호: 7,
    전다민: 9,
    김민혁: 10,
    김동준: 11,
    이유찬: 13,
    류승민: 14,
    최주형: 15,
    김정우: 16,
    박정수: 17,
    타무라: 18,
    김민규: 19,
    김기연: 22,
    강승호: 23,
    카메론: 24,
    양의지: 25,
    박민준: 26,
    윤준호: 27,
    최승용: 28,
    이병헌: 29,
    정수빈: 31,
    김대한: 32,
    김인태: 33,
    홍성호: 34,
    박지훈: 37,
    잭로그: 39,
    최종인: 40,
    서준오: 41,
    최지강: 42,
    이주엽: 43,
    이용찬: 45,
    김명신: 46,
    곽빈: 47,
    박신지: 49,
    이영하: 50,
    조수행: 51,
    박준순: 52,
    양석환: 53,
    김호준: 56,
    최준호: 59,
    최원준: 61,
    안재석: 62,
    김택연: 63,
    윤태호: 65,
    김주오: 66,
    류현준: 67,
    최민석: 68,
    플렉센: 77,
    김한중: 95,
  },
  키움: {
    김태진: 1,
    이주형: 2,
    박한결: 4,
    김성민: 8,
    안치홍: 9,
    김웅빈: 10,
    김건희: 12,
    정현우: 13,
    서건창: 14,
    이용규: 15,
    임병욱: 17,
    박준현: 18,
    김윤하: 19,
    조영건: 20,
    김성진: 21,
    브룩스: 22,
    주성원: 25,
    김지석: 26,
    추재현: 27,
    김재웅: 28,
    오석주: 31,
    김재현: 32,
    데이비슨: 34,
    이형종: 36,
    박지성: 37,
    최재영: 38,
    염승원: 39,
    박진형: 40,
    안우진: 41,
    이준우: 42,
    박찬혁: 43,
    김동헌: 44,
    정다훈: 45,
    원종현: 46,
    유토: 48,
    김선기: 49,
    하영민: 50,
    최주환: 53,
    알칸타라: 54,
    박성빈: 56,
    박주홍: 57,
    양현종: 60,
    배동현: 61,
    전준표: 62,
    정세영: 64,
    이태양: 66,
    임진묵: 69,
    송지후: 86,
    박수종: 87,
    어준서: 92,
    여동욱: 93,
    박정훈: 94,
    윤석원: 95,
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
    홍창기: 33,
    문성주: 29,
    문보경: 26,
    오스틴: 33,
    박동원: 36,
    오지환: 36,
    박해민: 36,
    신민재: 30,
    구본혁: 29,
    치리노스: 32,
    톨허스트: 27,
    임찬규: 34,
    이정용: 30,
    김진성: 41,
    유영찬: 29,
    백승현: 31,
    김영우: 21,
  },
  두산: {
    정수빈: 36,
    김민석: 22,
    양의지: 39,
    양석환: 35,
    카메론: 29,
    강승호: 32,
    박찬호: 31,
    오명진: 25,
    조수행: 33,
    플렉센: 32,
    잭로그: 30,
    곽빈: 27,
    최원준: 32,
    김택연: 21,
    이병헌: 23,
    박치국: 28,
    이용찬: 37,
  },
  KT: {
    배정대: 31,
    김현수: 38,
    안현민: 23,
    장성우: 36,
    허경민: 36,
    힐리어드: 32,
    김상수: 36,
    오윤석: 34,
    최원준: 29,
    소형준: 25,
    사우어: 27,
    보쉴리: 32,
    박영현: 23,
    김민수: 34,
    주권: 31,
    한승혁: 33,
  },
  키움: {
    이주형: 25,
    김태진: 31,
    브룩스: 31,
    최주환: 38,
    임지열: 31,
    이형종: 37,
    김건희: 22,
    안치홍: 36,
    박수종: 27,
    알칸타라: 34,
    와일스: 28,
    하영민: 31,
    김재웅: 28,
    김성진: 26,
    박진형: 32,
    전준표: 21,
  },
  SSG: {
    최지훈: 29,
    박성한: 28,
    최정: 39,
    에레디아: 35,
    김재환: 38,
    고명준: 24,
    오태곤: 35,
    조형우: 24,
    정준재: 23,
    화이트: 31,
    베니지아노: 29,
    문승원: 37,
    김건우: 24,
    조병현: 24,
    노경은: 42,
    김택형: 30,
    이로운: 22,
  },
  NC: {
    박민우: 33,
    김주원: 24,
    박건우: 36,
    데이비슨: 35,
    권희동: 36,
    김휘집: 24,
    서호철: 30,
    김형준: 27,
    천재환: 32,
    구창모: 29,
    류진욱: 30,
    임정호: 36,
    김진호: 28,
    배재환: 31,
  },
  KIA: {
    김도영: 23,
    김선빈: 37,
    나성범: 37,
    김호령: 34,
    오선우: 30,
    변우혁: 26,
    한준수: 27,
    윤도현: 23,
    네일: 33,
    올러: 32,
    양현종: 38,
    이의리: 24,
    정해영: 25,
    전상현: 30,
    조상우: 32,
    최지민: 23,
  },
  삼성: {
    김지찬: 25,
    구자욱: 33,
    디아즈: 30,
    최형우: 43,
    김영웅: 23,
    이재현: 23,
    강민호: 41,
    류지혁: 32,
    김성윤: 27,
    후라도: 30,
    최원태: 29,
    이승현: 24,
    김재윤: 36,
    배찬승: 20,
    최지광: 28,
    임기영: 33,
  },
  롯데: {
    황성빈: 29,
    윤동희: 23,
    레이예스: 32,
    전준우: 40,
    손호영: 32,
    전민재: 27,
    유강남: 34,
    한태양: 23,
    장두성: 27,
    박세웅: 31,
    이민석: 23,
    김원중: 33,
    최준용: 25,
    정철원: 27,
    윤성빈: 27,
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
    류현진: { years: 8, yearsRemaining: 6, annualSalary: 20, signingBonus: 0, totalValue: 170, currency: 'KRW', note: '8년 170억 비FA 다년계약 (잔여 6년)' },
    채은성: { years: 6, yearsRemaining: 3, annualSalary: 15, signingBonus: 0, totalValue: 90, currency: 'KRW', note: '6년 90억 FA 다년계약 (잔여 3년)' },
    엄상백: { years: 4, yearsRemaining: 3, annualSalary: 12, signingBonus: 30, totalValue: 78, currency: 'KRW', note: '4년 78억 FA 다년계약 (잔여 3년)' },
    심우준: { years: 4, yearsRemaining: 3, annualSalary: 8, signingBonus: 18, totalValue: 50, currency: 'KRW', note: '4년 50억 FA 다년계약 (잔여 3년)' },
    강백호: { years: 4, yearsRemaining: 4, annualSalary: 15, signingBonus: 40, totalValue: 100, currency: 'KRW', note: '4년 100억 FA 다년계약 (잔여 4년)' },
    최재훈: { years: 5, yearsRemaining: 1, annualSalary: 8, signingBonus: 14, totalValue: 54, currency: 'KRW', note: '5년 54억 FA 계약 (최종년)' },
  },
  LG: {
    오지환: { years: 6, yearsRemaining: 4, annualSalary: 16, signingBonus: 28, totalValue: 124, currency: 'KRW', note: '6년 124억 FA 다년계약 (잔여 4년)' },
    임찬규: { years: 4, yearsRemaining: 2, annualSalary: 10, signingBonus: 10, totalValue: 50, currency: 'KRW', note: '4년 50억 FA 다년계약 (잔여 2년)' },
    박동원: { years: 4, yearsRemaining: 1, annualSalary: 11, signingBonus: 21, totalValue: 65, currency: 'KRW', note: '4년 65억 FA 계약 (최종년)' },
    박해민: { years: 4, yearsRemaining: 3, annualSalary: 10, signingBonus: 20, totalValue: 60, currency: 'KRW', note: '4년 60억 FA 다년계약 (잔여 3년)' },
    김진성: { years: 2, yearsRemaining: 1, annualSalary: 3.5, signingBonus: 1, totalValue: 8, currency: 'KRW', note: '2년 8억 FA 계약 (잔여 1년)' },
    오스틴: { years: 1, yearsRemaining: 1, annualSalary: 1400000, signingBonus: 300000, totalValue: 1700000, currency: 'USD', note: '외국인 재계약 ($1,700,000)' },
    치리노스: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
    톨허스트: { years: 1, yearsRemaining: 1, annualSalary: 700000, signingBonus: 200000, totalValue: 900000, currency: 'USD', note: '외국인 1년 계약 ($900,000)' },
  },
  두산: {
    양의지: { years: 6, yearsRemaining: 3, annualSalary: 20, signingBonus: 32, totalValue: 152, currency: 'KRW', note: '4+2년 152억 FA 다년계약 (잔여 3년)', optionType: '선수옵션', optionYearSalary: 18 },
    양석환: { years: 6, yearsRemaining: 4, annualSalary: 10, signingBonus: 18, totalValue: 78, currency: 'KRW', note: '4+2년 78억 FA 다년계약 (잔여 4년)', optionType: '구단옵션', optionYearSalary: 9 },
    정수빈: { years: 6, yearsRemaining: 1, annualSalary: 7, signingBonus: 14, totalValue: 56, currency: 'KRW', note: '6년 56억 FA 계약 (최종년)' },
    박찬호: { years: 4, yearsRemaining: 4, annualSalary: 11, signingBonus: 20, totalValue: 64, currency: 'KRW', note: '4년 64억 FA 다년계약 (잔여 4년)' },
    플렉센: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
    잭로그: { years: 1, yearsRemaining: 1, annualSalary: 650000, signingBonus: 150000, totalValue: 800000, currency: 'USD', note: '외국인 1년 계약 ($800,000)' },
    카메론: { years: 1, yearsRemaining: 1, annualSalary: 700000, signingBonus: 200000, totalValue: 900000, currency: 'USD', note: '외국인 1년 계약 ($900,000)' },
  },
  KT: {
    허경민: { years: 4, yearsRemaining: 3, annualSalary: 6, signingBonus: 16, totalValue: 40, currency: 'KRW', note: '4년 40억 FA 다년계약 (잔여 3년)' },
    김현수: { years: 4, yearsRemaining: 3, annualSalary: 9, signingBonus: 12, totalValue: 48, currency: 'KRW', note: '4년 48억 FA 다년계약 (잔여 3년)' },
    장성우: { years: 4, yearsRemaining: 2, annualSalary: 7, signingBonus: 14, totalValue: 42, currency: 'KRW', note: '4년 42억 FA 다년계약 (잔여 2년)' },
    김상수: { years: 4, yearsRemaining: 1, annualSalary: 5, signingBonus: 9, totalValue: 29, currency: 'KRW', note: '4년 29억 FA 계약 (최종년)' },
    주권: { years: 4, yearsRemaining: 2, annualSalary: 3.5, signingBonus: 2, totalValue: 16, currency: 'KRW', note: '2+2년 16억 FA 다년계약 (잔여 2년)' },
    힐리어드: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
    사우어: { years: 1, yearsRemaining: 1, annualSalary: 750000, signingBonus: 200000, totalValue: 950000, currency: 'USD', note: '외국인 1년 계약 ($950,000)' },
  },
  SSG: {
    최정: { years: 4, yearsRemaining: 3, annualSalary: 20, signingBonus: 30, totalValue: 110, currency: 'KRW', note: '4년 110억 FA 다년계약 (잔여 3년)' },
    문승원: { years: 5, yearsRemaining: 1, annualSalary: 9, signingBonus: 10, totalValue: 55, currency: 'KRW', note: '5년 55억 비FA 다년계약 (최종년)' },
    노경은: { years: 3, yearsRemaining: 2, annualSalary: 6, signingBonus: 7, totalValue: 25, currency: 'KRW', note: '2+1년 25억 FA 다년계약 (잔여 2년)' },
    김재환: { years: 2, yearsRemaining: 2, annualSalary: 8, signingBonus: 6, totalValue: 22, currency: 'KRW', note: '2년 22억 FA 다년계약 (잔여 2년)' },
    에레디아: { years: 1, yearsRemaining: 1, annualSalary: 1600000, signingBonus: 200000, totalValue: 1800000, currency: 'USD', note: '외국인 재계약 ($1,800,000)' },
    화이트: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
  },
  삼성: {
    구자욱: { years: 5, yearsRemaining: 1, annualSalary: 20, signingBonus: 20, totalValue: 120, currency: 'KRW', note: '5년 120억 비FA 다년계약 (최종년)' },
    최원태: { years: 4, yearsRemaining: 3, annualSalary: 11, signingBonus: 26, totalValue: 70, currency: 'KRW', note: '4년 70억 FA 다년계약 (잔여 3년)' },
    강민호: { years: 2, yearsRemaining: 2, annualSalary: 3, signingBonus: 10, totalValue: 20, currency: 'KRW', note: '2년 최대 20억 FA 계약 (2026~2027 · 연봉 3억)' },
    김재윤: { years: 4, yearsRemaining: 2, annualSalary: 9.5, signingBonus: 20, totalValue: 58, currency: 'KRW', note: '4년 58억 FA 다년계약 (잔여 2년)' },
    류지혁: { years: 4, yearsRemaining: 3, annualSalary: 5, signingBonus: 6, totalValue: 26, currency: 'KRW', note: '4년 26억 FA 다년계약 (잔여 3년)' },
    최형우: { years: 2, yearsRemaining: 1, annualSalary: 10, signingBonus: 2, totalValue: 22, currency: 'KRW', note: '2년 22억 베테랑 계약 (최종년)' },
    후라도: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
    디아즈: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
  },
  NC: {
    박민우: { years: 8, yearsRemaining: 5, annualSalary: 14, signingBonus: 28, totalValue: 140, currency: 'KRW', note: '5+3년 140억 FA 다년계약 (잔여 5년)' },
    박건우: { years: 6, yearsRemaining: 2, annualSalary: 13, signingBonus: 22, totalValue: 100, currency: 'KRW', note: '6년 100억 FA 다년계약 (잔여 2년)' },
    구창모: { years: 6, yearsRemaining: 4, annualSalary: 18, signingBonus: 24, totalValue: 132, currency: 'KRW', note: '6년 132억 비FA 다년계약 (잔여 4년)' },
    임정호: { years: 3, yearsRemaining: 2, annualSalary: 3.5, signingBonus: 1.5, totalValue: 12, currency: 'KRW', note: '3년 12억 FA 다년계약 (잔여 2년)' },
    데이비슨: { years: 2, yearsRemaining: 1, annualSalary: 1200000, signingBonus: 300000, totalValue: 1500000, currency: 'USD', note: '외국인 1+1년 계약 ($1,500,000)' },
  },
  KIA: {
    나성범: { years: 6, yearsRemaining: 2, annualSalary: 18, signingBonus: 42, totalValue: 150, currency: 'KRW', note: '6년 150억 FA 다년계약 (잔여 2년)' },
    김선빈: { years: 3, yearsRemaining: 1, annualSalary: 8, signingBonus: 6, totalValue: 30, currency: 'KRW', note: '3년 30억 FA 계약 (최종년)' },
    양현종: { years: 4, yearsRemaining: 2, annualSalary: 9, signingBonus: 9, totalValue: 45, currency: 'KRW', note: '4년 45억 FA 다년계약 (잔여 2년)' },
    김태군: { years: 3, yearsRemaining: 1, annualSalary: 7, signingBonus: 4, totalValue: 25, currency: 'KRW', note: '3년 25억 비FA 다년계약 (최종년)' },
    네일: { years: 1, yearsRemaining: 1, annualSalary: 1600000, signingBonus: 200000, totalValue: 1800000, currency: 'USD', note: '외국인 재계약 ($1,800,000)' },
    올러: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
  },
  롯데: {
    유강남: { years: 4, yearsRemaining: 1, annualSalary: 12, signingBonus: 32, totalValue: 80, currency: 'KRW', note: '4년 80억 FA 계약 (최종년)' },
    박세웅: { years: 5, yearsRemaining: 2, annualSalary: 15, signingBonus: 15, totalValue: 90, currency: 'KRW', note: '5년 90억 비FA 다년계약 (잔여 2년)' },
    전준우: { years: 4, yearsRemaining: 2, annualSalary: 9.5, signingBonus: 9, totalValue: 47, currency: 'KRW', note: '4년 47억 FA 다년계약 (잔여 2년)' },
    김원중: { years: 4, yearsRemaining: 3, annualSalary: 9, signingBonus: 18, totalValue: 54, currency: 'KRW', note: '4년 54억 FA 다년계약 (잔여 3년)' },
    레이예스: { years: 1, yearsRemaining: 1, annualSalary: 1000000, signingBonus: 250000, totalValue: 1250000, currency: 'USD', note: '외국인 재계약 ($1,250,000)' },
    로드리게스: { years: 1, yearsRemaining: 1, annualSalary: 750000, signingBonus: 200000, totalValue: 950000, currency: 'USD', note: '외국인 1년 계약 ($950,000)' },
  },
  키움: {
    안치홍: { years: 6, yearsRemaining: 4, annualSalary: 9, signingBonus: 18, totalValue: 72, currency: 'KRW', note: '4+2년 72억 FA 다년계약 (잔여 4년)' },
    최주환: { years: 3, yearsRemaining: 2, annualSalary: 3.5, signingBonus: 1.5, totalValue: 12, currency: 'KRW', note: '2+1년 12억 다년계약 (잔여 2년)' },
    이형종: { years: 4, yearsRemaining: 1, annualSalary: 4, signingBonus: 4, totalValue: 20, currency: 'KRW', note: '4년 20억 퓨처스 FA 계약 (최종년)' },
    알칸타라: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
    와일스: { years: 1, yearsRemaining: 1, annualSalary: 650000, signingBonus: 200000, totalValue: 850000, currency: 'USD', note: '외국인 1년 계약 ($850,000)' },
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
    { name: '김도빈', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 53, potential: 73, uniformNumber: 101 },
    { name: '박성빈', role: '투수', position: 'SP', pitchRole: '선발', age: 20, ability: 52, potential: 77, uniformNumber: 102 },
    { name: '이민재', role: '타자', position: 'CF', age: 22, ability: 54, potential: 72, uniformNumber: 103 },
    { name: '정현석', role: '타자', position: 'C', age: 20, ability: 51, potential: 75, uniformNumber: 104 },
  ],
  LG: [
    { name: '박관우', role: '타자', position: 'RF', age: 20, ability: 54, potential: 78, uniformNumber: 101 },
    { name: '성동현', role: '투수', position: 'RP', pitchRole: '중간', age: 23, ability: 55, potential: 72, uniformNumber: 102 },
    { name: '김종운', role: '투수', position: 'SP', pitchRole: '선발', age: 20, ability: 53, potential: 80, uniformNumber: 103 },
    { name: '강민균', role: '타자', position: '2B', age: 22, ability: 52, potential: 71, uniformNumber: 104 },
  ],
  SSG: [
    { name: '이승민', role: '타자', position: 'LF', age: 20, ability: 53, potential: 76, uniformNumber: 101 },
    { name: '천범석', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 52, potential: 74, uniformNumber: 102 },
    { name: '신지환', role: '투수', position: 'SP', pitchRole: '선발', age: 20, ability: 51, potential: 75, uniformNumber: 103 },
    { name: '최윤석', role: '타자', position: 'SS', age: 21, ability: 53, potential: 73, uniformNumber: 104 },
  ],
  삼성: [
    { name: '박주혁', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 53, potential: 74, uniformNumber: 101 },
    { name: '김성경', role: '투수', position: 'SP', pitchRole: '선발', age: 22, ability: 54, potential: 75, uniformNumber: 102 },
    { name: '함수호', role: '타자', position: 'RF', age: 20, ability: 53, potential: 79, uniformNumber: 103 },
    { name: '차승준', role: '타자', position: '3B', age: 20, ability: 54, potential: 78, uniformNumber: 104 },
  ],
  NC: [
    { name: '김녹원', role: '투수', position: 'SP', pitchRole: '선발', age: 22, ability: 54, potential: 75, uniformNumber: 101 },
    { name: '박주찬', role: '타자', position: '2B', age: 23, ability: 55, potential: 71, uniformNumber: 102 },
    { name: '이세민', role: '타자', position: '1B', age: 20, ability: 52, potential: 74, uniformNumber: 103 },
    { name: '홍유원', role: '투수', position: 'RP', pitchRole: '추격조', age: 21, ability: 51, potential: 73, uniformNumber: 104 },
  ],
  KT: [
    { name: '김동현', role: '투수', position: 'SP', pitchRole: '선발', age: 20, ability: 55, potential: 81, uniformNumber: 101 },
    { name: '박건우', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 52, potential: 73, uniformNumber: 102 },
    { name: '오서진', role: '타자', position: 'SS', age: 20, ability: 53, potential: 75, uniformNumber: 103 },
    { name: '이용현', role: '타자', position: '3B', age: 22, ability: 52, potential: 72, uniformNumber: 104 },
  ],
  롯데: [
    { name: '박준우', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 54, potential: 76, uniformNumber: 101 },
    { name: '이태연', role: '투수', position: 'SP', pitchRole: '선발', age: 22, ability: 53, potential: 74, uniformNumber: 102 },
    { name: '소지호', role: '타자', position: '2B', age: 21, ability: 52, potential: 73, uniformNumber: 103 },
    { name: '강승구', role: '타자', position: 'CF', age: 20, ability: 53, potential: 75, uniformNumber: 104 },
  ],
  KIA: [
    { name: '성영탁', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 54, potential: 75, uniformNumber: 101 },
    { name: '김민주', role: '투수', position: 'SP', pitchRole: '선발', age: 22, ability: 53, potential: 73, uniformNumber: 102 },
    { name: '박재현', role: '타자', position: 'CF', age: 20, ability: 53, potential: 78, uniformNumber: 103 },
    { name: '정해원', role: '타자', position: '3B', age: 22, ability: 54, potential: 74, uniformNumber: 104 },
  ],
  두산: [
    { name: '김무빈', role: '투수', position: 'SP', pitchRole: '선발', age: 21, ability: 54, potential: 76, uniformNumber: 101 },
    { name: '임종성', role: '타자', position: '3B', age: 21, ability: 54, potential: 78, uniformNumber: 102 },
    { name: '여동건', role: '타자', position: '2B', age: 21, ability: 53, potential: 75, uniformNumber: 103 },
    { name: '박지호', role: '투수', position: 'RP', pitchRole: '중간', age: 22, ability: 53, potential: 72, uniformNumber: 104 },
  ],
  키움: [
    { name: '김서준', role: '투수', position: 'SP', pitchRole: '선발', age: 20, ability: 54, potential: 80, uniformNumber: 101 },
    { name: '어준서', role: '타자', position: 'SS', age: 20, ability: 54, potential: 78, uniformNumber: 102 },
    { name: '염승원', role: '타자', position: '2B', age: 20, ability: 53, potential: 76, uniformNumber: 103 },
    { name: '손힘찬', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 51, potential: 73, uniformNumber: 104 },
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
    // 신인·육성 동명이인, 2027 FA 승인 선수, 이미 2027 DB에 반영된 다년계약(예: 문승원 ~2029)은 2026 기준 시드로 덮어쓰지 않음
    if (
      contractOverride &&
      !isHomonymAgeMismatch &&
      !isYoungDraftOrDevRookie &&
      !isAlreadyFaOrDeparted &&
      !hasConfirmedModernMultiYear
    ) {
      if (options.preserveHanwhaMasterContracts && p.teamId === '한화') {
        // Keep v4.60.30 master contract status intact, only enrich years/note where already multi-year or unconfirmed
        if (p.contract.status === '미확인' || p.name === '류현진') {
          p.contract.years = contractOverride.years;
          p.contract.yearsRemaining = contractOverride.yearsRemaining;
          if (p.name !== '류현진') {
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
  // kboOfficialId가 없는 신인·육성·가상 동명이인(예: KIA 신인 김선빈 D2027-043)이 베테랑 등번호(#3)를 이름으로 오상속하지 않도록 차단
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
