import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { KBO_TEAMS } from '../../data/kboTeams';
import { applyTeamNameEditToCareer } from '../editorEngine';
import { applyBrandingText, refreshBrandingTextGuard } from '../../utils/brandingTextGuard';
import { getDefaultTeamName, setActiveCustomTeamNames } from '../../utils/customTeamNameRegistry';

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

// 5) 기본값 복원 검증
{
  setActiveCustomTeamNames(null);
  assert.equal(KBO_TEAMS.LG.name, defLg.name);
  assert.equal(KBO_TEAMS['한화'].name, defHh.name);
  assert.equal(applyBrandingText('한화 이글스 우승'), `${defHh.name} 우승`);
}

console.log('teamNameEditor.test: ALL PASSED');
