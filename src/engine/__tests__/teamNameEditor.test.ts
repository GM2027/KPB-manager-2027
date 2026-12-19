import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { KBO_TEAMS } from '../../data/kboTeams';
import { applyTeamNameEditToCareer, undoLastEditorChangeInCareer } from '../editorEngine';
import { stadiumShellKey } from '../../live3d/scene/StadiumShell';
import { applyBrandingText, refreshBrandingTextGuard } from '../../utils/brandingTextGuard';
import {
  getDefaultTeamName,
  setActiveCustomTeamNames,
  subscribeCustomTeamNames,
} from '../../utils/customTeamNameRegistry';
import { applyActiveRosterPatchVisuals } from '../../storage/rosterPatchStorage';
import {
  extractPatchTeamNameMap,
  parseRosterPatchZip,
  RosterPatchPackage,
} from '../rosterPatchEngine';
import { createZipBytes } from '../../utils/zipArchive';

// 1) 초기 기본 브랜딩 규칙 확인
refreshBrandingTextGuard();
const defLg = getDefaultTeamName('LG')!;
const defHh = getDefaultTeamName('한화')!;
assert.equal(applyBrandingText('2027 KBO 리그 개막'), '2027 KPB 리그 개막');
assert.equal(applyBrandingText('2027 KBL 리그 개막'), '2027 KPB 리그 개막');

const career = createNewCareer({ teamId: 'LG', gmName: '팀명테스트', seed: 2027188, skipPreGameEditor: true });

// 2) 에디터로 LG를 "LG 트윈스" / "LG"로 수정 시 브랜딩 가드가 덮어쓰거나 "LG LG"로 망가뜨리지 않아야 함
{
  const { nextCareer } = applyTeamNameEditToCareer(career, 'LG', 'LG 트윈스', 'LG', 'INGAME');
  setActiveCustomTeamNames(nextCareer.customTeamNames);
  assert.equal(KBO_TEAMS.LG.name, 'LG 트윈스');
  assert.equal(KBO_TEAMS.LG.shortName, 'LG');
  assert.equal(applyBrandingText('LG 트윈스 승리'), 'LG 트윈스 승리');
  assert.equal(applyBrandingText('LG 1R 지명'), 'LG 1R 지명');
  assert.equal(applyBrandingText('트윈스 팬'), '트윈스 팬');
}

// 3) 에디터로 한화를 "한화 이글스" / "한화"로 수정 시 그대로 표시되어야 함
{
  const { nextCareer } = applyTeamNameEditToCareer(career, '한화', '한화 이글스', '한화', 'INGAME');
  setActiveCustomTeamNames(nextCareer.customTeamNames);
  assert.equal(KBO_TEAMS['한화'].name, '한화 이글스');
  assert.equal(KBO_TEAMS['한화'].shortName, '한화');
  assert.equal(applyBrandingText('한화 이글스 우승'), '한화 이글스 우승');
  assert.equal(applyBrandingText('한화는 3연승'), '한화는 3연승');
}

// 4) 완전 자유 커스텀 구단명 ("서울 드래곤즈" / "드래곤즈") 수정 시 즉시 반영
{
  const { nextCareer } = applyTeamNameEditToCareer(career, '두산', '서울 드래곤즈', '드래곤즈', 'INGAME');
  setActiveCustomTeamNames(nextCareer.customTeamNames);
  assert.equal(KBO_TEAMS['두산'].name, '서울 드래곤즈');
  assert.equal(KBO_TEAMS['두산'].shortName, '드래곤즈');
  assert.equal(applyBrandingText('서울 드래곤즈 승리'), '서울 드래곤즈 승리');
  assert.equal(applyBrandingText('두산 베어스 승리'), '서울 드래곤즈 승리');
}

// 5) 홈 구장명 자유 수정 · 브랜딩 가드 보호 · stadiumSystem 동기화 · 3D 구장 모델 유지 · Undo 복원 검증
{
  const defNc = getDefaultTeamName('NC')!;
  const ncCurId = career.stadiumSystem?.teamOps?.NC?.currentStadiumId;
  const ncStadiumBefore =
    (ncCurId ? career.stadiumSystem?.stadiums?.[ncCurId]?.name : undefined) ?? defNc.stadium;
  const { nextCareer: edited } = applyTeamNameEditToCareer(
    career,
    'NC',
    defNc.name,
    defNc.shortName,
    'INGAME',
    '창원NC파크'
  );
  setActiveCustomTeamNames(edited.customTeamNames);
  assert.equal(KBO_TEAMS.NC.stadium, '창원NC파크');
  assert.equal(edited.customTeamNames?.NC?.stadium, '창원NC파크');
  if (ncCurId && edited.stadiumSystem?.stadiums?.[ncCurId]) {
    assert.equal(edited.stadiumSystem.stadiums[ncCurId].name, '창원NC파크');
  }
  assert.equal(applyBrandingText('창원NC파크 개막전'), '창원NC파크 개막전');
  assert.equal(stadiumShellKey('창원NC파크', 'NC', 2027), 'nc');
  assert.equal(stadiumShellKey('마산 드림 스타디움', 'NC', 2027), 'nc');
  assert.equal(stadiumShellKey('포항야구장', '삼성', 2027), null);

  const { nextCareer: undone } = undoLastEditorChangeInCareer(edited);
  setActiveCustomTeamNames(undone.customTeamNames);
  assert.equal(KBO_TEAMS.NC.stadium, defNc.stadium);
  if (ncCurId && undone.stadiumSystem?.stadiums?.[ncCurId]) {
    assert.equal(undone.stadiumSystem.stadiums[ncCurId].name, defNc.stadium);
  }
}

// 6) 기본값 복원 검증
{
  setActiveCustomTeamNames(null);
  assert.equal(KBO_TEAMS.LG.name, defLg.name);
  assert.equal(KBO_TEAMS['한화'].name, defHh.name);
  assert.equal(applyBrandingText('한화 이글스 우승'), `${defHh.name} 우승`);
}

// 7) 로고 전용 ZIP 로스터 패치 적용/해제 후에도 에디터 구단명 변경이 브랜딩 가드에 막히지 않아야 함
{
  const logoOnlyPatch: RosterPatchPackage = {
    schemaVersion: 1,
    meta: {
      name: 'Logo Only',
      version: '1.0',
      fileName: 'logos.zip',
      installedAt: new Date().toISOString(),
      fileSizeBytes: 128,
      teamOverrideCount: 0,
      playerEntryCount: 0,
      coachEntryCount: 0,
      logoCount: 1,
      portraitCount: 0,
      hasPreGameEditorPayload: false,
      inaugurationImageCount: 0,
      stadiumImageCount: 0,
    },
    teams: {},
    players: [],
    coaches: [],
    clubLogos: { 롯데: 'data:image/png;base64,iVBORw0KGgo=' },
    portraits: {},
    inaugurationImages: {},
    stadiumImages: {},
  };
  applyActiveRosterPatchVisuals(logoOnlyPatch);
  const { nextCareer } = applyTeamNameEditToCareer(
    career,
    '롯데',
    '롯데 자이언츠',
    '롯데',
    'INGAME',
    '사직야구장'
  );
  setActiveCustomTeamNames(nextCareer.customTeamNames);
  assert.equal(KBO_TEAMS['롯데'].name, '롯데 자이언츠');
  assert.equal(KBO_TEAMS['롯데'].shortName, '롯데');
  assert.equal(KBO_TEAMS['롯데'].stadium, '사직야구장');
  assert.equal(applyBrandingText('롯데 자이언츠 승리 · 사직야구장'), '롯데 자이언츠 승리 · 사직야구장');
  applyActiveRosterPatchVisuals(null);
}

// 8) subscribeCustomTeamNames 구독자가 실제 변경 시에만 호출되어야 함
{
  let calls = 0;
  const unsub = subscribeCustomTeamNames(() => {
    calls += 1;
  });
  setActiveCustomTeamNames({ 롯데: { name: '롯데 자이언츠', shortName: '롯데', stadium: '사직야구장' } });
  assert.equal(calls, 1);
  // 동일 값 재적용 시 불필요한 알림 없음
  setActiveCustomTeamNames({ 롯데: { name: '롯데 자이언츠', shortName: '롯데', stadium: '사직야구장' } });
  assert.equal(calls, 1);
  setActiveCustomTeamNames(null);
  assert.equal(calls, 2);
  unsub();
}

// 9) ZIP 내 배열형 teams.json({ teams: [...] }) 및 별칭 필드(teamName/abbr/stadiumName) 파싱 검증
{
  const zipBytes = createZipBytes([
    {
      name: 'teams.json',
      data: JSON.stringify({
        teams: [
          {
            code: 'LOTTE',
            teamName: '롯데 자이언츠',
            abbr: '롯데',
            stadiumName: '사직야구장',
          },
        ],
      }),
    },
  ]);
  const parsed = await parseRosterPatchZip(zipBytes, 'array-teams.zip');
  assert.equal(parsed.meta.teamOverrideCount, 1);
  assert.equal(parsed.teams['롯데']?.name, '롯데 자이언츠');
  assert.equal(parsed.teams['롯데']?.shortName, '롯데');
  assert.equal(parsed.teams['롯데']?.stadium, '사직야구장');
  const map = extractPatchTeamNameMap(parsed);
  setActiveCustomTeamNames(map);
  assert.equal(KBO_TEAMS['롯데'].name, '롯데 자이언츠');
  assert.equal(applyBrandingText('롯데 자이언츠 홈경기'), '롯데 자이언츠 홈경기');
  setActiveCustomTeamNames(null);
}

console.log('teamNameEditor.test: ALL PASSED');
