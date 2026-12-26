import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Flame,
  Lock,
  Newspaper,
  Sparkles,
  Trophy,
  Unlock,
  Zap,
} from 'lucide-react';
import { KBO_TEAMS } from '../data/kboTeams';
import { getOffseason8StepReadiness, OFFSEASON_8_STEPS } from '../engine/leagueLifeEngine';
import { getCurrentCareerDate } from '../engine/salaryCapEngine';
import {
  buildStoveLeagueReport,
  executeStoveLeagueProgram,
  STOVE_LEAGUE_PROGRAMS,
} from '../engine/stoveLeagueSpringCampEngine';
import { getPostingWindow } from '../engine/postingRules';
import { enterNextSeasonOffseason } from '../engine/transactions';
import { CareerSave, StoveLeagueProgramId } from '../types/kbo';
import { OffseasonFlowPanel } from './OffseasonFlowPanel';
import { SecondaryDraftPanel } from './SecondaryDraftPanel';
import { TeamLogo } from './TeamLogo';
import { TransactionsSubTab } from './TransactionsView';

interface OffseasonHubViewProps {
  career: CareerSave;
  fogOfWarScouting?: boolean;
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
  onNavigateTab: (
    tab: 'roster' | 'contracts' | 'draft' | 'finances' | 'analytics' | 'awards' | 'home',
    contractsSubTab?: TransactionsSubTab
  ) => void;
  onOpenPosting?: () => void;
  onSelectPlayer?: (playerId: string) => void;
}

type HubSectionTab = 'flow' | 'stove';

export const OffseasonHubView: React.FC<OffseasonHubViewProps> = ({
  career,
  fogOfWarScouting = false,
  onUpdateCareer,
  onNavigateTab,
  onOpenPosting,
  onSelectPlayer,
}) => {
  const teamInfo = KBO_TEAMS[career.playerTeamId];
  const [actionError, setActionError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<HubSectionTab>('flow');
  const [stoveFeedback, setStoveFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const readiness = useMemo(() => getOffseason8StepReadiness(career), [career]);
  const stoveReport = useMemo(() => buildStoveLeagueReport(career), [career]);
  const executedStovePrograms = useMemo(
    () => (career.stoveLeague?.season === stoveReport.season ? career.stoveLeague.executedPrograms : []),
    [career.stoveLeague, stoveReport.season]
  );
  const currentDate = getCurrentCareerDate(career);
  const postingWindow = getPostingWindow(career);
  const progressPct = Math.round(
    (readiness.requiredCompletedCount / Math.max(1, readiness.requiredTotalCount)) * 100
  );

  const handleRunStoveProgram = (programId: StoveLeagueProgramId) => {
    try {
      const { nextCareer, backupSnapshot, message } = executeStoveLeagueProgram(career, programId);
      onUpdateCareer(nextCareer, backupSnapshot);
      setStoveFeedback({ kind: 'success', text: message });
    } catch (err) {
      setStoveFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : '스토브리그 프로그램 실행 중 오류가 발생했습니다.',
      });
    }
  };

  // 정규시즌/포스트시즌 중 오프시즌 전용 화면을 열었을 때의 안내 뷰
  if (career.phase !== 'OFFSEASON') {
    return (
      <div className="space-y-4">
        <div className="team-banner-grad rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md">
          <div className="flex items-center gap-4">
            <div className="p-2 rounded-lg bg-white/15 border border-white/25 shrink-0">
              <TeamLogo teamId={career.playerTeamId} size="md" />
            </div>
            <div>
              <div className="text-[11px] font-bold text-white/85 uppercase tracking-wide">
                STOVE LEAGUE · OFFSEASON FRONT OFFICE
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-white mt-0.5">
                {teamInfo.name} 오프시즌 단장실
              </h1>
              <p className="text-xs text-white/85 mt-1">
                현재는 {career.season} 시즌 진행 중({currentDate.phaseLabel})입니다. 한국시리즈와 KBO 공식 시상식이 종료되면 오프시즌 8단계 단장 업무가 개방됩니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('home')}
            className="px-4 py-2 rounded-md bg-white text-slate-900 font-extrabold text-xs flex items-center gap-1.5 self-start sm:self-auto shrink-0 cursor-pointer"
          >
            <span>구단 홈으로 돌아가기</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-xl p-5 space-y-3">
          <div className="text-sm font-extrabold">오프시즌 단장 8단계 로드맵 (전 단계 완료 후 차기 시즌 개막)</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            {OFFSEASON_8_STEPS.map((st) => (
              <div
                key={st.id}
                className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-black team-accent-text">
                    {st.order}. {st.title}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      st.isRequired
                        ? 'team-accent-badge'
                        : 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {st.isRequired ? '필수' : '선택'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {st.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const isRolledOver = career.offseasonRolledOverSeason === career.season;
  const openingSeasonNum = isRolledOver ? career.season : career.season + 1;
  const awardsSeasonNum = isRolledOver ? career.season - 1 : career.season;

  // 시즌 종료 직후 아직 다음 시즌으로 연도 전환 전이라면 먼저 다음 시즌으로 넘어가도록 안내
  if (!isRolledOver) {
    return (
      <div className="space-y-4">
        <div className="team-banner-grad rounded-xl p-6 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="p-2 rounded-lg bg-white/15 border border-white/25 shrink-0">
              <TeamLogo teamId={career.playerTeamId} size="md" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/15 border border-white/25 text-[11px] font-bold text-white">
                <CalendarClock className="w-3.5 h-3.5" />
                <span>{career.season}시즌 종료 · 차기 시즌 전환 대기</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-white mt-1 tracking-tight">
                {career.season + 1}시즌으로 먼저 넘어간 후 오프시즌 단장실 시작
              </h1>
              <p className="text-xs text-white/85 mt-1">
                {readiness.awardsCeremonyPending
                  ? `${career.season} KBO 공식 시상식을 먼저 확인 완료하면 자동으로 ${career.season + 1}시즌으로 전환되어 오프시즌 단장실이 열립니다. (외부 대어 FA 시장은 6단계 전력 보강 진입 시까지 AI가 선점하지 않고 그대로 유지됩니다)`
                  : `먼저 ${career.season + 1}시즌으로 연도·나이·은퇴·계약 만료 정산을 진행한 뒤 ${career.season + 1} 오프시즌 단장실에서 FA·연봉 협상·전력 보강을 진행합니다. (외부 대어 FA 시장은 6단계 전력 보강 진입 시까지 그대로 유지됩니다)`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {readiness.awardsCeremonyPending ? (
              <button
                type="button"
                onClick={() => onNavigateTab('awards')}
                className="px-4 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow cursor-pointer"
              >
                <Trophy className="w-4 h-4" />
                <span>{career.season} KBO 시상식 확인하러 가기</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      setActionError(null);
                      const { nextCareer, backupSnapshot } = enterNextSeasonOffseason(career);
                      onUpdateCareer(nextCareer, backupSnapshot);
                    } catch (err) {
                      setActionError(
                        err instanceof Error
                          ? err.message
                          : '오프시즌 진입 처리 중 오류가 발생했습니다.'
                      );
                    }
                  }}
                  className="px-5 py-2.5 rounded-lg bg-white text-slate-900 hover:bg-slate-100 text-xs font-black flex items-center gap-1.5 shadow cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  <span>{career.season + 1}시즌으로 넘어가기 (오프시즌 단장실 시작)</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                {postingWindow.today <= postingWindow.end && (
                  <button
                    type="button"
                    onClick={onOpenPosting}
                    className="px-3 py-2 rounded-lg border border-white/40 bg-white/10 hover:bg-white/20 text-left text-[11px] font-semibold text-white cursor-pointer max-w-sm"
                  >
                    해외 포스팅 신청은 {postingWindow.end}까지입니다. 새 시즌으로 넘어가면 이번 신청 기간은 끝납니다. 포스팅 화면 열기 →
                  </button>
                )}
                {actionError && (
                  <div className="px-3 py-2 rounded bg-rose-950/70 border border-rose-400/50 text-[11px] font-semibold text-rose-100">
                    {actionError}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const gradeColorClass =
    stoveReport.grade === 'S'
      ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950'
      : stoveReport.grade === 'A'
      ? 'bg-emerald-600 text-white'
      : stoveReport.grade === 'B'
      ? 'bg-indigo-600 text-white'
      : stoveReport.grade === 'C'
      ? 'bg-slate-600 text-white'
      : 'bg-rose-600 text-white';

  return (
    <div className="space-y-4">
      {/* 컴팩트 오프시즌 단장실 헤더 */}
      <div className="team-banner-grad rounded-xl p-4 sm:p-5 shadow-md space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="p-1.5 rounded-lg bg-white/15 border border-white/25 shrink-0">
              <TeamLogo teamId={career.playerTeamId} size="md" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-white/85">
                <CalendarClock className="w-3.5 h-3.5" />
                <span>
                  {openingSeasonNum} 스토브리그 · {currentDate.displayDate}
                </span>
              </div>
              <h1 className="text-lg sm:text-xl font-black text-white tracking-tight">
                {teamInfo.name} {openingSeasonNum} 오프시즌 단장실
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('awards')}
              className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>{awardsSeasonNum} 시상식</span>
            </button>
          </div>
        </div>

        {/* 슬림 진행률 바 */}
        <div className="bg-black/20 border border-white/15 rounded-lg px-3.5 py-2.5 flex items-center gap-3 text-xs">
          <span className="font-bold text-white inline-flex items-center gap-1.5 shrink-0">
            {readiness.canApproveNextSeason ? (
              <Unlock className="w-3.5 h-3.5 text-emerald-300" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-amber-300" />
            )}
            <span className="hidden sm:inline">
              {readiness.canApproveNextSeason
                ? `${openingSeasonNum}시즌 개막 승인 가능`
                : `필수 업무 ${readiness.requiredCompletedCount}/${readiness.requiredTotalCount}단계 완료`}
            </span>
            <span className="sm:hidden">
              {readiness.requiredCompletedCount}/{readiness.requiredTotalCount}
            </span>
          </span>
          <div className="flex-1 h-2 rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-300 via-emerald-300 to-emerald-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <span className="font-mono-stats font-black text-white shrink-0">{progressPct}%</span>
        </div>
      </div>

      {/* 시상식 미확인 안내 (필요 시에만 노출) */}
      {readiness.awardsCeremonyPending && (
        <div className="rounded-xl border border-amber-400 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="font-bold text-amber-950 dark:text-amber-200">
              {awardsSeasonNum} KBO 공식 시상식을 확인 완료해야 {openingSeasonNum}시즌 최종 개막 승인이 해금됩니다.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('awards')}
            className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>시상식 이동</span>
          </button>
        </div>
      )}

      {/* 깔끔한 2-탭 전환 바 (단장실 8단계 업무 vs 스토브리그 브리핑·특수 프로그램) */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-1.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTab('flow')}
            className={`px-4 py-2 rounded-lg text-xs font-black inline-flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'flow'
                ? 'team-accent-bg shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span>단장실 8단계 업무</span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono-stats ${
                activeTab === 'flow'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {readiness.requiredCompletedCount}/{readiness.requiredTotalCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('stove')}
            className={`px-4 py-2 rounded-lg text-xs font-black inline-flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'stove'
                ? 'team-accent-bg shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>스토브리그 브리핑 · 특수 프로그램</span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono-stats ${
                activeTab === 'stove'
                  ? 'bg-white/20 text-white'
                  : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
              }`}
            >
              {stoveReport.grade}등급 · {stoveReport.programsUsed}/{stoveReport.maxPrograms}
            </span>
          </button>
        </div>

        <div className="hidden md:flex items-center gap-3 pr-2 text-[11px] font-mono-stats text-slate-500">
          <span>
            1군 OVR <strong className="text-slate-900 dark:text-white">{stoveReport.avgFirstTeamOvr}</strong>
          </span>
          <span>
            캡 여유 <strong className="text-emerald-600 dark:text-emerald-400">{stoveReport.capRemainingBillion}억</strong>
          </span>
          <span>
            현금{' '}
            <strong className="text-slate-900 dark:text-white">
              {career.finances.cashBalanceBillion !== null
                ? `${career.finances.cashBalanceBillion.toFixed(1)}억`
                : '미편성'}
            </strong>
          </span>
        </div>
      </div>

      {/* TAB 1: 단장실 8단계 업무 */}
      {activeTab === 'flow' && (
        <div className="space-y-4">
          <SecondaryDraftPanel
            career={career}
            fogOfWarScouting={fogOfWarScouting}
            onUpdateCareer={onUpdateCareer}
            onSelectPlayer={onSelectPlayer}
          />
          <OffseasonFlowPanel
            career={career}
            fogOfWarScouting={fogOfWarScouting}
            onUpdateCareer={onUpdateCareer}
            onNavigateTab={(t, subTab) => onNavigateTab(t, subTab)}
            onSelectPlayer={onSelectPlayer}
          />
        </div>
      )}

      {/* TAB 2: 스토브리그 브리핑 & 비시즌 특수 프로그램 (깔끔한 전용 화면) */}
      {activeTab === 'stove' && (
        <div className="space-y-4 text-xs">
          {/* 상단 구단 스토브리그 등급 & 핵심 지표 스트립 */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div
                className={`w-12 h-12 rounded-xl font-black text-xl flex items-center justify-center shadow-xs shrink-0 ${gradeColorClass}`}
              >
                {stoveReport.grade}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-black text-slate-900 dark:text-white">
                    {stoveReport.season} 스토브리그 평가 · {stoveReport.gradeLabel}
                  </h2>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {stoveReport.summaryComment}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 shrink-0">
              <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-center">
                <div className="text-[10px] text-slate-500">1군 평균 OVR</div>
                <div className="text-sm font-mono-stats font-black text-slate-900 dark:text-white">
                  {stoveReport.avgFirstTeamOvr}
                </div>
              </div>
              <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-center">
                <div className="text-[10px] text-slate-500">샐러리캡 여유</div>
                <div className="text-sm font-mono-stats font-black text-emerald-600 dark:text-emerald-400">
                  {stoveReport.capRemainingBillion}억
                </div>
              </div>
              <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-center">
                <div className="text-[10px] text-slate-500">특수 프로그램</div>
                <div className="text-sm font-mono-stats font-black text-indigo-600 dark:text-indigo-400">
                  {stoveReport.programsUsed}/{stoveReport.maxPrograms}
                </div>
              </div>
            </div>
          </div>

          {stoveFeedback && (
            <div
              className={`px-4 py-2.5 rounded-xl border text-xs font-semibold ${
                stoveFeedback.kind === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200'
              }`}
            >
              {stoveFeedback.text}
            </div>
          )}

          {/* 비시즌 특수 프로그램 (2x2 깔끔한 그리드) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-500" />
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  비시즌 특수 육성 · 컨디셔닝 프로그램 (11~1월 · 최대 {stoveReport.maxPrograms}회)
                </h3>
              </div>
              <span className="text-[11px] font-mono-stats text-slate-500">
                보유 현금{' '}
                <strong className="text-slate-900 dark:text-white">
                  {career.finances.cashBalanceBillion !== null
                    ? `${career.finances.cashBalanceBillion.toFixed(1)}억 원`
                    : '미편성'}
                </strong>
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {STOVE_LEAGUE_PROGRAMS.map((prog) => {
                const executed = executedStovePrograms.find((e) => e.programId === prog.id);
                const limitReached = stoveReport.programsUsed >= stoveReport.maxPrograms;
                const cashLack =
                  career.finances.cashBalanceBillion === null ||
                  career.finances.cashBalanceBillion < prog.costBillion;
                const disabled = Boolean(executed) || limitReached || cashLack;

                return (
                  <div
                    key={prog.id}
                    className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                      executed
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/40'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-slate-900 dark:bg-slate-800 text-white text-[10px] font-bold">
                            {prog.monthLabel}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                            {prog.badge}
                          </span>
                        </div>
                        <span className="font-mono-stats font-black text-sm text-indigo-600 dark:text-indigo-400">
                          {prog.costBillion}억
                        </span>
                      </div>
                      <div className="font-black text-sm text-slate-900 dark:text-white">
                        {prog.title}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        {prog.effectSummary}
                      </p>
                    </div>

                    {executed ? (
                      <div className="px-3 py-2 rounded-lg bg-emerald-100/70 dark:bg-emerald-950/50 text-[11px] text-emerald-800 dark:text-emerald-200 font-semibold flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{executed.summary}</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleRunStoveProgram(prog.id)}
                        className="w-full py-2 rounded-lg bg-slate-900 dark:bg-indigo-600 hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed text-white font-bold text-xs cursor-pointer"
                      >
                        {limitReached
                          ? `시즌 한도 도달 (${stoveReport.maxPrograms}/${stoveReport.maxPrograms})`
                          : career.finances.cashBalanceBillion === null
                          ? '운영자금 먼저 편성'
                          : cashLack
                          ? `자금 부족 (${prog.costBillion}억 필요)`
                          : `프로그램 집행 (${prog.costBillion}억)`}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 하단 2열: 우리 구단 전력 변동 + 리그 빅딜 레이더 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  {teamInfo.shortName} 영입 · 이탈 요약
                </h3>
                <span className="font-mono-stats text-[11px] text-slate-500">
                  보강 {stoveReport.incomingCount} · 이탈 {stoveReport.outgoingCount}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                <div className="p-3 rounded-lg bg-emerald-50/40 dark:bg-emerald-950/15 border border-emerald-200/60 dark:border-emerald-900/50 space-y-1.5">
                  <div className="font-black text-emerald-700 dark:text-emerald-400">주요 보강 · 잔류</div>
                  {stoveReport.incomingHighlights.length === 0 ? (
                    <div className="text-slate-400">등록된 보강 내역 없음</div>
                  ) : (
                    <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                      {stoveReport.incomingHighlights.map((line, i) => (
                        <li key={i} className="truncate" title={line}>
                          • {line}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="p-3 rounded-lg bg-rose-50/40 dark:bg-rose-950/15 border border-rose-200/60 dark:border-rose-900/50 space-y-1.5">
                  <div className="font-black text-rose-600 dark:text-rose-400">주요 이탈 · 정리</div>
                  {stoveReport.outgoingHighlights.length === 0 ? (
                    <div className="text-slate-400">주요 이탈 없음</div>
                  ) : (
                    <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                      {stoveReport.outgoingHighlights.map((line, i) => (
                        <li key={i} className="truncate" title={line}>
                          • {line}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Newspaper className="w-4 h-4 text-indigo-500" />
                  <span>KBO 스토브리그 빅딜 레이더</span>
                </h3>
                <span className="text-[11px] text-slate-400">최근 동향</span>
              </div>
              {stoveReport.leagueHotMoves.length === 0 ? (
                <div className="text-[11px] text-slate-400 py-4 text-center">
                  FA·트레이드·외국인 계약을 진행하면 리그 스토브리그 주요 동향이 표시됩니다.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800/70 max-h-48 overflow-y-auto pr-1">
                  {stoveReport.leagueHotMoves.slice(0, 6).map((mv) => (
                    <div key={mv.id} className="flex items-center gap-2 py-2 text-[11px]">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                          mv.tag === 'FA'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : mv.tag === '트레이드'
                            ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : mv.tag === '해외진출'
                            ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                            : mv.tag === '외국인'
                            ? 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {mv.tag}
                      </span>
                      {mv.teamId && <TeamLogo teamId={mv.teamId} size="xs" />}
                      <span
                        className="truncate text-slate-700 dark:text-slate-200 font-medium flex-1"
                        title={mv.headline}
                      >
                        {mv.headline}
                      </span>
                      <span className="font-mono-stats text-[10px] text-slate-400 shrink-0">
                        {mv.date.slice(5)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
