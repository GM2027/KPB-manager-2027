// 가상 리그 브랜드 에셋 생성기 (구단 엠블럼·리그 로고·트로피·배지)
// - 실제 엠블럼·로고 이미지를 같은 경로·같은 크기의 독자 디자인(SVG 기반)으로 덮어씁니다.
// - 원본 이미지는 개인 백업(저장소 밖)에만 보관합니다.
// 사용: node scripts/virtual-league/generateBrandAssets.mjs  (sharp 필요: NODE_PATH로 지정 가능)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '../..');
const require = createRequire(import.meta.url);
let sharp;
try {
  sharp = require('sharp');
} catch {
  sharp = require(path.join(process.env.NODE_PATH ?? '', 'sharp'));
}
const spec = JSON.parse(fs.readFileSync(path.join(here, 'clubs.json'), 'utf8'));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function clubEmblemSvg(c, size = 512) {
  const fs1 = c.emblem.length > 2 ? 150 : 190;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.accent}"/><stop offset="1" stop-color="${c.primary}"/></linearGradient></defs>
  <path d="M256 22 L456 86 V246 C456 360 372 438 256 490 C140 438 56 360 56 246 V86 Z" fill="${c.secondary}"/>
  <path d="M256 48 L432 104 V246 C432 346 358 414 256 462 C154 414 80 346 80 246 V104 Z" fill="url(#g)" stroke="#ffffff" stroke-width="10"/>
  <circle cx="256" cy="150" r="34" fill="none" stroke="#ffffff" stroke-width="7" opacity="0.85"/>
  <path d="M236 128 Q248 150 236 172 M276 128 Q264 150 276 172" stroke="#ffffff" stroke-width="5" fill="none" opacity="0.85"/>
  <text x="256" y="${fs1 === 190 ? 338 : 324}" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="${fs1}" fill="#ffffff" letter-spacing="-6">${esc(c.emblem)}</text>
  <rect x="96" y="364" width="320" height="58" rx="10" fill="${c.secondary}" stroke="#ffffff" stroke-width="5"/>
  <text x="256" y="405" text-anchor="middle" font-family="Arial,sans-serif" font-weight="800" font-size="${c.wordmark.length > 7 ? 30 : 36}" fill="#ffffff" letter-spacing="4">${esc(c.wordmark)}</text>
</svg>`;
}

function leagueLogoSvg(short, size = 512) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
  <circle cx="256" cy="210" r="150" fill="#0E2A47"/>
  <circle cx="256" cy="210" r="118" fill="#ffffff"/>
  <path d="M190 120 Q236 210 190 300 M322 120 Q276 210 322 300" stroke="#E11D48" stroke-width="12" fill="none" stroke-linecap="round"/>
  <path d="M168 210 H344" stroke="#0E2A47" stroke-width="10" stroke-linecap="round" opacity="0.25"/>
  <text x="256" y="452" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="104" fill="#0E2A47" letter-spacing="2">${esc(short)}</text>
</svg>`;
}

function trophySvg(label, sub, color = '#E7B416', size = 512) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
  <defs><linearGradient id="t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF6C8"/><stop offset="0.45" stop-color="${color}"/><stop offset="1" stop-color="#8A5A00"/></linearGradient></defs>
  <path d="M146 70 H366 V150 C366 228 318 276 256 286 C194 276 146 228 146 150 Z" fill="url(#t)"/>
  <path d="M146 96 C96 96 92 176 150 192 M366 96 C416 96 420 176 362 192" stroke="url(#t)" stroke-width="18" fill="none"/>
  <rect x="236" y="284" width="40" height="64" fill="url(#t)"/>
  <circle cx="256" cy="150" r="40" fill="#ffffff" opacity="0.9"/>
  <path d="M232 128 Q246 150 232 172 M280 128 Q266 150 280 172" stroke="#C81E1E" stroke-width="5" fill="none"/>
  <path d="M176 348 H336 L356 400 H156 Z" fill="url(#t)"/>
  <rect x="136" y="400" width="240" height="78" rx="6" fill="#1F2937"/>
  <text x="256" y="434" text-anchor="middle" font-family="Arial,sans-serif" font-weight="800" font-size="26" fill="#F8E7A1">${esc(label)}</text>
  <text x="256" y="464" text-anchor="middle" font-family="Arial,sans-serif" font-weight="600" font-size="18" fill="#E5E7EB">${esc(sub)}</text>
</svg>`;
}

function starBadgeSvg(top, bottom, size = 512) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
  <path d="M256 20 L318 186 L494 190 L356 298 L404 470 L256 372 L108 470 L156 298 L18 190 L194 186 Z" fill="#0E2A47" stroke="#F5B301" stroke-width="12" stroke-linejoin="round"/>
  <text x="256" y="250" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="64" fill="#ffffff">${esc(top)}</text>
  <text x="256" y="322" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="58" fill="#F5B301">${esc(bottom)}</text>
</svg>`;
}

function circleBadgeSvg(text, sub, fill, size = 512) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
  <circle cx="256" cy="256" r="236" fill="${fill}" stroke="#ffffff" stroke-width="14"/>
  <circle cx="256" cy="256" r="196" fill="none" stroke="#ffffff" stroke-width="5" opacity="0.6"/>
  <text x="256" y="292" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="128" fill="#ffffff">${esc(text)}</text>
  ${sub ? `<text x="256" y="370" text-anchor="middle" font-family="Arial,sans-serif" font-weight="800" font-size="36" fill="#ffffff" letter-spacing="3">${esc(sub)}</text>` : ''}
</svg>`;
}

async function writeImage(rel, svg, minSquare = 0) {
  const abs = path.join(root, 'public', rel);
  const ext = path.extname(abs).toLowerCase();
  if (ext === '.svg') {
    fs.writeFileSync(abs, svg);
    return;
  }
  let w = 512;
  let h = 512;
  if (fs.existsSync(abs)) {
    try {
      const m = await sharp(abs).metadata();
      w = m.width ?? w;
      h = m.height ?? h;
    } catch {
      /* 원본 해석 실패 시 기본 크기 */
    }
  }
  if (minSquare && (w < minSquare || h < minSquare)) {
    w = Math.max(w, h, minSquare);
    h = w;
  }
  const srcPng = pngSourceByRel.get(rel);
  const png = await sharp(srcPng ?? Buffer.from(svg)).resize(w, h, { kernel: 'lanczos3', fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  if (ext === '.gif') await sharp(png).gif().toFile(abs);
  else if (ext === '.jpg' || ext === '.jpeg') await sharp(png).flatten({ background: '#ffffff' }).jpeg({ quality: 90 }).toFile(abs);
  else if (ext === '.webp') await sharp(png).webp({ quality: 90 }).toFile(abs);
  else fs.writeFileSync(abs, png);
}

const FILE_CODE = { LG: 'LG', HH: '한화', HT: 'KIA', KT: 'KT', LT: '롯데', NC: 'NC', OB: '두산', SK: 'SSG', SS: '삼성', WO: '키움' };
const short = spec.league.shortName;
const jobs = [];
/** 사용자 제공 PNG 로고는 SVG 래스터화를 거치지 않고 원본 PNG에서 직접 리사이즈 (화질 유지) */
const pngSourceByRel = new Map();
// 사용자 제공 가상 구단 로고(club-logos/*.png)가 있으면 그 이미지를, 없으면 자동 생성 방패형 엠블럼을 사용
const logoDir = path.join(here, 'club-logos');
async function providedLogoSvg(file) {
  const png = await sharp(path.join(logoDir, file)).resize(1024, 1024, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1024 1024" width="1024" height="1024"><image width="1024" height="1024" href="data:image/png;base64,${png.toString('base64')}" xlink:href="data:image/png;base64,${png.toString('base64')}"/></svg>`;
}
for (const [code, tid] of Object.entries(FILE_CODE)) {
  const c = spec.clubs[tid];
  const provided = c.logoFile && fs.existsSync(path.join(logoDir, c.logoFile));
  const svg = provided ? await providedLogoSvg(c.logoFile) : clubEmblemSvg(c);
  if (provided) pngSourceByRel.set(`logos/${code}.png`, path.join(logoDir, c.logoFile)).set(`logos/hd/${code}.png`, path.join(logoDir, c.logoFile));
  jobs.push([`logos/${code}.png`, svg]);
  jobs.push([`logos/hd/${code}.png`, svg]);
  if (fs.existsSync(path.join(root, 'public/logos/hd', `${code}.svg`))) jobs.push([`logos/hd/${code}.svg`, svg]);
}
jobs.push(['logos/KBO.png', leagueLogoSvg(short)]);
jobs.push(['logos/KBO.svg', leagueLogoSvg(short)]);
jobs.push(['logos/SM.png', circleBadgeSvg('AF', 'ARMED FORCES', '#3F4A2B')]);
jobs.push(['logos/UL.png', clubEmblemSvg({ emblem: 'UO', wordmark: 'OCEANS', primary: '#4338CA', secondary: '#141236', accent: '#818CF8' })]);
jobs.push(['logos/kbo_allstar_badge.png', starBadgeSvg(short, 'ALL-STAR')]);
jobs.push(['logos/kbo_golden_glove.png', trophySvg('GOLDEN GLOVE', short)]);
jobs.push(['logos/kbo_korean_series_trophy.png', trophySvg('CHAMPION', `${short} SERIES`)]);
jobs.push(['logos/kbo_mvp_trophy.png', trophySvg(`${short} MVP`, 'MOST VALUABLE PLAYER')]);
jobs.push(['logos/kbo_roy_trophy.png', trophySvg('ROOKIE', 'OF THE YEAR', '#D9DDE3')]);
jobs.push(['logos/club_achievement_badge.png', circleBadgeSvg('★', 'CLUB HONOR', '#0E2A47')]);
// 해외 리그(NPB) 구단 로고 → 이니셜 원형 배지
const npbDir = path.join(root, 'public/logos/npb');
if (fs.existsSync(npbDir)) {
  for (const f of fs.readdirSync(npbDir)) {
    const code = f.replace(/^logo_|\.\w+$/g, '').toUpperCase();
    jobs.push([`logos/npb/${f}`, circleBadgeSvg(code, 'JPN', '#374151')]);
  }
}
// 구단 로고는 최소 512px 정사각형으로 (작은 원본 64×41 규격에서는 로고가 뭉개짐)
for (const [rel, svg] of jobs) await writeImage(rel, svg, /^logos\/(hd\/)?[A-Z]{2}\.png$/.test(rel) ? 512 : 0);
console.log(`브랜드 에셋 ${jobs.length}개 생성`);
