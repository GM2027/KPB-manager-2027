import { getMlbPostingSeasonLimit } from '../engine/mlbPostingLimit';
import React, { useEffect, useState } from 'react';
import { Lock, Plane, Sparkles, Trophy, Wallet } from 'lucide-react';
import { getRookieDraftScheduleInfo } from '../engine/calendarEngine';
import {
  calculateMlbPostingFeeUsd,
  claimPostingFeeToCash,
  evaluateMlbPostingReadiness,
  getClubSeasonMlbPostingRecords,
  getMlbPostingCycleSeason,
  getPlayerPostingQualification,
  hasPlayerAttemptedMlbPosting,
  isPlayerActiveFaStatus,
  resolveMlbPosting,
  submitMlbPosting,
} from '../engine/transactions';
import { CareerSave } from '../types/kbo';
import { DraftBoardPanel } from './DraftBoardPanel';
import { getMlbClubMeta, MlbTeamLogo } from './MlbTeamLogo';

interface DraftPostingAwardsViewProps {
  career: CareerSave;
  fogOfWarScouting?: boolean;
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
  onSelectPlayer?: (playerId: string) => void;
  onOpenAwardsCeremony?: () => void;
  onOpenFaMarket?: () => void;
  focusDraftNonce?: number;
  focusPostingNonce?: number;
}

export const DraftPostingAwardsView: React.FC<DraftPostingAwardsViewProps> = ({
  career,
  fogOfWarScouting = false,
  onUpdateCareer,
  onSelectPlayer,
  onOpenAwardsCeremony,
  onOpenFaMarket,
  focusDraftNonce,
  focusPostingNonce,
}) => {
  const [subTab, setSubTab] = useState<'draft' | 'posting'>('draft');
  const [notice, setNotice] = useState<string | null>(null);
  const [calcGuaranteeM, setCalcGuaranteeM] = useState<number>(60);
  const draftSchedule = getRookieDraftScheduleInfo(career);

  useEffect(() => {
    if (focusDraftNonce && focusDraftNonce > 0) {
      setSubTab('draft');
    }
  }, [focusDraftNonce]);

  useEffect(() => {
    if (focusPostingNonce && focusPostingNonce > 0) {
      setSubTab('posting');
    }
  }, [focusPostingNonce]);

  const postingCycleSeason = getMlbPostingCycleSeason(career);
  const clubSeasonPostings = getClubSeasonMlbPostingRecords(career, career.playerTeamId);
  const postingLimit = getMlbPostingSeasonLimit(career);
  const postingUsed = clubSeasonPostings.length;
  const isPostingQuotaFull = postingUsed >= postingLimit;

  // 포스팅 전용 후보: 구단 보유 계약 선수만 표시 (FA 신분 선수는 FA 시장으로 완전 분리)
  const postingCandidates = Object.values(career.players)
    .filter(
      (p) =>
        p.teamId === career.playerTeamId &&
        p.category === '국내' &&
        p.rosterTier !== '은퇴' &&
        p.rosterTier !== '해외이적' &&
        !isPlayerActiveFaStatus(p)
    )
    .sort(
      (a, b) =>
        (b.postingRequested && !b.postedThisYear ? 1 : 0) -
          (a.postingRequested && !a.postedThisYear ? 1 : 0) ||
        b.serviceYears - a.serviceYears ||
        b.ability - a.ability
    );

  const clubActiveFaCount = Object.values(career.players).filter((p) => {
    const belongs =
      p.teamId === career.playerTeamId ||
      (p.rosterTier === 'FA' && p.formerTeamId === career.playerTeamId);
    return (
      belongs &&
      p.category === '국내' &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      isPlayerActiveFaStatus(p)
    );
  }).length;

  const activePostingPlayerIds = new Set(
    (career.postingRecords ?? [])
      .filter((r) => r.status === '협상중')
      .map((r) => r.playerId)
  );
  const signedPostingPlayerIds = new Set(
    (career.postingRecords ?? [])
      .filter(
        (r) =>
          r.status === '계약성사' &&
          ((r.cycleSeason ?? Number(r.requestedDate?.slice(0, 4) ?? NaN)) === postingCycleSeason ||
            r.requestedDate?.startsWith(`${career.season}-`))
      )
      .map((r) => r.playerId)
  );

  const postingRequestedPlayers = isPostingQuotaFull
    ? []
    : postingCandidates.filter(
        (p) =>
          p.postingRequested &&
          getPlayerPostingQualification(p).meetsSevenSeasonRule &&
          !p.postedThisYear &&
          !hasPlayerAttemptedMlbPosting(career, p) &&
          !activePostingPlayerIds.has(p.id) &&
          !signedPostingPlayerIds.has(p.id)
      );

  const handleSubmitPosting = (pid: string) => {
    try {
      setNotice(null);
      const { nextCareer, backupSnapshot } = submitMlbPosting(career, pid);
      onUpdateCareer(nextCareer, backupSnapshot);
      const latestRec = nextCareer.postingRecords[0];
      if (latestRec?.status === '협상결렬') {
        setNotice(`${career.players[pid].name} 포스팅 거절/결렬: ${latestRec.rejectionReason ?? 'MLB 스카우트 기준 미달'}`);
      } else {
        setNotice(`${career.players[pid].name} 선수의 MLB 포스팅 공시가 등록되었습니다.`);
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '포스팅 신청 불가');
    }
  };

  const handleResolvePosting = (postingId: string, offerIdx: number | null) => {
    try {
      setNotice(null);
      const { nextCareer, backupSnapshot } = resolveMlbPosting(career, postingId, offerIdx);
      onUpdateCareer(nextCareer, backupSnapshot);
      setNotice(offerIdx === null ? 'MLB 포스팅 협상 결렬 처리 완료' : 'MLB 포스팅 이적 계약 승인 완료 — 아래 정산 버튼으로 구단 자금에 편입할 수 있습니다.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '포스팅 처리 오류');
    }
  };

  const handleClaimPostingFee = (postingId: string) => {
    try {
      setNotice(null);
      const { nextCareer, backupSnapshot } = claimPostingFeeToCash(career, postingId);
      onUpdateCareer(nextCareer, backupSnapshot);
      const updatedRec = nextCareer.postingRecords.find((r) => r.id === postingId);
      setNotice(
        `${updatedRec?.playerName ?? ''} 포스팅 이적료 +${(updatedRec?.convertedCashBillion ?? 0).toFixed(2)}억 원이 구단 운영 자금에 편입되었습니다.`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '이적료 정산 오류');
    }
  };

  return (
    <div className="space-y-4">
      <div className="gm-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-extrabold">신인 드래프트 · MLB 포스팅</h2>
            {draftSchedule.isLockedBeforeDate ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-800 dark:text-amber-300 font-mono-stats text-[11px] font-bold">
                <Lock className="w-3 h-3" />
                <span>{draftSchedule.dotDate} 개막 · D-{draftSchedule.daysRemaining}</span>
              </span>
            ) : draftSchedule.isOpen ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-[11px] font-extrabold animate-pulse">
                <Sparkles className="w-3 h-3" />
                <span>드래프트 개막 진행 중</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/35 text-indigo-700 dark:text-indigo-300 text-[11px] font-bold">
                <span>
                  {career.draftState.season} 드래프트 완료 · 차기 {career.draftState.season + 1} 예상 순번 열람 가능
                </span>
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {career.draftState.season} 신인 지명 명단(1~11라운드) 및 7시즌 이상 MLB 포스팅 이적료 규약을 관리합니다.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start shrink-0">
          <div className="flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-xs shrink-0">
            {[
              { id: 'draft', label: '신인 드래프트', icon: Sparkles },
              { id: 'posting', label: 'MLB 포스팅', icon: Plane },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id as 'draft' | 'posting')}
                  className={`px-3 py-1.5 font-semibold flex items-center gap-1.5 whitespace-nowrap ${
                    subTab === t.id
                      ? 'team-accent-bg'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
          {onOpenAwardsCeremony && (
            <button
              type="button"
              onClick={onOpenAwardsCeremony}
              className="px-3 py-1.5 rounded-lg border border-amber-500/50 bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-500 hover:text-slate-950 text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Trophy className="w-3.5 h-3.5 shrink-0" />
              <span>KBO 공식 시상식</span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded border border-amber-500/40 bg-amber-500/10 text-xs font-medium text-amber-800 dark:text-amber-300">
          {notice}
        </div>
      )}

      {/* TAB 1: Special Draft */}
      {subTab === 'draft' && (
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4">
          <DraftBoardPanel
            career={career}
            fogOfWarScouting={fogOfWarScouting}
            onUpdateCareer={onUpdateCareer}
          />
        </div>
      )}

      {/* TAB 2: MLB Posting */}
      {subTab === 'posting' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
            {postingRequestedPlayers.length > 0 && (
              <div className="p-3.5 rounded border border-orange-500/50 bg-orange-500/10 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-extrabold text-orange-800 dark:text-orange-300 flex items-center gap-1.5">
                    <Plane className="w-4 h-4" />
                    <span>선수 직접 MLB 포스팅 신청 요구 ({postingRequestedPlayers.length}명)</span>
                  </div>
                  <span className="text-[11px] text-slate-600 dark:text-slate-400">
                    시즌 종료 후 7시즌 자격 스타 선수가 빅리그 진출 허가를 요청했습니다
                  </span>
                </div>
                <div className="space-y-2">
                  {postingRequestedPlayers.map((rp) => {
                    const readiness = evaluateMlbPostingReadiness(rp, career);
                    const isPostingPeriodOpen =
                      career.phase !== 'REGULAR_SEASON' && career.phase !== 'POSTSEASON';
                    return (
                      <div
                        key={rp.id}
                        className="p-2.5 rounded border border-orange-500/30 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {rp.name} ({rp.position} · {rp.age}세 · {rp.serviceYears <= 0 ? '신인' : `${rp.serviceYears}년차`} · OVR {rp.ability})
                          </div>
                          <div className="text-[11px] text-slate-500">
                            MLB 평가: <strong className="text-emerald-600 dark:text-emerald-400">{readiness.tier}</strong> ({readiness.acceptanceChancePct}%) · 예상 규모 {readiness.estimatedGuaranteeRange}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!isPostingPeriodOpen || !readiness.eligible}
                          onClick={() => handleSubmitPosting(rp.id)}
                          className="px-3 py-1.5 rounded bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs disabled:opacity-40"
                        >
                          {isPostingPeriodOpen ? '포스팅 즉시 공시 수락' : '오프시즌 공시 가능'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div
              className={`p-3 rounded border text-xs flex flex-wrap items-center justify-between gap-2 ${
                isPostingQuotaFull
                  ? 'border-amber-500/45 bg-amber-500/10 text-amber-900 dark:text-amber-200'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
              }`}
            >
              <div className="space-y-0.5">
                <div className="font-extrabold flex items-center gap-1.5">
                  <Plane className="w-3.5 h-3.5 shrink-0" />
                  {postingUsed > 0 ? (
                    <span>
                      {postingCycleSeason}시즌 APB 포스팅 신청 {isPostingQuotaFull ? '완료' : '가능'} ({postingUsed} / {postingLimit}회 사용 ·{' '}
                      {clubSeasonPostings.map((r) => `${r.playerName} ${r.status}`).join(', ')})
                    </span>
                  ) : (
                    <span>{postingCycleSeason}시즌 APB 포스팅 신청 가능 (0 / {postingLimit}회)</span>
                  )}
                </div>
                <p className="text-[11px] opacity-85">
                  APB 포스팅은 <strong>시즌당 {postingLimit}회 · 선수당 통산 1회</strong>만 신청 가능합니다.
                  {isPostingQuotaFull
                    ? ' 이번 시즌 포스팅 기회를 모두 사용했으므로, 나머지 선수는 FA 자격을 취득해 [FA 시장]에서 해외 FA로 APB에 진출할 수 있습니다.'
                    : ' 포스팅에 신청하지 않거나 결렬된 나머지 선수는 FA 자격을 취득해 [FA 시장]에서 해외 FA로 APB에 진출할 수 있습니다.'}
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-full font-mono-stats text-[11px] font-extrabold border border-current/25 shrink-0">
                포스팅 {postingUsed} / {postingLimit} {isPostingQuotaFull ? '완료' : '가능'}
              </span>
            </div>

            <div>
              <div className="text-sm font-bold">APB 진출 · 포스팅 자격 및 빅리그 스카우트 평가</div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                <strong>포스팅(KPB 규약 1군 등록일수 7시즌 · 1,015일 + 구단 승인 · 1회 제한)</strong>은 이적료 수취 방식이며, <strong>나머지 해외 FA 자격 선수(FA 취득 7~8시즌+)</strong>는 구단 승인 없이 [FA 시장]에서 APB와 KPB 제안을 직접 비교해 진출합니다.
              </p>
            </div>
            <div className="overflow-x-auto max-h-80 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/80 sticky top-0 text-slate-500">
                  <tr>
                    <th className="py-2 px-3">선수 (나이)</th>
                    <th className="py-2 px-2">포지션</th>
                    <th className="py-2 px-2 text-right">능력</th>
                    <th className="py-2 px-2 text-right">1군 등록 (7시즌 기준)</th>
                    <th className="py-2 px-2">APB · 연령 · 성적 평가</th>
                    <th className="py-2 px-2">예상 규모</th>
                    <th className="py-2 px-3 text-right">포스팅</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {postingCandidates.map((p) => {
                    const readiness = evaluateMlbPostingReadiness(p, career);
                    const qual = getPlayerPostingQualification(p);
                    const isNegotiating = activePostingPlayerIds.has(p.id);
                    const isSignedThisSeason = signedPostingPlayerIds.has(p.id);
                    const attemptedEver = hasPlayerAttemptedMlbPosting(career, p);
                    const blockedBySeasonLimit =
                      isPostingQuotaFull && !clubSeasonPostings.some((r) => r.playerId === p.id);
                    const isPostingPeriodOpen =
                      career.phase !== 'REGULAR_SEASON' && career.phase !== 'POSTSEASON';
                    const canSubmitNow =
                      isPostingPeriodOpen &&
                      readiness.eligible &&
                      !p.postedThisYear &&
                      !attemptedEver &&
                      !blockedBySeasonLimit &&
                      !isNegotiating &&
                      !isSignedThisSeason;
                    return (
                      <tr key={p.id} title={readiness.reason}>
                        <td className="py-1.5 px-3 font-semibold">
                          <button
                            type="button"
                            onClick={() => onSelectPlayer?.(p.id)}
                            className="hover:underline text-left font-semibold whitespace-nowrap"
                          >
                            {p.name}
                          </button>{' '}
                          <span className="text-[11px] font-mono-stats font-normal text-slate-400 whitespace-nowrap">
                            ({p.age}세)
                          </span>
                          {p.postingRequested && !p.postedThisYear && !isNegotiating && !attemptedEver && !blockedBySeasonLimit && (
                            <span className="ml-1.5 inline-block whitespace-nowrap text-[10px] font-bold px-1.5 py-0.5 rounded bg-orange-600 text-white">
                              포스팅 요청
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-2">{p.position}</td>
                        <td className="py-1.5 px-2 text-right font-mono-stats">{p.ability}</td>
                        <td className="py-1.5 px-2 text-right font-mono-stats">
                          <div className={qual.meetsSevenSeasonRule ? 'font-bold text-emerald-700 dark:text-emerald-400' : ''}>
                            {qual.qualifiedSeasons}시즌
                          </div>
                          <div className="text-[10px] text-slate-400">{qual.registrationDays}일</div>
                        </td>
                        <td className="py-1.5 px-2">
                          <span
                            className={`font-bold ${
                              readiness.tier === '유력'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : readiness.tier === '적합'
                                ? 'text-orange-600 dark:text-orange-400'
                                : readiness.tier === '도전적'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-red-600 dark:text-red-400'
                            }`}
                          >
                            {readiness.tier}
                          </span>
                          <span className="text-[10px] text-slate-500 ml-1">
                            · 연령 {readiness.ageSuitability}
                          </span>
                          {canSubmitNow && (
                            <span className="text-[11px] text-slate-400 ml-1 font-mono-stats">
                              ({readiness.acceptanceChancePct}%)
                            </span>
                          )}
                          {readiness.recentStatNote && (
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                              {readiness.recentStatNote}
                            </div>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-[11px] font-mono-stats text-slate-500">
                          {readiness.estimatedGuaranteeRange}
                        </td>
                        <td className="py-1.5 px-3 text-right">
                          <button
                            type="button"
                            disabled={!canSubmitNow}
                            onClick={() => handleSubmitPosting(p.id)}
                            className={`px-2.5 py-1 rounded font-semibold whitespace-nowrap disabled:opacity-40 ${
                              readiness.tier === '부적합' && canSubmitNow
                                ? 'border border-red-400 text-red-600 dark:text-red-400'
                                : 'bg-orange-600 text-white'
                            }`}
                          >
                            {isNegotiating
                              ? '협상 진행중'
                              : isSignedThisSeason
                              ? '계약 완료'
                              : !isPostingPeriodOpen
                              ? '오프시즌 신청'
                              : !canSubmitNow
                              ? !qual.meetsSevenSeasonRule
                                ? '7시즌 미만'
                                : attemptedEver
                                ? '기사용 · FA 진출'
                                : blockedBySeasonLimit
                                ? `시즌 ${postingLimit}회 완료 · FA`
                                : p.postingBlockedUntilNextNov
                                ? '재신청 불가 · FA'
                                : '공시 완료'
                              : readiness.tier === '부적합'
                              ? '도전 공시'
                              : '포스팅 공시'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* 포스팅 vs FA 명확한 제도 구분 카드 (FA 선수는 별도 FA 시장에서 관리) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded border border-orange-500/40 bg-orange-500/5 space-y-1">
                <div className="font-extrabold text-orange-700 dark:text-orange-300 flex items-center gap-1.5">
                  <Plane className="w-3.5 h-3.5" />
                  <span>APB 포스팅 (현재 화면 · 구단 승인제)</span>
                </div>
                <ul className="text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5 leading-snug">
                  <li>• 대상: <strong>1군 등록 7시즌(1,015일)</strong> 충족 · 구단 보유 계약 선수</li>
                  <li>• 방식: <strong>구단 승인 필수</strong> · 계약 성사 시 구단 <strong>이적료 수취</strong></li>
                  <li>• 복귀 규정: 국내 복귀 시 <strong>원소속 구단 단독 복귀권</strong> 적용</li>
                </ul>
              </div>
              <div className="p-3 rounded border border-sky-500/40 bg-sky-500/5 flex flex-col justify-between gap-2">
                <div className="space-y-1">
                  <div className="font-extrabold text-sky-700 dark:text-sky-300">
                    FA · 해외 FA (별도 [FA 시장]에서 관리)
                  </div>
                  <ul className="text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5 leading-snug">
                    <li>• 대상: <strong>FA 자격 취득</strong> (고졸 8 · 대졸 7시즌+) 완료 선수</li>
                    <li>• 방식: 구단 승인 불필요 · 이적료 없음 · 국내/APB 자유 협상</li>
                    <li>• 복귀 규정: 해외 계약 종료 시 <strong>KPB 전 구단 자유 계약</strong></li>
                  </ul>
                </div>
                {onOpenFaMarket && (
                  <button
                    type="button"
                    onClick={onOpenFaMarket}
                    className="self-start px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    FA 시장으로 이동{clubActiveFaCount > 0 ? ` (우리 구단 FA ${clubActiveFaCount}명)` : ''} →
                  </button>
                )}
              </div>
            </div>

            {career.postingRecords.filter((rec) => rec.teamId === career.playerTeamId).length > 0 && (
              <div className="space-y-2 pt-2">
                <div className="text-xs font-bold">진행 및 완료된 포스팅 내역</div>
                {career.postingRecords
                  .filter((rec) => rec.teamId === career.playerTeamId)
                  .map((rec) => {
                  const estimatedKrwBillion = Number(((rec.feePaidUsd * 1350) / 100_000_000).toFixed(2));
                  return (
                    <div
                      key={rec.id}
                      className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span
                          className={
                            rec.status === '협상결렬'
                              ? 'text-red-600 dark:text-red-400'
                              : rec.status === '계약성사'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : ''
                          }
                        >
                          {rec.playerName} · 상태: {rec.status}
                        </span>
                        <span className="font-mono-stats text-slate-500">
                          마감 {rec.deadlineDate}
                        </span>
                      </div>
                      {rec.status === '협상결렬' && rec.rejectionReason && (
                        <div className="p-2 rounded bg-red-500/10 text-red-600 dark:text-red-400 text-[11px]">
                          결렬 사유: {rec.rejectionReason}
                        </div>
                      )}
                      {rec.status === '협상중' && (
                        <div className="space-y-1.5">
                          {rec.offers.map((off, idx) => {
                            const mlbMeta = getMlbClubMeta(off.mlbTeam);
                            return (
                              <div
                                key={idx}
                                className="p-2.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <MlbTeamLogo teamName={off.mlbTeam} size="sm" />
                                  <div className="min-w-0">
                                    <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                                      {mlbMeta.koreanName}{' '}
                                      <span className="text-[11px] font-normal text-slate-500">
                                        ({mlbMeta.englishName})
                                      </span>
                                    </div>
                                    <div className="font-mono-stats text-[11px] text-slate-600 dark:text-slate-300">
                                      {off.years}년 ${off.guaranteedUsdMillions}M · 이적료 $
                                      {off.postingFeeUsd.toLocaleString()}
                                    </div>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleResolvePosting(rec.id, idx)}
                                  className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-semibold shrink-0"
                                >
                                  계약 수락
                                </button>
                              </div>
                            );
                          })}
                          <button
                            type="button"
                            onClick={() => handleResolvePosting(rec.id, null)}
                            className="px-3 py-1 rounded border border-red-400 text-red-600 font-semibold"
                          >
                            협상 결렬/잔류 처리
                          </button>
                        </div>
                      )}
                      {rec.acceptedOffer && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex items-center gap-2 font-mono-stats text-emerald-700 dark:text-emerald-400">
                            <MlbTeamLogo teamName={rec.acceptedOffer.mlbTeam} size="sm" />
                            <span>
                              {getMlbClubMeta(rec.acceptedOffer.mlbTeam).koreanName} 계약 성사 ({rec.acceptedOffer.years}년 $
                              {rec.acceptedOffer.guaranteedUsdMillions}M) · 이적료 $
                              {rec.feePaidUsd.toLocaleString()}
                            </span>
                          </div>
                          {rec.fundsClaimedToCash ? (
                            <span className="font-mono-stats font-bold text-slate-500">
                              구단 자금 편입 완료 (+{(rec.convertedCashBillion ?? estimatedKrwBillion).toFixed(2)}억 원)
                            </span>
                          ) : career.postingRecords.some(
                              (other) =>
                                other.id !== rec.id &&
                                other.playerId === rec.playerId &&
                                other.fundsClaimedToCash &&
                                (other.requestedDate?.slice(0, 4) ?? '') === (rec.requestedDate?.slice(0, 4) ?? '')
                            ) ? (
                            <span className="font-mono-stats font-bold text-slate-400">
                              동일 선수 이적료 기정산 (중복 수령 불가)
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleClaimPostingFee(rec.id)}
                              className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5 font-mono-stats"
                            >
                              <Wallet className="w-3.5 h-3.5" />
                              <span>구단 자금 편입 (+{estimatedKrwBillion.toFixed(2)}억)</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3 text-xs">
            <div className="text-sm font-bold">한·미 포스팅 이적료 계산기</div>
            <p className="text-slate-500">
              첫 $25M 20% + 초과~$50M 구간 17.5% + $50M 초과분 15% 누진 합산
            </p>
            <div>
              <label className="block mb-1 font-semibold">APB 보장 총액 (백만 달러 $M)</label>
              <input
                type="number"
                min={1}
                max={400}
                value={calcGuaranteeM}
                onChange={(e) => setCalcGuaranteeM(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats text-sm font-bold"
              />
            </div>
            <div className="p-3 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono-stats">
              <div className="text-slate-500 font-sans">원 소속구단 수취 이적료</div>
              <div className="text-lg font-extrabold text-orange-600 dark:text-orange-400 mt-0.5">
                ${calculateMlbPostingFeeUsd(calcGuaranteeM).toLocaleString()}
              </div>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                주요 APB 포스팅 참가 구단 (30개 가상 구단 로고 지원)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'Los Angeles Monarchs',
                  'San Francisco Goldens',
                  'San Diego Navigators',
                  'New York Empires',
                  'New York Metros',
                  'Chicago Lakefront',
                  'Boston Harborers',
                  'Seattle Cascades',
                ].map((club) => (
                  <div
                    key={club}
                    className="flex items-center gap-1 px-1.5 py-1 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                  >
                    <MlbTeamLogo teamName={club} size="xs" />
                    <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                      {getMlbClubMeta(club).abbr}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
