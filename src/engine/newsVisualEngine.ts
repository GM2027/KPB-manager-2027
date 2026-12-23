import { getActiveTeamIds, KBO_TEAMS, ALL_TEAM_IDS } from '../data/kboTeams';
import {
  inferNewsEventType,
  NEWS_IMAGE_CATALOG,
  NewsPortalFilterGroup,
  SPECIAL_NEWS_EVENT_TYPES,
} from '../data/newsImageCatalog';
export { inferNewsEventType };
import { resolveLicensedPortraitByPermanentId } from '../data/playerPortraitRegistry';
import { isVirtualOrGeneratedPlayer, resolvePlayerPortraitSync } from './playerPortraitEngine';
import { MLB_TEAM_META, NPB_TEAM_META } from '../components/MlbTeamLogo';
import { formatOverseasClubName, formatOverseasLeagueLabel } from '../data/overseasLeagueBranding';
import {
  CareerSave,
  NewsArticle,
  NewsEventType,
  NewsImageTheme,
  NewsImportance,
  Player,
  TeamId,
} from '../types/kbo';
import { resolvePublicAssetUrl } from '../utils/assetUrl';
import { getCustomAwardIcon } from '../utils/customAwardIconRegistry';
import { getCustomTeamLogo } from '../utils/customTeamLogoRegistry';

export type NewsVisualLayout =
  | 'player_spotlight'
  | 'award_trophy'
  | 'team_matchup'
  | 'stadium_showcase'
  | 'mlb_spotlight'
  | 'league_emblem';

export interface ResolvedNewsVisual {
  /** 51종 실사형 뉴스 이벤트 타입 */
  eventType: NewsEventType;
  /** 뉴스 중요도 (normal / major / special) */
  importance: NewsImportance;
  /** 스포츠 포털 필터 그룹 */
  portalGroup: Exclude<NewsPortalFilterGroup, 'ALL'>;
  /** 기존 7종 레거시 테마 호환 */
  theme: NewsImageTheme;
  layout: NewsVisualLayout;
  /** 주 실사형 16:9 1280x720 WebP 배경 경로 (public/assets/news/...) */
  backdropUrl: string;
  /** 기본 폴백 실사형 이미지 경로 (default_news.webp) */
  fallbackBackdropUrl: string;
  /** 레거시 7종 폴백 경로 (기존 /news/... 자산 호환) */
  legacyBackdropUrl: string;
  accentHex: string;
  secondaryAccentHex?: string;
  badgeLabel: string;
  badgeTone: 'amber' | 'sky' | 'emerald' | 'rose' | 'indigo' | 'slate' | 'team';
  caption: string;
  /** 기사 발생 당시 주 구단 (이적 후에도 당시 소속 구단 보존) */
  primaryTeamId?: TeamId;
  /** 기사 발생 당시 상대/이전 구단 (트레이드 시 fromTeamId/toTeamId 정확 보존) */
  secondaryTeamId?: TeamId;
  fromTeamId?: TeamId;
  toTeamId?: TeamId;
  matchupConnector?: 'VS' | '→';
  mlbTeamName?: string;
  matchedPlayer?: Player;
  /** KBO 로스터에 없는 해외파/MLB 선수 사진 URL */
  externalPortraitUrl?: string;
  externalPortraitName?: string;
  externalClubName?: string;
  externalLeague?: string;
  externalPosition?: string;
  externalAge?: number;
  /** 구단 실제 홈/신축 구장 투명 3D 이미지 URL */
  stadiumCutoutUrl?: string;
  /** 트로피 이미지 URL */
  trophyUrl?: string;
  /** 리그/특수 구단 엠블럼 URL (KBO, 상무, 울산 웨일즈 등) */
  specialEmblemUrl?: string;
  specialEmblemAlt?: string;
  /** 계약 금액·기간 요약 배지 */
  contractSummary?: string;
  /** 기록·수상 하이라이트 배지 */
  recordHighlight?: string;
  /** 영구결번 지정 번호 */
  retiredUniformNumber?: number;
}

/** 기존 7종 레거시 백드롭 경로 (기존 테스트 및 구형 폴백 호환 유지) */
export const NEWS_BACKDROP_PATHS: Record<NewsImageTheme, string> = {
  stadium: '/news/stadium_night.webp',
  awards: '/news/awards_gold.webp',
  mlb: '/news/mlb_twilight.webp',
  press: '/news/press_dark.webp',
  contract: '/news/contract_emerald.webp',
  international: '/news/international_blue.webp',
  draft: '/news/draft_stage.webp',
};

const TEAM_DEFAULT_STADIUM_PATH: Record<TeamId, string> = {
  LG: '/stadiums/lg/existing.jpg',
  두산: '/stadiums/doosan/existing.jpg',
  한화: '/stadiums/hanwha/existing.jpg',
  삼성: '/stadiums/samsung/existing.jpg',
  KIA: '/stadiums/kia/existing.jpg',
  SSG: '/stadiums/ssg/existing.jpg',
  KT: '/stadiums/kt/existing.jpg',
  롯데: '/stadiums/lotte/existing.jpg',
  NC: '/stadiums/nc/existing.jpg',
  키움: '/stadiums/kiwoom/existing.jpg',
  신생: '/stadiums/expansion/base-1.webp',
};

export const TEAM_ACCENT_HEX: Record<TeamId, string> = {
  LG: '#c30452',
  두산: '#131230',
  한화: '#f37321',
  삼성: '#074ca1',
  KIA: '#ea0029',
  SSG: '#ce0e2d',
  KT: '#111827',
  롯데: '#041e42',
  NC: '#315288',
  키움: '#820024',
  신생: '#0ea5e9',
};

interface IndexedPlayerCandidate {
  name: string;
  players: Player[];
}

interface IndexedExternalCandidate {
  name: string;
  permanentId?: string;
  clubName?: string;
  league?: string;
  position?: string;
  age?: number;
  portraitUrl?: string;
}

export interface NewsVisualIndex {
  playersByName: IndexedPlayerCandidate[];
  externalByName: IndexedExternalCandidate[];
  mlbMatchers: Array<{ token: string; key: string; koreanName: string; league: 'MLB' | 'NPB' }>;
  teamSearchTokens: Array<{ teamId: TeamId; tokens: string[] }>;
}

const KOREAN_BOUNDARY_RE = /[가-힣A-Za-z0-9]/;

function hasWordBoundaryMatch(haystack: string, needle: string): number {
  let idx = haystack.indexOf(needle);
  while (idx !== -1) {
    const before = idx > 0 ? haystack[idx - 1] : '';
    const after = idx + needle.length < haystack.length ? haystack[idx + needle.length] : '';
    const beforeOk = !before || !KOREAN_BOUNDARY_RE.test(before);
    const afterOk =
      !after ||
      !KOREAN_BOUNDARY_RE.test(after) ||
      /^(이|가|은|는|을|를|의|과|와|도|에|로|선|씨|등|에게|까지|부터)/.test(
        haystack.slice(idx + needle.length)
      );
    if (beforeOk && afterOk) return idx;
    idx = haystack.indexOf(needle, idx + 1);
  }
  return -1;
}

function buildTeamSearchTokens(career?: CareerSave): Array<{ teamId: TeamId; tokens: string[] }> {
  const activeIds = career ? getActiveTeamIds(career) : ALL_TEAM_IDS;
  return activeIds.map((tid) => {
    const info = KBO_TEAMS[tid];
    const expName = tid === '신생' ? career?.expansion?.profile?.name : undefined;
    const expShort = tid === '신생' ? career?.expansion?.profile?.shortName : undefined;
    const fullName = expName || info.name;
    const shortName = expShort || info.shortName;
    const mascot = fullName.split(' ')[1];
    const tokens = Array.from(
      new Set(
        [fullName, shortName, ...(mascot ? [mascot] : [])].filter(
          (t): t is string => Boolean(t && t.length >= 2)
        )
      )
    );
    return { teamId: tid, tokens };
  });
}

/**
 * 뉴스 피드 전체 렌더링 시 재사용하는 선수·해외파·MLB 구단·활성 구단 빠른 매칭 인덱스 생성
 */
export function buildNewsVisualIndex(career: CareerSave): NewsVisualIndex {
  const byNameMap = new Map<string, Player[]>();
  for (const p of Object.values(career.players)) {
    const nm = p.name?.trim();
    if (!nm || nm.length < 2) continue;
    const list = byNameMap.get(nm);
    if (list) list.push(p);
    else byNameMap.set(nm, [p]);
  }

  const playersByName: IndexedPlayerCandidate[] = Array.from(byNameMap.entries())
    .map(([name, players]) => ({ name, players }))
    .sort((a, b) => b.name.length - a.name.length);

  const extMap = new Map<string, IndexedExternalCandidate>();
  for (const ov of career.amateurAndOverseas?.overseasPlayers ?? []) {
    const nm = ov.name?.trim();
    if (!nm || nm.length < 2 || extMap.has(nm)) continue;
    const photo = resolveLicensedPortraitByPermanentId(ov.permanentId, nm);
    extMap.set(nm, {
      name: nm,
      permanentId: ov.permanentId,
      clubName: ov.clubName,
      league: ov.league,
      position: ov.position,
      age: ov.age,
      portraitUrl: photo?.url,
    });
  }
  for (const ex of career.mlbExports ?? []) {
    const nm = ex.playerName?.trim();
    if (!nm || nm.length < 2 || extMap.has(nm)) continue;
    const photo = resolveLicensedPortraitByPermanentId(ex.id, nm);
    extMap.set(nm, {
      name: nm,
      permanentId: ex.id,
      clubName: ex.mlbTeam,
      league: ex.targetLeague === 'NPB' || ex.contractTier === 'NPB계약' ? 'NPB' : 'MLB',
      position: ex.position,
      portraitUrl: photo?.url,
    });
  }
  const externalByName = Array.from(extMap.values()).sort((a, b) => b.name.length - a.name.length);

  const mlbMatchers: Array<{ token: string; key: string; koreanName: string; league: 'MLB' | 'NPB' }> = [];
  for (const [key, meta] of Object.entries(NPB_TEAM_META)) {
    const tokens = [meta.koreanName, meta.englishName, ...(meta.aliases ?? [])];
    for (const tk of tokens) {
      if (!tk || tk.length < 2) continue;
      mlbMatchers.push({ token: tk, key, koreanName: meta.koreanName, league: 'NPB' });
    }
  }
  for (const [key, meta] of Object.entries(MLB_TEAM_META)) {
    const tokens = [meta.koreanName, meta.englishName, ...(meta.aliases ?? [])];
    for (const tk of tokens) {
      if (!tk || tk.length < 2) continue;
      mlbMatchers.push({ token: tk, key, koreanName: meta.koreanName, league: 'MLB' });
    }
  }
  mlbMatchers.sort((a, b) => b.token.length - a.token.length);

  return {
    playersByName,
    externalByName,
    mlbMatchers,
    teamSearchTokens: buildTeamSearchTokens(career),
  };
}

function getClubLiveStadiumPath(career: CareerSave, teamId: TeamId): string {
  const curId = career.stadiumSystem?.teamOps?.[teamId]?.currentStadiumId;
  const livePath = curId ? career.stadiumSystem?.stadiums?.[curId]?.imagePath : undefined;
  return resolvePublicAssetUrl(livePath || TEAM_DEFAULT_STADIUM_PATH[teamId]);
}

function getClubLiveStadiumName(career: CareerSave, teamId: TeamId): string {
  const curId = career.stadiumSystem?.teamOps?.[teamId]?.currentStadiumId;
  const liveName = curId ? career.stadiumSystem?.stadiums?.[curId]?.name : undefined;
  if (liveName) return liveName;
  if (teamId === '신생' && career.expansion?.profile?.stadiumName) {
    return career.expansion.profile.stadiumName;
  }
  return KBO_TEAMS[teamId].stadium;
}

function getClubDisplayColor(career: CareerSave, teamId?: TeamId): { primary: string; secondary?: string } {
  if (!teamId) return { primary: '#0f172a' };
  if (teamId === '신생' && career.expansion?.profile) {
    return {
      primary: career.expansion.profile.primaryColor || TEAM_ACCENT_HEX['신생'],
      secondary: career.expansion.profile.secondaryColor,
    };
  }
  return {
    primary: TEAM_ACCENT_HEX[teamId] ?? KBO_TEAMS[teamId]?.primaryColor ?? '#0f172a',
    secondary: KBO_TEAMS[teamId]?.secondaryColor,
  };
}

function detectMentionedKboTeams(
  text: string,
  teamSearchTokens: Array<{ teamId: TeamId; tokens: string[] }>
): TeamId[] {
  const hits: Array<{ teamId: TeamId; pos: number }> = [];
  for (const entry of teamSearchTokens) {
    let bestPos = Infinity;
    for (const tk of entry.tokens) {
      const idx = text.indexOf(tk);
      if (idx !== -1 && idx < bestPos) {
        if (tk === '자이언츠' && (text.includes('샌프란시스코') || text.includes('요미우리'))) continue;
        if (tk === '타이거즈' && (text.includes('디트로이트') || text.includes('한신'))) continue;
        if (tk === '롯데' && text.includes('지바 롯데')) continue;
        if (tk === '라이온즈' && text.includes('세이부')) continue;
        if (tk === '이글스' && text.includes('라쿠텐')) continue;
        bestPos = idx;
      }
    }
    if (bestPos !== Infinity) {
      hits.push({ teamId: entry.teamId, pos: bestPos });
    }
  }
  hits.sort((a, b) => a.pos - b.pos);
  return hits.map((h) => h.teamId);
}

function detectMlbTeam(
  article: NewsArticle,
  index: NewsVisualIndex
): { key: string; koreanName: string; league: 'MLB' | 'NPB' } | undefined {
  if (article.mlbTeamName) {
    const directNpb = NPB_TEAM_META[article.mlbTeamName];
    if (directNpb) return { key: article.mlbTeamName, koreanName: directNpb.koreanName, league: 'NPB' };
    const direct = MLB_TEAM_META[article.mlbTeamName];
    if (direct) return { key: article.mlbTeamName, koreanName: direct.koreanName, league: 'MLB' };
    for (const m of index.mlbMatchers) {
      if (m.token === article.mlbTeamName || m.koreanName === article.mlbTeamName) {
        return { key: m.key, koreanName: m.koreanName, league: m.league };
      }
    }
  }
  const combined = `${article.headline} ${article.body}`;
  const isMlbContext =
    article.category === 'MLB소식' ||
    article.eventType === 'OVERSEAS_TRANSFER' ||
    /(APB|JPB|MLB|NPB|메이저리그|일본\s*프로야구|빅리그|포스팅|마이너리그|AAA|트리플A|윈터미팅|역수출|해외\s*FA|해외\s*직행|미국\s*진출|일본\s*진출)/i.test(
      combined
    );
  if (!isMlbContext) return undefined;

  for (const m of index.mlbMatchers) {
    if (article.headline.includes(m.token)) {
      return { key: m.key, koreanName: m.koreanName, league: m.league };
    }
  }
  for (const m of index.mlbMatchers) {
    if (article.body.includes(m.token)) {
      return { key: m.key, koreanName: m.koreanName, league: m.league };
    }
  }
  return undefined;
}

function pickBestMatchedPlayer(
  candidates: Player[],
  preferredTeamId?: TeamId,
  secondaryTeamId?: TeamId
): Player {
  return [...candidates].sort((a, b) => {
    const score = (p: Player) => {
      let s = 0;
      if (preferredTeamId && p.teamId === preferredTeamId) s += 100;
      else if (secondaryTeamId && p.teamId === secondaryTeamId) s += 55;
      else if (preferredTeamId && p.formerTeamId === preferredTeamId) s += 45;
      if (p.rosterTier === '1군') s += 30;
      else if (p.rosterTier === '2군') s += 18;
      else if (p.rosterTier === '해외이적') s += 14;
      else if (p.rosterTier === '은퇴') s += 10;
      else if (p.rosterTier === '대기') s += 8;
      const portrait = resolvePlayerPortraitSync(p);
      if (portrait.sourceType !== 'silhouette') s += 12;
      s += (p.ability ?? 50) * 0.1;
      return s;
    };
    return score(b) - score(a);
  })[0];
}

function isOverseasArticleContext(
  article: NewsArticle,
  eventType: NewsEventType,
  mlbTeam?: { key: string; koreanName: string; league: 'MLB' | 'NPB' }
): boolean {
  if (article.category === 'MLB소식' || eventType === 'OVERSEAS_TRANSFER' || Boolean(mlbTeam)) {
    return true;
  }
  const combined = `${article.headline ?? ''} ${article.body ?? ''}`;
  return /(APB|JPB|MLB|NPB|메이저리그|마이너리그|일본\s*프로야구|빅리그|AAA|트리플A|더블A|포스팅|해외파|해외\s*직행|제107조|역수출)/i.test(
    combined
  );
}

function isPlayerGenuineOverseasMatch(player: Player): boolean {
  if (player.rosterTier === '해외이적') return true;
  if (isVirtualOrGeneratedPlayer(player)) return false;
  if (player.permanentId?.startsWith('KBO-OVR-')) return true;
  if (
    (player.careerTeamHistory ?? []).some(
      (h) => h.league === 'MLB' || h.league === 'NPB' || Boolean(h.mlbTeamName)
    )
  ) {
    return true;
  }
  return false;
}

function detectMatchedPlayer(
  article: NewsArticle,
  career: CareerSave,
  index: NewsVisualIndex,
  primaryTeamId?: TeamId,
  secondaryTeamId?: TeamId,
  isOverseasContext = false
): { player?: Player; external?: IndexedExternalCandidate } {
  if (article.playerId && career.players[article.playerId]) {
    return { player: career.players[article.playerId] };
  }

  const externalMapByName = new Map(index.externalByName.map((e) => [e.name, e]));

  const matchInText = (text: string): { player?: Player; external?: IndexedExternalCandidate } | null => {
    if (isOverseasContext) {
      // 해외파/MLB/NPB 기사에서는 동명이인 신인 드래프트·국내 선수보다 실제 해외파(overseasPlayers/mlbExports) 또는 해외이적 선수를 최우선 매칭
      for (const ext of index.externalByName) {
        if (hasWordBoundaryMatch(text, ext.name) !== -1) {
          const sameNameCands = index.playersByName.find((c) => c.name === ext.name)?.players ?? [];
          const genuineOverseasRoster = sameNameCands.filter(
            (p) =>
              (ext.permanentId && p.permanentId === ext.permanentId) ||
              p.rosterTier === '해외이적'
          );
          if (genuineOverseasRoster.length > 0) {
            return {
              player: pickBestMatchedPlayer(genuineOverseasRoster, primaryTeamId, secondaryTeamId),
            };
          }
          return { external: ext };
        }
      }
      for (const cand of index.playersByName) {
        if (hasWordBoundaryMatch(text, cand.name) !== -1) {
          const ext = externalMapByName.get(cand.name);
          const genuine = cand.players.filter((p) => isPlayerGenuineOverseasMatch(p));
          if (genuine.length > 0) {
            return { player: pickBestMatchedPlayer(genuine, primaryTeamId, secondaryTeamId) };
          }
          if (ext) {
            return { external: ext };
          }
          // 포스팅·해외 진출 기사 등 아직 KBO 소속인 선수의 해외 기사도 정상 허용
          return {
            player: pickBestMatchedPlayer(cand.players, primaryTeamId, secondaryTeamId),
          };
        }
      }
      return null;
    }

    for (const cand of index.playersByName) {
      if (hasWordBoundaryMatch(text, cand.name) !== -1) {
        return {
          player: pickBestMatchedPlayer(cand.players, primaryTeamId, secondaryTeamId),
        };
      }
    }
    for (const ext of index.externalByName) {
      if (hasWordBoundaryMatch(text, ext.name) !== -1) {
        return { external: ext };
      }
    }
    return null;
  };

  const headlineHit = matchInText(article.headline);
  if (headlineHit) return headlineHit;

  const isTeamWideHeadline =
    /(스폰서|티켓|관중|신축|리모델링|구장|트레이드\s*마감|트레이드\s*시장|공식\s*캘린더|스윕|위닝시리즈|루징시리즈|구단주|기자회견|라커룸|감독\s*교체|감독\s*경질|창단\s*승인|공식\s*출범|유니폼\s*공개)/.test(
      article.headline
    );
  if (!isTeamWideHeadline) {
    const bodyHit = matchInText(article.body);
    if (bodyHit) return bodyHit;
  }

  return {};
}

function extractContractSummary(text: string): string | undefined {
  const krw = text.match(/(\d+\s*년\s*(?:총액\s*)?\d+(?:\.\d+)?\s*억(?:\s*원)?)/);
  if (krw) return krw[1].replace(/\s+/g, ' ').trim();
  const usd = text.match(/(\$\s?\d[\d,]*(?:\.\d+)?\s*(?:M|만\s*달러|달러)?|\d+(?:\.\d+)?\s*만\s*달러)/i);
  if (usd) return usd[1].replace(/\s+/g, ' ').trim();
  return undefined;
}

function extractRecordHighlight(text: string): string | undefined {
  const m = text.match(
    /(퍼펙트게임|노히트노런|사이클링\s*히트|통산\s*[\d,]+\s*(?:안타|홈런|승|탈삼진|세이브|홀드|타점|득점)|한\s*시즌\s*[\d,]+\s*(?:홈런|안타|탈삼진|세이브|승)|한국시리즈\s*우승|정규시즌\s*우승|시즌\s*MVP|골든글러브|신인왕|월간\s*MVP|이달의\s*선수)/
  );
  return m ? m[1] : undefined;
}

function detectTrophyAsset(
  eventType: NewsEventType,
  text: string,
  category: NewsArticle['category']
): { url: string; label: string } | null {
  if (
    eventType === 'KOREAN_SERIES_CHAMPION' ||
    eventType === 'CHAMPIONSHIP_CELEBRATION' ||
    /(한국시리즈\s*우승|통합\s*우승|한국시리즈\s*챔피언|V\d+\s*달성)/.test(text)
  ) {
    return {
      url: getCustomAwardIcon('trophy') || resolvePublicAssetUrl('/logos/kbo_korean_series_trophy.png?v=3'),
      label: 'CHAMPION',
    };
  }
  if (eventType === 'GOLDEN_GLOVE' || /골든글러브/.test(text)) {
    return {
      url: getCustomAwardIcon('golden_glove') || resolvePublicAssetUrl('/logos/kbo_golden_glove.png?v=3'),
      label: 'GOLDEN GLOVE',
    };
  }
  if (eventType === 'ROOKIE_OF_THE_YEAR' || /(신인왕|신인상)/.test(text)) {
    return {
      url: getCustomAwardIcon('roy') || resolvePublicAssetUrl('/logos/kbo_roy_trophy.png?v=3'),
      label: 'ROOKIE OF YEAR',
    };
  }
  if (
    eventType === 'MVP_AWARD' ||
    eventType === 'MONTHLY_MVP' ||
    eventType === 'AWARDS_CEREMONY' ||
    eventType === 'RETIRED_NUMBER' ||
    category === '수상·이달의선수' ||
    /(이달의\s*선수|월간\s*MVP|정규시즌\s*MVP|한국시리즈\s*MVP|올스타\s*MVP|시상식|명예의\s*전당|영구결번)/.test(
      text
    )
  ) {
    return {
      url: getCustomAwardIcon('mvp') || resolvePublicAssetUrl('/logos/kbo_mvp_trophy.png?v=3'),
      label: 'AWARDS',
    };
  }
  return null;
}

/**
 * 뉴스 기사 1건에 대한 실사형 시각 연출 자동 해석
 * - 1순위: article.eventType 기반 51종 실사형 WebP 매칭 (/assets/news/<file>.webp)
 * - 2순위: 선수 프로필 컷아웃 오버레이 시 배경 인물 혼동 방지를 위한 무인물 안전 배경 전환
 * - 3순위: 트레이드/이적 발생 당시 구단(fromTeamId → toTeamId / articleTeamId) 보존
 * - 기존 세이브의 레거시 기사(headline/body/category만 존재)도 무손실 완벽 호환
 */
export function resolveNewsArticleVisual(
  article: NewsArticle,
  career: CareerSave,
  providedIndex?: NewsVisualIndex
): ResolvedNewsVisual {
  const index = providedIndex ?? buildNewsVisualIndex(career);
  const headline = article.headline ?? '';
  const body = article.body ?? '';
  const combined = `${headline} ${body}`;

  const eventType = inferNewsEventType(article);
  const catalogEntry = NEWS_IMAGE_CATALOG[eventType] ?? NEWS_IMAGE_CATALOG.DEFAULT_NEWS;

  const mentionedHeadlineTeams = detectMentionedKboTeams(headline, index.teamSearchTokens);
  const fromTeamId = article.fromTeamId;
  const toTeamId = article.toTeamId;

  const primaryTeamId: TeamId | undefined =
    article.articleTeamId ??
    toTeamId ??
    article.teamId ??
    mentionedHeadlineTeams[0] ??
    detectMentionedKboTeams(body, index.teamSearchTokens)[0];

  const secondaryTeamId: TeamId | undefined =
    fromTeamId && fromTeamId !== primaryTeamId
      ? fromTeamId
      : article.secondaryTeamId ??
        mentionedHeadlineTeams.find((tid) => tid !== primaryTeamId);

  const mlbTeam = detectMlbTeam(article, index);
  const trophy = detectTrophyAsset(eventType, combined, article.category);
  const isSangmu = /(상무|입대|전역|제대|병역|군\s*복무)/.test(combined);
  const isUlsanFutures =
    /울산\s*웨일즈/.test(combined) &&
    career.expansion?.profile?.name !== '울산 웨일즈';
  const isTradeEvent =
    eventType === 'TRADE' || eventType === 'BLOCKBUSTER_TRADE' || (Boolean(fromTeamId) && Boolean(toTeamId));

  const isOverseasContext = isOverseasArticleContext(article, eventType, mlbTeam);
  const { player: matchedPlayer, external: matchedExternal } = detectMatchedPlayer(
    article,
    career,
    index,
    primaryTeamId,
    secondaryTeamId,
    isOverseasContext
  );

  const matchedPlayerPortrait = matchedPlayer ? resolvePlayerPortraitSync(matchedPlayer) : null;
  const hasRealPlayerCutout =
    Boolean(matchedExternal?.portraitUrl) ||
    Boolean(matchedPlayerPortrait && matchedPlayerPortrait.sourceType !== 'silhouette');

  // 중요도 결정 (§7: 특별 뉴스는 지정된 핵심 이벤트에만 부여)
  let importance: NewsImportance =
    article.importance ??
    (SPECIAL_NEWS_EVENT_TYPES.has(eventType)
      ? 'special'
      : article.isHighlight && catalogEntry.defaultImportance === 'normal'
      ? 'major'
      : catalogEntry.defaultImportance);
  if (importance === 'special' && !SPECIAL_NEWS_EVENT_TYPES.has(eventType)) {
    importance = 'major';
  }

  // 선수 프로필이 이미 전면에 합성되는 경우, 가상 인물 혼동 방지를 위해 무인물/뒷모습 안전 배경 우선 선택 (§6)
  const effectiveBgEntry =
    hasRealPlayerCutout &&
    catalogEntry.containsHumanSilhouette &&
    catalogEntry.playerOverlaySafeEventType
      ? NEWS_IMAGE_CATALOG[catalogEntry.playerOverlaySafeEventType]
      : catalogEntry;

  const theme: NewsImageTheme = article.imageTheme ?? catalogEntry.legacyTheme;
  const backdropUrl = resolvePublicAssetUrl(effectiveBgEntry.publicPath);
  const fallbackBackdropUrl = resolvePublicAssetUrl(NEWS_IMAGE_CATALOG.DEFAULT_NEWS.publicPath);
  const legacyBackdropUrl = resolvePublicAssetUrl(NEWS_BACKDROP_PATHS[theme]);

  const clubColors = getClubDisplayColor(career, primaryTeamId);
  const accentHex = clubColors.primary;
  const secondaryAccentHex = clubColors.secondary;

  const badgeLabel = catalogEntry.badgeLabel;
  const badgeTone = catalogEntry.badgeTone;

  // 특수 엠블럼
  let specialEmblemUrl: string | undefined;
  let specialEmblemAlt: string | undefined;
  if (isSangmu) {
    specialEmblemUrl = getCustomTeamLogo('상무') || resolvePublicAssetUrl('/logos/SM.png');
    specialEmblemAlt = '상무 피닉스';
  } else if (isUlsanFutures) {
    specialEmblemUrl = getCustomTeamLogo('울산') || resolvePublicAssetUrl('/logos/UL.png');
    specialEmblemAlt = '울산 웨일즈';
  } else if (!primaryTeamId && !mlbTeam) {
    specialEmblemUrl = getCustomAwardIcon('league_logo') || resolvePublicAssetUrl('/logos/KPB.png');
    specialEmblemAlt = 'KPB 리그';
  }

  const contractSummary = article.contractSummary ?? extractContractSummary(combined);
  const recordHighlight = article.recordHighlight ?? extractRecordHighlight(combined);

  // 레이아웃 & 캡션 결정 (기사 당시 소속팀과 현재 소속팀을 엄격히 구분)
  let layout: NewsVisualLayout = 'league_emblem';
  let stadiumCutoutUrl: string | undefined;
  let matchupConnector: 'VS' | '→' | undefined;
  let caption = `${article.season} KBO 리그`;

  if (
    eventType === 'EXPANSION_TEAM' ||
    eventType === 'NEW_TEAM_LAUNCH' ||
    eventType === 'UNIFORM_REVEAL'
  ) {
    layout = 'league_emblem';
    caption = primaryTeamId
      ? `${KBO_TEAMS[primaryTeamId].name} · ${badgeLabel}`
      : `${article.season} KBO 제11구단 창단`;
  } else if (trophy) {
    layout = 'award_trophy';
    const clubNameAtNews = primaryTeamId
      ? KBO_TEAMS[primaryTeamId].shortName
      : matchedPlayer
      ? KBO_TEAMS[matchedPlayer.teamId]?.shortName ?? ''
      : '';
    caption = matchedPlayer
      ? `${clubNameAtNews ? `${clubNameAtNews} ` : ''}${matchedPlayer.name} · ${badgeLabel}`
      : primaryTeamId
      ? `${KBO_TEAMS[primaryTeamId].name} · ${badgeLabel}`
      : `${article.season} KBO 공식 시상`;
  } else if (eventType === 'OVERSEAS_TRANSFER' || article.category === 'MLB소식' || mlbTeam) {
    layout = 'mlb_spotlight';
    const leagueTag =
      mlbTeam?.league === 'NPB' || (/\b(NPB|JPB)\b|일본\s*프로야구/.test(combined) && !/\b(MLB|APB)\b/.test(headline))
        ? 'JPB'
        : 'APB';
    caption = mlbTeam
      ? `${leagueTag} · ${mlbTeam.koreanName}${matchedPlayer ? ` · ${matchedPlayer.name}` : matchedExternal ? ` · ${matchedExternal.name}` : ''}`
      : matchedExternal
      ? `${leagueTag} · ${matchedExternal.name}`
      : matchedPlayer
      ? `${leagueTag} 진출 · ${matchedPlayer.name}`
      : `${leagueTag} · 해외파 현지 소식`;
  } else if (
    (eventType === 'NEW_STADIUM' ||
      /(신축|구장|돔구장|리모델링|관중|매진|홈\s*개막|파크팩터|좌석|시설)/.test(headline)) &&
    primaryTeamId
  ) {
    layout = 'stadium_showcase';
    stadiumCutoutUrl = getClubLiveStadiumPath(career, primaryTeamId);
    caption = `${getClubLiveStadiumName(career, primaryTeamId)} · ${KBO_TEAMS[primaryTeamId].shortName}`;
  } else if (
    isTradeEvent &&
    ((fromTeamId && toTeamId) || (primaryTeamId && secondaryTeamId))
  ) {
    layout = 'team_matchup';
    matchupConnector = '→';
    const leftId = fromTeamId ?? secondaryTeamId!;
    const rightId = toTeamId ?? primaryTeamId!;
    caption = `${KBO_TEAMS[leftId].shortName} → ${KBO_TEAMS[rightId].shortName}${matchedPlayer ? ` · ${matchedPlayer.name}` : ' 트레이드'}`;
  } else if (
    primaryTeamId &&
    secondaryTeamId &&
    (article.category === '경기·시리즈' ||
      eventType === 'MATCH_RESULT' ||
      eventType === 'WINNING_STREAK' ||
      eventType === 'LOSING_STREAK' ||
      /(vs|전\s|스윕|위닝|루징|더비|시리즈|포스트시즌)/i.test(headline)) &&
    (!hasRealPlayerCutout || article.category === '경기·시리즈')
  ) {
    layout = 'team_matchup';
    matchupConnector = 'VS';
    caption = `${KBO_TEAMS[primaryTeamId].shortName} vs ${KBO_TEAMS[secondaryTeamId].shortName} · ${getClubLiveStadiumName(career, primaryTeamId)}`;
  } else if (matchedPlayer || matchedExternal) {
    layout = 'player_spotlight';
    if (matchedPlayer) {
      // 기사 발생 당시 구단(articleTeamId / toTeamId / teamId)을 우선 표시해 이적 후 구단 혼동 방지 (§6)
      const displayTeamId = article.articleTeamId ?? toTeamId ?? article.teamId;
      const clubLabel = displayTeamId
        ? KBO_TEAMS[displayTeamId]?.shortName ?? ''
        : matchedPlayer.rosterTier === '해외이적'
        ? '해외파'
        : matchedPlayer.rosterTier === 'FA'
        ? 'FA'
        : KBO_TEAMS[matchedPlayer.teamId]?.shortName ?? '';
      caption = `${clubLabel} ${matchedPlayer.name} (${matchedPlayer.position})${contractSummary ? ` · ${contractSummary}` : ''}`;
    } else if (matchedExternal) {
      const extClub = matchedExternal.clubName ? formatOverseasClubName(matchedExternal.clubName) : '';
      caption = `${extClub ? `${extClub} · ` : ''}${matchedExternal.name}`;
    }
  } else if (primaryTeamId) {
    layout = 'league_emblem';
    caption = `${KBO_TEAMS[primaryTeamId].name} · ${badgeLabel}`;
  } else {
    layout = 'league_emblem';
    caption = `${article.season} KBO 리그 공식 소식`;
  }

  return {
    eventType,
    importance,
    portalGroup: catalogEntry.portalGroup,
    theme,
    layout,
    backdropUrl,
    fallbackBackdropUrl,
    legacyBackdropUrl,
    accentHex,
    secondaryAccentHex,
    badgeLabel,
    badgeTone,
    caption,
    primaryTeamId,
    secondaryTeamId,
    fromTeamId: isTradeEvent ? fromTeamId ?? secondaryTeamId : fromTeamId,
    toTeamId: isTradeEvent ? toTeamId ?? primaryTeamId : toTeamId,
    matchupConnector,
    mlbTeamName: mlbTeam?.key,
    matchedPlayer,
    externalPortraitUrl: matchedExternal?.portraitUrl,
    externalPortraitName: matchedExternal?.name,
    externalClubName: matchedExternal?.clubName ? formatOverseasClubName(matchedExternal.clubName) : undefined,
    externalLeague: matchedExternal?.league ? formatOverseasLeagueLabel(matchedExternal.league) : undefined,
    externalPosition: matchedExternal?.position,
    externalAge: matchedExternal?.age,
    stadiumCutoutUrl,
    trophyUrl: trophy?.url,
    specialEmblemUrl,
    specialEmblemAlt,
    contractSummary,
    recordHighlight,
    retiredUniformNumber: article.retiredUniformNumber,
  };
}
