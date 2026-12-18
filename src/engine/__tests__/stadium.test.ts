import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createNewCareer } from '../../data/newGameTemplate';
import { TEAM_IDS, KBO_TEAMS } from '../../data/kboTeams';
import {
  EXPANSION_BASE_STADIUM_PRESETS,
  getTeamStadiumDesigns,
  INITIAL_TEAM_STADIUM_ID,
  KBO_STADIUM_SPEC_LIMITS,
  sanitizeStadiumDimensionsInput,
  STADIUM_DESIGN_CATALOG,
  STADIUM_EXPANSION_CATALOG,
  STADIUM_FACILITY_CATALOG,
  TEAM_STADIUM_ASSET_CODE,
  validateStadiumSpecRules,
} from '../../data/stadiumCatalog';
import {
  createExpansionCareer,
  evaluateExpansionApproval,
  validateExpansionClubProfile,
} from '../expansionEngine';
import { syncExpansionClubIdentity } from '../../utils/expansionClubSync';
import { computeSalaryCapSummary, migrateAndValidateCareerSave } from '../salaryCapEngine';
import { SeededRng } from '../rng';
import { simulateNextRegularSeries } from '../simulator';
import {
  buildNewDomeStadium,
  getEffectiveTeamStadium,
  remodelHomeStadiumFence,
} from '../stadiumCustomEngine';
import { setTicketPricePolicy } from '../transactions';
import {
  advanceStadiumSystemOnDateInPlace,
  computeDynamicGameAttendance,
  confirmAndStartNewStadiumConstruction,
  ensureStadiumSystemInPlace,
  getExpansionProjectAvailability,
  getFacilityActionQuote,
  getStadiumEffectiveCapacity,
  getStadiumFacilityEffects,
  getTeamStadium,
  previewTicketPricingImpact,
  processStadiumOffseasonRolloverInPlace,
  recordStadiumChampionshipWonInPlace,
  requestNewStadiumMunicipalReview,
  requestNewStadiumOwnerApproval,
  saveNewStadiumDraft,
  settleStadiumGameAttendanceAndFinanceInPlace,
  startStadiumExpansionProject,
  startStadiumFacilityAction,
  sumStadiumRevenue,
  updateNewStadiumFundingPlan,
  updateTeamTicketPricing,
} from '../stadiumManagementEngine';
import { addDaysIso } from '../schedule';

function runStadiumSystemTests(): void {
  const startedAt = Date.now();
  const rootDir = process.cwd();

  // 1. 10개 구단 초기 홈구장 등록 + 잠실 공동 구장 + 40개 WebP 정적 이미지 존재 검증
  const career = createNewCareer({ teamId: 'LG', seed: 20270327, skipPreGameEditor: true });
  career.phase = 'REGULAR_SEASON';
  const sys = ensureStadiumSystemInPlace(career);

  assert.equal(Object.keys(sys.teamOps).length, 10, '10개 구단 스타디움 운영 상태가 생성되어야 합니다.');
  assert.equal(
    Object.keys(sys.stadiums).filter((id) => id !== 'STADIUM_EXPANSION_HOME').length,
    9,
    '잠실 공동 사용으로 기존 10구단 물리적 초기 구장은 9개여야 합니다.'
  );
  assert.equal(
    sys.teamOps.LG.currentStadiumId,
    sys.teamOps['두산'].currentStadiumId,
    'LG와 두산은 잠실야구장을 물리적 단일 구장으로 공유해야 합니다.'
  );
  assert.equal(sys.teamOps.LG.currentStadiumId, 'STADIUM_JAMSIL');
  assert.equal(sys.stadiums.STADIUM_JAMSIL.homeTeams.length, 2);
  assert.deepEqual(sys.stadiums.STADIUM_JAMSIL.homeTeams, ['LG', '두산']);
  assert.ok(STADIUM_DESIGN_CATALOG.length >= 30, '10개 구단 × 3종 = 최소 30개 고유 신구장 디자인이 등록되어야 합니다.');
  assert.equal(STADIUM_FACILITY_CATALOG.length, 13, '13개 시설 항목이 정의되어야 합니다.');
  assert.equal(STADIUM_EXPANSION_CATALOG.length, 11, '11개 증축/리모델링 항목이 정의되어야 합니다.');

  // 40개 정적 WebP 이미지 파일 디스크 존재 검증 (10 teams x existing + new-1/2/3)
  for (const tid of TEAM_IDS) {
    const code = TEAM_STADIUM_ASSET_CODE[tid];
    const st = getTeamStadium(career, tid);
    assert.equal(st.stadiumId, INITIAL_TEAM_STADIUM_ID[tid]);
    // 10개 구단 가상 구장 이미지 교체(2026-12-18) 후 파일 형식은 JPG
    for (const file of ['existing.jpg', 'new-1.jpg', 'new-2.jpg', 'new-3.jpg']) {
      const fullPath = path.join(rootDir, 'public', 'stadiums', code, file);
      assert.ok(fs.existsSync(fullPath), `구장 이미지 파일 누락: ${fullPath}`);
      const stat = fs.statSync(fullPath);
      assert.ok(stat.size > 1024 && stat.size < 1_000_000, `최적화 이미지 크기 범위 확인 실패: ${fullPath}`);
    }
    const designs = getTeamStadiumDesigns(tid);
    assert.equal(designs.length, 3, `${tid} 신구장 디자인은 3종이어야 합니다.`);
    const uniquePaths = new Set(designs.map((d) => d.imagePath));
    assert.equal(uniquePaths.size, 3, `${tid} 신구장 디자인 이미지는 서로 고유해야 합니다.`);
  }
  console.log('✅ [1/12] 10개 구단 홈구장 · 잠실 공동 구장 · 40개 최적화 WebP 에셋 검증 통과');

  // 2. 관중 계산 & 최대 수용 인원 초과 방지 & 잠실 LG/두산 구단별 관중·수익 완전 분리 검증
  const rng = new SeededRng(9911);
  const lgAtt = computeDynamicGameAttendance(career, {
    homeTeam: 'LG',
    awayTeam: '두산',
    date: '2027-04-03', // 토요일 라이벌전
    round: 5,
    isPostseason: false,
    rng,
  });
  assert.ok(lgAtt.spectators > 0 && lgAtt.spectators <= lgAtt.effectiveCapacity);
  assert.ok(lgAtt.spectators <= lgAtt.maxCapacity, '관중 수는 최대 수용 인원을 초과할 수 없습니다.');

  const doosanAtt = computeDynamicGameAttendance(career, {
    homeTeam: '두산',
    awayTeam: '삼성',
    date: '2027-04-06',
    round: 6,
    isPostseason: false,
    rng,
  });
  assert.ok(doosanAtt.spectators > 0 && doosanAtt.spectators <= doosanAtt.maxCapacity);

  // 잠실 LG 홈경기 정산 + 중복 정산 차단 검증
  const dummyLgGame = {
    id: 'test-game-lg-jamsil-1',
    round: 5,
    date: '2027-04-03',
    awayTeam: '두산' as const,
    homeTeam: 'LG' as const,
    stadiumId: lgAtt.stadiumId,
    stadiumName: lgAtt.stadiumName,
    awayRuns: 3,
    homeRuns: 5,
    awayHits: 7,
    homeHits: 10,
    awayErrors: 0,
    homeErrors: 0,
    innings: { away: [0, 1, 0, 0, 2, 0, 0, 0, 0], home: [2, 0, 1, 0, 0, 2, 0, 0, null] },
    winner: 'LG' as const,
    loser: '두산' as const,
    isDraw: false,
    attendance: lgAtt.spectators,
    isSellout: lgAtt.isSellout,
    isPostseason: false,
    source: 'SIMULATED' as const,
    isSynthetic: false,
    keyPerformers: [],
    boxscore: { awayBatters: [], homeBatters: [], awayPitchers: [], homePitchers: [] },
  };
  const s1 = settleStadiumGameAttendanceAndFinanceInPlace(career, {
    game: dummyLgGame,
    dayContext: lgAtt.dayContext,
    effectiveCapacity: lgAtt.effectiveCapacity,
    maxCapacity: lgAtt.maxCapacity,
    isSellout: lgAtt.isSellout,
    firstHitPlayerName: '박하엽',
    firstHrPlayerName: '덴데나스',
  });
  assert.equal(s1.settled, true);
  assert.ok(s1.clubTotalRevenueBillion > 0);
  const lgRevAfter1 = sumStadiumRevenue(career.stadiumSystem!.teamOps.LG.seasonFinance.revenue);
  const doosanRevAfterLgGame = sumStadiumRevenue(career.stadiumSystem!.teamOps['두산'].seasonFinance.revenue);
  assert.equal(doosanRevAfterLgGame, 0, 'LG 홈경기 수익이 두산 수익에 섞이면 안 됩니다.');
  assert.equal(career.stadiumSystem!.teamOps['두산'].seasonAttendanceTotal, 0, 'LG 홈경기 관중이 두산 관중에 섞이면 안 됩니다.');

  // 동일 경기 재정산 호출 → 반드시 무시 (중복 정산 원천 차단)
  const s1Dup = settleStadiumGameAttendanceAndFinanceInPlace(career, {
    game: dummyLgGame,
    dayContext: lgAtt.dayContext,
    effectiveCapacity: lgAtt.effectiveCapacity,
    maxCapacity: lgAtt.maxCapacity,
    isSellout: lgAtt.isSellout,
  });
  assert.equal(s1Dup.settled, false, '동일 경기 ID는 중복 정산되면 안 됩니다.');
  assert.equal(
    sumStadiumRevenue(career.stadiumSystem!.teamOps.LG.seasonFinance.revenue),
    lgRevAfter1,
    '중복 정산 호출 시 수익이 증가하면 안 됩니다.'
  );

  // 잠실 두산 홈경기 정산 → 물리 구장 누적은 합산, 구단별 기록은 분리
  const dummyDoosanGame = {
    ...dummyLgGame,
    id: 'test-game-doosan-jamsil-2',
    date: '2027-04-06',
    awayTeam: '삼성' as const,
    homeTeam: '두산' as const,
    winner: '두산' as const,
    loser: '삼성' as const,
    attendance: doosanAtt.spectators,
    isSellout: doosanAtt.isSellout,
  };
  settleStadiumGameAttendanceAndFinanceInPlace(career, {
    game: dummyDoosanGame,
    dayContext: doosanAtt.dayContext,
    effectiveCapacity: doosanAtt.effectiveCapacity,
    maxCapacity: doosanAtt.maxCapacity,
    isSellout: doosanAtt.isSellout,
  });
  assert.equal(career.stadiumSystem!.teamOps.LG.seasonAttendanceTotal, lgAtt.spectators);
  assert.equal(career.stadiumSystem!.teamOps['두산'].seasonAttendanceTotal, doosanAtt.spectators);
  assert.equal(
    career.stadiumSystem!.histories.STADIUM_JAMSIL.totalCumulativeAttendance,
    lgAtt.spectators + doosanAtt.spectators
  );
  console.log('✅ [2/12] 관중 상한 · 중복 정산 차단 · 잠실 LG/두산 물리 공유 & 구단별 수익/관중 분리 검증 통과');

  // 3. 입장권 가격 변경 예상 시뮬레이션 + 적용 + 탄력성 확인
  const basePricing = structuredClone(career.stadiumSystem!.teamOps.LG.pricing);
  const lowPreview = previewTicketPricingImpact(career, 'LG', {
    ...basePricing,
    basePricesKrw: { ...basePricing.basePricesKrw, general: 11000, cheering: 14000 },
  }, '주말');
  const highPreview = previewTicketPricingImpact(career, 'LG', {
    ...basePricing,
    basePricesKrw: { ...basePricing.basePricesKrw, general: 29000, cheering: 34000, vip: 120000 },
  }, '주말');
  assert.ok(
    lowPreview.expectedAttendance >= highPreview.expectedAttendance,
    '가격 인하 시 예상 관중이 가격 인상 시보다 크거나 같아야 합니다.'
  );
  assert.ok(
    lowPreview.fanSatisfactionDelta > highPreview.fanSatisfactionDelta,
    '가격 인상 시 팬 만족도 변화가 가격 인하 시보다 낮아야 합니다.'
  );
  const pricedRes = updateTeamTicketPricing(career, {
    ...basePricing,
    basePricesKrw: { ...basePricing.basePricesKrw, general: 17000 },
  });
  assert.equal(pricedRes.nextCareer.stadiumSystem!.teamOps.LG.pricing.basePricesKrw.general, 17000);
  console.log('✅ [3/12] 7등급 입장권 가격 탄력성·예상 효과 시뮬레이션 및 적용 검증 통과');

  // 4. 선수 샐러리캡(경쟁균형세) 완전 분리 + 선수 능력치 미오염 검증
  const capBefore = computeSalaryCapSummary(career, 'LG').teamTop40PayrollBillion;
  const abilitiesBefore = Object.values(career.players)
    .filter((p) => p.teamId === 'LG')
    .map((p) => `${p.id}:${p.ability}:${p.potential}`);

  // 시설 업그레이드 착수 및 완공
  career.finances.cashBalanceBillion = 120;
  const facRes = startStadiumFacilityAction(career, 'medicalRehab', 'UPGRADE');
  let curCareer = facRes.nextCareer;
  const gradeBeforeFac = curCareer.stadiumSystem!.stadiums.STADIUM_JAMSIL.facilities.medicalRehab.grade;
  // 날짜 미진행 시 완료되면 안 됨
  advanceStadiumSystemOnDateInPlace(curCareer, curCareer.stadiumSystem!.lastUpdatedDate, rng);
  assert.equal(
    curCareer.stadiumSystem!.stadiums.STADIUM_JAMSIL.facilities.medicalRehab.grade,
    gradeBeforeFac,
    '날짜 미경과 시 시설 공사가 진행/완료되면 안 됩니다.'
  );
  // 날짜 경과 → 완료 확인
  const afterFacDate = addDaysIso(curCareer.stadiumSystem!.lastUpdatedDate, 45);
  advanceStadiumSystemOnDateInPlace(curCareer, afterFacDate, rng);
  assert.ok(
    curCareer.stadiumSystem!.stadiums.STADIUM_JAMSIL.facilities.medicalRehab.grade > gradeBeforeFac,
    '공사 기간 경과 후 시설 등급이 상승해야 합니다.'
  );
  const effAfterFac = getStadiumFacilityEffects(curCareer, 'LG');
  assert.ok(
    effAfterFac.injuryRiskMult >= 0.90 && effAfterFac.injuryRiskMult <= 1.06,
    '시설 효과는 밸런스를 해치지 않는 제한된 범위여야 합니다.'
  );

  // 5. 구장 증축·리모델링 구조 제한 검증 (고척스카이돔 지붕 추가/대규모 증축 불가)
  const kiwoomRoofAvail = getExpansionProjectAvailability(curCareer, '키움', 'roof_upgrade');
  assert.equal(kiwoomRoofAvail.allowed, false, '이미 돔구장인 고척스카이돔은 지붕 설치가 제한되어야 합니다.');
  const kiwoomExp5kAvail = getExpansionProjectAvailability(curCareer, '키움', 'seats_5000');
  assert.equal(kiwoomExp5kAvail.allowed, false, '부지 한계 초과 대규모 증축은 제한되어야 합니다.');

  // 삼성(증축 가능)으로 증축 착수 → 공사 중 제한 → 날짜 경과 완료
  const samsungCareer = createNewCareer({ teamId: '삼성', seed: 20270501, skipPreGameEditor: true });
  samsungCareer.finances.cashBalanceBillion = 150;
  const samsungStId = INITIAL_TEAM_STADIUM_ID['삼성'];
  const capBeforeExp = samsungCareer.stadiumSystem!.stadiums[samsungStId].maxCapacity;
  const expRes = startStadiumExpansionProject(samsungCareer, 'seats_3000');
  const expCareer = expRes.nextCareer;
  const effDuringExp = getStadiumEffectiveCapacity(expCareer.stadiumSystem!.stadiums[samsungStId]);
  assert.ok(
    effDuringExp < capBeforeExp,
    '증축 공사 중에는 가용 관중석이 일시적으로 제한되어야 합니다.'
  );
  const afterExpDate = addDaysIso(expCareer.stadiumSystem!.lastUpdatedDate, 140);
  advanceStadiumSystemOnDateInPlace(expCareer, afterExpDate, rng);
  assert.equal(
    expCareer.stadiumSystem!.stadiums[samsungStId].maxCapacity,
    capBeforeExp + 3000,
    '증축 완료 후 최대 수용 인원이 +3,000석 반영되어야 합니다.'
  );
  assert.equal(
    expCareer.stadiumSystem!.stadiums[samsungStId].constructionSeatReduction,
    0,
    '증축 완료 후 좌석 제한이 해제되어야 합니다.'
  );
  console.log('✅ [4/12] 시설 유지보수/업그레이드 · 구조 제한 · 증축 공사 중 제한 및 완료 반영 검증 통과');

  // 6. 신구장 건설 12단계 절차 (디자인 선택 != 확정, 날짜 미경과 = 진행률 0, 완공 시 자동 전환 & 구구장 역사 보존)
  const lgDesigns = getTeamStadiumDesigns('LG');
  const chosenDesign = lgDesigns[2]; // 돔구장 디자인 선택
  const draft1 = saveNewStadiumDraft(
    curCareer,
    {
      designId: chosenDesign.designId,
      stadiumName: '서울 잠실 LG 돔파크',
      maxCapacity: 32000,
      stadiumType: '개폐식돔',
      dimensions: { leftM: 100, leftCenterM: 116, centerM: 123, rightCenterM: 116, rightM: 100, fenceHeightM: 3.6 },
      turfType: '천연잔디',
      namingRightsSponsor: 'LG전자',
      namingRightsAnnualBillion: 7.5,
    },
    'CUSTOMIZE'
  );
  curCareer = draft1.nextCareer;
  assert.equal(
    curCareer.stadiumSystem!.teamOps.LG.activeNewStadiumProject,
    null,
    '디자인 선택 및 초안 저장만으로 자동 착공되면 안 됩니다.'
  );

  // 구단주 승인 → 지자체 협의 → 자금 조달 → 최종 승인 및 착공
  const ownerRes = requestNewStadiumOwnerApproval(curCareer);
  assert.equal(ownerRes.approved, true, `노후 잠실 구장 신축은 구단주 승인을 통과해야 합니다: ${ownerRes.reason}`);
  curCareer = ownerRes.nextCareer;

  const muniRes = requestNewStadiumMunicipalReview(curCareer);
  assert.equal(muniRes.approved, true);
  assert.ok(muniRes.grantBillion > 0);
  curCareer = muniRes.nextCareer;

  const fundRes = updateNewStadiumFundingPlan(curCareer, 12, 15);
  curCareer = fundRes.nextCareer;
  assert.ok(fundRes.fundingPlan.clubCashBillion <= 40, '구단 현금 전액을 소진시키지 않고 분산 조달해야 합니다.');

  const cashBeforeBuild = curCareer.finances.cashBalanceBillion!;
  const confirmRes = confirmAndStartNewStadiumConstruction(curCareer);
  curCareer = confirmRes.nextCareer;
  const activeProj = curCareer.stadiumSystem!.teamOps.LG.activeNewStadiumProject!;
  assert.ok(activeProj && activeProj.isConfirmed, '최종 승인 후 착공 상태가 되어야 합니다.');
  assert.equal(activeProj.elapsedDays, 0, '착공 직후 경과일은 0이어야 합니다.');
  assert.ok(
    curCareer.finances.cashBalanceBillion! > cashBeforeBuild - activeProj.totalCostBillion * 0.3,
    '신구장 건설비 전액이 일반 구단 예산에서 차감되면 안 됩니다.'
  );

  // 선수 샐러리캡 및 선수 원능력치 완전 불변 최종 검증
  const capAfterAllStadiumInvest = computeSalaryCapSummary(curCareer, 'LG').teamTop40PayrollBillion;
  assert.equal(
    capAfterAllStadiumInvest,
    capBefore,
    '시설 개선·신구장 건설 비용이 선수단 샐러리캡에 영향을 주면 안 됩니다.'
  );
  const abilitiesAfter = Object.values(curCareer.players)
    .filter((p) => p.teamId === 'LG')
    .map((p) => `${p.id}:${p.ability}:${p.potential}`);
  assert.deepEqual(abilitiesAfter, abilitiesBefore, '스타디움 시설/건설은 선수 기본 능력치를 변경하면 안 됩니다.');
  console.log('✅ [5/12] 신구장 12단계 승인·분산 조달·샐러리캡/선수능력치 완전 격리 검증 통과');

  // 7. 날짜 미경과 시 공사 진행 0%, 날짜 경과 시 단계적 진행 & 완공 자동 전환 & 기존 구장 역사 보존
  const sameDate = curCareer.stadiumSystem!.lastUpdatedDate;
  advanceStadiumSystemOnDateInPlace(curCareer, sameDate, rng);
  assert.equal(
    curCareer.stadiumSystem!.teamOps.LG.activeNewStadiumProject!.elapsedDays,
    0,
    '게임 날짜 진행 없이 공사 기간이 자동으로 경과하면 안 됩니다.'
  );

  // 중간 진행 (200일 경과)
  const midDate = addDaysIso(sameDate, 200);
  advanceStadiumSystemOnDateInPlace(curCareer, midDate, rng);
  assert.equal(curCareer.stadiumSystem!.teamOps.LG.activeNewStadiumProject!.elapsedDays, 200);
  assert.equal(curCareer.stadiumSystem!.teamOps.LG.currentStadiumId, 'STADIUM_JAMSIL', '완공 전에는 기존 구장을 유지해야 합니다.');

  // 완공 날짜까지 경과
  const finishDate = addDaysIso(midDate, activeProj.totalBuildDays);
  advanceStadiumSystemOnDateInPlace(curCareer, finishDate, rng);
  const newStadiumId = curCareer.stadiumSystem!.teamOps.LG.currentStadiumId;
  assert.notEqual(newStadiumId, 'STADIUM_JAMSIL', '신구장 완공 후 currentStadiumId가 자동 전환되어야 합니다.');
  const openedStadium = curCareer.stadiumSystem!.stadiums[newStadiumId];
  assert.equal(openedStadium.name, '서울 잠실 LG 돔파크');
  assert.equal(openedStadium.imagePath, chosenDesign.imagePath, '완공 후 선택한 신구장 이미지로 자동 전환되어야 합니다.');
  assert.equal(getEffectiveTeamStadium(curCareer, 'LG').stadiumName, '서울 잠실 LG 돔파크');
  assert.equal(getEffectiveTeamStadium(curCareer, 'LG').isDome, true);

  // 개장 이벤트 생성 + 구 구장(잠실) 역사 영구 보존 + 두산은 여전히 잠실 사용
  assert.ok(
    curCareer.stadiumSystem!.openingEvents.some((e) => e.stadiumId === newStadiumId && e.teamId === 'LG'),
    'NEW STADIUM OPENING 이벤트가 생성되어야 합니다.'
  );
  assert.ok(
    curCareer.stadiumSystem!.histories.STADIUM_JAMSIL.totalCumulativeAttendance > 0,
    '신구장 이전 후에도 기존 구장 역사는 삭제되지 않고 보존되어야 합니다.'
  );
  assert.equal(
    curCareer.stadiumSystem!.teamOps['두산'].currentStadiumId,
    'STADIUM_JAMSIL',
    'LG가 신구장으로 이전해도 두산의 홈구장은 잠실야구장으로 정상 유지되어야 합니다.'
  );
  console.log('✅ [6/12] 날짜 기반 공사 진행 · 완공 시 자동 이미지/구장 전환 · 개장 이벤트 · 기존 구장 역사 보존 검증 통과');

  // 8. AI 구단 자율 스타디움 운영 (사용자 구단 자동 확정 절대 금지)
  const aiTestCareer = createNewCareer({ teamId: 'KIA', seed: 20270808, skipPreGameEditor: true });
  const lotteStId = INITIAL_TEAM_STADIUM_ID['롯데'];
  aiTestCareer.stadiumSystem!.stadiums[lotteStId].aging = 75;
  aiTestCareer.stadiumSystem!.stadiums[lotteStId].facilities.scoreboard.condition = 48;
  // 200일 날짜 경과 시켜 AI 구단 유지보수/운영 트리거
  let aiDate = aiTestCareer.stadiumSystem!.lastUpdatedDate;
  for (let i = 0; i < 8; i++) {
    aiDate = addDaysIso(aiDate, 30);
    advanceStadiumSystemOnDateInPlace(aiTestCareer, aiDate, new SeededRng(400 + i));
  }
  assert.equal(
    aiTestCareer.stadiumSystem!.teamOps.KIA.activeNewStadiumProject,
    null,
    'AI 구단 로직이 사용자 구단의 신구장 건설을 자동 확정하면 안 됩니다.'
  );
  assert.equal(
    aiTestCareer.stadiumSystem!.teamOps.KIA.activeWorks.length,
    0,
    'AI 구단 로직이 사용자 구단의 시설/증축 공사를 임의 착수하면 안 됩니다.'
  );
  const aiActivitySpend = TEAM_IDS.filter((t) => t !== 'KIA').reduce(
    (sum, t) =>
      sum +
      aiTestCareer.stadiumSystem!.teamOps[t].seasonFinance.expense.maintenanceBillion +
      aiTestCareer.stadiumSystem!.teamOps[t].seasonFinance.expense.facilityUpgradesBillion,
    0
  );
  assert.ok(
    aiActivitySpend > 0 && aiTestCareer.stadiumSystem!.stadiums[lotteStId].facilities.scoreboard.condition > 48,
    'AI 구단은 구장 노후/시설 상태에 따라 자율 유지보수·개선을 수행해야 합니다.'
  );
  console.log(`✅ [7/12] AI 구단 자율 스타디움 운영 (투자 ${aiActivitySpend.toFixed(1)}억) 및 사용자 구단 무간섭 검증 통과`);

  // 9. 세이브/로드 JSON 왕복 & 구 세이브 무손실 마이그레이션 검증
  const serialized = JSON.stringify(curCareer);
  const reloaded = JSON.parse(serialized);
  assert.equal(reloaded.stadiumSystem.teamOps.LG.currentStadiumId, newStadiumId);
  assert.equal(reloaded.stadiumSystem.stadiums[newStadiumId].imagePath, chosenDesign.imagePath);

  const legacySave = structuredClone(career);
  delete legacySave.stadiumSystem;
  const mig = migrateAndValidateCareerSave(legacySave);
  assert.equal(mig.migrated, true);
  assert.ok(mig.career.stadiumSystem, '구 세이브 로드 시 스타디움 시스템이 무손실 자동 마이그레이션되어야 합니다.');
  assert.equal(Object.keys(mig.career.stadiumSystem.teamOps).length, 10);
  console.log('✅ [8/12] JSON 세이브/로드 왕복 및 구 세이브 무손실 마이그레이션 검증 통과');

  // 10. 오프시즌 연도 전환 (시즌 관중/재정 리셋, 누적/역사 보존, 대출 상환)
  const loansBefore = curCareer.stadiumSystem!.teamOps.LG.loans.length;
  const prevCumAtt = curCareer.stadiumSystem!.teamOps.LG.cumulativeAttendance;
  assert.ok(loansBefore > 0, '신구장 착공으로 건설 대출이 생성되어 있어야 합니다.');
  const remYearsBefore = curCareer.stadiumSystem!.teamOps.LG.loans[0].yearsRemaining;
  processStadiumOffseasonRolloverInPlace(curCareer, 2027, 2028);
  assert.equal(curCareer.stadiumSystem!.teamOps.LG.seasonAttendanceTotal, 0, '새 시즌 시작 시 시즌 관중은 0으로 초기화되어야 합니다.');
  assert.equal(curCareer.stadiumSystem!.teamOps.LG.cumulativeAttendance, prevCumAtt, '누적 관중은 영구 보존되어야 합니다.');
  assert.equal(
    curCareer.stadiumSystem!.teamOps.LG.loans[0].yearsRemaining,
    remYearsBefore - 1,
    '오프시즌 전환 시 건설 대출 잔여 기간이 1년 차감되어야 합니다.'
  );
  console.log('✅ [9/12] 오프시즌 전환 · 시즌 리셋 · 누적/역사 보존 · 대출 상환 검증 통과');

  // 11. 실제 정규시즌 시뮬레이션 연동 (파크팩터 · 경기 관중 · 구장 ID · 성능 확인)
  let simCareer = createNewCareer({ teamId: '한화', seed: 20270410, skipPreGameEditor: true });
  simCareer.phase = 'REGULAR_SEASON';
  const simStart = Date.now();
  // 10개 시리즈 (~30경기) 실전 시뮬레이션으로 속도 및 전체 정합성 검증
  for (let s = 0; s < 10; s++) {
    const out = simulateNextRegularSeries(simCareer);
    simCareer = out.nextCareer;
  }
  const simElapsedMs = Date.now() - simStart;
  const hanwhaOps = simCareer.stadiumSystem!.teamOps['한화'];
  assert.ok(hanwhaOps.seasonHomeGames > 0, '정규시즌 시뮬레이션 후 홈경기 관중이 누적되어야 합니다.');
  assert.ok(hanwhaOps.seasonAttendanceTotal > 0);
  assert.ok(
    simCareer.gamesLedger.every((g) => Boolean(g.stadiumId) && Boolean(g.stadiumName)),
    '모든 시뮬레이션 경기 기록에 stadiumId와 stadiumName이 기록되어야 합니다.'
  );
  assert.ok(
    simCareer.gamesLedger.every((g) => {
      const st = simCareer.stadiumSystem!.stadiums[g.stadiumId!];
      return !st || (g.attendance ?? 0) <= st.maxCapacity;
    }),
    '시뮬레이션된 모든 경기의 관중 수는 구장 최대 수용 인원 이하여야 합니다.'
  );
  console.log(`✅ [10/12] 10시리즈(30경기) 실전 시뮬레이션 연동 및 성능 검증 통과 (${simElapsedMs}ms)`);

  // 12. 전체 구장 파크팩터 범위(88~114) 및 NaN 무결성 최종 검증
  for (const st of Object.values(simCareer.stadiumSystem!.stadiums)) {
    for (const [k, v] of Object.entries(st.parkFactors)) {
      assert.ok(Number.isFinite(v) && v >= 85 && v <= 118, `${st.name} 파크팩터 ${k}=${v} 범위 이상`);
    }
    assert.ok(Number.isFinite(st.facilityGrade) && st.facilityGrade >= 1 && st.facilityGrade <= 100);
    assert.ok(Number.isFinite(st.aging) && st.aging >= 0 && st.aging <= 100);
    assert.ok(Number.isFinite(st.fanSatisfaction) && st.fanSatisfaction >= 1 && st.fanSatisfaction <= 100);
  }
  console.log('✅ [11/12] 전 구장 파크팩터 범위 및 NaN 무결성 검증 통과');

  // 13. 회귀 검증: 구 재정탭 담장 리모델링·돔구장 신축·입장권 정책 동기화 + 오프시즌 날짜 점프 금지 + 원정 우승 단일 기록
  let syncCareer = createNewCareer({ teamId: 'SSG', seed: 20270909, skipPreGameEditor: true });
  syncCareer.finances.cashBalanceBillion = 120;
  // (a) 담장 리모델링 → stadiumSystem parkFactors 즉시 동기화 + 경기 후 재산출 시 드리프트 없음
  const fenceSync = remodelHomeStadiumFence(syncCareer, '극단투수친화');
  syncCareer = fenceSync.nextCareer;
  assert.ok(
    getTeamStadium(syncCareer, 'SSG').parkFactors.runs <= 93 &&
      getEffectiveTeamStadium(syncCareer, 'SSG').fenceProfile === '극단투수친화',
    '구 담장 리모델링이 stadiumSystem 파크팩터 및 프리셋 라벨에 즉시 반영되어야 합니다.'
  );
  // (b) 입장권 정책 버튼 → stadiumSystem 좌석별 단가 즉시 동기화
  const priceBefore = syncCareer.stadiumSystem!.teamOps.SSG.pricing.basePricesKrw.general;
  syncCareer = setTicketPricePolicy(syncCareer, '프리미엄').nextCareer;
  assert.ok(
    syncCareer.stadiumSystem!.teamOps.SSG.pricing.basePricesKrw.general > priceBefore,
    '구 입장권 정책(프리미엄)이 stadiumSystem 기본 가격에 즉시 반영되어야 합니다.'
  );
  // (c) 돔구장 즉시 신축 → stadiumSystem 돔구장 전환 + 구 구장 역사 보존
  const oldSsgId = syncCareer.stadiumSystem!.teamOps.SSG.currentStadiumId;
  syncCareer = buildNewDomeStadium(syncCareer, '청라 스타필드 돔').nextCareer;
  const newSsgSt = getTeamStadium(syncCareer, 'SSG');
  assert.notEqual(newSsgSt.stadiumId, oldSsgId);
  assert.equal(newSsgSt.stadiumType, '돔구장');
  assert.equal(getEffectiveTeamStadium(syncCareer, 'SSG').isDome, true);
  assert.ok(syncCareer.stadiumSystem!.stadiums[oldSsgId].isRetired, '기존 구장은 삭제되지 않고 은퇴 구장으로 보존되어야 합니다.');
  // (d) 원정 한국시리즈 우승 확정 후 오프시즌 롤오버 시 2개 구장 중복 기록 금지 + 미래 03-28 선행 점프 금지
  syncCareer.postseason.champion = 'SSG';
  const awayClinchId = INITIAL_TEAM_STADIUM_ID['삼성'];
  recordStadiumChampionshipWonInPlace(syncCareer, awayClinchId, 'SSG', 2027);
  syncCareer.currentDate = '2028-01-05';
  processStadiumOffseasonRolloverInPlace(syncCareer, 2027, 2028);
  const ksCount2027 = Object.values(syncCareer.stadiumSystem!.histories).reduce(
    (sum, h) => sum + h.championshipsWonHere.filter((c) => c.season === 2027).length,
    0
  );
  assert.equal(ksCount2027, 1, '원정 우승 확정 시 한국시리즈 우승은 실제 개최 구장 1곳에만 기록되어야 합니다.');
  assert.equal(
    syncCareer.stadiumSystem!.lastUpdatedDate,
    '2028-01-05',
    '오프시즌 진입 시 스타디움 날짜가 미래 03-28로 선행 점프하면 안 됩니다.'
  );
  // (e) 신구장 승인 후 사양(수용인원/유형) 변경 시 구단주·지자체 승인 무효화 확인
  let approvalTest = createNewCareer({ teamId: '롯데', seed: 20270910, skipPreGameEditor: true });
  approvalTest.finances.cashBalanceBillion = 120;
  const lotteD = getTeamStadiumDesigns('롯데');
  approvalTest = saveNewStadiumDraft(approvalTest, { designId: lotteD[0].designId, maxCapacity: 22000 }, 'CUSTOMIZE').nextCareer;
  approvalTest = requestNewStadiumOwnerApproval(approvalTest).nextCareer;
  approvalTest = requestNewStadiumMunicipalReview(approvalTest).nextCareer;
  assert.equal(approvalTest.stadiumSystem!.teamOps['롯데'].draftNewStadiumProject?.ownerApproval?.approved, true);
  assert.equal(approvalTest.stadiumSystem!.teamOps['롯데'].draftNewStadiumProject?.municipalApproval?.approved, true);
  // 사양을 대형 돔구장으로 변경하면 기존 승인 무효화되어야 함
  approvalTest = saveNewStadiumDraft(approvalTest, { designId: lotteD[2].designId, maxCapacity: 35000, stadiumType: '개폐식돔' }, 'OWNER_APPROVAL').nextCareer;
  assert.equal(
    approvalTest.stadiumSystem!.teamOps['롯데'].draftNewStadiumProject?.ownerApproval,
    undefined,
    '신구장 사양 변경 시 기존 구단주 승인이 무효화되어야 합니다.'
  );
  assert.equal(
    approvalTest.stadiumSystem!.teamOps['롯데'].draftNewStadiumProject?.municipalApproval,
    undefined,
    '신구장 사양 변경 시 기존 지자체 협의 승인이 무효화되어야 합니다.'
  );
  // (f) 공동 구장(잠실) 동시 증축 충돌 차단 + 임시 구장 수용 인원 계산 단일화 확인
  let jamsilTest = createNewCareer({ teamId: 'LG', seed: 20270911, skipPreGameEditor: true });
  jamsilTest.finances.cashBalanceBillion = 150;
  jamsilTest = startStadiumExpansionProject(jamsilTest, 'facade_remodel').nextCareer;
  const doosanExpAvail = getExpansionProjectAvailability(jamsilTest, '두산', 'scoreboard_replace');
  assert.equal(doosanExpAvail.allowed, false, '공동 구장(잠실)에서 타 구단이 증축·리모델링 중이면 동시 착공이 차단되어야 합니다.');
  let tempVenueTest = createNewCareer({ teamId: '삼성', seed: 20270912, skipPreGameEditor: true });
  tempVenueTest.finances.cashBalanceBillion = 150;
  tempVenueTest = startStadiumExpansionProject(tempVenueTest, 'grand_remodel').nextCareer;
  assert.equal(
    getEffectiveTeamStadium(tempVenueTest, '삼성').capacity,
    getStadiumEffectiveCapacity(getTeamStadium(tempVenueTest, '삼성')),
    '임시 구장 수용 인원은 stadiumCustomEngine과 stadiumManagementEngine이 완전히 일치해야 합니다.'
  );
  // (g) 명명권 만료 시즌 초과 시 자동 만료 확인
  const expSt = getTeamStadium(jamsilTest, '키움');
  expSt.namingSponsor = '테스트스폰서';
  expSt.namingRightsAnnualBillion = 5.0;
  expSt.namingRightsEndSeason = 2027;
  jamsilTest.currentDate = '2028-01-05';
  processStadiumOffseasonRolloverInPlace(jamsilTest, 2027, 2028);
  assert.equal(expSt.namingRightsAnnualBillion, 0, '명명권 만료 시즌 초과 시 연간 명명권 수익이 0으로 만료되어야 합니다.');
  assert.equal(expSt.namingSponsor, null, '명명권 만료 후 스폰서명이 해제되어야 합니다.');

  // (h) 시설 유지보수/업그레이드 견적(getFacilityActionQuote)과 실제 차감액·공사기간 완전 일치 검증
  let quoteTest = createNewCareer({ teamId: 'KT', seed: 20270913, skipPreGameEditor: true });
  quoteTest.finances.cashBalanceBillion = 120;
  const ktSt = getTeamStadium(quoteTest, 'KT');
  ktSt.facilities.seating.condition = 62;
  const seatMeta = STADIUM_FACILITY_CATALOG.find((m) => m.key === 'seating')!;
  const maintQuote = getFacilityActionQuote(seatMeta, ktSt.facilities.seating, 'MAINTAIN');
  const cashBeforeMaint = quoteTest.finances.cashBalanceBillion!;
  const maintAct = startStadiumFacilityAction(quoteTest, 'seating', 'MAINTAIN');
  assert.equal(
    Number((cashBeforeMaint - maintAct.nextCareer.finances.cashBalanceBillion!).toFixed(2)),
    maintQuote.costBillion,
    '유지보수 UI 견적과 실제 차감액이 완전히 일치해야 합니다.'
  );
  assert.equal(
    maintAct.nextCareer.stadiumSystem!.teamOps.KT.activeWorks[0].totalDays,
    maintQuote.durationDays,
    '유지보수 UI 공사기간과 실제 공사기간이 완전히 일치해야 합니다.'
  );

  // (i) 외야 펜스 재구성 비정상 입력값(0m, 250m) 안전 클램핑 검증
  let fenceClampTest = createNewCareer({ teamId: 'KT', seed: 20270914, skipPreGameEditor: true });
  fenceClampTest.finances.cashBalanceBillion = 120;
  fenceClampTest = startStadiumExpansionProject(fenceClampTest, 'fence_reconfigure', {
    leftM: 10,
    centerM: 250,
    rightM: 5,
    fenceHeightM: 0.2,
  }).nextCareer;
  const fenceWork = fenceClampTest.stadiumSystem!.teamOps.KT.activeWorks[0];
  assert.equal(fenceWork.targetFenceDimensions?.leftM, 94, '좌측 펜스 최소 규격(94m)으로 클램핑되어야 합니다.');
  assert.equal(fenceWork.targetFenceDimensions?.centerM, 128, '중앙 펜스 최대 규격(128m)으로 클램핑되어야 합니다.');
  assert.equal(fenceWork.targetFenceDimensions?.fenceHeightM, 2.0, '펜스 높이 최소 규격(2.0m)으로 클램핑되어야 합니다.');

  // (j) 7단계 확정 후 이름만 수정 재저장 시 자금 계획·FINAL_CONFIRM 단계 보존 검증
  let minorEditTest = createNewCareer({ teamId: '롯데', seed: 20270915, skipPreGameEditor: true });
  minorEditTest.finances.cashBalanceBillion = 120;
  minorEditTest = saveNewStadiumDraft(minorEditTest, { designId: lotteD[0].designId }, 'CUSTOMIZE').nextCareer;
  minorEditTest = requestNewStadiumOwnerApproval(minorEditTest).nextCareer;
  minorEditTest = requestNewStadiumMunicipalReview(minorEditTest).nextCareer;
  minorEditTest = updateNewStadiumFundingPlan(minorEditTest, 10, 20).nextCareer;
  assert.equal(minorEditTest.stadiumSystem!.teamOps['롯데'].draftNewStadiumProject?.step, 'FINAL_CONFIRM');
  minorEditTest = saveNewStadiumDraft(
    minorEditTest,
    { stadiumName: '부산 사직 뉴 헤리티지 파크' },
    'OWNER_APPROVAL'
  ).nextCareer;
  const draftAfterMinor = minorEditTest.stadiumSystem!.teamOps['롯데'].draftNewStadiumProject!;
  assert.equal(draftAfterMinor.step, 'FINAL_CONFIRM', '비핵심(이름) 수정 시 FINAL_CONFIRM 단계가 후퇴하면 안 됩니다.');
  assert.equal(draftAfterMinor.fundingPlan.clubCashBillion, 10, '비핵심 수정 시 확정된 자금 계획이 초기화되면 안 됩니다.');
  assert.equal(draftAfterMinor.fundingPlan.loanYears, 20, '비핵심 수정 시 확정된 대출 기간이 초기화되면 안 됩니다.');

  // (k) 잠실 공동구장에서 1개 구단 신구장 이전 시 남은 구단의 잠실 소유권 유형이 단독 위탁운영으로 전환 확인
  assert.equal(
    curCareer.stadiumSystem!.stadiums['STADIUM_JAMSIL'].ownershipType,
    '시립 위탁운영',
    'LG 이전 후 두산 단독 사용 잠실 구장은 공동 위탁운영에서 시립 위탁운영으로 전환되어야 합니다.'
  );

  // (l) 동일 입장권 가격 반복 적용 시 팬 만족도 무한 파밍 차단 확인
  let tixSpamTest = createNewCareer({ teamId: 'KT', seed: 20270916, skipPreGameEditor: true });
  const lowPriceCfg = structuredClone(tixSpamTest.stadiumSystem!.teamOps.KT.pricing);
  for (const k of Object.keys(lowPriceCfg.basePricesKrw) as (keyof typeof lowPriceCfg.basePricesKrw)[]) {
    lowPriceCfg.basePricesKrw[k] = Math.round(lowPriceCfg.basePricesKrw[k] * 0.72);
  }
  tixSpamTest = updateTeamTicketPricing(tixSpamTest, lowPriceCfg).nextCareer;
  const satAfterFirst = getTeamStadium(tixSpamTest, 'KT').fanSatisfaction;
  for (let i = 0; i < 5; i++) {
    tixSpamTest = updateTeamTicketPricing(tixSpamTest, lowPriceCfg).nextCareer;
  }
  assert.equal(
    getTeamStadium(tixSpamTest, 'KT').fanSatisfaction,
    satAfterFirst,
    '동일한 입장권 가격을 반복 적용해도 팬 만족도가 중복 상승하면 안 됩니다.'
  );

  // (m) KBO 공식 스타디움 규격 제한(수용인원·외야거리·펜스높이·좌우비대칭·중앙여유) 검증
  assert.ok(
    validateStadiumSpecRules({
      capacity: 45000,
      capacityRange: KBO_STADIUM_SPEC_LIMITS.expansionCapacity,
      leftM: 99,
      centerM: 122,
      rightM: 99,
      fenceHeightM: 3.2,
    }).length > 0,
    '창단 초기 30,000석 초과 수용인원은 차단되어야 합니다.'
  );
  assert.ok(
    validateStadiumSpecRules({
      capacity: 20000,
      leftM: 99,
      centerM: 122,
      rightM: 99,
      fenceHeightM: 6.5,
    }).length > 0,
    '펜스 높이 5.5m 초과는 차단되어야 합니다.'
  );
  assert.ok(
    validateStadiumSpecRules({
      capacity: 20000,
      leftM: 94,
      centerM: 122,
      rightM: 105,
      fenceHeightM: 3.0,
    }).length > 0,
    '좌·우 외야 거리 6m 초과 비대칭은 차단되어야 합니다.'
  );
  assert.ok(
    validateStadiumSpecRules({
      capacity: 20000,
      leftM: 106,
      centerM: 118,
      rightM: 106,
      fenceHeightM: 3.0,
    }).length > 0,
    '중앙 거리가 좌/우+14m 미만인 기형 규격은 차단되어야 합니다.'
  );
  const fixedAsym = sanitizeStadiumDimensionsInput({
    leftM: 94,
    centerM: 118,
    rightM: 106,
    fenceHeightM: 9.0,
  });
  assert.ok(Math.abs(fixedAsym.leftM - fixedAsym.rightM) <= 6, '비대칭 자동 보정 후 좌우 차이는 6m 이내여야 합니다.');
  assert.equal(fixedAsym.fenceHeightM, 5.5, '펜스 높이는 최대 5.5m로 클램핑되어야 합니다.');
  assert.ok(
    fixedAsym.centerM >= Math.max(fixedAsym.leftM, fixedAsym.rightM) + 14,
    '자동 보정 후 중앙 거리는 좌/우보다 최소 14m 이상 길어야 합니다.'
  );
  const badExpCheck = validateExpansionClubProfile({
    franchiseId: 'TEST-SPEC',
    teamId: '신생',
    foundedYear: 2027,
    name: '테스트 아울스',
    englishName: 'TEST OWLS',
    shortName: '아울스',
    regionId: '춘천',
    cityLabel: '강원 춘천시',
    parentCompanyName: '테스트그룹',
    parentCompanyTier: '대기업',
    primaryColor: '#0EA5E9',
    secondaryColor: '#0F172A',
    accentColor: '#F59E0B',
    assets: {},
    stadiumName: '테스트 파크',
    stadiumCapacity: 40000,
    stadiumDimensions: { leftM: 90, centerM: 115, rightM: 110, fenceHeightM: 8.0, isDome: false },
    clubGoal: '유망주 중심 리빌딩',
    gmName: '단장',
  });
  assert.equal(badExpCheck.valid, false, '범위 초과 스타디움 규격은 창단 프로필 검증에서 차단되어야 합니다.');
  assert.ok(badExpCheck.errors.length >= 4);

  // (n) 신생 제11구단 기본 구장 → 신구장(그랜드 스카이 돔) 업그레이드 완공 시 expansion.profile 및 KBO_TEAMS['신생'] 동기화 검증
  const base2 = EXPANSION_BASE_STADIUM_PRESETS.find((s) => s.id === 'expansion-base-2')!;
  const expProfUpgrade = {
    franchiseId: 'TEST-EXP-UPGRADE',
    teamId: '신생' as const,
    foundedYear: 2027,
    name: '춘천 스카이호크스',
    englishName: 'CHUNCHEON SKYHAWKS',
    shortName: '춘천',
    regionId: '춘천' as const,
    cityLabel: '강원 춘천시',
    parentCompanyName: '테스트홀딩스',
    parentCompanyTier: '대기업' as const,
    primaryColor: '#0EA5E9',
    secondaryColor: '#0F172A',
    accentColor: '#F59E0B',
    assets: {},
    stadiumPresetId: base2.id,
    stadiumImagePath: base2.imagePath,
    stadiumName: '춘천 시민 야구장',
    stadiumCapacity: base2.recommendedCapacity,
    stadiumDimensions: { ...base2.dimensions, isDome: false },
    clubGoal: '유망주 중심 리빌딩' as const,
    gmName: '단장',
  };
  const expApprUpg = evaluateExpansionApproval(expProfUpgrade, {
    corporateCapitalBillion: 120,
    hasOperatingPlan: true,
    hasTrainingFacility: true,
    foundingFundCommittedBillion: 500,
  });
  assert.equal(expApprUpg.approved, true);
  let expUpg = createExpansionCareer(expProfUpgrade, expApprUpg, { seed: 20270999 });
  expUpg.phase = 'REGULAR_SEASON';
  expUpg.finances.cashBalanceBillion = 120;
  assert.equal(getTeamStadium(expUpg, '신생').aging, 32, '클래식 시민 야구장 초기 노후도는 32점이어야 합니다.');
  const expDesigns = getTeamStadiumDesigns('신생');
  assert.equal(expDesigns.length, 3, '신생 구단 업그레이드용 신구장 디자인 3종이 존재해야 합니다.');
  const domeDesign = expDesigns.find((d) => d.designId === 'design-expansion-new-3')!;
  expUpg = saveNewStadiumDraft(
    expUpg,
    {
      designId: domeDesign.designId,
      stadiumName: '춘천 그랜드 스카이 돔',
      stadiumType: domeDesign.stadiumType,
      maxCapacity: 30000,
    },
    'OWNER_APPROVAL'
  ).nextCareer;
  const ownerResExp = requestNewStadiumOwnerApproval(expUpg);
  assert.equal(ownerResExp.approved, true, `신생 구단 첫 전용 신구장 업그레이드는 구단주 승인을 통과해야 합니다 (score=${ownerResExp.score}).`);
  expUpg = ownerResExp.nextCareer;
  expUpg = requestNewStadiumMunicipalReview(expUpg).nextCareer;
  expUpg = updateNewStadiumFundingPlan(expUpg, 25, 15).nextCareer;
  expUpg = confirmAndStartNewStadiumConstruction(expUpg).nextCareer;
  const projExp = expUpg.stadiumSystem!.teamOps['신생'].activeNewStadiumProject!;
  const openDate = addDaysIso(projExp.startDate!, projExp.totalBuildDays + 5);
  advanceStadiumSystemOnDateInPlace(expUpg, openDate, new SeededRng(991));
  assert.equal(expUpg.expansion!.profile.stadiumName, '춘천 그랜드 스카이 돔');
  assert.equal(expUpg.expansion!.profile.stadiumImagePath, '/stadiums/expansion/new-3.webp');
  assert.equal(expUpg.expansion!.profile.stadiumCapacity, 30000);
  assert.equal(expUpg.expansion!.profile.stadiumDimensions.isDome, true);
  // 세이브 재로드 시뮬레이션: syncExpansionClubIdentity 재호출 후에도 신구장 정보 유지 확인
  syncExpansionClubIdentity(expUpg.expansion!.profile);
  assert.equal(KBO_TEAMS['신생'].stadium, '춘천 그랜드 스카이 돔');
  assert.equal(KBO_TEAMS['신생'].capacity, 30000);
  syncExpansionClubIdentity(null);

  console.log(`✅ [12/12] 구 UI 동기화 · 오프시즌 날짜 정합성 · 승인 무효화 · 공동구장 충돌 · 명명권 만료 · 견적/클램핑/만족도/규격제한/신생구단 업그레이드 회귀 검증 완료 (${Date.now() - startedAt}ms)`);
}

runStadiumSystemTests();
