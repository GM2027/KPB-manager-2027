import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { KBO_TEAMS } from '../../data/kboTeams';
import { ensureLeagueLifeStateInPlace } from '../leagueLifeEngine';
import { applyBrandingText, refreshBrandingTextGuard } from '../../utils/brandingTextGuard';

const career = createNewCareer({ teamId: '한화', gmName: '테스트', seed: 9, skipPreGameEditor: true });
const season = career.season;
const foreigners = Object.values(career.players).filter(
  (p) => p.category !== '국내' && ['1군', '2군'].includes(p.rosterTier) && p.careerTeamHistory?.length
);
assert.ok(foreigners.length > 10);

// 새 게임: 계약 종료 연도가 적힌 외국인도 현재 구단이 한 번만 나옴
for (const p of foreigners) {
  const h = p.careerTeamHistory!;
  assert.ok(!(h.length >= 2 && h[h.length - 1].note === '이적 합류' && h[h.length - 2].teamId === h[h.length - 1].teamId), p.id);
}

// 기존 세이브: 같은 구단이 한 번 더 붙은 이력은 하나로 합침
const p = foreigners.find((x) => x.teamId === '한화')!;
const before = p.careerTeamHistory!.length;
const last = p.careerTeamHistory![before - 1];
last.toSeason = season;
delete last.endDate;
p.careerTeamHistory!.push({ teamLabel: KBO_TEAMS['한화'].name, teamId: '한화', league: 'KBO', fromSeason: season, note: '이적 합류' });
ensureLeagueLifeStateInPlace(career);
assert.equal(p.careerTeamHistory!.length, before);
assert.equal(p.careerTeamHistory![before - 1].toSeason, undefined, '현재 소속으로 표시');

// 방출 뒤 같은 구단에 다시 온 이력은 합치지 않음
p.careerTeamHistory![before - 1].toSeason = season;
p.careerTeamHistory![before - 1].endDate = `${season}-05-01`;
p.careerTeamHistory!.push({ teamLabel: KBO_TEAMS['한화'].name, teamId: '한화', league: 'KBO', fromSeason: season, note: '이적 합류' });
ensureLeagueLifeStateInPlace(career);
assert.equal(p.careerTeamHistory!.length, before + 1);

// 로스터 패치로 구단명을 바꾸면, 그 전에 저장된 가상 구단명도 새 이름으로 표시
const team = KBO_TEAMS['한화'];
const original = { name: team.name, shortName: team.shortName, stadium: team.stadium };
Object.assign(team, { name: '충청 피닉스', shortName: '피닉스', stadium: '충청 구장' });
try {
  refreshBrandingTextGuard([]);
  assert.equal(applyBrandingText(original.name), '충청 피닉스');
  assert.equal(applyBrandingText(`${original.stadium}에서 ${original.shortName}가`), '충청 구장에서 피닉스가');
  assert.equal(applyBrandingText('소프트뱅크 호크스 출신'), '소프트뱅크 호크스 출신');
  assert.equal(applyBrandingText('클리블랜드 가디언즈'), '클리블랜드 가디언즈');
} finally {
  Object.assign(team, original);
  refreshBrandingTextGuard();
}
console.log('clubHistoryNames20261226 ok');
