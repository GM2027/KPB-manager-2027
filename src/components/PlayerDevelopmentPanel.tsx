import React, { useMemo, useState } from 'react';
import type { CareerSave, PitchDevFocus, PitchTypeName, Player, PlayerDevOutcome, Position } from '../types/kbo';
import { cloneCareerState } from '../engine/cloneCareerState';
import { getPitchProfile } from '../engine/pitchDevelopmentEffects';
import {
  assessPitchPolish,
  assessPosition,
  cancelDevelopmentProject,
  changePrimaryPosition,
  describeProject,
  DevAssessment,
  DevProjectRequest,
  formatExpectedDuration,
  getDisplayedSuccessChance,
  getOwnDevProject,
  GAMES_PER_DEV_TICK,
  getPitchRemovalBlock,
  getPrimaryChangeBlock,
  getRecommendedNewPitches,
  getRecommendedRoles,
  PITCH_DEV_FOCUSES,
  previewPrimaryChangeOvr,
  PRIMARY_CHANGE_PROFICIENCY,
  removePitchFromArsenal,
  startDevelopmentProject,
  suitabilityLabel,
} from '../engine/playerDevelopmentEngine';
import { AssignablePitcherRole, getPitcherAssignedRole } from '../engine/pitcherRoleEngine';
import { ALL_FIELD_POSITIONS, getPositionProficiency } from '../engine/positionEngine';

interface Props {
  career: CareerSave;
  player: Player;
  onUpdateCareer?: (next: CareerSave) => void;
}

type Selection =
  | { type: 'project'; key: string; title: string; req: DevProjectRequest }
  | { type: 'remove'; key: string; pitch: PitchTypeName }
  | { type: 'primary'; key: string; position: Position };

const POSITION_LABEL: Partial<Record<Position, string>> = {
  C: '포수', '1B': '1루수', '2B': '2루수', '3B': '3루수', SS: '유격수', LF: '좌익수', CF: '중견수', RF: '우익수', DH: '지명타자',
};

const scoreTone = (v: number) =>
  v >= 65 ? 'text-emerald-700 dark:text-emerald-300' : v >= 50 ? 'text-slate-800 dark:text-slate-100' : v >= 35 ? 'text-amber-700 dark:text-amber-300' : 'text-rose-700 dark:text-rose-300';

const OUTCOME_TONE: Record<PlayerDevOutcome, string> = {
  대성공: 'text-emerald-700 dark:text-emerald-300',
  성공: 'text-emerald-700 dark:text-emerald-300',
  '부분 성공': 'text-amber-700 dark:text-amber-300',
  정체: 'text-amber-700 dark:text-amber-300',
  실패: 'text-rose-700 dark:text-rose-300',
  중단: 'text-slate-500 dark:text-slate-400',
};

const Bar: React.FC<{ value: number; tone?: string }> = ({ value, tone = 'bg-indigo-600' }) => (
  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
    <div className={`h-full ${tone}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
  </div>
);

const Title: React.FC<{ children: React.ReactNode; note?: string }> = ({ children, note }) => (
  <div className="flex flex-wrap items-baseline justify-between gap-x-2">
    <h4 className="font-bold text-slate-800 dark:text-slate-100">{children}</h4>
    {note && <span className="text-[11px] text-slate-500 dark:text-slate-400">{note}</span>}
  </div>
);

const rowClass = (selected: boolean, disabled: boolean) =>
  `w-full text-left px-2.5 py-2 min-h-[44px] rounded border transition ${
    selected
      ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50'
      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
  } ${disabled ? 'opacity-60' : 'hover:border-indigo-400 cursor-pointer'}`;

/** 구종 개발·포지션 전향 메뉴: 대상 선택 → 코치 의견 확인 → 승인 */
export const PlayerDevelopmentPanel: React.FC<Props> = ({ career, player, onUpdateCareer }) => {
  const [open, setOpen] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [focus, setFocus] = useState<PitchDevFocus>('균형');
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [showAllHistory, setShowAllHistory] = useState(false);

  // 평가 계산이 저장 데이터를 건드리지 않도록 사본으로 계산
  const view = useMemo(() => {
    if (!open) return null;
    const copy = cloneCareerState(career);
    const p = copy.players[player.id];
    if (!p) return null;
    const isPitcher = p.role === '투수';
    return {
      copy,
      p,
      isPitcher,
      pitches: isPitcher ? (p.ootpRatings?.pitching?.pitches ?? []).map((x) => ({ item: x, profile: getPitchProfile(p, x), removeBlock: getPitchRemovalBlock(p, x.name) })) : [],
      newPitches: isPitcher ? getRecommendedNewPitches(copy, p, 12) : [],
      roles: isPitcher && !p.isTwoWay ? getRecommendedRoles(copy, p) : [],
      currentRole: isPitcher ? getPitcherAssignedRole(copy, p) : null,
      positions: !isPitcher && !p.isTwoWay
        ? ALL_FIELD_POSITIONS.map((pos) => ({ pos, a: assessPosition(copy, p, pos) }))
        : [],
    };
  }, [open, career, player.id]);

  const editable = Boolean(onUpdateCareer) && player.teamId === career.playerTeamId;
  const project = getOwnDevProject(player);
  const summary = project ? `${describeProject(project)} 진행 중 ${project.progress}%` : player.devHistory?.length ? `지난 이력 ${player.devHistory.length}건` : editable ? '새 구종·포지션·보직 훈련 지시' : '보유 구종과 숙련도 보기';

  const apply = (fn: () => CareerSave, text: string) => {
    if (!onUpdateCareer) return;
    try {
      onUpdateCareer(fn());
      setNotice({ ok: true, text });
      setSelection(null);
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : '처리하지 못했습니다.' });
    }
  };

  const pick = (next: Selection) => {
    setNotice(null);
    setSelection((cur) => (cur?.key === next.key ? null : next));
  };

  const renderApproval = () => {
    if (!selection || !view || !editable) return null;
    const { copy, p } = view;
    let a: DevAssessment | null = null;
    let title = '';
    let detail = '';
    let block: string | null = null;
    let run: () => CareerSave;
    let done = '';
    if (selection.type === 'project') {
      const req = selection.req.kind === 'PITCH_POLISH' ? { ...selection.req, focus } : selection.req;
      a =
        req.kind === 'PITCH_POLISH' ? assessPitchPolish(copy, p, req.pitch!, focus)
        : req.kind === 'NEW_PITCH' ? view.newPitches.find((x) => x.pitch === req.pitch)!
        : req.kind === 'ROLE' ? view.roles.find((x) => x.role === req.role)!
        : view.positions.find((x) => x.pos === req.position)!.a;
      title = selection.title;
      block = a.block;
      detail = `적합도 ${a.suitability} (${suitabilityLabel(a.suitability)}), 예상 기간 ${formatExpectedDuration(a.expectedTicks)}${req.kind === 'POSITION' ? '' : `, 성공 가능성 ${Math.round(getDisplayedSuccessChance(req.kind, a.successChance) * 100)}%`}`;
      if (req.kind === 'ROLE') detail += '. 승인하면 보직이 바로 바뀌고, 적응할 때까지 구위와 제구가 조금 떨어집니다.';
      run = () => startDevelopmentProject(career, p.id, req);
      done = `${p.name} 선수 훈련 시작: ${title}`;
    } else if (selection.type === 'remove') {
      title = `${selection.pitch} 제외`;
      block = getPitchRemovalBlock(p, selection.pitch);
      detail = '이 구종을 더 던지지 않고 나머지 구종의 사용률을 늘립니다. 다시 쓰려면 새로 익혀야 합니다.';
      run = () => removePitchFromArsenal(career, p.id, selection.pitch);
      done = `${p.name} 선수 구종 제외: ${selection.pitch}`;
    } else {
      const nextOvr = previewPrimaryChangeOvr(p, selection.position);
      title = `주 포지션을 ${POSITION_LABEL[selection.position]}로 변경`;
      block = getPrimaryChangeBlock(copy, p, selection.position);
      detail = `${POSITION_LABEL[p.position]} 숙련도는 그대로 남습니다. 새 자리 기준 OVR ${p.ability} → ${nextOvr}.`;
      run = () => changePrimaryPosition(career, p.id, selection.position);
      done = `${p.name} 선수의 주 포지션을 ${POSITION_LABEL[selection.position]}로 바꿨습니다.`;
    }
    return (
      <div className="mt-1.5 p-3 rounded border border-indigo-400 dark:border-indigo-700 bg-indigo-50/70 dark:bg-indigo-950/40 space-y-2" data-testid="dev-approval">
        <div className="font-bold text-slate-900 dark:text-white">{title}</div>
        {selection.type === 'project' && selection.req.kind === 'PITCH_POLISH' && (
          <div className="flex flex-wrap gap-1" role="group" aria-label="집중할 부분">
            {PITCH_DEV_FOCUSES.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={focus === f}
                onClick={() => setFocus(f)}
                className={`px-2.5 py-1.5 rounded border font-semibold cursor-pointer ${focus === f ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'}`}
              >
                {f}
              </button>
            ))}
          </div>
        )}
        {a && <p className="text-slate-800 dark:text-slate-100 leading-relaxed">{a.coachOpinion}</p>}
        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{detail}</p>
        {block && <p className="font-semibold text-rose-700 dark:text-rose-300">{block}</p>}
        <div className="flex gap-2">
          <button
            type="button"
            disabled={Boolean(block)}
            onClick={() => apply(run, done)}
            className="px-4 py-2 min-h-[40px] rounded bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold cursor-pointer"
          >
            승인
          </button>
          <button type="button" onClick={() => setSelection(null)} className="px-3 py-2 min-h-[40px] rounded border border-slate-300 dark:border-slate-600 font-semibold cursor-pointer">
            취소
          </button>
        </div>
      </div>
    );
  };

  const history = [...(player.devHistory ?? [])].reverse();

  return (
    <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60" data-testid="player-development">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full min-h-[44px] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer"
      >
        <span className="font-extrabold text-slate-900 dark:text-white">구종 개발·포지션 전향</span>
        <span className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300">
          {summary}
          <span className="font-bold text-indigo-700 dark:text-indigo-300">{open ? '닫기' : '열기'}</span>
        </span>
      </button>

      {open && view && (
        <div className="px-3 pb-3 space-y-4 text-xs">
          {notice && (
            <div role="status" className={`px-3 py-2 rounded border font-semibold ${notice.ok ? 'border-emerald-500/40 text-emerald-800 dark:text-emerald-300' : 'border-rose-500/40 text-rose-700 dark:text-rose-300'}`}>
              {notice.text}
            </div>
          )}

          {project && (
            <div className="p-3 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-2" data-testid="dev-active">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-900 dark:text-white">진행 중: {describeProject(project)}</span>
                <span className="font-mono-stats font-bold">{project.progress}%</span>
              </div>
              <Bar value={project.progress} />
              <div className="text-slate-600 dark:text-slate-300">
                {project.startDate} 시작, 훈련 {project.ticks}회 (예상 {project.expectedTicks}회). 팀 {GAMES_PER_DEV_TICK}경기마다 1회, 스프링캠프·마무리캠프에서는 집중 훈련으로 더 빨리 진행됩니다.
                {project.stalled && ' 이번 주기에는 진척이 멈춰 있습니다.'}
                {project.kind === 'ROLE' && player.roleAdaptation && ` 보직 적응도 ${player.roleAdaptation.value}.`}
              </div>
              <p className="text-slate-800 dark:text-slate-100 leading-relaxed">{project.coachOpinion}</p>
              {editable && (
                <button
                  type="button"
                  onClick={() => apply(() => cancelDevelopmentProject(career, player.id), '훈련을 중단했습니다. 지금까지 오른 수치는 그대로 남습니다.')}
                  className="px-3 py-2 min-h-[40px] rounded border border-slate-300 dark:border-slate-600 font-semibold cursor-pointer"
                >
                  훈련 중단
                </button>
              )}
            </div>
          )}

          {view.isPitcher && (
            <>
              <div className="space-y-1.5">
                <Title note={editable ? '구종을 고르면 집중 훈련을 지시할 수 있습니다' : undefined}>보유 구종</Title>
                {view.pitches.map(({ item, profile, removeBlock }) => {
                  const key = `polish-${item.name}`;
                  const selected = selection?.key === key || selection?.key === `remove-${item.name}`;
                  return (
                    <div key={item.name}>
                      <button
                        type="button"
                        disabled={!editable}
                        onClick={() => pick({ type: 'project', key, title: `${item.name} 집중 훈련`, req: { kind: 'PITCH_POLISH', pitch: item.name } })}
                        className={rowClass(selected, !editable)}
                      >
                        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                          <span className="font-bold text-slate-900 dark:text-white">{item.name}</span>
                          <span className="font-mono-stats text-slate-600 dark:text-slate-300">
                            완성도 <strong className="text-slate-900 dark:text-white">{profile.completion}</strong> / {profile.potential}, 사용 {profile.usagePct}%, 평균 {profile.avgKmh} 최고 {profile.maxKmh}km/h
                          </span>
                        </span>
                        <span className="block my-1"><Bar value={profile.completion} /></span>
                        <span className="text-slate-600 dark:text-slate-300 font-mono-stats">
                          구위 {profile.stuff}, 제구 {profile.control}, 변화량 {profile.movement}
                        </span>
                      </button>
                      {editable && !removeBlock && (
                        <button
                          type="button"
                          onClick={() => pick({ type: 'remove', key: `remove-${item.name}`, pitch: item.name })}
                          className="mt-0.5 px-2 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 underline cursor-pointer"
                        >
                          활용도가 낮은 {item.name} 제외
                        </button>
                      )}
                      {selected && renderApproval()}
                    </div>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <Title note="적합도와 구종 조합을 고려한 추천 순서">새로 배울 구종</Title>
                {view.newPitches.length === 0 && <p className="text-slate-500">배울 수 있는 구종을 모두 보유하고 있습니다.</p>}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {view.newPitches.slice(0, 6).map((r, i) => {
                    const key = `new-${r.pitch}`;
                    const selected = selection?.key === key;
                    return (
                      <div key={r.pitch} className={selected ? 'sm:col-span-2' : ''}>
                        <button type="button" disabled={!editable} onClick={() => pick({ type: 'project', key, title: `신규 구종 ${r.pitch}`, req: { kind: 'NEW_PITCH', pitch: r.pitch } })} className={rowClass(selected, !editable)}>
                          <span className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 dark:text-white">{r.pitch}{i < 3 && <span className="ml-1.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">추천</span>}</span>
                            <span className={`font-semibold ${scoreTone(r.suitability)}`}>{suitabilityLabel(r.suitability)} {r.suitability}</span>
                          </span>
                          <span className="block mt-0.5 text-slate-600 dark:text-slate-300">{formatExpectedDuration(r.expectedTicks)}{r.reasons[0] ? `, ${r.reasons[0]}` : ''}</span>
                        </button>
                        {selected && renderApproval()}
                      </div>
                    );
                  })}
                </div>
              </div>

              {view.roles.length > 0 && (
                <div className="space-y-1.5">
                  <Title note={`현재 ${view.currentRole}${player.roleAdaptation && player.roleAdaptation.value < 100 ? `, 적응도 ${player.roleAdaptation.value}` : ''}`}>보직 전향</Title>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {view.roles.map((r, i) => {
                      const key = `role-${r.role}`;
                      const selected = selection?.key === key;
                      const isCurrent = r.role === view.currentRole;
                      return (
                        <div key={r.role} className={selected ? 'sm:col-span-2' : ''}>
                          <button type="button" disabled={!editable || isCurrent} onClick={() => pick({ type: 'project', key, title: `${r.role} 전향`, req: { kind: 'ROLE', role: r.role as AssignablePitcherRole } })} className={rowClass(selected, !editable || isCurrent)}>
                            <span className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-900 dark:text-white">{r.role}{isCurrent ? <span className="ml-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">현재</span> : i === 0 && <span className="ml-1.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">추천</span>}</span>
                              <span className={`font-semibold ${scoreTone(r.suitability)}`}>{suitabilityLabel(r.suitability)} {r.suitability}</span>
                            </span>
                            <span className="block mt-0.5 text-slate-600 dark:text-slate-300">{r.reasons.slice(0, 2).join(', ') || '특별한 강점이나 약점 없음'}</span>
                          </button>
                          {selected && renderApproval()}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {view.positions.length > 0 && (
            <div className="space-y-1.5">
              <Title note={`숙련도 60 보조 포지션, ${PRIMARY_CHANGE_PROFICIENCY} 주 포지션 전향 가능`}>포지션 숙련도와 전향</Title>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {view.positions
                  .slice()
                  .sort((x, y) => (y.pos === player.position ? 1000 : y.a.suitability + (y.a.proficiency >= 60 ? 100 : 0)) - (x.pos === player.position ? 1000 : x.a.suitability + (x.a.proficiency >= 60 ? 100 : 0)))
                  .map(({ pos, a }) => {
                    const isPrimary = pos === player.position;
                    const canPrimary = !isPrimary && a.proficiency >= PRIMARY_CHANGE_PROFICIENCY;
                    const key = `pos-${pos}`;
                    const selected = selection?.key === key;
                    return (
                      <div key={pos} className={selected ? 'sm:col-span-2' : ''}>
                        <button
                          type="button"
                          disabled={!editable || isPrimary}
                          onClick={() => pick(canPrimary ? { type: 'primary', key, position: pos } : { type: 'project', key, title: `${POSITION_LABEL[pos]} 전향 훈련`, req: { kind: 'POSITION', position: pos } })}
                          className={rowClass(selected, !editable || isPrimary)}
                        >
                          <span className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {POSITION_LABEL[pos]}
                              <span className="ml-1.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">{isPrimary ? '주 포지션' : canPrimary ? '주 포지션 전향 가능' : a.proficiency >= 60 ? '보조 포지션' : ''}</span>
                            </span>
                            <span className="font-mono-stats">숙련도 {getPositionProficiency(player, pos)}</span>
                          </span>
                          <span className="block my-1"><Bar value={a.proficiency} tone={a.proficiency >= 60 ? 'bg-emerald-600' : 'bg-slate-400'} /></span>
                          {!isPrimary && (
                            <span className="block text-slate-600 dark:text-slate-300">
                              <span className={`font-semibold ${scoreTone(a.suitability)}`}>{suitabilityLabel(a.suitability)} {a.suitability}</span>
                              {!canPrimary && !a.block && `, ${formatExpectedDuration(a.expectedTicks)}`}
                              {a.reasons[0] && `, ${a.reasons[0]}`}
                            </span>
                          )}
                        </button>
                        {selected && renderApproval()}
                      </div>
                    );
                  })}
              </div>
              <p className="text-slate-500 dark:text-slate-400">지명타자는 훈련 없이 라인업에서 바로 기용할 수 있습니다.</p>
            </div>
          )}

          {player.isTwoWay && <p className="text-slate-500 dark:text-slate-400">투타겸업 선수의 포지션과 보직은 투타겸업 설정에서 관리합니다.</p>}

          <div className="space-y-1.5">
            <Title>개발·전향 이력</Title>
            {history.length === 0 ? (
              <p className="text-slate-500 dark:text-slate-400">아직 완료한 훈련이 없습니다.</p>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                {(showAllHistory ? history : history.slice(0, 5)).map((h) => (
                  <li key={h.id} className="py-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">{h.label} <span className={`font-bold ${OUTCOME_TONE[h.outcome]}`}>{h.outcome}</span></span>
                      <span className="font-mono-stats text-[11px] text-slate-500 dark:text-slate-400">{h.startDate === h.endDate ? h.endDate : `${h.startDate} ~ ${h.endDate}`}</span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">{h.detail}</div>
                  </li>
                ))}
              </ul>
            )}
            {history.length > 5 && (
              <button type="button" onClick={() => setShowAllHistory((v) => !v)} className="px-2 py-1.5 font-semibold underline cursor-pointer">
                {showAllHistory ? '최근 5건만 보기' : `전체 ${history.length}건 보기`}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
