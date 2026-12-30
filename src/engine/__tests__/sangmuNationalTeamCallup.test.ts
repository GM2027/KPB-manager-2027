import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  applyEarlyMilitaryExemptionDischargeInPlace,
  executeNationalTeamTournament,
  getScheduledNationalTournamentsForSeason,
  releaseReturnedNationalTeamPlayers,
} from '../franchiseSystems';
import { applyPlayerEditToCareer, playerToEditorDraft } from '../editorEngine';
import { isMilitaryServing, isSangmuServing } from '../militaryEngine';
import { SeededRng } from '../rng';
import { Player } from '../../types/kbo';

function setupCareerForYear(season: number) {
  const career = createNewCareer({ teamId: '한화', gmName: '국대테스트', seed: 20270501 });
  career.season = season;
  career.gamesPlayed = 80;
  return career;
}

function makeSangmuStar(
  career: ReturnType<typeof createNewCareer>,
  id: string,
  overrides: Partial<Player>
): Player {
  const base = Object.values(career.players).find(
    (p) => p.teamId === '한화' && p.category === '국내' && p.role === (overrides.role ?? '투수')
  )!;
  const clone: Player = {
    ...JSON.parse(JSON.stringify(base)),
    id,
    name: overrides.name ?? '상무에이스',
    teamId: overrides.teamId ?? '한화',
    category: '국내',
    role: overrides.role ?? '투수',
    position: overrides.position ?? 'SP',
    age: overrides.age ?? 23,
    ability: overrides.ability ?? 88,
    potential: overrides.potential ?? 92,
    form: 2,
    injury: null,
    overseasTrainingLocation: undefined,
    rosterTier: '대기',
    gameDayActive: false,
    militaryStatus: '복무 중',
    militaryServiceBranch: overrides.militaryServiceBranch ?? '상무',
    militaryEnlistDate: `${career.season - 1}-12-01`,
    militaryDischargeDate: `${career.season + 1}-06-15`,
    militaryEnlistedSeason: career.season - 1,
    militaryReturnSeason: career.season + 1,
    militaryReturnRound: 72,
    uniformNumber: 112, // 육성 출신 100번대 → 복귀 시 정식 0~99 등번호로 재발급 검증
    contract: {
      ...base.contract,
      status: '만료',
      yearsRemaining: 0,
      endSeason: career.season - 1,
    },
    ...overrides,
  };
  career.players[id] = clone;
  return clone;
}

// 1. 올림픽(2028) — 상무 에이스는 차출되고, 현역 일반병은 차출되지 않으며, 메달 획득 시 즉시 원소속팀 조기 전역 복귀
{
  const career = setupCareerForYear(2028);
  const sangmuAce = makeSangmuStar(career, 'test-sangmu-ace', {
    name: '상무특급투수',
    teamId: '한화',
    role: '투수',
    position: 'SP',
    pitchRole: '선발',
    ability: 92,
    potential: 95,
    age: 23,
    militaryServiceBranch: '상무',
  });
  const activeDutyAce = makeSangmuStar(career, 'test-active-duty-ace', {
    name: '현역일반병투수',
    teamId: '한화',
    role: '투수',
    position: 'SP',
    pitchRole: '선발',
    ability: 95,
    potential: 97,
    age: 24,
    militaryServiceBranch: '현역',
  });

  // 올림픽 메달을 확실히 확보하도록 시드 탐색
  const olySpec = getScheduledNationalTournamentsForSeason(2028).find((s) => s.key.includes('OLY'))!;
  assert.ok(olySpec, '2028 Olympics spec should exist');

  let finalCareer = career;
  let finalEvent = null;
  for (let seed = 1; seed <= 50; seed++) {
    const trial = JSON.parse(JSON.stringify(career));
    trial.rngState = seed * 777;
    const ev = executeNationalTeamTournament(trial, new SeededRng(seed * 777), olySpec, false);
    // 소집만으로는 병역 특례·전역이 일어나지 않고, 소집 기간이 끝나야 결과가 나온다
    assert.equal(ev.pending, true);
    assert.equal(trial.players[sangmuAce.id].militaryStatus, '복무 중');
    trial.gamesPlayed = ev.resultRound!;
    releaseReturnedNationalTeamPlayers(trial, trial.gamesPlayed, '2028-08-01');
    assert.ok(!ev.pending);
    if (ev.militaryExemptionGranted) {
      finalCareer = trial;
      finalEvent = ev;
      break;
    }
  }
  assert.ok(finalEvent && finalEvent.militaryExemptionGranted, 'Should produce a medal-winning Olympics run');

  // 상무 에이스 차출 + fromSangmu 마킹 확인
  const pickedSangmu = finalEvent!.selectedPlayers.find((s) => s.playerId === sangmuAce.id);
  assert.ok(pickedSangmu, 'Sangmu ace must be selected for National Team');
  assert.equal(pickedSangmu!.fromSangmu, true, 'Selected entry must preserve fromSangmu flag');

  // 현역 일반병은 절대 차출되지 않아야 함
  const pickedActiveDuty = finalEvent!.selectedPlayers.find((s) => s.playerId === activeDutyAce.id);
  assert.equal(pickedActiveDuty, undefined, 'Active-duty soldier must NOT be selected for National Team');

  // 군면제 확정 즉시 원소속팀('한화') 조기 전역 복귀 검증
  const returned = finalCareer.players[sangmuAce.id];
  assert.equal(returned.teamId, '한화', 'Must remain on original club');
  assert.equal(returned.militaryStatus, '예술·체육요원', 'Military status must become 예술·체육요원');
  assert.equal(isMilitaryServing(returned.militaryStatus), false, 'Must no longer be serving');
  assert.equal(isSangmuServing(returned), false, 'Must no longer be in Sangmu');
  assert.equal(returned.militaryServiceBranch, undefined, 'Branch cleared');
  assert.equal(returned.militaryDischargeDate, undefined, 'Discharge date cleared');
  assert.equal(returned.militaryReturnSeason, undefined, 'Return season cleared');
  assert.equal(returned.rosterTier, '2군', 'Immediately moved out of 대기 into active club 2군 roster');
  assert.equal(returned.nationalTeamDuty, null, 'No 6-game lockout blocking immediate club availability');
  assert.ok(
    typeof returned.uniformNumber === 'number' && returned.uniformNumber >= 0 && returned.uniformNumber <= 99,
    'Official 2-digit uniform number restored'
  );
  assert.equal(returned.contract.status, '확정', 'Expired contract restored for current season');
  assert.ok((returned.contract.yearsRemaining ?? 0) >= 1, 'Contract has active remaining year');

  // 조기 전역 뉴스 발행 확인
  const hasEarlyDischargeNews = (finalCareer.newsFeed ?? []).some(
    (n) => n.headline.includes('병역특례 조기 전역') && n.headline.includes('상무특급투수')
  );
  assert.equal(hasEarlyDischargeNews, true, 'Early discharge return news must be published');
}

// 2. 병역특례 없는 대회(APBC 2029) — 상무 유망주 차출은 가능하되 군면제 미부여이므로 상무 복무 유지
{
  const career = setupCareerForYear(2029);
  const sangmuBatter = makeSangmuStar(career, 'test-sangmu-apbc', {
    name: '상무거포내야',
    teamId: '삼성',
    role: '타자',
    position: 'SS',
    ability: 91,
    potential: 94,
    age: 22,
    militaryServiceBranch: '상무',
  });
  const apbcSpec = getScheduledNationalTournamentsForSeason(2029).find((s) => s.key.includes('APBC'))!;
  assert.ok(apbcSpec, '2029 APBC spec should exist');

  const ev = executeNationalTeamTournament(career, new SeededRng(42), apbcSpec, false);
  career.gamesPlayed = ev.resultRound!;
  releaseReturnedNationalTeamPlayers(career, career.gamesPlayed, '2029-08-01');
  const picked = ev.selectedPlayers.find((s) => s.playerId === sangmuBatter.id);
  assert.ok(picked, 'Sangmu U-25 star should be selected for APBC');
  assert.equal(picked!.fromSangmu, true);
  assert.equal(ev.militaryExemptionGranted, false);

  const after = career.players[sangmuBatter.id];
  assert.equal(after.militaryStatus, '복무 중', 'Still serving in Sangmu after non-exemption tournament');
  assert.equal(after.rosterTier, '대기', 'Remains on Sangmu roster tier');
  assert.ok((after.nationalTeamBonusDays ?? 0) > 0, 'Still receives KBO FA reward days');
}

// 3. applyEarlyMilitaryExemptionDischargeInPlace 직접 호출 시 상무 지원 목록 정리 및 멱등성 검증
{
  const career = setupCareerForYear(2027);
  const p = makeSangmuStar(career, 'test-direct-discharge', {
    name: '상무조기전역자',
    teamId: 'LG',
    role: '타자',
    position: 'CF',
  });
  career.sangmuApplicantIds = [p.id];
  const dischargedFirst = applyEarlyMilitaryExemptionDischargeInPlace(career, p, {
    tournamentName: '2026 아시안게임',
    resultTitle: '우승',
    dateStr: '2027-09-25',
    emitNews: true,
  });
  assert.equal(dischargedFirst, true);
  assert.equal(p.rosterTier, '2군');
  assert.equal(p.militaryStatus, '예술·체육요원');
  assert.equal(career.sangmuApplicantIds.includes(p.id), false);

  const dischargedSecond = applyEarlyMilitaryExemptionDischargeInPlace(career, p, {
    tournamentName: '2026 아시안게임',
    resultTitle: '우승',
    dateStr: '2027-09-25',
    emitNews: true,
  });
  assert.equal(dischargedSecond, false, 'Idempotent when already resolved');
}

// 4. 에디터에서 상무 복무 선수를 '면제'로 변경 시 '대기'에 고착되지 않고 자동 '2군' 복귀 + 정식 등번호 배정
{
  const career = setupCareerForYear(2027);
  const p = makeSangmuStar(career, 'test-editor-exempt', {
    name: '에디터면제복귀',
    teamId: 'LG',
    role: '투수',
    position: 'RP',
    uniformNumber: 118,
  });
  const draft = playerToEditorDraft(p);
  draft.militaryStatus = '면제';
  // 사용자가 rosterTier('대기')를 수동 변경하지 않았더라도 자동 '2군' 복귀해야 함
  const { nextCareer } = applyPlayerEditToCareer(career, draft, 'INGAME');
  const edited = nextCareer.players[p.id];
  assert.equal(edited.militaryStatus, '면제');
  assert.equal(edited.rosterTier, '2군', 'Editor exemption must auto-return from 대기 to 2군');
  assert.ok(
    typeof edited.uniformNumber === 'number' && edited.uniformNumber <= 99,
    'Editor exemption must restore official 0~99 uniform number'
  );
}

console.log('sangmuNationalTeamCallup.test.ts: ALL PASSED');
