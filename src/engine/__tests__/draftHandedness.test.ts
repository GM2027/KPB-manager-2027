import assert from 'node:assert/strict';
import { generate150DraftCandidates } from '../../data/draftPool';
import { createNewCareer } from '../../data/newGameTemplate';
import { pickDraftCandidateForUser } from '../transactions';
import { resolveCandidateHandedness } from '../../utils/handedness';

function run() {
  // 1. 150명 가상 드래프트 풀 전원 투타 정보 생성 및 야구 현실 규칙 검증
  const pool = generate150DraftCandidates(202801, false, 2028);
  assert.equal(pool.length, 150);

  let lhpCount = 0;
  let pitcherCount = 0;
  let lhbCount = 0;
  let batterCount = 0;

  for (const c of pool) {
    assert.ok(c.throws === 'L' || c.throws === 'R', `${c.name} throws 누락`);
    assert.ok(c.bats === 'L' || c.bats === 'R' || c.bats === 'S', `${c.name} bats 누락`);
    const resolved = resolveCandidateHandedness(c);
    assert.equal(resolved.throws, c.throws);
    assert.equal(resolved.bats, c.bats);
    assert.match(resolved.label, /^[좌우]투[좌우양]타$/);

    if (c.role === '투수') {
      pitcherCount += 1;
      if (c.throws === 'L') lhpCount += 1;
    } else {
      batterCount += 1;
      if (c.bats === 'L') lhbCount += 1;
      if (['C', 'SS', '2B', '3B'].includes(c.position)) {
        assert.equal(c.throws, 'R', `내야/포수(${c.position}) ${c.name}는 좌투일 수 없습니다`);
      }
    }
  }

  assert.ok(pitcherCount > 30 && lhpCount >= 5 && lhpCount < pitcherCount * 0.6, `좌완 투수 분포 이상 (${lhpCount}/${pitcherCount})`);
  assert.ok(batterCount > 30 && lhbCount >= 5, `좌타자 분포 이상 (${lhbCount}/${batterCount})`);

  // 2. 새 커리어 아마추어 유망주 & 드래프트 풀 투타 일관성 + 지명 후 실제 선수 프로필 일치 검증
  const career = createNewCareer({ teamId: 'LG', gmName: '투타테스트', seed: 202799, skipPreGameEditor: true });
  career.currentDate = '2027-09-20';
  career.draftState.draftOrder = ['LG', ...career.draftState.draftOrder.filter((t) => t !== 'LG')];
  career.draftState.currentRound = 1;
  career.draftState.currentPickInRound = 1;
  career.draftState.completed = false;

  const prospects = career.amateurAndOverseas?.prospects ?? [];
  assert.ok(prospects.length > 0);
  for (const p of prospects) {
    assert.ok(p.throws === 'L' || p.throws === 'R', `아마추어 ${p.name} throws 누락`);
    assert.ok(p.bats === 'L' || p.bats === 'R' || p.bats === 'S', `아마추어 ${p.name} bats 누락`);
  }

  // 기존 세이브 호환 테스트: 후보에서 throws/bats를 지운 상태에서도 드래프트 보드 표시값 === 지명 후 선수 프로필값
  const targetCand = career.draftState.candidates.find((c) => !c.draftedBy)!;
  delete targetCand.throws;
  delete targetCand.bats;
  const expectedHand = resolveCandidateHandedness(targetCand);

  const { nextCareer } = pickDraftCandidateForUser(career, targetCand.id);
  const pid = `LG-신인-${nextCareer.draftState.season}-${targetCand.id}`;
  const draftedPlayer =
    nextCareer.players[pid] ??
    (nextCareer.pendingDraftedRookies ?? []).find((e) => e.player.id === pid)?.player;

  assert.ok(draftedPlayer, '지명 신인이 선수단 또는 합류 대기 명단에 등록되어야 합니다');
  assert.equal(draftedPlayer.throws, expectedHand.throws, '지명 전 보드 투구손과 지명 후 선수 투구손이 일치해야 합니다');
  assert.equal(draftedPlayer.bats, expectedHand.bats, '지명 전 보드 타격손과 지명 후 선수 타격손이 일치해야 합니다');

  console.log(
    `draftHandedness.test.ts PASSED (150 candidates checked, LHP=${lhpCount}/${pitcherCount}, LHB=${lhbCount}/${batterCount}, drafted=${draftedPlayer.name} ${expectedHand.label})`,
  );
}

run();
