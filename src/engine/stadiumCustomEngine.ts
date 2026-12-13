import { cloneCareerState } from './cloneCareerState';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import { DEFAULT_INVESTMENTS } from '../data/financesData';
import {
  computeParkFactorsFromSpec,
  getTeamStadiumDesigns,
  STADIUM_FACILITY_CATALOG,
} from '../data/stadiumCatalog';
import {
  CareerSave,
  CustomStadiumState,
  StadiumDimensions,
  StadiumEntity,
  StadiumFacilitiesMap,
  StadiumFenceProfile,
  TeamId,
} from '../types/kbo';
import { getCareerCurrentIsoDate } from './ageEngine';
import { pushNews } from './franchiseSystems';
import {
  ensureStadiumSystemInPlace,
  getStadiumEffectiveCapacity,
  recomputeStadiumCompositeScoresInPlace,
  syncExpansionProfileStadiumInPlace,
} from './stadiumManagementEngine';

export interface StadiumFencePreset {
  profile: StadiumFenceProfile;
  label: string;
  parkFactor: number;
  costBillion: number;
  summary: string;
  badgeColor: string;
}

export const STADIUM_FENCE_PRESETS: StadiumFencePreset[] = [
  {
    profile: '극단투수친화',
    label: '극단 투수친화 (광활 외야 · 4.5m 펜스)',
    parkFactor: 0.90,
    costBillion: 8.0,
    summary: '홈런 억제 극대화 · 투수진 ERA 대폭 개선 (투수 왕국 특화)',
    badgeColor: 'text-sky-600 dark:text-sky-400',
  },
  {
    profile: '투수친화',
    label: '투수친화 (외야 담장 2.5m 후퇴)',
    parkFactor: 0.95,
    costBillion: 5.0,
    summary: '피홈런·장타 억제 · 선발·불펜 안정성 강화',
    badgeColor: 'text-cyan-600 dark:text-cyan-400',
  },
  {
    profile: '표준',
    label: 'KBO 표준 규격 (균형)',
    parkFactor: 1.00,
    costBillion: 3.0,
    summary: '투·타 균형 잡힌 표준 구장 규격',
    badgeColor: 'text-slate-600 dark:text-slate-300',
  },
  {
    profile: '타자친화',
    label: '타자친화 (외야 담장 전진)',
    parkFactor: 1.06,
    costBillion: 5.0,
    summary: '장타·홈런 증가 · 강타선 화력 극대화',
    badgeColor: 'text-amber-600 dark:text-amber-400',
  },
  {
    profile: '극단타자친화',
    label: '극단 타자친화 (짧은 좌우 펜스 · 거포 특화)',
    parkFactor: 1.12,
    costBillion: 8.0,
    summary: '홈런 폭증 · 거포 군단 화력쇼 (관중 흥행 시너지)',
    badgeColor: 'text-rose-600 dark:text-rose-400',
  },
];

export const DOME_STADIUM_BUILD_COST_BILLION = 45.0;

function inferDefaultFenceProfile(parkFactor: number): StadiumFenceProfile {
  if (parkFactor <= 0.93) return '극단투수친화';
  if (parkFactor <= 0.97) return '투수친화';
  if (parkFactor >= 1.07) return '극단타자친화';
  if (parkFactor >= 1.03) return '타자친화';
  return '표준';
}

/**
 * 구단의 현재 유효 홈 구장 정보 반환 (신규 스타디움 시스템 · 커스텀 리모델링 · 돔구장 신축 통합 반영, 구 세이브 100% 호환)
 */
export function getEffectiveTeamStadium(
  career: CareerSave,
  teamId: TeamId
): CustomStadiumState {
  const base = KBO_TEAMS[teamId];
  const sys = career.stadiumSystem;
  const ops = sys?.teamOps?.[teamId];
  const st = ops ? sys?.stadiums?.[ops.currentStadiumId] : undefined;
  if (st) {
    const isDome = st.stadiumType === '돔구장' || st.stadiumType === '개폐식돔';
    const effectiveCap = getStadiumEffectiveCapacity(st);
    const pf = Number((st.parkFactors.runs / 100).toFixed(3));
    return {
      stadiumName: st.temporaryVenueName ? st.temporaryVenueName : st.name,
      isDome,
      capacity: effectiveCap,
      fenceProfile: inferDefaultFenceProfile(pf),
      parkFactor: pf,
    };
  }
  const custom = career.customStadiums?.[teamId];
  if (custom) {
    return custom;
  }
  const basePf = base?.parkFactor ?? 1.0;
  return {
    stadiumName: base?.stadium ?? `${teamId} 홈 구장`,
    isDome: teamId === '키움' || (base?.stadium ?? '').includes('돔'),
    capacity: base?.capacity ?? 20000,
    fenceProfile: inferDefaultFenceProfile(basePf),
    parkFactor: basePf,
  };
}

/**
 * 홈 구장 외야 담장 리모델링 (파크팩터 커스터마이징)
 */
export function remodelHomeStadiumFence(
  career: CareerSave,
  profile: StadiumFenceProfile
): { nextCareer: CareerSave; backupSnapshot: CareerSave; message: string } {
  const preset = STADIUM_FENCE_PRESETS.find((p) => p.profile === profile);
  if (!preset) {
    throw new Error('유효하지 않은 구장 담장 프리셋입니다.');
  }

  const tid = career.playerTeamId;
  const cur = getEffectiveTeamStadium(career, tid);
  if (cur.fenceProfile === profile) {
    throw new Error(`이미 '${preset.profile}' 규격으로 운영 중인 구장입니다.`);
  }
  if (career.finances.cashBalanceBillion === null) {
    throw new Error('먼저 재정 탭에서 구단 기본 운영자금을 편성하세요. (구장 리모델링 비용은 보유 현금에서 차감됩니다.)');
  }
  if (career.finances.cashBalanceBillion < preset.costBillion) {
    throw new Error(
      `보유 현금이 부족합니다. (필요 ${preset.costBillion}억 원 / 현재 ${career.finances.cashBalanceBillion.toFixed(1)}억 원)`
    );
  }

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const dateStr = getCareerCurrentIsoDate(next);

  next.finances.cashBalanceBillion = Number(
    ((next.finances.cashBalanceBillion ?? 0) - preset.costBillion).toFixed(2)
  );
  next.finances.operatingExpenseBillion = Number(
    ((next.finances.operatingExpenseBillion ?? 0) + preset.costBillion).toFixed(2)
  );
  next.finances.seasonExpenseBillion = Number(
    ((next.finances.seasonExpenseBillion ?? 0) + preset.costBillion).toFixed(2)
  );
  next.finances.krwCashPaidBillion = Number(
    ((next.finances.krwCashPaidBillion ?? 0) + preset.costBillion).toFixed(2)
  );

  if (!next.customStadiums) next.customStadiums = {};
  next.customStadiums[tid] = {
    ...cur,
    fenceProfile: preset.profile,
    parkFactor: preset.parkFactor,
    lastRemodeledSeason: next.season,
  };

  // 신규 스타디움 시스템(stadiumSystem)에도 외야 담장 규격·파크팩터·이력 동시 반영
  const sys = ensureStadiumSystemInPlace(next);
  const ops = sys.teamOps[tid];
  const st = ops ? sys.stadiums[ops.currentStadiumId] : undefined;
  let actualParkFactor = preset.parkFactor;
  if (st) {
    const dimPresetMap: Record<StadiumFenceProfile, StadiumDimensions> = {
      극단투수친화: { leftM: 105, leftCenterM: 118, centerM: 126, rightCenterM: 118, rightM: 105, fenceHeightM: 5.0 },
      투수친화: { leftM: 101, leftCenterM: 115, centerM: 123, rightCenterM: 115, rightM: 101, fenceHeightM: 3.4 },
      표준: { leftM: 99, leftCenterM: 114, centerM: 122, rightCenterM: 114, rightM: 99, fenceHeightM: 3.0 },
      타자친화: { leftM: 97, leftCenterM: 112, centerM: 120, rightCenterM: 112, rightM: 97, fenceHeightM: 2.6 },
      극단타자친화: { leftM: 94, leftCenterM: 108, centerM: 118, rightCenterM: 108, rightM: 94, fenceHeightM: 2.0 },
    };
    st.dimensions = { ...dimPresetMap[preset.profile] };
    st.parkFactors = computeParkFactorsFromSpec(st.dimensions, st.stadiumType, st.turfType);
    actualParkFactor = Number((st.parkFactors.runs / 100).toFixed(2));
    next.customStadiums[tid].parkFactor = actualParkFactor;
    syncExpansionProfileStadiumInPlace(next, tid, st);
    for (const coTid of st.homeTeams) {
      if (coTid !== tid && next.customStadiums[coTid]) {
        next.customStadiums[coTid] = {
          ...next.customStadiums[coTid]!,
          fenceProfile: preset.profile,
          parkFactor: actualParkFactor,
          lastRemodeledSeason: next.season,
        };
      }
    }
    ops.seasonFinance.expense.expansionRemodelBillion = Number(
      (ops.seasonFinance.expense.expansionRemodelBillion + preset.costBillion).toFixed(2)
    );
    const hist = sys.histories[st.stadiumId];
    if (hist) {
      hist.remodelHistory.unshift({
        id: `hist-fence-${Date.now()}`,
        season: next.season,
        date: dateStr,
        teamId: tid,
        projectType: '증축·리모델링',
        title: `외야 담장 '${preset.profile}' 개조`,
        costBillion: preset.costBillion,
        summary: `좌 ${st.dimensions.leftM}m · 중 ${st.dimensions.centerM}m · 우 ${st.dimensions.rightM}m · 높이 ${st.dimensions.fenceHeightM}m (득점 PF ${st.parkFactors.runs})`,
      });
    }
  }

  next.transactionLogs.unshift({
    id: `tx-stadium-fence-${Date.now()}`,
    date: dateStr,
    type: '재정',
    teamId: tid,
    summary: `[홈 구장 담장 리모델링] ${cur.stadiumName} → ${preset.profile} (구장계수 ${actualParkFactor.toFixed(2)} · ${preset.costBillion}억 원)`,
  });

  pushNews(next, {
    date: dateStr,
    category: '구단사건',
    headline: `[구장 리모델링] ${KBO_TEAMS[tid].shortName}, ${cur.stadiumName} 외야 담장 '${preset.profile}' 개조 완료`,
    body: `${KBO_TEAMS[tid].name}가 ${preset.costBillion}억 원을 투입해 홈 구장 외야 규격을 ${preset.label}(구장계수 ${actualParkFactor.toFixed(2)})으로 개조했습니다. ${preset.summary}.`,
    teamId: tid,
    isHighlight: true,
  });

  next.updatedAt = new Date().toISOString();
  return {
    nextCareer: next,
    backupSnapshot,
    message: `${cur.stadiumName} 외야 담장을 '${preset.profile}'(구장계수 ${actualParkFactor.toFixed(2)})으로 리모델링했습니다 (-${preset.costBillion}억 원).`,
  };
}

/**
 * 신축 돔구장 건설 (우천취소 0% · 수용 인원 대폭 확대 · 홈 구장 시설 Lv+1 & 컨디션 100% · 팬덤 +8)
 */
export function buildNewDomeStadium(
  career: CareerSave,
  customStadiumName?: string
): { nextCareer: CareerSave; backupSnapshot: CareerSave; message: string } {
  const tid = career.playerTeamId;
  const cur = getEffectiveTeamStadium(career, tid);
  if (cur.isDome) {
    throw new Error(`${cur.stadiumName}은(는) 이미 돔구장입니다.`);
  }
  const existingNewBuild = career.stadiumSystem?.teamOps?.[tid]?.activeNewStadiumProject;
  if (existingNewBuild && existingNewBuild.step !== 'OPENED') {
    throw new Error(
      `이미 '${existingNewBuild.spec.stadiumName}' 신구장 건설 프로젝트가 진행 중(${existingNewBuild.step === 'SAFETY_INSPECTION' ? '안전점검·개장 대기' : '공사 진행'})입니다. 개장 완료 후 이용해 주세요.`
    );
  }
  if (career.finances.cashBalanceBillion === null) {
    throw new Error('먼저 재정 탭에서 구단 기본 운영자금을 편성하세요. (돔구장 신축 비용은 보유 현금에서 차감됩니다.)');
  }
  if (career.finances.cashBalanceBillion < DOME_STADIUM_BUILD_COST_BILLION) {
    throw new Error(
      `돔구장 신축 자금이 부족합니다. (필요 ${DOME_STADIUM_BUILD_COST_BILLION}억 원 / 현재 ${career.finances.cashBalanceBillion.toFixed(1)}억 원)`
    );
  }

  const backupSnapshot = career;
  const next = cloneCareerState(career);
  const dateStr = getCareerCurrentIsoDate(next);
  const defaultDomeName =
    tid === 'SSG'
      ? '청라 스타필드 돔구장'
      : tid === 'LG' || tid === '두산'
      ? '잠실 신축 돔구장'
      : `${KBO_TEAMS[tid].shortName} 스카이 돔파크`;
  const finalName = customStadiumName?.trim() ? customStadiumName.trim() : defaultDomeName;
  const existingSysOps = next.stadiumSystem?.teamOps?.[tid];
  const existingStadium = existingSysOps ? next.stadiumSystem?.stadiums?.[existingSysOps.currentStadiumId] : undefined;
  const baseCapacity = existingStadium?.maxCapacity ?? cur.capacity;
  const newCapacity = Math.max(25500, Math.min(34000, baseCapacity + 5500));

  next.finances.cashBalanceBillion = Number(
    ((next.finances.cashBalanceBillion ?? 0) - DOME_STADIUM_BUILD_COST_BILLION).toFixed(2)
  );
  next.finances.operatingExpenseBillion = Number(
    ((next.finances.operatingExpenseBillion ?? 0) + DOME_STADIUM_BUILD_COST_BILLION).toFixed(2)
  );
  next.finances.seasonExpenseBillion = Number(
    ((next.finances.seasonExpenseBillion ?? 0) + DOME_STADIUM_BUILD_COST_BILLION).toFixed(2)
  );
  next.finances.krwCashPaidBillion = Number(
    ((next.finances.krwCashPaidBillion ?? 0) + DOME_STADIUM_BUILD_COST_BILLION).toFixed(2)
  );

  // 시설 레벨 +1 (최대 5) & 홈구장 컨디션 100% + 구단 인기도 상승
  const inv = { ...(next.finances.investments ?? DEFAULT_INVESTMENTS) };
  inv.stadiumLevel = Math.min(5, (inv.stadiumLevel ?? 1) + 1);
  next.finances.investments = inv;
  if (next.finances.facilityCondition) {
    next.finances.facilityCondition.stadium = 100;
  }
  if (next.teams[tid]) {
    next.teams[tid].popularity = Math.min(100, (next.teams[tid].popularity ?? 70) + 8);
    next.teams[tid].fanSentiment = Math.min(100, (next.teams[tid].fanSentiment ?? 65) + 10);
  }

  if (!next.customStadiums) next.customStadiums = {};
  next.customStadiums[tid] = {
    ...cur,
    stadiumName: finalName,
    isDome: true,
    domeBuiltSeason: next.season,
    capacity: newCapacity,
    lastRemodeledSeason: next.season,
  };

  // 신규 스타디움 시스템(stadiumSystem)에도 신축 돔구장 등록·이미지 전환·구 구장 역사 보존 동시 반영
  const sys = ensureStadiumSystemInPlace(next);
  const ops = sys.teamOps[tid];
  const oldSt = ops ? sys.stadiums[ops.currentStadiumId] : undefined;
  if (ops) {
    const designs = getTeamStadiumDesigns(tid);
    const domeDesign = designs.find((d) => d.category === 'DOME') ?? designs[designs.length - 1];
    const newStadiumId = `STADIUM_${tid}_DOME_${next.season}_${Math.floor(Date.now() % 10000)}`;
    const facilities = {} as StadiumFacilitiesMap;
    for (const meta of STADIUM_FACILITY_CATALOG) {
      facilities[meta.key] = { grade: 92, condition: 100 };
    }
    const newDims: StadiumDimensions = domeDesign
      ? { ...domeDesign.defaultDimensions }
      : { leftM: 99, leftCenterM: 115, centerM: 122, rightCenterM: 115, rightM: 99, fenceHeightM: 3.4 };
    const newDome: StadiumEntity = {
      stadiumId: newStadiumId,
      designId: domeDesign?.designId ?? `${tid}_DOME`,
      name: finalName,
      officialBaseName: finalName,
      namingSponsor: null,
      namingRightsAnnualBillion: 0,
      homeTeams: [tid],
      city: oldSt?.city ?? KBO_TEAMS[tid].city,
      openedYear: next.season,
      stadiumType: '돔구장',
      maxCapacity: newCapacity,
      siteMaxCapacity: Math.min(40000, newCapacity + 4000),
      canAddRoof: false,
      canExpandSeats: true,
      dimensions: newDims,
      turfType: domeDesign?.defaultTurf ?? '인조잔디',
      ownershipType: '민자 복합운영',
      clubRevenueShareRate: 0.92,
      annualRentBillion: 0.8,
      facilityGrade: 92,
      aging: 0,
      fanSatisfaction: 95,
      annualMaintenanceBillion: domeDesign?.annualMaintenanceBillion ?? 5.6,
      parkFactors: computeParkFactorsFromSpec(newDims, '돔구장', domeDesign?.defaultTurf ?? '인조잔디'),
      imagePath: domeDesign?.imagePath ?? oldSt?.imagePath ?? '',
      facilities,
      dataSourceNote: `${next.season}시즌 신축 개장 돔구장 (${domeDesign?.name ?? '돔구장'})`,
      constructionSeatReduction: 0,
      temporaryVenueName: null,
      isNewBuild: true,
      ticketPricingFanShift: ops.ticketPricingFanShift ?? 0,
    };
    recomputeStadiumCompositeScoresInPlace(newDome);

    if (oldSt) {
      oldSt.homeTeams = oldSt.homeTeams.filter((t) => t !== tid);
      if (oldSt.homeTeams.length === 0) {
        oldSt.isRetired = true;
      } else if (oldSt.homeTeams.length === 1) {
        if (oldSt.ownershipType === '공동 위탁운영') {
          oldSt.ownershipType = '시립 위탁운영';
        }
        const remainingTid = oldSt.homeTeams[0];
        const remainingOps = sys.teamOps[remainingTid];
        if (remainingOps && typeof remainingOps.ticketPricingFanShift === 'number') {
          oldSt.ticketPricingFanShift = remainingOps.ticketPricingFanShift;
        }
        recomputeStadiumCompositeScoresInPlace(oldSt);
      }
      const oldHist = sys.histories[oldSt.stadiumId];
      if (oldHist) {
        const entry = oldHist.homeTeamsHistory.find((h) => h.teamId === tid && !h.toSeason);
        if (entry) entry.toSeason = next.season;
        oldHist.relocationHistory.unshift({
          date: dateStr,
          season: next.season,
          teamId: tid,
          fromStadiumName: oldSt.name,
          toStadiumName: finalName,
        });
      }
    }

    sys.stadiums[newStadiumId] = newDome;
    const domePf = Number((newDome.parkFactors.runs / 100).toFixed(3));
    next.customStadiums[tid].parkFactor = domePf;
    next.customStadiums[tid].fenceProfile = inferDefaultFenceProfile(domePf);
    sys.histories[newStadiumId] = {
      stadiumId: newStadiumId,
      openedDate: dateStr,
      homeTeamsHistory: [{ teamId: tid, fromSeason: next.season }],
      maxSingleGameAttendance: 0,
      totalCumulativeAttendance: 0,
      totalSellouts: 0,
      koreanSeriesHosted: [],
      championshipsWonHere: [],
      remodelHistory: [
        {
          id: `hist-dome-${Date.now()}`,
          season: next.season,
          date: dateStr,
          teamId: tid,
          projectType: '신구장개장',
          title: `${finalName} 돔구장 신축 개장`,
          costBillion: DOME_STADIUM_BUILD_COST_BILLION,
          summary: `수용 ${newCapacity.toLocaleString()}석 · 실내 돔구장`,
        },
      ],
      relocationHistory: oldSt
        ? [
            {
              date: dateStr,
              season: next.season,
              teamId: tid,
              fromStadiumName: oldSt.name,
              toStadiumName: finalName,
            },
          ]
        : [],
      namingRightsHistory: [],
    };
    ops.currentStadiumId = newStadiumId;
    ops.pendingOpeningGameStadiumId = newStadiumId;
    ops.lastNewStadiumSeason = next.season;
    ops.activeNewStadiumProject = null;
    syncExpansionProfileStadiumInPlace(next, tid, newDome);
    const prevStadiumId = oldSt?.stadiumId;
    ops.activeWorks = (ops.activeWorks ?? []).filter(
      (w) => w.stadiumId === newStadiumId || w.status !== '진행중'
    );
    if (oldSt && !oldSt.isRetired && prevStadiumId) {
      const remainingSharedWorks = getActiveTeamIds(next).flatMap((teamKey) => sys.teamOps[teamKey]?.activeWorks ?? []).filter(
        (w) => w.stadiumId === prevStadiumId && w.status === '진행중'
      );
      oldSt.constructionSeatReduction = remainingSharedWorks.reduce(
        (sum, w) => sum + (w.seatReductionDuringWork ?? 0),
        0
      );
      if (!remainingSharedWorks.some((w) => w.useTemporaryVenue)) {
        oldSt.temporaryVenueName = null;
      }
    }
    ops.seasonFinance.expense.newStadiumBuildBillion = Number(
      (ops.seasonFinance.expense.newStadiumBuildBillion + DOME_STADIUM_BUILD_COST_BILLION).toFixed(2)
    );
    sys.openingEvents.unshift({
      id: `open-ev-${newStadiumId}`,
      season: next.season,
      date: dateStr,
      teamId: tid,
      stadiumId: newStadiumId,
      stadiumName: finalName,
      imagePath: newDome.imagePath,
      capacity: newCapacity,
      stadiumType: '돔구장',
      ownerSpeech: `${KBO_TEAMS[tid].name} 팬 여러분께 사계절 쾌적한 새 돔구장 '${finalName}'을 선사하게 되어 기쁩니다.`,
      legendFirstPitchName: `${KBO_TEAMS[tid].shortName} 구단 레전드`,
      ceremonyHeadline: `NEW STADIUM OPENING — ${finalName}`,
      acknowledged: false,
    });
  }

  next.transactionLogs.unshift({
    id: `tx-stadium-dome-${Date.now()}`,
    date: dateStr,
    type: '재정',
    teamId: tid,
    summary: `[신축 돔구장 개장] ${finalName} 완공 (수용 ${newCapacity.toLocaleString()}석 · 우천취소 0% · ${DOME_STADIUM_BUILD_COST_BILLION}억 원)`,
  });

  pushNews(next, {
    date: dateStr,
    category: '구단사건',
    headline: `[신축 돔구장 개장] ${KBO_TEAMS[tid].name}, 최첨단 '${finalName}' 개장!`,
    body: `${KBO_TEAMS[tid].name}가 ${DOME_STADIUM_BUILD_COST_BILLION}억 원을 투입해 ${newCapacity.toLocaleString()}석 규모의 최첨단 돔구장 '${finalName}'을 개장했습니다. 앞으로 홈 경기 우천취소가 사라지고 관중 수입과 구단 인기가 크게 상승합니다.`,
    teamId: tid,
    isHighlight: true,
  });

  next.updatedAt = new Date().toISOString();
  return {
    nextCareer: next,
    backupSnapshot,
    message: `최첨단 돔구장 '${finalName}'(${newCapacity.toLocaleString()}석 · 우천취소 0%)을 개장했습니다 (-${DOME_STADIUM_BUILD_COST_BILLION}억 원).`,
  };
}
