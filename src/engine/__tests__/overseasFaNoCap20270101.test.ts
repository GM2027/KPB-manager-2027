/** 해외 FA 진출은 구단별·리그 전체 인원 제한이 없다 (포스팅만 구단당 연 1명) */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { resolveRemainingAiFaCompetitionInPlace, syncFaCompetitionMarketInPlace } from '../faCompetitionEngine';
import { isMilitaryServing } from '../militaryEngine';
import { getClubSeasonMlbPostingRecords } from '../postingRules';
import { releaseExpiredFaPlayersToMarket } from '../transactions';
import { setThreeSeasonRecord } from './overseasRecordFixture';
import type { TeamId } from '../../types/kbo';

const c = createNewCareer({ teamId: 'LG', gmName: '테스터', seed: 20270101, skipPreGameEditor: true });
c.phase = 'OFFSEASON';
const pick = (tid: TeamId, n: number) =>
  Object.values(c.players)
    .filter((p) => p.teamId === tid && p.category === '국내' && p.role === '타자' && p.rosterTier === '1군' && !p.isTwoWay && !isMilitaryServing(p.militaryStatus))
    .slice(0, n);
// 삼성 4명 + 우리 구단 2명 + KT 2명이 같은 해 해외 FA 자격을 얻음
const stars = [...pick('삼성', 4), ...pick('LG', 2), ...pick('KT', 2)];
for (const p of stars) {
  Object.assign(p, { serviceYears: 9, age: 27, birthDate: `${c.season - 27}-05-01`, ability: 88, overseasInterest: '적극희망', signedAsFaSeason: undefined });
  Object.assign(p.contract, { status: '확정', years: 1, yearsRemaining: 0, startSeason: c.season, endSeason: c.season, isFAEligible: true, pendingExtension: undefined });
  setThreeSeasonRecord(p, c.season, '최상위');
}
const ids = new Set(stars.map((p) => p.id));
releaseExpiredFaPlayersToMarket(c);
const state = syncFaCompetitionMarketInPlace(c, `${c.season}-11-18`);
const offered = Object.values(state.negotiations).filter((n) => ids.has(n.playerId) && n.mlbOffer);
assert.ok(offered.length >= 6, `해외 제안 ${offered.length}/8 (예전에는 리그 전체 최대 3명)`);

for (const n of offered) {
  n.mlbOffer!.score = 500;
  n.mlbOffer!.guaranteedUsdMillions = 60;
}
resolveRemainingAiFaCompetitionInPlace(c, `${c.season}-12-10`);
const gone = (c.mlbExports ?? []).filter((m) => m.exportRoute === '해외FA' && stars.some((p) => p.name === m.playerName));
assert.ok(gone.length >= 4, `해외 FA 진출 ${gone.length}명`);
assert.ok(stars.filter((p) => p.formerTeamId === '삼성' && c.players[p.id].rosterTier === '해외이적').length >= 2, '한 구단에서 여러 명 진출 가능');
assert.equal(getClubSeasonMlbPostingRecords(c, 'LG').length, 0, '해외 FA 진출은 포스팅 한도를 쓰지 않음');

console.log('overseasFaNoCap20270101: ALL PASSED');
