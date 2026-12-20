import React, { useEffect, useState } from 'react';
import {
  Activity,
  Building2,
  Flame,
  HeartPulse,
  Save,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { KBO_TEAMS } from '../data/kboTeams';
import {
  applyBulkTeamActionInCareer,
  applyClubStatusEditInCareer,
  applyStadiumSpecEditInCareer,
  BulkTeamActionKind,
  ClubStatusEditorDraft,
  StadiumSpecEditorDraft,
} from '../engine/editorEngine';
import type { CareerSave, StadiumTurfType, StadiumType, TeamId } from '../types/kbo';
import { TeamLogo } from './TeamLogo';

interface EditorClubToolsPanelProps {
  career: CareerSave;
  teamIds: TeamId[];
  onUpdateCareer?: (next: CareerSave, backup?: CareerSave) => void;
  notify: (msg: string, type?: 'ok' | 'err' | 'info') => void;
}

const STADIUM_TYPES: StadiumType[] = ['개방형', '돔구장', '개폐식돔'];
const TURF_TYPES: StadiumTurfType[] = ['천연잔디', '인조잔디', '하이브리드잔디'];

function readStadiumDraft(career: CareerSave, teamId: TeamId): StadiumSpecEditorDraft | null {
  const stId = career.stadiumSystem?.teamOps?.[teamId]?.currentStadiumId;
  const st = stId ? career.stadiumSystem?.stadiums?.[stId] : undefined;
  if (!st) return null;
  return {
    maxCapacity: st.maxCapacity,
    leftM: st.dimensions.leftM,
    leftCenterM: st.dimensions.leftCenterM,
    centerM: st.dimensions.centerM,
    rightCenterM: st.dimensions.rightCenterM,
    rightM: st.dimensions.rightM,
    fenceHeightM: st.dimensions.fenceHeightM,
    stadiumType: st.stadiumType,
    turfType: st.turfType,
    facilityGrade: st.facilityGrade,
    aging: st.aging,
    fanSatisfaction: st.fanSatisfaction,
    pfRuns: st.parkFactors.runs,
    pfHits: st.parkFactors.hits,
    pfHr: st.parkFactors.hr,
  };
}

export const EditorClubToolsPanel: React.FC<EditorClubToolsPanelProps> = ({
  career,
  teamIds,
  onUpdateCareer,
  notify,
}) => {
  const [targetTeam, setTargetTeam] = useState<TeamId>(career.playerTeamId);
  const [ratingDelta, setRatingDelta] = useState<number>(3);
  const [stadiumDraft, setStadiumDraft] = useState<StadiumSpecEditorDraft | null>(() =>
    readStadiumDraft(career, career.playerTeamId)
  );
  const [statusDraft, setStatusDraft] = useState<ClubStatusEditorDraft>(() => ({
    ownerTrust: career.ownerEval?.ownerTrust ?? 70,
    clearFired: false,
    analyticsStaffBonus: career.analyticsStaffBonus ?? 0,
    tradeDeadlineRound: career.tradeDeadlineRound ?? 100,
  }));

  useEffect(() => {
    setStadiumDraft(readStadiumDraft(career, targetTeam));
  }, [career, targetTeam]);

  useEffect(() => {
    setStatusDraft({
      ownerTrust: career.ownerEval?.ownerTrust ?? 70,
      clearFired: false,
      analyticsStaffBonus: career.analyticsStaffBonus ?? 0,
      tradeDeadlineRound: career.tradeDeadlineRound ?? 100,
    });
  }, [career]);

  const runBulk = (action: BulkTeamActionKind) => {
    if (!onUpdateCareer) return;
    try {
      const { nextCareer, affectedCount, logEntry } = applyBulkTeamActionInCareer(
        career,
        targetTeam,
        action,
        ratingDelta
      );
      onUpdateCareer(nextCareer, career);
      notify(`${logEntry.summary} 완료 (${affectedCount}명 반영 · Undo 가능)`, 'ok');
    } catch (err) {
      notify(err instanceof Error ? err.message : '구단 일괄 처리 오류', 'err');
    }
  };

  const handleSaveStadium = () => {
    if (!onUpdateCareer || !stadiumDraft) return;
    try {
      const { nextCareer, logEntry } = applyStadiumSpecEditInCareer(
        career,
        targetTeam,
        stadiumDraft
      );
      onUpdateCareer(nextCareer, career);
      notify(`${logEntry.summary} 완료`, 'ok');
    } catch (err) {
      notify(err instanceof Error ? err.message : '구장 수정 오류', 'err');
    }
  };

  const handleSaveStatus = () => {
    if (!onUpdateCareer) return;
    try {
      const { nextCareer, logEntry } = applyClubStatusEditInCareer(career, statusDraft);
      onUpdateCareer(nextCareer, career);
      notify(`${logEntry.summary} 완료`, 'ok');
    } catch (err) {
      notify(err instanceof Error ? err.message : '구단 운영 상태 수정 오류', 'err');
    }
  };

  const currentStadiumId = career.stadiumSystem?.teamOps?.[targetTeam]?.currentStadiumId;
  const currentStadium = currentStadiumId
    ? career.stadiumSystem?.stadiums?.[currentStadiumId]
    : undefined;
  const injuredCount = Object.values(career.players).filter(
    (p) => p.teamId === targetTeam && Boolean(p.injury)
  ).length;

  return (
    <div className="space-y-4 text-xs">
      {/* 1) 구단 선수단 원클릭 일괄 관리 */}
      <div className="gm-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <TeamLogo teamId={targetTeam} size="md" />
            <div>
              <h3 className="text-sm font-black flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 team-accent-text" />
                <span>{KBO_TEAMS[targetTeam].name} 선수단 일괄 관리</span>
              </h3>
              <p className="text-[11px] text-slate-500">
                구단 소속 선수들의 부상·피로·사기·계약·능력치를 한 번에 조정합니다. 모든 일괄 작업은 &lsquo;직전 취소(Undo)&rsquo;로 되돌릴 수 있습니다.
              </p>
            </div>
          </div>
          <select
            aria-label="대상 구단 선택"
            value={targetTeam}
            onChange={(e) => setTargetTeam(e.target.value as TeamId)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold"
          >
            {teamIds.map((tid) => (
              <option key={tid} value={tid}>
                {KBO_TEAMS[tid].name}
                {tid === career.playerTeamId ? ' (내 구단)' : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => runBulk('HEAL_ALL')}
            className="p-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-left space-y-1 transition-colors cursor-pointer"
          >
            <div className="font-black text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
              <HeartPulse className="w-4 h-4" />
              <span>부상 선수 전원 완치</span>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300">
              현재 부상자 {injuredCount}명 즉시 복귀 · 재활 완료
            </div>
          </button>

          <button
            type="button"
            onClick={() => runBulk('PEAK_CONDITION')}
            className="p-3 rounded-xl border border-orange-500/35 bg-orange-500/10 hover:bg-orange-500/20 text-left space-y-1 transition-colors cursor-pointer"
          >
            <div className="font-black text-orange-700 dark:text-orange-300 flex items-center gap-1.5">
              <Flame className="w-4 h-4" />
              <span>전원 컨디션 최상화</span>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300">
              부상 완치 · 피로 0 · 폼 +3 · 사기 최고 · 불만 0
            </div>
          </button>

          <button
            type="button"
            onClick={() => runBulk('MAX_MORALE')}
            className="p-3 rounded-xl border border-indigo-500/35 bg-indigo-500/10 hover:bg-indigo-500/20 text-left space-y-1 transition-colors cursor-pointer"
          >
            <div className="font-black text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              <span>전원 사기 최고 · 불만 0</span>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300">
              라커룸 분위기 즉시 회복 · 트레이드 요청 완화
            </div>
          </button>

          <button
            type="button"
            onClick={() => runBulk('EXTEND_CONTRACTS')}
            className="p-3 rounded-xl border border-sky-500/35 bg-sky-500/10 hover:bg-sky-500/20 text-left space-y-1 transition-colors cursor-pointer"
          >
            <div className="font-black text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
              <Activity className="w-4 h-4" />
              <span>전원 계약 +1년 연장</span>
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300">
              소속 선수 계약 기간 및 잔여 연수 일괄 +1년
            </div>
          </button>
        </div>

        {/* 구단 전체 능력치 일괄 증감 */}
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="font-black text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-amber-500" />
              <span>구단 전체 OVR / POT 일괄 조정</span>
            </div>
            <p className="text-[11px] text-slate-500">
              특정 구단 전력 밸런스를 높이거나 낮출 때 사용합니다. (OVR·POT·OOTP 세부 능력치 동시 보정)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={-15}
              max={15}
              value={ratingDelta}
              onChange={(e) => setRatingDelta(Number(e.target.value) || 0)}
              className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-stats font-bold text-center"
            />
            <button
              type="button"
              disabled={ratingDelta === 0}
              onClick={() => runBulk('ADJUST_RATINGS')}
              className="px-3.5 py-1.5 rounded-lg team-accent-btn font-bold disabled:opacity-40 cursor-pointer"
            >
              {ratingDelta >= 0 ? `+${ratingDelta}` : ratingDelta} 일괄 적용
            </button>
          </div>
        </div>
      </div>

      {/* 2) 홈구장 물리 제원 & 파크팩터 에디터 */}
      {stadiumDraft && currentStadium && (
        <div className="gm-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-black flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-sky-500" />
                <span>홈구장 제원 · 파크팩터 에디터 ({currentStadium.name})</span>
              </h3>
              <p className="text-[11px] text-slate-500">
                수용 인원, 펜스 거리·높이, 돔/잔디 형태, 시설 등급·노후도 및 득점·홈런 파크팩터(100=리그 평균)를 즉시 수정합니다.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveStadium}
              className="px-4 py-1.5 rounded-lg team-accent-btn font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>구장 설정 적용</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            <label className="space-y-1">
              <span className="font-bold">수용 인원 (석)</span>
              <input
                type="number"
                step={500}
                min={10000}
                max={50000}
                value={stadiumDraft.maxCapacity}
                onChange={(e) =>
                  setStadiumDraft({ ...stadiumDraft, maxCapacity: Number(e.target.value) || 20000 })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats font-bold"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">구장 형태</span>
              <select
                value={stadiumDraft.stadiumType}
                onChange={(e) =>
                  setStadiumDraft({ ...stadiumDraft, stadiumType: e.target.value as StadiumType })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold"
              >
                {STADIUM_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-bold">잔디 종류</span>
              <select
                value={stadiumDraft.turfType}
                onChange={(e) =>
                  setStadiumDraft({ ...stadiumDraft, turfType: e.target.value as StadiumTurfType })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold"
              >
                {TURF_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-bold">시설 등급 (1~100)</span>
              <input
                type="number"
                min={1}
                max={100}
                value={stadiumDraft.facilityGrade}
                onChange={(e) =>
                  setStadiumDraft({ ...stadiumDraft, facilityGrade: Number(e.target.value) || 1 })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">노후도 (0=신축~100)</span>
              <input
                type="number"
                min={0}
                max={100}
                value={stadiumDraft.aging}
                onChange={(e) =>
                  setStadiumDraft({ ...stadiumDraft, aging: Number(e.target.value) || 0 })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
            {([
              ['leftM', '좌측 (m)', 90, 112],
              ['leftCenterM', '좌중간 (m)', 105, 126],
              ['centerM', '중앙 (m)', 112, 132],
              ['rightCenterM', '우중간 (m)', 105, 126],
              ['rightM', '우측 (m)', 90, 112],
              ['fenceHeightM', '펜스 높이 (m)', 1.5, 10],
            ] as const).map(([field, label, min, max]) => (
              <label key={field} className="space-y-1">
                <span className="font-semibold text-slate-600 dark:text-slate-300">{label}</span>
                <input
                  type="number"
                  step={field === 'fenceHeightM' ? 0.2 : 1}
                  min={min}
                  max={max}
                  value={stadiumDraft[field]}
                  onChange={(e) =>
                    setStadiumDraft({ ...stadiumDraft, [field]: Number(e.target.value) || min })
                  }
                  className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
                />
              </label>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <label className="space-y-1">
              <span className="font-bold">팬 만족도 (1~100)</span>
              <input
                type="number"
                min={1}
                max={100}
                value={stadiumDraft.fanSatisfaction}
                onChange={(e) =>
                  setStadiumDraft({ ...stadiumDraft, fanSatisfaction: Number(e.target.value) || 50 })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">득점 파크팩터 (85~120)</span>
              <input
                type="number"
                min={85}
                max={120}
                value={stadiumDraft.pfRuns}
                onChange={(e) =>
                  setStadiumDraft({ ...stadiumDraft, pfRuns: Number(e.target.value) || 100 })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats font-bold"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">안타 파크팩터 (85~120)</span>
              <input
                type="number"
                min={85}
                max={120}
                value={stadiumDraft.pfHits}
                onChange={(e) =>
                  setStadiumDraft({ ...stadiumDraft, pfHits: Number(e.target.value) || 100 })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold">홈런 파크팩터 (80~125)</span>
              <input
                type="number"
                min={80}
                max={125}
                value={stadiumDraft.pfHr}
                onChange={(e) =>
                  setStadiumDraft({ ...stadiumDraft, pfHr: Number(e.target.value) || 100 })
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats font-bold text-orange-600 dark:text-orange-400"
              />
            </label>
          </div>
        </div>
      )}

      {/* 3) 단장 · 구단 운영 상태 에디터 */}
      <div className="gm-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-black">단장 평가 · 전력분석 · 트레이드 마감일 설정</h3>
            <p className="text-[11px] text-slate-500">
              구단주 신뢰도, 해임 통보 해제, 전력분석·스카우트 역량, 시즌 트레이드 마감 시점을 자유롭게 조정합니다.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSaveStatus}
            className="px-4 py-1.5 rounded-lg team-accent-btn font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>운영 상태 적용</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1">
            <span className="font-bold">구단주 신뢰도 (0~100)</span>
            <input
              type="number"
              min={0}
              max={100}
              value={statusDraft.ownerTrust}
              onChange={(e) =>
                setStatusDraft({ ...statusDraft, ownerTrust: Number(e.target.value) || 0 })
              }
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats font-bold"
            />
          </label>
          <label className="space-y-1">
            <span className="font-bold">전력분석 · 스카우트 역량 (0~10)</span>
            <input
              type="number"
              min={0}
              max={10}
              value={statusDraft.analyticsStaffBonus}
              onChange={(e) =>
                setStatusDraft({ ...statusDraft, analyticsStaffBonus: Number(e.target.value) || 0 })
              }
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats font-bold"
            />
          </label>
          <label className="space-y-1">
            <span className="font-bold">트레이드 마감 시점 (팀 경기수, 기본 100G)</span>
            <input
              type="number"
              min={50}
              max={career.totalRegularGames || 144}
              value={statusDraft.tradeDeadlineRound}
              onChange={(e) =>
                setStatusDraft({ ...statusDraft, tradeDeadlineRound: Number(e.target.value) || 100 })
              }
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-stats font-bold"
            />
          </label>
        </div>

        {career.ownerEval?.isFired && (
          <label className="inline-flex items-center gap-2 font-bold text-rose-600 dark:text-rose-400 cursor-pointer">
            <input
              type="checkbox"
              checked={statusDraft.clearFired}
              onChange={(e) => setStatusDraft({ ...statusDraft, clearFired: e.target.checked })}
              className="accent-emerald-600"
            />
            <span>현재 해임 통보 상태를 즉시 해제하고 유임으로 전환</span>
          </label>
        )}
      </div>
    </div>
  );
};
