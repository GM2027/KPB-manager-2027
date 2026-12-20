import assert from 'node:assert/strict';
import {
  buildRetiredNumberCeremonyData,
  consumeRetiredCeremonyPlayed,
  getRetiredCeremonyClubTheme,
  markRetiredCeremonyPlayed,
} from '../retiredNumberCeremonyData';
import { CareerSave, Player, TeamId } from '../../types/kbo';

function createMockCareer(players: Record<string, Player> = {}): CareerSave {
  return {
    season: 2032,
    playerTeamId: '한화',
    players,
    awardsHistory: [
      {
        season: 2028,
        mvp: {
          category: 'MVP',
          playerId: 'p-batter',
          playerName: '김태균',
          teamId: '한화',
          statSummary: '.338 34HR',
        },
        koreanSeriesMvp: {
          category: 'KS MVP',
          playerId: 'p-batter',
          playerName: '김태균',
          teamId: '한화',
          statSummary: '4할 2홈런',
        },
        rookieOfTheYear: null,
        goldenGloves: [
          {
            category: '1B',
            playerId: 'p-batter',
            playerName: '김태균',
            teamId: '한화',
            statSummary: '1루수 GG',
          },
        ],
        defenseAwards: [],
        battingTitles: [],
        pitchingTitles: [],
      },
    ],
    championHistory: [
      {
        season: 2028,
        championTeamId: '한화',
        runnerUpTeamId: '삼성',
        seriesScore: '4-2',
        ksMvpName: '김태균',
        ksMvpSummary: '타율 .410',
        rewardCashBillion: 20,
      },
      {
        season: 2030,
        championTeamId: '한화',
        runnerUpTeamId: 'LG',
        seriesScore: '4-1',
        ksMvpName: '류현준',
        ksMvpSummary: '2승 ERA 1.12',
        rewardCashBillion: 20,
      },
    ],
    leagueHistory: {
      retiredNumbers: [
        { teamId: '한화', number: 21, playerName: '송진우', position: 'SP', retiredSeason: 2009, careerSummary: '통산 210승' },
        { teamId: '한화', number: 23, playerName: '정민철', position: 'SP', retiredSeason: 2009, careerSummary: '통산 161승' },
        { teamId: '한화', number: 35, playerName: '장종훈', position: '1B', retiredSeason: 2005, careerSummary: '통산 340홈런' },
        { teamId: '한화', number: 52, playerName: '김태균', position: '1B', retiredSeason: 2021, careerSummary: '통산 2209안타' },
      ],
      hallOfFame: [],
      trophies: [],
      clubRecords: [],
    },
    expansion: {
      profile: {
        franchiseId: 'exp-1',
        teamId: '신생',
        name: '울산 돌핀스',
        shortName: '돌핀스',
        city: '울산',
        stadiumName: '울산 문수구장',
        primaryColor: '#0E7490',
        secondaryColor: '#F59E0B',
        accentColor: '#38BDF8',
        assets: {} as any,
      } as any,
    } as any,
  } as unknown as CareerSave;
}

// 1. 10개 구단 + 사용자 창단 구단 테마 색상 자동 적용 검증
const clubs10: TeamId[] = ['한화', '삼성', 'KIA', 'LG', '두산', '롯데', 'SSG', 'KT', 'NC', '키움'];
for (const tid of clubs10) {
  const theme = getRetiredCeremonyClubTheme(tid);
  assert.ok(theme.primary.startsWith('#'), `${tid} primary hex`);
  assert.ok(theme.secondary.startsWith('#'), `${tid} secondary hex`);
  assert.equal(theme.gold, '#E5C374', 'champagne gold consistency');
}
const mockCareer = createMockCareer();
const expTheme = getRetiredCeremonyClubTheme('신생', mockCareer);
assert.equal(expTheme.primary, '#0E7490');
assert.equal(expTheme.secondary, '#F59E0B');
const expCeremony = buildRetiredNumberCeremonyData(mockCareer, {
  teamId: '신생',
  uniformNumber: 7,
  playerName: '창단전설',
  position: 'SS',
  retiredSeason: 2032,
});
assert.equal(expCeremony.clubName, '울산 돌핀스');
assert.equal(expCeremony.clubShortName, '돌핀스');

// 2. 타자 실제 누적 기록 + 수상 + 우승 + 중복 방지 + 기존 영구결번 명판 필터링 검증
const batterPlayer = {
  id: 'p-batter',
  name: '김태균',
  teamId: '한화',
  role: '타자',
  position: '1B',
  uniformNumber: 52,
  serviceYears: 14,
  clubTenureSeasons: 14,
  careerStats: { seasons: 14, G: 2015, AB: 6900, H: 2209, HR: 311, RBI: 1358, R: 1024, BB: 1141, SB: 28 },
  stats: { G: 120, PA: 490, AB: 420, H: 135, HR: 18, RBI: 82 }, // 이미 historicalSeasons에 포함된 경우 중복 합산 금지
  historicalSeasons: [
    { season: 2018, team: '한화', G: 130, PA: 510, H: 160, HR: 22 },
    { season: 2031, team: '한화', G: 120, PA: 490, H: 135, HR: 18 },
  ],
  careerTeamHistory: [{ teamId: '한화', teamLabel: '한화', fromSeason: 2018, toSeason: 2031 }],
} as unknown as Player;

const careerWithBatter = createMockCareer({ 'p-batter': batterPlayer });
const batterCeremony = buildRetiredNumberCeremonyData(careerWithBatter, {
  teamId: '한화',
  uniformNumber: 52,
  playerName: '김태균',
  position: '1B',
  retiredSeason: 2032,
  playerId: 'p-batter',
});

assert.equal(batterCeremony.isPitcher, false);
assert.equal(batterCeremony.careerStats.length, 5);
assert.equal(batterCeremony.careerStats[0].value, '2,015G');
assert.equal(batterCeremony.careerStats[1].value, '.320');
assert.equal(batterCeremony.careerStats[2].value, '2,209');
assert.equal(batterCeremony.careerStats[3].value, '311');
assert.equal(batterCeremony.careerStats[4].value, '1,358');
assert.equal(batterCeremony.mvpCount, 1);
assert.equal(batterCeremony.ksMvpCount, 1);
assert.equal(batterCeremony.goldenGloveCount, 1);
assert.equal(batterCeremony.championshipCount, 2);
assert.equal(batterCeremony.activePeriodLabel, '2018 – 2032');
// 신규 영구결번 #52는 기존 영구결번 명판 목록에서 제외되어야 함
assert.equal(batterCeremony.existingRetiredPlaques.some((p) => p.number === 52), false);
assert.equal(batterCeremony.existingRetiredPlaques.length, 3);

// 3. 투수 실제 누적 기록 검증 (아카이브 미반영 현재 시즌은 1회만 합산)
const pitcherPlayer = {
  id: 'p-pitcher',
  name: '류현준',
  teamId: '한화',
  role: '투수',
  position: 'SP',
  uniformNumber: 99,
  serviceYears: 12,
  clubTenureSeasons: 12,
  careerStats: { seasons: 11, G: 260, outs: 5040, W: 132, L: 65, SV: 1, HLD: 2, SO: 1620, ER: 520, BB: 380, H: 1450 },
  stats: { G: 25, outs: 450, W: 13, L: 6, SV: 0, SO: 140, ER: 40 },
  historicalSeasons: [{ season: 2024, team: '한화', G: 28, W: 14, SO: 155, ER: 48 }],
} as unknown as Player;

const careerWithPitcher = createMockCareer({ 'p-pitcher': pitcherPlayer });
const pitcherCeremony = buildRetiredNumberCeremonyData(careerWithPitcher, {
  teamId: '한화',
  uniformNumber: 99,
  playerName: '류현준',
  position: 'SP',
  retiredSeason: 2032,
  playerId: 'p-pitcher',
});

assert.equal(pitcherCeremony.isPitcher, true);
assert.equal(pitcherCeremony.careerStats.length, 5);
assert.equal(pitcherCeremony.careerStats[0].value, '285G');
assert.equal(pitcherCeremony.careerStats[1].value, '145승');
assert.equal(pitcherCeremony.careerStats[2].value, '2.75');
assert.equal(pitcherCeremony.careerStats[3].value, '1,760K');
assert.equal(pitcherCeremony.careerStats[4].value, '1SV');

// 4. 단장 승인 후 Dashboard 중복 재생 방지 토큰 1회 소비 검증
markRetiredCeremonyPlayed('한화', 99, 2032);
assert.equal(consumeRetiredCeremonyPlayed('한화', 99, 2032), true);
assert.equal(consumeRetiredCeremonyPlayed('한화', 99, 2032), false);

console.log('retiredNumberCeremonyData.test.ts: ALL PASSED');
