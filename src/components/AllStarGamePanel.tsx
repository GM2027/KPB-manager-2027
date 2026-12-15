import React, { useMemo, useState } from 'react';
import { Award, Flame, Sparkles, Star, Trophy } from 'lucide-react';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import {
  DREAM_ALL_STAR_TEAMS,
  getCareerAllStarScheduleInfo,
  NANUM_ALL_STAR_TEAMS,
  triggerKboAllStarEvent,
} from '../engine/allStarEngine';
import { CareerSave } from '../types/kbo';
import { TeamLogo } from './TeamLogo';
import { KboAllStarBadgeIcon } from './KboAwardTrophyIcons';

interface AllStarGamePanelProps {
  career: CareerSave;
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
  onSelectPlayer?: (playerId: string) => void;
}

export const AllStarGamePanel: React.FC<AllStarGamePanelProps> = ({
  career,
  onUpdateCareer,
  onNotify,
  onSelectPlayer,
}) => {
  const history = useMemo(
    () => [...(career.allStarHistory ?? [])].sort((a, b) => b.season - a.season),
    [career.allStarHistory]
  );
  const currentSeasonDone = history.some((a) => a.season === career.season);
  const [selectedSeason, setSelectedSeason] = useState<number>(
    history[0]?.season ?? career.season
  );

  const activeRecord =
    history.find((a) => a.season === selectedSeason) ?? history[0] ?? null;

  const allStarSchedule = useMemo(() => getCareerAllStarScheduleInfo(career), [career]);
  const canManualTrigger = allStarSchedule.canManualTrigger;

  const handleRunAllStar = () => {
    try {
      const { nextCareer, backupSnapshot, record } = triggerKboAllStarEvent(career);
      onUpdateCareer(nextCareer, backupSnapshot);
      setSelectedSeason(record.season);
      onNotify(
        `${record.season} KBO 올스타전 완료! 미스터 올스타: ${record.mrAllStar.playerName} (${KBO_TEAMS[record.mrAllStar.teamId].shortName})`,
        'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '올스타전 개최 오류', 'error');
    }
  };

  const hasExpansionClub = getActiveTeamIds(career).includes('신생');
  const nanumDisplayNames = hasExpansionClub
    ? [...NANUM_ALL_STAR_TEAMS, KBO_TEAMS['신생'].shortName]
    : NANUM_ALL_STAR_TEAMS;

  return (
    <div className="space-y-4 text-xs">
      {/* Header Banner */}
      <div className="rounded-xl bg-gradient-to-r from-sky-950 via-slate-900 to-rose-950 border border-amber-500/40 text-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300 uppercase tracking-wider">
              <Star className="w-3.5 h-3.5 fill-amber-300" />
              <span>KBO ALL-STAR GAME · DREAM vs NANUM</span>
            </div>
            <h2 className="text-xl font-black mt-0.5">
              {career.season} KBO 올스타전 (드림 vs 나눔 베스트12 · 홈런더비)
            </h2>
            <p className="text-[11px] text-slate-300 mt-1">
              드림({DREAM_ALL_STAR_TEAMS.join('·')}) vs 나눔({nanumDisplayNames.join('·')}) — 공식 개최일{' '}
              <strong className="text-amber-300">{allStarSchedule.formattedDate}</strong> (올스타 브레이크 기간) 도달 시 전반기 성적 기준으로 자동 개최됩니다.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {history.length > 1 && (
              <select
                value={activeRecord?.season ?? career.season}
                onChange={(e) => setSelectedSeason(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded bg-slate-900 border border-white/25 text-white text-xs font-mono-stats font-bold"
              >
                {history.map((h) => (
                  <option key={h.season} value={h.season}>
                    {h.season} 올스타전
                  </option>
                ))}
              </select>
            )}
            {!currentSeasonDone && (
              <button
                type="button"
                disabled={!canManualTrigger}
                onClick={handleRunAllStar}
                className={`px-3.5 py-2 rounded font-extrabold text-xs inline-flex items-center gap-1.5 transition ${
                  canManualTrigger
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                    : 'bg-white/10 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {canManualTrigger
                    ? `${career.season} 올스타전 지금 개최`
                    : `${allStarSchedule.formattedDate} 개최 (D-${Math.max(1, allStarSchedule.daysUntil)})`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {!activeRecord ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
          <KboAllStarBadgeIcon className="w-14 h-14 mx-auto" />
          <div className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
            {career.season} KBO 올스타전 전반기 팬투표 집계 중 · 개최일 {allStarSchedule.formattedDate} (D-{Math.max(0, allStarSchedule.daysUntil)})
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            현재 시즌 날짜({allStarSchedule.currentDate})가 실제 KBO 올스타 브레이크({allStarSchedule.breakStartDate} ~ {allStarSchedule.allStarDate})에 도달하면 드림·나눔 베스트12, KBO 홈런더비, 올스타전 경기 및 미스터 올스타(MVP)가 자동 개최됩니다.
          </p>
        </div>
      ) : (
        <>
          {/* Scoreboard + Mr. All-Star + Home Run Derby Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
            {/* Final Score Card */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span className="font-bold">{activeRecord.season} 올스타전 경기 결과</span>
                <span className="font-mono-stats">{activeRecord.date}</span>
              </div>
              <div className="flex items-center justify-around py-2">
                <div className="text-center">
                  <div className="text-xs font-extrabold text-sky-600 dark:text-sky-400">드림 올스타</div>
                  <div className="text-3xl font-black font-mono-stats mt-0.5">
                    {activeRecord.dreamScore}
                  </div>
                </div>
                <span className="text-slate-400 font-bold text-sm">vs</span>
                <div className="text-center">
                  <div className="text-xs font-extrabold text-rose-600 dark:text-rose-400">나눔 올스타</div>
                  <div className="text-3xl font-black font-mono-stats mt-0.5">
                    {activeRecord.nanumScore}
                  </div>
                </div>
              </div>
              <div className="text-[11px] text-center text-slate-500">
                개최지: <strong className="text-slate-800 dark:text-slate-200">{activeRecord.venue}</strong>
              </div>
            </div>

            {/* Mr. All-Star MVP */}
            <div className="bg-gradient-to-br from-amber-500/10 to-orange-500/5 border border-amber-500/40 rounded-xl p-4 flex flex-col justify-between gap-2">
              <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300 font-extrabold">
                <Trophy className="w-4 h-4" />
                <span>미스터 올스타 (올스타전 MVP)</span>
              </div>
              <div className="flex items-center gap-3">
                <TeamLogo teamId={activeRecord.mrAllStar.teamId} size="md" />
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectPlayer?.(activeRecord.mrAllStar.playerId)}
                    className="text-base font-black text-slate-900 dark:text-white hover:text-orange-600 hover:underline cursor-pointer"
                  >
                    {activeRecord.mrAllStar.playerName}
                  </button>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    {KBO_TEAMS[activeRecord.mrAllStar.teamId].shortName} · {activeRecord.mrAllStar.side} 올스타 · {activeRecord.mrAllStar.position}
                  </div>
                  <div className="text-xs font-mono-stats font-bold text-amber-700 dark:text-amber-300 mt-0.5">
                    {activeRecord.mrAllStar.gameLine}
                  </div>
                </div>
              </div>
            </div>

            {/* Home Run Derby Champion */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col justify-between gap-2">
              <div className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-extrabold">
                <Flame className="w-4 h-4" />
                <span>KBO 홈런더비 우승</span>
              </div>
              <div className="flex items-center gap-3">
                <TeamLogo teamId={activeRecord.hrDerbyChampion.teamId} size="sm" />
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectPlayer?.(activeRecord.hrDerbyChampion.playerId)}
                    className="text-sm font-black text-slate-900 dark:text-white hover:underline cursor-pointer"
                  >
                    {activeRecord.hrDerbyChampion.playerName}
                  </button>
                  <div className="text-[11px] text-slate-500">
                    {KBO_TEAMS[activeRecord.hrDerbyChampion.teamId].shortName} · 결선{' '}
                    <strong className="font-mono-stats text-rose-600 dark:text-rose-400">
                      {activeRecord.hrDerbyChampion.derbyHr}홈런
                    </strong>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-100 dark:border-slate-800">
                {activeRecord.hrDerbyParticipants.slice(1, 5).map((p) => (
                  <span
                    key={p.playerId}
                    className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono-stats text-slate-600 dark:text-slate-300"
                  >
                    {p.playerName} {p.derbyHr}HR
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Dream vs Nanum Best 12 Tables */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {(
              [
                { side: '드림', label: `드림 올스타 베스트12 (${DREAM_ALL_STAR_TEAMS.join('·')})`, list: activeRecord.dreamBest12, accent: 'text-sky-600 dark:text-sky-400' },
                { side: '나눔', label: `나눔 올스타 베스트12 (${nanumDisplayNames.join('·')})`, list: activeRecord.nanumBest12, accent: 'text-rose-600 dark:text-rose-400' },
              ] as const
            ).map((group) => (
              <div
                key={group.side}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
              >
                <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between">
                  <span className={`font-extrabold ${group.accent} inline-flex items-center gap-1.5`}>
                    <Award className="w-3.5 h-3.5" />
                    <span>{group.label}</span>
                  </span>
                </div>
                <table className="w-full text-xs">
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {group.list.map((e) => {
                      const isMine = e.teamId === career.playerTeamId;
                      return (
                        <tr
                          key={`${e.slotLabel}-${e.playerId}`}
                          className={isMine ? 'bg-orange-500/[0.06]' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}
                        >
                          <td className="py-2 px-3 font-bold text-slate-500 w-20">{e.slotLabel}</td>
                          <td className="py-2 px-2">
                            <span className="inline-flex items-center gap-1.5">
                              <TeamLogo teamId={e.teamId} size="xs" />
                              <button
                                type="button"
                                onClick={() => onSelectPlayer?.(e.playerId)}
                                className="font-bold text-slate-900 dark:text-white hover:text-orange-600 hover:underline cursor-pointer"
                              >
                                {e.playerName}
                              </button>
                              <span className="text-[10px] text-slate-400">
                                ({KBO_TEAMS[e.teamId].shortName})
                              </span>
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono-stats text-[11px] text-slate-600 dark:text-slate-400">
                            {e.statBrief}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
