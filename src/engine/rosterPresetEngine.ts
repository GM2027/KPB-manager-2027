import { syncLineupPinsToLineupInPlace } from './lineupPinEngine';
import { CareerSave, Player, RosterPreset } from '../types/kbo';
import { cloneCareerState } from './cloneCareerState';
import { recordPlayerDemotionDissatisfactionInPlace } from './dissatisfactionEngine';
import { isPlayerOnNationalTeamDuty } from './franchiseSystems';
import { syncActingCaptainInPlace } from './leagueLifeEngine';
import { reconcileTeamLineupPositionsInPlace } from './lineupValidationEngine';
import { isMilitaryServing } from './militaryEngine';
import { getCurrentCareerDate } from './salaryCapEngine';
import { getKboFirstTeamRosterLimits } from './transactions';

/** 저장할 수 있는 로스터 구성 수 */
export const MAX_ROSTER_PRESETS = 6;

/** 현재 1군 명단·타순·선발·불펜 보직·출장 명단을 저장 (같은 이름이면 덮어쓰기) */
export function saveRosterPreset(career: CareerSave, rawName: string): CareerSave {
  const name = rawName.trim().slice(0, 20);
  if (!name) throw new Error('저장할 로스터 이름을 입력하세요.');
  const next = cloneCareerState(career);
  const list = next.rosterPresets ?? [];
  const existing = list.find((x) => x.name === name);
  if (!existing && list.length >= MAX_ROSTER_PRESETS) {
    throw new Error(`로스터는 최대 ${MAX_ROSTER_PRESETS}개까지 저장할 수 있습니다. 쓰지 않는 로스터를 먼저 삭제하세요.`);
  }
  const t = next.teams[next.playerTeamId];
  const first = Object.values(next.players).filter(
    (p) => p.teamId === next.playerTeamId && p.rosterTier === '1군'
  );
  const preset: RosterPreset = {
    id: existing?.id ?? `roster-preset-${next.season}-${list.length}-${Date.now()}`,
    name,
    teamId: next.playerTeamId,
    savedDate: getCurrentCareerDate(next).isoDate,
    firstTeamIds: first.map((p) => p.id),
    gameDayActiveIds: first.filter((p) => p.gameDayActive).map((p) => p.id),
    lineupOrder: [...t.lineupOrder],
    lineupPositions: { ...t.lineupPositions },
    rotationOrder: [...t.rotationOrder],
    bullpenOrder: [...t.bullpenOrder],
    benchOrder: [...t.benchOrder],
    pitchRoles: Object.fromEntries(
      first.filter((p) => p.pitchRole).map((p) => [p.id, { role: p.pitchRole!, locked: p.pitchRoleLockedByUser }])
    ),
  };
  next.rosterPresets = existing ? list.map((x) => (x.id === existing.id ? preset : x)) : [...list, preset];
  next.updatedAt = new Date().toISOString();
  return next;
}

export function deleteRosterPreset(career: CareerSave, presetId: string): CareerSave {
  const next = cloneCareerState(career);
  next.rosterPresets = (next.rosterPresets ?? []).filter((x) => x.id !== presetId);
  next.updatedAt = new Date().toISOString();
  return next;
}

/** 저장된 선수를 지금 1군에 둘 수 없는 이유 (가능하면 null) */
function getUnavailableReason(career: CareerSave, p: Player | undefined): string | null {
  if (!p || p.teamId !== career.playerTeamId) return '팀을 떠남';
  if (isMilitaryServing(p.militaryStatus)) return '군 복무 중';
  if (p.rosterTier !== '1군' && p.rosterTier !== '2군') return '1군 등록 불가';
  if (p.overseasTrainingLocation) return '해외연수 중';
  if (p.rehabReplacedByPlayerId) return '재활 명단';
  if (p.rosterTier === '2군' && p.injury) return '부상';
  if (p.rosterTier === '2군' && isPlayerOnNationalTeamDuty(p, career.gamesPlayed)) return '국가대표 차출 중';
  return null;
}

export interface RosterPresetPreview {
  callUps: Player[];
  demotions: Player[];
  missing: { name: string; reason: string }[];
  targetIds: string[];
}

/** 불러오면 바뀌는 내용 계산 (실제로 바꾸지는 않음) */
export function previewRosterPreset(career: CareerSave, preset: RosterPreset): RosterPresetPreview {
  const limits = getKboFirstTeamRosterLimits(career);
  const missing: RosterPresetPreview['missing'] = [];
  const available: string[] = [];
  for (const id of preset.firstTeamIds) {
    const p = career.players[id];
    const reason = getUnavailableReason(career, p);
    if (reason) missing.push({ name: p?.name ?? '기록 없는 선수', reason });
    else available.push(id);
  }
  // 정원이 저장 때보다 줄었으면 (9월 확대 엔트리 종료 등) 주전·선발이 아닌 낮은 능력치 선수부터 제외
  const core = new Set([...preset.lineupOrder, ...preset.rotationOrder]);
  available.sort(
    (a, b) =>
      Number(core.has(b)) - Number(core.has(a)) || career.players[b].ability - career.players[a].ability
  );
  const targetIds = available.slice(0, limits.maxRegistered);
  for (const id of available.slice(limits.maxRegistered)) {
    missing.push({ name: career.players[id].name, reason: '1군 정원 초과' });
  }

  // 빈 자리는 현재 1군에 있는 같은 역할 선수를 그대로 남겨 채움
  const current = Object.values(career.players).filter(
    (p) => p.teamId === career.playerTeamId && p.rosterTier === '1군'
  );
  const taken = new Set(targetIds);
  const wantCount = Math.min(limits.maxRegistered, preset.firstTeamIds.length);
  const wantPitchers = preset.firstTeamIds.filter((id) => career.players[id]?.role === '투수').length;
  const leftovers = current.filter((p) => !taken.has(p.id)).sort((a, b) => b.ability - a.ability);
  while (targetIds.length < wantCount && leftovers.length > 0) {
    const pitchers = targetIds.filter((id) => career.players[id].role === '투수').length;
    const role = pitchers < wantPitchers ? '투수' : '타자';
    const idx = Math.max(0, leftovers.findIndex((p) => p.role === role));
    const [p] = leftovers.splice(idx, 1);
    targetIds.push(p.id);
    taken.add(p.id);
  }
  return {
    callUps: targetIds.map((id) => career.players[id]).filter((p) => p.rosterTier !== '1군'),
    demotions: current.filter((p) => !taken.has(p.id)),
    missing,
    targetIds,
  };
}

/** 저장한 로스터 불러오기: 1군·2군 이동과 타순·선발·불펜·출장 명단을 한 번에 반영 */
export function applyRosterPreset(
  career: CareerSave,
  presetId: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave; preview: RosterPresetPreview } {
  const preset = (career.rosterPresets ?? []).find((x) => x.id === presetId);
  if (!preset) throw new Error('저장된 로스터를 찾을 수 없습니다.');
  if (preset.teamId !== career.playerTeamId) {
    throw new Error('다른 구단에서 저장한 로스터는 불러올 수 없습니다.');
  }
  const preview = previewRosterPreset(career, preset);
  const backupSnapshot = cloneCareerState(career);
  const next = cloneCareerState(career);
  const teamId = next.playerTeamId;
  const t = next.teams[teamId];
  const limits = getKboFirstTeamRosterLimits(next);
  const prevNextStarterId = t.rotationOrder[(t.nextStarterIdx ?? 0) % Math.max(1, t.rotationOrder.length)];

  for (const { id } of preview.demotions) {
    const p = next.players[id];
    p.rosterTier = '2군';
    p.gameDayActive = false;
    p.gameDayExcludedByUser = undefined;
    recordPlayerDemotionDissatisfactionInPlace(next, p);
  }
  for (const { id } of preview.callUps) next.players[id].rosterTier = '1군';

  const target = new Set(preview.targetIds);
  const healthy = (id: string) => target.has(id) && !next.players[id].injury;
  const isHitterSlot = (id: string) => next.players[id].role === '타자' || Boolean(next.players[id].isTwoWay);
  const isPitcherSlot = (id: string) => next.players[id].role === '투수' || Boolean(next.players[id].isTwoWay);

  for (const id of target) {
    const saved = preset.pitchRoles[id];
    const p = next.players[id];
    if (saved && p.role === '투수') {
      p.pitchRole = saved.role;
      p.pitchRoleLockedByUser = saved.locked;
    }
  }

  // 타순
  t.lineupOrder = preset.lineupOrder.filter((id) => healthy(id) && isHitterSlot(id));
  t.lineupPositions = Object.fromEntries(
    t.lineupOrder.map((id) => [id, preset.lineupPositions[id] ?? next.players[id].position])
  );
  syncLineupPinsToLineupInPlace(next);
  const restHitters = [...target].filter(
    (id) => next.players[id].role === '타자' && !t.lineupOrder.includes(id)
  );
  const savedBench = preset.benchOrder.filter((id) => restHitters.includes(id));
  t.benchOrder = [...savedBench, ...restHitters.filter((id) => !savedBench.includes(id))];

  // 선발 로테이션 (부상 선수 자리는 남은 투수 중 선발 자원 → 능력치 순으로 채움)
  t.rotationOrder = preset.rotationOrder.filter((id) => healthy(id) && isPitcherSlot(id));
  const wantRotation = Math.min(6, Math.max(5, preset.rotationOrder.length));
  const spare = [...target]
    .filter((id) => next.players[id].role === '투수' && healthy(id) && !t.rotationOrder.includes(id))
    .sort(
      (a, b) =>
        Number(next.players[b].position === 'SP') - Number(next.players[a].position === 'SP') ||
        next.players[b].ability - next.players[a].ability
    );
  while (t.rotationOrder.length < wantRotation && spare.length > 0) {
    const id = spare.shift()!;
    t.rotationOrder.push(id);
    next.players[id].pitchRole = '선발';
  }
  const restPitchers = [...target].filter(
    (id) => next.players[id].role === '투수' && !t.rotationOrder.includes(id)
  );
  const savedPen = preset.bullpenOrder.filter((id) => restPitchers.includes(id));
  t.bullpenOrder = [...savedPen, ...restPitchers.filter((id) => !savedPen.includes(id))];
  for (const id of t.bullpenOrder) {
    if (next.players[id].pitchRole === '선발') next.players[id].pitchRole = '롱릴리프';
  }
  const keptStarter = t.rotationOrder.indexOf(prevNextStarterId);
  t.nextStarterIdx = keptStarter >= 0 ? keptStarter : 0;

  // 타순에 빈자리나 포지션 중복이 있으면 벤치에서 보충
  reconcileTeamLineupPositionsInPlace(next, teamId);

  // 당일 출장 명단: 주전·선발 → 저장된 출장 선수 → 나머지 능력치 순
  const core = new Set([...t.lineupOrder, ...t.rotationOrder]);
  const savedActive = new Set(preset.gameDayActiveIds);
  const order = [...target]
    .filter((id) => !next.players[id].injury)
    .sort(
      (a, b) =>
        Number(core.has(b)) - Number(core.has(a)) ||
        Number(savedActive.has(b)) - Number(savedActive.has(a)) ||
        next.players[b].ability - next.players[a].ability
    );
  const active = new Set(order.slice(0, limits.maxGameDayActive));
  for (const id of target) {
    next.players[id].gameDayActive = active.has(id);
    if (active.has(id)) next.players[id].gameDayExcludedByUser = undefined;
  }
  syncActingCaptainInPlace(next, teamId);

  next.transactionLogs.unshift({
    id: `tx-roster-preset-${Date.now()}`,
    date: getCurrentCareerDate(next).isoDate,
    type: '엔트리',
    teamId,
    summary: `저장 로스터 적용: ${preset.name} (콜업 ${preview.callUps.length}명 · 2군행 ${preview.demotions.length}명)`,
    detail:
      [
        preview.callUps.length ? `콜업 ${preview.callUps.map((p) => p.name).join(', ')}` : '',
        preview.demotions.length ? `2군행 ${preview.demotions.map((p) => p.name).join(', ')}` : '',
        preview.missing.length ? `제외 ${preview.missing.map((m) => `${m.name}(${m.reason})`).join(', ')}` : '',
      ]
        .filter(Boolean)
        .join(' · ') || '1군 명단 변동 없이 타순·보직만 적용',
  });
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, backupSnapshot, preview };
}
