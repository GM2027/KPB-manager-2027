/**
 * 화면 표시 문구 브랜딩 가드 (가상 리그 전환 2026-12-18)
 * - 게임 엔진·세이브·내부 구단 ID(LG, 한화, KIA …)는 그대로 두고, 화면에 그려지는 글자만 가상 리그 명칭으로 바꿉니다.
 * - 대상: 텍스트 노드, title / alt / placeholder / aria-label 속성, 문서 제목
 * - 제외: 입력칸(input·textarea·select), contenteditable, data-brand-raw 속성이 있는 요소 (사용자 입력 원문 보존)
 * - 바꿀 이름은 현재 구단 표(KBO_TEAMS)의 이름에서 만들어지므로, 커스텀 패치로 구단명을 바꾸면 자동으로 따라갑니다.
 *   패치가 직접 규칙을 주려면 setBrandingTextRules() 사용.
 */
import { KBO_TEAMS } from '../data/kboTeams';
import type { TeamId } from '../types/kbo';

export interface BrandingTextRule {
  from: string;
  to: string;
  /** 'word' = 영문/숫자와 붙어 있으면 바꾸지 않음, 'korean' = 뒤에 한글(조사 제외)이 붙으면 바꾸지 않음 */
  boundary?: 'none' | 'word' | 'korean';
}

/** 실제 리그·구단 표기 (치환 대상 원문) — 내부 ID별 */
const LEGACY_CLUB_TEXT: Partial<Record<TeamId, { full: string[]; nick: string[]; bare: string[]; stadium: string[] }>> = {
  한화: { full: ['한화 이글스', '한화이글스'], nick: ['이글스'], bare: ['한화'], stadium: ['대전 한화생명 볼파크', '한화생명 볼파크', '한화생명 이글스파크', '한화생명이글스파크', '이글스파크'] },
  LG: { full: ['LG 트윈스', 'LG트윈스'], nick: ['트윈스'], bare: ['LG'], stadium: ['잠실야구장', '잠실 야구장'] },
  두산: { full: ['두산 베어스', '두산베어스'], nick: ['베어스'], bare: ['두산'], stadium: [] },
  키움: { full: ['키움 히어로즈', '키움히어로즈'], nick: ['히어로즈'], bare: ['키움'], stadium: ['고척스카이돔', '고척 스카이돔'] },
  KIA: { full: ['KIA 타이거즈', 'KIA타이거즈', '기아 타이거즈'], nick: ['타이거즈'], bare: ['KIA', '기아'], stadium: ['광주-기아 챔피언스 필드', '광주기아챔피언스필드', '챔피언스 필드', '챔피언스필드'] },
  삼성: { full: ['삼성 라이온즈', '삼성라이온즈'], nick: ['라이온즈'], bare: ['삼성'], stadium: ['대구 삼성 라이온즈 파크', '삼성 라이온즈 파크', '라이온즈 파크', '라이온즈파크'] },
  롯데: { full: ['롯데 자이언츠', '롯데자이언츠'], nick: ['자이언츠'], bare: ['롯데'], stadium: ['사직야구장', '사직 야구장'] },
  NC: { full: ['NC 다이노스', 'NC다이노스'], nick: ['다이노스'], bare: ['NC'], stadium: ['창원NC파크', '창원 NC 파크', 'NC파크'] },
  KT: { full: ['KT 위즈', 'kt wiz', 'KT wiz', 'kt 위즈', 'KT위즈'], nick: [], bare: ['KT', 'kt'], stadium: ['수원 케이티 위즈 파크', '수원KT위즈파크', 'KT위즈파크', '위즈파크'] },
  SSG: { full: ['SSG 랜더스', 'SSG랜더스'], nick: ['랜더스'], bare: ['SSG'], stadium: ['인천SSG랜더스필드', '인천 SSG 랜더스필드', '랜더스필드'] },
};

const LEAGUE_RULES: BrandingTextRule[] = [
  { from: 'KBO 리그', to: 'KPB 리그' },
  { from: 'KBO리그', to: 'KPB 리그' },
  { from: 'KBL 리그', to: 'KPB 리그' },
  { from: 'KBL리그', to: 'KPB 리그' },
  { from: '한국야구위원회', to: '리그 사무국' },
  // 영문 결승 시리즈 명칭 (실제 리그 고유 명칭 대신 일반 명칭)
  { from: 'KOREAN SERIES', to: 'CHAMPIONSHIP SERIES', boundary: 'word' },
  // 실존 인물 이름의 상: 저장값 '최동원상'은 그대로 두고 화면 표시만 바꿈
  { from: '최동원상', to: '최우수 선발투수상' },
  { from: 'KBO', to: 'KPB', boundary: 'word' },
  { from: 'KBL', to: 'KPB', boundary: 'word' },
];

export function buildDefaultBrandingRules(): BrandingTextRule[] {
  const rules: BrandingTextRule[] = [];
  const stage: BrandingTextRule[][] = [[], [], [], []];

  // 에디터·로스터 패치 등으로 현재 활성화된 구단명·약칭·구장명에 포함된 표기는 치환하지 않음
  const activeClubTexts: string[] = [];
  for (const team of Object.values(KBO_TEAMS)) {
    if (!team) continue;
    if (team.name) activeClubTexts.push(team.name.toLowerCase());
    if (team.shortName) activeClubTexts.push(team.shortName.toLowerCase());
    if (team.stadium) activeClubTexts.push(team.stadium.toLowerCase());
  }
  const isProtectedByActiveTeam = (token: string): boolean => {
    const low = token.toLowerCase();
    return activeClubTexts.some((t) => {
      if (t === low) return true;
      if (/^[a-z]+$/.test(low)) {
        return new RegExp(`(?<![a-z0-9])${escapeRe(low)}(?![a-z0-9])`).test(t);
      }
      return t.includes(low);
    });
  };

  for (const [tid, legacy] of Object.entries(LEGACY_CLUB_TEXT) as [TeamId, NonNullable<(typeof LEGACY_CLUB_TEXT)[TeamId]>][]) {
    const team = KBO_TEAMS[tid];
    if (!team) continue;
    for (const s of legacy.full) {
      if (s !== team.name && !isProtectedByActiveTeam(s)) {
        stage[0].push({ from: s, to: team.name });
      }
    }
    for (const s of legacy.stadium) {
      if (s !== team.stadium && !isProtectedByActiveTeam(s)) {
        stage[1].push({ from: s, to: team.stadium });
      }
    }
    for (const s of legacy.nick) {
      if (s !== team.shortName && !isProtectedByActiveTeam(s)) {
        stage[2].push({ from: s, to: team.shortName });
      }
    }
    for (const s of legacy.bare) {
      if (s === team.shortName || isProtectedByActiveTeam(s)) continue;
      stage[3].push({ from: s, to: team.shortName, boundary: /^[A-Za-z]+$/.test(s) ? 'word' : 'korean' });
    }
  }
  // 긴 표기부터 (부분 일치로 인한 이중 치환 방지)
  for (const st of stage) rules.push(...st.sort((a, b) => b.from.length - a.from.length));
  for (const lr of LEAGUE_RULES) {
    if (!isProtectedByActiveTeam(lr.from)) rules.push(lr);
  }
  return rules;
}

const KOREAN_PARTICLES = '은는이가을를의와과에도만로측팬과랑';
let compiled: { re: RegExp; rule: BrandingTextRule }[] = [];
let quick: RegExp | null = null;

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function setBrandingTextRules(rules: BrandingTextRule[]): void {
  compiled = rules
    .filter((r) => r.from && r.from !== r.to)
    .map((rule) => {
      const body = escapeRe(rule.from);
      const pattern =
        rule.boundary === 'word'
          ? `(?<![A-Za-z0-9])${body}(?![A-Za-z0-9])`
          : rule.boundary === 'korean'
            ? `(?<![가-힣A-Za-z0-9])${body}(?![가-힣](?<![${KOREAN_PARTICLES}]))`
            : body;
      return { re: new RegExp(pattern, 'g'), rule };
    });
  quick = compiled.length ? new RegExp(compiled.map((c) => escapeRe(c.rule.from)).join('|')) : null;
}

/** 문자열 하나에 브랜딩 규칙 적용 (캔버스 글자·알림 등 DOM 밖 표시에도 사용 가능) */
export function applyBrandingText(text: string): string {
  if (!quick || !text || !quick.test(text)) return text;
  let out = text;
  for (const { re, rule } of compiled) {
    re.lastIndex = 0;
    out = out.replace(re, rule.to);
  }
  return out;
}

const SKIP_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE']);
const ATTRS = ['title', 'alt', 'placeholder', 'aria-label'];
const rawTextNodeMemory = new WeakMap<Text, { raw: string; applied: string }>();
const rawAttrMemory = new WeakMap<Element, Map<string, { raw: string; applied: string }>>();

function skipped(el: Element | null): boolean {
  for (let e = el; e; e = e.parentElement) {
    if (SKIP_TAGS.has(e.tagName) || e.hasAttribute('data-brand-raw') || (e as HTMLElement).isContentEditable) return true;
  }
  return false;
}

function fixTextNode(node: Text): void {
  const v = node.nodeValue;
  if (!v || skipped(node.parentElement)) return;
  const mem = rawTextNodeMemory.get(node);
  const source = mem && mem.applied === v ? mem.raw : v;
  const next = applyBrandingText(source);
  rawTextNodeMemory.set(node, { raw: source, applied: next });
  if (next !== v) node.nodeValue = next;
}

function fixElementAttrs(el: Element): void {
  if (skipped(el)) return;
  let map = rawAttrMemory.get(el);
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v) continue;
    const mem = map?.get(a);
    const source = mem && mem.applied === v ? mem.raw : v;
    const next = applyBrandingText(source);
    if (!map) {
      map = new Map();
      rawAttrMemory.set(el, map);
    }
    map.set(a, { raw: source, applied: next });
    if (next !== v) el.setAttribute(a, next);
  }
}

function fixTree(root: Node): void {
  if (root.nodeType === Node.TEXT_NODE) {
    fixTextNode(root as Text);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  if (skipped(el)) return;
  fixElementAttrs(el);
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) fixTextNode(n as Text);
    else fixElementAttrs(n as Element);
  }
}

let observer: MutationObserver | null = null;
let usingCustomExternalRules = false;

/** 앱 시작 시 1회 호출 */
export function installBrandingTextGuard(root: HTMLElement = document.body): void {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
  if (!compiled.length && !usingCustomExternalRules) setBrandingTextRules(buildDefaultBrandingRules());
  observer?.disconnect();
  fixTree(root);
  document.title = applyBrandingText(document.title);
  observer = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'characterData') fixTextNode(r.target as Text);
      else if (r.type === 'attributes') fixElementAttrs(r.target as Element);
      else r.addedNodes.forEach(fixTree);
    }
  });
  observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

/** 커스텀 패치·에디터 구단명 적용·해제 후 규칙을 다시 만들고 화면 전체를 다시 검사 */
export function refreshBrandingTextGuard(rules?: BrandingTextRule[]): void {
  usingCustomExternalRules = rules !== undefined;
  setBrandingTextRules(rules ?? buildDefaultBrandingRules());
  if (typeof document !== 'undefined' && document.body) {
    fixTree(document.body);
    document.title = applyBrandingText(document.title);
  }
}

/** 에디터 구단명 변경 시 기본 브랜딩 가드 규칙을 최신 구단명에 맞춰 즉시 재동기화 */
export function syncBrandingGuardWithActiveTeams(): void {
  if (usingCustomExternalRules) return;
  setBrandingTextRules(buildDefaultBrandingRules());
  if (typeof document !== 'undefined' && document.body) {
    fixTree(document.body);
  }
}
