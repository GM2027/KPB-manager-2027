/** 해외 계약이 끝난 외국인은 지난 진출 선수로 분리되고 마지막 성적이 보관된다 */
import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import type { CareerSave, MlbExportPlayerRecord } from '../../types/kbo';
import { isPastForeignExport } from '../../utils/foreignExports';
import { settleForeignExportContractsInPlace, simulateMlbExportsAndOtherClubNews } from '../franchiseSystems';
import { SeededRng } from '../rng';
import { advanceToNextSeason } from '../transactions';

const c = createNewCareer({ teamId: 'LG', gmName: '해외', seed: 1230, skipPreGameEditor: true });
const S = c.season;
const rec = (
  id: string,
  seasonExported: number,
  contractYears: number,
  over: Partial<MlbExportPlayerRecord> = {}
): MlbExportPlayerRecord => ({
  id,
  permanentId: id,
  playerName: `가상외인${id}`,
  fromKboTeamId: 'LG',
  position: 'LF',
  role: '타자',
  mlbTeam: 'Colorado Summits',
  seasonExported,
  contractYears,
  guaranteedUsdMillions: 2,
  status: '메이저리그 주전',
  latestStatLine: `기록${id}`,
  lastUpdatedDate: `${S}-04-01`,
  mlbGames: 50,
  mlbHR: 7,
  exportRoute: '외국인역수출',
  targetLeague: 'MLB',
  ...over,
});

// 1년 계약은 그 시즌까지, 2년 계약은 다음 시즌까지 현역
assert.equal(isPastForeignExport(rec('A', S, 1), S), false);
assert.equal(isPastForeignExport(rec('A', S, 1), S + 1), true);
assert.equal(isPastForeignExport(rec('A', S, 2), S + 1), false);
assert.equal(isPastForeignExport(rec('A', S, 2, { exportRoute: '아시아쿼터역수출' }), S + 2), true);
assert.equal(isPastForeignExport(rec('A', S - 9, 1, { exportRoute: '포스팅' }), S), false, '한국인 진출 선수는 대상 아님');

c.mlbExports = [rec('past', S - 3, 1), rec('last', S, 1), rec('stay', S, 2), ...(c.mlbExports ?? [])];
const get = (x: CareerSave, id: string) => x.mlbExports!.find((e) => e.id === id)!;

// 시즌 중 갱신: 지난 선수는 그대로, 현역은 갱신
c.newsFeed = [];
const past = structuredClone(get(c, 'past'));
for (let round = 1; round <= 40; round++) {
  c.currentSeriesIndex = round;
  simulateMlbExportsAndOtherClubNews(c, new SeededRng(round), `${S}-06-01`, []);
}
assert.deepEqual(get(c, 'past'), past);
assert.notEqual(get(c, 'stay').latestStatLine, '기록stay');
assert.ok(c.newsFeed.some((n) => n.headline.includes('진출 소식')));
assert.ok(!c.newsFeed.some((n) => n.headline.includes('가상외인past')));

// 시즌 전환: 계약이 끝난 선수의 기록은 보관, 남은 선수는 새 시즌 0에서 시작
get(c, 'last').status = 'FA/방출'; // 재계약 대상 아님
const before = structuredClone(get(c, 'last'));
c.phase = 'OFFSEASON';
const n = advanceToNextSeason(c).nextCareer;
assert.equal(n.season, S + 1);
assert.equal(isPastForeignExport(get(n, 'last'), n.season), true);
assert.equal(get(n, 'last').mlbGames, before.mlbGames);
assert.equal(get(n, 'last').latestStatLine, before.latestStatLine);
assert.equal(get(n, 'stay').mlbGames, 0);
assert.ok(get(n, 'past'), '지난 기록은 삭제되지 않음');
// 만료 선수 처리: 활약한 선수는 대부분 재계약(한 번만), 만 36세 이상은 은퇴, 오래전에 끝난 선수는 재계약 없음
const d = createNewCareer({ teamId: 'LG', gmName: '거취', seed: 77, skipPreGameEditor: true });
const vets = Object.values(d.players).filter((p) => p.category === '외국인' && p.rosterTier === '1군').slice(0, 3);
assert.equal(vets.length, 3);
const [old, young, home] = vets;
old.rosterTier = '해외이적';
old.birthYear = S + 1 - 36;
young.rosterTier = '해외이적';
young.birthYear = S + 1 - 28;
home.birthYear = S + 1 - 38;
const key = (p: typeof old) => ({ permanentId: p.permanentId ?? p.id, playerName: p.name });
const stars = Array.from({ length: 40 }, (_, i) => rec(`star${i}`, S, 1, { status: '올스타급 활약' }));
d.mlbExports = [
  rec('old', S, 1, key(old)),
  rec('young', S, 1, { ...key(young), renewedSeason: S }),
  rec('home', S, 1, key(home)),
  rec('long', S - 4, 1, { status: '올스타급 활약' }),
  rec('korean', S, 1, { exportRoute: '포스팅', status: '올스타급 활약' }),
  ...stars,
];
d.newsFeed = [];
settleForeignExportContractsInPlace(d, S + 1, `${S}-12-10`);
assert.equal(get(d, 'old').retiredSeason, S);
assert.equal(isPastForeignExport(get(d, 'old'), S), true);
assert.equal(old.rosterTier, '해외이적');
assert.equal(get(d, 'young').renewedSeason, S, '두 번째 재계약은 없음');
assert.equal(isPastForeignExport(get(d, 'young'), S + 1), true);
assert.equal(get(d, 'home').retiredSeason, undefined, '국내에서 뛰는 선수는 해외 은퇴 처리하지 않음');
assert.equal(get(d, 'long').renewedSeason, undefined);
assert.equal(get(d, 'korean').renewedSeason, undefined);
const kept = d.mlbExports.filter((e) => e.id.startsWith('star') && e.renewedSeason === S + 1);
assert.ok(kept.length >= 28 && kept.length < 40, `재계약 ${kept.length}/40`);
assert.ok(kept.every((e) => e.contractYears === 2 && !isPastForeignExport(e, S + 2) && isPastForeignExport(e, S + 3)));
assert.equal(d.newsFeed.filter((n) => n.headline.startsWith('[해외 진출 외국인 거취]')).length, 1);
const once = JSON.stringify(d.mlbExports);
settleForeignExportContractsInPlace(d, S + 1, `${S}-12-10`);
assert.equal(JSON.stringify(d.mlbExports), once, '다시 불러도 바뀌지 않음');
console.log('pastForeignExports20261230 ok');
