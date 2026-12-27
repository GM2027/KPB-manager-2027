/**
 * 시즌 결산 매거진 (표시 전용)
 * - seasonReportEngine이 계산한 실제 시즌 결과를 연간 매거진처럼 한 쪽씩 넘겨 보여 준다.
 * - 시즌 결과(우승·준우승·가을야구·중위권·하위권)에 따라 표지 색과 분위기가 달라진다.
 */
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { hasOwnClubSeasonRecord, KBO_TEAMS } from '../data/kboTeams';
import { TEAM_UI_THEMES } from '../data/realKboHistories';
import { resolvePlayerPortraitSync } from '../engine/playerPortraitEngine';
import { listSeasonReports, SEASON_RESULT_LABEL } from '../engine/seasonReportEngine';
import type { CareerSave, SeasonReportArchive, SeasonReportPlayer, TeamId } from '../types/kbo';
import { AnimatedNumber } from './AnimatedNumber';
import { TeamLogo } from './TeamLogo';

interface SeasonMagazineProps {
  career: CareerSave;
  /** 처음 펼칠 시즌 (없으면 가장 최근 호) */
  season?: number;
  onClose: () => void;
  onSelectPlayer?: (playerId: string) => void;
}

const ROUND_LABEL: Record<string, string> = {
  WILDCARD: '와일드카드 결정전',
  SEMI_PO: '준플레이오프',
  PO: '플레이오프',
  KOREAN_SERIES: '한국시리즈',
};

const COVER_COPY: Record<SeasonReportArchive['result'], { title: string; sub: string }> = {
  CHAMPION: { title: '우리가 챔피언이다', sub: '한국시리즈 정상에 오른 한 해의 모든 기록' },
  RUNNER_UP: { title: '마지막 한 걸음', sub: '한국시리즈까지 달려온 시즌을 돌아본다' },
  POSTSEASON: { title: '가을을 달리다', sub: '포스트시즌 무대를 밟은 시즌의 기록' },
  MIDDLE: { title: '다음 가을을 향해', sub: '순위표 한가운데에서 찾은 과제와 희망' },
  LOWER: { title: '다시 쌓아 올린다', sub: '힘겨웠던 시즌을 숫자로 돌아본다' },
};

const PAGES = ['표지', '시즌 성적', '시즌 흐름', '전년 비교', '올해의 선수', '영입 평가', '재정 결산', '기록·하이라이트', '운영 평가', '지난 호'] as const;

const short = (t: TeamId): string => KBO_TEAMS[t]?.shortName ?? t;
const pct3 = (v: number): string => v.toFixed(3).replace(/^0/, '');
const recordText = (r: { wins: number; losses: number; draws: number }): string =>
  `${r.wins}승 ${r.losses}패${r.draws > 0 ? ` ${r.draws}무` : ''}`;
const won = (v: number): string => `${v.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}억 원`;

function coverStyle(result: SeasonReportArchive['result'], club: string, dark: string): { bg: string; ink: string; accent: string; photo: string } {
  switch (result) {
    case 'CHAMPION':
      return {
        bg: `radial-gradient(90% 70% at 68% 42%, rgba(255,214,102,.62), transparent 68%), linear-gradient(160deg, ${club}, ${dark})`,
        ink: '#ffffff',
        accent: '#ffd666',
        photo: 'none',
      };
    case 'RUNNER_UP':
      return {
        bg: `radial-gradient(90% 70% at 68% 42%, rgba(226,232,240,.42), transparent 68%), linear-gradient(160deg, ${club}, ${dark})`,
        ink: '#ffffff',
        accent: '#e2e8f0',
        photo: 'none',
      };
    case 'POSTSEASON':
      return { bg: `linear-gradient(150deg, ${club} 0 58%, ${dark} 58.2%)`, ink: '#ffffff', accent: '#ffffff', photo: 'none' };
    case 'MIDDLE':
      return { bg: `linear-gradient(180deg, #eef1f5 0 62%, ${club} 62.2%)`, ink: '#111827', accent: club, photo: 'none' };
    default:
      return { bg: 'linear-gradient(170deg, #2b3038, #14171c)', ink: '#e5e7eb', accent: '#9ca3af', photo: 'grayscale(.75) contrast(1.05)' };
  }
}

// ───────────────────────── 공통 조각 ─────────────────────────

const Portrait: React.FC<{ career: CareerSave; player: SeasonReportPlayer | null; teamId: TeamId; className?: string; filter?: string }> = ({ career, player, teamId, className, filter }) => {
  const live = player ? career.players[player.playerId] : undefined;
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [player?.playerId]);
  if (!live) return null;
  // 시즌이 끝난 뒤 팀을 떠났어도 그 시즌에 뛴 구단 모습으로 표시
  const moved = live.teamId !== teamId || !['1군', '2군', '육성'].includes(live.rosterTier);
  const res = resolvePlayerPortraitSync(moved ? { ...live, teamId, rosterTier: '1군' } : live);
  return (
    <motion.img
      key={live.id}
      src={failed ? res.fallbackSilhouetteSrc : res.src}
      onError={() => setFailed(true)}
      alt={`${player!.name} 선수 사진`}
      draggable={false}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, delay: 0.12, ease: 'easeOut' }}
      className={className}
      style={{ filter }}
    />
  );
};

const PageTitle: React.FC<{ title: string; lead?: string }> = ({ title, lead }) => (
  <header className="mb-5 @2xl:mb-7">
    <h2 className="text-2xl @2xl:text-4xl font-black tracking-tight text-slate-950">{title}</h2>
    {lead && <p className="mt-1.5 text-sm text-slate-600 max-w-[60ch]">{lead}</p>}
  </header>
);

const Section: React.FC<{ title: string; children: React.ReactNode; className?: string }> = ({ title, children, className = '' }) => (
  <section className={className}>
    <h3 className="mb-2.5 pb-1.5 border-b-2 border-slate-900 text-[15px] font-extrabold text-slate-900">{title}</h3>
    {children}
  </section>
);

const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="py-3 text-sm text-slate-500">{children}</p>;

const Figure: React.FC<{ label: string; children: React.ReactNode; note?: string }> = ({ label, children, note }) => (
  <div className="min-w-0">
    <dt className="text-[12px] text-slate-500">{label}</dt>
    <dd className="text-2xl @2xl:text-3xl font-black font-mono-stats text-slate-950 leading-tight">{children}</dd>
    {note && <dd className="text-[12px] text-slate-600 mt-0.5">{note}</dd>}
  </div>
);

/** 이름 · 막대 · 값 (한 가지 색, 크기 비교용) */
const BarRow: React.FC<{ label: string; value: number; max: number; text: string; delay?: number }> = ({ label, value, max, text, delay = 0 }) => (
  <div className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-3 py-1.5" title={`${label} ${text}`}>
    <span className="text-[13px] text-slate-700 truncate">{label}</span>
    <span className="h-2.5 rounded-r bg-slate-100">
      <span
        className="ui-bar-grow block h-full rounded-r"
        style={{ width: `${max > 0 ? Math.max(1, Math.min(100, (value / max) * 100)) : 0}%`, background: 'var(--mag)', animationDelay: `${delay}ms` }}
      />
    </span>
    <span className="text-[13px] font-bold font-mono-stats text-slate-900 text-right">{text}</span>
  </div>
);

const Delta: React.FC<{ diff: number; text: string; goodWhenUp?: boolean }> = ({ diff, text, goodWhenUp = true }) => {
  if (Math.abs(diff) < 1e-9) return <span className="text-slate-500">변화 없음</span>;
  const good = diff > 0 === goodWhenUp;
  const Icon = diff > 0 ? ArrowUp : ArrowDown;
  return (
    <span className={`inline-flex items-center gap-0.5 font-bold ${good ? 'text-emerald-700' : 'text-rose-700'}`}>
      <Icon className="w-3.5 h-3.5" aria-label={diff > 0 ? '상승' : '하락'} />
      {text}
    </span>
  );
};

// ───────────────────────── 그래프 ─────────────────────────

const MonthChart: React.FC<{ report: SeasonReportArchive }> = ({ report }) => {
  const [hover, setHover] = useState<number | null>(null);
  const rows = report.months.map((m) => ({ ...m, pct: m.wins + m.losses > 0 ? m.wins / (m.wins + m.losses) : 0 }));
  return (
    <div>
      <div className="relative h-44 flex items-end gap-2 @2xl:gap-4 pr-16 border-b border-slate-300" role="img" aria-label={`월별 승률. ${rows.map((r) => `${r.month}월 ${pct3(r.pct)}`).join(', ')}`}>
        <div className="absolute inset-x-0 border-t border-dashed border-slate-400" style={{ bottom: `${(0.5 / 0.85) * 84}%` }}>
          <span className="absolute right-0 -top-4 text-[11px] text-slate-500">승률 .500</span>
        </div>
        {rows.map((r, i) => (
          <div
            key={r.month}
            tabIndex={0}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            className="relative flex-1 h-full flex flex-col justify-end items-center outline-none"
          >
            <span className="text-[12px] font-bold font-mono-stats text-slate-900 mb-1">{pct3(r.pct)}</span>
            <motion.div
              className="w-full max-w-11 rounded-t"
              style={{ background: 'var(--mag)', opacity: hover === null || hover === i ? 1 : 0.45, transformOrigin: 'bottom', height: `${Math.min(1, r.pct / 0.85) * 84}%` }}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ duration: 0.5, delay: 0.1 + i * 0.05, ease: 'easeOut' }}
            />
            {hover === i && (
              <div className="absolute bottom-full mb-1 z-10 whitespace-nowrap rounded bg-slate-900 text-white text-[12px] px-2 py-1 pointer-events-none">
                {r.month}월 {recordText(r)} · 득점 {r.runsScored} 실점 {r.runsAllowed}
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="flex gap-2 @2xl:gap-4 pr-16 mt-1.5">
        {rows.map((r) => (
          <div key={r.month} className="flex-1 text-center text-[12px] text-slate-600 leading-tight">
            <div className="font-bold">{r.month}월</div>
            <div className="font-mono-stats">
              {r.wins}-{r.losses}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const RankChart: React.FC<{ report: SeasonReportArchive }> = ({ report }) => {
  const pts = report.rankTrend;
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = 220;
  const L = 34;
  const R = 58;
  const T = 14;
  const B = 26;
  const total = Math.max(1, pts[pts.length - 1]?.games ?? 1);
  const x = (g: number) => L + (g / total) * (W - L - R);
  const y = (rank: number) => T + ((rank - 1) / Math.max(1, report.teamCount - 1)) * (H - T - B);
  if (pts.length < 2) return <Empty>순위 변화 기록이 없습니다.</Empty>;
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.games).toFixed(1)},${y(p.rank).toFixed(1)}`).join('');
  const last = pts[pts.length - 1];
  const h = hover === null ? null : pts[hover];
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const g = (((e.clientX - box.left) / box.width) * W - L) / (W - L - R) * total;
    let best = 0;
    pts.forEach((p, i) => {
      if (Math.abs(p.games - g) < Math.abs(pts[best].games - g)) best = i;
    });
    setHover(best);
  };
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto touch-pan-y"
        role="img"
        aria-label={`순위 변화. 최고 ${Math.min(...pts.map((p) => p.rank))}위, 최저 ${Math.max(...pts.map((p) => p.rank))}위, 최종 ${last.rank}위`}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => setHover(null)}
      >
        {[1, 5, report.teamCount].map((r) => (
          <g key={r}>
            <line x1={L} x2={W - R} y1={y(r)} y2={y(r)} stroke={r === 5 ? '#64748b' : '#e2e8f0'} strokeDasharray={r === 5 ? '4 4' : undefined} />
            <text x={L - 7} y={y(r) + 4} textAnchor="end" fontSize="13" fill="#475569">
              {r}위
            </text>
          </g>
        ))}
        <text x={L + 4} y={y(5) + 15} fontSize="12" fill="#64748b" stroke="#fff" strokeWidth="4" paintOrder="stroke">
          포스트시즌 진출선
        </text>
        <motion.path
          d={d}
          fill="none"
          stroke="var(--mag)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1, ease: 'easeInOut' }}
        />
        <circle cx={x(last.games)} cy={y(last.rank)} r="5" fill="var(--mag)" stroke="#fff" strokeWidth="2" />
        <text x={x(last.games) + 11} y={y(last.rank) + 5} fontSize="16" fontWeight="800" fill="#0f172a">
          {last.rank}위
        </text>
        {[0.25, 0.5, 0.75, 1].map((k) => (
          <text key={k} x={x(total * k)} y={H - 6} textAnchor="middle" fontSize="12" fill="#64748b">
            {Math.round(total * k)}경기
          </text>
        ))}
        {h && (
          <g pointerEvents="none">
            <line x1={x(h.games)} x2={x(h.games)} y1={T} y2={H - B} stroke="#94a3b8" />
            <circle cx={x(h.games)} cy={y(h.rank)} r="5" fill="var(--mag)" stroke="#fff" strokeWidth="2" />
          </g>
        )}
      </svg>
      {h && (
        <div
          className="absolute top-0 -translate-x-1/2 whitespace-nowrap rounded bg-slate-900 text-white text-[12px] px-2 py-1 pointer-events-none"
          style={{ left: `${Math.min(84, Math.max(16, (x(h.games) / W) * 100))}%` }}
        >
          {h.date.slice(5).replace('-', '월 ')}일 · {h.rank}위 · 승패 차 {h.margin > 0 ? `+${h.margin}` : h.margin}
        </div>
      )}
    </div>
  );
};

// ───────────────────────── 쪽 ─────────────────────────

type PageProps = { career: CareerSave; r: SeasonReportArchive; onSelectPlayer?: (id: string) => void };

const Cover: React.FC<PageProps> = ({ career, r }) => {
  const theme = TEAM_UI_THEMES[r.teamId] ?? TEAM_UI_THEMES['한화'];
  const st = coverStyle(r.result, theme.primaryLight, theme.bannerTo);
  const copy = COVER_COPY[r.result];
  const name = short(r.teamId);
  const footInk = r.result === 'MIDDLE' ? '#ffffff' : st.ink;
  return (
    <div className="relative h-full min-h-[560px] overflow-hidden" style={{ background: st.bg, color: st.ink }} data-result={r.result} data-testid="magazine-cover">
      {/* 제호: 구단 이름을 표지 폭 가득 */}
      <div className="absolute inset-x-0 top-0 px-[4cqw] pt-[2.4cqw] @2xl:pt-5">
        <div className="flex items-center justify-between text-[12px] @2xl:text-sm font-bold">
          <span>{KBO_TEAMS[r.teamId]?.name ?? name} 연간 결산</span>
          <span className="font-mono-stats">{r.season} 시즌</span>
        </div>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5 }}
          className="font-black leading-[0.95] tracking-[-0.04em] whitespace-nowrap"
          style={{ fontSize: `min(${Math.min(30, 92 / Math.max(2, name.length)).toFixed(1)}cqw, 210px)`, color: r.result === 'MIDDLE' ? st.accent : st.ink }}
        >
          {name}
        </motion.div>
      </div>
      <Portrait
        career={career}
        player={r.mvp}
        teamId={r.teamId}
        filter={st.photo}
        className="absolute bottom-0 left-1/2 -translate-x-[38%] @2xl:left-auto @2xl:right-[4cqw] @2xl:translate-x-0 h-[66%] @2xl:h-[80%] w-auto max-w-none object-contain object-bottom select-none"
      />
      <div className="absolute inset-x-0 bottom-0 h-3/5 pointer-events-none" style={{ background: r.result === 'MIDDLE' ? 'none' : 'linear-gradient(0deg, rgba(0,0,0,.62), transparent)' }} />
      <div className={`absolute left-[4cqw] bottom-[4cqw] @2xl:bottom-8 max-w-[92cqw] @2xl:max-w-[52cqw]`} style={{ color: footInk }}>
        <div className="flex items-center gap-3 mb-3">
          <span className="rounded-lg bg-white p-1.5">
            <TeamLogo teamId={r.teamId} size="lg" bare />
          </span>
          <div className="leading-none">
            <div className="text-6xl @2xl:text-8xl font-black font-mono-stats tracking-tighter" style={{ color: r.result === 'MIDDLE' ? footInk : st.accent }}>
              {r.result === 'CHAMPION' ? '우승' : r.result === 'RUNNER_UP' ? '준우승' : <AnimatedNumber value={r.regular.rank} durationMs={700} countOnMount suffix="위" />}
            </div>
          </div>
        </div>
        <div className="text-2xl @2xl:text-[42px] font-black leading-tight tracking-tight">{copy.title}</div>
        <p className="mt-1.5 text-sm @2xl:text-base">{copy.sub}</p>
        <p className="mt-3 text-[13px] @2xl:text-sm font-bold">
          정규시즌 {r.regular.rank}위 · {recordText(r.regular)} · 승률 {pct3(r.regular.pct)}
        </p>
        {r.mvp && (
          <p className="text-[13px] @2xl:text-sm">
            표지 선수 <b>{r.mvp.name}</b> (구단 MVP)
          </p>
        )}
      </div>
    </div>
  );
};

const ResultsPage: React.FC<PageProps> = ({ r }) => (
  <div>
    <PageTitle title={`${r.regular.rank}위로 마친 ${r.season} 시즌`} lead={`${r.regular.games}경기 ${recordText(r.regular)}, 1위와 ${r.regular.gb === 0 ? '같은 자리' : `${r.regular.gb}경기 차`}로 정규시즌을 마쳤습니다.`} />
    <dl className="grid grid-cols-2 @2xl:grid-cols-4 gap-x-6 gap-y-5 mb-8">
      <Figure label="승리">
        <AnimatedNumber value={r.regular.wins} durationMs={800} countOnMount suffix="승" />
      </Figure>
      <Figure label="승률">
        <AnimatedNumber value={r.regular.pct} decimals={3} omitLeadingZero durationMs={800} countOnMount />
      </Figure>
      <Figure label="득점 / 실점" note={`득실차 ${(r.regular.runsScored ?? 0) - (r.regular.runsAllowed ?? 0) > 0 ? '+' : ''}${(r.regular.runsScored ?? 0) - (r.regular.runsAllowed ?? 0)}`}>
        <AnimatedNumber value={r.regular.runsScored ?? 0} durationMs={800} countOnMount />
        <span className="text-slate-400"> / </span>
        <AnimatedNumber value={r.regular.runsAllowed ?? 0} durationMs={800} countOnMount />
      </Figure>
      <Figure label="최다 연승 / 연패">
        {r.longestWinStreak}
        <span className="text-slate-400"> / </span>
        {r.longestLoseStreak}
      </Figure>
    </dl>
    <div className="grid @2xl:grid-cols-2 gap-8">
      <Section title="정규시즌 세부 성적">
        <table className="w-full text-sm">
          <tbody className="divide-y divide-slate-200">
            {(
              [
                ['홈 경기', recordText(r.home)],
                ['원정 경기', recordText(r.away)],
                ['팀 타율', r.regular.avg == null ? '-' : pct3(r.regular.avg)],
                ['팀 OPS', r.regular.ops == null ? '-' : pct3(r.regular.ops)],
                ['팀 홈런 / 도루', `${r.regular.hr ?? '-'} / ${r.regular.sb ?? '-'}`],
                ['팀 평균자책점', r.regular.era == null ? '-' : r.regular.era.toFixed(2)],
                ['팀 WHIP', r.regular.whip == null ? '-' : r.regular.whip.toFixed(2)],
              ] as [string, string][]
            ).map(([k, v]) => (
              <tr key={k}>
                <th className="py-2 text-left font-normal text-slate-600">{k}</th>
                <td className="py-2 text-right font-bold font-mono-stats">{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section title="포스트시즌">
        {r.postseason.series.length === 0 ? (
          <Empty>{r.regular.rank <= 5 ? '포스트시즌 시리즈 기록이 없습니다.' : '포스트시즌에 진출하지 못했습니다.'}</Empty>
        ) : (
          <ul className="divide-y divide-slate-200 text-sm">
            {r.postseason.series.map((s) => (
              <li key={s.round} className="py-2.5 flex items-center gap-3">
                <TeamLogo teamId={s.opponent} size="xs" />
                <div className="min-w-0">
                  <div className="font-bold">{ROUND_LABEL[s.round] ?? s.round}</div>
                  <div className="text-slate-600">상대 {short(s.opponent)}</div>
                </div>
                <div className="ml-auto text-right">
                  <div className="font-black font-mono-stats text-lg leading-none">
                    {s.wins}승 {s.losses}패
                  </div>
                  <div className={s.won ? 'text-emerald-700 font-bold' : 'text-slate-600'}>{s.won ? '시리즈 승리' : '시리즈 탈락'}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
        {r.postseason.championTeamId && (
          <p className="mt-3 text-sm text-slate-700">
            {r.season} 한국시리즈 우승 <b>{short(r.postseason.championTeamId)}</b>
            {r.postseason.ksMvpName ? ` · 한국시리즈 MVP ${r.postseason.ksMvpName}` : ''}
          </p>
        )}
      </Section>
    </div>
  </div>
);

const FlowPage: React.FC<PageProps> = ({ r }) => {
  const best = [...r.months].filter((m) => m.wins + m.losses >= 8).sort((a, b) => b.wins / (b.wins + b.losses) - a.wins / (a.wins + a.losses));
  const lead = best.length > 1 ? `${best[0].month}월이 가장 뜨거웠고, ${best[best.length - 1].month}월이 가장 힘들었습니다.` : undefined;
  return (
    <div>
      <PageTitle title="한 시즌의 흐름" lead={lead} />
      <div className="grid gap-8">
        <Section title="월별 승률">
          <MonthChart report={r} />
        </Section>
        <Section title="순위 변화">
          <RankChart report={r} />
        </Section>
      </div>
    </div>
  );
};

const ComparePage: React.FC<PageProps> = ({ r }) => {
  const p = r.previous;
  const c = r.regular;
  const rows: { label: string; a: string; b: string; diff: number | null; text: string; up?: boolean }[] = [];
  if (p) {
    const add = (label: string, prev: number | null | undefined, cur: number | null | undefined, fmt: (v: number) => string, up = true, fmtDiff = fmt) => {
      if (cur == null) return;
      const ok = prev != null;
      const diff = ok ? cur - prev! : null;
      rows.push({ label, a: ok ? fmt(prev!) : '기록 없음', b: fmt(cur), diff, text: diff === null ? '-' : fmtDiff(Math.abs(diff)), up });
    };
    add('순위', p.rank, c.rank, (v) => `${v}위`, true, (v) => `${v}계단`);
    add('승리', p.wins, c.wins, (v) => `${v}승`);
    add('승률', p.pct, c.pct, pct3);
    add('득점', p.runsScored, c.runsScored, String);
    add('실점', p.runsAllowed, c.runsAllowed, String, false);
    add('팀 타율', p.avg, c.avg, pct3);
    add('팀 홈런', p.hr, c.hr, String);
    add('팀 평균자책점', p.era, c.era, (v) => v.toFixed(2), false);
  }
  const dw = p ? c.wins - p.wins : 0;
  const parts: [string, keyof SeasonReportArchive['strength']][] = [
    ['선발진 (5명)', 'starter'],
    ['불펜진 (7명)', 'bullpen'],
    ['주전 야수 (9명)', 'lineup'],
    ['백업 야수 (7명)', 'bench'],
  ];
  return (
    <div>
      <PageTitle
        title={p ? (dw === 0 ? '지난해와 같은 승수' : `지난해보다 ${Math.abs(dw)}승 ${dw > 0 ? '늘었다' : '줄었다'}`) : '전년도와의 비교'}
        lead={p ? `${r.season - 1} 시즌 ${p.rank}위에서 ${r.season} 시즌 ${c.rank}위로.` : undefined}
      />
      <div className="grid @2xl:grid-cols-2 gap-8">
        <Section title="성적 변화">
          {p ? (
            <table className="w-full text-sm">
              <thead className="text-[12px] text-slate-500">
                <tr>
                  <th className="py-1.5 text-left font-normal">항목</th>
                  <th className="py-1.5 text-right font-normal">{r.season - 1}</th>
                  <th className="py-1.5 text-right font-normal">{r.season}</th>
                  <th className="py-1.5 text-right font-normal">변화</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono-stats">
                {rows.map((x) => (
                  <tr key={x.label}>
                    <th className="py-2 text-left font-normal text-slate-700">{x.label}</th>
                    <td className="py-2 text-right text-slate-600">{x.a}</td>
                    <td className="py-2 text-right font-bold">{x.b}</td>
                    <td className="py-2 text-right whitespace-nowrap">{x.diff === null ? <span className="text-slate-400">-</span> : <Delta diff={x.label === '순위' ? -x.diff : x.diff} text={x.text} goodWhenUp={x.up} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>전년도 성적이 저장되어 있지 않아 비교할 수 없습니다.</Empty>
          )}
        </Section>
        <Section title="선수단 전력 (평균 능력치)">
          {parts.map(([label, k], i) => {
            const cur = r.strength[k];
            const prev = r.previousStrength?.[k];
            return (
              <div key={k} className="py-1">
                <BarRow label={label} value={cur} max={100} text={cur.toFixed(1)} delay={i * 60} />
                <div className="text-[12px] text-right font-mono-stats">
                  {prev === undefined ? null : (
                    <>
                      <span className="text-slate-500">지난해 {prev.toFixed(1)} </span>
                      <Delta diff={Number((cur - prev).toFixed(1))} text={Math.abs(cur - prev).toFixed(1)} />
                    </>
                  )}
                </div>
              </div>
            );
          })}
          {!r.previousStrength && <p className="mt-2 text-[13px] text-slate-500">지난 시즌 선수단 능력치가 저장되어 있지 않습니다. 다음 시즌 결산부터 변화를 비교해 드립니다.</p>}
        </Section>
      </div>
    </div>
  );
};

const AwardBlock: React.FC<{ career: CareerSave; title: string; p: SeasonReportPlayer | null; teamId: TeamId; big?: boolean; empty: string; onSelect?: (id: string) => void }> = ({ career, title, p, teamId, big, empty, onSelect }) => {
  if (!p) {
    return (
      <Section title={title}>
        <Empty>{empty}</Empty>
      </Section>
    );
  }
  const canOpen = Boolean(onSelect && career.players[p.playerId]);
  return (
    <section className={big ? 'relative overflow-hidden rounded-xl text-white' : ''} style={
        big
          ? { background: 'radial-gradient(circle at 84% 55%, rgba(255,255,255,.5), transparent 34%), linear-gradient(105deg, var(--mag), color-mix(in srgb, var(--mag) 52%, #0b0f17))', color: 'var(--mag-on)' }
          : undefined
      }>
      <div className={`flex ${big ? 'items-stretch gap-4 @2xl:gap-8 pl-4 @2xl:pl-8' : 'gap-3 items-end border-t-2 border-slate-900 pt-3'}`}>
        <div className={`shrink-0 self-end overflow-hidden ${big ? 'order-last ml-auto h-52 @2xl:h-72 w-36 @2xl:w-64' : 'h-28 w-24 rounded-lg bg-slate-100'}`}>
          <Portrait career={career} player={p} teamId={teamId} className="w-full h-full object-contain object-bottom" />
        </div>
        <div className={`min-w-0 flex-1 ${big ? 'py-4 @2xl:py-7' : ''}`}>
          <div className={`font-bold ${big ? 'text-sm' : 'text-[13px] text-slate-600'}`}>{title}</div>
          <button
            type="button"
            disabled={!canOpen}
            onClick={() => onSelect?.(p.playerId)}
            className={`block text-left font-black tracking-tight ${canOpen ? 'hover:underline underline-offset-4' : 'cursor-default'} ${big ? 'text-3xl @2xl:text-5xl' : 'text-xl text-slate-950'}`}
          >
            {p.name}
          </button>
          <div className={`text-[13px] ${big ? '' : 'text-slate-600'}`}>
            {p.uniformNumber !== undefined ? `#${p.uniformNumber} · ` : ''}
            {p.position} · {p.age}세 · WAR {p.war.toFixed(1)}
          </div>
          <dl className={`mt-2.5 grid gap-y-1.5 ${big ? 'gap-x-4 grid-cols-2 @2xl:grid-cols-4' : 'gap-x-2 grid-cols-[repeat(3,auto)] justify-between'}`}>
            {p.stats.slice(0, big ? 8 : 6).map(([k, v]) => (
              <div key={k}>
                <dt className={`text-[12px] ${big ? '' : 'text-slate-500'}`}>{k}</dt>
                <dd className={`font-extrabold font-mono-stats leading-tight whitespace-nowrap ${big ? 'text-lg @2xl:text-2xl' : 'text-[15px] text-slate-900'}`}>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
};

const PlayersPage: React.FC<PageProps> = ({ career, r, onSelectPlayer }) => (
  <div>
    <PageTitle title="올해의 선수" lead="정규시즌 기록으로 계산한 대체 선수 대비 승리 기여(WAR)를 기준으로 뽑았습니다." />
    <div className="grid gap-7">
      <AwardBlock career={career} teamId={r.teamId} title="구단 MVP" p={r.mvp} big empty="기준 출전을 채운 선수가 없습니다." onSelect={onSelectPlayer} />
      <div className="grid @2xl:grid-cols-3 gap-7">
        <AwardBlock career={career} teamId={r.teamId} title="최고 투수" p={r.bestPitcher} empty="기준 이닝을 채운 투수가 없습니다." onSelect={onSelectPlayer} />
        <AwardBlock career={career} teamId={r.teamId} title="최고 타자" p={r.bestBatter} empty="기준 타석을 채운 타자가 없습니다." onSelect={onSelectPlayer} />
        <AwardBlock career={career} teamId={r.teamId} title="최고의 신인" p={r.bestRookie} empty="신인왕 자격을 갖추고 1군에서 뛴 신인이 없습니다." onSelect={onSelectPlayer} />
      </div>
    </div>
  </div>
);

const GRADE_TONE: Record<string, string> = {
  S: 'bg-amber-400 text-slate-950',
  A: 'bg-emerald-700 text-white',
  B: 'bg-sky-700 text-white',
  C: 'bg-slate-500 text-white',
  D: 'bg-rose-700 text-white',
  F: 'bg-rose-700 text-white',
  보류: 'bg-slate-200 text-slate-700',
};

const AcquisitionPage: React.FC<PageProps> = ({ career, r, onSelectPlayer }) => (
  <div>
    <PageTitle title="영입 성적표" lead="스토브리그부터 시즌 중까지 데려온 선수들이 실제로 남긴 정규시즌 기록입니다. 이적생은 이전 구단에서 거둔 올 시즌 기록도 포함합니다." />
    {r.acquisitions.length === 0 ? (
      <Empty>이번 시즌 FA·트레이드·외국인 선수 영입 기록이 없습니다.</Empty>
    ) : (
      <ul className="divide-y divide-slate-200 border-y-2 border-slate-900">
        {r.acquisitions.map((a, i) => (
          <motion.li
            key={`${a.playerId ?? a.playerName}-${i}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: Math.min(0.4, i * 0.04) }}
            className="py-3 flex items-center gap-3 @2xl:gap-4"
          >
            <span className={`shrink-0 w-11 h-11 rounded-lg flex items-center justify-center font-black ${a.grade === '보류' ? 'text-[13px]' : 'text-xl'} ${GRADE_TONE[a.grade]}`}>{a.grade}</span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <button
                  type="button"
                  disabled={!a.playerId || !career.players[a.playerId] || !onSelectPlayer}
                  onClick={() => a.playerId && onSelectPlayer?.(a.playerId)}
                  className="font-extrabold text-slate-950 enabled:hover:underline underline-offset-4"
                >
                  {a.playerName}
                </button>
                <span className="text-[13px] text-slate-600">
                  {a.category} · {a.fromLabel} · {a.contractLabel}
                </span>
              </div>
              <div className="text-[13px] text-slate-800">{a.statLine}</div>
              <div className="text-[13px] text-slate-600">{a.comment}</div>
            </div>
            <div className="shrink-0 text-right">
              <div className="text-[12px] text-slate-500">WAR</div>
              <div className="text-lg font-black font-mono-stats">{a.war === null ? '-' : a.war.toFixed(1)}</div>
            </div>
          </motion.li>
        ))}
      </ul>
    )}
  </div>
);

const FinancePage: React.FC<PageProps> = ({ r }) => {
  const f = r.finance;
  const net = Number((f.revenue - f.expense).toFixed(1));
  const max = Math.max(1, ...f.income.map(([, v]) => v), ...f.spending.map(([, v]) => v));
  const avg = f.homeGames > 0 ? Math.round(f.attendance / f.homeGames) : 0;
  return (
    <div>
      <PageTitle title={net >= 0 ? `${won(net)} 흑자로 마감` : `${won(Math.abs(net))} 적자로 마감`} lead={f.previousRevenue !== null && f.previousExpense !== null ? `지난 시즌은 수입 ${won(f.previousRevenue)}, 지출 ${won(f.previousExpense)}이었습니다.` : undefined} />
      <dl className="grid grid-cols-2 @2xl:grid-cols-4 gap-x-6 gap-y-5 mb-8">
        <Figure label="총수입">
          <AnimatedNumber value={f.revenue} decimals={1} durationMs={900} countOnMount suffix="억" />
        </Figure>
        <Figure label="총지출">
          <AnimatedNumber value={f.expense} decimals={1} durationMs={900} countOnMount suffix="억" />
        </Figure>
        <Figure label="순이익">
          <AnimatedNumber value={net} decimals={1} durationMs={900} countOnMount prefix={net > 0 ? '+' : ''} suffix="억" />
        </Figure>
        <Figure label="관중 수입" note={f.revenue > 0 ? `총수입의 ${Math.round((f.ticket / f.revenue) * 100)}%` : undefined}>
          <AnimatedNumber value={f.ticket} decimals={1} durationMs={900} countOnMount suffix="억" />
        </Figure>
      </dl>
      <div className="grid @2xl:grid-cols-2 gap-8">
        <Section title="수입 내역">
          {f.income.length === 0 ? <Empty>수입 기록이 없습니다.</Empty> : f.income.map(([k, v], i) => <BarRow key={k} label={k} value={v} max={max} text={`${v.toFixed(1)}억`} delay={i * 50} />)}
          {f.homeGames > 0 && (
            <p className="mt-3 text-sm text-slate-700">
              홈 {f.homeGames}경기 관중 <b>{f.attendance.toLocaleString('ko-KR')}명</b> · 경기당 {avg.toLocaleString('ko-KR')}명 · 매진 {f.sellouts}회
            </p>
          )}
        </Section>
        <Section title="지출 내역">
          {f.spending.length === 0 ? <Empty>지출 기록이 없습니다.</Empty> : f.spending.map(([k, v], i) => <BarRow key={k} label={k} value={v} max={max} text={`${v.toFixed(1)}억`} delay={i * 50} />)}
        </Section>
      </div>
    </div>
  );
};

const RecordsPage: React.FC<PageProps> = ({ r }) => (
  <div>
    <PageTitle title="기록과 하이라이트" />
    <div className="grid @2xl:grid-cols-2 gap-8">
      <Section title="시즌 하이라이트">
        {r.highlights.length === 0 ? (
          <Empty>남은 경기 기록이 없습니다.</Empty>
        ) : (
          <ol className="divide-y divide-slate-200 text-sm">
            {r.highlights.map((h, i) => (
              <li key={i} className="py-2.5 grid grid-cols-[4.2rem_1fr] gap-3">
                <time className="font-mono-stats font-bold text-slate-600">{Number(h.date.slice(5, 7))}월 {Number(h.date.slice(8, 10))}일</time>
                <div>
                  <div className="font-bold text-slate-950">{h.title}</div>
                  <div className="text-slate-700">{h.detail}</div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Section>
      <Section title="주요 기록과 수상">
        {r.records.length === 0 ? (
          <Empty>수상이나 주요 기록 달성이 없었습니다.</Empty>
        ) : (
          <ul className="divide-y divide-slate-200 text-sm">
            {r.records.map((x, i) => (
              <li key={i} className="py-2 flex gap-3">
                <span className="shrink-0 w-32 font-bold text-slate-950">{x.title}</span>
                <span className="text-slate-700">{x.detail}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  </div>
);

const GradeMark: React.FC<{ grade: string; score: number; who: string }> = ({ grade, score, who }) => (
  <div className="flex items-center gap-4 mb-3">
    <motion.span
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.35, delay: 0.15 }}
      className={`w-20 h-20 rounded-xl flex items-center justify-center text-5xl font-black ${GRADE_TONE[grade]}`}
    >
      {grade}
    </motion.span>
    <div>
      <div className="text-xl font-black text-slate-950">{who}</div>
      <div className="text-sm text-slate-600">
        종합 <AnimatedNumber value={score} durationMs={800} countOnMount className="font-bold font-mono-stats text-slate-900" />점 / 100점
      </div>
    </div>
  </div>
);

const EvaluationPage: React.FC<PageProps> = ({ career, r }) => (
  <div>
    <PageTitle title="시즌 운영 평가" lead="감독은 목표 대비 순위, 득실점 기대 승수, 1점 차 승부, 포스트시즌 성과로, 단장은 구단주 평가 점수로 매겼습니다." />
    <div className="grid @2xl:grid-cols-2 gap-8">
      <Section title="감독">
        <GradeMark grade={r.manager.grade} score={r.manager.score} who={`${r.manager.name} 감독`} />
        <ul className="divide-y divide-slate-200 text-sm text-slate-800">
          {r.manager.points.map((p) => (
            <li key={p} className="py-2">
              {p}
            </li>
          ))}
        </ul>
      </Section>
      <Section title="단장">
        <GradeMark grade={r.gm.grade} score={r.gm.score} who={`${career.gmName ?? ''} 단장`.trim()} />
        {r.gm.axes.map(([k, v, m], i) => (
          <BarRow key={k} label={k} value={v} max={m} text={`${Math.round(v)} / ${m}`} delay={i * 50} />
        ))}
        {[...r.gm.highlights.map((t) => ['잘한 점', t]), ...r.gm.concerns.map((t) => ['아쉬운 점', t])].map(([k, t]) => (
          <p key={t} className="mt-2 text-sm text-slate-800">
            <b className={k === '잘한 점' ? 'text-emerald-700' : 'text-rose-700'}>{k}</b> {t}
          </p>
        ))}
      </Section>
    </div>
  </div>
);

const ArchivePage: React.FC<{ career: CareerSave; reports: SeasonReportArchive[]; current: number; onOpen: (season: number) => void }> = ({ career, reports, current, onOpen }) => {
  const older = (career.seasonHistory ?? []).filter((h) => !reports.some((r) => r.season === h.season));
  return (
    <div>
      <PageTitle title="지난 호 보기" lead="시즌을 마칠 때마다 결산 보고서가 이곳에 쌓입니다." />
      <div className="grid grid-cols-2 @2xl:grid-cols-4 gap-4">
        {reports.map((r) => {
          const theme = TEAM_UI_THEMES[r.teamId] ?? TEAM_UI_THEMES['한화'];
          const st = coverStyle(r.result, theme.primaryLight, theme.bannerTo);
          return (
            <button
              key={r.season}
              type="button"
              onClick={() => onOpen(r.season)}
              aria-current={r.season === current}
              className={`relative aspect-[3/4] rounded-lg overflow-hidden text-left p-3 flex flex-col shadow-md hover:shadow-xl ${r.season === current ? 'ring-4 ring-slate-900 ring-offset-2' : ''}`}
              style={{ background: st.bg, color: st.ink }}
            >
              <span className="text-lg font-black leading-tight">{short(r.teamId)}</span>
              <span className="text-3xl font-black font-mono-stats leading-none">{r.season}</span>
              <span className="mt-auto" style={{ color: r.result === 'MIDDLE' ? '#fff' : st.ink }}>
                <span className="block text-2xl font-black">{r.regular.rank}위</span>
                <span className="block text-[13px] font-bold">{SEASON_RESULT_LABEL[r.result]}</span>
              </span>
            </button>
          );
        })}
      </div>
      {older.length > 0 && (
        <Section title="요약만 남은 시즌" className="mt-8">
          <p className="mb-1 text-[13px] text-slate-600">결산 보고서 기능이 생기기 전에 끝난 시즌은 경기 기록이 남아 있지 않아 최종 성적만 볼 수 있습니다.</p>
          <ul className="divide-y divide-slate-200 text-sm">
            {older.map((h) => (
              <li key={h.season} className="py-2 flex flex-wrap gap-x-4">
                <b className="font-mono-stats">{h.season}</b>
                <span>
                  {hasOwnClubSeasonRecord(career, h.season)
                    ? `${short(h.playerTeamId)} ${h.playerTeamRank}위 (${h.playerTeamRecord})`
                    : '구단 창단 전'}
                </span>
                <span className="text-slate-600">
                  우승 {h.koreanSeriesChampionTeamId ? short(h.koreanSeriesChampionTeamId) : '기록 없음'} · MVP {h.seasonMvpName}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
};

// ───────────────────────── 본체 ─────────────────────────

export const SeasonMagazine: React.FC<SeasonMagazineProps> = ({ career, season, onClose, onSelectPlayer }) => {
  const reports = useMemo(() => listSeasonReports(career), [career]);
  const [openSeason, setOpenSeason] = useState<number>(season ?? reports[0]?.season ?? career.season);
  const [page, setPage] = useState(reports.length > 0 ? 0 : PAGES.length - 1);
  const [dir, setDir] = useState(1);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const r = reports.find((x) => x.season === openSeason) ?? reports[0] ?? null;

  const go = useCallback((next: number) => {
    setPage((cur) => {
      const n = Math.max(0, Math.min(PAGES.length - 1, next));
      setDir(n >= cur ? 1 : -1);
      return n;
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') go(page + 1);
      else if (e.key === 'ArrowLeft') go(page - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, onClose, page]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [page, openSeason]);

  const theme = TEAM_UI_THEMES[r?.teamId ?? career.playerTeamId] ?? TEAM_UI_THEMES['한화'];
  const vars = { '--mag': theme.primaryLight, '--mag-on': theme.onPrimary } as React.CSSProperties;
  const open = (s: number) => {
    setOpenSeason(s);
    setDir(-1);
    setPage(0);
  };
  const select = onSelectPlayer
    ? (id: string) => {
        onClose();
        onSelectPlayer(id);
      }
    : undefined;

  const body = (): React.ReactNode => {
    if (page === PAGES.length - 1 || !r) return <ArchivePage career={career} reports={reports} current={r?.season ?? -1} onOpen={open} />;
    const props: PageProps = { career, r, onSelectPlayer: select };
    return [
      <Cover {...props} />,
      <ResultsPage {...props} />,
      <FlowPage {...props} />,
      <ComparePage {...props} />,
      <PlayersPage {...props} />,
      <AcquisitionPage {...props} />,
      <FinancePage {...props} />,
      <RecordsPage {...props} />,
      <EvaluationPage {...props} />,
    ][page];
  };

  return createPortal(
    <div className="ui-popup fixed inset-0 z-[70] bg-slate-950/85 flex items-center justify-center sm:p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label={`${r?.season ?? ''} 시즌 결산 매거진`} data-testid="season-magazine">
      <div
        className="relative w-full max-w-[1040px] h-full sm:h-[min(92vh,860px)] flex flex-col bg-white text-slate-900 sm:rounded-lg overflow-hidden shadow-2xl"
        style={vars}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 flex items-center gap-2 pl-2 pr-1.5 py-1.5 bg-slate-900 text-white">
          <nav className="flex-1 min-w-0 flex gap-0.5 overflow-x-auto [scrollbar-width:none]" aria-label="매거진 차례">
            {PAGES.map((t, i) => (
              <button
                key={t}
                type="button"
                disabled={!r && i !== PAGES.length - 1}
                onClick={() => go(i)}
                aria-current={i === page ? 'page' : undefined}
                className={`shrink-0 px-2.5 py-1.5 rounded text-[13px] font-bold disabled:opacity-40 ${i === page ? 'bg-white text-slate-950' : 'text-slate-300 hover:text-white hover:bg-white/10'}`}
              >
                {t}
              </button>
            ))}
          </nav>
          <button type="button" onClick={onClose} aria-label="매거진 닫기" className="shrink-0 p-2 rounded hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div
          ref={scrollRef}
          className="@container flex-1 min-h-0 overflow-y-auto overflow-x-hidden"
          onTouchStart={(e) => {
            touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
          }}
          onTouchEnd={(e) => {
            const s = touch.current;
            touch.current = null;
            if (!s) return;
            const dx = e.changedTouches[0].clientX - s.x;
            const dy = e.changedTouches[0].clientY - s.y;
            if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.8) go(page + (dx < 0 ? 1 : -1));
          }}
        >
          <AnimatePresence mode="wait" initial={false} custom={dir}>
            <motion.div
              key={`${r?.season ?? 'none'}-${page}`}
              initial={{ opacity: 0, x: dir * 36 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: dir * -24 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className={page === 0 && r ? 'h-full' : 'px-4 py-6 @2xl:px-10 @2xl:py-9'}
            >
              {body()}
            </motion.div>
          </AnimatePresence>
        </div>
        <div className="shrink-0 flex items-center justify-between gap-2 px-2 py-1.5 border-t border-slate-200 bg-white">
          <button type="button" disabled={page === 0 || !r} onClick={() => go(page - 1)} className="inline-flex items-center gap-1 pl-2 pr-3 py-2 rounded text-sm font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-35">
            <ChevronLeft className="w-4 h-4" />
            이전
          </button>
          <span className="text-[13px] text-slate-600 font-mono-stats">
            {page + 1} / {PAGES.length}
          </span>
          <button type="button" disabled={page === PAGES.length - 1} onClick={() => go(page + 1)} className="inline-flex items-center gap-1 pl-3 pr-2 py-2 rounded text-sm font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-35" data-testid="magazine-next">
            다음
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

/** 결산 매거진을 여는 단추 (열람할 보고서가 없으면 이유를 알려 준다) */
export const SeasonMagazineButton: React.FC<{ career: CareerSave; onSelectPlayer?: (id: string) => void; label?: string }> = ({ career, onSelectPlayer, label }) => {
  const [open, setOpen] = useState(false);
  const has = useMemo(() => listSeasonReports(career).length > 0, [career]);
  if (!has) {
    return <p className="text-xs text-slate-500">시즌 결산 매거진은 포스트시즌까지 마친 시즌부터 볼 수 있습니다.</p>;
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} data-testid="open-season-magazine" className="team-accent-btn px-4 py-2 rounded-lg text-sm font-extrabold">
        {label ?? '시즌 결산 매거진 보기'}
      </button>
      {open && <SeasonMagazine career={career} onClose={() => setOpen(false)} onSelectPlayer={onSelectPlayer} />}
    </>
  );
};
