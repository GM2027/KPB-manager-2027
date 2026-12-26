import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { getActiveTeamIds } from '../../data/kboTeams';
import { buildSeasonReport, listSeasonReports } from '../seasonReportEngine';
import { migrateAndValidateCareerSave } from '../salaryCapEngine';
import { simulateNextRegularSeries } from '../simulator';
import { computeStandings } from '../stats';
import { advanceToNextSeason } from '../transactions';
import type { CareerSave, TeamId } from '../../types/kbo';

// 시즌 결산 보고서: 실제 경기 기록과 일치 · 연도 전환 뒤에도 보존 · 옛 세이브 호환

const user: TeamId = '삼성';
let c: CareerSave = createNewCareer({ teamId: user, gmName: '테스트', seed: 77 });
c.phase = 'REGULAR_SEASON';
for (let i = 0; i < 4; i++) c = simulateNextRegularSeries(c).nextCareer;

// 1) 시즌이 끝나지 않았으면 보고서를 만들지 않는다
assert.equal(buildSeasonReport(c), null, '시즌 중에는 결산 없음');
assert.equal(listSeasonReports(c).length, 0);

// 짧은 시즌으로 마무리한 상태를 만든다
c = structuredClone(c);
c.totalRegularGames = c.gamesPlayed;
c.phase = 'OFFSEASON';
c.postseason.champion = user;
const before = JSON.stringify(c);
const report = buildSeasonReport(c)!;
assert.ok(report, '시즌 종료 후 결산 생성');
assert.equal(JSON.stringify(c), before, '결산 계산이 세이브를 바꾸지 않음');

// 2) 순위·승패·월별·관중·재정이 실제 기록과 같다
const mine = c.gamesLedger.filter((g) => !g.isPostseason && (g.awayTeam === user || g.homeTeam === user));
const wins = mine.filter((g) => g.winner === user).length;
const row = computeStandings(c.gamesLedger, getActiveTeamIds(c)).find((r) => r.teamId === user)!;
assert.equal(report.regular.wins, wins);
assert.equal(report.regular.rank, row.rank);
assert.equal(report.months.reduce((a, m) => a + m.wins, 0), wins, '월별 승수 합 = 시즌 승수');
assert.equal(report.home.wins + report.away.wins, wins, '홈·원정 승수 합 = 시즌 승수');
assert.equal(report.months.reduce((a, m) => a + m.runsScored, 0), row.runsScored);
assert.equal(report.rankTrend.at(-1)!.rank, row.rank, '마지막 순위 지점 = 최종 순위');
assert.equal(report.rankTrend.at(-1)!.games, mine.length);
assert.equal(report.finance.attendance, mine.filter((g) => g.homeTeam === user).reduce((a, g) => a + (g.attendance ?? 0), 0));
assert.equal(report.finance.revenue, Number(c.finances.seasonRevenueBillion.toFixed(1)));
const near = (rows: [string, number][], total: number) => Math.abs(rows.reduce((a, [, v]) => a + v, 0) - total) < 0.6;
assert.ok(near(report.finance.income, report.finance.revenue), '수입 항목 합계 = 총수입');
assert.ok(near(report.finance.spending, report.finance.expense), '지출 항목 합계 = 총지출');

// 3) 수상자는 우리 구단 선수이며 시즌 기록이 있다
for (const p of [report.mvp, report.bestPitcher, report.bestBatter]) {
  assert.ok(p, '대표 선수 선정');
  const pl = c.players[p!.playerId];
  assert.ok(pl.teamId === user || pl.formerTeamId === user, '우리 구단 선수');
}
assert.ok(report.mvp!.war >= report.bestPitcher!.war && report.mvp!.war >= report.bestBatter!.war);
for (const a of report.acquisitions) assert.equal(a.grade === '보류', a.war === null);

// 4) 시즌 결과별 분위기 구분
assert.equal(report.result, 'CHAMPION');
const other = structuredClone(c);
other.postseason.champion = getActiveTeamIds(c).find((t) => t !== user)!;
assert.notEqual(buildSeasonReport(other)!.result, 'CHAMPION');
const last = computeStandings(c.gamesLedger, getActiveTeamIds(c)).at(-1)!.teamId;
other.playerTeamId = last;
other.postseason.champion = getActiveTeamIds(c).find((t) => t !== last)!;
assert.equal(buildSeasonReport(other)!.result, 'LOWER');

// 5) 연도를 넘겨도 같은 보고서가 보존되고, 저장·불러오기 뒤에도 남는다
const next = advanceToNextSeason(c, { enterOffseasonFirst: true }).nextCareer;
assert.equal(next.gamesLedger.length, 0);
assert.equal(next.seasonReports?.length, 1);
assert.deepEqual(next.seasonReports![0].regular, report.regular);
assert.deepEqual(next.seasonReports![0].mvp, report.mvp);
const loaded = migrateAndValidateCareerSave(JSON.parse(JSON.stringify(next))).career;
assert.deepEqual(loaded.seasonReports, JSON.parse(JSON.stringify(next.seasonReports)));
assert.equal(listSeasonReports(loaded)[0].season, report.season);

// 6) 보존본이 없는 옛 세이브도 오류 없이 빈 목록을 돌려준다
const old = structuredClone(loaded);
delete old.seasonReports;
assert.deepEqual(listSeasonReports(old), []);

console.log('✅ seasonReport20261226 통과');
