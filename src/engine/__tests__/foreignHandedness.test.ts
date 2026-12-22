import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  getForeignScoutMarket,
  signForeignCandidate,
  signTempInjuryForeignCandidate,
} from '../transactions';
import { dispatchOverseasScout } from '../franchiseSystems';
import { resolveForeignCandidateHandedness } from '../../utils/handedness';

function run() {
  const career = createNewCareer({ teamId: 'LG', gmName: '외인투타검증', seed: 202744, skipPreGameEditor: true });

  // 1. 스카우트 마켓 전원 투타 생성 + 스카우팅 노트 좌완/우완 힌트 정합성 검증
  const market = getForeignScoutMarket(career);
  assert.ok(market.length >= 8, '외국인 스카우트 마켓에 후보가 존재해야 합니다');

  for (const c of market) {
    assert.ok(c.throws === 'L' || c.throws === 'R', `${c.name} throws 누락`);
    assert.ok(c.bats === 'L' || c.bats === 'R' || c.bats === 'S', `${c.name} bats 누락`);
    if (c.scoutingNote.includes('좌완')) {
      assert.equal(c.throws, 'L', `${c.name}는 좌완 노트이므로 throws='L'이어야 합니다`);
    }
    if (c.scoutingNote.includes('우완')) {
      assert.equal(c.throws, 'R', `${c.name}는 우완 노트이므로 throws='R'이어야 합니다`);
    }
  }

  // 2. 기존 세이브 호환 + 일반 외국인 교체 영입 시 마켓 표시 투타 === 실제 영입 선수 투타
  const myForeignPitcher = Object.values(career.players).find(
    (p) =>
      p.teamId === 'LG' &&
      p.category === '외국인' &&
      p.role === '투수' &&
      (p.rosterTier === '1군' || p.rosterTier === '2군')
  )!;
  const targetCand = market.find((c) => c.category === '외국인' && c.role === '투수' && c.throws === 'L')
    ?? market.find((c) => c.category === '외국인' && c.role === '투수')!;

  const legacyCand = { ...targetCand };
  delete legacyCand.throws;
  delete legacyCand.bats;
  const expectedHand = resolveForeignCandidateHandedness(legacyCand);

  const { nextCareer: afterSign } = signForeignCandidate(career, legacyCand, myForeignPitcher.id);
  const signedPlayer = Object.values(afterSign.players).find(
    (p) => p.teamId === 'LG' && p.name === targetCand.name && p.rosterTier !== '제외후보'
  );
  assert.ok(signedPlayer, '영입된 외국인 선수가 구단에 등록되어야 합니다');
  assert.equal(signedPlayer.throws, expectedHand.throws, '계약 전 표시 투구손과 영입 후 투구손이 일치해야 합니다');
  assert.equal(signedPlayer.bats, expectedHand.bats, '계약 전 표시 타격손과 영입 후 타격손이 일치해야 합니다');

  // 3. 6주 부상 대체 외국인 영입 투타 일치 검증
  const injuredCareer = structuredClone(career);
  injuredCareer.phase = 'REGULAR_SEASON';
  const injuredForeign = Object.values(injuredCareer.players).find(
    (p) => p.teamId === 'LG' && p.category === '외국인' && p.role === '타자' && p.rosterTier === '1군'
  )!;
  injuredForeign.injury = {
    id: 'test-inj-foreign',
    playerId: injuredForeign.id,
    playerName: injuredForeign.name,
    teamId: 'LG',
    description: '햄스트링 파열',
    severity: '장기',
    daysTotal: 56,
    daysRemaining: 50,
    occurredRound: 1,
    occurredDate: '2027-04-15',
  };
  const tempCand = market.find((c) => c.category === '외국인' && c.role === '타자')!;
  const tempExpected = resolveForeignCandidateHandedness(tempCand);
  const { nextCareer: afterTemp } = signTempInjuryForeignCandidate(injuredCareer, tempCand, injuredForeign.id);
  const signedTemp = Object.values(afterTemp.players).find(
    (p) => p.teamId === 'LG' && p.name === tempCand.name && p.tempForeignReplacement?.originalPlayerId === injuredForeign.id
  );
  assert.ok(signedTemp, '6주 부상 대체 외국인이 등록되어야 합니다');
  assert.equal(signedTemp.throws, tempExpected.throws);
  assert.equal(signedTemp.bats, tempExpected.bats);

  // 4. 해외 스카우트 파견 발굴 선수 투타 생성 검증
  const { nextCareer: afterScout } = dispatchOverseasScout(career, '미국 AAA');
  const discovered = afterScout.scoutMissions?.[0]?.discoveredCandidate;
  assert.ok(discovered, '해외 스카우트 파견 발굴 후보가 생성되어야 합니다');
  assert.ok(discovered.throws === 'L' || discovered.throws === 'R');
  assert.ok(discovered.bats === 'L' || discovered.bats === 'R' || discovered.bats === 'S');

  console.log(
    `foreignHandedness.test.ts PASSED (market=${market.length}, signed=${signedPlayer.name} ${expectedHand.label}, temp=${signedTemp.name} ${tempExpected.label}, scouted=${discovered.name} ${resolveForeignCandidateHandedness(discovered).label})`,
  );
}

run();
