import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  advanceFaCompetitionRound,
  evaluateFaGradeAndComp,
  getMaxRealisticFaYears,
  syncFaCompetitionMarketInPlace,
} from '../faCompetitionEngine';
import { BatterStats, PitcherStats } from '../../types/kbo';

function run() {
  const career = createNewCareer({ teamId: 'LG', gmName: 'FA인플레가드', seed: 203701, skipPreGameEditor: true });
  career.season = 2037;
  career.phase = 'OFFSEASON';
  career.currentDate = '2037-11-26';

  // 1. 2037년 통산 타율 .232 / OPS .684 유격수(고OVR·고잠재력·장기근속)가 초특급 장기 폭등 계약(9년 500억+)을 받지 않도록 차단
  const ss = structuredClone(
    Object.values(career.players).find((p) => p.teamId === 'LG' && p.position === 'SS' && p.rosterTier === '1군')!
  );
  ss.id = 'test-2037-low-ops-ss';
  ss.name = '테스트유격';
  ss.age = 26;
  ss.ability = 86;
  ss.potential = 91;
  ss.serviceYears = 8;
  ss.rosterTier = 'FA';
  ss.formerTeamId = 'LG';
  ss.contract = {
    ...ss.contract,
    status: 'FA',
    years: 1,
    yearsRemaining: 0,
    annualSalary: 6.5,
    totalValue: 6.5,
    isFAEligible: true,
    faGrade: 'A',
  };
  ss.stats = {
    ...(ss.stats as BatterStats),
    G: 135,
    PA: 520,
    AB: 465,
    H: 108,
    B2: 18,
    B3: 2,
    HR: 8,
    RBI: 45,
    R: 55,
    BB: 42,
    SO: 112,
    SB: 14,
    HBP: 6,
    SF: 5,
    TB: 154,
  };
  ss.historicalSeasons = [
    { season: 2036, team: 'LG', G: 135, PA: 520, AB: 465, H: 108, HR: 8, AVG: 0.232, OBP: 0.304, SLG: 0.38, OPS: 0.684 },
    { season: 2035, team: 'LG', G: 130, PA: 490, AB: 440, H: 102, HR: 7, AVG: 0.232, OBP: 0.3, SLG: 0.37, OPS: 0.67 },
    { season: 2034, team: 'LG', G: 125, PA: 470, AB: 420, H: 98, HR: 6, AVG: 0.233, OBP: 0.302, SLG: 0.365, OPS: 0.667 },
  ];
  career.players[ss.id] = ss;

  const ssVal = evaluateFaGradeAndComp(career, ss);
  assert.equal(ssVal.isMegaFranchise, false, 'OPS .684 유격수는 초특급 프랜차이즈로 분류되면 안 됨');
  assert.ok(ssVal.fairYears <= 4, `OPS .684 유격수 적정 기간은 4년 이하 (got ${ssVal.fairYears}년)`);
  assert.ok(
    ssVal.fairTotalBillion <= 80,
    `OPS .684 유격수 적정 총액은 80억 이하의 현실 시세여야 함 (got ${ssVal.fairTotalBillion}억)`
  );

  // 2. 불펜 투수(RP/CL)는 아무리 OVR/WAR이 높아도 8~9년 300~450억 초특급 계약 불가 (최대 4년, 20대 특급도 110억 이내)
  const reliever = structuredClone(
    Object.values(career.players).find((p) => p.teamId === 'KIA' && p.role === '투수' && p.position !== 'SP' && p.rosterTier === '1군')!
  );
  reliever.id = 'test-2037-elite-cl';
  reliever.name = '테스트마무리';
  reliever.position = 'CL';
  reliever.pitchRole = '마무리';
  reliever.age = 27;
  reliever.ability = 87;
  reliever.potential = 92;
  reliever.serviceYears = 8;
  reliever.rosterTier = 'FA';
  reliever.formerTeamId = 'KIA';
  reliever.contract = {
    ...reliever.contract,
    status: 'FA',
    years: 1,
    yearsRemaining: 0,
    annualSalary: 8.0,
    totalValue: 8.0,
    isFAEligible: true,
    faGrade: 'A',
  };
  reliever.stats = {
    ...(reliever.stats as PitcherStats),
    G: 65,
    GS: 0,
    outs: 195,
    ER: 14,
    SV: 40,
    HLD: 2,
    SO: 85,
  };
  reliever.historicalSeasons = [
    { season: 2036, team: 'KIA', G: 65, IP: '65.0', ERA: 1.94, SV: 40, HLD: 2, SO: 85 },
    { season: 2035, team: 'KIA', G: 62, IP: '62.0', ERA: 2.18, SV: 36, HLD: 0, SO: 80 },
    { season: 2034, team: 'KIA', G: 60, IP: '60.0', ERA: 2.4, SV: 32, HLD: 0, SO: 75 },
  ];
  career.players[reliever.id] = reliever;

  const clVal = evaluateFaGradeAndComp(career, reliever);
  assert.equal(clVal.isMegaFranchise, false, '불펜/마무리는 초특급 프랜차이즈 장기계약 대상에서 제외');
  assert.ok(clVal.fairYears <= 4, `불펜 최대 적정 기간 4년 (got ${clVal.fairYears}년)`);
  assert.ok(
    clVal.fairTotalBillion >= 85 && clVal.fairTotalBillion <= 106,
    `27세 특급 마무리 적정 총액은 85~106억 (got ${clVal.fairTotalBillion}억)`
  );
  const veteranCl = { ...structuredClone(reliever), age: 31 };
  const vetVal = evaluateFaGradeAndComp(career, veteranCl);
  assert.ok(vetVal.fairTotalBillion <= 68, `30대 불펜 적정 총액은 68억 이하 (got ${vetVal.fairTotalBillion}억)`);
  assert.ok(getMaxRealisticFaYears(27, 88, { isReliever: true }) <= 4);

  // 3. 실제 2037 FA 경쟁 입찰(6라운드 진행)에서도 300~588억 폭등 없이 현실 범위 내에서 타결
  syncFaCompetitionMarketInPlace(career, '2037-11-26');
  let sim = career;
  for (let r = 0; r < 6; r++) {
    sim = advanceFaCompetitionRound(sim).nextCareer;
  }

  const ssNeg = sim.faCompetition?.negotiations[ss.id];
  const ssTop = Math.max(
    ssNeg?.signedTotalBillion ?? 0,
    ...(ssNeg?.bids ?? []).map((b) => b.totalBillion)
  );
  const ssYears = Math.max(
    ssNeg?.signedYears ?? 0,
    ...(ssNeg?.bids ?? []).map((b) => b.years)
  );
  assert.ok(ssTop <= 95, `2037 OPS .684 유격수 최종 경쟁 입찰도 95억 이하여야 함 (got ${ssTop}억)`);
  assert.ok(ssYears <= 5, `2037 OPS .684 유격수 계약 기간은 5년 이하여야 함 (got ${ssYears}년)`);

  const clNeg = sim.faCompetition?.negotiations[reliever.id];
  const clTop = Math.max(
    clNeg?.signedTotalBillion ?? 0,
    ...(clNeg?.bids ?? []).map((b) => b.totalBillion)
  );
  const clYears = Math.max(
    clNeg?.signedYears ?? 0,
    ...(clNeg?.bids ?? []).map((b) => b.years)
  );
  assert.ok(clTop <= 110, `2037 27세 특급 마무리 경쟁 입찰도 110억 이하여야 함 (got ${clTop}억)`);
  assert.ok(clYears <= 4, `2037 특급 마무리 계약 기간은 4년 이하여야 함 (got ${clYears}년)`);

  // 4. 최대 현실 계약 기간 상한도 8년 초과 금지 (9~10년 폭주 차단)
  assert.ok(
    getMaxRealisticFaYears(25, 92, { isMegaFranchise: true, franchiseScore: 95, potential: 95 }) <= 8,
    '초특급 프랜차이즈라도 FA 계약 기간 상한은 8년'
  );

  // 5. 반대로 리그 최정상급 에이스(안우준)·프랜차이즈 거포(노시훈)·전성기 주전 유격수(박성하)가 헐값으로 과소평가되지 않도록 하한 검증
  const baseCareer = createNewCareer({ teamId: 'LG', gmName: '시세하한검증', seed: 202701, skipPreGameEditor: true });
  const ahn = Object.values(baseCareer.players).find((p) => p.name === '안우준')!;
  const ahn30 = structuredClone(ahn);
  ahn30.age = 30;
  const ahnVal = evaluateFaGradeAndComp(baseCareer, ahn30);
  assert.equal(ahnVal.isMegaFranchise, true, '30세 토종 에이스 안우준은 초특급 프랜차이즈로 인정되어야 함');
  assert.ok(
    ahnVal.fairTotalBillion >= 260 && ahnVal.fairTotalBillion <= 345,
    `안우준 FA 시세는 260~345억 대형 계약 범위여야 함 (got ${ahnVal.fairYears}년 ${ahnVal.fairTotalBillion}억)`
  );

  const park = Object.values(baseCareer.players).find((p) => p.name === '박성하')!;
  const parkVal = evaluateFaGradeAndComp(baseCareer, park);
  assert.ok(
    parkVal.fairTotalBillion >= 95 && parkVal.fairTotalBillion <= 150,
    `전성기 주전 유격수 박성하 FA 시세는 95~150억 현실 범위여야 함 (got ${parkVal.fairYears}년 ${parkVal.fairTotalBillion}억)`
  );

  const roh = Object.values(baseCareer.players).find((p) => p.name === '노시훈')!;
  const rohVal = evaluateFaGradeAndComp(baseCareer, roh);
  assert.equal(rohVal.isMegaFranchise, true, '프랜차이즈 3루수 노시훈은 초특급 프랜차이즈로 인정되어야 함');
  assert.ok(
    rohVal.fairTotalBillion >= 250 && rohVal.fairTotalBillion <= 345,
    `노시훈 FA 시세는 250~345억 대형 계약 범위여야 함 (got ${rohVal.fairYears}년 ${rohVal.fairTotalBillion}억)`
  );

  console.log(
    `faInflationGuard passed (SS .232/.684: ${ssYears}yr/${ssTop}억, Elite CL: ${clYears}yr/${clTop}억, 안우준30세: ${ahnVal.fairYears}yr/${ahnVal.fairTotalBillion}억, 박성하: ${parkVal.fairYears}yr/${parkVal.fairTotalBillion}억, 노시훈: ${rohVal.fairYears}yr/${rohVal.fairTotalBillion}억)`
  );
}

run();
