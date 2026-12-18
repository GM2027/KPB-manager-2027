import { PitchRepertoire, MilitaryStatus, Player } from '../types/kbo';

/**
 * 병역 8대 공식 상태 판정 및 이벤트 제어 엔진.
 *
 * 상태 구분:
 * - '군필'           : 병역 이행 완료 (입대 이벤트 영구 차단)
 * - '미필'           : 확인된 병역 미필 국내 선수 (입대 가능)
 * - '복무 중'        : 상무 피닉스 등 현역/군 복무 중 (레거시 '상무복무' 포함)
 * - '입대 예정'      : 입대 확정 대기 상태
 * - '예술·체육요원'  : 올림픽 메달 / 아시안게임 금메달 병역특례 (입대 이벤트 영구 차단)
 * - '면제'           : 전시근로역·병역면제 (입대 이벤트 영구 차단)
 * - '해당 없음'      : 외국인·아시아쿼터 선수 (입대 이벤트 영구 차단)
 * - '미확인'         : 실제 병역 정보가 공개되지 않은 선수의 원자료 값.
 *                      게임에서는 assumeUnknownMilitaryStatusInPlace가 '미필' 또는 '군필'로 바꿔 병역을 진행시킨다.
 */

const ASSUMED_MILITARY_NOTE_PREFIX = '병역 정보 비공개';

/** 실제 정보가 없어 게임에서 임의로 정한 병역 상태인지 (검증된 자료가 나오면 덮어쓸 수 있음) */
export function isAssumedMilitaryStatus(player: Pick<Player, 'militaryStatus' | 'militaryNote'>): boolean {
  return (
    !player.militaryStatus ||
    player.militaryStatus === '미확인' ||
    ((player.militaryStatus === '미필' || player.militaryStatus === '군필') &&
      Boolean(player.militaryNote?.startsWith(ASSUMED_MILITARY_NOTE_PREFIX)))
  );
}

/** 공개 보도로 전역이 알려졌으나 출전 기록 공백만으로는 판정되지 않는 선수 */
const KNOWN_DISCHARGED_PLAYER_NAMES: ReadonlySet<string> = new Set(['박강완', '김찬현']);

/** 1군 기록 사이에 2시즌 이상 공백이 있으면 그 기간에 병역을 마친 것으로 본다 */
function hasServiceLengthRecordGap(player: Pick<Player, 'historicalSeasons'>): boolean {
  const seasons = [...new Set((player.historicalSeasons ?? []).map((h) => h.season))]
    .filter((s) => s <= 2026)
    .sort((a, b) => a - b);
  return seasons.some((s, i) => i > 0 && s - seasons[i - 1] >= 3);
}

/**
 * 병역 '미확인' 국내 선수의 게임 내 병역 상태 확정.
 * - 2027년 기준 만 28세 이상, 1군 기록 공백 2시즌 이상, 전역 보도가 있는 선수 → '군필'
 * - 나머지 → '미필' (상무 지원·만 28세 현역 입대·대표팀 병역특례 대상)
 */
export function assumeUnknownMilitaryStatusInPlace(player: Player, season: number): void {
  if (player.category !== '국내') return;
  if (player.militaryStatus && player.militaryStatus !== '미확인') return;
  const ageIn2027 = player.age - Math.max(0, season - 2027);
  const served =
    ageIn2027 >= 28 ||
    player.age >= 33 ||
    hasServiceLengthRecordGap(player) ||
    (player.originType !== 'virtual' && ageIn2027 >= 22 && KNOWN_DISCHARGED_PLAYER_NAMES.has(player.name));
  player.militaryStatus = served ? '군필' : '미필';
  player.militaryNote = `${ASSUMED_MILITARY_NOTE_PREFIX} — 게임에서는 ${served ? '군필' : '미필'}로 적용`;
}

export function isMilitaryServing(status?: MilitaryStatus | null): boolean {
  return status === '복무 중' || status === '상무복무';
}

export function isSangmuServing(
  player: Pick<Player, 'militaryStatus' | 'militaryServiceBranch'>
): boolean {
  return isMilitaryServing(player.militaryStatus) && player.militaryServiceBranch !== '현역';
}

export function isActiveDutyServing(
  player: Pick<Player, 'militaryStatus' | 'militaryServiceBranch'>
): boolean {
  return isMilitaryServing(player.militaryStatus) && player.militaryServiceBranch === '현역';
}

/**
 * 만 28세 이상 미필/입대예정 국내 선수 강제 현역 입대 대상 판정.
 * - 군필 / 예술·체육요원 / 면제 / 해당 없음 / 복무 중 / 미확인 선수는 절대 대상이 아님.
 */
export function isMandatoryActiveDutyOverdue(
  player: Pick<Player, 'category' | 'rosterTier' | 'militaryStatus' | 'age'>
): boolean {
  if (player.category !== '국내') return false;
  if (
    player.rosterTier === '은퇴' ||
    player.rosterTier === '해외이적' ||
    player.rosterTier === 'FA' ||
    player.rosterTier === '제외후보'
  ) {
    return false;
  }
  if (isMilitaryResolved(player.militaryStatus) || isMilitaryServing(player.militaryStatus)) {
    return false;
  }
  if (!player.militaryStatus || player.militaryStatus === '미확인') return false;
  if (player.militaryStatus !== '미필' && player.militaryStatus !== '입대 예정') return false;
  return player.age >= 28;
}

export function isMilitaryResolved(status?: MilitaryStatus | null): boolean {
  return (
    status === '군필' ||
    status === '예술·체육요원' ||
    status === '면제' ||
    status === '해당 없음'
  );
}

/**
 * 실제/가상 선수의 병역 상태 정규화 (화면 및 엔진 공통).
 * 미지정 국내 선수를 절대 '미필'로 단정하지 않고 '미확인'으로 반환합니다.
 * 외국인/아시아쿼터 선수는 항상 '해당 없음'으로 반환합니다.
 */
export function resolveDisplayMilitaryStatus(player: Pick<Player, 'category' | 'militaryStatus'>): MilitaryStatus {
  if (player.category !== '국내') {
    return '해당 없음';
  }
  if (!player.militaryStatus) {
    return '미확인';
  }
  if (player.militaryStatus === '상무복무') {
    return '복무 중';
  }
  return player.militaryStatus;
}

/**
 * 자동 의무 입대 또는 상무 지원 가능 여부 엄격 판정.
 * - 군필 / 예술·체육요원 / 면제 / 해당 없음 / 복무 중 / 미확인 선수는 입대 불가!
 * - 오직 확인된 '미필' 또는 '입대 예정' 국내 선수(만 27세 이하)만 대상.
 */
export function canPlayerEnlistMilitary(
  player: Pick<Player, 'category' | 'rosterTier' | 'militaryStatus' | 'age'>,
  options?: { allowPlanned?: boolean; maxAge?: number }
): boolean {
  if (player.category !== '국내') return false;
  if (
    player.rosterTier === '은퇴' ||
    player.rosterTier === '해외이적' ||
    player.rosterTier === 'FA' ||
    player.rosterTier === '제외후보'
  ) {
    return false;
  }
  if (isMilitaryResolved(player.militaryStatus) || isMilitaryServing(player.militaryStatus)) {
    return false;
  }
  if (!player.militaryStatus || player.militaryStatus === '미확인') {
    return false;
  }
  const allowPlanned = options?.allowPlanned ?? true;
  const eligibleStatus =
    player.militaryStatus === '미필' || (allowPlanned && player.militaryStatus === '입대 예정');
  if (!eligibleStatus) return false;

  const maxAge = options?.maxAge ?? 27;
  if (player.age > maxAge) return false;
  return true;
}

/**
 * 자동 의무 입대 이벤트(시즌 개막 시 만 26~27세) 대상 판정.
 */
export function isEligibleForMandatoryEnlistment(
  player: Pick<Player, 'category' | 'rosterTier' | 'militaryStatus' | 'age'>
): boolean {
  return canPlayerEnlistMilitary(player, { allowPlanned: true, maxAge: 28 });
}

export function formatMilitaryStatusLabel(
  status: MilitaryStatus | undefined,
  category?: Player['category']
): string {
  if (category && category !== '국내') return '해당 없음';
  if (!status) return '미확인';
  if (status === '상무복무') return '복무 중';
  return status;
}

export function getMilitaryBadgeToneClass(status: MilitaryStatus): string {
  switch (status) {
    case '예술·체육요원':
      return 'bg-emerald-600 text-white';
    case '면제':
      return 'bg-teal-600 text-white';
    case '군필':
      return 'bg-slate-700 text-white';
    case '복무 중':
    case '상무복무':
      return 'bg-blue-600 text-white';
    case '입대 예정':
      return 'bg-indigo-600 text-white';
    case '미필':
      return 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40';
    case '해당 없음':
      return 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300';
    case '미확인':
    default:
      return 'bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border border-slate-300/70 dark:border-slate-700';
  }
}

export function getPlayerHandednessSummary(player: {
  role: '타자' | '투수';
  throws?: 'L' | 'R' | null;
  bats?: 'L' | 'R' | 'S' | null;
  battingProfile?: { bats?: '우타' | '좌타' | '양타' } | null;
  pitchRepertoire?: { throws?: PitchRepertoire['throws'] } | null;
}): {
  shortLabel: '우타' | '좌타' | '양타' | PitchRepertoire['throws'];
  fullLabel: string;
  throwsCode: 'L' | 'R';
  batsCode: 'L' | 'R' | 'S';
} {
  const repThrows = player.pitchRepertoire?.throws;
  const profBats = player.battingProfile?.bats;

  const throwsCode: 'L' | 'R' =
    player.throws === 'L' || player.throws === 'R'
      ? player.throws
      : repThrows?.includes('좌')
        ? 'L'
        : 'R';

  const batsCode: 'L' | 'R' | 'S' =
    player.bats === 'L' || player.bats === 'R' || player.bats === 'S'
      ? player.bats
      : profBats === '좌타'
        ? 'L'
        : profBats === '양타'
          ? 'S'
          : profBats === '우타'
            ? 'R'
            : player.role === '투수' && throwsCode === 'L'
              ? 'L'
              : 'R';

  const throwsLabel =
    repThrows && ((repThrows.includes('좌') && throwsCode === 'L') || (!repThrows.includes('좌') && throwsCode === 'R'))
      ? repThrows
      : throwsCode === 'L'
        ? '좌투'
        : '우투';
  const batsLabel: '우타' | '좌타' | '양타' =
    batsCode === 'L' ? '좌타' : batsCode === 'S' ? '양타' : '우타';

  return {
    shortLabel: player.role === '투수' ? throwsLabel : batsLabel,
    fullLabel: `${throwsLabel}${batsLabel}`,
    throwsCode,
    batsCode,
  };
}

export function formatThrowsBatsKorean(
  throws?: 'L' | 'R' | null,
  bats?: 'L' | 'R' | 'S' | null,
  playerFallback?: {
    role: '타자' | '투수';
    throws?: 'L' | 'R' | null;
    bats?: 'L' | 'R' | 'S' | null;
    battingProfile?: { bats?: '우타' | '좌타' | '양타' } | null;
    pitchRepertoire?: { throws?: PitchRepertoire['throws'] } | null;
  }
): string {
  if (playerFallback) {
    return getPlayerHandednessSummary({
      ...playerFallback,
      throws: throws ?? playerFallback.throws,
      bats: bats ?? playerFallback.bats,
    }).fullLabel;
  }
  if (!throws && !bats) return '우투우타';
  const t = throws === 'L' ? '좌투' : throws === 'R' ? '우투' : '우투';
  const b =
    bats === 'L'
      ? '좌타'
      : bats === 'R'
      ? '우타'
      : bats === 'S'
      ? '양타'
      : '우타';
  return `${t}${b}`;
}
