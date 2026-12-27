/** 해외 스카우트 파견: 도착 시점, 마켓 갱신·시즌 전환 뒤 후보 유지 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import type { CareerSave } from '../../types/kbo';
import { dispatchOverseasScout } from '../franchiseSystems';
import { simulateNextRegularSeries } from '../simulator';
import { enterNextSeasonOffseason, getForeignScoutMarket, refreshVirtualForeignMarket } from '../transactions';

const make = (): CareerSave => {
  const c = createNewCareer({ teamId: 'LG', gmName: '테스터', seed: 5, skipPreGameEditor: true });
  c.finances.cashBalanceBillion = 200;
  return c;
};
const rank = (c: CareerSave, id: string) => getForeignScoutMarket(c).findIndex((x) => x.id === id);

// 개막 전: 바로 맨 위에 등록되고, 마켓을 갱신해도 남음
const pre = dispatchOverseasScout(make(), '미국 AAA').nextCareer;
const preId = pre.scoutMissions![0].discoveredCandidate!.id;
assert.equal(rank(pre, preId), 0);
const refreshed = refreshVirtualForeignMarket(pre).nextCareer;
assert.equal(rank(refreshed, preId), 0, '갱신 뒤에도 유지');
assert.equal(refreshed.virtualForeignMarket!.length, 11);
const names = refreshed.virtualForeignMarket!.map((x) => x.name);
assert.equal(new Set(names).size, names.length, '이름 중복 없음');
assert.notEqual(refreshed.virtualForeignMarket![1].id + names[1], pre.virtualForeignMarket![1].id + pre.virtualForeignMarket![1].name, '나머지 후보는 갱신됨');

// 이미 영입한(목록에서 빠진) 후보는 되살아나지 않음
const signed = structuredClone(pre);
signed.virtualForeignMarket = signed.virtualForeignMarket!.filter((x) => x.id !== preId);
assert.equal(rank(refreshVirtualForeignMarket(signed).nextCareer, preId), -1);

// 정규시즌: 6경기 뒤 도착
let r = make();
r.phase = 'REGULAR_SEASON';
r = simulateNextRegularSeries(r).nextCareer;
r = dispatchOverseasScout(r, '일본 NPB 2군').nextCareer;
const mission = r.scoutMissions![0];
assert.equal(mission.status, '진행중');
assert.equal(mission.completedRound, r.gamesPlayed + 6);
assert.equal(rank(r, mission.discoveredCandidate!.id), -1);
while (r.gamesPlayed < mission.completedRound) r = simulateNextRegularSeries(r).nextCareer;
assert.equal(r.scoutMissions![0].status, '완료');
assert.equal(rank(r, mission.discoveredCandidate!.id), 0);

// 시즌 종료 후 발굴한 후보는 다음 시즌 시장에도 유지, 시즌 중 발굴한 예전 후보는 정리
let o = r;
o.phase = 'OFFSEASON';
o.gamesPlayed = o.totalRegularGames;
o.currentDate = `${o.season}-11-20`;
o = dispatchOverseasScout(o, '대만 CPBL').nextCareer;
const offId = o.scoutMissions![0].discoveredCandidate!.id;
const rolled = enterNextSeasonOffseason(o).nextCareer;
assert.equal(rolled.season, o.season + 1);
assert.equal(rank(rolled, offId), 0, '다음 시즌에도 유지');
assert.equal(rank(rolled, mission.discoveredCandidate!.id), -1);

console.log('overseasScoutDispatch20261228.test: ALL PASSED');
