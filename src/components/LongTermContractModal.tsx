import React, { useMemo, useState } from 'react';
import { CheckCircle2, FileSignature, ShieldAlert, Sparkles, X } from 'lucide-react';
import { CareerSave, ContractIncentiveConditionCode, Player } from '../types/kbo';
import {
  buildYearlySalarySchedule,
  computePlayerContractPreference,
  computeRequiredNonFaContractTargets,
  ContractOptionType,
  ContractSalaryStructure,
  evaluateLongTermNegotiationStep,
  INCENTIVE_CONDITION_CATALOG,
  previewLongTermContractCapImpact,
  signStructuredLongTermContract,
  StructuredLongTermProposal,
} from '../engine/longTermContractEngine';
import { getScoutedRatingDisplay } from '../engine/scoutingFogEngine';

interface LongTermContractModalProps {
  career: CareerSave;
  player: Player;
  fogOfWarScouting?: boolean;
  onClose: () => void;
  onSigned: (nextCareer: CareerSave, backupSnapshot: CareerSave, summary: string) => void;
}

export const LongTermContractModal: React.FC<LongTermContractModalProps> = ({
  career,
  player,
  fogOfWarScouting = false,
  onClose,
  onSigned,
}) => {
  const isFa = player.rosterTier === 'FA' || player.contract?.status === 'FA';
  const scoutView = useMemo(
    () => getScoutedRatingDisplay(career, player, fogOfWarScouting),
    [career, player, fogOfWarScouting]
  );
  const pref = useMemo(() => computePlayerContractPreference(career, player), [career, player]);
  const maxAllowedYears = Math.max(2, Math.min(8, pref.maxRealisticYears ?? 8));
  const initialYears = Math.min(maxAllowedYears, isFa ? (pref.faFairYears ?? pref.preferredMinYears) : pref.preferredMinYears);
  const initialTotalTarget = isFa
    ? (pref.faFairTotalBillion ?? pref.estimatedMarketAavBillion * initialYears)
    : computeRequiredNonFaContractTargets(pref, initialYears).targetBaseTotal;

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [years, setYears] = useState<number>(initialYears);
  const [totalBaseSalary, setTotalBaseSalary] = useState<number>(
    Number(Math.max(2, initialTotalTarget * (isFa ? 0.66 : 0.96)).toFixed(1))
  );
  const [signingBonus, setSigningBonus] = useState<number>(
    isFa ? Number((initialTotalTarget * 0.28).toFixed(1)) : 0
  );
  const [salaryStructure, setSalaryStructure] = useState<ContractSalaryStructure>(
    pref.earlyExtensionEligible ? '백로드' : '균등'
  );
  const [incentiveTotal, setIncentiveTotal] = useState<number>(
    Number(Math.max(0.5, isFa ? initialTotalTarget * 0.06 : pref.estimatedMarketAavBillion * 0.4).toFixed(1))
  );
  const [incentiveCode, setIncentiveCode] = useState<ContractIncentiveConditionCode>(
    player.role === '투수' ? 'IP_140' : 'PA_450'
  );
  const [optionType, setOptionType] = useState<ContractOptionType>(
    pref.earlyExtensionEligible ? '구단옵션' : player.age >= 32 ? '선수옵션' : '상호옵션'
  );
  const [optionSalary, setOptionSalary] = useState<number>(
    Number(Math.max(1.0, pref.estimatedMarketAavBillion * 1.05).toFixed(1))
  );
  const [optionBuyout, setOptionBuyout] = useState<number>(
    Number(Math.max(0.5, pref.estimatedMarketAavBillion * 0.18).toFixed(1))
  );
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const salariesByYear = useMemo(
    () => buildYearlySalarySchedule(years, totalBaseSalary, salaryStructure),
    [years, totalBaseSalary, salaryStructure]
  );

  const proposal: StructuredLongTermProposal = useMemo(
    () => ({
      years,
      signingBonusBillion: isFa ? signingBonus : 0,
      salaryStructure,
      annualSalariesByYear: salariesByYear,
      incentiveTotalBillion: incentiveTotal,
      incentiveConditionCode: incentiveTotal > 0 ? incentiveCode : undefined,
      optionType,
      optionYearSalaryBillion: optionType !== '없음' ? optionSalary : 0,
      optionBuyoutBillion: optionType !== '없음' ? optionBuyout : 0,
    }),
    [years, isFa, signingBonus, salaryStructure, salariesByYear, incentiveTotal, incentiveCode, optionType, optionSalary, optionBuyout]
  );

  const capPreview = useMemo(
    () => previewLongTermContractCapImpact(career, career.playerTeamId, player, proposal),
    [career, player, proposal]
  );

  const feedback = useMemo(
    () => evaluateLongTermNegotiationStep(career, player, proposal, step),
    [career, player, proposal, step]
  );

  const eligibleConditions = useMemo(
    () => INCENTIVE_CONDITION_CATALOG.filter((c) => c.role === '공통' || c.role === player.role),
    [player.role]
  );

  const nonFaTargetForYears = useMemo(
    () => (isFa ? null : computeRequiredNonFaContractTargets(pref, years)),
    [isFa, pref, years]
  );

  const handleApplyCounter = () => {
    if (!feedback.counterSuggestion) return;
    const c = feedback.counterSuggestion;
    const nextYears = Math.max(2, Math.min(maxAllowedYears, c.years));
    setYears(nextYears);
    if (isFa) {
      setSigningBonus(Number((c.totalGuaranteedBillion * 0.28).toFixed(1)));
      setTotalBaseSalary(Number((c.totalGuaranteedBillion * 0.72).toFixed(1)));
    } else {
      setSigningBonus(0);
      setTotalBaseSalary(Number(c.totalGuaranteedBillion.toFixed(1)));
    }
    // 기존에 높게 입력했던 인센티브·옵션 때문에 선수 제안 반영 직후 다시 거절되는 현상 방지
    const safeIncentiveCap = Number(Math.max(0.5, c.totalGuaranteedBillion * 0.12).toFixed(1));
    setIncentiveTotal((prev) => Number(Math.min(prev, safeIncentiveCap).toFixed(1)));
    setOptionType(c.recommendedOptionType);
    if (c.recommendedOptionType !== '없음') {
      const counterAav = c.totalGuaranteedBillion / Math.max(1, nextYears);
      setOptionSalary(Number(Math.max(1.0, counterAav * 1.05).toFixed(1)));
      setOptionBuyout(Number(Math.max(0.5, counterAav * 0.2).toFixed(1)));
    }
    setErrMsg(null);
  };

  const handleFinalizeSign = () => {
    try {
      const res = signStructuredLongTermContract(career, player.id, proposal);
      onSigned(res.nextCareer, res.backupSnapshot, res.summary);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : '장기계약 체결 오류');
    }
  };

  return (
    <div className="ui-popup fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden my-auto">
        <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileSignature className="w-4 h-4 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-black truncate">
                {player.name} ({player.position} · 만 {player.age}세 · OVR {scoutView.ovrText}/{scoutView.potText}) 장기계약 협상
              </div>
              <div className="text-[11px] text-slate-300">
                {isFa
                  ? pref.isOwnFormerFa
                    ? '원소속 FA 재계약 (장기 협상)'
                    : pref.isReleasedFreeAgent
                    ? '방출 자유계약 이적 협상'
                    : '외부 FA 이적 계약 (보상·외부 2명 한도 적용)'
                  : pref.earlyExtensionEligible
                  ? '유망주 조기 다년계약'
                  : '비FA 다년 연장계약'}{' '}
                · 3단계 협상 & 샐러리캡 시뮬레이션
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3-Step Indicator */}
        <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 text-[11px] font-bold">
          {([
            [1, '1단계 · 조건 설계'],
            [2, '2단계 · 선수 측 협상'],
            [3, '3단계 · 재정·샐러리캡 최종 승인'],
          ] as const).map(([s, label]) => (
            <button
              key={s}
              type="button"
              onClick={() => setStep(s)}
              className={`px-2.5 py-1 rounded-md cursor-pointer ${
                step === s
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
          {/* 선수 선호도 프로필 */}
          <div className="p-3 rounded-xl border border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-950/20 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-indigo-900 dark:text-indigo-200">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                <span>선수 계약 성향 ({pref.termPreference} · 보장금 중시도 {pref.guaranteePreference}%)</span>
              </span>
              <span className="font-mono-stats text-[11px]">
                {isFa && pref.faFairTotalBillion
                  ? `FA 적정 기준 ${pref.faFairYears}년 ${pref.faFairTotalBillion.toFixed(1)}억 (AAV ${pref.estimatedMarketAavBillion.toFixed(1)}억)`
                  : nonFaTargetForYears
                  ? `${years}년 기준 예상 보장 ${nonFaTargetForYears.targetBaseTotal.toFixed(1)}억 (최소 ${nonFaTargetForYears.minGuaranteedBaseTotal.toFixed(1)}억 · FA까지 ${pref.yearsUntilFa}시즌)`
                  : `시장 추정 AAV ${pref.estimatedMarketAavBillion.toFixed(1)}억 · FA까지 ${pref.yearsUntilFa}시즌`}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">{pref.preferenceSummary}</p>
          </div>

          {/* KBO FA 규정 · 보상 · 외부 FA 2명 한도 안내 */}
          {isFa && (
            <div className={`p-3 rounded-xl border space-y-1 text-[11px] ${
              !pref.isOwnFormerFa && !pref.isReleasedFreeAgent && ((pref.externalFaSignedCount ?? 0) >= (pref.externalFaLimit ?? 2) || Boolean(career.pendingFaProtection))
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200'
            }`}>
              <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                <span>
                  {pref.isOwnFormerFa
                    ? '원소속팀 FA 재계약 — 보상 없음 · 외부 FA 한도 미차감'
                    : pref.isReleasedFreeAgent
                    ? '방출 자유계약 — 보상 없음 · 외부 FA 한도 미차감'
                    : `외부 FA ${pref.faGrade ?? 'B'}등급 공식 규정 적용`}
                </span>
                {!pref.isOwnFormerFa && !pref.isReleasedFreeAgent && (
                  <span className="font-mono-stats">
                    외부 FA 영입 현황: {pref.externalFaSignedCount ?? 0} / {pref.externalFaLimit ?? 2}명
                  </span>
                )}
              </div>
              {pref.faCompensationRule && (
                <div className="text-[11px] opacity-90">보상 규정: {pref.faCompensationRule}</div>
              )}
            </div>
          )}

          {errMsg && (
            <div className="p-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 font-bold">
              {errMsg}
            </div>
          )}

          {/* Step 1 & 2: 계약 조건 입력 */}
          {step <= 2 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold mb-1">계약 기간 ({years}년 · 최대 {maxAllowedYears}년)</label>
                <input
                  type="range"
                  min={2}
                  max={maxAllowedYears}
                  value={Math.min(years, maxAllowedYears)}
                  onChange={(e) => setYears(Number(e.target.value))}
                  className="w-full"
                />
                <div className="flex justify-between text-[10px] text-slate-400 font-mono-stats">
                  <span>2년</span>
                  {maxAllowedYears >= 4 && <span>{Math.round((2 + maxAllowedYears) / 2)}년</span>}
                  <span>최대 {maxAllowedYears}년</span>
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">연도별 연봉 구조</label>
                <div className="grid grid-cols-3 gap-1">
                  {(['균등', '프론트로드', '백로드'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSalaryStructure(st)}
                      className={`py-1.5 rounded border text-[11px] font-bold cursor-pointer ${
                        salaryStructure === st
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">총 연봉 합계 (억 원)</label>
                <input
                  type="number"
                  step={0.5}
                  min={1}
                  max={250}
                  value={totalBaseSalary}
                  onChange={(e) => setTotalBaseSalary(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats font-bold"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">
                  계약금 (억 원){!isFa ? ' · 비FA는 0원 고정' : ''}
                </label>
                <input
                  type="number"
                  step={0.5}
                  min={0}
                  max={120}
                  disabled={!isFa}
                  value={isFa ? signingBonus : 0}
                  onChange={(e) => setSigningBonus(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50 font-mono-stats font-bold"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">성과 인센티브 총액 (억 원 · 달성 시만 지급)</label>
                <input
                  type="number"
                  step={0.5}
                  min={0}
                  max={40}
                  value={incentiveTotal}
                  onChange={(e) => setIncentiveTotal(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats font-bold"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">인센티브 실제 달성 조건</label>
                <select
                  value={incentiveCode}
                  onChange={(e) => setIncentiveCode(e.target.value as ContractIncentiveConditionCode)}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
                >
                  {eligibleConditions.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold mb-1">계약 옵션 조항</label>
                <select
                  value={optionType}
                  onChange={(e) => setOptionType(e.target.value as ContractOptionType)}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
                >
                  <option value="없음">옵션 없음</option>
                  <option value="구단옵션">구단 옵션 (+1년)</option>
                  <option value="선수옵션">선수 옵션 (+1년)</option>
                  <option value="상호옵션">상호 옵션 (+1년)</option>
                </select>
              </div>

              {optionType !== '없음' && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold mb-1">옵션 연봉 (억)</label>
                    <input
                      type="number"
                      step={0.5}
                      min={0.5}
                      max={40}
                      value={optionSalary}
                      onChange={(e) => setOptionSalary(Math.max(0.5, Number(e.target.value) || 0.5))}
                      className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">미행사 바이아웃 (억)</label>
                    <input
                      type="number"
                      step={0.2}
                      min={0}
                      max={15}
                      value={optionBuyout}
                      onChange={(e) => setOptionBuyout(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats font-bold"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 2 & 3: 선수 측 협상 반응 */}
          {step >= 2 && (
            <div
              className={`p-3.5 rounded-xl border space-y-2 ${
                feedback.accepted
                  ? 'border-emerald-500/45 bg-emerald-50/60 dark:bg-emerald-950/25'
                  : 'border-amber-500/45 bg-amber-50/60 dark:bg-amber-950/25'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-black">
                <span>
                  {feedback.accepted ? '✅ 선수 측 합의 의사 확인' : '⚠️ 선수 측 조건 조정 요청'}
                </span>
                <span className="font-mono-stats">합의 지수 {feedback.acceptanceScore}/100</span>
              </div>
              <p className="text-[11px] leading-snug">{feedback.playerResponse}</p>
              {!feedback.accepted && feedback.counterSuggestion && (
                <button
                  type="button"
                  onClick={handleApplyCounter}
                  className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer"
                >
                  선수 제안 반영 ({feedback.counterSuggestion.years}년 · 보장 {feedback.counterSuggestion.totalGuaranteedBillion}억 · {feedback.counterSuggestion.recommendedOptionType})
                </button>
              )}
            </div>
          )}

          {/* 연도별 지급액 · 샐러리캡 반영액 · 미래 재정 부담 미리보기 */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-black text-slate-800 dark:text-slate-200">
                연도별 지급액 · 샐러리캡 반영 · 미래 재정 부담
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                  capPreview.capRiskLevel === '초과위험'
                    ? 'bg-rose-600 text-white'
                    : capPreview.capRiskLevel === '주의'
                    ? 'bg-amber-500 text-white'
                    : 'bg-emerald-600 text-white'
                }`}
              >
                샐러리캡 {capPreview.capRiskLevel}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 font-mono-stats text-[11px]">
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="font-sans text-[10px] text-slate-500">총 보장 금액</div>
                <div className="font-black text-slate-900 dark:text-white">{capPreview.totalGuaranteedBillion.toFixed(1)}억</div>
              </div>
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="font-sans text-[10px] text-slate-500">최대 총액(인센티브·옵션 포함)</div>
                <div className="font-black text-indigo-600 dark:text-indigo-400">{capPreview.maxPotentialTotalBillion.toFixed(1)}억</div>
              </div>
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="font-sans text-[10px] text-slate-500">연평균 보장(AAV)</div>
                <div className="font-black">{capPreview.aavGuaranteedBillion.toFixed(2)}억</div>
              </div>
            </div>
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-[11px] font-mono-stats text-right">
                <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-1.5 px-2 text-left">시즌</th>
                    <th className="py-1.5 px-2">연봉</th>
                    <th className="py-1.5 px-2">계약금 분배</th>
                    <th className="py-1.5 px-2">캡 반영액</th>
                    <th className="py-1.5 px-2">예상 구단 페이롤</th>
                    <th className="py-1.5 px-2">상한 초과</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {capPreview.yearlySchedule.map((row) => (
                    <tr key={row.season}>
                      <td className="py-1 px-2 text-left font-bold">{row.season}</td>
                      <td className="py-1 px-2">{row.baseSalaryBillion.toFixed(2)}억</td>
                      <td className="py-1 px-2">{row.signingBonusProratedBillion.toFixed(2)}억</td>
                      <td className="py-1 px-2 font-bold text-indigo-700 dark:text-indigo-300">{row.capHitBillion.toFixed(2)}억</td>
                      <td className="py-1 px-2">{row.projectedTeamPayrollBillion.toFixed(1)} / {row.capLimitBillion}억</td>
                      <td className={`py-1 px-2 font-bold ${row.projectedOverCapBillion > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                        {row.projectedOverCapBillion > 0 ? `+${row.projectedOverCapBillion.toFixed(1)}억` : '여유'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
              {capPreview.capRiskLevel === '초과위험' && <ShieldAlert className="w-3.5 h-3.5 text-rose-500 shrink-0" />}
              <span>{capPreview.summaryNote}</span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
          >
            취소
          </button>
          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
              >
                ← 이전 단계
              </button>
            )}
            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-black cursor-pointer"
              >
                {step === 1 ? '선수 측에 조건 제시 (2단계) →' : '최종 재정 검토 (3단계) →'}
              </button>
            ) : (
              <button
                type="button"
                disabled={!feedback.accepted}
                onClick={handleFinalizeSign}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed text-white font-black cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>장기계약 최종 승인 체결</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
