/** 해외 스카우트 파견으로 발굴한 후보도 직전 소속팀이 표시되고, 영입 뒤에도 유지됨 */
import assert from 'node:assert/strict';
import { sanitizeOverseasDisplayText } from '../../data/overseasLeagueBranding';
import { createNewCareer } from '../../data/newGameTemplate';
import { dispatchOverseasScout } from '../franchiseSystems';
import { getForeignLastSeasonLine } from '../foreignLastSeason';
import { getForeignScoutMarket, signForeignCandidate } from '../transactions';

const base = createNewCareer({ teamId: 'LG', gmName: '테스터', seed: 1227, skipPreGameEditor: true });
base.phase = 'OFFSEASON';
base.finances.cashBalanceBillion = 500;
/** 새 파견지: 국적 · 구분 · 파견비 · 능력 범위 · 작년 성적 리그 */
const added: Record<string, [RegExp, string, number, number, number, string]> = {
  '호주 ABL': [/^호주$/, '아시아쿼터', 2.5, 74, 82, 'ABL'],
  '멕시코 LMB': [/^(멕시코|도미니카|베네수엘라|쿠바|미국)$/, '외국인', 3.5, 80, 88, 'LMB'],
  '베네수엘라 LVBP': [/^베네수엘라$/, '외국인', 3.5, 80, 88, 'LVBP'],
  '쿠바 CNS': [/^쿠바$/, '외국인', 3.5, 80, 88, 'CNS'],
  '미국 독립리그': [/^미국$/, '외국인', 2, 74, 81, '미국 독립리그'],
  '일본 독립리그': [/^일본$/, '아시아쿼터', 1.5, 68, 76, '일본 독립리그'],
};
const league = { '미국 AAA': /^(AAA|APB) /, '일본 NPB 2군': /^JPB .+\(2군\)$/, '중남미 윈터리그': /^LIDOM /, '대만 CPBL': /^CPBL /, '호주 ABL': /^ABL /, '멕시코 LMB': /^LMB /, '베네수엘라 LVBP': /^LVBP /, '쿠바 CNS': /^CNS /, '미국 독립리그': /^미국 독립리그 /, '일본 독립리그': /^일본 독립리그 / } as const;

for (const region of Object.keys(league) as (keyof typeof league)[]) {
  const c = dispatchOverseasScout(base, region).nextCareer;
  const found = structuredClone(c.scoutMissions![0].discoveredCandidate!);
  assert.match(found.previousLeagueClub ?? '', league[region], region);
  const spec = added[region];
  if (spec) {
    const [nat, category, cost, lo, hi, lastLeague] = spec;
    assert.match(found.nationality ?? '', nat);
    assert.equal(found.category, category);
    assert.ok(found.ability >= lo && found.ability <= hi, `${region} ${found.ability}`);
    assert.ok(found.suggestedTotalUsd <= (category === '아시아쿼터' ? 200000 : 1000000), '몸값 상한');
    assert.equal(c.finances.cashBalanceBillion, 500 - cost, '파견비');
    assert.equal(getForeignLastSeasonLine(found, 2026).league, lastLeague);
  }
  assert.equal(sanitizeOverseasDisplayText(found.previousLeagueClub), found.previousLeagueClub, '표시할 때 구단명이 깨지지 않음');
  const shown = getForeignScoutMarket(c).find((x) => x.id === found.id)!;
  assert.equal(shown.previousLeagueClub, found.previousLeagueClub);

  // 이전 버전에서 발굴해 둔 후보: 팀이 비어 있어도 시장에서 항상 같은 팀으로 표시
  delete c.virtualForeignMarket!.find((x) => x.id === found.id)!.previousLeagueClub;
  assert.equal(getForeignScoutMarket(c).find((x) => x.id === found.id)!.previousLeagueClub, found.previousLeagueClub);

  // 영입 후에도 유지
  const same = Object.values(c.players).filter((p) => p.teamId === 'LG' && p.category === found.category && p.rosterTier !== '해외이적');
  for (const p of same) p.rosterTier = '제외후보';
  const signed = signForeignCandidate(c, shown).nextCareer;
  assert.equal(Object.values(signed.players).find((p) => p.name === found.name && p.teamId === 'LG')!.previousLeagueClub, found.previousLeagueClub);
}
for (const x of getForeignScoutMarket(base)) assert.ok(x.previousLeagueClub, x.name + ' 직전 소속 있음');

console.log('scoutedPreviousClub20261227.test: ALL PASSED');
