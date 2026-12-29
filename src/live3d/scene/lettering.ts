/**
 * 3D 중계 — 유니폼 자수 글자 (등 이름·등번호)
 *
 * 사용자 제공 자수 패치 이미지(숫자 0~9 · 한글 25음절)를 글자별로 나눠 둔 아틀라스를 쓴다.
 * 아틀라스에 없는 한글은 자모를 같은 굵기의 각진 블록 획으로 조합하고, 영문은 굵은 블록체로 그린 뒤
 * 같은 자수 처리(테두리 실·박음질·천 결)를 거친다.
 *
 * 결과 텍스처 채널: R = 테두리 실, G·B = 자수 표면 기울기(법선), A = 글자 덮음.
 * 색은 넣지 않는다 → 본체·테두리 색은 셰이더 값으로 정해 홈·원정·이적 때 텍스처를 다시 만들지 않는다.
 */
import * as THREE from 'three';
import { resolvePublicAssetUrl } from '../../utils/assetUrl';

const NUM_URL = '/live3d/uniforms/lettering_num.webp';
const HAN_URL = '/live3d/uniforms/lettering_han.webp';
/** 아틀라스 칸 (글자는 칸 가운데, 높이는 모두 같게 맞춰 둠) */
const NUM = { cw: 264, ch: 336, h: 320, chars: '0123456789', w: [216, 156, 217.5, 219.3, 228.6, 220.8, 219.3, 219.6, 217.5, 219.3] };
const HAN = {
  cw: 204,
  ch: 204,
  h: 192,
  chars: '김이박최정강조윤장임권민규현준우성진수영지호원재태',
  w: [177.2, 176.2, 181, 178.2, 173.6, 192, 191, 179.1, 192, 171, 184.5, 177.8, 189.1, 181.7, 196, 190.1, 184.4, 186.3, 190.1, 179.6, 188.1, 194.9, 183.5, 196, 184.4],
};
const COLS = 5;

/** 글자 1개: 캔버스 (빨강 = 테두리, 초록 = 높이, 알파 = 덮음) */
export interface Glyph {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
}

const glyphs = new Map<string, Glyph>();
let atlas: Promise<boolean> | null = null;

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext('2d', { willReadFrequently: true })!];
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const el = new Image();
    el.onload = () => res(el);
    el.onerror = () => rej(new Error(url));
    el.src = resolvePublicAssetUrl(url);
  });
}

/** 세로로 쌓은 세 장(덮음·테두리·높이)을 글자별 캔버스로 */
function slice(img: HTMLImageElement, a: { cw: number; ch: number; h: number; chars: string; w: number[] }): void {
  const chars = Array.from(a.chars);
  const plane = a.ch * Math.ceil(chars.length / COLS);
  chars.forEach((c, i) => {
    const w = Math.ceil(a.w[i]) + 4;
    const h = a.h + 4;
    const x = (i % COLS) * a.cw + (a.cw - w) / 2;
    const y = Math.floor(i / COLS) * a.ch + (a.ch - h) / 2;
    const [cv, g] = makeCanvas(w, h);
    const read = (k: number) => {
      g.clearRect(0, 0, w, h);
      g.drawImage(img, x, y + plane * k, w, h, 0, 0, w, h);
      return g.getImageData(0, 0, w, h).data;
    };
    const cov = read(0);
    const edge = read(1);
    const hgt = read(2);
    const out = g.createImageData(w, h);
    for (let p = 0; p < out.data.length; p += 4) {
      out.data[p] = edge[p];
      out.data[p + 1] = hgt[p];
      out.data[p + 2] = 0;
      out.data[p + 3] = cov[p] < 10 ? 0 : cov[p];
    }
    g.clearRect(0, 0, w, h);
    g.putImageData(out, 0, 0);
    glyphs.set(c, { canvas: cv, w, h });
  });
}

/** 아틀라스를 한 번만 불러 모든 선수가 함께 쓴다 (못 불러오면 false → 만든 글자만 사용) */
export function loadLetterAtlas(): Promise<boolean> {
  atlas ??= Promise.all([loadImage(NUM_URL).then((i) => slice(i, NUM)), loadImage(HAN_URL).then((i) => slice(i, HAN))])
    .then(() => true)
    .catch(() => false);
  return atlas;
}

// ─────────────────────────── 아틀라스에 없는 글자 ───────────────────────────

const S = 192; // 만든 한글 한 칸 크기 (아틀라스 한글 높이와 같음)
type Pt = [number, number];
type Piece = (g: CanvasRenderingContext2D) => void;

const CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const JUNG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
const JONG = ['', 'ㄱ', 'ㄲ', 'ㄱㅅ', 'ㄴ', 'ㄴㅈ', 'ㄴㅎ', 'ㄷ', 'ㄹ', 'ㄹㄱ', 'ㄹㅁ', 'ㄹㅂ', 'ㄹㅅ', 'ㄹㅌ', 'ㄹㅍ', 'ㄹㅎ', 'ㅁ', 'ㅂ', 'ㅂㅅ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const DOUBLE: Record<string, string> = { ㄲ: 'ㄱㄱ', ㄸ: 'ㄷㄷ', ㅃ: 'ㅂㅂ', ㅆ: 'ㅅㅅ', ㅉ: 'ㅈㅈ' };

export function decomposeHangul(ch: string): [string, string, string] | null {
  const n = ch.charCodeAt(0) - 0xac00;
  if (n < 0 || n > 11171) return null;
  return [CHO[Math.floor(n / 588)], JUNG[Math.floor((n % 588) / 28)], JONG[n % 28]];
}

const poly = (g: CanvasRenderingContext2D, pts: Pt[]) => {
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
};
const rect = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => g.rect(x, y, w, h);

/** 자음 1개를 상자(x,y,w,h) 안에 각진 획으로 */
function consonant(c: string, x: number, y: number, w: number, h: number): Piece[] {
  const pair = DOUBLE[c] ?? (c.length === 2 ? c : null);
  if (pair) {
    const hw = w / 2 - 1;
    return [...consonant(pair[0], x, y, hw, h), ...consonant(pair[1], x + w - hw, y, hw, h)];
  }
  const tv = Math.min(44, w * 0.33);
  const th = Math.min(40, h * 0.34);
  const fill = (draw: (g: CanvasRenderingContext2D) => void): Piece => (g) => {
    g.beginPath();
    draw(g);
    g.fill('nonzero');
  };
  /** 팔각 고리 (이응) */
  const ring = (rx: number, ry: number, rw: number, rh: number): Piece => (g) => {
    const oct = (x0: number, y0: number, a: number, b: number, k: number): Pt[] => [
      [x0 + k, y0], [x0 + a - k, y0], [x0 + a, y0 + k], [x0 + a, y0 + b - k], [x0 + a - k, y0 + b], [x0 + k, y0 + b], [x0, y0 + b - k], [x0, y0 + k],
    ];
    const t = Math.min(44, rw * 0.33);
    const u = Math.min(40, rh * 0.36);
    g.beginPath();
    poly(g, oct(rx, ry, rw, rh, Math.min(rw, rh) * 0.27));
    poly(g, oct(rx + t, ry + u, rw - 2 * t, rh - 2 * u, Math.min(rw - 2 * t, rh - 2 * u) * 0.22));
    g.fill('evenodd');
  };
  /** 시옷 다리 (꼭대기 가운데 → 양 아래) */
  const legs = (g: CanvasRenderingContext2D, top: number, bottom: number) => {
    const cx = x + w / 2;
    const t = Math.min(23, w * 0.15);
    const bh = bottom - top;
    const drop = Math.min(bh * 0.42, 34);
    poly(g, [
      [cx - t, top], [cx + t, top], [cx + t, top + bh * 0.22], [x + w, bottom - drop], [x + w - drop * 0.62, bottom],
      [cx, top + bh * 0.62], [x + drop * 0.62, bottom], [x, bottom - drop], [cx - t, top + bh * 0.22],
    ]);
  };
  switch (c) {
    case 'ㄱ':
    case 'ㅋ':
      return [
        fill((g) => {
          rect(g, x, y, w, th);
          rect(g, x + w - tv, y, tv, h);
          if (c === 'ㅋ') rect(g, x, y + (h - th * 0.7) * 0.5, w - 1, th * 0.75);
        }),
      ];
    case 'ㄴ':
      return [fill((g) => (rect(g, x, y, tv, h), rect(g, x, y + h - th, w, th)))];
    case 'ㄷ':
    case 'ㅌ': {
      const t = c === 'ㅌ' ? Math.min(th, h * 0.24) : th;
      return [
        fill((g) => {
          rect(g, x, y, w, t);
          rect(g, x, y, tv, h);
          rect(g, x, y + h - t, w, t);
          if (c === 'ㅌ') rect(g, x, y + (h - t) / 2, w * 0.94, t);
        }),
      ];
    }
    case 'ㄹ': {
      const t = Math.min(34, h * 0.23);
      const m = y + (h - t) / 2;
      return [
        fill((g) => {
          rect(g, x, y, w, t);
          rect(g, x + w - tv, y, tv, m + t - y);
          rect(g, x, m, w, t);
          rect(g, x, m, tv, y + h - m);
          rect(g, x, y + h - t, w, t);
        }),
      ];
    }
    case 'ㅁ':
      return [
        (g) => {
          g.beginPath();
          rect(g, x, y, w, h);
          rect(g, x + tv, y + th, w - 2 * tv, h - 2 * th);
          g.fill('evenodd');
        },
      ];
    case 'ㅂ': {
      const t = Math.min(36, h * 0.27);
      return [fill((g) => (rect(g, x, y, tv, h), rect(g, x + w - tv, y, tv, h), rect(g, x, y + h * 0.36, w, t), rect(g, x, y + h - t, w, t)))];
    }
    case 'ㅅ':
      return [fill((g) => legs(g, y, y + h))];
    case 'ㅈ':
      return [fill((g) => (rect(g, x + w * 0.04, y, w * 0.92, Math.min(38, h * 0.3)), legs(g, y + Math.min(20, h * 0.16), y + h)))];
    case 'ㅊ': {
      const tick = h * 0.15;
      return [
        fill((g) => {
          rect(g, x + w / 2 - tv * 0.55, y, tv * 1.1, tick + 4);
          rect(g, x + w * 0.04, y + tick, w * 0.92, Math.min(34, h * 0.25));
          legs(g, y + tick + h * 0.12, y + h);
        }),
      ];
    }
    case 'ㅍ': {
      const t = Math.min(36, h * 0.3);
      return [fill((g) => (rect(g, x, y, w, t), rect(g, x, y + h - t, w, t), rect(g, x + w * 0.17, y, tv * 0.85, h), rect(g, x + w * 0.83 - tv * 0.85, y, tv * 0.85, h)))];
    }
    case 'ㅎ': {
      const tick = h * 0.13;
      const bar = Math.min(34, h * 0.22);
      return [
        fill((g) => (rect(g, x + w / 2 - tv * 0.55, y, tv * 1.1, tick + 3), rect(g, x, y + tick, w, bar))),
        ring(x + w * 0.05, y + tick + bar, w * 0.9, h - tick - bar),
      ];
    }
    default:
      return [ring(x, y, w, h)];
  }
}

const VERTICAL_W: Record<string, number> = { ㅣ: 46, ㅏ: 66, ㅑ: 66, ㅓ: 66, ㅕ: 66, ㅐ: 86, ㅒ: 88, ㅔ: 88, ㅖ: 88 };

/** 세로 모음 (오른쪽 끝 정렬) */
function verticalVowel(v: string, x: number, y: number, w: number, h: number): Piece[] {
  const box = (draw: (g: CanvasRenderingContext2D) => void): Piece => (g) => {
    g.beginPath();
    draw(g);
    g.fill('nonzero');
  };
  const tick = Math.min(30, h * 0.2);
  const one = [y + h * 0.5 - tick / 2];
  const two = [y + h * 0.32 - tick / 2, y + h * 0.66 - tick / 2];
  const bar = 44;
  if (v === 'ㅣ') return [box((g) => rect(g, x + w - bar, y, bar, h))];
  if (v === 'ㅏ' || v === 'ㅑ') return [box((g) => (rect(g, x, y, bar, h), (v === 'ㅏ' ? one : two).forEach((t) => rect(g, x, t, w, tick))))];
  if (v === 'ㅓ' || v === 'ㅕ') return [box((g) => (rect(g, x + w - bar, y, bar, h), (v === 'ㅓ' ? one : two).forEach((t) => rect(g, x, t, w, tick))))];
  const b = 33;
  if (v === 'ㅐ' || v === 'ㅒ') return [box((g) => (rect(g, x, y, b, h), rect(g, x + w - b, y, b, h), (v === 'ㅐ' ? one : two).forEach((t) => rect(g, x, t, w, tick))))];
  // ㅔ·ㅖ: 짧은 가로 획이 왼쪽으로
  const l = w - 2 * b - 3;
  return [box((g) => (rect(g, x + l, y, b, h), (v === 'ㅔ' ? one : two).forEach((t) => rect(g, x, t, l + b, tick)))), box((g) => rect(g, x + w - b, y, b, h))];
}

/** 가로 모음 */
function horizontalVowel(v: string, x: number, y: number, w: number, h: number): Piece[] {
  const bar = Math.min(42, h * 0.6);
  const t = Math.min(42, w * 0.24);
  const up = v === 'ㅗ' || v === 'ㅛ';
  const ticks = v === 'ㅡ' ? [] : v === 'ㅗ' || v === 'ㅜ' ? [0.5] : [0.3, 0.7];
  return [
    (g) => {
      g.beginPath();
      rect(g, x, v === 'ㅡ' ? y + (h - bar) / 2 : up ? y + h - bar : y, w, bar);
      for (const k of ticks) rect(g, x + w * k - t / 2, y, t, h);
      g.fill('nonzero');
    },
  ];
}

const MIXED: Record<string, [string, string]> = { ㅘ: ['ㅗ', 'ㅏ'], ㅙ: ['ㅗ', 'ㅐ'], ㅚ: ['ㅗ', 'ㅣ'], ㅝ: ['ㅜ', 'ㅓ'], ㅞ: ['ㅜ', 'ㅔ'], ㅟ: ['ㅜ', 'ㅣ'], ㅢ: ['ㅡ', 'ㅣ'] };

function hangulPieces(ch: string): Piece[] | null {
  const d = decomposeHangul(ch);
  if (!d) return null;
  const [cho, jung, jong] = d;
  const out: Piece[] = [];
  const mixed = MIXED[jung];
  if (mixed) {
    const vw = VERTICAL_W[mixed[1]];
    const top = jong ? 122 : S;
    const lw = S - vw - 3;
    const ih = jong ? 66 : 104;
    out.push(...consonant(cho, 4, 0, lw - 8, ih), ...horizontalVowel(mixed[0], 0, ih + 1, lw, top - ih - 1), ...verticalVowel(mixed[1], S - vw, 0, vw, top));
    if (jong) out.push(...consonant(jong, 16, 124, S - 20, S - 124));
  } else if (VERTICAL_W[jung]) {
    const vw = VERTICAL_W[jung];
    const top = jong ? 114 : S;
    out.push(...consonant(cho, 0, 0, S - vw - 3, top), ...verticalVowel(jung, S - vw, 0, vw, top));
    if (jong) out.push(...consonant(jong, 14, 116, S - 16, S - 116));
  } else {
    const ih = jong ? 74 : 108;
    const vh = jong ? 48 : S - ih - 1;
    out.push(...consonant(cho, 12, 0, S - 24, ih), ...horizontalVowel(jung, 0, ih + 1, S, vh));
    if (jong) out.push(...consonant(jong, 14, ih + vh + 2, S - 28, S - ih - vh - 2));
  }
  return out;
}

/**
 * 획 조각들을 자수 패치로: 조각마다 바깥 테두리 실 → 안쪽 박음질 선 → 천 결.
 * 아틀라스 글자와 같은 값 범위(테두리 0/255, 높이 128 ± 60)를 쓴다.
 */
function embroider(pieces: Piece[], w: number, h: number, cord: number, stitch: boolean, grow = 0): Glyph {
  const PAD = 2 + Math.ceil(grow / 2);
  const W = Math.ceil(w) + PAD * 2;
  const H = Math.ceil(h) + PAD * 2;
  const [cv, g] = makeCanvas(W, H);
  const out = g.createImageData(W, H);
  const [, tg] = makeCanvas(W, H);
  const dist = new Float32Array(W * H);
  for (const piece of pieces) {
    tg.setTransform(1, 0, 0, 1, 0, 0);
    tg.clearRect(0, 0, W, H);
    tg.translate(PAD, PAD);
    tg.fillStyle = tg.strokeStyle = '#fff';
    tg.lineWidth = grow || 1;
    tg.lineJoin = 'miter';
    piece(tg);
    if (grow) tg.stroke(); // 획을 원본 글자만큼 도톰하게
    const a = tg.getImageData(0, 0, W, H).data;
    for (let i = 0; i < W * H; i++) dist[i] = a[i * 4 + 3] > 127 ? 1e6 : 0;
    for (let y = 1; y < H; y++)
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        if (dist[i]) dist[i] = Math.min(dist[i], dist[i - 1] + 1, dist[i - W] + 1, dist[i - W - 1] + 1.414, dist[i - W + 1] + 1.414);
      }
    for (let y = H - 2; y >= 0; y--)
      for (let x = W - 2; x > 0; x--) {
        const i = y * W + x;
        if (dist[i]) dist[i] = Math.min(dist[i], dist[i + 1] + 1, dist[i + W] + 1, dist[i + W + 1] + 1.414, dist[i + W - 1] + 1.414);
      }
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const al = a[i * 4 + 3];
        if (al < 8) continue;
        const d = dist[i];
        const onStitch = stitch && Math.abs(d - cord - 3.4) < 1.3 && (x + y) % 9 < 6;
        const edge = d <= cord ? 1 : Math.max(onStitch ? 0.22 : 0, 1 - (d - cord));
        const twill = Math.sin((x * 0.9 + y * 2.1) * 0.9) * 16 + (((x * 7919 + y * 104729) % 97) / 97 - 0.5) * 34;
        const thread = Math.sin((x - y) * 1.6) * 26;
        out.data[i * 4] = Math.max(0, Math.min(255, edge * 255));
        out.data[i * 4 + 1] = 128 + (d <= cord ? thread : onStitch ? 42 : twill);
        out.data[i * 4 + 3] = Math.max(out.data[i * 4 + 3], al);
      }
  }
  g.putImageData(out, 0, 0);
  return { canvas: cv, w: W, h: H };
}

function letterGlyph(ch: string): Glyph {
  const [, m] = makeCanvas(4, 4);
  const font = '900 200px "Arial Black","Impact","Malgun Gothic","Noto Sans KR",sans-serif';
  m.font = font;
  const cap = m.measureText('H');
  const capH = cap.actualBoundingBoxAscent || 143;
  const k = S / capH;
  const t = m.measureText(ch);
  const left = t.actualBoundingBoxLeft ?? 0;
  const w = Math.max(20, (left + (t.actualBoundingBoxRight ?? t.width)) * k);
  return embroider(
    [
      (g) => {
        g.save();
        g.scale(k, k);
        g.font = font;
        g.textBaseline = 'alphabetic';
        g.fillText(ch, left, capH);
        g.restore();
      },
    ],
    w,
    S,
    6,
    true
  );
}

/** 글자 1개 (아틀라스 → 자모 조합 → 블록체 순). 한 번 만든 글자는 모두 함께 쓴다 */
export function glyphFor(ch: string): Glyph {
  let r = glyphs.get(ch);
  if (!r) {
    const pieces = hangulPieces(ch);
    r = pieces ? embroider(pieces, S, S, 5, true, 5) : letterGlyph(ch);
    glyphs.set(ch, r);
  }
  return r;
}

// ─────────────────────────── 등판 합성 ───────────────────────────

/** 등 글자 영역 비율 (세로/가로) — uniformMaterial 의 BACK 과 같은 영역 */
const ASPECT = (1.4 - 1.115) / 0.31;
/** 등 폭 1 기준: 이름 글자 높이·자간, 번호 높이·자간 */
const NAME_H = 0.172;
const NAME_GAP = 0.036;
const NUM_H = 0.42;
const NUM_GAP = 0.042;
/** 번호 윗선 (이름 아랫선에서 글자 높이의 2/3 정도 띄움) */
const NUM_TOP = 0.32;

/** 이름을 완만한 아치로 놓을 자리: 글자마다 가운데 좌표(폭 1 기준)·기울기·높이 */
export function layoutName(widths: number[]): { x: number; y: number; angle: number; h: number }[] {
  let h = NAME_H;
  let gap = NAME_GAP;
  // 두 글자 이름은 실제 유니폼처럼 자간을 넓힘
  if (widths.length === 2) gap = 0.09;
  const total = () => widths.reduce((a, b) => a + b * h, 0) + gap * (widths.length - 1);
  const max = 0.9;
  if (total() > max) {
    const k = max / total();
    h *= k;
    gap *= k;
  }
  const R = 1.55;
  let x = -total() / 2;
  return widths.map((w) => {
    const mid = x + (w * h) / 2;
    x += w * h + gap;
    const a = mid / R;
    return { x: 0.5 + Math.sin(a) * R, y: 0.12 + (1 - Math.cos(a)) * R, angle: a, h };
  });
}

/** 등번호 자리 (이름 아래 가운데) */
export function layoutNumber(widths: number[]): { x: number; y: number; angle: number; h: number }[] {
  let h = NUM_H;
  const total = () => widths.reduce((a, b) => a + b * h, 0) + NUM_GAP * (widths.length - 1);
  if (total() > 0.92) h *= 0.92 / total();
  let x = 0.5 - total() / 2;
  return widths.map((w) => {
    const mid = x + (w * h) / 2;
    x += w * h + NUM_GAP;
    return { x: mid, y: NUM_TOP + NUM_H / 2, angle: 0, h };
  });
}

function compose(name: string, num: number | null, W: number): THREE.DataTexture {
  const H = Math.round(W * ASPECT);
  const [cv, g] = makeCanvas(W, H);
  g.imageSmoothingQuality = 'high';
  const put = (text: string, layout: typeof layoutName) => {
    const gs = Array.from(text).map(glyphFor);
    const at = layout(gs.map((q) => q.w / q.h));
    gs.forEach((q, i) => {
      const p = at[i];
      const h = p.h * W;
      const w = (h * q.w) / q.h;
      g.save();
      g.translate(p.x * W, p.y * W);
      g.rotate(p.angle);
      // 크게 줄일 때 계단이 지지 않게 절반씩 줄여 그림
      let src: HTMLCanvasElement = q.canvas;
      let sw = q.w;
      let sh = q.h;
      while (sh > h * 2) {
        const [c2, g2] = makeCanvas(sw / 2, sh / 2);
        g2.imageSmoothingQuality = 'high';
        g2.drawImage(src, 0, 0, c2.width, c2.height);
        src = c2;
        sw = c2.width;
        sh = c2.height;
      }
      g.drawImage(src, -w / 2, -h / 2, w, h);
      g.restore();
    });
  };
  const text = (name || '').replace(/\s+/g, '').toUpperCase();
  if (text) put(text, layoutName);
  if (num != null) put(String(num), layoutNumber);

  const px = g.getImageData(0, 0, W, H).data;
  const hgt = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) {
    const a = px[i * 4 + 3] / 255;
    // 패치 두께(덮음) + 도드라진 테두리 실 + 천 결
    hgt[i] = a * (0.55 + 0.45 * (px[i * 4] / 255) + ((px[i * 4 + 1] - 128) / 128) * 0.5);
  }
  const out = new Uint8Array(W * H * 4);
  const at = (x: number, y: number) => hgt[Math.max(0, Math.min(H - 1, y)) * W + Math.max(0, Math.min(W - 1, x))];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const o = ((H - 1 - y) * W + x) * 4; // 아래줄부터 (텍스처 v = 위쪽)
      const a = px[i * 4 + 3];
      out[o] = a ? px[i * 4] : 255; // 글자 밖은 테두리 값 → 축소해 볼 때 가장자리에 본체 색이 새지 않음
      out[o + 1] = Math.max(0, Math.min(255, 128 - (at(x + 1, y) - at(x - 1, y)) * 95));
      out[o + 2] = Math.max(0, Math.min(255, 128 + (at(x, y + 1) - at(x, y - 1)) * 95));
      out[o + 3] = a;
    }
  const tex = new THREE.DataTexture(out, W, H, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// ─────────────────────────── 캐시 ───────────────────────────

interface Entry {
  tex: Promise<THREE.Texture>;
  refs: number;
  used: number;
}
const cache = new Map<string, Entry>();
/** 쓰지 않는 선수 텍스처를 남겨 두는 수 (교대·대타로 다시 나올 때 재사용) */
const KEEP = 24;
let clock = 0;
let size = 640;
let queue: Promise<unknown> = Promise.resolve();

/** 화질별 등판 텍스처 폭 (낮음 384 · 보통 640 · 높음 이상 1024) */
export function setLetteringQuality(q: 'low' | 'medium' | 'high' | 'ultra'): void {
  size = q === 'low' ? 384 : q === 'medium' ? 640 : 1024;
}

/** 선수 1명의 등판 텍스처. 같은 이름·번호는 한 장을 함께 쓰고, 다 쓰면 release() */
export function backLettering(name: string, num: number | null): { ready: Promise<THREE.Texture>; release(): void } {
  const key = `${size}|${name}|${num ?? ''}`;
  let e = cache.get(key);
  if (!e) {
    const w = size;
    const tex = loadLetterAtlas().then(
      () =>
        // 한 번에 한 명씩 만들어 화면이 멈칫하지 않게
        (queue = queue.then(() => new Promise((r) => setTimeout(r, 0))).then(() => compose(name, num, w))) as Promise<THREE.Texture>
    );
    e = { tex, refs: 0, used: 0 };
    cache.set(key, e);
  }
  const entry = e;
  entry.refs += 1;
  entry.used = ++clock;
  let open = true;
  return {
    ready: entry.tex,
    release() {
      if (!open) return;
      open = false;
      entry.refs -= 1;
      const idle = [...cache.entries()].filter(([, v]) => v.refs <= 0).sort((a, b) => a[1].used - b[1].used);
      for (const [k, v] of idle.slice(0, Math.max(0, idle.length - KEEP))) {
        cache.delete(k);
        v.tex.then((t) => t.dispose()).catch(() => undefined);
      }
    },
  };
}

export function disposeLettering(): void {
  for (const e of cache.values()) e.tex.then((t) => t.dispose()).catch(() => undefined);
  cache.clear();
}

/** 앞 번호처럼 색을 입힌 숫자를 캔버스에 직접 그릴 때 (cx,cy = 가운데, h = 높이) */
export function paintNumber(g: CanvasRenderingContext2D, num: number, cx: number, cy: number, h: number, fill: string, stroke: string): void {
  const gs = Array.from(String(num)).map(glyphFor);
  const gap = h * 0.05;
  const total = gs.reduce((a, q) => a + (h * q.w) / q.h, 0) + gap * (gs.length - 1);
  let x = cx - total / 2;
  const f = new THREE.Color(fill).convertLinearToSRGB();
  const s = new THREE.Color(stroke).convertLinearToSRGB();
  for (const q of gs) {
    const src = q.canvas.getContext('2d')!.getImageData(0, 0, q.w, q.h);
    const [c, t] = makeCanvas(q.w, q.h);
    for (let i = 0; i < src.data.length; i += 4) {
      const e = src.data[i] / 255;
      const l = 1 + ((src.data[i + 1] - 128) / 128) * 0.3;
      src.data[i] = (f.r + (s.r - f.r) * e) * 255 * l;
      src.data[i + 1] = (f.g + (s.g - f.g) * e) * 255 * l;
      src.data[i + 2] = (f.b + (s.b - f.b) * e) * 255 * l;
    }
    t.putImageData(src, 0, 0);
    const w = (h * q.w) / q.h;
    g.drawImage(c, x, cy - h / 2, w, h);
    x += w + gap;
  }
}
