/**
 * APB (북미 프로야구 · 구 MLB) 및 JPB (일본 프로야구 · 구 NPB) 가상 리그·구단 브랜딩 단일 정의
 * - 저작권/상표권 보호를 위해 모든 해외 리그명(APB / JPB), 구단명(30개 + 12개), 로고(자체 SVG 엠블럼)를 가상 오리지널로 구성합니다.
 * - 기존 세이브 호환을 위해 과거 실명 별칭(aliases) 조회 시 대응되는 가상 구단·로고로 자동 매핑됩니다.
 */

export type OverseasCrestMotif =
  | 'crown'
  | 'star'
  | 'compass'
  | 'bridge'
  | 'anchor'
  | 'wave'
  | 'wing'
  | 'shield'
  | 'flame'
  | 'orbit'
  | 'bell'
  | 'skyline'
  | 'diamond'
  | 'peak'
  | 'arch'
  | 'gear'
  | 'sun'
  | 'bolt'
  | 'halo'
  | 'leaf'
  | 'stripe'
  | 'circle';

export type OverseasCrestShape = 'shield' | 'homeplate' | 'circle' | 'hexagon';

export interface OverseasClubMeta {
  englishName: string;
  koreanName: string;
  abbr: string;
  league: 'APB' | 'JPB';
  /** 레거시 코드 호환용 식별자 (외부 CDN 호출에는 사용하지 않음) */
  espnAbbr: string;
  mlbId: number;
  npbCode?: string;
  primaryColor: string;
  secondaryColor: string;
  motif: OverseasCrestMotif;
  crestShape: OverseasCrestShape;
  aliases?: string[];
}

export const OVERSEAS_LEAGUE_CODE = {
  MLB: 'APB',
  NPB: 'JPB',
} as const;

export const OVERSEAS_LEAGUE_FULL_KO = {
  MLB: 'APB 북미 프로야구',
  NPB: 'JPB 일본 프로야구',
} as const;

export const APB_TEAM_META: Record<string, OverseasClubMeta> = {
  'New York Empires': {
    englishName: 'New York Empires',
    koreanName: '뉴욕 엠파이어스',
    abbr: 'NYE',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#0C2340',
    secondaryColor: '#94A3B8',
    motif: 'crown',
    crestShape: 'shield',
    aliases: ['엠파이어스', 'New York Yankees', '뉴욕 양키스', '양키스', 'Yankees', 'NYY'],
  },
  'Los Angeles Monarchs': {
    englishName: 'Los Angeles Monarchs',
    koreanName: 'LA 모나크스',
    abbr: 'LAM',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#005A9C',
    secondaryColor: '#EF3E42',
    motif: 'star',
    crestShape: 'circle',
    aliases: ['모나크스', '로스앤젤레스 모나크스', 'Los Angeles Dodgers', 'LA 다저스', '다저스', '로스앤젤레스 다저스', 'Dodgers', 'LAD'],
  },
  'San Diego Navigators': {
    englishName: 'San Diego Navigators',
    koreanName: '샌디에이고 네비게이터스',
    abbr: 'SDN',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#2F241D',
    secondaryColor: '#FFC425',
    motif: 'compass',
    crestShape: 'homeplate',
    aliases: ['샌디에이고', '네비게이터스', 'San Diego Padres', '샌디에이고 파드리스', '파드리스', '파드레스', 'Padres', 'SD'],
  },
  'San Francisco Goldens': {
    englishName: 'San Francisco Goldens',
    koreanName: '샌프란시스코 골든스',
    abbr: 'SFG',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#FD5A1E',
    secondaryColor: '#27251F',
    motif: 'bridge',
    crestShape: 'circle',
    aliases: ['샌프란시스코', '골든스', 'San Francisco Giants', '샌프란시스코 자이언츠', 'SF 자이언츠', 'Giants', 'SF'],
  },
  'Boston Harborers': {
    englishName: 'Boston Harborers',
    koreanName: '보스턴 하버러스',
    abbr: 'BSH',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#BD3039',
    secondaryColor: '#0C2340',
    motif: 'anchor',
    crestShape: 'shield',
    aliases: ['보스턴', '하버러스', 'Boston Red Sox', '보스턴 레드삭스', '레드삭스', 'Red Sox', 'BOS'],
  },
  'Seattle Cascades': {
    englishName: 'Seattle Cascades',
    koreanName: '시애틀 캐스케이즈',
    abbr: 'SEC',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#0C2C56',
    secondaryColor: '#007A7A',
    motif: 'wave',
    crestShape: 'circle',
    aliases: ['시애틀', '캐스케이즈', 'Seattle Mariners', '시애틀 매리너스', '매리너스', 'Mariners', 'SEA'],
  },
  'Toronto Northwings': {
    englishName: 'Toronto Northwings',
    koreanName: '토론토 노스윙스',
    abbr: 'TNW',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#134A8E',
    secondaryColor: '#E8291C',
    motif: 'wing',
    crestShape: 'hexagon',
    aliases: ['토론토', '노스윙스', 'Toronto Blue Jays', '토론토 블루제이스', '블루제이스', '블루제이즈', 'Blue Jays', 'TOR'],
  },
  'Chicago Lakefront': {
    englishName: 'Chicago Lakefront',
    koreanName: '시카고 레이크프론트',
    abbr: 'CLF',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#0E3386',
    secondaryColor: '#CC3433',
    motif: 'shield',
    crestShape: 'circle',
    aliases: ['레이크프론트', 'Chicago Cubs', '시카고 컵스', '컵스', 'Cubs', 'CHC'],
  },
  'Atlanta Phoenixes': {
    englishName: 'Atlanta Phoenixes',
    koreanName: '애틀랜타 피닉스',
    abbr: 'ATP',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#CE1141',
    secondaryColor: '#13274F',
    motif: 'flame',
    crestShape: 'shield',
    aliases: ['애틀랜타', '피닉스', 'Atlanta Braves', '애틀랜타 브레이브스', '브레이브스', 'Braves', 'ATL'],
  },
  'Houston Orbiters': {
    englishName: 'Houston Orbiters',
    koreanName: '휴스턴 오비터스',
    abbr: 'HOB',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#002D62',
    secondaryColor: '#EB6E1F',
    motif: 'orbit',
    crestShape: 'hexagon',
    aliases: ['휴스턴', '오비터스', 'Houston Astros', '휴스턴 애스트로스', '애스트로스', 'Astros', 'HOU'],
  },
  'Philadelphia Libertys': {
    englishName: 'Philadelphia Libertys',
    koreanName: '필라델피아 리버티스',
    abbr: 'PHL',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#E81828',
    secondaryColor: '#002D72',
    motif: 'bell',
    crestShape: 'homeplate',
    aliases: ['필라델피아', '리버티스', 'Philadelphia Phillies', '필라델피아 필리스', '필리스', 'Phillies', 'PHI'],
  },
  'New York Metros': {
    englishName: 'New York Metros',
    koreanName: '뉴욕 메트로스',
    abbr: 'NYM',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#002D72',
    secondaryColor: '#FF5910',
    motif: 'skyline',
    crestShape: 'circle',
    aliases: ['메트로스', 'New York Mets', '뉴욕 메츠', '메츠', 'Mets'],
  },
  'Texas Lonestars': {
    englishName: 'Texas Lonestars',
    koreanName: '텍사스 론스타즈',
    abbr: 'TXL',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#003278',
    secondaryColor: '#C0111F',
    motif: 'star',
    crestShape: 'shield',
    aliases: ['텍사스', '론스타즈', 'Texas Rangers', '텍사스 레인저스', '레인저스', 'Rangers', 'TEX'],
  },
  'Baltimore Bayhawks': {
    englishName: 'Baltimore Bayhawks',
    koreanName: '볼티모어 베이호크스',
    abbr: 'BBH',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#DF4601',
    secondaryColor: '#111827',
    motif: 'wing',
    crestShape: 'homeplate',
    aliases: ['볼티모어', '베이호크스', 'Baltimore Orioles', '볼티모어 오리올스', '오리올스', 'Orioles', 'BAL'],
  },
  'Minnesota Frosts': {
    englishName: 'Minnesota Frosts',
    koreanName: '미네소타 프로스트',
    abbr: 'MNF',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#002B5C',
    secondaryColor: '#D31145',
    motif: 'diamond',
    crestShape: 'circle',
    aliases: ['미네소타', '프로스트', 'Minnesota Twins', '미네소타 트윈스', 'Twins', 'MIN'],
  },
  'Arizona Canyons': {
    englishName: 'Arizona Canyons',
    koreanName: '애리조나 캐년스',
    abbr: 'AZC',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#A71930',
    secondaryColor: '#18181B',
    motif: 'peak',
    crestShape: 'hexagon',
    aliases: ['애리조나', '캐년스', 'Arizona Diamondbacks', '애리조나 다이아몬드백스', '다이아몬드백스', '디백스', 'Diamondbacks', 'ARI'],
  },
  'St. Louis Archers': {
    englishName: 'St. Louis Archers',
    koreanName: '세인트루이스 아처스',
    abbr: 'SLA',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#C41E3A',
    secondaryColor: '#0C2340',
    motif: 'arch',
    crestShape: 'shield',
    aliases: ['세인트루이스', '아처스', 'St. Louis Cardinals', '세인트루이스 카디널스', '카디널스', 'Cardinals', 'STL'],
  },
  'Cleveland Sentinels': {
    englishName: 'Cleveland Sentinels',
    koreanName: '클리블랜드 센티널스',
    abbr: 'CLS',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#00385D',
    secondaryColor: '#E50022',
    motif: 'shield',
    crestShape: 'homeplate',
    aliases: ['클리블랜드', '센티널스', 'Cleveland Guardians', '클리블랜드 가디언스', '가디언스', '가디언즈', 'Guardians', 'CLE'],
  },
  'Detroit Motorcars': {
    englishName: 'Detroit Motorcars',
    koreanName: '디트로이트 모터스',
    abbr: 'DTM',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#0C2340',
    secondaryColor: '#FA4616',
    motif: 'gear',
    crestShape: 'hexagon',
    aliases: [
      '디트로이트',
      '모터스',
      '디트로이트 모터스',
      'Detroit Tigers',
      '디트로이트 타이거즈',
      '디트로이트 타이거스',
      'Detroit',
      'Tigers',
      'DET',
      '톨레도 머드헨스',
    ],
  },
  'Tampa Bay Sunrays': {
    englishName: 'Tampa Bay Sunrays',
    koreanName: '탬파베이 선레이즈',
    abbr: 'TBS',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#092C5C',
    secondaryColor: '#38BDF8',
    motif: 'sun',
    crestShape: 'circle',
    aliases: ['탬파베이', '선레이즈', 'Tampa Bay Rays', '탬파베이 레이스', '레이스', '레이즈', 'Rays', 'TB'],
  },
  'Kansas City Crowns': {
    englishName: 'Kansas City Crowns',
    koreanName: '캔자스시티 크라운스',
    abbr: 'KCC',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#004687',
    secondaryColor: '#BD9B60',
    motif: 'crown',
    crestShape: 'shield',
    aliases: ['캔자스시티', '크라운스', 'Kansas City Royals', '캔자스시티 로열스', '로열스', '로얄스', 'Royals', 'KC'],
  },
  'Milwaukee Founders': {
    englishName: 'Milwaukee Founders',
    koreanName: '밀워키 파운더스',
    abbr: 'MKF',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#12284B',
    secondaryColor: '#FFC52F',
    motif: 'diamond',
    crestShape: 'homeplate',
    aliases: ['밀워키', '파운더스', 'Milwaukee Brewers', '밀워키 브루어스', '브루어스', 'Brewers', 'MIL'],
  },
  'Cincinnati Rivermen': {
    englishName: 'Cincinnati Rivermen',
    koreanName: '신시내티 리버맨',
    abbr: 'CNR',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#C6011F',
    secondaryColor: '#18181B',
    motif: 'wave',
    crestShape: 'circle',
    aliases: ['신시내티', '리버맨', 'Cincinnati Reds', '신시내티 레즈', '레즈', 'Reds', 'CIN'],
  },
  'Pittsburgh Steelmen': {
    englishName: 'Pittsburgh Steelmen',
    koreanName: '피츠버그 스틸맨',
    abbr: 'PTS',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#27251F',
    secondaryColor: '#FDB827',
    motif: 'bolt',
    crestShape: 'hexagon',
    aliases: ['피츠버그', '스틸맨', 'Pittsburgh Pirates', '피츠버그 파이리츠', '파이리츠', '파이어리츠', 'Pirates', 'PIT'],
  },
  'Anaheim Halos': {
    englishName: 'Anaheim Halos',
    koreanName: '애너하임 헤일로스',
    abbr: 'ANH',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#BA0021',
    secondaryColor: '#003263',
    motif: 'halo',
    crestShape: 'shield',
    aliases: ['애너하임', '헤일로스', 'Los Angeles Angels', 'LA 에인절스', '에인절스', '로스앤젤레스 에인절스', 'Angels', 'LAA'],
  },
  'Sacramento Oaks': {
    englishName: 'Sacramento Oaks',
    koreanName: '새크라멘토 오크스',
    abbr: 'SCO',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#003831',
    secondaryColor: '#EFB21E',
    motif: 'leaf',
    crestShape: 'circle',
    aliases: ['새크라멘토', '오크스', 'Athletics', '애슬레틱스', '오클랜드', '오클랜드 애슬레틱스', 'Oakland Athletics', 'OAK', 'ATH'],
  },
  'Washington Capitols': {
    englishName: 'Washington Capitols',
    koreanName: '워싱턴 캐피톨스',
    abbr: 'WCP',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#AB0003',
    secondaryColor: '#14225A',
    motif: 'star',
    crestShape: 'homeplate',
    aliases: ['워싱턴', '캐피톨스', 'Washington Nationals', '워싱턴 내셔널스', '내셔널스', 'Nationals', 'WSH'],
  },
  'Miami Reefs': {
    englishName: 'Miami Reefs',
    koreanName: '마이애미 리프스',
    abbr: 'MRF',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#00A3E0',
    secondaryColor: '#EF3340',
    motif: 'wave',
    crestShape: 'hexagon',
    aliases: ['마이애미', '리프스', 'Miami Marlins', '마이애미 말린스', '말린스', 'Marlins', 'MIA'],
  },
  'Chicago Southsiders': {
    englishName: 'Chicago Southsiders',
    koreanName: '시카고 사우스사이더스',
    abbr: 'CSS',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#27251F',
    secondaryColor: '#94A3B8',
    motif: 'stripe',
    crestShape: 'shield',
    aliases: ['사우스사이더스', 'Chicago White Sox', '시카고 화이트삭스', '화이트삭스', 'White Sox', 'CHW', 'CWS'],
  },
  'Colorado Summits': {
    englishName: 'Colorado Summits',
    koreanName: '콜로라도 서밋츠',
    abbr: 'CSM',
    league: 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: '#333366',
    secondaryColor: '#CBD5E1',
    motif: 'peak',
    crestShape: 'homeplate',
    aliases: ['콜로라도', '서밋츠', 'Colorado Rockies', '콜로라도 로키스', '로키스', 'Rockies', 'COL'],
  },
};

export const JPB_TEAM_META: Record<string, OverseasClubMeta> = {
  '도쿄 오렌지스': {
    englishName: 'Tokyo Oranges',
    koreanName: '도쿄 오렌지스',
    abbr: 'TKO',
    league: 'JPB',
    espnAbbr: '',
    mlbId: 0,
    npbCode: 'tko',
    primaryColor: '#F97316',
    secondaryColor: '#111827',
    motif: 'circle',
    crestShape: 'circle',
    aliases: ['오렌지스', 'Tokyo Oranges', '요미우리 자이언츠', '요미우리', 'Yomiuri Giants', 'Yomiuri', 'YG'],
  },
  '오사카 뱅갈스': {
    englishName: 'Osaka Bengals',
    koreanName: '오사카 뱅갈스',
    abbr: 'OSB',
    league: 'JPB',
    espnAbbr: '',
    mlbId: 0,
    npbCode: 'osb',
    primaryColor: '#EAB308',
    secondaryColor: '#111827',
    motif: 'stripe',
    crestShape: 'shield',
    aliases: ['오사카 뱅갈스', '뱅갈스', 'Osaka Bengals', '한신 타이거즈', '한신 타이거스', '한신', 'Hanshin Tigers', 'Hanshin', 'HT'],
  },
  '후쿠오카 팔콘스': {
    englishName: 'Fukuoka Falcons',
    koreanName: '후쿠오카 팔콘스',
    abbr: 'FKF',
    league: 'JPB',
    espnAbbr: '',
    mlbId: 0,
    npbCode: 'fkf',
    primaryColor: '#FACC15',
    secondaryColor: '#1E293B',
    motif: 'wing',
    crestShape: 'homeplate',
    aliases: ['후쿠오카', '팔콘스', 'Fukuoka Falcons', '후쿠오카 소프트뱅크 호크스', '소프트뱅크 호크스', '소프트뱅크', 'Fukuoka SoftBank Hawks', 'SoftBank', 'SB'],
  },
  '간사이 바이슨스': {
    englishName: 'Kansai Bisons',
    koreanName: '간사이 바이슨스',
    abbr: 'KSB',
    league: 'JPB',
    espnAbbr: '',
    mlbId: 0,
    npbCode: 'ksb',
    primaryColor: '#0F172A',
    secondaryColor: '#CA8A04',
    motif: 'shield',
    crestShape: 'hexagon',
    aliases: ['간사이', '바이슨스', 'Kansai Bisons', '오릭스 버팔로즈', '오릭스', '버팔로즈', '버팔로스', '버펄로즈', '버펄로스', 'Orix Buffaloes', 'Orix', 'Buffaloes', 'OB'],
  },
  '지바 웨이브스': {
    englishName: 'Chiba Waves',
    koreanName: '지바 웨이브스',
    abbr: 'CBW',
    league: 'JPB',
    espnAbbr: '',
    mlbId: 0,
    npbCode: 'cbw',
    primaryColor: '#111827',
    secondaryColor: '#64748B',
    motif: 'wave',
    crestShape: 'circle',
    aliases: ['지바 웨이브스', '웨이브스', 'Chiba Waves', '지바 롯데 마린스', '지바 롯데', '지바롯데', '치바 롯데', '치바롯데', '마린스', '마린즈', 'Chiba Lotte Marines', 'Chiba Lotte', 'Marines', 'CL'],
  },
  '요코하마 블루스타즈': {
    englishName: 'Yokohama Bluestars',
    koreanName: '요코하마 블루스타즈',
    abbr: 'YBS',
    league: 'JPB',
    espnAbbr: '',
    mlbId: 0,
    npbCode: 'ybs',
    primaryColor: '#005BAC',
    secondaryColor: '#38BDF8',
    motif: 'star',
    crestShape: 'shield',
    aliases: ['요코하마', '블루스타즈', 'Yokohama Bluestars', '요코하마 DeNA 베이스타즈', 'DeNA', '베이스타즈', '베이스타스', 'Yokohama DeNA BayStars', 'BayStars', 'DB'],
  },
  '신주쿠 스위프츠': {
    englishName: 'Shinjuku Swifts',
    koreanName: '신주쿠 스위프츠',
    abbr: 'SJS',
    league: 'JPB',
    espnAbbr: '',
    mlbId: 0,
    npbCode: 'sjs',
    primaryColor: '#1E3A8A',
    secondaryColor: '#16A34A',
    motif: 'wing',
    crestShape: 'circle',
    aliases: ['신주쿠', '스위프츠', 'Shinjuku Swifts', '도쿄 야쿠르트 스왈로즈', '야쿠르트', '스왈로즈', '스왈로스', 'Tokyo Yakult Swallows', 'Yakult', 'Swallows', 'YS'],
  },
  '삿포로 노스스타즈': {
    englishName: 'Sapporo Northstars',
    koreanName: '삿포로 노스스타즈',
    abbr: 'SPN',
    league: 'JPB',
    espnAbbr: '',
    mlbId: 0,
    npbCode: 'spn',
    primaryColor: '#0284C7',
    secondaryColor: '#0F172A',
    motif: 'star',
    crestShape: 'hexagon',
    aliases: ['삿포로', '노스스타즈', 'Sapporo Northstars', '홋카이도 니혼햄 파이터즈', '니혼햄', '파이터즈', '파이터스', 'Hokkaido Nippon-Ham Fighters', 'Nippon-Ham', 'Fighters', 'NF'],
  },
  '나고야 와이번스': {
    englishName: 'Nagoya Wyverns',
    koreanName: '나고야 와이번스',
    abbr: 'NGW',
    league: 'JPB',
    espnAbbr: '',
    mlbId: 0,
    npbCode: 'ngw',
    primaryColor: '#1D4ED8',
    secondaryColor: '#0F172A',
    motif: 'flame',
    crestShape: 'shield',
    aliases: ['나고야', '와이번스', 'Nagoya Wyverns', '주니치 드래곤즈', '주니치', '드래곤즈', '드래곤스', 'Chunichi Dragons', 'Chunichi', 'Dragons', 'CD'],
  },
  '히로시마 크림슨스': {
    englishName: 'Hiroshima Crimsons',
    koreanName: '히로시마 크림슨스',
    abbr: 'HRC',
    league: 'JPB',
    espnAbbr: '',
    mlbId: 0,
    npbCode: 'hrc',
    primaryColor: '#DC2626',
    secondaryColor: '#7F1D1D',
    motif: 'diamond',
    crestShape: 'homeplate',
    aliases: ['히로시마', '크림슨스', 'Hiroshima Crimsons', '히로시마 도요 카프', '도요 카프', '카프', 'Hiroshima Toyo Carp', 'Hiroshima', 'Carp', 'HC'],
  },
  '사이타마 킹스': {
    englishName: 'Saitama Kings',
    koreanName: '사이타마 킹스',
    abbr: 'STK',
    league: 'JPB',
    espnAbbr: '',
    mlbId: 0,
    npbCode: 'stk',
    primaryColor: '#1E3A8A',
    secondaryColor: '#3B82F6',
    motif: 'crown',
    crestShape: 'shield',
    aliases: ['사이타마', '킹스', 'Saitama Kings', '사이타마 세이부 라이온즈', '세이부 라이온즈', '세이부', '라이온즈', '라이온스', 'Saitama Seibu Lions', 'Seibu', 'SL'],
  },
  '센다이 이글윙스': {
    englishName: 'Sendai Eaglewings',
    koreanName: '센다이 이글윙스',
    abbr: 'SDE',
    league: 'JPB',
    espnAbbr: '',
    mlbId: 0,
    npbCode: 'sde',
    primaryColor: '#881337',
    secondaryColor: '#CA8A04',
    motif: 'wing',
    crestShape: 'hexagon',
    aliases: ['센다이', '이글윙스', 'Sendai Eaglewings', '도호쿠 라쿠텐 골든이글스', '라쿠텐 골든이글스', '라쿠텐', '골든이글스', '골든이글즈', 'Tohoku Rakuten Golden Eagles', 'Rakuten', 'RE'],
  },
};

export const APB_CLUBS: string[] = Object.keys(APB_TEAM_META);
export const JPB_CLUBS: string[] = Object.keys(JPB_TEAM_META);

function normalizeOverseasClubKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/타이거스/g, '타이거즈')
    .replace(/가디언즈/g, '가디언스')
    .replace(/블루제이즈/g, '블루제이스')
    .replace(/레이즈/g, '레이스');
}

export function getOverseasClubMeta(teamName: string): OverseasClubMeta {
  const trimmed = teamName.trim();
  const directJpb = JPB_TEAM_META[trimmed];
  if (directJpb) return directJpb;
  const directApb = APB_TEAM_META[trimmed];
  if (directApb) return directApb;

  const norm = normalizeOverseasClubKey(trimmed);
  const allMetas = [...Object.values(JPB_TEAM_META), ...Object.values(APB_TEAM_META)];

  // 1. Exact match against koreanName, englishName, abbr, or aliases (JPB checked first to avoid collisions)
  const exact = allMetas.find(
    (m) =>
      normalizeOverseasClubKey(m.koreanName) === norm ||
      normalizeOverseasClubKey(m.englishName) === norm ||
      m.abbr.toLowerCase() === norm ||
      (m.aliases ?? []).some((a) => normalizeOverseasClubKey(a) === norm)
  );
  if (exact) return exact;

  // 2. Substring match for compound labels like 'MLB 디트로이트 타이거즈 · AAA 톨레도' or 'JPB 오사카 뱅갈스'
  const partial = allMetas.find(
    (m) =>
      norm.includes(normalizeOverseasClubKey(m.koreanName)) ||
      norm.includes(normalizeOverseasClubKey(m.englishName)) ||
      (m.aliases ?? []).some((a) => {
        const na = normalizeOverseasClubKey(a);
        return na.length >= 2 && norm.includes(na);
      })
  );
  if (partial) return partial;

  const isJpbHint = /(npb|jpb|일본|도쿄|오사카|후쿠오카|요코하마|삿포로|나고야|히로시마|사이타마|센다이|지바|간사이)/i.test(
    trimmed
  );
  return {
    englishName: trimmed,
    koreanName: trimmed,
    abbr: trimmed.replace(/[^A-Za-z0-9가-힣]/g, '').slice(0, 3).toUpperCase() || 'OVS',
    league: isJpbHint ? 'JPB' : 'APB',
    espnAbbr: '',
    mlbId: 0,
    primaryColor: isJpbHint ? '#0F172A' : '#1E293B',
    secondaryColor: isJpbHint ? '#F59E0B' : '#3B82F6',
    motif: isJpbHint ? 'circle' : 'shield',
    crestShape: isJpbHint ? 'circle' : 'shield',
  };
}

/** 내부 리그 코드('MLB' | 'NPB')를 화면 표시용 가상 리그명('APB' | 'JPB')으로 변환 */
export function formatOverseasLeagueLabel(league: string | undefined | null): string {
  if (!league) return 'APB';
  const trimmed = league.trim();
  if (trimmed === 'MLB' || trimmed === 'MLB/AAA') return trimmed.replace('MLB', 'APB');
  if (trimmed === 'NPB') return 'JPB';
  return trimmed
    .replace(/\bMLB\b/g, 'APB')
    .replace(/\bNPB\b/g, 'JPB')
    .replace(/메이저리그/g, 'APB 빅리그');
}

/** 구단명(가상·과거 실명 모두 허용)을 표시용 가상 구단명으로 정규화 */
export function formatOverseasClubName(
  teamName: string | undefined | null,
  lang: 'ko' | 'en' = 'ko'
): string {
  if (!teamName) return '';
  const trimmed = teamName.trim();
  if (!trimmed) return '';
  const meta = getOverseasClubMeta(trimmed);
  if (
    meta.englishName !== trimmed ||
    meta.koreanName !== trimmed
  ) {
    return lang === 'en' ? meta.englishName : meta.koreanName;
  }
  return sanitizeOverseasDisplayText(trimmed);
}

// 긴 문자열부터 우선 치환하도록 단일 패스 정규식으로 구성한 레거시 실명 → 가상명 치환 테이블
const AMBIGUOUS_RUNTIME_ALIASES = new Set([
  '호크스', '가디언스', '가디언즈', '자이언츠', '타이거즈', '타이거스', '트윈스', '이글스', '라이온즈', '라이온스',
  '롯데', '피닉스', '레이스', '레이즈', '레즈', '컵스', '메츠', '필리스', '로키스', '말린스', '카프', '마린스', '마린즈',
  'Hawks', 'Guardians', 'Giants', 'Tigers', 'Twins', 'Eagles', 'Lions', 'Rays', 'Reds', 'Cubs', 'Mets', 'Carp',
  '샌디에이고', '샌프란시스코', '보스턴', '시애틀', '토론토', '애틀랜타', '휴스턴', '필라델피아', '텍사스', '볼티모어',
  '미네소타', '애리조나', '세인트루이스', '클리블랜드', '디트로이트', '탬파베이', '캔자스시티', '밀워키', '신시내티',
  '피츠버그', '오클랜드', '워싱턴', '마이애미', '콜로라도', '애너하임', '새크라멘토', '후쿠오카', '간사이', '요코하마',
  '신주쿠', '삿포로', '나고야', '히로시마', '사이타마', '센다이', 'Detroit', 'Hiroshima',
]);

const LEGACY_CLUB_REPLACEMENT_MAP: Map<string, string> = (() => {
  const map = new Map<string, string>();
  const allMetas = [...Object.values(JPB_TEAM_META), ...Object.values(APB_TEAM_META)];
  // 모든 가상 구단명(한글·영문)을 먼저 정규식 매칭 대상으로 자기 자신(identity) 등록 → 이미 가상화된 구단명은 절대 재치환되지 않음 (완전 멱등성 보장)
  for (const meta of allMetas) {
    map.set(meta.koreanName, meta.koreanName);
    map.set(meta.englishName, meta.englishName);
  }
  for (const meta of allMetas) {
    for (const alias of meta.aliases ?? []) {
      if (/^[A-Za-z0-9]{1,3}$/.test(alias) || alias.length < 3) continue;
      if (AMBIGUOUS_RUNTIME_ALIASES.has(alias)) continue;
      // 가상 구단명 자체에 포함된 부분 문자열(예: '스틸맨', '모나크스', '오크스')은 치환 대상에서 제외
      if (meta.koreanName.includes(alias) || meta.englishName.includes(alias)) continue;
      const isAscii = /^[A-Za-z0-9 .'-]+$/.test(alias);
      const fictional = isAscii ? meta.englishName : meta.koreanName;
      if (alias !== fictional && !map.has(alias)) {
        map.set(alias, fictional);
      }
    }
  }
  return map;
})();

const LEGACY_CLUB_REPLACEMENT_RE = new RegExp(
  Array.from(LEGACY_CLUB_REPLACEMENT_MAP.keys())
    .sort((a, b) => b.length - a.length)
    .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|'),
  'g'
);

/**
 * 뉴스·선수 이력·계약 메모 등에 남아 있을 수 있는 과거 MLB/NPB 및 실존 구단 명칭을
 * 가상 APB/JPB 명칭으로 일괄 치환합니다 (단일 패스 · 구 세이브 표시 호환 포함).
 */
export function sanitizeOverseasDisplayText(text: string | undefined | null): string {
  if (!text) return '';
  return text
    .replace(LEGACY_CLUB_REPLACEMENT_RE, (m) => LEGACY_CLUB_REPLACEMENT_MAP.get(m) ?? m)
    .replace(/\bMLB\b/g, 'APB')
    .replace(/\bNPB\b/g, 'JPB')
    .replace(/메이저리그/g, 'APB 빅리그');
}
