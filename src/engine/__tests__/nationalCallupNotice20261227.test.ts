/** 우리 구단 선수 국가대표 발탁 팝업: 새 대회에서 우리 선수가 뽑힌 경우만, 한 번만 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { buildNationalCallupNotices } from '../../utils/nationalCallupNotice';
import { runNationalTeamTournament } from '../franchiseSystems';

const ids = (c: { nationalTeamEvents?: { id: string }[] }) => new Set((c.nationalTeamEvents ?? []).map((e) => e.id));

const base = createNewCareer({ teamId: 'LG', gmName: '테스터', seed: 1227, skipPreGameEditor: true });
base.phase = 'REGULAR_SEASON';
const after = runNationalTeamTournament(base).nextCareer;
const ev = after.nationalTeamEvents![0];
const mine = ev.selectedPlayers.filter((s) => s.teamId === 'LG');
assert.ok(mine.length > 0, '우리 구단 발탁 선수가 있는 조건');

const notices = buildNationalCallupNotices(after, ids(base));
assert.equal(notices.length, 1);
assert.equal(notices[0].tournamentName, ev.tournamentName);
assert.deepEqual(notices[0].rows.map((r) => r.player.id), mine.map((s) => s.playerId), '우리 선수만 표시');
assert.ok(notices[0].rows.every((r) => r.dutyEndRound === after.activeNationalTeamDuty!.endRound), '결장 종료 라운드 표시');
assert.equal(buildNationalCallupNotices(after, ids(after)).length, 0, '이미 알린 대회는 다시 띄우지 않음');

// 정규시즌이 끝난 뒤 대회는 결장 없음
const late = structuredClone(base);
late.gamesPlayed = late.totalRegularGames;
const lateRows = buildNationalCallupNotices(runNationalTeamTournament(late).nextCareer, new Set()).flatMap((n) => n.rows);
assert.ok(lateRows.length > 0 && lateRows.every((r) => r.dutyEndRound === null));

// 다른 구단 선수만 뽑히면 알리지 않음
const others = structuredClone(base);
for (const p of Object.values(others.players)) if (p.teamId === 'LG') p.overseasTrainingLocation = '테스트 연수';
assert.equal(buildNationalCallupNotices(runNationalTeamTournament(others).nextCareer, new Set()).length, 0);

console.log('nationalCallupNotice20261227: ALL PASSED');