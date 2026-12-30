import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Award,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  MessageSquareWarning,
  Newspaper,
  Search,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import {
  NEWS_PORTAL_FILTER_GROUPS,
  NewsPortalFilterGroup,
} from '../data/newsImageCatalog';
import { REAL_2026_STANDINGS } from '../data/real2026SeasonArchive';
import { PlayerPortrait } from './PlayerPortrait';
import {
  applyCoachSwapRecommendation,
  applyToNewTeamAsGm,
  buildInitialOwnerEval,
  computeLiveOwnerEvaluationReport,
  hasPlayerAttemptedMlbPosting,
  isPlayerActiveFaStatus,
  resolveClubEventChoice,
  resolvePlayerComplaint,
} from '../engine/franchiseSystems';
import { isMilitaryServing } from '../engine/militaryEngine';
import { computeStandings } from '../engine/stats';
import {
  canHoldPlayerMeeting,
  conductGmPlayerMeeting,
  getDissatisfactionLevel,
  getPlayerDissatisfaction,
  getReSignResistanceAssessment,
  GM_MEETING_ACTIONS,
} from '../engine/dissatisfactionEngine';
import {
  getMoraleMediaCooldownStatus,
  holdGmPressConference,
  holdLockerRoomTeamMeeting,
  LOCKER_ROOM_MEETINGS,
  LockerRoomMeetingId,
  PRESS_CONFERENCES,
  PressConferenceId,
} from '../engine/teamMoraleMediaEngine';
import {
  CareerSave,
  GmMeetingAction,
  MlbExportPlayerRecord,
  NewsArticle,
  Player,
  TeamId,
} from '../types/kbo';
import { isPastForeignExport } from '../utils/foreignExports';
import { getBreakoutStatusBadge } from '../engine/unexpectedStarEngine';
import { getScoutedRatingDisplay } from '../engine/scoutingFogEngine';
import { MlbTeamLogo } from './MlbTeamLogo';
import { formatOverseasClubName, sanitizeOverseasDisplayText } from '../data/overseasLeagueBranding';
import { NewsArticleVisual } from './NewsArticleVisual';
import { TeamLogo } from './TeamLogo';
import { GmCareerAndMediaPanel } from './GmCareerAndMediaPanel';
import { isVirtualOrGeneratedPlayer } from '../engine/playerPortraitEngine';
import {
  buildNewsVisualIndex,
  resolveNewsArticleVisual,
} from '../engine/newsVisualEngine';
import { resolveLicensedPortraitByPermanentId } from '../data/playerPortraitRegistry';

interface NewsAndEventsViewProps {
  career: CareerSave;
  fogOfWarScouting?: boolean;
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
  onSelectPlayer?: (playerId: string) => void;
}

type SubTab = 'news' | 'events' | 'coach' | 'owner';

export const NewsAndEventsView: React.FC<NewsAndEventsViewProps> = ({
  career,
  fogOfWarScouting = false,
  onUpdateCareer,
  onNotify,
  onSelectPlayer,
}) => {
  const unresolvedEvents = (career.clubEvents ?? []).filter((e) => !e.resolved);
  const visibleComplaints = (career.complaints ?? []).filter((c) => {
    if (c.resolved) return true;
    const pl = career.players[c.playerId];
    return Boolean(
      pl &&
        pl.teamId === career.playerTeamId &&
        pl.rosterTier !== '은퇴' &&
        pl.rosterTier !== '해외이적' &&
        pl.rosterTier !== 'FA' &&
        pl.rosterTier !== '제외후보'
    );
  });
  const unresolvedComplaints = visibleComplaints.filter((c) => !c.resolved);
  const activeCoachReports = (career.coachSwapReports ?? []).filter((r) => !r.applied);

  const [subTab, setSubTab] = useState<SubTab>(
    unresolvedEvents.length + unresolvedComplaints.length > 0
      ? 'events'
      : activeCoachReports.length > 0
      ? 'coach'
      : 'news'
  );
  const [newsPortalGroup, setNewsPortalGroup] = useState<NewsPortalFilterGroup>('ALL');
  const [newsTeamFilter, setNewsTeamFilter] = useState<'ALL' | TeamId>('ALL');
  const [newsSearch, setNewsSearch] = useState('');
  const [newsPage, setNewsPage] = useState(1);
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);
  const [mlbExportFilter, setMlbExportFilter] = useState<'ALL' | 'KOREAN' | 'FOREIGN'>('ALL');
  const NEWS_PAGE_SIZE = 18;

  const [showPastForeign, setShowPastForeign] = useState(false);

  const { koreanMlbExports, foreignMlbExports, pastForeignExports } = useMemo(() => {
    const exportsList = career.mlbExports ?? [];
    const playerCategoryByName = new Map<string, Player['category']>();
    for (const p of Object.values(career.players)) {
      if (!playerCategoryByName.has(p.name) || p.rosterTier === '해외이적') {
        playerCategoryByName.set(p.name, p.category);
      }
    }
    const korean: MlbExportPlayerRecord[] = [];
    const foreign: MlbExportPlayerRecord[] = [];
    const past: MlbExportPlayerRecord[] = [];
    for (const ex of exportsList) {
      if (isPastForeignExport(ex, career.season)) {
        past.push(ex);
        continue;
      }
      const isForeign =
        ex.exportRoute === '외국인역수출' ||
        ex.exportRoute === '아시아쿼터역수출' ||
        (ex.exportRoute === undefined &&
          playerCategoryByName.has(ex.playerName) &&
          playerCategoryByName.get(ex.playerName) !== '국내');
      if (isForeign) foreign.push(ex);
      else korean.push(ex);
    }
    past.sort((a, b) => b.seasonExported + b.contractYears - (a.seasonExported + a.contractYears));
    return { koreanMlbExports: korean, foreignMlbExports: foreign, pastForeignExports: past };
  }, [career.mlbExports, career.players, career.season]);
  const activeExportCount = koreanMlbExports.length + foreignMlbExports.length;

  const currentSeasonNews = useMemo(() => {
    const all = career.newsFeed ?? [];
    if (career.phase === 'OFFSEASON') {
      if (career.offseasonRolledOverSeason === career.season) {
        return all.filter((n) => n.season === career.season || n.season === career.season - 1);
      }
      return all.filter((n) => n.season === career.season || n.season === career.season + 1);
    }
    return all.filter((n) => n.season === career.season);
  }, [career.newsFeed, career.season, career.phase, career.offseasonRolledOverSeason]);

  const activeTeamIds = useMemo(() => getActiveTeamIds(career), [career]);

  const newsVisualIndex = useMemo(
    () => buildNewsVisualIndex(career),
    [career.players, career.amateurAndOverseas, career.mlbExports, career.expansion?.profile]
  );

  // 모든 현재 시즌 뉴스의 시각 메타를 1회 해석하여 필터·검색·카드·상세 모달에서 재사용 (고성능)
  const resolvedNewsEntries = useMemo(
    () =>
      currentSeasonNews.map((article) => ({
        article,
        visual: resolveNewsArticleVisual(article, career, newsVisualIndex),
      })),
    [currentSeasonNews, career, newsVisualIndex]
  );

  const filteredNewsEntries = useMemo(() => {
    const q = newsSearch.trim().toLowerCase();
    return resolvedNewsEntries.filter(({ article, visual }) => {
      if (newsPortalGroup !== 'ALL' && visual.portalGroup !== newsPortalGroup) return false;
      if (newsTeamFilter !== 'ALL') {
        const hitTeam =
          article.teamId === newsTeamFilter ||
          article.secondaryTeamId === newsTeamFilter ||
          article.fromTeamId === newsTeamFilter ||
          article.toTeamId === newsTeamFilter ||
          visual.primaryTeamId === newsTeamFilter ||
          visual.secondaryTeamId === newsTeamFilter;
        if (!hitTeam) return false;
      }
      if (q) {
        const hay = `${article.headline} ${article.body} ${visual.badgeLabel} ${visual.caption}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [resolvedNewsEntries, newsPortalGroup, newsTeamFilter, newsSearch]);

  useEffect(() => {
    setNewsPage(1);
  }, [newsPortalGroup, newsTeamFilter, newsSearch, career.season]);

  const { leadEntry, feedEntries, totalPages, pagedFeedEntries } = useMemo(() => {
    if (filteredNewsEntries.length === 0) {
      return {
        leadEntry: null,
        feedEntries: [] as typeof filteredNewsEntries,
        totalPages: 1,
        pagedFeedEntries: [] as typeof filteredNewsEntries,
      };
    }
    const specialIdx = filteredNewsEntries
      .slice(0, 8)
      .findIndex((x) => x.visual.importance === 'special');
    const highlightIdx = filteredNewsEntries
      .slice(0, 6)
      .findIndex((x) => x.article.isHighlight || x.visual.importance === 'major');
    const leadIdx = specialIdx >= 0 ? specialIdx : highlightIdx >= 0 ? highlightIdx : 0;
    const lead = filteredNewsEntries[leadIdx];
    const rest = filteredNewsEntries.filter((_, idx) => idx !== leadIdx);
    const pages = Math.max(1, Math.ceil(rest.length / NEWS_PAGE_SIZE));
    const safePage = Math.min(newsPage, pages);
    const paged = rest.slice((safePage - 1) * NEWS_PAGE_SIZE, safePage * NEWS_PAGE_SIZE);
    return { leadEntry: lead, feedEntries: rest, totalPages: pages, pagedFeedEntries: paged };
  }, [filteredNewsEntries, newsPage]);

  const selectedArticleEntry = useMemo(
    () =>
      selectedArticleId
        ? resolvedNewsEntries.find((x) => x.article.id === selectedArticleId) ?? null
        : null,
    [selectedArticleId, resolvedNewsEntries]
  );

  const specialNewsCount = useMemo(
    () => resolvedNewsEntries.filter((x) => x.visual.importance === 'special').length,
    [resolvedNewsEntries]
  );

  const mlbExportPlayerMap = useMemo(() => {
    const byId = new Map<string, Player>();
    const byName = new Map<string, Player>();
    for (const p of Object.values(career.players)) {
      byId.set(p.id, p);
      if (p.permanentId) byId.set(p.permanentId, p);
      // 동명이인 신인 드래프트·가상 국내 선수가 해외파(예: MLB 배지훈) 카드에 오매칭되지 않도록 해외이적·해외경력 실존 선수만 이름 매핑
      const isOverseasRosterMatch =
        p.rosterTier === '해외이적' ||
        (!isVirtualOrGeneratedPlayer(p) &&
          (p.permanentId?.startsWith('KBO-OVR-') ||
            (p.careerTeamHistory ?? []).some(
              (h) => h.league === 'MLB' || h.league === 'NPB' || Boolean(h.mlbTeamName)
            )));
      if (isOverseasRosterMatch && (!byName.has(p.name) || p.rosterTier === '해외이적')) {
        byName.set(p.name, p);
      }
    }
    return { byId, byName };
  }, [career.players]);

  const breakoutSpotlight = useMemo(() => {
    return Object.values(career.players)
      .filter((p): p is Player => {
        if (!p.unexpectedBreakout) return false;
        if (p.rosterTier === '은퇴' || p.rosterTier === '해외이적') return false;
        if (p.unexpectedBreakout.track === '임시상승세' && p.unexpectedBreakout.completed) return false;
        return (
          p.unexpectedBreakout.season === career.season ||
          (p.unexpectedBreakout.track === '장기각성' && p.unexpectedBreakout.mediaAttention >= 40)
        );
      })
      .sort((a, b) => {
        const sa = a.unexpectedBreakout!;
        const sb = b.unexpectedBreakout!;
        const trackDiff = (sb.track === '장기각성' ? 1 : 0) - (sa.track === '장기각성' ? 1 : 0);
        if (trackDiff !== 0) return trackDiff;
        if (sb.mediaAttention !== sa.mediaAttention) return sb.mediaAttention - sa.mediaAttention;
        if (fogOfWarScouting) return a.name.localeCompare(b.name, 'ko');
        return sb.appliedOvrGain - sa.appliedOvrGain;
      })
      .slice(0, 6);
  }, [career.players, career.season, fogOfWarScouting]);

  const standings = useMemo(
    () => computeStandings(career.gamesLedger, getActiveTeamIds(career)),
    [career]
  );
  const myRow = standings.find((r) => r.teamId === career.playerTeamId);
  const ownerEval = career.ownerEval ?? buildInitialOwnerEval(career.playerTeamId, career.season);
  const liveOwnerReport = useMemo(() => computeLiveOwnerEvaluationReport(career), [career]);
  const myStaff = career.coaches[career.playerTeamId] ?? [];

  const handleEventChoice = (eventId: string, choiceId: string) => {
    try {
      const { nextCareer, backupSnapshot } = resolveClubEventChoice(career, eventId, choiceId);
      onUpdateCareer(nextCareer, backupSnapshot);
      onNotify('구단 사건 대응이 즉시 반영되었습니다.', 'success');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '사건 처리 실패', 'error');
    }
  };

  const dissatisfiedPlayers = useMemo(() => {
    return Object.values(career.players)
      .filter(
        (p) =>
          p.teamId === career.playerTeamId &&
          p.rosterTier !== '은퇴' &&
          p.rosterTier !== '해외이적' &&
          p.rosterTier !== 'FA' &&
          p.rosterTier !== '제외후보' &&
          getPlayerDissatisfaction(p) >= 40
      )
      .sort((a, b) => getPlayerDissatisfaction(b) - getPlayerDissatisfaction(a));
  }, [career.players, career.playerTeamId]);

  const moraleCooldown = useMemo(() => getMoraleMediaCooldownStatus(career), [career]);

  const handleLockerMeeting = (actionId: LockerRoomMeetingId) => {
    try {
      const { nextCareer, backupSnapshot, record } = holdLockerRoomTeamMeeting(career, actionId);
      onUpdateCareer(nextCareer, backupSnapshot);
      onNotify(`[라커룸 미팅] ${record.title} 완료 — ${record.effectSummary}`, 'success');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '라커룸 미팅 진행 오류', 'error');
    }
  };

  const handlePressConference = (actionId: PressConferenceId) => {
    try {
      const { nextCareer, backupSnapshot, record } = holdGmPressConference(career, actionId);
      onUpdateCareer(nextCareer, backupSnapshot);
      onNotify(`[단장 기자회견] ${record.title} 완료 — ${record.effectSummary}`, 'success');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '기자회견 진행 오류', 'error');
    }
  };

  const handleGmMeeting = (playerId: string, action: GmMeetingAction) => {
    try {
      const { nextCareer, backupSnapshot, summary } = conductGmPlayerMeeting(
        career,
        playerId,
        action
      );
      onUpdateCareer(nextCareer, backupSnapshot);
      onNotify(summary, 'success');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '선수 면담 실패', 'error');
    }
  };

  const handleComplaint = (
    complaintId: string,
    action: '출전보장' | '연봉조정' | '포스팅지원' | '역할설명' | '트레이드수용'
  ) => {
    try {
      const { nextCareer, backupSnapshot } = resolvePlayerComplaint(career, complaintId, action);
      onUpdateCareer(nextCareer, backupSnapshot);
      onNotify(`선수 면담(${action}) 처리가 완료되었습니다.`, 'success');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '면담 처리 실패', 'error');
    }
  };

  const handleCoachSwap = (reportId: string) => {
    try {
      const { nextCareer, backupSnapshot } = applyCoachSwapRecommendation(career, reportId);
      onUpdateCareer(nextCareer, backupSnapshot);
      onNotify('코칭스태프 교체 건의가 로스터에 즉시 반영되었습니다.', 'success');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '교체 적용 실패', 'error');
    }
  };

  const handleTransferTeam = (targetTeamId: TeamId) => {
    try {
      const { nextCareer, backupSnapshot } = applyToNewTeamAsGm(career, targetTeamId);
      onUpdateCareer(nextCareer, backupSnapshot);
      onNotify(`${KBO_TEAMS[targetTeamId].name} 신임 단장으로 취임했습니다!`, 'success');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '구단 이적 실패', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Newspaper className="w-5 h-5 team-accent-text" />
            구단 뉴스 · 사건 · 면담 · 구단주 평가
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {career.season}시즌 리그 속보, 이달의 선수, 선수 불만·이적 요청, 코칭스태프 실시간 컨디션 보고와 구단주 평가를 관리합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'news' as const, label: `${career.season} 리그 뉴스 (${currentSeasonNews.length})` },
            {
              id: 'events' as const,
              label: `구단 사건·면담 (${unresolvedEvents.length + unresolvedComplaints.length})`,
            },
            { id: 'coach' as const, label: `코치 컨디션 보고 (${activeCoachReports.length})` },
            {
              id: 'owner' as const,
              label: `구단주 평가·단장 커리어·인터뷰${
                (career.pendingMediaInterviews?.length ?? 0) > 0
                  ? ` (${career.pendingMediaInterviews!.length})`
                  : ''
              }`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                subTab === tab.id
                  ? 'team-accent-bg team-accent-border'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 대기 중인 언론 인터뷰 알림 배너 (다른 탭에 있을 때 빠른 이동 지원) */}
      {subTab !== 'owner' && (career.pendingMediaInterviews?.length ?? 0) > 0 && (
        <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-semibold text-amber-800 dark:text-amber-300">
            대기 중인 공식 언론 인터뷰 · 기자회견 {career.pendingMediaInterviews!.length}건:{' '}
            <span className="font-normal text-slate-700 dark:text-slate-200">
              [{career.pendingMediaInterviews![0].triggerLabel}] {career.pendingMediaInterviews![0].question}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSubTab('owner')}
            className="px-3 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-bold"
          >
            인터뷰 응답하기 →
          </button>
        </div>
      )}

      {/* TAB 1: NEWS FEED */}
      {subTab === 'news' && (
        <div className="space-y-3">
          {/* 리그 화제의 각성 · 상승세 스타 요약 카드 */}
          <div className="bg-white dark:bg-slate-900 border border-amber-500/30 dark:border-amber-500/25 rounded-lg p-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-800 dark:text-amber-300">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{career.season}시즌 리그 화제의 각성 · 상승세 선수</span>
              </div>
              <span className="text-[11px] font-mono-stats text-slate-500 dark:text-slate-400">
                장기각성 {career.unexpectedBreakoutTracker?.majorBreakoutsThisSeason ?? 0}명 · 일시적 상승세{' '}
                {career.unexpectedBreakoutTracker?.hotStreaksThisSeason ?? 0}명
              </span>
            </div>
            {breakoutSpotlight.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                아직 리그 화제의 각성 선수가 등장하지 않았습니다. 시즌 경기(20경기 이후)가 진행되면 {activeTeamIds.length}개 구단 전체에서 낮은 확률로 예상치 못한 스타가 탄생합니다.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 mt-2.5">
                {breakoutSpotlight.map((pl) => {
                  const st = pl.unexpectedBreakout!;
                  const badge = getBreakoutStatusBadge(pl);
                  const isMajor = st.track === '장기각성';
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => onSelectPlayer?.(pl.id)}
                      className="text-left rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 hover:border-amber-500/50 px-2.5 py-2 transition-colors cursor-pointer flex items-center gap-2.5"
                    >
                      <PlayerPortrait
                        player={pl}
                        season={career.season}
                        size="sm"
                        showSourceTag={false}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1 min-w-0">
                            <TeamLogo teamId={pl.teamId} size="xs" />
                            <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {pl.name}
                            </span>
                            <span className="text-[10px] font-mono-stats text-slate-500 shrink-0">
                              {pl.position}·{pl.age}세
                            </span>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                              isMajor
                                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/35'
                                : 'bg-sky-500/15 text-sky-800 dark:text-sky-300 border border-sky-500/35'
                            }`}
                          >
                            {badge?.label ?? st.archetype}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-1.5 text-[11px] font-mono-stats">
                          {(() => {
                            const sc = getScoutedRatingDisplay(career, pl, fogOfWarScouting);
                            return (
                              <span className="text-slate-700 dark:text-slate-300">
                                OVR <strong>{sc.ovrText}</strong>
                                {!sc.isFogged && st.appliedOvrGain > 0 && (
                                  <span className="text-emerald-600 dark:text-emerald-400"> (+{st.appliedOvrGain})</span>
                                )}{' '}
                                · POT <strong>{sc.potText}</strong>
                                {!sc.isFogged && st.appliedPotGain > 0 && (
                                  <span className="text-emerald-600 dark:text-emerald-400"> (+{st.appliedPotGain})</span>
                                )}
                              </span>
                            );
                          })()}
                          <span className="text-amber-700 dark:text-amber-400 font-bold">
                            언론 {st.mediaAttention}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* KBO GM NEWS SPORTS PORTAL MASTHEAD & FILTER BAR (§8) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
            <div className="px-4 py-3 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <span className="px-2 py-0.5 rounded bg-rose-600 text-[10px] font-black tracking-wider uppercase">
                  LIVE
                </span>
                <span className="text-sm sm:text-base font-black tracking-tight">
                  KBO GM NEWS
                </span>
                <span className="text-[11px] text-slate-300 hidden sm:inline">
                  {career.season} 프로야구 공식 스포츠 포털 · 기사 {currentSeasonNews.length}건
                  {specialNewsCount > 0 ? ` · 특집 ${specialNewsCount}건` : ''}
                </span>
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={newsSearch}
                  onChange={(e) => setNewsSearch(e.target.value)}
                  placeholder="선수·구단·기사 검색..."
                  className="w-full pl-8 pr-7 py-1 rounded-md bg-slate-800/90 border border-slate-700 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
                />
                {newsSearch && (
                  <button
                    type="button"
                    onClick={() => setNewsSearch('')}
                    aria-label="검색어 지우기"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Topic Filters (Sports Portal Tabs) */}
            <div className="px-3.5 pt-2.5 pb-2 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
              {NEWS_PORTAL_FILTER_GROUPS.map((grp) => {
                const active = newsPortalGroup === grp.id;
                return (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => setNewsPortalGroup(grp.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'team-accent-bg team-accent-border shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                    }`}
                  >
                    {grp.label}
                  </button>
                );
              })}
            </div>

            {/* Club Filter Strip (10 or 11 active clubs including custom expansion club) */}
            <div className="px-3.5 py-2 bg-slate-50/70 dark:bg-slate-950/60 flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => setNewsTeamFilter('ALL')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 transition-colors cursor-pointer ${
                  newsTeamFilter === 'ALL'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                }`}
              >
                전체 구단
              </button>
              {activeTeamIds.map((tid) => {
                const active = newsTeamFilter === tid;
                return (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => setNewsTeamFilter(active ? 'ALL' : tid)}
                    className={`px-2 py-1 rounded-full text-[11px] font-bold border shrink-0 inline-flex items-center gap-1 transition-colors cursor-pointer ${
                      active
                        ? 'team-accent-bg team-accent-border'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                    }`}
                  >
                    <TeamLogo teamId={tid} size="xs" />
                    <span>{KBO_TEAMS[tid].shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {filteredNewsEntries.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-8 text-center text-sm text-slate-500 space-y-2">
              <div>조건에 맞는 리그 뉴스가 없습니다. 경기를 진행하거나 필터를 변경해 보세요.</div>
              {(newsPortalGroup !== 'ALL' || newsTeamFilter !== 'ALL' || newsSearch) && (
                <button
                  type="button"
                  onClick={() => {
                    setNewsPortalGroup('ALL');
                    setNewsTeamFilter('ALL');
                    setNewsSearch('');
                  }}
                  className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  필터 초기화
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {/* TOP HEADLINE LEAD STORY HERO CARD */}
              {leadEntry && (() => {
                const { article: leadArticle, visual: leadVisual } = leadEntry;
                const isSpecialLead = leadVisual.importance === 'special';
                return (
                  <article
                    onClick={() => setSelectedArticleId(leadArticle.id)}
                    className={`bg-white dark:bg-slate-900 rounded-xl p-3.5 sm:p-4 shadow-sm transition-colors cursor-pointer ${
                      isSpecialLead
                        ? 'border-2 border-amber-400/75 dark:border-amber-500/60 bg-gradient-to-br from-amber-50/35 via-white to-white dark:from-amber-950/20 dark:via-slate-900 dark:to-slate-900'
                        : 'border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex flex-col md:flex-row gap-4">
                      <NewsArticleVisual
                        visual={leadVisual}
                        variant="hero"
                        onSelectPlayer={onSelectPlayer}
                      />
                      <div className="min-w-0 flex-1 flex flex-col justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex-wrap">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-black tracking-wide ${
                                isSpecialLead
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'bg-rose-600 text-white'
                              }`}
                            >
                              {isSpecialLead ? 'SPECIAL HEADLINE' : 'MAIN HEADLINE'}
                            </span>
                            <span className="font-mono-stats">{leadArticle.date}</span>
                            <span>·</span>
                            <span className="team-accent-text font-bold">
                              {leadVisual.badgeLabel}
                            </span>
                            {leadVisual.primaryTeamId && (
                              <>
                                <span>·</span>
                                <span className="inline-flex items-center gap-1 font-bold text-slate-700 dark:text-slate-200">
                                  <TeamLogo teamId={leadVisual.primaryTeamId} size="xs" />
                                  {KBO_TEAMS[leadVisual.primaryTeamId].shortName}
                                </span>
                              </>
                            )}
                            {leadArticle.verifiedStats && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                                기록 검증완료
                              </span>
                            )}
                          </div>
                          <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white mt-2 leading-snug">
                            {sanitizeOverseasDisplayText(leadArticle.headline)}
                          </h3>
                          <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 mt-2 leading-relaxed line-clamp-3">
                            {sanitizeOverseasDisplayText(leadArticle.body)}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono-stats font-bold">
                            {leadVisual.contractSummary && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                {leadVisual.contractSummary}
                              </span>
                            )}
                            {leadArticle.fanSentimentImpact ? (
                              <span
                                className={`px-1.5 py-0.5 rounded ${
                                  leadArticle.fanSentimentImpact > 0
                                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                    : 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
                                }`}
                              >
                                팬 여론 {leadArticle.fanSentimentImpact > 0 ? `+${leadArticle.fanSentimentImpact}` : leadArticle.fanSentimentImpact}
                              </span>
                            ) : null}
                            {leadArticle.attendanceImpactPct ? (
                              <span
                                className={`px-1.5 py-0.5 rounded ${
                                  leadArticle.attendanceImpactPct > 0
                                    ? 'bg-blue-500/10 text-blue-700 dark:text-blue-400'
                                    : 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                관중 수요 {leadArticle.attendanceImpactPct > 0 ? `+${leadArticle.attendanceImpactPct}%` : `${leadArticle.attendanceImpactPct}%`}
                              </span>
                            ) : null}
                            {leadArticle.ownerTrustImpact ? (
                              <span
                                className={`px-1.5 py-0.5 rounded ${
                                  leadArticle.ownerTrustImpact > 0
                                    ? 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400'
                                    : 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
                                }`}
                              >
                                구단주 신뢰 {leadArticle.ownerTrustImpact > 0 ? `+${leadArticle.ownerTrustImpact}` : leadArticle.ownerTrustImpact}
                              </span>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-2">
                            {leadVisual.matchedPlayer && onSelectPlayer && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectPlayer(leadVisual.matchedPlayer!.id);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:border-slate-400 text-[11px] font-bold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                              >
                                <span>{leadVisual.matchedPlayer.name} 프로필</span>
                              </button>
                            )}
                            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold team-accent-text">
                              <span>기사 전문 보기</span>
                              <ArrowRight className="w-3 h-3" />
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })()}

              {/* PHOTO NEWS FEED LIST (PAGINATED FOR ZERO LAG) */}
              {pagedFeedEntries.length > 0 && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
                  {pagedFeedEntries.map(({ article: n, visual }) => {
                    const isSpecialCard = visual.importance === 'special';
                    const isMajorCard = visual.importance === 'major';
                    return (
                      <article
                        key={n.id}
                        onClick={() => setSelectedArticleId(n.id)}
                        className={`p-3.5 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-start gap-3.5 transition-colors cursor-pointer ${
                          isSpecialCard
                            ? 'bg-amber-50/30 dark:bg-amber-950/15 hover:bg-amber-50/60 dark:hover:bg-amber-950/25'
                            : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/35'
                        }`}
                      >
                        <NewsArticleVisual
                          visual={visual}
                          variant={isSpecialCard || isMajorCard ? 'major' : 'thumb'}
                          onSelectPlayer={onSelectPlayer}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex-wrap">
                            {isSpecialCard && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-black">
                                특집
                              </span>
                            )}
                            <span className="font-mono-stats">{n.date}</span>
                            <span>·</span>
                            <span className={isSpecialCard || isMajorCard ? 'team-accent-text font-bold' : ''}>
                              {visual.badgeLabel}
                            </span>
                            {visual.primaryTeamId && (
                              <>
                                <span>·</span>
                                <span className="inline-flex items-center gap-1">
                                  <TeamLogo teamId={visual.primaryTeamId} size="xs" />
                                  <span>{KBO_TEAMS[visual.primaryTeamId].shortName}</span>
                                </span>
                              </>
                            )}
                            {visual.fromTeamId && visual.toTeamId && visual.fromTeamId !== visual.toTeamId && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                                {KBO_TEAMS[visual.fromTeamId].shortName} → {KBO_TEAMS[visual.toTeamId].shortName}
                              </span>
                            )}
                            {n.verifiedStats && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                                기록 검증완료
                              </span>
                            )}
                          </div>
                          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white mt-1 leading-snug">
                            {sanitizeOverseasDisplayText(n.headline)}
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed line-clamp-2">
                            {sanitizeOverseasDisplayText(n.body)}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono-stats font-bold">
                              {visual.contractSummary && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                  {visual.contractSummary}
                                </span>
                              )}
                              {n.fanSentimentImpact ? (
                                <span
                                  className={`px-1.5 py-0.5 rounded ${
                                    n.fanSentimentImpact > 0
                                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                                      : 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
                                  }`}
                                >
                                  팬 여론 {n.fanSentimentImpact > 0 ? `+${n.fanSentimentImpact}` : n.fanSentimentImpact}
                                </span>
                              ) : null}
                              {n.attendanceImpactPct ? (
                                <span
                                  className={`px-1.5 py-0.5 rounded ${
                                    n.attendanceImpactPct > 0
                                      ? 'bg-blue-500/10 text-blue-700 dark:text-blue-400'
                                      : 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
                                  }`}
                                >
                                  관중 수요 {n.attendanceImpactPct > 0 ? `+${n.attendanceImpactPct}%` : `${n.attendanceImpactPct}%`}
                                </span>
                              ) : null}
                              {n.ownerTrustImpact ? (
                                <span
                                  className={`px-1.5 py-0.5 rounded ${
                                    n.ownerTrustImpact > 0
                                      ? 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-400'
                                      : 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
                                  }`}
                                >
                                  구단주 신뢰 {n.ownerTrustImpact > 0 ? `+${n.ownerTrustImpact}` : n.ownerTrustImpact}
                                </span>
                              ) : null}
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              {visual.matchedPlayer && onSelectPlayer && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectPlayer(visual.matchedPlayer!.id);
                                  }}
                                  className="text-[11px] font-bold team-accent-text hover:underline cursor-pointer"
                                >
                                  {visual.matchedPlayer.name} 프로필 →
                                </button>
                              )}
                              <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                                기사 보기
                              </span>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              {/* Pagination Controls (§9 Performance optimization for large feeds) */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between gap-2 px-1 text-xs">
                  <span className="text-slate-500 dark:text-slate-400 font-mono-stats">
                    총 {feedEntries.length + (leadEntry ? 1 : 0)}건 · 페이지 {Math.min(newsPage, totalPages)} / {totalPages}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={newsPage <= 1}
                      onClick={() => setNewsPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold disabled:opacity-40 cursor-pointer"
                    >
                      이전
                    </button>
                    <button
                      type="button"
                      disabled={newsPage >= totalPages}
                      onClick={() => setNewsPage((p) => Math.min(totalPages, p + 1))}
                      className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold disabled:opacity-40 cursor-pointer"
                    >
                      다음
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ARTICLE DETAIL MODAL (§8 클릭 시 상세 기사 화면 + 관련 선수 프로필 이동) */}
          {selectedArticleEntry && (() => {
            const { article: art, visual: vis } = selectedArticleEntry;
            return (
              <div
                className="ui-popup fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
                onClick={() => setSelectedArticleId(null)}
                role="dialog"
                aria-modal="true"
                aria-label={art.headline}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl"
                >
                  <div className="sticky top-0 z-20 px-4 py-3 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-2 py-0.5 rounded bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[10px] font-black tracking-wider shrink-0">
                        KBO GM NEWS
                      </span>
                      <span className="text-xs font-bold team-accent-text truncate">
                        {vis.badgeLabel}
                      </span>
                      <span className="text-[11px] font-mono-stats text-slate-500 shrink-0">
                        {art.date}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedArticleId(null)}
                      aria-label="기사 닫기"
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="p-4 sm:p-5 space-y-4">
                    <NewsArticleVisual
                      visual={vis}
                      variant="detail"
                      onSelectPlayer={(pid) => {
                        setSelectedArticleId(null);
                        onSelectPlayer?.(pid);
                      }}
                    />

                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-mono-stats font-bold">{art.season} 시즌</span>
                        <span>·</span>
                        <span>{art.category}</span>
                        {vis.fromTeamId && vis.toTeamId && vis.fromTeamId !== vis.toTeamId ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold">
                            <TeamLogo teamId={vis.fromTeamId} size="xs" />
                            <span>{KBO_TEAMS[vis.fromTeamId].shortName}</span>
                            <span>→</span>
                            <TeamLogo teamId={vis.toTeamId} size="xs" />
                            <span>{KBO_TEAMS[vis.toTeamId].shortName}</span>
                          </span>
                        ) : vis.primaryTeamId ? (
                          <span className="inline-flex items-center gap-1 font-bold text-slate-700 dark:text-slate-200">
                            <TeamLogo teamId={vis.primaryTeamId} size="xs" />
                            <span>{KBO_TEAMS[vis.primaryTeamId].name}</span>
                          </span>
                        ) : null}
                      </div>

                      <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white leading-snug">
                        {sanitizeOverseasDisplayText(art.headline)}
                      </h2>

                      <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line pt-1">
                        {sanitizeOverseasDisplayText(art.body)}
                      </p>
                    </div>

                    {/* Related Player Profile Jump Card */}
                    {vis.matchedPlayer && (
                      <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <PlayerPortrait
                            player={vis.matchedPlayer}
                            season={career.season}
                            size="sm"
                            showSourceTag={false}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <TeamLogo teamId={vis.matchedPlayer.teamId} size="xs" />
                              <span className="text-sm font-black text-slate-900 dark:text-white truncate">
                                {vis.matchedPlayer.name}
                              </span>
                              {vis.matchedPlayer.uniformNumber !== undefined && (
                                <span className="text-[11px] font-mono-stats text-slate-500">
                                  No.{vis.matchedPlayer.uniformNumber}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              현재 소속: {KBO_TEAMS[vis.matchedPlayer.teamId]?.name ?? vis.matchedPlayer.teamId} · {vis.matchedPlayer.position} · {vis.matchedPlayer.age}세
                              {vis.matchedPlayer.contract?.annualSalary
                                ? ` · 연봉 ${vis.matchedPlayer.contract.annualSalary.toFixed(1)}억`
                                : ''}
                            </div>
                          </div>
                        </div>
                        {onSelectPlayer && (
                          <button
                            type="button"
                            onClick={() => {
                              const pid = vis.matchedPlayer!.id;
                              setSelectedArticleId(null);
                              onSelectPlayer(pid);
                            }}
                            className="px-3.5 py-2 rounded-lg team-accent-bg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <span>선수 프로필 상세 보기</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                    {/* Related Overseas/MLB Player Card when not on KBO roster */}
                    {!vis.matchedPlayer && vis.externalPortraitName && (
                      <div className="p-3 rounded-xl border border-sky-200/80 dark:border-sky-900/60 bg-sky-50/50 dark:bg-sky-950/30 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {vis.externalPortraitUrl ? (
                            <div className="w-11 h-11 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0 flex items-end justify-center">
                              <img
                                src={vis.externalPortraitUrl}
                                alt={vis.externalPortraitName}
                                className="w-full h-full object-contain object-bottom"
                              />
                            </div>
                          ) : (
                            <div className="w-11 h-11 rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xs font-black text-slate-600 dark:text-slate-300 shrink-0">
                              {vis.externalPortraitName.slice(0, 2)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              {(vis.mlbTeamName || vis.externalClubName) && (
                                <MlbTeamLogo teamName={vis.mlbTeamName ?? vis.externalClubName!} size="xs" />
                              )}
                              <span className="text-sm font-black text-slate-900 dark:text-white truncate">
                                {vis.externalPortraitName}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-sky-600 text-white text-[10px] font-bold">
                                {vis.externalLeague ?? '해외파'}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              현재 소속: {vis.externalClubName ? formatOverseasClubName(vis.externalClubName) : vis.mlbTeamName ? formatOverseasClubName(vis.mlbTeamName) : '해외 구단'}
                              {vis.externalPosition ? ` · ${vis.externalPosition}` : ''}
                              {vis.externalAge ? ` · ${vis.externalAge}세` : ''}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* MLB · 마이너리그 진출 선수 현황 (한국인 선수 / 외국인 선수 분리) */}
          {(career.mlbExports ?? []).length > 0 && (() => {
            const renderMlbExportCard = (ex: MlbExportPlayerRecord, isForeign: boolean, isPast = false) => {
              const matchedRosterPlayer =
                (ex.permanentId ? mlbExportPlayerMap.byId.get(ex.permanentId) : undefined) ??
                mlbExportPlayerMap.byId.get(ex.id) ??
                mlbExportPlayerMap.byName.get(ex.playerName);
              const licensedPhoto = !matchedRosterPlayer
                ? resolveLicensedPortraitByPermanentId(ex.permanentId ?? ex.id, ex.playerName)
                : null;
              return (
              <div
                key={ex.id}
                onClick={
                  matchedRosterPlayer && onSelectPlayer
                    ? () => onSelectPlayer(matchedRosterPlayer.id)
                    : undefined
                }
                className={`p-3 rounded border space-y-1.5 transition-colors ${
                  matchedRosterPlayer && onSelectPlayer
                    ? 'cursor-pointer hover:border-sky-500/60'
                    : ''
                } ${
                  isForeign
                    ? 'border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {matchedRosterPlayer ? (
                      <PlayerPortrait
                        player={matchedRosterPlayer}
                        season={career.season}
                        size="xs"
                        showTeamBadge={false}
                        showSourceTag={false}
                      />
                    ) : licensedPhoto ? (
                      <img
                        src={licensedPhoto.url}
                        alt={ex.playerName}
                        loading="lazy"
                        decoding="async"
                        className="w-7 h-8 rounded-md object-contain object-bottom shrink-0"
                      />
                    ) : null}
                    <MlbTeamLogo teamName={ex.mlbTeam} size="sm" />
                    <div className="min-w-0">
                      <div className="font-extrabold text-slate-900 dark:text-white truncate flex items-center gap-1">
                        <span className="truncate">{ex.playerName}</span>
                        <span className="text-[11px] font-normal text-slate-500 shrink-0">
                          ({ex.position})
                        </span>
                        {(ex.targetLeague === 'NPB' || ex.contractTier === 'NPB계약') && (
                          <span className="px-1 py-px rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[9px] font-black shrink-0">
                            JPB
                          </span>
                        )}
                        {ex.exportRoute === '아시아쿼터역수출' && (
                          <span className="px-1 py-px rounded bg-teal-500/15 text-teal-700 dark:text-teal-300 text-[9px] font-black shrink-0">
                            아쿼
                          </span>
                        )}
                        {!isForeign && ex.exportRoute === '포스팅' && (
                          <span className="px-1 py-px rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[9px] font-black shrink-0">
                            포스팅
                          </span>
                        )}
                        {!isForeign && ex.exportRoute === '해외FA' && (
                          <span className="px-1 py-px rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[9px] font-black shrink-0">
                            해외 FA
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {isPast ? '전 ' : ''}{formatOverseasClubName(ex.mlbTeam)} · 전 {KBO_TEAMS[ex.fromKboTeamId].shortName} ({ex.seasonExported} 진출)
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                      isPast
                        ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        : ex.status === '올스타급 활약'
                        ? 'bg-orange-600 text-white'
                        : ex.status === '메이저리그 주전'
                        ? 'bg-emerald-600 text-white'
                        : ex.status === 'NPB 1군 주전'
                        ? 'bg-amber-600 text-white'
                        : ex.status === 'NPB 1군 로스터'
                        ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border border-amber-500/40'
                        : ex.status === '마이너 AAA'
                        ? 'bg-indigo-600 text-white'
                        : ex.status === '마이너리그'
                        ? 'bg-amber-600 text-white'
                        : ex.status === 'FA/방출'
                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/40'
                        : ex.status === '부상자 명단'
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {isPast ? (ex.retiredSeason ? '은퇴' : '계약 종료') : sanitizeOverseasDisplayText(ex.status)}
                  </span>
                </div>
                <div className="text-[11px] font-mono-stats font-semibold text-slate-700 dark:text-slate-200">
                  {sanitizeOverseasDisplayText(ex.latestStatLine)}
                </div>
                <div className="text-[11px] text-slate-500 flex items-center justify-between gap-2">
                  <span className="truncate">
                    {ex.contractTier === 'NPB계약' || ex.targetLeague === 'NPB'
                      ? `JPB 1군 계약: ${ex.contractYears}년 $${ex.guaranteedUsdMillions}M`
                      : ex.contractTier === '마이너계약'
                      ? `마이너 계약 · 초청 (승격 시 $${ex.guaranteedUsdMillions}M)`
                      : `${ex.renewedSeason ? '재계약' : '계약'}: ${ex.contractYears}년 $${ex.guaranteedUsdMillions}M`}
                  </span>
                  <span className="font-mono-stats shrink-0">{ex.lastUpdatedDate}</span>
                </div>
              </div>
              );
            };

            // 출신 구단별로 묶어 표시 (우리 구단 먼저)
            const renderExportsByTeam = (list: MlbExportPlayerRecord[], isForeign: boolean, isPast = false) => {
              const teamIds = [...new Set([career.playerTeamId, ...activeTeamIds, ...list.map((ex) => ex.fromKboTeamId)])];
              return (
                <div className="space-y-3 text-xs">
                  {teamIds.map((tid) => {
                    const members = list.filter((ex) => ex.fromKboTeamId === tid);
                    if (members.length === 0) return null;
                    return (
                      <div key={tid} className="space-y-1.5">
                        <div className="flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
                          <TeamLogo teamId={tid} size="xs" />
                          <span>{KBO_TEAMS[tid]?.shortName ?? tid}</span>
                          <span className="font-normal text-slate-500">{members.length}명</span>
                          {tid === career.playerTeamId && (
                            <span className="px-1 py-px rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px] font-black">
                              우리 구단
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {members.map((ex) => renderMlbExportCard(ex, isForeign, isPast))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            };

            return (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>
                        ⚾ APB · JPB 진출 선수 현황 ({activeExportCount}명)
                      </span>
                    </h3>
                    <span className="text-[11px] text-slate-500">
                      정규시즌 진행 중 APB 빅리그·JPB 현지 성적과 해외 진출 소식이 자동 업데이트됩니다
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-[11px]">
                    {(
                      [
                        ['ALL', `전체 (${activeExportCount})`],
                        ['KOREAN', `한국인 선수 (${koreanMlbExports.length})`],
                        ['FOREIGN', `외국인·아쿼 (${foreignMlbExports.length})`],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setMlbExportFilter(key)}
                        className={`px-2.5 py-1 rounded font-bold border transition-colors cursor-pointer ${
                          mlbExportFilter === key
                            ? 'team-accent-btn border-transparent'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 1. 한국인 MLB · 마이너리그 진출 선수 */}
                {(mlbExportFilter === 'ALL' || mlbExportFilter === 'KOREAN') && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200 dark:border-slate-800">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px] font-black">
                          한국인
                        </span>
                        <span>한국인 APB · 마이너 진출 선수 ({koreanMlbExports.length}명)</span>
                      </div>
                      <span className="text-[11px] text-slate-500">포스팅 · 해외 FA 진출</span>
                    </div>
                    {koreanMlbExports.length === 0 ? (
                      <div className="py-4 text-center text-xs text-slate-500">
                        현재 등록된 한국인 APB · 마이너 진출 선수가 없습니다.
                      </div>
                    ) : (
                      renderExportsByTeam(koreanMlbExports, false)
                    )}
                  </div>
                )}

                {/* 2. 외국인·아시아쿼터 KBO → MLB · NPB 역수출 선수 */}
                {(mlbExportFilter === 'ALL' || mlbExportFilter === 'FOREIGN') && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-indigo-200/70 dark:border-indigo-900/60">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
                        <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-black">
                          외국인·아쿼
                        </span>
                        <span>외국인 · 아시아쿼터 APB · JPB 역수출 선수 ({foreignMlbExports.length}명)</span>
                      </div>
                      <span className="text-[11px] text-slate-500">KPB 출신 APB·JPB 역수출</span>
                    </div>
                    {foreignMlbExports.length === 0 ? (
                      <div className="py-4 text-center text-xs text-slate-500">
                        현재 APB · JPB로 역수출된 외국인·아시아쿼터 선수가 없습니다.
                      </div>
                    ) : (
                      renderExportsByTeam(foreignMlbExports, true)
                    )}
                    {pastForeignExports.length > 0 && (
                      <div className="space-y-2">
                        <button
                          type="button"
                          aria-expanded={showPastForeign}
                          onClick={() => setShowPastForeign((v) => !v)}
                          className="w-full px-3 py-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span>지난 진출 선수 · 계약 종료·은퇴 ({pastForeignExports.length}명)</span>
                          <span className="shrink-0">{showPastForeign ? '접기 ▲' : '펼치기 ▼'}</span>
                        </button>
                        {showPastForeign && renderExportsByTeam(pastForeignExports, true, true)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Other 9 Clubs GM Status (Sponsors & Manager Changes) (#10) */}
          {career.otherClubSponsors && Object.keys(career.otherClubSponsors).length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                  타 9개 구단 단장 운영 현황 (스폰서십 · 최근 감독 교체 {(career.managerFirings ?? []).length}건)
                </h3>
                <span className="text-[11px] font-mono-stats text-slate-500">
                  현재 뉴스 관중 수요 보정:{' '}
                  {(career.newsAttendanceBoostPct ?? 0) >= 0
                    ? `+${career.newsAttendanceBoostPct ?? 0}%`
                    : `${career.newsAttendanceBoostPct ?? 0}%`}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 text-[11px]">
                {getActiveTeamIds(career).filter((tid) => tid !== career.playerTeamId).map((tid) => {
                  const mgr = (career.coaches[tid] ?? []).find((c) => c.role === '감독');
                  return (
                    <div
                      key={tid}
                      className="p-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-0.5"
                    >
                      <div className="flex items-center gap-1.5 font-bold">
                        <TeamLogo teamId={tid} size="xs" />
                        <span>{KBO_TEAMS[tid].shortName}</span>
                      </div>
                      <div className="text-slate-500 truncate">
                        스폰서: {career.otherClubSponsors?.[tid] ?? '협상 중'}
                      </div>
                      <div className="text-slate-500 truncate">
                        감독: {mgr?.name ?? '공석'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CLUB EVENTS, LOCKER ROOM MEETING, PRESS CONFERENCE & PLAYER COMPLAINTS */}
      {subTab === 'events' && (
        <div className="space-y-4">
          {/* Locker Room Team Meeting & GM Press Conference */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    라커룸 팀 미팅 (선수단 전체 소집)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    연패 탈출·피로 회복·불만 진화를 위해 단장이 직접 라커룸 미팅을 소집합니다 (12경기 쿨다운).
                  </p>
                </div>
                <span
                  className={`text-[11px] font-mono-stats font-bold px-2 py-0.5 rounded shrink-0 ${
                    moraleCooldown.canHoldMeeting
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  {moraleCooldown.canHoldMeeting
                    ? '소집 가능'
                    : career.phase === 'OFFSEASON'
                    ? '오프시즌 완료'
                    : `${moraleCooldown.meetingRemainingGames}G 후 가능`}
                </span>
              </div>
              <div className="space-y-2">
                {LOCKER_ROOM_MEETINGS.map((opt) => (
                  <div
                    key={opt.id}
                    className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {opt.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {opt.effectsLabel}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!moraleCooldown.canHoldMeeting}
                      onClick={() => handleLockerMeeting(opt.id)}
                      className={`px-2.5 py-1.5 rounded text-xs font-bold shrink-0 transition ${
                        moraleCooldown.canHoldMeeting
                          ? 'bg-orange-600 hover:bg-orange-700 text-white cursor-pointer'
                          : 'border border-slate-300 dark:border-slate-700 text-slate-400 opacity-60 cursor-not-allowed'
                      }`}
                    >
                      소집
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    단장 긴급 기자회견 (미디어 브리핑)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    구단 방향성을 공식 천명해 팬 여론·구단주 신뢰도·선수단 사기에 개입합니다 (24경기 쿨다운).
                  </p>
                </div>
                <span
                  className={`text-[11px] font-mono-stats font-bold px-2 py-0.5 rounded shrink-0 ${
                    moraleCooldown.canHoldPress
                      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                  }`}
                >
                  {moraleCooldown.canHoldPress
                    ? '개최 가능'
                    : career.phase === 'OFFSEASON'
                    ? '오프시즌 완료'
                    : `${moraleCooldown.pressRemainingGames}G 후 가능`}
                </span>
              </div>
              <div className="space-y-2">
                {PRESS_CONFERENCES.map((opt) => (
                  <div
                    key={opt.id}
                    className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {opt.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {opt.effectsLabel}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!moraleCooldown.canHoldPress}
                      onClick={() => handlePressConference(opt.id)}
                      className={`px-2.5 py-1.5 rounded text-xs font-bold shrink-0 transition ${
                        moraleCooldown.canHoldPress
                          ? 'bg-sky-600 hover:bg-sky-700 text-white cursor-pointer'
                          : 'border border-slate-300 dark:border-slate-700 text-slate-400 opacity-60 cursor-not-allowed'
                      }`}
                    >
                      회견 개최
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {(career.moraleMediaLog ?? []).length > 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-1.5">
              <div className="text-[11px] font-bold text-slate-500">최근 라커룸 미팅 · 기자회견 이력</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-[11px]">
                {(career.moraleMediaLog ?? []).slice(0, 4).map((log) => (
                  <div
                    key={log.id}
                    className="px-2.5 py-1.5 rounded bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2"
                  >
                    <span className="font-bold text-slate-800 dark:text-slate-200 truncate">
                      [{log.kind === 'LOCKER_MEETING' ? '미팅' : '기자회견'}] {log.title}
                    </span>
                    <span className="font-mono-stats text-[10px] text-slate-500 shrink-0">
                      {log.date}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Club Events */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 team-accent-text" />
                구단 내부 사건 · 시즌 이벤트
              </h3>
              <span className="text-xs font-mono-stats text-slate-500">
                미처리 {unresolvedEvents.length}건
              </span>
            </div>

            {(career.clubEvents ?? []).length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                발생한 구단 이벤트가 없습니다. 정규시즌 3연전을 진행하면 선수 부진·깜짝 성장·갈등·이달의 선수 이벤트가 발생합니다.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {[...(career.clubEvents ?? [])]
                  .sort((a, b) => Number(Boolean(a.resolved)) - Number(Boolean(b.resolved)))
                  .slice(0, 12)
                  .map((ev) => (
                  <div key={ev.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="font-semibold team-accent-text">
                        {ev.type}
                      </span>
                      <span className="font-mono-stats">{ev.date}</span>
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{ev.title}</div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{ev.description}</p>
                    {ev.resolved ? (
                      <div className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 font-medium pt-1">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{ev.resolutionSummary ?? '처리 완료'}</span>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {(ev.choices ?? []).map((ch) => (
                          <button
                            key={ch.id}
                            onClick={() => handleEventChoice(ev.id, ch.id)}
                            className="px-2.5 py-1.5 rounded text-xs font-semibold team-accent-outline text-left"
                          >
                            <div>{ch.label}</div>
                            <div className="text-[10px] opacity-80 font-normal">{ch.effectPreview}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Player Complaints & Transfer/Posting Requests */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <MessageSquareWarning className="w-4 h-4 text-rose-500" />
                선수 불만 · 이적 요청 · 포스팅 면담
              </h3>
              <span className="text-xs font-mono-stats text-slate-500">
                불만 40+ 선수 {dissatisfiedPlayers.length}명 · 요청 {unresolvedComplaints.length}건
              </span>
            </div>

            {/* 주 1회 자동 평가 기반 불만도 40+ 선수 단장 면담 관리 */}
            {dissatisfiedPlayers.length > 0 && (
              <div className="mb-4 pb-4 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  불만도 40 이상 선수 현황 (주 1회 평가 · 동일 선수 30일 면담 쿨다운)
                </div>
                <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
                  {dissatisfiedPlayers.slice(0, 10).map((pl) => {
                    const score = getPlayerDissatisfaction(pl);
                    const lvl = getDissatisfactionLevel(score);
                    const gate = canHoldPlayerMeeting(career, pl);
                    const resist = getReSignResistanceAssessment(career, pl);
                    const causes = pl.activeDissatisfactionCauses ?? [];
                    return (
                      <div key={pl.id} className="p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {pl.name} ({pl.position} · {pl.rosterTier}) ·{' '}
                            <span
                              className={
                                score >= 80
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : score >= 60
                                  ? 'text-orange-600 dark:text-orange-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }
                            >
                              불만도 {score}/100 ({lvl})
                            </span>
                            {pl.tradeRequested && (
                              <span className="ml-1.5 text-rose-600 dark:text-rose-400 font-extrabold">
                                · 트레이드 요청 중
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-mono-stats text-slate-500">
                            {causes.length > 0 ? causes.join(' · ') : '누적 불만'}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={
                              score >= 80
                                ? 'h-full bg-rose-600'
                                : score >= 60
                                ? 'h-full bg-orange-500'
                                : 'h-full bg-amber-500'
                            }
                            style={{ width: `${score}%` }}
                          />
                        </div>
                        {score >= 80 && (
                          <div className="text-[11px] text-rose-700 dark:text-rose-300">
                            재계약 거부 위험 {resist.refusalRiskPct}% · {resist.loyaltyNote} (자동 이적 없음)
                          </div>
                        )}
                        {!gate.allowed && (
                          <div className="text-[11px] text-slate-500">{gate.reason}</div>
                        )}
                        <div className="flex flex-wrap gap-1.5">
                          {GM_MEETING_ACTIONS.map((action) => (
                            <button
                              key={action}
                              type="button"
                              disabled={!gate.allowed}
                              onClick={() => handleGmMeeting(pl.id, action)}
                              className={`px-2.5 py-1 rounded text-xs font-semibold border transition-colors ${
                                gate.allowed
                                  ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer'
                                  : 'border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed'
                              }`}
                            >
                              {action}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {visibleComplaints.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                현재 접수된 면담·포스팅 요청이 없습니다. 주 1회 자동 평가에서 불만 40 이상 선수가 발생하면 이곳에 표시됩니다.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {[...visibleComplaints]
                  .sort((a, b) => Number(Boolean(a.resolved)) - Number(Boolean(b.resolved)))
                  .slice(0, 12)
                  .map((cmp) => {
                    const cmpPlayer = career.players[cmp.playerId];
                    const canSupportPosting = Boolean(
                      cmpPlayer &&
                        cmpPlayer.category === '국내' &&
                        !isPlayerActiveFaStatus(cmpPlayer) &&
                        !isMilitaryServing(cmpPlayer.militaryStatus) &&
                        !hasPlayerAttemptedMlbPosting(career, cmpPlayer) &&
                        (cmp.reason === '포스팅희망' ||
                          ((cmpPlayer.serviceYears ?? 0) >= 7 && !cmpPlayer.postedThisYear))
                    );
                    return (
                  <div key={cmp.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900 dark:text-white">
                        {cmp.playerName} ({cmp.position}) ·{' '}
                        <span
                          className={
                            cmp.severity === '심각'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }
                        >
                          {cmp.reason}
                        </span>
                      </span>
                      <span className="text-[11px] font-mono-stats text-slate-500">
                        {cmp.createdDate}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{cmp.message}</p>
                    {cmp.resolved ? (
                      <div className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{cmp.resolutionNote}</span>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          onClick={() => handleComplaint(cmp.id, '출전보장')}
                          className="px-2.5 py-1 rounded text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
                        >
                          출전 보장
                        </button>
                        <button
                          onClick={() => handleComplaint(cmp.id, '연봉조정')}
                          className="px-2.5 py-1 rounded text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700"
                        >
                          연봉 인상 보전
                        </button>
                        {canSupportPosting && (
                          <button
                            onClick={() => handleComplaint(cmp.id, '포스팅지원')}
                            className="px-2.5 py-1 rounded text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700"
                          >
                            APB 포스팅 지원
                          </button>
                        )}
                        <button
                          onClick={() => handleComplaint(cmp.id, '역할설명')}
                          className="px-2.5 py-1 rounded text-xs font-semibold border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          역할 설명
                        </button>
                        <button
                          onClick={() => handleComplaint(cmp.id, '트레이드수용')}
                          className="px-2.5 py-1 rounded text-xs font-semibold border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          이적 요청 수용
                        </button>
                      </div>
                    )}
                  </div>
                    );
                  })}
              </div>
            )}
          </div>
          </div>
        </div>
      )}

      {/* TAB 3: COACH REAL-TIME CONDITION REPORTS */}
      {subTab === 'coach' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5 mb-3">
              <ClipboardCheck className="w-4 h-4 team-accent-text" />
              실시간 선수 컨디션 보고 · 교체 추천
            </h3>
            {(career.coachSwapReports ?? []).length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                현재 실전 성적·컨디션·포지션·기량 기준을 충족하는 합리적인 교체 추천이 없습니다.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {(career.coachSwapReports ?? []).map((rep) => (
                  <div
                    key={rep.id}
                    className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <span>
                          [{rep.coachRole} {rep.coachName} 보고]
                        </span>
                        <span className="text-rose-600 dark:text-rose-400">
                          {rep.slumpingPlayerName} (폼 {rep.slumpingForm})
                        </span>
                        <ArrowRightLeft className="w-3.5 h-3.5 text-slate-400" />
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {rep.recommendedPlayerName} (폼{' '}
                          {rep.recommendedForm >= 0 ? `+${rep.recommendedForm}` : rep.recommendedForm})
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">{rep.reason}</p>
                    </div>
                    {rep.applied ? (
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                        <UserCheck className="w-4 h-4" /> 교체 반영 완료
                      </span>
                    ) : (
                      <button
                        onClick={() => handleCoachSwap(rep.id)}
                        className="px-3 py-1.5 rounded text-xs font-semibold team-accent-btn"
                      >
                        추천 교체 즉시 적용
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
              현재 코칭스태프 전술 성향 및 지도력
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {myStaff.map((c) => (
                <div
                  key={c.id}
                  className="p-3 rounded border border-slate-200 dark:border-slate-800 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold team-accent-text">{c.role}</span>
                    <span className="font-mono-stats font-bold text-slate-900 dark:text-white">
                      OVR {c.ability}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">{c.name}</div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    전술 성향: <strong className="text-slate-800 dark:text-slate-200">{c.tacticalStyle ?? '밸런스'}</strong>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    육성 특화: <strong className="text-slate-800 dark:text-slate-200">{c.devSpecialty ?? '팀케미·관리'}</strong>
                  </div>
                  <div className="text-[11px] font-mono-stats text-slate-500 pt-1">
                    작전력 {c.tacticalRating ?? c.ability} · 육성력 {c.developmentRating ?? c.ability}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: OWNER EVALUATION, GM CAREER & MEDIA INTERVIEWS */}
      {subTab === 'owner' && (
        <div className="space-y-4">
          <GmCareerAndMediaPanel
            career={career}
            onUpdateCareer={onUpdateCareer}
            onNotice={(msg) => onNotify(msg, 'success')}
          />

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-semibold team-accent-text">
                  {career.season}시즌 구단주 다면 단장 평가 · 6대 경영 지표 (100점 만점)
                </div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  목표: {ownerEval.targetRankLabel}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  재정 가이드: {ownerEval.targetProfitNote} · 현재 순위{' '}
                  <span className="font-mono-stats font-bold text-slate-900 dark:text-white">
                    {myRow ? `${myRow.rank}위 (${myRow.wins}승 ${myRow.losses}패)` : '개막 대기'}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-4 text-right">
                <div>
                  <div className="text-[11px] text-slate-500">실시간 예상 평가</div>
                  <div className="text-2xl font-black font-mono-stats team-accent-text">
                    {liveOwnerReport.projectedGrade}등급 ({liveOwnerReport.totalScore}점)
                  </div>
                </div>
                <div className="pl-4 border-l border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500">구단주 신임도</div>
                  <div className="text-2xl font-bold font-mono-stats text-slate-900 dark:text-white">
                    {ownerEval.ownerTrust} / 100
                  </div>
                </div>
              </div>
            </div>

            {/* 6-Pillar Composite Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              {[
                { label: '성적 목표', score: liveOwnerReport.performanceScore, max: 40, note: '순위·가을야구·우승' },
                { label: '재정·균형세', score: liveOwnerReport.financeScore, max: 20, note: '흑자·샐러리캡 준수' },
                { label: '유망주 육성', score: liveOwnerReport.developmentScore, max: 15, note: '24세 이하 성장·기용' },
                { label: '팬·관중·라이벌', score: liveOwnerReport.fanScore, max: 15, note: '팬 여론·관중·더비' },
                { label: '기강·리더십', score: liveOwnerReport.leadershipScore, max: 10, note: '사기·사건대응·주장' },
                { label: '영입·트레이드', score: liveOwnerReport.acquisitionScore ?? 6, max: 10, note: 'FA·외인·트레이드 성과' },
              ].map((pillar) => {
                const pct = Math.min(100, Math.round((pillar.score / pillar.max) * 100));
                return (
                  <div
                    key={pillar.label}
                    className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800 dark:text-slate-200">{pillar.label}</span>
                      <span className="font-mono-stats font-extrabold text-slate-900 dark:text-white">
                        {pillar.score}/{pillar.max}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded overflow-hidden">
                      <div
                        className={`h-full ${
                          pct >= 75
                            ? 'bg-emerald-500'
                            : pct >= 50
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">{pillar.note}</div>
                  </div>
                );
              })}
            </div>

            {/* Highlights & Concerns */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-md border border-emerald-500/30 bg-emerald-500/5 space-y-1.5">
                <div className="font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>구단주 긍정 평가 요인</span>
                </div>
                {liveOwnerReport.highlights.length === 0 ? (
                  <div className="text-slate-500">아직 두드러진 가점 항목이 집계되지 않았습니다.</div>
                ) : (
                  <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                    {liveOwnerReport.highlights.map((h, i) => (
                      <li key={i}>• {h}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="p-3.5 rounded-md border border-rose-500/30 bg-rose-500/5 space-y-1.5">
                <div className="font-bold text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>구단주 우려 · 개선 요구 사항</span>
                </div>
                {liveOwnerReport.concerns.length === 0 ? (
                  <div className="text-slate-500">현재 구단주가 지적한 중대한 감점 사항이 없습니다.</div>
                ) : (
                  <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                    {liveOwnerReport.concerns.map((c, i) => (
                      <li key={i}>• {c}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            {/* Budget Directive */}
            <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                차기 시즌 예산 기조: {liveOwnerReport.budgetDirective}
              </span>
              <span
                className={`font-mono-stats font-extrabold ${
                  liveOwnerReport.nextSeasonBudgetDeltaPct > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : liveOwnerReport.nextSeasonBudgetDeltaPct < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                예산 변동 전망 {liveOwnerReport.nextSeasonBudgetDeltaPct >= 0 ? `+${liveOwnerReport.nextSeasonBudgetDeltaPct}%` : `${liveOwnerReport.nextSeasonBudgetDeltaPct}%`}
              </span>
            </div>

            {ownerEval.lastSeasonGrade && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Award className="w-4 h-4 text-amber-500" />
                    직전 시즌 최종 단장 평가: [{ownerEval.lastSeasonGrade}등급 · {ownerEval.lastSeasonVerdict}
                    {ownerEval.breakdown ? ` · ${ownerEval.breakdown.totalScore}점` : ''}]
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {ownerEval.evaluationComment}
                  </p>
                </div>
                {ownerEval.isFired && (
                  <span className="text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                    <AlertTriangle className="w-4 h-4" /> 해임 통보 — 아래에서 새 구단 단장직에 지원하세요
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5 mb-1">
              <Briefcase className="w-4 h-4 team-accent-text" />
              타 KBO 구단 단장 지원 · 이적
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              해임 통보를 받았거나 새로운 도전(리빌딩/우승 청부사)을 원할 때 다른 구단 단장직으로 즉시 이적할 수 있습니다.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {getActiveTeamIds(career).filter((tid) => tid !== career.playerTeamId).map((tid) => {
                const tInfo = KBO_TEAMS[tid];
                const row = standings.find((r) => r.teamId === tid);
                return (
                  <div
                    key={tid}
                    className="p-3 rounded border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2">
                      <TeamLogo teamId={tid} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {tInfo.shortName}
                        </div>
                        <div className="text-[11px] font-mono-stats text-slate-500">
                          {row && row.games > 0
                            ? `${row.rank}위 (${row.wins}승 ${row.losses}패)`
                            : career.season === 2027
                              ? `2026 ${REAL_2026_STANDINGS.find((r) => r.teamId === tid)?.finalRank ?? tInfo.prevRank2025}위`
                              : career.season <= 2026
                                ? `2025 ${tInfo.prevRank2025}위`
                                : '개막 대기'}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => handleTransferTeam(tid)}
                      className="w-full py-1.5 rounded text-xs font-semibold team-accent-outline"
                    >
                      단장 지원·이적
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
