import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { ALL_TEAM_IDS, TEAM_IDS } from '../../data/kboTeams';
import { ensureVirtualForeignPortraitsInPlace } from '../../data/virtualForeignPortraits';
import type { CareerSave, Player, TeamId } from '../../types/kbo';
import { cloneCareerState } from '../cloneCareerState';
import { computePlayerSalaryDemand, negotiateDomesticSalary } from '../deepFranchise';
import { matchesWantedTradePosition, solicitIncomingTradeOffers } from '../incomingTradeEngine';
import { editRetiredPlayerCareerPath } from '../leagueLifeEngine';
import { buildRealisticPitchingPlan } from '../pitchingUsageEngine';
import { generateRegularSeasonSchedule, validateScheduleIntegrity } from '../schedule';
import { getContrastTextHex } from '../../utils/expansionClubRegistry';

const base = createNewCareer({ teamId: 'LG', gmName: '테스트', seed: 16 });
const list = (c: CareerSave): Player[] => Object.values(c.players);

/** 에디터로 등록한 가상 용병 사진(업로드·URL)은 자동 사진 배정이 덮어쓰지 않음 */
function testVirtualForeignCustomPhotoKept() {
  const c = cloneCareerState(base);
  const virt = list(c).filter((p) => p.category === '외국인' && p.rosterTier !== '은퇴');
  const target = virt[0];
  target.originType = 'virtual';
  target.licensedPhotoUrl = 'data:image/png;base64,QUJD';
  ensureVirtualForeignPortraitsInPlace(c);
  assert.equal(c.players[target.id].licensedPhotoUrl, 'data:image/png;base64,QUJD', '업로드 사진 유지');
  c.players[target.id].licensedPhotoUrl = 'https://example.com/me.png';
  ensureVirtualForeignPortraitsInPlace(c);
  assert.equal(c.players[target.id].licensedPhotoUrl, 'https://example.com/me.png', 'URL 사진 유지');
}

/** 트레이드 제안 받기: 받고 싶은 포지션 지정 시 상대가 내주는 선수는 그 포지션만 */
function testTradeWantedPosition() {
  const c = cloneCareerState(base);
  for (const want of ['불펜투수', '외야수', 'C'] as const) {
    try {
      const res = solicitIncomingTradeOffers(c, want);
      for (const o of res.newOffers) {
        assert.ok(o.offerPlayerIds.length > 0, '포지션 지정 시 지명권만 주는 제안 제외');
        assert.ok(
          o.offerPlayerIds.some((id) => matchesWantedTradePosition(res.nextCareer.players[id], want)),
          `${want} 선수 포함`
        );
        for (const id of o.offerPlayerIds) {
          assert.ok(matchesWantedTradePosition(res.nextCareer.players[id], want), `${want} 외 선수 미포함`);
        }
      }
    } catch (err) {
      // 조건에 맞는 구단이 없을 때는 명확한 안내 메시지
      assert.match((err as Error).message, /찾지 못했습니다|트레이드/);
    }
  }
}

/** 사용자 구단: 2연투 투수도 불펜 명단에 남아 실시간 중계에서 3연투 기용 가능 (AI 구단은 기존대로 휴식) */
function testUserBullpenKeepsTwoDayRelievers() {
  const c = cloneCareerState(base);
  const ts = c.teams[c.playerTeamId];
  const pen = ts.bullpenOrder.map((id) => c.players[id]).filter((p) => p && p.rosterTier === '1군' && p.gameDayActive);
  assert.ok(pen.length >= 5);
  pen[0].consecutivePitchDays = 2;
  const plan = buildRealisticPitchingPlan(c, c.playerTeamId, 10, '2027-04-10', { isPostseason: false, isOnNationalDuty: () => false });
  assert.ok(plan.relievers.some((r) => r.id === pen[0].id), '2연투 투수도 사용자 불펜 명단에 포함');

  const aiTeam = TEAM_IDS.find((t) => t !== c.playerTeamId)! as TeamId;
  const aiPen = c.teams[aiTeam].bullpenOrder.map((id) => c.players[id]).filter((p) => p && p.rosterTier === '1군' && p.gameDayActive);
  aiPen[0].consecutivePitchDays = 2;
  const aiPlan = buildRealisticPitchingPlan(c, aiTeam, 10, '2027-04-10', { isPostseason: false, isOnNationalDuty: () => false });
  assert.ok(!aiPlan.relievers.some((r) => r.id === aiPen[0].id), 'AI 구단은 2연투 투수 휴식 (기존 규칙 유지)');
}

/** 연봉협상: 선수 희망 연봉 그대로 제시하면 난이도·불만도와 관계없이 수용 */
function testSalaryDemandAccepted() {
  const c = cloneCareerState(base);
  c.difficulty = '어려움';
  c.phase = 'OFFSEASON';
  const p = list(c).find(
    (x) => x.teamId === c.playerTeamId && x.category === '국내' && x.rosterTier === '1군' && (x.contract.years ?? 1) <= 1 && !x.signedAsFaSeason && !x.contract.pendingExtension
  )!;
  assert.ok(p, '협상 대상 선수');
  p.contract.status = '만료';
  p.contract.yearsRemaining = 0;
  p.dissatisfaction = 90;
  const demand = Number((p.demandedSalaryBillion ?? computePlayerSalaryDemand(p)).toFixed(2));
  const res = negotiateDomesticSalary(c, p.id, demand);
  assert.equal(res.accepted, true, `희망 연봉(${demand}억) 그대로 제시 → 수용: ${res.message}`);
}

/** 일정: 홈·원정이 몰리지 않고 번갈아 배치 (상대별 균형 유지) */
function testScheduleHomeAwayAlternates() {
  for (const teams of [TEAM_IDS, ALL_TEAM_IDS]) {
    for (const seed of [3, 11, 2027]) {
      const sch = generateRegularSeasonSchedule(seed, '2027-03-27', undefined, teams as TeamId[]);
      const rep = validateScheduleIntegrity(sch, teams as TeamId[]);
      assert.ok(rep.valid, `일정 무결성: ${rep.issues.join(', ')}`);
      for (const t of teams) {
        let prev = '';
        let runGames = 0;
        let worst = 0;
        for (const s of sch) {
          const m = s.matchups.find((x) => x.home === t || x.away === t);
          if (!m) continue;
          const side = m.home === t ? 'H' : 'A';
          runGames = side === prev ? runGames + s.dates.length : s.dates.length;
          prev = side;
          worst = Math.max(worst, runGames);
        }
        assert.ok(worst <= 10, `${teams.length}구단 ${t}: 연속 홈/원정 ${worst}경기 (10경기 이하)`);
      }
    }
  }
}

/** 에디터: 은퇴 선수 진로를 프로야구 코치(보직 지정)로 변경 → FA 코치 시장 등록 */
function testRetiredCareerEdit() {
  const c = cloneCareerState(base);
  const p = list(c).find((x) => x.teamId === c.playerTeamId && x.position === 'C')!;
  p.rosterTier = '은퇴';
  c.retiredCareerTracker = [
    {
      id: 'ret-test-1',
      playerId: p.id,
      permanentId: p.permanentId,
      playerName: p.name,
      age: 41,
      position: 'C',
      retiredSeason: c.season,
      lastTeamId: c.playerTeamId,
      careerPath: '해설위원',
      currentAffiliation: 'SPOTV',
      currentRoleLabel: 'KBO 프로야구 해설위원',
      careerSummary: '-',
      lastUpdatedSeason: c.season,
      historyNotes: [],
    },
  ];
  const next = editRetiredPlayerCareerPath(c, 'ret-test-1', '프로야구 코치', '배터리코치');
  const rec = next.retiredCareerTracker![0];
  assert.equal(rec.careerPath, '프로야구 코치');
  assert.equal(rec.coachRole, '배터리코치');
  const coach = (next.faCoaches ?? []).find((x) => x.id === rec.coachId);
  assert.ok(coach && coach.role === '배터리코치' && coach.teamId === 'FA', 'FA 배터리코치 등록');
  // 다시 해설위원으로 → FA 코치 등록 정리
  const back = editRetiredPlayerCareerPath(next, 'ret-test-1', '해설위원');
  assert.ok(!(back.faCoaches ?? []).some((x) => x.id === rec.coachId), 'FA 코치 등록 해제');
  assert.equal(back.retiredCareerTracker![0].careerPath, '해설위원');
}

/** 팀 컬러: 노랑·골드 계열 버튼은 어두운 글자 (갈색처럼 보이던 흰 글씨 방지) */
function testContrastText() {
  assert.equal(getContrastTextHex('#FACC15'), '#0F172A');
  assert.equal(getContrastTextHex('#EAB308'), '#0F172A');
  assert.equal(getContrastTextHex('#CA8A04'), '#0F172A');
  assert.equal(getContrastTextHex('#1E3A8A'), '#FFFFFF');
}

testVirtualForeignCustomPhotoKept();
testTradeWantedPosition();
testUserBullpenKeepsTwoDayRelievers();
testSalaryDemandAccepted();
testScheduleHomeAwayAlternates();
testRetiredCareerEdit();
testContrastText();
console.log('[PASS] userReports20261216b — 용병 사진 보존 · 트레이드 포지션 · 3연투 · 연봉협상 · 일정 홈/원정 · 은퇴 진로 · 팀 컬러 대비');
