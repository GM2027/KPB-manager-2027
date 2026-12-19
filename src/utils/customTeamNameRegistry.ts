import { KBO_TEAMS, STANDARD_TEAM_IDS } from '../data/kboTeams';
import { TeamId } from '../types/kbo';
import { syncBrandingGuardWithActiveTeams } from './brandingTextGuard';

export interface CustomTeamNameEntry {
  name: string;
  shortName: string;
  stadium?: string;
}

export type CustomTeamNameMap = Partial<Record<TeamId, CustomTeamNameEntry>>;

/** 앱 로드 시점의 10개 구단 기본 구단명·홈구장명 (창단 구단 '신생'은 창단 프로필과 함께 연동) */
const DEFAULT_TEAM_NAMES: Partial<Record<TeamId, CustomTeamNameEntry & { stadium: string }>> = Object.fromEntries(
  STANDARD_TEAM_IDS.map((tid) => [
    tid,
    { name: KBO_TEAMS[tid].name, shortName: KBO_TEAMS[tid].shortName, stadium: KBO_TEAMS[tid].stadium },
  ])
);

export const TEAM_NAME_LIMITS = { nameMax: 30, shortNameMax: 12, stadiumMax: 36 } as const;

export function isTeamNameEditable(teamId: TeamId): boolean {
  return Boolean(DEFAULT_TEAM_NAMES[teamId] || teamId === '신생');
}

export function getDefaultTeamName(teamId: TeamId): (CustomTeamNameEntry & { stadium: string }) | null {
  const d = DEFAULT_TEAM_NAMES[teamId];
  if (d) return { ...d };
  if (teamId === '신생' && KBO_TEAMS['신생']) {
    return {
      name: KBO_TEAMS['신생'].name,
      shortName: KBO_TEAMS['신생'].shortName,
      stadium: KBO_TEAMS['신생'].stadium,
    };
  }
  return null;
}

type TeamNameListener = () => void;
const teamNameListeners = new Set<TeamNameListener>();
let teamNamesVersion = 0;

export function subscribeCustomTeamNames(listener: TeamNameListener): () => void {
  teamNameListeners.add(listener);
  return () => {
    teamNameListeners.delete(listener);
  };
}

export function getCustomTeamNamesVersion(): number {
  return teamNamesVersion;
}

/**
 * 에디터 사용자 지정 구단명·홈구장명을 전역 KBO_TEAMS 및 화면 브랜딩 가드에 즉시 동기화합니다.
 * (구단명·약칭·구장명이 순위표·일정·구장관리·3D 중계·뉴스 등 모든 화면에 반영 / 미지정 구단은 기본값 복원)
 */
export function setActiveCustomTeamNames(names?: CustomTeamNameMap | null): void {
  let changed = false;
  for (const tid of STANDARD_TEAM_IDS) {
    const def = DEFAULT_TEAM_NAMES[tid];
    if (!def) continue;
    const custom = names?.[tid];
    const name = custom?.name?.trim() || def.name;
    const shortName = custom?.shortName?.trim() || def.shortName;
    const stadium = custom?.stadium?.trim() || def.stadium;
    if (
      KBO_TEAMS[tid].name !== name ||
      KBO_TEAMS[tid].shortName !== shortName ||
      KBO_TEAMS[tid].stadium !== stadium
    ) {
      changed = true;
    }
    KBO_TEAMS[tid].name = name;
    KBO_TEAMS[tid].shortName = shortName;
    KBO_TEAMS[tid].stadium = stadium;
  }
  const customExp = names?.['신생'];
  if (customExp && KBO_TEAMS['신생']) {
    if (customExp.name?.trim() && KBO_TEAMS['신생'].name !== customExp.name.trim()) {
      KBO_TEAMS['신생'].name = customExp.name.trim();
      changed = true;
    }
    if (customExp.shortName?.trim() && KBO_TEAMS['신생'].shortName !== customExp.shortName.trim()) {
      KBO_TEAMS['신생'].shortName = customExp.shortName.trim();
      changed = true;
    }
    if (customExp.stadium?.trim() && KBO_TEAMS['신생'].stadium !== customExp.stadium.trim()) {
      KBO_TEAMS['신생'].stadium = customExp.stadium.trim();
      changed = true;
    }
  }
  syncBrandingGuardWithActiveTeams();
  if (changed) {
    teamNamesVersion += 1;
    for (const listener of teamNameListeners) {
      try {
        listener();
      } catch {
        // ignore listener errors
      }
    }
  }
}
