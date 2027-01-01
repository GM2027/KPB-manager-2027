/** 한국시리즈 우승 세레머니 · 축포 · 경기 종료·우승 그래픽 (-15): 표시 전용 점검 */
import assert from 'node:assert';
import fs from 'node:fs';
import { buildLive3DSnapshot, clinchesKoreanSeries } from '../../live3d/snapshot';
import { championScene, finalScene } from '../../live3d/broadcast/scenes';
import { CEREMONY, LIFTERS, PLAYER_COUNT, STAGE, playerSpot, trophyAt } from '../../live3d/broadcast/ceremonyPlan';
import { direct, situationOf } from '../../live3d/broadcast/director';
import { championTitleMs } from '../../live3d/ChampionTitle';
import { finalNote, finalSlateMs } from '../../live3d/FinalSlate';
import { TEAM_FIREWORKS, championColors, fireworkColors } from '../../live3d/teamPalette';
import { KBO_TEAMS, STANDARD_TEAM_IDS } from '../../data/kboTeams';
import { createNewCareer } from '../../data/newGameTemplate';
import { prepareLiveUserGame } from '../simulator';
import { LiveBaseballGame } from '../liveGameEngine';

let n = 0;
const t = (name: string, fn: () => void) => {
  fn();
  n++;
  console.log('  ✓ ' + name);
};

const career = createNewCareer({ teamId: 'LG', gmName: 't', seed: 5, skipPreGameEditor: true });
career.phase = 'REGULAR_SEASON';
const pr = prepareLiveUserGame(career)!;
pr.input.isPostseason = true;
const g = new LiveBaseballGame(pr.input, career.playerTeamId, 3);
g.autoManageUser = true;
for (let i = 0; i < 9000 && !g.isFinal; i++) g.advance();
assert.ok(g.isFinal && g.homeRuns !== g.awayRuns);
const winner = g.homeRuns > g.awayRuns ? g.homeTeam : g.awayTeam;
const loser = winner === g.homeTeam ? g.awayTeam : g.homeTeam;
const ctx = { stadiumName: pr.ctx.stadiumName, date: '2027-11-01' };
const live = g.input.career;
const series = (round: string, winnerWins: number, loserWins: number) => {
  live.postseason = {
    ...(live.postseason ?? {}),
    currentSeries: { round, higherSeedTeam: winner, lowerSeedTeam: loser, higherWins: winnerWins, lowerWins: loserWins, winsRequiredHigher: 4, winsRequiredLower: 4, winnerTeam: null, games: [] },
  } as unknown as typeof live.postseason;
};

t('우승이 확정되는 한국시리즈 경기에서만 세레머니', () => {
  series('KOREAN_SERIES', 3, 2);
  assert.equal(clinchesKoreanSeries(live, winner), true);
  assert.equal(clinchesKoreanSeries(live, loser), false, '진 팀은 2승이라 이겨도 우승이 아님');
  series('KOREAN_SERIES', 2, 3);
  assert.equal(clinchesKoreanSeries(live, winner), false, '3승째');
  assert.equal(buildLive3DSnapshot(g, ctx).champion, undefined);
  assert.equal(championScene(buildLive3DSnapshot(g, ctx)), null);
  series('PLAYOFF', 3, 0);
  assert.equal(clinchesKoreanSeries(live, winner), false, '플레이오프');
  assert.equal(clinchesKoreanSeries(undefined, winner), false);
});

series('KOREAN_SERIES', 3, 2);
const before = JSON.stringify([g.homeRuns, g.awayRuns, live.postseason]);
const snap = buildLive3DSnapshot(g, ctx);
const script = championScene(snap)!;

t('시리즈 전적은 이번 승리까지 더해 4승 2패, 선수는 겹치지 않음', () => {
  const c = snap.champion!;
  assert.equal(c.team.teamId, winner);
  assert.deepEqual([c.wins, c.losses], [4, 2]);
  assert.equal(new Set(c.players.map((p) => p.id)).size, c.players.length);
  assert.ok(c.players.every((p) => career.players[p.id]?.teamId === winner || live.players[p.id]?.teamId === winner));
  if (c.captain) assert.equal(c.captain, c.players[0].name);
});

t('장면을 만들어도 점수·시리즈 저장값은 그대로', () => {
  assert.equal(JSON.stringify([g.homeRuns, g.awayRuns, live.postseason]), before);
  assert.equal(script.summary.outcome, 'scene:champion');
});

t('트로피는 세 사람이 들고, 깃발 든 사람은 없음', () => {
  assert.equal(script.cast!.length, PLAYER_COUNT);
  assert.deepEqual(script.cast!.filter((c) => c.prop === 'trophy').map((c) => c.actorId), [...LIFTERS]);
  assert.ok(script.cast!.every((c) => ['trophy', 'bottle', 'medal'].includes(c.prop as string)));
  assert.ok(trophyAt(CEREMONY.lift1)[1] > trophyAt(1)[1] + 0.8, '머리 위로 올라감');
  for (let i = 0; i < PLAYER_COUNT; i++) {
    const { pos } = playerSpot(i);
    assert.ok(pos.every(Number.isFinite) && pos[2] > STAGE.arch.z, `자리 ${i}`);
  }
});

t('카메라: 전체 → 트로피 → 옆 → 전경 (빨리 감기에서도)', () => {
  for (const rate of [1, 2, 4, 8] as const) {
    const shots = direct(script, situationOf(snap), { rate, autoCut: true, special: true }).map((q) => q.shot);
    for (const s of ['ceremony', 'trophy', 'ceremony_crane']) assert.ok(shots.includes(s as never), `${rate}x ${s}`);
  }
});

t('축포는 여섯 번 이어지고 트로피를 든 뒤에 시작', () => {
  const boom = script.sounds.filter((s) => s.cue === 'fireworks').map((s) => s.t);
  assert.equal(boom.length, 6);
  assert.ok(boom[0] > CEREMONY.lift1 && boom[5] - boom[0] > 14 && boom[5] < script.duration);
});

t('구단 고유색: 열 구단의 주 색이 모두 다르고, 대표색을 바꾸면 바꾼 색을 따름', () => {
  const looks = STANDARD_TEAM_IDS.map((id) => ({ teamId: id, primary: KBO_TEAMS[id].primaryColor, secondary: KBO_TEAMS[id].secondaryColor }));
  for (const l of looks) assert.equal(TEAM_FIREWORKS[l.teamId][0].toLowerCase(), l.primary.toLowerCase(), l.teamId);
  assert.equal(new Set(looks.map((l) => fireworkColors(l).join())).size, 10);
  // 우승 그래픽은 대표색 그대로 (남색 구단은 남색)
  for (const l of looks) assert.equal(championColors(l).accent.toLowerCase(), l.primary.toLowerCase(), l.teamId);
  const a = fireworkColors({ teamId: 'LG', primary: '#00aa55', secondary: '#111111' });
  assert.notDeepEqual(a, fireworkColors(looks.find((l) => l.teamId === 'LG')!));
});

t('경기 종료 그래픽: 한마디와 표시 시간', () => {
  const f = finalScene(snap).caption;
  assert.equal(f.length, 1);
  assert.equal(f[0].final, true);
  const base = { ...snap, inning: 9, awayHits: 5, homeHits: 6 };
  const side = (away: number, home: number, x: object = {}) => finalNote({ ...base, awayRuns: away, homeRuns: home, ...x });
  assert.equal(side(3, 3, { half: 'bottom', inning: 12 }), '무승부');
  assert.equal(side(3, 4, { half: 'bottom' }), `${snap.home.shortName} 끝내기 승리`);
  assert.equal(side(3, 4, { half: 'top' }), null);
  assert.equal(side(5, 4, { half: 'bottom', inning: 11 }), '연장 11회');
  assert.equal(side(0, 4, { half: 'top', awayHits: 0 }), `${snap.home.shortName} 노히트노런`);
  assert.ok(finalSlateMs(1) > finalSlateMs(4) && championTitleMs('win', 1) > championTitleMs('win', 8));
});

t('우승 자막 두 개는 전용 그래픽으로 · 그림 파일이 있음', () => {
  assert.deepEqual(script.caption.map((c) => c.champion?.kind), ['award', 'win']);
  assert.equal(script.caption[1].champion!.opponent, (winner === snap.home.teamId ? snap.away : snap.home).shortName);
  for (const f of ['ceremony/arch.jpg', 'ceremony/stage_top.jpg', 'ceremony/stage_front.jpg', 'models/trophy.glb']) assert.ok(fs.existsSync(`public/live3d/${f}`), f);
});

t('결과 창은 우승 세레머니가 끝난 뒤에 · 세레머니는 배속으로 넘기지 않음 (2027.01.01-3)', () => {
  const view = fs.readFileSync('src/components/LiveGameView.tsx', 'utf8');
  const stage = fs.readFileSync('src/live3d/Live3DStage.tsx', 'utf8');
  assert.ok(view.includes('{!holding && !ceremonyOn && renderFinal()}'));
  assert.ok(view.includes('onCeremonyEnd={() => setCeremonyDone(true)}') && view.includes('live-skip-ceremony-btn'));
  assert.ok(stage.includes('cbRef.current.onCeremonyEnd?.()') && stage.includes('sc.ceremony ? Math.min(1, st.rate) : st.rate'));
});

console.log(`championCeremony20261229: ${n} passed`);
