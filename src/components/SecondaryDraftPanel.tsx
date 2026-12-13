import React, { useMemo, useState } from 'react';
import { CheckCircle2, Shield, Sparkles, Users } from 'lucide-react';
import { KBO_TEAMS } from '../data/kboTeams';
import {
  applyAutoRecommendedProtection,
  autoCompleteSecondaryDraft,
  getSecondaryDraftReferenceSeason,
  getUnprotectedSecondaryDraftPool,
  initSecondaryDraftState,
  isSecondaryDraftProtectEligible,
  isSecondaryDraftSeason,
  makeUserSecondaryDraftPick,
  MAX_SECONDARY_DRAFT_LOSSES_PER_TEAM,
  SECONDARY_DRAFT_FEES_BILLION,
  SECONDARY_DRAFT_PROTECT_LIMIT,
  startSecondaryDraft,
  toggleSecondaryDraftProtection,
} from '../engine/secondaryDraftEngine';
import {
  formatFoggedRatingRange,
  getScoutedRatingDisplay,
  getScoutedSortValues,
} from '../engine/scoutingFogEngine';
import { CareerSave, PlayerRole } from '../types/kbo';
import { TeamLogo } from './TeamLogo';

interface SecondaryDraftPanelProps {
  career: CareerSave;
  fogOfWarScouting?: boolean;
  onUpdateCareer: (next: CareerSave, backup?: CareerSave) => void;
  onSelectPlayer?: (playerId: string) => void;
}

export const SecondaryDraftPanel: React.FC<SecondaryDraftPanelProps> = ({
  career,
  fogOfWarScouting = false,
  onUpdateCareer,
  onSelectPlayer,
}) => {
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [roleFilter, setRoleFilter] = useState<'전체' | PlayerRole>('전체');
  const [searchQuery, setSearchQuery] = useState('');

  const refSeason = getSecondaryDraftReferenceSeason(career);
  const isHeld = isSecondaryDraftSeason(refSeason);
  const sd =
    career.secondaryDraft &&
    (career.secondaryDraft.season === refSeason ||
      career.secondaryDraft.season === career.season)
      ? career.secondaryDraft
      : null;

  const myEligiblePlayers = useMemo(() => {
    return Object.values(career.players)
      .filter((p) => p.teamId === career.playerTeamId && isSecondaryDraftProtectEligible(career, p))
      .sort((a, b) => b.ability - a.ability || b.potential - a.potential);
  }, [career]);

  const myEligibleIdSet = useMemo(
    () => new Set(myEligiblePlayers.map((p) => p.id)),
    [myEligiblePlayers]
  );

  const myProtectedSet = useMemo(() => {
    const raw = sd?.protectedByTeam[career.playerTeamId] ?? [];
    return new Set(raw.filter((id) => myEligibleIdSet.has(id)));
  }, [sd, career.playerTeamId, myEligibleIdSet]);

  const unprotectedPool = useMemo(() => {
    if (!sd || sd.stage !== 'DRAFTING') return [];
    const q = searchQuery.trim().toLowerCase();
    const filtered = getUnprotectedSecondaryDraftPool(career, career.playerTeamId).filter((p) => {
      if (roleFilter !== '전체' && p.role !== roleFilter) return false;
      if (q) {
        const teamShort = KBO_TEAMS[p.teamId].shortName.toLowerCase();
        return (
          p.name.toLowerCase().includes(q) ||
          p.position.toLowerCase().includes(q) ||
          teamShort.includes(q)
        );
      }
      return true;
    });
    if (!fogOfWarScouting) return filtered;
    return [...filtered].sort((a, b) => {
      const sa = getScoutedSortValues(career, a, true);
      const sb = getScoutedSortValues(career, b, true);
      return sb.ovr - sa.ovr || sb.pot - sa.pot || a.age - b.age || a.name.localeCompare(b.name, 'ko');
    });
  }, [career, sd, roleFilter, searchQuery, fogOfWarScouting]);

  if (!isHeld) {
    return (
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
          <Shield className="w-4 h-4 text-slate-400 shrink-0" />
          <span>
            <strong className="text-slate-800 dark:text-slate-200">KBO 공식 2차 드래프트 (격년제)</strong> —{' '}
            {refSeason} 오프시즌은 비개최 해입니다. 차기 2차 드래프트는{' '}
            <strong className="font-mono-stats">{refSeason + 1}</strong> 오프시즌에 개최됩니다.
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-violet-500/40 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 flex-wrap">
            <Sparkles className="w-4 h-4 text-violet-600 dark:text-violet-400" />
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              {sd?.season ?? refSeason} KBO 공식 2차 드래프트 (격년제 · 35인 보호선수 &amp; 1~3R)
            </h2>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                sd?.stage === 'COMPLETED'
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : sd?.stage === 'DRAFTING'
                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'bg-violet-500/15 text-violet-700 dark:text-violet-300'
              }`}
            >
              {sd?.stage === 'COMPLETED'
                ? '완료'
                : sd?.stage === 'DRAFTING'
                ? `${sd.currentRound}라운드 진행 중`
                : sd?.stage === 'PROTECT'
                ? `보호명단 지정 (${myProtectedSet.size}/${SECONDARY_DRAFT_PROTECT_LIMIT}명)`
                : '개최 대기'}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            당해 신인·당해 FA 계약·육성·외국인·군보류는 자동 보호 · 나머지 국내 1·2군 선수 중 최대 {SECONDARY_DRAFT_PROTECT_LIMIT}인 보호 · 양도금 1R 4억 / 2R 3억 / 3R 2억 · 구단당 피지명 상한 {MAX_SECONDARY_DRAFT_LOSSES_PER_TEAM}명
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!sd ? (
            <button
              type="button"
              onClick={() => {
                try {
                  const next = initSecondaryDraftState(career);
                  onUpdateCareer(next);
                  setExpanded(true);
                  setNotice({
                    type: 'ok',
                    text: '35인 보호선수 추천 명단이 자동 세팅되었습니다. 명단을 확인·조정한 뒤 드래프트를 개시하세요.',
                  });
                } catch (err) {
                  setNotice({ type: 'err', text: err instanceof Error ? err.message : '초기화 오류' });
                }
              }}
              className="px-3.5 py-1.5 rounded bg-violet-600 hover:bg-violet-700 text-white font-extrabold cursor-pointer"
            >
              2차 드래프트 보호명단 열기
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="px-3 py-1.5 rounded border border-violet-500/40 text-violet-700 dark:text-violet-300 hover:bg-violet-500/10 font-bold cursor-pointer"
            >
              {expanded ? '접기' : sd.stage === 'COMPLETED' ? '결과 보기' : '진행 화면 열기'}
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`px-3 py-2 rounded border font-semibold ${
            notice.type === 'ok'
              ? 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/40 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Stage 1: 35-man Protection List */}
      {sd && expanded && sd.stage === 'PROTECT' && (
        <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Users className="w-4 h-4 text-violet-500" />
              <span>
                보호 지정 대상 {myEligiblePlayers.length}명 중{' '}
                <strong className="text-violet-600 dark:text-violet-400">
                  {myProtectedSet.size}/{SECONDARY_DRAFT_PROTECT_LIMIT}명
                </strong>{' '}
                보호 중 (비보호 {Math.max(0, myEligiblePlayers.length - myProtectedSet.size)}명)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  try {
                    onUpdateCareer(applyAutoRecommendedProtection(career));
                    setNotice({ type: 'ok', text: 'AI 추천 35인 보호명단으로 재정렬했습니다.' });
                  } catch (err) {
                    setNotice({
                      type: 'err',
                      text: err instanceof Error ? err.message : '자동 추천 적용 오류',
                    });
                  }
                }}
                className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold cursor-pointer"
              >
                AI 35인 자동 추천
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    const { nextCareer, backupSnapshot } = startSecondaryDraft(career);
                    onUpdateCareer(nextCareer, backupSnapshot);
                    setNotice({
                      type: 'ok',
                      text: '35인 보호명단이 확정되어 KBO 2차 드래프트가 개시되었습니다!',
                    });
                  } catch (err) {
                    setNotice({ type: 'err', text: err instanceof Error ? err.message : '개시 오류' });
                  }
                }}
                className="px-3.5 py-1.5 rounded bg-violet-600 hover:bg-violet-700 text-white font-extrabold cursor-pointer"
              >
                보호명단 확정 · 2차 드래프트 개시
              </button>
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 pr-1">
            {myEligiblePlayers.map((p) => {
              const isProt = myProtectedSet.has(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    try {
                      onUpdateCareer(toggleSecondaryDraftProtection(career, p.id));
                    } catch (err) {
                      setNotice({ type: 'err', text: err instanceof Error ? err.message : '변경 오류' });
                    }
                  }}
                  className={`px-2.5 py-1.5 rounded border text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                    isProt
                      ? 'border-violet-500/60 bg-violet-500/10 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 text-slate-500 hover:border-slate-400'
                  }`}
                >
                  <div className="min-w-0 truncate">
                    <span className="font-bold">{p.name}</span>{' '}
                    <span className="text-[10px]">
                      ({p.position} · {p.age}세 · {p.rosterTier})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 font-mono-stats">
                    <span className="text-[11px] font-bold text-orange-600 dark:text-orange-400">
                      {p.ability}/{p.potential}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        isProt
                          ? 'bg-violet-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {isProt ? '보호' : '제외'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Stage 2: Live 1~3R Drafting */}
      {sd && expanded && sd.stage === 'DRAFTING' && (
        <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/25 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-extrabold text-amber-900 dark:text-amber-200">
                현재 차례: {sd.currentRound}라운드 {sd.currentPickIdx + 1}순위 —{' '}
                {KBO_TEAMS[sd.draftOrder[sd.currentPickIdx]].name} (양도금{' '}
                {SECONDARY_DRAFT_FEES_BILLION[sd.currentRound]}억 원)
              </div>
              <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                타 구단 비보호 선수 중 원하는 자원을 지명하거나, 원하지 않으면 패스를 선택하세요.
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  try {
                    const { nextCareer, backupSnapshot } = makeUserSecondaryDraftPick(career, null);
                    onUpdateCareer(nextCareer, backupSnapshot);
                    setNotice({ type: 'ok', text: `${sd.currentRound}라운드 지명을 패스했습니다.` });
                  } catch (err) {
                    setNotice({ type: 'err', text: err instanceof Error ? err.message : '패스 오류' });
                  }
                }}
                className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold cursor-pointer"
              >
                {sd.currentRound}R 패스
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    const { nextCareer, backupSnapshot } = autoCompleteSecondaryDraft(career);
                    onUpdateCareer(nextCareer, backupSnapshot);
                    setNotice({ type: 'ok', text: '남은 2차 드래프트 라운드를 일괄 완료했습니다.' });
                  } catch (err) {
                    setNotice({
                      type: 'err',
                      text: err instanceof Error ? err.message : '자동 완료 오류',
                    });
                  }
                }}
                className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-900 text-white font-bold cursor-pointer"
              >
                남은 라운드 자동 완료
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="타 구단 비보호 선수 검색 (이름·구단·포지션)..."
              className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
            />
            {(['전체', '타자', '투수'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                  roleFilter === r
                    ? 'bg-violet-600 text-white'
                    : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <div className="max-h-72 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-100 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 px-2.5 text-left">선수</th>
                  <th className="py-2 px-2 text-left">원소속</th>
                  <th className="py-2 px-2 text-center">포지션</th>
                  <th className="py-2 px-2 text-right">나이</th>
                  <th className="py-2 px-2 text-right">OVR/POT</th>
                  <th className="py-2 px-2.5 text-right">지명</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {unprotectedPool.slice(0, 60).map((cand) => (
                  <tr key={cand.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-1.5 px-2.5 font-bold">
                      <button
                        type="button"
                        onClick={() => onSelectPlayer?.(cand.id)}
                        className="hover:text-violet-600 hover:underline cursor-pointer"
                      >
                        {cand.name}
                      </button>
                    </td>
                    <td className="py-1.5 px-2">
                      <span className="inline-flex items-center gap-1">
                        <TeamLogo teamId={cand.teamId} size="xs" />
                        <span>{KBO_TEAMS[cand.teamId].shortName}</span>
                      </span>
                    </td>
                    <td className="py-1.5 px-2 text-center font-mono-stats">{cand.position}</td>
                    <td className="py-1.5 px-2 text-right font-mono-stats">{cand.age}세</td>
                    <td className="py-1.5 px-2 text-right font-mono-stats font-bold text-orange-600 dark:text-orange-400">
                      {(() => {
                        const sv = getScoutedRatingDisplay(career, cand, fogOfWarScouting);
                        return (
                          <span className={sv.isFogged ? 'text-amber-600 dark:text-amber-400' : ''}>
                            {sv.ovrText}/{sv.potText}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="py-1.5 px-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            const { nextCareer, backupSnapshot, pick } = makeUserSecondaryDraftPick(
                              career,
                              cand.id
                            );
                            onUpdateCareer(nextCareer, backupSnapshot);
                            setNotice({
                              type: 'ok',
                              text: `${pick.round}라운드 ${pick.playerName} (${pick.position}) 지명 완료! (양도금 ${pick.transferFeeBillion}억)`,
                            });
                          } catch (err) {
                            setNotice({ type: 'err', text: err instanceof Error ? err.message : '지명 오류' });
                          }
                        }}
                        className="px-2.5 py-1 rounded bg-violet-600 hover:bg-violet-700 text-white font-bold cursor-pointer"
                      >
                        지명 ({SECONDARY_DRAFT_FEES_BILLION[sd.currentRound]}억)
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Stage 3: Draft Results Log */}
      {sd && expanded && sd.picks.length > 0 && (
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-1.5 font-extrabold text-slate-800 dark:text-slate-200">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            <span>
              2차 드래프트 지명 결과 ({sd.picks.filter((x) => !x.passed).length}명 이적 확정)
            </span>
          </div>
          <div className="max-h-56 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-1.5 text-[11px]">
            {sd.picks
              .filter((x) => !x.passed)
              .map((pk) => {
                const involvesMe =
                  pk.pickingTeamId === career.playerTeamId || pk.fromTeamId === career.playerTeamId;
                return (
                  <div
                    key={pk.overall}
                    className={`px-2.5 py-1.5 rounded border flex items-center justify-between gap-2 ${
                      involvesMe
                        ? 'border-violet-500/50 bg-violet-500/10 font-bold'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40'
                    }`}
                  >
                    <span className="truncate">
                      <span className="font-mono-stats text-violet-600 dark:text-violet-400 mr-1">
                        {pk.round}R#{pk.overall}
                      </span>
                      {KBO_TEAMS[pk.pickingTeamId].shortName} ←{' '}
                      <strong>{pk.playerName}</strong> ({pk.position} · 전{' '}
                      {pk.fromTeamId ? KBO_TEAMS[pk.fromTeamId].shortName : ''})
                    </span>
                    <span className="font-mono-stats text-slate-500 shrink-0">
                      {(() => {
                        if (!fogOfWarScouting || involvesMe) {
                          return `${pk.ability}/${pk.potential}`;
                        }
                        const pickedPl = pk.playerId ? career.players[pk.playerId] : undefined;
                        if (pickedPl) {
                          const sv = getScoutedRatingDisplay(career, pickedPl, true);
                          return `${sv.ovrText}/${sv.potText}`;
                        }
                        return `${formatFoggedRatingRange(`${career.careerId}:sd:${pk.overall}:ovr`, pk.ability ?? 60, 4)}/${formatFoggedRatingRange(`${career.careerId}:sd:${pk.overall}:pot`, pk.potential ?? 65, 5)}`;
                      })()}{' '}
                      · {pk.transferFeeBillion}억
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
};
