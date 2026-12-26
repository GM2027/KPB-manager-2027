import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { sanitizeCareerOvrPotInPlace } from '../../data/v18Importer';
import { advanceFaCompetitionRound } from '../faCompetitionEngine';
import { syncStoredPlayerNamesInPlace } from '../storedPlayerNames';

const base = createNewCareer({ teamId: '한화', gmName: '테스트', seed: 9, skipPreGameEditor: true });
const round = advanceFaCompetitionRound(base) as unknown as { nextCareer?: typeof base };
const career = round.nextCareer ?? (round as unknown as typeof base);
const negotiations = Object.values(career.faCompetition?.negotiations ?? {});
const target = negotiations.find((n) => career.players[n.playerId]?.v18SourceId);
assert.ok(target, 'FA 협상 기록이 있어야 함');
const player = career.players[target.playerId];
const oldName = player.name;
const bidsBefore = JSON.stringify(negotiations.map((n) => n.bids));

// 이름만 바뀐 세이브를 불러오면 FA 입찰 기록·거래 내역의 이름도 새 이름으로
player.name = '홍테스트';
career.transactionLogs.unshift({
  id: 'tx-test', date: '2027-01-01', type: 'FA', teamId: career.playerTeamId,
  summary: `${oldName} 선수, ${oldName}의 계약`, detail: `${oldName}아카데미`,
} as unknown as (typeof career.transactionLogs)[number]);
const saved = structuredClone(career);
sanitizeCareerOvrPotInPlace(career);
assert.equal(career.faCompetition!.negotiations[target.playerId].playerName, '홍테스트');
const log = career.transactionLogs.find((l) => l.id === 'tx-test')!;
assert.equal(log.summary, '홍테스트 선수, 홍테스트의 계약');
assert.equal(log.detail, `${oldName}아카데미`, '이름이 아닌 낱말은 그대로');
assert.equal(JSON.stringify(Object.values(career.faCompetition!.negotiations).map((n) => n.bids)), bidsBefore, '입찰 내용 유지');

// 같은 이름의 다른 사람이 있으면 문장은 바꾸지 않음
const other = Object.values(saved.players).find((p) => p.id !== player.id)!;
other.name = oldName;
syncStoredPlayerNamesInPlace(saved, [[oldName, '홍테스트']]);
assert.ok(saved.transactionLogs.find((l) => l.id === 'tx-test')!.summary.startsWith(oldName));

// 두 번 적용해도 결과가 같음
assert.equal(syncStoredPlayerNamesInPlace(career, [[oldName, '홍테스트']]), 0);
console.log('storedPlayerNames20261226 ok');
