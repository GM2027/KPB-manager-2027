import { legacyFnv } from '../data/legacyNameSeeds';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import {
  CareerSave,
  LeagueAcquisitionCategory,
  LeagueAcquisitionRecord,
  Position,
  TeamId,
} from '../types/kbo';

export const LEAGUE_ACQUISITION_CATEGORIES: LeagueAcquisitionCategory[] = [
  'FA',
  '트레이드',
  '외국인·아시아쿼터',
  '신인',
  '방출선수 영입',
];

export interface RecordAcquisitionInput {
  dedupeKey: string;
  season: number;
  date: string;
  category: LeagueAcquisitionCategory;
  playerId?: string;
  playerName: string;
  position?: Position;
  previousTeamLabel: string;
  acquiringTeamId: TeamId;
  contractAmountLabel: string;
  note?: string;
}

/**
 * 확정된 영입만 '전체 구단 영입 현황'에 기록 (dedupeKey 기반 중복 절대 방지)
 * - 타 구단 영입 확정 시 간단한 리그 뉴스 알림 발행
 */
export function recordLeagueAcquisitionInPlace(
  career: CareerSave,
  input: RecordAcquisitionInput,
  options?: { pushNewsAlert?: boolean }
): LeagueAcquisitionRecord | null {
  if (!career.leagueAcquisitions) {
    career.leagueAcquisitions = [];
  }
  const cleanKey = input.dedupeKey.trim();
  if (!cleanKey) return null;

  const exists = career.leagueAcquisitions.some((r) => r.dedupeKey === cleanKey);
  if (exists) return null;

  const rec: LeagueAcquisitionRecord = {
    id: `acq-${input.season}-${career.leagueAcquisitions.length + 1}-${Math.abs(hashText(cleanKey))}`,
    dedupeKey: cleanKey,
    season: input.season,
    date: input.date,
    category: input.category,
    playerId: input.playerId,
    playerName: input.playerName,
    position: input.position,
    previousTeamLabel: input.previousTeamLabel,
    acquiringTeamId: input.acquiringTeamId,
    contractAmountLabel: input.contractAmountLabel,
    note: input.note,
  };

  career.leagueAcquisitions.unshift(rec);
  if (career.leagueAcquisitions.length > 600) {
    career.leagueAcquisitions = career.leagueAcquisitions.slice(0, 600);
  }

  // 타 구단 영입 확정 시 간단한 리그 뉴스 알림 (동일 dedupeKey 중복 뉴스 방지)
  const shouldAlert =
    options?.pushNewsAlert !== false &&
    input.acquiringTeamId !== career.playerTeamId;

  if (shouldAlert) {
    if (!career.newsFeed) career.newsFeed = [];
    const teamShort = KBO_TEAMS[input.acquiringTeamId]?.shortName ?? input.acquiringTeamId;
    const headline = `[구단 영입 · ${input.category}] ${teamShort}, ${input.playerName} 영입 (${input.contractAmountLabel})`;
    const alreadyInNews = career.newsFeed.some((n) => n.headline === headline && n.date === input.date);
    if (!alreadyInNews) {
      career.newsFeed.unshift({
        id: `news-acq-${cleanKey}`,
        season:
          career.phase === 'OFFSEASON' && career.offseasonRolledOverSeason !== career.season
            ? Math.max(input.season, career.season + 1)
            : input.season,
        date: input.date,
        category: '이적·계약',
        headline,
        body: `${teamShort} 구단이 ${input.previousTeamLabel} 출신 ${input.playerName}${input.position ? `(${input.position})` : ''} 선수를 ${input.category} 형태로 영입 확정했습니다. (${input.contractAmountLabel})`,
        teamId: input.acquiringTeamId,
      });
      if (career.newsFeed.length > 220) {
        career.newsFeed = career.newsFeed.slice(0, 220);
      }
    }
  }

  return rec;
}

function hashText(str: string): number {
  return legacyFnv(str);
}

/**
 * 기존 세이브 호환: leagueAcquisitions 배열을 보장하고 기존 확정 드래프트 지명 등을 중복 없이 보강
 */
export function ensureLeagueAcquisitionsInPlace(career: CareerSave): void {
  if (!career.leagueAcquisitions) {
    career.leagueAcquisitions = [];
  }

  // 이미 확정 완료된 드래프트 지명 결과가 있으면 중복 없이 동기화
  if (career.draftState && Array.isArray(career.draftState.picks)) {
    const draftSeason = career.draftState.season;
    const draftDate = `${draftSeason}-09-17`;
    const draftTeamCount = Math.max(
      10,
      career.draftState.draftOrder?.length || getActiveTeamIds(career).length || 10
    );
    const hasPickSchedule =
      Array.isArray(career.draftState.pickSchedule) && career.draftState.pickSchedule.length > 0;

    // 기존 세이브에 10구단 고정 순번 계산으로 중복 생성된 동일 신인 드래프트 항목이 있으면 자동 정화
    const canonicalKeyByCandId = new Map<string, string>();
    for (let idx = 0; idx < career.draftState.picks.length; idx++) {
      const pick = career.draftState.picks[idx];
      if (!pick.candidateId) continue;
      const candKey = String(pick.candidateId);
      const overallPick = hasPickSchedule
        ? idx + 1
        : (Math.max(1, pick.round) - 1) * draftTeamCount + pick.pickInRound;
      canonicalKeyByCandId.set(candKey, `draft-${draftSeason}-${overallPick}-${candKey}`);
    }
    const extractDraftCandKey = (dedupeKey: string): string | null => {
      const prefix = `draft-${draftSeason}-`;
      if (!dedupeKey.startsWith(prefix)) return null;
      const rest = dedupeKey.slice(prefix.length);
      const sep = rest.indexOf('-');
      return sep >= 0 ? rest.slice(sep + 1) : null;
    };
    if (canonicalKeyByCandId.size > 0 && career.leagueAcquisitions.length > 0) {
      const existingKeys = new Set(career.leagueAcquisitions.map((r) => r.dedupeKey));
      const seenDraftCand = new Set<string>();
      career.leagueAcquisitions = career.leagueAcquisitions.filter((rec) => {
        if (rec.category !== '신인' || rec.season !== draftSeason) {
          return true;
        }
        const matchedCand = extractDraftCandKey(rec.dedupeKey);
        if (!matchedCand || !canonicalKeyByCandId.has(matchedCand)) return true;
        const canonicalKey = canonicalKeyByCandId.get(matchedCand)!;
        // 정식 키 항목이 이미 있으면 오계산된 구 중복 키는 제거
        if (rec.dedupeKey !== canonicalKey && existingKeys.has(canonicalKey)) {
          return false;
        }
        if (seenDraftCand.has(matchedCand)) {
          return false;
        }
        seenDraftCand.add(matchedCand);
        return true;
      });
    }

    for (let idx = 0; idx < career.draftState.picks.length; idx++) {
      const pick = career.draftState.picks[idx];
      if (!pick.candidateId || !pick.playerName || !pick.teamId) continue;
      const candKey = String(pick.candidateId);
      const cand = career.draftState.candidates?.find((c) => c.id === pick.candidateId);
      const overallPick = hasPickSchedule
        ? idx + 1
        : (Math.max(1, pick.round) - 1) * draftTeamCount + pick.pickInRound;
      const canonicalKey = `draft-${draftSeason}-${overallPick}-${candKey}`;
      const alreadyHasDraftRec = career.leagueAcquisitions.some(
        (r) =>
          r.dedupeKey === canonicalKey ||
          (r.category === '신인' &&
            r.season === draftSeason &&
            extractDraftCandKey(r.dedupeKey) === candKey)
      );
      if (alreadyHasDraftRec) continue;

      const bonus =
        pick.signingBonusBillion ??
        cand?.signingBonusBillion ??
        (pick.round <= 1 ? 3.0 : pick.round <= 3 ? 1.1 : 0.4);
      const roundLabel = pick.round === 0 ? '창단 우선지명' : `${pick.round}R`;
      recordLeagueAcquisitionInPlace(
        career,
        {
          dedupeKey: canonicalKey,
          season: draftSeason,
          date: draftDate,
          category: '신인',
          playerName: pick.playerName,
          position: pick.position ?? cand?.position,
          previousTeamLabel: cand?.school ? `${cand.school} (${cand.originType})` : '신인 드래프트',
          acquiringTeamId: pick.teamId,
          contractAmountLabel: `계약금 ${bonus.toFixed(1)}억`,
          note: `${roundLabel} 전체 ${overallPick}순위 지명`,
        },
        { pushNewsAlert: false }
      );
    }
  }
}

export interface LeagueAcquisitionFilter {
  teamId?: TeamId | 'ALL';
  season?: number | 'ALL';
  category?: LeagueAcquisitionCategory | 'ALL';
  search?: string;
}

export function queryLeagueAcquisitions(
  career: CareerSave,
  filter: LeagueAcquisitionFilter = {}
): LeagueAcquisitionRecord[] {
  const list = career.leagueAcquisitions ?? [];
  const q = (filter.search ?? '').trim().toLowerCase();
  return list.filter((rec) => {
    if (filter.teamId && filter.teamId !== 'ALL' && rec.acquiringTeamId !== filter.teamId) {
      return false;
    }
    if (filter.season && filter.season !== 'ALL' && rec.season !== filter.season) {
      return false;
    }
    if (filter.category && filter.category !== 'ALL' && rec.category !== filter.category) {
      return false;
    }
    if (q) {
      const hay = `${rec.playerName} ${rec.previousTeamLabel} ${KBO_TEAMS[rec.acquiringTeamId]?.name ?? rec.acquiringTeamId} ${rec.contractAmountLabel} ${rec.note ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
