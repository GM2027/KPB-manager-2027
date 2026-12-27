import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { ensureBenchCoachesInPlace } from '../../data/coachesData';
import { exportCareerJson, sanitizeCareerForStorage } from '../../storage/careerStorage';
import { applyCoachEditToCareer } from '../editorEngine';
import type { CareerSave, Coach, TeamId } from '../../types/kbo';

const base = createNewCareer({ teamId: 'LG', gmName: '테스터', seed: 2027, skipPreGameEditor: true });
const faOf = (c: CareerSave, id: string) => c.faCoaches?.find((x) => x.id === id);
const rename = (c: CareerSave, coach: Coach, teamId: TeamId | 'FA', name: string) =>
  applyCoachEditToCareer(c, coach.id, { teamId, name, ability: 41 }, 'INGAME').nextCareer;
/** 저장 → 불러오기에서 코치에 일어나는 처리 */
const reload = (c: CareerSave): CareerSave => {
  const next = JSON.parse(JSON.stringify(sanitizeCareerForStorage(c))) as CareerSave;
  ensureBenchCoachesInPlace(next);
  return next;
};

// 1. FA 코치 전원을 고친 뒤 저장·불러오기를 반복해도 이름과 능력치가 유지됨
{
  const targets = [...(base.faCoaches ?? [])];
  assert.ok(targets.length > 120, `FA 코치 수 ${targets.length}`);
  let c = structuredClone(base);
  targets.forEach((t, i) => {
    c = rename(c, t, 'FA', `수정코치${i}`);
  });
  c = reload(reload(c));
  targets.forEach((t, i) => {
    assert.equal(faOf(c, t.id)?.name, `수정코치${i}`);
    assert.equal(faOf(c, t.id)?.ability, 41);
  });
  assert.equal(c.faCoaches?.length, targets.length, '원래 이름의 복제본이 생기지 않음');
  assert.equal(JSON.parse(exportCareerJson(c)).faCoaches.length, targets.length);
}

// 2. FA 코치의 새 이름이 구단 코치의 현재·원래 이름과 같아도 사라지지 않음 (수정 순서 무관)
{
  const fa = base.faCoaches![0];
  const club = base.coaches['KIA'][3];
  let a = rename(structuredClone(base), club, 'KIA', '다른이름');
  a = reload(rename(a, fa, 'FA', club.name));
  assert.equal(faOf(a, fa.id)?.name, club.name);
  assert.ok(!a.faCoaches!.some((x) => x.name === fa.name));

  let b = rename(structuredClone(base), fa, 'FA', club.name);
  b = reload(rename(b, club, 'KIA', '다른이름'));
  assert.equal(faOf(b, fa.id)?.name, club.name);
  assert.equal(b.coaches['KIA'][3].name, '다른이름');
}

console.log('coachEditPersistence20261227: ALL PASSED');
