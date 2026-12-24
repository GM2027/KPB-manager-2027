/** 에디터 구단명·로고 수정이 화면·저장에 끝까지 반영되는지 확인 */
import assert from 'node:assert/strict';
import { KBO_TEAMS } from '../../data/kboTeams';
import { createNewCareer } from '../../data/newGameTemplate';
import { createEmptyPreGameEditorStore, savePreGameEditorStore } from '../../storage/editorStorage';
import { applyBrandingText, refreshBrandingTextGuard } from '../../utils/brandingTextGuard';
import {
  getDefaultTeamName,
  isTeamNameCustomized,
  setActiveCustomTeamNames,
  syncTeamNameAliases,
} from '../../utils/customTeamNameRegistry';
import { createExpansionCareer, evaluateExpansionApproval } from '../expansionEngine';
import {
  applyPreGameEditorStoreToNewCareerInPlace,
  applyTeamNameEditToCareer,
  restoreAllEditorOriginalsInCareer,
  undoLastEditorChangeInCareer,
} from '../editorEngine';

refreshBrandingTextGuard();
const base = createNewCareer({ teamId: 'LG', gmName: '구단수정', seed: 20271225, skipPreGameEditor: true });

// 1) 이미 저장된 글(뉴스·기록)에 들어 있는 기본 구단명도 바꾼 이름으로 표시
{
  assert.ok(base.label.includes('서울 듀오스'));
  const { nextCareer } = applyTeamNameEditToCareer(base, 'LG', '한강 드래곤스', '드래곤스', 'INGAME', '드래곤 돔');
  syncTeamNameAliases(nextCareer, {});
  setActiveCustomTeamNames(nextCareer.customTeamNames);
  assert.equal(applyBrandingText('서울 듀오스 프런트 본격 가동'), '한강 드래곤스 프런트 본격 가동');
  assert.equal(applyBrandingText('듀오스는 승리'), '드래곤스는 승리');
  // LG·두산이 함께 쓰는 구장명은 어느 구단 글인지 알 수 없어 그대로 둠
  assert.equal(KBO_TEAMS['두산'].stadium, '서울 한강 볼파크');
  assert.equal(applyBrandingText('서울 한강 볼파크 개막전'), '서울 한강 볼파크 개막전');
  assert.equal(applyBrandingText('LG 1R 지명'), '드래곤스 1R 지명');
  assert.equal(applyBrandingText('부산 타이탄즈 승리'), '부산 타이탄즈 승리', '고치지 않은 구단은 그대로');
  assert.ok(nextCareer.label.includes('한강 드래곤스'), '세이브 이름도 함께 변경');
  assert.equal(isTeamNameCustomized('LG'), true);

  // 한 번 더 바꾸면 직전 이름으로 쓴 글도 따라감
  const again = applyTeamNameEditToCareer(nextCareer, 'LG', '서울 킹스', '킹스', 'INGAME', '드래곤 돔').nextCareer;
  syncTeamNameAliases(again, {});
  setActiveCustomTeamNames(again.customTeamNames);
  assert.equal(applyBrandingText('한강 드래곤스 3연승 · 드래곤스 팬'), '서울 킹스 3연승 · 킹스 팬');
  assert.equal(applyBrandingText('서울 듀오스 개막전'), '서울 킹스 개막전');

  const undone = undoLastEditorChangeInCareer(again).nextCareer;
  assert.equal(undone.customTeamNames?.LG?.name, '한강 드래곤스');
  assert.ok(undone.label.includes('한강 드래곤스'));
}

// 2) 구단명만 바꾸고 구장명은 그대로일 때: 구장명 안의 옛 이름은 건드리지 않고 나머지는 바꿈
{
  syncTeamNameAliases(null, {});
  const { nextCareer } = applyTeamNameEditToCareer(base, '한화', '충청 피닉스', '피닉스', 'INGAME', '대전 호크스 파크');
  setActiveCustomTeamNames(nextCareer.customTeamNames);
  assert.equal(
    applyBrandingText('대전 호크스, 대전 호크스 파크에서 호크스 팬과 만남'),
    '충청 피닉스, 대전 호크스 파크에서 피닉스 팬과 만남'
  );
  assert.equal(applyBrandingText('볼티모어 베이호크스'), '볼티모어 베이호크스', '이름이 겹치는 해외 구단 보호');
}

// 3) 로스터 패치가 직접 치환 규칙을 준 상태에서도 에디터 수정이 우선
{
  setActiveCustomTeamNames({ LG: { name: 'LG 트윈스', shortName: 'LG' } });
  refreshBrandingTextGuard([
    { from: '서울 듀오스', to: 'LG 트윈스' },
    { from: '듀오스', to: 'LG' },
    { from: '부산 타이탄즈', to: '롯데 자이언츠' },
  ]);
  assert.equal(applyBrandingText('서울 듀오스 승리'), 'LG 트윈스 승리');
  setActiveCustomTeamNames({ LG: { name: '한강 드래곤스', shortName: '드래곤스' } });
  assert.equal(applyBrandingText('서울 듀오스 · LG 트윈스 · 부산 타이탄즈'), '한강 드래곤스 · 한강 드래곤스 · 롯데 자이언츠');
  // 패치 이름을 기본 가상 이름으로 되돌려도 규칙이 다시 덮지 않음
  setActiveCustomTeamNames({ LG: { name: '서울 듀오스', shortName: '듀오스' } });
  assert.equal(applyBrandingText('서울 듀오스 승리'), '서울 듀오스 승리');
  setActiveCustomTeamNames(null);
  refreshBrandingTextGuard();
}

// 4) 로스터 패치 적용 중 앱 기본 이름으로 바꾸는 것도 '수정'으로 저장 (빈칸 = 패치 이름으로 복원)
{
  const patch = { name: '롯데 자이언츠', shortName: '롯데', stadium: '사직야구장' };
  const patched = { ...base, customTeamNames: { 롯데: patch } };
  const def = getDefaultTeamName('롯데')!;
  const { nextCareer } = applyTeamNameEditToCareer(patched, '롯데', def.name, def.shortName, 'PREGAME', def.stadium, patch);
  assert.deepEqual(nextCareer.customTeamNames?.롯데, def);
  const restored = applyTeamNameEditToCareer(nextCareer, '롯데', '', '', 'PREGAME', '', patch).nextCareer;
  assert.equal(restored.customTeamNames?.롯데, undefined);

  // 패치를 나중에 설치한 세이브: 수정 전 원본은 '수정 없음'으로 남아 전체 복원 시 패치 이름·구장명이 그대로 보임
  const late = applyTeamNameEditToCareer(base, '롯데', '남해 마린즈', '마린즈', 'INGAME', patch.stadium, patch).nextCareer;
  assert.equal(late.editorOriginals?.teamNames?.롯데, null);
  assert.equal(restoreAllEditorOriginalsInCareer(late).customTeamNames?.롯데, undefined);

  // 새 게임: 패치 구장명 위에 프리게임 수정(기본 구장명)이 끝까지 반영
  const fresh = structuredClone(base);
  fresh.customTeamNames = { 롯데: patch };
  applyPreGameEditorStoreToNewCareerInPlace(fresh, { ...createEmptyPreGameEditorStore(), clubNameOverrides: { 롯데: def } });
  const sid = fresh.stadiumSystem?.teamOps?.롯데?.currentStadiumId;
  assert.equal(fresh.customTeamNames?.롯데?.name, def.name);
  if (sid) assert.equal(fresh.stadiumSystem?.stadiums?.[sid]?.name, def.stadium);
}

// 5) 저장 공간 부족: 이력의 이전 이미지를 줄여 저장하고, 그래도 안 되면 실패를 알림
{
  const g = globalThis as unknown as { window?: unknown };
  const prevWindow = g.window;
  let limit = 5_000;
  let saved = '';
  g.window = {
    localStorage: {
      setItem: (_k: string, v: string) => {
        if (v.length > limit) throw new Error('QuotaExceededError');
        saved = v;
      },
    },
  };
  const store = {
    ...createEmptyPreGameEditorStore(),
    clubLogoOverrides: { LG: `data:image/png;base64,${'A'.repeat(2_000)}` },
    history: [
      {
        id: 'h1', timestamp: '', mode: 'PREGAME' as const, targetType: 'TEAM_LOGO' as const, targetId: 'LG',
        targetLabel: '', summary: '', diffs: [], prevSnapshot: `data:image/png;base64,${'B'.repeat(9_000)}`,
      },
    ],
  };
  assert.equal(savePreGameEditorStore(store), true);
  assert.equal(JSON.parse(saved).clubLogoOverrides.LG, store.clubLogoOverrides.LG);
  limit = 100;
  assert.equal(savePreGameEditorStore(store), false);
  g.window = prevWindow;
}

// 6) 창단 모드에도 기존 10개 구단의 구단명·로고 수정이 들어가고, 선수 수정은 들어가지 않음
{
  const g = globalThis as unknown as { window?: unknown; localStorage?: unknown };
  const prev = { window: g.window, localStorage: g.localStorage };
  const samplePlayer = Object.values(base.players).find((p) => p.teamId === 'LG')!;
  const store = {
    ...createEmptyPreGameEditorStore(),
    clubNameOverrides: { 한화: { name: '충청 피닉스', shortName: '피닉스', stadium: '피닉스 필드' } },
    clubLogoOverrides: { 한화: '/logos/KPB.png' },
    playerPatches: { [samplePlayer.id]: { ...samplePlayer, name: '수정확인용' } },
  };
  const ls = { getItem: () => JSON.stringify(store), setItem: () => {}, removeItem: () => {}, length: 0, key: () => null };
  g.window = { localStorage: ls };
  Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true, writable: true });
  const profile = {
    franchiseId: 'KBO-EXP-EDITOR-2027', teamId: '신생' as const, foundedYear: 2027, name: '제주 돌핀스',
    englishName: 'JEJU DOLPHINS', shortName: '제주', regionId: '제주' as const, cityLabel: '제주특별자치도',
    parentCompanyName: '탐라홀딩스', parentCompanyTier: '대기업' as const, primaryColor: '#00A896',
    secondaryColor: '#023047', accentColor: '#FFD166', stadiumName: '제주 오라 신구장', stadiumCapacity: 20000,
    stadiumDimensions: { leftM: 99, centerM: 122, rightM: 99, fenceHeightM: 3.2, isDome: false },
    clubGoal: '가을야구 조기 진출' as const, gmName: '제주단장', assets: {}, identityHistory: [],
  };
  const approval = evaluateExpansionApproval(profile, {
    corporateCapitalBillion: 100, hasOperatingPlan: true, hasTrainingFacility: true, foundingFundCommittedBillion: 500,
  });
  const exp = createExpansionCareer(profile, approval, { seed: 129002 });
  assert.equal(exp.customTeamNames?.한화?.name, '충청 피닉스');
  assert.equal(exp.customTeamLogos?.한화, '/logos/KPB.png');
  assert.equal(exp.playerTeamId, '신생');
  assert.notEqual(exp.players[samplePlayer.id]?.name, '수정확인용');
  g.window = prev.window;
  Object.defineProperty(globalThis, 'localStorage', { value: prev.localStorage, configurable: true, writable: true });
}

assert.equal(KBO_TEAMS.LG.name, '서울 듀오스');
console.log('editorClubIdentity20261224.test: ALL PASSED');
