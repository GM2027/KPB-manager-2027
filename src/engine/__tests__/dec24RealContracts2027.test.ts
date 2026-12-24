import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { sanitizeCareerOvrPotInPlace } from '../../data/v18Importer';
import { TEAM_IDS } from '../../data/kboTeams';
import { REALISTIC_OPENING_LINEUPS_2027 } from '../../data/realisticOpeningLineups';

// ============================================================================
// 2026-12-24 기준 실제 KBO 외국인·국내 선수 계약 (가명 적용) 회귀 테스트
// ============================================================================

const career = createNewCareer({ teamId: 'LG', gmName: '테스트단장', seed: 20261224, skipPreGameEditor: true });

// 1. 실명 유출 방지 (신규 추가 선수 모두 가명 사용 검증)
const forbiddenRealNames = [
  '마이클 로렌젠',
  '스튜어트 페어차일드',
  '제이슨 알렉산더',
  '에드워드 줄리엔',
  '천현재',
  '김주원',
  '박동원',
  '김호령',
  '정수빈',
  '김상수',
  '배정대',
  '김기연',
  '박민',
];
for (const p of Object.values(career.players)) {
  for (const realName of forbiddenRealNames) {
    assert.notEqual(p.name, realName, `Real name '${realName}' must not appear in player DB`);
  }
}

// 2. 전 구단 3+1 외국인 정원 및 신규 외국인 계약 검증
for (const tid of TEAM_IDS) {
  const activeForeigns = Object.values(career.players).filter(
    (p) =>
      p.teamId === tid &&
      p.category === '외국인' &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== '제외후보' &&
      p.rosterTier !== 'FA'
  );
  const activeAq = Object.values(career.players).filter(
    (p) =>
      p.teamId === tid &&
      p.category === '아시아쿼터' &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== '제외후보' &&
      p.rosterTier !== 'FA'
  );
  assert.equal(activeForeigns.length, 3, `${tid} must have 3 active regular foreigners (got ${activeForeigns.map(x => x.name).join(', ')})`);
  assert.equal(activeAq.length, 1, `${tid} must have 1 active Asia quota (got ${activeAq.map(x => x.name).join(', ')})`);
}

// 2-a. KT 마이클 로렌즌 (가상 미갤 산타너 교체)
assert.equal(career.players['vfor-2027-KT-SP1'], undefined, 'KT virtual pitcher must be replaced');
const lorenzen = career.players['2027-KT-LORENZEN'];
assert.ok(lorenzen, 'KT 마이클 로렌즌 must exist');
assert.equal(lorenzen.name, '마이클 로렌즌');
assert.equal(lorenzen.teamId, 'KT');
assert.equal(lorenzen.originType, 'real');
assert.equal(lorenzen.contract.totalValue, 1_000_000);
assert.equal(lorenzen.contract.signingBonus, 200_000);
assert.equal(lorenzen.contract.annualSalary, 800_000);
assert.equal(lorenzen.throws, 'R');
assert.equal(lorenzen.bats, 'R');

// 2-b. 한화 스튜어트 페어차일 영입 & 페라저 결별
const peraza = career.players['2026-HH-30'];
assert.equal(peraza?.rosterTier, '제외후보', '페라저 must be departed (제외후보)');
const fairchild = career.players['2027-HH-FAIRCHILD'];
assert.ok(fairchild, '한화 스튜어트 페어차일 must exist');
assert.equal(fairchild.name, '스튜어트 페어차일');
assert.equal(fairchild.teamId, '한화');
assert.equal(fairchild.position, 'CF');
assert.equal(fairchild.contract.totalValue, 800_000);
assert.equal(fairchild.contract.signingBonus, 100_000);
assert.equal(fairchild.contract.annualSalary, 400_000);
assert.ok(career.teams['한화'].lineupOrder.includes(fairchild.id), '스튜어트 페어차일 must start for 한화');

// 2-c. NC 제이슨 알렉산도 & 에드워드 줄리안 (가상 2인 교체)
assert.equal(career.players['vfor-2027-NC-SP2'], undefined, 'NC virtual SP2 must be replaced');
assert.equal(career.players['vfor-2027-NC-1B1'], undefined, 'NC virtual 1B1 must be replaced');
const alexander = career.players['2027-NC-ALEXANDER'];
assert.ok(alexander && alexander.name === '제이슨 알렉산도' && alexander.teamId === 'NC');
assert.equal(alexander.contract.totalValue, 900_000);
assert.equal(alexander.contract.signingBonus, 140_000);
assert.equal(alexander.contract.annualSalary, 560_000);

const julien = career.players['2027-NC-JULIEN'];
assert.ok(julien && julien.name === '에드워드 줄리안' && julien.teamId === 'NC');
assert.equal(julien.position, '1B');
assert.equal(julien.throws, 'R');
assert.equal(julien.bats, 'L');
assert.equal(julien.nationality, '캐나다');
assert.equal(julien.contract.totalValue, 1_000_000);
assert.ok(career.teams['NC'].lineupOrder.includes(julien.id), '에드워드 줄리안 must start for NC');

// 2-d. 삼성 후라드·디아스 재계약 확정
const jurado = career.players['2026-SS-75'];
const diaz = career.players['2026-SS-0'];
assert.ok(jurado?.contract.note?.includes('재계약 확정') && jurado.contract.totalValue === 1_700_000);
assert.ok(diaz?.contract.note?.includes('재계약 확정') && diaz.contract.totalValue === 1_400_000);

// 3. 국내 비FA 다년계약 — NC 김주완 (10년 310억)
const kjw = career.players['2026-NC-7'];
assert.ok(kjw && kjw.name === '김주완' && kjw.teamId === 'NC');
assert.equal(kjw.contract.years, 10);
assert.equal(kjw.contract.startSeason, 2027);
assert.equal(kjw.contract.endSeason, 2036);
assert.equal(kjw.contract.totalValue, 310);
assert.equal(kjw.contract.annualSalary, 25.2);
assert.equal(kjw.contract.incentiveTotalBillion, 58);

// 4. 국내 확정 FA 5건 (박동완·김호훈·정수범·김상서·배정도)
const checkFa = (id: string, name: string, team: string, yrs: number, total: number, endSeason: number) => {
  const p = career.players[id];
  assert.ok(p && p.name === name, `${name} (${id}) must exist`);
  assert.equal(p.teamId, team, `${name} must belong to ${team}`);
  assert.equal(p.rosterTier, '1군', `${name} must be on 1군`);
  assert.equal(p.contract.status, '확정');
  assert.equal(p.contract.years, yrs);
  assert.equal(p.contract.totalValue, total);
  assert.equal(p.contract.endSeason, endSeason);
};
checkFa('2026-LG-27', '박동완', '두산', 4, 50, 2030);
checkFa('2026-HT-27', '김호훈', '키움', 4, 55, 2030);
checkFa('2026-OB-31', '정수범', '두산', 4, 44, 2030);
checkFa('2026-KT-7', '김상서', 'KT', 3, 18, 2029);
checkFa('2026-KT-27', '배정도', '두산', 3, 14, 2029);

// 두산 박동완(#27)과 배정도(#37) 등번호 충돌 없음 확인
assert.notEqual(
  career.players['2026-LG-27'].uniformNumber,
  career.players['2026-KT-27'].uniformNumber,
  '박동완 and 배정도 on 두산 must have distinct uniform numbers'
);

// 5. 보상선수 & 사인 앤드 트레이드 이적 3건 (박문·김기윤·천현제)
const parkMin = career.players['2026-HT-2'];
assert.ok(parkMin && parkMin.name === '박문' && parkMin.teamId === 'LG', '박문 must transfer KIA -> LG');
const kimKy = career.players['2026-OB-22'];
assert.ok(kimKy && kimKy.name === '김기윤' && kimKy.teamId === 'KT', '김기윤 must transfer 두산 -> KT');
const chj = career.players['2027-KT-CHJ'];
assert.ok(chj && chj.name === '천현제' && chj.teamId === 'KT', '천현제 must exist on KT');
assert.ok(chj.permanentId?.startsWith('KBO-'), `천현제 permanentId must start with KBO- (got ${chj.permanentId})`);
assert.equal(chj.throws, 'R');
assert.equal(chj.bats, 'L');
assert.equal(chj.birthDate, '1999-07-05');

// 5-b. 10개 구단 전원 개막 라인업(REALISTIC_OPENING_LINEUPS_2027) 정상 적용 확인 (폴백 없음)
for (const tid of TEAM_IDS) {
  const expectedNames = REALISTIC_OPENING_LINEUPS_2027[tid].map((s) => s.name);
  const actualNames = career.teams[tid].lineupOrder.map((id) => career.players[id]?.name);
  assert.deepEqual(actualNames, expectedNames, `${tid} realistic opening lineup must apply without fallback`);
}

// 6. 미계약 FA 7인 유지 확인
const unsignedFaIds = [
  '2026-HH-13', // 최재현
  '2026-NC-36', // 권희도
  '2026-KT-26', // 김민민
  'FA2027-KT-한승현', // 한승현
  '2026-KT-4', // 오윤식
  '2026-KT-53', // 김민현
  '2026-OB-1', // 박치군
];
for (const uid of unsignedFaIds) {
  const up = career.players[uid];
  assert.ok(up && up.rosterTier === 'FA', `${uid} (${up?.name}) must remain unsigned FA`);
}

// 7. v60 -> v61 기존 개막 전 세이브 마이그레이션 검증 (에디터 수정 선수 보존 포함)
const legacyV60 = structuredClone(career);
legacyV60.databaseVersion = 'v60_2027_accurate_fa_service_years';
// Simulate pre-Dec24 state:
delete legacyV60.players['2027-KT-LORENZEN'];
delete legacyV60.players['2027-HH-FAIRCHILD'];
delete legacyV60.players['2027-NC-ALEXANDER'];
delete legacyV60.players['2027-NC-JULIEN'];
delete legacyV60.players['2027-KT-CHJ'];
legacyV60.players['2026-HH-30'].rosterTier = '1군';
legacyV60.players['2026-HH-30'].contract.status = '확정';
legacyV60.players['2026-SS-0'].contract.totalValue = 1_600_000;
legacyV60.players['2026-SS-0'].contract.note = '2027 삼성 라이온즈 보류권 유지 (통합우승 4번타자 · 총액 160만 달러 기준)';
legacyV60.players['2026-NC-7'].contract = {
  ...legacyV60.players['2026-NC-7'].contract,
  years: 1,
  yearsRemaining: 1,
  annualSalary: 3.5,
  totalValue: 3.5,
  endSeason: 2027,
  note: '2027 보류선수 (v18 재보정 DB)',
};
legacyV60.players['2026-LG-27'].teamId = 'LG';
legacyV60.players['2026-LG-27'].rosterTier = 'FA';
legacyV60.players['2026-HT-2'].teamId = 'KIA';
// Mark 김기윤 as editor-touched to verify migration respects editorOriginals
legacyV60.players['2026-OB-22'].teamId = '두산';
legacyV60.editorOriginals = {
  players: { '2026-OB-22': structuredClone(legacyV60.players['2026-OB-22']) },
};

sanitizeCareerOvrPotInPlace(legacyV60);

assert.equal(legacyV60.databaseVersion, 'v61_2027_dec24_real_contracts');
assert.equal(legacyV60.players['2027-KT-LORENZEN']?.name, '마이클 로렌즌');
assert.equal(legacyV60.players['2027-HH-FAIRCHILD']?.name, '스튜어트 페어차일');
assert.equal(legacyV60.players['2026-HH-30']?.rosterTier, '제외후보');
assert.equal(legacyV60.players['2027-NC-ALEXANDER']?.name, '제이슨 알렉산도');
assert.equal(legacyV60.players['2027-NC-JULIEN']?.name, '에드워드 줄리안');
assert.equal(legacyV60.players['2026-SS-0']?.contract.totalValue, 1_400_000);
assert.equal(legacyV60.players['2026-NC-7']?.contract.totalValue, 310);
assert.equal(legacyV60.players['2026-LG-27']?.teamId, '두산');
assert.equal(legacyV60.players['2026-HT-2']?.teamId, 'LG');
assert.equal(legacyV60.players['2027-KT-CHJ']?.teamId, 'KT');
assert.equal(legacyV60.players['2026-OB-22']?.teamId, '두산', 'Editor-touched player must be preserved during v61 migration');

console.log('ALL DEC 24 2026 REAL CONTRACTS (PSEUDONYMS) TESTS PASSED');
