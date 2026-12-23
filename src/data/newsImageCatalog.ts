import { NewsArticle, NewsEventType, NewsImageTheme, NewsImportance } from '../types/kbo';

export type NewsPortalFilterGroup =
  | 'ALL'
  | 'FA_TRADE'
  | 'MATCH_RECORD'
  | 'INJURY_RETURN'
  | 'ROOKIE_PROSPECT'
  | 'AWARDS_POSTSEASON'
  | 'CLUB_STAFF_EXPANSION'
  | 'MLB_INTERNATIONAL';

export interface NewsImageCatalogEntry {
  eventType: NewsEventType;
  filename: string;
  publicPath: string;
  section: string;
  badgeLabel: string;
  badgeTone: 'amber' | 'sky' | 'emerald' | 'rose' | 'indigo' | 'slate' | 'team';
  defaultImportance: NewsImportance;
  portalGroup: Exclude<NewsPortalFilterGroup, 'ALL'>;
  legacyTheme: NewsImageTheme;
  /** 배경에 인물(뒷모습/실루엣 포함)이 포함되는지 여부. 선수 컷아웃 합성 시 인물 없는 대체 배경 참조에 사용 */
  containsHumanSilhouette: boolean;
  /** 실제 선수 컷아웃이 오버레이될 때 혼동 방지를 위해 우선 사용할 무인물/뒷모습 안전 배경 */
  playerOverlaySafeEventType?: NewsEventType;
  /** 한국어 장면 설명 */
  sceneSummaryKo: string;
  /** 실사형 16:9 1280x720 WebP 제작용 프롬프트 */
  promptEn: string;
}

/**
 * KBO GM 실사형 뉴스 이미지 51종 공식 카탈로그
 * - 저장 경로: public/assets/news/<filename> (Vite base 경로는 resolvePublicAssetUrl로 자동 처리)
 * - 규격: 16:9, 1280x720, WebP (100~250KB 목표), 이미지 내 텍스트·워터마크·실존 구단 로고 없음
 */
export const NEWS_IMAGE_CATALOG: Record<NewsEventType, NewsImageCatalogEntry> = {
  // 01. FA 계약 및 선수 영입 (4)
  FA_SIGNING: {
    eventType: 'FA_SIGNING',
    filename: 'fa_signing.webp',
    publicPath: '/assets/news/fa_signing.webp',
    section: '01. FA 계약 및 선수 영입',
    badgeLabel: 'FA 계약',
    badgeTone: 'emerald',
    defaultImportance: 'major',
    portalGroup: 'FA_TRADE',
    legacyTheme: 'contract',
    containsHumanSilhouette: true,
    playerOverlaySafeEventType: 'CONTRACT_EXTENSION',
    sceneSummaryKo: '구단 프런트 기자회견장 계약서·야구모자·유니폼과 악수 실루엣',
    promptEn:
      'Photorealistic 16:9 Korean pro baseball FA contract signing press room table with open leather contract folder, fountain pen, blank navy cap, folded blank pinstriped jersey, softly blurred silhouettes shaking hands in background, clean right-third negative space, no text, no logos, no watermarks.',
  },
  MEGA_DEAL: {
    eventType: 'MEGA_DEAL',
    filename: 'mega_deal.webp',
    publicPath: '/assets/news/mega_deal.webp',
    section: '01. FA 계약 및 선수 영입',
    badgeLabel: '초대형 FA 계약',
    badgeTone: 'amber',
    defaultImportance: 'special',
    portalGroup: 'FA_TRADE',
    legacyTheme: 'contract',
    containsHumanSilhouette: false,
    sceneSummaryKo: '웅장한 대형 계약 기자회견장과 금빛 조명·카메라 플래시 보케',
    promptEn:
      'Photorealistic 16:9 grand Korean hotel press hall for a historic blockbuster baseball mega contract signing, dramatic gold and deep navy spotlights on polished press desk with leather contract portfolio, gold pen, blank cap and jersey, blurred camera flashes in dark auditorium, no faces, no text, no logos.',
  },
  FOREIGN_SIGNING: {
    eventType: 'FOREIGN_SIGNING',
    filename: 'foreign_signing.webp',
    publicPath: '/assets/news/foreign_signing.webp',
    section: '01. FA 계약 및 선수 영입',
    badgeLabel: '외국인 영입',
    badgeTone: 'emerald',
    defaultImportance: 'major',
    portalGroup: 'FA_TRADE',
    legacyTheme: 'contract',
    containsHumanSilhouette: true,
    playerOverlaySafeEventType: 'CONTRACT_EXTENSION',
    sceneSummaryKo: '야구장이 보이는 밝은 기자회견실의 외국인 선수 영입 계약 장면',
    promptEn:
      'Photorealistic 16:9 bright modern Korean baseball stadium press room overlooking sunlit green field through glass windows, baseball, blank cap, folded blank jersey and contract folder on table, tall foreign athlete rear-view silhouette shaking hands with executive in soft background, no text, no logos.',
  },
  CONTRACT_EXTENSION: {
    eventType: 'CONTRACT_EXTENSION',
    filename: 'contract_extension.webp',
    publicPath: '/assets/news/contract_extension.webp',
    section: '01. FA 계약 및 선수 영입',
    badgeLabel: '다년 연장계약',
    badgeTone: 'emerald',
    defaultImportance: 'major',
    portalGroup: 'FA_TRADE',
    legacyTheme: 'contract',
    containsHumanSilhouette: false,
    sceneSummaryKo: '따뜻한 구단 임원실 책상 위 계약서·글러브·홈 유니폼 (무인물)',
    promptEn:
      'Photorealistic 16:9 warm afternoon sunlit Korean baseball club executive suite overlooking stadium infield, leather contract folder, fountain pen, worn leather baseball glove, blank white home jersey draped over chair, no people, no text, no logos.',
  },

  // 02. 트레이드 (3)
  TRADE: {
    eventType: 'TRADE',
    filename: 'trade.webp',
    publicPath: '/assets/news/trade.webp',
    section: '02. 트레이드',
    badgeLabel: '공식 트레이드',
    badgeTone: 'emerald',
    defaultImportance: 'major',
    portalGroup: 'FA_TRADE',
    legacyTheme: 'contract',
    containsHumanSilhouette: false,
    sceneSummaryKo: '서로 다른 두 구단의 빈 유니폼·모자와 야구공이 놓인 기자회견 테이블',
    promptEn:
      'Photorealistic 16:9 Korean baseball trade scene with two contrasting blank pro jerseys and caps (crimson left, deep navy right) placed symmetrically on wooden press table with baseball between them, blurred stadium corridor background, generous left/right space for team logos, no text, no logos.',
  },
  BLOCKBUSTER_TRADE: {
    eventType: 'BLOCKBUSTER_TRADE',
    filename: 'blockbuster_trade.webp',
    publicPath: '/assets/news/blockbuster_trade.webp',
    section: '02. 트레이드',
    badgeLabel: '대형 트레이드',
    badgeTone: 'amber',
    defaultImportance: 'special',
    portalGroup: 'FA_TRADE',
    legacyTheme: 'contract',
    containsHumanSilhouette: false,
    sceneSummaryKo: '극적인 야간 조명 아래 대조되는 두 구단 유니폼·모자 대형 트레이드 속보',
    promptEn:
      'Photorealistic 16:9 dramatic night stadium floodlight editorial shot of two contrasting blank baseball caps and folded jerseys on dark reflective press table with gleaming baseball in center and rim lighting, blurred tunnel and camera lenses behind, clean left/right space for logos, no text, no logos.',
  },
  TRADE_RUMOR: {
    eventType: 'TRADE_RUMOR',
    filename: 'trade_rumor.webp',
    publicPath: '/assets/news/trade_rumor.webp',
    section: '02. 트레이드',
    badgeLabel: '트레이드 루머',
    badgeTone: 'slate',
    defaultImportance: 'normal',
    portalGroup: 'FA_TRADE',
    legacyTheme: 'press',
    containsHumanSilhouette: true,
    sceneSummaryKo: '야간 구단 사무실 복도와 스카우트·프런트 회의실 실루엣',
    promptEn:
      'Photorealistic 16:9 moody twilight Korean baseball stadium front-office corridor and glass conference room at night, blurred scout silhouettes discussing near unreadable whiteboard, dugout phone and baseballs on foreground desk, no text, no logos.',
  },

  // 03. 감독 및 코칭스태프 (4)
  MANAGER_HIRED: {
    eventType: 'MANAGER_HIRED',
    filename: 'manager_hired.webp',
    publicPath: '/assets/news/manager_hired.webp',
    section: '03. 감독 및 코칭스태프',
    badgeLabel: '신임 감독 취임',
    badgeTone: 'team',
    defaultImportance: 'major',
    portalGroup: 'CLUB_STAFF_EXPANSION',
    legacyTheme: 'press',
    containsHumanSilhouette: true,
    sceneSummaryKo: '신임 감독 취임 기자회견 및 모자·유니폼 전달 장면',
    promptEn:
      'Photorealistic 16:9 Korean pro baseball new manager inauguration press conference, three-quarter rear angle of dignified manager in blank jersey receiving baseball cap and shaking hands with club president behind microphone podium, camera flash bokeh, no faces, no text, no logos.',
  },
  MANAGER_FIRED: {
    eventType: 'MANAGER_FIRED',
    filename: 'manager_fired.webp',
    publicPath: '/assets/news/manager_fired.webp',
    section: '03. 감독 및 코칭스태프',
    badgeLabel: '감독 경질·사퇴',
    badgeTone: 'rose',
    defaultImportance: 'major',
    portalGroup: 'CLUB_STAFF_EXPANSION',
    legacyTheme: 'press',
    containsHumanSilhouette: false,
    sceneSummaryKo: '경기 후 비어 있는 더그아웃 벤치 위 남겨진 야구모자와 라인업 보드',
    promptEn:
      'Photorealistic 16:9 quiet empty Korean baseball stadium dugout after night game at blue hour, blank dark cap and closed lineup clipboard resting on scuffed wooden rail beside empty manager seat, dimmed floodlights behind, no people, no text, no logos.',
  },
  COACH_HIRED: {
    eventType: 'COACH_HIRED',
    filename: 'coach_hired.webp',
    publicPath: '/assets/news/coach_hired.webp',
    section: '03. 감독 및 코칭스태프',
    badgeLabel: '코칭스태프 선임',
    badgeTone: 'sky',
    defaultImportance: 'normal',
    portalGroup: 'CLUB_STAFF_EXPANSION',
    legacyTheme: 'press',
    containsHumanSilhouette: true,
    sceneSummaryKo: '아침 햇살 속 훈련장에서 펑고 배트를 든 코치의 뒷모습',
    promptEn:
      'Photorealistic 16:9 golden morning sunlit Korean pro baseball training ground, back/side view of baseball coach in blank navy coaching jacket holding fungo bat and stopwatch observing bullpen and batting practice cages, no text, no logos.',
  },
  COACH_FIRED: {
    eventType: 'COACH_FIRED',
    filename: 'coach_fired.webp',
    publicPath: '/assets/news/coach_fired.webp',
    section: '03. 감독 및 코칭스태프',
    badgeLabel: '코치진 개편',
    badgeTone: 'rose',
    defaultImportance: 'normal',
    portalGroup: 'CLUB_STAFF_EXPANSION',
    legacyTheme: 'press',
    containsHumanSilhouette: false,
    sceneSummaryKo: '해 질 녘 비어 있는 불펜 훈련장 벤치의 펑고 배트와 미트',
    promptEn:
      'Photorealistic 16:9 quiet empty Korean baseball bullpen facility in late evening shadows, wooden fungo bat leaning against chain-link fence beside leather catcher mitt and stopwatch on wooden bench, no people, no text, no logos.',
  },

  // 04. 선수 부상 및 재활 (3)
  PLAYER_INJURY: {
    eventType: 'PLAYER_INJURY',
    filename: 'injury.webp',
    publicPath: '/assets/news/injury.webp',
    section: '04. 선수 부상 및 재활',
    badgeLabel: '부상 속보',
    badgeTone: 'rose',
    defaultImportance: 'major',
    portalGroup: 'INJURY_RETURN',
    legacyTheme: 'press',
    containsHumanSilhouette: true,
    playerOverlaySafeEventType: 'MANAGER_FIRED',
    sceneSummaryKo: '더그아웃 벤치에서 트레이너 진료를 받으며 휴식하는 선수 뒷모습',
    promptEn:
      'Photorealistic 16:9 dimly lit Korean baseball dugout evening editorial photo, rear/side view of athlete in blank white uniform resting on bench with shoulder ice wrap while athletic trainer checks beside medical kit, calm non-graphic sports journalism tone, no face, no text, no logos.',
  },
  REHABILITATION: {
    eventType: 'REHABILITATION',
    filename: 'rehabilitation.webp',
    publicPath: '/assets/news/rehabilitation.webp',
    section: '04. 선수 부상 및 재활',
    badgeLabel: '재활 훈련',
    badgeTone: 'sky',
    defaultImportance: 'normal',
    portalGroup: 'INJURY_RETURN',
    legacyTheme: 'stadium',
    containsHumanSilhouette: true,
    sceneSummaryKo: '실내 재활·컨디셔닝 센터에서 밴드 재활 훈련 중인 선수 뒷모습',
    promptEn:
      'Photorealistic 16:9 modern Korean pro baseball indoor rehabilitation training center in soft natural daylight, rear three-quarter view of baseball player in blank athletic training gear doing resistance band shoulder rehab beside turf and conditioning gear, no face, no text, no logos.',
  },
  PLAYER_RETURN: {
    eventType: 'PLAYER_RETURN',
    filename: 'injury_return.webp',
    publicPath: '/assets/news/injury_return.webp',
    section: '04. 선수 부상 및 재활',
    badgeLabel: '부상 복귀',
    badgeTone: 'emerald',
    defaultImportance: 'major',
    portalGroup: 'INJURY_RETURN',
    legacyTheme: 'stadium',
    containsHumanSilhouette: true,
    sceneSummaryKo: '햇살 가득한 야구장 그라운드로 다시 걸어 나가는 선수의 뒷모습',
    promptEn:
      'Photorealistic 16:9 golden morning sunlight on pristine Korean baseball stadium field, rear silhouette of baseball player walking up dugout tunnel steps onto sunlit green grass carrying bat and leather glove, hopeful comeback mood, no face, no text, no logos.',
  },

  // 05. 신인 드래프트 및 유망주 (5)
  ROOKIE_DRAFT: {
    eventType: 'ROOKIE_DRAFT',
    filename: 'rookie_draft.webp',
    publicPath: '/assets/news/rookie_draft.webp',
    section: '05. 신인 드래프트 및 유망주',
    badgeLabel: '신인 드래프트',
    badgeTone: 'sky',
    defaultImportance: 'major',
    portalGroup: 'ROOKIE_PROSPECT',
    legacyTheme: 'draft',
    containsHumanSilhouette: false,
    sceneSummaryKo: '여러 구단의 야구 모자가 정돈된 프로야구 신인 드래프트 행사장 테이블',
    promptEn:
      'Photorealistic 16:9 Korean pro baseball rookie draft hotel ballroom hall, long navy-draped draft tables lined with neat rows of blank multicolored baseball caps and microphones, glowing blue-gold draft podium in soft bokeh background, no people, no text, no logos.',
  },
  ROOKIE_SELECTION: {
    eventType: 'ROOKIE_SELECTION',
    filename: 'rookie_selection.webp',
    publicPath: '/assets/news/rookie_selection.webp',
    section: '05. 신인 드래프트 및 유망주',
    badgeLabel: '신인 지명',
    badgeTone: 'sky',
    defaultImportance: 'major',
    portalGroup: 'ROOKIE_PROSPECT',
    legacyTheme: 'draft',
    containsHumanSilhouette: true,
    playerOverlaySafeEventType: 'ROOKIE_DRAFT',
    sceneSummaryKo: '드래프트 단상에서 유니폼과 모자를 전달받는 신인 선수 뒷모습',
    promptEn:
      'Photorealistic 16:9 Korean pro baseball rookie draft stage under spotlights and flashes, three-quarter rear view of young rookie athlete in dark suit receiving folded blank white baseball jersey and cap from club official, soft crowd bokeh, no faces, no text, no logos.',
  },
  TOP_PROSPECT: {
    eventType: 'TOP_PROSPECT',
    filename: 'top_prospect.webp',
    publicPath: '/assets/news/top_prospect.webp',
    section: '05. 신인 드래프트 및 유망주',
    badgeLabel: '특급 유망주',
    badgeTone: 'indigo',
    defaultImportance: 'major',
    portalGroup: 'ROOKIE_PROSPECT',
    legacyTheme: 'draft',
    containsHumanSilhouette: true,
    playerOverlaySafeEventType: 'SPRING_CAMP',
    sceneSummaryKo: '황금빛 오후 퓨처스 훈련장에서 타격 연습 중인 유망주 뒷모습',
    promptEn:
      'Photorealistic 16:9 golden-hour Korean minor-league baseball training stadium, rear view behind home plate of young prospect in blank white practice jersey and helmet taking batting practice swing with sunlit dust motes and lush outfield bokeh, no face, no text, no logos.',
  },
  BREAKOUT_STAR: {
    eventType: 'BREAKOUT_STAR',
    filename: 'breakout_star.webp',
    publicPath: '/assets/news/breakout_star.webp',
    section: '05. 신인 드래프트 및 유망주',
    badgeLabel: '신데렐라 돌풍',
    badgeTone: 'amber',
    defaultImportance: 'special',
    portalGroup: 'ROOKIE_PROSPECT',
    legacyTheme: 'stadium',
    containsHumanSilhouette: true,
    sceneSummaryKo: '야간 만원 구장 조명 아래 역동적인 장타를 날리는 신예 스타의 뒷모습',
    promptEn:
      'Photorealistic 16:9 electrifying packed Korean night baseball stadium under blazing LED floodlights, dynamic low-angle rear/side action shot of young batter finishing huge home run follow-through as packed stands blur in vivid golden-blue bokeh, dramatic lens flare, no face, no text, no logos.',
  },
  ROOKIE_DEBUT: {
    eventType: 'ROOKIE_DEBUT',
    filename: 'rookie_debut.webp',
    publicPath: '/assets/news/rookie_debut.webp',
    section: '05. 신인 드래프트 및 유망주',
    badgeLabel: '1군 데뷔전',
    badgeTone: 'sky',
    defaultImportance: 'major',
    portalGroup: 'ROOKIE_PROSPECT',
    legacyTheme: 'stadium',
    containsHumanSilhouette: true,
    sceneSummaryKo: '화려한 1군 구장 그라운드로 첫 발을 내딛는 신인의 뒷모습',
    promptEn:
      'Photorealistic 16:9 emotional dusk perspective from behind a young rookie baseball player in blank white uniform stepping onto brightly lit major-league Korean stadium infield turf for the first time, towering packed stands glowing ahead, no face, no text, no logos.',
  },

  // 06. 한국시리즈 및 정규시즌 우승 (4)
  KOREAN_SERIES_CHAMPION: {
    eventType: 'KOREAN_SERIES_CHAMPION',
    filename: 'korean_series_champion.webp',
    publicPath: '/assets/news/korean_series_champion.webp',
    section: '06. 한국시리즈 및 정규시즌 우승',
    badgeLabel: '한국시리즈 우승',
    badgeTone: 'amber',
    defaultImportance: 'special',
    portalGroup: 'AWARDS_POSTSEASON',
    legacyTheme: 'awards',
    containsHumanSilhouette: false,
    sceneSummaryKo: '야간 야구장 금빛 색종이·불꽃놀이 속 우승 트로피 세리머니 무대',
    promptEn:
      'Photorealistic 16:9 breathtaking Korean night baseball stadium championship victory ceremony, gleaming gold-and-silver championship trophy on dark ceremonial pedestal left-center, cascading shimmering gold confetti and night sky fireworks under floodlights, distant blurred cheering stands, clean right space for club logo, no text, no logos.',
  },
  REGULAR_SEASON_CHAMPION: {
    eventType: 'REGULAR_SEASON_CHAMPION',
    filename: 'regular_season_champion.webp',
    publicPath: '/assets/news/regular_season_champion.webp',
    section: '06. 한국시리즈 및 정규시즌 우승',
    badgeLabel: '정규시즌 우승',
    badgeTone: 'amber',
    defaultImportance: 'major',
    portalGroup: 'AWARDS_POSTSEASON',
    legacyTheme: 'awards',
    containsHumanSilhouette: true,
    sceneSummaryKo: '야간 그라운드 마운드 위 정규시즌 1위 확정 환호와 축하 색종이',
    promptEn:
      'Photorealistic 16:9 Korean pro baseball night stadium regular season pennant clinch, distant blurred silhouettes of players in blank white jerseys raising arms near pitcher mound under floodlights and drifting celebratory streamers, packed glowing stands behind, clean right overlay space, no faces, no text, no logos.',
  },
  POSTSEASON_CLINCH: {
    eventType: 'POSTSEASON_CLINCH',
    filename: 'postseason_clinch.webp',
    publicPath: '/assets/news/postseason_clinch.webp',
    section: '06. 한국시리즈 및 정규시즌 우승',
    badgeLabel: '가을야구 확정',
    badgeTone: 'team',
    defaultImportance: 'major',
    portalGroup: 'AWARDS_POSTSEASON',
    legacyTheme: 'stadium',
    containsHumanSilhouette: true,
    sceneSummaryKo: '가을 노을과 조명 아래 포스트시즌 진출을 환호하는 더그아웃 하이파이브',
    promptEn:
      'Photorealistic 16:9 crisp autumn evening at packed Korean pro baseball stadium under floodlights, wide dugout-level shot of teammates in plain uniforms high-fiving along dugout rail in soft motion blur facing roaring orange-gold crowd, no close-up faces, no text, no logos.',
  },
  CHAMPIONSHIP_CELEBRATION: {
    eventType: 'CHAMPIONSHIP_CELEBRATION',
    filename: 'championship_celebration.webp',
    publicPath: '/assets/news/championship_celebration.webp',
    section: '06. 한국시리즈 및 정규시즌 우승',
    badgeLabel: '우승 축하 행사',
    badgeTone: 'amber',
    defaultImportance: 'major',
    portalGroup: 'AWARDS_POSTSEASON',
    legacyTheme: 'awards',
    containsHumanSilhouette: true,
    sceneSummaryKo: '야간 그라운드 위 금빛 색종이와 샴페인 물보라가 빛나는 우승 세리머니',
    promptEn:
      'Photorealistic 16:9 joyful night baseball championship celebration on infield grass under dazzling floodlights, sparkling champagne mist catching golden spotlights, floating gold confetti ribbons, distant out-of-focus celebrating silhouettes in blank uniforms, generous overlay space, no text, no logos.',
  },

  // 07. MVP 및 시상식 (5)
  MVP_AWARD: {
    eventType: 'MVP_AWARD',
    filename: 'mvp_award.webp',
    publicPath: '/assets/news/mvp_award.webp',
    section: '07. MVP 및 시상식',
    badgeLabel: '시즌 MVP 수상',
    badgeTone: 'amber',
    defaultImportance: 'special',
    portalGroup: 'AWARDS_POSTSEASON',
    legacyTheme: 'awards',
    containsHumanSilhouette: false,
    sceneSummaryKo: '금빛과 딥사파이어 조명의 최고급 시상식 무대 위 크리스탈 MVP 트로피',
    promptEn:
      'Photorealistic 16:9 prestigious Korean baseball awards gala stage bathed in warm gold and deep sapphire spotlights, polished crystal-and-gold MVP trophy on sleek black podium left-center, glowing chandelier bokeh and velvet curtains, generous right-half space for winner portrait, no people, no text, no logos.',
  },
  GOLDEN_GLOVE: {
    eventType: 'GOLDEN_GLOVE',
    filename: 'golden_glove.webp',
    publicPath: '/assets/news/golden_glove.webp',
    section: '07. MVP 및 시상식',
    badgeLabel: '골든글러브',
    badgeTone: 'amber',
    defaultImportance: 'major',
    portalGroup: 'AWARDS_POSTSEASON',
    legacyTheme: 'awards',
    containsHumanSilhouette: false,
    sceneSummaryKo: '금빛 조명 아래 우아하게 빛나는 황금 야구 글러브 트로피 시상 무대',
    promptEn:
      'Photorealistic 16:9 elegant Korean pro baseball Golden Glove awards stage, gleaming metallic gold-plated baseball glove trophy on dark mahogany plinth left-center under warm golden spotlights and gold bokeh lights, deep navy hall background, right-half space for portrait overlay, no people, no text, no logos.',
  },
  ROOKIE_OF_THE_YEAR: {
    eventType: 'ROOKIE_OF_THE_YEAR',
    filename: 'rookie_of_the_year.webp',
    publicPath: '/assets/news/rookie_of_the_year.webp',
    section: '07. MVP 및 시상식',
    badgeLabel: '신인왕 수상',
    badgeTone: 'amber',
    defaultImportance: 'major',
    portalGroup: 'AWARDS_POSTSEASON',
    legacyTheme: 'awards',
    containsHumanSilhouette: false,
    sceneSummaryKo: '실버·블루와 골드 조명의 현대적 신인왕 시상식 무대와 유리 트로피',
    promptEn:
      'Photorealistic 16:9 modern Korean baseball awards stage with bright silver-blue and warm gold spotlights illuminating sleek glass-and-silver baseball trophy on dark pedestal left third, blurred gala audience and flashes behind, generous right space for portrait, no people, no text, no logos.',
  },
  MONTHLY_MVP: {
    eventType: 'MONTHLY_MVP',
    filename: 'monthly_mvp.webp',
    publicPath: '/assets/news/monthly_mvp.webp',
    section: '07. MVP 및 시상식',
    badgeLabel: '월간 MVP',
    badgeTone: 'amber',
    defaultImportance: 'major',
    portalGroup: 'AWARDS_POSTSEASON',
    legacyTheme: 'awards',
    containsHumanSilhouette: false,
    sceneSummaryKo: '경기 전 홈플레이트 부근 야간 조명 아래 놓인 월간 MVP 트로피·기념패',
    promptEn:
      'Photorealistic 16:9 evening baseball stadium pre-game on-field award presentation setting, polished wooden plaque and gleaming baseball trophy on velvet-draped table near home plate under twilight floodlights, glowing outfield bokeh, clean right space for portrait, no people, no text, no logos.',
  },
  AWARDS_CEREMONY: {
    eventType: 'AWARDS_CEREMONY',
    filename: 'awards_ceremony.webp',
    publicPath: '/assets/news/awards_ceremony.webp',
    section: '07. MVP 및 시상식',
    badgeLabel: 'KBO 공식 시상식',
    badgeTone: 'amber',
    defaultImportance: 'major',
    portalGroup: 'AWARDS_POSTSEASON',
    legacyTheme: 'awards',
    containsHumanSilhouette: false,
    sceneSummaryKo: '레드카펫과 황금 조명이 펼쳐진 대규모 프로야구 시상식 그랜드 볼룸',
    promptEn:
      'Photorealistic 16:9 panoramic Korean luxury hotel grand ballroom prepared for annual pro baseball awards gala, glowing gold-lit banquet tables, red carpet aisle leading to illuminated main podium with golden light beams and camera bokeh, no faces, no text, no logos.',
  },

  // 08. 선수 은퇴 (3)
  RETIREMENT: {
    eventType: 'RETIREMENT',
    filename: 'retirement.webp',
    publicPath: '/assets/news/retirement.webp',
    section: '08. 선수 은퇴',
    badgeLabel: '현역 은퇴',
    badgeTone: 'slate',
    defaultImportance: 'major',
    portalGroup: 'CLUB_STAFF_EXPANSION',
    legacyTheme: 'stadium',
    containsHumanSilhouette: true,
    sceneSummaryKo: '황혼의 그라운드에서 관중석을 바라보는 베테랑 선수의 뒷모습과 꽃다발',
    promptEn:
      'Photorealistic 16:9 touching twilight Korean baseball stadium, full back view of veteran player in blank white uniform standing near home plate looking toward glowing empty stands holding cap at side, bouquet of flowers and worn leather glove on grass nearby, clean right space, no face, no text, no logos.',
  },
  FRANCHISE_RETIREMENT: {
    eventType: 'FRANCHISE_RETIREMENT',
    filename: 'franchise_retirement.webp',
    publicPath: '/assets/news/franchise_retirement.webp',
    section: '08. 선수 은퇴',
    badgeLabel: '프랜차이즈 은퇴식',
    badgeTone: 'amber',
    defaultImportance: 'special',
    portalGroup: 'CLUB_STAFF_EXPANSION',
    legacyTheme: 'awards',
    containsHumanSilhouette: true,
    sceneSummaryKo: '만원 야간 관중석의 불빛을 향해 인사하는 프랜차이즈 스타의 감동 은퇴식',
    promptEn:
      'Photorealistic 16:9 emotional night retirement ceremony at packed Korean pro baseball stadium, back view in golden spotlight of franchise legend in blank white uniform holding celebratory flower bouquet bowing toward sea of glowing smartphone lights in darkened stands, falling petals, no face, no text, no logos.',
  },
  RETIRED_NUMBER: {
    eventType: 'RETIRED_NUMBER',
    filename: 'retired_number.webp',
    publicPath: '/assets/news/retired_number.webp',
    section: '08. 선수 은퇴',
    badgeLabel: '영구결번 지정',
    badgeTone: 'amber',
    defaultImportance: 'special',
    portalGroup: 'AWARDS_POSTSEASON',
    legacyTheme: 'awards',
    containsHumanSilhouette: false,
    sceneSummaryKo: '야간 그라운드 위 유리 전시관과 금빛 조명에 놓인 영구결번 기념 액자 유니폼',
    promptEn:
      'Photorealistic 16:9 dramatic night baseball stadium ceremony, pristine framed blank baseball jersey inside illuminated glass museum display case on ceremonial infield pedestal surrounded by warm golden spotlights, floral arrangements, glowing night grandstands bokeh, zero numbers or letters on jersey, no text, no logos.',
  },

  // 09. 시즌 개막 및 종료 (4)
  OPENING_DAY: {
    eventType: 'OPENING_DAY',
    filename: 'opening_day.webp',
    publicPath: '/assets/news/opening_day.webp',
    section: '09. 시즌 개막 및 종료',
    badgeLabel: '정규시즌 개막',
    badgeTone: 'team',
    defaultImportance: 'major',
    portalGroup: 'MATCH_RECORD',
    legacyTheme: 'stadium',
    containsHumanSilhouette: false,
    sceneSummaryKo: '푸른 봄 하늘 아래 관중으로 가득 찬 KBO 정규시즌 개막전 경기장',
    promptEn:
      'Photorealistic 16:9 sun-drenched bright spring afternoon at sold-out Korean pro baseball stadium during Opening Day, vivid green outfield grass with crisp chalk lines, packed colorful stands under clear spring sky, distant blurred players lined up along foul lines and rising celebratory balloons, no text, no logos.',
  },
  SEASON_END: {
    eventType: 'SEASON_END',
    filename: 'season_end.webp',
    publicPath: '/assets/news/season_end.webp',
    section: '09. 시즌 개막 및 종료',
    badgeLabel: '정규시즌 종료',
    badgeTone: 'slate',
    defaultImportance: 'normal',
    portalGroup: 'MATCH_RECORD',
    legacyTheme: 'stadium',
    containsHumanSilhouette: false,
    sceneSummaryKo: '시즌 마지막 날 황금 노을이 드리운 고요한 빈 야구장과 마운드의 야구공',
    promptEn:
      'Photorealistic 16:9 poetic late-autumn sunset over empty Korean pro baseball stadium after final game of season, long warm golden shadows across raked infield dirt and manicured green outfield, empty tiered stands in amber twilight, single baseball near pitcher rubber in foreground, no people, no text, no logos.',
  },
  SPRING_CAMP: {
    eventType: 'SPRING_CAMP',
    filename: 'spring_camp.webp',
    publicPath: '/assets/news/spring_camp.webp',
    section: '09. 시즌 개막 및 종료',
    badgeLabel: '스프링캠프',
    badgeTone: 'sky',
    defaultImportance: 'normal',
    portalGroup: 'CLUB_STAFF_EXPANSION',
    legacyTheme: 'stadium',
    containsHumanSilhouette: false,
    sceneSummaryKo: '따뜻한 햇살과 야자수가 어우러진 해외 스프링캠프 훈련장 그라운드',
    promptEn:
      'Photorealistic 16:9 bright warm subtropical spring training baseball complex with palm trees and blue sky behind outfield fence, distant blurred athletes warming up on sunlit grass, bucket of fresh baseballs and wooden bats lined neatly in foreground, no close-up faces, no text, no logos.',
  },
  STOVE_LEAGUE: {
    eventType: 'STOVE_LEAGUE',
    filename: 'stove_league.webp',
    publicPath: '/assets/news/stove_league.webp',
    section: '09. 시즌 개막 및 종료',
    badgeLabel: '스토브리그',
    badgeTone: 'indigo',
    defaultImportance: 'normal',
    portalGroup: 'FA_TRADE',
    legacyTheme: 'press',
    containsHumanSilhouette: false,
    sceneSummaryKo: '겨울 저녁 서리 내린 야구장이 내다보이는 구단 프런트 전략 회의실',
    promptEn:
      'Photorealistic 16:9 winter twilight view inside warm illuminated Korean baseball front office conference room with quiet frost-dusted stadium visible through large glass windows, scouting binders, coffee cup, baseball and blurred laptop on sleek meeting table, no people, no text, no logos.',
  },

  // 10. 신규 구단 창단 (4)
  EXPANSION_TEAM: {
    eventType: 'EXPANSION_TEAM',
    filename: 'expansion_team.webp',
    publicPath: '/assets/news/expansion_team.webp',
    section: '10. 신규 구단 창단',
    badgeLabel: '제11구단 창단',
    badgeTone: 'amber',
    defaultImportance: 'special',
    portalGroup: 'CLUB_STAFF_EXPANSION',
    legacyTheme: 'press',
    containsHumanSilhouette: false,
    sceneSummaryKo: '신규 제11구단 창단 공식 발표 기자회견장 단상과 대형 스포트라이트',
    promptEn:
      'Photorealistic 16:9 modern Korean sports convention press hall prepared for a historic new professional baseball expansion franchise announcement, sleek minimalist stage podium with microphones, dramatic cool blue and crisp white spotlight beams, neutral backdrop with large clean center-right space for user custom club logo, no people, no text, no existing team logos.',
  },
  NEW_TEAM_LAUNCH: {
    eventType: 'NEW_TEAM_LAUNCH',
    filename: 'new_team_launch.webp',
    publicPath: '/assets/news/new_team_launch.webp',
    section: '10. 신규 구단 창단',
    badgeLabel: '구단 공식 출범',
    badgeTone: 'amber',
    defaultImportance: 'special',
    portalGroup: 'CLUB_STAFF_EXPANSION',
    legacyTheme: 'stadium',
    containsHumanSilhouette: false,
    sceneSummaryKo: '화려한 조명과 축포가 터지는 신규 구단 창단식·선수단 출범 행사 무대',
    promptEn:
      'Photorealistic 16:9 grand inaugural launch ceremony inside a modern Korean baseball stadium at dusk, bright celebratory spotlight pillars beaming into the twilight sky over freshly manicured green infield turf, shimmering silver-and-white confetti floating, clean neutral space for custom expansion club colors and emblem, no text, no real logos.',
  },
  UNIFORM_REVEAL: {
    eventType: 'UNIFORM_REVEAL',
    filename: 'uniform_reveal.webp',
    publicPath: '/assets/news/uniform_reveal.webp',
    section: '10. 신규 구단 창단',
    badgeLabel: '유니폼 공개',
    badgeTone: 'team',
    defaultImportance: 'major',
    portalGroup: 'CLUB_STAFF_EXPANSION',
    legacyTheme: 'press',
    containsHumanSilhouette: false,
    sceneSummaryKo: '쇼케이스 조명 아래 전시된 신규 구단 홈·원정 유니폼과 야구 모자',
    promptEn:
      'Photorealistic 16:9 sleek Korean baseball press showcase exhibition stage featuring two crisp blank modern pro baseball jerseys (white home and dark charcoal away) on tailored mannequins beside matching blank baseball caps under crisp studio spotlights, neutral dark slate background with generous space for club emblem, zero text, zero numbers, zero logos.',
  },
  NEW_STADIUM: {
    eventType: 'NEW_STADIUM',
    filename: 'new_stadium.webp',
    publicPath: '/assets/news/new_stadium.webp',
    section: '10. 신규 구단 창단',
    badgeLabel: '신구장·구장 소식',
    badgeTone: 'team',
    defaultImportance: 'major',
    portalGroup: 'CLUB_STAFF_EXPANSION',
    legacyTheme: 'stadium',
    containsHumanSilhouette: false,
    sceneSummaryKo: '최첨단 조명과 넓은 외야 잔디를 갖춘 신축 프로야구 홈구장 전경',
    promptEn:
      'Photorealistic 16:9 architectural twilight photograph of a brand-new state-of-the-art Korean professional baseball stadium, sweeping curved modern roof, glowing LED stadium lights, pristine emerald outfield turf, sleek tiered seating bowl and scenic Korean city skyline at sunset, no text, no logos.',
  },

  // 11. 일반 뉴스 및 추가 이벤트 (12)
  MATCH_RESULT: {
    eventType: 'MATCH_RESULT',
    filename: 'match_result.webp',
    publicPath: '/assets/news/match_result.webp',
    section: '11. 일반 뉴스 및 추가 이벤트',
    badgeLabel: '경기 리포트',
    badgeTone: 'team',
    defaultImportance: 'normal',
    portalGroup: 'MATCH_RECORD',
    legacyTheme: 'stadium',
    containsHumanSilhouette: true,
    sceneSummaryKo: '야간 KBO 경기장 투수 마운드와 타석의 생생한 실전 경기 장면',
    promptEn:
      'Photorealistic 16:9 live Korean professional baseball night game editorial action photo from behind home plate net perspective, pitcher in blank uniform delivering fastball from sunlit-bright mound toward batter in sharp focus, glowing packed stadium crowd bokeh, no recognizable faces, no text, no logos.',
  },
  WINNING_STREAK: {
    eventType: 'WINNING_STREAK',
    filename: 'winning_streak.webp',
    publicPath: '/assets/news/winning_streak.webp',
    section: '11. 일반 뉴스 및 추가 이벤트',
    badgeLabel: '연승 행진',
    badgeTone: 'emerald',
    defaultImportance: 'major',
    portalGroup: 'MATCH_RECORD',
    legacyTheme: 'stadium',
    containsHumanSilhouette: true,
    sceneSummaryKo: '승리 직후 마운드 부근에서 하이파이브를 나누는 선수들의 역동적 뒷모습',
    promptEn:
      'Photorealistic 16:9 energetic Korean night baseball victory moment on infield grass, rear/side view of teammates in blank white uniforms celebrating with joyful high-fives under bright stadium floodlights with roaring cheering crowd bokeh behind, no recognizable faces, no text, no logos.',
  },
  LOSING_STREAK: {
    eventType: 'LOSING_STREAK',
    filename: 'losing_streak.webp',
    publicPath: '/assets/news/losing_streak.webp',
    section: '11. 일반 뉴스 및 추가 이벤트',
    badgeLabel: '연패 탈출 과제',
    badgeTone: 'rose',
    defaultImportance: 'normal',
    portalGroup: 'MATCH_RECORD',
    legacyTheme: 'stadium',
    containsHumanSilhouette: true,
    sceneSummaryKo: '비 내리는 야간 경기 후 고개를 숙인 채 더그아웃으로 향하는 뒷모습',
    promptEn:
      'Photorealistic 16:9 moody drizzly night Korean baseball stadium after tough defeat, distant rear silhouette of player in blank uniform walking quietly back toward shadowed dugout across damp infield dirt under cool stadium lights, authentic documentary photojournalism, no face, no text, no logos.',
  },
  MILESTONE: {
    eventType: 'MILESTONE',
    filename: 'milestone.webp',
    publicPath: '/assets/news/milestone.webp',
    section: '11. 일반 뉴스 및 추가 이벤트',
    badgeLabel: '역사적 대기록',
    badgeTone: 'amber',
    defaultImportance: 'special',
    portalGroup: 'MATCH_RECORD',
    legacyTheme: 'awards',
    containsHumanSilhouette: false,
    sceneSummaryKo: '황금 스포트라이트 아래 기념구와 배트가 놓인 대기록 달성 기념 무대',
    promptEn:
      'Photorealistic 16:9 commemorative Korean baseball milestone editorial photograph, gleaming commemorative game baseball resting in a crystal display cube beside a classic wooden baseball bat on infield grass at golden dusk with dramatic stadium floodlight bokeh behind, clean right half for player cutout overlay, no people, no text, no logos.',
  },
  NO_HITTER: {
    eventType: 'NO_HITTER',
    filename: 'no_hitter.webp',
    publicPath: '/assets/news/no_hitter.webp',
    section: '11. 일반 뉴스 및 추가 이벤트',
    badgeLabel: '노히트노런',
    badgeTone: 'amber',
    defaultImportance: 'special',
    portalGroup: 'MATCH_RECORD',
    legacyTheme: 'stadium',
    containsHumanSilhouette: true,
    sceneSummaryKo: '마지막 아웃 직후 마운드 위에서 두 팔을 번쩍 든 투수의 압도적 뒷모습',
    promptEn:
      'Photorealistic 16:9 dramatic night baseball stadium pitching mound shot from behind pitcher (full back view, blank white uniform) raising both arms skyward in triumph after throwing a historic no-hitter, explosive lens flare from towering stadium lights and blurred standing ovation crowd, clean right space, no face, no text, no logos.',
  },
  PERFECT_GAME: {
    eventType: 'PERFECT_GAME',
    filename: 'perfect_game.webp',
    publicPath: '/assets/news/perfect_game.webp',
    section: '11. 일반 뉴스 및 추가 이벤트',
    badgeLabel: '퍼펙트게임',
    badgeTone: 'amber',
    defaultImportance: 'special',
    portalGroup: 'MATCH_RECORD',
    legacyTheme: 'awards',
    containsHumanSilhouette: false,
    sceneSummaryKo: '찬란한 야간 구장 조명을 한 몸에 받는 완벽한 마운드와 백구 클로즈업',
    promptEn:
      'Photorealistic 16:9 iconic majestic night baseball stadium photography, pristine unmarked white baseball resting squarely on the white pitcher rubber atop a perfectly groomed dirt mound under dramatic golden-white floodlight beams and packed roaring stadium bokeh, monumental aura, no people, no text, no logos.',
  },
  PLAYER_RELEASED: {
    eventType: 'PLAYER_RELEASED',
    filename: 'player_released.webp',
    publicPath: '/assets/news/player_released.webp',
    section: '11. 일반 뉴스 및 추가 이벤트',
    badgeLabel: '방출·웨이버 공시',
    badgeTone: 'slate',
    defaultImportance: 'normal',
    portalGroup: 'FA_TRADE',
    legacyTheme: 'press',
    containsHumanSilhouette: false,
    sceneSummaryKo: '비어 있는 라커룸 선반과 남겨진 글러브·야구화 (담백한 다큐멘터리 톤)',
    promptEn:
      'Photorealistic 16:9 quiet empty Korean pro baseball wooden clubhouse locker cubicle bathed in soft cool natural light, clean wooden shelf holding a packed duffel bag and worn baseball cleats, understated documentary sports journalism atmosphere, no people, no text, no logos.',
  },
  NATIONAL_TEAM: {
    eventType: 'NATIONAL_TEAM',
    filename: 'national_team.webp',
    publicPath: '/assets/news/national_team.webp',
    section: '11. 일반 뉴스 및 추가 이벤트',
    badgeLabel: '국가대표 소집',
    badgeTone: 'sky',
    defaultImportance: 'major',
    portalGroup: 'MLB_INTERNATIONAL',
    legacyTheme: 'international',
    containsHumanSilhouette: false,
    sceneSummaryKo: '국제대회 대형 돔구장 조명과 태극 블루·화이트 분위기의 대표팀 경기장',
    promptEn:
      'Photorealistic 16:9 grand international baseball tournament dome stadium at night bathed in dramatic deep royal blue and crisp white architectural lighting, manicured green diamond and red-white-blue inspired stadium ambiance, gleaming baseball on home plate in foreground focus, no people, no text, no flags with text, no logos.',
  },
  OVERSEAS_TRANSFER: {
    eventType: 'OVERSEAS_TRANSFER',
    filename: 'overseas_transfer.webp',
    publicPath: '/assets/news/overseas_transfer.webp',
    section: '11. 일반 뉴스 및 추가 이벤트',
    badgeLabel: 'APB·해외 진출',
    badgeTone: 'indigo',
    defaultImportance: 'major',
    portalGroup: 'MLB_INTERNATIONAL',
    legacyTheme: 'mlb',
    containsHumanSilhouette: false,
    sceneSummaryKo: '황혼의 APB 빅리그 클래식 야구장 전경과 해외 무대 도전 분위기',
    promptEn:
      'Photorealistic 16:9 majestic twilight panorama of a classic American Major League style baseball ballpark with towering upper decks, warm sunset orange-and-indigo sky, blazing stadium floodlights over lush diamond infield, clean space for player portrait and club logo overlay, no text, no logos.',
  },
  CLUB_FINANCE: {
    eventType: 'CLUB_FINANCE',
    filename: 'club_finance.webp',
    publicPath: '/assets/news/club_finance.webp',
    section: '11. 일반 뉴스 및 추가 이벤트',
    badgeLabel: '구단 경영·재정',
    badgeTone: 'slate',
    defaultImportance: 'normal',
    portalGroup: 'CLUB_STAFF_EXPANSION',
    legacyTheme: 'press',
    containsHumanSilhouette: false,
    sceneSummaryKo: '야구장이 내려다보이는 현대적 구단 경영 회의실과 스카이박스 전경',
    promptEn:
      'Photorealistic 16:9 sleek modern Korean pro baseball club corporate skybox and executive boardroom overlooking illuminated stadium diamond through panoramic glass, polished conference table with baseball, brass pen and blurred financial folders, crisp corporate editorial lighting, no people, no text, no logos.',
  },
  PLAYER_UNHAPPY: {
    eventType: 'PLAYER_UNHAPPY',
    filename: 'player_unhappy.webp',
    publicPath: '/assets/news/player_unhappy.webp',
    section: '11. 일반 뉴스 및 추가 이벤트',
    badgeLabel: '선수단 이슈·면담',
    badgeTone: 'rose',
    defaultImportance: 'normal',
    portalGroup: 'CLUB_STAFF_EXPANSION',
    legacyTheme: 'press',
    containsHumanSilhouette: true,
    playerOverlaySafeEventType: 'MANAGER_FIRED',
    sceneSummaryKo: '경기장 어두운 복도와 더그아웃 계단에서 생각에 잠긴 선수의 실루엣',
    promptEn:
      'Photorealistic 16:9 moody editorial photograph inside a dimly lit Korean baseball stadium concrete tunnel leading toward bright field lights, distant lone silhouette of baseball player in blank uniform standing quietly facing away in contemplation, dramatic chiaroscuro sports journalism lighting, no face, no text, no logos.',
  },
  DEFAULT_NEWS: {
    eventType: 'DEFAULT_NEWS',
    filename: 'default_news.webp',
    publicPath: '/assets/news/default_news.webp',
    section: '11. 일반 뉴스 및 추가 이벤트',
    badgeLabel: 'KBO 리그 속보',
    badgeTone: 'slate',
    defaultImportance: 'normal',
    portalGroup: 'MATCH_RECORD',
    legacyTheme: 'stadium',
    containsHumanSilhouette: false,
    sceneSummaryKo: '야간 조명이 빛나는 KBO 프로야구장 내야 그라운드와 야구공 기본 배경',
    promptEn:
      'Photorealistic 16:9 crisp editorial photograph of a modern Korean professional baseball stadium at night, vibrant emerald grass infield, sharp white foul lines, glowing LED floodlight towers against deep twilight navy sky, clean negative space across right half for headlines and overlays, no people, no text, no logos.',
  },
};

export const ALL_NEWS_EVENT_TYPES: NewsEventType[] = Object.keys(
  NEWS_IMAGE_CATALOG
) as NewsEventType[];

/**
 * §7 특별 뉴스 그래픽 연출 대상 이벤트 (9대 핵심 경사·역사적 사건)
 */
export const SPECIAL_NEWS_EVENT_TYPES = new Set<NewsEventType>([
  'MEGA_DEAL',
  'BLOCKBUSTER_TRADE',
  'KOREAN_SERIES_CHAMPION',
  'MVP_AWARD',
  'FRANCHISE_RETIREMENT',
  'RETIRED_NUMBER',
  'MILESTONE',
  'NO_HITTER',
  'PERFECT_GAME',
  'EXPANSION_TEAM',
  'NEW_TEAM_LAUNCH',
  'BREAKOUT_STAR',
]);

export const NEWS_PORTAL_FILTER_GROUPS: Array<{
  id: NewsPortalFilterGroup;
  label: string;
}> = [
  { id: 'ALL', label: '전체 뉴스' },
  { id: 'FA_TRADE', label: 'FA · 트레이드' },
  { id: 'MATCH_RECORD', label: '경기 · 기록' },
  { id: 'INJURY_RETURN', label: '부상 · 복귀' },
  { id: 'ROOKIE_PROSPECT', label: '신인 · 유망주' },
  { id: 'AWARDS_POSTSEASON', label: '시상식 · 포스트시즌' },
  { id: 'CLUB_STAFF_EXPANSION', label: '구단 · 감독 · 창단' },
  { id: 'MLB_INTERNATIONAL', label: 'APB · 국제' },
];

/**
 * 구조화된 이벤트 타입(`article.eventType`)을 최우선으로 매핑하고,
 * eventType이 없는 이전 세이브/레거시 기사에는 카테고리·메타데이터·핵심 문맥 기반 결정론적 추론 제공
 */
export function inferNewsEventType(
  article: Pick<
    NewsArticle,
    | 'eventType'
    | 'category'
    | 'headline'
    | 'body'
    | 'teamId'
    | 'secondaryTeamId'
    | 'fromTeamId'
    | 'toTeamId'
    | 'mlbTeamName'
    | 'isHighlight'
  >
): NewsEventType {
  if (article.eventType && NEWS_IMAGE_CATALOG[article.eventType]) {
    return article.eventType;
  }

  const h = article.headline ?? '';
  const b = article.body ?? '';
  const combined = `${h} ${b}`;

  // 10. 신규 구단 창단
  if (/(제11구단|창단\s*승인|신생\s*구단\s*창단|공식\s*창단)/.test(h)) return 'EXPANSION_TEAM';
  if (/(공식\s*출범|구단\s*출범|창단식|신규\s*구단\s*발표)/.test(h)) return 'NEW_TEAM_LAUNCH';
  if (/(유니폼\s*공개|로고\s*공개|엠블럼\s*공개)/.test(h)) return 'UNIFORM_REVEAL';
  if (/(신구장|구장\s*신축|구장\s*개장|리모델링|돔구장\s*완공)/.test(h)) return 'NEW_STADIUM';

  // 06. 한국시리즈 및 정규시즌 우승 / 포스트시즌
  if (/(한국시리즈\s*우승|통합\s*우승|한국시리즈\s*챔피언|V\d+\s*달성)/.test(combined)) {
    return 'KOREAN_SERIES_CHAMPION';
  }
  if (/(우승\s*축하|우승\s*세리머니|우승\s*퍼레이드|샴페인)/.test(h)) {
    return 'CHAMPIONSHIP_CELEBRATION';
  }
  if (/(정규시즌\s*우승|정규시즌\s*1위\s*확정|페넌트레이스\s*우승)/.test(h)) {
    return 'REGULAR_SEASON_CHAMPION';
  }
  if (/(포스트시즌\s*진출|가을야구\s*확정|가을야구\s*진출|플레이오프\s*진출|와일드카드\s*확정)/.test(h)) {
    return 'POSTSEASON_CLINCH';
  }

  // 07. MVP 및 시상식
  if (/골든글러브/.test(combined)) return 'GOLDEN_GLOVE';
  if (/(신인왕|신인상)/.test(combined)) return 'ROOKIE_OF_THE_YEAR';
  if (/(이달의\s*선수|월간\s*MVP)/.test(combined)) return 'MONTHLY_MVP';
  if (/(정규시즌\s*MVP|한국시리즈\s*MVP|올스타\s*MVP|시즌\s*MVP)/.test(combined)) return 'MVP_AWARD';
  if (/(KBO\s*시상식|공식\s*시상식|명예의\s*전당|연말\s*시상)/.test(combined)) return 'AWARDS_CEREMONY';

  // 08. 선수 은퇴 및 영구결번
  if (/영구결번/.test(combined)) return 'RETIRED_NUMBER';
  if (/(프랜차이즈.*은퇴|원클럽맨.*은퇴|레전드.*은퇴|은퇴식)/.test(combined)) {
    return 'FRANCHISE_RETIREMENT';
  }
  if (/(현역\s*은퇴|은퇴\s*선언|은퇴\s*결정|유니폼을\s*벗)/.test(combined)) return 'RETIREMENT';

  // 11. 특수 기록 (퍼펙트게임 · 노히트노런 · 대기록)
  if (/퍼펙트\s*게임|퍼펙트게임/.test(combined)) return 'PERFECT_GAME';
  if (/노히트\s*노런|노히트노런/.test(combined)) return 'NO_HITTER';
  if (/(통산\s*[\d,]+\s*(?:안타|홈런|승|탈삼진|세이브|홀드)|대기록|신기록\s*달성|역대\s*최다|사이클링)/.test(h)) {
    return 'MILESTONE';
  }

  // 03. 감독 및 코칭스태프
  if (/(감독\s*경질|감독\s*해임|감독\s*자진\s*사퇴|감독\s*사퇴|사령탑\s*교체)/.test(h)) {
    return 'MANAGER_FIRED';
  }
  if (/(감독\s*선임|신임\s*감독|초대\s*감독|감독\s*취임|감독\s*부임|감독\s*승격)/.test(h)) {
    return 'MANAGER_HIRED';
  }
  if (/(코치\s*경질|코치\s*해임|코치\s*퇴단|코칭스태프\s*개편)/.test(h)) return 'COACH_FIRED';
  if (/(코치\s*선임|코치\s*영입|코칭스태프\s*합류|수석코치|투수코치|타격코치)/.test(h)) {
    return 'COACH_HIRED';
  }

  // 04. 부상 및 재활
  if (/(부상\s*복귀|1군\s*복귀|복귀전|복귀\s*완료|부상\s*털고)/.test(h)) return 'PLAYER_RETURN';
  if (/(재활|컨디션\s*회복|퓨처스\s*실전\s*점검|복귀\s*임박)/.test(h)) return 'REHABILITATION';
  if (/(부상|이탈|수술|엔트리\s*말소.*부상|부상자\s*명단)/.test(h)) return 'PLAYER_INJURY';

  // 05. 신인 드래프트 및 유망주
  if (/(각성|신데렐라|돌풍|혜성처럼|깜짝\s*스타|급부상|히트상품)/.test(h)) return 'BREAKOUT_STAR';
  if (/(1군\s*데뷔|데뷔전|프로\s*데뷔)/.test(h)) return 'ROOKIE_DEBUT';
  if (/(신인\s*지명|1라운드.*지명|전체\s*1순위|우선\s*지명)/.test(h)) return 'ROOKIE_SELECTION';
  if (/(특급\s*유망주|유망주\s*성장|퓨처스.*폭격|최고\s*유망주)/.test(h)) return 'TOP_PROSPECT';
  if (/(신인\s*드래프트|2차\s*드래프트|드래프트\s*개막|드래프트\s*완료)/.test(combined)) {
    return 'ROOKIE_DRAFT';
  }

  // 02. 트레이드
  if (article.fromTeamId && article.toTeamId && /(트레이드|이적)/.test(h)) {
    return /(블록버스터|초대형|대형\s*트레이드|전격\s*트레이드|특급)/.test(h) || article.isHighlight
      ? 'BLOCKBUSTER_TRADE'
      : 'TRADE';
  }
  if (/(트레이드\s*루머|트레이드\s*설|트레이드\s*검토|트레이드\s*요청|이적\s*요청|트레이드\s*마감)/.test(h)) {
    return 'TRADE_RUMOR';
  }
  if (/(블록버스터\s*트레이드|초대형\s*트레이드|대형\s*트레이드|전격\s*트레이드)/.test(h)) {
    return 'BLOCKBUSTER_TRADE';
  }
  if (/(트레이드|맞트레이드|보상선수)/.test(h)) return 'TRADE';

  // 01. FA 계약 및 선수 영입
  if (/(외국인|외인|아시아쿼터|용병).*(영입|계약|재계약|교체|합류)/.test(h)) {
    return 'FOREIGN_SIGNING';
  }
  if (/(비FA\s*다년계약|다년\s*연장|연장\s*계약|장기\s*계약|재계약)/.test(h)) {
    return 'CONTRACT_EXTENSION';
  }
  if (/(초대형\s*FA|대형\s*FA|역대급\s*FA|100억|120억|150억)/.test(combined) && /(FA|계약|영입)/.test(h)) {
    return 'MEGA_DEAL';
  }
  if (/(FA|자유계약).*(영입|계약|이적|잔류|확정|합류)/.test(h) || article.category === '이적·계약') {
    if (/(방출|웨이버|임의해지|보류선수\s*제외)/.test(h)) return 'PLAYER_RELEASED';
    if (/(포스팅|APB|JPB|MLB|NPB|메이저리그|빅리그|해외\s*진출)/.test(h)) return 'OVERSEAS_TRANSFER';
    return 'FA_SIGNING';
  }

  // 09. 시즌 개막·종료·캠프·스토브리그
  if (/(정규시즌\s*개막|개막전|시즌\s*개막|개막\s*출격)/.test(h)) return 'OPENING_DAY';
  if (/(정규시즌\s*종료|시즌\s*마감|정규시즌\s*완주|최종전)/.test(h)) return 'SEASON_END';
  if (/(스프링캠프|시범경기|전지훈련)/.test(h)) return 'SPRING_CAMP';
  if (/(스토브리그|오프시즌|윈터미팅)/.test(h)) return 'STOVE_LEAGUE';

  // 11. 기타 국제·MLB·방출·재정·불만·연승·연패·경기
  if (article.category === 'MLB소식' || article.mlbTeamName || /(APB|JPB|MLB|NPB|메이저리그|빅리그|포스팅|해외\s*진출|미국\s*진출)/.test(h)) {
    return 'OVERSEAS_TRANSFER';
  }
  if (article.category === '국제·병역' || /(국가대표|태극마크|WBC|아시안게임|프리미어12|올림픽|상무)/.test(combined)) {
    return 'NATIONAL_TEAM';
  }
  if (/(방출|웨이버|임의해지|전력\s*외)/.test(h) || article.category === '규정·웨이버') {
    return 'PLAYER_RELEASED';
  }
  if (/(스폰서|재정|운영비|샐러리캡|경쟁균형세|예치금|흑자|적자|티켓|관중\s*수입|구단주\s*투자)/.test(h)) {
    return 'CLUB_FINANCE';
  }
  if (/(불만|갈등|항명|라커룸|면담|여론\s*악화|이적\s*요구)/.test(h)) return 'PLAYER_UNHAPPY';
  if (/(연승|스윕|파죽지세|질주|선두\s*탈환)/.test(h)) return 'WINNING_STREAK';
  if (/(연패|스윕패|부진|추락|최하위|수렁)/.test(h)) return 'LOSING_STREAK';
  if (article.category === '경기·시리즈' || /(승리|패배|위닝|루징|시리즈|더비|경기|완봉|끝내기)/.test(h)) {
    return 'MATCH_RESULT';
  }
  if (article.category === '수상·이달의선수') return 'AWARDS_CEREMONY';

  return 'DEFAULT_NEWS';
}
