import React, { useEffect, useState } from 'react';
import { Award, ChevronRight, MapPin, Play, Sparkles, X } from 'lucide-react';
import { KBO_TEAMS } from '../data/kboTeams';
import { SpringCampMatchBoxReport, TeamId } from '../types/kbo';
import { MlbTeamLogo } from './MlbTeamLogo';
import { formatOverseasClubName, sanitizeOverseasDisplayText } from '../data/overseasLeagueBranding';
import { TeamLogo } from './TeamLogo';

export interface CampReportItem {
  id: string;
  titleLabel: string; // e.g. '2차 실전 캠프 2차전' or '시범경기 5차전'
  kindBadge: string; // e.g. 'NPB 평가전' | '자체 청백전' | 'KBO 연습경기' | 'KBO 시범경기'
  opponentLabel: string;
  opponentTeamId?: TeamId;
  isNpbOpponent?: boolean;
  myRuns: number;
  oppRuns: number;
  result: '승' | '패' | '무';
  date: string;
  mvpName?: string;
  pitcherSummary?: string;
  batterSummary?: string;
  fallbackNote?: string;
  report?: SpringCampMatchBoxReport;
}

interface SpringCampGameReportModalProps {
  myTeamId: TeamId;
  items: CampReportItem[];
  initialIndex?: number;
  nextActionLabel?: string;
  onNextAction?: () => void;
  onClose: () => void;
  onSelectPlayer?: (playerId: string) => void;
}

export const SpringCampGameReportModal: React.FC<SpringCampGameReportModalProps> = ({
  myTeamId,
  items,
  initialIndex = 0,
  nextActionLabel,
  onNextAction,
  onClose,
  onSelectPlayer,
}) => {
  const [activeIdx, setActiveIdx] = useState(
    Math.max(0, Math.min(items.length - 1, initialIndex))
  );

  useEffect(() => {
    setActiveIdx(Math.max(0, Math.min(items.length - 1, initialIndex)));
  }, [items, initialIndex]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const item = items[activeIdx];
  if (!item) return null;

  const myClub = KBO_TEAMS[myTeamId];
  const rep = item.report;
  const inningsCount = rep?.inningScoresMy.length ?? 9;

  return (
    <div
      className="ui-popup fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Broadcast Scoreboard Header */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 text-white p-4 sm:p-5 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="px-2 py-0.5 rounded bg-indigo-500/30 border border-indigo-400/50 text-indigo-100 font-bold">
                {item.kindBadge}
              </span>
              <span className="font-bold text-white/90">{item.titleLabel}</span>
              <span className="font-mono-stats text-slate-400">{item.date}</span>
              {rep?.stadiumLabel && (
                <span className="inline-flex items-center gap-1 text-slate-300">
                  <MapPin className="w-3 h-3 text-indigo-300" />
                  {rep.stadiumLabel}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              aria-label="리포트 닫기"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Matchup Score Strip */}
          <div className="flex items-center justify-between gap-3 py-1">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="p-1.5 rounded-xl bg-white/10 border border-white/15 shrink-0">
                <TeamLogo teamId={myTeamId} size="md" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold text-indigo-300 uppercase">OUR CLUB</div>
                <div className="text-sm sm:text-base font-black truncate">{myClub.name}</div>
              </div>
            </div>

            <div className="flex flex-col items-center shrink-0 px-2">
              <div className="flex items-center gap-2.5 font-mono-stats text-2xl sm:text-3xl font-black tracking-tight">
                <span className={item.result === '승' ? 'text-emerald-400' : 'text-white'}>
                  {item.myRuns}
                </span>
                <span className="text-slate-500 text-lg">:</span>
                <span className={item.result === '패' ? 'text-rose-400' : 'text-white'}>
                  {item.oppRuns}
                </span>
              </div>
              <span
                className={`mt-0.5 px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                  item.result === '승'
                    ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
                    : item.result === '패'
                    ? 'bg-rose-500/25 text-rose-300 border border-rose-400/40'
                    : 'bg-slate-600/40 text-slate-200 border border-slate-400/40'
                }`}
              >
                {item.result === '승' ? 'VICTORY · 승' : item.result === '패' ? 'DEFEAT · 패' : 'DRAW · 무승부'}
              </span>
            </div>

            <div className="flex items-center justify-end gap-2.5 min-w-0 flex-1 text-right">
              <div className="min-w-0">
                <div className="text-[10px] font-bold text-slate-400 uppercase">OPPONENT</div>
                <div className="text-sm sm:text-base font-black truncate">
                  {item.isNpbOpponent ? `JPB ${formatOverseasClubName(item.opponentLabel)}` : sanitizeOverseasDisplayText(item.opponentLabel)}
                </div>
              </div>
              <div className="p-1.5 rounded-xl bg-white/10 border border-white/15 shrink-0">
                {item.isNpbOpponent ? (
                  <MlbTeamLogo teamName={item.opponentLabel} size="md" />
                ) : item.opponentTeamId ? (
                  <TeamLogo teamId={item.opponentTeamId} size="md" />
                ) : (
                  <TeamLogo teamId={myTeamId} size="md" />
                )}
              </div>
            </div>
          </div>

          {/* Multi-game switcher if batch of games */}
          {items.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/10">
              {items.map((it, idx) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                    idx === activeIdx
                      ? 'bg-white text-slate-950'
                      : 'bg-white/10 hover:bg-white/20 text-white/85'
                  }`}
                >
                  {it.titleLabel} ({it.myRuns}:{it.oppRuns} {it.result})
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Scrollable Boxscore Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
          {/* Inning-by-inning Scoreboard */}
          {rep && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-center border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 text-[11px] text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2 px-3 text-left font-bold">팀</th>
                    {Array.from({ length: inningsCount }, (_, i) => (
                      <th key={i} className="py-2 px-1.5 font-mono-stats font-bold">
                        {i + 1}
                      </th>
                    ))}
                    <th className="py-2 px-2 font-mono-stats font-black text-slate-900 dark:text-white border-l border-slate-200 dark:border-slate-700">
                      R
                    </th>
                    <th className="py-2 px-2 font-mono-stats font-bold">H</th>
                    <th className="py-2 px-2 font-mono-stats font-bold">E</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-stats">
                  <tr className="bg-indigo-50/40 dark:bg-indigo-950/20">
                    <td className="py-2 px-3 text-left font-sans font-black text-slate-900 dark:text-white whitespace-nowrap">
                      {myClub.shortName}
                    </td>
                    {rep.inningScoresMy.map((r, i) => (
                      <td
                        key={i}
                        className={`py-2 px-1.5 ${
                          r > 0 ? 'font-black text-indigo-600 dark:text-indigo-400' : 'text-slate-400'
                        }`}
                      >
                        {r}
                      </td>
                    ))}
                    <td className="py-2 px-2 font-black text-slate-900 dark:text-white border-l border-slate-200 dark:border-slate-700">
                      {item.myRuns}
                    </td>
                    <td className="py-2 px-2 text-slate-700 dark:text-slate-300">{rep.myHits}</td>
                    <td className="py-2 px-2 text-slate-500">{rep.myErrors}</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 text-left font-sans font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {(item.isNpbOpponent ? formatOverseasClubName(item.opponentLabel) : sanitizeOverseasDisplayText(item.opponentLabel)).replace(/^(?:NPB|JPB)\s+/, '').slice(0, 10)}
                    </td>
                    {rep.inningScoresOpp.map((r, i) => (
                      <td
                        key={i}
                        className={`py-2 px-1.5 ${
                          r > 0 ? 'font-bold text-slate-800 dark:text-slate-200' : 'text-slate-400'
                        }`}
                      >
                        {r}
                      </td>
                    ))}
                    <td className="py-2 px-2 font-black text-slate-900 dark:text-white border-l border-slate-200 dark:border-slate-700">
                      {item.oppRuns}
                    </td>
                    <td className="py-2 px-2 text-slate-700 dark:text-slate-300">{rep.oppHits}</td>
                    <td className="py-2 px-2 text-slate-500">{rep.oppErrors}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* MVP + Key Moments */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {item.mvpName && (
              <div className="p-3 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 space-y-1">
                <div className="flex items-center gap-1 text-[10px] font-black text-amber-700 dark:text-amber-300 uppercase">
                  <Award className="w-3.5 h-3.5" />
                  <span>경기 수훈 선수</span>
                </div>
                <div className="text-sm font-black text-slate-900 dark:text-white">{item.mvpName}</div>
                {item.batterSummary && (
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">{item.batterSummary}</div>
                )}
              </div>
            )}

            <div
              className={`p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-1.5 ${
                item.mvpName ? 'md:col-span-2' : 'md:col-span-3'
              }`}
            >
              <div className="flex items-center gap-1.5 font-black text-slate-900 dark:text-white">
                <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                <span>주요 승부처 리포트</span>
              </div>
              {rep?.keyMoments && rep.keyMoments.length > 0 ? (
                <ul className="space-y-1 text-[11px] text-slate-700 dark:text-slate-300">
                  {rep.keyMoments.map((m, i) => (
                    <li key={i} className="leading-snug">
                      • {m}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  {item.pitcherSummary && `${item.pitcherSummary} · `}
                  {item.batterSummary || item.fallbackNote || '실전 점검 완료'}
                </p>
              )}
            </div>
          </div>

          {/* Pitchers & Batters Boxscore */}
          {rep && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {/* Pitching Lines */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 font-black text-slate-900 dark:text-white">
                  등판 투수진 성적
                </div>
                <table className="w-full text-[11px]">
                  <thead>
                    <tr className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                      <th className="py-1.5 px-2.5 text-left">선수</th>
                      <th className="py-1.5 px-1.5 text-right">이닝</th>
                      <th className="py-1.5 px-1.5 text-right">피안</th>
                      <th className="py-1.5 px-1.5 text-right">자책</th>
                      <th className="py-1.5 px-1.5 text-right">탈삼</th>
                      <th className="py-1.5 px-2 text-right">최고</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {rep.pitchers.map((pt, i) => (
                      <tr key={pt.playerId ?? `${pt.name}-${i}`}>
                        <td className="py-1.5 px-2.5">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9px] font-bold text-slate-600 dark:text-slate-300">
                              {pt.roleLabel}
                            </span>
                            {pt.playerId && onSelectPlayer ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onSelectPlayer(pt.playerId!);
                                }}
                                className="font-bold text-slate-900 dark:text-white hover:underline cursor-pointer"
                              >
                                {pt.name}
                              </button>
                            ) : (
                              <span className="font-bold text-slate-900 dark:text-white">{pt.name}</span>
                            )}
                            {pt.decision && (
                              <span
                                className={`px-1 rounded text-[9px] font-black ${
                                  pt.decision === '승' || pt.decision === '세이브'
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : pt.decision === '홀드'
                                    ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                                    : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                }`}
                              >
                                {pt.decision}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-1.5 px-1.5 text-right font-mono-stats">{pt.ip}</td>
                        <td className="py-1.5 px-1.5 text-right font-mono-stats">{pt.h}</td>
                        <td className="py-1.5 px-1.5 text-right font-mono-stats font-bold">{pt.er}</td>
                        <td className="py-1.5 px-1.5 text-right font-mono-stats text-indigo-600 dark:text-indigo-400 font-bold">
                          {pt.so}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono-stats text-slate-500">
                          {pt.maxVeloKmh ? `${pt.maxVeloKmh}` : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Batting Lines */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 font-black text-slate-900 dark:text-white">
                  주요 타자 성적
                </div>
                <table className="w-full text-[11px]">
                  <thead>
                    <tr className="text-slate-500 border-b border-slate-100 dark:border-slate-800">
                      <th className="py-1.5 px-2.5 text-left">선수</th>
                      <th className="py-1.5 px-1.5 text-right">타수</th>
                      <th className="py-1.5 px-1.5 text-right">안타</th>
                      <th className="py-1.5 px-1.5 text-right">홈런</th>
                      <th className="py-1.5 px-1.5 text-right">타점</th>
                      <th className="py-1.5 px-2 text-right">비고</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {rep.batters.map((bt, i) => (
                      <tr key={bt.playerId ?? `${bt.name}-${i}`}>
                        <td className="py-1.5 px-2.5">
                          <div className="flex items-center gap-1.5">
                            <span className="px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9px] font-bold text-slate-600 dark:text-slate-300">
                              {bt.position}
                            </span>
                            {bt.playerId && onSelectPlayer ? (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onSelectPlayer(bt.playerId!);
                                }}
                                className="font-bold text-slate-900 dark:text-white hover:underline cursor-pointer"
                              >
                                {bt.name}
                              </button>
                            ) : (
                              <span className="font-bold text-slate-900 dark:text-white">{bt.name}</span>
                            )}
                          </div>
                        </td>
                        <td className="py-1.5 px-1.5 text-right font-mono-stats">{bt.ab}</td>
                        <td className="py-1.5 px-1.5 text-right font-mono-stats font-bold text-slate-900 dark:text-white">
                          {bt.h}
                        </td>
                        <td className="py-1.5 px-1.5 text-right font-mono-stats font-bold text-rose-600 dark:text-rose-400">
                          {bt.hr}
                        </td>
                        <td className="py-1.5 px-1.5 text-right font-mono-stats">{bt.rbi}</td>
                        <td className="py-1.5 px-2 text-right text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold">
                          {bt.note ?? '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Coaching Note */}
          {rep?.coachingNote && (
            <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/60 text-indigo-900 dark:text-indigo-200 text-[11px] font-semibold">
              코칭스태프 총평: {rep.coachingNote}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 flex items-center justify-between gap-2 shrink-0">
          <div className="text-[11px] text-slate-500">
            연습경기·시범경기 기록은 정규시즌 공식 성적에 합산되지 않습니다.
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              닫기
            </button>
            {onNextAction && nextActionLabel && (
              <button
                type="button"
                onClick={onNextAction}
                className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{nextActionLabel}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
