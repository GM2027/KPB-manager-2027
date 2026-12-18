import { CareerSave, Player, TeamId } from '../types/kbo';
import { KBO_TEAMS } from './kboTeams';
import { ensurePlayerOotpRatingsInPlace } from '../engine/ootpRatingsEngine';
import { ensurePlayerPositionProficiencyInPlace } from '../engine/positionEngine';
import { isAssumedMilitaryStatus, isMilitaryResolved, isMilitaryServing } from '../engine/militaryEngine';
import {
  AUDIT_BIO_FIXES,
  AUDIT_DEPARTURES,
  AUDIT_MILITARY_COMPLETED,
  AUDIT_MILITARY_SERVING,
  AUDIT_OFFICIAL_RECORDS,
  AUDIT_POSITION_CHANGES,
  AUDIT_RATING_CHANGES,
  AUDIT_UNIFORM_NUMBERS,
  ROSTER_AUDIT_ID,
} from './rosterAudit20261213Data';

const ACTIVE_TIERS = new Set<Player['rosterTier']>(['1군', '2군', '육성']);
const INACTIVE_TIERS = new Set<Player['rosterTier']>(['FA', '은퇴', '해외이적', '제외후보']);
const UNIFORM_AUDIT_ID = `${ROSTER_AUDIT_ID}-uniform`;
/** 성태훈 FA 보상선수: 강인건 SSG → 삼성 (2026-12-11 지명) */
const COMPENSATION_TRANSFER = { id: '2026-SSG-57', name: '강인건', from: 'SSG' as TeamId, to: '삼성' as TeamId };

const militaryById = new Map(AUDIT_MILITARY_SERVING.map((m) => [m.id, m]));
const departureById = new Map(AUDIT_DEPARTURES.map((d) => [d.id, d]));
const ratingById = new Map(AUDIT_RATING_CHANGES.map((r) => [r[0], r]));
const positionById = new Map(AUDIT_POSITION_CHANGES.map((r) => [r[0], r]));
const completedIds = new Set(AUDIT_MILITARY_COMPLETED);

export const ROSTER_AUDIT_PLAYER_IDS: readonly string[] = Array.from(
  new Set([
    ...militaryById.keys(),
    ...departureById.keys(),
    ...ratingById.keys(),
    ...positionById.keys(),
    ...completedIds,
    ...Object.keys(AUDIT_BIO_FIXES),
    ...Object.keys(AUDIT_OFFICIAL_RECORDS),
    COMPENSATION_TRANSFER.id,
  ])
);

function applyBio(p: Player): void {
  const fix = AUDIT_BIO_FIXES[p.id];
  if (!fix) return;
  if (fix.heightCm && fix.weightKg) {
    const blank = p.heightCm == null || p.weightKg == null;
    if (blank || (fix.oldBody && p.heightCm === fix.oldBody[0] && p.weightKg === fix.oldBody[1])) {
      p.heightCm = fix.heightCm;
      p.weightKg = fix.weightKg;
    }
  }
  if (fix.school && (!p.school || p.school === fix.oldSchool)) p.school = fix.school;
  if (fix.acquisitionInfo && (!p.acquisitionInfo || p.acquisitionInfo.label === fix.oldAcquisitionLabel)) {
    p.acquisitionInfo = { ...fix.acquisitionInfo };
    p.draftYear = fix.acquisitionInfo.draftYear;
  }
  if (fix.kboOfficialId && (p.kboOfficialId ?? undefined) === fix.oldKboOfficialId) p.kboOfficialId = fix.kboOfficialId;
}

function applyOfficialRecords(p: Player): void {
  const rec = AUDIT_OFFICIAL_RECORDS[p.id];
  if (!rec) return;
  const official = new Map(rec.records.map((r) => [`${r.season}`, r]));
  const seasons = new Map<string, NonNullable<Player['historicalSeasons']>[number]>();
  // 게임 진행으로 쌓인 2027 이후 기록은 그대로 두고 2026까지의 기록만 공식 값으로 맞춤
  const kept = (p.historicalSeasons ?? []).filter((r) => r.season > 2026 || !official.has(`${r.season}`));
  for (const r of rec.records) seasons.set(`${r.season}-${r.team}`, { ...r });
  p.historicalSeasons = [...kept, ...seasons.values()].sort((a, b) => b.season - a.season);

  const cur = p.careerStats as unknown as Record<string, number> | undefined;
  // 2027 이후 시즌이 아직 통산에 합산되지 않았다면 공식 통산 값을 그대로 사용
  const hasLaterSeasons = kept.some((r) => r.season > 2026);
  const next: Record<string, number> = { ...rec.career };
  if (hasLaterSeasons && cur && typeof cur.G === 'number') {
    const baseG = rec.base?.G ?? 0;
    if (cur.G < baseG) return;
    // 이미 2027 이후 성적이 합산된 세이브는 정정 전 기본값과의 차이만 반영
    for (const k of Object.keys(rec.career)) {
      const grown = (cur[k] ?? 0) - (rec.base?.[k] ?? 0);
      if (grown > 0 && cur.G > baseG) next[k] += grown;
    }
  }
  p.careerStats = next as unknown as Player['careerStats'];
  if (p.role === '타자') {
    p.careerHits = next.H;
    p.careerHR = next.HR;
  } else {
    p.careerWins = next.W;
    p.careerSO = next.SO;
  }
  if (p.id.startsWith('reserve2027-') || p.id.includes('-육성-')) p.careerSeasons = next.seasons;
}

/** 지명 연도를 정정한 선수의 연차가 입단 이후 햇수를 넘지 않도록 조정 */
function clampServiceToDraftYear(p: Player, season: number): void {
  const draftYear = AUDIT_BIO_FIXES[p.id]?.acquisitionInfo?.draftYear;
  if (!draftYear || p.acquisitionInfo?.draftYear !== draftYear) return;
  const span = Math.max(1, season - draftYear);
  if (p.serviceYears > span) {
    p.serviceYears = span;
    p.registrationDays = Math.min(p.registrationDays ?? 0, span * 145);
  }
  if (p.careerStats && !AUDIT_OFFICIAL_RECORDS[p.id] && p.careerStats.seasons > span) {
    p.careerStats = { ...p.careerStats, seasons: span };
  }
}

function applyRating(p: Player): void {
  const spec = ratingById.get(p.id);
  if (!spec) return;
  const [, dOvr, dPot, reason] = spec;
  const prevOvr = p.ability;
  const prevPot = p.potential;
  p.ability = Math.max(35, Math.min(95, p.ability + dOvr));
  p.potential = Math.max(p.ability, Math.min(95, p.potential + dPot));
  const delta = p.ability - prevOvr;
  // 원본 DB 객체를 공유할 수 있어 복사 후 수정
  const shift = (src: unknown) => {
    if (!src) return src;
    const out: Record<string, number> = { ...(src as Record<string, number>) };
    for (const k of Object.keys(out)) {
      if (['injury_resistance', 'stamina_proxy', 'availability', 'speed', 'arm'].includes(k)) continue;
      if (typeof out[k] === 'number') out[k] = Math.max(20, Math.min(99, out[k] + delta));
    }
    if (typeof out.overall_pitching === 'number') out.overall_pitching = p.ability;
    if (typeof out.overall_offense === 'number') out.overall_offense = p.ability;
    return out;
  };
  if (p.v18Ratings) {
    p.v18Ratings = {
      ...p.v18Ratings,
      overall: p.ability,
      potential: p.potential,
      batting: shift(p.v18Ratings.batting) as NonNullable<Player['v18Ratings']>['batting'],
      pitching: shift(p.v18Ratings.pitching) as NonNullable<Player['v18Ratings']>['pitching'],
    };
  }
  if (p.v18Evaluation) p.v18Evaluation = { ...p.v18Evaluation, ovr: p.ability, pot: p.potential };
  if (p.ootpRatings) {
    const growthHistory = p.ootpRatings.growthHistory;
    p.ootpRatings = undefined;
    ensurePlayerOotpRatingsInPlace(p);
    if (growthHistory) p.ootpRatings!.growthHistory = growthHistory;
  }
  p.rebalanceMeta = {
    prevOvr,
    prevPot,
    newOvr: p.ability,
    newPot: p.potential,
    ovrDelta: delta,
    potDelta: p.potential - prevPot,
    tier: ROSTER_AUDIT_ID,
    reason,
  };
}

function applyPosition(p: Player): void {
  const spec = positionById.get(p.id);
  if (!spec || p.position !== spec[1]) return;
  p.position = spec[2];
  p.secondaryPositions = [...spec[3]];
  p.positionProficiency = { ...p.positionProficiency, [spec[2]]: Math.max(84, p.positionProficiency?.[spec[2]] ?? 0) };
  ensurePlayerPositionProficiencyInPlace(p);
}

/** 병역·은퇴·방출 상태 정정. 게임 안에서 이미 이적·입대·전역한 선수는 유지 */
function applyStatus(p: Player): boolean {
  const mil = militaryById.get(p.id);
  if (mil) {
    if (p.teamId !== mil.teamId || !ACTIVE_TIERS.has(p.rosterTier)) return false;
    if (p.militaryChangedInGame || isMilitaryServing(p.militaryStatus)) return false;
    if (isMilitaryResolved(p.militaryStatus) && !isAssumedMilitaryStatus(p)) return false;
    p.militaryStatus = '복무 중';
    p.militaryServiceBranch = mil.branch;
    p.militaryEnlistDate = mil.enlistDate;
    p.militaryDischargeDate = mil.dischargeDate;
    p.militaryEnlistedSeason = Number(mil.enlistDate.slice(0, 4));
    p.militaryEnlistedRound = 0;
    p.militaryReturnSeason = mil.returnSeason;
    p.militaryReturnRound = mil.returnRound;
    p.militaryNote =
      mil.branch === '상무'
        ? `${mil.enlistDate} 상무 입대 (군보류) · ${mil.dischargeDate} 전역 예정`
        : `${mil.enlistDate} KBO 군보류 공시 · 전역일은 18개월 기준 추정`;
    p.dataVerification = { ...p.dataVerification, militarySource: 'KBO 선수 이동 현황 군보류 공시' };
    p.rosterTier = '대기';
    p.gameDayActive = false;
    return true;
  }
  if (completedIds.has(p.id) && !p.militaryChangedInGame && isAssumedMilitaryStatus(p)) {
    p.militaryStatus = '군필';
    p.militaryNote = '2025-05 상무 입대 후 전역 · 2027 보류선수 명단 복귀 (군필)';
    return false;
  }
  const dep = departureById.get(p.id);
  if (dep) {
    if (p.teamId !== dep.teamId || !ACTIVE_TIERS.has(p.rosterTier)) return false;
    const note = `${KBO_TEAMS[dep.teamId].shortName} ${dep.note}`;
    p.formerTeamId = dep.teamId;
    p.rosterTier = dep.tier;
    p.gameDayActive = false;
    p.uniformNumber = undefined;
    p.releasedAfter2026 = true;
    p.releaseDate = dep.date;
    p.releaseNote = note;
    p.contract = { ...p.contract, status: '만료', yearsRemaining: 0, isFAEligible: false, note };
    p.careerTeamHistory = (p.careerTeamHistory ?? [])
      .filter((h) => (h.fromSeason ?? 0) < 2027)
      .map((h) => (!h.toSeason ? { ...h, toSeason: 2026 } : { ...h }));
    return true;
  }
  return false;
}

function applyCompensationTransfer(p: Player): boolean {
  const spec = COMPENSATION_TRANSFER;
  if (p.id !== spec.id || p.teamId !== spec.from || !ACTIVE_TIERS.has(p.rosterTier)) return false;
  const note = '성태훈 FA 보상선수 지명 (2026-12-11 삼성 발표)';
  p.teamId = spec.to;
  p.isOneClubMan = false;
  p.clubTenureSeasons = 1;
  p.uniformNumber = undefined;
  p.careerTeamHistory = [
    ...(p.careerTeamHistory ?? [])
      .filter((h) => (h.fromSeason ?? 0) < 2027)
      .map((h) => (!h.toSeason ? { ...h, toSeason: 2026 } : { ...h })),
    { teamLabel: KBO_TEAMS[spec.to].name, teamId: spec.to, league: 'KBO', fromSeason: 2027, note },
  ];
  return true;
}

/**
 * 점검 결과를 선수별 1회만 반영. 소속·신분이 바뀐 선수의 이전 구단을 돌려줌.
 * - allowStatus: 2027 시즌 세이브에서만 소속·병역 상태 변경 / allowTransfer: 개막 전 세이브에서만 보상선수 이적
 * - 에디터로 수정한 선수는 제외
 */
export function applyRosterAuditToPlayersInPlace(
  players: Record<string, Player>,
  options: { season: number; editorTouchedIds?: ReadonlySet<string>; allowStatus: boolean; allowTransfer: boolean }
): { playerId: string; fromTeamId: TeamId }[] {
  const moved: { playerId: string; fromTeamId: TeamId }[] = [];
  for (const id of ROSTER_AUDIT_PLAYER_IDS) {
    const p = players[id];
    if (!p || p.ratingAdjustmentIds?.includes(ROSTER_AUDIT_ID) || options.editorTouchedIds?.has(id)) continue;
    const fromTeamId = p.teamId;
    applyBio(p);
    applyOfficialRecords(p);
    clampServiceToDraftYear(p, options.season);
    applyPosition(p);
    applyRating(p);
    if (options.allowStatus && applyStatus(p)) moved.push({ playerId: id, fromTeamId });
    if (options.allowTransfer && applyCompensationTransfer(p)) moved.push({ playerId: id, fromTeamId });
    p.ratingAdjustmentIds = [...(p.ratingAdjustmentIds ?? []), ROSTER_AUDIT_ID];
  }
  return moved;
}

/**
 * 등번호를 KBO 등록 번호로 정정 (선수별 1회)
 * - 번호가 겹치면 공식 번호가 없는 2027 신인·군 복무 선수만 빈 번호로 옮기고, 그 외에는 기존 번호 유지
 */
export function applyRosterAuditUniformNumbersInPlace(
  career: CareerSave,
  editorTouchedIds: ReadonlySet<string>,
  allocateFree: (teamId: TeamId, playerId: string) => number
): void {
  const isNewGame = career.phase === 'INTRO';
  const targets = AUDIT_UNIFORM_NUMBERS.filter(([id, old]) => {
    const p = career.players[id];
    return (
      p &&
      !INACTIVE_TIERS.has(p.rosterTier) &&
      (isNewGame || p.uniformNumber === old) &&
      !p.ratingAdjustmentIds?.includes(UNIFORM_AUDIT_ID) && !editorTouchedIds.has(id)
    );
  });
  if (targets.length === 0) return;
  const holderOf = (teamId: TeamId, n: number, selfId: string) =>
    Object.values(career.players).find(
      (x) =>
        x.id !== selfId &&
        x.teamId === teamId &&
        x.uniformNumber === n &&
        !INACTIVE_TIERS.has(x.rosterTier)
    );
  // 서로 번호를 주고받는 경우가 있어 바뀌는 것이 없을 때까지 반복
  // 게임 규칙: 육성선수는 세 자릿수(101~139), 정식선수는 0~99번만 사용
  let pending = targets.filter(([id, , next]) => (career.players[id].rosterTier === '육성') === next >= 100);
  for (let changed = true; changed; ) {
    changed = false;
    pending = pending.filter(([id, , next]) => {
      const p = career.players[id];
      if (holderOf(p.teamId, next, id)) return true;
      p.uniformNumber = next;
      changed = true;
      return false;
    });
  }
  for (const [id, , next] of pending) {
    const p = career.players[id];
    const holder = holderOf(p.teamId, next, id);
    if (!holder || next >= 100 || editorTouchedIds.has(holder.id)) continue;
    if (!holder.id.startsWith('D2027') && !isMilitaryServing(holder.militaryStatus)) continue;
    p.uniformNumber = next;
    holder.uniformNumber = allocateFree(holder.teamId, holder.id);
  }
  for (const [id] of targets) {
    const p = career.players[id];
    p.ratingAdjustmentIds = [...(p.ratingAdjustmentIds ?? []), UNIFORM_AUDIT_ID];
  }
}
