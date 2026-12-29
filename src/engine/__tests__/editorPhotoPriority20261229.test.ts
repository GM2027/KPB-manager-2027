/** 에디터에서 올린 선수 사진은 로스터 패치 사진보다 먼저 보임 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import type { EditorChangeLogEntry } from '../../types/kbo';
import { setActiveCustomPatchPortraits } from '../../utils/customPortraitRegistry';
import { applyPlayerEditToCareer, playerToEditorDraft, undoLastEditorChangeInCareer } from '../editorEngine';
import { markEarlierEditorPhotosInPlace } from '../editorPhoto';
import { resolvePlayerPortraitSync } from '../playerPortraitEngine';
import { migrateAndValidateCareerSave } from '../salaryCapEngine';

const img = (n: string) => `data:image/png;base64,${n}`;
const c = createNewCareer({ teamId: 'LG', gmName: 't', seed: 5, skipPreGameEditor: true });
const id = Object.values(c.players).find((p) => p.teamId === 'LG' && p.category === '국내')!.id;
const src = (career: typeof c) => resolvePlayerPortraitSync(career.players[id]).src;
setActiveCustomPatchPortraits({ [id]: img('PATCH') });
assert.equal(src(c), img('PATCH'), '손대지 않은 선수는 패치 사진');

// 올린 사진이 우선, 다른 항목만 고쳐도 유지
const edit = (career: typeof c, change: object) => applyPlayerEditToCareer(career, { ...playerToEditorDraft(career.players[id]), ...change }, 'INGAME').nextCareer;
const mine = edit(c, { licensedPhotoUrl: img('MINE') });
assert.equal(src(mine), img('MINE'));
const renamed = edit(mine, { name: '새이름' });
assert.equal(src(renamed), img('MINE'));
assert.equal(src(JSON.parse(JSON.stringify(renamed))), img('MINE'), '저장 후 불러와도 유지');

// 기본 사진으로 복원·되돌리기 → 다시 패치 사진
assert.equal(src(edit(mine, { licensedPhotoUrl: '' })), img('PATCH'));
assert.equal(src(undoLastEditorChangeInCareer(mine).nextCareer), img('PATCH'));

// 사진과 관계없는 수정은 패치 사진을 가리지 않음 (패치가 세이브에 넣은 사진 포함)
const embedded = structuredClone(c);
embedded.players[id].licensedPhotoUrl = img('OLDPATCH');
assert.equal(src(edit(embedded, { name: '새이름' })), img('PATCH'));

// 이 패치 전에 올려 둔 사진: 불러올 때 수정 내역을 보고 되살림
const old = structuredClone(mine);
delete old.players[id].editorPhoto;
assert.equal(src(old), img('PATCH'));
assert.equal(src(migrateAndValidateCareerSave(old).career), img('MINE'));
assert.equal(markEarlierEditorPhotosInPlace(embedded.players, [{ targetType: 'PLAYER', targetId: id, diffs: [{ field: 'name' }] } as unknown as EditorChangeLogEntry]), 0);

setActiveCustomPatchPortraits(null);
assert.equal(src(mine), img('MINE'), '패치가 없어도 그대로');
console.log('editorPhotoPriority20261229: ALL PASSED');
