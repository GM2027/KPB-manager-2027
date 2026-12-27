/** 해외 스카우트 파견으로 발굴한 후보도 직전 소속팀이 표시되고, 영입 뒤에도 유지됨 */
import assert from 'node:assert/strict';
import { sanitizeOverseasDisplayText } from '../../data/overseasLeagueBranding';
import { createNewCareer } from '../../data/newGameTemplate';
import { dispatchOverseasScout } from '../franchiseSystems';
import { getForeignScoutMarket, signForeignCandidate } from '../transactions';

const base = createNewCareer({ teamId: 'LG', gmName: '테스터', seed: 1227, skipPreGameEditor: true });
base.phase = 'OFFSEASON';
base.finances.cashBalanceBillion = 500;
const league = { '미국 AAA': /^(AAA|APB) /, '일본 NPB 2군': /^JPB .+\(2군\)$/, '중남미 윈터리그': /^LIDOM /, '대만 CPBL': /^CPBL / } as const;

for (const region of Object.keys(league) as (keyof typeof league)[]) {
  const c = dispatchOverseasScout(base, region).nextCareer;
  const found = structuredClone(c.scoutMissions![0].discoveredCandidate!);
  assert.match(found.previousLeagueClub ?? '', league[region], region);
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
