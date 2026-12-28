/** 울산 웨일즈 드래프트 후보: 이름이 바뀌어도 한 명으로 유지, 지명 후 울산에서 빠짐, 예전 저장 파일 정리 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import type { CareerSave } from '../../types/kbo';
import { applyRosterPatchToCareerInPlace, parseRosterPatchZip, buildSampleRosterPatchZip } from '../rosterPatchEngine';
import { injectUndraftedUlsanPlayersIntoDraft, syncUlsanDraftIdentitiesInPlace } from '../specialFuturesEngine';
import { pickDraftCandidateForUser } from '../transactions';

const SCHOOL = '울산 웨일즈 (드래프트 참가)';
const make = (): CareerSave => createNewCareer({ teamId: '한화', gmName: '테스터', seed: 5, skipPreGameEditor: true });
const cands = (c: CareerSave) => c.draftState.candidates.filter((x) => x.school === SCHOOL);
const waiting = (c: CareerSave) =>
  c.ulsanWhales!.roster.filter((u) => !u.isForeign && !u.hasKboDraftHistory && !u.transferredToTeamId);

const sample = await parseRosterPatchZip(buildSampleRosterPatchZip(), 'sample.zip');
const base = make();
const patch = {
  ...sample,
  teams: {},
  overseasPlayers: [],
  preGameEditorStore: undefined,
  players: waiting(base).map((u, i) => ({ id: u.id, matchName: u.name, name: `새이름${i}`, createIfMissing: false })),
} as typeof sample;
const count = waiting(base).length;
assert.ok(count > 10);
assert.equal(cands(base).length, count);

// 1) 패치 후 후보도 새 이름, 다시 편입해도 중복 없음
const c = make();
applyRosterPatchToCareerInPlace(c, patch);
injectUndraftedUlsanPlayersIntoDraft(c, c.draftState);
assert.equal(cands(c).length, count);
assert.ok(cands(c).every((x) => x.name.startsWith('새이름')));
assert.deepEqual(cands(c).map((x) => x.name).sort(), waiting(c).map((u) => u.name).sort());

assert.ok(!Object.values(c.players).some((p) => p.name.startsWith('새이름')), '이름이 같은 다른 구단 선수는 그대로');

// 2) 지명하면 구단에 한 명, 울산과 후보에서는 빠짐
const target = cands(c)[0];
const openDraft = (x: CareerSave): CareerSave => {
  x.phase = 'REGULAR_SEASON';
  x.currentDate = `${x.season}-09-17`;
  x.gamesPlayed = Math.max(x.gamesPlayed, x.totalRegularGames - 10);
  x.draftState.draftOrder = ['한화', ...x.draftState.draftOrder.filter((t) => t !== '한화')];
  return x;
};
const owners = (x: CareerSave, id: string) =>
  [...Object.values(x.players), ...(x.pendingDraftedRookies ?? []).map((e) => e.player)].filter(
    (p) => p.rookieInfo?.ulsanPlayerId === id
  );
const after = pickDraftCandidateForUser(openDraft(c), target.id).nextCareer;
const id = target.ulsanPlayerId!;
assert.equal(owners(after, id).length, 1);
assert.equal(owners(after, id)[0].name, target.name);
assert.ok(!waiting(after).some((u) => u.id === id));
injectUndraftedUlsanPlayersIntoDraft(after, after.draftState);
assert.ok(!cands(after).some((x) => x.ulsanPlayerId === id && !x.draftedBy));

// 3) 예전 저장 파일: 가명으로 지명된 선수 + 울산에 남은 실명 선수 + 중복 후보
const old = pickDraftCandidateForUser(openDraft(make()), cands(base)[0].id).nextCareer;
const oldId = cands(base)[0].ulsanPlayerId!;
const drafted = owners(old, oldId)[0];
const teamPlayersBefore = Object.keys(old.players).length + (old.pendingDraftedRookies ?? []).length;
delete drafted.rookieInfo!.ulsanPlayerId;
const up = old.ulsanWhales!.roster.find((u) => u.id === oldId)!;
up.transferredToTeamId = undefined;
for (const u of old.ulsanWhales!.roster) if (!u.isForeign && !u.hasKboDraftHistory) u.name = `실명${u.id}`;
let nextId = Math.max(...old.draftState.candidates.map((x) => x.id));
for (const x of [...cands(old)]) {
  const uid = x.ulsanPlayerId!;
  delete x.ulsanPlayerId;
  old.draftState.candidates.push({ ...structuredClone(x), id: ++nextId, name: `실명${uid}`, draftedBy: undefined });
}
syncUlsanDraftIdentitiesInPlace(old);
assert.equal(drafted.name, `실명${oldId}`);
assert.equal(up.transferredToTeamId, drafted.teamId);
const left = cands(old).filter((x) => !x.draftedBy);
assert.equal(new Set(left.map((x) => x.ulsanPlayerId)).size, left.length);
assert.ok(left.every((x) => x.name.startsWith('실명')));
assert.equal(Object.keys(old.players).length + (old.pendingDraftedRookies ?? []).length, teamPlayersBefore);

// 4) 여러 번 실행해도 결과가 같음
const snap = JSON.stringify([old.ulsanWhales, old.draftState]);
syncUlsanDraftIdentitiesInPlace(old);
assert.equal(JSON.stringify([old.ulsanWhales, old.draftState]), snap);

console.log('ulsanDraftIdentity20261228.test: ALL PASSED');
