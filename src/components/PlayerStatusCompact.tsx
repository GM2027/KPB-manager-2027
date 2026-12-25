import { getRequiredFaSeasons } from '../data/faServiceTime';
import { getFaRequalificationRemainingSeasons } from '../engine/faCompensationEngine';
import React from 'react';
import { getNationalityDisplay } from '../data/playerMetadata';
import { evaluateFranchiseStar } from '../engine/franchiseStarEngine';
import { isPlayerOnNationalTeamDuty } from '../engine/franchiseSystems';
import { getPlayerHandednessSummary, isMilitaryServing } from '../engine/militaryEngine';
import {
  getPlayerContractExpiryAlert,
  getPlayerRetirementAlert,
} from '../engine/leagueLifeEngine';
import { CareerSave, Player } from '../types/kbo';
import { CountryFlag } from './CountryFlag';

export type CompactStatusTone = 'danger' | 'warn' | 'info' | 'muted';

export interface CompactStatusTag {
  label: string;
  tone: CompactStatusTone;
  title?: string;
}

/**
 * 프랜차이즈 선수 여부 판정 (레전드 · 핵심 프랜차이즈만 목록에 ★ 표시).
 * 준프랜차이즈는 선수 상세정보에서만 표시합니다.
 */
export function isFranchiseStarPlayer(career: CareerSave, player: Player): boolean {
  const tier = evaluateFranchiseStar(career, player).tier;
  return tier === '레전드' || tier === '핵심 프랜차이즈';
}

/**
 * 선수 목록용 핵심 상태 태그 (선수당 최대 1개, 중요도 순 우선순위 적용).
 *
 * 목록 제외 항목(상세정보 전용): 준프랜차이즈, 원클럽맨, 임시주장, 은퇴 검토,
 * FA 등급, 부상 기간, 재활 경기 수, 국대 복귀 라운드, 정리예정 등.
 */
export function getPrimaryPlayerStatusTag(
  career: CareerSave,
  player: Player
): CompactStatusTag | null {
  // 1. 부상 (최우선)
  if (player.injury) {
    return {
      label: '부상',
      tone: 'danger',
      title: '부상 중 (상세정보에서 기간 확인)',
    };
  }

  // 2. 재활
  if (player.rehabGamesLeft && player.rehabGamesLeft > 0) {
    return {
      label: '재활',
      tone: 'warn',
      title: '재활 진행 중 (상세정보에서 잔여 경기 확인)',
    };
  }

  // 3. 국가대표 소집
  if (isPlayerOnNationalTeamDuty(player, career.gamesPlayed)) {
    return {
      label: '국대',
      tone: 'info',
      title: '국가대표 소집 중 (상세정보에서 복귀 일정 확인)',
    };
  }

  // 4. 상무 복무 (복무 중 / 레거시 상무복무)
  if (isMilitaryServing(player.militaryStatus)) {
    return {
      label: '상무',
      tone: 'info',
      title: player.militaryNote ?? '상무 피닉스 복무 중',
    };
  }

  // 5. FA 상태 (해외이적·은퇴 선수는 FA 배지 표시 금지)
  if (
    player.rosterTier !== '해외이적' &&
    player.rosterTier !== '은퇴' &&
    (player.rosterTier === 'FA' || player.contract.status === 'FA')
  ) {
    if (player.releasedAfter2026) {
      return {
        label: '무소속',
        tone: 'warn',
        title: '구단에서 방출된 무소속 선수 (보상 없이 자유계약 가능)',
      };
    }
    return {
      label: 'FA',
      tone: 'warn',
      title: 'FA 선수 (상세정보에서 등급 및 보상 규정 확인)',
    };
  }

  // 6. 계약 만료 예정 (FA 자격 만료 / 외국인 계약 만료)
  const expiryAlert = getPlayerContractExpiryAlert(career, player);
  if (
    expiryAlert &&
    (expiryAlert.kind === 'FA 자격 만료' || expiryAlert.kind === '외국인 계약 만료')
  ) {
    return {
      label: '계약 만료',
      tone: 'warn',
      title: '시즌 종료 후 계약 만료 예정 (상세정보 확인)',
    };
  }

  // 7. 은퇴 예정 (은퇴 유력만 표시 — 은퇴 검토는 상세정보 전용)
  const retireAlert = getPlayerRetirementAlert(player);
  if (retireAlert && retireAlert.level === '은퇴 유력') {
    return {
      label: '은퇴 예정',
      tone: 'muted',
      title: '은퇴 예정 (상세정보 확인)',
    };
  }

  // 8. 이적 요청
  if (player.tradeRequested) {
    return {
      label: '이적요청',
      tone: 'danger',
      title: '트레이드 요청 중',
    };
  }

  // 9. 육성 선수
  if (player.rosterTier === '육성') {
    return {
      label: '육성',
      tone: 'muted',
      title: '육성선수',
    };
  }

  return null;
}

const TONE_CLASS: Record<CompactStatusTone, string> = {
  danger: 'text-rose-600 dark:text-rose-400',
  warn: 'text-amber-700 dark:text-amber-400',
  info: 'text-sky-700 dark:text-sky-400',
  muted: 'text-slate-500 dark:text-slate-400',
};

/**
 * 프랜차이즈 선수 작은 별 아이콘 (★)
 */
export const FranchiseStarIcon: React.FC<{ active: boolean; title?: string }> = ({
  active,
  title = '프랜차이즈 선수',
}) => {
  if (!active) return null;
  return (
    <span
      className="text-amber-500 dark:text-amber-400 text-[11px] leading-none shrink-0 select-none"
      title={title}
      aria-label="프랜차이즈 선수"
    >
      ★
    </span>
  );
};

/**
 * 목록용 단일 상태 텍스트 태그 (배경·테두리 없는 텍스트 중심 컴팩트 디자인)
 */
export const PlayerCompactTag: React.FC<{
  career: CareerSave;
  player: Player;
  /** 필요 시 목록 문맥에서 특정 상태만 숨길 때 사용 (예: 이미 FA 시장 목록일 때 'FA' 중복 생략) */
  suppressLabels?: string[];
}> = ({ career, player, suppressLabels }) => {
  const tag = getPrimaryPlayerStatusTag(career, player);
  if (!tag) return null;
  if (suppressLabels && suppressLabels.includes(tag.label)) return null;
  return (
    <span
      title={tag.title}
      className={`text-[10px] font-semibold whitespace-nowrap shrink-0 leading-none ${TONE_CLASS[tag.tone]}`}
    >
      · {tag.label}
    </span>
  );
};

/**
 * 외국인 / 아시아쿼터 국기 아이콘 (컴팩트 목록용 · 텍스트 태그 없이 선명한 국기만 표시)
 */
export const PlayerForeignFlag: React.FC<{ player: Player }> = ({ player }) => {
  if (player.category === '국내' || !player.nationality) return null;
  const label = getNationalityDisplay(player.nationality).label;
  return (
    <span
      className="inline-flex items-center shrink-0"
      title={`${player.category} · ${label}`}
    >
      <CountryFlag nationality={player.nationality} size="xs" />
    </span>
  );
};

/**
 * 타자(우타·좌타·양타) / 투수(우투·좌투·우언·우사) 투타 성향 컴팩트 배지
 */
export const PlayerHandednessBadge: React.FC<{
  player: Player;
  showFull?: boolean;
}> = ({ player, showFull = false }) => {
  const info = getPlayerHandednessSummary(player);
  const label = showFull ? info.fullLabel : info.shortLabel;
  const toneClass =
    player.role === '타자'
      ? info.batsCode === 'L'
        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
        : info.batsCode === 'S'
          ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/35'
          : 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30'
      : info.shortLabel === '좌투'
        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35'
        : /[언사]$/.test(info.shortLabel)
          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35'
          : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300/70 dark:border-slate-700';

  return (
    <span
      title={`투타: ${info.fullLabel}`}
      className={`inline-flex items-center px-1.5 py-px rounded border text-[10px] font-bold leading-tight shrink-0 ${toneClass}`}
    >
      {label}
    </span>
  );
};

export interface PlayerFaCountdownInfo {
  seasonsUntilFa: number;
  creditedSeasons: number;
  requiredSeasons: number;
  label: string;
  shortLabel: string;
  tone: 'urgent' | 'soon' | 'normal';
  title: string;
}

/**
 * 국내 선수의 FA 취득(또는 다년계약 만료 후 차기 FA)까지 남은 시즌 수를 O(1)로 계산합니다.
 * - 선수 상세 카드를 열지 않고 선수단·계약·트레이드 목록에서 바로 확인하기 위한 용도
 */
export function getPlayerFaCountdownInfo(
  career: CareerSave,
  player: Player
): PlayerFaCountdownInfo | null {
  if (
    player.category !== '국내' ||
    player.rosterTier === '은퇴' ||
    player.rosterTier === '해외이적'
  ) {
    return null;
  }

  const bonusDays = player.nationalTeamBonusDays ?? 0;
  const regDays = Math.max(
    player.registrationDays ?? 0,
    (player.serviceYears ?? 0) * 145 + bonusDays
  );
  const creditedSeasons = Math.floor(regDays / 145);
  const requiredSeasons = getRequiredFaSeasons(player);
  const requalSeasonsLeft = getFaRequalificationRemainingSeasons(
    player,
    career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season
      ? career.season + 1
      : career.season
  );
  const qualSeasonsLeft = Math.max(0, requiredSeasons - creditedSeasons, requalSeasonsLeft);

  if (player.rosterTier === 'FA') {
    if (player.releasedAfter2026) return null;
    return {
      seasonsUntilFa: 0,
      creditedSeasons,
      requiredSeasons,
      label: 'FA 신분',
      shortLabel: 'FA',
      tone: 'urgent',
      title: `현재 FA 시장 등록 상태 (${creditedSeasons}/${requiredSeasons}시즌 충족)`,
    };
  }

  const isRolledOverOffseason =
    career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason === career.season;
  const isPreRolloverOffseason = career.phase === 'OFFSEASON' && !isRolledOverOffseason;
  const contractYears = Math.max(1, player.contract.years ?? 1);
  const yearsRem = Math.max(0, player.contract.yearsRemaining ?? (player.contract.status === '만료' ? 0 : 1));
  const explicitEndSeason = Math.max(
    player.contract.endSeason ?? 0,
    player.contract.pendingExtension?.endSeason ?? 0,
    typeof player.contract.startSeason === 'number' && player.contract.startSeason > 0
      ? player.contract.startSeason + contractYears - 1
      : 0,
    typeof player.signedAsFaSeason === 'number' && player.signedAsFaSeason > 0
      ? player.signedAsFaSeason + contractYears - 1
      : 0
  );
  // 구 세이브/임포트 데이터에서 endSeason·startSeason이 비어 있는 다년계약(예: 잔여 3~6년 FA 다년)은
  // 전체 계약기간(years)이 아닌 잔여 연수(yearsRemaining) 기준으로 종료 시즌을 정확히 역산합니다.
  const contractEnd =
    explicitEndSeason > 0
      ? explicitEndSeason
      : player.contract.status === '만료' || yearsRem <= 0
      ? isPreRolloverOffseason
        ? career.season
        : career.season - 1
      : isPreRolloverOffseason
      ? career.season + yearsRem
      : career.season + Math.max(0, yearsRem - 1);

  const hasValidPendingExtension = Boolean(
    player.contract.pendingExtension &&
      player.contract.pendingExtension.endSeason >=
        (isPreRolloverOffseason ? career.season + 1 : career.season)
  );
  const isContractExpired =
    !hasValidPendingExtension &&
    (player.contract.status === '만료' ||
      (isRolledOverOffseason
        ? contractEnd < career.season
        : isPreRolloverOffseason
        ? contractEnd <= career.season
        : yearsRem <= 0 && contractEnd < career.season));

  const contractSeasonsLeft = isContractExpired
    ? 0
    : isPreRolloverOffseason
    ? Math.max(0, contractEnd - career.season)
    : Math.max(1, contractEnd - career.season + 1);

  const hasActiveContractLock =
    !isContractExpired &&
    (isRolledOverOffseason
      ? contractEnd >= career.season && (contractYears >= 2 || yearsRem >= 2 || contractEnd > career.season)
      : contractEnd > career.season);

  // FA 자격 도달 연차와 현재 계약 만료 시점 중 더 늦은 시점이 실제 FA 시점
  // (정규시즌 기준: 7년차 신규 FA 예정자 qualSeasonsLeft=1 와 FA 다년 마지막 해 contractSeasonsLeft=1 이 모두 1로 통일!)
  const seasonsUntilFa = Math.max(qualSeasonsLeft, contractSeasonsLeft);

  if (seasonsUntilFa === 0) {
    return {
      seasonsUntilFa: 0,
      creditedSeasons,
      requiredSeasons,
      label: 'FA 자격',
      shortLabel: 'FA 자격',
      tone: 'urgent',
      title: `FA 자격 충족 (${creditedSeasons}/${requiredSeasons}시즌)`,
    };
  }

  if (seasonsUntilFa === 1) {
    const targetFaSeason = isPreRolloverOffseason ? career.season + 1 : career.season;
    const isNewFaCandidate = qualSeasonsLeft === 1;
    const isInSeason = career.phase !== 'OFFSEASON';
    const baseLabel = isInSeason ? '올 시즌 후 FA' : `${targetFaSeason}시즌 후 FA`;
    return {
      seasonsUntilFa: 1,
      creditedSeasons,
      requiredSeasons,
      label: baseLabel,
      shortLabel: isInSeason ? '올시즌후 FA' : 'FA D-1년',
      tone: 'urgent',
      title: isNewFaCandidate
        ? `현재 1군 등록 ${creditedSeasons}/${requiredSeasons}시즌${
            bonusDays > 0 ? ` (국대 포상 +${bonusDays}일 포함)` : ''
          } · ${targetFaSeason}시즌 1군 등록 충족 시 종료 후 신규 FA 취득 예정`
        : `FA 자격 충족(${creditedSeasons}/${requiredSeasons}시즌) · ${targetFaSeason}시즌 종료 후 FA 예정`,
    };
  }

  const expectedFaAfterSeason =
    (isPreRolloverOffseason ? career.season : career.season - 1) + seasonsUntilFa;

  return {
    seasonsUntilFa,
    creditedSeasons,
    requiredSeasons,
    label:
      hasActiveContractLock && contractSeasonsLeft >= qualSeasonsLeft
        ? `FA까지 ${seasonsUntilFa}년 (~${contractEnd})`
        : `FA까지 ${seasonsUntilFa}년`,
    shortLabel: `FA D-${seasonsUntilFa}년`,
    tone: seasonsUntilFa <= 2 ? 'soon' : 'normal',
    title: `현재 1군 등록 ${creditedSeasons}/${requiredSeasons}시즌${
      bonusDays > 0 ? ` (국대 포상 +${bonusDays}일 포함)` : ''
    } · ${
      hasActiveContractLock && contractSeasonsLeft >= qualSeasonsLeft
        ? `${contractEnd}시즌 계약 종료 후 FA 예정`
        : `${expectedFaAfterSeason}시즌 종료 후 FA 취득 예상 (${seasonsUntilFa}시즌 남음)`
    }`,
  };
}

/**
 * 자팀 선수 목록·계약 화면용 FA 잔여 기간 컴팩트 배지
 */
export const PlayerFaCountdownBadge: React.FC<{
  career: CareerSave;
  player: Player;
  compact?: boolean;
}> = ({ career, player, compact = false }) => {
  const info = getPlayerFaCountdownInfo(career, player);
  if (!info) return null;
  const toneClass =
    info.tone === 'urgent'
      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35'
      : info.tone === 'soon'
      ? 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/30'
      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  return (
    <span
      title={info.title}
      className={`inline-flex items-center px-1.5 py-0.5 rounded border font-mono-stats text-[10px] font-bold whitespace-nowrap shrink-0 leading-none ${toneClass}`}
    >
      {compact ? info.shortLabel : info.label}
    </span>
  );
};
