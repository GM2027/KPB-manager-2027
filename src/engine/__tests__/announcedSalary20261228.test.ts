/** 구단이 발표한 2027 연봉 반영: 새 게임, 개막 전 세이브, 이름이 바뀐 세이브 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { applyRealistic2027SalariesInPlace } from '../../data/verifiedSalaries';

const ID = '2026-OB-47';
const c = createNewCareer({ teamId: 'LG', gmName: '테스터', seed: 5, skipPreGameEditor: true });
const originalName = c.players[ID].name;
assert.equal(c.players[ID].contract.annualSalary, 10);
assert.equal(c.players[ID].contract.totalValue, 10);
assert.equal(c.players[ID].contract.endSeason, 2027);

const oldSave = (edit: (x: typeof c) => void = () => {}) => {
  const s = structuredClone(c);
  s.players[ID].contract = {
    ...s.players[ID].contract, annualSalary: 3.05, totalValue: 3.05,
    note: '2027 보류선수 (v18 재보정 DB) · 2026 확정 연봉 기준 (2027 연봉 미발표)',
  };
  edit(s);
  applyRealistic2027SalariesInPlace(s, () => false, (p) => (p.id === ID ? originalName : undefined));
  return s.players[ID].contract.annualSalary;
};
assert.equal(oldSave(), 10, '개막 전 기존 세이브');
assert.equal(oldSave((s) => { s.players[ID].name = '패치이름'; }), 10, '로스터 패치로 이름이 바뀐 세이브');
assert.equal(oldSave((s) => { s.gamesPlayed = 3; }), 3.05, '경기를 시작한 세이브는 유지');
assert.equal(oldSave((s) => { s.players[ID].contract.note = '직접 재계약'; }), 3.05, '재계약한 선수는 유지');

// 발표되지 않은 다른 선수는 그대로
const other = Object.values(c.players).find((p) => p.contract.note?.endsWith('(2027 연봉 미발표)'))!;
const s2 = structuredClone(c);
applyRealistic2027SalariesInPlace(s2, () => false);
assert.deepEqual(s2.players[other.id].contract, other.contract);

console.log('announcedSalary20261228.test: ALL PASSED');
