import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  getVirtualTeamPortraitPool,
  resolveVirtualTeamPortraitUrl,
  syncVirtualForeignTeamPortraitsInPlace,
} from '../../data/virtualForeignTeamPortraits';
import { advanceGameDateByDays } from '../calendarEngine';
import {
  AI_DEVELOPMENTAL_ROSTER_LIMIT,
  clearUnsignedTrimmedDevelopmentalPlayersInPlace,
  getClubDevelopmentalCount,
  processAiClubsDevelopmentalRules,
} from '../developmentalEngine';
import { ensureFranchiseState, getTeamRetiredNumbers } from '../franchiseSystems';
import { simulateNextRegularGame } from '../simulator';
import { getForeignScoutMarket, releaseExpiredFaPlayersToMarket, releaseForeignPlayer, signForeignCandidate } from '../transactions';
import type { CareerSave, Player } from '../../types/kbo';

const USER = '한화';
const base = createNewCareer({ teamId: USER, gmName: '테스터', seed: 77, skipPreGameEditor: true });

// 1. 육성선수가 과도하게 쌓인 세이브: AI 구단만 상한까지 정리되고, 신인·군 복무자·우수 유망주는 남음
{
  const c: CareerSave = structuredClone(base);
  c.phase = 'REGULAR_SEASON';
  const template = Object.values(c.players).find((p) => p.rosterTier === '육성' && p.category === '국내')!;
  const add = (teamId: Player['teamId'], i: number, patch: Partial<Player>) => {
    const p: Player = { ...structuredClone(template), id: `dev-${teamId}-${i}`, permanentId: `dev-${teamId}-${i}`, name: `육성${i}`, teamId, rosterTier: '육성', militaryStatus: '군필', age: 25, ability: 50, potential: 60, acquisitionInfo: undefined, rookieInfo: undefined, draftYear: undefined, ...patch };
    c.players[p.id] = p;
  };
  for (const tid of ['KIA', USER] as const) for (let i = 0; i < 90; i++) add(tid, i, {});
  add('KIA', 900, { ability: 64, potential: 85, age: 20 });
  add('KIA', 901, { ability: 40, potential: 45, acquisitionInfo: { type: '드래프트', label: '신인', draftYear: c.season } });
  add('KIA', 902, { ability: 40, potential: 45, militaryStatus: '복무 중' });
  const userBefore = getClubDevelopmentalCount(c, USER);
  const faBefore = Object.values(c.players).filter((p) => p.rosterTier === 'FA').length;

  processAiClubsDevelopmentalRules(c, getTeamRetiredNumbers);
  assert.equal(getClubDevelopmentalCount(c, 'KIA'), AI_DEVELOPMENTAL_ROSTER_LIMIT);
  assert.equal(getClubDevelopmentalCount(c, USER), userBefore, '사용자 구단은 건드리지 않음');
  assert.notEqual(c.players['dev-KIA-900'].rosterTier, 'FA');
  assert.notEqual(c.players['dev-KIA-900'].rosterTier, '제외후보');
  assert.equal(c.players['dev-KIA-901'].rosterTier, '육성');
  assert.equal(c.players['dev-KIA-902'].rosterTier, '육성');
  const faAfter = Object.values(c.players).filter((p) => p.rosterTier === 'FA');
  assert.ok(faAfter.length - faBefore <= 3, `FA 시장에는 구단별 3명까지만 (${faAfter.length - faBefore})`);

  // 새 구단을 못 찾으면 다음 시즌 전환 때 시장에서 내려가 AI 구단으로 되돌아오지 않음
  assert.equal(clearUnsignedTrimmedDevelopmentalPlayersInPlace(c), faAfter.filter((p) => p.id.startsWith('dev-') || p.releaseNote?.includes('정원 정리')).length);
}

// 2. 포스팅 기간에 날짜를 넘겨도 FA 계약이 진행되지 않고, 새 시즌 오프시즌에 들어가면 다시 진행됨
{
  let c: CareerSave = structuredClone(base);
  c.gamesPlayed = c.totalRegularGames;
  c.phase = 'OFFSEASON';
  c.pendingAwardsCeremonySeason = null;
  c.offseasonRolledOverSeason = undefined;
  c.currentDate = `${c.season}-11-12`;
  for (const p of Object.values(c.players)) if (p.rosterTier === 'FA') p.rosterTier = '제외후보';
  c.faReleasedSeason = undefined;
  releaseExpiredFaPlayersToMarket(c, c.currentDate);
  for (const p of Object.values(c.players)
    .filter((x) => x.teamId === USER && x.rosterTier === '1군' && x.category === '국내')
    .sort((a, b) => b.ability - a.ability)
    .slice(0, 3)) {
    p.rosterTier = 'FA';
    p.formerTeamId = USER;
    p.contract = { ...p.contract, status: 'FA', yearsRemaining: 0, endSeason: c.season };
  }
  const faIds = Object.values(c.players).filter((p) => p.rosterTier === 'FA').map((p) => p.id);
  assert.ok(faIds.length > 5, `FA ${faIds.length}`);
  assert.ok(faIds.some((id) => c.players[id].formerTeamId === USER), '우리 구단 FA 포함');

  while (c.currentDate! < `${c.season}-12-31`) c = advanceGameDateByDays(c, 7).nextCareer;
  assert.deepEqual(faIds.filter((id) => c.players[id].rosterTier !== 'FA'), [], '포스팅 기간에는 아무도 계약하지 않음');

  let open: CareerSave = structuredClone(c);
  open.season += 1;
  open.offseasonRolledOverSeason = open.season;
  open.currentDate = `${open.season}-01-05`;
  for (let i = 0; i < 6; i++) open = advanceGameDateByDays(open, 7).nextCareer;
  assert.ok(faIds.some((id) => open.players[id].rosterTier !== 'FA'), '새 시즌 오프시즌에는 FA 시장이 다시 진행됨');
}

// 3. 가상 외국인이 해외로 진출해도 구단에서 쓰던 프로필 사진이 유지되고, 새로 온 선수와 겹치지 않음
{
  const c: CareerSave = structuredClone(base);
  const src = Object.values(c.players).find((p) => p.category === '외국인')!;
  const make = (id: string): Player => {
    const p: Player = { ...structuredClone(src), id: `vfor-${id}`, permanentId: `vfor-${id}`, originType: 'virtual', name: id, teamId: USER, nationality: '미국', rosterTier: '1군', licensedPhotoUrl: undefined, virtualTeamPortrait: undefined };
    c.players[p.id] = p;
    return p;
  };
  const pool = getVirtualTeamPortraitPool(USER, '미국');
  const leaver = make('leaver');
  syncVirtualForeignTeamPortraitsInPlace(c);
  const photo = resolveVirtualTeamPortraitUrl(leaver);
  assert.ok(photo && pool.includes(photo));

  leaver.rosterTier = '해외이적';
  leaver.formerTeamId = USER;
  syncVirtualForeignTeamPortraitsInPlace(c);
  assert.equal(resolveVirtualTeamPortraitUrl(leaver), photo, '해외 진출 뒤에도 같은 사진');
  for (let i = 0; i < pool.length - 1; i++) make(`new${i}`);
  syncVirtualForeignTeamPortraitsInPlace(c);
  for (let i = 0; i < pool.length - 1; i++) {
    const url = resolveVirtualTeamPortraitUrl(c.players[`vfor-new${i}`]);
    assert.ok(url && url !== photo, '새로 온 선수는 다른 사진을 받음');
  }

  // 예전 버전에서 배정이 지워진 선수도 사진이 다시 나옴
  leaver.virtualTeamPortrait = undefined;
  assert.ok(pool.includes(resolveVirtualTeamPortraitUrl(leaver)!));
  // FA·방출 선수는 기존대로 실루엣
  leaver.rosterTier = 'FA';
  assert.equal(resolveVirtualTeamPortraitUrl(leaver), null);
}

// 4. 새로 계약한 외국인·아시아쿼터의 프로필 사진은 계약 시점에 확정되고, 시즌 처리·경기 뒤에도 그대로임
{
  let checked = 0;
  for (const cat of ['외국인', '아시아쿼터'] as const) {
    let c: CareerSave = structuredClone(base);
    c.phase = 'REGULAR_SEASON';
    const old = Object.values(c.players).find((p) => p.teamId === USER && p.category === cat && (p.rosterTier === '1군' || p.rosterTier === '2군'));
    if (old) c = releaseForeignPlayer(c, old.id).nextCareer;
    const before = new Set(Object.keys(c.players));
    const cand = getForeignScoutMarket(c)
      .filter((x) => x.isVirtual && x.category === cat)
      .sort((a, b) => a.suggestedTotalUsd - b.suggestedTotalUsd)[0];
    c = signForeignCandidate(c, cand).nextCareer;
    const id = Object.keys(c.players).find((x) => !before.has(x))!;
    const signed = c.players[id];
    const photo = resolveVirtualTeamPortraitUrl(signed);
    assert.ok(photo, '계약 직후 사진 있음');
    assert.equal(signed.virtualTeamPortrait?.url, photo, '계약 시점에 사진 확정');
    assert.ok(signed.permanentId, '계약 시점에 고유번호 확정');
    const teammates = Object.values(c.players).filter((p) => p.id !== id && p.teamId === USER);
    assert.ok(teammates.every((p) => resolveVirtualTeamPortraitUrl(p) !== photo), '같은 구단 선수와 겹치지 않음');

    const ensured: CareerSave = structuredClone(c);
    ensureFranchiseState(ensured);
    assert.equal(resolveVirtualTeamPortraitUrl(ensured.players[id]), photo, '시즌 처리 뒤에도 같은 사진');
    const played = simulateNextRegularGame(c).nextCareer;
    assert.equal(resolveVirtualTeamPortraitUrl(played.players[id]), photo, '경기 뒤에도 같은 사진');
    checked++;
  }
  assert.equal(checked, 2);
}

console.log('rosterFaHold20261227: ALL PASSED');
