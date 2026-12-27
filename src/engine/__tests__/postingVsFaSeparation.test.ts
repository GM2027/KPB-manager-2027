import { setThreeSeasonRecord } from './overseasRecordFixture';
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  evaluateMlbPostingReadiness,
  isPlayerActiveFaStatus,
  submitMlbPosting,
} from '../transactions';
import {
  generateEndOfSeasonPostingRequests,
  processOffseasonOtherClubMlbPostings,
  recordMlbExportPlayer,
  resolvePlayerComplaint,
} from '../franchiseSystems';
import {
  evaluateOverseasFaMlbOffer,
  isOverseasFaEligible,
  resolveRemainingAiFaCompetitionInPlace,
  syncFaCompetitionMarketInPlace,
} from '../faCompetitionEngine';
import { buildStoveLeagueReport } from '../stoveLeagueSpringCampEngine';
import { SeededRng } from '../rng';
import {
  ensureAmateurAndOverseasStateInPlace,
  signEligibleKboAlumniReturnee,
} from '../amateurOverseasEngine';
import {
  getOverseasReturneeContractTerms,
  runAiClubsOverseasReturneeMarketInPlace,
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

// 3. 실제 게임플레이 순서(amateurAndOverseas가 이미 초기화된 상태에서 recordMlbExportPlayer 호출)에서도
//    포스팅 vs 해외FA originCategory 분리 + FA 신분 선수 포스팅 면담/요청 차단 검증
{
  const career = createNewCareer({ teamId: 'LG', gmName: '실전순서검증', seed: 20271223 });
  // 실제 게임처럼 amateurAndOverseas가 먼저 초기화된 상태
  const ovState = ensureAmateurAndOverseasStateInPlace(career);
  const hhPlayers = Object.values(career.players).filter(
    (p) => p.teamId === '한화' && p.category === '국내' && p.rosterTier === '1군'
  );
  const postedPlayer = hhPlayers[0];
  const overseasFaPlayer = hhPlayers[1];

  postedPlayer.formerTeamId = '한화';
  postedPlayer.rosterTier = '해외이적';
  recordMlbExportPlayer(career, postedPlayer, '뉴욕 양키스', 4, 52, '2027-12-03', '포스팅');

  overseasFaPlayer.formerTeamId = '한화';
  overseasFaPlayer.rosterTier = '해외이적';
  recordMlbExportPlayer(career, overseasFaPlayer, '시애틀 매리너스', 3, 30, '2027-12-04', '해외FA');

  const postedOv = ovState.overseasPlayers.find((o) => o.name === postedPlayer.name)!;
  const faOv = ovState.overseasPlayers.find((o) => o.name === overseasFaPlayer.name)!;
  assert.equal(postedOv.originCategory, 'KBO출신(포스팅)', 'Pre-initialized overseas state must tag Posting as KBO출신(포스팅)');
  assert.equal(faOv.originCategory, 'KBO출신(해외FA)', 'Pre-initialized overseas state must tag Overseas FA as KBO출신(해외FA)');

  // 해외 FA 선수가 방출대기일 때 AI 해외복귀 fallback이 원소속 강제 복귀를 실행하지 않고
  // overseasReturnPool의 자유복귀 경로를 유지하는지 확인 (cand.signed=true로 풀 루프를 격리해 fallback 루프만 검증)
  faOv.contractYearsRemaining = 0;
  faOv.status = '방출대기';
  faOv.league = 'FA/방출';
  syncEligibleAlumniToOverseasReturnPoolInPlace(career);
  const cand = (career.overseasReturnPool ?? []).find((c) => c.playerName === overseasFaPlayer.name)!;
  assert.equal(cand.returnPath, '해외FA자유복귀');
  cand.signed = true;
  runAiClubsOverseasReturneeMarketInPlace(career, { maxSignings: 5, forceSign: true, roundSeed: 3 });
  assert.notEqual(
    faOv.status,
    'KBO복귀완료',
    'Overseas FA alumni must not be force-returned exclusively to original club via fallback loop'
  );

  // FA 신분 선수는 시즌말 자동 포스팅 요청 대상 제외 + 면담 포스팅지원 차단
  const lgStar = Object.values(career.players).find(
    (p) => p.teamId === 'LG' && p.category === '국내' && p.rosterTier === '1군'
  )!;
  lgStar.serviceYears = 8;
  lgStar.registrationDays = 1160;
  lgStar.ability = 90;
  lgStar.age = 27;
  lgStar.contract.isFAEligible = true;
  lgStar.contract.yearsRemaining = 0;
  lgStar.contract.status = '만료';
  const generated = generateEndOfSeasonPostingRequests(career);
  assert.equal(
    generated.some((p) => p.id === lgStar.id),
    false,
    'FA-status player must not receive end-of-season posting request'
  );
  career.complaints = [
    ...(career.complaints ?? []),
    {
      id: 'cmp-fa-test',
      playerId: lgStar.id,
      playerName: lgStar.name,
      position: lgStar.position,
      reason: '출장기회',
      severity: '경고',
      message: '테스트',
      createdDate: '2027-10-01',
      unresolvedSeries: 0,
      resolved: false,
    },
  ];
  assert.throws(
    () => resolvePlayerComplaint(career, 'cmp-fa-test', '포스팅지원'),
    /FA 신분/,
    'resolvePlayerComplaint(포스팅지원) must reject FA-status players'
  );
}

// 4. 시즌 종료 후 다년계약 잔여 2년+ 8년차 스타가 AI 포스팅 대상에서 부당 제외되지 않고,
//    해외 FA MLB 오퍼가 KBO 8년 장기 총액 비교에 눌리지 않고 정상 경쟁하는지 검증
{
  const career = createNewCareer({ teamId: '한화', gmName: '진출검증', seed: 20271229, skipPreGameEditor: true });
  career.phase = 'OFFSEASON';
  const star = Object.values(career.players).find((p) => p.name === '원태일')!;
  star.serviceYears = 9;
  star.ability = 88;
  setThreeSeasonRecord(star, 2027, '최상위');
  star.potential = 92;
  star.age = 27;
  star.overseasInterest = '적극희망';
  star.contract.yearsRemaining = 4;
  star.contract.isFAEligible = true; // 다년계약 중에도 isFAEligible 플래그가 남아 있는 실제 세이브 케이스
  // 다른 AI 스타는 일시 제외해 원태일만 대상으로 테스트
  for (const p of Object.values(career.players)) {
    if (p.id !== star.id && p.teamId !== career.playerTeamId && p.ability >= 82) {
      p.serviceYears = 3;
      p.registrationDays = 300;
    }
  }
  let postedAtLeastOnce = false;
  for (let seed = 1; seed <= 12; seed++) {
    const snap = structuredClone(career);
    snap.aiPostingProcessedSeason = undefined;
    const res = processOffseasonOtherClubMlbPostings(snap, new SeededRng(seed * 997), {
      seasonKey: 2027,
      postingDate: '2027-11-15',
    });
    if (res.some((p) => p.id === star.id)) {
      postedAtLeastOnce = true;
      break;
    }
  }
  assert.equal(
    postedAtLeastOnce,
    true,
    'Multi-year contracted star (yearsRemaining=4) must remain eligible for AI club MLB posting even if isFAEligible=true'
  );

  // 해외 FA 선수(안우준 OVR 86, 적극희망) MLB 오퍼 점수 경쟁력 검증
  const ahn = structuredClone(Object.values(career.players).find((p) => p.name === '안우준')!);
  ahn.age = 28;
  setThreeSeasonRecord(ahn, 2027, '최상위');
  ahn.serviceYears = 8;
  ahn.rosterTier = 'FA';
  ahn.overseasInterest = '적극희망';
  ahn.contract.yearsRemaining = 0;
  ahn.contract.isFAEligible = true;
  assert.equal(isOverseasFaEligible(ahn), true);
  let strongMlbOfferCount = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const offer = evaluateOverseasFaMlbOffer(career, ahn, '2027-11-26', new SeededRng(seed * 131));
    if (offer && offer.score >= 125) strongMlbOfferCount += 1;
  }
  assert.ok(
    strongMlbOfferCount >= 3,
    `Prime OVR 86 overseas FA with 적극희망 should receive competitive MLB offers (score>=125), got ${strongMlbOfferCount}/10`
  );

  // 5. 개막 직전 미계약 FA 정리(resolveRemainingAiFaCompetitionInPlace)에서 원클럽맨 레전드라도
  //    더 강한 MLB 해외 FA 오퍼가 있으면 강제 잔류로 가로채지 않고 MLB 계약을 우선 처리하는지 검증
  const mlbAnchorCareer = createNewCareer({ teamId: '한화', gmName: '개막정리검증', seed: 20271230, skipPreGameEditor: true });
  mlbAnchorCareer.phase = 'OFFSEASON';
  const anchor = Object.values(mlbAnchorCareer.players).find((p) => p.name === '김도용')!;
  anchor.age = 26;
  anchor.serviceYears = 8;
  anchor.rosterTier = 'FA';
  anchor.formerTeamId = 'KIA';
  anchor.contract.yearsRemaining = 0;
  anchor.contract.isFAEligible = true;
  syncFaCompetitionMarketInPlace(mlbAnchorCareer, '2027-11-26');
  const anchorNeg = mlbAnchorCareer.faCompetition!.negotiations[anchor.id];
  assert.ok(anchorNeg, 'Anchor negotiation should exist');
  anchorNeg.mlbStatus = 'MLB제안접수';
  anchorNeg.mlbOffer = {
    mlbTeam: 'Los Angeles Dodgers',
    years: 5,
    guaranteedUsdMillions: 95,
    krwEquivalentBillion: 1282.5,
    score: 175,
    evaluationNote: '테스트 최정상 오퍼',
    submittedDate: '2027-11-26',
  };
  resolveRemainingAiFaCompetitionInPlace(mlbAnchorCareer, '2028-03-10');
  assert.equal(
    anchorNeg.mlbStatus,
    'MLB진출확정',
    'Strong MLB overseas FA offer must be resolved before forced lifetime-anchor KBO retention'
  );
  assert.equal(anchor.rosterTier, '해외이적');

  // 6. 백필 시 contractStartSeason 보존 + 스토브리그 리포트 해외 FA 뉴스 '해외진출' 태그 검증
  mlbAnchorCareer.amateurAndOverseas = undefined;
  const backfilled = ensureAmateurAndOverseasStateInPlace(mlbAnchorCareer);
  const backfilledAnchor = backfilled.overseasPlayers.find((o) => o.name === anchor.name);
  assert.ok(backfilledAnchor, 'Backfilled overseas player should exist');
  assert.equal(
    backfilledAnchor.contractStartSeason,
    mlbAnchorCareer.season + 1,
    'Backfilled KBO overseas player must preserve contractStartSeason for upcoming debut rollover'
  );

  const stove = buildStoveLeagueReport(mlbAnchorCareer);
  const mlbMove = stove.leagueHotMoves.find((m) => m.headline.includes('해외 FA APB 진출 확정'));
  assert.ok(mlbMove, 'Stove league hot moves should include overseas FA MLB signing');
  assert.equal(mlbMove.tag, '해외진출', 'Overseas FA MLB signing must be tagged 해외진출, not FA');
}

console.log('postingVsFaSeparation.test.ts: ALL PASSED');
