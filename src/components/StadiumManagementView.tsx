import { cloneCareerState } from '../engine/cloneCareerState';
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Building2,
  CheckCircle2,
  Coins,
  Compass,
  Edit3,
  Hammer,
  HardHat,
  History,
  Info,
  Landmark,
  ShieldCheck,
  Sparkles,
  Ticket,
  Users,
  Wrench,
} from 'lucide-react';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import {
  computeParkFactorsFromSpec,
  findStadiumDesignById,
  getTeamStadiumDesigns,
  STADIUM_EXPANSION_CATALOG,
  STADIUM_FACILITY_CATALOG,
  TICKET_SEAT_TIERS,
} from '../data/stadiumCatalog';
import {
  calculateNewStadiumEconomics,
  computeSeatTierBreakdown,
  confirmAndStartNewStadiumConstruction,
  ensureStadiumSystemInPlace,
  getExpansionProjectAvailability,
  getFacilityActionQuote,
  getStadiumEffectiveCapacity,
  getStadiumFacilityEffects,
  getTeamStadium,
  previewTicketPricingImpact,
  requestNewStadiumMunicipalReview,
  requestNewStadiumOwnerApproval,
  saveNewStadiumDraft,
  startStadiumExpansionProject,
  startStadiumFacilityAction,
  sumStadiumExpense,
  sumStadiumRevenue,
  TICKET_CONTEXT_MULTIPLIER_BOUNDS,
  updateNewStadiumFundingPlan,
  updateTeamTicketPricing,
} from '../engine/stadiumManagementEngine';
import {
  CareerSave,
  NewStadiumCustomSpec,
  NewStadiumWorkflowStep,
  StadiumEntity,
  StadiumExpansionProjectId,
  StadiumFacilityKey,
  StadiumSubTab,
  StadiumTurfType,
  StadiumType,
  TeamId,
  TicketDayContext,
  TicketPricingConfig,
  TicketSeatTierKey,
} from '../types/kbo';
import { StadiumImage } from './StadiumImage';
import { TeamLogo } from './TeamLogo';
import { setActiveCustomTeamNames, TEAM_NAME_LIMITS } from '../utils/customTeamNameRegistry';
import { getActiveRosterPatch } from '../storage/rosterPatchStorage';
import { extractPatchTeamNameMap } from '../engine/rosterPatchEngine';
import { syncTeamStadiumNameInCareerInPlace } from '../engine/editorEngine';

interface StadiumManagementViewProps {
  career: CareerSave;
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const SUB_TABS: {
  id: StadiumSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'info', label: '구장 정보', icon: Info },
  { id: 'attendance', label: '관중 현황', icon: Users },
  { id: 'tickets', label: '입장권 관리', icon: Ticket },
  { id: 'finance', label: '스타디움 재정', icon: Coins },
  { id: 'facilities', label: '시설 관리', icon: Wrench },
  { id: 'expansion', label: '증축 · 리모델링', icon: Hammer },
  { id: 'construction', label: '신구장 건설', icon: HardHat },
  { id: 'history', label: '구장 역사', icon: History },
];

const WORKFLOW_STEPS_12: { key: NewStadiumWorkflowStep; no: number; label: string }[] = [
  { key: 'PROPOSAL', no: 1, label: '건설 제안' },
  { key: 'DESIGN', no: 2, label: '디자인 선택' },
  { key: 'CUSTOMIZE', no: 3, label: '세부 설정' },
  { key: 'FINANCIAL_REVIEW', no: 4, label: '사업비 검토' },
  { key: 'OWNER_APPROVAL', no: 5, label: '구단주 승인' },
  { key: 'MUNICIPAL_REVIEW', no: 6, label: '지자체 협의' },
  { key: 'FUNDING_PLAN', no: 7, label: '자금 조달' },
  { key: 'FINAL_CONFIRM', no: 8, label: '최종 승인' },
  { key: 'GROUNDBREAKING', no: 9, label: '착공' },
  { key: 'UNDER_CONSTRUCTION', no: 10, label: '공사 진행' },
  { key: 'SAFETY_INSPECTION', no: 11, label: '안전 점검' },
  { key: 'OPENED', no: 12, label: '신구장 개장' },
];

const DAY_CONTEXTS: TicketDayContext[] = ['평일', '주말', '특별경기', '포스트시즌'];

function fmtB(val: number): string {
  return `${val.toFixed(1)}억`;
}

function ParkFactorBar({ label, value }: { label: string; value: number }) {
  const diff = value - 100;
  const pct = Math.max(5, Math.min(95, 50 + diff * 3.1));
  const color =
    value >= 104
      ? 'bg-rose-500'
      : value <= 96
        ? 'bg-sky-500'
        : 'bg-emerald-500';
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-600 dark:text-slate-300">{label}</span>
        <span
          className={`font-mono-stats font-bold ${
            value >= 104
              ? 'text-rose-600 dark:text-rose-400'
              : value <= 96
                ? 'text-sky-600 dark:text-sky-400'
                : 'text-emerald-600 dark:text-emerald-400'
          }`}
        >
          {value} {diff > 0 ? `(+${diff})` : diff < 0 ? `(${diff})` : '(평균)'}
        </span>
      </div>
      <div className="relative h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
        <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-400/70 z-10" />
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

const StadiumManagementViewInner: React.FC<StadiumManagementViewProps> = ({
  career,
  onUpdateCareer,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<StadiumSubTab>('info');
  const [inspectTeamId, setInspectTeamId] = useState<TeamId>(career.playerTeamId);
  const [previewDayContext, setPreviewDayContext] = useState<TicketDayContext>('주말');
  const [editingStadiumName, setEditingStadiumName] = useState(false);
  const [stadiumNameDraft, setStadiumNameDraft] = useState('');

  // Ensure stadium system is hydrated for read-only rendering without mutating prop directly
  const stadiumSys = useMemo(() => {
    if (career.stadiumSystem) return career.stadiumSystem;
    const temp = cloneCareerState(career);
    return ensureStadiumSystemInPlace(temp);
  }, [career]);

  const playerTeamId = career.playerTeamId;
  const playerTeam = KBO_TEAMS[playerTeamId];
  const playerOps = stadiumSys.teamOps[playerTeamId];
  const playerStadium = stadiumSys.stadiums[playerOps.currentStadiumId] ?? getTeamStadium(career, playerTeamId);
  const effectiveCapacity = getStadiumEffectiveCapacity(playerStadium);
  const facilityEffects = useMemo(
    () => getStadiumFacilityEffects(career, playerTeamId),
    [career, playerTeamId]
  );

  // Local draft state for ticket prices (live preview BEFORE applying!)
  const [draftPricing, setDraftPricing] = useState<TicketPricingConfig>(() => ({
    basePricesKrw: { ...playerOps.pricing.basePricesKrw },
    contextMultipliers: { ...playerOps.pricing.contextMultipliers },
    seatShares: { ...playerOps.pricing.seatShares },
  }));

  // Sync draftPricing when career team or saved pricing changes
  React.useEffect(() => {
    setDraftPricing({
      basePricesKrw: { ...playerOps.pricing.basePricesKrw },
      contextMultipliers: { ...playerOps.pricing.contextMultipliers },
      seatShares: { ...playerOps.pricing.seatShares },
    });
  }, [playerOps.pricing, playerTeamId]);

  const ticketPreview = useMemo(
    () => previewTicketPricingImpact(career, playerTeamId, draftPricing, previewDayContext),
    [career, playerTeamId, draftPricing, previewDayContext]
  );

  // Fence customizer inputs for fence_reconfigure expansion
  const [customFence, setCustomFence] = useState({
    leftM: playerStadium.dimensions.leftM,
    centerM: playerStadium.dimensions.centerM,
    rightM: playerStadium.dimensions.rightM,
    fenceHeightM: playerStadium.dimensions.fenceHeightM,
  });

  // New stadium draft spec local form state (separate from final confirm!)
  const teamDesigns = useMemo(() => getTeamStadiumDesigns(playerTeamId), [playerTeamId]);
  const activeNewProj = playerOps.activeNewStadiumProject;
  const draftNewProj = playerOps.draftNewStadiumProject;

  const [selectedDesignId, setSelectedDesignId] = useState<string>(
    () => draftNewProj?.spec.designId ?? teamDesigns[0]?.designId ?? ''
  );
  const [customSpec, setCustomSpec] = useState<NewStadiumCustomSpec>(() => {
    if (draftNewProj?.spec) return structuredClone(draftNewProj.spec);
    const d = teamDesigns[0];
    return {
      stadiumName: d?.name ?? `${playerTeam.shortName} 뉴 파크`,
      maxCapacity: d?.baseCapacity ?? 26000,
      stadiumType: d?.stadiumType ?? '개방형',
      dimensions: d ? { ...d.defaultDimensions } : { leftM: 99, leftCenterM: 115, centerM: 122, rightCenterM: 115, rightM: 99, fenceHeightM: 3.2 },
      turfType: d?.defaultTurf ?? '천연잔디',
      premiumSeatRatioPct: 15,
      skyboxCount: 24,
      playerFacilityGrade: 90,
      fanAmenityGrade: 92,
      designId: d?.designId ?? '',
      namingRightsSponsor: `${playerTeam.shortName} 파트너스`,
      namingRightsAnnualBillion: 4.5,
    };
  });
  const [clubCashInput, setClubCashInput] = useState<number>(
    () => draftNewProj?.fundingPlan.clubCashBillion ?? 8
  );
  const [loanYearsInput, setLoanYearsInput] = useState<number>(
    () => draftNewProj?.fundingPlan.loanYears ?? 15
  );

  React.useEffect(() => {
    setInspectTeamId(playerTeamId);
  }, [career.careerId, playerTeamId]);

  React.useEffect(() => {
    setCustomFence({
      leftM: playerStadium.dimensions.leftM,
      centerM: playerStadium.dimensions.centerM,
      rightM: playerStadium.dimensions.rightM,
      fenceHeightM: playerStadium.dimensions.fenceHeightM,
    });
    setSelectedHistoryStadiumId(playerStadium.stadiumId);
  }, [
    playerStadium.stadiumId,
    playerStadium.dimensions.leftM,
    playerStadium.dimensions.centerM,
    playerStadium.dimensions.rightM,
    playerStadium.dimensions.fenceHeightM,
  ]);

  React.useEffect(() => {
    if (draftNewProj?.spec) {
      setSelectedDesignId(draftNewProj.spec.designId);
      setCustomSpec(structuredClone(draftNewProj.spec));
      setClubCashInput(draftNewProj.fundingPlan.clubCashBillion);
      setLoanYearsInput(draftNewProj.fundingPlan.loanYears);
    } else if (teamDesigns[0]) {
      const d = teamDesigns[0];
      setSelectedDesignId(d.designId);
      setCustomSpec({
        stadiumName: d.name,
        maxCapacity: d.baseCapacity,
        stadiumType: d.stadiumType,
        dimensions: { ...d.defaultDimensions },
        turfType: d.defaultTurf,
        premiumSeatRatioPct: 15,
        skyboxCount: 24,
        playerFacilityGrade: 90,
        fanAmenityGrade: 92,
        designId: d.designId,
        namingRightsSponsor: `${playerTeam.shortName} 파트너스`,
        namingRightsAnnualBillion: 4.5,
      });
    }
  }, [draftNewProj, career.careerId, playerTeamId, teamDesigns, playerTeam.shortName]);

  const liveNewEcon = useMemo(
    () => calculateNewStadiumEconomics(playerTeamId, customSpec),
    [playerTeamId, customSpec]
  );

  const selectedDesign = useMemo(
    () => findStadiumDesignById(selectedDesignId) ?? teamDesigns[0],
    [selectedDesignId, teamDesigns]
  );

  const isSpecDirty = useMemo(() => {
    if (!draftNewProj) return false;
    const saved = draftNewProj.spec;
    const cur = liveNewEcon.sanitizedSpec;
    return (
      saved.designId !== cur.designId ||
      saved.stadiumName !== cur.stadiumName ||
      saved.maxCapacity !== cur.maxCapacity ||
      saved.stadiumType !== cur.stadiumType ||
      saved.turfType !== cur.turfType ||
      saved.premiumSeatRatioPct !== cur.premiumSeatRatioPct ||
      saved.skyboxCount !== cur.skyboxCount ||
      saved.playerFacilityGrade !== cur.playerFacilityGrade ||
      saved.fanAmenityGrade !== cur.fanAmenityGrade ||
      (saved.namingRightsSponsor ?? '') !== (cur.namingRightsSponsor ?? '') ||
      saved.namingRightsAnnualBillion !== cur.namingRightsAnnualBillion ||
      saved.dimensions.leftM !== cur.dimensions.leftM ||
      saved.dimensions.leftCenterM !== cur.dimensions.leftCenterM ||
      saved.dimensions.centerM !== cur.dimensions.centerM ||
      saved.dimensions.rightCenterM !== cur.dimensions.rightCenterM ||
      saved.dimensions.rightM !== cur.dimensions.rightM ||
      saved.dimensions.fenceHeightM !== cur.dimensions.fenceHeightM
    );
  }, [draftNewProj, liveNewEcon.sanitizedSpec]);

  const maxSliderCash = useMemo(() => {
    if (!draftNewProj) return 0;
    const availCash = Math.max(0, career.finances.cashBalanceBillion ?? 0);
    const clubRequired = Math.max(
      0,
      draftNewProj.totalCostBillion - draftNewProj.fundingPlan.municipalityGrantBillion
    );
    return Number(Math.min(availCash, clubRequired).toFixed(2));
  }, [draftNewProj, career.finances.cashBalanceBillion]);

  const effectiveClubCashInput = Math.min(clubCashInput, maxSliderCash);
  const isFundingDirty = Boolean(
    draftNewProj &&
      (Math.abs(effectiveClubCashInput - draftNewProj.fundingPlan.clubCashBillion) > 0.05 ||
        loanYearsInput !== draftNewProj.fundingPlan.loanYears)
  );

  // History viewer selector (current & archived/retired stadiums)
  const allStadiumList = useMemo(() => Object.values(stadiumSys.stadiums), [stadiumSys.stadiums]);
  const [selectedHistoryStadiumId, setSelectedHistoryStadiumId] = useState<string>(
    playerStadium.stadiumId
  );

  const inspectedOps = stadiumSys.teamOps[inspectTeamId] ?? playerOps;
  const inspectedStadium: StadiumEntity =
    stadiumSys.stadiums[inspectedOps.currentStadiumId] ?? playerStadium;
  const inspectedEffectiveCap = getStadiumEffectiveCapacity(inspectedStadium);
  const inspectedHistory = stadiumSys.histories[inspectedStadium.stadiumId];

  const seasonRevTotal = sumStadiumRevenue(playerOps.seasonFinance.revenue);
  const seasonExpTotal = sumStadiumExpense(playerOps.seasonFinance.expense);
  const seasonNet = Number((seasonRevTotal - seasonExpTotal).toFixed(2));
  const avgSeasonAttendance =
    playerOps.seasonHomeGames > 0
      ? Math.round(playerOps.seasonAttendanceTotal / playerOps.seasonHomeGames)
      : 0;
  const avgOccupancyPct =
    playerOps.seasonHomeGames > 0
      ? Math.min(
          100,
          Number(
            (
              (playerOps.seasonAttendanceTotal /
                Math.max(1, playerOps.seasonHomeGames * playerStadium.maxCapacity)) *
              100
            ).toFixed(1)
          )
        )
      : 0;

  // Handlers
  const handleApplyTicketPricing = () => {
    try {
      const res = updateTeamTicketPricing(career, draftPricing);
      onUpdateCareer(res.nextCareer, career);
      onNotify(res.message, 'success');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '입장권 가격 변경 실패', 'error');
    }
  };

  const handleFacilityAction = (key: StadiumFacilityKey, mode: 'MAINTAIN' | 'UPGRADE') => {
    try {
      const res = startStadiumFacilityAction(career, key, mode);
      onUpdateCareer(res.nextCareer, res.backupSnapshot);
      onNotify(res.message, 'success');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '시설 공사 착수 실패', 'error');
    }
  };

  const handleStartExpansion = (projectId: StadiumExpansionProjectId) => {
    try {
      const fenceArg =
        projectId === 'fence_reconfigure'
          ? {
              leftM: customFence.leftM,
              leftCenterM: Math.round((customFence.leftM + customFence.centerM) / 2 + 4),
              centerM: customFence.centerM,
              rightCenterM: Math.round((customFence.rightM + customFence.centerM) / 2 + 4),
              rightM: customFence.rightM,
              fenceHeightM: customFence.fenceHeightM,
            }
          : undefined;
      const res = startStadiumExpansionProject(career, projectId, fenceArg);
      onUpdateCareer(res.nextCareer, res.backupSnapshot);
      onNotify(res.message, 'success');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '증축/리모델링 착공 실패', 'error');
    }
  };

  const handleSelectDesignCard = (designId: string) => {
    const d = findStadiumDesignById(designId);
    if (!d) return;
    setSelectedDesignId(designId);
    const nextSpec: NewStadiumCustomSpec = {
      ...customSpec,
      designId: d.designId,
      stadiumName: d.name,
      maxCapacity: d.baseCapacity,
      stadiumType: d.stadiumType,
      dimensions: { ...d.defaultDimensions },
      turfType: d.defaultTurf,
    };
    setCustomSpec(nextSpec);
    try {
      const { nextCareer } = saveNewStadiumDraft(career, nextSpec, 'CUSTOMIZE');
      onUpdateCareer(nextCareer);
      onNotify(`'${d.name}' 디자인을 선택했습니다. 세부 사양 설정 후 승인을 진행하세요.`, 'info');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '디자인 저장 실패', 'error');
    }
  };

  const handleSaveCustomSpec = () => {
    try {
      const { nextCareer } = saveNewStadiumDraft(career, customSpec, 'OWNER_APPROVAL');
      onUpdateCareer(nextCareer);
      onNotify('신구장 커스터마이징 사양 및 사업비 검토가 저장되었습니다. 이제 구단주 승인을 요청하세요.', 'success');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '사양 저장 실패', 'error');
    }
  };

  const handleRequestOwnerApproval = () => {
    try {
      const res = requestNewStadiumOwnerApproval(career);
      onUpdateCareer(res.nextCareer);
      onNotify(res.reason, res.approved ? 'success' : 'error');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '구단주 승인 요청 실패', 'error');
    }
  };

  const handleRequestMunicipalReview = () => {
    try {
      const res = requestNewStadiumMunicipalReview(career);
      onUpdateCareer(res.nextCareer);
      onNotify(res.reason, 'success');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '지자체 협의 요청 실패', 'error');
    }
  };

  const handleConfirmFundingPlan = () => {
    try {
      const res = updateNewStadiumFundingPlan(career, effectiveClubCashInput, loanYearsInput);
      onUpdateCareer(res.nextCareer);
      onNotify(
        `자금 조달 계획 확정 (구단 현금 ${res.fundingPlan.clubCashBillion}억 · 대출 ${res.fundingPlan.loanAmountBillion}억 / 연상환 ${res.fundingPlan.annualLoanPaymentBillion}억). 최종 승인 후 착공하세요.`,
        'success'
      );
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '자금 조달 확정 실패', 'error');
    }
  };

  const handleConfirmConstruction = () => {
    try {
      const res = confirmAndStartNewStadiumConstruction(career);
      onUpdateCareer(res.nextCareer, res.backupSnapshot);
      onNotify(res.message, 'success');
    } catch (e) {
      onNotify(e instanceof Error ? e.message : '신구장 착공 실패', 'error');
    }
  };

  const currentProjectForStep =
    activeNewProj && activeNewProj.step !== 'OPENED'
      ? activeNewProj
      : draftNewProj ?? activeNewProj;
  const activeStepIdx = currentProjectForStep
    ? WORKFLOW_STEPS_12.findIndex((s) => s.key === currentProjectForStep.step)
    : 0;

  return (
    <div className="space-y-4">
      {/* Top Stadium Banner Header */}
      <div
        className="gm-card p-4 sm:p-5 relative overflow-hidden"
        style={{
          borderTop: `4px solid ${playerTeam.primaryColor}`,
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-1.5 flex items-center justify-center shrink-0">
              <TeamLogo teamId={playerTeamId} size="md" bare />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                  {playerStadium.name}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                  {playerStadium.stadiumType}
                </span>
                {playerStadium.homeTeams.length > 1 && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                    공동 홈구장 ({playerStadium.homeTeams.join(' · ')}) · 수익/관중 구단별 분리
                  </span>
                )}
                {playerStadium.temporaryVenueName && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                    임시 홈구장 운영 중
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {playerStadium.city} · {playerStadium.openedYear}년 개장 · 수용 {effectiveCapacity.toLocaleString()}석
                {effectiveCapacity !== playerStadium.maxCapacity
                  ? ` (최대 ${playerStadium.maxCapacity.toLocaleString()}석 · 공사 제한)`
                  : ''}{' '}
                · {playerStadium.ownershipType} (구단 수익배분 {Math.round(playerStadium.clubRevenueShareRate * 100)}%)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 shrink-0">
            <div className="rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 px-3 py-2 text-center">
              <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300">보유 현금</div>
              <div
                className={`text-base font-black font-mono-stats ${
                  career.finances.cashBalanceBillion === null
                    ? 'text-slate-500'
                    : career.finances.cashBalanceBillion < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {career.finances.cashBalanceBillion !== null
                  ? fmtB(career.finances.cashBalanceBillion)
                  : '미편성'}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 px-3 py-2 text-center">
              <div className="text-[10px] font-bold text-slate-500">시설 등급</div>
              <div className="text-base font-black font-mono-stats text-slate-900 dark:text-white">
                {playerStadium.facilityGrade}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 px-3 py-2 text-center">
              <div className="text-[10px] font-bold text-slate-500">노후도</div>
              <div
                className={`text-base font-black font-mono-stats ${
                  playerStadium.aging >= 60
                    ? 'text-rose-600 dark:text-rose-400'
                    : playerStadium.aging >= 35
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {playerStadium.aging}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 px-3 py-2 text-center">
              <div className="text-[10px] font-bold text-slate-500">팬 만족도</div>
              <div className="text-base font-black font-mono-stats text-sky-600 dark:text-sky-400">
                {playerStadium.fanSatisfaction}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 px-3 py-2 text-center">
              <div className="text-[10px] font-bold text-slate-500">시즌 순수익</div>
              <div
                className={`text-base font-black font-mono-stats ${
                  seasonNet >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {seasonNet >= 0 ? `+${fmtB(seasonNet)}` : fmtB(seasonNet)}
              </div>
            </div>
          </div>
        </div>

        {/* 8 Sub-Tabs Navigation */}
        <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5">
          {SUB_TABS.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
                style={active ? { backgroundColor: playerTeam.primaryColor } : undefined}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 1. 구장 정보 */}
      {/* ===================================================================== */}
      {subTab === 'info' && (
        <div className="space-y-4">
          {/* 10개 구단 구장 전환 바 */}
          <div className="gm-card p-3 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 mr-1">KBO {getActiveTeamIds(career).length}개 구단 홈구장 조회:</span>
            {getActiveTeamIds(career).map((tid) => {
              const active = inspectTeamId === tid;
              return (
                <button
                  key={tid}
                  type="button"
                  onClick={() => {
                    setInspectTeamId(tid);
                    setEditingStadiumName(false);
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer border ${
                    active
                      ? 'text-white border-transparent'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                  style={active ? { backgroundColor: KBO_TEAMS[tid].primaryColor } : undefined}
                >
                  <TeamLogo teamId={tid} size="xs" bare />
                  <span>{KBO_TEAMS[tid].shortName}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Hero Stadium Image + Core Specs */}
            <div className="lg:col-span-5 gm-card p-4 space-y-3">
              <StadiumImage
                imagePath={inspectedStadium.imagePath}
                stadiumName={inspectedStadium.name}
                teamId={inspectTeamId}
                stadiumType={inspectedStadium.stadiumType}
                aspectClassName="h-60 sm:h-72"
                priority
              />
              <div className="space-y-1.5">
                {editingStadiumName ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={stadiumNameDraft}
                      maxLength={TEAM_NAME_LIMITS.stadiumMax}
                      onChange={(e) => setStadiumNameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') setEditingStadiumName(false);
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const trimmed = stadiumNameDraft.trim();
                          if (!trimmed) {
                            onNotify('구장명을 입력해 주세요.', 'error');
                            return;
                          }
                          const next = cloneCareerState(career);
                          ensureStadiumSystemInPlace(next);
                          if (!next.customTeamNames) next.customTeamNames = {};
                          const prevEntry = next.customTeamNames[inspectTeamId];
                          next.customTeamNames[inspectTeamId] = {
                            name: prevEntry?.name ?? KBO_TEAMS[inspectTeamId].name,
                            shortName: prevEntry?.shortName ?? KBO_TEAMS[inspectTeamId].shortName,
                            stadium: trimmed,
                          };
                          syncTeamStadiumNameInCareerInPlace(next, inspectTeamId, trimmed);
                          setActiveCustomTeamNames({
                            ...extractPatchTeamNameMap(getActiveRosterPatch()),
                            ...(next.customTeamNames ?? {}),
                          });
                          next.updatedAt = new Date().toISOString();
                          onUpdateCareer(next, career);
                          setEditingStadiumName(false);
                          onNotify(`구장명이 '${trimmed}'(으)로 변경되었습니다.`, 'success');
                        }
                      }}
                      autoFocus
                      placeholder="새 구장명 입력"
                      aria-label="구장명 입력"
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-orange-500 bg-white dark:bg-slate-950 text-xs font-bold text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const trimmed = stadiumNameDraft.trim();
                        if (!trimmed) {
                          onNotify('구장명을 입력해 주세요.', 'error');
                          return;
                        }
                        const next = cloneCareerState(career);
                        ensureStadiumSystemInPlace(next);
                        if (!next.customTeamNames) next.customTeamNames = {};
                        const prevEntry = next.customTeamNames[inspectTeamId];
                        next.customTeamNames[inspectTeamId] = {
                          name: prevEntry?.name ?? KBO_TEAMS[inspectTeamId].name,
                          shortName: prevEntry?.shortName ?? KBO_TEAMS[inspectTeamId].shortName,
                          stadium: trimmed,
                        };
                        syncTeamStadiumNameInCareerInPlace(next, inspectTeamId, trimmed);
                        setActiveCustomTeamNames({
                          ...extractPatchTeamNameMap(getActiveRosterPatch()),
                          ...(next.customTeamNames ?? {}),
                        });
                        next.updatedAt = new Date().toISOString();
                        onUpdateCareer(next, career);
                        setEditingStadiumName(false);
                        onNotify(`구장명이 '${trimmed}'(으)로 변경되었습니다.`, 'success');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold shrink-0 cursor-pointer"
                    >
                      저장
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingStadiumName(false)}
                      className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                    >
                      취소
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h3 className="text-base font-black text-slate-900 dark:text-white truncate">
                        {inspectedStadium.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setStadiumNameDraft(inspectedStadium.name);
                          setEditingStadiumName(true);
                        }}
                        title="구장명 수정"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300 shrink-0 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>이름 변경</span>
                      </button>
                    </div>
                    <span className="text-[11px] font-mono-stats text-slate-500 shrink-0">
                      ID: {inspectedStadium.stadiumId}
                    </span>
                  </div>
                )}
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {inspectedStadium.city} · 홈구단: {inspectedStadium.homeTeams.map((t) => KBO_TEAMS[t].name).join(', ')}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500">개장 연도 / 유형</div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {inspectedStadium.openedYear}년 · {inspectedStadium.stadiumType}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500">최대 / 가용 수용 인원</div>
                  <div className="font-bold font-mono-stats text-slate-900 dark:text-white">
                    {inspectedStadium.maxCapacity.toLocaleString()}석 / {inspectedEffectiveCap.toLocaleString()}석
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500">잔디 종류</div>
                  <div className="font-bold text-slate-900 dark:text-white">{inspectedStadium.turfType}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500">소유 및 운영 권한</div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {inspectedStadium.ownershipType} ({Math.round(inspectedStadium.clubRevenueShareRate * 100)}%)
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500">연간 유지비 / 임대료</div>
                  <div className="font-bold font-mono-stats text-slate-900 dark:text-white">
                    {fmtB(inspectedStadium.annualMaintenanceBillion)} / {fmtB(inspectedStadium.annualRentBillion)}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                  <div className="text-[10px] text-slate-500">구단 누적 관중 · 매진</div>
                  <div className="font-bold font-mono-stats text-slate-900 dark:text-white">
                    {inspectedOps.cumulativeAttendance.toLocaleString()}명 · {inspectedOps.cumulativeSellouts}회
                  </div>
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    좌석 등급별 구성 (유효 {getStadiumEffectiveCapacity(inspectedStadium).toLocaleString()}석)
                  </span>
                  <span className="text-[10px] text-slate-500">증축·신축 반영</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] font-mono-stats">
                  {computeSeatTierBreakdown(
                    getStadiumEffectiveCapacity(inspectedStadium),
                    inspectedOps.pricing.seatShares
                  ).map((row) => (
                    <div
                      key={row.key}
                      className="rounded bg-white dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 px-2 py-1 flex items-center justify-between gap-1"
                    >
                      <span className="text-slate-600 dark:text-slate-400 truncate">
                        {row.label.replace(' (내야)', '')}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white shrink-0">
                        {row.seats.toLocaleString()}석
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-bold text-slate-700 dark:text-slate-300">데이터 기준 안내:</span>{' '}
                {inspectedStadium.dataSourceNote}
              </div>
            </div>

            {/* Dimensions + Park Factors + History Highlights */}
            <div className="lg:col-span-7 space-y-4">
              {/* Field Dimensions */}
              <div className="gm-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Compass className="w-4 h-4 text-sky-500" />
                    <span>외야 규격 및 펜스 높이</span>
                  </h4>
                  {inspectedStadium.dimensions.asymmetryNote && (
                    <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                      {inspectedStadium.dimensions.asymmetryNote}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                  {[
                    { label: '좌측 (LF)', val: `${inspectedStadium.dimensions.leftM}m` },
                    { label: '좌중간 (LCF)', val: `${inspectedStadium.dimensions.leftCenterM}m` },
                    { label: '중앙 (CF)', val: `${inspectedStadium.dimensions.centerM}m` },
                    { label: '우중간 (RCF)', val: `${inspectedStadium.dimensions.rightCenterM}m` },
                    { label: '우측 (RF)', val: `${inspectedStadium.dimensions.rightM}m` },
                    { label: '펜스 높이', val: `${inspectedStadium.dimensions.fenceHeightM}m` },
                  ].map((d) => (
                    <div
                      key={d.label}
                      className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 p-2.5"
                    >
                      <div className="text-[10px] font-bold text-slate-500">{d.label}</div>
                      <div className="text-sm font-black font-mono-stats text-slate-900 dark:text-white mt-0.5">
                        {d.val}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 7-Metric Park Factors */}
              <div className="gm-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4 text-rose-500" />
                    <span>세부 파크팩터 (100 = KBO 리그 평균)</span>
                  </h4>
                  <span className="text-[11px] text-slate-500">경기 타구 확률에만 반영 · 선수 원능력치 불변</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <ParkFactorBar label="전체 득점" value={inspectedStadium.parkFactors.runs} />
                  <ParkFactorBar label="안타" value={inspectedStadium.parkFactors.hits} />
                  <ParkFactorBar label="2루타" value={inspectedStadium.parkFactors.doubles} />
                  <ParkFactorBar label="3루타" value={inspectedStadium.parkFactors.triples} />
                  <ParkFactorBar label="전체 홈런" value={inspectedStadium.parkFactors.hr} />
                  <ParkFactorBar label="좌타자 홈런" value={inspectedStadium.parkFactors.hrLhb} />
                  <ParkFactorBar label="우타자 홈런" value={inspectedStadium.parkFactors.hrRhb} />
                </div>
              </div>

              {/* Recent Construction / Remodeling Log */}
              <div className="gm-card p-4 space-y-2.5">
                <h4 className="text-sm font-black text-slate-900 dark:text-white">
                  구장 건설 및 리모델링 이력
                </h4>
                {inspectedHistory && inspectedHistory.remodelHistory.length > 0 ? (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {inspectedHistory.remodelHistory.slice(0, 6).map((log, i) => (
                      <div
                        key={`${log.date}-${i}`}
                        className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800"
                      >
                        <div>
                          <span className="font-bold text-slate-900 dark:text-white">{log.title}</span>
                          <span className="text-slate-500 ml-2">{log.summary}</span>
                        </div>
                        <span className="font-mono-stats text-slate-500 shrink-0 ml-2">{log.date}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    아직 기록된 증축·리모델링 이력이 없습니다. 시설 개선이나 증축·신구장 건설 시 자동 기록됩니다.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 2. 관중 현황 */}
      {/* ===================================================================== */}
      {subTab === 'attendance' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: '시즌 누적 홈 관중', val: `${playerOps.seasonAttendanceTotal.toLocaleString()}명` },
              { label: '시즌 평균 관중', val: `${avgSeasonAttendance.toLocaleString()}명` },
              { label: '평균 좌석 점유율', val: `${avgOccupancyPct}%` },
              { label: '시즌 매진 횟수', val: `${playerOps.seasonSellouts}회 (누적 ${playerOps.cumulativeSellouts}회)` },
              {
                label: '구단 최다 관중',
                val: `${playerOps.maxSingleGameAttendance.toLocaleString()}명`,
              },
            ].map((kpi) => (
              <div key={kpi.label} className="gm-card p-3.5">
                <div className="text-[11px] font-bold text-slate-500">{kpi.label}</div>
                <div className="text-base sm:text-lg font-black font-mono-stats text-slate-900 dark:text-white mt-1">
                  {kpi.val}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Recent Home Game Attendance Logs */}
            <div className="lg:col-span-7 gm-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  최근 홈경기 관중 기록 ({playerTeam.shortName})
                </h3>
                <span className="text-[11px] text-slate-500">
                  최대 수용 {playerStadium.maxCapacity.toLocaleString()}명 한도 내 동적 산출
                </span>
              </div>
              {playerOps.recentAttendanceLogs.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  홈경기를 진행하면 경기별 관중 수, 점유율, 날씨, 매진 여부 및 구장 수익이 자동 기록됩니다.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-left">
                        <th className="py-2 pr-2">날짜</th>
                        <th className="py-2 pr-2">상대</th>
                        <th className="py-2 pr-2">구분/날씨</th>
                        <th className="py-2 pr-2 text-right">관중</th>
                        <th className="py-2 pr-2 text-right">점유율</th>
                        <th className="py-2 text-right">구단 배분수익</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {playerOps.recentAttendanceLogs.slice(0, 20).map((log) => (
                        <tr key={log.gameId}>
                          <td className="py-2 pr-2 font-mono-stats text-slate-500">{log.date}</td>
                          <td className="py-2 pr-2 font-bold text-slate-900 dark:text-white">
                            vs {KBO_TEAMS[log.awayTeam].shortName}
                          </td>
                          <td className="py-2 pr-2 text-slate-600 dark:text-slate-300">
                            {log.dayContext} · {log.weatherLabel}
                          </td>
                          <td className="py-2 pr-2 text-right font-mono-stats font-bold text-slate-900 dark:text-white">
                            {log.spectators.toLocaleString()}명
                            {log.isSellout && (
                              <span className="ml-1 px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[10px]">
                                매진
                              </span>
                            )}
                          </td>
                          <td className="py-2 pr-2 text-right font-mono-stats">{log.occupancyPct}%</td>
                          <td className="py-2 text-right font-mono-stats font-bold text-emerald-600 dark:text-emerald-400">
                            +{log.clubShareRevenueBillion.toFixed(2)}억
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* League 10-Club Attendance Leaderboard */}
            <div className="lg:col-span-5 gm-card p-4 space-y-3">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                KBO {getActiveTeamIds(career).length}개 구단 시즌 관중 순위 (잠실 LG/두산 분리 집계)
              </h3>
              <div className="space-y-2">
                {[...getActiveTeamIds(career)]
                  .sort(
                    (a, b) =>
                      (stadiumSys.teamOps[b]?.seasonAttendanceTotal ?? 0) -
                      (stadiumSys.teamOps[a]?.seasonAttendanceTotal ?? 0)
                  )
                  .map((tid, idx) => {
                    const ops = stadiumSys.teamOps[tid];
                    const st = stadiumSys.stadiums[ops.currentStadiumId];
                    const avg =
                      ops.seasonHomeGames > 0
                        ? Math.round(ops.seasonAttendanceTotal / ops.seasonHomeGames)
                        : 0;
                    const occ =
                      ops.seasonHomeGames > 0 && st
                        ? Math.min(100, Math.round((avg / Math.max(1, st.maxCapacity)) * 100))
                        : 0;
                    return (
                      <div
                        key={tid}
                        className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs ${
                          tid === playerTeamId
                            ? 'bg-sky-50/70 dark:bg-sky-950/30 border-sky-300 dark:border-sky-800'
                            : 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200/70 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 font-mono-stats font-black text-slate-400">
                            {idx + 1}
                          </span>
                          <TeamLogo teamId={tid} size="xs" bare />
                          <div className="truncate">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {KBO_TEAMS[tid].shortName}
                            </span>
                            <span className="text-[10px] text-slate-500 ml-1.5 truncate">
                              {st?.name}
                            </span>
                          </div>
                        </div>
                        <div className="text-right font-mono-stats shrink-0 ml-2">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {ops.seasonAttendanceTotal.toLocaleString()}명
                          </div>
                          <div className="text-[10px] text-slate-500">
                            평균 {avg.toLocaleString()} ({occ}%) · 매진 {ops.seasonSellouts}
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 3. 입장권 관리 */}
      {/* ===================================================================== */}
      {subTab === 'tickets' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Seat Tier Prices + Context Multipliers */}
          <div className="lg:col-span-7 gm-card p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                좌석 등급별 기본 입장권 가격 (원)
              </h3>
              <span className="text-[11px] text-slate-500">
                가격 변경 전 우측에서 예상 관중·수익 시뮬레이션을 확인하세요
              </span>
            </div>

            {/* 구장 총 좌석 및 등급별 좌석 수 요약 */}
            {(() => {
              const seatRows = computeSeatTierBreakdown(effectiveCapacity, draftPricing.seatShares);
              const selloutBaseRevKrw = seatRows.reduce(
                (sum, r) => sum + r.seats * (draftPricing.basePricesKrw[r.key] ?? 0),
                0
              );
              return (
                <div className="rounded-lg bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200/80 dark:border-sky-900/60 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-extrabold text-sky-900 dark:text-sky-200">
                      {playerStadium.name} 좌석 분포 · 총 {effectiveCapacity.toLocaleString()}석
                    </span>
                    <span className="font-mono-stats text-[11px] font-bold text-sky-800 dark:text-sky-300">
                      기본가 만석 기준 1경기 매출 약 {(selloutBaseRevKrw / 100_000_000).toFixed(2)}억 원
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] font-mono-stats">
                    {seatRows.map((row) => (
                      <div
                        key={row.key}
                        className="rounded bg-white/90 dark:bg-slate-900/80 border border-sky-200/60 dark:border-slate-800 px-2 py-1 flex items-center justify-between gap-1"
                      >
                        <span className="text-slate-600 dark:text-slate-300 truncate">
                          {row.label.replace(' (내야)', '')}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white shrink-0">
                          {row.seats.toLocaleString()}석
                          <span className="text-[10px] font-normal text-slate-400 ml-0.5">
                            ({row.sharePct}%)
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            <div className="space-y-3">
              {(() => {
                const seatMap = new Map(
                  computeSeatTierBreakdown(effectiveCapacity, draftPricing.seatShares).map((r) => [
                    r.key,
                    r,
                  ])
                );
                return TICKET_SEAT_TIERS.map((tier) => {
                  const val = draftPricing.basePricesKrw[tier.key];
                  const seatInfo = seatMap.get(tier.key);
                  const tierSeats = seatInfo?.seats ?? 0;
                  const tierPct = seatInfo?.sharePct ?? Math.round(tier.defaultShare * 100);
                  const tierSelloutManwon = Math.round((tierSeats * val) / 10_000);
                  return (
                    <div
                      key={tier.key}
                      className="rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-3 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-slate-900 dark:text-white">{tier.label}</span>
                          <span className="px-1.5 py-0.5 rounded bg-sky-500/10 border border-sky-500/30 font-mono-stats text-[10px] font-bold text-sky-700 dark:text-sky-300">
                            {tierSeats.toLocaleString()}석 ({tierPct}%)
                          </span>
                          <span className="text-[11px] text-slate-500">{tier.description}</span>
                        </div>
                        <div className="text-right font-mono-stats">
                          <span className="font-black text-slate-900 dark:text-white">
                            {val.toLocaleString()}원
                          </span>
                          <span className="text-[10px] text-slate-500 ml-1.5">
                            (만석 {tierSelloutManwon >= 10000 ? `${(tierSelloutManwon / 10000).toFixed(2)}억` : `${tierSelloutManwon.toLocaleString()}만`})
                          </span>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={tier.minPriceKrw}
                        max={tier.maxPriceKrw}
                        step={tier.key === 'skybox' ? 5000 : 1000}
                        value={val}
                        onChange={(e) =>
                          setDraftPricing((prev) => ({
                            ...prev,
                            basePricesKrw: {
                              ...prev.basePricesKrw,
                              [tier.key as TicketSeatTierKey]: Number(e.target.value),
                            },
                          }))
                        }
                        className="w-full accent-sky-600 cursor-pointer"
                      />
                      <div className="flex justify-between text-[10px] font-mono-stats text-slate-400">
                        <span>최소 {tier.minPriceKrw.toLocaleString()}원</span>
                        <span>기준 {tier.defaultPriceKrw.toLocaleString()}원</span>
                        <span>최대 {tier.maxPriceKrw.toLocaleString()}원</span>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            {/* Day Context Multipliers */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <h4 className="text-xs font-black text-slate-900 dark:text-white">
                경기 유형별 가격 배율 (평일 / 주말 / 특별경기 / 포스트시즌)
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {DAY_CONTEXTS.map((ctx) => {
                  const mult = draftPricing.contextMultipliers[ctx];
                  const bounds = TICKET_CONTEXT_MULTIPLIER_BOUNDS[ctx];
                  return (
                    <div
                      key={ctx}
                      className="rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-2.5 space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold">{ctx}</span>
                        <span className="font-mono-stats font-black text-sky-600 dark:text-sky-400">
                          ×{mult.toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={bounds.min}
                        max={bounds.max}
                        step={0.05}
                        value={Math.min(bounds.max, Math.max(bounds.min, mult))}
                        onChange={(e) =>
                          setDraftPricing((prev) => ({
                            ...prev,
                            contextMultipliers: {
                              ...prev.contextMultipliers,
                              [ctx]: Number(e.target.value),
                            },
                          }))
                        }
                        className="w-full accent-sky-600 cursor-pointer"
                      />
                      <div className="flex justify-between text-[9px] font-mono-stats text-slate-400">
                        <span>×{bounds.min.toFixed(2)}</span>
                        <span>×{bounds.max.toFixed(2)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live Demand & Revenue Preview Before Confirming */}
          <div className="lg:col-span-5 space-y-4">
            <div className="gm-card p-4 space-y-4 sticky top-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  가격 변경 예상 효과 시뮬레이터
                </h3>
                <div className="flex gap-1">
                  {DAY_CONTEXTS.map((ctx) => (
                    <button
                      key={ctx}
                      type="button"
                      onClick={() => setPreviewDayContext(ctx)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                        previewDayContext === ctx
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {ctx}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 p-3">
                  <div className="text-[10px] text-slate-500">예상 평균 객단가 ({previewDayContext})</div>
                  <div className="text-lg font-black font-mono-stats text-slate-900 dark:text-white mt-0.5">
                    {ticketPreview.weightedAvgPriceKrw.toLocaleString()}원
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 p-3">
                  <div className="text-[10px] text-slate-500">예상 경기당 관중</div>
                  <div className="text-lg font-black font-mono-stats text-sky-600 dark:text-sky-400 mt-0.5">
                    {ticketPreview.expectedAttendance.toLocaleString()}명 ({ticketPreview.occupancyPct}%)
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 p-3">
                  <div className="text-[10px] text-slate-500">예상 경기당 구단 순입장수익</div>
                  <div className="text-lg font-black font-mono-stats text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {ticketPreview.expectedGameClubShareBillion.toFixed(2)}억 원
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 p-3">
                  <div className="text-[10px] text-slate-500">예상 시즌 홈 입장수익 (72G)</div>
                  <div className="text-lg font-black font-mono-stats text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {ticketPreview.expectedSeasonTicketRevenueBillion.toFixed(1)}억 원
                  </div>
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">예상 경기당 총입장 매출</span>
                  <span className="font-bold font-mono-stats text-slate-900 dark:text-white">
                    {ticketPreview.expectedGameGrossBillion.toFixed(2)}억 원
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">팬 만족도 예상 변화</span>
                  <span
                    className={`font-bold font-mono-stats ${
                      ticketPreview.fanSatisfactionDelta >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {ticketPreview.fanSatisfactionDelta >= 0
                      ? `+${ticketPreview.fanSatisfactionDelta}`
                      : ticketPreview.fanSatisfactionDelta}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 pt-1">
                  가격 인상은 객단가를 높이지만 관중 수요와 팬 만족도가 하락할 수 있으며, 가격 인하는 관중 유입을 늘리되 총수익이 감소할 수 있습니다.
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleApplyTicketPricing}
                  className="flex-1 py-2.5 rounded-lg text-white text-xs font-black shadow-sm cursor-pointer hover:opacity-95"
                  style={{ backgroundColor: playerTeam.primaryColor }}
                >
                  입장권 가격 정책 확정 적용
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraftPricing({
                      basePricesKrw: { ...playerOps.pricing.basePricesKrw },
                      contextMultipliers: { ...playerOps.pricing.contextMultipliers },
                      seatShares: { ...playerOps.pricing.seatShares },
                    })
                  }
                  className="px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  되돌리기
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 4. 스타디움 재정 */}
      {/* ===================================================================== */}
      {subTab === 'finance' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              <strong>재정 및 샐러리캡 분리 원칙:</strong> 모든 스타디움 시설·증축·신구장 투자비는 선수 연봉 및 KBO 경쟁균형세(샐러리캡)와 완전히 별도로 처리되며, 경기별 스타디움 수익은 중복 정산 없이 1회만 집계됩니다.
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* 8 Revenue Items */}
            <div className="gm-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  {career.season}시즌 스타디움 수익 (구단 배분 {Math.round(playerStadium.clubRevenueShareRate * 100)}%)
                </h3>
                <span className="text-sm font-black font-mono-stats text-emerald-600 dark:text-emerald-400">
                  +{fmtB(seasonRevTotal)}
                </span>
              </div>
              <div className="space-y-1.5 text-xs">
                {[
                  ['입장권 판매 (일반·응원·외야·테이블)', playerOps.seasonFinance.revenue.ticketsBillion],
                  ['VIP석 및 스카이박스', playerOps.seasonFinance.revenue.vipSkyboxBillion],
                  ['시즌권 판매', playerOps.seasonFinance.revenue.seasonTicketsBillion],
                  ['식음료(F&B) 판매', playerOps.seasonFinance.revenue.concessionsBillion],
                  ['구단 굿즈 판매', playerOps.seasonFinance.revenue.merchandiseBillion],
                  ['광고 및 스폰서 보드', playerOps.seasonFinance.revenue.advertisingBillion],
                  ['구장 명명권 수익', playerOps.seasonFinance.revenue.namingRightsBillion],
                  ['기타 시설 운영 수익', playerOps.seasonFinance.revenue.otherOpsBillion],
                ].map(([label, amount]) => (
                  <div
                    key={label as string}
                    className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60"
                  >
                    <span className="text-slate-600 dark:text-slate-300">{label as string}</span>
                    <span className="font-mono-stats font-bold text-slate-900 dark:text-white">
                      {fmtB(amount as number)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* 8 Expense Items */}
            <div className="gm-card p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  {career.season}시즌 스타디움 지출
                </h3>
                <span className="text-sm font-black font-mono-stats text-rose-600 dark:text-rose-400">
                  -{fmtB(seasonExpTotal)}
                </span>
              </div>
              <div className="space-y-1.5 text-xs">
                {[
                  ['구장 경기 운영비', playerOps.seasonFinance.expense.operationsBillion],
                  ['시설 유지보수비', playerOps.seasonFinance.expense.maintenanceBillion],
                  ['전기 및 냉난방비', playerOps.seasonFinance.expense.utilitiesBillion],
                  ['구장 임대료', playerOps.seasonFinance.expense.rentBillion],
                  ['시설 개선비', playerOps.seasonFinance.expense.facilityUpgradesBillion],
                  ['증축 및 리모델링 비용', playerOps.seasonFinance.expense.expansionRemodelBillion],
                  ['신구장 건설 자금 투입', playerOps.seasonFinance.expense.newStadiumBuildBillion],
                  ['건설 관련 대출 상환금', playerOps.seasonFinance.expense.loanRepaymentBillion],
                ].map(([label, amount]) => (
                  <div
                    key={label as string}
                    className="flex items-center justify-between py-1.5 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60"
                  >
                    <span className="text-slate-600 dark:text-slate-300">{label as string}</span>
                    <span className="font-mono-stats font-bold text-slate-900 dark:text-white">
                      {fmtB(amount as number)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Active Loans */}
          {playerOps.loans.length > 0 && (
            <div className="gm-card p-4 space-y-2.5">
              <h4 className="text-sm font-black text-slate-900 dark:text-white">
                진행 중인 신구장 건설 대출 상환 현황
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {playerOps.loans.map((loan) => (
                  <div
                    key={loan.id}
                    className="rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1"
                  >
                    <div className="font-bold text-slate-900 dark:text-white">{loan.label}</div>
                    <div className="flex justify-between text-slate-500">
                      <span>잔여 원금 / 최초 대출</span>
                      <span className="font-mono-stats font-bold text-slate-900 dark:text-white">
                        {fmtB(loan.remainingBillion)} / {fmtB(loan.principalBillion)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>연간 상환금 · 잔여 기간</span>
                      <span className="font-mono-stats font-bold text-rose-600 dark:text-rose-400">
                        연 {fmtB(loan.annualPaymentBillion)} · {loan.yearsRemaining}년 남음 ({loan.interestRatePct}%)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* 5. 시설 관리 (13개 시설) */}
      {/* ===================================================================== */}
      {subTab === 'facilities' && (
        <div className="space-y-4">
          {/* Active Facility Effects Summary */}
          <div className="gm-card p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <div className="text-slate-500">훈련 효율 보정 (밸런스 제한)</div>
              <div className="text-sm font-black font-mono-stats text-sky-600 dark:text-sky-400">
                ×{facilityEffects.trainingEfficiencyMult.toFixed(3)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">1인당 식음료 / 굿즈 소비</div>
              <div className="text-sm font-black font-mono-stats text-emerald-600 dark:text-emerald-400">
                {facilityEffects.concessionPerFanKrw.toLocaleString()}원 / {facilityEffects.merchPerFanKrw.toLocaleString()}원
              </div>
            </div>
            <div>
              <div className="text-slate-500">불펜 피로 보정 (밸런스 제한)</div>
              <div className="text-sm font-black font-mono-stats text-indigo-600 dark:text-indigo-400">
                ×{facilityEffects.bullpenFatigueMult.toFixed(3)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">부상 위험 보정 (밸런스 제한)</div>
              <div className="text-sm font-black font-mono-stats text-amber-600 dark:text-amber-400">
                ×{facilityEffects.injuryRiskMult.toFixed(3)}
              </div>
            </div>
          </div>

          {/* Active Works Progress */}
          {playerOps.activeWorks.some((w) => w.status === '진행중') && (
            <div className="gm-card p-4 space-y-2.5 border-amber-300 dark:border-amber-800">
              <h4 className="text-xs font-black text-amber-700 dark:text-amber-300">
                현재 진행 중인 구장 시설·증축 공사 (게임 날짜 진행 시에만 공정률 증가)
              </h4>
              {playerOps.activeWorks
                .filter((w) => w.status === '진행중')
                .map((w) => {
                  const pct = Math.min(100, Math.round((w.elapsedDays / Math.max(1, w.totalDays)) * 100));
                  return (
                    <div key={w.id} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="font-bold text-slate-900 dark:text-white">{w.title}</span>
                        <span className="font-mono-stats text-slate-500">
                          {w.elapsedDays}일 / {w.totalDays}일 ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full bg-amber-500 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          {/* 13 Facilities Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {STADIUM_FACILITY_CATALOG.map((meta) => {
              const fac = playerStadium.facilities[meta.key];
              const inProgress = playerOps.activeWorks.some(
                (w) => w.facilityKey === meta.key && w.status === '진행중'
              );
              const upgradeQuote = getFacilityActionQuote(meta, fac, 'UPGRADE');
              const maintQuote = getFacilityActionQuote(meta, fac, 'MAINTAIN');
              const upgradeCost = upgradeQuote.costBillion.toFixed(1);
              const maintCost = maintQuote.costBillion.toFixed(1);
              return (
                <div key={meta.key} className="gm-card p-3.5 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 mr-1.5">
                          {meta.category}
                        </span>
                        <span className="text-xs font-black text-slate-900 dark:text-white">
                          {meta.label}
                        </span>
                      </div>
                      {inProgress && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                          공사중
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      {meta.effectSummary}
                    </p>
                    <div className="space-y-1.5 text-[11px]">
                      <div>
                        <div className="flex justify-between mb-0.5">
                          <span className="text-slate-500">시설 등급</span>
                          <span className="font-mono-stats font-bold">{fac.grade} / 100</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full bg-sky-500 rounded-full" style={{ width: `${fac.grade}%` }} />
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between mb-0.5">
                          <span className="text-slate-500">현재 상태 (노후화 반영)</span>
                          <span
                            className={`font-mono-stats font-bold ${
                              fac.condition < 50
                                ? 'text-rose-500'
                                : fac.condition < 75
                                  ? 'text-amber-500'
                                  : 'text-emerald-500'
                            }`}
                          >
                            {Math.round(fac.condition)} / 100
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              fac.condition < 50
                                ? 'bg-rose-500'
                                : fac.condition < 75
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-500'
                            }`}
                            style={{ width: `${Math.round(fac.condition)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    {(() => {
                      const cash = career.finances.cashBalanceBillion;
                      const maintShort = cash === null || cash < maintQuote.costBillion;
                      const upgradeShort = cash === null || cash < upgradeQuote.costBillion;
                      return (
                        <>
                          <button
                            type="button"
                            disabled={inProgress || fac.condition >= 96 || maintShort}
                            onClick={() => handleFacilityAction(meta.key, 'MAINTAIN')}
                            className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 cursor-pointer"
                          >
                            {maintShort
                              ? `현금 부족 (${maintCost}억)`
                              : `유지보수 (${maintCost}억 · ${maintQuote.durationDays}일)`}
                          </button>
                          <button
                            type="button"
                            disabled={inProgress || fac.grade >= 98 || upgradeShort}
                            onClick={() => handleFacilityAction(meta.key, 'UPGRADE')}
                            className="px-2 py-1.5 rounded-lg text-white text-[11px] font-bold disabled:opacity-45 cursor-pointer"
                            style={{ backgroundColor: playerTeam.primaryColor }}
                          >
                            {upgradeShort
                              ? `현금 부족 (${upgradeCost}억)`
                              : `개선 +7 (${upgradeCost}억 · ${upgradeQuote.durationDays}일)`}
                          </button>
                        </>
                      );
                    })()}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 6. 구장 증축 및 리모델링 (11종) */}
      {/* ===================================================================== */}
      {subTab === 'expansion' && (
        <div className="space-y-4">
          <div className="gm-card p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span className="font-black text-slate-900 dark:text-white">{playerStadium.name}</span>
              <span className="text-slate-500 ml-2">
                현재 최대 수용 {playerStadium.maxCapacity.toLocaleString()}석 / 부지 최대 한계{' '}
                {playerStadium.siteMaxCapacity.toLocaleString()}석 · 증축 가능:{' '}
                {playerStadium.canExpandSeats ? '예' : '부지 제한'} · 지붕 추가:{' '}
                {playerStadium.canAddRoof ? '가능' : '구조 제한'}
              </span>
            </div>
            <span className="font-mono-stats font-bold text-emerald-600 dark:text-emerald-400">
              보유 현금: {career.finances.cashBalanceBillion !== null ? fmtB(career.finances.cashBalanceBillion) : '미편성 (재정 탭에서 편성 필요)'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {STADIUM_EXPANSION_CATALOG.map((proj) => {
              const avail = getExpansionProjectAvailability(career, playerTeamId, proj.id);
              const isFenceProj = proj.id === 'fence_reconfigure';
              return (
                <div key={proj.id} className="gm-card p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-black text-slate-900 dark:text-white">
                          {proj.label}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {proj.description}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          avail.allowed
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        {avail.allowed ? '시공 가능' : '제한됨'}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2 text-[11px] font-mono-stats">
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-bold">
                        공사비 {fmtB(proj.costBillion)}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                        기간 {proj.durationDays}일
                      </span>
                      {proj.capacityDelta > 0 && (
                        <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 font-bold">
                          +{proj.capacityDelta.toLocaleString()}석
                        </span>
                      )}
                      {proj.requiresTemporaryVenue ? (
                        <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold">
                          공사 중 임시 홈구장 사용
                        </span>
                      ) : proj.seatReductionDuringWork > 0 ? (
                        <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                          공사 중 -{proj.seatReductionDuringWork.toLocaleString()}석 제한
                        </span>
                      ) : null}
                    </div>

                    {isFenceProj && avail.allowed && (
                      <div className="space-y-1.5 pt-1 text-[11px]">
                        <div className="grid grid-cols-4 gap-2">
                          {(
                            [
                              ['leftM', '좌(94~106m)', 94, 106],
                              ['centerM', '중(118~128m)', 118, 128],
                              ['rightM', '우(94~106m)', 94, 106],
                              ['fenceHeightM', '높이(2.0~5.5m)', 2.0, 5.5],
                            ] as const
                          ).map(([k, lbl, min, max]) => (
                            <label key={k} className="space-y-0.5">
                              <span className="text-slate-500">{lbl}</span>
                              <input
                                type="number"
                                min={min}
                                max={max}
                                step={k === 'fenceHeightM' ? 0.1 : 1}
                                value={customFence[k]}
                                onChange={(e) => {
                                  const v = Number(e.target.value);
                                  if (!Number.isFinite(v)) return;
                                  setCustomFence((p) => ({ ...p, [k]: v }));
                                }}
                                onBlur={() =>
                                  setCustomFence((p) => ({
                                    ...p,
                                    [k]: Number(
                                      Math.min(max, Math.max(min, Number.isFinite(p[k]) ? p[k] : min)).toFixed(1)
                                    ),
                                  }))
                                }
                                className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-stats"
                              />
                            </label>
                          ))}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          KBO 공식 규격 제한: 좌·우 차이 ≤ 6m · 중앙은 좌·우측 중 긴 쪽보다 최소 14m 이상 (착공 시 자동 보정)
                        </div>
                      </div>
                    )}

                    {!avail.allowed && (
                      <div className="text-[11px] text-rose-600 dark:text-rose-400 flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>{avail.reason}</span>
                      </div>
                    )}
                  </div>

                  {(() => {
                    const cash = career.finances.cashBalanceBillion;
                    const cashShort = cash === null || cash < proj.costBillion;
                    return (
                      <button
                        type="button"
                        disabled={!avail.allowed || cashShort}
                        onClick={() => handleStartExpansion(proj.id)}
                        className="w-full py-2 rounded-lg text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                        style={{ backgroundColor: playerTeam.primaryColor }}
                      >
                        {cashShort
                          ? `보유 현금 부족 (${fmtB(proj.costBillion)} 필요)`
                          : `${proj.label} 착공 (보유 현금 -${fmtB(proj.costBillion)})`}
                      </button>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 7. 신구장 건설 (12단계 절차 · 구단 고유 디자인 카드 · 커스터마이징) */}
      {/* ===================================================================== */}
      {subTab === 'construction' && (
        <div className="space-y-4">
          {/* 12-Step Progress Stepper */}
          <div className="gm-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Landmark className="w-4 h-4 text-amber-500" />
                <span>신구장 건설 12단계 절차</span>
              </h3>
              <span className="text-[11px] text-slate-500">
                디자인 선택과 최종 착공 승인 버튼은 분리되어 있으며, 공사 진행률은 게임 내 날짜 진행 시에만 갱신됩니다.
              </span>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
              {WORKFLOW_STEPS_12.map((st, idx) => {
                const done =
                  activeNewProj?.step === 'OPENED' && !draftNewProj ? true : idx < activeStepIdx;
                const current = idx === activeStepIdx && !(activeNewProj?.step === 'OPENED' && !draftNewProj);
                return (
                  <div
                    key={st.key}
                    className={`rounded-lg px-2 py-1.5 text-center border text-[10px] font-bold ${
                      done
                        ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-700 dark:text-emerald-300'
                        : current
                          ? 'bg-amber-500/20 border-amber-400 text-amber-800 dark:text-amber-200'
                          : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-400'
                    }`}
                  >
                    <div className="font-mono-stats">{st.no}</div>
                    <div className="truncate">{st.label}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active New Stadium Construction Banner */}
          {activeNewProj && activeNewProj.step !== 'OPENED' ? (
            <div className="gm-card p-5 space-y-4 border-2 border-amber-400/60">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-5">
                  <StadiumImage
                    imagePath={findStadiumDesignById(activeNewProj.spec.designId)?.imagePath}
                    stadiumName={activeNewProj.spec.stadiumName}
                    teamId={playerTeamId}
                    stadiumType={activeNewProj.spec.stadiumType}
                    aspectClassName="h-56"
                  />
                </div>
                <div className="md:col-span-7 space-y-3">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-black">
                    <HardHat className="w-3.5 h-3.5" />
                    <span>신구장 착공 진행 중 ({activeNewProj.step === 'SAFETY_INSPECTION' ? '완공 안전 점검 단계' : '본 공사 진행 중'})</span>
                  </div>
                  <h4 className="text-xl font-black text-slate-900 dark:text-white">
                    {activeNewProj.spec.stadiumName}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeNewProj.spec.stadiumType} · {activeNewProj.spec.maxCapacity.toLocaleString()}석 · {activeNewProj.spec.turfType} · 착공일 {activeNewProj.startDate} · 예정 완공일 {activeNewProj.expectedCompletionDate}
                  </p>

                  {(() => {
                    const pct = Math.min(
                      100,
                      Math.round((activeNewProj.elapsedDays / Math.max(1, activeNewProj.totalBuildDays)) * 100)
                    );
                    return (
                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs font-bold">
                          <span>공사 공정률</span>
                          <span className="font-mono-stats">
                            {activeNewProj.elapsedDays}일 / {activeNewProj.totalBuildDays}일 ({pct}%)
                          </span>
                        </div>
                        <div className="h-3 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: playerTeam.primaryColor,
                            }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-500">
                          경기를 진행하거나 시즌 날짜가 경과할 때만 공정률이 업데이트됩니다. 완공 시 자동으로 새 구장 이미지와 홈구장으로 전환되며 개장 이벤트가 열립니다.
                        </p>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Step 1-2: Team-Unique Design Cards */}
              <div className="space-y-2.5">
                <h4 className="text-sm font-black text-slate-900 dark:text-white">
                  1~2단계. {playerTeam.name} 전용 신구장 디자인 선택
                </h4>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {teamDesigns.map((d) => {
                    const isSelected = selectedDesignId === d.designId;
                    const pf = computeParkFactorsFromSpec(d.defaultDimensions, d.stadiumType, d.defaultTurf);
                    return (
                      <div
                        key={d.designId}
                        className={`gm-card p-4 flex flex-col justify-between gap-3 transition-all ${
                          isSelected
                            ? 'ring-2 ring-amber-400 border-amber-400'
                            : 'hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        <div className="space-y-3">
                          <StadiumImage
                            imagePath={d.imagePath}
                            stadiumName={d.name}
                            teamId={playerTeamId}
                            stadiumType={d.stadiumType}
                            aspectClassName="h-44"
                          />
                          <div>
                            <div className="flex items-center justify-between gap-1">
                              <h5 className="text-sm font-black text-slate-900 dark:text-white">
                                {d.name}
                              </h5>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800">
                                {d.stadiumType}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-1">{d.subtitle}</p>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono-stats">
                            <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/60">
                              <div className="text-[10px] text-slate-500">수용 인원</div>
                              <div className="font-bold">{d.baseCapacity.toLocaleString()}석</div>
                            </div>
                            <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/60">
                              <div className="text-[10px] text-slate-500">기본 건설비</div>
                              <div className="font-bold">{fmtB(d.baseCostBillion)}</div>
                            </div>
                            <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/60">
                              <div className="text-[10px] text-slate-500">예상 공사기간</div>
                              <div className="font-bold">{d.buildDays}일</div>
                            </div>
                            <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/60">
                              <div className="text-[10px] text-slate-500">연 유지비 / 연 수익</div>
                              <div className="font-bold">
                                {fmtB(d.annualMaintenanceBillion)} / {fmtB(d.expectedAnnualRevenueBillion)}
                              </div>
                            </div>
                            <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/60">
                              <div className="text-[10px] text-slate-500">시설 등급</div>
                              <div className="font-bold">{d.facilityGrade}점</div>
                            </div>
                            <div className="p-2 rounded bg-slate-50 dark:bg-slate-900/60">
                              <div className="text-[10px] text-slate-500">득점 / 홈런 PF</div>
                              <div className="font-bold">
                                {pf.runs} / {pf.hr}
                              </div>
                            </div>
                          </div>

                          <div className="space-y-1 text-[11px]">
                            <div className="text-emerald-600 dark:text-emerald-400">
                              <strong>장점:</strong> {d.pros.join(' · ')}
                            </div>
                            <div className="text-rose-600 dark:text-rose-400">
                              <strong>단점:</strong> {d.cons.join(' · ')}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleSelectDesignCard(d.designId)}
                          className={`w-full py-2 rounded-lg text-xs font-black cursor-pointer ${
                            isSelected
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                          }`}
                        >
                          {isSelected ? '선택된 디자인 (세부 설정 중)' : '이 디자인 선택'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Step 3-8: Customization + Approvals + Funding + Final Confirm */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Step 3: Customization */}
                <div className="lg:col-span-7 gm-card p-4 space-y-3.5">
                  <h4 className="text-sm font-black text-slate-900 dark:text-white">
                    3~4단계. 신구장 세부 커스터마이징 (실제 야구 규격 범위 자동 검증)
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="font-bold text-slate-600 dark:text-slate-300">신구장 이름</span>
                      <input
                        type="text"
                        value={customSpec.stadiumName}
                        onChange={(e) => setCustomSpec((p) => ({ ...p, stadiumName: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-600 dark:text-slate-300">구장 유형</span>
                      <select
                        value={customSpec.stadiumType}
                        onChange={(e) =>
                          setCustomSpec((p) => ({ ...p, stadiumType: e.target.value as StadiumType }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        <option value="개방형">개방형</option>
                        <option value="부분지붕형">부분지붕형</option>
                        <option value="돔구장">돔구장</option>
                        <option value="개폐식돔">개폐식돔</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-600 dark:text-slate-300">
                        최대 수용 인원: {liveNewEcon.sanitizedSpec.maxCapacity.toLocaleString()}석 (
                        {(selectedDesign?.minCapacity ?? 18000).toLocaleString()}~
                        {(selectedDesign?.maxCapacity ?? 38000).toLocaleString()}석)
                      </span>
                      <input
                        type="range"
                        min={selectedDesign?.minCapacity ?? 18000}
                        max={selectedDesign?.maxCapacity ?? 38000}
                        step={500}
                        value={liveNewEcon.sanitizedSpec.maxCapacity}
                        onChange={(e) =>
                          setCustomSpec((p) => ({ ...p, maxCapacity: Number(e.target.value) }))
                        }
                        className="w-full accent-sky-600"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-600 dark:text-slate-300">잔디 종류</span>
                      <select
                        value={customSpec.turfType}
                        onChange={(e) =>
                          setCustomSpec((p) => ({ ...p, turfType: e.target.value as StadiumTurfType }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        <option value="천연잔디">천연잔디</option>
                        <option value="인조잔디">인조잔디</option>
                        <option value="하이브리드잔디">하이브리드 잔디</option>
                      </select>
                    </label>
                  </div>

                  {/* Dimensions */}
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                      {(
                        [
                          ['leftM', '좌측(94~106m)', 94, 106, 1],
                          ['centerM', '중앙(118~128m)', 118, 128, 1],
                          ['rightM', '우측(94~106m)', 94, 106, 1],
                          ['fenceHeightM', '펜스높이(2.0~5.5m)', 2.0, 5.5, 0.1],
                        ] as const
                      ).map(([key, label, min, max, step]) => (
                        <label key={key} className="space-y-1">
                          <span className="text-[11px] font-bold text-slate-500">{label}</span>
                          <input
                            type="number"
                            min={min}
                            max={max}
                            step={step}
                            value={customSpec.dimensions[key]}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              if (!Number.isFinite(v)) return;
                              setCustomSpec((p) => {
                                const nextLeft = key === 'leftM' ? v : p.dimensions.leftM;
                                const nextCenter = key === 'centerM' ? v : p.dimensions.centerM;
                                const nextRight = key === 'rightM' ? v : p.dimensions.rightM;
                                return {
                                  ...p,
                                  dimensions: {
                                    ...p.dimensions,
                                    [key]: v,
                                    leftCenterM:
                                      key === 'leftM' || key === 'centerM'
                                        ? Math.round((nextLeft + nextCenter) / 2 + 4)
                                        : p.dimensions.leftCenterM,
                                    rightCenterM:
                                      key === 'rightM' || key === 'centerM'
                                        ? Math.round((nextRight + nextCenter) / 2 + 4)
                                        : p.dimensions.rightCenterM,
                                  },
                                };
                              });
                            }}
                            onBlur={() =>
                              setCustomSpec((p) => {
                                const clamped = Number(
                                  Math.min(
                                    max,
                                    Math.max(min, Number.isFinite(p.dimensions[key]) ? p.dimensions[key] : min)
                                  ).toFixed(1)
                                );
                                const nextLeft = key === 'leftM' ? clamped : p.dimensions.leftM;
                                const nextCenter = key === 'centerM' ? clamped : p.dimensions.centerM;
                                const nextRight = key === 'rightM' ? clamped : p.dimensions.rightM;
                                return {
                                  ...p,
                                  dimensions: {
                                    ...p.dimensions,
                                    [key]: clamped,
                                    leftCenterM:
                                      key === 'leftM' || key === 'centerM'
                                        ? Math.round((nextLeft + nextCenter) / 2 + 4)
                                        : p.dimensions.leftCenterM,
                                    rightCenterM:
                                      key === 'rightM' || key === 'centerM'
                                        ? Math.round((nextRight + nextCenter) / 2 + 4)
                                        : p.dimensions.rightCenterM,
                                  },
                                };
                              })
                            }
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-stats"
                          />
                        </label>
                      ))}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      KBO 공식 규격 제한: 좌·우 차이 ≤ 6m · 중앙은 좌·우측 중 긴 쪽보다 최소 14m 이상 (범위 초과 시 자동 보정)
                    </div>
                  </div>

                  {/* Amenities & Naming Rights */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <label className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-500">
                        프리미엄석 {customSpec.premiumSeatRatioPct}%
                      </span>
                      <input
                        type="range"
                        min={8}
                        max={28}
                        value={customSpec.premiumSeatRatioPct}
                        onChange={(e) =>
                          setCustomSpec((p) => ({ ...p, premiumSeatRatioPct: Number(e.target.value) }))
                        }
                        className="w-full accent-sky-600"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-500">
                        스카이박스 {customSpec.skyboxCount}실
                      </span>
                      <input
                        type="range"
                        min={10}
                        max={60}
                        value={customSpec.skyboxCount}
                        onChange={(e) =>
                          setCustomSpec((p) => ({ ...p, skyboxCount: Number(e.target.value) }))
                        }
                        className="w-full accent-sky-600"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-500">
                        선수단 시설 {customSpec.playerFacilityGrade}점
                      </span>
                      <input
                        type="range"
                        min={75}
                        max={98}
                        value={customSpec.playerFacilityGrade}
                        onChange={(e) =>
                          setCustomSpec((p) => ({ ...p, playerFacilityGrade: Number(e.target.value) }))
                        }
                        className="w-full accent-sky-600"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-bold text-slate-500">
                        관중 편의 {customSpec.fanAmenityGrade}점
                      </span>
                      <input
                        type="range"
                        min={75}
                        max={98}
                        value={customSpec.fanAmenityGrade}
                        onChange={(e) =>
                          setCustomSpec((p) => ({ ...p, fanAmenityGrade: Number(e.target.value) }))
                        }
                        className="w-full accent-sky-600"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="font-bold text-slate-600 dark:text-slate-300">구장 명명권 스폰서</span>
                      <input
                        type="text"
                        value={customSpec.namingRightsSponsor ?? ''}
                        onChange={(e) =>
                          setCustomSpec((p) => ({ ...p, namingRightsSponsor: e.target.value }))
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-slate-600 dark:text-slate-300">
                        명명권 연간 계약 (0~12억): {customSpec.namingRightsAnnualBillion}억
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={12}
                        step={0.5}
                        value={customSpec.namingRightsAnnualBillion}
                        onChange={(e) =>
                          setCustomSpec((p) => ({
                            ...p,
                            namingRightsAnnualBillion: Number(e.target.value),
                          }))
                        }
                        className="w-full accent-sky-600"
                      />
                    </label>
                  </div>

                  {/* Live Recalculated Economics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-xs font-mono-stats">
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] text-slate-500">재산정 총사업비</div>
                      <div className="text-sm font-black">{fmtB(liveNewEcon.totalCostBillion)}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] text-slate-500">예상 공사 기간</div>
                      <div className="text-sm font-black">{liveNewEcon.totalBuildDays}일</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] text-slate-500">예상 연 유지비</div>
                      <div className="text-sm font-black">{fmtB(liveNewEcon.estimatedAnnualMaintenanceBillion)}</div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                      <div className="text-[10px] text-slate-500">예상 연 매출 · PF</div>
                      <div className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                        {fmtB(liveNewEcon.estimatedAnnualRevenueBillion)} · {liveNewEcon.parkFactors.runs}/{liveNewEcon.parkFactors.hr}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveCustomSpec}
                    className={`w-full py-2.5 rounded-lg text-xs font-black cursor-pointer ${
                      isSpecDirty
                        ? 'bg-amber-500 text-slate-950 shadow-sm'
                        : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950'
                    }`}
                  >
                    {isSpecDirty
                      ? '3~4단계 변경 사항 저장 및 사업비 재확정 (필수)'
                      : '3~4단계 완료: 신구장 설계안 저장 및 사업비 확정'}
                  </button>
                </div>

                {/* Steps 5-8: Owner Approval -> Municipal Review -> Funding Plan -> Final Confirm */}
                <div className="lg:col-span-5 gm-card p-4 space-y-3.5">
                  <h4 className="text-sm font-black text-slate-900 dark:text-white">
                    5~8단계. 승인 절차 · 자금 조달 · 최종 착공 확정
                  </h4>

                  {isSpecDirty && (
                    <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 px-3 py-2 text-[11px] font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>3~4단계 사양이 변경되었습니다. 좌측 저장 버튼을 먼저 눌러 반영하세요.</span>
                    </div>
                  )}

                  {/* 5. Owner Approval */}
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold">5단계. 구단주 승인 요청</span>
                      {draftNewProj?.ownerApproval && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            draftNewProj.ownerApproval.approved
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {draftNewProj.ownerApproval.approved ? '승인 완료' : '보류'} ({draftNewProj.ownerApproval.score}점)
                        </span>
                      )}
                    </div>
                    {draftNewProj?.ownerApproval && (
                      <p className="text-[11px] text-slate-500">{draftNewProj.ownerApproval.reason}</p>
                    )}
                    <button
                      type="button"
                      disabled={!draftNewProj || isSpecDirty}
                      onClick={handleRequestOwnerApproval}
                      className="w-full py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                    >
                      구단주 승인 심사 요청
                    </button>
                  </div>

                  {/* 6. Municipal Review */}
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold">6단계. 지자체 및 관련 기관 협의</span>
                      {draftNewProj?.municipalApproval?.approved && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                          지원금 {fmtB(draftNewProj.municipalApproval.grantBillion)}
                        </span>
                      )}
                    </div>
                    {draftNewProj?.municipalApproval && (
                      <p className="text-[11px] text-slate-500">{draftNewProj.municipalApproval.reason}</p>
                    )}
                    <button
                      type="button"
                      disabled={!draftNewProj?.ownerApproval?.approved || isSpecDirty}
                      onClick={handleRequestMunicipalReview}
                      className="w-full py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                    >
                      지자체 협의 및 지원금 신청
                    </button>
                  </div>

                  {/* 7. Funding Plan */}
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3 space-y-2 text-xs">
                    <div className="font-bold">7단계. 자금 조달 계획 (보유 현금 직접 차감 + 부족분 장기 대출)</div>
                    {draftNewProj && (
                      <div className="space-y-1 text-[11px] font-mono-stats">
                        <div className="flex justify-between">
                          <span className="text-slate-500">총 신구장 사업비</span>
                          <span className="font-bold">{fmtB(draftNewProj.totalCostBillion)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">지자체 보조금</span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            -{fmtB(draftNewProj.fundingPlan.municipalityGrantBillion)}
                          </span>
                        </div>
                        {(() => {
                          const effectiveCash = effectiveClubCashInput;
                          const clubRequired = Number(
                            Math.max(
                              0,
                              draftNewProj.totalCostBillion -
                                draftNewProj.fundingPlan.municipalityGrantBillion
                            ).toFixed(2)
                          );
                          const liveLoanAmt = Number(
                            Math.max(0, clubRequired - effectiveCash).toFixed(2)
                          );
                          const rate = 0.038;
                          const yrs = Math.max(1, loanYearsInput);
                          const liveAnnualLoan =
                            liveLoanAmt > 0
                              ? Number(
                                  (
                                    (liveLoanAmt * rate * Math.pow(1 + rate, yrs)) /
                                    (Math.pow(1 + rate, yrs) - 1)
                                  ).toFixed(2)
                                )
                              : 0;
                          return (
                            <>
                              <div className="flex justify-between">
                                <span className="text-slate-500">구단 부담 필요액</span>
                                <span className="font-bold">{fmtB(clubRequired)}</span>
                              </div>
                              <div className="flex justify-between items-center pt-1 gap-2">
                                <span className="text-slate-500">
                                  보유 현금 차감 ({fmtB(effectiveCash)} / 최대 {fmtB(maxSliderCash)})
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="range"
                                    min={0}
                                    max={maxSliderCash}
                                    step={0.5}
                                    value={effectiveCash}
                                    disabled={maxSliderCash === 0}
                                    onChange={(e) => setClubCashInput(Number(e.target.value))}
                                    className="w-24 accent-sky-600"
                                  />
                                  <button
                                    type="button"
                                    disabled={maxSliderCash === 0}
                                    onClick={() => setClubCashInput(maxSliderCash)}
                                    className="px-1.5 py-0.5 rounded border border-sky-400/60 text-[10px] font-bold text-sky-700 dark:text-sky-300 hover:bg-sky-500/10 disabled:opacity-40 cursor-pointer"
                                  >
                                    최대
                                  </button>
                                </div>
                              </div>
                              <div className="flex justify-between items-center">
                                <span className="text-slate-500">부족분 장기 대출 ({loanYearsInput}년 · 연 3.8%)</span>
                                <input
                                  type="range"
                                  min={8}
                                  max={25}
                                  step={1}
                                  value={loanYearsInput}
                                  onChange={(e) => setLoanYearsInput(Number(e.target.value))}
                                  className="w-28 accent-sky-600"
                                />
                              </div>
                              <div className="flex justify-between text-rose-600 dark:text-rose-400">
                                <span>예상 대출금 / 연 상환금 (매년 보유 현금 차감)</span>
                                <span className="font-bold">
                                  {fmtB(liveLoanAmt)} / 연 {fmtB(liveAnnualLoan)}
                                </span>
                              </div>
                            </>
                          );
                        })()}
                      </div>
                    )}
                    <button
                      type="button"
                      disabled={!draftNewProj?.municipalApproval?.approved || isSpecDirty}
                      onClick={handleConfirmFundingPlan}
                      className={`w-full py-1.5 rounded-lg border font-bold disabled:opacity-40 cursor-pointer ${
                        isFundingDirty && draftNewProj?.municipalApproval?.approved && !isSpecDirty
                          ? 'border-amber-400 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                          : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {isFundingDirty
                        ? '변경된 자금 조달 계획 확정 (필수)'
                        : draftNewProj?.step === 'FINAL_CONFIRM'
                          ? '자금 조달 계획 확정 완료 (재조정 가능)'
                          : '자금 조달 계획 확정'}
                    </button>
                  </div>

                  {/* 8. Final Confirmation & Groundbreaking (Separate Button!) */}
                  <button
                    type="button"
                    disabled={
                      !draftNewProj?.ownerApproval?.approved ||
                      !draftNewProj?.municipalApproval?.approved ||
                      draftNewProj.step !== 'FINAL_CONFIRM' ||
                      isSpecDirty ||
                      isFundingDirty
                    }
                    onClick={handleConfirmConstruction}
                    className="w-full py-3 rounded-xl text-white text-xs font-black shadow-md disabled:opacity-40 cursor-pointer flex items-center justify-center gap-1.5"
                    style={{ backgroundColor: playerTeam.primaryColor }}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>8~9단계 최종 승인 및 신구장 착공 확정</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* 8. 구장 역사 (기존/신구장 영구 보존) */}
      {/* ===================================================================== */}
      {subTab === 'history' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 gm-card p-4 space-y-2.5">
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              구장 역사 아카이브 (구 구장 기록 영구 보존)
            </h3>
            <div className="space-y-1.5 max-h-[540px] overflow-y-auto">
              {allStadiumList.map((st) => {
                const active = selectedHistoryStadiumId === st.stadiumId;
                const stHist = stadiumSys.histories[st.stadiumId];
                const teamLabel =
                  st.homeTeams.length > 0
                    ? st.homeTeams.map((t) => KBO_TEAMS[t].shortName).join(' · ')
                    : stHist?.homeTeamsHistory?.length
                      ? `과거: ${Array.from(new Set(stHist.homeTeamsHistory.map((h) => KBO_TEAMS[h.teamId].shortName))).join(' · ')}`
                      : '구단 기록 없음';
                return (
                  <button
                    key={st.stadiumId}
                    type="button"
                    onClick={() => setSelectedHistoryStadiumId(st.stadiumId)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                      active
                        ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-400 text-slate-900 dark:text-white'
                        : 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200/70 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold truncate">{st.name}</span>
                      {st.isRetired ? (
                        <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px]">
                          이전 구장 보존
                        </span>
                      ) : st.isNewBuild ? (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                          신구장
                        </span>
                      ) : null}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      {teamLabel} · {st.openedYear}년 개장
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-8">
            {(() => {
              const st = stadiumSys.stadiums[selectedHistoryStadiumId] ?? playerStadium;
              const hist = stadiumSys.histories[st.stadiumId];
              return (
                <div className="gm-card p-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    <div className="sm:col-span-5">
                      <StadiumImage
                        imagePath={st.imagePath}
                        stadiumName={st.name}
                        teamId={st.homeTeams[0] ?? hist?.homeTeamsHistory[0]?.teamId}
                        stadiumType={st.stadiumType}
                        aspectClassName="h-44"
                      />
                    </div>
                    <div className="sm:col-span-7 space-y-2">
                      <h4 className="text-lg font-black text-slate-900 dark:text-white">{st.name}</h4>
                      <p className="text-xs text-slate-500">
                        개장: {hist?.openedDate ?? `${st.openedYear}년`} · 최근 경기: {hist?.lastGameDate ?? '기록 대기 중'}
                      </p>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60">
                          <div className="text-[10px] text-slate-500">구장 누적 관중</div>
                          <div className="font-black font-mono-stats">
                            {(hist?.totalCumulativeAttendance ?? 0).toLocaleString()}명
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/60">
                          <div className="text-[10px] text-slate-500">역대 매진 · 최다 관중</div>
                          <div className="font-black font-mono-stats">
                            {hist?.totalSellouts ?? 0}회 · {(hist?.maxSingleGameAttendance ?? 0).toLocaleString()}명
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Milestones: First Hit / First HR / First Win / KS */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                      <div className="text-[10px] font-bold text-slate-500 mb-1">첫 안타 기록</div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {hist?.firstHit?.detail ?? '커리어 첫 경기 대기 중'}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                      <div className="text-[10px] font-bold text-slate-500 mb-1">첫 홈런 기록</div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {hist?.firstHomeRun?.detail ?? '커리어 첫 홈런 대기 중'}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                      <div className="text-[10px] font-bold text-slate-500 mb-1">첫 홈 승리 기록</div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {hist?.firstWin?.detail ?? '커리어 첫 승리 대기 중'}
                      </div>
                    </div>
                  </div>

                  {/* Korean Series & Titles */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-1">
                      <div className="font-bold flex items-center gap-1 text-amber-600 dark:text-amber-400">
                        <Award className="w-3.5 h-3.5" />
                        <span>한국시리즈 개최 &amp; 우승 기록</span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        개최 시즌:{' '}
                        {hist && hist.koreanSeriesHosted.length > 0
                          ? hist.koreanSeriesHosted.map((k) => `${k.season}년(${k.games}G)`).join(', ')
                          : '없음'}
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        우승 확정:{' '}
                        {hist && hist.championshipsWonHere.length > 0
                          ? hist.championshipsWonHere
                              .map((c) => `${c.season}년 ${KBO_TEAMS[c.teamId].shortName}`)
                              .join(', ')
                          : '없음'}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-1">
                      <div className="font-bold flex items-center gap-1 text-sky-600 dark:text-sky-400">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>명명권 및 연고·구단 이력</span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        사용 구단:{' '}
                        {hist?.homeTeamsHistory
                          .map((r) => `${KBO_TEAMS[r.teamId].shortName}(${r.fromSeason}~${r.toSeason ?? '현재'})`)
                          .join(', ')}
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        명명권:{' '}
                        {hist && hist.namingRightsHistory.length > 0
                          ? hist.namingRightsHistory.map((n) => `${n.sponsorName ?? n.newName}(${n.season}~)`).join(', ')
                          : st.namingSponsor ?? '미계약'}
                      </div>
                    </div>
                  </div>

                  {/* Relocations & Remodel Logs */}
                  {hist && (hist.remodelHistory.length > 0 || hist.relocationHistory.length > 0) && (
                    <div className="space-y-1.5 text-xs">
                      <div className="font-bold text-slate-900 dark:text-white">증축 · 리모델링 · 신구장 이전 연대기</div>
                      {hist.relocationHistory.map((r, i) => (
                        <div key={`rel-${i}`} className="px-3 py-1.5 rounded bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200">
                          [{r.date}] {KBO_TEAMS[r.teamId].shortName}: {r.fromStadiumName} → {r.toStadiumName} 이전
                        </div>
                      ))}
                      {hist.remodelHistory.map((c, i) => (
                        <div
                          key={`con-${i}`}
                          className="flex justify-between px-3 py-1.5 rounded bg-slate-50 dark:bg-slate-900/60"
                        >
                          <span>
                            <strong>{c.title}</strong> — {c.summary}
                          </span>
                          <span className="font-mono-stats text-slate-500">{c.date}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};

export const StadiumManagementView = React.memo(StadiumManagementViewInner);
StadiumManagementView.displayName = 'StadiumManagementView';
