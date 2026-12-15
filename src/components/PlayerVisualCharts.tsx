import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { buildBattingProfile, buildPitchRepertoire } from '../engine/deepFranchise';
import { computeEffectiveFieldingAtPosition } from '../engine/positionEngine';
import { Player } from '../types/kbo';

export interface RadarAxis {
  label: string;
  value: number; // 20..99
}

export function extractPlayerRadarAxes(player: Player): RadarAxis[] {
  const base = player.ability;
  if (player.role === '타자') {
    const ob = player.ootpRatings?.batting;
    const orun = player.ootpRatings?.baserunning;
    const odef = player.ootpRatings?.defense;
    const b = player.v18Ratings?.batting;
    const defEff = computeEffectiveFieldingAtPosition(player, player.position).effectiveFielding;
    const contact = Math.round(
      ob ? (ob.babip.cur * 0.55 + ob.avoidK.cur * 0.45) : (b?.contact ?? base)
    );
    const power = Math.round(
      ob ? (ob.hrPower.cur * 0.65 + ob.gapPower.cur * 0.35) : (b?.power ?? base)
    );
    const eye = Math.round(ob?.eye.cur ?? b?.discipline ?? base);
    const speed = Math.round(orun?.speed ?? b?.speed ?? base);
    const defense = Math.round(defEff);
    const arm = Math.round(
      odef
        ? Math.max(odef.infieldArm, odef.outfieldArm, odef.catcherArm)
        : Math.min(95, Math.max(45, defense + 2))
    );
    return [
      { label: '컨택', value: clampRating(contact) },
      { label: '파워', value: clampRating(power) },
      { label: '선구안', value: clampRating(eye) },
      { label: '주루', value: clampRating(speed) },
      { label: '수비', value: clampRating(defense) },
      { label: '어깨', value: clampRating(arm) },
    ];
  }

  // Pitcher 6-axis radar
  const op = player.ootpRatings?.pitching;
  const pt = player.v18Ratings?.pitching;
  const rep = player.pitchRepertoire ?? buildPitchRepertoire(player);
  const stuff = Math.round(op?.stuff.cur ?? pt?.stuff ?? base);
  const control = Math.round(op?.control.cur ?? pt?.control ?? rep.command ?? base);
  const avgVelo = op?.avgVelocityKmh ?? rep.avgVelocityKmh ?? 144;
  // Map 132..156 km/h -> 40..98 rating
  const veloScore = Math.round(40 + ((avgVelo - 132) / 24) * 58);
  const movement = Math.round(
    op ? (op.hrPrevent.cur * 0.55 + op.hitPrevent.cur * 0.45) : (pt?.hr_prevention ?? rep.breakingSharpness ?? base)
  );
  const stamina = Math.round(op?.stamina ?? pt?.stamina_proxy ?? rep.stamina ?? 58);
  const clutch = Math.round(
    op ? (op.hitPrevent.cur * 0.5 + op.holdRunner * 0.5) : (pt?.run_prevention ?? base)
  );
  return [
    { label: '구위', value: clampRating(stuff) },
    { label: '제구', value: clampRating(control) },
    { label: '구속', value: clampRating(veloScore) },
    { label: '무브먼트', value: clampRating(movement) },
    { label: '체력', value: clampRating(stamina) },
    { label: '위기관리', value: clampRating(clutch) },
  ];
}

function clampRating(val: number): number {
  if (!Number.isFinite(val)) return 50;
  return Math.max(20, Math.min(99, Math.round(val)));
}

function polarPoint(cx: number, cy: number, radius: number, angleDeg: number): [number, number] {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return [cx + radius * Math.cos(rad), cy + radius * Math.sin(rad)];
}

/** <html class="dark"> 여부를 실시간 추적 (테마 전환 시 즉시 반영) */
function useDocumentDarkMode(): boolean {
  const read = () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const [dark, setDark] = useState(read);
  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return;
    const obs = new MutationObserver(() => setDark(read()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

/**
 * 다크 모드에서 어두운 구단 색(남색·검정 등)이 배경에 묻히지 않도록 밝기를 끌어올림
 * (#RRGGBB만 처리, 이미 충분히 밝은 색은 그대로)
 */
export function brightenColorForDark(color: string, minLightness = 0.6): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return color;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let l = (max + min) / 2;
  if (l >= minLightness) return color;
  const dlt = max - min;
  let h = 0;
  let s = dlt === 0 ? 0 : dlt / (1 - Math.abs(2 * l - 1));
  if (dlt !== 0) {
    if (max === r) h = ((g - b) / dlt) % 6;
    else if (max === g) h = (b - r) / dlt + 2;
    else h = (r - g) / dlt + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  // 색조는 유지하고 밝기·채도를 올려 어두운 배경에서도 선명하게 (무채색 검정 계열은 하늘색으로)
  if (s < 0.12) {
    h = 199;
    s = 0.8;
  } else {
    s = Math.max(s, 0.7);
  }
  l = minLightness;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const mm = l - c / 2;
  const [r1, g1, b1] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const to = (v: number) => Math.round((v + mm) * 255);
  return `#${((1 << 24) | (to(r1) << 16) | (to(g1) << 8) | to(b1)).toString(16).slice(1)}`;
}

interface ScoutingRadarChartProps {
  primaryAxes: RadarAxis[];
  primaryLabel: string;
  primaryColor?: string;
  secondaryAxes?: RadarAxis[];
  secondaryLabel?: string;
  secondaryColor?: string;
  size?: number;
  title?: string;
}

/**
 * 6각형 스카우팅 레이더 차트 (단일 선수 또는 1:1 오버레이 비교 지원)
 */
export const ScoutingRadarChart: React.FC<ScoutingRadarChartProps> = ({
  primaryAxes,
  primaryLabel,
  primaryColor: primaryColorRaw = '#0EA5E9',
  secondaryAxes,
  secondaryLabel,
  secondaryColor: secondaryColorRaw = '#F59E0B',
  size = 216,
  title,
}) => {
  const isDark = useDocumentDarkMode();
  const primaryColor = isDark ? brightenColorForDark(primaryColorRaw) : primaryColorRaw;
  const secondaryColor = isDark ? brightenColorForDark(secondaryColorRaw) : secondaryColorRaw;
  const cx = 120;
  const cy = 114;
  const maxR = 76;
  const levels = [0.25, 0.5, 0.75, 1];

  const makePoints = (axes: RadarAxis[]) =>
    axes
      .map((ax, i) => {
        const angle = (360 / axes.length) * i;
        const ratio = Math.max(0.14, Math.min(1, ax.value / 100));
        const [x, y] = polarPoint(cx, cy, maxR * ratio, angle);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const primaryPoints = makePoints(primaryAxes);
  const secondaryPoints = secondaryAxes ? makePoints(secondaryAxes) : null;

  return (
    <div className="flex flex-col items-center">
      {title && (
        <div className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 mb-1">
          {title}
        </div>
      )}
      <svg
        viewBox="0 0 240 228"
        style={{ width: size, height: Math.round(size * 0.95) }}
        className="overflow-visible select-none"
        role="img"
        aria-label={title ?? `${primaryLabel} 스카우팅 레이더 차트`}
      >
        {/* Background Web Rings */}
        {levels.map((lv) => {
          const pts = primaryAxes
            .map((_, i) => {
              const [x, y] = polarPoint(cx, cy, maxR * lv, (360 / primaryAxes.length) * i);
              return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={lv}
              points={pts}
              fill={lv === 1 ? 'rgba(148,163,184,0.06)' : 'none'}
              stroke="currentColor"
              className="text-slate-300 dark:text-slate-700"
              strokeWidth={lv === 1 ? 1.2 : 0.8}
              strokeDasharray={lv < 1 ? '2 2' : undefined}
            />
          );
        })}

        {/* Axis Spokes + Labels */}
        {primaryAxes.map((ax, i) => {
          const angle = (360 / primaryAxes.length) * i;
          const [ex, ey] = polarPoint(cx, cy, maxR, angle);
          const [lx, ly] = polarPoint(cx, cy, maxR + 18, angle);
          const secVal = secondaryAxes?.[i]?.value;
          return (
            <g key={ax.label}>
              <line
                x1={cx}
                y1={cy}
                x2={ex}
                y2={ey}
                stroke="currentColor"
                className="text-slate-300 dark:text-slate-700"
                strokeWidth="0.9"
              />
              <text
                x={lx}
                y={ly - 2}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize="9.5"
                fontWeight="800"
                className="fill-slate-700 dark:fill-slate-200"
              >
                {ax.label}
              </text>
              <text
                x={lx}
                y={ly + 9}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize="8.5"
                fontWeight="700"
                className="font-mono-stats fill-slate-500 dark:fill-slate-400"
              >
                {secVal !== undefined ? `${ax.value}/${secVal}` : ax.value}
              </text>
            </g>
          );
        })}

        {/* Primary Polygon */}
        <motion.polygon
          points={primaryPoints}
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
          style={{ transformOrigin: `${cx}px ${cy}px` }}
          fill={primaryColor}
          fillOpacity={secondaryAxes ? 0.24 : isDark ? 0.36 : 0.28}
          stroke={primaryColor}
          strokeWidth="2.2"
        />

        {/* Secondary Overlay Polygon (Comparison Mode) */}
        {secondaryPoints && (
          <motion.polygon
            points={secondaryPoints}
            initial={{ opacity: 0, scale: 0.5 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.45, delay: 0.08, ease: 'easeOut' }}
            style={{ transformOrigin: `${cx}px ${cy}px` }}
            fill={secondaryColor}
            fillOpacity={0.22}
            stroke={secondaryColor}
            strokeWidth="2.2"
          />
        )}

        {/* Primary Vertex Dots */}
        {primaryAxes.map((ax, i) => {
          const angle = (360 / primaryAxes.length) * i;
          const [px, py] = polarPoint(cx, cy, maxR * Math.max(0.14, ax.value / 100), angle);
          return <circle key={`p-${ax.label}`} cx={px} cy={py} r="2.8" fill={primaryColor} />;
        })}

        {/* Secondary Vertex Dots */}
        {secondaryAxes &&
          secondaryAxes.map((ax, i) => {
            const angle = (360 / secondaryAxes.length) * i;
            const [px, py] = polarPoint(cx, cy, maxR * Math.max(0.14, ax.value / 100), angle);
            return <circle key={`s-${ax.label}`} cx={px} cy={py} r="2.8" fill={secondaryColor} />;
          })}
      </svg>

      {secondaryAxes && secondaryLabel && (
        <div className="flex items-center gap-4 text-[11px] font-bold mt-1">
          <span className="inline-flex items-center gap-1.5 text-sky-600 dark:text-sky-400">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: primaryColor }} />
            {primaryLabel}
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: secondaryColor }} />
            {secondaryLabel}
          </span>
        </div>
      )}
    </div>
  );
};

/**
 * 타자 타구 방향 스프레이 차트 SVG (당겨치기 / 중앙 / 밀어치기 비율 및 파워 기반 비거리 분포)
 */
export const BatterSprayChart: React.FC<{ player: Player }> = ({ player }) => {
  const batProf = useMemo(() => player.battingProfile ?? buildBattingProfile(player), [player]);
  const isLefty = batProf.bats.includes('좌');
  const leftFieldPct = isLefty ? batProf.oppoPct : batProf.pullPct;
  const centerFieldPct = batProf.centerPct;
  const rightFieldPct = isLefty ? batProf.pullPct : batProf.oppoPct;

  const powerScore =
    player.ootpRatings?.batting?.hrPower.cur ??
    player.v18Ratings?.batting?.power ??
    player.ability;

  // Deterministic pseudo-random spray dots seeded by player.id
  const dots = useMemo(() => {
    let seed = 0;
    for (let i = 0; i < player.id.length; i++) {
      seed = (seed * 31 + player.id.charCodeAt(i)) >>> 0;
    }
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const result: { x: number; y: number; kind: 'hr' | 'xbh' | 'hit' }[] = [];
    const total = 26;
    for (let i = 0; i < total; i++) {
      const rZone = nextRand() * 100;
      // Angle: -42 (LF line) to +42 (RF line)
      let angleDeg: number;
      if (rZone < leftFieldPct) {
        angleDeg = -41 + nextRand() * 27;
      } else if (rZone < leftFieldPct + centerFieldPct) {
        angleDeg = -14 + nextRand() * 28;
      } else {
        angleDeg = 14 + nextRand() * 27;
      }

      const rollType = nextRand();
      const hrChance = Math.max(0.06, Math.min(0.32, (powerScore - 42) / 180));
      const kind: 'hr' | 'xbh' | 'hit' =
        rollType < hrChance ? 'hr' : rollType < hrChance + 0.28 ? 'xbh' : 'hit';

      const dist =
        kind === 'hr'
          ? 124 + nextRand() * 14
          : kind === 'xbh'
            ? 86 + nextRand() * 30
            : 46 + nextRand() * 44;

      const rad = ((angleDeg - 90) * Math.PI) / 180;
      result.push({
        x: 120 + dist * Math.cos(rad),
        y: 162 + dist * Math.sin(rad),
        kind,
      });
    }
    return result;
  }, [player.id, leftFieldPct, centerFieldPct, powerScore]);

  return (
    <div className="flex flex-col items-center">
      <div className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 mb-1">
        타구 분포 스프레이 차트 ({batProf.bats})
      </div>
      <svg viewBox="0 0 240 176" className="w-[218px] h-[160px] select-none">
        {/* Outfield Grass */}
        <path
          d="M 120 162 L 22 64 A 136 136 0 0 1 218 64 Z"
          fill="#14532D"
          stroke="#475569"
          strokeWidth="1.5"
        />
        {/* Sector dividers */}
        <line x1="120" y1="162" x2="86" y2="28" stroke="rgba(255,255,255,0.22)" strokeDasharray="3 3" />
        <line x1="120" y1="162" x2="154" y2="28" stroke="rgba(255,255,255,0.22)" strokeDasharray="3 3" />
        {/* Infield dirt */}
        <path
          d="M 120 162 L 76 118 A 60 60 0 0 1 164 118 Z"
          fill="#925E32"
          opacity="0.7"
        />
        <polygon points="120,104 148,132 120,160 92,132" fill="#15803D" />

        {/* Spray Dots */}
        {dots.map((d, idx) => (
          <circle
            key={idx}
            cx={d.x}
            cy={d.y}
            r={d.kind === 'hr' ? 3.4 : d.kind === 'xbh' ? 2.8 : 2.3}
            fill={d.kind === 'hr' ? '#F43F5E' : d.kind === 'xbh' ? '#FBBF24' : '#38BDF8'}
            stroke="#0F172A"
            strokeWidth="0.7"
            opacity="0.92"
          />
        ))}

        {/* Sector Percentage Badges */}
        <text x="48" y="42" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#E2E8F0">
          좌 {leftFieldPct}%
        </text>
        <text x="120" y="18" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#E2E8F0">
          중 {centerFieldPct}%
        </text>
        <text x="192" y="42" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#E2E8F0">
          우 {rightFieldPct}%
        </text>
      </svg>
      <div className="flex items-center gap-3 text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-rose-500" />
          홈런성
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-amber-400" />
          장타
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-sky-400" />
          안타
        </span>
      </div>
    </div>
  );
};

interface PitchBreakPreset {
  hb: number; // horizontal break (-25..+25 cm, pitcher perspective for RHP)
  vb: number; // induced vertical break (-25..+25 cm)
  color: string;
}

const PITCH_BREAK_PRESETS: Array<{ match: RegExp; preset: PitchBreakPreset }> = [
  { match: /포심|직구|패스트볼/, preset: { hb: 9, vb: 18, color: '#EF4444' } },
  { match: /투심|싱커/, preset: { hb: 17, vb: 8, color: '#F97316' } },
  { match: /커터/, preset: { hb: -7, vb: 10, color: '#EC4899' } },
  { match: /스위퍼/, preset: { hb: -20, vb: 1, color: '#8B5CF6' } },
  { match: /슬라이더/, preset: { hb: -12, vb: 2, color: '#3B82F6' } },
  { match: /커브/, preset: { hb: -10, vb: -16, color: '#06B6D4' } },
  { match: /체인지업/, preset: { hb: 16, vb: 4, color: '#10B981' } },
  { match: /포크|스플리터/, preset: { hb: 5, vb: -8, color: '#F59E0B' } },
];

/**
 * 투수 구종별 무브먼트(상하·좌우 브레이크) & 구사율 버블 차트 SVG
 */
export const PitcherMovementChart: React.FC<{ player: Player }> = ({ player }) => {
  const rep = useMemo(() => player.pitchRepertoire ?? buildPitchRepertoire(player), [player]);
  const isLeftHanded = rep.throws.includes('좌');
  const pitches = rep.pitches.slice(0, 6);

  const plotted = pitches.map((pt, idx) => {
    const matched = PITCH_BREAK_PRESETS.find((p) => p.match.test(pt.name))?.preset ?? {
      hb: ((idx % 2 === 0 ? 1 : -1) * (8 + idx * 3)),
      vb: 6 - idx * 5,
      color: '#6366F1',
    };
    const scale = 0.72 + (Math.max(40, Math.min(95, pt.grade)) - 40) / 140;
    const hb = (isLeftHanded ? -matched.hb : matched.hb) * scale;
    const vb = matched.vb * scale;
    // Map -25..25 -> 24..216 (x), 152..24 (y)
    const cx = 120 + (hb / 25) * 86;
    const cy = 88 - (vb / 25) * 62;
    const radius = Math.max(7, Math.min(18, 6 + pt.usagePct * 0.24));
    return { ...pt, cx, cy, radius, color: matched.color };
  });

  return (
    <div className="flex flex-col items-center">
      <div className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 mb-1">
        구종 무브먼트 맵 ({rep.throws} · 평균 {rep.avgVelocityKmh}km/h)
      </div>
      <svg viewBox="0 0 240 176" className="w-[218px] h-[160px] select-none">
        {/* Background Plot Area */}
        <rect
          x="18"
          y="16"
          width="204"
          height="144"
          rx="8"
          className="fill-slate-900/90 stroke-slate-700"
          strokeWidth="1"
        />
        {/* Concentric Break Rings */}
        <circle cx="120" cy="88" r="28" fill="none" stroke="rgba(148,163,184,0.22)" strokeDasharray="2 2" />
        <circle cx="120" cy="88" r="56" fill="none" stroke="rgba(148,163,184,0.18)" strokeDasharray="2 2" />
        {/* Crosshair */}
        <line x1="120" y1="20" x2="120" y2="156" stroke="rgba(148,163,184,0.35)" strokeWidth="1" />
        <line x1="22" y1="88" x2="218" y2="88" stroke="rgba(148,163,184,0.35)" strokeWidth="1" />

        {/* Axis labels */}
        <text x="120" y="27" textAnchor="middle" fontSize="7.5" fill="#94A3B8" fontWeight="700">
          라이징 (+상하)
        </text>
        <text x="120" y="154" textAnchor="middle" fontSize="7.5" fill="#94A3B8" fontWeight="700">
          낙차 (-드롭)
        </text>
        <text x="24" y="85" textAnchor="start" fontSize="7.5" fill="#94A3B8" fontWeight="700">
          {isLeftHanded ? '암사이드' : '글러브측'}
        </text>
        <text x="216" y="85" textAnchor="end" fontSize="7.5" fill="#94A3B8" fontWeight="700">
          {isLeftHanded ? '글러브측' : '암사이드'}
        </text>

        {/* Pitch Bubbles */}
        {plotted.map((p) => (
          <g key={p.name}>
            <circle
              cx={p.cx}
              cy={p.cy}
              r={p.radius}
              fill={p.color}
              fillOpacity="0.32"
              stroke={p.color}
              strokeWidth="1.8"
            />
            <text
              x={p.cx}
              y={p.cy + 3}
              textAnchor="middle"
              fontSize="7.5"
              fontWeight="800"
              fill="#FFFFFF"
            >
              {p.name.slice(0, 3)}
            </text>
          </g>
        ))}
      </svg>
      <div className="flex flex-wrap justify-center gap-1.5 mt-0.5 max-w-[230px]">
        {plotted.map((p) => (
          <span
            key={p.name}
            className="inline-flex items-center gap-1 text-[10px] font-mono-stats text-slate-600 dark:text-slate-300"
          >
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
            {p.name} {p.grade}({p.usagePct}%)
          </span>
        ))}
      </div>
    </div>
  );
};
