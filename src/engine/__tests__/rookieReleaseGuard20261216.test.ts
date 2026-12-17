import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { lookupRealKboPitcherHandedness } from '../../data/playerMetadata';
import {
  isRecentDrafteeProtected,
  processCoachDevelopmentalDecisionsInPlace,
  restoreWronglyReleasedDrafteesInPlace,
} from '../developmentalEngine';
import { getTeamRetiredNumbers } from '../franchiseSystems';
import { migrateAndValidateCareerSave } from '../salaryCapEngine';
import { Player, TeamId } from '../../types/kbo';

function makeStagnantDraftee(base: Player, teamId: TeamId, draftYear: number): Player {
  return {
    ...structuredClone(base),
    id: `test-draftee-${draftYear}`,
    name: `테스트신인${draftYear}`,
    teamId,
    category: '국내',
    rosterTier: '육성',
    age: 25,
    ability: 50,
    potential: 58,
    militaryStatus: '군필',
    injury: null,
    overseasTrainingLocation: undefined,
    draftYear,
    acquisitionInfo: { type: '드래프트', draftYear, draftRound: 9, draftPick: 85, label: `${draftYear} 9R` },
  } as Player;
}

// 1) 입단 2시즌 이내 드래프트 신인은 코칭스태프 성장 정체 자동 방출(FA 공시) 대상이 아니다
{
  const career = createNewCareer({ teamId: 'LG', gmName: '신인보호', seed: 20261216 });
  career.phase = 'OFFSEASON';
  const aiTeam: TeamId = 'KT';
  const base = Object.values(career.players).find((p) => p.teamId === aiTeam && p.category === '국내')!;
  // 다른 육성선수가 먼저 방출되지 않도록 기존 KT 육성선수를 정리
  for (const p of Object.values(career.players)) {
    if (p.teamId === aiTeam && p.rosterTier === '육성') p.rosterTier = '2군';
  }
  const rookie = makeStagnantDraftee(base, aiTeam, career.season);
  career.players[rookie.id] = rookie;
  assert.equal(isRecentDrafteeProtected(rookie, career.season), true);
  processCoachDevelopmentalDecisionsInPlace(career, getTeamRetiredNumbers);
  assert.equal(career.players[rookie.id].rosterTier, '육성', 'Fresh draftee must not be auto-released to FA');

  // 입단 3번째 시즌부터는 기존 규칙대로 정리 대상
  const veteran = makeStagnantDraftee(base, aiTeam, career.season - 2);
  career.players[veteran.id] = veteran;
  processCoachDevelopmentalDecisionsInPlace(career, getTeamRetiredNumbers);
  assert.equal(career.players[veteran.id].rosterTier, 'FA', 'Third-season stagnant developmental player can still be released');
}

// 2) 구 세이브: 잘못 방출돼 FA 시장에 남아 있는 신인은 원 소속 구단 육성선수로 복구
{
  const career = createNewCareer({ teamId: 'LG', gmName: '신인복구', seed: 20261217 });
  const base = Object.values(career.players).find((p) => p.teamId === 'KIA' && p.category === '국내')!;
  const rookie = makeStagnantDraftee(base, 'KIA', career.season);
  rookie.rosterTier = 'FA';
  rookie.formerTeamId = 'KIA';
  rookie.uniformNumber = undefined;
  rookie.releaseDate = `${career.season}-06-01`;
  rookie.releaseNote = `${career.season} 코칭스태프 판단 육성선수 자동 방출`;
  rookie.contract = { ...rookie.contract, status: '만료', annualSalary: 0, yearsRemaining: 0 };
  career.players[rookie.id] = rookie;
  // 다른 구단과 이미 계약한 선수는 건드리지 않음
  const signed = makeStagnantDraftee(base, 'NC', career.season);
  signed.id = 'test-draftee-signed';
  signed.formerTeamId = 'KIA';
  signed.rosterTier = '2군';
  signed.releaseNote = `${career.season} 코칭스태프 판단 육성선수 자동 방출`;
  career.players[signed.id] = signed;

  const { career: migrated, warnings } = migrateAndValidateCareerSave(career);
  const r = migrated.players[rookie.id];
  assert.equal(r.rosterTier, '육성');
  assert.equal(r.teamId, 'KIA');
  assert.equal(r.contract.status, '확정');
  assert.ok(typeof r.uniformNumber === 'number');
  assert.ok(warnings.some((w) => w.includes('드래프트 신인')));
  assert.equal(migrated.players[signed.id].teamId, 'NC');
  assert.equal(migrated.players[signed.id].rosterTier, '2군');
  assert.deepEqual(restoreWronglyReleasedDrafteesInPlace(migrated), [], 'Repair is idempotent');
}

// 3) 가상 리그 전환(2026-12-18): 실존 선수 투타 정보 표는 비어 있고, 모든 선수는 투타 정보를 가진다
{
  const hand = lookupRealKboPitcherHandedness('__removed_real_name__', 'SSG', 'D2027-008');
  assert.ok(!hand, '실존 선수 투타 정보 없음');
  const career = createNewCareer({ teamId: 'SSG', gmName: '투타확인', seed: 7 });
  const pitchers = Object.values(career.players).filter((x) => x.teamId === 'SSG' && x.role === '투수');
  assert.ok(pitchers.length > 10);
  assert.ok(pitchers.every((p) => p.throws === 'L' || p.throws === 'R'), '가상 투수 투구 손');
}

console.log('rookieReleaseGuard20261216: 3 passed');
