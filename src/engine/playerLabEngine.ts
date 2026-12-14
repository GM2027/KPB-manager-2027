import { cloneCareerState } from './cloneCareerState';
import { KBO_TEAMS } from '../data/kboTeams';
import {
  CareerSave,
  PitchTypeName,
  Player,
  PlayerLabProgramId,
  PlayerLabRecord,
  PlayerRole,
} from '../types/kbo';
import { getCareerCurrentIsoDate } from './ageEngine';
import { isMilitaryServing } from './militaryEngine';
import { isPlayerOnNationalTeamDuty, pushNews } from './franchiseSystems';
import {
  ensurePlayerOotpRatingsInPlace,
  syncLegacyRatingsFromOotpInPlace,
} from './ootpRatingsEngine';

export const MAX_PLAYER_LAB_SESSIONS_PER_SEASON = 3;

export const LEARNABLE_PITCH_TYPES: PitchTypeName[] = [
  '스위퍼',
  '스플리터',
  '체인지업',
  '커터',
  '슬라이더',
  '커브',
  '포크볼',
  '투심',
];

export interface PlayerLabProgramDef {
  id: PlayerLabProgramId;
  role: PlayerRole;
  label: string;
  costBillion: number;
  summary: string;
  requiresPitchChoice?: boolean;
}

export const PLAYER_LAB_PROGRAMS: PlayerLabProgramDef[] = [
  {
    id: 'NEW_PITCH',
    role: '투수',
    label: '신규 변화구 장착 (피칭랩)',
    costBillion: 1.5,
    summary: '보유하지 않은 결정구(스위퍼·스플리터·체인지업 등)를 레퍼토리에 추가 + 구위 상승',
    requiresPitchChoice: true,
  },
  {
    id: 'DRIVELINE_VELO',
    role: '투수',
    label: '드라이브라인 구속 증진 랩',
    costBillion: 1.5,
    summary: '평균/최고 구속 +1.5~2.5km/h · 구위(Stuff) +3~5 (초강속구 시 제구 -1 트레이드오프)',
  },
  {
    id: 'COMMAND_CLINIC',
    role: '투수',
    label: '제구 · 커맨드 정밀 클리닉',
    costBillion: 1.2,
    summary: '제구력(Control) +4~6 · 피홈런 억제 +2~3 집중 향상',
  },
  {
    id: 'BULK_UP_POWER',
    role: '타자',
    label: '벌크업 · 장타력 집중 개조',
    costBillion: 1.2,
    summary: '홈런 파워 +4~6 · 갭 파워 +2~3 대폭 상승 (주력 -2 트레이드오프)',
  },
  {
    id: 'PLATE_DISCIPLINE',
    role: '타자',
    label: '선구안 · 스트라이크존 인지 특훈',
    costBillion: 1.0,
    summary: '선구안(Eye) +5~7 · 삼진 회피 +2~3 향상 (출루율 급상승)',
  },
  {
    id: 'CONTACT_MECHANICS',
    role: '타자',
    label: '배트 스피드 · 컨택 메커닉 교정',
    costBillion: 1.2,
    summary: '인플레이 타구(BABIP) +4~6 · 삼진 회피 +3~4 향상 (정교함 극대화)',
  },
  {
    id: 'PITCHER_STAMINA',
    role: '투수',
    label: '스태미나 · 이닝 소화력 강화',
    costBillion: 1.0,
    summary: '투수 체력 +5~7 · 내구성 +3~4 · 누적 피로 -25 (선발 전환·이닝이터 육성용)',
  },
  {
    id: 'SPEED_BASERUNNING',
    role: '타자',
    label: '스피드 · 주루 특훈',
    costBillion: 1.0,
    summary: '주력 +2~4 · 주루 판단 +4~6 · 도루 능력 +4~6',
  },
  {
    id: 'DEFENSE_DRILL',
    role: '타자',
    label: '포지션 수비 집중 펑고',
    costBillion: 1.0,
    summary: '현재 포지션 수비 범위·실책 방지 +4~6, 송구 +2 (포수는 블로킹·프레이밍, 내야는 병살 처리 포함)',
  },
  {
    id: 'BATTER_STAMINA',
    role: '타자',
    label: '체력 · 내구성 강화',
    costBillion: 0.8,
    summary: '내구성 +5~7 (부상 위험·노쇠 완화) · 누적 피로 -30',
  },
];

function clampRating(val: number, min = 25, max = 99): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function getSeasonLabUsage(career: CareerSave): {
  usedCount: number;
  remainingCount: number;
  seasonRecords: PlayerLabRecord[];
  trainedPlayerIdsThisSeason: Set<string>;
} {
  const seasonRecords = (career.playerLabRecords ?? []).filter(
    (r) => r.season === career.season
  );
  return {
    usedCount: seasonRecords.length,
    remainingCount: Math.max(0, MAX_PLAYER_LAB_SESSIONS_PER_SEASON - seasonRecords.length),
    seasonRecords,
    trainedPlayerIdsThisSeason: new Set(seasonRecords.map((r) => r.playerId)),
  };
}

export function getLearnablePitchesForPitcher(player: Player): PitchTypeName[] {
  if (player.role !== '투수') return [];
  const existing = new Set<string>([
    ...(player.ootpRatings?.pitching?.pitches ?? []).map((pt) => pt.name),
    ...(player.pitchRepertoire?.pitches ?? []).map((pt) => pt.name),
  ]);
  return LEARNABLE_PITCH_TYPES.filter((pt) => !existing.has(pt));
}

export function runPlayerLabProgram(
  career: CareerSave,
  playerId: string,
  programId: PlayerLabProgramId,
  newPitchType?: PitchTypeName
): { nextCareer: CareerSave; backupSnapshot: CareerSave; record: PlayerLabRecord } {
  const prog = PLAYER_LAB_PROGRAMS.find((p) => p.id === programId);
  if (!prog) throw new Error('유효하지 않은 집중 특훈 프로그램입니다.');

  const usage = getSeasonLabUsage(career);
  if (usage.remainingCount <= 0) {
    throw new Error(
      `시즌당 1:1 피칭랩·히팅랩 집중 특훈은 최대 ${MAX_PLAYER_LAB_SESSIONS_PER_SEASON}명까지 진행할 수 있습니다.`
    );
  }
  if (usage.trainedPlayerIdsThisSeason.has(playerId)) {
    throw new Error('해당 선수는 이번 시즌에 이미 1:1 집중 특훈을 수료했습니다.');
  }

  const orig = career.players[playerId];
  if (!orig || orig.teamId !== career.playerTeamId) {
    throw new Error('우리 구단 소속 선수만 집중 특훈에 배정할 수 있습니다.');
  }
  if (
    orig.rosterTier === '은퇴' ||
    orig.rosterTier === '해외이적' ||
    orig.rosterTier === 'FA' ||
    orig.rosterTier === '제외후보' ||
    orig.rosterTier === '대기'
  ) {
    throw new Error('현역 로스터(1군·2군·육성) 선수만 특훈할 수 있습니다.');
  }
  if (orig.injury) {
    throw new Error(`부상 중(${orig.injury.description})인 선수는 1:1 집중 특훈에 배정할 수 없습니다.`);
  }
  if (isMilitaryServing(orig.militaryStatus)) {
    throw new Error('군 복무 중인 선수는 1:1 집중 특훈에 배정할 수 없습니다.');
  }
  if (orig.overseasTrainingLocation) {
    throw new Error(`현재 ${orig.overseasTrainingLocation} 해외연수 중인 선수는 동시에 특훈할 수 없습니다.`);
  }
  if (isPlayerOnNationalTeamDuty(orig, career.gamesPlayed)) {
    throw new Error('국가대표 소집 중인 선수는 1:1 집중 특훈에 배정할 수 없습니다.');
  }
  if (orig.role !== prog.role) {
    throw new Error(`'${prog.label}' 프로그램은 ${prog.role} 전용입니다.`);
  }
  if (
    career.finances.cashBalanceBillion !== null &&
    career.finances.cashBalanceBillion < prog.costBillion
  ) {
    throw new Error(
      `특훈 비용(${prog.costBillion}억 원)이 부족합니다. (보유 ${career.finances.cashBalanceBillion.toFixed(1)}억 원)`
    );
  }

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const p = next.players[playerId];
  const dateStr = getCareerCurrentIsoDate(next);

  const ootp = ensurePlayerOotpRatingsInPlace(p);
  const ageBonus = p.age <= 24 ? 2 : p.age <= 28 ? 1 : 0;
  const prevOvr = p.ability;
  const prevPot = p.potential;
  let resultSummary = '';
  let pitchAdded: string | undefined;
  const extraChanged: { label: string; prev: number; next: number }[] = [];
  const raise = (cur: number, gain: number, label: string): number => {
    const nextVal = Math.max(cur, clampRating(cur + gain));
    if (nextVal !== cur) extraChanged.push({ label, prev: cur, next: nextVal });
    return nextVal;
  };
  const gainText = (): string => {
    const parts = extraChanged.map((c) => `${c.label} ${c.prev}→${c.next}`);
    return parts.length > 0 ? parts.join(' · ') : '이미 상한에 도달한 능력치라 추가 상승 없음';
  };

  if (programId === 'NEW_PITCH') {
    const pit = ootp.pitching;
    if (!pit) throw new Error('투수 세부능력치 데이터가 없습니다.');
    const learnable = getLearnablePitchesForPitcher(p);
    const chosen = newPitchType && learnable.includes(newPitchType) ? newPitchType : learnable[0];
    if (!chosen) {
      throw new Error(`${p.name} 선수는 이미 주요 구종을 모두 보유하고 있습니다.`);
    }
    const baseCur = clampRating(Math.round(p.ability * 0.78 + ageBonus * 2), 52, 74);
    const basePot = clampRating(Math.max(baseCur + 6, Math.round(p.potential * 0.88)), 62, 86);
    pit.pitches.push({
      name: chosen,
      cur: baseCur,
      pot: basePot,
      usagePct: 12,
      source: 'verified',
    });
    // Normalize usagePct to 100
    const sumUse = pit.pitches.reduce((s, x) => s + (x.usagePct ?? 15), 0);
    if (sumUse > 0) {
      for (const x of pit.pitches) {
        x.usagePct = Math.max(5, Math.round(((x.usagePct ?? 15) / sumUse) * 100));
      }
    }
    pit.stuff.cur = clampRating(pit.stuff.cur + 2 + (ageBonus > 0 ? 1 : 0));
    pit.stuff.pot = Math.max(pit.stuff.pot, pit.stuff.cur);
    pit.hitPrevent.cur = clampRating(pit.hitPrevent.cur + 2);
    pit.hitPrevent.pot = Math.max(pit.hitPrevent.pot, pit.hitPrevent.cur);
    pitchAdded = chosen;
    resultSummary = `신규 구종 [${chosen} ${baseCur}/${basePot}] 장착 성공 · 구위 +${2 + (ageBonus > 0 ? 1 : 0)}`;
  } else if (programId === 'DRIVELINE_VELO') {
    const pit = ootp.pitching;
    if (!pit) throw new Error('투수 세부능력치 데이터가 없습니다.');
    const prevAvg = pit.avgVelocityKmh;
    const prevMax = pit.maxVelocityKmh;
    const avgGain = Number((1.5 + ageBonus * 0.4).toFixed(1));
    const maxGain = Number((1.8 + ageBonus * 0.4).toFixed(1));
    pit.avgVelocityKmh = Number(
      Math.max(prevAvg, Math.min(156.5, prevAvg + avgGain)).toFixed(1)
    );
    pit.maxVelocityKmh = Number(
      Math.max(prevMax, Math.min(161.5, prevMax + maxGain)).toFixed(1)
    );
    const actualAvgGain = Number((pit.avgVelocityKmh - prevAvg).toFixed(1));
    const stuffGain = 3 + ageBonus;
    pit.stuff.cur = clampRating(pit.stuff.cur + stuffGain);
    pit.stuff.pot = clampRating(Math.max(pit.stuff.pot + 1, pit.stuff.cur));
    const ctrlPenalty = actualAvgGain > 0 && pit.avgVelocityKmh >= 151 ? -1 : 0;
    if (ctrlPenalty !== 0) {
      pit.control.cur = clampRating(pit.control.cur + ctrlPenalty);
    }
    resultSummary =
      actualAvgGain > 0
        ? `평균 구속 +${actualAvgGain}km/h (${pit.avgVelocityKmh}km/h) · 최고 ${pit.maxVelocityKmh}km/h · 구위 +${stuffGain}${ctrlPenalty ? ' · 제구 -1' : ''}`
        : `최고 구속 상한 도달 (${pit.avgVelocityKmh}/${pit.maxVelocityKmh}km/h 유지) · 구위 +${stuffGain}`;
  } else if (programId === 'COMMAND_CLINIC') {
    const pit = ootp.pitching;
    if (!pit) throw new Error('투수 세부능력치 데이터가 없습니다.');
    const ctrlGain = 4 + ageBonus;
    const hrGain = 2 + (ageBonus > 0 ? 1 : 0);
    pit.control.cur = clampRating(pit.control.cur + ctrlGain);
    pit.control.pot = clampRating(Math.max(pit.control.pot + 1, pit.control.cur));
    pit.hrPrevent.cur = clampRating(pit.hrPrevent.cur + hrGain);
    pit.hrPrevent.pot = clampRating(Math.max(pit.hrPrevent.pot, pit.hrPrevent.cur));
    resultSummary = `제구력 +${ctrlGain} · 피홈런 억제 +${hrGain}`;
  } else if (programId === 'BULK_UP_POWER') {
    const bat = ootp.batting;
    if (!bat) throw new Error('타자 세부능력치 데이터가 없습니다.');
    const hrGain = 4 + ageBonus;
    const gapGain = 2 + (ageBonus > 0 ? 1 : 0);
    bat.hrPower.cur = clampRating(bat.hrPower.cur + hrGain);
    bat.hrPower.pot = clampRating(Math.max(bat.hrPower.pot + 2, bat.hrPower.cur));
    bat.gapPower.cur = clampRating(bat.gapPower.cur + gapGain);
    bat.gapPower.pot = clampRating(Math.max(bat.gapPower.pot, bat.gapPower.cur));
    ootp.baserunning.speed = clampRating(ootp.baserunning.speed - 2);
    resultSummary = `홈런 파워 +${hrGain} · 갭 파워 +${gapGain} · 주력 -2`;
  } else if (programId === 'PLATE_DISCIPLINE') {
    const bat = ootp.batting;
    if (!bat) throw new Error('타자 세부능력치 데이터가 없습니다.');
    const eyeGain = 5 + ageBonus;
    const kGain = 2 + (ageBonus > 0 ? 1 : 0);
    bat.eye.cur = clampRating(bat.eye.cur + eyeGain);
    bat.eye.pot = clampRating(Math.max(bat.eye.pot + 1, bat.eye.cur));
    bat.avoidK.cur = clampRating(bat.avoidK.cur + kGain);
    bat.avoidK.pot = clampRating(Math.max(bat.avoidK.pot, bat.avoidK.cur));
    resultSummary = `선구안 +${eyeGain} · 삼진 회피 +${kGain}`;
  } else if (programId === 'PITCHER_STAMINA') {
    const pit = ootp.pitching;
    if (!pit) throw new Error('투수 세부능력치 데이터가 없습니다.');
    pit.stamina = raise(pit.stamina, 5 + ageBonus, '체력');
    ootp.personality.durability = raise(ootp.personality.durability, 3 + (ageBonus > 0 ? 1 : 0), '내구성');
    const prevFatigue = p.fatigue;
    p.fatigue = Math.max(0, p.fatigue - 25);
    resultSummary = `${gainText()}${prevFatigue > p.fatigue ? ` · 피로 ${prevFatigue}→${p.fatigue}` : ''}`;
  } else if (programId === 'BATTER_STAMINA') {
    ootp.personality.durability = raise(ootp.personality.durability, 5 + ageBonus, '내구성');
    const prevFatigue = p.fatigue;
    p.fatigue = Math.max(0, p.fatigue - 30);
    resultSummary = `${gainText()}${prevFatigue > p.fatigue ? ` · 피로 ${prevFatigue}→${p.fatigue}` : ''}`;
  } else if (programId === 'SPEED_BASERUNNING') {
    const run = ootp.baserunning;
    run.speed = raise(run.speed, 2 + ageBonus, '주력');
    run.baserunning = raise(run.baserunning, 4 + ageBonus, '주루 판단');
    run.stealAbility = raise(run.stealAbility, 4 + ageBonus, '도루 능력');
    resultSummary = gainText();
  } else if (programId === 'DEFENSE_DRILL') {
    const def = ootp.defense;
    const g = 4 + ageBonus;
    if (p.position === 'C') {
      def.catcherBlocking = raise(def.catcherBlocking, g, '블로킹');
      def.catcherFraming = raise(def.catcherFraming, g, '프레이밍');
      def.catcherArm = raise(def.catcherArm, 2, '포수 송구');
    } else if (['LF', 'CF', 'RF'].includes(p.position)) {
      def.outfieldRange = raise(def.outfieldRange, g, '외야 범위');
      def.outfieldError = raise(def.outfieldError, g, '외야 실책 방지');
      def.outfieldArm = raise(def.outfieldArm, 2, '외야 송구');
    } else {
      def.infieldRange = raise(def.infieldRange, g, '내야 범위');
      def.infieldError = raise(def.infieldError, g, '내야 실책 방지');
      def.turnDP = raise(def.turnDP, g, '병살 처리');
      def.infieldArm = raise(def.infieldArm, 2, '내야 송구');
    }
    resultSummary = gainText();
  } else {
    const bat = ootp.batting;
    if (!bat) throw new Error('타자 세부능력치 데이터가 없습니다.');
    const babipGain = 4 + ageBonus;
    const kGain = 3 + (ageBonus > 0 ? 1 : 0);
    bat.babip.cur = clampRating(bat.babip.cur + babipGain);
    bat.babip.pot = clampRating(Math.max(bat.babip.pot + 1, bat.babip.cur));
    bat.avoidK.cur = clampRating(bat.avoidK.cur + kGain);
    bat.avoidK.pot = clampRating(Math.max(bat.avoidK.pot, bat.avoidK.cur));
    resultSummary = `인플레이 타구(BABIP) +${babipGain} · 삼진 회피 +${kGain}`;
  }

  // Sync legacy fields & recalculate OVR/POT cleanly
  syncLegacyRatingsFromOotpInPlace(p, false);
  const clampedOvr = Math.max(prevOvr, p.ability);
  const clampedPot = Math.max(prevPot, p.potential, clampedOvr);
  if (clampedOvr !== p.ability || clampedPot !== p.potential) {
    p.ability = clampedOvr;
    p.potential = clampedPot;
    syncLegacyRatingsFromOotpInPlace(p, true);
  }
  p.form = Math.min(4, p.form + 1);

  const ovrDelta = p.ability - prevOvr;
  const potDelta = p.potential - prevPot;
  if (ovrDelta > 0 || potDelta > 0) {
    resultSummary += ` (OVR ${prevOvr}→${p.ability}, POT ${prevPot}→${p.potential})`;
  }

  ootp.growthHistory = [
    {
      season: next.season,
      date: dateStr,
      age: p.age,
      prevOvr,
      newOvr: p.ability,
      prevPot,
      newPot: p.potential,
      changedFields: [
        { label: '종합 OVR', prev: prevOvr, next: p.ability },
        ...extraChanged,
        ...(potDelta > 0 ? [{ label: '잠재력 POT', prev: prevPot, next: p.potential, isPot: true }] : []),
      ],
      reason: `[1:1 랩] ${prog.label}: ${resultSummary}`,
    },
    ...(ootp.growthHistory ?? []),
  ].slice(0, 12);

  if (next.finances.cashBalanceBillion !== null) {
    next.finances.cashBalanceBillion = Number(
      (next.finances.cashBalanceBillion - prog.costBillion).toFixed(2)
    );
    next.finances.krwCashPaidBillion = Number(
      ((next.finances.krwCashPaidBillion ?? 0) + prog.costBillion).toFixed(2)
    );
    next.finances.seasonExpenseBillion = Number(
      ((next.finances.seasonExpenseBillion ?? 0) + prog.costBillion).toFixed(2)
    );
    next.finances.operatingExpenseBillion = Number(
      ((next.finances.operatingExpenseBillion ?? 0) + prog.costBillion).toFixed(2)
    );
  } else if (prog.costBillion > 0) {
    next.finances.krwUnpaidBillion = Number(
      (next.finances.krwUnpaidBillion + prog.costBillion).toFixed(2)
    );
    if (!next.finances.obligations) next.finances.obligations = [];
    next.finances.obligations.unshift({
      id: `obl-lab-${Date.now()}-${playerId}`,
      label: `1:1 피칭/히팅랩 특훈 (${p.name} · ${prog.label})`,
      currency: 'KRW',
      amount: prog.costBillion,
      paidAmount: 0,
    });
  }

  const record: PlayerLabRecord = {
    id: `lab-${Date.now()}-${playerId}`,
    season: next.season,
    date: dateStr,
    playerId: p.id,
    playerName: p.name,
    position: p.position,
    programId,
    programLabel: prog.label,
    pitchAdded,
    costBillion: prog.costBillion,
    resultSummary,
  };

  next.playerLabRecords = [record, ...(next.playerLabRecords ?? [])].slice(0, 40);
  next.transactionLogs.unshift({
    id: `tx-lab-${Date.now()}`,
    date: dateStr,
    type: '재정',
    teamId: next.playerTeamId,
    summary: `[1:1 피칭/히팅랩] ${p.name} · ${prog.label} (${prog.costBillion}억) — ${resultSummary}`,
  });

  pushNews(next, {
    date: dateStr,
    category: '구단사건',
    headline: `[1:1 집중 랩] ${KBO_TEAMS[next.playerTeamId].shortName} ${p.name}, '${prog.label}' 수료`,
    body: `${KBO_TEAMS[next.playerTeamId].name} ${p.name}(${p.position}) 선수가 전담 1:1 집중 특훈을 마쳤습니다. ${resultSummary}.`,
    teamId: next.playerTeamId,
    isHighlight: programId === 'NEW_PITCH' || ovrDelta >= 2,
  });

  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, record };
}
