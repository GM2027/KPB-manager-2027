#!/usr/bin/env node
/**
 * 가상 리그 경기장 광고판 생성기 (사용자 제공 가상 광고 이미지 14종 → 경기장 광고 텍스처)
 *
 *  사용:  node scripts/virtual-league/generateStadiumAds.mjs --src "<광고 이미지 폴더>"
 *
 *  만드는 것 (모두 가상 광고주 · 실제 기업 광고 없음):
 *   - 사직(부산 타이탄즈) 외야·백스톱 담장 광고: public/live3d/stadiums/sajik_original/fence_ads/vad_XX_<slug>.jpg (1600×400)
 *   - 한강 볼파크(잠실 모델) 듀오스·그리즐리스 홈 테마: 광고 아틀라스(4×7) · 좌우 철탑 광고 · 구단 워드마크 · 그라운드 로고 ·
 *     깃발 · 응원 띠 · 더그아웃 띠 (기존 파일 이름 그대로 덮어써 테마 JSON·GLB 재질 연결 유지 — GLB 원본은 건드리지 않음)
 *
 *  원본 광고 이미지(1~2MB PNG)는 저장소에 넣지 않고 변환 결과(JPG/PNG)만 public 에 둔다.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const require = createRequire(import.meta.url);
let sharp;
try {
  sharp = require('sharp');
} catch {
  sharp = createRequire(path.join(process.env.NODE_PATH ?? '', 'x.js'))('sharp');
}

const arg = (k) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const SRC = arg('--src');
if (!SRC || !fs.existsSync(SRC)) {
  console.error('사용법: --src "<광고 이미지 폴더>"');
  process.exit(1);
}

/** 원본 파일 → 가상 광고 슬러그 (파일 이름 순서 고정) */
const ADS = [
  { slug: 'haeseong_bank', file: 'ChatGPT 이미지 2026년 12월 18일 오전 01_30_38-1.png' },
  { slug: 'bluewave_mobile', file: 'ChatGPT 이미지 2026년 12월 18일 오전 01_30_38-2.png' },
  { slug: 'cheongun_soda', file: 'ChatGPT 이미지 2026년 12월 18일 오전 01_30_39-3.png' },
  { slug: 'hanmaru_food', file: 'ChatGPT 이미지 2026년 12월 18일 오전 01_30_40-4.png' },
  { slug: 'oceanlink_logistics', file: 'ChatGPT 이미지 2026년 12월 18일 오전 01_30_41-5.png' },
  { slug: 'speed_motors', file: 'ChatGPT 이미지 2026년 12월 18일 오전 01_30_42-6.png' },
  { slug: 'nexonic_sports', file: 'cff80398-a4d3-4863-88ba-5789f4560f21.png', trimBlack: true },
  { slug: 'bexon_sports', file: 'd6005637-1004-4aa3-be71-e1c4c23e48c4.png' },
  { slug: 'nexora_energy', file: '넥소라 스마트 에너지 배너-1.png' },
  { slug: 'nexora_tech', file: '넥소라, 더 나은 일상의 기술-4.png' },
  { slug: 'velos_mobility', file: '다이내믹 벨로스 모빌리티 광고-5.png' },
  { slug: 'rexon_sports', file: '렉손 스포츠 다이내믹 빌보드-3.png' },
  { slug: 'vantis_sports', file: '반티스 스포츠 기어 광고-2.png' },
  { slug: 'vextron_tech', file: '벡스트론의 스마트 테크 광고-6.png' },
];

const SAJIK_DIR = path.join(ROOT, 'public/live3d/stadiums/sajik_original/fence_ads');
const JAMSIL_DIR = path.join(ROOT, 'public/live3d/stadiums/jamsil_theme');
const LOGO_DIR = path.join(__dirname, 'club-logos');
const clubs = JSON.parse(fs.readFileSync(path.join(__dirname, 'clubs.json'), 'utf8')).clubs;

/** 광고 한 장을 w×h(4:1)로: 위아래 검은 여백 제거 → 가운데 기준 채우기 */
async function adBuffer(ad, w, h) {
  let img = sharp(path.join(SRC, ad.file));
  if (ad.trimBlack) img = sharp(await img.trim({ background: '#000000', threshold: 40 }).toBuffer());
  const src = await img.toBuffer();
  const m = await sharp(src).metadata();
  // 가로로 더 긴 광고는 자르지 않고 전체를 넣고, 남는 위아래는 같은 광고를 흐리게 늘려 채움
  if (m.width / m.height > (w / h) * 1.05) {
    const bg = await sharp(src).resize(w, h, { fit: 'cover' }).blur(18).modulate({ brightness: 0.7 }).toBuffer();
    const fg = await sharp(src).resize(w, h, { fit: 'inside', kernel: 'lanczos3' }).toBuffer();
    return sharp(bg).composite([{ input: fg, gravity: 'centre' }]).toBuffer();
  }
  return sharp(src).resize(w, h, { fit: 'cover', position: 'centre', kernel: 'lanczos3' }).toBuffer();
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const svgBuf = (w, h, body) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`);
const FONT = `font-family="'Arial Black','Malgun Gothic','Apple SD Gothic Neo',Arial,sans-serif"`;

async function main() {
  // 1) 사직 담장 광고
  fs.mkdirSync(SAJIK_DIR, { recursive: true });
  const sajikFiles = [];
  for (const [i, ad] of ADS.entries()) {
    const name = `vad_${String(i + 1).padStart(2, '0')}_${ad.slug}.jpg`;
    await sharp(await adBuffer(ad, 1600, 400)).jpeg({ quality: 86, mozjpeg: true }).toFile(path.join(SAJIK_DIR, name));
    sajikFiles.push(name);
  }
  console.log('사직 담장 광고', sajikFiles.length);
  // 사직 전광판 위 부산 타이탄즈 T 방패 엠블럼 (사용자 제공 로고 · 흰 바탕 제거본 club-logos/extra/titans_emblem.png)
  fs.copyFileSync(path.join(LOGO_DIR, 'extra', 'titans_emblem.png'), path.join(SAJIK_DIR, '..', 'titans_emblem.png'));

  // 2) 한강 볼파크(잠실) 홈 테마
  const themes = [
    { id: 'lg', team: 'LG', prefix: 'lg', wordmarkFile: 'lg_twins_wordmark.png', cheer: '최강 듀오스 · GO DUOS', offset: 0 },
    { id: 'doosan', team: '두산', prefix: 'doosan', wordmarkFile: 'doosan_bears_wordmark.png', cheer: '최강 그리즐리스 · GO GRIZZLIES', offset: 7 },
  ];
  const cells = await Promise.all(ADS.map((ad) => adBuffer(ad, 512, 128)));
  const towers = await Promise.all(ADS.map((ad) => adBuffer(ad, 1024, 256)));
  for (const th of themes) {
    const c = clubs[th.team];
    const dir = path.join(JAMSIL_DIR, th.id);
    const out = (f) => path.join(dir, f);
    const city = c.name.split(' ')[0] === '서울' ? 'SEOUL' : '';
    const word = `${city} ${c.wordmark}`.trim();
    const logo = path.join(LOGO_DIR, c.logoFile);
    // 광고 아틀라스 4×7 (512×128 칸) — 14종을 두 번씩, 구단마다 순서를 달리
    const slots = [];
    const comp = [];
    for (let k = 0; k < 28; k++) {
      const ai = (k + th.offset) % ADS.length;
      comp.push({ input: cells[ai], left: (k % 4) * 512, top: Math.floor(k / 4) * 128 });
      slots.push(`common/ads/vad_${String(ai + 1).padStart(2, '0')}_${ADS[ai].slug}.jpg`);
    }
    await sharp({ create: { width: 2048, height: 896, channels: 3, background: '#0b1226' } }).composite(comp).jpeg({ quality: 88, mozjpeg: true }).toFile(out(`${th.prefix}_ad_atlas.jpg`));
    // 좌우 철탑 광고 (1024×640: 남색 판 가운데에 광고)
    for (const [side, ai] of [['left', (th.offset + 4) % 14], ['right', (th.offset + 9) % 14]]) {
      await sharp({ create: { width: 1024, height: 640, channels: 4, background: '#0b1226ff' } })
        .composite([{ input: towers[ai], left: 0, top: 192 }])
        .png()
        .toFile(out(`${th.prefix}_tower_ad_${side}.png`));
    }
    // 구단 워드마크 (1024×256 투명 · 흰 글씨 + 구단색 테두리)
    await sharp(svgBuf(1024, 256, `<text x="512" y="170" text-anchor="middle" ${FONT} font-weight="900" font-size="${Math.min(120, Math.floor(960 / (word.length * 0.78)))}" fill="#ffffff" stroke="${c.primary}" stroke-width="8" paint-order="stroke">${esc(word)}</text>`))
      .png()
      .toFile(out(th.wordmarkFile));
    // 그라운드 로고 (1024×320 투명 · 구단 로고)
    const gl = await sharp(logo).resize(300, 300, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
    await sharp({ create: { width: 1024, height: 320, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: gl, left: 362, top: 10 }])
      .png()
      .toFile(out(`${th.prefix}_ground_logo.png`));
    // 깃발 (512×320 · 구단색 바탕 + 로고)
    const fl = await sharp(logo).resize(250, 250, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
    await sharp(svgBuf(512, 320, `<rect width="512" height="230" fill="${c.primary}"/><rect y="230" width="512" height="90" fill="${c.secondary}"/>`))
      .composite([{ input: fl, left: 131, top: 35 }])
      .png()
      .toFile(out(`${th.prefix}_flag.png`));
    // 응원 띠 (1024×64)
    await sharp(svgBuf(1024, 64, `<rect width="1024" height="64" fill="${c.primary}"/><text x="512" y="44" text-anchor="middle" ${FONT} font-weight="700" font-size="30" fill="#ffffff" letter-spacing="3">${esc(th.cheer)}</text>`))
      .png()
      .toFile(out(`${th.prefix}_cheer_banner.png`));
    // 더그아웃 띠 (1024×128)
    await sharp(svgBuf(1024, 128, `<rect width="1024" height="128" fill="${c.secondary}"/><rect y="104" width="1024" height="24" fill="${c.primary}"/><text x="512" y="76" text-anchor="middle" ${FONT} font-weight="900" font-size="${Math.min(58, Math.floor(900 / (word.length * 0.95)))}" fill="#ffffff" letter-spacing="6">${esc(word)}</text>`))
      .png()
      .toFile(out(`${th.prefix}_dugout_banner.png`));

    // 테마 JSON: 구단명·색·아틀라스 칸·광고 목록 갱신 (텍스처 경로·재질 이름은 그대로)
    const jp = path.join(JAMSIL_DIR, `${th.id}_stadium_theme.json`);
    const j = JSON.parse(fs.readFileSync(jp, 'utf8'));
    j._schema = '프로야구 GM 2027 한강 볼파크(잠실 모델) 홈팀 테마 — 같은 모델에서 재질 이름(Theme_*)별 이미지·색을 홈팀 것으로 교체';
    j.team_name = c.name;
    // GLB 에 구워진 옛 이미지 대신 이 테마 이미지로 실행 중 교체 (GLB 원본은 수정하지 않음)
    j.baked_into_glb = false;
    j.colors = { Theme_Primary: c.primary, Theme_Dark: th.id === 'lg' ? c.secondary : c.accent };
    j.ad_atlas.slots = slots;
    j.ads = ADS.map((a, i) => ({ file: `common/ads/vad_${String(i + 1).padStart(2, '0')}_${a.slug}.jpg`, kind: 'virtual_sponsor', official_sponsor: false }));
    j.notes = [
      '한강 볼파크는 듀오스·그리즐리스 공동 사용 — 홈 더그아웃·응원석은 두 구단 모두 1루 쪽.',
      '광고: 모두 가상 광고주(사용자 제공 가상 광고 이미지). 실제 기업·스폰서와 관계없음.',
      '관중 유니폼 색은 게임이 홈팀 대표색(경기 스냅샷 home.primary)으로 칠함.',
    ];
    fs.writeFileSync(jp, JSON.stringify(j, null, 2) + '\n');
    console.log('한강 볼파크 테마', th.id, c.name);
  }
  fs.writeFileSync(path.join(SAJIK_DIR, 'index.json'), JSON.stringify({ virtualSponsors: true, ads: sajikFiles }, null, 2) + '\n');

  // 3) 자체 제작 구장 GLB 에 구워진 광고·구단 로고 → 가상 스킨 (재질 이름별 교체 이미지 · GLB 원본은 수정하지 않음)
  //    원본 이미지와 같은 크기·같은 칸 배치로 만들어 UV 가 그대로 맞음. 게임이 실행 중 재질 텍스처만 바꿔 끼움 (StadiumShell skin)
  const SKIN_DIR = path.join(ROOT, 'public/live3d/stadiums/virtual_skin');
  const T = { r: 0, g: 0, b: 0, alpha: 0 };
  const atlas = async (file, w, h, cols, rows, offset) => {
    const cw = w / cols;
    const ch = h / rows;
    const comp = [];
    for (let k = 0; k < cols * rows; k++) {
      const ad = ADS[(k * 5 + offset) % ADS.length];
      comp.push({ input: await adBuffer(ad, Math.round(cw), Math.round(ch)), left: Math.round((k % cols) * cw), top: Math.round(Math.floor(k / cols) * ch) });
    }
    await sharp({ create: { width: w, height: h, channels: 3, background: '#0b1226' } }).composite(comp).jpeg({ quality: 88, mozjpeg: true }).toFile(file);
  };
  const logoOnly = async (file, w, h, club, scale = 0.92) => {
    const s = Math.round(Math.min(w, h) * scale);
    const lg = await sharp(path.join(LOGO_DIR, club.logoFile)).resize(s, s, { fit: 'contain', background: T }).toBuffer();
    await sharp({ create: { width: w, height: h, channels: 4, background: T } }).composite([{ input: lg, gravity: 'centre' }]).png().toFile(file);
  };
  const wordmark = async (file, w, h, text, fill, stroke) => {
    const fs_ = Math.min(h * 0.72, Math.floor((w * 0.94) / (text.length * 0.8)));
    await sharp(svgBuf(w, h, `<text x="${w / 2}" y="${h / 2 + fs_ * 0.36}" text-anchor="middle" ${FONT} font-weight="900" font-style="italic" font-size="${fs_}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${Math.max(4, fs_ / 14)}" paint-order="stroke"` : ''}>${esc(text)}</text>`))
      .png()
      .toFile(file);
  };
  const banner = async (file, w, h, club, line2) => {
    const s = Math.round(h * 0.86);
    const lg = await sharp(path.join(LOGO_DIR, club.logoFile)).resize(s, s, { fit: 'contain', background: T }).toBuffer();
    const name = club.name.split(' ');
    const fs_ = Math.min(h * 0.42, Math.floor((w - s - 60) / (club.wordmark.length * 0.82)));
    await sharp(
      svgBuf(
        w,
        h,
        `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${club.primary}"/><stop offset="1" stop-color="${club.secondary}"/></linearGradient></defs>
         <rect width="${w}" height="${h}" fill="url(#g)"/><rect y="${h - h * 0.06}" width="${w}" height="${h * 0.06}" fill="${club.accent}"/>
         <text x="${s + 40}" y="${h * 0.5}" ${FONT} font-weight="900" font-style="italic" font-size="${fs_}" fill="#ffffff">${esc(club.wordmark)}</text>
         <text x="${s + 44}" y="${h * 0.5 + fs_ * 0.75}" ${FONT} font-weight="700" font-size="${Math.round(fs_ * 0.42)}" fill="#ffffff" letter-spacing="4">${esc(line2 ?? `${club.name} BASEBALL CLUB`)}</text>`
      )
    )
      .composite([{ input: lg, left: 20, top: Math.round((h - s) / 2) }])
      .png()
      .toFile(file);
  };
  const SKINS = [
    {
      key: 'hanwha', team: '한화',
      jobs: (c) => [
        ['AdBoards', 'ad_atlas.jpg', (f) => atlas(f, 1024, 640, 2, 5, 1)],
        ['Monster_LED', 'club_banner.png', (f) => banner(f, 1024, 256, c, 'HOME OF THE HAWKS')],
        ['Wordmark_Logo', 'club_logo.png', (f) => logoOnly(f, 1024, 512, c)],
      ],
    },
    {
      key: 'kia', team: 'KIA',
      jobs: (c) => [
        ['AdBoards', 'ad_atlas.jpg', (f) => atlas(f, 1024, 256, 4, 4, 3)],
        ['Champions_Logo', 'stadium_logo.png', (f) => logoOnly(f, 1024, 511, c)],
        ['Entrance_Banner', 'entrance_banner.png', (f) => banner(f, 1024, 256, c, '2027 KPB LEAGUE')],
        ['Ground_Logo', 'ground_logo.png', (f) => wordmark(f, 1024, 335, c.wordmark, c.primary, '#111111')],
        ['Roof_Logo', 'roof_logo.png', (f) => wordmark(f, 1024, 182, c.wordmark, '#ffffff')],
      ],
    },
    {
      key: 'kt', team: 'KT',
      jobs: () => [
        ['AdBoards', 'ad_atlas.jpg', (f) => atlas(f, 1024, 384, 4, 6, 6)],
        ['Ribbon_LED', 'ad_atlas.jpg', null],
      ],
    },
    {
      key: 'samsung', team: '삼성',
      jobs: (c) => [
        ['AdBoards', 'ad_atlas.jpg', (f) => atlas(f, 1024, 512, 2, 4, 8)],
        ['Ribbon_LED', 'club_banner.png', (f) => banner(f, 1024, 256, c)],
        ['Lions_Logo', 'club_logo.png', (f) => logoOnly(f, 1024, 673, c)],
      ],
    },
    {
      key: 'ssg_landers', team: 'SSG',
      jobs: (c) => [
        ['Theme_Ads', 'ad_atlas.jpg', (f) => atlas(f, 2048, 1024, 4, 8, 10)],
        ['Theme_TowerAd_L', 'club_banner.png', (f) => banner(f, 1024, 211, c, 'NO LIMITS · 인천 익스플로러스')],
        ['Theme_Cheer_Banner', 'club_banner.png', null],
        ['Theme_TowerAd_R', 'tower_ad_right.jpg', async (f) => sharp(await adBuffer(ADS[0], 1024, 261)).jpeg({ quality: 88 }).toFile(f)],
        ['Theme_Dugout_Banner', 'dugout_strip.jpg', async (f) => {
          const parts = await Promise.all([ADS[3], ADS[1], ADS[5]].map((a) => adBuffer(a, 341, 174)));
          await sharp({ create: { width: 1024, height: 174, channels: 3, background: '#0b1226' } }).composite(parts.map((p, i) => ({ input: p, left: i * 341, top: 0 }))).jpeg({ quality: 88 }).toFile(f);
        }],
        ['Theme_GroundLogo', 'ground_logo.png', (f) => logoOnly(f, 1024, 492, c)],
        ['Theme_Logo', 'wordmark.png', (f) => wordmark(f, 1024, 396, c.wordmark, '#ffffff', c.primary)],
        ['Stadium_Logo', 'stadium_logo.png', (f) => logoOnly(f, 1024, 515, c)],
      ],
    },
  ];
  const skinIndex = {};
  for (const sk of SKINS) {
    const c = clubs[sk.team];
    const dir = path.join(SKIN_DIR, sk.key);
    fs.mkdirSync(dir, { recursive: true });
    skinIndex[sk.key] = {};
    for (const [mat, file, make] of sk.jobs(c)) {
      if (make) await make(path.join(dir, file));
      skinIndex[sk.key][mat] = `virtual_skin/${sk.key}/${file}`;
    }
    console.log('가상 스킨', sk.key, c.name, Object.keys(skinIndex[sk.key]).length);
  }
  fs.writeFileSync(path.join(SKIN_DIR, 'skins.json'), JSON.stringify(skinIndex, null, 2) + '\n');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
