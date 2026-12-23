import { advanceCampDevelopmentInPlace } from './playerDevelopmentEngine';
import { cloneCareerState } from './cloneCareerState';
import { getActiveTeamIds, KBO_TEAMS, NPB_CLUBS } from '../data/kboTeams';
import {
  CareerSave,
  Player,
  SecondSpringCampLocation,
  SpringCampEventLog,
  SpringCampFocusProgram,
  SpringCampMatchBoxReport,
  SpringCampMvpEntry,
  SpringCampPositionBattle,
  SpringCampPracticeMatch,
  SpringCampState,
  StoveLeagueProgramId,
  TeamId,
} from '../types/kbo';
import { pushNews } from './franchiseSystems';
import { isMilitaryServing } from './militaryEngine';
import { evolvePlayerOotpSubRatingsInPlace } from './ootpRatingsEngine';
import { SeededRng } from './rng';
import { computeSalaryCapSummary } from './salaryCapEngine';

export const MAX_STOVE_LEAGUE_PROGRAMS_PER_SEASON = 2;

export interface StoveLeagueProgramMeta {
  id: StoveLeagueProgramId;
  monthLabel: string;
  title: string;
  costBillion: number;
  badge: string;
  desc: string;
  effectSummary: string;
}

export const STOVE_LEAGUE_PROGRAMS: StoveLeagueProgramMeta[] = [
  {
    id: 'FINISH_CAMP',
    monthLabel: '11월',
    title: '마무리캠프 집중 육성',
    costBillion: 1.2,
    badge: '유망주 성장',
    desc: '시즌 종료 직후 24세 이하 저연차 유망주 중심으로 강도 높은 기본기·체력·기량 특훈을 진행합니다.',
    effectSummary: '24세 이하 유망주 최대 3명 OVR +1 및 세부 잠재력 다듬기',
  },
  {
    id: 'DRIVELINE_LAB',
    monthLabel: '12월',
    title: '비시즌 드라이브라인 · 바이오메카닉스 파견',
    costBillion: 2.0,
    badge: '구속·장타',
    desc: '핵심 투수·타자 2명을 해외 첨단 데이터 트레이닝 랩에 파견해 구속·구위 또는 배트스피드를 끌어올립니다.',
    effectSummary: '28세 이하 핵심 자원 2명 투구 구위/구속(+1km/h) 또는 타격 파워·컨택 강화',
  },
  {
    id: 'OVERSEAS_SCOUT_SHOWCASE',
    monthLabel: '12월',
    title: '외국인·아쿼 현지 쇼케이스 & 적응 캠프',
    costBillion: 1.5,
    badge: '외국인 적응',
    desc: '구단 외국인·아시아쿼터 선수들의 KBO 공인구·스트라이크존 적응 및 조기 합류 컨디셔닝을 지원합니다.',
    effectSummary: '소속 외국인·아시아쿼터 전원 KBO 적응도 +8% 및 시즌 초반 컨디션 +1',
  },
  {
    id: 'VETERAN_REHAB_CENTER',
    monthLabel: '1월',
    title: '베테랑 재활 · 컨디셔닝 센터 가동',
    costBillion: 1.4,
    badge: '체력·재활',
    desc: '31세 이상 주축 베테랑 선수단의 누적 피로를 완벽히 해소하고 잔부상 예방 및 개막 컨디션을 끌어올립니다.',
    effectSummary: '31세 이상 주축 선수 전원 피로 0 초기화 · 컨디션 +1 · 경미 부상 회복 가속',
  },
];

export interface SpringCampFocusProgramMeta {
  id: SpringCampFocusProgram;
  label: string;
  shortTag: string;
  desc: string;
}

export const SPRING_CAMP_FOCUS_PROGRAMS: SpringCampFocusProgramMeta[] = [
  {
    id: '밸런스',
    label: '밸런스 통합 캠프',
    shortTag: '전 부문 균형',
    desc: '투타·수비·체력을 고르게 빌드업하며 부상 리스크를 안정적으로 관리합니다.',
  },
  {
    id: '투수구속·구위',
    label: '투수 구속 · 구위 강화',
    shortTag: '투수진 특화',
    desc: '선발·불펜 투수진의 구위·변화구 완성도와 최고 구속 빌드업에 집중합니다.',
  },
  {
    id: '타격장타·선구',
    label: '타격 장타 · 선구안 특훈',
    shortTag: '타선 화력 특화',
    desc: '중심 타선과 젊은 야수들의 배트스피드·장타력·출루 선구안을 집중 끌어올립니다.',
  },
  {
    id: '수비·주루·기초체력',
    label: '수비 · 주루 · 기초체력',
    shortTag: '피로 최소화',
    desc: '수비 안정감과 주루·기초 체력을 다지며 캠프 피로 누적을 크게 낮춥니다.',
  },
  {
    id: '신인·유망주발굴',
    label: '신인 · 유망주 발굴 프로젝트',
    shortTag: '유망주 성장 UP',
    desc: '1군 초청 유망주와 24세 이하 신예들의 성장 확률과 어필 기회를 극대화합니다.',
  },
];

export interface SecondSpringCampLocationMeta {
  id: SecondSpringCampLocation;
  costBillion: number;
  matchTypeLabel: string;
  desc: string;
}

export const SECOND_SPRING_CAMP_LOCATIONS: SecondSpringCampLocationMeta[] = [
  {
    id: '일본 오키나와 실전캠프',
    costBillion: 2.2,
    matchTypeLabel: '청백전 1G + JPB 1G + KBO 1G',
    desc: '일본 오키나와 리그에 합류해 JPB·KBO 구단과 고강도 실전 평가전을 치르며 개막 감각을 완성합니다.',
  },
  {
    id: '일본 미야자키 구춘리그',
    costBillion: 2.5,
    matchTypeLabel: '청백전 1G + JPB 강팀 2G',
    desc: 'JPB 퍼시픽·센트럴 강팀과 맞붙는 미야자키 구춘대회 참가로 투수 커맨드와 실전 대응력을 극대화합니다.',
  },
  {
    id: '대만 가오슝·타이난',
    costBillion: 1.4,
    matchTypeLabel: '청백전 1G + KBO 2G',
    desc: '합리적 예산의 따뜻한 대만 실전 캠프로 외국인 선수 적응과 유망주 실전 점검에 최적화되어 있습니다.',
  },
  {
    id: '국내 남부 자체 청백전',
    costBillion: 0.4,
    matchTypeLabel: '청백전 1G + 국내 구단 2G',
    desc: '해외 이동 피로 없이 국내 남부에서 자체 청백전과 타 구단 연습경기를 소화하며 베테랑 컨디션을 유지합니다.',
  },
];

export interface StoveLeagueReport {
  season: number;
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  gradeLabel: string;
  summaryComment: string;
  incomingCount: number;
  outgoingCount: number;
  incomingHighlights: string[];
  outgoingHighlights: string[];
  avgFirstTeamOvr: number;
  capRemainingBillion: number;
  leagueHotMoves: {
    id: string;
    date: string;
    teamId?: TeamId;
    tag: 'FA' | '트레이드' | '해외진출' | '외국인' | '코칭' | '스토브리그';
    headline: string;
  }[];
  programsUsed: number;
  maxPrograms: number;
}

export function resolveOffseasonTargetSeason(career: CareerSave): number {
  return career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season
    ? career.season + 1
    : career.season;
}

function isClubActiveRosterPlayer(p: Player, teamId: TeamId): boolean {
  return (
    p.teamId === teamId &&
    (p.rosterTier === '1군' || p.rosterTier === '2군' || p.rosterTier === '육성') &&
    !isMilitaryServing(p.militaryStatus)
  );
}

/**
 * 스토브리그 종합 리포트 (우리 구단 오프시즌 등급 · 영입/이탈 · 리그 빅딜 레이더)
 */
export function buildStoveLeagueReport(career: CareerSave): StoveLeagueReport {
  const targetSeason = resolveOffseasonTargetSeason(career);
  const myTeam = career.playerTeamId;
  const prevSeason = targetSeason - 1;

  const recentMyAcq = (career.leagueAcquisitions ?? []).filter(
    (a) =>
      a.acquiringTeamId === myTeam &&
      (a.season === targetSeason || a.season === prevSeason) &&
      (a.category === 'FA' ||
        a.category === '트레이드' ||
        a.category === '외국인·아시아쿼터' ||
        a.category === '방출선수 영입')
  );
  const incomingHighlights: string[] = recentMyAcq
    .slice(0, 5)
    .map(
      (a) =>
        `[${a.category}] ${a.playerName}${a.position ? `(${a.position})` : ''} ${a.contractAmountLabel || a.note || ''}`.trim()
    );

  // 최근 tx logs 보충 (해외 복귀 · 자유계약 등)
  const myTx = (career.transactionLogs ?? []).filter(
    (t) =>
      t.teamId === myTeam &&
      (t.date.startsWith(`${prevSeason}-11`) ||
        t.date.startsWith(`${prevSeason}-12`) ||
        t.date.startsWith(`${targetSeason}-01`) ||
        t.date.startsWith(`${targetSeason}-02`) ||
        t.date.startsWith(`${targetSeason}-03`))
  );
  const outgoingHighlights: string[] = [];
  for (const tx of myTx) {
    if (
      tx.type === '포스팅' ||
      tx.summary.includes('방출') ||
      tx.summary.includes('해지') ||
      tx.summary.includes('이탈') ||
      tx.summary.includes('은퇴')
    ) {
      if (outgoingHighlights.length < 5) outgoingHighlights.push(tx.summary);
    } else if (
      incomingHighlights.length < 5 &&
      (tx.summary.includes('영입') || tx.summary.includes('복귀') || tx.summary.includes('계약 유지')) &&
      !incomingHighlights.some((h) => h.includes(tx.summary.slice(0, 8)))
    ) {
      incomingHighlights.push(tx.summary);
    }
  }

  const myFirstTeam = Object.values(career.players).filter(
    (p) => p.teamId === myTeam && p.rosterTier === '1군' && !isMilitaryServing(p.militaryStatus)
  );
  const avgFirstTeamOvr =
    myFirstTeam.length > 0
      ? Number((myFirstTeam.reduce((s, p) => s + p.ability, 0) / myFirstTeam.length).toFixed(1))
      : 70;
  const cap = computeSalaryCapSummary(career, myTeam);
  const capRemainingBillion = Number(Math.max(0, cap.capBillion - cap.teamTop40PayrollBillion).toFixed(1));

  const executedPrograms =
    career.stoveLeague?.season === targetSeason ? career.stoveLeague.executedPrograms : [];

  const starInCount = recentMyAcq.filter((a) => a.category === 'FA' || a.category === '트레이드').length;
  const score =
    62 +
    Math.min(18, incomingHighlights.length * 5) +
    Math.min(10, starInCount * 4) +
    executedPrograms.length * 4 +
    (avgFirstTeamOvr >= 76 ? 8 : avgFirstTeamOvr >= 73 ? 4 : 0) -
    Math.min(14, outgoingHighlights.length * 3);

  const grade: StoveLeagueReport['grade'] =
    score >= 88 ? 'S' : score >= 78 ? 'A' : score >= 68 ? 'B' : score >= 58 ? 'C' : 'D';
  const gradeLabel =
    grade === 'S'
      ? '리그 최상위 윈나우 보강'
      : grade === 'A'
      ? '알짜 전력 강화 성공'
      : grade === 'B'
      ? '안정적 전력 유지·내실 다지기'
      : grade === 'C'
      ? '신중한 리빌딩·지출 절감'
      : '전력 이탈 대비 추가 보강 시급';

  const summaryComment =
    incomingHighlights.length >= 2 && outgoingHighlights.length <= 1
      ? `핵심 보강 ${incomingHighlights.length}건과 비시즌 육성으로 ${targetSeason}시즌 우승권 도약 발판을 마련했습니다.`
      : outgoingHighlights.length >= 2
      ? `주축 이탈(${outgoingHighlights.length}건)의 공백을 메우기 위해 FA·트레이드·스프링캠프 유망주 발굴이 중요합니다.`
      : `기존 주축 전력을 안정적으로 지키며 ${targetSeason}시즌 스프링캠프에서 5선발·백업 경쟁 구도를 완성할 단계입니다.`;

  // 리그 전체 스토브리그 핫이슈 수집 (주요 빅딜 isHighlight 우선 노출 + 최신순 유지)
  const leagueHotMoves: StoveLeagueReport['leagueHotMoves'] = [];
  const relevantStoveNews = (career.newsFeed ?? []).filter(
    (n) => n.season === targetSeason || n.season === prevSeason
  );
  const prioritizedStoveNews = [
    ...relevantStoveNews.filter((n) => n.isHighlight),
    ...relevantStoveNews.filter((n) => !n.isHighlight),
  ];
  for (const n of prioritizedStoveNews) {
    const h = n.headline;
    let tag: StoveLeagueReport['leagueHotMoves'][number]['tag'] | null = null;
    if (/(APB|JPB|MLB|NPB|포스팅|마이너리그|역수출|해외\s*FA|해외\s*직행)/.test(h)) tag = '해외진출';
    else if (/(FA|자유계약)/.test(h)) tag = 'FA';
    else if (/트레이드/.test(h)) tag = '트레이드';
    else if (/(외국인|아시아쿼터)/.test(h)) tag = '외국인';
    else if (/(감독|코치)/.test(h)) tag = '코칭';
    else if (/(스토브리그|마무리캠프|드라이브라인|스프링캠프|2차 드래프트)/.test(h)) tag = '스토브리그';
    if (!tag) continue;
    leagueHotMoves.push({
      id: n.id,
      date: n.date,
      teamId: n.teamId,
      tag,
      headline: h,
    });
    if (leagueHotMoves.length >= 8) break;
  }

  return {
    season: targetSeason,
    grade,
    gradeLabel,
    summaryComment,
    incomingCount: incomingHighlights.length,
    outgoingCount: outgoingHighlights.length,
    incomingHighlights,
    outgoingHighlights,
    avgFirstTeamOvr,
    capRemainingBillion,
    leagueHotMoves,
    programsUsed: executedPrograms.length,
    maxPrograms: MAX_STOVE_LEAGUE_PROGRAMS_PER_SEASON,
  };
}

/**
 * 스토브리그 비시즌 특수 프로그램 실행 (시즌당 최대 2회 · 중복 불가)
 */
export function executeStoveLeagueProgram(
  career: CareerSave,
  programId: StoveLeagueProgramId
): { nextCareer: CareerSave; backupSnapshot: CareerSave; message: string } {
  const meta = STOVE_LEAGUE_PROGRAMS.find((p) => p.id === programId);
  if (!meta) throw new Error('알 수 없는 스토브리그 프로그램입니다.');

  const targetSeason = resolveOffseasonTargetSeason(career);
  const existing =
    career.stoveLeague?.season === targetSeason ? career.stoveLeague.executedPrograms : [];
  if (existing.length >= MAX_STOVE_LEAGUE_PROGRAMS_PER_SEASON) {
    throw new Error(
      `${targetSeason} 스토브리그 비시즌 특수 프로그램은 최대 ${MAX_STOVE_LEAGUE_PROGRAMS_PER_SEASON}회까지 집행할 수 있습니다.`
    );
  }
  if (existing.some((e) => e.programId === programId)) {
    throw new Error(`'${meta.title}' 프로그램은 이번 스토브리그에서 이미 실행했습니다.`);
  }
  if (career.finances.cashBalanceBillion === null) {
    throw new Error('먼저 구단 기본 운영자금을 편성하세요.');
  }
  if (career.finances.cashBalanceBillion < meta.costBillion) {
    throw new Error(`보유 자금이 부족합니다. (필요 ${meta.costBillion}억 원)`);
  }

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const myTeam = next.playerTeamId;
  const rng = new SeededRng(((next.rngState || next.seed) + targetSeason * 409 + existing.length * 37) >>> 0);
  const dateStr =
    programId === 'FINISH_CAMP'
      ? `${targetSeason - 1}-11-22`
      : programId === 'VETERAN_REHAB_CENTER'
      ? `${targetSeason}-01-18`
      : `${targetSeason - 1}-12-16`;

  next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion! - meta.costBillion).toFixed(2));
  next.finances.krwCashPaidBillion = Number(((next.finances.krwCashPaidBillion ?? 0) + meta.costBillion).toFixed(2));
  next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + meta.costBillion).toFixed(2));

  const clubPlayers = Object.values(next.players).filter((p) => isClubActiveRosterPlayer(p, myTeam));
  const affectedIds: string[] = [];
  const highlights: string[] = [];

  if (programId === 'FINISH_CAMP') {
    const prospects = clubPlayers
      .filter((p) => p.age <= 24 && p.ability < p.potential && !p.injury)
      .sort((a, b) => (b.potential - b.ability) - (a.potential - a.ability) || b.potential - a.potential)
      .slice(0, 3);
    for (const pr of prospects) {
      evolvePlayerOotpSubRatingsInPlace({
        player: pr,
        season: targetSeason,
        date: dateStr,
        ovrDelta: 1,
        potDelta: 0,
        reason: '11월 마무리캠프 집중 육성',
        rng,
      });
      pr.form = Math.min(3, pr.form + 1);
      affectedIds.push(pr.id);
      highlights.push(`${pr.name}(${pr.position} OVR+1)`);
    }
    const trained = advanceCampDevelopmentInPlace(next, '마무리캠프', targetSeason, dateStr, (p) => p.teamId === myTeam);
    if (trained.length > 0) highlights.push(`구종·전향 훈련 ${trained.length}명`);
  } else if (programId === 'DRIVELINE_LAB') {
    const coreCandidates = clubPlayers
      .filter((p) => p.age <= 28 && !p.injury)
      .sort((a, b) => (b.potential - b.ability) * 0.6 + b.ability * 0.4 - ((a.potential - a.ability) * 0.6 + a.ability * 0.4))
      .slice(0, 2);
    for (const pl of coreCandidates) {
      const canGrowOvr = pl.ability < pl.potential;
      if (canGrowOvr) {
        evolvePlayerOotpSubRatingsInPlace({
          player: pl,
          season: targetSeason,
          date: dateStr,
          ovrDelta: 1,
          potDelta: 0,
          reason: '비시즌 드라이브라인 · 바이오메카닉스 파견',
          rng,
        });
      }
      if (pl.role === '투수') {
        if (pl.ootpRatings?.pitching) {
          pl.ootpRatings.pitching.avgVelocityKmh = Number(
            Math.min(158, (pl.ootpRatings.pitching.avgVelocityKmh || 145) + 0.8).toFixed(1)
          );
          pl.ootpRatings.pitching.maxVelocityKmh = Number(
            Math.min(163, (pl.ootpRatings.pitching.maxVelocityKmh || 151) + 1.0).toFixed(1)
          );
          pl.ootpRatings.pitching.stuff.cur = Math.min(99, pl.ootpRatings.pitching.stuff.cur + 2);
        }
        if (pl.pitchRepertoire) {
          pl.pitchRepertoire.avgVelocityKmh = Number(Math.min(158, pl.pitchRepertoire.avgVelocityKmh + 0.8).toFixed(1));
          pl.pitchRepertoire.maxVelocityKmh = Number(Math.min(163, pl.pitchRepertoire.maxVelocityKmh + 1.0).toFixed(1));
        }
        highlights.push(`${pl.name}(구속+1km/h${canGrowOvr ? '·OVR+1' : ''})`);
      } else {
        if (pl.ootpRatings?.batting) {
          pl.ootpRatings.batting.hrPower.cur = Math.min(99, pl.ootpRatings.batting.hrPower.cur + 2);
          pl.ootpRatings.batting.babip.cur = Math.min(99, pl.ootpRatings.batting.babip.cur + 1);
        }
        highlights.push(`${pl.name}(파워+2${canGrowOvr ? '·OVR+1' : ''})`);
      }
      affectedIds.push(pl.id);
    }
  } else if (programId === 'OVERSEAS_SCOUT_SHOWCASE') {
    const foreigns = clubPlayers.filter((p) => p.category === '외국인' || p.category === '아시아쿼터');
    for (const fp of foreigns) {
      fp.kboAdaptation = Math.min(100, (fp.kboAdaptation ?? 78) + 8);
      fp.form = Math.min(3, fp.form + 1);
      affectedIds.push(fp.id);
      highlights.push(`${fp.name}(적응도 ${fp.kboAdaptation}%)`);
    }
  } else if (programId === 'VETERAN_REHAB_CENTER') {
    const veterans = clubPlayers.filter((p) => p.age >= 31);
    for (const vt of veterans) {
      vt.fatigue = 0;
      vt.form = Math.min(3, Math.max(1, vt.form + 1));
      if (vt.injury && vt.injury.daysRemaining > 0) {
        vt.injury.daysRemaining = Math.max(0, vt.injury.daysRemaining - 12);
        if (vt.injury.daysRemaining === 0) {
          vt.injury = null;
          // 부상 해제 시 1군 경기 엔트리 복원 (자연 회복 경로와 동일)
          if (vt.rosterTier === '1군') vt.gameDayActive = true;
        }
      }
      affectedIds.push(vt.id);
    }
    highlights.push(`베테랑 ${veterans.length}명 피로 완전 해소·컨디션 회복`);
  }

  const summary =
    highlights.length > 0
      ? `${meta.title} 완료 (${meta.costBillion}억) — ${highlights.join(', ')}`
      : `${meta.title} 완료 (${meta.costBillion}억) — 비시즌 기초 컨디셔닝 점검 완료`;

  next.stoveLeague = {
    season: targetSeason,
    maxProgramsPerSeason: MAX_STOVE_LEAGUE_PROGRAMS_PER_SEASON,
    executedPrograms: [
      ...existing,
      {
        programId,
        title: meta.title,
        executedDate: dateStr,
        costBillion: meta.costBillion,
        summary,
        affectedPlayerIds: affectedIds,
      },
    ],
  };

  next.transactionLogs.unshift({
    id: `tx-stove-${targetSeason}-${programId}-${Date.now()}`,
    date: dateStr,
    type: '육성',
    teamId: myTeam,
    summary: `[스토브리그] ${meta.title} (${meta.costBillion}억 원)`,
    detail: summary,
  });
  pushNews(next, {
    date: dateStr,
    category: '구단사건',
    eventType: 'STOVE_LEAGUE',
    headline: `[스토브리그] ${KBO_TEAMS[myTeam].shortName}, ${meta.title} 가동!`,
    body: `${KBO_TEAMS[myTeam].name}이(가) ${targetSeason}시즌을 앞두고 ${meta.costBillion}억 원을 투입해 ${meta.title}을 실시했습니다. ${summary}`,
    teamId: myTeam,
    isHighlight: false,
  });

  next.rngState = rng.getState();
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, message: summary };
}

/**
 * 1차 스프링캠프 리포트(투수/야수 MVP · 3대 보직 경합 · 현장 이벤트) 생성
 */
export function buildDetailedSpringCampReport(
  career: CareerSave,
  campSeason: number,
  location: NonNullable<SpringCampState['location']>,
  intensity: SpringCampState['intensity'],
  focusProgram: SpringCampFocusProgram,
  invitedProspectIds: string[],
  grownPlayerIds: Set<string>,
  rng: SeededRng
): {
  pitcherMvp: SpringCampMvpEntry | null;
  batterMvp: SpringCampMvpEntry | null;
  positionBattles: SpringCampPositionBattle[];
  campEvents: SpringCampEventLog[];
} {
  const myTeam = career.playerTeamId;
  const invitedSet = new Set(invitedProspectIds);
  const campPlayers = Object.values(career.players).filter(
    (p) =>
      p.teamId === myTeam &&
      !isMilitaryServing(p.militaryStatus) &&
      !p.overseasTrainingLocation &&
      !p.injury &&
      (p.rosterTier === '1군' || invitedSet.has(p.id))
  );

  const pitchers = campPlayers.filter((p) => p.role === '투수');
  const batters = campPlayers.filter((p) => p.role === '타자');

  const scoreCampPlayer = (p: Player) =>
    p.ability * 0.55 +
    p.form * 4.5 +
    (grownPlayerIds.has(p.id) ? 10 : 0) +
    (invitedSet.has(p.id) ? 5 : 0) +
    (p.age <= 24 ? 3 : 0) +
    rng.next() * 5;

  const rankedPitchers = [...pitchers].sort((a, b) => scoreCampPlayer(b) - scoreCampPlayer(a));
  const rankedBatters = [...batters].sort((a, b) => scoreCampPlayer(b) - scoreCampPlayer(a));

  const topP = rankedPitchers[0] ?? null;
  const topB = rankedBatters[0] ?? null;

  const pitcherMvp: SpringCampMvpEntry | null = topP
    ? {
        playerId: topP.id,
        playerName: topP.name,
        position: topP.position,
        ability: topP.ability,
        highlight: grownPlayerIds.has(topP.id)
          ? `불펜 피칭·라이브BP 압도 (OVR 성장 · 구위 최상)`
          : `${location} 캠프 투수진 최고 컨디션 · 개막 로테이션 핵심`,
      }
    : null;

  const batterMvp: SpringCampMvpEntry | null = topB
    ? {
        playerId: topB.id,
        playerName: topB.name,
        position: topB.position,
        ability: topB.ability,
        highlight: grownPlayerIds.has(topB.id)
          ? `타격 훈련·라이브 타격 맹타 (OVR 성장 · 배트스피드 급상승)`
          : `${location} 캠프 타선 최고 타격감 · 개막 중심타선 예약`,
      }
    : null;

  // 3대 주전·보직 경합 구도 자동 생성
  const positionBattles: SpringCampPositionBattle[] = [];

  // (1) 5선발 로테이션 경합
  const spPool = [...pitchers]
    .filter((p) => p.position === 'SP' || p.pitchRole === '선발' || invitedSet.has(p.id))
    .sort((a, b) => b.ability - a.ability || b.potential - a.potential);
  const spBattleCands = (spPool.length >= 6 ? spPool.slice(3, 6) : spPool.slice(-Math.min(3, spPool.length)));
  if (spBattleCands.length >= 2) {
    const scored = spBattleCands
      .map((p) => ({
        playerId: p.id,
        name: p.name,
        position: p.position,
        ability: p.ability,
        potential: p.potential,
        age: p.age,
        campScore: Math.round(p.ability + p.form * 2.5 + (grownPlayerIds.has(p.id) ? 5 : 0) + rng.int(-2, 4)),
        note: grownPlayerIds.has(p.id)
          ? '캠프 성장세 뚜렷 · 로테이션 급부상'
          : p.form >= 2
          ? '불펜 피칭 제구 안정적'
          : '변화구 완성도 점검 중',
      }))
      .sort((a, b) => b.campScore - a.campScore);
    positionBattles.push({
      id: `battle-sp5-${campSeason}`,
      title: '5선발 로테이션 최종 경합',
      category: '선발',
      leaderPlayerId: scored[0].playerId,
      leaderName: scored[0].name,
      candidates: scored,
      verdict: `${scored[0].name}(캠프 평점 ${scored[0].campScore})이 5선발 경쟁에서 한 발 앞서 나갔습니다.`,
    });
  }

  // (2) 필승조·마무리 불펜 보직 경합
  const rpPool = [...pitchers]
    .filter((p) => p.position === 'RP' || p.position === 'CL')
    .sort((a, b) => b.ability - a.ability);
  const rpBattleCands = rpPool.slice(0, Math.min(3, rpPool.length));
  if (rpBattleCands.length >= 2) {
    const scored = rpBattleCands
      .map((p) => ({
        playerId: p.id,
        name: p.name,
        position: p.position,
        ability: p.ability,
        potential: p.potential,
        age: p.age,
        campScore: Math.round(p.ability + p.form * 2.5 + (grownPlayerIds.has(p.id) ? 5 : 0) + rng.int(-2, 4)),
        note:
          p.position === 'CL'
            ? '마무리 보직 검증 중'
            : grownPlayerIds.has(p.id)
            ? '구위 급상승 · 필승조 유력'
            : '셋업맨 구종 조합 점검',
      }))
      .sort((a, b) => b.campScore - a.campScore);
    positionBattles.push({
      id: `battle-rp-${campSeason}`,
      title: '필승조 · 마무리 불펜 서열 경합',
      category: '불펜',
      leaderPlayerId: scored[0].playerId,
      leaderName: scored[0].name,
      candidates: scored,
      verdict: `${scored[0].name}(캠프 평점 ${scored[0].campScore})이 경기 후반 핵심 카드로 가장 높은 평가를 받았습니다.`,
    });
  }

  // (3) 개막 주전 야수 / 초청 유망주 1군 발탁 경합
  const invitedBatters = batters.filter((b) => invitedSet.has(b.id));
  const regularBatters = [...batters].sort((a, b) => b.ability - a.ability);
  const batBattleCands =
    invitedBatters.length > 0
      ? [
          ...invitedBatters.slice(0, 2),
          ...regularBatters.filter((b) => !invitedSet.has(b.id)).slice(6, 8),
        ].slice(0, 3)
      : regularBatters.slice(Math.max(0, regularBatters.length - 4), Math.max(3, regularBatters.length - 1)).slice(0, 3);
  if (batBattleCands.length >= 2) {
    const scored = batBattleCands
      .map((p) => ({
        playerId: p.id,
        name: p.name,
        position: p.position,
        ability: p.ability,
        potential: p.potential,
        age: p.age,
        campScore: Math.round(p.ability + p.form * 2.5 + (grownPlayerIds.has(p.id) ? 5 : 0) + (invitedSet.has(p.id) ? 3 : 0) + rng.int(-2, 4)),
        note: invitedSet.has(p.id)
          ? '1군 캠프 초청 · 개막 엔트리 도전'
          : grownPlayerIds.has(p.id)
          ? '장타·배트스피드 급상승'
          : '수비·주루 멀티 활용 점검',
      }))
      .sort((a, b) => b.campScore - a.campScore);
    positionBattles.push({
      id: `battle-bat-${campSeason}`,
      title: invitedBatters.length > 0 ? '초청 유망주 개막 엔트리 발탁 경합' : '개막 야수 백업 · 주전 경합',
      category: '야수',
      leaderPlayerId: scored[0].playerId,
      leaderName: scored[0].name,
      candidates: scored,
      verdict: `${scored[0].name}(${scored[0].position} · 평점 ${scored[0].campScore})이 개막 1군 엔트리 진입에 가장 근접했습니다.`,
    });
  }

  // 캠프 현장 이벤트 3~4건
  const campEvents: SpringCampEventLog[] = [];
  if (topP) {
    campEvents.push({
      id: `ce-p-${campSeason}-${topP.id}`,
      date: `${campSeason}-02-09`,
      tone: 'positive',
      playerId: topP.id,
      title: `${topP.name}, 불펜 피칭 구위 호평`,
      detail: `${location} '${focusProgram}' 프로그램에서 ${topP.name}(${topP.position})이 날카로운 공끝과 제구력을 선보이며 코칭스태프의 극찬을 받았습니다.`,
    });
  }
  if (topB) {
    campEvents.push({
      id: `ce-b-${campSeason}-${topB.id}`,
      date: `${campSeason}-02-14`,
      tone: 'positive',
      playerId: topB.id,
      title: `${topB.name}, 라이브 배팅 연일 장타 행진`,
      detail: `${topB.name}(${topB.position})이 타격 훈련에서 강한 타구를 연발하며 ${campSeason}시즌 타선 핵심으로 기대감을 높였습니다.`,
    });
  }
  const foreignInCamp = campPlayers.find((p) => p.category === '외국인' || p.category === '아시아쿼터');
  if (foreignInCamp) {
    campEvents.push({
      id: `ce-for-${campSeason}-${foreignInCamp.id}`,
      date: `${campSeason}-02-18`,
      tone: 'info',
      playerId: foreignInCamp.id,
      title: `${foreignInCamp.name}(${foreignInCamp.category}) KBO 적응 순항`,
      detail: `팀 동료들과 빠르게 융화되며 KBO 공인구 적응도 ${foreignInCamp.kboAdaptation ?? 84}%를 기록, 정상 페이스로 시즌을 준비 중입니다.`,
    });
  }
  if (intensity === '고강도') {
    const tiredVet = [...campPlayers].sort((a, b) => b.age - a.age)[0];
    if (tiredVet) {
      campEvents.push({
        id: `ce-warn-${campSeason}-${tiredVet.id}`,
        date: `${campSeason}-02-22`,
        tone: 'warning',
        playerId: tiredVet.id,
        title: `고강도 훈련 피로 관리 주의 (${tiredVet.name})`,
        detail: `고강도 스케줄 속에 베테랑 ${tiredVet.name}(${tiredVet.age}세)에게 경미한 근육 피로가 감지되어 트레이닝 파트가 강도를 조절했습니다.`,
      });
    }
  } else if (invitedProspectIds.length > 0) {
    const inv = campPlayers.find((p) => invitedSet.has(p.id));
    if (inv) {
      campEvents.push({
        id: `ce-inv-${campSeason}-${inv.id}`,
        date: `${campSeason}-02-23`,
        tone: 'positive',
        playerId: inv.id,
        title: `1군 초청 유망주 ${inv.name} 깜짝 어필`,
        detail: `2군 초청 명단으로 합류한 ${inv.name}(${inv.position} · 잠재 ${inv.potential})이 과감한 플레이로 감독의 눈도장을 찍었습니다.`,
      });
    }
  }

  return { pitcherMvp, batterMvp, positionBattles, campEvents };
}

function distributeInningRuns(totalRuns: number, innings: number, rng: SeededRng): number[] {
  const arr = Array.from({ length: innings }, () => 0);
  let rem = Math.max(0, totalRuns);
  while (rem > 0) {
    const idx = rng.int(0, innings - 1);
    const chunk = rem >= 3 && rng.next() < 0.28 ? rng.int(2, Math.min(3, rem)) : 1;
    arr[idx] += chunk;
    rem -= chunk;
  }
  return arr;
}

/**
 * 2차 실전 캠프 평가전 · KBO 시범경기 공통 박스스코어/경기 리포트 생성기
 */
export function buildCampMatchBoxReport(params: {
  myTeamId: TeamId;
  opponentLabel: string;
  stadiumLabel: string;
  innings: number;
  myRuns: number;
  oppRuns: number;
  result: '승' | '패' | '무';
  starter?: Player;
  starterIp: number;
  starterEr: number;
  starterK: number;
  bullpenPool: Player[];
  battersPool: Player[];
  hotBatter?: Player;
  hotBatAb: number;
  hotBatH: number;
  hotBatHr: number;
  hotBatRbi: number;
  matchKindLabel: string;
  rng: SeededRng;
}): SpringCampMatchBoxReport {
  const {
    opponentLabel,
    stadiumLabel,
    innings,
    myRuns,
    oppRuns,
    result,
    starter,
    starterIp,
    starterEr,
    starterK,
    bullpenPool,
    battersPool,
    hotBatter,
    hotBatAb,
    hotBatH,
    hotBatHr,
    hotBatRbi,
    matchKindLabel,
    rng,
  } = params;

  const inningScoresMy = distributeInningRuns(myRuns, innings, rng);
  const inningScoresOpp = distributeInningRuns(oppRuns, innings, rng);
  const myHits = Math.max(myRuns, myRuns + rng.int(2, 6));
  const oppHits = Math.max(oppRuns, oppRuns + rng.int(2, 6));
  const myErrors = rng.next() < 0.35 ? 1 : 0;
  const oppErrors = rng.next() < 0.4 ? 1 : 0;

  const getPitcherVelo = (p?: Player): number | undefined => {
    if (!p) return undefined;
    const maxV = p.pitchRepertoire?.maxVelocityKmh ?? p.ootpRatings?.pitching?.maxVelocityKmh;
    if (typeof maxV === 'number' && maxV >= 135) {
      return Number(Math.max(138, maxV - rng.next() * 1.8).toFixed(1));
    }
    return Number((145 + rng.next() * 7).toFixed(1));
  };

  const pitchers: SpringCampMatchBoxReport['pitchers'] = [];
  let remInnings = Math.max(0, innings - starterIp);
  let remRuns = Math.max(0, oppRuns - starterEr);
  let remHits = Math.max(0, oppHits - Math.min(oppHits, starterEr + rng.int(1, 3)));

  if (starter) {
    const spH = Math.min(oppHits, Math.max(starterEr, starterEr + rng.int(1, 3)));
    pitchers.push({
      playerId: starter.id,
      name: starter.name,
      roleLabel: '선발',
      ip: `${starterIp}.0`,
      h: spH,
      r: starterEr,
      er: starterEr,
      bb: rng.int(0, 2),
      so: starterK,
      maxVeloKmh: getPitcherVelo(starter),
      decision: result === '승' && starterIp >= 3 ? '승' : result === '패' && starterEr >= 2 ? '패' : undefined,
    });
  }

  const relievers = bullpenPool.filter((p) => p.id !== starter?.id).slice(0, 4);
  let rIdx = 0;
  while (remInnings > 0 && rIdx < relievers.length) {
    const rp = relievers[rIdx];
    const isLast = rIdx === relievers.length - 1 || remInnings <= 1;
    const ipNum = isLast ? remInnings : Math.min(remInnings, rng.int(1, 2));
    const rpEr = isLast ? remRuns : Math.min(remRuns, rng.next() < 0.35 ? 1 : 0);
    const rpH = isLast ? remHits : Math.min(remHits, Math.max(rpEr, rng.int(0, 2)));
    const isCloserSlot = isLast && remInnings <= 1;
    pitchers.push({
      playerId: rp.id,
      name: rp.name,
      roleLabel: isCloserSlot ? '마무리' : '중간',
      ip: `${ipNum}.0`,
      h: rpH,
      r: rpEr,
      er: rpEr,
      bb: rng.int(0, 1),
      so: Math.max(0, Math.round(ipNum * (0.8 + rng.next() * 0.9))),
      maxVeloKmh: getPitcherVelo(rp),
      decision:
        isCloserSlot && result === '승' && myRuns - oppRuns <= 3
          ? '세이브'
          : !isCloserSlot && result === '승' && rpEr === 0 && rIdx === 0
          ? '홀드'
          : result === '패' && rpEr > 0 && !pitchers.some((x) => x.decision === '패')
          ? '패'
          : undefined,
    });
    remInnings -= ipNum;
    remRuns -= rpEr;
    remHits -= rpH;
    rIdx += 1;
  }

  const batters: SpringCampMatchBoxReport['batters'] = [];
  const usedBatIds = new Set<string>();
  let remRbi = Math.max(0, myRuns - hotBatRbi);
  if (hotBatter) {
    usedBatIds.add(hotBatter.id);
    batters.push({
      playerId: hotBatter.id,
      name: hotBatter.name,
      position: hotBatter.position,
      ab: hotBatAb,
      h: hotBatH,
      hr: hotBatHr,
      rbi: hotBatRbi,
      bb: rng.next() < 0.35 ? 1 : 0,
      so: Math.max(0, hotBatAb - hotBatH - (rng.next() < 0.5 ? 1 : 0)),
      note: hotBatHr > 0 ? '장타 폭발' : hotBatH >= 2 ? '멀티히트' : '선구안 안정',
    });
  }
  for (const b of battersPool) {
    if (batters.length >= 6) break;
    if (usedBatIds.has(b.id)) continue;
    usedBatIds.add(b.id);
    const ab = rng.int(2, 4);
    const h = rng.next() < 0.42 ? rng.int(1, Math.min(2, ab)) : 0;
    const hr = h >= 1 && remRbi >= 1 && rng.next() < 0.14 ? 1 : 0;
    const rbi = h >= 1 && remRbi > 0 ? Math.min(remRbi, hr > 0 ? rng.int(1, 2) : 1) : 0;
    remRbi -= rbi;
    batters.push({
      playerId: b.id,
      name: b.name,
      position: b.position,
      ab,
      h,
      hr,
      rbi,
      bb: rng.next() < 0.25 ? 1 : 0,
      so: rng.int(0, Math.max(0, ab - h)),
      note: hr > 0 ? '홈런' : h >= 2 ? '멀티히트' : undefined,
    });
  }

  const keyMoments: string[] = [];
  const bigMyInning = inningScoresMy.findIndex((r) => r >= 2);
  if (bigMyInning >= 0 && hotBatter) {
    keyMoments.push(
      `${bigMyInning + 1}회: ${hotBatter.name}의 ${hotBatHr > 0 ? '호쾌한 홈런 포함' : '적시타로'} ${inningScoresMy[bigMyInning]}득점 빅이닝 창출`
    );
  } else if (myRuns > 0 && hotBatter) {
    const firstScoreInning = inningScoresMy.findIndex((r) => r > 0);
    keyMoments.push(
      `${Math.max(1, firstScoreInning + 1)}회: ${hotBatter.name} 중심 타선 연결로 선취·추가 득점 성공`
    );
  }
  if (starter) {
    keyMoments.push(
      `선발 ${starter.name}, ${starterIp}.0이닝 ${starterEr}실점 ${starterK}탈삼진${
        pitchers[0]?.maxVeloKmh ? ` (최고 ${pitchers[0].maxVeloKmh}km/h)` : ''
      } 투구 점검`
    );
  }
  const bigOppInning = inningScoresOpp.findIndex((r) => r >= 2);
  if (bigOppInning >= 0) {
    keyMoments.push(
      `${bigOppInning + 1}회: ${opponentLabel} 타선에 ${inningScoresOpp[bigOppInning]}실점하며 위기 관리 과제 노출`
    );
  } else {
    keyMoments.push(`후반 불펜진 실전 등판 완료 — ${opponentLabel} 타선을 ${oppRuns}실점으로 묶어내며 안정감 확인`);
  }

  const coachingNote =
    result === '승'
      ? `${matchKindLabel} 승리로 실전 감각과 벤치·불펜 운용 리듬이 확실히 올라왔습니다.`
      : result === '무'
      ? `${matchKindLabel} 팽팽한 승부 속에서 선발·불펜 실전 점검과 백업 야수 테스트를 고르게 소화했습니다.`
      : `${matchKindLabel} 결과와 무관하게 투구 수 빌드업과 약점 보완 포인트를 명확히 점검했습니다.`;

  return {
    inningScoresMy,
    inningScoresOpp,
    myHits,
    oppHits,
    myErrors,
    oppErrors,
    stadiumLabel,
    keyMoments,
    pitchers,
    batters,
    coachingNote,
  };
}

function getSecondCampMatchSpecs(
  career: CareerSave,
  secondLocation: SecondSpringCampLocation,
  campSeason: number,
  seedOffset: number
): Array<{
  kind: SpringCampPracticeMatch['kind'];
  opponentLabel: string;
  opponentTeamId?: TeamId;
  stadiumLabel: string;
  date: string;
  oppPower: number;
}> {
  const myTeam = career.playerTeamId;
  const rng = new SeededRng(((career.seed || 2027) + campSeason * 733 + seedOffset) >>> 0);
  const kboRivals = getActiveTeamIds(career).filter((t) => t !== myTeam);
  const specs: Array<{
    kind: SpringCampPracticeMatch['kind'];
    opponentLabel: string;
    opponentTeamId?: TeamId;
    stadiumLabel: string;
    date: string;
    oppPower: number;
  }> = [
    {
      kind: '자체 청백전',
      opponentLabel: `${KBO_TEAMS[myTeam].shortName} 청백전 (청팀 vs 백팀)`,
      opponentTeamId: myTeam,
      stadiumLabel: `${secondLocation} 메인구장`,
      date: `${campSeason}-02-26`,
      oppPower: 74,
    },
  ];

  if (secondLocation === '일본 미야자키 구춘리그') {
    const npb1 = rng.pick(NPB_CLUBS);
    const npb2 = rng.pick(NPB_CLUBS.filter((c) => c !== npb1));
    specs.push(
      {
        kind: 'NPB 평가전',
        opponentLabel: `JPB ${npb1}`,
        stadiumLabel: '미야자키 히나타 선마린 스타디움',
        date: `${campSeason}-03-01`,
        oppPower: 79,
      },
      {
        kind: 'NPB 평가전',
        opponentLabel: `JPB ${npb2}`,
        stadiumLabel: '미야자키 소켄 스타디움',
        date: `${campSeason}-03-04`,
        oppPower: 78,
      }
    );
  } else if (secondLocation === '일본 오키나와 실전캠프') {
    const npb1 = rng.pick(NPB_CLUBS);
    const kbo1 = rng.pick(kboRivals);
    specs.push(
      {
        kind: 'NPB 평가전',
        opponentLabel: `JPB ${npb1}`,
        stadiumLabel: '오키나와 아카마 볼파크',
        date: `${campSeason}-03-01`,
        oppPower: 78,
      },
      {
        kind: 'KBO 연습경기',
        opponentLabel: KBO_TEAMS[kbo1].name,
        opponentTeamId: kbo1,
        stadiumLabel: '오키나와 킨 타운 베이스볼 스타디움',
        date: `${campSeason}-03-04`,
        oppPower: 75,
      }
    );
  } else {
    const kbo1 = rng.pick(kboRivals);
    const kbo2 = rng.pick(kboRivals.filter((t) => t !== kbo1));
    const st1 = secondLocation === '대만 가오슝·타이난' ? '가오슝 청칭후 야구장' : '거제 하청스포츠타운';
    const st2 = secondLocation === '대만 가오슝·타이난' ? '타이난 시립 야구장' : '창원·마산 연습구장';
    specs.push(
      {
        kind: 'KBO 연습경기',
        opponentLabel: KBO_TEAMS[kbo1].name,
        opponentTeamId: kbo1,
        stadiumLabel: st1,
        date: `${campSeason}-03-01`,
        oppPower: 75,
      },
      {
        kind: 'KBO 연습경기',
        opponentLabel: KBO_TEAMS[kbo2].name,
        opponentTeamId: kbo2,
        stadiumLabel: st2,
        date: `${campSeason}-03-04`,
        oppPower: 75,
      }
    );
  }

  return specs;
}

function executeSecondCampMatchesInternal(
  career: CareerSave,
  requestedLocation: SecondSpringCampLocation,
  matchesToPlay: number
): { nextCareer: CareerSave; backupSnapshot: CareerSave; playedMatches: SpringCampPracticeMatch[] } {
  const campSeason = resolveOffseasonTargetSeason(career);
  if (!career.springCamp || career.springCamp.season !== campSeason || !career.springCamp.campCompleted) {
    throw new Error('먼저 1차 스프링캠프를 완료한 뒤 2차 실전 캠프를 진행하세요.');
  }
  if (career.springCamp.secondCampCompleted) {
    throw new Error(`${campSeason}시즌 2차 실전 캠프는 이미 완료되었습니다.`);
  }

  const existingMatches = career.springCamp.practiceMatches ?? [];
  const secondLocation = career.springCamp.secondCampLocation ?? requestedLocation;
  const locMeta = SECOND_SPRING_CAMP_LOCATIONS.find((l) => l.id === secondLocation);
  if (!locMeta) throw new Error('유효하지 않은 2차 캠프지입니다.');

  const needsInitialPayment = existingMatches.length === 0 && !(career.springCamp.secondCampCostBillion ?? 0);
  if (needsInitialPayment) {
    if (career.finances.cashBalanceBillion === null) {
      throw new Error('먼저 구단 기본 운영자금을 편성하세요.');
    }
    if (career.finances.cashBalanceBillion < locMeta.costBillion) {
      throw new Error(`2차 실전 캠프 예산(${locMeta.costBillion}억 원)이 부족합니다.`);
    }
  }

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const myTeam = next.playerTeamId;
  const rng = new SeededRng(((next.rngState || next.seed) + campSeason * 733 + existingMatches.length * 97) >>> 0);

  if (needsInitialPayment) {
    next.finances.cashBalanceBillion = Number((next.finances.cashBalanceBillion! - locMeta.costBillion).toFixed(2));
    next.finances.krwCashPaidBillion = Number(((next.finances.krwCashPaidBillion ?? 0) + locMeta.costBillion).toFixed(2));
    next.finances.seasonExpenseBillion = Number((next.finances.seasonExpenseBillion + locMeta.costBillion).toFixed(2));
  }

  const myLineup = (next.teams[myTeam]?.lineupOrder ?? []).map((id) => next.players[id]).filter(Boolean);
  const myRotation = (next.teams[myTeam]?.rotationOrder ?? []).map((id) => next.players[id]).filter(Boolean);
  const myBullpen = (next.teams[myTeam]?.bullpenOrder ?? []).map((id) => next.players[id]).filter(Boolean);
  const fallbackPitchers = Object.values(next.players).filter(
    (p) => p.teamId === myTeam && p.role === '투수' && p.rosterTier === '1군'
  );
  const fallbackBatters = Object.values(next.players).filter(
    (p) => p.teamId === myTeam && p.role === '타자' && p.rosterTier === '1군'
  );
  const activeP = myRotation.length > 0 ? myRotation : fallbackPitchers;
  const bullpenPool = myBullpen.length > 0 ? myBullpen : fallbackPitchers;
  const activeB = myLineup.length > 0 ? myLineup : fallbackBatters;

  const matchSpecs = getSecondCampMatchSpecs(next, secondLocation, campSeason, 0);
  const myAvgOvr =
    activeB.length > 0 ? activeB.reduce((s, p) => s + p.ability, 0) / activeB.length : 74;

  const startIdx = existingMatches.length;
  const endIdx = Math.min(matchSpecs.length, startIdx + Math.max(1, matchesToPlay));
  const playedMatches: SpringCampPracticeMatch[] = [];

  for (let i = startIdx; i < endIdx; i++) {
    const spec = matchSpecs[i];
    const myRuns = Math.max(0, Math.round(4.1 + (myAvgOvr - spec.oppPower) * 0.14 + (rng.next() - 0.45) * 6));
    const oppRuns = Math.max(0, Math.round(4.1 + (spec.oppPower - myAvgOvr) * 0.14 + (rng.next() - 0.45) * 6));
    const result: SpringCampPracticeMatch['result'] =
      myRuns > oppRuns ? '승' : myRuns < oppRuns ? '패' : '무';

    const sp = activeP[i % Math.max(1, activeP.length)];
    const bat = activeB[rng.int(0, Math.max(0, activeB.length - 1))];
    const innings = spec.kind === '자체 청백전' ? 7 : 9;
    const spInnings = i === 0 ? 2 : 3 + (rng.next() < 0.5 ? 1 : 0);
    const spEr = Math.min(oppRuns, rng.int(0, Math.min(3, oppRuns)));
    const spK = Math.max(1, Math.round(spInnings * (0.9 + rng.next() * 0.7)));
    const batAb = 3;
    const batH = result === '승' ? rng.int(2, 3) : rng.int(1, 2);
    const batHr = batH >= 2 && myRuns >= 2 && rng.next() < 0.35 ? 1 : 0;
    const batRbi = Math.min(myRuns, batHr > 0 ? rng.int(1, 3) : rng.int(0, 2));

    if (sp && spEr <= 1) sp.form = Math.min(4, sp.form + 1);
    if (bat && batH >= 2) bat.form = Math.min(4, bat.form + 1);

    const report = buildCampMatchBoxReport({
      myTeamId: myTeam,
      opponentLabel: spec.opponentLabel,
      stadiumLabel: spec.stadiumLabel,
      innings,
      myRuns,
      oppRuns,
      result,
      starter: sp,
      starterIp: spInnings,
      starterEr: spEr,
      starterK: spK,
      bullpenPool,
      battersPool: activeB,
      hotBatter: bat,
      hotBatAb: batAb,
      hotBatH: batH,
      hotBatHr: batHr,
      hotBatRbi: batRbi,
      matchKindLabel: spec.kind,
      rng,
    });

    playedMatches.push({
      id: `pm-${campSeason}-${i + 1}`,
      matchNo: i + 1,
      kind: spec.kind,
      opponentLabel: spec.opponentLabel,
      opponentTeamId: spec.opponentTeamId,
      myRuns,
      oppRuns,
      result,
      date: spec.date,
      pitcherLine: sp ? `${sp.name} ${spInnings}.0이닝 ${spEr}실점 ${spK}K` : `투수진 ${spInnings}.0이닝 ${spEr}실점`,
      batterLine: bat
        ? `${bat.name} ${batAb}타수 ${batH}안타${batHr > 0 ? ' 1홈런' : ''}`
        : `타선 실전 감각 점검`,
      note:
        spec.kind === '자체 청백전'
          ? '5선발·초청 유망주 실전 테스트 완료'
          : spec.kind === 'NPB 평가전'
          ? '일본 프로야구 강타선 상대 구위·배터리 호흡 실전 점검'
          : '타 KBO 구단 상대 개막전 가상 리허설',
      report,
    });
  }

  const allMatches = [...existingMatches, ...playedMatches];
  const isNowCompleted = allMatches.length >= matchSpecs.length;
  const wins = allMatches.filter((m) => m.result === '승').length;
  const losses = allMatches.filter((m) => m.result === '패').length;
  const draws = allMatches.filter((m) => m.result === '무').length;
  const recordSummary = `${wins}승 ${losses}패${draws > 0 ? ` ${draws}무` : ''}`;

  if (isNowCompleted) {
    // 2차 실전 캠프 최종 보너스 (실전 감각 & 외국인 적응)
    for (const p of Object.values(next.players)) {
      if (p.teamId !== myTeam || p.rosterTier !== '1군' || p.injury || isMilitaryServing(p.militaryStatus)) continue;
      if (secondLocation === '국내 남부 자체 청백전') {
        p.fatigue = Math.max(0, p.fatigue - 4);
      } else if (secondLocation === '대만 가오슝·타이난' && p.category !== '국내') {
        p.kboAdaptation = Math.min(100, (p.kboAdaptation ?? 80) + 5);
      }
      if (p.form < 3 && rng.next() < 0.45) {
        p.form = Math.min(3, p.form + 1);
      }
    }

    next.transactionLogs.unshift({
      id: `tx-camp2-${campSeason}-${Date.now()}`,
      date: `${campSeason}-03-05`,
      type: '육성',
      teamId: myTeam,
      summary: `[2차 실전 캠프] ${secondLocation} 완료 (${recordSummary})`,
      detail: allMatches.map((m) => `${m.kind} ${m.myRuns}:${m.oppRuns}(${m.result})`).join(' · '),
    });
    pushNews(next, {
      date: `${campSeason}-03-05`,
      category: '구단사건',
      eventType: 'SPRING_CAMP',
      headline: `[2차 실전 캠프 결산] ${KBO_TEAMS[myTeam].shortName}, ${secondLocation} ${recordSummary} 마감`,
      body: `${KBO_TEAMS[myTeam].name}이(가) ${secondLocation}에서 자체 청백전과 해외 평가전 3경기를 ${recordSummary}로 마치며 시범경기와 개막전 체제에 돌입했습니다.`,
      teamId: myTeam,
      isHighlight: false,
    });
  }

  const secondSummary = isNowCompleted
    ? `${secondLocation} 완료 (${recordSummary} · 비용 ${locMeta.costBillion}억 원)`
    : `${secondLocation} 진행 중 (${allMatches.length}/${matchSpecs.length}G · ${recordSummary})`;

  next.springCamp = {
    ...next.springCamp!,
    secondCampLocation: secondLocation,
    secondCampCompleted: isNowCompleted,
    secondCampCostBillion: locMeta.costBillion,
    practiceMatches: allMatches,
    secondCampSummaryNote: secondSummary,
  };

  next.rngState = rng.getState();
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, playedMatches };
}

/**
 * 2차 실전 스프링캠프 1경기씩 진행 (경기 진행 시 즉시 경기 리포트 출력용)
 */
export function playNextSecondCampMatch(
  career: CareerSave,
  secondLocation: SecondSpringCampLocation
): { nextCareer: CareerSave; backupSnapshot: CareerSave; playedMatch: SpringCampPracticeMatch } {
  const { nextCareer, backupSnapshot, playedMatches } = executeSecondCampMatchesInternal(
    career,
    secondLocation,
    1
  );
  return { nextCareer, backupSnapshot, playedMatch: playedMatches[0] };
}

/**
 * 2차 실전 스프링캠프 일괄 실행 (자체 청백전 1경기 + NPB/KBO 구단 상대 연습경기 2경기)
 */
export function runSecondSpringCamp(
  career: CareerSave,
  secondLocation: SecondSpringCampLocation
): { nextCareer: CareerSave; backupSnapshot: CareerSave } {
  const { nextCareer, backupSnapshot } = executeSecondCampMatchesInternal(career, secondLocation, 3);
  return { nextCareer, backupSnapshot };
}
