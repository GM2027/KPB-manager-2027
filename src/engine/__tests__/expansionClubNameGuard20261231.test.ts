/** 한 구단의 약칭을 바꿔도 같은 별칭을 쓰는 창단 구단 이름은 그대로 보여야 함 */
import assert from 'node:assert/strict';
import { KBO_TEAMS } from '../../data/kboTeams';
import { applyBrandingText, refreshBrandingTextGuard } from '../../utils/brandingTextGuard';
import { setActiveCustomTeamNames } from '../../utils/customTeamNameRegistry';

const original = { ...KBO_TEAMS['신생'] };
const names = {
  한화: { name: '충청 피닉스', shortName: '충청', stadium: '충청 볼파크' },
  신생: { name: '원주 호크스', shortName: '원주', stadium: '원주 호크스 파크' },
};
const check = (label: string) => {
  assert.equal(applyBrandingText('원주 호크스'), '원주 호크스', label);
  assert.equal(applyBrandingText('원주 호크스 파크 개막전'), '원주 호크스 파크 개막전', label);
  assert.equal(applyBrandingText('대전 호크스 3연승 · 호크스 팬'), '충청 피닉스 3연승 · 충청 팬', label);
};

refreshBrandingTextGuard();
setActiveCustomTeamNames(names);
check('에디터 수정');

// 로스터 패치 규칙이 있을 때도 같다
refreshBrandingTextGuard([
  { from: '대전 호크스', to: '충청 피닉스' },
  { from: '호크스', to: '충청' },
]);
check('로스터 패치 규칙');

// 창단 구단 이름을 바꾸면 보호 대상도 새 이름을 따라간다
setActiveCustomTeamNames({ ...names, 신생: { name: '강릉 호크스', shortName: '강릉', stadium: '강릉 구장' } });
assert.equal(applyBrandingText('강릉 호크스 승리'), '강릉 호크스 승리');

setActiveCustomTeamNames(null);
Object.assign(KBO_TEAMS['신생'], original);
refreshBrandingTextGuard();
console.log('expansionClubNameGuard20261231 passed');
