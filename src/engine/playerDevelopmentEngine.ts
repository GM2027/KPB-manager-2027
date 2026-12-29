import type {
  CareerSave,
  Coach,
  OotpPitchItem,
  PitchDevFocus,
  PitchTypeName,
  Player,
  PlayerDevApprover,
  PlayerDevHistoryEntry,
  PlayerDevKind,
  PlayerDevOutcome,
  PlayerDevProject,
  Position,
  TeamId,
} from '../types/kbo';
import { getCareerCurrentIsoDate } from './ageEngine';
import { cloneCareerState } from './cloneCareerState';
import { getFacilityEffectivenessMult } from './deepFranchise';
import { pushNews } from './franchiseSystems';
import { isMilitaryServing } from './militaryEngine';
import {
  computeOotpDefenseForPosition,
  computeOotpOverall,
  ensurePlayerOotpRatingsInPlace,
  reconcilePlayerOotpRatingsWithOvrPotInPlace,
  syncLegacyRatingsFromOotpInPlace,
  syncPitchSummaryFromOotpInPlace,
} from './ootpRatingsEngine';
import { FASTBALL_PITCHES, getPitcherOutsForDevelopment } from './pitchDevelopmentEffects';
import { AssignablePitcherRole, changePitcherRole, getPitcherAssignedRole } from './pitcherRoleEngine';
import {
  ALL_FIELD_POSITIONS,
  ensurePlayerPositionProficiencyInPlace,
  getPositionProficiency,
  NATURAL_ADJACENCY,
  trainPlayerPositionOnceInPlace,
} from './positionEngine';
import { SeededRng } from './rng';

/** 한 투수가 보유할 수 있는 구종 수 */
export const MAX_ARSENAL_SIZE = 6;
/** 구단이 동시에 진행할 수 있는 과제 수 */
export const MAX_ACTIVE_DEV_PROJECTS = 8;
/** 새 구종 하나를 이 완성도까지 다듬어야 다음 신규 구종에 도전할 수 있음 */
export const NEW_PITCH_READY_COMPLETION = 55;
/** 주 포지션으로 바꿀 수 있는 최소 숙련도 */
export const PRIMARY_CHANGE_PROFICIENCY = 80;
/** 훈련 1회분 = 팀 10경기 */
export const GAMES_PER_DEV_TICK = 10;
const MAX_POLISH_PER_SEASON = 2;
const MAX_PRIMARY_CHANGE_OVR_DROP = 3;
const AI_MAX_ACTIVE = 3;

export const ALL_DEV_PITCHES: PitchTypeName[] = [
  '포심', '투심', '싱커', '커터', '슬라이더', '스위퍼', '커브', '너클커브', '체인지업', '서클체인지업', '포크볼', '스플리터',
];
export const PITCH_DEV_FOCUSES: PitchDevFocus[] = ['균형', '구위', '제구', '변화량', '구속'];
/** 전향 대상으로 고르는 보직 (경기 운용에 쓰는 기존 보직과 같은 이름) */
export const DEV_PITCHER_ROLES: AssignablePitcherRole[] = ['선발', '롱릴리프', '중간계투', '셋업맨', '마무리'];

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const round = Math.round;
const avg = (...v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;

function hashId(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function suitabilityLabel(score: number): string {
  return score >= 80 ? '매우 적합' : score >= 65 ? '적합' : score >= 50 ? '보통' : score >= 35 ? '다소 부적합' : '부적합';
}

// ─────────────────────────────── 코치 ───────────────────────────────

const coachOf = (career: CareerSave, teamId: TeamId, role: Coach['role']) =>
  (career.coaches[teamId] ?? []).find((c) => c.role === role);

/** 담당 코치의 지도력 (공석이면 60) */
export function getDevelopmentCoach(
  career: CareerSave,
  teamId: TeamId,
  kind: PlayerDevKind,
  pos?: Position
): { name: string; rating: number } {
  if (kind === 'POSITION') {
    if (pos === 'C') {
      const c = coachOf(career, teamId, '배터리코치');
      return c ? { name: `${c.name} 배터리코치`, rating: c.subRatings?.catcherDefense ?? c.ability } : { name: '배터리코치 공석', rating: 60 };
    }
    const c = coachOf(career, teamId, '수비코치');
    const outfield = pos === 'LF' || pos === 'CF' || pos === 'RF';
    return c
      ? { name: `${c.name} 수비코치`, rating: (outfield ? c.subRatings?.outfieldDefense : c.subRatings?.infieldDefense) ?? c.ability }
      : { name: '수비코치 공석', rating: 60 };
  }
  const c = coachOf(career, teamId, '투수코치');
  if (!c) return { name: '투수코치 공석', rating: 60 };
  const dev = c.subRatings?.development ?? c.developmentRating ?? c.ability;
  const skill = kind === 'ROLE' ? (c.subRatings?.conditionMgmt ?? c.ability) : (c.subRatings?.controlCoaching ?? c.ability);
  return { name: `${c.name} 투수코치`, rating: round(avg(dev, skill)) };
}

/** 나이·성장 유형·훈련 태도·코치에 따른 훈련 속도 배율 */
function getDevSpeed(p: Player, coachRating: number): number {
  const age = p.age <= 21 ? 1.2 : p.age <= 24 ? 1.12 : p.age <= 27 ? 1.03 : p.age <= 31 ? 0.92 : p.age <= 34 ? 0.8 : 0.68;
  const curve =
    p.growthCurveProfile === '조기개화' ? (p.age <= 24 ? 1.1 : 0.95)
    : p.growthCurveProfile === '대기만성' ? (p.age >= 25 ? 1.1 : 0.96)
    : 1;
  const ethic = 1 + ((p.ootpRatings?.personality.workEthic ?? 60) - 60) * 0.004;
  const coach = 1 + (coachRating - 75) * 0.01;
  // 2군·육성 선수는 실전 부담이 적어 전향 훈련 시간이 많음
  const futures = p.rosterTier === '2군' || p.rosterTier === '육성' ? 1.1 : 1;
  return clamp(age * curve * ethic * coach * futures, 0.5, 1.6);
}

// ─────────────────────────────── 공통 조건 ───────────────────────────────

function getTrainableBlock(p: Player): string | null {
  if (p.rosterTier !== '1군' && p.rosterTier !== '2군' && p.rosterTier !== '육성') return '현역 로스터(1군·2군·육성) 선수만 훈련할 수 있습니다.';
  if (isMilitaryServing(p.militaryStatus)) return '군 복무 중에는 훈련할 수 없습니다.';
  if (p.overseasTrainingLocation) return `${p.overseasTrainingLocation} 해외연수 중에는 훈련할 수 없습니다.`;
  return null;
}

export function countActiveDevProjects(career: CareerSave, teamId: TeamId): number {
  return Object.values(career.players).filter((p) => p.teamId === teamId && getOwnDevProject(p) && !getTrainableBlock(p)).length;
}

/** 현재 구단에서 승인한 과제 (이적 전 구단의 과제는 효력이 없음) */
export function getOwnDevProject(p: Player): PlayerDevProject | null {
  return p.devProject && p.devProject.teamId === p.teamId ? p.devProject : null;
}

/** 이적 전 구단에서 남은 과제 정리 */
function dropForeignProjectInPlace(career: CareerSave, p: Player): void {
  if (p.devProject && !getOwnDevProject(p)) finishProject(career, p, '중단', '소속 변경으로 훈련 종료', getCareerCurrentIsoDate(career));
}

function seasonEntries(p: Player, season: number, kind: PlayerDevHistoryEntry['kind']): PlayerDevHistoryEntry[] {
  return (p.devHistory ?? []).filter((h) => h.season === season && h.kind === kind && h.outcome !== '중단');
}

/** 새 과제를 시작할 수 없는 이유 (없으면 null) */
export function getStartBlock(career: CareerSave, p: Player, kind: PlayerDevKind): string | null {
  const base = getTrainableBlock(p);
  if (base) return base;
  if (p.injury) return `부상 회복 중(${p.injury.daysRemaining}일 남음)이라 시작할 수 없습니다.`;
  const own = getOwnDevProject(p);
  if (own) return `이미 '${describeProject(own)}' 과제를 진행 중입니다. 한 번에 한 가지만 훈련할 수 있습니다.`;
  if (p.positionTrainingTarget && kind !== 'POSITION') return `이미 ${p.positionTrainingTarget} 포지션 훈련을 진행 중입니다.`;
  if (countActiveDevProjects(career, p.teamId) >= MAX_ACTIVE_DEV_PROJECTS) {
    return `코칭스태프가 동시에 맡을 수 있는 과제는 ${MAX_ACTIVE_DEV_PROJECTS}건까지입니다.`;
  }
  if (kind === 'POSITION' || kind === 'ROLE') {
    if (p.isTwoWay) return '투타겸업 선수는 투타겸업 설정에서 포지션과 보직을 관리합니다.';
    if (kind === 'POSITION' && p.role !== '타자') return '야수만 포지션 전향을 할 수 있습니다.';
    if (kind === 'ROLE' && p.role !== '투수') return '투수만 보직 전향을 할 수 있습니다.';
    if (seasonEntries(p, career.season, kind).length >= 1) {
      return kind === 'POSITION' ? '포지션 전향은 한 시즌에 한 번만 시도할 수 있습니다.' : '보직 전향은 한 시즌에 한 번만 시도할 수 있습니다.';
    }
    return null;
  }
  if (p.role !== '투수') return '투수만 구종을 개발할 수 있습니다.';
  const pitches = ensurePlayerOotpRatingsInPlace(p).pitching?.pitches ?? [];
  if (kind === 'PITCH_POLISH') {
    return seasonEntries(p, career.season, kind).length >= MAX_POLISH_PER_SEASON
      ? `기존 구종 집중 훈련은 한 시즌에 ${MAX_POLISH_PER_SEASON}번까지입니다.`
      : null;
  }
  if (pitches.length >= MAX_ARSENAL_SIZE) return `구종은 최대 ${MAX_ARSENAL_SIZE}개까지 보유할 수 있습니다. 활용도가 낮은 구종을 먼저 정리해 주세요.`;
  const labThisSeason = (career.playerLabRecords ?? []).some((r) => r.playerId === p.id && r.season === career.season && r.pitchAdded);
  if (labThisSeason || seasonEntries(p, career.season, kind).length >= 1) return '신규 구종은 한 시즌에 하나만 시도할 수 있습니다.';
  const raw = pitches.find((x) => x.acquiredSeason !== undefined && x.cur < NEW_PITCH_READY_COMPLETION && x.pot >= NEW_PITCH_READY_COMPLETION);
  if (raw) return `먼저 새로 익힌 ${raw.name}의 완성도를 ${NEW_PITCH_READY_COMPLETION}까지 올려야 합니다. (현재 ${raw.cur})`;
  return null;
}

// ─────────────────────────────── 구종 ───────────────────────────────

type ArmSlot = '오버핸드' | '쓰리쿼터' | '사이드암' | '언더핸드';

export function getArmSlot(p: Player): ArmSlot {
  const rep = p.pitchRepertoire;
  if (rep?.armSlot) return rep.armSlot;
  if (rep && rep.throws.includes('언')) return '언더핸드';
  if (rep && rep.throws.includes('사')) return '사이드암';
  return hashId(`${p.id}-slot`) % 3 === 0 ? '오버핸드' : '쓰리쿼터';
}

/** 구종별 요구 조건: 투구폼 궁합(%p), 유리한 구속, 제구 비중, 기본 난이도(%p), 배우기 쉬워지는 유사 구종 */
const PITCH_SPEC: Record<PitchTypeName, { slot: Partial<Record<ArmSlot, number>>; velo: number; control: number; ease: number; similar: PitchTypeName[] }> = {
  포심: { slot: { 오버핸드: 8, 쓰리쿼터: 5 }, velo: 0.6, control: 0.2, ease: 12, similar: ['투심', '싱커', '커터'] },
  투심: { slot: { 쓰리쿼터: 6, 사이드암: 10, 언더핸드: 6 }, velo: 0.4, control: 0.3, ease: 2, similar: ['포심', '싱커'] },
  싱커: { slot: { 쓰리쿼터: 3, 사이드암: 12, 언더핸드: 12, 오버핸드: -8 }, velo: 0.3, control: 0.4, ease: 0, similar: ['투심', '서클체인지업'] },
  커터: { slot: { 오버핸드: 5, 쓰리쿼터: 6, 언더핸드: -10 }, velo: 0.8, control: 0.4, ease: 2, similar: ['포심', '슬라이더'] },
  슬라이더: { slot: { 쓰리쿼터: 8, 사이드암: 6 }, velo: 0.5, control: 0.2, ease: 8, similar: ['커터', '스위퍼'] },
  스위퍼: { slot: { 쓰리쿼터: 6, 사이드암: 8, 오버핸드: -8 }, velo: 0.3, control: 0.3, ease: -2, similar: ['슬라이더', '커브'] },
  커브: { slot: { 오버핸드: 10, 쓰리쿼터: 2, 사이드암: -4, 언더핸드: -6 }, velo: 0, control: 0.4, ease: 5, similar: ['너클커브', '스위퍼'] },
  너클커브: { slot: { 오버핸드: 8, 사이드암: -10, 언더핸드: -14 }, velo: 0.4, control: 0.4, ease: -8, similar: ['커브'] },
  체인지업: { slot: { 쓰리쿼터: 4, 사이드암: 5, 언더핸드: 5 }, velo: 0, control: 0.7, ease: 5, similar: ['서클체인지업', '포크볼'] },
  서클체인지업: { slot: { 쓰리쿼터: 5, 사이드암: 6, 언더핸드: 6 }, velo: 0, control: 0.8, ease: -3, similar: ['체인지업', '싱커'] },
  포크볼: { slot: { 오버핸드: 10, 쓰리쿼터: 2, 사이드암: -14, 언더핸드: -20 }, velo: 0.5, control: 0.3, ease: -2, similar: ['스플리터', '체인지업'] },
  스플리터: { slot: { 오버핸드: 8, 쓰리쿼터: 4, 사이드암: -12, 언더핸드: -18 }, velo: 0.8, control: 0.4, ease: -4, similar: ['포크볼'] },
  // 에디터에서만 지정 (개발 목록 ALL_DEV_PITCHES 에는 넣지 않음)
  슬러브: { slot: { 쓰리쿼터: 4, 사이드암: 6 }, velo: 0.1, control: 0.3, ease: 0, similar: ['슬라이더', '커브'] },
  너클볼: { slot: {}, velo: 0, control: 0.8, ease: -20, similar: [] },
};

export interface DevAssessment {
  /** 적합도 0~100 */
  suitability: number;
  /** 성공 확률 0~1 (구종·보직) */
  successChance: number;
  expectedTicks: number;
  reasons: string[];
  coachName: string;
  coachOpinion: string;
  /** 시작할 수 없는 이유 */
  block: string | null;
}

export interface PitchAssessment extends DevAssessment {
  pitch: PitchTypeName;
}

function coachComment(score: number, name: string, subject: string, reasons: string[]): string {
  const why = reasons.length > 0 ? ` ${reasons.slice(0, 2).join(', ')}.` : '';
  const verdict =
    score >= 80 ? `${subject}, 바로 시작해도 좋습니다. 몸에 잘 맞는 선택입니다.`
    : score >= 65 ? `${subject}, 충분히 해볼 만합니다.`
    : score >= 50 ? `${subject}, 가능은 하지만 시간이 걸릴 수 있습니다.`
    : score >= 35 ? `${subject}, 기대보다 위험이 큽니다. 다른 선택지를 먼저 보시죠.`
    : `${subject}, 권하고 싶지 않습니다. 실패할 가능성이 높습니다.`;
  return `${name}: "${verdict}${why}"`;
}

/** 신규 구종 습득 평가 (나이·투구폼·구속·제구·보유 구종·성장 가능성·투수코치) */
export function assessNewPitch(career: CareerSave, p: Player, pitch: PitchTypeName): PitchAssessment {
  const o = ensurePlayerOotpRatingsInPlace(p);
  const pit = o.pitching;
  const coach = getDevelopmentCoach(career, p.teamId, 'NEW_PITCH');
  const spec = PITCH_SPEC[pitch];
  const owned = (pit?.pitches ?? []).map((x) => x.name);
  const reasons: string[] = [];
  const note = (v: number, good: string, bad: string, th = 5) => {
    if (v >= th) reasons.push(good);
    else if (v <= -th) reasons.push(bad);
    return v;
  };
  const slot = getArmSlot(p);
  const velo = pit?.avgVelocityKmh ?? 143;
  // 손 감각은 선수마다 다름 (선수·구종별 고정)
  const feel = (hashId(`${p.id}:${pitch}`) % 15) - 7;
  let score = 43 + spec.ease;
  score += note(feel, '손 감각이 이 구종에 잘 맞음', '손 감각이 잘 맞지 않음');
  score += note(p.age <= 21 ? 12 : p.age <= 24 ? 9 : p.age <= 27 ? 4 : p.age <= 30 ? -1 : p.age <= 33 ? -8 : -16, '배우기 좋은 나이', '나이 부담');
  score += note(spec.slot[slot] ?? 0, `${slot} 투구폼과 궁합이 좋음`, `${slot} 투구폼과 맞지 않음`);
  score += note(clamp((velo - 143) * 1.4 * spec.velo, -10, 10), '구속이 받쳐 줌', '구속이 부족함');
  score += note(clamp(((pit?.control.cur ?? p.ability) - 62) * 0.5 * spec.control, -9, 9), '제구가 안정적', '제구가 불안');
  const similar = spec.similar.find((x) => owned.includes(x));
  if (similar) score += note(9, `${similar} 감각을 응용할 수 있음`, '');
  score -= Math.max(0, owned.length - 3) * 5;
  score += note(clamp((p.potential - p.ability) * 0.7, 0, 9), '성장 여지가 큼', '');
  score += note(clamp((coach.rating - 72) * 0.6, -9, 12), '투수코치의 변화구 지도력이 뛰어남', '투수코치의 지도력이 아쉬움', 6);
  score += ((o.personality.adaptability ?? 60) - 60) * 0.12;
  const suitability = round(clamp(score, 5, 96));
  const successChance = clamp(0.08 + suitability * 0.0085, 0.1, 0.88);
  const speed = getDevSpeed(p, coach.rating);
  const expectedTicks = Math.max(4, round((14 - suitability * 0.08) / speed));
  const block = owned.includes(pitch) ? '이미 보유한 구종입니다.' : getStartBlock(career, p, 'NEW_PITCH');
  return {
    pitch, suitability, successChance, expectedTicks, reasons, block,
    coachName: coach.name,
    coachOpinion: coachComment(suitability, coach.name, `${pitch} 장착`, reasons),
  };
}

/** 추천 신규 구종 (적합도 순, 부족한 계열을 채우는 구종 우대) */
export function getRecommendedNewPitches(career: CareerSave, p: Player, count = 3): PitchAssessment[] {
  if (p.role !== '투수') return [];
  const owned = (ensurePlayerOotpRatingsInPlace(p).pitching?.pitches ?? []).map((x) => x.name);
  const offspeed: PitchTypeName[] = ['체인지업', '서클체인지업', '포크볼', '스플리터'];
  const hasOffspeed = owned.some((x) => offspeed.includes(x));
  const hasFastball = owned.some((x) => FASTBALL_PITCHES.has(x));
  const need = (x: PitchTypeName) =>
    (!hasOffspeed && offspeed.includes(x) ? 8 : 0) + (FASTBALL_PITCHES.has(x) ? (hasFastball ? -8 : 25) : 0) - (owned.some((y) => PITCH_SPEC[x].similar[0] === y) ? 4 : 0);
  return ALL_DEV_PITCHES.filter((x) => !owned.includes(x))
    .map((x) => assessNewPitch(career, p, x))
    .sort((a, b) => b.suitability + need(b.pitch) - (a.suitability + need(a.pitch)))
    .slice(0, count);
}

const FOCUS_KEY = { 구위: 'stuff', 제구: 'control', 변화량: 'movement' } as const;
const DETAIL_CAP = 10;
const VELO_CAP = 3;

export function assessPitchPolish(career: CareerSave, p: Player, pitch: PitchTypeName, focus: PitchDevFocus): PitchAssessment {
  const pit = ensurePlayerOotpRatingsInPlace(p).pitching;
  const item = pit?.pitches.find((x) => x.name === pitch);
  const coach = getDevelopmentCoach(career, p.teamId, 'PITCH_POLISH');
  const room = item ? item.pot - item.cur : 0;
  const d = item?.detail ?? {};
  const detailRoom =
    focus === '균형' ? 0 : focus === '구속' ? (VELO_CAP - (d.veloKmh ?? 0)) / VELO_CAP : (DETAIL_CAP - (d[FOCUS_KEY[focus]] ?? 0)) / DETAIL_CAP;
  const reasons: string[] = [];
  if (room >= 10) reasons.push(`완성도를 더 끌어올릴 여지가 큼(+${room})`);
  else if (room <= 2) reasons.push('완성도가 이미 한계에 가까움');
  if (focus === '구속' && p.age >= 30) reasons.push('구속을 올리기에는 나이가 많음');
  if (coach.rating >= 82) reasons.push('투수코치의 지도력이 뛰어남');
  const age = p.age <= 24 ? 10 : p.age <= 28 ? 5 : p.age <= 32 ? 0 : -8;
  const suitability = round(
    clamp(48 + Math.min(18, room * 1.3) + detailRoom * 10 + age + (coach.rating - 74) * 0.6 - (focus === '구속' && p.age >= 30 ? 12 : 0), 8, 95)
  );
  const speed = getDevSpeed(p, coach.rating);
  const noRoom = room <= 0 && detailRoom <= 0.01;
  return {
    pitch, suitability, reasons,
    successChance: clamp(0.25 + suitability * 0.007, 0.2, 0.92),
    expectedTicks: Math.max(3, round(5.5 / speed)),
    coachName: coach.name,
    coachOpinion: coachComment(suitability, coach.name, `${pitch} ${focus} 훈련`, reasons),
    block: !item ? '보유하지 않은 구종입니다.' : noRoom ? '이 구종은 더 올릴 여지가 없습니다.' : getStartBlock(career, p, 'PITCH_POLISH'),
  };
}

/** 활용도가 낮은 구종을 제외할 수 없는 이유 (없으면 null) */
export function getPitchRemovalBlock(p: Player, pitch: PitchTypeName): string | null {
  const pitches = p.ootpRatings?.pitching?.pitches ?? [];
  const item = pitches.find((x) => x.name === pitch);
  if (!item) return '보유하지 않은 구종입니다.';
  const isStarter = p.position === 'SP' || p.pitchRole === '선발';
  const min = isStarter ? 3 : 2;
  if (pitches.length <= min) return `${isStarter ? '선발' : '불펜'} 투수는 구종을 ${min}개 이상 유지해야 합니다.`;
  if (FASTBALL_PITCHES.has(pitch) && pitches.filter((x) => FASTBALL_PITCHES.has(x.name)).length <= 1) return '직구 계열 구종은 하나 이상 있어야 합니다.';
  const better = pitches.filter((x) => x.cur > item.cur).length;
  if (better < min) return '주력 구종은 제외할 수 없습니다.';
  if (item.usagePct > 15 && item.cur >= 60) return '사용률과 완성도가 모두 높은 구종입니다.';
  if (p.devProject?.pitchType === pitch) return '훈련 중인 구종입니다.';
  return null;
}

function normalizeUsage(pitches: OotpPitchItem[]): void {
  const total = pitches.reduce((s, x) => s + Math.max(1, x.usagePct), 0);
  let left = 100;
  pitches.forEach((x, i) => {
    x.usagePct = i === pitches.length - 1 ? Math.max(1, left) : Math.max(1, round((Math.max(1, x.usagePct) / total) * 100));
    left -= x.usagePct;
  });
}

/** 구종 하나의 사용률을 지정하고 나머지는 비율대로 줄임 */
function setPitchUsage(pitches: OotpPitchItem[], item: OotpPitchItem, pct: number): void {
  const others = pitches.filter((x) => x !== item);
  const total = others.reduce((s, x) => s + Math.max(1, x.usagePct), 0);
  for (const x of others) x.usagePct = Math.max(1, round((Math.max(1, x.usagePct) / total) * (100 - pct)));
  item.usagePct = Math.max(1, 100 - others.reduce((s, x) => s + x.usagePct, 0));
}

const usageForCompletion = (cur: number) => round(clamp((cur - 26) * 0.42, 5, 20));

/**
 * 구종 변화 뒤 OVR·POT 정리. 성장 엔진과 같은 시즌 성장 한도(seasonRatingDelta)를 함께 쓰므로
 * 이중 성장이 없고, 한도 안에서만 최대 +1, 하락은 없다.
 */
function settlePitcherRatings(p: Player, prevOvr: number, prevPot: number): void {
  const computed = computeOotpOverall(p);
  let target = prevOvr;
  if (computed > prevOvr && prevOvr < prevPot && prevOvr < 84 && p.seasonRatingDelta < 2) {
    target = prevOvr + 1;
    p.seasonRatingDelta += 1;
  }
  p.ability = target;
  p.potential = Math.max(prevPot, target);
  // 재정렬이 방금 익힌 구종의 완성도·한계를 깎거나 올리지 않게 보존
  const kept = (p.ootpRatings?.pitching?.pitches ?? [])
    .filter((x) => x.acquiredSeason !== undefined)
    .map((x) => ({ x, cur: x.cur, pot: x.pot }));
  if (!reconcilePlayerOotpRatingsWithOvrPotInPlace(p)) syncLegacyRatingsFromOotpInPlace(p, true);
  for (const k of kept) {
    k.x.cur = k.cur;
    k.x.pot = k.pot;
  }
  p.ability = target;
  p.potential = Math.max(prevPot, target);
  syncPitchSummaryFromOotpInPlace(p);
}

// ─────────────────────────────── 포지션 ───────────────────────────────

export interface PositionAssessment extends DevAssessment {
  position: Position;
  proficiency: number;
  goal: number;
}

/** 훈련으로 도달할 수 있는 숙련도 상한 (기존 포지션 훈련 규칙과 동일) */
const trainingCap = (p: Player, pos: Position) => (pos === 'C' ? 80 : p.age <= 26 ? 90 : 84);

/** 포지션 전향 적합도 (기존 포지션·수비력·송구·주력·나이) */
export function assessPosition(career: CareerSave, p: Player, pos: Position): PositionAssessment {
  const o = ensurePlayerOotpRatingsInPlace(p);
  const prof = getPositionProficiency(p, pos);
  const coach = getDevelopmentCoach(career, p.teamId, 'POSITION', pos);
  const reasons: string[] = [];
  const done = (suitability: number, expectedTicks: number, goal: number, block: string | null): PositionAssessment => ({
    position: pos, proficiency: prof, goal, suitability, expectedTicks, reasons, block,
    successChance: clamp(0.1 + suitability * 0.0085, 0.05, 0.92),
    coachName: coach.name,
    coachOpinion: coachComment(suitability, coach.name, `${pos} 전향`, reasons),
  });
  if (pos === 'DH') {
    reasons.push('수비 훈련이 필요 없음');
    return done(p.age >= 33 ? 85 : 60, 0, prof, '지명타자는 훈련 없이 바로 기용할 수 있습니다.');
  }
  const def = o.defense;
  const run = o.baserunning;
  const adj = pos === p.position ? 62 : (NATURAL_ADJACENCY[p.position]?.[pos] ?? 12);
  if (adj >= 50) reasons.push(`${p.position}와 움직임이 비슷함`);
  else if (adj <= 12 && prof < 45) reasons.push(`${p.position}와 전혀 다른 자리`);
  const skill = computeOotpDefenseForPosition(def, pos);
  if (skill >= 72) reasons.push('기본 수비력이 뛰어남');
  else if (skill < 50) reasons.push('수비 기본기가 부족함');
  const arm = pos === 'C' ? def.catcherArm : ['LF', 'CF', 'RF'].includes(pos) ? def.outfieldArm : def.infieldArm;
  // 자리마다 중요한 신체 조건
  const tool =
    pos === 'CF' ? run.speed
    : pos === 'SS' || pos === '2B' ? run.speed * 0.6 + arm * 0.4
    : pos === 'RF' || pos === '3B' ? arm * 0.75 + run.speed * 0.25
    : pos === 'C' ? arm
    : pos === 'LF' ? run.speed * 0.6 + arm * 0.4
    : 65;
  if (tool >= 74) reasons.push(pos === 'CF' || pos === 'LF' ? '주력이 좋음' : '송구와 순발력이 좋음');
  else if (tool < 50) reasons.push(pos === 'CF' || pos === 'LF' ? '주력이 부족함' : '송구 능력이 부족함');
  const age = p.age <= 23 ? 8 : p.age <= 27 ? 4 : p.age <= 31 ? 0 : p.age <= 34 ? -7 : -13;
  if (age <= -7) reasons.push('새 자리를 익히기엔 나이가 많음');
  const familiarity = Math.max(adj, Math.min(prof, 80)) / 62;
  let suitability = Math.min(1.25, familiarity) * 38 + skill * 0.36 + tool * 0.2 + age + (coach.rating - 75) * 0.25;
  if (pos === 'C' && p.position !== 'C') suitability *= prof >= 45 ? 0.75 : 0.45;
  const finalScore = round(clamp(suitability, 3, 96));
  const cap = trainingCap(p, pos);
  const goal = prof < 60 ? 60 : Math.min(PRIMARY_CHANGE_PROFICIENCY, cap);
  const speed = getPositionProjectSpeed(finalScore);
  const perTick = Math.max(1, (2.6 + Math.max(0, (coach.rating - 70) * 0.06)) * (p.age <= 23 ? 1.35 : p.age <= 27 ? 1.15 : p.age <= 31 ? 0.95 : 0.7) * speed);
  const expectedTicks = Math.max(1, Math.ceil((goal - prof) / perTick * 1.1));
  let block: string | null = null;
  if (p.role !== '타자') block = '야수만 포지션 전향을 할 수 있습니다.';
  else if (pos === p.position) block = '현재 주 포지션입니다.';
  else if (p.throws === 'L' && (pos === 'C' || pos === '2B' || pos === '3B' || pos === 'SS')) block = '좌투 야수는 이 포지션을 맡기 어렵습니다.';
  else if (pos === 'C' && prof < 40 && !(p.age <= 23 && def.catcherArm >= 70)) block = '포수는 포수 경험이 있거나 어깨가 강한 23세 이하 선수만 도전할 수 있습니다.';
  else if (prof >= goal) block = prof >= PRIMARY_CHANGE_PROFICIENCY ? '이미 주전급 숙련도입니다.' : '훈련으로 올릴 수 있는 한계에 도달했습니다.';
  else if (finalScore < 25) block = '코칭스태프가 전향이 어렵다고 판단했습니다.';
  else block = getStartBlock(career, p, 'POSITION');
  return done(finalScore, expectedTicks, goal, block);
}

const getPositionProjectSpeed = (suitability: number) => clamp(0.45 + suitability * 0.0095, 0.5, 1.3);

/** 주 포지션으로 바꿀 수 없는 이유 (없으면 null) */
export function getPrimaryChangeBlock(career: CareerSave, p: Player, pos: Position): string | null {
  if (p.role !== '타자' || p.isTwoWay) return '야수만 주 포지션을 바꿀 수 있습니다.';
  if (p.position === pos) return '현재 주 포지션입니다.';
  const base = getTrainableBlock(p);
  if (base) return base;
  const prof = getPositionProficiency(p, pos);
  if (prof < PRIMARY_CHANGE_PROFICIENCY) return `숙련도 ${PRIMARY_CHANGE_PROFICIENCY} 이상이어야 합니다. (현재 ${prof})`;
  if (pos === 'DH' && p.age < 30) return '30세 이상 선수만 전담 지명타자로 바꿀 수 있습니다.';
  if (seasonEntries(p, career.season, 'PRIMARY_CHANGE').length >= 1) return '주 포지션은 한 시즌에 한 번만 바꿀 수 있습니다.';
  return null;
}

/** 주 포지션 변경 시 예상 OVR. 새 자리 기준으로 다시 계산하되 상승은 없고 하락은 3까지만 */
export function previewPrimaryChangeOvr(p: Player, pos: Position): number {
  const o = ensurePlayerOotpRatingsInPlace(p);
  if (!o.batting) return p.ability;
  const probe = { ...p, position: pos } as Player;
  // 원래 자리로 돌아가면 전향 때 낮아진 만큼은 되찾음
  if (p.primaryChangeLoss?.from === pos) return Math.min(99, p.ability + p.primaryChangeLoss.ovr);
  return clamp(computeOotpOverall(probe), p.ability - MAX_PRIMARY_CHANGE_OVR_DROP, p.ability);
}

function changePrimaryPositionInPlace(career: CareerSave, p: Player, pos: Position, approvedBy: PlayerDevApprover): void {
  const prevPos = p.position;
  const prevOvr = p.ability;
  const nextOvr = previewPrimaryChangeOvr(p, pos);
  const map = ensurePlayerPositionProficiencyInPlace(p)!;
  const oldProf = map[prevPos];
  const lineup = career.teams[p.teamId];
  // 라인업에 자리가 따로 저장되지 않은 선발은 기존 수비 위치를 유지해 포지션 중복을 막음
  if (lineup?.lineupOrder.includes(p.id) && !lineup.lineupPositions[p.id]) lineup.lineupPositions[p.id] = prevPos;
  p.position = pos;
  p.convertedPrimaryPosition = pos;
  p.primaryChangeLoss = nextOvr < prevOvr ? { from: prevPos, ovr: prevOvr - nextOvr } : undefined;
  p.secondaryPositions = [
    ...(ALL_FIELD_POSITIONS.includes(prevPos) ? [prevPos] : []),
    ...(p.secondaryPositions ?? []).filter((x) => x !== pos && x !== prevPos),
  ];
  // 기존 자리 숙련도는 그대로 남음
  p.trainedPositions = Array.from(new Set([...(p.trainedPositions ?? []), prevPos])).filter((x) => x !== pos);
  if (oldProf !== undefined) map[prevPos] = oldProf;
  p.ability = nextOvr;
  p.potential = Math.max(p.potential, nextOvr);
  if (p.devProject?.kind === 'POSITION' && p.devProject.targetPosition === pos) {
    finishProject(career, p, '성공', `${pos} 숙련도 ${map[pos]}, 주 포지션 전향으로 훈련 완료`, getCareerCurrentIsoDate(career));
  }
  if (p.positionTrainingTarget === pos) p.positionTrainingTarget = null;
  ensurePlayerPositionProficiencyInPlace(p);
  syncLegacyRatingsFromOotpInPlace(p, true);
  addHistory(career, p, {
    kind: 'PRIMARY_CHANGE',
    startDate: getCareerCurrentIsoDate(career),
    approvedBy,
    label: `주 포지션 ${prevPos} → ${pos}`,
    outcome: '성공',
    detail: `${pos} 숙련도 ${map[pos]}, ${prevPos} 숙련도 ${map[prevPos]} 유지${nextOvr !== prevOvr ? `, OVR ${prevOvr}→${nextOvr}` : ''}`,
  });
}

// ─────────────────────────────── 보직 ───────────────────────────────

export interface RoleAssessment extends DevAssessment {
  role: AssignablePitcherRole;
}

const isStarterRole = (r: string | undefined) => r === '선발';

export function assessRole(career: CareerSave, p: Player, role: AssignablePitcherRole): RoleAssessment {
  const o = ensurePlayerOotpRatingsInPlace(p);
  const pit = o.pitching;
  const coach = getDevelopmentCoach(career, p.teamId, 'ROLE');
  const current = getPitcherAssignedRole(career, p);
  const reasons: string[] = [];
  let score = 40;
  if (pit) {
    const sorted = [...pit.pitches].map((x) => x.cur).sort((a, b) => b - a);
    const usable = sorted.filter((x) => x >= 50).length;
    const best = sorted[0] ?? 50;
    // 경기 운영: 제구·무브먼트·프로의식
    const manage = pit.control.cur * 0.45 + pit.movement.cur * 0.25 + o.personality.professionalism * 0.3;
    const stuff = pit.stuff.cur;
    const variety = [0, 20, 42, 66, 84, 92, 96][Math.min(6, usable)];
    if (role === '선발') score = pit.stamina * 0.38 + variety * 0.32 + manage * 0.2 + stuff * 0.1;
    else if (role === '롱릴리프') score = pit.stamina * 0.34 + variety * 0.2 + manage * 0.28 + stuff * 0.18;
    else if (role === '중간계투') score = stuff * 0.38 + best * 0.27 + manage * 0.35;
    else if (role === '셋업맨') score = stuff * 0.45 + best * 0.33 + manage * 0.22 - 4;
    else score = stuff * 0.48 + best * 0.32 + manage * 0.2 - 7 + (p.age >= 24 ? 1 : -2);
    if (role === '선발' || role === '롱릴리프') {
      if (pit.stamina >= 66) reasons.push('긴 이닝을 버틸 체력');
      else if (pit.stamina < 54) reasons.push(`체력(${pit.stamina})이 부족해 강화가 필요함`);
      if (usable >= 4) reasons.push('구종이 다양함');
      else if (usable <= 2) reasons.push('구종이 단조로움');
    } else {
      if (stuff >= 72) reasons.push('짧은 이닝에 힘을 쏟을 구위');
      else if (stuff < 58) reasons.push('구위가 부족함');
      if (best >= 74) reasons.push('확실한 결정구 보유');
    }
    if (manage >= 70) reasons.push('경기 운영이 안정적');
    else if (manage < 54) reasons.push('제구와 경기 운영이 불안');
  }
  if (p.age >= 33 && isStarterRole(role) !== isStarterRole(current)) {
    score -= 5;
    reasons.push('오래 맡은 보직이라 적응이 더딤');
  }
  const suitability = round(clamp(score, 5, 96));
  const crossing = isStarterRole(role) !== isStarterRole(current);
  const start = getRoleStartAdaptation(p, role, suitability, crossing);
  const speed = getDevSpeed(p, coach.rating);
  let block: string | null = null;
  if (p.role !== '투수') block = '투수만 보직 전향을 할 수 있습니다.';
  else if (role === current) block = '현재 보직입니다.';
  else block = getStartBlock(career, p, 'ROLE');
  return {
    role, suitability, reasons, block,
    successChance: clamp(0.2 + suitability * 0.0085, 0.2, 0.95),
    expectedTicks: Math.max(2, Math.ceil((100 - start) / (9 * speed))),
    coachName: coach.name,
    coachOpinion: coachComment(suitability, coach.name, `${role} 전향`, reasons),
  };
}

function getRoleStartAdaptation(p: Player, role: AssignablePitcherRole, suitability: number, crossing: boolean): number {
  const returning = (p.devHistory ?? []).some((h) => h.kind === 'ROLE' && h.label.startsWith(`${role} →`));
  return round(clamp((crossing ? 34 : 62) + suitability * 0.25 + (returning ? 18 : 0), 30, 90));
}

export function getRecommendedRoles(career: CareerSave, p: Player): RoleAssessment[] {
  if (p.role !== '투수') return [];
  return DEV_PITCHER_ROLES.map((r) => assessRole(career, p, r)).sort((a, b) => b.suitability - a.suitability);
}

/** 불펜 전향 시 구위 변화는 선수마다 다름 (오르지 않거나 떨어지는 투수도 있음) */
function rollBullpenStuffDelta(p: Player): number {
  const roll = (hashId(`${p.id}-pen`) % 1000) / 1000;
  const best = Math.max(50, ...(p.ootpRatings?.pitching?.pitches ?? []).map((x) => x.cur));
  return Number(clamp(-1.4 + roll * 2.8 + (best - 68) * 0.03, -1.5, 2).toFixed(1));
}

// ─────────────────────────────── 과제 시작 ───────────────────────────────

export interface DevProjectRequest {
  kind: PlayerDevKind;
  pitch?: PitchTypeName;
  focus?: PitchDevFocus;
  position?: Position;
  role?: AssignablePitcherRole;
}

export function describeProject(x: Pick<PlayerDevProject, 'kind' | 'pitchType' | 'pitchFocus' | 'targetPosition' | 'targetRole' | 'fromLabel'>): string {
  if (x.kind === 'NEW_PITCH') return `신규 구종 ${x.pitchType}`;
  if (x.kind === 'PITCH_POLISH') return `${x.pitchType} ${x.pitchFocus ?? '균형'} 훈련`;
  if (x.kind === 'POSITION') return `${x.fromLabel} → ${x.targetPosition} 포지션 훈련`;
  return `${x.fromLabel} → ${x.targetRole} 보직 전향`;
}

export function assessDevProject(career: CareerSave, p: Player, req: DevProjectRequest): DevAssessment {
  if (req.kind === 'NEW_PITCH' && req.pitch) return assessNewPitch(career, p, req.pitch);
  if (req.kind === 'PITCH_POLISH' && req.pitch) return assessPitchPolish(career, p, req.pitch, req.focus ?? '균형');
  if (req.kind === 'POSITION' && req.position) return assessPosition(career, p, req.position);
  if (req.kind === 'ROLE' && req.role) return assessRole(career, p, req.role);
  throw new Error('훈련 대상을 선택해 주세요.');
}

function attachProjectInPlace(
  career: CareerSave,
  p: Player,
  req: DevProjectRequest,
  a: DevAssessment,
  approvedBy: PlayerDevApprover,
  fromLabel: string
): PlayerDevProject {
  const date = getCareerCurrentIsoDate(career);
  const coach = getDevelopmentCoach(career, p.teamId, req.kind, req.position);
  const item = p.ootpRatings?.pitching?.pitches.find((x) => x.name === req.pitch);
  const project: PlayerDevProject = {
    id: `dev-${career.season}-${p.id}-${(p.devHistory?.length ?? 0) + 1}`,
    kind: req.kind,
    teamId: p.teamId,
    season: career.season,
    startDate: date,
    approvedBy,
    pitchType: req.pitch,
    pitchFocus: req.kind === 'PITCH_POLISH' ? (req.focus ?? '균형') : undefined,
    targetPosition: req.position,
    targetRole: req.role,
    fromLabel,
    startValue: 0,
    goalValue: 100,
    progress: 0,
    ticks: 0,
    expectedTicks: a.expectedTicks,
    suitability: a.suitability,
    successChance: a.successChance,
    speed: getDevSpeed(p, coach.rating),
    coachOpinion: a.coachOpinion,
    stallCount: 0,
  };
  if (req.kind === 'PITCH_POLISH') project.startValue = item?.cur ?? 0;
  if (req.kind === 'POSITION') {
    const pa = a as PositionAssessment;
    ensurePlayerPositionProficiencyInPlace(p);
    project.startValue = pa.proficiency;
    project.goalValue = pa.goal;
    project.speed = getPositionProjectSpeed(a.suitability);
    p.positionTrainingTarget = req.position;
  }
  if (req.kind === 'ROLE' && req.role) {
    project.startValue = getRoleStartAdaptation(p, req.role, a.suitability, isStarterRole(req.role) !== isStarterRole(fromLabel));
    p.roleAdaptation = {
      role: req.role,
      value: project.startValue,
      bullpenStuffDelta: isStarterRole(req.role) || !isStarterRole(fromLabel) ? (p.roleAdaptation?.bullpenStuffDelta ?? 0) : rollBullpenStuffDelta(p),
      startedSeason: career.season,
      seenOuts: getPitcherOutsForDevelopment(p),
    };
  }
  p.devProject = project;
  return project;
}

/** 단장이 승인한 과제 시작. 날짜·경기는 진행되지 않으며 훈련은 이후 경기 주기와 캠프에서 진척된다 */
export function startDevelopmentProject(career: CareerSave, playerId: string, req: DevProjectRequest): CareerSave {
  const cur = career.players[playerId];
  if (!cur || cur.teamId !== career.playerTeamId) throw new Error('우리 구단 선수만 훈련을 지시할 수 있습니다.');
  const probe = cloneCareerState(career);
  dropForeignProjectInPlace(probe, probe.players[playerId]);
  const assessment = assessDevProject(probe, probe.players[playerId], req);
  if (assessment.block) throw new Error(assessment.block);
  const from = cur.role === '투수' ? getPitcherAssignedRole(career, cur) : cur.position;
  // 보직 전향은 기존 보직 변경 규칙(로테이션·불펜 인원 검증)을 그대로 거침
  const next = req.kind === 'ROLE' && req.role ? cloneCareerState(changePitcherRole(career, playerId, req.role)) : probe;
  const p = next.players[playerId];
  dropForeignProjectInPlace(next, p);
  ensurePlayerOotpRatingsInPlace(p);
  const project = attachProjectInPlace(next, p, req, assessment, '단장', from);
  logDevelopment(next, p, `${p.name} 훈련 시작: ${describeProject(project)}`, assessment.coachOpinion);
  next.updatedAt = new Date().toISOString();
  return next;
}

/** 진행 중인 과제 중단 (그때까지 오른 숙련도·적응도는 유지) */
export function cancelDevelopmentProject(career: CareerSave, playerId: string): CareerSave {
  const cur = career.players[playerId];
  if (!cur || cur.teamId !== career.playerTeamId || !cur.devProject) throw new Error('중단할 과제가 없습니다.');
  const next = cloneCareerState(career);
  const p = next.players[playerId];
  finishProject(next, p, '중단', '단장 지시로 훈련 중단', getCareerCurrentIsoDate(next));
  next.updatedAt = new Date().toISOString();
  return next;
}

/** 활용도가 낮은 구종 제외 */
export function removePitchFromArsenal(career: CareerSave, playerId: string, pitch: PitchTypeName): CareerSave {
  const cur = career.players[playerId];
  if (!cur || cur.teamId !== career.playerTeamId) throw new Error('우리 구단 투수만 변경할 수 있습니다.');
  const block = getPitchRemovalBlock(cur, pitch);
  if (block) throw new Error(block);
  const next = cloneCareerState(career);
  const p = next.players[playerId];
  const pit = ensurePlayerOotpRatingsInPlace(p).pitching!;
  const item = pit.pitches.find((x) => x.name === pitch)!;
  const prevOvr = p.ability;
  const prevPot = p.potential;
  pit.pitches = pit.pitches.filter((x) => x.name !== pitch);
  normalizeUsage(pit.pitches);
  p.pitchArsenalCustomized = true;
  settlePitcherRatings(p, prevOvr, prevPot);
  addHistory(next, p, {
    kind: 'PITCH_REMOVE',
    startDate: getCareerCurrentIsoDate(next),
    approvedBy: '단장',
    label: `${pitch} 제외`,
    outcome: '성공',
    detail: `완성도 ${item.cur}, 사용률 ${item.usagePct}% 구종을 정리하고 나머지 구종에 집중`,
  });
  next.updatedAt = new Date().toISOString();
  return next;
}

/** 숙련도가 충분한 포지션을 주 포지션으로 변경 */
export function changePrimaryPosition(career: CareerSave, playerId: string, pos: Position): CareerSave {
  const cur = career.players[playerId];
  if (!cur || cur.teamId !== career.playerTeamId) throw new Error('우리 구단 선수만 변경할 수 있습니다.');
  const block = getPrimaryChangeBlock(career, cur, pos);
  if (block) throw new Error(block);
  const next = cloneCareerState(career);
  changePrimaryPositionInPlace(next, next.players[playerId], pos, '단장');
  next.updatedAt = new Date().toISOString();
  return next;
}

/** 기존 선수단 화면의 포지션 훈련 선택을 같은 과제로 연결 (선택 자체가 단장 승인) */
export function setPositionTrainingInPlace(career: CareerSave, p: Player, target: Position | null): void {
  dropForeignProjectInPlace(career, p);
  if (!target || target === p.position || !ALL_FIELD_POSITIONS.includes(target)) {
    if (p.devProject?.kind === 'POSITION') finishProject(career, p, '중단', '단장 지시로 훈련 중단', getCareerCurrentIsoDate(career));
    p.positionTrainingTarget = null;
    return;
  }
  if (p.devProject?.kind === 'POSITION' && p.devProject.targetPosition === target) return;
  if (p.devProject?.kind === 'POSITION') finishProject(career, p, '중단', `${target} 훈련으로 변경`, getCareerCurrentIsoDate(career));
  p.positionTrainingTarget = null;
  const a = assessPosition(career, p, target);
  if (a.block) throw new Error(`${p.name}: ${a.block}`);
  attachProjectInPlace(career, p, { kind: 'POSITION', position: target }, a, '단장', p.position);
}

// ─────────────────────────────── 이력 ───────────────────────────────

function addHistory(
  career: CareerSave,
  p: Player,
  e: Omit<PlayerDevHistoryEntry, 'id' | 'season' | 'endDate' | 'teamId'> & { endDate?: string }
): void {
  const n = (p.devHistory?.length ?? 0) + 1;
  p.devHistory = [
    ...(p.devHistory ?? []),
    { ...e, id: `devh-${p.id}-${n}`, season: career.season, teamId: p.teamId, endDate: e.endDate ?? getCareerCurrentIsoDate(career) },
  ];
  if (e.approvedBy === '단장' && p.teamId === career.playerTeamId) {
    logDevelopment(career, p, `${p.name} ${e.label}: ${e.outcome}`, e.detail, e.endDate);
  }
}

function logDevelopment(career: CareerSave, p: Player, summary: string, detail: string, date?: string): void {
  if (p.teamId !== career.playerTeamId) return;
  career.transactionLogs.unshift({
    id: `tx-dev-${career.season}-${p.id}-${career.transactionLogs.length}-${p.devHistory?.length ?? 0}`,
    date: date ?? getCareerCurrentIsoDate(career),
    type: '육성',
    teamId: p.teamId,
    summary,
    detail,
  });
}

function finishProject(career: CareerSave, p: Player, outcome: PlayerDevOutcome, detail: string, date: string): void {
  const project = p.devProject;
  if (!project) return;
  p.devProject = null;
  if (project.kind === 'POSITION') p.positionTrainingTarget = null;
  addHistory(career, p, {
    kind: project.kind,
    startDate: project.startDate,
    endDate: date,
    approvedBy: project.approvedBy,
    label: project.kind === 'ROLE' ? `${project.fromLabel} → ${project.targetRole} 보직 전향` : describeProject(project),
    outcome,
    detail,
  });
  if (p.teamId === career.playerTeamId && (outcome === '대성공' || outcome === '성공')) {
    pushNews(career, {
      date,
      category: '구단사건',
      headline: `[육성] ${p.name}, ${describeProject(project)} ${outcome}`,
      body: `${p.name}(${p.position}) 선수가 코칭스태프와 준비해 온 ${describeProject(project)} 과제를 마쳤습니다. ${detail}.`,
      teamId: p.teamId,
      playerId: p.id,
      isHighlight: outcome === '대성공',
    });
  }
}

// ─────────────────────────────── 훈련 진행 ───────────────────────────────

/** 과제 결과 추첨: 성공 확률 안에서 대성공·성공, 바로 바깥은 부분 성공, 나머지는 정체 후 실패 */
function rollOutcome(chance: number, rng: SeededRng): PlayerDevOutcome {
  const r = rng.next();
  if (r < chance * 0.2) return '대성공';
  if (r < chance * 0.82) return '성공';
  if (r < chance + (1 - chance) * 0.35) return '부분 성공';
  return '정체';
}

/** 화면 표시용: 실제 추첨에서 '성공' 이상이 나올 확률 (구종 훈련은 정체 뒤 한 번 더 도전) */
export function getDisplayedSuccessChance(kind: PlayerDevKind, chance: number): number {
  const success = chance * 0.82;
  if (kind !== 'NEW_PITCH' && kind !== 'PITCH_POLISH') return success;
  const stall = (1 - chance) * 0.65;
  return success * (1 + stall);
}

function completeNewPitch(career: CareerSave, p: Player, project: PlayerDevProject, outcome: PlayerDevOutcome, rng: SeededRng, date: string): void {
  const pit = ensurePlayerOotpRatingsInPlace(p).pitching!;
  const name = project.pitchType!;
  if (pit.pitches.some((x) => x.name === name) || pit.pitches.length >= MAX_ARSENAL_SIZE) {
    finishProject(career, p, '중단', '이미 구종 구성이 바뀌어 훈련 종료', date);
    return;
  }
  const prevOvr = p.ability;
  const prevPot = p.potential;
  const [lo, hi, potMult] = outcome === '대성공' ? [46, 53, 0.92] : outcome === '성공' ? [38, 45, 0.84] : [31, 37, 0.74];
  const cur = rng.int(lo, hi);
  const pot = round(clamp(prevPot * potMult + (project.suitability - 60) * 0.1, cur + 8, 88));
  const item: OotpPitchItem = {
    name, cur, pot, usagePct: 5, source: 'verified', acquiredSeason: career.season, seenOuts: getPitcherOutsForDevelopment(p),
  };
  pit.pitches.push(item);
  setPitchUsage(pit.pitches, item, usageForCompletion(cur));
  p.pitchArsenalCustomized = true;
  settlePitcherRatings(p, prevOvr, prevPot);
  finishProject(career, p, outcome, `${name} 습득, 완성도 ${item.cur} (한계 ${item.pot}). 훈련과 실전 등판으로 계속 성장`, date);
}

function completePolish(career: CareerSave, p: Player, project: PlayerDevProject, outcome: PlayerDevOutcome, date: string): void {
  const pit = ensurePlayerOotpRatingsInPlace(p).pitching!;
  const item = pit.pitches.find((x) => x.name === project.pitchType);
  if (!item) {
    finishProject(career, p, '중단', '구종이 더 이상 없어 훈련 종료', date);
    return;
  }
  const prevOvr = p.ability;
  const prevPot = p.potential;
  const focus = project.pitchFocus ?? '균형';
  const power = outcome === '대성공' ? 3 : outcome === '성공' ? 2 : 1;
  const before = item.cur;
  const gain = focus === '균형' ? power * 2 + 1 : power + 1;
  item.cur = Math.min(item.pot, item.cur + gain);
  const notes = [`완성도 ${before}→${item.cur}`];
  if (focus !== '균형') {
    const d = { ...(item.detail ?? {}) };
    if (focus === '구속') {
      const old = d.veloKmh ?? 0;
      d.veloKmh = Number(Math.min(VELO_CAP, old + power * 0.4).toFixed(1));
      notes.push(`구속 +${(d.veloKmh - old).toFixed(1)}km/h`);
    } else {
      const key = FOCUS_KEY[focus];
      const old = d[key] ?? 0;
      d[key] = Math.min(DETAIL_CAP, old + power + 1);
      notes.push(`${focus} +${d[key]! - old}`);
    }
    item.detail = d;
  }
  if (item.acquiredSeason !== undefined) setPitchUsage(pit.pitches, item, Math.max(item.usagePct, usageForCompletion(item.cur)));
  p.pitchArsenalCustomized = true;
  settlePitcherRatings(p, prevOvr, prevPot);
  finishProject(career, p, outcome, `${item.name} ${notes.join(', ')}`, date);
}

function completeRole(career: CareerSave, p: Player, project: PlayerDevProject, outcome: PlayerDevOutcome, date: string): void {
  const ad = p.roleAdaptation;
  if (ad) {
    ad.value = outcome === '실패' ? Math.min(ad.value, 78) : outcome === '부분 성공' ? 90 : 100;
    if (!isStarterRole(ad.role) && outcome === '대성공') ad.bullpenStuffDelta = Math.min(2, Number((ad.bullpenStuffDelta + 0.5).toFixed(1)));
  }
  const delta = ad?.bullpenStuffDelta ?? 0;
  const penNote =
    !ad || isStarterRole(ad.role) || !isStarterRole(project.fromLabel) ? ''
    : delta >= 0.5 ? ', 짧은 이닝에서 구위와 구속이 좋아짐'
    : delta <= -0.5 ? ', 짧은 이닝에서도 구위는 오르지 않고 오히려 떨어짐'
    : ', 구위 변화는 거의 없음';
  finishProject(career, p, outcome, outcome === '실패' ? `${project.targetRole} 적응 실패, 이전 보직 복귀 권장` : `적응도 ${ad?.value ?? 100}${penNote}`, date);
}

export type DevTickSource = '정규시즌' | '스프링캠프' | '마무리캠프';

function pausedReason(career: CareerSave, p: Player): 'cancel' | 'pause' | null {
  const project = p.devProject!;
  // 이적한 선수는 새 구단의 승인을 다시 받아야 함
  if (project.teamId !== p.teamId) return 'cancel';
  if (p.rosterTier === '은퇴' || p.rosterTier === 'FA' || p.rosterTier === '해외이적' || p.rosterTier === '제외후보') return 'cancel';
  // 투타겸업 선수는 투수·타자 전환을 오가도 과제를 유지
  if (!p.isTwoWay && (project.kind === 'POSITION') !== (p.role === '타자')) return 'cancel';
  if (project.approvedBy === 'AI구단' && p.teamId === career.playerTeamId) return 'cancel';
  return p.injury || getTrainableBlock(p) ? 'pause' : null;
}

function tickProject(career: CareerSave, p: Player, rng: SeededRng, source: DevTickSource, date: string): void {
  const project = p.devProject;
  if (!project) return;
  const paused = pausedReason(career, p);
  if (paused === 'cancel') {
    finishProject(career, p, '중단', '소속·신분 변경으로 훈련 종료', date);
    return;
  }
  if (paused) return;
  project.ticks += 1;
  const wasStalled = Boolean(project.stalled);
  // 정규시즌 포지션 훈련은 기존 10경기 주기 숙련도 훈련이 이미 반영됨
  if (project.kind === 'POSITION') {
    const pos = project.targetPosition!;
    if (source !== '정규시즌') {
      const coach = coachOf(career, p.teamId, '수비코치');
      const academy = p.teamId === career.playerTeamId ? getFacilityEffectivenessMult(career.finances.facilityCondition?.academy) : 1;
      trainPlayerPositionOnceInPlace(p, coach ? Math.max(0, (coach.ability - 70) * 0.06) : 0, academy);
    }
    const prof = getPositionProficiency(p, pos);
    project.progress = round(clamp(((prof - project.startValue) / Math.max(1, project.goalValue - project.startValue)) * 100, 0, 100));
    if (prof >= project.goalValue) {
      const ratio = project.ticks / Math.max(1, project.expectedTicks);
      const outcome: PlayerDevOutcome = ratio <= 0.7 ? '대성공' : ratio <= 1.3 ? '성공' : '부분 성공';
      finishProject(career, p, outcome, `${pos} 숙련도 ${project.startValue}→${prof}${project.goalValue <= 60 ? ', 보조 포지션 획득' : ', 주 포지션 전향 가능'}`, date);
      return;
    }
    if (project.ticks >= project.expectedTicks * 2 + 6) {
      finishProject(career, p, '실패', `${pos} 숙련도 ${prof}에서 정체되어 훈련 종료 (오른 숙련도는 유지)`, date);
      return;
    }
  } else if (project.kind === 'ROLE') {
    const ad = p.roleAdaptation;
    if (!ad) return finishProject(career, p, '중단', '보직 정보가 바뀌어 훈련 종료', date);
    const actual = p.pitchRole ?? getPitcherAssignedRole(career, p);
    if (isStarterRole(actual) !== isStarterRole(project.targetRole) && p.teamId === career.playerTeamId) {
      p.roleAdaptation = undefined;
      finishProject(career, p, '중단', `현재 보직(${actual})이 달라져 전향 종료`, date);
      return;
    }
    if (!wasStalled) {
      const outs = getPitcherOutsForDevelopment(p);
      const seen = ad.seenOuts ?? 0;
      const pitched = outs >= seen ? outs - seen : outs;
      ad.seenOuts = outs;
      ad.value = clamp(round(ad.value + (6.5 + rng.next() * 3) * project.speed + Math.min(4, pitched * 0.2)), 0, 100);
      // 선발 전향은 투구 수를 늘리며 체력을 키움 (OVR은 유지)
      const pit = p.ootpRatings?.pitching;
      if (pit && project.targetRole === '선발' && pit.stamina < 66) {
        pit.stamina = Math.min(66, pit.stamina + (pit.stamina < 56 ? 3 : 2));
        if (p.v18Ratings?.pitching) p.v18Ratings = { ...p.v18Ratings, pitching: { ...p.v18Ratings.pitching, stamina_proxy: pit.stamina } };
        if (p.pitchRepertoire) p.pitchRepertoire = { ...p.pitchRepertoire, stamina: pit.stamina };
      }
    }
    project.progress = round(clamp(((ad.value - project.startValue) / Math.max(1, 100 - project.startValue)) * 100, 0, 100));
    if (ad.value >= 100) {
      const roll = rollOutcome(project.successChance, rng);
      completeRole(career, p, project, roll === '정체' ? (project.suitability < 50 ? '실패' : '부분 성공') : roll, date);
      return;
    }
  } else {
    if (!wasStalled) {
      project.progress = Math.min(100, round(project.progress + (100 / project.expectedTicks) * (0.75 + rng.next() * 0.5)));
    }
    if (project.progress >= 100) {
      const outcome = rollOutcome(project.successChance, rng);
      if (outcome === '정체') {
        project.stallCount += 1;
        if (project.stallCount >= 2) {
          finishProject(career, p, '실패', project.kind === 'NEW_PITCH' ? `${project.pitchType}이(가) 손에 익지 않아 포기 (능력치 변화 없음)` : '뚜렷한 향상 없이 훈련 종료 (능력치 변화 없음)', date);
          return;
        }
        project.progress = 65;
        return;
      }
      if (project.kind === 'NEW_PITCH') completeNewPitch(career, p, project, outcome, rng, date);
      else completePolish(career, p, project, outcome, date);
      return;
    }
  }
  project.stalled = rng.next() < clamp(0.3 - project.suitability * 0.0028, 0.04, 0.28);
}

/** 새로 익힌 구종은 실제로 던진 만큼 완성도가 조금씩 오름 (잠재 완성도까지) */
function growNewPitchesFromGames(p: Player): void {
  const pit = p.ootpRatings?.pitching;
  if (!pit || !p.pitchArsenalCustomized || p.role !== '투수') return;
  const outs = getPitcherOutsForDevelopment(p);
  const prevOvr = p.ability;
  const prevPot = p.potential;
  let changed = false;
  for (const x of pit.pitches) {
    if (x.acquiredSeason === undefined || x.cur >= x.pot || p.devProject?.pitchType === x.name) continue;
    const seen = x.seenOuts ?? 0;
    const pitched = outs >= seen ? outs - seen : outs;
    if (pitched < 9) continue;
    x.seenOuts = outs;
    x.cur = Math.min(x.pot, x.cur + (pitched >= 30 ? 2 : 1));
    setPitchUsage(pit.pitches, x, Math.max(x.usagePct, usageForCompletion(x.cur)));
    changed = true;
  }
  if (changed) settlePitcherRatings(p, prevOvr, prevPot);
}

const devRng = (career: CareerSave, key: string) => new SeededRng((hashId(key) ^ ((career.seed ?? 2027) >>> 0)) >>> 0);

/**
 * 정규시즌 팀 10경기마다 1군·2군·육성 선수의 과제를 1회분 진행 (퓨처스리그 등판도 실전 성장에 포함).
 * 경기 난수(rngState)는 소비하지 않는다.
 */
export function advanceTeamDevelopmentInPlace(career: CareerSave, teamId: TeamId, teamGames: number, date: string): void {
  const key = `${career.season}:G${teamGames}`;
  for (const p of Object.values(career.players)) {
    if (p.teamId !== teamId) continue;
    if (p.devProject && p.devProject.lastTickKey !== key) {
      p.devProject.lastTickKey = key;
      tickProject(career, p, devRng(career, `${p.id}:${key}`), '정규시즌', date);
    }
    // 전향을 중단했거나 완전히 적응하지 못한 투수도 보직을 맡으면서 서서히 적응
    if (p.roleAdaptation && p.roleAdaptation.value < 100 && p.devProject?.kind !== 'ROLE' && !p.injury && !getTrainableBlock(p)) {
      p.roleAdaptation.value = Math.min(100, p.roleAdaptation.value + 3);
    }
    growNewPitchesFromGames(p);
  }
  if (teamId !== career.playerTeamId && teamGames % 30 === 0) runAiDevelopmentInPlace(career, teamId, key);
}

/** 스프링캠프·마무리캠프 집중 훈련 (참가 선수만, 캠프당 1회) */
export function advanceCampDevelopmentInPlace(
  career: CareerSave,
  source: Exclude<DevTickSource, '정규시즌'>,
  season: number,
  date: string,
  joins: (p: Player) => boolean
): Player[] {
  const ticks = source === '스프링캠프' ? 3 : 2;
  const trained: Player[] = [];
  const key = `${season}:${source}`;
  for (const p of Object.values(career.players)) {
    if (!p.devProject || p.devProject.lastTickKey === key || !joins(p)) continue;
    p.devProject.lastTickKey = key;
    trained.push(p);
    for (let i = 0; i < ticks && p.devProject; i++) tickProject(career, p, devRng(career, `${p.id}:${key}:${i}`), source, date);
  }
  return trained;
}

// ─────────────────────────────── AI 구단 ───────────────────────────────

/** AI 구단: 30경기마다 최대 1건, 동시에 3건까지 필요한 선수에게 과제를 맡김 */
function runAiDevelopmentInPlace(career: CareerSave, teamId: TeamId, key: string): void {
  const roster = Object.values(career.players).filter((p) => p.teamId === teamId && !getTrainableBlock(p) && !p.injury);
  const rng = devRng(career, `${teamId}:${key}:ai`);

  // 주 포지션이 막힌 선수가 다른 자리에서 주전급이 되면 전향
  const fielders = roster.filter((p) => p.role === '타자' && !p.isTwoWay && p.category === '국내');
  for (const p of fielders) {
    const pos = p.trainedPositions?.find((x) => !getPrimaryChangeBlock(career, p, x));
    if (!pos || p.convertedPrimaryPosition) continue;
    const better = (at: Position) => fielders.some((x) => x.id !== p.id && x.position === at && x.ability >= p.ability + 2);
    if (better(p.position) && !better(pos)) changePrimaryPositionInPlace(career, p, pos, 'AI구단');
  }

  if (roster.filter((p) => p.devProject).length >= AI_MAX_ACTIVE) return;
  const lineup = new Set(career.teams[teamId]?.lineupOrder ?? []);
  const options: { p: Player; req: DevProjectRequest; a: DevAssessment; score: number }[] = [];
  const add = (p: Player, req: DevProjectRequest, bonus = 0) => {
    const a = assessDevProject(career, p, req);
    if (!a.block && a.suitability >= 58) options.push({ p, req, a, score: a.suitability + bonus + rng.next() * 25 });
  };
  for (const p of roster) {
    if (p.devProject || p.category !== '국내' || p.isTwoWay || rng.next() > 0.3) continue;
    if (p.role === '투수') {
      const pitches = p.ootpRatings?.pitching?.pitches ?? [];
      const raw = pitches.find((x) => x.acquiredSeason !== undefined && x.cur < NEW_PITCH_READY_COMPLETION && x.pot - x.cur >= 5);
      if (raw) add(p, { kind: 'PITCH_POLISH', pitch: raw.name, focus: '균형' }, 10);
      else if (p.age <= 27 && pitches.length <= 3) {
        const best = getRecommendedNewPitches(career, p, 1)[0];
        if (best) add(p, { kind: 'NEW_PITCH', pitch: best.pitch }, p.position === 'SP' ? 8 : 0);
      } else if (p.age <= 30) {
        const weak = [...pitches].sort((x, y) => y.pot - y.cur - (x.pot - x.cur))[0];
        if (weak && weak.pot - weak.cur >= 6) add(p, { kind: 'PITCH_POLISH', pitch: weak.name, focus: '균형' }, -8);
      }
      // 보직 전향은 1군 투수 운용을 흔들지 않도록 2군에서만
      if (p.rosterTier !== '1군') {
        const roles = getRecommendedRoles(career, p);
        const cur = roles.find((x) => x.role === getPitcherAssignedRole(career, p));
        const best = cur && roles.find((x) => isStarterRole(x.role) !== isStarterRole(cur.role));
        if (best && best.suitability >= cur.suitability + 6) {
          add(p, { kind: 'ROLE', role: best.role === '선발' ? '선발' : '중간계투' }, 24);
        }
      }
    } else if (p.age <= 31 && !lineup.has(p.id) && (p.secondaryPositions?.length ?? 0) <= 1) {
      const best = ALL_FIELD_POSITIONS.map((x) => assessPosition(career, p, x))
        .filter((x) => !x.block)
        .sort((x, y) => y.suitability - x.suitability)[0];
      if (best) add(p, { kind: 'POSITION', position: best.position }, -5);
    }
  }
  // 투수와 야수를 번갈아 우선 배정
  const hitterTurn = Number(key.split('G')[1]) % 60 === 0;
  const turn = options.filter((x) => (x.p.role === '타자') === hitterTurn);
  const pick = (turn.length > 0 ? turn : options).sort((x, y) => y.score - x.score)[0];
  if (!pick) return;
  const from = pick.p.role === '투수' ? getPitcherAssignedRole(career, pick.p) : pick.p.position;
  if (pick.req.kind === 'ROLE') {
    pick.p.pitchRole = pick.req.role;
    pick.p.position = pick.req.role === '선발' ? 'SP' : 'RP';
  }
  attachProjectInPlace(career, pick.p, pick.req, pick.a, 'AI구단', from);
}

/** 화면 표시용 예상 기간 */
export function formatExpectedDuration(ticks: number): string {
  return ticks <= 0 ? '훈련 불필요' : `약 ${ticks * GAMES_PER_DEV_TICK}경기`;
}
