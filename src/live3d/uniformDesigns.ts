/**
 * 3D 중계 — 모듈형 선수 모델용 유니폼 디자인 (구단별 홈·원정 · 직접 제작)
 *
 * 그림 파일이 아니라 색·무늬·글자 값만 적어 두고 화면에서 바로 그린다(scene/uniformMaterial.ts).
 * → 확대해도 흐려지지 않고, 신생 구단도 창단 색만으로 같은 품질의 유니폼을 입는다.
 */
import type { UniformLettering } from './assetRegistry';

export interface UniformDesign {
  /** 상의 바탕 */
  shirt: string;
  /** 소매 (상의와 다르면 래글런 배색) */
  sleeve: string;
  /** 하의 바탕 */
  pants: string;
  /** 가는 세로 줄무늬 (없으면 null) */
  pin: string | null;
  /** 옷깃·소매 끝·바지 옆줄: 큰 선, 보조 선 */
  trim: string;
  trim2: string;
  /** 소매 끝 줄: 0 없음 · 1 한 줄 · 2 두 줄 */
  cuff: 0 | 1 | 2;
  /** 앞단추 양옆 파이핑 */
  piping: boolean;
  /** 바지 옆줄 */
  pantStripe: boolean;
  /** 속티·벨트·신발 */
  under: string;
  belt: string;
  shoe: string;
  /** 모자 몸통·챙·로고 글자 */
  cap: string;
  bill: string;
  capMark: { text: string; fill: string; stroke: string };
  /** 가슴 글자 (심판 = null) */
  word: { text: string; fill: string; stroke: string; style: 'block' | 'arch' | 'script' } | null;
  /** 등 이름·번호, 앞 번호 */
  number: UniformLettering;
}

type Base = Pick<UniformDesign, 'shirt' | 'trim' | 'trim2' | 'cap' | 'number' | 'word' | 'capMark'> & Partial<UniformDesign>;
const make = (d: Base): UniformDesign => ({
  sleeve: d.shirt,
  pants: '#f3f4f6',
  pin: null,
  cuff: 1,
  piping: false,
  pantStripe: true,
  under: d.trim,
  belt: d.trim,
  shoe: d.trim,
  bill: d.cap,
  ...d,
});
const WHITE = '#f4f5f7';
const GREY = '#c3c7cd';
const word = (text: string, fill: string, stroke: string, style: 'block' | 'arch' | 'script' = 'block') => ({ text, fill, stroke, style });
const mark = (text: string, fill: string, stroke: string) => ({ text, fill, stroke });

const DESIGNS: Record<string, { home: UniformDesign; away: UniformDesign }> = {
  // 서울 듀오스 — 검은 핀스트라이프 / 검정 원정
  LG: {
    home: make({ shirt: WHITE, pin: '#2a2a2e', trim: '#8e1b2e', trim2: '#151515', cuff: 2, under: '#151515', belt: '#151515', shoe: '#151515', cap: '#151515', bill: '#8e1b2e', capMark: mark('D', '#ffffff', '#8e1b2e'), word: word('Duos', '#8e1b2e', '#151515', 'script'), number: { fill: '#151515', stroke: '#8e1b2e' } }),
    away: make({ shirt: '#1a1a1d', pants: GREY, trim: '#8e1b2e', trim2: '#e3c9a8', cuff: 2, piping: true, under: '#8e1b2e', belt: '#151515', shoe: '#151515', cap: '#151515', bill: '#8e1b2e', capMark: mark('D', '#ffffff', '#8e1b2e'), word: word('SEOUL', '#ffffff', '#8e1b2e'), number: { fill: '#ffffff', stroke: '#8e1b2e' } }),
  },
  // 대전 호크스 — 주황 파이핑 / 주황 원정
  한화: {
    home: make({ shirt: WHITE, trim: '#f26a1b', trim2: '#1f1a17', cuff: 2, piping: true, under: '#1f1a17', belt: '#1f1a17', shoe: '#1f1a17', cap: '#1f1a17', bill: '#f26a1b', capMark: mark('H', '#f26a1b', '#ffffff'), word: word('HAWKS', '#f26a1b', '#1f1a17', 'arch'), number: { fill: '#f26a1b', stroke: '#1f1a17' } }),
    away: make({ shirt: '#ea6112', trim: '#1f1a17', trim2: '#ffffff', cuff: 2, piping: true, cap: '#1f1a17', bill: '#f26a1b', capMark: mark('H', '#f26a1b', '#ffffff'), word: word('DAEJEON', '#ffffff', '#1f1a17'), number: { fill: '#ffffff', stroke: '#1f1a17' } }),
  },
  // 인천 익스플로러스 — 빨간 소매 래글런 / 남색 원정
  SSG: {
    home: make({ shirt: WHITE, sleeve: '#c8102e', trim: '#c8102e', trim2: '#13254d', cap: '#c8102e', bill: '#13254d', under: '#c8102e', belt: '#13254d', shoe: '#c8102e', capMark: mark('E', '#ffffff', '#13254d'), word: word('EXPLORERS', '#c8102e', '#13254d', 'arch'), number: { fill: '#c8102e', stroke: '#13254d' } }),
    away: make({ shirt: '#152a57', pants: GREY, trim: '#c8102e', trim2: '#f2c14e', cuff: 2, cap: '#13254d', bill: '#c8102e', belt: '#13254d', capMark: mark('E', '#ffffff', '#c8102e'), word: word('INCHEON', '#ffffff', '#c8102e'), number: { fill: '#ffffff', stroke: '#c8102e' } }),
  },
  // 대구 레오스 — 파랑 두 줄 / 파랑 원정
  삼성: {
    home: make({ shirt: WHITE, trim: '#1c4fa8', trim2: '#9cc1ff', cuff: 2, piping: true, cap: '#1c4fa8', capMark: mark('L', '#ffffff', '#0b2350'), word: word('Leos', '#1c4fa8', '#0b2350', 'script'), number: { fill: '#1c4fa8', stroke: '#0b2350' } }),
    away: make({ shirt: '#1c4fa8', pants: '#d5d9df', trim: '#0b2350', trim2: '#ffffff', cuff: 2, cap: '#1c4fa8', bill: '#0b2350', capMark: mark('L', '#ffffff', '#0b2350'), word: word('DAEGU', '#ffffff', '#0b2350'), number: { fill: '#ffffff', stroke: '#0b2350' } }),
  },
  // 창원 랩터스 — 남색·금색 두 줄 (외국인 전용 모델 유니폼과 같은 배색)
  NC: {
    home: make({ shirt: WHITE, trim: '#13254d', trim2: '#c9a86a', cuff: 2, cap: '#13254d', capMark: mark('R', '#c9a86a', '#0a1430'), word: word('RAPTORS', '#13254d', '#c9a86a', 'arch'), number: { fill: '#1d2d5c', stroke: '#c7a86a' } }),
    away: make({ shirt: '#16294f', pants: GREY, trim: '#c9a86a', trim2: '#0a1430', piping: true, under: '#0a1430', belt: '#0a1430', shoe: '#0a1430', cap: '#13254d', bill: '#c9a86a', capMark: mark('R', '#c9a86a', '#0a1430'), word: word('CHANGWON', '#d8bb7c', '#0a1430'), number: { fill: '#d8bb7c', stroke: '#0a1430' } }),
  },
  // 수원 소서러스 — 검정·보라
  KT: {
    home: make({ shirt: WHITE, pin: '#a08fc4', trim: '#1a1a1a', trim2: '#7b4fc9', cuff: 2, cap: '#1a1a1a', bill: '#7b4fc9', capMark: mark('S', '#ffffff', '#7b4fc9'), word: word('SORCERERS', '#1a1a1a', '#7b4fc9', 'arch'), number: { fill: '#1a1a1a', stroke: '#7b4fc9' } }),
    away: make({ shirt: '#1f1f22', sleeve: '#6a41b4', trim: '#7b4fc9', trim2: '#ffffff', under: '#1a1a1a', belt: '#1a1a1a', shoe: '#1a1a1a', cap: '#1a1a1a', bill: '#7b4fc9', capMark: mark('S', '#ffffff', '#7b4fc9'), word: word('SUWON', '#ffffff', '#7b4fc9'), number: { fill: '#ffffff', stroke: '#7b4fc9' } }),
  },
  // 부산 타이탄즈 — 남색·빨강 / 바다색 원정
  롯데: {
    home: make({ shirt: '#f6f2e7', pants: '#f6f2e7', trim: '#13254d', trim2: '#c8102e', cuff: 2, piping: true, cap: '#13254d', bill: '#c8102e', capMark: mark('T', '#ffffff', '#c8102e'), word: word('Titans', '#c8102e', '#13254d', 'script'), number: { fill: '#13254d', stroke: '#c8102e' } }),
    away: make({ shirt: '#8fbbe0', trim: '#13254d', trim2: '#c8102e', cuff: 2, cap: '#13254d', bill: '#c8102e', capMark: mark('T', '#ffffff', '#c8102e'), word: word('BUSAN', '#13254d', '#ffffff'), number: { fill: '#13254d', stroke: '#ffffff' } }),
  },
  // 광주 팬서스 — 빨강·검정
  KIA: {
    home: make({ shirt: WHITE, trim: '#c8102e', trim2: '#111111', cuff: 2, under: '#c8102e', belt: '#111111', shoe: '#c8102e', cap: '#c8102e', bill: '#111111', capMark: mark('P', '#ffffff', '#111111'), word: word('PANTHERS', '#c8102e', '#111111', 'arch'), number: { fill: '#c8102e', stroke: '#111111' } }),
    away: make({ shirt: '#c8102e', trim: '#111111', trim2: '#f2f2f2', cuff: 2, piping: true, cap: '#111111', bill: '#c8102e', capMark: mark('P', '#ff2b45', '#ffffff'), word: word('GWANGJU', '#ffffff', '#111111'), number: { fill: '#ffffff', stroke: '#111111' } }),
  },
  // 서울 그리즐리스 — 남색 소매 래글런 / 남색 원정
  두산: {
    home: make({ shirt: WHITE, sleeve: '#16244a', trim: '#16244a', trim2: '#c8102e', cuff: 2, cap: '#16244a', bill: '#c8102e', capMark: mark('G', '#ffffff', '#c8102e'), word: word('GRIZZLIES', '#16244a', '#c8102e', 'arch'), number: { fill: '#16244a', stroke: '#c8102e' } }),
    away: make({ shirt: '#16244a', pants: '#d5d9df', trim: '#c8102e', trim2: '#ffffff', cuff: 2, piping: true, under: '#c8102e', belt: '#0b1226', shoe: '#0b1226', cap: '#16244a', bill: '#c8102e', capMark: mark('G', '#ffffff', '#c8102e'), word: word('SEOUL', '#ffffff', '#c8102e', 'arch'), number: { fill: '#ffffff', stroke: '#c8102e' } }),
  },
  // 서울 가디언즈 — 버건디 핀스트라이프 / 버건디 원정
  키움: {
    home: make({ shirt: WHITE, pin: '#b98592', trim: '#7a1f33', trim2: '#d9b38c', cuff: 2, cap: '#7a1f33', capMark: mark('G', '#d9b38c', '#3e0e1a'), word: word('Guardians', '#7a1f33', '#d9b38c', 'script'), number: { fill: '#7a1f33', stroke: '#d9b38c' } }),
    away: make({ shirt: '#7a1f33', pants: GREY, trim: '#d9b38c', trim2: '#3e0e1a', piping: true, under: '#3e0e1a', belt: '#3e0e1a', shoe: '#3e0e1a', cap: '#3e0e1a', bill: '#7a1f33', capMark: mark('G', '#d9b38c', '#3e0e1a'), word: word('SEOUL', '#f1dcc4', '#3e0e1a'), number: { fill: '#f1dcc4', stroke: '#3e0e1a' } }),
  },
};

export const UMPIRE_DESIGN: UniformDesign = make({
  shirt: '#1c2436', pants: '#3b3f47', trim: '#0d1220', trim2: '#0d1220', cuff: 0, pantStripe: false, cap: '#141a28', capMark: mark('', '#ffffff', '#000000'), word: null, number: { fill: '#ffffff', stroke: '#000000' },
});

const luminance = (hex: string): number => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  if (!Number.isFinite(n)) return 0;
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};
const isHex = (c: string) => /^#[0-9a-f]{6}$/i.test(c);

/** 구단 디자인 (전용 디자인이 없는 신생 구단은 창단 색으로 만듦) */
export function uniformDesignFor(o: { teamId: string; isHome: boolean; shortName: string; primary: string; secondary: string; customName: boolean }): UniformDesign {
  const d = DESIGNS[o.teamId]?.[o.isHome ? 'home' : 'away'];
  // 구단명을 바꾼 경우(에디터·로스터 패치): 가슴 글자를 바꾼 이름으로, 옛 이름 머리글자는 모자에서 뺌
  if (d) return o.customName && d.word ? { ...d, word: { ...d.word, text: o.shortName, style: 'block' }, capMark: { ...d.capMark, text: Array.from(o.shortName)[0] ?? '' } } : d;
  const p = isHex(o.primary) ? o.primary : '#1b2a4a';
  const s = isHex(o.secondary) ? o.secondary : '#0f172a';
  const onP = luminance(p) > 0.55 ? '#14181f' : '#ffffff';
  const capMark = mark(Array.from(o.shortName)[0] ?? '', onP, s);
  // 흰 바탕에서 안 보이는 밝은 대표색이면 보조색을 글자에 사용
  const ink = luminance(p) > 0.72 ? s : p;
  return o.isHome
    ? make({ shirt: WHITE, trim: p, trim2: s, cuff: 2, piping: true, cap: p, bill: s, capMark, word: word(o.shortName, ink, ink === s ? p : s), number: { fill: ink, stroke: ink === s ? p : s } })
    : make({ shirt: p, pants: GREY, trim: s, trim2: '#ffffff', cuff: 2, cap: s, bill: p, capMark: mark(capMark.text, luminance(s) > 0.55 ? '#14181f' : '#ffffff', p), word: word(o.shortName, onP, s), number: { fill: onP, stroke: s } });
}

export function hasUniformDesign(teamId: string): boolean {
  return Boolean(DESIGNS[teamId]);
}
