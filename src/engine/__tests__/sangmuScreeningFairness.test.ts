import assert from 'node:assert/strict';
import { createNewCareer } from '../../data/newGameTemplate';
import {
  computeSangmuScreening,
  processMandatorySangmuEnlistments,
  toggleSangmuApplication,
} from '../franchiseSystems';
import { emptyBatterStats, emptyPitcherStats } from '../stats';
import { SeededRng } from '../rng';

// 사용자 제보 시나리오 검증:
// 풀타임 1군 선발(WAR ~4.0)이 전시즌 1군 무출전·전전시즌 6이닝 5실점(WAR -0.2) 2군 투수보다 압도적으로 높은 점수를 받고 안정적으로 합격해야 함
const career = createNewCareer({ teamId: 'LG', gmName: '상무심사검증', seed: 7701 });
career.phase = 'REGULAR_SEASON';
const Y = career.season;

const eligiblePitchers = Object.values(career.players).filter(
  (p) =>
    p.teamId === 'LG' &&
    p.role === '투수' &&
    p.category === '국내' &&
    p.militaryStatus === '미필' &&
    p.age <= 27 &&
    !p.overseasTrainingLocation &&
    ['1군', '2군', '육성'].includes(p.rosterTier)
);
assert.ok(eligiblePitchers.length >= 2, 'Need at least 2 eligible LG pitchers');

const aceStarter = eligiblePitchers[0];
const futuresPitcher = eligiblePitchers[1];

// 1) 1차 선발(시즌 종료 직후 스냅샷 기준): 1군 풀타임 선발 vs 2군 전용 + 전전시즌 6이닝 5실점 투수
aceStarter.injury = null;
aceStarter.age = 24;
aceStarter.ability = 78;
aceStarter.potential = 82;
aceStarter.rosterTier = '1군';
aceStarter.stats = {
  ...emptyPitcherStats(false),
  G: 28,
  GS: 28,
  outs: 480, // 160.0 IP
  ER: 60, // ERA 3.38 (~WAR 4.1)
  R: 64,
  W: 12,
  L: 6,
  SO: 138,
  BB: 42,
  H: 142,
  HR: 11,
};
aceStarter.futuresStats = undefined;

futuresPitcher.injury = null;
futuresPitcher.age = 24;
futuresPitcher.ability = 62;
futuresPitcher.potential = 70;
futuresPitcher.rosterTier = '2군';
futuresPitcher.stats = emptyPitcherStats(false); // 전시즌 1군 출장 0
futuresPitcher.historicalSeasons = [
  {
    season: Y - 1, // 전전시즌(현재 스냅샷 Y 대비 1시즌 전) 6이닝 5실점 WAR -0.2
    G: 5,
    IP: '6.0',
    ER: 5,
    ERA: 7.5,
    SO: 4,
    W: 0,
    L: 1,
  },
];
// 2군에서 매우 좋은 ERA 1.95 (60이닝)을 기록했다고 가정
futuresPitcher.futuresStats = {
  G: 14,
  AB: 0,
  H: 0,
  HR: 0,
  RBI: 0,
  outs: 180,
  ER: 13,
  SO: 58,
  W: 6,
  L: 1,
};

const aceScoreR1 = computeSangmuScreening(aceStarter, { currentSeason: Y });
const futScoreR1 = computeSangmuScreening(futuresPitcher, { currentSeason: Y });
assert.ok(
  aceScoreR1.score >= 85 && aceScoreR1.score - futScoreR1.score >= 25,
  `1군 풀타임 선발(${aceScoreR1.score})은 2군/소표본 부진 투수(${futScoreR1.score})를 최소 25점 이상 앞서야 함`
);

// 2) 2차 선발(이듬해 5월 입대): 당해 4월 소표본이더라도 직전 시즌(historicalSeasons) 1군 4.0 WAR 기록 반영
const r2Career = structuredClone(career);
r2Career.season = Y + 1;
r2Career.currentDate = `${Y + 1}-03-28`;
const aceR2 = r2Career.players[aceStarter.id];
const futR2 = r2Career.players[futuresPitcher.id];

aceR2.stats = {
  ...emptyPitcherStats(false),
  G: 3,
  GS: 3,
  outs: 48, // 4월 16이닝 살짝 부진 ERA 4.50
  ER: 8,
  SO: 14,
  W: 1,
  L: 1,
};
aceR2.historicalSeasons = [
  {
    season: Y,
    G: 28,
    IP: '160.0',
    ER: 60,
    ERA: 3.38,
    W: 12,
    L: 6,
    SO: 138,
  },
];
futR2.stats = emptyPitcherStats(false);
futR2.historicalSeasons = [
  {
    season: Y - 1, // 전전시즌 6이닝 5실점
    G: 5,
    IP: '6.0',
    ER: 5,
    ERA: 7.5,
    SO: 4,
    W: 0,
    L: 1,
  },
];
futR2.futuresStats = {
  G: 5,
  AB: 0,
  H: 0,
  HR: 0,
  RBI: 0,
  outs: 75, // 4월 2군 25이닝 ERA 1.80
  ER: 5,
  SO: 25,
  W: 3,
  L: 0,
};

const aceScoreR2 = computeSangmuScreening(aceR2, { currentSeason: Y + 1 });
const futScoreR2 = computeSangmuScreening(futR2, { currentSeason: Y + 1 });
assert.ok(
  aceScoreR2.score >= 80 && aceScoreR2.score - futScoreR2.score >= 22,
  `2차 선발에서도 직전시즌 1군 4.0 WAR 선발(${aceScoreR2.score})이 2군 4월 호투 투수(${futScoreR2.score})를 압도해야 함`
);

// 3) 1군 건강한 풀타임 선발이 체력검정 무작위 탈락 없이 20개 시드 전원 최종 합격 검증
for (let seed = 1; seed <= 20; seed++) {
  let sim = structuredClone(r2Career);
  sim = toggleSangmuApplication(sim, aceStarter.id).nextCareer;
  sim = toggleSangmuApplication(sim, futuresPitcher.id).nextCareer;
  processMandatorySangmuEnlistments(sim, new SeededRng(seed * 97), `${Y + 1}-05-05`, undefined, { round: 2 });
  const aceRes = sim.lastSangmuSelectionReport!.applicants?.find((a) => a.playerId === aceStarter.id);
  assert.equal(
    aceRes?.result,
    '최종 합격',
    `seed=${seed}: 건강한 1군 4.0 WAR 풀타임 선발은 항상 최종 합격해야 함 (got ${aceRes?.result}: ${aceRes?.reason})`
  );
}

// 4) 야수도 1군 풀타임 주전이 2군 폭격기를 압도하는지 검증
const eligibleBatters = Object.values(career.players).filter(
  (p) =>
    p.teamId === 'LG' &&
    p.role === '타자' &&
    p.category === '국내' &&
    p.militaryStatus === '미필' &&
    p.age <= 27
);
if (eligibleBatters.length >= 2) {
  const starBat = structuredClone(eligibleBatters[0]);
  starBat.ability = 77;
  starBat.potential = 81;
  starBat.stats = {
    ...emptyBatterStats(false),
    G: 132,
    PA: 510,
    AB: 450,
    H: 135, // .300
    B2: 26,
    B3: 2,
    HR: 18,
    BB: 52,
    HBP: 4,
    SF: 4,
    TB: 219, // SLG .487, OBP .375, OPS .862
    RBI: 76,
    R: 72,
  };
  starBat.futuresStats = undefined;

  const futBat = structuredClone(eligibleBatters[1]);
  futBat.ability = 63;
  futBat.potential = 74;
  futBat.stats = emptyBatterStats(false);
  futBat.historicalSeasons = [];
  futBat.futuresStats = {
    G: 72,
    AB: 240,
    H: 88, // .367
    B2: 18,
    B3: 2,
    HR: 12,
    BB: 32,
    RBI: 55,
    outs: 0,
    ER: 0,
    SO: 30,
    W: 0,
    L: 0,
  };
  const starBatSc = computeSangmuScreening(starBat, { currentSeason: Y });
  const futBatSc = computeSangmuScreening(futBat, { currentSeason: Y });
  assert.ok(
    starBatSc.score >= 85 && starBatSc.score - futBatSc.score >= 25,
    `1군 주전 타자(${starBatSc.score})는 2군 전용 타자(${futBatSc.score})를 크게 앞서야 함`
  );
}

console.log(
  `sangmuScreeningFairness: passed (R1 ace=${aceScoreR1.score} vs fut=${futScoreR1.score}, R2 ace=${aceScoreR2.score} vs fut=${futScoreR2.score})`
);
