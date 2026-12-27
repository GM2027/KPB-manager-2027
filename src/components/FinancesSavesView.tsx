import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Building2,
  Check,
  Copy,
  CopyPlus,
  Download,
  HardDrive,
  History,
  Pencil,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import {
  CORPORATE_SPONSORS,
  DEFAULT_INVESTMENTS,
  FACILITY_UPGRADES,
  getActiveOneTimeSpendOptions,
  getTeamSponsorChoices,
  OneTimeSpendDef,
  TEAM_STARTING_CASH_BILLION,
  TICKET_PRICE_CONFIG,
} from '../data/financesData';
import {
  formatKrwBillionKorean,
  getFinancialInvestmentRecommendations,
} from '../engine/franchiseSystems';
import {
  ClubFinancialStatusRow,
  computeAllClubsFinancialStatus,
} from '../engine/clubFinancesEngine';
import { computeSalaryCapSummary, repairFacility } from '../engine/deepFranchise';
import {
  computeLeagueSalaryCapTable,
  designateFranchiseExceptionPlayer,
  formatBillionExactKorean,
  formatManwonKorean,
  getAnnualKboCapManwon,
  getAnnualKboFloorManwon,
  getEligibleFranchiseExceptionPlayers,
  getPlayerClubTenureSeasons,
} from '../engine/salaryCapEngine';
import { computeClubFranchiseMerchandise } from '../engine/franchiseStarEngine';
import {
  CLUB_INVESTMENT_PROGRAMS,
  getClubInvestmentLevel,
  getTotalClubInvestmentSeasonCost,
  setClubInvestmentLevel,
} from '../engine/clubInvestmentEngine';
import type { ClubInvestmentId } from '../types/kbo';
import {
  getCurrentSeasonBudgetBillion,
  getLatestSeasonBudgetRecord,
  SEASON_BUDGET_MAX_CHANGE_PCT,
} from '../engine/seasonBudgetEngine';
import {
  executeOneTimeClubSpend,
  getOneTimeClubSpendStatus,
  initializeStartingFunds,
  negotiateCorporateSponsor,
  ONE_TIME_SPEND_COOLDOWN_GAMES,
  previewNegotiatedSponsorTerms,
  setTicketPricePolicy,
  SponsorNegotiationOptions,
  upgradeClubFacility,
} from '../engine/transactions';
import {
  CareerSummaryItem,
  formatStorageBytes,
  getLastSaveError,
  getStorageUsageReport,
  getSyncStorageUsageSnapshot,
  listBackupsForCareer,
  listBackupsForCareerAsync,
  listContinueOptions,
  MAX_AUTO_SAVE_BACKUPS,
  restoreCareerFromBackupAsync,
  saveManualCareer,
  StorageUsageReport,
} from '../storage/careerStorage';
import {
  copyCareerSaveJsonToClipboard,
  downloadCareerSaveJson,
  exportCareerByIdDownloadAsync,
} from '../utils/saveExport';
import { CareerSave, ClubFinancialHealthGrade, ClubInvestments, TeamId, TicketPricePolicy } from '../types/kbo';
import { AnimatedNumber } from './AnimatedNumber';
import { SponsorLogo } from './SponsorLogo';
import { TeamLogo } from './TeamLogo';

interface FinancesSavesViewProps {
  career: CareerSave;
  savedCareers?: CareerSummaryItem[];
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
  onImportJson: (raw: string) => void;
  onSaveAsNewSlot?: (customLabel: string) => boolean | void;
  onSwitchCareer?: (careerId: string) => void;
  onRenameCareer?: (careerId: string, newLabel: string) => void;
  onDeleteCareer?: (careerId: string) => void;
}

export const FinancesSavesView: React.FC<FinancesSavesViewProps> = ({
  career,
  savedCareers = [],
  onUpdateCareer,
  onImportJson,
  onSaveAsNewSlot,
  onSwitchCareer,
  onRenameCareer,
  onDeleteCareer,
}) => {
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [showSponsorPicker, setShowSponsorPicker] = useState(
    !career.finances.sponsor || career.finances.sponsor.status === '만료'
  );
  const [showSponsorCompare, setShowSponsorCompare] = useState(false);
  const [showAllSponsors, setShowAllSponsors] = useState(false);
  const [sponsorTierFilter, setSponsorTierFilter] = useState<'전체' | '프리미엄' | '메이저' | '스탠다드'>('전체');
  const [negYears, setNegYears] = useState<1 | 2 | 3>(2);
  const [negFocus, setNegFocus] = useState<NonNullable<SponsorNegotiationOptions['focus']>>('균형');
  const [importText, setImportText] = useState('');
  const [capCenterTab, setCapCenterTab] = useState<'payroll' | 'league' | 'history'>('payroll');
  const [leagueFinSort, setLeagueFinSort] = useState<'cash' | 'net' | 'payroll' | 'cap' | 'budget'>('cash');
  const [expandedFinanceTeam, setExpandedFinanceTeam] = useState<TeamId | null>(null);
  const [newSlotName, setNewSlotName] = useState(
    `${KBO_TEAMS[career.playerTeamId].shortName} ${career.season}시즌 ${career.gamesPlayed}G 백업`
  );
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renamingText, setRenamingText] = useState('');
  const [saveRefreshTick, setSaveRefreshTick] = useState(0);
  const [storageUsage, setStorageUsage] = useState<StorageUsageReport>(() =>
    getSyncStorageUsageSnapshot()
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void getStorageUsageReport().then((report) => {
      if (active) setStorageUsage(report);
    });
    return () => {
      active = false;
    };
  }, [career.updatedAt, savedCareers.length, saveRefreshTick]);

  const displayedSavedCareers = (() => {
    void saveRefreshTick;
    const live = listContinueOptions().savedCareers;
    return live.length >= savedCareers.length ? live : savedCareers;
  })();

  const [backups, setBackups] = useState<CareerSave[]>(() => listBackupsForCareer(career.careerId));
  useEffect(() => {
    let active = true;
    const syncList = listBackupsForCareer(career.careerId);
    setBackups(syncList);
    void listBackupsForCareerAsync(career.careerId).then((asyncList) => {
      if (active) setBackups(asyncList);
    });
    return () => {
      active = false;
    };
  }, [career.careerId, career.updatedAt, saveRefreshTick]);
  const investments = career.finances.investments ?? DEFAULT_INVESTMENTS;
  const teamInfo = KBO_TEAMS[career.playerTeamId];
  const baseTeamCash = TEAM_STARTING_CASH_BILLION[career.playerTeamId] ?? 150;
  const activeSponsor = career.finances.sponsor ?? null;

  const ticketRev = career.finances.ticketRevenueBillion ?? 0;
  const uniformRev = career.finances.uniformRevenueBillion ?? 0;
  const sponsorRev = career.finances.sponsorRevenueBillion ?? 0;
  const postingRev = career.finances.postingRevenueBillion ?? 0;
  const operatingExp = career.finances.operatingExpenseBillion ?? 0;
  const merchCogs = career.finances.merchCogsBillion ?? 0;
  const travelExp = career.finances.travelExpenseBillion ?? 0;
  const payrollPaid = career.finances.payrollPaidBillion ?? 0;
  const incentivePaid = career.finances.incentivePaidBillion ?? 0;
  const currentTicketPolicy: TicketPricePolicy = career.finances.ticketPricePolicy ?? '표준';
  const activeSpendOptions = getActiveOneTimeSpendOptions(career.finances.activeSpendOfferIds);
  const spendStatus = getOneTimeClubSpendStatus(career);
  const investmentRecs = getFinancialInvestmentRecommendations(career);

  const handleInitFunds = () => {
    try {
      const { nextCareer, backupSnapshot } = initializeStartingFunds(career);
      onUpdateCareer(nextCareer, backupSnapshot);
      setNotice({
        type: 'ok',
        text: `${career.playerTeamId} 기본 운영자금 ${baseTeamCash.toFixed(1)}억 원이 편성되었습니다.`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : '자금 편성 오류' });
    }
  };

  const handleSelectSponsor = (sponsorId: string) => {
    try {
      const { nextCareer, backupSnapshot } = negotiateCorporateSponsor(career, sponsorId, {
        contractYears: negYears,
        focus: negFocus,
      });
      onUpdateCareer(nextCareer, backupSnapshot);
      setShowSponsorPicker(false);
      setNotice({
        type: 'ok',
        text: `${nextCareer.finances.sponsor?.name} ${negYears}년 스폰서 계약이 체결되었습니다 (${negFocus} 조건).`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : '스폰서 계약 오류' });
    }
  };

  const handleUpgradeFacility = (key: keyof ClubInvestments) => {
    try {
      const { nextCareer, backupSnapshot } = upgradeClubFacility(career, key);
      onUpdateCareer(nextCareer, backupSnapshot);
      setNotice({ type: 'ok', text: '구단 시설 투자가 완료되었습니다.' });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : '시설 투자 오류' });
    }
  };

  const handleRepairFacility = (target: 'stadium' | 'academy' | 'medical' | 'marketing') => {
    try {
      const { nextCareer, backupSnapshot, costBillion } = repairFacility(career, target);
      onUpdateCareer(nextCareer, backupSnapshot);
      setNotice({
        type: 'ok',
        text: `시설 유지보수·대보수를 완료했습니다 (컨디션 100% 회복 · ${costBillion}억 원 집행).`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : '시설 보수 오류' });
    }
  };

  const salaryCap = computeSalaryCapSummary(career, career.playerTeamId);
  const facCond = career.finances.facilityCondition ?? {
    stadium: 88,
    academy: 86,
    medical: 86,
    marketing: 88,
    lastMaintSeason: career.season,
  };
  const ownerCap = career.finances.ownerBudgetCapBillion ?? 135;

  const handleOneTimeSpend = (spendId: OneTimeSpendDef['id']) => {
    try {
      const { nextCareer, backupSnapshot, resultNote } = executeOneTimeClubSpend(career, spendId);
      onUpdateCareer(nextCareer, backupSnapshot);
      setNotice({
        type: 'ok',
        text: `${resultNote ? `${resultNote} ([드래프트]에서 좁아진 예상 범위를 확인하세요) · ` : ''}구단 자금 집행이 완료되었습니다. 사용한 프로그램은 새 프로그램으로 교체되었습니다.`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : '자금 집행 오류' });
    }
  };

  const handleSetInvestmentLevel = (id: ClubInvestmentId, level: number) => {
    try {
      const { nextCareer, backupSnapshot, chargedBillion } = setClubInvestmentLevel(career, id, level);
      onUpdateCareer(nextCareer, backupSnapshot);
      setNotice({
        type: 'ok',
        text:
          level === 0
            ? '투자 프로그램을 중단했습니다. 다음 시즌부터 회비가 청구되지 않습니다.'
            : chargedBillion > 0
              ? `투자 프로그램을 Lv.${level}로 운영합니다. (이번 시즌 회비 ${chargedBillion}억 원 결제)`
              : `투자 프로그램 레벨을 Lv.${level}로 조정했습니다. (이번 시즌 회비는 이미 결제됨)`,
      });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : '투자 프로그램 설정 오류' });
    }
  };

  const handleSetTicketPolicy = (policy: TicketPricePolicy) => {
    const { nextCareer, backupSnapshot } = setTicketPricePolicy(career, policy);
    onUpdateCareer(nextCareer, backupSnapshot);
    setNotice({
      type: 'ok',
      text: `홈 경기장 티켓 가격 정책을 [${TICKET_PRICE_CONFIG[policy].label}]으로 변경했습니다.`,
    });
  };

  const handleDownloadJson = () => {
    try {
      const result = downloadCareerSaveJson(career);
      setNotice({
        type: 'ok',
        text: `현재 세이브를 ${result.filename} (${result.formattedSize}) 파일로 내보냈습니다.`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '세이브 JSON 내보내기에 실패했습니다.',
      });
    }
  };

  const handleCopyJson = async () => {
    try {
      const result = await copyCareerSaveJsonToClipboard(career);
      setNotice({
        type: 'ok',
        text: `현재 세이브 JSON (${result.formattedSize})을 클립보드에 복사했습니다.`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '세이브 JSON 복사에 실패했습니다.',
      });
    }
  };

  const handleExportSlotJson = async (careerId: string) => {
    try {
      const result = await exportCareerByIdDownloadAsync(careerId);
      setNotice({
        type: 'ok',
        text: `슬롯 [${result.career.label}]을 ${result.filename} (${result.formattedSize}) 파일로 내보냈습니다.`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '세이브 슬롯 내보내기에 실패했습니다.',
      });
    }
  };

  const handleExportBackupJson = (backupCareer: CareerSave, idx: number) => {
    try {
      const result = downloadCareerSaveJson(backupCareer, `backup${idx + 1}`);
      setNotice({
        type: 'ok',
        text: `롤링 백업 #${idx + 1}을 ${result.filename} (${result.formattedSize}) 파일로 내보냈습니다.`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '백업 내보내기에 실패했습니다.',
      });
    }
  };

  const handleRestoreBackup = async (idx: number) => {
    try {
      const restored = await restoreCareerFromBackupAsync(career.careerId, idx);
      if (!restored) {
        setNotice({
          type: 'err',
          text: `롤링 백업 #${idx + 1} 데이터를 불러오지 못했습니다. 목록을 새로고침한 뒤 다시 시도해주세요.`,
        });
        return;
      }
      onUpdateCareer(restored);
      setSaveRefreshTick((t) => t + 1);
      setNotice({
        type: 'ok',
        text: `롤링 백업 #${idx + 1} (${restored.version}) 상태로 복원했습니다.`,
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : '롤링 백업 복원 중 오류가 발생했습니다.',
      });
    }
  };

  const handleManualSave = () => {
    const { ok, savedCareer } = saveManualCareer(career);
    if (ok) {
      setSaveRefreshTick((t) => t + 1);
      setNotice({
        type: 'ok',
        text: `수동 저장 슬롯 [${savedCareer.label}]에 압축 저장했습니다. (자동 저장 슬롯과 분리 보관)`,
      });
      void getStorageUsageReport().then(setStorageUsage);
    } else {
      setNotice({
        type: 'err',
        text:
          getLastSaveError() ??
          '저장공간 부족으로 수동 저장에 실패했습니다. 기존 세이브 데이터는 안전하게 보호되었습니다.',
      });
    }
  };

  const tailoredSponsors = getTeamSponsorChoices(career.playerTeamId);
  const filteredSponsors = CORPORATE_SPONSORS.filter(
    (s) => sponsorTierFilter === '전체' || s.tier === sponsorTierFilter
  );

  return (
    <div className="space-y-4">
      {notice && (
        <div
          className={`p-3 rounded border text-xs font-medium ${
            notice.type === 'err'
              ? 'border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400'
              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Finances Overview: Cash, Sponsor, Revenue Breakdown, Unpaid Obligations */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-base font-extrabold">
            <TeamLogo teamId={career.playerTeamId} size="sm" />
            <Wallet className="w-4 h-4 text-orange-600" />
            <span>{teamInfo.name} 재정 · 스폰서 · 운영수지</span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-stats">
            인기도 {career.teams[career.playerTeamId].popularity}/100 · 평균객단가 {teamInfo.ticketPriceAvg.toLocaleString()}원 · 시리즈 운영비 -{teamInfo.operatingCostPerSeriesBillion.toFixed(2)}억
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {/* 1. Available Cash Balance */}
          <div className="p-3.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-col justify-between gap-2">
            <div>
              <div className="text-slate-500">보유 현금 잔액</div>
              <div className="text-xl font-extrabold font-mono-stats text-emerald-700 dark:text-emerald-400 mt-1">
                {career.finances.cashBalanceBillion === null ? (
                  '미편성'
                ) : (
                  <AnimatedNumber
                    value={career.finances.cashBalanceBillion}
                    decimals={2}
                    durationMs={650}
                    countOnMount
                    suffix="억 원"
                  />
                )}
              </div>
              <div className="text-[11px] text-slate-400 font-mono-stats mt-0.5">
                {career.finances.startingCashBillion !== undefined
                  ? `구단 초기자금: ${career.finances.startingCashBillion.toFixed(1)}억 · 지출 ${career.finances.seasonExpenseBillion.toFixed(2)}억`
                  : `편성 기준: ${baseTeamCash.toFixed(1)}억 원`}
              </div>
            </div>
            {career.finances.cashBalanceBillion === null && (
              <button
                type="button"
                onClick={handleInitFunds}
                className="w-full py-1.5 px-2.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px]"
              >
                {career.playerTeamId} 기본 자금 {baseTeamCash}억 편성
              </button>
            )}
          </div>

          {/* 2. Main Corporate Sponsor */}
          <div className="p-3.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-col justify-between gap-2">
            <div>
              <div className="text-slate-500 flex items-center justify-between">
                <span>메인 스폰서 계약</span>
                {activeSponsor && (
                  <span
                    className={`text-[10px] font-bold ${
                      activeSponsor.status === '만료'
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-orange-600 dark:text-orange-400'
                    }`}
                  >
                    {activeSponsor.status === '만료'
                      ? '만료 (재계약 필요)'
                      : `${activeSponsor.tier} · 잔여 ${activeSponsor.yearsRemaining ?? activeSponsor.contractYears ?? 1}년`}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 mt-1.5">
                {activeSponsor && <SponsorLogo sponsor={activeSponsor} size="sm" />}
                <div className="min-w-0">
                  <div className="text-sm font-extrabold truncate">
                    {activeSponsor ? activeSponsor.name : '미계약'}
                  </div>
                  {activeSponsor && (
                    <div className="text-[10px] text-slate-500 truncate">{activeSponsor.industry}</div>
                  )}
                </div>
              </div>
              <div className="text-[11px] text-slate-400 font-mono-stats mt-1">
                {activeSponsor
                  ? `시리즈 ${activeSponsor.perSeriesBonusBillion} · 승 +${activeSponsor.winBonusBillion} · 관중 +${activeSponsor.attendanceBonusBillion ?? 0.2}억`
                  : '기업 선택·조건 협상 시 계약금 즉시 입금'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowSponsorPicker((v) => !v)}
              className={`w-full py-1 px-2 rounded font-semibold text-[11px] ${
                activeSponsor?.status === '만료'
                  ? 'bg-orange-600 hover:bg-orange-700 text-white'
                  : 'border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {showSponsorPicker
                ? '스폰서 협상 닫기'
                : activeSponsor?.status === '만료'
                ? '만료 스폰서 재협상'
                : activeSponsor
                ? '스폰서 협상/변경'
                : '스폰서 협상 열기'}
            </button>
          </div>

          {/* 3. Season Revenue & Operating Expense Breakdown */}
          <div className="p-3.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
            <div className="text-slate-500">시즌 매출 · 구단 운영비</div>
            <div className="text-xl font-extrabold font-mono-stats mt-1">
              <AnimatedNumber value={career.finances.seasonRevenueBillion} decimals={2} durationMs={650} countOnMount suffix="억 원" />
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-stats mt-1 space-y-0.5">
              <div className="flex justify-between">
                <span>티켓 · MD 판매</span>
                <span>
                  {ticketRev.toFixed(1)}억 / {uniformRev.toFixed(1)}억
                </span>
              </div>
              <div className="flex justify-between">
                <span>스폰서 · 포스팅 정산</span>
                <span>
                  {sponsorRev.toFixed(1)}억 / {postingRev.toFixed(1)}억
                </span>
              </div>
              <div className="flex justify-between text-red-600 dark:text-red-400">
                <span>운영 · 원정 · 원가</span>
                <span>
                  -{(operatingExp + travelExp + merchCogs).toFixed(2)}억
                </span>
              </div>
              {(payrollPaid > 0 || incentivePaid > 0) && (
                <div className="flex justify-between text-amber-600 dark:text-amber-400">
                  <span>정기연봉 · 옵션/인센티브</span>
                  <span>
                    -{payrollPaid.toFixed(1)}억 / -{incentivePaid.toFixed(1)}억
                  </span>
                </div>
              )}
              {((career.finances.signingBonusPaidBillion ?? 0) > 0 ||
                (career.finances.deadMoneyPaidBillion ?? 0) > 0 ||
                (career.finances.compensationPaidBillion ?? 0) > 0) && (
                <div className="flex justify-between text-rose-600 dark:text-rose-400">
                  <span>계약금 · 보상금 · 방출 데드머니</span>
                  <span>
                    -{(career.finances.signingBonusPaidBillion ?? 0).toFixed(1)}억 / -
                    {(career.finances.compensationPaidBillion ?? 0).toFixed(1)}억 / -
                    {(career.finances.deadMoneyPaidBillion ?? 0).toFixed(1)}억
                  </span>
                </div>
              )}
              {(() => {
                const myDeadMoney = (career.finances.deadMoneyEntries ?? []).filter(
                  (d) => d.remainingSeasons > 0 && d.teamId === career.playerTeamId
                );
                if (myDeadMoney.length === 0) return null;
                return (
                  <div className="flex justify-between text-rose-500">
                    <span>방출 잔여 보장 계약 ({myDeadMoney.length}명)</span>
                    <span>
                      연{' '}
                      {myDeadMoney
                        .reduce((s, d) => s + d.annualObligationBillion, 0)
                        .toFixed(2)}
                      억
                    </span>
                  </div>
                );
              })()}
              {career.finances.spendingFrozenReason &&
                career.finances.cashBalanceBillion !== null &&
                career.finances.cashBalanceBillion < 0 && (
                <div className="pt-1 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                  ⚠ {career.finances.spendingFrozenReason}
                </div>
              )}
            </div>
          </div>

          {/* 4. Unpaid Contract Obligations */}
          <div className="p-3.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
            <div className="text-slate-500">계약 의무 자동 정산 잔액 (원화 / 달러)</div>
            <div className="text-lg font-extrabold font-mono-stats mt-1">
              <AnimatedNumber value={career.finances.krwUnpaidBillion} decimals={2} durationMs={650} countOnMount suffix="억" /> +{' '}
              <AnimatedNumber value={career.finances.usdUnpaid} useLocale durationMs={650} countOnMount prefix="$" />
            </div>
            <div className="text-[11px] text-slate-400 font-mono-stats mt-0.5">
              지급 누적: {career.finances.krwCashPaidBillion.toFixed(2)}억 / $
              {career.finances.usdCashPaid.toLocaleString()}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 truncate" title={career.finances.perazaContractNote}>
              {career.finances.perazaContractNote}
            </div>
          </div>
        </div>

        {/* Ticket Pricing Policy & Fan Sentiment Bar */}
        <div className="p-3.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
          <div className="space-y-0.5">
            <div className="font-bold flex items-center gap-2">
              <span>홈 티켓 가격 정책</span>
              <span className="font-mono-stats text-orange-600 dark:text-orange-400">
                팬 여론 {career.teams[career.playerTeamId]?.fanSentiment ?? 65}/100
              </span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              성적·티켓 가격·라이벌전 결과에 따라 홈 관중 수요와 상품 판매가 변동됩니다.
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 shrink-0">
            {(['저가', '표준', '프리미엄'] as TicketPricePolicy[]).map((pol) => {
              const cfg = TICKET_PRICE_CONFIG[pol];
              const active = currentTicketPolicy === pol;
              return (
                <button
                  key={pol}
                  type="button"
                  onClick={() => handleSetTicketPolicy(pol)}
                  className={`px-3 py-1.5 rounded border text-left transition-colors ${
                    active
                      ? 'bg-orange-600 text-white border-orange-600'
                      : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="font-bold">{cfg.label}</div>
                  <div className={`text-[10px] ${active ? 'text-white/85' : 'text-slate-500'}`}>
                    {cfg.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Franchise Star Merchandise Revenue & Club Reputation */}
        {(() => {
          const merch = computeClubFranchiseMerchandise(career, career.playerTeamId);
          const seasonMerch = career.finances.franchiseMerchRevenueBillion ?? 0;
          const rep = career.teams[career.playerTeamId]?.clubReputation ?? 70;
          return (
            <div className="p-3.5 rounded border border-amber-500/35 bg-amber-50/35 dark:bg-amber-950/15 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold flex items-center gap-2 text-amber-800 dark:text-amber-300">
                  <span>프랜차이즈 스타 기념상품 매출 · 구단 평판</span>
                  <span className="font-mono-stats text-slate-700 dark:text-slate-200">
                    구단 평판 {rep}/100
                  </span>
                </div>
                <div className="font-mono-stats text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  연간 예상 {merch.annualTotalBillion.toFixed(2)}억 · 시즌 누적 +{seasonMerch.toFixed(2)}억
                </div>
              </div>
              {merch.stars.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {merch.stars.map((s) => (
                    <div
                      key={s.playerId}
                      className="px-2.5 py-1 rounded border border-amber-500/30 bg-white/80 dark:bg-slate-900/80 font-mono-stats text-[11px]"
                    >
                      <strong className="text-slate-900 dark:text-white">{s.playerName}</strong>{' '}
                      <span className="text-amber-700 dark:text-amber-300">{s.tier}</span> · 인기 {s.popularityIndex} · 연 {s.annualMerchBillion.toFixed(1)}억
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[11px] text-slate-500">
                  현재 구단에 등록된 프랜차이즈 스타(준프랜차이즈 이상)가 없습니다.
                </div>
              )}
              <div className="text-[10px] text-slate-500">
                ※ 프랜차이즈 스타 등급·기념상품 매출은 KBO 경쟁균형세 예외 선수(7시즌 이상 1명 50% 제외) 지정과 엄격히 별도로 관리됩니다.
              </div>
            </div>
          );
        })()}

        {/* 제11구단 창단 전용 자금 · 가입 예치금 · 구단 최초 기록 요약 */}
        {career.expansion && (() => {
          const ef = career.expansion.finances;
          const ep = career.expansion.profile;
          const milestones = Object.values(career.expansion.milestones ?? {}).filter(Boolean);
          const curSupport = ef.specialSupportBySeason?.[career.season] ?? 0;
          return (
            <div className="p-4 rounded-lg border border-indigo-500/35 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-extrabold text-indigo-900 dark:text-indigo-200">
                  제11구단 창단 재정 분리 현황 — {ep.name} ({ep.parentCompanyName} · {ep.parentCompanyTier})
                </div>
                <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-mono-stats font-bold text-[11px]">
                  고유 구단 ID: {ep.franchiseId}
                </span>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 font-mono-stats">
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80">
                  <div className="text-[10px] font-sans text-slate-500">창단 전용 자금 (운영비 분리)</div>
                  <div className="text-sm font-black mt-0.5">{ef.totalFoundingFundBillion}억 원</div>
                  <div className="text-[10px] font-sans text-slate-500">가입 30 · 발전 100 · 시설 70</div>
                </div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80">
                  <div className="text-[10px] font-sans text-slate-500">KBO 가입 예치금 (제한 자금)</div>
                  <div className="text-sm font-black mt-0.5 text-amber-700 dark:text-amber-300">
                    {ef.securityDepositRefunded ? '100억 반환 완료' : `${ef.securityDepositBillion}억 예치 중`}
                  </div>
                  <div className="text-[10px] font-sans text-slate-500">
                    {ef.securityDepositRefunded ? '5년 참가 요건 충족' : `${ef.securityDepositRefundSeason}시즌 반환 예정`}
                  </div>
                </div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80">
                  <div className="text-[10px] font-sans text-slate-500">특별지명 보상 / 초기선수단금</div>
                  <div className="text-sm font-black mt-0.5">
                    {ef.specialDraftCompSpentBillion}/{ef.specialDraftCompBudgetBillion}억 · {ef.initialRosterFundSpentBillion.toFixed(1)}/{ef.initialRosterFundBillion}억
                  </div>
                  <div className="text-[10px] font-sans text-slate-500">연간 운영비 중복 차감 금지</div>
                </div>
                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80">
                  <div className="text-[10px] font-sans text-slate-500">{career.season} 연간 운영비 / 특별지원</div>
                  <div className="text-sm font-black mt-0.5 text-emerald-700 dark:text-emerald-300">
                    기본 {ef.baseAnnualOperatingBudgetBillion}억 + 지원 {curSupport}억
                  </div>
                  <div className="text-[10px] font-sans text-slate-500">연간 상한 최대 180억 준수</div>
                </div>
              </div>
              {milestones.length > 0 && (
                <div className="pt-2 border-t border-indigo-500/20 space-y-1.5">
                  <div className="text-[11px] font-extrabold text-indigo-800 dark:text-indigo-300">
                    구단 창단 공식 역사 및 최초 기록 ({milestones.length}건 달성)
                  </div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                    {milestones.map((m) => (
                      <div key={m!.key} className="px-2.5 py-1.5 rounded bg-white/80 dark:bg-slate-900/70 border border-indigo-500/20 text-[11px]">
                        <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between gap-1">
                          <span>{m!.label}</span>
                          <span className="font-mono-stats text-[10px] text-slate-500">{m!.date}</span>
                        </div>
                        <div className="text-[10px] text-slate-600 dark:text-slate-400 truncate" title={m!.detail}>
                          {m!.detail}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* Corporate Sponsor Negotiation & Comparison Panel */}
        {showSponsorPicker && (
          <div className="border border-orange-500/30 bg-orange-50/40 dark:bg-orange-950/10 rounded-md p-4 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Building2 className="w-4 h-4 text-orange-600" />
                <span>{teamInfo.name} 맞춤 스폰서십 3대 선택지 · 조건 협상</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="flex items-center gap-1 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 p-0.5">
                  {([1, 2, 3] as const).map((yr) => (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => setNegYears(yr)}
                      className={`px-2 py-0.5 rounded font-mono-stats font-semibold ${
                        negYears === yr ? 'bg-orange-600 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {yr}년
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-1 border border-slate-300 dark:border-slate-700 rounded bg-white dark:bg-slate-900 p-0.5">
                  {(['균형', '계약금', '승리보너스', '관중보너스'] as const).map((fc) => (
                    <button
                      key={fc}
                      type="button"
                      onClick={() => setNegFocus(fc)}
                      className={`px-2 py-0.5 rounded font-semibold ${
                        negFocus === fc ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900' : ''
                      }`}
                    >
                      {fc}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllSponsors((v) => !v)}
                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                >
                  {showAllSponsors ? '구단 맞춤 3곳만 보기' : `리그 전체 ${CORPORATE_SPONSORS.length}개 기업 보기`}
                </button>
              </div>
            </div>

            {/* Club-Specific 3 Differentiated Choices */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {tailoredSponsors.map((baseSp) => {
                const sp = previewNegotiatedSponsorTerms(baseSp, {
                  contractYears: negYears,
                  focus: negFocus,
                });
                const isSignedActive = activeSponsor?.id === sp.id && activeSponsor.status !== '만료';
                const canRenewSame = activeSponsor?.id === sp.id && activeSponsor.status === '만료';
                return (
                  <div
                    key={sp.id}
                    className={`p-3.5 rounded border bg-white dark:bg-slate-900 flex flex-col justify-between gap-2.5 ${
                      isSignedActive
                        ? 'border-emerald-600'
                        : baseSp.recommended
                        ? 'border-orange-500/80'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900">
                          {baseSp.strategyLabel}
                        </span>
                        {baseSp.recommended && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-orange-600 text-white">
                            <Sparkles className="w-2.5 h-2.5" /> 추천
                          </span>
                        )}
                      </div>
                      <div className="flex items-start gap-2.5">
                        <SponsorLogo sponsor={sp} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-extrabold truncate">{sp.name}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {sp.industry} · {sp.tier}
                          </div>
                        </div>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                        {baseSp.fitReason}
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                      <div className="font-mono-stats space-y-0.5">
                        <div className="flex justify-between">
                          <span className="text-slate-500">협상 계약금 ({negYears}년)</span>
                          <span className="font-bold text-emerald-700 dark:text-emerald-400">
                            +{sp.signingBonusBillion}억 원
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">시리즈 / 1승 / 관중</span>
                          <span>
                            +{sp.perSeriesBonusBillion} / +{sp.winBonusBillion} / +{sp.attendanceBonusBillion}억
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">유니폼 MD 보너스</span>
                          <span className="font-bold text-orange-600 dark:text-orange-400">
                            +{sp.merchBoostPct}%
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isSignedActive}
                        onClick={() => handleSelectSponsor(sp.id)}
                        className={`w-full py-1.5 rounded font-bold flex items-center justify-center gap-1 ${
                          isSignedActive
                            ? 'border border-emerald-500/40 text-emerald-700 dark:text-emerald-400'
                            : 'bg-orange-600 hover:bg-orange-700 text-white'
                        }`}
                      >
                        {isSignedActive && <Check className="w-3.5 h-3.5" />}
                        <span>
                          {isSignedActive
                            ? '현재 계약 중'
                            : canRenewSame
                            ? '이 기업과 재계약'
                            : '이 조건으로 계약 체결'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {showAllSponsors && (
              <div className="space-y-3 pt-3 border-t border-orange-500/20">
                <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    {(['전체', '프리미엄', '메이저', '스탠다드'] as const).map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        onClick={() => setSponsorTierFilter(tier)}
                        className={`px-2.5 py-1 rounded font-semibold border ${
                          sponsorTierFilter === tier
                            ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-transparent'
                            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
                        }`}
                      >
                        {tier}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSponsorCompare((v) => !v)}
                    className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
                  >
                    {showSponsorCompare ? '카드 보기' : '조건 비교표'}
                  </button>
                </div>

                {showSponsorCompare ? (
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded bg-white dark:bg-slate-900">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500">
                    <tr>
                      <th className="py-2 px-3">스폰서 기업</th>
                      <th className="py-2 px-2">업종</th>
                      <th className="py-2 px-2">등급</th>
                      <th className="py-2 px-2 text-right">협상 계약금</th>
                      <th className="py-2 px-2 text-right">시리즈</th>
                      <th className="py-2 px-2 text-right">승리</th>
                      <th className="py-2 px-2 text-right">관중</th>
                      <th className="py-2 px-2 text-right">유니폼 MD</th>
                      <th className="py-2 px-3 text-right">체결</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono-stats">
                    {filteredSponsors.map((baseSp) => {
                      const sp = previewNegotiatedSponsorTerms(baseSp, {
                        contractYears: negYears,
                        focus: negFocus,
                      });
                      const isActive = activeSponsor?.id === sp.id && activeSponsor.status !== '만료';
                      return (
                        <tr key={sp.id}>
                          <td className="py-2 px-3 font-sans">
                            <div className="flex items-center gap-2 font-bold">
                              <SponsorLogo sponsor={sp} size="sm" />
                              <span>{sp.name}</span>
                            </div>
                          </td>
                          <td className="py-2 px-2 font-sans text-slate-500">{sp.industry}</td>
                          <td className="py-2 px-2 font-sans">{sp.tier}</td>
                          <td className="py-2 px-2 text-right font-bold text-emerald-700 dark:text-emerald-400">
                            +{sp.signingBonusBillion}억
                          </td>
                          <td className="py-2 px-2 text-right">+{sp.perSeriesBonusBillion}억</td>
                          <td className="py-2 px-2 text-right">+{sp.winBonusBillion}억</td>
                          <td className="py-2 px-2 text-right">+{sp.attendanceBonusBillion}억</td>
                          <td className="py-2 px-2 text-right text-orange-600 dark:text-orange-400">
                            +{sp.merchBoostPct}%
                          </td>
                          <td className="py-2 px-3 text-right font-sans">
                            <button
                              type="button"
                              disabled={isActive}
                              onClick={() => handleSelectSponsor(sp.id)}
                              className="px-2.5 py-1 rounded bg-orange-600 text-white font-semibold disabled:opacity-40"
                            >
                              {isActive ? '계약중' : activeSponsor?.status === '만료' ? '재계약' : '체결'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {filteredSponsors.map((baseSp) => {
                  const sp = previewNegotiatedSponsorTerms(baseSp, {
                    contractYears: negYears,
                    focus: negFocus,
                  });
                  const isSignedActive = activeSponsor?.id === sp.id && activeSponsor.status !== '만료';
                  const canRenewSame = activeSponsor?.id === sp.id && activeSponsor.status === '만료';
                  return (
                    <div
                      key={sp.id}
                      className={`p-3 rounded border bg-white dark:bg-slate-900 flex flex-col justify-between gap-2.5 ${
                        isSignedActive
                          ? 'border-emerald-600'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start gap-2">
                          <SponsorLogo sponsor={sp} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-extrabold truncate">{sp.name}</span>
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 shrink-0">
                                {sp.tier}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">{sp.industry}</div>
                          </div>
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                          {sp.description}
                        </div>
                      </div>

                      <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                        <div className="font-mono-stats space-y-0.5">
                          <div className="flex justify-between">
                            <span className="text-slate-500">협상 계약금 ({negYears}년)</span>
                            <span className="font-bold text-emerald-700 dark:text-emerald-400">
                              +{sp.signingBonusBillion}억 원
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">시리즈 / 1승 / 관중</span>
                            <span>
                              +{sp.perSeriesBonusBillion} / +{sp.winBonusBillion} / +{sp.attendanceBonusBillion}억
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-500">유니폼 MD 보너스</span>
                            <span className="font-bold text-orange-600 dark:text-orange-400">
                              +{sp.merchBoostPct}%
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isSignedActive}
                          onClick={() => handleSelectSponsor(sp.id)}
                          className={`w-full py-1.5 rounded font-bold flex items-center justify-center gap-1 ${
                            isSignedActive
                              ? 'border border-emerald-500/40 text-emerald-700 dark:text-emerald-400'
                              : 'bg-orange-600 hover:bg-orange-700 text-white'
                          }`}
                        >
                          {isSignedActive && <Check className="w-3.5 h-3.5" />}
                          <span>
                            {isSignedActive
                              ? '현재 계약 중'
                              : canRenewSame
                              ? '이 기업과 재계약'
                              : activeSponsor
                              ? '협상 조건으로 체결'
                              : '계약 체결'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* #3: Smart Financial Investment Recommendations TOP 3 */}
      {investmentRecs.length > 0 && (
        <div className="border border-emerald-500/40 bg-emerald-50/40 dark:bg-emerald-950/15 rounded-md p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-extrabold text-emerald-800 dark:text-emerald-300">
              <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>단장실 자금 투자 추천 TOP {investmentRecs.length}</span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              현재 보유 현금 · 구장 인기도 · 부상/피로 · 유망주 비중 기반 자동 분석
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {investmentRecs.map((rec) => (
              <div
                key={rec.id}
                className="p-3.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col justify-between gap-2.5 text-xs"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        rec.priority === '최우선'
                          ? 'bg-orange-600 text-white'
                          : rec.priority === '추천'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {rec.priority}
                    </span>
                    <span className="font-mono-stats font-extrabold text-orange-600 dark:text-orange-400">
                      {formatKrwBillionKorean(rec.costBillion)}
                    </span>
                  </div>
                  <div className="font-extrabold text-slate-900 dark:text-white leading-snug">
                    {rec.title}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                    {rec.reason}
                  </p>
                  <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    기대 효과: {rec.expectedEffect}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!rec.canAfford}
                  onClick={() => {
                    if (rec.kind === 'facility') {
                      handleUpgradeFacility(rec.targetKey as keyof ClubInvestments);
                    } else {
                      handleOneTimeSpend(rec.targetKey as OneTimeSpendDef['id']);
                    }
                  }}
                  className={`w-full py-1.5 rounded text-xs font-bold transition-colors ${
                    rec.canAfford
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'border border-slate-300 dark:border-slate-700 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  {career.finances.cashBalanceBillion === null
                    ? '먼저 기본 자금을 편성하세요'
                    : rec.canAfford
                    ? `추천 투자 즉시 집행 (${formatKrwBillionKorean(rec.costBillion)})`
                    : `보유 현금 부족 (${formatKrwBillionKorean(rec.costBillion)} 필요)`}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* KBO 10개 구단 전체 재정 상태 현황 */}
      {(() => {
        const allClubRows = computeAllClubsFinancialStatus(career);
        const sortedClubRows = [...allClubRows].sort((a, b) => {
          switch (leagueFinSort) {
            case 'net':
              return b.seasonNetBillion - a.seasonNetBillion || b.cashBalanceBillion - a.cashBalanceBillion;
            case 'payroll':
              return b.totalAnnualPayrollBillion - a.totalAnnualPayrollBillion;
            case 'cap':
              return b.salaryCap.teamTop40PayrollBillion - a.salaryCap.teamTop40PayrollBillion;
            case 'budget':
              return b.ownerBudgetCapBillion - a.ownerBudgetCapBillion;
            case 'cash':
            default:
              return b.cashBalanceBillion - a.cashBalanceBillion;
          }
        });
        const avgCash =
          allClubRows.reduce((s, r) => s + r.cashBalanceBillion, 0) / Math.max(1, allClubRows.length);
        const avgPayroll =
          allClubRows.reduce((s, r) => s + r.totalAnnualPayrollBillion, 0) / Math.max(1, allClubRows.length);
        const healthyCount = allClubRows.filter((r) => r.healthGrade === '풍부' || r.healthGrade === '안정').length;
        const tightCount = allClubRows.length - healthyCount;

        const healthBadgeClass = (grade: ClubFinancialHealthGrade) => {
          switch (grade) {
            case '풍부':
              return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
            case '안정':
              return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
            case '주의':
              return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
            case '긴축':
              return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
          }
        };

        return (
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3.5 text-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div>
                <div className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-orange-600" />
                  <span>KBO {getActiveTeamIds(career).length}개 구단 재정 상태 현황 ({career.season}시즌)</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono-stats">
                  리그 평균 보유현금 {avgCash.toFixed(1)}억 · 평균 총연봉 {avgPayroll.toFixed(1)}억 · 건전(풍부/안정) {healthyCount}구단 / 주의·긴축 {tightCount}구단 · 구단 클릭 시 수지 상세
                </div>
              </div>
              <div className="flex flex-wrap rounded border border-slate-200 dark:border-slate-700 overflow-hidden self-start">
                {(
                  [
                    { id: 'cash', label: '보유 현금' },
                    { id: 'net', label: '시즌 순수지' },
                    { id: 'payroll', label: '총 연봉' },
                    { id: 'cap', label: '샐러리캡' },
                    { id: 'budget', label: '예산 한도' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLeagueFinSort(opt.id)}
                    className={`px-2 py-1 text-[11px] font-bold transition-colors ${
                      leagueFinSort === opt.id
                        ? 'bg-orange-600 text-white'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500">
                  <tr>
                    <th className="py-2 px-3">구단</th>
                    <th className="py-2 px-2 text-center">재정 상태</th>
                    <th className="py-2 px-2 text-right">보유 현금</th>
                    <th className="py-2 px-2 text-right">시즌 수익 / 지출</th>
                    <th className="py-2 px-2 text-right">시즌 순수지</th>
                    <th className="py-2 px-2 text-right">연간 총연봉</th>
                    <th className="py-2 px-2 text-right">상위 40인 캡</th>
                    <th className="py-2 px-3">예산 한도 · 스폰서</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sortedClubRows.map((row: ClubFinancialStatusRow) => {
                    const isExpanded = expandedFinanceTeam === row.teamId;
                    const capHeadroom = row.salaryCap.capBillion - row.salaryCap.teamTop40PayrollBillion;
                    return (
                      <React.Fragment key={row.teamId}>
                        <tr
                          onClick={() =>
                            setExpandedFinanceTeam((prev) => (prev === row.teamId ? null : row.teamId))
                          }
                          className={`cursor-pointer transition-colors ${
                            row.isPlayerTeam
                              ? 'bg-orange-500/8 hover:bg-orange-500/12 font-semibold'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-2 px-3 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <TeamLogo teamId={row.teamId} size="xs" />
                              <div>
                                <div className="flex items-center gap-1.5 text-slate-900 dark:text-white font-bold">
                                  <span>{KBO_TEAMS[row.teamId].shortName}</span>
                                  {row.isPlayerTeam && (
                                    <span className="px-1 py-px rounded text-[9px] font-extrabold bg-orange-600 text-white">
                                      내 구단
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-400 font-mono-stats">
                                  인기 {row.popularity}
                                  {row.winPct !== null ? ` · 승률 ${row.winPct.toFixed(3).replace(/^0/, '')}` : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2 px-2 text-center whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 rounded border text-[10px] font-extrabold ${healthBadgeClass(
                                row.healthGrade
                              )}`}
                            >
                              {row.healthGrade}
                            </span>
                          </td>
                          <td
                            className={`py-2 px-2 text-right font-mono-stats font-extrabold whitespace-nowrap ${
                              row.cashUnallocated
                                ? 'text-slate-400'
                                : row.cashBalanceBillion < 50
                                ? 'text-rose-600 dark:text-rose-400'
                                : row.cashBalanceBillion >= 200
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-900 dark:text-white'
                            }`}
                          >
                            {row.cashUnallocated ? '미편성' : `${row.cashBalanceBillion.toFixed(1)}억`}
                          </td>
                          <td className="py-2 px-2 text-right font-mono-stats text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            +{row.seasonRevenueBillion.toFixed(1)} / -{row.seasonExpenseBillion.toFixed(1)}억
                          </td>
                          <td
                            className={`py-2 px-2 text-right font-mono-stats font-bold whitespace-nowrap ${
                              row.seasonNetBillion > 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : row.seasonNetBillion < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-500'
                            }`}
                          >
                            {row.seasonNetBillion > 0 ? '+' : ''}
                            {row.seasonNetBillion.toFixed(1)}억
                          </td>
                          <td className="py-2 px-2 text-right font-mono-stats font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            {row.totalAnnualPayrollBillion.toFixed(1)}억
                          </td>
                          <td className="py-2 px-2 text-right font-mono-stats whitespace-nowrap">
                            <div className="font-bold text-slate-900 dark:text-white">
                              {row.salaryCap.teamTop40PayrollBillion.toFixed(1)}억
                            </div>
                            <div
                              className={`text-[10px] ${
                                row.salaryCap.overCapBillion > 0
                                  ? 'text-rose-600 dark:text-rose-400 font-bold'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {row.salaryCap.overCapBillion > 0
                                ? `초과 +${row.salaryCap.overCapBillion.toFixed(1)}억`
                                : `여유 ${capHeadroom.toFixed(1)}억`}
                            </div>
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            <div className="font-mono-stats font-semibold text-slate-700 dark:text-slate-200">
                              예산 {row.ownerBudgetCapBillion.toFixed(0)}억
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate max-w-[150px]">
                              {row.sponsorName}
                            </div>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="bg-slate-50/90 dark:bg-slate-950/70">
                            <td colSpan={8} className="px-4 py-3">
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[11px]">
                                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
                                  <div className="font-bold text-slate-700 dark:text-slate-200">시즌 누적 수익 구성</div>
                                  <div className="flex justify-between font-mono-stats">
                                    <span className="text-slate-500">티켓 입장 수익</span>
                                    <span className="font-semibold">+{row.ticketRevenueBillion.toFixed(1)}억</span>
                                  </div>
                                  <div className="flex justify-between font-mono-stats">
                                    <span className="text-slate-500">유니폼 · 굿즈</span>
                                    <span className="font-semibold">+{row.uniformRevenueBillion.toFixed(1)}억</span>
                                  </div>
                                  <div className="flex justify-between font-mono-stats">
                                    <span className="text-slate-500">스폰서 후원금</span>
                                    <span className="font-semibold">+{row.sponsorRevenueBillion.toFixed(1)}억</span>
                                  </div>
                                </div>
                                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
                                  <div className="font-bold text-slate-700 dark:text-slate-200">연간 연봉 · 시즌 지출</div>
                                  <div className="flex justify-between font-mono-stats">
                                    <span className="text-slate-500">국내 선수 / 외인·아쿼</span>
                                    <span className="font-semibold">
                                      {row.domesticPayrollBillion.toFixed(1)}억 / {row.foreignPayrollBillion.toFixed(1)}억
                                    </span>
                                  </div>
                                  <div className="flex justify-between font-mono-stats">
                                    <span className="text-slate-500">코칭스태프 연간 보수</span>
                                    <span className="font-semibold">{row.coachPayrollBillion.toFixed(1)}억</span>
                                  </div>
                                  <div className="flex justify-between font-mono-stats">
                                    <span className="text-slate-500">누적 보수 / 운영·원가 지출</span>
                                    <span className="font-semibold text-rose-600 dark:text-rose-400">
                                      -{row.payrollExpenseBillion.toFixed(1)} / -{row.operatingExpenseBillion.toFixed(1)}억
                                    </span>
                                  </div>
                                </div>
                                <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-1">
                                  <div className="font-bold text-slate-700 dark:text-slate-200">재정 건전성 진단</div>
                                  <div className="text-slate-600 dark:text-slate-300 leading-relaxed">
                                    {row.healthSummary}
                                  </div>
                                  <div className="text-[10px] text-slate-400 font-mono-stats pt-0.5">
                                    메인 스폰서: {row.sponsorName} · 예상 제재금 {row.salaryCap.totalProjectedPenaltyBillion.toFixed(2)}억
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* KBO Competitive Balance Tax (Salary Cap & Floor) Complete Management Center */}
      {(() => {
        const eligibleExceptionPlayers = getEligibleFranchiseExceptionPlayers(career, career.playerTeamId);
        const leagueCapTable = computeLeagueSalaryCapTable(career);
        const seasonHistory = [...(career.competitiveBalance?.seasonHistory ?? [])].reverse();
        const capBySeason = [0, 1, 2]
          .map((d) => `${salaryCap.season + d} ${formatManwonKorean(getAnnualKboCapManwon(salaryCap.season + d))}`)
          .join(' · ');
        const floorManwon = getAnnualKboFloorManwon(salaryCap.season);
        const capRatioPct = Math.min(130, (salaryCap.teamTop40PayrollBillion / Math.max(1, salaryCap.capBillion)) * 100);

        const handleSetFranchiseException = (playerId: string | null) => {
          try {
            setNotice(null);
            const { nextCareer, backupSnapshot } = designateFranchiseExceptionPlayer(career, playerId);
            onUpdateCareer(nextCareer, backupSnapshot);
            const targetName = playerId ? career.players[playerId]?.name : null;
            setNotice({
              type: 'ok',
              text: targetName
                ? `${targetName} 선수를 프랜차이즈 예외 선수로 지정했습니다 (산정 보수 50% 제외).`
                : '프랜차이즈 예외 선수 지정을 해제했습니다.',
            });
          } catch (err) {
            setNotice({
              type: 'err',
              text: err instanceof Error ? err.message : '프랜차이즈 예외 선수 지정 오류',
            });
          }
        };

        return (
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-4 text-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
              <div>
                <div className="font-extrabold text-sm text-slate-900 dark:text-white">
                  KBO 경쟁균형세(샐러리캡 · 하한액) 공식 관리 센터
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono-stats">
                  상한(매년 상향): {capBySeason}
                  {floorManwon !== null ? ` | ${salaryCap.season} 하한 ${formatManwonKorean(floorManwon)}` : ''} · 구단주 예산 {ownerCap.toFixed(0)}억
                </div>
              </div>
              <div className="flex rounded border border-slate-200 dark:border-slate-700 overflow-hidden self-start">
                {(
                  [
                    { id: 'payroll', label: '공식 보수·예외' },
                    { id: 'league', label: `${getActiveTeamIds(career).length}구단 현황` },
                    { id: 'history', label: `시즌별 이력 (${seasonHistory.length})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCapCenterTab(t.id)}
                    className={`px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      capCenterTab === t.id
                        ? 'bg-orange-600 text-white'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 4 Key KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {career.season} 상위 40인 공식 보수
                </div>
                <div className="text-base font-black font-mono-stats text-slate-900 dark:text-white mt-0.5">
                  {formatBillionExactKorean(salaryCap.teamTop40PayrollBillion)}
                </div>
                <div className="text-[11px] mt-0.5 font-mono-stats">
                  {salaryCap.overCapBillion > 0 ? (
                    <span className="text-rose-600 dark:text-rose-400 font-bold">
                      상한 +{formatBillionExactKorean(salaryCap.overCapBillion)} 초과 (연속 {salaryCap.exceedCount}회)
                    </span>
                  ) : (
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      여유 {formatBillionExactKorean(Math.max(0, salaryCap.capBillion - salaryCap.teamTop40PayrollBillion))}
                    </span>
                  )}
                </div>
                <div className="mt-2 h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded overflow-hidden">
                  <div
                    className={`h-full ${
                      salaryCap.overCapBillion > 0
                        ? 'bg-rose-500'
                        : capRatioPct > 90
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, capRatioPct)}%` }}
                  />
                </div>
              </div>

              <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">시즌 종료 시 예상 제재금</div>
                <div
                  className={`text-base font-black font-mono-stats mt-0.5 ${
                    salaryCap.totalProjectedPenaltyBillion > 0
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {formatBillionExactKorean(salaryCap.totalProjectedPenaltyBillion)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {salaryCap.draftPenaltyWarning ? (
                    <span className="text-rose-600 dark:text-rose-400 font-bold">
                      3년 연속 초과: 100% + 차기 1R 9단계 하락
                    </span>
                  ) : salaryCap.overCapBillion > 0 ? (
                    `초과액의 ${salaryCap.luxuryTaxRatePct}% · 시즌 종료 후 1회 차감`
                  ) : (
                    '미초과 시 연속 초과 횟수 0회 초기화'
                  )}
                </div>
              </div>

              <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {salaryCap.floorEnabled
                    ? `${career.season} 하한액 기준`
                    : salaryCap.floorExemptUntilSeason
                    ? '하한액 (신생 구단 면제 중)'
                    : '하한액 제도 (2027 도입)'}
                </div>
                <div className="text-base font-black font-mono-stats text-slate-900 dark:text-white mt-0.5">
                  {salaryCap.floorEnabled && salaryCap.floorManwon !== null
                    ? formatManwonKorean(salaryCap.floorManwon)
                    : `2027년 ${formatManwonKorean(getAnnualKboFloorManwon(2027) ?? 606538)}`}
                </div>
                <div className="text-[11px] mt-0.5 font-mono-stats">
                  {salaryCap.floorEnabled ? (
                    salaryCap.underFloorBillion > 0 ? (
                      <span className="text-rose-600 dark:text-rose-400 font-bold">
                        미달 -{formatBillionExactKorean(salaryCap.underFloorBillion)} (제재 {salaryCap.floorPenaltyRatePct}%)
                      </span>
                    ) : (
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">하한 기준 충족</span>
                    )
                  ) : salaryCap.floorExemptUntilSeason ? (
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      창단 초기 {salaryCap.floorExemptUntilSeason}시즌까지 하한 미달 제재·구단주 평가 감점 없음
                    </span>
                  ) : (
                    <span className="text-slate-500 dark:text-slate-400">2027시즌부터 과소 지출 제재 적용</span>
                  )}
                </div>
              </div>

              <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">시즌 누적 보수·제재 지출</div>
                <div className="text-base font-black font-mono-stats text-slate-900 dark:text-white mt-0.5">
                  보수 {(career.finances.payrollPaidBillion ?? 0).toFixed(1)}억 · 제재{' '}
                  {(career.finances.luxuryTaxPaidBillion ?? 0).toFixed(2)}억
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {salaryCap.pendingDraftPenaltyForSeason
                    ? `${salaryCap.pendingDraftPenaltyForSeason} 드래프트 1R 9단계 하락 확정`
                    : '시즌 종료 시 구단 자금에서 1회만 정산'}
                </div>
              </div>
            </div>

            {/* Franchise Exception Player Selector (7+ seasons tenure, 50% off) */}
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="font-extrabold text-slate-900 dark:text-white">
                  프랜차이즈 예외 선수 지정 (현 구단 7시즌 이상 소속 등록 이력 1명 · 산정 보수 50% 제외)
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  {salaryCap.franchiseExceptionPlayerName ? (
                    <>
                      현재 지정: <strong>{salaryCap.franchiseExceptionPlayerName}</strong> · 절감액{' '}
                      <strong className="font-mono-stats text-emerald-700 dark:text-emerald-400">
                        -{formatBillionExactKorean(salaryCap.franchiseExceptionSavedBillion)}
                      </strong>{' '}
                      (제외 전 {salaryCap.grossTop40PayrollBillion.toFixed(2)}억 → 반영 후{' '}
                      {salaryCap.teamTop40PayrollBillion.toFixed(2)}억 · 최초 자동 지정, 언제든 변경·해제 가능)
                    </>
                  ) : (
                    '지정된 예외 선수가 없습니다. 7시즌 이상 등록된 프랜차이즈 핵심 선수 1명을 선택해 경쟁균형세 부담을 경감하세요.'
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <select
                  value={salaryCap.franchiseExceptionPlayerId ?? ''}
                  onChange={(e) => handleSetFranchiseException(e.target.value || null)}
                  className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                >
                  <option value="">예외 선수 미지정</option>
                  {eligibleExceptionPlayers.map((ep) => {
                    const tenure = getPlayerClubTenureSeasons(ep);
                    return (
                      <option key={ep.id} value={ep.id}>
                        {ep.name} ({ep.position} · 소속 {tenure}시즌 · 연봉 {ep.contract.annualSalary.toFixed(2)}억)
                      </option>
                    );
                  })}
                </select>
                {salaryCap.franchiseExceptionPlayerId && (
                  <button
                    type="button"
                    onClick={() => handleSetFranchiseException(null)}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold"
                  >
                    해제
                  </button>
                )}
              </div>
            </div>

            {/* Sub-Tab 1: Top-40 Official Counted Payroll Breakdown */}
            {capCenterTab === 'payroll' && (
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500">
                    <tr>
                      <th className="py-2 px-3">선수</th>
                      <th className="py-2 px-2">구단 등록</th>
                      <th className="py-2 px-2">다년계약 자동 산정식</th>
                      <th className="py-2 px-2 text-right">기본 산정</th>
                      <th className="py-2 px-3 text-right">최종 반영액</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(salaryCap.topContributors ?? []).map((c) => (
                      <tr key={c.playerId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-1.5 px-3 font-bold text-slate-900 dark:text-white">
                          {c.playerName}{' '}
                          <span className="font-normal text-slate-500">({c.position})</span>
                          {c.isException && (
                            <span className="ml-1.5 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-400">
                              [예외 -50%]
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-2 font-mono-stats text-slate-500">
                          {c.clubTenureSeasons}시즌
                        </td>
                        <td className="py-1.5 px-2 text-[11px] font-mono-stats text-slate-600 dark:text-slate-300">
                          {c.formulaLabel}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono-stats text-slate-500">
                          {c.baseCountedBillion.toFixed(2)}억
                        </td>
                        <td className="py-1.5 px-3 text-right font-mono-stats font-extrabold text-slate-900 dark:text-white">
                          {c.countedBillion.toFixed(2)}억
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Sub-Tab 2: All 10 KBO Clubs Identical Rules Table */}
            {capCenterTab === 'league' && (
              <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500">
                    <tr>
                      <th className="py-2 px-3">구단</th>
                      <th className="py-2 px-2">프랜차이즈 예외</th>
                      <th className="py-2 px-2 text-right">공식 상위 40인</th>
                      <th className="py-2 px-2 text-right">상한 대비</th>
                      <th className="py-2 px-2 text-right">연속 초과</th>
                      <th className="py-2 px-3 text-right">예상 제재금</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {leagueCapTable.map(({ teamId, summary }) => {
                      const isMine = teamId === career.playerTeamId;
                      return (
                        <tr
                          key={teamId}
                          className={
                            isMine
                              ? 'bg-orange-500/5 font-bold'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }
                        >
                          <td className="py-1.5 px-3">
                            <div className="flex items-center gap-2">
                              <TeamLogo teamId={teamId} size="xs" />
                              <span className="text-slate-900 dark:text-white">
                                {KBO_TEAMS[teamId].name}
                              </span>
                            </div>
                          </td>
                          <td className="py-1.5 px-2 text-[11px] text-slate-600 dark:text-slate-300">
                            {summary.franchiseExceptionPlayerName
                              ? `${summary.franchiseExceptionPlayerName} (-${summary.franchiseExceptionSavedBillion.toFixed(2)}억)`
                              : '-'}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-stats font-bold text-slate-900 dark:text-white">
                            {summary.teamTop40PayrollBillion.toFixed(2)}억
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-stats">
                            {summary.overCapBillion > 0 ? (
                              <span className="text-rose-600 dark:text-rose-400 font-bold">
                                +{summary.overCapBillion.toFixed(2)}억
                              </span>
                            ) : summary.floorEnabled && summary.underFloorBillion > 0 ? (
                              <span className="text-sky-600 dark:text-sky-400 font-bold">
                                하한 -{summary.underFloorBillion.toFixed(2)}억
                              </span>
                            ) : (
                              <span className="text-emerald-700 dark:text-emerald-400">
                                여유 {(summary.capBillion - summary.teamTop40PayrollBillion).toFixed(2)}억
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-stats">
                            {summary.exceedCount > 0 ? (
                              <span className={summary.exceedCount >= 3 ? 'text-rose-600 dark:text-rose-400 font-extrabold' : ''}>
                                {summary.exceedCount}년차{summary.exceedCount >= 3 ? ' (1R -9)' : ''}
                              </span>
                            ) : (
                              '0회'
                            )}
                          </td>
                          <td className="py-1.5 px-3 text-right font-mono-stats font-bold text-amber-700 dark:text-amber-400">
                            {summary.totalProjectedPenaltyBillion > 0
                              ? `${summary.totalProjectedPenaltyBillion.toFixed(2)}억`
                              : '0억'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Sub-Tab 3: Historical Season-End Settlement Ledger */}
            {capCenterTab === 'history' && (
              seasonHistory.length === 0 ? (
                <div className="p-4 text-center text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded">
                  아직 확정된 시즌 종료 경쟁균형세 정산 이력이 없습니다. 시즌 종료 시 {getActiveTeamIds(career).length}개 구단 전체 기록이 이곳에 보존됩니다.
                </div>
              ) : (
                <div className="overflow-x-auto max-h-64 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 dark:bg-slate-800/80 sticky top-0 text-slate-500">
                      <tr>
                        <th className="py-2 px-3">시즌</th>
                        <th className="py-2 px-2">구단</th>
                        <th className="py-2 px-2 text-right">공식 보수 / 상한</th>
                        <th className="py-2 px-2 text-right">초과·하한 상태</th>
                        <th className="py-2 px-2 text-right">확정 제재금</th>
                        <th className="py-2 px-3">비고</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {seasonHistory.map((rec, idx) => (
                        <tr
                          key={`${rec.season}-${rec.teamId}-${idx}`}
                          className={rec.teamId === career.playerTeamId ? 'bg-orange-500/5 font-semibold' : ''}
                        >
                          <td className="py-1.5 px-3 font-mono-stats">{rec.season}</td>
                          <td className="py-1.5 px-2">
                            <div className="flex items-center gap-1.5">
                              <TeamLogo teamId={rec.teamId} size="xs" />
                              <span>{KBO_TEAMS[rec.teamId].shortName}</span>
                            </div>
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-stats">
                            {rec.top40PayrollBillion.toFixed(2)}억 / {rec.capBillion.toFixed(2)}억
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-stats">
                            {rec.overCapBillion > 0 ? (
                              <span className="text-rose-600 dark:text-rose-400 font-bold">
                                +{rec.overCapBillion.toFixed(2)}억 ({rec.exceedStreakAfter}년)
                              </span>
                            ) : rec.underFloorBillion > 0 ? (
                              <span className="text-sky-600 dark:text-sky-400 font-bold">
                                하한 -{rec.underFloorBillion.toFixed(2)}억
                              </span>
                            ) : (
                              <span className="text-emerald-700 dark:text-emerald-400">정상 (초기화)</span>
                            )}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-stats font-bold text-amber-700 dark:text-amber-400">
                            {rec.totalPenaltyBillion > 0 ? `${rec.totalPenaltyBillion.toFixed(2)}억` : '0억'}
                          </td>
                          <td className="py-1.5 px-3 text-[11px] text-slate-500">
                            {rec.draftPenaltyTriggered
                              ? `${rec.season + 1} 드래프트 1R 9단계 하락`
                              : rec.franchiseExceptionPlayerName
                              ? `예외: ${rec.franchiseExceptionPlayerName}`
                              : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            )}
          </div>
        );
      })()}

      {/* Club Investments (Facilities Lv 1->5) + Facility Degradation Maintenance (#4) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold">
              <ArrowUpCircle className="w-4 h-4 text-orange-600" />
              <span>구단 인프라 시설 투자 & 노후화 유지보수</span>
            </div>
            <span className="text-[11px] text-slate-500">
              시설별 시즌당 1단계 증축 · 시즌 진행에 따라 노후화 (AI 구단도 규모별 연동)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {FACILITY_UPGRADES.map((fac) => {
              const curLv = investments[fac.key] ?? 1;
              const isMax = curLv >= 5;
              const upgradedThisSeason =
                career.finances.facilityUpgradeSeasons?.[fac.key] === career.season;
              const nextCost = !isMax ? fac.costsByNextLevel[curLv + 1] : 0;
              const canAfford =
                !upgradedThisSeason &&
                career.finances.cashBalanceBillion !== null &&
                career.finances.cashBalanceBillion >= nextCost;
              const condKey: 'stadium' | 'academy' | 'medical' | 'marketing' =
                fac.key === 'stadiumLevel'
                  ? 'stadium'
                  : fac.key === 'academyLevel'
                  ? 'academy'
                  : fac.key === 'medicalLevel'
                  ? 'medical'
                  : 'marketing';
              const condVal = facCond[condKey] ?? 85;
              const needsRepair = condVal < 95;
              const estRepairCost = Number(
                Math.max(1.5, (100 - condVal) * (condKey === 'stadium' ? 0.14 : condKey === 'marketing' ? 0.08 : 0.1)).toFixed(1)
              );
              return (
                <div
                  key={fac.key}
                  className="p-3.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold">{fac.name}</span>
                      <span className="text-xs font-mono-stats font-bold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 shrink-0">
                        Lv.{curLv}/5
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {fac.shortDesc}
                    </p>
                    <div className="text-[11px] font-semibold text-orange-600 dark:text-orange-400">
                      {fac.effectPerLevel}
                    </div>
                    <div className="pt-1">
                      <div className="flex items-center justify-between text-[11px] font-mono-stats">
                        <span className="text-slate-500">시설 컨디션 (노후화)</span>
                        <span
                          className={`font-bold ${
                            condVal < 60
                              ? 'text-rose-600 dark:text-rose-400'
                              : condVal < 80
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {condVal.toFixed(0)}%
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            condVal < 60 ? 'bg-rose-500' : condVal < 80 ? 'bg-amber-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(10, condVal))}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    {needsRepair ? (
                      <button
                        type="button"
                        onClick={() => handleRepairFacility(condKey)}
                        className="px-2.5 py-1.5 rounded text-[11px] font-bold border border-indigo-500/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white transition-colors"
                      >
                        유지보수 ({estRepairCost}억)
                      </button>
                    ) : (
                      <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        컨디션 최상
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={isMax || upgradedThisSeason || !canAfford}
                      onClick={() => handleUpgradeFacility(fac.key)}
                      className={`px-3 py-1.5 rounded text-xs font-bold font-mono-stats ${
                        isMax || upgradedThisSeason
                          ? 'border border-slate-300 dark:border-slate-700 text-slate-400'
                          : canAfford
                          ? 'bg-orange-600 hover:bg-orange-700 text-white'
                          : 'border border-slate-300 dark:border-slate-700 text-slate-400 opacity-60'
                      }`}
                    >
                      {isMax
                        ? '최고 레벨'
                        : upgradedThisSeason
                        ? '이번 시즌 증축 완료'
                        : `Lv.${curLv + 1} 증축 (${nextCost}억)`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

        </div>

        {/* One-time Team Spend (Rotating Pool of 9) */}
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold">
                <Sparkles className="w-4 h-4 text-orange-600" />
                <span>구단 자금 집행 (사용 시 자동 교체)</span>
              </div>
              <span className="text-[11px] font-mono-stats font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                잔여 {spendStatus.remainingThisSeason}/{spendStatus.maxPerSeason}회
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              시즌당 최대 {spendStatus.maxPerSeason}회 · {ONE_TIME_SPEND_COOLDOWN_GAMES}경기 쿨타임으로 운영됩니다. 완료된 프로그램은 9종 풀에서 자동 교체됩니다.
            </p>
            {!spendStatus.canExecute && spendStatus.blockReason && (
              <div className="mt-2 px-2.5 py-1.5 rounded border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                {spendStatus.blockReason}
              </div>
            )}
          </div>
          <div className="space-y-2.5">
            {activeSpendOptions.map((opt) => {
              const canAfford =
                spendStatus.canExecute &&
                career.finances.cashBalanceBillion !== null &&
                career.finances.cashBalanceBillion >= opt.costBillion;
              return (
                <div
                  key={opt.id}
                  className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{opt.name}</span>
                    <span className="text-xs font-mono-stats font-bold text-orange-600 dark:text-orange-400 shrink-0">
                      {opt.costBillion}억 원
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {opt.effectSummary}
                  </div>
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => handleOneTimeSpend(opt.id)}
                    className={`w-full py-1.5 rounded text-xs font-bold ${
                      canAfford
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90'
                        : 'border border-slate-300 dark:border-slate-700 text-slate-400 opacity-60'
                    }`}
                  >
                    {!spendStatus.canExecute
                      ? spendStatus.remainingThisSeason <= 0
                        ? '시즌 한도 도달 (차기 시즌 가능)'
                        : `쿨타임 대기 (${spendStatus.cooldownRemainingGames}경기 남음)`
                      : '자금 집행 실행 (후속 프로그램 교체)'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 시즌 운영 예산제 (보유 현금 다년 누적 폐지) */}
      {(() => {
        const rec = getLatestSeasonBudgetRecord(career, career.playerTeamId);
        const budget = rec?.budgetBillion ?? getCurrentSeasonBudgetBillion(career, career.playerTeamId);
        const cash = career.finances.cashBalanceBillion;
        const usedPct = cash !== null && budget > 0 ? Math.round(((budget - cash) / budget) * 100) : null;
        return (
          <div
            data-testid="season-budget-card"
            className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-sm font-bold">{career.season}시즌 운영 예산</div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  보유 현금은 다음 시즌으로 이월되지 않습니다. 시즌이 끝나면 남은 예산은 모기업에 반환되고, 성적·관중 수입·재정 평가·계약 부담을 반영해 새 예산이 배정됩니다. (전년 대비 변동 최대 ±{SEASON_BUDGET_MAX_CHANGE_PCT}%, 모든 구단 동일 규칙)
                </p>
              </div>
              <div className="text-right shrink-0">
                <div className="text-lg font-extrabold font-mono-stats"><AnimatedNumber value={budget} decimals={1} durationMs={650} countOnMount suffix="억" /></div>
                {rec && (
                  <div
                    className={`text-[11px] font-bold ${
                      rec.budgetBillion >= rec.prevBudgetBillion ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    전년 {rec.prevBudgetBillion.toFixed(1)}억 대비 {rec.budgetBillion >= rec.prevBudgetBillion ? '+' : ''}
                    {(rec.budgetBillion - rec.prevBudgetBillion).toFixed(1)}억
                  </div>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950/70">
                <div className="text-[11px] text-slate-500">현재 가용 자금</div>
                <div className="font-bold font-mono-stats">{cash === null ? '미편성' : `${cash.toFixed(1)}억`}</div>
              </div>
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950/70">
                <div className="text-[11px] text-slate-500">시즌 수입 / 지출</div>
                <div className="font-bold font-mono-stats">
                  {career.finances.seasonRevenueBillion.toFixed(1)} / {career.finances.seasonExpenseBillion.toFixed(1)}억
                </div>
              </div>
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950/70">
                <div className="text-[11px] text-slate-500">예산 대비 순지출</div>
                <div className="font-bold font-mono-stats">{usedPct === null ? '-' : `${usedPct}%`}</div>
              </div>
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950/70">
                <div className="text-[11px] text-slate-500">직전 재정 평가</div>
                <div className="font-bold">{rec ? `${rec.financialGrade}등급 (${rec.financialScore}점)` : '첫 시즌'}</div>
              </div>
            </div>
            {rec && (
              <div className="text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
                <div>
                  {rec.settledSeason}시즌 결산: 수입 {rec.settledRevenueBillion}억 · 지출 {rec.settledExpenseBillion}억 · 모기업 반환{' '}
                  {rec.returnedToParentBillion}억
                  {rec.deficitBillion > 0 && ` · 적자 ${rec.deficitBillion}억 (차기 예산 ${rec.deficitClawbackBillion}억 보전 차감)`}
                  {rec.parentTopUpBillion > 0 && ` · 계약 부담 모기업 추가 지원 ${rec.parentTopUpBillion}억`}
                </div>
                <div className="flex flex-wrap gap-1">
                  {rec.factors.map((f) => (
                    <span
                      key={f.label}
                      className={`px-1.5 py-0.5 rounded border text-[10.5px] font-semibold ${
                        f.pct > 0
                          ? 'border-emerald-300 text-emerald-700 dark:border-emerald-800 dark:text-emerald-300'
                          : f.pct < 0
                            ? 'border-rose-300 text-rose-700 dark:border-rose-800 dark:text-rose-300'
                            : 'border-slate-300 text-slate-500 dark:border-slate-700'
                      }`}
                    >
                      {f.label} {f.pct > 0 ? '+' : ''}
                      {f.pct}%
                    </span>
                  ))}
                </div>
                <div className="text-slate-500">{rec.financialNote} · 예산을 많이 쓴다고 평가가 오르지 않습니다.</div>
              </div>
            )}
          </div>
        );
      })()}

      {/* 시즌 단위 구단 운영 투자 프로그램 */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              <span>시즌 단위 구단 투자 프로그램</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              레벨을 올리면 이번 시즌 회비(차액)를 즉시 결제하고, 시즌 내내 10경기마다 효과가 적용됩니다. 유지 중인 프로그램은 새 시즌 시작 시 자동으로 갱신 결제됩니다. 레벨을 낮추면 환불 없이 다음 시즌부터 회비가 줄어듭니다.
            </p>
          </div>
          <span className="text-[11px] font-mono-stats font-bold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 shrink-0">
            시즌 총 회비 {getTotalClubInvestmentSeasonCost(career)}억
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {CLUB_INVESTMENT_PROGRAMS.map((prog) => {
            const lv = getClubInvestmentLevel(career, prog.id);
            return (
              <div
                key={prog.id}
                data-testid={`club-investment-${prog.id}`}
                className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">{prog.name}</span>
                  <span
                    className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${
                      lv > 0
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                    }`}
                  >
                    {lv > 0 ? `Lv.${lv} 운영 중` : '미운영'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{prog.summary}</div>
                <div className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  {lv > 0 ? `현재 효과: ${prog.levelEffects[lv - 1]}` : `Lv.1 효과: ${prog.levelEffects[0]}`}
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {[0, 1, 2, 3].map((target) => {
                    const cost = target === 0 ? 0 : prog.seasonCostBillion[target - 1];
                    const active = lv === target;
                    return (
                      <button
                        key={target}
                        type="button"
                        disabled={active}
                        onClick={() => handleSetInvestmentLevel(prog.id, target)}
                        className={`py-1 rounded text-[11px] font-bold leading-tight ${
                          active
                            ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                            : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-500'
                        }`}
                      >
                        {target === 0 ? '중단' : `Lv.${target}`}
                        {target > 0 && <span className="block text-[10px] font-semibold opacity-75">{cost}억/시즌</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Obligations Ledger */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold">미지급 계약 의무 목록 (전 항목 자동 정산 · 보유 현금에서 자동 차감)</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              신인 계약금·코치 계약·선수 계약금 등 모든 의무 항목은 보유 현금에서 즉시 자동 결제되며, 잔액이 일시 부족한 경우에도 수익 유입 시 자동으로 완납 처리됩니다. (연봉은 시즌 월별 분할 자동 지급)
            </div>
          </div>
          <span className="px-2 py-1 rounded text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 shrink-0">
            자동 정산 활성화
          </span>
        </div>
        {career.finances.obligations.length === 0 ? (
          <div className="p-3 text-xs text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded">
            기록된 계약 의무 정산 내역이 없습니다.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded max-h-80 overflow-y-auto">
            {[...career.finances.obligations]
              .sort((a, b) => {
                const remA = Math.max(0, a.amount - a.paidAmount);
                const remB = Math.max(0, b.amount - b.paidAmount);
                if (remA > 0 && remB <= 0) return -1;
                if (remA <= 0 && remB > 0) return 1;
                return 0;
              })
              .map((ob) => {
                const remaining = Math.max(0, ob.amount - ob.paidAmount);
                const paid = remaining <= 0;
                return (
                  <div
                    key={ob.id}
                    className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold">{ob.label}</div>
                      <div className="text-slate-500 font-mono-stats">
                        약정{' '}
                        {ob.currency === 'KRW'
                          ? `${ob.amount.toFixed(2)}억 원`
                          : `$${ob.amount.toLocaleString()}`}{' '}
                        · 잔액{' '}
                        {ob.currency === 'KRW'
                          ? `${remaining.toFixed(2)}억 원`
                          : `$${remaining.toLocaleString()}`}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded text-[11px] font-bold shrink-0 ${
                        paid
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                          : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                      }`}
                    >
                      {paid
                        ? '자동 정산 완료'
                        : career.finances.cashBalanceBillion === null
                          ? '운영자금 편성 시 자동 정산'
                          : '수익 유입 시 자동 결제 대기'}
                    </span>
                  </div>
                );
              })}
          </div>
        )}
      </div>

      {/* Save / Backup / JSON Export & Import */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="text-sm font-bold flex items-center gap-1.5">
              <History className="w-4 h-4 text-orange-600" />
              <span>
                세이브 관리 · 자동 백업 ({backups.length}/{MAX_AUTO_SAVE_BACKUPS}개)
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={handleManualSave}
                className="px-3 py-1.5 text-xs font-semibold rounded border border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
              >
                수동 저장
              </button>
              <button
                type="button"
                onClick={() => void handleCopyJson()}
                title="현재 세이브 JSON 텍스트 클립보드 복사"
                className="px-2.5 py-1.5 text-xs font-semibold rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>JSON 복사</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="px-3 py-1.5 text-xs font-bold rounded bg-orange-600 hover:bg-orange-700 text-white flex items-center gap-1 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>JSON 내보내기</span>
              </button>
            </div>
          </div>

          {/* Storage Usage Monitor (IndexedDB + Compression + Manual/Auto Slots) */}
          <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold flex items-center gap-1.5 text-slate-800 dark:text-slate-100">
                <HardDrive className="w-3.5 h-3.5 text-orange-600" />
                <span>저장공간 사용량</span>
                <span className="px-1.5 py-px rounded text-[10px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                  {storageUsage.storageBackend}
                </span>
              </div>
              <span className="font-mono-stats text-[11px] font-bold text-slate-700 dark:text-slate-200">
                세이브{' '}
                {formatStorageBytes(
                  storageUsage.indexedDbAvailable
                    ? storageUsage.indexedDbBytes
                    : storageUsage.localStorageBytes
                )}
                {storageUsage.browserQuotaBytes
                  ? ` / 할당 ${formatStorageBytes(storageUsage.browserQuotaBytes)}`
                  : !storageUsage.indexedDbAvailable
                    ? ` / 예상 한도 ${formatStorageBytes(storageUsage.localStorageEstimatedLimitBytes)}`
                    : ''}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-orange-500 transition-all"
                style={{
                  width: `${Math.min(
                    100,
                    Math.max(
                      2,
                      storageUsage.browserQuotaBytes && storageUsage.browserUsageBytes !== null
                        ? (storageUsage.browserUsageBytes / Math.max(1, storageUsage.browserQuotaBytes)) * 100
                        : (storageUsage.localStorageBytes /
                            Math.max(1, storageUsage.localStorageEstimatedLimitBytes)) *
                            100
                    )
                  ).toFixed(1)}%`,
                }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono-stats">
              <span>
                수동 슬롯 {storageUsage.manualSlotCount}개 · 자동 슬롯 {storageUsage.autoSlotCount}개 · 자동 백업{' '}
                {storageUsage.autoBackupCount}개 (최대 {MAX_AUTO_SAVE_BACKUPS}개 유지)
              </span>
              <span>LocalStorage 캐시 {formatStorageBytes(storageUsage.localStorageBytes)}</span>
            </div>
          </div>

          {/* Save As New Named Slot */}
          {onSaveAsNewSlot && (
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-2 text-xs">
              <div className="font-bold flex items-center gap-1.5">
                <CopyPlus className="w-3.5 h-3.5 text-orange-600" />
                <span>다른 이름으로 새 슬롯 저장 (분기 백업)</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newSlotName}
                  onChange={(e) => setNewSlotName(e.target.value)}
                  placeholder="새 세이브 슬롯 이름 입력"
                  className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
                <button
                  type="button"
                  onClick={() => {
                    const ok = onSaveAsNewSlot(newSlotName);
                    if (ok !== false) {
                      setNotice({
                        type: 'ok',
                        text: `새 세이브 슬롯 [${newSlotName.trim() || career.label}]에 복제 저장했습니다.`,
                      });
                    } else {
                      setNotice({
                        type: 'err',
                        text:
                          getLastSaveError() ??
                          '새 슬롯 저장에 실패했습니다. 기존 세이브 데이터는 안전하게 보호되었습니다.',
                      });
                    }
                  }}
                  className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold shrink-0"
                >
                  새 슬롯 저장
                </button>
              </div>
            </div>
          )}

          {/* Saved Slots Quick Switcher */}
          {displayedSavedCareers.length > 0 && (
            <div className="space-y-1.5 text-xs">
              <div className="font-bold text-slate-700 dark:text-slate-200">
                저장된 커리어 슬롯 ({displayedSavedCareers.length}개) · 바로 전환/이름변경
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded max-h-48 overflow-y-auto">
                {displayedSavedCareers.map((sc) => {
                  const isCurrent = sc.careerId === career.careerId;
                  const isRenaming = renamingId === sc.careerId;
                  return (
                    <div
                      key={sc.careerId}
                      className={`px-3 py-2 flex items-center justify-between gap-2 ${
                        isCurrent ? 'bg-orange-500/10' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <TeamLogo teamId={sc.playerTeamId} size="xs" />
                        <div className="min-w-0 flex-1">
                          {isRenaming ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                value={renamingText}
                                onChange={(e) => setRenamingText(e.target.value)}
                                className="flex-1 min-w-0 px-2 py-0.5 rounded border border-orange-500 bg-white dark:bg-slate-950 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (renamingText.trim()) {
                                    onRenameCareer?.(sc.careerId, renamingText);
                                    setNotice({ type: 'ok', text: '슬롯 이름을 변경했습니다.' });
                                  }
                                  setRenamingId(null);
                                }}
                                className="px-2 py-0.5 rounded bg-emerald-600 text-white font-semibold"
                              >
                                저장
                              </button>
                            </div>
                          ) : (
                            <div className="font-semibold truncate flex items-center gap-1.5">
                              <span
                                className={`px-1.5 py-px rounded text-[10px] font-bold shrink-0 ${
                                  sc.slotKind === 'manual'
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                                }`}
                              >
                                {sc.slotKind === 'manual' ? '수동' : '자동'}
                              </span>
                              <span className="truncate">{sc.label}</span>
                              {isCurrent && (
                                <span className="text-[10px] font-bold text-orange-600 dark:text-orange-400 shrink-0">
                                  (현재)
                                </span>
                              )}
                            </div>
                          )}
                          <div className="text-[11px] text-slate-500 font-mono-stats">
                            {sc.season}시즌 · {sc.wins}승 {sc.losses}패 · {sc.gamesPlayed}/{sc.totalRegularGames}G ·{' '}
                            {sc.updatedAt.slice(5, 16).replace('T', ' ')}
                            {typeof sc.compressedBytes === 'number' && sc.compressedBytes > 0
                              ? ` · ${formatStorageBytes(sc.compressedBytes)}`
                              : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleExportSlotJson(sc.careerId)}
                          className="p-1 rounded border border-emerald-200 dark:border-emerald-900/60 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer"
                          title="이 슬롯 JSON 파일 내보내기"
                        >
                          <Upload className="w-3 h-3" />
                        </button>
                        {onRenameCareer && !isRenaming && (
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(sc.careerId);
                              setRenamingText(sc.label);
                            }}
                            className="p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white"
                            title="이름 변경"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        )}
                        {!isCurrent && onSwitchCareer && (
                          <button
                            type="button"
                            onClick={() => onSwitchCareer(sc.careerId)}
                            className="px-2 py-1 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-semibold"
                          >
                            전환
                          </button>
                        )}
                        {!isCurrent && onDeleteCareer && (
                          <button
                            type="button"
                            onClick={() => onDeleteCareer(sc.careerId)}
                            className="p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-red-600"
                            title="슬롯 삭제"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {backups.length === 0 ? (
            <div className="p-3 text-xs text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded">
              경기 시뮬레이션이나 계약/트레이드를 실행하면 직전 상태 롤링 백업이 자동 보관됩니다.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded text-xs">
              {backups.map((b, i) => (
                <div key={`${b.version}-${i}`} className="px-3 py-2 flex items-center justify-between">
                  <div>
                    <div className="font-semibold">
                      백업 #{i + 1} · {b.version}
                    </div>
                    <div className="text-slate-500 font-mono-stats">
                      {b.gamesPlayed}/{b.totalRegularGames}경기 · {b.updatedAt.slice(0, 16).replace('T', ' ')}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleExportBackupJson(b, i)}
                      title={`백업 #${i + 1} JSON 파일 내보내기`}
                      className="px-2 py-1 rounded border border-emerald-200 dark:border-emerald-900/60 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 flex items-center gap-1 font-semibold cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      <span>내보내기</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRestoreBackup(i)}
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>복원</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Import JSON directly here too */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
            <div className="font-bold">외부 세이브 JSON 불러오기</div>
            <div className="flex gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  const r = new FileReader();
                  r.onload = () => {
                    try {
                      onImportJson(String(r.result ?? ''));
                      setNotice({ type: 'ok', text: '세이브 JSON 파일을 성공적으로 불러왔습니다.' });
                    } catch (err) {
                      setNotice({
                        type: 'err',
                        text:
                          err instanceof Error
                            ? `JSON 불러오기 실패: ${err.message}`
                            : '올바른 세이브 JSON 파일이 아닙니다.',
                      });
                    }
                  };
                  r.onerror = () => {
                    setNotice({ type: 'err', text: '파일을 읽는 중 오류가 발생했습니다.' });
                  };
                  r.readAsText(file);
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                <span>파일 불러오기</span>
              </button>
              <input
                type="text"
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="JSON 문자열 붙여넣기"
                className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
              />
              <button
                type="button"
                disabled={!importText.trim()}
                onClick={() => {
                  try {
                    onImportJson(importText);
                    setImportText('');
                    setNotice({ type: 'ok', text: '세이브 JSON 데이터를 성공적으로 불러왔습니다.' });
                  } catch (err) {
                    setNotice({
                      type: 'err',
                      text:
                        err instanceof Error
                          ? `JSON 불러오기 실패: ${err.message}`
                          : '올바른 세이브 JSON 문자열이 아닙니다.',
                    });
                  }
                }}
                className="px-3 py-1.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold disabled:opacity-40"
              >
                적용
              </button>
            </div>
          </div>
        </div>

        {/* Transaction Log */}
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-md p-4 space-y-3">
          <div className="text-sm font-bold">구단 프런트 트랜잭션 기록</div>
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {career.transactionLogs.length === 0 ? (
              <div className="text-slate-500 py-3">기록된 트랜잭션이 없습니다.</div>
            ) : (
              career.transactionLogs.map((tx) => (
                <div key={tx.id} className="py-2 space-y-0.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">
                      [{tx.type}] {tx.summary}
                    </span>
                    <span className="font-mono-stats text-slate-400 shrink-0 ml-2">{tx.date}</span>
                  </div>
                  {tx.detail && <div className="text-slate-500">{tx.detail}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
