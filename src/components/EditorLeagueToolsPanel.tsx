import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  Eye,
  GraduationCap,
  Plus,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import { KBO_TEAMS } from '../data/kboTeams';
import {
  applyDraftCandidateEditInCareer,
  applyDraftOrderEditInCareer,
  applyDraftRevealAllInCareer,
  applyRetiredNumberEditorActionInCareer,
  DraftCandidateEditorPatch,
  RetiredNumberEditorAction,
} from '../engine/editorEngine';
import { ALL_HITTER_LINEUP_POSITIONS } from '../engine/positionEngine';
import type { CareerSave, DraftCandidate, Position, TeamId } from '../types/kbo';
import { TeamLogo } from './TeamLogo';

interface EditorLeagueToolsPanelProps {
  career: CareerSave;
  teamIds: TeamId[];
  mode?: 'PREGAME' | 'INGAME';
  onUpdateCareer?: (next: CareerSave, backup?: CareerSave) => void;
  onPreGameRetiredAction?: (action: RetiredNumberEditorAction) => void;
  notify: (msg: string, type?: 'ok' | 'err' | 'info') => void;
}

const ALL_POSITIONS: Position[] = ['SP', 'RP', 'CL', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'];

export const EditorLeagueToolsPanel: React.FC<EditorLeagueToolsPanelProps> = ({
  career,
  teamIds,
  mode = 'INGAME',
  onUpdateCareer,
  onPreGameRetiredAction,
  notify,
}) => {
  // === 1. 신인 드래프트 풀 에디터 ===
  const [draftQuery, setDraftQuery] = useState('');
  const [selectedCandId, setSelectedCandId] = useState<number | null>(null);
  const [candForm, setCandForm] = useState<DraftCandidateEditorPatch | null>(null);

  const candidates = career.draftState?.candidates ?? [];
  const filteredCandidates = useMemo(() => {
    const q = draftQuery.trim().toLowerCase();
    return candidates
      .filter((c) => !c.draftedBy)
      .filter((c) => !q || c.name.toLowerCase().includes(q) || c.school.toLowerCase().includes(q) || c.position.toLowerCase().includes(q))
      .sort((a, b) => b.potential - a.potential || b.ability - a.ability)
      .slice(0, 80);
  }, [candidates, draftQuery]);

  const handleSelectCandidate = (c: DraftCandidate) => {
    setSelectedCandId(c.id);
    setCandForm({
      name: c.name,
      school: c.school,
      position: c.position,
      ability: c.ability,
      potential: c.potential,
      isTwoWay: Boolean(c.isTwoWay),
      twoWaySecondaryPosition: c.twoWaySecondaryPosition ?? 'DH',
      revealFull: true,
    });
  };

  const handleSaveCandidate = () => {
    if (!onUpdateCareer || selectedCandId === null || !candForm) return;
    try {
      const { nextCareer, logEntry } = applyDraftCandidateEditInCareer(career, selectedCandId, candForm);
      onUpdateCareer(nextCareer, career);
      notify(`${logEntry.summary} 완료`, 'ok');
    } catch (err) {
      notify(err instanceof Error ? err.message : '유망주 수정 오류', 'err');
    }
  };

  const handleRevealAllProspects = () => {
    if (!onUpdateCareer) return;
    try {
      const { nextCareer, revealedCount } = applyDraftRevealAllInCareer(career);
      onUpdateCareer(nextCareer, career);
      notify(`드래프트 유망주 ${revealedCount}명 스카우팅 100% 공개 완료!`, 'ok');
    } catch (err) {
      notify(err instanceof Error ? err.message : '스카우팅 공개 오류', 'err');
    }
  };

  const handleMoveDraftOrder = (idx: number, dir: -1 | 1) => {
    if (!onUpdateCareer || !career.draftState?.draftOrder) return;
    const order = [...career.draftState.draftOrder];
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= order.length) return;
    const tmp = order[idx];
    order[idx] = order[nextIdx];
    order[nextIdx] = tmp;
    try {
      const { nextCareer } = applyDraftOrderEditInCareer(career, order);
      onUpdateCareer(nextCareer, career);
      notify(`1라운드 지명 순서 변경 완료`, 'ok');
    } catch (err) {
      notify(err instanceof Error ? err.message : '지명 순서 변경 오류', 'err');
    }
  };

  // === 2. 구단 영구결번 에디터 ===
  const [retTeam, setRetTeam] = useState<TeamId>(career.playerTeamId);
  const [newRetNum, setNewRetNum] = useState<number>(99);
  const [newRetName, setNewRetName] = useState('');
  const [newRetPos, setNewRetPos] = useState<Position>('SP');
  const [newRetSeason, setNewRetSeason] = useState<number>(career.season);
  const [newRetSummary, setNewRetSummary] = useState('');
  const [editingRetKey, setEditingRetKey] = useState<string | null>(null);
  const [editRetName, setEditRetName] = useState('');
  const [editRetSummary, setEditRetSummary] = useState('');

  const teamRetiredList = useMemo(
    () =>
      (career.leagueHistory?.retiredNumbers ?? [])
        .filter((r) => r.teamId === retTeam)
        .sort((a, b) => a.number - b.number),
    [career.leagueHistory?.retiredNumbers, retTeam]
  );

  const handleAddRetired = () => {
    const action: RetiredNumberEditorAction = {
      kind: 'ADD',
      teamId: retTeam,
      number: newRetNum,
      playerName: newRetName,
      position: newRetPos,
      retiredSeason: newRetSeason,
      careerSummary: newRetSummary,
    };
    if (mode === 'PREGAME' && onPreGameRetiredAction) {
      onPreGameRetiredAction(action);
      setNewRetName('');
      setNewRetSummary('');
      return;
    }
    if (!onUpdateCareer) return;
    try {
      const { nextCareer, logEntry } = applyRetiredNumberEditorActionInCareer(career, action);
      onUpdateCareer(nextCareer, career);
      setNewRetName('');
      setNewRetSummary('');
      notify(`${logEntry.summary} 완료`, 'ok');
    } catch (err) {
      notify(err instanceof Error ? err.message : '영구결번 추가 오류', 'err');
    }
  };

  const handleSaveEditRetired = (teamId: TeamId, number: number) => {
    const action: RetiredNumberEditorAction = {
      kind: 'EDIT',
      teamId,
      number,
      playerName: editRetName,
      careerSummary: editRetSummary,
    };
    if (mode === 'PREGAME' && onPreGameRetiredAction) {
      onPreGameRetiredAction(action);
      setEditingRetKey(null);
      return;
    }
    if (!onUpdateCareer) return;
    try {
      const { nextCareer, logEntry } = applyRetiredNumberEditorActionInCareer(career, action);
      onUpdateCareer(nextCareer, career);
      setEditingRetKey(null);
      notify(`${logEntry.summary} 완료`, 'ok');
    } catch (err) {
      notify(err instanceof Error ? err.message : '영구결번 수정 오류', 'err');
    }
  };

  const handleRemoveRetired = (teamId: TeamId, number: number) => {
    const action: RetiredNumberEditorAction = {
      kind: 'REMOVE',
      teamId,
      number,
    };
    if (mode === 'PREGAME' && onPreGameRetiredAction) {
      onPreGameRetiredAction(action);
      return;
    }
    if (!onUpdateCareer) return;
    try {
      const { nextCareer, logEntry } = applyRetiredNumberEditorActionInCareer(career, action);
      onUpdateCareer(nextCareer, career);
      notify(`${logEntry.summary} 완료`, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : '영구결번 해제 오류', 'err');
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {/* 1) 신인 드래프트 풀 & 픽 오더 에디터 (인게임 전용) */}
      {mode === 'INGAME' && (
      <div className="gm-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-black flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4 text-indigo-500" />
              <span>
                {career.draftState ? `${career.draftState.season} 신인 드래프트 풀 · 지명 순서 에디터` : '신인 드래프트 에디터'}
              </span>
            </h3>
            <p className="text-[11px] text-slate-500">
              미지명 신인 유망주의 이름·능력치·잠재력·이도류 여부를 수정하거나 전체 유망주 스카우팅을 100% 공개할 수 있습니다.
            </p>
          </div>
          {career.draftState && !career.draftState.completed && (
            <button
              type="button"
              onClick={handleRevealAllProspects}
              className="px-3.5 py-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>유망주 전원 능력치 공개</span>
            </button>
          )}
        </div>

        {!career.draftState || career.draftState.completed ? (
          <div className="py-6 text-center text-slate-500">
            현재 진행 대기 중인 신인 드래프트 풀이 없습니다. (차기 시즌 드래프트 생성 시 활성화됩니다)
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* 좌측: 유망주 검색 목록 */}
            <div className="lg:col-span-5 space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={draftQuery}
                  onChange={(e) => setDraftQuery(e.target.value)}
                  placeholder="유망주 이름 · 학교 · 포지션 검색..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {filteredCandidates.map((c) => {
                  const active = selectedCandId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleSelectCandidate(c)}
                      className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        active
                          ? 'bg-indigo-500/15 text-indigo-900 dark:text-indigo-100 font-bold'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-bold">
                          {c.name}{' '}
                          <span className="text-[10px] font-semibold text-slate-500">
                            ({c.position}{c.isTwoWay ? ' · 이도류' : ''})
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">{c.school}</div>
                      </div>
                      <span className="font-mono-stats text-[11px] font-extrabold shrink-0 text-orange-600 dark:text-orange-400">
                        {c.ability}/{c.potential}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 우측: 선택 유망주 편집 + 지명 순서 */}
            <div className="lg:col-span-7 space-y-4">
              {candForm && selectedCandId !== null ? (
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-slate-800 dark:text-slate-100">선택 유망주 수정</span>
                    <button
                      type="button"
                      onClick={handleSaveCandidate}
                      className="px-3 py-1 rounded-lg team-accent-btn font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Save className="w-3 h-3" />
                      <span>유망주 저장</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <label className="space-y-1">
                      <span className="font-semibold">이름</span>
                      <input
                        type="text"
                        value={candForm.name}
                        onChange={(e) => setCandForm({ ...candForm, name: e.target.value })}
                        className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold">출신교</span>
                      <input
                        type="text"
                        value={candForm.school}
                        onChange={(e) => setCandForm({ ...candForm, school: e.target.value })}
                        className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold">포지션</span>
                      <select
                        value={candForm.position}
                        onChange={(e) => setCandForm({ ...candForm, position: e.target.value as Position })}
                        className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                      >
                        {ALL_POSITIONS.map((pos) => (
                          <option key={pos} value={pos}>
                            {pos}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold">OVR (35~99)</span>
                      <input
                        type="number"
                        min={35}
                        max={99}
                        value={candForm.ability}
                        onChange={(e) => {
                          const ovr = Number(e.target.value) || 50;
                          setCandForm({ ...candForm, ability: ovr, potential: Math.max(ovr, candForm.potential) });
                        }}
                        className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-stats font-bold"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold">POT (35~99)</span>
                      <input
                        type="number"
                        min={candForm.ability}
                        max={99}
                        value={candForm.potential}
                        onChange={(e) => setCandForm({ ...candForm, potential: Number(e.target.value) || candForm.ability })}
                        className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-stats font-bold"
                      />
                    </label>
                    <div className="space-y-1">
                      <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer pt-4">
                        <input
                          type="checkbox"
                          checked={Boolean(candForm.isTwoWay)}
                          onChange={(e) => setCandForm({ ...candForm, isTwoWay: e.target.checked })}
                          className="accent-indigo-600"
                        />
                        <span>투타겸업(이도류)</span>
                      </label>
                      {candForm.isTwoWay && (
                        <select
                          value={candForm.twoWaySecondaryPosition ?? 'DH'}
                          onChange={(e) =>
                            setCandForm({ ...candForm, twoWaySecondaryPosition: e.target.value as Position })
                          }
                          className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                        >
                          {ALL_HITTER_LINEUP_POSITIONS.map((pos) => (
                            <option key={pos} value={pos}>
                              겸업: {pos}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-slate-500">
                  좌측에서 유망주를 선택해 능력치·포지션·이도류 여부를 수정하세요.
                </div>
              )}

              {/* 1라운드 지명 순서 */}
              {career.draftState.draftOrder && career.draftState.draftOrder.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-bold text-slate-700 dark:text-slate-200">
                    1라운드 지명 순서 (클릭해 픽 순서 이동)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                    {career.draftState.draftOrder.map((tid, idx) => (
                      <div
                        key={`${tid}-${idx}`}
                        className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex items-center justify-between gap-1"
                      >
                        <div className="flex items-center gap-1 min-w-0">
                          <span className="font-mono-stats text-[10px] font-black text-orange-600 dark:text-orange-400">
                            {idx + 1}
                          </span>
                          <TeamLogo teamId={tid} size="xs" />
                          <span className="text-[11px] font-bold truncate">{KBO_TEAMS[tid].shortName}</span>
                        </div>
                        <div className="flex flex-col">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveDraftOrder(idx, -1)}
                            className="p-0.5 hover:text-orange-500 disabled:opacity-25 cursor-pointer"
                            title="지명 순서 올리기"
                          >
                            <ArrowUp className="w-2.5 h-2.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === career.draftState!.draftOrder.length - 1}
                            onClick={() => handleMoveDraftOrder(idx, 1)}
                            className="p-0.5 hover:text-orange-500 disabled:opacity-25 cursor-pointer"
                            title="지명 순서 내리기"
                          >
                            <ArrowDown className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      )}

      {/* 2) 구단 영구결번 에디터 */}
      <div className="gm-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-black flex items-center gap-1.5">
              <Award className="w-4 h-4 text-amber-500" />
              <span>구단 영구결번 에디터</span>
            </h3>
            <p className="text-[11px] text-slate-500">
              {mode === 'PREGAME'
                ? '새 게임 시작 시 반영될 각 구단의 영구결번 레전드 이름·업적을 수정하거나 신규 등록·해제합니다.'
                : '각 구단의 영구결번 레전드 이름·업적을 수정하거나 신규 영구결번 등록 및 해제를 자유롭게 처리합니다.'}
            </p>
          </div>
          <select
            aria-label="영구결번 구단 선택"
            value={retTeam}
            onChange={(e) => {
              setRetTeam(e.target.value as TeamId);
              setEditingRetKey(null);
            }}
            className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold"
          >
            {teamIds.map((tid) => (
              <option key={tid} value={tid}>
                {KBO_TEAMS[tid].name}
              </option>
            ))}
          </select>
        </div>

        {/* 기존 영구결번 목록 */}
        {teamRetiredList.length === 0 ? (
          <div className="py-4 text-center text-slate-500">
            {KBO_TEAMS[retTeam].name}에 등록된 영구결번이 없습니다.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
            {teamRetiredList.map((rn) => {
              const rKey = `${rn.teamId}-${rn.number}`;
              const isEditing = editingRetKey === rKey;
              return (
                <div key={rKey} className="p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  {isEditing ? (
                    <div className="flex-1 flex flex-wrap items-center gap-2">
                      <span className="font-mono-stats font-black text-amber-600 dark:text-amber-400">
                        #{rn.number}
                      </span>
                      <input
                        type="text"
                        value={editRetName}
                        onChange={(e) => setEditRetName(e.target.value)}
                        className="w-28 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-bold"
                      />
                      <input
                        type="text"
                        value={editRetSummary}
                        onChange={(e) => setEditRetSummary(e.target.value)}
                        className="flex-1 min-w-[180px] px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveEditRetired(rn.teamId, rn.number)}
                        className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold cursor-pointer"
                      >
                        저장
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingRetKey(null)}
                        className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                      >
                        취소
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="min-w-0">
                        <div className="font-bold flex items-center gap-2">
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-mono-stats font-black">
                            #{rn.number}
                          </span>
                          <span>{rn.playerName}</span>
                          <span className="text-[10px] text-slate-500">
                            ({rn.position} · {rn.retiredSeason}년)
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">{rn.careerSummary}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRetKey(rKey);
                            setEditRetName(rn.playerName);
                            setEditRetSummary(rn.careerSummary);
                          }}
                          className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold cursor-pointer"
                        >
                          수정
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveRetired(rn.teamId, rn.number)}
                          className="px-2 py-1 rounded border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>해제</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* 신규 영구결번 추가 폼 */}
        <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 space-y-2">
          <div className="font-bold text-slate-700 dark:text-slate-200">신규 영구결번 즉시 등록</div>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            <input
              type="number"
              min={0}
              max={99}
              value={newRetNum}
              onChange={(e) => setNewRetNum(Number(e.target.value) || 0)}
              placeholder="등번호"
              className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-stats font-bold"
            />
            <input
              type="text"
              value={newRetName}
              onChange={(e) => setNewRetName(e.target.value)}
              placeholder="선수명"
              className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
            />
            <select
              value={newRetPos}
              onChange={(e) => setNewRetPos(e.target.value as Position)}
              className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
            >
              {ALL_POSITIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1982}
              max={career.season + 5}
              value={newRetSeason}
              onChange={(e) => setNewRetSeason(Number(e.target.value) || career.season)}
              placeholder="지정 연도"
              className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-stats"
            />
            <input
              type="text"
              value={newRetSummary}
              onChange={(e) => setNewRetSummary(e.target.value)}
              placeholder="통산 업적 메모 (선택)"
              className="sm:col-span-2 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>
          <button
            type="button"
            disabled={!newRetName.trim()}
            onClick={handleAddRetired}
            className="px-3.5 py-1.5 rounded-lg team-accent-btn font-bold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>영구결번 등록</span>
          </button>
        </div>
      </div>
    </div>
  );
};
