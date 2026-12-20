import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  evaluateMlbPostingReadiness,
  isPlayerActiveFaStatus,
  submitMlbPosting,
} from '../transactions';
import { recordMlbExportPlayer } from '../franchiseSystems';
import {
  ensureAmateurAndOverseasStateInPlace,
  signEligibleKboAlumniReturnee,
} from '../amateurOverseasEngine';
import {
  getOverseasReturneeContractTerms,
  signOverseasReturnee,
  syncEligibleAlumniToOverseasReturnPoolInPlace,
} from '../deepFranchise';

// 1. FA 신분 선수는 포스팅 대상에서 완전 분리 (자격 판정 + 신청 차단)
{
  const career = createNewCareer({ teamId: '한화', gmName: '구분검증', seed: 20271221 });
  career.phase = 'OFFSEASON';
  const domestic = Object.values(career.players).find(
    (p) => p.teamId === '한화' && p.category === '국내' && p.rosterTier === '1군'
  )!;
  domestic.serviceYears = 8;
  domestic.registrationDays = 1160;
  domestic.ability = 86;
  domestic.age = 27;
  domestic.contract.isFAEligible = true;
  domestic.contract.yearsRemaining = 0;
  domestic.contract.status = '만료';

  assert.equal(isPlayerActiveFaStatus(domestic), true, 'Expired FA-eligible player is active FA status');
  const readiness = evaluateMlbPostingReadiness(domestic, career);
  assert.equal(readiness.eligible, false, 'FA-status player must NOT be posting eligible');
  assert.throws(
    () => submitMlbPosting(career, domestic.id),
    /FA 신분/,
    'submitMlbPosting must reject FA-status players'
  );

  // 반면 구단과 계약이 남아 있는 7시즌 선수는 포스팅 신청 가능
  domestic.contract.isFAEligible = false;
  domestic.contract.yearsRemaining = 2;
  domestic.contract.status = '확정';
  domestic.serviceYears = 7;
  domestic.registrationDays = 1015;
  assert.equal(isPlayerActiveFaStatus(domestic), false);
  const contractedReadiness = evaluateMlbPostingReadiness(domestic, career);
  assert.equal(contractedReadiness.eligible, true, 'Contracted 7-season player must be posting eligible');
}

// 2. 포스팅 진출 vs 해외 FA 진출 → 해외파 originCategory 분리 & 복귀 규정(원소속 단독 vs 전 구단 자유) 검증
{
  const career = createNewCareer({ teamId: 'LG', gmName: '복귀검증', seed: 20271222 });
  career.finances.cashBalanceBillion = 500;
  const hhPlayers = Object.values(career.players).filter(
    (p) => p.teamId === '한화' && p.category === '국내' && p.rosterTier === '1군'
  );
  const postedPlayer = hhPlayers[0];
  const overseasFaPlayer = hhPlayers[1];

  // (a) 한화 소속 선수 A: MLB 포스팅 진출
  postedPlayer.formerTeamId = '한화';
  postedPlayer.rosterTier = '해외이적';
  recordMlbExportPlayer(career, postedPlayer, 'LA 다저스', 4, 48, '2027-12-01', '포스팅');

  // (b) 한화 소속 선수 B: MLB 해외 FA 진출
  overseasFaPlayer.formerTeamId = '한화';
  overseasFaPlayer.rosterTier = '해외이적';
  recordMlbExportPlayer(career, overseasFaPlayer, '샌프란시스코 자이언츠', 3, 36, '2027-12-02', '해외FA');

  // 해외파 상태 동기화
  const ovState = ensureAmateurAndOverseasStateInPlace(career);
  const postedOv = ovState.overseasPlayers.find((o) => o.name === postedPlayer.name)!;
  const faOv = ovState.overseasPlayers.find((o) => o.name === overseasFaPlayer.name)!;
  assert.ok(postedOv && faOv, 'Both exported players should sync into overseasPlayers');
  assert.equal(postedOv.originCategory, 'KBO출신(포스팅)', 'Posting export must be tagged KBO출신(포스팅)');
  assert.equal(faOv.originCategory, 'KBO출신(해외FA)', 'Overseas FA export must be tagged KBO출신(해외FA)');

  // 두 선수 모두 해외 계약 종료 → 국내 복귀 가능 상태 전환
  postedOv.contractYearsRemaining = 0;
  postedOv.status = '방출대기';
  postedOv.league = 'FA/방출';
  faOv.contractYearsRemaining = 0;
  faOv.status = '방출대기';
  faOv.league = 'FA/방출';

  // 해외 복귀 풀 동기화
  syncEligibleAlumniToOverseasReturnPoolInPlace(career);
  const postedCand = (career.overseasReturnPool ?? []).find((c) => c.playerName === postedPlayer.name)!;
  const faCand = (career.overseasReturnPool ?? []).find((c) => c.playerName === overseasFaPlayer.name)!;
  assert.equal(postedCand.returnPath, '포스팅·임의탈퇴복귀');
  assert.equal(faCand.returnPath, '해외FA자유복귀');

  // 타 구단(LG)에서 계약 조건 & 영입 시도:
  // - 포스팅 진출자는 원소속(한화) 단독 복귀권이므로 LG 영입 차단!
  const postedTermsForLg = getOverseasReturneeContractTerms(postedCand, 'LG');
  assert.equal(postedTermsForLg.hasOriginalClub, true);
  assert.throws(
    () => signOverseasReturnee(career, postedCand.id),
    /포스팅 진출 선수|원소속 구단/,
    'Non-original club must NOT sign Posting returnee'
  );
  assert.throws(
    () => signEligibleKboAlumniReturnee(career, postedOv.permanentId),
    /포스팅 진출 선수|원소속 구단/,
    'Non-original club must NOT sign Posting returnee via alumni panel'
  );

  // - 해외 FA 진출자는 원소속 제한 없이 타 구단(LG) 자유 계약 성공!
  const faTermsForLg = getOverseasReturneeContractTerms(faCand, 'LG');
  assert.equal(faTermsForLg.hasOriginalClub, false, 'Overseas FA returnee has no exclusive original club lock');
  const { nextCareer: afterSignViaPool } = signOverseasReturnee(career, faCand.id);
  const signedFa = Object.values(afterSignViaPool.players).find(
    (p) => p.name === overseasFaPlayer.name && p.teamId === 'LG' && p.rosterTier !== '해외이적'
  );
  assert.ok(signedFa, 'Non-original club (LG) must be able to sign Overseas FA returnee via return pool');

  // - 아마추어·해외파 복귀 심사 화면 경로(signEligibleKboAlumniReturnee)에서도 타 구단(LG) 자유 계약 성공!
  const { nextCareer: afterSignViaAlumni } = signEligibleKboAlumniReturnee(career, faOv.permanentId);
  const signedFa2 = Object.values(afterSignViaAlumni.players).find(
    (p) => p.name === overseasFaPlayer.name && p.teamId === 'LG' && p.rosterTier !== '해외이적'
  );
  assert.ok(signedFa2, 'Non-original club (LG) must be able to sign Overseas FA returnee via alumni panel');
}

console.log('postingVsFaSeparation.test.ts: ALL PASSED');
