import React from 'react';
import { KBO_TEAMS } from '../data/kboTeams';
import { REAL_2026_STANDINGS } from '../data/real2026SeasonArchive';
import { TEAM_STADIUM_ASSET_CODE } from '../data/stadiumCatalog';
import { TEAM_UI_THEMES } from '../data/realKboHistories';
import type { TeamId } from '../types/kbo';
import { resolvePublicAssetUrl } from '../utils/assetUrl';
import { isTeamNameCustomized, isTeamStadiumCustomized } from '../utils/customTeamNameRegistry';
import { getActiveExpansionProfile } from '../utils/expansionClubRegistry';

/**
 * 메인 화면 → 구단 선택 → 단장 취임 흐름 공용 요소 (방송 그래픽 스타일)
 * - 데이터는 모두 기존 게임 데이터(구단 정보 · 2026 실제 순위 · 구장 사진)에서 가져옴
 */

export const TEAM_ENGLISH_NAMES: Record<TeamId, string> = {
  LG: 'SEOUL DUOS',
  한화: 'DAEJEON HAWKS',
  SSG: 'INCHEON EXPLORERS',
  삼성: 'DAEGU LEOS',
  NC: 'CHANGWON RAPTORS',
  KT: 'SUWON SORCERERS',
  롯데: 'BUSAN TITANS',
  KIA: 'GWANGJU PANTHERS',
  두산: 'SEOUL GRIZZLIES',
  키움: 'SEOUL GUARDIANS',
  신생: 'KPB EXPANSION CLUB',
};

export function teamEnglishName(teamId: TeamId): string {
  if (teamId === '신생') {
    const exp = getActiveExpansionProfile();
    if (exp?.englishName?.trim()) return exp.englishName.trim().toUpperCase();
  }
  // 에디터·패치로 구단명을 바꾸면 기본 영문명이 맞지 않으므로 바꾼 이름을 그대로 사용
  if (isTeamNameCustomized(teamId)) return KBO_TEAMS[teamId].name.toUpperCase();
  return TEAM_ENGLISH_NAMES[teamId];
}

/** 구단 홈구장 사진 (기존 구장 에셋) */
export function teamStadiumImage(teamId: TeamId): string {
  const code = TEAM_STADIUM_ASSET_CODE[teamId] ?? 'lg';
  const ext = code === 'expansion' ? 'webp' : 'jpg';
  return resolvePublicAssetUrl(`/stadiums/${code}/existing.${ext}`);
}

/** 홈구장 영문명 (구장 이름으로 판별 · 모르는 구장은 빈 문자열 → 표시 안 함) */
const STADIUM_ENGLISH: [RegExp, string][] = [
  // 가상 리그 구장 (예전 세이브의 실제 구장 이름도 같은 가상 영문명으로 표시)
  [/한강\s?볼파크|잠실/, 'SEOUL HANGANG BALLPARK'],
  [/레오스\s?파크|라이온즈\s?파크/, 'DAEGU LEOS PARK'],
  [/타이탄즈\s?스타디움|사직/, 'BUSAN TITANS STADIUM'],
  [/팬서스\s?필드|챔피언스\s?필드/, 'GWANGJU PANTHERS FIELD'],
  [/호크스\s?파크|볼파크/, 'DAEJEON HAWKS PARK'],
  [/이글스\s?파크/, 'DAEJEON HAWKS PARK'],
  [/익스플로러스\s?필드|랜더스\s?필드|문학/, 'INCHEON EXPLORERS FIELD'],
  [/소서러스\s?필드|위즈\s?파크/i, 'SUWON SORCERERS FIELD'],
  [/랩터스\s?파크|NC\s?파크|엔씨\s?파크/i, 'CHANGWON RAPTORS PARK'],
  [/가디언즈\s?돔|고척/, 'SEOUL GUARDIANS DOME'],
];

export function stadiumEnglishName(stadiumName: string, teamId?: TeamId): string {
  if (teamId && (isTeamNameCustomized(teamId) || isTeamStadiumCustomized(teamId))) return '';
  for (const [re, en] of STADIUM_ENGLISH) if (re.test(stadiumName)) return en;
  return '';
}

/** 구단 대표 컬러 (어두운 배경에서도 보이는 톤) */
export function teamColors(teamId: TeamId): { primary: string; secondary: string; accent: string; bright: string } {
  const info = KBO_TEAMS[teamId];
  const ui = TEAM_UI_THEMES[teamId];
  return {
    primary: info.primaryColor,
    secondary: info.secondaryColor,
    accent: info.accentColor ?? ui?.primaryDark ?? info.primaryColor,
    bright: ui?.primaryDark ?? info.accentColor ?? info.primaryColor,
  };
}

export interface Team2026Summary {
  regularRank: number;
  finalRank: number;
  wins: number;
  losses: number;
  draws: number;
  note: string;
}

export function team2026Summary(teamId: TeamId): Team2026Summary | null {
  const row = REAL_2026_STANDINGS.find((r) => r.teamId === teamId);
  if (!row) return null;
  return {
    regularRank: row.regularRank,
    finalRank: row.finalRank,
    wins: row.wins,
    losses: row.losses,
    draws: row.draws,
    note: row.postseasonNote ?? '',
  };
}

/** 구단 운영 난이도 (2026 최종 순위 기반 · 상위권일수록 출발이 수월) */
export function teamChallengeLevel(teamId: TeamId): { stars: number; label: string } {
  const s = team2026Summary(teamId);
  if (!s) return { stars: 3, label: '도전' };
  const r = s.finalRank;
  if (r <= 2) return { stars: 1, label: '쉬움' };
  if (r <= 4) return { stars: 2, label: '보통' };
  if (r <= 6) return { stars: 3, label: '도전' };
  if (r <= 8) return { stars: 4, label: '어려움' };
  return { stars: 5, label: '매우 어려움' };
}

/** 방송 그래픽 스타일 대제목 (영문 이탤릭 + 한글 부제) */
export const BroadcastHeading: React.FC<{
  kicker?: string;
  title: string;
  subtitle?: string;
  align?: 'left' | 'center';
  className?: string;
  titleClassName?: string;
}> = ({ kicker, title, subtitle, align = 'left', className = '', titleClassName = '' }) => (
  <div className={`${align === 'center' ? 'text-center' : 'text-left'} ${className}`}>
    {kicker && <div className="text-[11px] sm:text-xs font-black tracking-[0.32em] text-white/70 uppercase">{kicker}</div>}
    <div
      className={`font-black italic uppercase text-white leading-[0.95] tracking-tight drop-shadow-[0_4px_18px_rgba(0,0,0,0.6)] ${
        titleClassName || 'text-[clamp(28px,5vw,56px)]'
      }`}
    >
      {title}
    </div>
    {subtitle && <div className="mt-1.5 text-white/85 font-bold text-[clamp(13px,1.8vw,19px)] tracking-wide">{subtitle}</div>}
  </div>
);

/** 난이도 별점 */
export const ChallengeStars: React.FC<{ stars: number; className?: string }> = ({ stars, className = '' }) => (
  <span className={`inline-flex gap-0.5 ${className}`} aria-label={`난이도 ${stars}/5`}>
    {Array.from({ length: 5 }, (_, i) => (
      <span key={i} className={i < stars ? 'text-amber-400' : 'text-white/25'}>
        ★
      </span>
    ))}
  </span>
);
