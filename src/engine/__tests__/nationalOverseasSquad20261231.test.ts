/** 국가대표 해외파: 3명 제한 없이 포지션 경쟁으로 정식 명단에 포함되고 대회 전력에 반영 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import { runNationalTeamTournament, settleFinishedNationalTournamentsInPlace } from '../franchiseSystems';
import type { CareerSave, OverseasPlayerRecord } from '../../types/kbo';

const base = createNewCareer({ teamId: 'LG', gmName: '테스터', seed: 1231, skipPreGameEditor: true });
base.phase = 'REGULAR_SEASON';
const template = base.amateurAndOverseas!.overseasPlayers[0];
const abroad = (n: number, over: Partial<OverseasPlayerRecord>): OverseasPlayerRecord => ({
  ...structuredClone(template),
  permanentId: `TEST-OVS-${n}`,
  name: `해외선수${n}`,
  sourceKboPlayerId: undefined,
  clubName: `해외구단${n}`,
  league: 'MLB',
  status: '현역',
  age: 25,
  role: '타자',
  position: 'SS',
  ability: 90,
  potential: 90,
  militaryStatus: '군필',
  ...over,
});
const call = (list: OverseasPlayerRecord[], season = 2027) => {
  const c: CareerSave = structuredClone(base);
  c.season = season;
  // 기본 해외파는 은퇴 처리 (목록에서 빼면 불러올 때 다시 채워짐)
  c.amateurAndOverseas!.overseasPlayers = [...structuredClone(list), ...c.amateurAndOverseas!.overseasPlayers.map((o) => ({ ...o, status: '은퇴' as const }))];
  const after = runNationalTeamTournament(c).nextCareer;
  return { after, ev: after.nationalTeamEvents![0] };
};

// 1. 포지션이 다른 정상급 해외파 6명은 모두 선발, 총인원은 정원(28명) 그대로
{
  const six = [
    abroad(1, { position: 'SS' }), abroad(2, { position: 'CF' }), abroad(3, { position: 'C' }), abroad(4, { position: '1B' }),
    abroad(5, { role: '투수', position: 'SP' }), abroad(6, { role: '투수', position: 'RP' }),
  ];
  const { ev } = call(six);
  const picked = ev.overseasPlayers!;
  assert.deepEqual(picked.map((o) => o.id).sort(), six.map((o) => o.permanentId).sort());
  assert.equal(ev.selectedPlayers.length + picked.length, 28);
  assert.ok(ev.rosterBreakdownSummary!.includes('총 28명'));
  assert.deepEqual(
    ['SS', 'CF', 'C', '1B', 'SP', 'RP'].map((pos) => picked.find((o) => o.position === pos)!.rosterGroup),
    ['내야수', '외야수', '포수', '내야수', '선발투수', '불펜투수']
  );
  assert.ok(ev.selectedPlayers.every((s) => !s.playerId.startsWith('TEST-OVS-')), '국내 명단에는 국내 선수만');
}

// 2. 포지션 정원을 넘겨 뽑지 않고, 국내 선수보다 못하면 탈락, 재활·방출·복무 중·74 미만은 제외
{
  const catchers = [1, 2, 3, 4, 5].map((n) => abroad(n, { position: 'C' }));
  assert.equal(call(catchers).ev.overseasPlayers!.length, 2, '포수 정원 2명');
  assert.equal(call([abroad(1, { ability: 74, league: 'AA' })]).ev.overseasPlayers!.length, 0, '국내 유격수보다 낮으면 탈락');
  const out = [
    abroad(1, { status: '재활경기' }), abroad(2, { status: '방출대기', league: 'FA/방출' }),
    abroad(3, { militaryStatus: '복무중' }), abroad(4, { ability: 73 }),
  ];
  assert.equal(call(out).ev.overseasPlayers!.length, 0);
}

// 3. 해외파 전력이 대회 성적에 반영 (같은 난수에서 비교)
{
  const rank = ['조별리그 탈락', '4강 진출', '동메달', '준우승', '우승'];
  const positions = ['SS', '2B', '3B', '1B', 'CF', 'LF', 'RF', 'C'] as const;
  const strong = [
    ...positions.map((position, i) => abroad(i + 1, { position, ability: 99 })),
    ...[1, 2, 3, 4, 5, 6].map((i) => abroad(10 + i, { role: '투수', position: 'SP', ability: 99 })),
  ];
  const a = call(strong).after;
  const b = call([]).after;
  assert.equal(a.nationalTeamEvents![0].overseasPlayers!.length, 14);
  let better = 0;
  for (let i = 0; i < 40; i++) {
    const [x, y] = [a, b].map((src) => {
      const c = structuredClone(src);
      c.rngState = 1000 + i * 7919;
      settleFinishedNationalTournamentsInPlace(c, '2027-11-30', { afterSeason: true });
      return c.nationalTeamEvents![0];
    });
    assert.ok(rank.indexOf(x.resultTitle) >= rank.indexOf(y.resultTitle), `${x.resultTitle} < ${y.resultTitle}`);
    if (x.resultTitle !== y.resultTitle) better++;
    assert.match(x.mvpName, /해외선수\d+ \(해외구단\d+\)/);
  }
  assert.ok(better >= 5, `성적이 나아진 횟수 ${better}/40`);
}

// 4. 올림픽 메달이면 정식 명단에 든 미필 해외파도 병역 특례
{
  const { after, ev } = call([abroad(1, { militaryStatus: '미필' })], 2028);
  assert.ok(ev.tournamentName.includes('올림픽'));
  assert.equal(ev.selectedPlayers.length + ev.overseasPlayers!.length, 24);
  assert.equal(ev.overseasPlayers!.length, 1);
  let granted = false;
  for (let i = 0; i < 20 && !granted; i++) {
    const c = structuredClone(after);
    c.rngState = 1 + i * 7919;
    settleFinishedNationalTournamentsInPlace(c, '2028-08-01', { afterSeason: true });
    granted = Boolean(c.nationalTeamEvents![0].militaryExemptionGranted);
    assert.equal(c.amateurAndOverseas!.overseasPlayers.find((o) => o.permanentId === 'TEST-OVS-1')!.militaryStatus, granted ? '면제' : '미필');
  }
  assert.ok(granted);
}

// 5. WBC·프리미어12 우승은 드물게 (예전에는 두 대회 모두 약 40%)
{
  const winRate = (season: number) => {
    const { after, ev } = call([], season);
    let wins = 0;
    for (let i = 0; i < 300; i++) {
      const c = structuredClone({ ...after, players: Object.fromEntries(ev.selectedPlayers.map((s) => [s.playerId, after.players[s.playerId]])), newsFeed: [] });
      c.rngState = 77 + i * 7919;
      settleFinishedNationalTournamentsInPlace(c, `${season}-11-30`, { afterSeason: true });
      if (c.nationalTeamEvents![0].resultTitle === '우승') wins++;
    }
    return { name: ev.tournamentName, rate: wins / 300 };
  };
  const wbc = winRate(2030);
  const p12 = winRate(2027);
  assert.ok(wbc.name.includes('WBC') && p12.name.includes('프리미어12'));
  assert.ok(wbc.rate >= 0.02 && wbc.rate <= 0.2, `WBC ${wbc.rate}`);
  assert.ok(p12.rate >= 0.08 && p12.rate <= 0.32, `프리미어12 ${p12.rate}`);
  assert.ok(wbc.rate < p12.rate);
}

console.log('nationalOverseasSquad20261231: ALL PASSED');
