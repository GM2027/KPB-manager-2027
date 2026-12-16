/**
 * 신인왕 수상 기준 강화 (사용자 요청 2026.12.16) — 기준 충족 신인이 있으면 수상자는 반드시 그중에서
 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import type { Player } from '../../types/kbo';
import { meetsRookieAwardStandard, runRookieOfYearPressVote } from '../kboAwardsEngine';

let passed = 0;
const t = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
};

const career = createNewCareer({ teamId: 'LG', seed: 20261216 });
const season = career.season;
career.gamesPlayed = 0; // 시즌 종료 기준(진행률 1.0)

function makeRookie(p: Player) {
  p.category = '국내';
  p.serviceYears = 1;
  p.age = 20;
  p.birthDate = `${season - 20}-04-01`;
  p.debutYear = season;
  p.draftYear = season;
  p.acquisitionInfo = undefined;
  p.rookieEligibility = undefined;
  p.historicalSeasons = [];
  p.careerStats = { seasons: 0, G: 0, AB: 0, H: 0, HR: 0, RBI: 0, R: 0, BB: 0, SO: 0, SB: 0 };
  p.careerHits = 0;
  p.careerTeamHistory = [{ teamLabel: p.teamId, teamId: p.teamId, league: 'KBO', fromSeason: season }];
  p.rosterTier = '1군';
}

// 다른 선수들은 신인왕 자격이 없도록 이번 시즌 기록 제거
for (const p of Object.values(career.players)) {
  p.stats = { G: 0, PA: 0, AB: 0, H: 0, B2: 0, B3: 0, HR: 0, TB: 0, RBI: 0, R: 0, BB: 0, HBP: 0, SO: 0, SF: 0, SB: 0 };
  p.pitchingStats = undefined as unknown as Player['pitchingStats'];
}
const batters = Object.values(career.players).filter((p) => p.role === '타자' && p.rosterTier === '1군' && !p.isTwoWay);
const solid = batters[0];
const empty = batters.find((p) => p.teamId !== solid.teamId)!;
makeRookie(solid);
makeRookie(empty);
// 기준 충족: 120경기 · OPS .850 수준
solid.stats = { G: 120, PA: 440, AB: 390, H: 117, B2: 22, B3: 3, HR: 14, TB: 187, RBI: 62, R: 60, BB: 42, HBP: 4, SO: 80, SF: 4, SB: 10, defensiveInnings: 950 };
// 기준 미달: 출장은 더 많지만 OPS .560 (누적 기록으로만 표를 받던 유형)
empty.stats = { G: 140, PA: 560, AB: 520, H: 120, B2: 15, B3: 1, HR: 9, TB: 164, RBI: 70, R: 66, BB: 30, HBP: 2, SO: 130, SF: 6, SB: 25, defensiveInnings: 1150 };

t('수상 기준 판정: 충족 / 미달', () => {
  assert.equal(meetsRookieAwardStandard(solid, 3.0), true);
  assert.equal(meetsRookieAwardStandard(empty, 0.4), false);
  // WAR 부족이면 출장·OPS 가 좋아도 미달
  assert.equal(meetsRookieAwardStandard(solid, 0.8), false);
});

t('기준 충족 신인이 있으면 수상자는 그중에서', () => {
  const r = runRookieOfYearPressVote(career, { season });
  assert.ok(r.entries.length >= 1);
  assert.equal(r.entries[0].playerId, solid.id, `1위 ${r.entries[0].playerName}`);
});

console.log(`rookieAward20261216: ${passed} passed`);
