/**
 * 플레이 사이의 짧은 장면 — 경기 소개 · 이닝 교체 · 투수 교체 · 대타 · 타석 등장 · 경기 종료 (표시 전용)
 * 엔진 상태는 이미 정해져 있고, 바뀐 뒤의 스냅샷을 보고 선수들이 걸어 나오는 모습만 그린다.
 */
import { fielderHome, HOME_PLATE, PITCHER_RUBBER, type Vec3 } from '../fieldGeometry';
import { baseCast, batterBoxPosition, battingSide, dugoutFront, FIELD_POSITIONS, finalize, offenseDefense, placeIdle, teammates, Timeline } from '../playbackPlanner';
import type { CastMember, Live3DPerson, Live3DSnapshot, PlaybackScript } from '../types';

function scene(s: Live3DSnapshot, name: string, duration: number, build: (tl: Timeline, cast: CastMember[]) => void, batter: Live3DPerson | null = s.phase === 'HALF_END' || s.isFinal ? null : s.batter): PlaybackScript {
  const tl = new Timeline();
  const throws = s.fielders.P?.throws ?? 'R';
  const side = battingSide(batter, throws);
  const { off, def } = offenseDefense(s);
  placeIdle(tl, s, batter, side, 0, 'idle');
  const cast = baseCast(s, batter, s.bases, side);
  build(tl, cast);
  return finalize(tl, `${name}:${s.version}`, cast, { offenseTeamId: off, defenseTeamId: def }, {
    highlight: false,
    summary: { outcome: `scene:${name}`, ballCaughtInAir: false, ballOverFence: false, batterEndBase: null },
    battedBall: null,
    pitch: null,
  }, duration - 0.35);
}

/** 첫 위치부터 다시 짜기 위해 기본 배치를 지움 */
const replace = (tl: Timeline, id: string) => tl.actors.delete(id);

/** 경기 시작: 경기장 전경 → 선발투수 */
export function introScene(s: Live3DSnapshot): PlaybackScript {
  return scene(s, 'intro', 6.2, (tl) => {
    tl.mark(0, 'intro');
    tl.mark(3.6, 'starter', { actorId: 'F:P' });
    tl.caption.push({ t: 2.9, text: `${s.inning}회${s.half === 'top' ? '초' : '말'}`, tone: 'normal', inning: { inning: s.inning, half: s.half } });
    tl.mark(5.6, 'idle');
  });
}

/** 이닝 교체: 새 수비가 덕아웃에서 자기 자리로 뛰어나감 */
export function halfStartScene(s: Live3DSnapshot, full: boolean): PlaybackScript {
  const defHome = s.half === 'top';
  return scene(s, 'half', full ? 3.4 : 2.4, (tl) => {
    if (full)
      FIELD_POSITIONS.forEach((pos, i) => {
        if (pos === 'P' || pos === 'C') return;
        const to = fielderHome(pos, s.alignment, s.stadium.dims);
        const id = `F:${pos}`;
        // 이미 절반쯤 나간 상태에서 시작해 장면 안에 자리에 닿음
        const from = dugoutFront(defHome, i);
        const d = Math.hypot(to[0] - from[0], to[2] - from[2]);
        const k = Math.max(0, 1 - 20 / d);
        replace(tl, id);
        tl.move(id, [from[0] + (to[0] - from[0]) * k, 0, from[2] + (to[2] - from[2]) * k], to, 0, 2.7 + (i % 3) * 0.15, 'run', 'field_ready', HOME_PLATE);
      });
    tl.mark(0, 'half_start');
    tl.mark(full ? 2.9 : 1.9, 'idle');
    const off = s.half === 'top' ? s.away.shortName : s.home.shortName;
    tl.caption.push({ t: 0.2, text: `${s.inning}회${s.half === 'top' ? '초' : '말'}`, sub: `${off} 공격`, tone: 'normal', inning: { inning: s.inning, half: s.half } });
  });
}

/** 투수 교체: 새 투수가 마운드로 걸어 들어오고 포수가 마중 */
export function pitchingChangeScene(s: Live3DSnapshot): PlaybackScript {
  const defHome = s.half === 'top';
  return scene(s, 'pitcher', 4.8, (tl) => {
    const m: Vec3 = [...PITCHER_RUBBER];
    m[2] += 0.6;
    const from: Vec3 = [(defHome ? 1 : -1) * 13, 0, -13.5];
    replace(tl, 'F:P');
    tl.move('F:P', from, m, 0, 2.9, 'jog', 'idle', HOME_PLATE);
    replace(tl, 'F:C');
    tl.move('F:C', [0, 0, -6], [0.6, 0.15, -16.2], 0, 2.4, 'jog', 'idle', m);
    tl.move('F:C', [0.6, 0.15, -16.2], [0, 0, 1.3], 3.2, 7, 'jog', 'catcher_squat');
    tl.end = 4.4;
    tl.mark(0, 'pitching_change', { actorId: 'F:P' });
    tl.caption.push({ t: 0.3, text: '투수 교체', sub: s.fielders.P?.name, tone: 'normal' });
  });
}

/** 타석에 들어서는 타자 (대타면 소개 문구) */
export function atBatScene(s: Live3DSnapshot, pinch: boolean, tense: boolean): PlaybackScript | null {
  const b = s.batter;
  if (!b) return null;
  const box = batterBoxPosition(battingSide(b, s.fielders.P?.throws ?? 'R'));
  const x = Math.sign(box[0]);
  return scene(s, pinch ? 'pinch' : 'atbat', pinch ? 3 : tense ? 3.2 : 2, (tl) => {
    const id = `O:${b.id}`;
    replace(tl, id);
    tl.move(id, [box[0] + x * (pinch ? 3.4 : 1.7), 0, box[2] + (pinch ? 1.7 : 0.9)], box, 0, pinch ? 2 : 1.05, 'walk', 'bat_stance', [-x * 3, 0, -0.25]);
    tl.mark(0, pinch ? 'pinch_hit' : 'at_bat', { actorId: id });
    if (pinch) tl.caption.push({ t: 0.3, text: '대타', sub: b.name, tone: 'normal' });
  });
}

/** 경기 종료: 이긴 선수단이 모여 기뻐함 */
export function finalScene(s: Live3DSnapshot): PlaybackScript {
  const homeWin = s.homeRuns > s.awayRuns;
  const tie = s.homeRuns === s.awayRuns;
  const defWin = !tie && homeWin === (s.half === 'top');
  // 수비로 끝냈으면 마운드, 끝내기면 홈플레이트 앞
  const c: Vec3 = defWin ? [0, 0, -14.5] : [0, 0, -5];
  const dur = s.isPostseason ? 8 : 6.5;
  return scene(s, 'final', dur, (tl, cast) => {
    const spot = (i: number, n: number): Vec3 => {
      const a = (i / n) * Math.PI * 2 + 0.3;
      const r = 1.5 + (i % 2) * 0.9;
      return [c[0] + Math.sin(a) * r, 0, c[2] + Math.cos(a) * r];
    };
    const join = (id: string, from: Vec3, i: number, n: number) => {
      const to = spot(i, n);
      const d = Math.hypot(to[0] - from[0], to[2] - from[2]);
      const T = Math.min(2.2, d / 7.5);
      const k = Math.max(0, 1 - (T * 7.5) / Math.max(0.1, d));
      replace(tl, id);
      tl.move(id, [from[0] + (to[0] - from[0]) * k, 0, from[2] + (to[2] - from[2]) * k], to, 0, Math.max(0.3, T), 'run', 'celebrate', c);
    };
    if (defWin) FIELD_POSITIONS.forEach((pos, i) => join(`F:${pos}`, fielderHome(pos, 'normal', s.stadium.dims), i, 9));
    else if (!tie) {
      const mates = teammates(8);
      cast.push(...mates);
      mates.forEach((m, i) => join(m.actorId, dugoutFront(homeWin, i), i, mates.length));
      // 진 팀 수비수는 조용히 물러남
      FIELD_POSITIONS.forEach((pos, i) => {
        const from = fielderHome(pos, 'normal', s.stadium.dims);
        const to = dugoutFront(!homeWin, i);
        const d = Math.hypot(to[0] - from[0], to[2] - from[2]);
        const u = Math.min(1, (dur * 1.5) / d);
        const at: Vec3 = pos === 'P' || pos === 'C' ? [from[0] + (homeWin ? -5 : 5), 0, from[2] - (pos === 'C' ? 0 : 3)] : from;
        replace(tl, `F:${pos}`);
        tl.move(`F:${pos}`, at, [at[0] + (to[0] - at[0]) * u, 0, at[2] + (to[2] - at[2]) * u], 0, dur - 0.4, 'walk', 'idle');
      });
    }
    tl.mark(0, 'final', { pos: c });
    tl.caption.push({ t: 0.4, text: '경기 종료', sub: `${s.away.shortName} ${s.awayRuns} : ${s.homeRuns} ${s.home.shortName}`, tone: 'big' });
    if (s.awayHits === 0 && s.awayRuns === 0) tl.caption.push({ t: 2.9, text: '노히트노런!', sub: `${s.home.shortName} 투수진`, tone: 'gold' });
    else if (s.homeHits === 0 && s.homeRuns === 0) tl.caption.push({ t: 2.9, text: '노히트노런!', sub: `${s.away.shortName} 투수진`, tone: 'gold' });
  });
}
