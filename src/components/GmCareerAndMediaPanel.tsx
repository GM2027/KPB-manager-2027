import React, { useMemo, useState } from 'react';
import {
  Award,
  Briefcase,
  Building2,
  CheckCircle2,
  Crown,
  MessageSquareQuote,
  Mic2,
  RefreshCw,
  ShieldCheck,
  SkipForward,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { KBO_TEAMS } from '../data/kboTeams';
import { CareerSave, MediaInterviewTone } from '../types/kbo';
import {
  ensureGmCareerState,
  evaluateGmHallOfFameTitle,
  refreshUnemployedGmJobOffers,
  respondToGmExtensionOffer,
} from '../engine/gmCareerEngine';
import { acceptGmJobOffer } from '../engine/deepFranchise';
import { computeLiveOwnerEvaluationReport } from '../engine/franchiseSystems';
import { answerMediaInterview, skipMediaInterview } from '../engine/mediaInterviewEngine';
import { TeamLogo } from './TeamLogo';

interface GmCareerAndMediaPanelProps {
  career: CareerSave;
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
  onNotice?: (msg: string) => void;
}

const TONE_BADGE_CLASS: Record<MediaInterviewTone, string> = {
  자신감: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35',
  신중함: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/35',
  '책임 인정': 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/35',
  '선수단 보호': 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  '원론적 답변': 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/35',
};

export const GmCareerAndMediaPanel: React.FC<GmCareerAndMediaPanelProps> = ({
  career,
  onUpdateCareer,
  onNotice,
}) => {
  const [showArchive, setShowArchive] = useState(false);
  const [showInterviewArchive, setShowInterviewArchive] = useState(false);
  const [localMsg, setLocalMsg] = useState<string | null>(null);

  const gmProfile = useMemo(() => {
    const clone = structuredClone(career);
    return ensureGmCareerState(clone);
  }, [career]);

  const ownerReport = useMemo(() => computeLiveOwnerEvaluationReport(career), [career]);
  const hofStatus = useMemo(() => evaluateGmHallOfFameTitle(gmProfile), [gmProfile]);
  const pendingInterviews = career.pendingMediaInterviews ?? [];
  const interviewHistory = career.mediaInterviewHistory ?? [];
  const jobOffers = career.gmJobOffers ?? [];

  const totalDecided = gmProfile.careerWins + gmProfile.careerLosses;
  const careerWinPct = totalDecided > 0 ? (gmProfile.careerWins / totalDecided).toFixed(3).replace(/^0/, '') : '.000';

  const notify = (msg: string) => {
    setLocalMsg(msg);
    onNotice?.(msg);
  };

  const handleAnswerInterview = (interviewId: string, choiceId: string) => {
    try {
      const res = answerMediaInterview(career, interviewId, choiceId);
      onUpdateCareer(res.nextCareer, res.backupSnapshot);
      notify(`[언론 인터뷰 완료] ${res.resolved.triggerLabel} (${res.resolved.answeredTone}) · ${res.resolved.impactSummary}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : '인터뷰 처리 중 오류가 발생했습니다.');
    }
  };

  const handleSkipInterview = (interviewId: string) => {
    try {
      const res = skipMediaInterview(career, interviewId);
      onUpdateCareer(res.nextCareer, res.backupSnapshot);
      notify('해당 언론 인터뷰를 건너뛰었습니다.');
    } catch (err) {
      notify(err instanceof Error ? err.message : '인터뷰 건너뛰기 오류');
    }
  };

  const handleRespondExtension = (accept: boolean) => {
    try {
      const res = respondToGmExtensionOffer(career, accept);
      onUpdateCareer(res.nextCareer, res.backupSnapshot);
      notify(res.message);
    } catch (err) {
      notify(err instanceof Error ? err.message : '단장 계약 처리 오류');
    }
  };

  const handleAcceptJobOffer = (offerId: string, clubName: string, years: number) => {
    if (!window.confirm(`${clubName}의 ${years}년 단장 영입 제안을 최종 승인하고 이직하시겠습니까? 기존 리그·선수 기록은 모두 유지됩니다.`)) {
      return;
    }
    try {
      const res = acceptGmJobOffer(career, offerId);
      onUpdateCareer(res.nextCareer, res.backupSnapshot);
      notify(`${clubName} 신임 단장으로 공식 부임했습니다 (${years}년 계약).`);
    } catch (err) {
      notify(err instanceof Error ? err.message : '이직 처리 오류');
    }
  };

  const handleRefreshJobOffers = () => {
    try {
      const res = refreshUnemployedGmJobOffers(career);
      onUpdateCareer(res.nextCareer, res.backupSnapshot);
      notify(`타 구단 단장 영입 제안 ${res.offers.length}건을 수신했습니다.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : '영입 제안 조회 오류');
    }
  };

  return (
    <div className="space-y-4">
      {localMsg && (
        <div className="px-3.5 py-2.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 text-xs font-bold text-indigo-800 dark:text-indigo-200 flex items-center justify-between gap-2">
          <span>{localMsg}</span>
          <button
            type="button"
            onClick={() => setLocalMsg(null)}
            className="text-[11px] opacity-75 hover:opacity-100 cursor-pointer"
          >
            닫기
          </button>
        </div>
      )}

      {/* 1. 언론 인터뷰 / 기자회견 대기실 */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Mic2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              언론 인터뷰 · 공식 기자회견
            </h3>
            {pendingInterviews.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black font-mono-stats">
                대기 {pendingInterviews.length}건
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setShowInterviewArchive((v) => !v)}
            className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            {showInterviewArchive ? '인터뷰 아카이브 닫기' : `지난 인터뷰 기록 (${interviewHistory.length}건)`}
          </button>
        </div>

        {pendingInterviews.length === 0 ? (
          <div className="text-xs text-slate-500 dark:text-slate-400 py-2">
            현재 대기 중인 기자회견이 없습니다. 대형 FA 계약, 블록버스터 트레이드, 감독 교체, 주축 부상, 5연승·5연패, 포스트시즌·우승 등 주요 이벤트 발생 시 실제 기록을 반영한 인터뷰 요청이 도착합니다.
          </div>
        ) : (
          <div className="space-y-3">
            {pendingInterviews.map((iv) => (
              <div
                key={iv.id}
                className="p-3.5 rounded-xl border border-rose-500/35 bg-rose-50/40 dark:bg-rose-950/15 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black">
                      {iv.triggerLabel}
                    </span>
                    <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      {iv.reporterOutlet} · {iv.reporterName}
                    </span>
                    <span className="text-[10px] font-mono-stats text-slate-400">{iv.date}</span>
                  </div>
                  {iv.importance === 'minor' && (
                    <button
                      type="button"
                      onClick={() => handleSkipInterview(iv.id)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <SkipForward className="w-3 h-3" />
                      <span>건너뛰기</span>
                    </button>
                  )}
                </div>

                <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-slate-100 flex items-start gap-2">
                  <MessageSquareQuote className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <span>"{iv.question}"</span>
                </div>

                <div className="grid grid-cols-1 gap-1.5">
                  {iv.choices.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => handleAnswerInterview(iv.id, ch.id)}
                      className="text-left p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-500 dark:hover:border-indigo-400 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-black shrink-0 ${TONE_BADGE_CLASS[ch.tone]}`}
                        >
                          {ch.tone}
                        </span>
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-snug">
                          {ch.text}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 shrink-0">
                        답변 선택 →
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {showInterviewArchive && interviewHistory.length > 0 && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5 max-h-56 overflow-y-auto text-[11px]">
            {interviewHistory.slice(0, 15).map((h) => (
              <div
                key={h.id}
                className="p-2 rounded bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <span className="font-mono-stats text-slate-400 mr-1.5">{h.resolvedDate ?? h.date}</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{h.triggerLabel}</span>
                  {h.answeredTone && (
                    <span className="ml-1.5 px-1.5 py-px rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-bold">
                      {h.answeredTone}
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-slate-500 font-semibold">{h.impactSummary}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. 단장 커리어 · 계약 · 6축 평가 · 타 구단 영입 제안 · 명예의 전당 */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <Briefcase className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              {career.gmName} 단장 커리어 · 계약 · 명예의 전당
            </h3>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                gmProfile.employmentStatus === '무직'
                  ? 'bg-rose-600 text-white'
                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {gmProfile.employmentStatus === '무직' ? '무직 (FA 단장)' : `${KBO_TEAMS[career.playerTeamId].shortName} 재임중`}
            </span>
            {gmProfile.hallOfFameInducted && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/50 text-amber-700 dark:text-amber-300 text-[10px] font-black">
                <Crown className="w-3 h-3" />
                <span>단장 명예의 전당 헌액 ({gmProfile.hallOfFameSeason})</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRefreshJobOffers}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>타 구단 제안 확인</span>
            </button>
            <button
              type="button"
              onClick={() => setShowArchive((v) => !v)}
              className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              {showArchive ? '커리어 기록 닫기' : '재임 이력 · 시즌 아카이브'}
            </button>
          </div>
        </div>

        {/* KPI 카드 5종 */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] text-slate-500">계약 기간 (2~5년)</div>
            <div className="font-mono-stats font-black text-slate-900 dark:text-white mt-0.5">
              {gmProfile.contractStartSeason}~{gmProfile.contractEndSeason} ({gmProfile.contractYears}년)
            </div>
            <div className="text-[10px] text-slate-500">현 구단 {gmProfile.yearsInCurrentClub}년차</div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] text-slate-500">단장 통산 성적</div>
            <div className="font-mono-stats font-black text-slate-900 dark:text-white mt-0.5">
              {gmProfile.careerWins}승 {gmProfile.careerLosses}패 {gmProfile.careerDraws}무
            </div>
            <div className="text-[10px] font-mono-stats text-slate-500">
              승률 {careerWinPct} · {gmProfile.totalSeasonsManaged}시즌
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] text-slate-500">우승 · 가을야구</div>
            <div className="font-mono-stats font-black text-amber-600 dark:text-amber-400 mt-0.5">
              우승 {gmProfile.championships}회 · PS {gmProfile.postseasonAppearances}회
            </div>
            <div className="text-[10px] text-slate-500 truncate">{hofStatus.title}</div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] text-slate-500">단장 평판 · 언론 평가</div>
            <div className="font-mono-stats font-black text-indigo-600 dark:text-indigo-400 mt-0.5">
              평판 {gmProfile.reputation} / 언론 {gmProfile.mediaEvaluation}
            </div>
            <div className="text-[10px] text-slate-500">인터뷰 {gmProfile.interviewCount ?? 0}회 응대</div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] text-slate-500">명예의 전당 지수</div>
            <div className="font-mono-stats font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
              {hofStatus.score} / 100
            </div>
            <div className="text-[10px] text-slate-500">
              {hofStatus.inducted ? '헌액 기준 충족' : '우승 3회 또는 82점+ 헌액'}
            </div>
          </div>
        </div>

        {/* 6축 구단주 종합 평가 요약 */}
        <div className="p-3 rounded-lg bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-extrabold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-indigo-500" />
              <span>구단주 6대 평가 지표 (실시간 예상 {ownerReport.projectedGrade}등급 · {ownerReport.totalScore}점)</span>
            </span>
            <span className="text-[11px] font-bold text-slate-500">
              구단주 신뢰 {career.ownerEval?.ownerTrust ?? 70}/100
            </span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 font-mono-stats text-[11px]">
            <div className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[9px] font-sans text-slate-400">성적·목표</div>
              <div className="font-black">{ownerReport.performanceScore}/40</div>
            </div>
            <div className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[9px] font-sans text-slate-400">재정 건전성</div>
              <div className="font-black">{ownerReport.financeScore}/20</div>
            </div>
            <div className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[9px] font-sans text-slate-400">영입·트레이드</div>
              <div className="font-black text-indigo-600 dark:text-indigo-400">{ownerReport.acquisitionScore ?? 6}/10</div>
            </div>
            <div className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[9px] font-sans text-slate-400">유망주 육성</div>
              <div className="font-black">{ownerReport.developmentScore}/15</div>
            </div>
            <div className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[9px] font-sans text-slate-400">팬 여론</div>
              <div className="font-black">{ownerReport.fanScore}/15</div>
            </div>
            <div className="px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-[9px] font-sans text-slate-400">기강·리더십</div>
              <div className="font-black">{ownerReport.leadershipScore}/10</div>
            </div>
          </div>
        </div>

        {/* 구단주 계약 연장 / 재계약 제안 (반드시 사용자 승인 후 확정) */}
        {gmProfile.pendingExtensionOffer && !gmProfile.pendingExtensionOffer.responded && (
          <div className="p-3.5 rounded-xl border border-emerald-500/50 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-2 text-xs">
            <div className="flex items-center gap-1.5 font-black text-emerald-800 dark:text-emerald-200">
              <ShieldCheck className="w-4 h-4" />
              <span>
                구단주 단장 {gmProfile.pendingExtensionOffer.offerType} 공식 제안 (
                {gmProfile.pendingExtensionOffer.contractYears}년 · 예산 {gmProfile.pendingExtensionOffer.budgetBillion}억)
              </span>
            </div>
            <p className="text-emerald-900/90 dark:text-emerald-100/90 leading-snug">
              {gmProfile.pendingExtensionOffer.message}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleRespondExtension(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{gmProfile.pendingExtensionOffer.contractYears}년 {gmProfile.pendingExtensionOffer.offerType} 승인 확정</span>
              </button>
              <button
                type="button"
                onClick={() => handleRespondExtension(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                거절 / FA 단장 시장 탐색
              </button>
            </div>
          </div>
        )}

        {/* 타 구단 단장 영입 제안 (경질 후 무직 상태 포함 · 사용자 승인 필수) */}
        {jobOffers.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-black text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-amber-500" />
              <span>타 구단 단장 영입 제안 ({jobOffers.length}개 구단 · 이직 시 기존 세계관·기록 100% 유지)</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
              {jobOffers.map((offer) => {
                const clubName = KBO_TEAMS[offer.teamId]?.name ?? offer.teamId;
                return (
                  <div
                    key={offer.id}
                    className="p-3 rounded-xl border border-amber-500/40 bg-amber-50/40 dark:bg-amber-950/20 space-y-2 flex flex-col justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamLogo teamId={offer.teamId} size="sm" />
                          <span className="font-black text-slate-900 dark:text-white truncate">{clubName}</span>
                        </div>
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 font-mono-stats text-[10px] font-black shrink-0">
                          {offer.contractYears}년 계약
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-600 dark:text-slate-300 font-mono-stats">
                        <div>운영 예산: <strong>{offer.budgetBillion}억</strong></div>
                        <div>현재 전력: <strong>OVR {offer.currentPowerOvr ?? 72}</strong></div>
                        <div>구단주 성향: <strong className="font-sans">{offer.ownerPersonality ?? '균형형'}</strong></div>
                        <div>직전 순위: <strong>{offer.prevSeasonRank ? `${offer.prevSeasonRank}위` : '-'}</strong></div>
                      </div>
                      <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">
                        목표: {offer.targetRankLabel}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                        {offer.pitchMessage}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAcceptJobOffer(offer.id, clubName, offer.contractYears)}
                      className="w-full py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-black text-[11px] cursor-pointer"
                    >
                      이직 최종 승인 ({clubName} 취임)
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 재임 이력 & 시즌 아카이브 */}
        {showArchive && (
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
            <div className="space-y-1.5">
              <div className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-amber-500" />
                <span>구단별 단장 재임 이력</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {gmProfile.stints.map((st, i) => (
                  <div
                    key={`${st.teamId}-${st.startSeason}-${i}`}
                    className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <TeamLogo teamId={st.teamId} size="xs" />
                      <div className="min-w-0">
                        <div className="font-bold truncate">{st.teamName}</div>
                        <div className="text-[10px] font-mono-stats text-slate-500">
                          {st.startSeason}~{st.endSeason ?? '현재'} · {st.wins}승 {st.losses}패 · 우승 {st.championships}회
                        </div>
                      </div>
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-bold shrink-0">
                      {st.finalStatus}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {gmProfile.seasonArchive.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                  <span>시즌별 단장 성적표</span>
                </div>
                <div className="overflow-x-auto max-h-48 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                  <table className="w-full text-[11px] font-mono-stats text-left">
                    <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800 sticky top-0">
                      <tr>
                        <th className="py-1.5 px-2">시즌</th>
                        <th className="py-1.5 px-2">구단</th>
                        <th className="py-1.5 px-2">순위</th>
                        <th className="py-1.5 px-2">승-패-무</th>
                        <th className="py-1.5 px-2">평가</th>
                        <th className="py-1.5 px-2">영입점수</th>
                        <th className="py-1.5 px-2">판정</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {gmProfile.seasonArchive.map((row) => (
                        <tr key={`${row.season}-${row.teamId}`}>
                          <td className="py-1.5 px-2 font-bold">{row.season}</td>
                          <td className="py-1.5 px-2 font-sans">{KBO_TEAMS[row.teamId]?.shortName ?? row.teamId}</td>
                          <td className="py-1.5 px-2 font-bold">
                            {row.rank}위{row.champion ? ' 🏆' : ''}
                          </td>
                          <td className="py-1.5 px-2">{row.wins}-{row.losses}-{row.draws}</td>
                          <td className="py-1.5 px-2 font-bold">{row.ownerGrade} ({row.totalScore})</td>
                          <td className="py-1.5 px-2">{row.acquisitionScore}/10</td>
                          <td className="py-1.5 px-2 font-sans text-slate-600 dark:text-slate-300">{row.verdict}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
