/**
 * 로스터 패치용 해외 구단(APB · JPB) 이름·약자·색상·로고 오버라이드
 * - 엔진·세이브에는 항상 기본 가상 구단명이 저장되고, 이 값은 화면 표시에만 쓰입니다.
 *   (이름: brandingTextGuard가 화면 글자를 치환 / 로고·약자·색상: MlbTeamLogo가 조회)
 * - 구단 키는 기본 가상 구단의 영문명(OverseasClubMeta.englishName)입니다.
 */
import { APB_TEAM_META, JPB_TEAM_META, OverseasClubMeta } from '../data/overseasLeagueBranding';

export interface OverseasClubOverride {
  /** 한글 표시 이름 */
  name?: string;
  /** 영문 표시 이름 (없으면 name 사용) */
  englishName?: string;
  /** 기본 엠블럼 안에 들어가는 약자 */
  abbr?: string;
  primaryColor?: string;
  secondaryColor?: string;
}

export type OverseasClubOverrideMap = Record<string, OverseasClubOverride>;
/** 구단 키 -> 이미지 Data URL */
export type OverseasClubLogoMap = Record<string, string>;

export interface OverseasClubTextPass {
  /** 캡처 그룹 1개: split 시 홀수 칸이 해외 구단명 */
  re: RegExp;
  map: Map<string, string>;
}

const ALL_CLUBS: OverseasClubMeta[] = [...Object.values(APB_TEAM_META), ...Object.values(JPB_TEAM_META)];
const CLUB_BY_KEY = new Map(ALL_CLUBS.map((m) => [m.englishName, m]));

function normKey(raw: string): string {
  return raw.normalize('NFC').toLowerCase().replace(/[\s._-]+/g, '');
}

/** 정식 이름·약자가 별칭보다 우선 */
const CLUB_KEY_LOOKUP: Map<string, string> = (() => {
  const map = new Map<string, string>();
  const add = (raw: string, m: OverseasClubMeta) => {
    const k = normKey(raw);
    if (k && !map.has(k)) map.set(k, m.englishName);
  };
  for (const m of ALL_CLUBS) for (const s of [m.englishName, m.koreanName, m.abbr]) add(s, m);
  for (const m of ALL_CLUBS) for (const s of m.aliases ?? []) add(s, m);
  return map;
})();

/** 구단명(한글·영문)·약자·별칭 -> 구단 키. 정확히 일치할 때만 인정 */
export function resolveOverseasClubKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  return CLUB_KEY_LOOKUP.get(normKey(raw)) ?? null;
}

const LEAGUE_DIR = '(?:overseas|mlb|npb|apb|jpb|해외)';
const OVERSEAS_LOGO_PATH_RE = new RegExp(
  `(?:^|/)(?:logos?/(?:.*/)?${LEAGUE_DIR}(?:[ _-]?구단)?|${LEAGUE_DIR}(?:[ _-]?구단)?[ _-]?(?:logos?|로고))/(?:.*/)?[^/]+$`,
  'i'
);

/** logos/overseas/* · logos/mlb/* · logos/npb/* · overseas_logos/* */
export function isOverseasClubLogoPath(entryPath: string): boolean {
  return OVERSEAS_LOGO_PATH_RE.test(entryPath.normalize('NFC').replace(/\\/g, '/'));
}

/** overseas_clubs.json · mlb_teams.csv · 해외구단.json 등 (해외파 선수 파일 overseas.json과 구분) */
export function isOverseasClubDataFile(baseName: string): boolean {
  return /^(?:(?:overseas|mlb|npb|apb|jpb)[ _-]?(?:clubs?|teams?)|해외[ _-]?구단)\.(?:json|csv)$/i.test(
    baseName.normalize('NFC')
  );
}

function pickText(...vals: unknown[]): string | undefined {
  for (const v of vals) if (typeof v === 'string' && v.trim()) return v.normalize('NFC').trim();
  return undefined;
}

function pickColor(...vals: unknown[]): string | undefined {
  const v = pickText(...vals);
  return v && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? v : undefined;
}

function toOverride(key: string, rec: Record<string, unknown>): OverseasClubOverride | null {
  const base = CLUB_BY_KEY.get(key)!;
  const full: OverseasClubOverride = {
    name: pickText(rec.name, rec.koreanName, rec.clubName, rec['이름'], rec['구단명']),
    englishName: pickText(rec.englishName, rec.enName, rec['영문명']),
    abbr: pickText(rec.abbr, rec.shortName, rec['약자'])?.slice(0, 4),
    primaryColor: pickColor(rec.primaryColor, rec.primary, rec.color),
    secondaryColor: pickColor(rec.secondaryColor, rec.secondary),
  };
  // 기본값과 같은 항목은 변경으로 치지 않음 (샘플 파일을 일부만 고쳐 쓰는 경우)
  const defaults: OverseasClubOverride = {
    name: base.koreanName,
    englishName: base.englishName,
    abbr: base.abbr,
    primaryColor: base.primaryColor,
    secondaryColor: base.secondaryColor,
  };
  const out: OverseasClubOverride = {};
  for (const f of Object.keys(full) as (keyof OverseasClubOverride)[]) {
    if (full[f] && full[f] !== defaults[f]) out[f] = full[f];
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * 지원 형태
 *  - { "디트로이트 모터스": "새 이름" }
 *  - { "DTM": { "name": "새 이름", "englishName": "...", "abbr": "...", "primaryColor": "#..." } }
 *  - { "MLB": { ... }, "NPB": { ... } } / { "clubs": { ... } }
 *  - [ { "club": "DTM", "name": "새 이름" } ] (CSV 행도 같은 형태)
 */
export function parseOverseasClubOverrides(parsed: unknown): OverseasClubOverrideMap {
  const out: OverseasClubOverrideMap = {};
  const put = (key: string, rec: Record<string, unknown>) => {
    const ov = toOverride(key, rec);
    if (ov) out[key] = { ...(out[key] ?? {}), ...ov };
  };
  const visit = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) {
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const key = resolveOverseasClubKey(
          pickText(rec.club, rec.clubId, rec.id, rec.team, rec.matchName, rec['기존이름'], rec['구단'])
        );
        if (key) put(key, rec);
      }
      return;
    }
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
      const key = resolveOverseasClubKey(k);
      if (key) {
        if (typeof v === 'string') put(key, { name: v });
        else if (v && typeof v === 'object') put(key, v as Record<string, unknown>);
      } else if (/^(?:clubs|teams|overseasClubs|mlb|npb|apb|jpb)$/i.test(k)) {
        visit(v);
      }
    }
  };
  visit(parsed);
  return out;
}

export function mergeOverseasClubOverrides(
  base?: OverseasClubOverrideMap,
  incoming?: OverseasClubOverrideMap
): OverseasClubOverrideMap {
  const out: OverseasClubOverrideMap = { ...(base ?? {}) };
  for (const [k, v] of Object.entries(incoming ?? {})) out[k] = { ...(out[k] ?? {}), ...v };
  return out;
}

/** 샘플 패치용: 바꿀 수 있는 해외 구단 전체 목록과 현재 값 */
export function buildOverseasClubTemplate(): Record<'MLB' | 'NPB', Record<string, OverseasClubOverride>> {
  const toRows = (metas: OverseasClubMeta[]) =>
    Object.fromEntries(
      metas.map((m) => [
        m.koreanName,
        {
          name: m.koreanName,
          englishName: m.englishName,
          abbr: m.abbr,
          primaryColor: m.primaryColor,
          secondaryColor: m.secondaryColor,
        },
      ])
    );
  return { MLB: toRows(Object.values(APB_TEAM_META)), NPB: toRows(Object.values(JPB_TEAM_META)) };
}

let activeOverrides: OverseasClubOverrideMap = {};
let activeLogos: OverseasClubLogoMap = {};
let keyByCustomName = new Map<string, string>();
let textPass: OverseasClubTextPass | null = null;
let version = 0;
const listeners = new Set<() => void>();

function buildTextPass(overrides: OverseasClubOverrideMap): OverseasClubTextPass | null {
  const map = new Map<string, string>();
  const customNames: string[] = [];
  for (const [key, ov] of Object.entries(overrides)) {
    const base = CLUB_BY_KEY.get(key);
    if (!base) continue;
    const ko = ov.name;
    const en = ov.englishName ?? ov.name;
    if (ko) map.set(base.koreanName, ko);
    if (en) map.set(base.englishName, en);
    for (const s of [ko, en]) if (s && s.length >= 2) customNames.push(s);
  }
  if (map.size === 0) return null;
  // 바뀐 이름 자체도 토큰으로 등록해 국내 구단명 치환 규칙('타이거즈' 등)이 건드리지 못하게 함
  for (const s of customNames) if (!map.has(s)) map.set(s, s);
  const toPattern = (s: string) =>
    `${/^[A-Za-z0-9]/.test(s) ? '(?<![A-Za-z0-9])' : ''}${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${
      /[A-Za-z0-9]$/.test(s) ? '(?![A-Za-z0-9])' : ''
    }`;
  const body = [...map.keys()].sort((a, b) => b.length - a.length).map(toPattern).join('|');
  return { re: new RegExp(`(${body})`), map };
}

export function setActiveCustomOverseasClubs(
  overrides?: OverseasClubOverrideMap | null,
  logos?: OverseasClubLogoMap | null
): void {
  const next = overrides ?? {};
  const nextLogos = logos ?? {};
  if (
    Object.keys(next).length + Object.keys(nextLogos).length === 0 &&
    Object.keys(activeOverrides).length + Object.keys(activeLogos).length === 0
  ) {
    return;
  }
  activeOverrides = next;
  activeLogos = nextLogos;
  keyByCustomName = new Map();
  for (const [key, ov] of Object.entries(next)) {
    for (const s of [ov.name, ov.englishName]) if (s) keyByCustomName.set(normKey(s), key);
  }
  textPass = buildTextPass(next);
  version += 1;
  for (const fn of listeners) fn();
}

export function subscribeCustomOverseasClubs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getCustomOverseasClubsVersion(): number {
  return version;
}

export function getOverseasClubTextPass(): OverseasClubTextPass | null {
  return textPass;
}

/** 패치로 바꾼 이름이 그대로 넘어온 경우 원래 구단 키로 되돌림 */
export function resolveCustomOverseasClubName(name: string): string | null {
  if (CLUB_BY_KEY.has(name.trim())) return null;
  return keyByCustomName.get(normKey(name)) ?? null;
}

/** 엠블럼 약자·색상 오버라이드 적용 (이름은 화면 글자 치환 단계에서 바뀌므로 그대로 둠) */
export function applyOverseasClubVisualOverride(meta: OverseasClubMeta): OverseasClubMeta {
  const ov = activeOverrides[meta.englishName];
  if (!ov) return meta;
  return {
    ...meta,
    abbr: ov.abbr ?? meta.abbr,
    primaryColor: ov.primaryColor ?? meta.primaryColor,
    secondaryColor: ov.secondaryColor ?? meta.secondaryColor,
  };
}

export function getCustomOverseasClubLogo(clubKey: string): string | undefined {
  return activeLogos[clubKey];
}
