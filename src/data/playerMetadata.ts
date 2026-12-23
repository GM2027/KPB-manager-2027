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
  '요닌 치리노즈': '베네수엘라',
  치리노즈: '베네수엘라',
  '앤더즈 톨허스토': '미국',
  톨허스토: '미국',
  '오스턴 둔': '미국',
  오스턴: '미국',
  '라클런 웰즈': '호주',
  웰즈: '호주',
  '트리스턴 백': '미국',
  벡: '미국',
  '준 케네딘': '호주',
  케네딘: '호주',
  // 한화
  '윌캘 에르난데즈': '베네수엘라',
  에르난데즈: '베네수엘라',
  '오안 화이토': '미국',
  페라저: '베네수엘라',
  '요나준 페라저': '베네수엘라',
  왕옌창: '대만',
  '트로우 왓센': '미국',
  왓센: '미국',
  '제신 숄튼즈': '미국',
  숄튼즈: '미국',
  // SSG
  '미친 화이토': '미국',
  화이토: '미국',
  '앤서닌 베니지아누': '미국',
  베니지아누: '미국',
  '기예르무 에레디오': '쿠바',
  에레디오: '쿠바',
  '다케도 쇼토': '일본',
  다케도: '일본',
  타케도: '일본',
  '페드라 아빌로': '베네수엘라',
  아빌로: '베네수엘라',
  '라이안 리차드센': '미국',
  리차드센: '미국',
  '리즈 하인스': '미국',
  하인스: '미국',
  '이와시토 다이킨': '일본',
  이와시토: '일본',
  // 삼성
  '아리알 후라드': '파나마',
  후라드: '파나마',
  '젝 오러클룬': '호주',
  오러클룬: '호주',
  '멧 매눙': '미국',
  매눙: '미국',
  '르안 디아스': '도미니카공화국',
  디아스: '도미니카공화국',
  '미야진 유로': '일본',
  미야진: '일본',
  // NC
  '라일린 톰센': '미국',
  라일린: '미국',
  '커티즈 테일렌': '캐나다',
  테일렌: '캐나다',
  '멧 데이비센': '미국',
  데이비센: '미국',
  '도도 나쓰킨': '일본',
  토도: '일본',
  // KT
  '멧 사우아': '미국',
  사우아: '미국',
  '케일랍 보쉴린': '미국',
  보쉴린: '미국',
  '셈 힐리어도': '미국',
  힐리어도: '미국',
  '스기모트 고킨': '일본',
  '스기모트 코우킨': '일본',
  스기모트: '일본',
  '데이비즈 대니알': '미국',
  대니알: '미국',
  '루이즈 소푸': '호주',
  소푸: '호주',
  // 롯데
  '엘분 로드리게즈': '도미니카공화국',
  로드리게즈: '도미니카공화국',
  '제러민 비슬린': '미국',
  비슬린: '미국',
  '빅텐 레이예즈': '베네수엘라',
  레이예즈: '베네수엘라',
  '교야머 마사여': '일본',
  교야머: '일본',
  쿄야머: '일본',
  '이이무로 쇼토': '일본',
  이이무로: '일본',
  // KIA
  '제임즈 네이르': '미국',
  네이르: '미국',
  '애담 올렌': '미국',
  올렌: '미국',
  '해럴도 카스트라': '베네수엘라',
  카스트라: '베네수엘라',
  '제리도 데이르': '호주',
  데이르: '호주',
  '시라카워 케이수': '일본',
  시라카워: '일본',
  // 두산
  '젝 로고': '미국',
  잭로고: '미국',
  '크리즈 플렉슨': '미국',
  플렉슨: '미국',
  '다스 카메룬': '미국',
  카메룬: '미국',
  '다무로 이치라': '일본',
  다무로: '일본',
  타무로: '일본',
  '호소 수아레스': '베네수엘라',
  수아레스: '베네수엘라',
  '타카도 타쿠트': '일본',
  타카도: '일본',
  // 키움
  '라올 알칸타로': '도미니카공화국',
  알칸타로: '도미니카공화국',
  '네이산 와일즈': '미국',
  와일즈: '미국',
  '트렌틴 브룩즈': '미국',
  브룩즈: '미국',
  '가나쿠부 유트': '일본',
  유트: '일본',
  '케스틴 히우로': '미국',
  히우로: '미국',
  '후쿠타닌 코진': '일본',
  후쿠타닌: '일본',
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
  '요닌 치리노즈': 'APB 마이애미 리프스 · AAA 잭슨빌 점보슈림프',
  치리노즈: 'APB 마이애미 리프스 · AAA 잭슨빌 점보슈림프',
  '앤더즈 톨허스토': 'AAA 버팔로 바이슨스 (토론토 산하)',
  톨허스토: 'AAA 버팔로 바이슨스 (토론토 산하)',
  '오스턴 둔': 'APB 샌프란시스코 골든스 · AAA 새크라멘토',
  오스턴: 'APB 샌프란시스코 골든스 · AAA 새크라멘토',
  '라클런 웰즈': 'ABL 멜버른 에이시스 · AA 위치타 (미네소타 산하)',
  웰즈: 'ABL 멜버른 에이시스 · AA 위치타 (미네소타 산하)',
  '트리스턴 백': 'APB 샌프란시스코 골든스 · AAA 새크라멘토',
  '준 케네딘': 'ABL 멜버른 에이시스 · KBO LG 트윈스',
  // 한화
  '윌캘 에르난데즈': 'AAA 디트로이트 모터스 (디트로이트 산하)',
  '오안 화이토': 'APB 텍사스 론스타즈 · AAA 라운드록 익스프레스',
  '한화:화이토': 'APB 텍사스 론스타즈 · AAA 라운드록 익스프레스',
  페라저: 'AAA 아이오와 컵스 (시카고 레이크프론트 산하)',
  '요나준 페라저': 'AAA 아이오와 컵스 (시카고 레이크프론트 산하)',
  왕옌창: 'JPB 센다이 이글윙스 (2군)',
  '트로우 왓센': 'AAA 버팔로 바이슨스 (토론토 산하)',
  '제신 숄튼즈': 'APB 탬파베이 선레이즈 · APB 시카고 사우스사이더스',
  // SSG
  '미친 화이토': 'APB 밀워키 파운더스 · AAA 내슈빌 사운즈',
  'SSG:화이토': 'APB 밀워키 파운더스 · AAA 내슈빌 사운즈',
  화이토: 'APB 밀워키 파운더스 · AAA 내슈빌 사운즈',
  '앤서닌 베니지아누': 'APB 마이애미 리프스 · AAA 잭슨빌 점보슈림프',
  베니지아누: 'APB 마이애미 리프스 · AAA 잭슨빌 점보슈림프',
  '기예르무 에레디오': 'APB 애틀랜타 피닉스 · KBO SSG',
  에레디오: 'APB 애틀랜타 피닉스 · KBO SSG',
  '다케도 쇼토': 'JPB 후쿠오카 팔콘스',
  다케도: 'JPB 후쿠오카 팔콘스',
  '페드라 아빌로': 'APB 클리블랜드 센티널스 · KBO SSG 랜더스',
  '라이안 리차드센': 'APB 신시내티 리버맨 · APB 밀워키 파운더스',
  '리즈 하인스': 'APB 신시내티 리버맨 · AAA 루이빌 배츠',
  '이와시토 다이킨': 'JPB 지바 웨이브스 마린스 · 일본 독립리그 MVP',
  // 삼성
  '아리알 후라드': 'APB 뉴욕 메트로스 · KBO 키움 히어로즈',
  후라드: 'APB 뉴욕 메트로스 · KBO 키움 히어로즈',
  '젝 오러클룬': 'APB 새크라멘토 오크스 · AAA 라스베이거스',
  오러클룬: 'APB 새크라멘토 오크스 · AAA 라스베이거스',
  '르안 디아스': 'APB 마이애미 리프스 · LMB 멕시코시티',
  디아스: 'APB 마이애미 리프스 · LMB 멕시코시티',
  '미야진 유로': 'JPB 요코하마 Yokohama Bluestars 요코하마 블루스타즈 (2군)',
  미야진: 'JPB 요코하마 Yokohama Bluestars 요코하마 블루스타즈 (2군)',
  // NC
  '라일린 톰센': 'AAA 아이오와 컵스 (시카고 레이크프론트 산하)',
  라일린: 'AAA 아이오와 컵스 (시카고 레이크프론트 산하)',
  '커티즈 테일렌': 'AAA 오마하 스톰체이서스 (캔자스시티 산하)',
  테일렌: 'AAA 오마하 스톰체이서스 (캔자스시티 산하)',
  '멧 데이비센': 'JPB 히로시마 크림슨스 · APB 시카고 사우스사이더스',
  데이비센: 'JPB 히로시마 크림슨스 · APB 시카고 사우스사이더스',
  '도도 나쓰킨': 'JPB 도쿄 오렌지스',
  토도: 'JPB 도쿄 오렌지스',
  // KT
  '멧 사우아': 'APB 캔자스시티 크라운스 · AAA 오클라호마시티',
  사우아: 'APB 캔자스시티 크라운스 · AAA 오클라호마시티',
  '케일랍 보쉴린': 'APB 미네소타 프로스트 · AAA 세인트폴 세인츠',
  보쉴린: 'APB 미네소타 프로스트 · AAA 세인트폴 세인츠',
  '셈 힐리어도': 'APB 콜로라도 서밋츠 · AAA 앨버커키',
  힐리어도: 'APB 콜로라도 서밋츠 · AAA 앨버커키',
  '스기모트 고킨': 'JPB 독립리그 도쿠시마 인디고삭스',
  스기모트: 'JPB 독립리그 도쿠시마 인디고삭스',
  '데이비즈 대니알': 'APB 애너하임 헤일로스 · KBO KT 위즈',
  '루이즈 소푸': 'APB 미네소타 프로스트 · ABL 멜버른 에이시스',
  // 롯데
  '엘분 로드리게즈': 'JPB 도쿄 신주쿠 스위프츠 신주쿠 스위프츠 · APB 밀워키',
  로드리게즈: 'JPB 도쿄 신주쿠 스위프츠 신주쿠 스위프츠 · APB 밀워키',
  '제러민 비슬린': 'JPB 오사카 뱅갈스 · APB 토론토 노스윙스',
  비슬린: 'JPB 오사카 뱅갈스 · APB 토론토 노스윙스',
  '빅텐 레이예즈': 'APB 디트로이트 모터스 · AAA 샬럿 나이츠',
  레이예즈: 'APB 디트로이트 모터스 · AAA 샬럿 나이츠',
  '교야머 마사여': 'JPB 요코하마 Yokohama Bluestars 요코하마 블루스타즈',
  교야머: 'JPB 요코하마 Yokohama Bluestars 요코하마 블루스타즈',
  '이이무로 쇼토': '일본 사회인야구 · KBO 롯데 자이언츠',
  // KIA
  '제임즈 네이르': 'APB 세인트루이스 아처스 · AAA 멤피스 레드버즈',
  네이르: 'APB 세인트루이스 아처스 · AAA 멤피스 레드버즈',
  '애담 올렌': 'APB 마이애미 리프스 · AAA 잭슨빌 점보슈림프',
  올렌: 'APB 마이애미 리프스 · AAA 잭슨빌 점보슈림프',
  '해럴도 카스트라': 'APB 콜로라도 서밋츠 · LMB 멕시코리그',
  카스트라: 'APB 콜로라도 서밋츠 · LMB 멕시코리그',
  '제리도 데이르': 'ABL 멜버른 에이시스 · AAA 엘파소 (샌디에이고 산하)',
  데이르: 'ABL 멜버른 에이시스 · AAA 엘파소 (샌디에이고 산하)',
  '시라카워 케이수': '일본 독립리그 도쿠시마 · KBO SSG·두산·KIA',
  // 두산
  '젝 로고': 'APB LA 모나크스 · AAA 오클라호마시티',
  잭로고: 'APB LA 모나크스 · AAA 오클라호마시티',
  '크리즈 플렉슨': 'APB 시카고 사우스사이더스 · KBO 두산 베어스',
  플렉슨: 'APB 시카고 사우스사이더스 · KBO 두산 베어스',
  '다스 카메룬': 'APB 새크라멘토 오크스 · AAA 라스베이거스',
  카메룬: 'APB 새크라멘토 오크스 · AAA 라스베이거스',
  '다무로 이치라': 'JPB 사이타마 킹스',
  다무로: 'JPB 사이타마 킹스',
  '호소 수아레스': 'APB 애너하임 헤일로스 · APB 애틀랜타 피닉스',
  '타카도 타쿠트': '일본 독립리그 · KBO 두산 베어스',
  // 키움
  '라올 알칸타로': 'JPB 오사카 뱅갈스 · KBO 두산 베어스',
  알칸타로: 'JPB 오사카 뱅갈스 · KBO 두산 베어스',
  '네이산 와일즈': 'AAA 더럼 불스 (탬파베이 산하)',
  와일즈: 'AAA 더럼 불스 (탬파베이 산하)',
  '트렌틴 브룩즈': 'APB 샌프란시스코 골든스 · AAA 새크라멘토',
  브룩즈: 'APB 샌프란시스코 골든스 · AAA 새크라멘토',
  '가나쿠부 유트': 'JPB 도쿄 신주쿠 스위프츠 신주쿠 스위프츠',
  유트: 'JPB 도쿄 신주쿠 스위프츠 신주쿠 스위프츠',
  '케스틴 히우로': 'APB 밀워키 파운더스 · KBO 키움 히어로즈',
  '후쿠타닌 코진': 'JPB 나고야 와이번스 · JPB 홋카이도 닛폰햄 삿포로 노스스타즈',
};

/**
 * 2026 KBO 타 구단 개막 주전 9인 실존 자연 포지션 + 고유 선발 수비 위치 매핑 (한 자리에 한 포지션, DH는 타 포지션 겸임 가능)
 */
export const REAL_KBO_HITTER_POSITIONS: Record<
  TeamId,
  Record<string, { position: Position; lineupPos?: Position }>
> = {
  한화: {
    문현범: { position: 'LF', lineupPos: 'LF' },
    페라저: { position: 'RF', lineupPos: 'RF' },
    노시훈: { position: '3B', lineupPos: '3B' },
    강백후: { position: 'DH', lineupPos: 'DH' },
    채은승: { position: '1B', lineupPos: '1B' },
    허인수: { position: 'C', lineupPos: 'C' },
    황영준: { position: '2B', lineupPos: '2B' },
    이진윤: { position: 'CF', lineupPos: 'CF' },
    심우진: { position: 'SS', lineupPos: 'SS' },
  },
  LG: {
    홍창규: { position: 'RF', lineupPos: 'RF' },
    문성준: { position: 'LF', lineupPos: 'LF' },
    문보강: { position: '3B', lineupPos: '3B' },
    오스턴: { position: '1B', lineupPos: '1B' },
    박동완: { position: 'C', lineupPos: 'C' },
    오지훈: { position: 'SS', lineupPos: 'SS' },
    박해문: { position: 'CF', lineupPos: 'CF' },
    신민제: { position: '2B', lineupPos: '2B' },
    구본현: { position: '3B', lineupPos: 'DH' },
  },
  두산: {
    정수범: { position: 'CF', lineupPos: 'CF' },
    김민섭: { position: 'LF', lineupPos: 'LF' },
    양의진: { position: 'C', lineupPos: 'C' },
    양석훈: { position: '1B', lineupPos: '1B' },
    카메룬: { position: 'RF', lineupPos: 'RF' },
    강승후: { position: '2B', lineupPos: '2B' },
    박찬후: { position: 'SS', lineupPos: 'SS' },
    오명준: { position: '3B', lineupPos: '3B' },
    조수현: { position: 'LF', lineupPos: 'DH' },
  },
  KT: {
    배정도: { position: 'CF', lineupPos: 'CF' },
    김현서: { position: 'DH', lineupPos: 'DH' },
    안현문: { position: 'RF', lineupPos: 'RF' },
    장성욱: { position: 'C', lineupPos: 'C' },
    허경문: { position: '3B', lineupPos: '3B' },
    힐리어도: { position: 'LF', lineupPos: 'LF' },
    김상서: { position: 'SS', lineupPos: 'SS' },
    오윤식: { position: '2B', lineupPos: '2B' },
    최원진: { position: 'LF', lineupPos: 'LF' },
    최지문: { position: '1B', lineupPos: '1B' },
  },
  키움: {
    이주훈: { position: 'CF', lineupPos: 'CF' },
    김태준: { position: 'SS', lineupPos: 'SS' },
    브룩즈: { position: '1B', lineupPos: '1B' },
    최주훈: { position: '3B', lineupPos: '3B' },
    임지연: { position: 'LF', lineupPos: 'DH' },
    이형중: { position: 'RF', lineupPos: 'RF' },
    김건현: { position: 'C', lineupPos: 'C' },
    안치호: { position: '2B', lineupPos: '2B' },
    박수중: { position: 'LF', lineupPos: 'LF' },
  },
  SSG: {
    최지현: { position: 'CF', lineupPos: 'CF' },
    박성하: { position: 'SS', lineupPos: 'SS' },
    최진: { position: '3B', lineupPos: '3B' },
    구자우: { position: 'LF', lineupPos: 'LF' },
    '리즈 하인스': { position: 'RF', lineupPos: 'RF' },
    에레디오: { position: 'LF', lineupPos: 'LF' },
    김재우: { position: 'DH', lineupPos: 'DH' },
    고명진: { position: '1B', lineupPos: '1B' },
    오태준: { position: 'RF', lineupPos: 'RF' },
    조형욱: { position: 'C', lineupPos: 'C' },
    정준제: { position: '2B', lineupPos: '2B' },
  },
  NC: {
    박민욱: { position: '2B', lineupPos: '2B' },
    김주완: { position: 'SS', lineupPos: 'SS' },
    박건욱: { position: 'RF', lineupPos: 'RF' },
    데이비센: { position: '1B', lineupPos: '1B' },
    권희도: { position: 'LF', lineupPos: 'LF' },
    김휘진: { position: '3B', lineupPos: '3B' },
    서호찬: { position: '3B', lineupPos: 'DH' },
    김형진: { position: 'C', lineupPos: 'C' },
    천재훈: { position: 'CF', lineupPos: 'CF' },
  },
  KIA: {
    김도용: { position: '3B', lineupPos: '3B' },
    김선범: { position: '2B', lineupPos: '2B' },
    나성빈: { position: 'RF', lineupPos: 'RF' },
    김호훈: { position: 'CF', lineupPos: 'CF' },
    카스트라: { position: '1B', lineupPos: '1B' },
    오선욱: { position: 'LF', lineupPos: 'LF' },
    변우현: { position: '1B', lineupPos: '1B' },
    한준서: { position: 'C', lineupPos: 'C' },
    윤도훈: { position: '2B', lineupPos: 'DH' },
  },
  삼성: {
    김지철: { position: 'CF', lineupPos: 'CF' },
    구자우: { position: 'LF', lineupPos: 'LF' },
    디아스: { position: '1B', lineupPos: '1B' },
    최형욱: { position: 'DH', lineupPos: 'DH' },
    김영용: { position: '3B', lineupPos: '3B' },
    이재훈: { position: 'SS', lineupPos: 'SS' },
    강민후: { position: 'C', lineupPos: 'C' },
    류지훈: { position: '2B', lineupPos: '2B' },
    김성연: { position: 'RF', lineupPos: 'RF' },
  },
  롯데: {
    황성범: { position: 'CF', lineupPos: 'CF' },
    윤동휘: { position: 'RF', lineupPos: 'RF' },
    레이예즈: { position: 'LF', lineupPos: 'LF' },
    전준욱: { position: 'DH', lineupPos: 'DH' },
    손호용: { position: '3B', lineupPos: '3B' },
    전민제: { position: 'SS', lineupPos: 'SS' },
    유강민: { position: 'C', lineupPos: 'C' },
    한태준: { position: '2B', lineupPos: '2B' },
    장두승: { position: 'CF', lineupPos: 'DH' },
  },
  신생: {},
};

/**
 * 아시안게임 금메달 / 올림픽 메달 등으로 병역 특례 면제를 받은 현역 국내 선수 명단
 */
export const REAL_MILITARY_EXEMPT_PLAYERS = new Set<string>([
  '류현준',
  '문동준',
  '노시훈',
  '강백후',
  '박해문',
  '오지훈',
  '문보강',
  '곽범',
  '김현서',
  '박영훈',
  '최지현',
  '박성하',
  '최진',
  '박민욱',
  '김주완',
  '김형진',
  '박건욱',
  '양현중',
  '나성빈',
  '최지빈',
  '정해용',
  '김지철',
  '구자우',
  '강민후',
  '원태일',
  '윤동휘',
  '박세용',
  '양의진',
  '허경문',
  '정수범',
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
    playerName: '이승열',
    teamId: '삼성',
    uniformNumber: 36,
    role: '타자',
    activeYears: '1995-2017',
    retiredYear: 2017,
    careerSummary: 'KBO 정규시즌 MVP 5회 · 단일시즌 56홈런 · 한국시리즈 우승 4회',
    notableStats: '1,906경기 타율 .302 · 2,156안타 · 467홈런 · 1,498타점 · 1,355득점',
  },
  {
    playerName: '이대후',
    teamId: '롯데',
    uniformNumber: 10,
    role: '타자',
    activeYears: '2001-2022',
    retiredYear: 2022,
    careerSummary: '2010 KBO 타격 7관왕 · MVP · 골든글러브 7회 · 롯데 프랜차이즈 스타',
    notableStats: '1,971경기 타율 .309 · 2,199안타 · 374홈런 · 1,425타점',
  },
  {
    playerName: '최동완',
    teamId: '롯데',
    uniformNumber: 11,
    role: '투수',
    activeYears: '1983-1990',
    retiredYear: 2011,
    careerSummary: '1984 한국시리즈 홀로 4승 · 정규시즌 MVP · KBO 최우수 선발투수상 제정',
    notableStats: '248경기 103승 74패 26세이브 · 평균자책점 2.46 · 1,019탈삼진 · 1,414⅔이닝',
  },
  {
    playerName: '선동연',
    teamId: 'KIA',
    uniformNumber: 18,
    role: '투수',
    activeYears: '1985-1995',
    retiredYear: 1996,
    careerSummary: '무등산 폭격기 · KBO MVP 3회 · 평균자책점 1위 8회 · 통산 ERA 1.20',
    notableStats: '367경기 146승 40패 132세이브 · 평균자책점 1.20 · 1,698탈삼진 · 1,647이닝',
  },
  {
    playerName: '이종빈',
    teamId: 'KIA',
    uniformNumber: 7,
    role: '타자',
    activeYears: '1993-2012',
    retiredYear: 2012,
    careerSummary: '바람의 아들 · 1994 시즌 타율 .393 / 84도루 · KBO MVP · KS MVP 2회',
    notableStats: '1,706경기 타율 .297 · 1,797안타 · 194홈런 · 510도루 · 1,100득점',
  },
  {
    playerName: '송진욱',
    teamId: '한화',
    uniformNumber: 21,
    role: '투수',
    activeYears: '1989-2009',
    retiredYear: 2009,
    careerSummary: 'KBO 최초 200승 · 3,000이닝 달성 · 역대 통산 최다승(210승) · 최다이닝',
    notableStats: '672경기 210승 153패 103세이브 · 평균자책점 3.51 · 2,048탈삼진 · 3,003이닝',
  },
  {
    playerName: '장종현',
    teamId: '한화',
    uniformNumber: 35,
    role: '타자',
    activeYears: '1987-2005',
    retiredYear: 2005,
    careerSummary: '연습생 신화 · KBO 최초 40홈런(1992) · MVP 2회 · 홈런왕 3연패',
    notableStats: '1,950경기 타율 .281 · 1,771안타 · 340홈런 · 1,145타점',
  },
  {
    playerName: '정민찬',
    teamId: '한화',
    uniformNumber: 23,
    role: '투수',
    activeYears: '1992-2009',
    retiredYear: 2009,
    careerSummary: '1999 한국시리즈 우승 에이스 · KBO 노히트노런 달성 · 통산 161승',
    notableStats: '393경기 161승 128패 10세이브 · 평균자책점 3.51 · 1,661탈삼진 · 2,394⅔이닝',
  },
  {
    playerName: '김태규',
    teamId: '한화',
    uniformNumber: 52,
    role: '타자',
    activeYears: '2001-2020',
    retiredYear: 2021,
    careerSummary: '2001 신인왕 · 2008 홈런왕 · 86경기 연속 출루 KBO 신기록',
    notableStats: '2,015경기 타율 .320 · 2,209안타 · 311홈런 · 1,358타점 · 출루율 .421',
  },
  {
    playerName: '박용태',
    teamId: 'LG',
    uniformNumber: 33,
    role: '타자',
    activeYears: '2002-2020',
    retiredYear: 2022,
    careerSummary: 'LG 원클럽맨 · 2009 타격왕 · 골든글러브 4회 · KBO 최초 2,500안타',
    notableStats: '2,237경기 타율 .308 · 2,504안타 · 213홈런 · 1,192타점 · 313도루',
  },
  {
    playerName: '이병균',
    teamId: 'LG',
    uniformNumber: 9,
    role: '타자',
    activeYears: '1997-2016',
    retiredYear: 2017,
    careerSummary: '적토마 · 1997 신인왕 · 타격왕 2회 · 최다안타 4회 · 골든글러브 7회',
    notableStats: '1,741경기 타율 .311 · 2,043안타 · 161홈런 · 972타점',
  },
  {
    playerName: '김용서',
    teamId: 'LG',
    uniformNumber: 41,
    role: '투수',
    activeYears: '1985-2000',
    retiredYear: 1999,
    careerSummary: '노송 · 1990/1994 한국시리즈 MVP 2회 · KBO 최초 100승-200세이브',
    notableStats: '613경기 126승 89패 227세이브 · 평균자책점 2.98 · 1,146탈삼진',
  },
  {
    playerName: '양준현',
    teamId: '삼성',
    uniformNumber: 10,
    role: '타자',
    activeYears: '1993-2010',
    retiredYear: 2010,
    careerSummary: '양신 · 1993 신인왕 · 타격왕 4회 · 골든글러브 8회 · 만세타법 레전드',
    notableStats: '2,135경기 타율 .316 · 2,318안타 · 351홈런 · 1,389타점 · 1,278볼넷',
  },
  {
    playerName: '이만서',
    teamId: '삼성',
    uniformNumber: 22,
    role: '타자',
    activeYears: '1982-1997',
    retiredYear: 2003,
    careerSummary: '헐크 · KBO 1호 홈런 · 1984 트리플크라운 & MVP · 골든글러브 5회',
    notableStats: '1,449경기 타율 .296 · 1,276안타 · 252홈런 · 861타점',
  },
  {
    playerName: '박경원',
    teamId: 'SSG',
    uniformNumber: 26,
    role: '타자',
    activeYears: '1991-2013',
    retiredYear: 2014,
    careerSummary: '포수 최초 40홈런 & 2000 MVP · 4연타석 홈런 · 한국시리즈 우승 4회',
    notableStats: '2,043경기 타율 .249 · 1,480안타 · 314홈런 · 995타점',
  },
  {
    playerName: '박철선',
    teamId: '두산',
    uniformNumber: 21,
    role: '투수',
    activeYears: '1982-1996',
    retiredYear: 2002,
    careerSummary: '불사조 · 1982 원년 22연승 & MVP · 한국시리즈 우승 에이스',
    notableStats: '231경기 76승 53패 20세이브 · 평균자책점 2.95 · 635탈삼진',
  },
  {
    playerName: '김영선',
    teamId: '두산',
    uniformNumber: 54,
    role: '타자',
    activeYears: '1985-1986',
    retiredYear: 1986,
    careerSummary: 'KBO 역대 최초 영구결번(1986) · OB 베어스 유망주 포수 기림',
    notableStats: '1985 신인 1차지명 포수 · 구단 및 KBO 리그 최초 영구결번(#54)',
  },
  {
    playerName: '오승훈',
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
  류현준: { type: '드래프트', draftYear: 2006, draftRound: 1, draftPick: 2, label: '2006 2차 1R 전체 2번' },
  문동준: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 1, label: '2022 1차지명 (한화)' },
  김서훈: { type: '드래프트', draftYear: 2023, draftRound: 1, draftPick: 1, label: '2023 1R 전체 1번' },
  황준수: { type: '드래프트', draftYear: 2024, draftRound: 1, draftPick: 1, label: '2024 1R 전체 1번' },
  정우준: { type: '드래프트', draftYear: 2025, draftRound: 1, draftPick: 2, label: '2025 1R 전체 2번' },
  노시훈: { type: '드래프트', draftYear: 2019, draftRound: 1, draftPick: 3, label: '2019 2차 1R 전체 3번' },
  강백후: { type: '드래프트', draftYear: 2018, draftRound: 1, draftPick: 1, label: '2018 2차 1R 전체 1번' },
  문현범: { type: '드래프트', draftYear: 2023, draftRound: 2, draftPick: 11, label: '2023 2R 전체 11번' },
  허인수: { type: '드래프트', draftYear: 2022, draftRound: 2, draftPick: 11, label: '2022 2차 2R 전체 11번' },
  채은승: { type: '육성선수', draftYear: 2009, wasDevelopmental: true, label: '2009 육성선수 입단 → 정식 전환' },
  황영준: { type: '드래프트', draftYear: 2024, draftRound: 4, draftPick: 31, label: '2024 4R 전체 31번' },
  김도용: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 1, label: '2022 1차지명 (KIA)' },
  양현중: { type: '드래프트', draftYear: 2007, draftRound: 1, draftPick: 1, label: '2007 2차 1R 전체 1번' },
  이의린: { type: '드래프트', draftYear: 2021, draftRound: 1, draftPick: 1, label: '2021 1차지명 (KIA)' },
  정해용: { type: '드래프트', draftYear: 2020, draftRound: 1, draftPick: 1, label: '2020 1차지명 (KIA)' },
  나성빈: { type: '드래프트', draftYear: 2012, draftRound: 2, draftPick: 10, label: '2012 2R 전체 10번' },
  오지훈: { type: '드래프트', draftYear: 2009, draftRound: 1, draftPick: 1, label: '2009 1차지명 (LG)' },
  홍창규: { type: '드래프트', draftYear: 2016, draftRound: 3, draftPick: 27, label: '2016 2차 3R 전체 27번' },
  문보강: { type: '드래프트', draftYear: 2019, draftRound: 3, draftPick: 25, label: '2019 2차 3R 전체 25번' },
  임찬균: { type: '드래프트', draftYear: 2011, draftRound: 1, draftPick: 2, label: '2011 1R 전체 2번' },
  김진승: { type: '드래프트', draftYear: 2004, draftRound: 6, draftPick: 42, label: '2004 2차 6R 전체 42번' },
  김영욱: { type: '드래프트', draftYear: 2025, draftRound: 1, draftPick: 10, label: '2025 1R 전체 10번' },
  신민제: { type: '육성선수', draftYear: 2015, wasDevelopmental: true, label: '2015 육성선수 입단 → 정식 전환' },
  양의진: { type: '드래프트', draftYear: 2006, draftRound: 8, draftPick: 59, label: '2006 2차 8R 전체 59번' },
  곽범: { type: '드래프트', draftYear: 2018, draftRound: 1, draftPick: 1, label: '2018 1차지명 (두산)' },
  김택윤: { type: '드래프트', draftYear: 2024, draftRound: 1, draftPick: 2, label: '2024 1R 전체 2번' },
  정수범: { type: '드래프트', draftYear: 2009, draftRound: 5, draftPick: 39, label: '2009 2차 5R 전체 39번' },
  최진: { type: '드래프트', draftYear: 2005, draftRound: 1, draftPick: 1, label: '2005 1차지명 (SK/SSG)' },
  김재우: { type: '드래프트', draftYear: 2008, draftRound: 1, draftPick: 4, label: '2008 2차 1R 전체 4번' },
  조병훈: { type: '드래프트', draftYear: 2021, draftRound: 3, draftPick: 28, label: '2021 2차 3R 전체 28번' },
  최지현: { type: '드래프트', draftYear: 2020, draftRound: 3, draftPick: 30, label: '2020 2차 3R 전체 30번' },
  구자우: { type: '드래프트', draftYear: 2012, draftRound: 2, draftPick: 12, label: '2012 2R 전체 12번' },
  최형욱: { type: '드래프트', draftYear: 2002, draftRound: 6, draftPick: 48, label: '2002 2차 6R 전체 48번' },
  강민후: { type: '드래프트', draftYear: 2004, draftRound: 3, draftPick: 17, label: '2004 2차 3R 전체 17번' },
  김영용: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 3, label: '2022 2차 1R 전체 3번' },
  배찬성: { type: '드래프트', draftYear: 2025, draftRound: 1, draftPick: 3, label: '2025 1R 전체 3번' },
  이재훈: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 1, label: '2022 1차지명 (삼성)' },
  박민욱: { type: '드래프트', draftYear: 2012, draftRound: 1, draftPick: 9, label: '2012 1R 전체 9번' },
  구창준: { type: '드래프트', draftYear: 2015, draftRound: 1, draftPick: 3, label: '2015 2차 1R 전체 3번' },
  김주완: { type: '드래프트', draftYear: 2021, draftRound: 1, draftPick: 6, label: '2021 2차 1R 전체 6번' },
  소형진: { type: '드래프트', draftYear: 2020, draftRound: 1, draftPick: 1, label: '2020 1차지명 (KT)' },
  박영훈: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 1, label: '2022 1차지명 (KT)' },
  김현서: { type: '육성선수', draftYear: 2006, wasDevelopmental: true, label: '2006 육성선수 입단 → 정식 전환' },
  안현문: { type: '드래프트', draftYear: 2022, draftRound: 4, draftPick: 38, label: '2022 2차 4R 전체 38번' },
  윤동휘: { type: '드래프트', draftYear: 2022, draftRound: 3, draftPick: 24, label: '2022 2차 3R 전체 24번' },
  박세용: { type: '드래프트', draftYear: 2014, draftRound: 1, draftPick: 1, label: '2014 1차지명 (KT)' },
  전준욱: { type: '드래프트', draftYear: 2008, draftRound: 2, draftPick: 15, label: '2008 2차 2R 전체 15번' },
  정현욱: { type: '드래프트', draftYear: 2025, draftRound: 1, draftPick: 1, label: '2025 1R 전체 1번' },
  이주훈: { type: '드래프트', draftYear: 2020, draftRound: 2, draftPick: 13, label: '2020 2차 2R 전체 13번' },
  손아석: { type: '드래프트', draftYear: 2007, draftRound: 4, draftPick: 29, label: '2007 2차 4R 전체 29번' },
  정준제: { type: '드래프트', draftYear: 2024, draftRound: 5, draftPick: 50, label: '2024 5R 전체 50번 (대졸)' },
  이로우: { type: '드래프트', draftYear: 2023, draftRound: 1, draftPick: 5, label: '2023 1R 전체 5번' },
  조형욱: { type: '드래프트', draftYear: 2021, draftRound: 1, draftPick: 8, label: '2021 2차 1R 전체 8번' },
  고명진: { type: '드래프트', draftYear: 2021, draftRound: 2, draftPick: 18, label: '2021 2차 2R 전체 18번' },
  김건욱: { type: '드래프트', draftYear: 2021, draftRound: 1, draftPick: 1, label: '2021 1차지명 (SSG)' },
  원태일: { type: '드래프트', draftYear: 2019, draftRound: 1, draftPick: 1, label: '2019 1차지명 (삼성)' },
  김지철: { type: '드래프트', draftYear: 2020, draftRound: 2, draftPick: 15, label: '2020 2차 2R 전체 15번' },
  김휘진: { type: '드래프트', draftYear: 2021, draftRound: 1, draftPick: 9, label: '2021 2차 1R 전체 9번' },
  한태준: { type: '드래프트', draftYear: 2022, draftRound: 6, draftPick: 54, label: '2022 2차 6R 전체 54번' },
  이민식: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 1, label: '2022 1차지명 (롯데)' },
  윤도훈: { type: '드래프트', draftYear: 2022, draftRound: 2, draftPick: 15, label: '2022 2차 2R 전체 15번' },
  최지빈: { type: '드래프트', draftYear: 2022, draftRound: 1, draftPick: 5, label: '2022 2차 1R 전체 5번' },
  김민섭: { type: '드래프트', draftYear: 2023, draftRound: 1, draftPick: 3, label: '2023 1R 전체 3번' },
  오명준: { type: '드래프트', draftYear: 2020, draftRound: 6, draftPick: 59, label: '2020 2차 6R 전체 59번' },
  김건현: { type: '드래프트', draftYear: 2023, draftRound: 1, draftPick: 6, label: '2023 1R 전체 6번' },
  전준필: { type: '드래프트', draftYear: 2024, draftRound: 1, draftPick: 8, label: '2024 1R 전체 8번' },
  안우준: { type: '드래프트', draftYear: 2018, draftRound: 1, draftPick: 1, label: '2018 1차지명 (키움)' },
  박성하: { type: '드래프트', draftYear: 2017, draftRound: 2, draftPick: 16, label: '2017 2차 2R 전체 16번' },
};

/**
 * 2026 시즌 개막 시점 기준 KBO 실존 선수 1군 인정 등록 시즌 수 (현실 데뷔 연도·군복무·1군 등록일수 반영)
 * KBO 규약상 포스팅 시스템은 1군 등록일수 7시즌(시즌당 145일 = 1,015일) 충족 + 구단 동의 필수
 */
export const REAL_KBO_2026_SERVICE_YEARS: Record<string, number> = {
  // 2025 입단 (2026 개막 시점 1시즌)
  김영욱: 1,
  배찬성: 1,
  정현욱: 1,
  정우준: 1,
  김태현: 1,
  이율연: 1,
  박준선: 1,
  박재훈: 1,
  어준수: 1,
  // 2024 입단 (2026 개막 시점 1~2시즌)
  김택윤: 2,
  전준필: 2,
  정준제: 2,
  황준수: 2,
  황영준: 2,
  원상훈: 2,
  조대훈: 1,
  전미준: 1,
  육선열: 1,
  // 2023 입단 (2026 개막 시점 2~3시즌)
  김서훈: 3,
  문현범: 3,
  이로우: 3,
  김민섭: 3,
  윤영찬: 3,
  송영준: 3,
  박명건: 3,
  김건현: 2,
  김동훈: 2,
  이호승: 2,
  // 2022 입단 (2026 개막 시점 1~4시즌)
  김도용: 4,
  문동준: 4,
  박영훈: 4,
  윤동휘: 4,
  이재훈: 4,
  최지빈: 4,
  김영용: 3,
  안현문: 1,
  한태준: 2,
  이민식: 2,
  윤도훈: 1,
  황동한: 2,
  허인수: 2,
  김유승: 2,
  // 2021 입단 (2026 개막 시점 2~5시즌)
  김주완: 5,
  김휘진: 5,
  이의린: 4,
  이승환: 4,
  김진우: 4,
  최승영: 4,
  조병훈: 3,
  조형욱: 3,
  고명진: 3,
  김건욱: 2,
  장재용: 3,
  손성범: 3,
  김기종: 3,
  우강현: 2,
  이영범: 3,
  김현진: 4,
  // 2020 입단 (2026 개막 시점 2~6시즌)
  정해용: 6,
  김지철: 6,
  최지현: 6,
  소형진: 5,
  최준영: 5,
  이주훈: 3,
  오명준: 2,
  강현욱: 3,
  한승준: 3,
  임종철: 3,
  황동제: 3,
  박시호: 2,
  박시완: 2,
  최지경: 3,
  // 2019 입단 (2026 개막 시점 2~7시즌)
  노시훈: 7,
  원태일: 7,
  김영균: 6,
  문보강: 5,
  송명규: 5,
  변우현: 4,
  김윤서: 4,
  손동훈: 4,
  송찬준: 3,
  김대하: 3,
  김기현: 3,
  홍종필: 3,
  김도호: 3,
  김창표: 3,
  김동형: 3,
  원성진: 2,
  서동우: 2,
  // 2017~2018 입단 및 주요 주축
  강백후: 8,
  곽범: 7,
  박성하: 7,
  안우준: 6,
  정은완: 6,
  신민제: 6,
  홍창규: 8,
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
  최진: { seasons: 22, G: 2459, AB: 8487, H: 2430, HR: 538, RBI: 1681, R: 1560, BB: 1125, SB: 182 },
  최형욱: { seasons: 20, G: 2451, AB: 8837, H: 2734, HR: 437, RBI: 1843, R: 1426, BB: 1266, SB: 30 },
  손아석: { seasons: 20, G: 2223, AB: 8362, H: 2655, HR: 183, RBI: 1101, R: 1417, BB: 978, SB: 232 },
  김현서: { seasons: 18, G: 2081, AB: 7632, H: 2394, HR: 249, RBI: 1445, R: 1207, BB: 1030, SB: 63 },
  강민후: { seasons: 23, G: 2607, AB: 8335, H: 2303, HR: 363, RBI: 1371, R: 1043, BB: 875, SB: 34 },
  박해문: { seasons: 14, G: 1816, AB: 6469, H: 1839, HR: 65, RBI: 678, R: 1115, BB: 660, SB: 502 },
  양의진: { seasons: 18, G: 1832, AB: 6053, H: 1861, HR: 262, RBI: 1106, R: 878, BB: 730, SB: 45 },
  전준욱: { seasons: 17, G: 1720, AB: 6412, H: 1924, HR: 213, RBI: 970, R: 1054, BB: 580, SB: 139 },
  나성빈: { seasons: 13, G: 1383, AB: 5392, H: 1682, HR: 272, RBI: 1072, R: 991, BB: 538, SB: 100 },
  구자우: { seasons: 11, G: 1210, AB: 4722, H: 1495, HR: 167, RBI: 786, R: 879, BB: 470, SB: 140 },
  오지훈: { seasons: 17, G: 1858, AB: 6332, H: 1676, HR: 164, RBI: 866, R: 978, BB: 740, SB: 273 },
  박민욱: { seasons: 13, G: 1283, AB: 4738, H: 1515, HR: 39, RBI: 492, R: 861, BB: 525, SB: 275 },
  박건욱: { seasons: 14, G: 1256, AB: 4480, H: 1463, HR: 123, RBI: 678, R: 742, BB: 432, SB: 96 },
  김선범: { seasons: 17, G: 1625, AB: 5402, H: 1648, HR: 41, RBI: 621, R: 748, BB: 589, SB: 151 },
  김재우: { seasons: 15, G: 1380, AB: 4784, H: 1353, HR: 263, RBI: 932, R: 794, BB: 696, SB: 38 },
  강백후: { seasons: 8, G: 802, AB: 3001, H: 922, HR: 121, RBI: 504, R: 499, BB: 390, SB: 38 },
  노시훈: { seasons: 7, G: 694, AB: 2498, H: 656, HR: 92, RBI: 389, R: 344, BB: 312, SB: 20 },
  채은승: { seasons: 12, G: 1268, AB: 4496, H: 1312, HR: 139, RBI: 762, R: 584, BB: 356, SB: 39 },
  허경문: { seasons: 14, G: 1548, AB: 5094, H: 1483, HR: 60, RBI: 636, R: 765, BB: 410, SB: 125 },
  정수범: { seasons: 17, G: 1697, AB: 5471, H: 1532, HR: 36, RBI: 546, R: 922, BB: 551, SB: 332 },
  홍창규: { seasons: 8, G: 716, AB: 2545, H: 797, HR: 19, RBI: 265, R: 498, BB: 478, SB: 78 },
  김도용: { seasons: 4, G: 365, AB: 1390, H: 433, HR: 48, RBI: 175, R: 252, BB: 142, SB: 78 },
  오스턴: { seasons: 3, G: 279, AB: 1047, H: 331, HR: 55, RBI: 227, R: 186, BB: 114, SB: 19 },
  에레디오: { seasons: 3, G: 258, AB: 1014, H: 348, HR: 33, RBI: 194, R: 158, BB: 64, SB: 16 },
  // 투수 레전드 & 주축 (2026 시즌 종료 KBO 공식 기록 반영)
  양현중: { seasons: 20, G: 569, outs: 8344, W: 198, L: 133, SV: 0, HLD: 9, SO: 2270, ER: 1211, BB: 1049, H: 2758 },
  김진승: { seasons: 14, G: 819, outs: 2434, W: 58, L: 44, SV: 41, HLD: 178, SO: 796, ER: 372, BB: 279, H: 726 },
  류현준: { seasons: 9, G: 218, outs: 4281, W: 108, L: 60, SV: 1, HLD: 0, SO: 1373, ER: 465, BB: 407, H: 1272 },
  노경윤: { seasons: 20, G: 556, outs: 4168, W: 86, L: 95, SV: 10, HLD: 86, SO: 1061, ER: 749, BB: 619, H: 1439 },
  임찬균: { seasons: 14, G: 325, outs: 3628, W: 75, L: 78, SV: 8, HLD: 6, SO: 992, ER: 615, BB: 536, H: 1219 },
  박세용: { seasons: 11, G: 250, outs: 3783, W: 70, L: 78, SV: 0, HLD: 1, SO: 1046, ER: 651, BB: 472, H: 1301 },
  김재유: { seasons: 11, G: 546, outs: 1647, W: 48, L: 41, SV: 180, HLD: 42, SO: 605, ER: 220, BB: 187, H: 511 },
  김원종: { seasons: 11, G: 381, outs: 1545, W: 39, L: 49, SV: 132, HLD: 4, SO: 543, ER: 295, BB: 263, H: 525 },
  정해용: { seasons: 6, G: 271, outs: 849, W: 18, L: 20, SV: 121, HLD: 13, SO: 240, ER: 89, BB: 91, H: 264 },
  곽범: { seasons: 7, G: 127, outs: 1898, W: 42, L: 34, SV: 0, HLD: 4, SO: 552, ER: 274, BB: 306, H: 558 },
  문동준: { seasons: 4, G: 57, outs: 774, W: 16, L: 18, SV: 0, HLD: 2, SO: 227, ER: 125, BB: 105, H: 252 },
  최원탁: { seasons: 11, G: 217, outs: 3403, W: 78, L: 58, SV: 0, HLD: 0, SO: 822, ER: 549, BB: 381, H: 1210 },
  구창준: { seasons: 9, G: 174, outs: 2041, W: 47, L: 37, SV: 0, HLD: 4, SO: 688, ER: 278, BB: 280, H: 606 },
  소형진: { seasons: 5, G: 81, outs: 1353, W: 34, L: 19, SV: 0, HLD: 0, SO: 325, ER: 175, BB: 145, H: 460 },
  엄상빈: { seasons: 10, G: 305, outs: 2292, W: 45, L: 44, SV: 3, HLD: 28, SO: 683, ER: 409, BB: 281, H: 784 },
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
  // 2027 신규 드래프트 신인(해외복귀 최지문 제외) 및 가상·신규 신인은 베테랑 동명이인의 통산 기록 오상속·임의 연차 생성을 원천 차단
  const isFreshDraftRookie =
    ((player.id.startsWith('D2027-') || (player.acquisitionInfo?.draftYear !== undefined && player.acquisitionInfo.draftYear >= 2027)) &&
      player.name !== '최지문') ||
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
 * 특정 시즌(season)에 선수가 실제로 소속돼 뛴 KBO 구단을 판별.
 * - 오프시즌 연도 전환 전(예: 2028 시상식 직후) 차기 시즌(2029) FA 이적·보상선수·트레이드가 먼저 체결돼
 *   player.teamId가 새 구단으로 바뀌었더라도, 해당 시즌(2028) 성적은 이적 전 소속팀(예: NC)으로 보존합니다.
 */
export function resolvePlayerTeamIdForSeason(player: Player, season: number): TeamId {
  const hist = player.careerTeamHistory;
  if (Array.isArray(hist) && hist.length > 0) {
    const lastEntry = hist[hist.length - 1];
    if (lastEntry && lastEntry.fromSeason > season) {
      for (let i = hist.length - 2; i >= 0; i--) {
        const entry = hist[i];
        if (!entry || entry.league !== 'KBO' || !entry.teamId) continue;
        if (
          entry.fromSeason <= season &&
          (entry.toSeason === undefined || entry.toSeason === null || entry.toSeason >= season)
        ) {
          return entry.teamId;
        }
      }
      for (let i = hist.length - 2; i >= 0; i--) {
        const entry = hist[i];
        if (entry && entry.league === 'KBO' && entry.teamId && entry.fromSeason <= season) {
          return entry.teamId;
        }
      }
    }
  }

  if (
    player.formerTeamId &&
    (player.rosterTier === '해외이적' ||
      player.rosterTier === 'FA' ||
      player.rosterTier === '은퇴' ||
      player.rosterTier === '제외후보' ||
      (typeof player.signedAsFaSeason === 'number' && player.signedAsFaSeason > season) ||
      (typeof player.acquiredSeason === 'number' && player.acquiredSeason > season))
  ) {
    return player.formerTeamId;
  }

  return player.teamId;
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

  const resolvedTeamId = resolvePlayerTeamIdForSeason(player, season);
  const existingSameSeason = (player.historicalSeasons ?? []).find(
    (row) => row.season === season && Boolean(row.team)
  );
  const curG = safeStatNum((player.stats as BatterStats | PitcherStats | undefined)?.G);
  const preserveExistingTeam =
    resolvedTeamId === player.teamId &&
    Boolean(existingSameSeason?.team) &&
    curG > 0 &&
    safeStatNum(existingSameSeason?.G) === curG;
  const teamShort = preserveExistingTeam
    ? existingSameSeason!.team!
    : (KBO_TEAMS[resolvedTeamId]?.shortName ?? resolvedTeamId);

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
          : 'JPB 일본 프로야구'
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
  김준탁: { throws: 'R', bats: 'L' },
  박동완: { throws: 'R', bats: 'R' },
  이주현: { throws: 'R', bats: 'R' },
  구본현: { throws: 'R', bats: 'R' },
  문보강: { throws: 'R', bats: 'L' },
  문정범: { throws: 'R', bats: 'R' },
  손용진: { throws: 'R', bats: 'R' },
  신민제: { throws: 'R', bats: 'L' },
  오스턴: { throws: 'R', bats: 'R' },
  오지훈: { throws: 'R', bats: 'L' },
  천성후: { throws: 'R', bats: 'L' },
  문성준: { throws: 'L', bats: 'L' },
  박해문: { throws: 'R', bats: 'L' },
  송찬준: { throws: 'R', bats: 'R' },
  이재완: { throws: 'R', bats: 'R' },
  홍창규: { throws: 'R', bats: 'L' },
  이영범: { throws: 'R', bats: 'L' },
  김범식: { throws: 'R', bats: 'R' },
  안익현: { throws: 'L', bats: 'L' },
  최승문: { throws: 'R', bats: 'L' },
  김성재: { throws: 'R', bats: 'R' },
  최원용: { throws: 'R', bats: 'R' },
  김성운: { throws: 'R', bats: 'R' },
  박관욱: { throws: 'L', bats: 'L' },
  김민민: { throws: 'R', bats: 'R' },
  김현중: { throws: 'R', bats: 'R' },
  김주승: { throws: 'R', bats: 'R' },
  함창근: { throws: 'L', bats: 'L' },
  김정윤: { throws: 'R', bats: 'R' },
  추세훈: { throws: 'R', bats: 'R' },
  서영진: { throws: 'R', bats: 'R' },

  // 한화 이글스
  장규훈: { throws: 'R', bats: 'L' },
  최재현: { throws: 'R', bats: 'R' },
  허인수: { throws: 'R', bats: 'R' },
  강백후: { throws: 'R', bats: 'L' },
  노시훈: { throws: 'R', bats: 'R' },
  박정혁: { throws: 'R', bats: 'R' },
  심우진: { throws: 'R', bats: 'R' },
  이도연: { throws: 'R', bats: 'L' },
  채은승: { throws: 'R', bats: 'R' },
  한지연: { throws: 'R', bats: 'R' },
  황영준: { throws: 'R', bats: 'L' },
  김태영: { throws: 'R', bats: 'R' },
  문현범: { throws: 'R', bats: 'L' },
  오재완: { throws: 'R', bats: 'L' },
  유문: { throws: 'R', bats: 'R' },
  이진윤: { throws: 'R', bats: 'R' },
  최인후: { throws: 'L', bats: 'L' },
  페라저: { throws: 'R', bats: 'S' },
  정은완: { throws: 'R', bats: 'L' },
  이원식: { throws: 'R', bats: 'R' },
  임종철: { throws: 'R', bats: 'L' },
  권광문: { throws: 'L', bats: 'L' },
  김인훈: { throws: 'R', bats: 'L' },
  박상연: { throws: 'R', bats: 'R' },
  이상현: { throws: 'R', bats: 'L' },
  유로겸: { throws: 'R', bats: 'R' },
  배승서: { throws: 'R', bats: 'R' },
  이승환: { throws: 'R', bats: 'R' },
  정민균: { throws: 'R', bats: 'R' },
  최유범: { throws: 'R', bats: 'L' },
  이민제: { throws: 'L', bats: 'L' },
  허관휘: { throws: 'R', bats: 'R' },
  권현균: { throws: 'R', bats: 'R' },

  // KIA 타이거즈
  하주식: { throws: 'R', bats: 'L' },
  김태국: { throws: 'R', bats: 'R' },
  한준서: { throws: 'R', bats: 'L' },
  김도용: { throws: 'R', bats: 'R' },
  김선범: { throws: 'R', bats: 'R' },
  데이르: { throws: 'R', bats: 'R' },
  박상진: { throws: 'R', bats: 'L' },
  변우현: { throws: 'R', bats: 'R' },
  오선욱: { throws: 'L', bats: 'L' },
  윤도훈: { throws: 'R', bats: 'R' },
  이호윤: { throws: 'R', bats: 'L' },
  고종우: { throws: 'R', bats: 'L' },
  김민균: { throws: 'R', bats: 'R' },
  김호훈: { throws: 'R', bats: 'R' },
  나성빈: { throws: 'L', bats: 'L' },
  박재훈: { throws: 'R', bats: 'L' },
  박정운: { throws: 'L', bats: 'L' },
  카스트라: { throws: 'R', bats: 'L' },
  이창준: { throws: 'R', bats: 'R' },
  홍종필: { throws: 'R', bats: 'L' },
  김규승: { throws: 'R', bats: 'L' },
  정현찬: { throws: 'R', bats: 'L' },
  소크라테스: { throws: 'L', bats: 'L' },
  주효성: { throws: 'R', bats: 'L' },
  김석훈: { throws: 'R', bats: 'L' },
  황대일: { throws: 'R', bats: 'R' },
  이호문: { throws: 'R', bats: 'R' },
  노민현: { throws: 'R', bats: 'L' },
  박문: { throws: 'R', bats: 'L' },
  최정영: { throws: 'R', bats: 'L' },
  정해완: { throws: 'R', bats: 'R' },
  한승윤: { throws: 'R', bats: 'R' },

  // NC 다이노스
  손아석: { throws: 'R', bats: 'L' },
  김형진: { throws: 'R', bats: 'R' },
  안중연: { throws: 'R', bats: 'R' },
  김주완: { throws: 'R', bats: 'S' },
  김한준: { throws: 'R', bats: 'R' },
  김휘진: { throws: 'R', bats: 'R' },
  박민욱: { throws: 'R', bats: 'L' },
  서호찬: { throws: 'R', bats: 'R' },
  오태훈: { throws: 'R', bats: 'R' },
  최정완: { throws: 'R', bats: 'L' },
  권희도: { throws: 'R', bats: 'R' },
  박건욱: { throws: 'R', bats: 'R' },
  이우승: { throws: 'R', bats: 'R' },
  천재훈: { throws: 'R', bats: 'R' },
  도태현: { throws: 'R', bats: 'L' },
  박세현: { throws: 'R', bats: 'L' },
  박시완: { throws: 'L', bats: 'L' },
  오영서: { throws: 'R', bats: 'L' },
  박한겸: { throws: 'R', bats: 'R' },
  김성용: { throws: 'R', bats: 'R' },
  한석훈: { throws: 'L', bats: 'L' },
  고준훈: { throws: 'L', bats: 'L' },
  한재훈: { throws: 'R', bats: 'R' },
  신재일: { throws: 'R', bats: 'R' },
  오장하: { throws: 'R', bats: 'R' },
  김세현: { throws: 'R', bats: 'R' },
  윤준현: { throws: 'R', bats: 'R' },
  김정후: { throws: 'R', bats: 'R' },
  이희승: { throws: 'R', bats: 'R' },
  고승원: { throws: 'L', bats: 'L' },

  // SSG 랜더스
  이지용: { throws: 'R', bats: 'R' },
  조형욱: { throws: 'R', bats: 'R' },
  고명진: { throws: 'R', bats: 'R' },
  박성하: { throws: 'R', bats: 'L' },
  석정욱: { throws: 'R', bats: 'R' },
  정준제: { throws: 'R', bats: 'L' },
  최진: { throws: 'R', bats: 'R' },
  김재우: { throws: 'R', bats: 'L' },
  박지현: { throws: 'R', bats: 'R' },
  에레디오: { throws: 'L', bats: 'R' },
  오태준: { throws: 'R', bats: 'R' },
  최지현: { throws: 'L', bats: 'L' },
  하재현: { throws: 'R', bats: 'R' },
  한유준: { throws: 'L', bats: 'L' },
  전의선: { throws: 'R', bats: 'L' },
  김성훈: { throws: 'R', bats: 'R' },
  안상훈: { throws: 'R', bats: 'R' },
  최상민: { throws: 'L', bats: 'L' },
  홍대일: { throws: 'R', bats: 'R' },
  최준욱: { throws: 'R', bats: 'L' },
  김민신: { throws: 'R', bats: 'L' },
  현원휘: { throws: 'R', bats: 'R' },
  임근욱: { throws: 'R', bats: 'R' },
  신범서: { throws: 'R', bats: 'L' },
  문상진: { throws: 'R', bats: 'R' },
  채현욱: { throws: 'R', bats: 'R' },
  이율연: { throws: 'R', bats: 'R' },
  김태유: { throws: 'R', bats: 'R' },
  김창표: { throws: 'R', bats: 'L' },
  이승문: { throws: 'L', bats: 'L' },
  김수연: { throws: 'R', bats: 'R' },

  // 삼성 라이온즈
  강민후: { throws: 'R', bats: 'R' },
  김도호: { throws: 'R', bats: 'R' },
  김재선: { throws: 'R', bats: 'L' },
  김영용: { throws: 'R', bats: 'L' },
  디아스: { throws: 'L', bats: 'L' },
  류지훈: { throws: 'R', bats: 'L' },
  이재훈: { throws: 'R', bats: 'R' },
  전병욱: { throws: 'R', bats: 'R' },
  구자우: { throws: 'R', bats: 'L' },
  김성연: { throws: 'L', bats: 'L' },
  김지철: { throws: 'R', bats: 'L' },
  김헌준: { throws: 'R', bats: 'R' },
  박승균: { throws: 'R', bats: 'R' },
  윤정범: { throws: 'R', bats: 'L' },
  이성균: { throws: 'R', bats: 'R' },
  최형욱: { throws: 'R', bats: 'L' },
  김현진: { throws: 'L', bats: 'L' },
  박병후: { throws: 'R', bats: 'R' },
  이병현: { throws: 'R', bats: 'R' },
  김태환: { throws: 'R', bats: 'L' },
  '김태환(타)': { throws: 'R', bats: 'L' },
  양도건: { throws: 'R', bats: 'R' },
  이창영: { throws: 'R', bats: 'R' },
  김재승: { throws: 'R', bats: 'L' },
  홍현범: { throws: 'R', bats: 'L' },
  장승훈: { throws: 'R', bats: 'R' },
  이해성: { throws: 'R', bats: 'R' },
  심재현: { throws: 'R', bats: 'R' },
  차승진: { throws: 'R', bats: 'L' },
  박진욱: { throws: 'R', bats: 'R' },
  양우훈: { throws: 'R', bats: 'L' },
  함수후: { throws: 'L', bats: 'L' },
  김재훈: { throws: 'R', bats: 'R' },

  // 키움 히어로즈
  데이비센: { throws: 'R', bats: 'R' },
  김건현: { throws: 'R', bats: 'R' },
  김재형: { throws: 'R', bats: 'R' },
  김웅범: { throws: 'R', bats: 'L' },
  서건찬: { throws: 'R', bats: 'L' },
  안치호: { throws: 'R', bats: 'R' },
  최주훈: { throws: 'R', bats: 'L' },
  박찬현: { throws: 'R', bats: 'R' },
  브룩즈: { throws: 'L', bats: 'L' },
  이주훈: { throws: 'R', bats: 'L' },
  이형중: { throws: 'R', bats: 'R' },
  임병우: { throws: 'L', bats: 'L' },
  추재훈: { throws: 'L', bats: 'L' },
  송성민: { throws: 'R', bats: 'L' },
  김태준: { throws: 'R', bats: 'L' },
  이용균: { throws: 'L', bats: 'L' },
  변상건: { throws: 'R', bats: 'L' },
  고영욱: { throws: 'R', bats: 'R' },
  박주호: { throws: 'L', bats: 'L' },
  어준수: { throws: 'R', bats: 'L' },
  여동우: { throws: 'R', bats: 'R' },
  전태훈: { throws: 'R', bats: 'L' },
  박효진: { throws: 'R', bats: 'L' },
  임지연: { throws: 'R', bats: 'R' },
  원성진: { throws: 'R', bats: 'L' },
  김동훈: { throws: 'R', bats: 'R' },
  염승완: { throws: 'R', bats: 'R' },
  박수중: { throws: 'R', bats: 'R' },
  장재용: { throws: 'R', bats: 'R' },
  박성범: { throws: 'R', bats: 'R' },
  김병훈: { throws: 'R', bats: 'R' },
  주성완: { throws: 'R', bats: 'R' },
  송지호: { throws: 'R', bats: 'R' },

  // KT 위즈
  장성욱: { throws: 'R', bats: 'R' },
  조대훈: { throws: 'R', bats: 'R' },
  한승태: { throws: 'R', bats: 'R' },
  권동준: { throws: 'R', bats: 'L' },
  김상서: { throws: 'R', bats: 'R' },
  류현일: { throws: 'R', bats: 'L' },
  문상찬: { throws: 'R', bats: 'R' },
  오윤식: { throws: 'R', bats: 'R' },
  장준완: { throws: 'R', bats: 'R' },
  허경문: { throws: 'R', bats: 'R' },
  힐리어도: { throws: 'L', bats: 'L' },
  'KT:김민현': { throws: 'L', bats: 'L' },
  '두산:김민현': { throws: 'R', bats: 'R' },
  'KT:김민섭': { throws: 'R', bats: 'R' },
  '두산:김민섭': { throws: 'R', bats: 'L' },
  김민현: { throws: 'L', bats: 'L' },
  김현서: { throws: 'R', bats: 'L' },
  배정도: { throws: 'R', bats: 'R' },
  안현문: { throws: 'R', bats: 'R' },
  유준균: { throws: 'R', bats: 'L' },
  이정혁: { throws: 'R', bats: 'L' },
  장진현: { throws: 'R', bats: 'L' },
  최원진: { throws: 'R', bats: 'L' },
  최지문: { throws: 'R', bats: 'L' },
  황재규: { throws: 'R', bats: 'R' },
  오재일: { throws: 'L', bats: 'L' },
  강현욱: { throws: 'R', bats: 'R' },
  로하스: { throws: 'R', bats: 'S' },
  김병진: { throws: 'R', bats: 'L' },
  안치용: { throws: 'R', bats: 'L' },
  강민승: { throws: 'R', bats: 'R' },
  이정빈: { throws: 'L', bats: 'L' },
  안인선: { throws: 'R', bats: 'R' },
  최성문: { throws: 'L', bats: 'L' },
  임상욱: { throws: 'R', bats: 'L' },

  // 롯데 자이언츠
  손성범: { throws: 'R', bats: 'R' },
  유강민: { throws: 'R', bats: 'R' },
  고승문: { throws: 'R', bats: 'L' },
  김민승: { throws: 'R', bats: 'R' },
  나승열: { throws: 'R', bats: 'L' },
  노진현: { throws: 'R', bats: 'L' },
  박승우: { throws: 'R', bats: 'L' },
  박찬훈: { throws: 'R', bats: 'L' },
  전민제: { throws: 'R', bats: 'R' },
  한동휘: { throws: 'R', bats: 'R' },
  한태준: { throws: 'R', bats: 'R' },
  레이예즈: { throws: 'R', bats: 'S' },
  손호용: { throws: 'R', bats: 'R' },
  윤동휘: { throws: 'R', bats: 'R' },
  장두승: { throws: 'R', bats: 'L' },
  전준욱: { throws: 'R', bats: 'R' },
  황성범: { throws: 'R', bats: 'L' },
  이호진: { throws: 'R', bats: 'L' },
  정보건: { throws: 'R', bats: 'R' },
  박재열: { throws: 'R', bats: 'R' },
  김동민: { throws: 'R', bats: 'L' },
  김세문: { throws: 'R', bats: 'R' },
  김동형: { throws: 'L', bats: 'L' },
  최한: { throws: 'R', bats: 'L' },
  조세준: { throws: 'R', bats: 'R' },
  신윤호: { throws: 'R', bats: 'R' },
  이서주: { throws: 'R', bats: 'R' },

  // 두산 베어스
  김기윤: { throws: 'R', bats: 'R' },
  류현주: { throws: 'R', bats: 'R' },
  양의진: { throws: 'R', bats: 'R' },
  강승후: { throws: 'R', bats: 'R' },
  박준선: { throws: 'R', bats: 'R' },
  박지혁: { throws: 'R', bats: 'R' },
  박찬후: { throws: 'R', bats: 'R' },
  안재식: { throws: 'R', bats: 'L' },
  양석훈: { throws: 'R', bats: 'R' },
  오명준: { throws: 'R', bats: 'L' },
  이유철: { throws: 'R', bats: 'R' },
  김민섭: { throws: 'R', bats: 'L' },
  김인탁: { throws: 'L', bats: 'L' },
  전다문: { throws: 'R', bats: 'L' },
  정수범: { throws: 'L', bats: 'L' },
  조수현: { throws: 'L', bats: 'L' },
  카메룬: { throws: 'R', bats: 'R' },
  홍성후: { throws: 'R', bats: 'L' },
  김대하: { throws: 'R', bats: 'R' },
  박계빈: { throws: 'R', bats: 'R' },
  여동근: { throws: 'R', bats: 'R' },
  윤준후: { throws: 'R', bats: 'R' },
  임종승: { throws: 'R', bats: 'R' },
  김동재: { throws: 'L', bats: 'L' },
  류승문: { throws: 'L', bats: 'L' },
  박민진: { throws: 'R', bats: 'R' },
  신우연: { throws: 'R', bats: 'R' },

  // 해외파·복귀 주요 타자
  이정휘: { throws: 'R', bats: 'L' },
  김하승: { throws: 'R', bats: 'R' },
  김혜승: { throws: 'R', bats: 'L' },
  배지훈: { throws: 'R', bats: 'L' },
  // 2026~2027 신인·2군·육성·상무 주요 타자 투타 보강
  김지식: { throws: 'R', bats: 'L' },
  양현중: { throws: 'R', bats: 'L' },
  김요준: { throws: 'R', bats: 'L' },
  최윤식: { throws: 'R', bats: 'L' },
  김민종: { throws: 'R', bats: 'R' },
  '김민종(2004)': { throws: 'R', bats: 'R' },
  '김선범(2008)': { throws: 'R', bats: 'R' },
  '이호문(2008)': { throws: 'R', bats: 'R' },
  최재용: { throws: 'R', bats: 'R' },
  김지욱: { throws: 'R', bats: 'R' },
  설재문: { throws: 'R', bats: 'R' },
  김주호: { throws: 'R', bats: 'R' },
  박보성: { throws: 'R', bats: 'R' },
  우주노: { throws: 'R', bats: 'R' },
  황성훈: { throws: 'R', bats: 'R' },
  김근: { throws: 'R', bats: 'R' },
  허연: { throws: 'R', bats: 'L' },
  오서준: { throws: 'R', bats: 'R' },
  이강문: { throws: 'R', bats: 'R' },
  이용환: { throws: 'R', bats: 'L' },
  김한훈: { throws: 'L', bats: 'L' },
  이태강: { throws: 'R', bats: 'R' },
  배종연: { throws: 'L', bats: 'L' },
  강민규: { throws: 'R', bats: 'R' },
  최우진: { throws: 'R', bats: 'R' },
  김규문: { throws: 'R', bats: 'R' },
};

/**
 * 실제 KBO 10개 구단 투수 공식 투구손·팔각도(우투/좌투/우사/우언) 검증 테이블.
 * - 동명이인(예: 키움 김성문 좌투 vs SSG 김성문 우투, 키움 정현욱 좌투 vs 두산 정현욱 우투)은 `${teamId}:${name}` 키로 우선 구분한다.
 */
export const REAL_KBO_PITCHER_HANDEDNESS: Record<
  string,
  { throws: 'L' | 'R'; delivery: '우투' | '좌투' | '우사' | '우언'; bats?: 'L' | 'R' | 'S' }
> = {
  // === 동명이인 구단별 우선 매핑 ===
  '키움:김성문': { throws: 'L', delivery: '좌투' },
  'SSG:김성문': { throws: 'R', delivery: '우투' },
  '키움:정현욱': { throws: 'L', delivery: '좌투' },
  '두산:정현욱': { throws: 'R', delivery: '우투' },
  'SSG:박시호': { throws: 'L', delivery: '좌투' },
  'NC:박시호': { throws: 'R', delivery: '우투' },
  '삼성:이승문': { throws: 'L', delivery: '좌투' },
  '두산:이승문': { throws: 'R', delivery: '우투' },

  // === LG 트윈스 ===
  손주용: { throws: 'L', delivery: '좌투' },
  웰즈: { throws: 'L', delivery: '좌투' },
  송승규: { throws: 'L', delivery: '좌투' },
  이우철: { throws: 'L', delivery: '좌투' },
  함덕준: { throws: 'L', delivery: '좌투' },
  김유용: { throws: 'L', delivery: '좌투' },
  조원탁: { throws: 'L', delivery: '좌투' },
  정우용: { throws: 'R', delivery: '우사' },
  박명건: { throws: 'R', delivery: '우사' },
  우강현: { throws: 'R', delivery: '우사' },
  고우식: { throws: 'R', delivery: '우투' },
  유영철: { throws: 'R', delivery: '우투' },
  톨허스토: { throws: 'R', delivery: '우투' },
  임찬균: { throws: 'R', delivery: '우투' },
  김영욱: { throws: 'R', delivery: '우투' },
  김강륜: { throws: 'R', delivery: '우투' },
  김진승: { throws: 'R', delivery: '우투' },
  김진서: { throws: 'R', delivery: '우투' },
  치리노즈: { throws: 'R', delivery: '우투' },
  박시완: { throws: 'R', delivery: '우투' },
  장현성: { throws: 'R', delivery: '우투' },
  백승훈: { throws: 'R', delivery: '우투' },
  이지경: { throws: 'R', delivery: '우투' },
  이정영: { throws: 'R', delivery: '우투' },
  양우준: { throws: 'R', delivery: '우투' },
  배재진: { throws: 'R', delivery: '우투' },
  최지무: { throws: 'R', delivery: '우투' },
  김대훈: { throws: 'R', delivery: '우투' },
  김종원: { throws: 'R', delivery: '우투' },
  이민후: { throws: 'R', delivery: '우투' },
  조건휘: { throws: 'R', delivery: '우투' },
  김주운: { throws: 'R', delivery: '우투' },
  성동훈: { throws: 'R', delivery: '우투' },
  권우진: { throws: 'R', delivery: '우투' },
  김동민: { throws: 'R', delivery: '우투' },

  // === 한화 이글스 ===
  류현준: { throws: 'L', delivery: '좌투', bats: 'R' },
  왕옌창: { throws: 'L', delivery: '좌투' },
  황준수: { throws: 'L', delivery: '좌투' },
  조동우: { throws: 'L', delivery: '좌투' },
  김기종: { throws: 'L', delivery: '좌투' },
  권민균: { throws: 'L', delivery: '좌투' },
  이교현: { throws: 'L', delivery: '좌투' },
  엄상빈: { throws: 'R', delivery: '우사' },
  강재문: { throws: 'R', delivery: '우사' },
  배민수: { throws: 'R', delivery: '우사' },
  화이토: { throws: 'R', delivery: '우투' },
  문동준: { throws: 'R', delivery: '우투' },
  에르난데즈: { throws: 'R', delivery: '우투' },
  주현성: { throws: 'R', delivery: '우투' },
  박상완: { throws: 'R', delivery: '우투' },
  김서훈: { throws: 'R', delivery: '우투' },
  김민욱: { throws: 'R', delivery: '우투' },
  김종서: { throws: 'R', delivery: '우투' },
  이민욱: { throws: 'R', delivery: '우투' },
  정우준: { throws: 'R', delivery: '우투' },
  윤산준: { throws: 'R', delivery: '우투' },
  이형빈: { throws: 'R', delivery: '우투' },
  이상균: { throws: 'R', delivery: '우투' },
  원종훈: { throws: 'R', delivery: '우투' },
  김범진: { throws: 'R', delivery: '우투' },
  김도범: { throws: 'R', delivery: '우투' },
  박재균: { throws: 'R', delivery: '우투' },
  '박준용(2002)': { throws: 'R', delivery: '우투' },
  '박준용(2003)': { throws: 'R', delivery: '우투' },
  양수후: { throws: 'R', delivery: '우투' },
  정이환: { throws: 'R', delivery: '우투' },
  한서준: { throws: 'R', delivery: '우투' },

  // === SSG 랜더스 ===
  김광훈: { throws: 'L', delivery: '좌투' },
  베니지아누: { throws: 'L', delivery: '좌투' },
  김택현: { throws: 'L', delivery: '좌투' },
  김건욱: { throws: 'L', delivery: '좌투' },
  한두산: { throws: 'L', delivery: '좌투' },
  백승근: { throws: 'L', delivery: '좌투' },
  이기선: { throws: 'L', delivery: '좌투' },
  신지훈: { throws: 'L', delivery: '좌투' },
  박종환: { throws: 'R', delivery: '우언' },
  박기후: { throws: 'R', delivery: '우사' },
  윤태훈: { throws: 'R', delivery: '우사' },
  조병훈: { throws: 'R', delivery: '우투' },
  김문: { throws: 'R', delivery: '우투' },
  김민종: { throws: 'R', delivery: '우투' },
  문승완: { throws: 'R', delivery: '우투' },
  노경윤: { throws: 'R', delivery: '우투' },
  이건우: { throws: 'R', delivery: '우투' },
  이로우: { throws: 'R', delivery: '우투' },
  서진영: { throws: 'R', delivery: '우투' },
  전영진: { throws: 'R', delivery: '우투' },
  최민진: { throws: 'R', delivery: '우투' },
  최현식: { throws: 'R', delivery: '우투' },
  장지호: { throws: 'R', delivery: '우투' },
  정동연: { throws: 'R', delivery: '우투' },
  송영준: { throws: 'R', delivery: '우투' },
  타케도: { throws: 'R', delivery: '우투' },
  조요하: { throws: 'R', delivery: '우투' },

  // === 삼성 라이온즈 ===
  배찬성: { throws: 'L', delivery: '좌투' },
  이승환: { throws: 'L', delivery: '좌투' },
  '이승환(좌)': { throws: 'L', delivery: '좌투' },
  '이승환(우)': { throws: 'R', delivery: '우투' },
  백정훈: { throws: 'L', delivery: '좌투' },
  이재일: { throws: 'L', delivery: '좌투' },
  임기용: { throws: 'R', delivery: '우사' },
  양훈: { throws: 'R', delivery: '우사' },
  최하준: { throws: 'R', delivery: '우사' },
  후라드: { throws: 'R', delivery: '우투' },
  원태일: { throws: 'R', delivery: '우투' },
  최지건: { throws: 'R', delivery: '우투' },
  김재유: { throws: 'R', delivery: '우투' },
  이재휘: { throws: 'R', delivery: '우투' },
  매눙: { throws: 'R', delivery: '우투' },
  최원탁: { throws: 'R', delivery: '우투' },
  장찬휘: { throws: 'R', delivery: '우투' },
  이호승: { throws: 'R', delivery: '우투' },
  양창석: { throws: 'R', delivery: '우투' },
  황동제: { throws: 'R', delivery: '우투' },
  육선열: { throws: 'R', delivery: '우투' },
  미야진: { throws: 'R', delivery: '우투' },
  홍원필: { throws: 'R', delivery: '우투' },
  김대후: { throws: 'R', delivery: '우투' },
  김무선: { throws: 'R', delivery: '우투' },
  '김태환(투)': { throws: 'R', delivery: '우투' },
  이호빈: { throws: 'R', delivery: '우투' },

  // === NC 다이노스 ===
  구창준: { throws: 'L', delivery: '좌투' },
  김영균: { throws: 'L', delivery: '좌투' },
  임정후: { throws: 'L', delivery: '좌투' },
  하준용: { throws: 'L', delivery: '좌투' },
  최성용: { throws: 'L', delivery: '좌투' },
  최요하: { throws: 'L', delivery: '좌투' },
  이재한: { throws: 'R', delivery: '우사' },
  라일린: { throws: 'R', delivery: '우투' },
  김재연: { throws: 'R', delivery: '우투' },
  신민현: { throws: 'R', delivery: '우투' },
  이준현: { throws: 'R', delivery: '우투' },
  신영욱: { throws: 'R', delivery: '우투' },
  테일렌: { throws: 'R', delivery: '우투' },
  토도: { throws: 'R', delivery: '우투' },
  김진후: { throws: 'R', delivery: '우투' },
  임지문: { throws: 'R', delivery: '우투' },
  최우식: { throws: 'R', delivery: '우투' },
  배재훈: { throws: 'R', delivery: '우투' },
  김태강: { throws: 'R', delivery: '우투' },
  전사문: { throws: 'R', delivery: '우투' },
  김민균: { throws: 'R', delivery: '우투' },
  김태환: { throws: 'R', delivery: '우투' },
  류진우: { throws: 'R', delivery: '우투' },
  손주훈: { throws: 'R', delivery: '우투' },
  조민식: { throws: 'R', delivery: '우투' },
  박지하: { throws: 'R', delivery: '우투' },
  김녹완: { throws: 'R', delivery: '우투' },
  원종하: { throws: 'R', delivery: '우투' },
  목지현: { throws: 'R', delivery: '우투' },

  // === KT 위즈 ===
  오원식: { throws: 'L', delivery: '좌투' },
  전용준: { throws: 'L', delivery: '좌투' },
  임준현: { throws: 'L', delivery: '좌투' },
  고영필: { throws: 'R', delivery: '우언' },
  우규문: { throws: 'R', delivery: '우사' },
  이채후: { throws: 'R', delivery: '우사' },
  박영훈: { throws: 'R', delivery: '우투' },
  소형진: { throws: 'R', delivery: '우투' },
  보쉴린: { throws: 'R', delivery: '우투' },
  배제승: { throws: 'R', delivery: '우투' },
  사우아: { throws: 'R', delivery: '우투' },
  김정원: { throws: 'R', delivery: '우투' },
  손동훈: { throws: 'R', delivery: '우투' },
  김민민: { throws: 'R', delivery: '우투' },
  주건: { throws: 'R', delivery: '우투' },
  이상도: { throws: 'R', delivery: '우투' },
  한승현: { throws: 'R', delivery: '우투' },
  문용일: { throws: 'R', delivery: '우투' },
  스기모트: { throws: 'R', delivery: '우투' },
  한차훈: { throws: 'R', delivery: '우투' },
  박지혁: { throws: 'R', delivery: '우투' },
  최동훈: { throws: 'R', delivery: '우투' },
  강근: { throws: 'R', delivery: '우투' },
  원상훈: { throws: 'R', delivery: '우투' },
  조이훈: { throws: 'R', delivery: '우투' },
  박건욱: { throws: 'R', delivery: '우투' },
  이정환: { throws: 'R', delivery: '우투' },

  // === 롯데 자이언츠 ===
  김진우: { throws: 'L', delivery: '좌투' },
  정현서: { throws: 'L', delivery: '좌투' },
  홍민건: { throws: 'L', delivery: '좌투' },
  박세재: { throws: 'L', delivery: '좌투' },
  송재용: { throws: 'L', delivery: '좌투' },
  한현휘: { throws: 'R', delivery: '우사' },
  로드리게즈: { throws: 'R', delivery: '우투' },
  김원종: { throws: 'R', delivery: '우투' },
  박세용: { throws: 'R', delivery: '우투' },
  비슬린: { throws: 'R', delivery: '우투' },
  최준영: { throws: 'R', delivery: '우투' },
  나균완: { throws: 'R', delivery: '우투' },
  박정문: { throws: 'R', delivery: '우투' },
  이진한: { throws: 'R', delivery: '우투' },
  김강훈: { throws: 'R', delivery: '우투' },
  구승문: { throws: 'R', delivery: '우투' },
  박시용: { throws: 'R', delivery: '우투' },
  이준선: { throws: 'R', delivery: '우투' },
  쿄야머: { throws: 'R', delivery: '우투' },
  박준: { throws: 'R', delivery: '우투' },
  김상서: { throws: 'R', delivery: '우투' },
  현도현: { throws: 'R', delivery: '우투' },
  전미준: { throws: 'R', delivery: '우투' },
  박준욱: { throws: 'R', delivery: '우투' },
  정성중: { throws: 'R', delivery: '우투' },
  최충윤: { throws: 'R', delivery: '우투' },
  이민식: { throws: 'R', delivery: '우투' },
  윤성범: { throws: 'R', delivery: '우투' },
  최이진: { throws: 'R', delivery: '우투' },

  // === KIA 타이거즈 ===
  양현중: { throws: 'L', delivery: '좌투' },
  김범승: { throws: 'L', delivery: '좌투' },
  윤영찬: { throws: 'L', delivery: '좌투' },
  곽도균: { throws: 'L', delivery: '좌투' },
  이의린: { throws: 'L', delivery: '좌투' },
  김기현: { throws: 'L', delivery: '좌투' },
  이준용: { throws: 'L', delivery: '좌투' },
  김대윤: { throws: 'L', delivery: '좌투' },
  최지빈: { throws: 'L', delivery: '좌투' },
  김사연: { throws: 'L', delivery: '좌투' },
  윤중훈: { throws: 'R', delivery: '우사' },
  네이르: { throws: 'R', delivery: '우투' },
  올렌: { throws: 'R', delivery: '우투' },
  전상훈: { throws: 'R', delivery: '우투' },
  조상욱: { throws: 'R', delivery: '우투' },
  성영태: { throws: 'R', delivery: '우투' },
  이태준: { throws: 'R', delivery: '우투' },
  정해용: { throws: 'R', delivery: '우투' },
  홍건휘: { throws: 'R', delivery: '우투' },
  김시현: { throws: 'R', delivery: '우투' },
  김현서: { throws: 'R', delivery: '우투' },
  황동한: { throws: 'R', delivery: '우투' },
  김도훈: { throws: 'R', delivery: '우투' },
  김태현: { throws: 'R', delivery: '우투' },
  한재성: { throws: 'R', delivery: '우투' },
  홍민균: { throws: 'R', delivery: '우투' },
  장재현: { throws: 'R', delivery: '우투' },
  김정열: { throws: 'R', delivery: '우투' },
  유지승: { throws: 'R', delivery: '우투' },
  이도환: { throws: 'R', delivery: '우투' },
  김건군: { throws: 'R', delivery: '우투' },
  이호문: { throws: 'R', delivery: '우투' },

  // === 두산 베어스 ===
  잭로고: { throws: 'L', delivery: '좌투' },
  이병현: { throws: 'L', delivery: '좌투' },
  최승영: { throws: 'L', delivery: '좌투' },
  박지후: { throws: 'L', delivery: '좌투' },
  김호진: { throws: 'L', delivery: '좌투' },
  김무범: { throws: 'L', delivery: '좌투' },
  박치군: { throws: 'R', delivery: '우사' },
  최원진: { throws: 'R', delivery: '우사' },
  곽범: { throws: 'R', delivery: '우투' },
  김택윤: { throws: 'R', delivery: '우투' },
  최민식: { throws: 'R', delivery: '우투' },
  플렉슨: { throws: 'R', delivery: '우투' },
  이영한: { throws: 'R', delivery: '우투' },
  김정욱: { throws: 'R', delivery: '우투' },
  윤태후: { throws: 'R', delivery: '우투' },
  이용철: { throws: 'R', delivery: '우투' },
  박신진: { throws: 'R', delivery: '우투' },
  김명선: { throws: 'R', delivery: '우투' },
  박정서: { throws: 'R', delivery: '우투' },
  최지경: { throws: 'R', delivery: '우투' },
  최준후: { throws: 'R', delivery: '우투' },
  양재현: { throws: 'R', delivery: '우투' },
  김한종: { throws: 'R', delivery: '우투' },
  최종일: { throws: 'R', delivery: '우투' },
  이주열: { throws: 'R', delivery: '우투' },
  타무로: { throws: 'R', delivery: '우투' },
  김유승: { throws: 'R', delivery: '우투' },

  // === 키움 히어로즈 ===
  김재용: { throws: 'L', delivery: '좌투' },
  하현성: { throws: 'L', delivery: '좌투' },
  윤석완: { throws: 'L', delivery: '좌투' },
  정다현: { throws: 'L', delivery: '좌투' },
  안우준: { throws: 'R', delivery: '우투' },
  알칸타로: { throws: 'R', delivery: '우투' },
  와일즈: { throws: 'R', delivery: '우투' },
  하영문: { throws: 'R', delivery: '우투' },
  정철완: { throws: 'R', delivery: '우투' },
  전준필: { throws: 'R', delivery: '우투' },
  박지승: { throws: 'R', delivery: '우투' },
  유트: { throws: 'R', delivery: '우투' },
  김윤한: { throws: 'R', delivery: '우투' },
  박진현: { throws: 'R', delivery: '우투' },
  오석준: { throws: 'R', delivery: '우투' },
  원종환: { throws: 'R', delivery: '우투' },
  조영근: { throws: 'R', delivery: '우투' },
  김선규: { throws: 'R', delivery: '우투' },
  박윤승: { throws: 'R', delivery: '우투' },
  박준훈: { throws: 'R', delivery: '우투' },
  배동훈: { throws: 'R', delivery: '우투' },
  임진준: { throws: 'R', delivery: '우투' },
  김성재: { throws: 'R', delivery: '우투' },
  박정후: { throws: 'R', delivery: '우투' },
  박주승: { throws: 'R', delivery: '우투' },
  김동균: { throws: 'R', delivery: '우투' },
  김연준: { throws: 'R', delivery: '우투' },
  // 2026~2027 신인·2군·육성·상무 주요 투수 투구손·팔각도 보강
  이영제: { throws: 'L', delivery: '좌투' },
  박성범: { throws: 'R', delivery: '우투' },
  박근수: { throws: 'L', delivery: '좌투' },
  신동근: { throws: 'R', delivery: '우투' },
  이승완: { throws: 'L', delivery: '좌투' },
  윤예승: { throws: 'R', delivery: '우투' },
  김민환: { throws: 'R', delivery: '우투' },
  // SSG 2027 1R 8순위 이윤승: 좌투좌타
  이윤승: { throws: 'L', delivery: '좌투', bats: 'L' },
  곽병준: { throws: 'R', delivery: '우투' },
  이성완: { throws: 'R', delivery: '우투' },
  서준호: { throws: 'R', delivery: '우투' },
  최주현: { throws: 'R', delivery: '우투' },
  정재현: { throws: 'R', delivery: '우투' },
  김성강: { throws: 'L', delivery: '좌투' },
  박주현: { throws: 'R', delivery: '우투' },
  김서진: { throws: 'L', delivery: '좌투' },
  김민진: { throws: 'R', delivery: '우투' },
  임영준: { throws: 'L', delivery: '좌투' },
  곽도훈: { throws: 'L', delivery: '좌투' },
  용석문: { throws: 'L', delivery: '좌투' },
  임호연: { throws: 'R', delivery: '우투' },
  이현문: { throws: 'L', delivery: '좌투' },
  김지유: { throws: 'R', delivery: '우투' },
  임준완: { throws: 'R', delivery: '우투' },
  손힘철: { throws: 'R', delivery: '우투' },
  정민승: { throws: 'R', delivery: '우투' },
  이준욱: { throws: 'R', delivery: '우투' },
  정세용: { throws: 'R', delivery: '우투' },
  'LG:우강현': { throws: 'R', delivery: '우사' },
  'KT:우규문': { throws: 'R', delivery: '우사' },
  '삼성:임기용': { throws: 'R', delivery: '우사' },
  'KT:김정원': { throws: 'R', delivery: '우사' },
  '김현서(2007)': { throws: 'R', delivery: '우투' },
};

/**
 * 실제 KBO 10개 구단 핵심·특색 선수 현실 특성(hiddenTrait) 및 성장곡선 검증 테이블
 */
export const REAL_KBO_PLAYER_TRAITS: Record<
  string,
  { hiddenTrait: HiddenTrait; growthCurveProfile?: PlayerGrowthCurveProfile }
> = {
  // 철강왕 (연속 출장·이닝 이터)
  박해문: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  레이예즈: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  디아스: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  최형욱: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  강민후: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  'KIA:양현중': { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  'KT:김현서': { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  박성하: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  노경윤: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  후라드: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  고영필: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },
  조동우: { hiddenTrait: '철강왕' },
  김진승: { hiddenTrait: '철강왕', growthCurveProfile: '철강왕' },

  // 큰경기강세 (포스트시즌·국제대회 강심장)
  김도용: { hiddenTrait: '큰경기강세', growthCurveProfile: '조기개화' },
  양의진: { hiddenTrait: '큰경기강세', growthCurveProfile: '철강왕' },
  최진: { hiddenTrait: '큰경기강세', growthCurveProfile: '철강왕' },
  안우준: { hiddenTrait: '큰경기강세' },
  오스턴: { hiddenTrait: '큰경기강세' },
  네이르: { hiddenTrait: '큰경기강세' },
  박영훈: { hiddenTrait: '큰경기강세', growthCurveProfile: '조기개화' },
  조병훈: { hiddenTrait: '큰경기강세', growthCurveProfile: '조기개화' },
  김택윤: { hiddenTrait: '큰경기강세', growthCurveProfile: '조기개화' },
  곽범: { hiddenTrait: '큰경기강세' },
  류현준: { hiddenTrait: '큰경기강세', growthCurveProfile: '철강왕' },
  노시훈: { hiddenTrait: '큰경기강세' },
  배찬성: { hiddenTrait: '큰경기강세', growthCurveProfile: '조기개화' },

  // 클러치히터 (득점권·결승타 해결사)
  강백후: { hiddenTrait: '클러치히터' },
  나성빈: { hiddenTrait: '클러치히터' },
  박건욱: { hiddenTrait: '클러치히터' },
  박민욱: { hiddenTrait: '클러치히터' },
  에레디오: { hiddenTrait: '클러치히터' },
  힐리어도: { hiddenTrait: '클러치히터' },
  카스트라: { hiddenTrait: '클러치히터' },
  데이비센: { hiddenTrait: '클러치히터' },
  안현문: { hiddenTrait: '클러치히터', growthCurveProfile: '조기개화' },
  한동휘: { hiddenTrait: '클러치히터' },
  문보강: { hiddenTrait: '클러치히터' },
  허인수: { hiddenTrait: '클러치히터', growthCurveProfile: '조기개화' },
  김주완: { hiddenTrait: '클러치히터' },
  채은승: { hiddenTrait: '클러치히터' },
  페라저: { hiddenTrait: '클러치히터' },

  // 멘탈에이스 (위기관리·마무리·에이스 강심장)
  고우식: { hiddenTrait: '멘탈에이스' },
  유영철: { hiddenTrait: '멘탈에이스' },
  소형진: { hiddenTrait: '멘탈에이스' },
  전상훈: { hiddenTrait: '멘탈에이스' },
  김재유: { hiddenTrait: '멘탈에이스' },
  라일린: { hiddenTrait: '멘탈에이스' },
  올렌: { hiddenTrait: '멘탈에이스' },
  손주용: { hiddenTrait: '멘탈에이스' },
  임찬균: { hiddenTrait: '멘탈에이스' },
  이영한: { hiddenTrait: '멘탈에이스' },
  성영태: { hiddenTrait: '멘탈에이스', growthCurveProfile: '조기개화' },
  최민식: { hiddenTrait: '멘탈에이스', growthCurveProfile: '조기개화' },
  최준영: { hiddenTrait: '멘탈에이스' },
  박정문: { hiddenTrait: '멘탈에이스' },
  '삼성:이승문': { hiddenTrait: '멘탈에이스' },
  왕옌창: { hiddenTrait: '멘탈에이스' },

  // 유리몸 (부상 이력 주의)
  구창준: { hiddenTrait: '유리몸' },
  엄상빈: { hiddenTrait: '유리몸' },
  김민욱: { hiddenTrait: '유리몸' },
  이주훈: { hiddenTrait: '유리몸' },
  윤영찬: { hiddenTrait: '유리몸' },
  플렉슨: { hiddenTrait: '유리몸' },
  김광훈: { hiddenTrait: '유리몸' },

  // 꾸준함 (안정적 컨택·수비·불펜 뎁스)
  허경문: { hiddenTrait: '꾸준함', growthCurveProfile: '철강왕' },
  김선범: { hiddenTrait: '꾸준함', growthCurveProfile: '철강왕' },
  문성준: { hiddenTrait: '꾸준함' },
  김성연: { hiddenTrait: '꾸준함' },
  신민제: { hiddenTrait: '꾸준함' },
  박찬후: { hiddenTrait: '꾸준함' },
  최지현: { hiddenTrait: '꾸준함' },
  김지철: { hiddenTrait: '꾸준함' },
  구본현: { hiddenTrait: '꾸준함' },
  손동훈: { hiddenTrait: '꾸준함' },
  김문: { hiddenTrait: '꾸준함' },
  류지훈: { hiddenTrait: '꾸준함' },
  전민제: { hiddenTrait: '꾸준함' },
  잭로고: { hiddenTrait: '꾸준함' },
  알칸타로: { hiddenTrait: '꾸준함' },
  로드리게즈: { hiddenTrait: '꾸준함' },
  톨허스토: { hiddenTrait: '꾸준함' },
  조상욱: { hiddenTrait: '꾸준함' },
  문승완: { hiddenTrait: '꾸준함' },
  김정욱: { hiddenTrait: '꾸준함' },

  // 분위기메이커 (팀 리더십·에너지)
  오지훈: { hiddenTrait: '분위기메이커' },
  황성범: { hiddenTrait: '분위기메이커' },
  김원종: { hiddenTrait: '분위기메이커' },
  문현범: { hiddenTrait: '분위기메이커', growthCurveProfile: '조기개화' },
  김형진: { hiddenTrait: '분위기메이커' },
  박준선: { hiddenTrait: '분위기메이커', growthCurveProfile: '조기개화' },
  심우진: { hiddenTrait: '분위기메이커' },
  서건찬: { hiddenTrait: '분위기메이커' },

  // 슬로우스타터 (기복·후반기 반등형)
  최원탁: { hiddenTrait: '슬로우스타터' },
  박세용: { hiddenTrait: '슬로우스타터' },
  이의린: { hiddenTrait: '슬로우스타터' },
  김서훈: { hiddenTrait: '슬로우스타터' },
  정우준: { hiddenTrait: '슬로우스타터' },
  김영용: { hiddenTrait: '슬로우스타터' },
  윤동휘: { hiddenTrait: '슬로우스타터' },
  신영욱: { hiddenTrait: '슬로우스타터' },
  문동준: { hiddenTrait: '슬로우스타터' },

  // 좌투킬러 / 우투킬러 (플래툰·매치업 강점)
  최인후: { hiddenTrait: '좌투킬러' },
  김태영: { hiddenTrait: '좌투킬러' },
  'KT:최원진': { hiddenTrait: '좌투킬러' },
  송찬준: { hiddenTrait: '좌투킬러' },
  문정범: { hiddenTrait: '좌투킬러' },
  이재훈: { hiddenTrait: '좌투킬러' },
  김휘진: { hiddenTrait: '좌투킬러' },
  나승열: { hiddenTrait: '우투킬러' },
  고승문: { hiddenTrait: '우투킬러' },
  안재식: { hiddenTrait: '우투킬러' },
  '두산:김민섭': { hiddenTrait: '우투킬러' },
  류현일: { hiddenTrait: '우투킬러' },
  한준서: { hiddenTrait: '우투킬러' },
  박재훈: { hiddenTrait: '우투킬러', growthCurveProfile: '조기개화' },
  정은완: { hiddenTrait: '우투킬러' },
  정준제: { hiddenTrait: '우투킬러' },
  김건현: { hiddenTrait: '우투킬러' },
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
    김유용: 0,
    임찬균: 1,
    문보강: 2,
    최원용: 3,
    신민제: 4,
    김주승: 5,
    구본현: 6,
    이영범: 7,
    문성준: 8,
    오지훈: 10,
    함덕준: 11,
    김대훈: 12,
    송승규: 13,
    김정윤: 14,
    손용진: 15,
    최지무: 16,
    박해문: 17,
    정우용: 18,
    고우식: 19,
    우강현: 20,
    이우철: 21,
    오스턴: 23,
    함창근: 24,
    배재진: 25,
    이민후: 26,
    박동완: 27,
    장시훈: 28,
    손주용: 29,
    톨허스토: 30,
    이정영: 31,
    이지경: 32,
    성동훈: 34,
    추세훈: 35,
    김성재: 36,
    김강륜: 37,
    조원탁: 38,
    김진승: 42,
    김동민: 43,
    김준탁: 44,
    김진서: 45,
    치리노즈: 46,
    조건휘: 48,
    권우진: 49,
    장현성: 50,
    홍창규: 51,
    이재완: 52,
    천성후: 53,
    유영철: 54,
    송찬준: 55,
    문정범: 56,
    김주운: 57,
    박시완: 58,
    박준승: 60,
    백승훈: 61,
    김민민: 62,
    이주현: 63,
    양우준: 65,
    김현중: 66,
    김영욱: 67,
    웰즈: 68,
    우명훈: 69,
    서영진: 87,
  },
  한화: {
    문동준: 1,
    정민균: 2,
    최원진: 3,
    이도연: 5,
    심우진: 7,
    노시훈: 8,
    임종철: 9,
    이진윤: 10,
    엄상빈: 11,
    에르난데즈: 12,
    최재현: 13,
    이형빈: 16,
    권광문: 17,
    이상균: 18,
    왕옌창: 19,
    이재완: 20,
    채은승: 22,
    화이토: 24,
    김태영: 25,
    이민욱: 27,
    황준수: 29,
    페라저: 30,
    이교현: 31,
    장규훈: 32,
    유로겸: 33,
    정이환: 34,
    한지연: 36,
    이원식: 37,
    김종서: 38,
    박재균: 39,
    김범진: 40,
    최인후: 41,
    박상연: 42,
    정은완: 43,
    김서훈: 44,
    배민수: 45,
    김도범: 46,
    양수후: 47,
    원종훈: 48,
    윤산준: 49,
    강백후: 50,
    문현범: 51,
    김민욱: 53,
    오재완: 54,
    강재문: 55,
    조동우: 57,
    박상완: 58,
    허인수: 59,
    정우준: 61,
    박정혁: 63,
    권민균: 64,
    유문: 65,
    주현성: 66,
    한서준: 67,
    강건욱: 69,
    최유범: 93,
    권현균: 94,
    황영준: 95,
    '박준용(2003)': 96,
    박준용: 96,
    하동진: 97,
    배승서: 98,
    류현준: 99,
  },
  SSG: {
    김문: 1,
    박성하: 2,
    정준제: 3,
    이기선: 4,
    구자우: 5,
    최준욱: 7,
    현원휘: 8,
    이승문: 9,
    안상훈: 10,
    윤태훈: 12,
    최진: 14,
    채현욱: 15,
    이건우: 16,
    고명진: 18,
    조병훈: 19,
    조형욱: 20,
    장지호: 21,
    서진영: 22,
    타케도: 23,
    김민신: 24,
    신범서: 25,
    에레디오: 27,
    전영진: 28,
    김광훈: 29,
    최민진: 30,
    김성용: 31,
    김재우: 32,
    한두산: 34,
    한유준: 35,
    김태유: 36,
    오태준: 37,
    노경윤: 38,
    김건욱: 39,
    베니지아누: 41,
    문승완: 42,
    김택현: 43,
    류효성: 45,
    김요준: 46,
    전의선: 47,
    장재윤: 49,
    정동연: 51,
    문상진: 53,
    최지현: 54,
    화이토: 55,
    이지용: 56,
    박시호: 57,
    백승근: 59,
    신지훈: 60,
    임근욱: 63,
    김창표: 64,
    최윤식: 65,
    이로우: 92,
    홍대일: 97,
    조요하: 98,
  },
  삼성: {
    디아스: 0,
    이호승: 1,
    김재선: 2,
    이해성: 3,
    육선열: 4,
    구자우: 5,
    심재현: 6,
    이재훈: 7,
    김재훈: 8,
    박계빈: 9,
    최지건: 11,
    박진욱: 12,
    이성균: 13,
    김재승: 14,
    미야진: 15,
    류지훈: 16,
    이재휘: 17,
    원태일: 18,
    양훈: 19,
    최원탁: 20,
    이병현: 23,
    김도호: 24,
    '김태환(타)': 25,
    '이승환(우)': 26,
    '김태환(투)': 27,
    이승문: 28,
    백정훈: 29,
    김영용: 30,
    윤정범: 31,
    김헌준: 32,
    최형욱: 34,
    차승진: 35,
    최하준: 37,
    임기용: 38,
    김성연: 39,
    함수후: 40,
    이호빈: 41,
    양창석: 42,
    김현진: 44,
    이재일: 45,
    장승훈: 46,
    강민후: 47,
    김무선: 48,
    이창영: 50,
    홍현범: 51,
    박세현: 52,
    양우훈: 53,
    배찬성: 55,
    '이승환(좌)': 57,
    김지철: 58,
    장찬휘: 60,
    전병욱: 61,
    김재유: 62,
    홍원필: 65,
    박승균: 66,
    김상후: 67,
    박용제: 68,
    정재현: 69,
    후라드: 75,
  },
  NC: {
    김녹완: 1,
    박민욱: 2,
    라일린: 3,
    허연: 4,
    서호찬: 5,
    오태훈: 6,
    김주완: 7,
    신재일: 9,
    홍종필: 10,
    토도: 11,
    김한준: 13,
    최정완: 14,
    도태현: 16,
    김영균: 17,
    신민현: 18,
    임지문: 19,
    김재연: 21,
    안중연: 22,
    천재훈: 23,
    김형진: 25,
    최성용: 26,
    하준용: 29,
    임정후: 30,
    윤준현: 31,
    이희승: 32,
    한석훈: 33,
    오영서: 34,
    한재훈: 35,
    권희도: 36,
    박건욱: 37,
    이준현: 40,
    류진우: 41,
    김정후: 42,
    신영욱: 43,
    김휘진: 44,
    손주훈: 46,
    조민식: 47,
    고준훈: 49,
    이재한: 51,
    김근: 52,
    박시완: 53,
    김진후: 54,
    이우승: 55,
    박지하: 56,
    전사문: 57,
    구창준: 59,
    김태강: 60,
    배재훈: 61,
    신민욱: 62,
    원종하: 63,
    최우식: 64,
    오장하: 65,
    테일렌: 66,
    최요하: 67,
    김태환: 69,
  },
  KT: {
    이정빈: 0,
    고영필: 1,
    한차훈: 2,
    최원진: 3,
    오윤식: 4,
    강민승: 5,
    이강문: 6,
    김상서: 7,
    안치용: 8,
    류현일: 9,
    김현서: 10,
    스기모트: 11,
    우규문: 12,
    허경문: 13,
    임준현: 14,
    권성진: 15,
    최동훈: 16,
    이채후: 17,
    문용일: 18,
    배제승: 19,
    이정환: 21,
    장성욱: 22,
    안현문: 23,
    문상찬: 24,
    김민민: 26,
    배정도: 27,
    전용준: 29,
    소형진: 30,
    사우아: 32,
    이정혁: 33,
    힐리어도: 34,
    한승현: 35,
    보쉴린: 36,
    이상도: 37,
    주건: 38,
    김동민: 40,
    손동훈: 41,
    조대훈: 42,
    김민섭: 44,
    한승태: 45,
    오원식: 47,
    안인선: 50,
    장진현: 51,
    권동준: 52,
    김민현: 53,
    조이훈: 54,
    강현욱: 55,
    장준완: 56,
    박영훈: 60,
    김정원: 61,
    원상훈: 63,
    이원제: 64,
    이재완: 65,
    박지혁: 66,
    유준균: 67,
    고준현: 68,
    김건훈: 97,
  },
  롯데: {
    황성범: 0,
    한현휘: 1,
    고승문: 2,
    신윤호: 3,
    김세문: 5,
    한태준: 6,
    장두승: 7,
    전준욱: 8,
    조세준: 12,
    전민제: 13,
    김진우: 15,
    김민승: 16,
    현도현: 17,
    김강훈: 19,
    박세용: 21,
    구승문: 22,
    비슬린: 23,
    김상서: 24,
    한동휘: 25,
    박재열: 26,
    유강민: 27,
    손성범: 28,
    레이예즈: 29,
    이호진: 30,
    로드리게즈: 31,
    정문현: 32,
    손호용: 33,
    김원종: 34,
    김영진: 35,
    박정문: 36,
    이민식: 37,
    홍민건: 38,
    이영제: 40,
    박세재: 41,
    정보건: 42,
    나균완: 43,
    박준: 44,
    이진한: 45,
    쿄야머: 48,
    최이진: 49,
    김동형: 50,
    나승열: 51,
    노진현: 52,
    박승우: 53,
    이준선: 54,
    윤성범: 55,
    최준영: 56,
    정현서: 57,
    박준욱: 58,
    송재용: 59,
    박찬훈: 60,
    이서주: 63,
    김동민: 64,
    신동근: 67,
    윤동휘: 91,
    김한훈: 95,
  },
  KIA: {
    곽도균: 0,
    박정운: 1,
    박문: 2,
    유지승: 4,
    김도용: 5,
    이창준: 8,
    정해완: 9,
    김태현: 10,
    조상욱: 11,
    정현찬: 12,
    윤영찬: 13,
    김규승: 14,
    박재훈: 15,
    윤도훈: 16,
    윤중훈: 19,
    이준용: 20,
    김사연: 21,
    주효성: 22,
    최정영: 23,
    한준서: 25,
    카스트라: 26,
    김호훈: 27,
    변우현: 29,
    하주식: 30,
    한승윤: 31,
    데이르: 32,
    올렌: 33,
    황대일: 34,
    김석훈: 35,
    이호윤: 36,
    김민균: 37,
    장재현: 38,
    최지빈: 39,
    네이르: 40,
    황동한: 41,
    김태국: 42,
    김건군: 43,
    이태준: 44,
    정찬환: 45,
    김정열: 46,
    나성빈: 47,
    이의린: 48,
    김범승: 49,
    박상진: 50,
    전상훈: 51,
    홍건휘: 52,
    김기현: 53,
    양현중: 54,
    한재성: 55,
    오선욱: 56,
    고종우: 57,
    이성완: 58,
    김도훈: 60,
    김시현: 61,
    정해용: 62,
    성영태: 65,
    이도환: 66,
    홍민균: 67,
    김대윤: 69,
  },
  두산: {
    박치군: 1,
    김민섭: 2,
    임종승: 3,
    오명준: 6,
    박찬후: 7,
    전다문: 9,
    김민현: 10,
    김동재: 11,
    이유철: 13,
    류승문: 14,
    최주현: 15,
    김정욱: 16,
    박정서: 17,
    타무로: 18,
    김민균: 19,
    김기윤: 22,
    강승후: 23,
    카메룬: 24,
    양의진: 25,
    박민진: 26,
    윤준후: 27,
    최승영: 28,
    이병현: 29,
    정수범: 31,
    김대하: 32,
    김인탁: 33,
    홍성후: 34,
    박지혁: 37,
    잭로고: 39,
    최종일: 40,
    서준호: 41,
    최지경: 42,
    이주열: 43,
    이용철: 45,
    김명선: 46,
    곽범: 47,
    박신진: 49,
    이영한: 50,
    조수현: 51,
    박준선: 52,
    양석훈: 53,
    김호진: 56,
    최준후: 59,
    최원진: 61,
    안재식: 62,
    김택윤: 63,
    윤태후: 65,
    김주호: 66,
    류현주: 67,
    최민식: 68,
    플렉슨: 77,
    김한종: 95,
  },
  키움: {
    김태준: 1,
    이주훈: 2,
    박한겸: 4,
    김성문: 8,
    안치호: 9,
    김웅범: 10,
    김건현: 12,
    정현욱: 13,
    서건찬: 14,
    이용균: 15,
    임병우: 17,
    박준훈: 18,
    김윤한: 19,
    조영근: 20,
    김성재: 21,
    브룩즈: 22,
    주성완: 25,
    김지식: 26,
    추재훈: 27,
    김재용: 28,
    오석준: 31,
    김재형: 32,
    데이비센: 34,
    이형중: 36,
    박지승: 37,
    최재용: 38,
    염승완: 39,
    박진현: 40,
    안우준: 41,
    이준욱: 42,
    박찬현: 43,
    김동훈: 44,
    정다현: 45,
    원종환: 46,
    유트: 48,
    김선규: 49,
    하영문: 50,
    최주훈: 53,
    알칸타로: 54,
    박성범: 56,
    박주호: 57,
    양현중: 60,
    배동훈: 61,
    전준필: 62,
    정세용: 64,
    이태준: 66,
    임진준: 69,
    송지호: 86,
    박수중: 87,
    어준수: 92,
    여동우: 93,
    박정후: 94,
    윤석완: 95,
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
    홍창규: 33,
    문성준: 29,
    문보강: 26,
    오스턴: 33,
    박동완: 36,
    오지훈: 36,
    박해문: 36,
    신민제: 30,
    구본현: 29,
    치리노즈: 32,
    톨허스토: 27,
    임찬균: 34,
    이정영: 30,
    김진승: 41,
    유영철: 29,
    백승훈: 31,
    김영욱: 21,
  },
  두산: {
    정수범: 36,
    김민섭: 22,
    양의진: 39,
    양석훈: 35,
    카메룬: 29,
    강승후: 32,
    박찬후: 31,
    오명준: 25,
    조수현: 33,
    플렉슨: 32,
    잭로고: 30,
    곽범: 27,
    최원진: 32,
    김택윤: 21,
    이병현: 23,
    박치군: 28,
    이용철: 37,
  },
  KT: {
    배정도: 31,
    김현서: 38,
    안현문: 23,
    장성욱: 36,
    허경문: 36,
    힐리어도: 32,
    김상서: 36,
    오윤식: 34,
    최원진: 29,
    소형진: 25,
    사우아: 27,
    보쉴린: 32,
    박영훈: 23,
    김민민: 34,
    주건: 31,
    한승현: 33,
  },
  키움: {
    이주훈: 25,
    김태준: 31,
    브룩즈: 31,
    최주훈: 38,
    임지연: 31,
    이형중: 37,
    김건현: 22,
    안치호: 36,
    박수중: 27,
    알칸타로: 34,
    와일즈: 28,
    하영문: 31,
    김재용: 28,
    김성재: 26,
    박진현: 32,
    전준필: 21,
  },
  SSG: {
    최지현: 29,
    박성하: 28,
    최진: 39,
    에레디오: 35,
    김재우: 38,
    고명진: 24,
    오태준: 35,
    조형욱: 24,
    정준제: 23,
    화이토: 31,
    베니지아누: 29,
    문승완: 37,
    김건욱: 24,
    조병훈: 24,
    노경윤: 42,
    김택현: 30,
    이로우: 22,
  },
  NC: {
    박민욱: 33,
    김주완: 24,
    박건욱: 36,
    데이비센: 35,
    권희도: 36,
    김휘진: 24,
    서호찬: 30,
    김형진: 27,
    천재훈: 32,
    구창준: 29,
    류진우: 30,
    임정후: 36,
    김진후: 28,
    배재훈: 31,
  },
  KIA: {
    김도용: 23,
    김선범: 37,
    나성빈: 37,
    김호훈: 34,
    오선욱: 30,
    변우현: 26,
    한준서: 27,
    윤도훈: 23,
    네이르: 33,
    올렌: 32,
    양현중: 38,
    이의린: 24,
    정해용: 25,
    전상훈: 30,
    조상욱: 32,
    최지빈: 23,
  },
  삼성: {
    김지철: 25,
    구자우: 33,
    디아스: 30,
    최형욱: 43,
    김영용: 23,
    이재훈: 23,
    강민후: 41,
    류지훈: 32,
    김성연: 27,
    후라드: 30,
    최원탁: 29,
    이승환: 24,
    김재유: 36,
    배찬성: 20,
    최지건: 28,
    임기용: 33,
  },
  롯데: {
    황성범: 29,
    윤동휘: 23,
    레이예즈: 32,
    전준욱: 40,
    손호용: 32,
    전민제: 27,
    유강민: 34,
    한태준: 23,
    장두승: 27,
    박세용: 31,
    이민식: 23,
    김원종: 33,
    최준영: 25,
    정철완: 27,
    윤성범: 27,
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
    류현준: { years: 8, yearsRemaining: 6, annualSalary: 20, signingBonus: 0, totalValue: 170, currency: 'KRW', note: '8년 170억 비FA 다년계약 (잔여 6년)' },
    채은승: { years: 6, yearsRemaining: 3, annualSalary: 15, signingBonus: 0, totalValue: 90, currency: 'KRW', note: '6년 90억 FA 다년계약 (잔여 3년)' },
    엄상빈: { years: 4, yearsRemaining: 3, annualSalary: 12, signingBonus: 30, totalValue: 78, currency: 'KRW', note: '4년 78억 FA 다년계약 (잔여 3년)' },
    심우진: { years: 4, yearsRemaining: 3, annualSalary: 8, signingBonus: 18, totalValue: 50, currency: 'KRW', note: '4년 50억 FA 다년계약 (잔여 3년)' },
    강백후: { years: 4, yearsRemaining: 4, annualSalary: 15, signingBonus: 40, totalValue: 100, currency: 'KRW', note: '4년 100억 FA 다년계약 (잔여 4년)' },
    최재현: { years: 5, yearsRemaining: 1, annualSalary: 8, signingBonus: 14, totalValue: 54, currency: 'KRW', note: '5년 54억 FA 계약 (최종년)' },
  },
  LG: {
    오지훈: { years: 6, yearsRemaining: 4, annualSalary: 16, signingBonus: 28, totalValue: 124, currency: 'KRW', note: '6년 124억 FA 다년계약 (잔여 4년)' },
    임찬균: { years: 4, yearsRemaining: 2, annualSalary: 10, signingBonus: 10, totalValue: 50, currency: 'KRW', note: '4년 50억 FA 다년계약 (잔여 2년)' },
    박동완: { years: 4, yearsRemaining: 1, annualSalary: 11, signingBonus: 21, totalValue: 65, currency: 'KRW', note: '4년 65억 FA 계약 (최종년)' },
    박해문: { years: 4, yearsRemaining: 3, annualSalary: 10, signingBonus: 20, totalValue: 60, currency: 'KRW', note: '4년 60억 FA 다년계약 (잔여 3년)' },
    김진승: { years: 2, yearsRemaining: 1, annualSalary: 3.5, signingBonus: 1, totalValue: 8, currency: 'KRW', note: '2년 8억 FA 계약 (잔여 1년)' },
    오스턴: { years: 1, yearsRemaining: 1, annualSalary: 1400000, signingBonus: 300000, totalValue: 1700000, currency: 'USD', note: '외국인 재계약 ($1,700,000)' },
    치리노즈: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
    톨허스토: { years: 1, yearsRemaining: 1, annualSalary: 700000, signingBonus: 200000, totalValue: 900000, currency: 'USD', note: '외국인 1년 계약 ($900,000)' },
  },
  두산: {
    양의진: { years: 6, yearsRemaining: 3, annualSalary: 20, signingBonus: 32, totalValue: 152, currency: 'KRW', note: '4+2년 152억 FA 다년계약 (잔여 3년)', optionType: '선수옵션', optionYearSalary: 18 },
    양석훈: { years: 6, yearsRemaining: 4, annualSalary: 10, signingBonus: 18, totalValue: 78, currency: 'KRW', note: '4+2년 78억 FA 다년계약 (잔여 4년)', optionType: '구단옵션', optionYearSalary: 9 },
    정수범: { years: 6, yearsRemaining: 1, annualSalary: 7, signingBonus: 14, totalValue: 56, currency: 'KRW', note: '6년 56억 FA 계약 (최종년)' },
    박찬후: { years: 4, yearsRemaining: 4, annualSalary: 11, signingBonus: 20, totalValue: 64, currency: 'KRW', note: '4년 64억 FA 다년계약 (잔여 4년)' },
    플렉슨: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
    잭로고: { years: 1, yearsRemaining: 1, annualSalary: 650000, signingBonus: 150000, totalValue: 800000, currency: 'USD', note: '외국인 1년 계약 ($800,000)' },
    카메룬: { years: 1, yearsRemaining: 1, annualSalary: 700000, signingBonus: 200000, totalValue: 900000, currency: 'USD', note: '외국인 1년 계약 ($900,000)' },
  },
  KT: {
    허경문: { years: 4, yearsRemaining: 3, annualSalary: 6, signingBonus: 16, totalValue: 40, currency: 'KRW', note: '4년 40억 FA 다년계약 (잔여 3년)' },
    김현서: { years: 4, yearsRemaining: 3, annualSalary: 9, signingBonus: 12, totalValue: 48, currency: 'KRW', note: '4년 48억 FA 다년계약 (잔여 3년)' },
    장성욱: { years: 4, yearsRemaining: 2, annualSalary: 7, signingBonus: 14, totalValue: 42, currency: 'KRW', note: '4년 42억 FA 다년계약 (잔여 2년)' },
    김상서: { years: 4, yearsRemaining: 1, annualSalary: 5, signingBonus: 9, totalValue: 29, currency: 'KRW', note: '4년 29억 FA 계약 (최종년)' },
    주건: { years: 4, yearsRemaining: 2, annualSalary: 3.5, signingBonus: 2, totalValue: 16, currency: 'KRW', note: '2+2년 16억 FA 다년계약 (잔여 2년)' },
    힐리어도: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
    사우아: { years: 1, yearsRemaining: 1, annualSalary: 750000, signingBonus: 200000, totalValue: 950000, currency: 'USD', note: '외국인 1년 계약 ($950,000)' },
  },
  SSG: {
    최진: { years: 4, yearsRemaining: 3, annualSalary: 20, signingBonus: 30, totalValue: 110, currency: 'KRW', note: '4년 110억 FA 다년계약 (잔여 3년)' },
    문승완: { years: 5, yearsRemaining: 1, annualSalary: 9, signingBonus: 10, totalValue: 55, currency: 'KRW', note: '5년 55억 비FA 다년계약 (최종년)' },
    노경윤: { years: 3, yearsRemaining: 2, annualSalary: 6, signingBonus: 7, totalValue: 25, currency: 'KRW', note: '2+1년 25억 FA 다년계약 (잔여 2년)' },
    김재우: { years: 2, yearsRemaining: 2, annualSalary: 8, signingBonus: 6, totalValue: 22, currency: 'KRW', note: '2년 22억 FA 다년계약 (잔여 2년)' },
    에레디오: { years: 1, yearsRemaining: 1, annualSalary: 1600000, signingBonus: 200000, totalValue: 1800000, currency: 'USD', note: '외국인 재계약 ($1,800,000)' },
    화이토: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
  },
  삼성: {
    구자우: { years: 5, yearsRemaining: 1, annualSalary: 20, signingBonus: 20, totalValue: 120, currency: 'KRW', note: '5년 120억 비FA 다년계약 (최종년)' },
    최원탁: { years: 4, yearsRemaining: 3, annualSalary: 11, signingBonus: 26, totalValue: 70, currency: 'KRW', note: '4년 70억 FA 다년계약 (잔여 3년)' },
    강민후: { years: 2, yearsRemaining: 2, annualSalary: 3, signingBonus: 10, totalValue: 20, currency: 'KRW', note: '2년 최대 20억 FA 계약 (2026~2027 · 연봉 3억)' },
    김재유: { years: 4, yearsRemaining: 2, annualSalary: 9.5, signingBonus: 20, totalValue: 58, currency: 'KRW', note: '4년 58억 FA 다년계약 (잔여 2년)' },
    류지훈: { years: 4, yearsRemaining: 3, annualSalary: 5, signingBonus: 6, totalValue: 26, currency: 'KRW', note: '4년 26억 FA 다년계약 (잔여 3년)' },
    최형욱: { years: 2, yearsRemaining: 1, annualSalary: 10, signingBonus: 2, totalValue: 22, currency: 'KRW', note: '2년 22억 베테랑 계약 (최종년)' },
    후라드: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
    디아스: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
  },
  NC: {
    박민욱: { years: 8, yearsRemaining: 5, annualSalary: 14, signingBonus: 28, totalValue: 140, currency: 'KRW', note: '5+3년 140억 FA 다년계약 (잔여 5년)' },
    박건욱: { years: 6, yearsRemaining: 2, annualSalary: 13, signingBonus: 22, totalValue: 100, currency: 'KRW', note: '6년 100억 FA 다년계약 (잔여 2년)' },
    구창준: { years: 6, yearsRemaining: 4, annualSalary: 18, signingBonus: 24, totalValue: 132, currency: 'KRW', note: '6년 132억 비FA 다년계약 (잔여 4년)' },
    임정후: { years: 3, yearsRemaining: 2, annualSalary: 3.5, signingBonus: 1.5, totalValue: 12, currency: 'KRW', note: '3년 12억 FA 다년계약 (잔여 2년)' },
    데이비센: { years: 2, yearsRemaining: 1, annualSalary: 1200000, signingBonus: 300000, totalValue: 1500000, currency: 'USD', note: '외국인 1+1년 계약 ($1,500,000)' },
  },
  KIA: {
    나성빈: { years: 6, yearsRemaining: 2, annualSalary: 18, signingBonus: 42, totalValue: 150, currency: 'KRW', note: '6년 150억 FA 다년계약 (잔여 2년)' },
    김선범: { years: 3, yearsRemaining: 1, annualSalary: 8, signingBonus: 6, totalValue: 30, currency: 'KRW', note: '3년 30억 FA 계약 (최종년)' },
    양현중: { years: 4, yearsRemaining: 2, annualSalary: 9, signingBonus: 9, totalValue: 45, currency: 'KRW', note: '4년 45억 FA 다년계약 (잔여 2년)' },
    김태국: { years: 3, yearsRemaining: 1, annualSalary: 7, signingBonus: 4, totalValue: 25, currency: 'KRW', note: '3년 25억 비FA 다년계약 (최종년)' },
    네이르: { years: 1, yearsRemaining: 1, annualSalary: 1600000, signingBonus: 200000, totalValue: 1800000, currency: 'USD', note: '외국인 재계약 ($1,800,000)' },
    올렌: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
  },
  롯데: {
    유강민: { years: 4, yearsRemaining: 1, annualSalary: 12, signingBonus: 32, totalValue: 80, currency: 'KRW', note: '4년 80억 FA 계약 (최종년)' },
    박세용: { years: 5, yearsRemaining: 2, annualSalary: 15, signingBonus: 15, totalValue: 90, currency: 'KRW', note: '5년 90억 비FA 다년계약 (잔여 2년)' },
    전준욱: { years: 4, yearsRemaining: 2, annualSalary: 9.5, signingBonus: 9, totalValue: 47, currency: 'KRW', note: '4년 47억 FA 다년계약 (잔여 2년)' },
    김원종: { years: 4, yearsRemaining: 3, annualSalary: 9, signingBonus: 18, totalValue: 54, currency: 'KRW', note: '4년 54억 FA 다년계약 (잔여 3년)' },
    레이예즈: { years: 1, yearsRemaining: 1, annualSalary: 1000000, signingBonus: 250000, totalValue: 1250000, currency: 'USD', note: '외국인 재계약 ($1,250,000)' },
    로드리게즈: { years: 1, yearsRemaining: 1, annualSalary: 750000, signingBonus: 200000, totalValue: 950000, currency: 'USD', note: '외국인 1년 계약 ($950,000)' },
  },
  키움: {
    안치호: { years: 6, yearsRemaining: 4, annualSalary: 9, signingBonus: 18, totalValue: 72, currency: 'KRW', note: '4+2년 72억 FA 다년계약 (잔여 4년)' },
    최주훈: { years: 3, yearsRemaining: 2, annualSalary: 3.5, signingBonus: 1.5, totalValue: 12, currency: 'KRW', note: '2+1년 12억 다년계약 (잔여 2년)' },
    이형중: { years: 4, yearsRemaining: 1, annualSalary: 4, signingBonus: 4, totalValue: 20, currency: 'KRW', note: '4년 20억 퓨처스 FA 계약 (최종년)' },
    알칸타로: { years: 1, yearsRemaining: 1, annualSalary: 800000, signingBonus: 200000, totalValue: 1000000, currency: 'USD', note: '외국인 1년 계약 ($1,000,000)' },
    와일즈: { years: 1, yearsRemaining: 1, annualSalary: 650000, signingBonus: 200000, totalValue: 850000, currency: 'USD', note: '외국인 1년 계약 ($850,000)' },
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
    { name: '김도범', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 53, potential: 73, uniformNumber: 101 },
    { name: '박성범', role: '투수', position: 'SP', pitchRole: '선발', age: 20, ability: 52, potential: 77, uniformNumber: 102 },
    { name: '이민제', role: '타자', position: 'CF', age: 22, ability: 54, potential: 72, uniformNumber: 103 },
    { name: '정현식', role: '타자', position: 'C', age: 20, ability: 51, potential: 75, uniformNumber: 104 },
  ],
  LG: [
    { name: '박관욱', role: '타자', position: 'RF', age: 20, ability: 54, potential: 78, uniformNumber: 101 },
    { name: '성동훈', role: '투수', position: 'RP', pitchRole: '중간', age: 23, ability: 55, potential: 72, uniformNumber: 102 },
    { name: '김종원', role: '투수', position: 'SP', pitchRole: '선발', age: 20, ability: 53, potential: 80, uniformNumber: 103 },
    { name: '강민규', role: '타자', position: '2B', age: 22, ability: 52, potential: 71, uniformNumber: 104 },
  ],
  SSG: [
    { name: '이승문', role: '타자', position: 'LF', age: 20, ability: 53, potential: 76, uniformNumber: 101 },
    { name: '천범식', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 52, potential: 74, uniformNumber: 102 },
    { name: '신지훈', role: '투수', position: 'SP', pitchRole: '선발', age: 20, ability: 51, potential: 75, uniformNumber: 103 },
    { name: '최윤식', role: '타자', position: 'SS', age: 21, ability: 53, potential: 73, uniformNumber: 104 },
  ],
  삼성: [
    { name: '박주현', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 53, potential: 74, uniformNumber: 101 },
    { name: '김성강', role: '투수', position: 'SP', pitchRole: '선발', age: 22, ability: 54, potential: 75, uniformNumber: 102 },
    { name: '함수후', role: '타자', position: 'RF', age: 20, ability: 53, potential: 79, uniformNumber: 103 },
    { name: '차승진', role: '타자', position: '3B', age: 20, ability: 54, potential: 78, uniformNumber: 104 },
  ],
  NC: [
    { name: '김녹완', role: '투수', position: 'SP', pitchRole: '선발', age: 22, ability: 54, potential: 75, uniformNumber: 101 },
    { name: '박주철', role: '타자', position: '2B', age: 23, ability: 55, potential: 71, uniformNumber: 102 },
    { name: '이세문', role: '타자', position: '1B', age: 20, ability: 52, potential: 74, uniformNumber: 103 },
    { name: '홍유완', role: '투수', position: 'RP', pitchRole: '추격조', age: 21, ability: 51, potential: 73, uniformNumber: 104 },
  ],
  KT: [
    { name: '김동민', role: '투수', position: 'SP', pitchRole: '선발', age: 20, ability: 55, potential: 81, uniformNumber: 101 },
    { name: '박건욱', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 52, potential: 73, uniformNumber: 102 },
    { name: '오서준', role: '타자', position: 'SS', age: 20, ability: 53, potential: 75, uniformNumber: 103 },
    { name: '이용환', role: '타자', position: '3B', age: 22, ability: 52, potential: 72, uniformNumber: 104 },
  ],
  롯데: [
    { name: '박준욱', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 54, potential: 76, uniformNumber: 101 },
    { name: '이태윤', role: '투수', position: 'SP', pitchRole: '선발', age: 22, ability: 53, potential: 74, uniformNumber: 102 },
    { name: '소지후', role: '타자', position: '2B', age: 21, ability: 52, potential: 73, uniformNumber: 103 },
    { name: '강승준', role: '타자', position: 'CF', age: 20, ability: 53, potential: 75, uniformNumber: 104 },
  ],
  KIA: [
    { name: '성영태', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 54, potential: 75, uniformNumber: 101 },
    { name: '김민진', role: '투수', position: 'SP', pitchRole: '선발', age: 22, ability: 53, potential: 73, uniformNumber: 102 },
    { name: '박재훈', role: '타자', position: 'CF', age: 20, ability: 53, potential: 78, uniformNumber: 103 },
    { name: '정해완', role: '타자', position: '3B', age: 22, ability: 54, potential: 74, uniformNumber: 104 },
  ],
  두산: [
    { name: '김무범', role: '투수', position: 'SP', pitchRole: '선발', age: 21, ability: 54, potential: 76, uniformNumber: 101 },
    { name: '임종승', role: '타자', position: '3B', age: 21, ability: 54, potential: 78, uniformNumber: 102 },
    { name: '여동근', role: '타자', position: '2B', age: 21, ability: 53, potential: 75, uniformNumber: 103 },
    { name: '박지후', role: '투수', position: 'RP', pitchRole: '중간', age: 22, ability: 53, potential: 72, uniformNumber: 104 },
  ],
  키움: [
    { name: '김서진', role: '투수', position: 'SP', pitchRole: '선발', age: 20, ability: 54, potential: 80, uniformNumber: 101 },
    { name: '어준수', role: '타자', position: 'SS', age: 20, ability: 54, potential: 78, uniformNumber: 102 },
    { name: '염승완', role: '타자', position: '2B', age: 20, ability: 53, potential: 76, uniformNumber: 103 },
    { name: '손힘철', role: '투수', position: 'RP', pitchRole: '중간', age: 21, ability: 51, potential: 73, uniformNumber: 104 },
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
    // 신인·육성 동명이인, 2027 FA 승인 선수, 이미 2027 DB에 반영된 다년계약(예: 문승완 ~2029)은 2026 기준 시드로 덮어쓰지 않음
    if (
      contractOverride &&
      !isHomonymAgeMismatch &&
      !isYoungDraftOrDevRookie &&
      !isAlreadyFaOrDeparted &&
      !hasConfirmedModernMultiYear
    ) {
      if (options.preserveHanwhaMasterContracts && p.teamId === '한화') {
        // Keep v4.60.30 master contract status intact, only enrich years/note where already multi-year or unconfirmed
        if (p.contract.status === '미확인' || p.name === '류현준') {
          p.contract.years = contractOverride.years;
          p.contract.yearsRemaining = contractOverride.yearsRemaining;
          if (p.name !== '류현준') {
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
  // kboOfficialId가 없는 신인·육성·가상 동명이인(예: KIA 신인 김선범 D2027-043)이 베테랑 등번호(#3)를 이름으로 오상속하지 않도록 차단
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
