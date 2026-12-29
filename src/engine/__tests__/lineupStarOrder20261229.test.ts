/** 추천 타순에서 팀 최고 타자가 하위 타선으로 밀리지 않는지 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import type { CoachTacticalStyle, TeamId } from '../../types/kbo';
import { optimizeBattingLineup } from '../lineupOptimizer';

const career = createNewCareer({ teamId: 'LG', gmName: '타순', seed: 2027, skipPreGameEditor: true });
const styles: CoachTacticalStyle[] = ['밸런스', '빅볼·공격야구', '스몰볼·기동력', '육성·데이터', '투수전·불펜운용'];
const teams: TeamId[] = ['LG', 'KT', 'SSG', 'NC', '두산', 'KIA', '롯데', '삼성', '한화', '키움'];

for (const team of teams) {
  for (const tacticalStyleOverride of styles) {
    const { slots } = optimizeBattingLineup(career, team, { tacticalStyleOverride });
    assert.equal(new Set(slots.map((s) => s.playerId)).size, 9);
    const best = [...slots].sort((a, b) => b.ability - a.ability)[0];
    assert.ok(best.order >= 2 && best.order <= 4, `${team} ${tacticalStyleOverride}: ${best.playerName} ${best.order}번`);
  }
}

// 컨디션이 다소 나쁜 간판타자도 중심 타선을 지킴
for (const team of teams) {
  const c = structuredClone(career);
  const first = optimizeBattingLineup(c, team).slots;
  const best = [...first].sort((a, b) => b.ability - a.ability)[0];
  c.players[best.playerId].form = -3;
  c.players[best.playerId].fatigue = 60;
  const after = optimizeBattingLineup(c, team).slots.find((s) => s.playerId === best.playerId);
  assert.ok(after && after.order <= 5, `${team}: 컨디션 저하 후 ${after?.order}번`);
}

// 직접 고정한 타순은 그대로 우선
const pinned = structuredClone(career);
const star = [...optimizeBattingLineup(pinned, 'LG').slots].sort((a, b) => b.ability - a.ability)[0];
pinned.teams.LG.lineupPins = [{ playerId: star.playerId, order: 7 }];
assert.equal(optimizeBattingLineup(pinned, 'LG').slots[6].playerId, star.playerId);

console.log('lineupStarOrder20261229.test: ALL PASSED');
