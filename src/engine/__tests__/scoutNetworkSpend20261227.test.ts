/** 국내외 스카우팅 네트워크 확장: 드래프트 화면 상위 8명을 공개하고, 공개할 후보가 없으면 비용을 쓰지 않음 */
import assert from 'node:assert/strict';
import { compareDraftCandidatesForBoard, getDraftCandidateDisplayRange } from '../../data/draftPool';
import { createNewCareer } from '../../data/newGameTemplate';
import { executeOneTimeClubSpend } from '../transactions';

const c = createNewCareer({ teamId: 'LG', gmName: '테스터', seed: 5, skipPreGameEditor: true });
c.finances.cashBalanceBillion = 200;
const board = [...c.draftState.candidates].filter((x) => !x.draftedBy).sort(compareDraftCandidatesForBoard);
board[0] && (c.draftState.candidates.find((x) => x.id === board[0].id)!.scoutAccuracy = '정밀');
const expected = c.draftState.candidates.filter((x) => !x.draftedBy && x.scoutAccuracy !== '정밀').sort(compareDraftCandidatesForBoard).slice(0, 8);

const { nextCareer: n, resultNote } = executeOneTimeClubSpend(c, 'SCOUT');
assert.equal(n.finances.cashBalanceBillion, 190);
const opened = n.draftState.candidates.filter((x) => x.scoutAccuracy === '정밀' && x.id !== board[0].id);
assert.deepEqual(opened.map((x) => x.id).sort((a, b) => a - b), expected.map((x) => x.id).sort((a, b) => a - b), '화면 상위 8명 (이미 공개된 선수는 제외)');
for (const x of expected) {
  assert.ok(resultNote!.includes(x.name) && n.transactionLogs[0].detail!.includes(x.name), '공개된 선수 이름 안내');
  const before = getDraftCandidateDisplayRange(c.careerId, x);
  const after = getDraftCandidateDisplayRange(n.careerId, n.draftState.candidates.find((k) => k.id === x.id)!);
  assert.ok(after.ovrHalfWidth < before.ovrHalfWidth && after.potHalfWidth < before.potHalfWidth);
}

// 드래프트가 끝난 뒤에는 비용·횟수를 쓰지 않음
const done = structuredClone(c);
for (const x of done.draftState.candidates) x.draftedBy = 'KT';
const snapshot = JSON.stringify(done.finances);
assert.throws(() => executeOneTimeClubSpend(done, 'SCOUT'), /공개할 드래프트 후보가 없어/);
assert.equal(JSON.stringify(done.finances), snapshot);
assert.equal(executeOneTimeClubSpend(done, 'BONUS').nextCareer.finances.cashBalanceBillion, 195, '다른 프로그램은 그대로 이용 가능');

console.log('scoutNetworkSpend20261227.test: ALL PASSED');
