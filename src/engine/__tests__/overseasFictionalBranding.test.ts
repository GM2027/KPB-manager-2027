import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MLB_CLUBS, NPB_CLUBS } from '../../data/kboTeams';
import {
  APB_CLUBS,
  APB_TEAM_META,
  JPB_CLUBS,
  JPB_TEAM_META,
  formatOverseasClubName,
  formatOverseasLeagueLabel,
  getOverseasClubMeta,
  sanitizeOverseasDisplayText,
} from '../../data/overseasLeagueBranding';
import { getMlbClubMeta, getNpbClubLogoUrls } from '../../components/MlbTeamLogo';
import { MLB_30_CLUBS_SEED, buildVerifiedOverseasBaseline } from '../../data/amateurAndOverseasData';

// 1. 30 APB clubs & 12 JPB clubs are 100% fictional with unique codes and crest metadata
assert.equal(MLB_CLUBS.length, 30);
assert.equal(NPB_CLUBS.length, 12);
assert.deepEqual(MLB_CLUBS, APB_CLUBS);
assert.deepEqual(NPB_CLUBS, JPB_CLUBS);

const forbiddenRealNames = [
  'Yankees', 'Dodgers', 'Padres', 'Giants', 'Red Sox', 'Mariners', 'Blue Jays', 'Cubs',
  'Braves', 'Astros', 'Phillies', 'Mets', 'Rangers', 'Orioles', 'Twins', 'Diamondbacks',
  'Cardinals', 'Guardians', 'Tigers', 'Rays', 'Royals', 'Brewers', 'Reds', 'Pirates',
  'Angels', 'Athletics', 'Nationals', 'Marlins', 'White Sox', 'Rockies',
  '요미우리', '한신', '소프트뱅크', '오릭스', '지바 롯데', 'DeNA', '야쿠르트', '니혼햄', '주니치', '도요 카프', '세이부', '라쿠텐',
];

for (const club of [...MLB_CLUBS, ...NPB_CLUBS]) {
  for (const bad of forbiddenRealNames) {
    assert.equal(
      club.includes(bad),
      false,
      `Fictional overseas club '${club}' must not contain trademarked token '${bad}'`
    );
  }
}

const abbrs = new Set<string>();
for (const meta of [...Object.values(APB_TEAM_META), ...Object.values(JPB_TEAM_META)]) {
  assert.ok(!abbrs.has(meta.abbr), `Duplicate overseas abbr: ${meta.abbr}`);
  abbrs.add(meta.abbr);
  assert.ok(meta.primaryColor.startsWith('#'));
  assert.ok(meta.secondaryColor.startsWith('#'));
  assert.ok(meta.motif && meta.crestShape);
  assert.equal(meta.mlbId, 0, 'External MLB static ID must be disabled');
  assert.equal(meta.espnAbbr, '', 'External ESPN abbr must be disabled');
}

// 2. Zero external MLB/NPB logo URLs & real NPB gif directory removed
assert.deepEqual(getNpbClubLogoUrls('g'), []);
assert.equal(fs.existsSync(path.resolve(process.cwd(), 'public', 'logos', 'npb')), false);
const logoComponentSrc = fs.readFileSync(
  path.resolve(process.cwd(), 'src', 'components', 'MlbTeamLogo.tsx'),
  'utf8'
);
assert.equal(/mlbstatic\.com|espncdn\.com|p\.npb\.jp/.test(logoComponentSrc), false);

// 3. Legacy real club names resolve cleanly via alias for existing-save compatibility
assert.equal(getMlbClubMeta('Los Angeles Dodgers').koreanName, 'LA 모나크스');
assert.equal(getMlbClubMeta('LA 다저스').abbr, 'LAM');
assert.equal(getMlbClubMeta('San Francisco Giants').koreanName, '샌프란시스코 골든스');
assert.equal(getMlbClubMeta('Detroit Tigers').koreanName, '디트로이트 모터스');
assert.equal(getMlbClubMeta('요미우리 자이언츠').koreanName, '도쿄 오렌지스');
assert.equal(getMlbClubMeta('한신 타이거즈').koreanName, '오사카 뱅갈스');
assert.equal(getMlbClubMeta('후쿠오카 소프트뱅크 호크스').koreanName, '후쿠오카 팔콘스');

// 4. League & text sanitization is idempotent and does not corrupt normal Korean nouns
assert.equal(formatOverseasLeagueLabel('MLB'), 'APB');
assert.equal(formatOverseasLeagueLabel('NPB'), 'JPB');
assert.equal(formatOverseasClubName('Los Angeles Dodgers'), 'LA 모나크스');
assert.equal(formatOverseasClubName('한신 타이거즈'), '오사카 뱅갈스');

const sampleTexts = [
  '장기 레이스 체력 유지 소폭 보조',
  '[MLB 진출] LA 다저스와 5년 계약 체결 — 메이저리그 주전 도전',
  '[NPB 진출] 한신 타이거즈 및 요미우리 자이언츠 관심',
  'MLB 탬파베이 레이스 · AAA 트리플A',
  'APB 피츠버그 스틸맨 · JPB 오사카 뱅갈스',
];
for (const txt of sampleTexts) {
  const once = sanitizeOverseasDisplayText(txt);
  const twice = sanitizeOverseasDisplayText(once);
  assert.equal(twice, once, `sanitizeOverseasDisplayText must be idempotent for '${txt}'`);
}
assert.equal(sanitizeOverseasDisplayText('장기 레이스 체력 유지 소폭 보조'), '장기 레이스 체력 유지 소폭 보조');
assert.equal(
  sanitizeOverseasDisplayText('[MLB 진출] LA 다저스 계약'),
  '[APB 진출] LA 모나크스 계약'
);
assert.equal(
  sanitizeOverseasDisplayText('[NPB 진출] 한신 타이거즈 계약'),
  '[JPB 진출] 오사카 뱅갈스 계약'
);

// 5. Amateur 30-club seed & verified overseas baseline use fictional APB club names
assert.equal(MLB_30_CLUBS_SEED.length, 30);
for (const seedClub of MLB_30_CLUBS_SEED) {
  assert.equal(getOverseasClubMeta(seedClub.clubName).koreanName, seedClub.clubName);
}
for (const ov of buildVerifiedOverseasBaseline(2027)) {
  if (ov.clubName !== 'FA/방출') {
    assert.equal(getOverseasClubMeta(ov.clubName).koreanName, ov.clubName);
  }
}

console.log('ALL OVERSEAS FICTIONAL BRANDING TESTS PASSED');
