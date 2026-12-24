import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FastForward, Pause, Play, SkipBack, SkipForward, Trophy, Volume2, VolumeX } from 'lucide-react';
import { audioManager, type SoundEventId } from '../audio/audioManager';
import { KBO_TEAMS } from '../data/kboTeams';
import { TEAM_STADIUM_ASSET_CODE } from '../data/stadiumCatalog';
import type { CareerSave, GmInaugurationQuestionKey, TeamId } from '../types/kbo';
import { GM_INAUGURATION_QUESTIONS, findGmInaugurationOption, resolveGmInaugurationTitle } from '../engine/gmInauguration';
import { resolvePublicAssetUrl } from '../utils/assetUrl';
import { getActiveExpansionProfile } from '../utils/expansionClubRegistry';
import { getCustomInaugurationClubImages } from '../utils/customInaugurationRegistry';
import { loadCineImage, loadSpringCampCinematicSettings, prefersReducedMotion } from './springCampCinematicShared';
import { TeamLogo } from './TeamLogo';
import { stadiumEnglishName, teamColors, teamEnglishName, teamStadiumImage } from './gmFlowShared';
import commonNightImg from '../assets/images/title_kbo_stadium_hero_1795524143792.jpg';

/**
 * 단장 취임식 시네마틱 (구단 확정 → 신규 커리어 생성 후 1회 재생 → 단장실)
 *
 * 01 구단 부임 환영 → 02 신임 단장 공식 발표 → 03 취임 기자회견 → 04 계약 체결 → 05 홈구장 소개 → 06 단장실 입장
 * - 구단별 컴포넌트 없이 하나의 컴포넌트에서 선택 구단 데이터(이름·컬러·구장·시즌 목표)와 이미지를 동적으로 사용
 * - 이미지: public/cinematics/inauguration/{구단 코드}/0N_*.jpg (구단 로고가 이미지에 포함 → 대형 로고 중복 배치 안 함)
 * - 이미지 누락(신생 구단 등) 시 공용 야간 구장 + 선택 구단 로고·팀 컬러로 대체 (타 구단 이미지 사용 안 함)
 * - 조작: 건너뛰기(ESC) · 이전/다음(←/→) · 일시정지(Space) · 음소거 · 진행 표시 / 탭 비활성화 시 자동 일시정지
 * - 현재·다음 장면 이미지만 미리 로딩 · 완료 콜백 1회 · 게임 데이터는 읽기만 함 (저장·계약·재정 변경 없음)
 * - 인터랙티브: 기자회견(운영 비전) · 계약(계약 방향) · 단장실(첫 업무)에서 장면이 멈추고 선택지 표시 (숫자키 1~4)
 *   선택 결과는 onComplete(answers)로 넘기고, 반영은 호출 측(App)에서 1회만 처리
 */

export type GmInaugurationAnswers = Partial<Record<GmInaugurationQuestionKey, string>>;

interface Props {
  career: CareerSave;
  onComplete: (answers: GmInaugurationAnswers) => void;
}

type SceneId = 'welcome' | 'announcement' | 'press' | 'contract' | 'stadium' | 'office';

interface SceneDef {
  id: SceneId;
  file: string;
  label: string;
  durationMs: number;
  /** 이미지 초점 (가로·세로 0~1) — 화면 비율이 달라도 핵심 피사체가 남도록 크롭 기준 */
  focus: [number, number];
  cues: { atMs: number; sound: SoundEventId; volume?: number }[];
  /** 이 시점에 장면을 멈추고 선택지 표시 */
  choice?: { key: GmInaugurationQuestionKey; atMs: number };
}

const SCENES: SceneDef[] = [
  { id: 'welcome', file: '01_welcome', label: '구단 부임', durationMs: 3500, focus: [0.3, 0.5], cues: [{ atMs: 0, sound: 'cine_whoosh', volume: 0.5 }, { atMs: 250, sound: 'cine_title_hit', volume: 0.75 }] },
  { id: 'announcement', file: '02_announcement', label: '공식 발표', durationMs: 4000, focus: [0.62, 0.45], cues: [{ atMs: 0, sound: 'cine_whoosh', volume: 0.6 }, { atMs: 600, sound: 'cine_airport_chime', volume: 0.55 }] },
  { id: 'press', file: '03_press_conference', label: '취임 기자회견', durationMs: 4000, focus: [0.5, 0.5], cues: [{ atMs: 0, sound: 'cine_whoosh', volume: 0.5 }, { atMs: 650, sound: 'cine_camera_shutter' }, { atMs: 1650, sound: 'cine_camera_shutter', volume: 0.7 }], choice: { key: 'vision', atMs: 1900 } },
  { id: 'contract', file: '04_contract', label: '계약 체결', durationMs: 3000, focus: [0.64, 0.6], cues: [{ atMs: 0, sound: 'cine_whoosh', volume: 0.45 }, { atMs: 1150, sound: 'contract_sign' }], choice: { key: 'contract', atMs: 650 } },
  { id: 'stadium', file: '05_stadium', label: '홈구장', durationMs: 5000, focus: [0.5, 0.55], cues: [{ atMs: 0, sound: 'cine_whoosh', volume: 0.45 }, { atMs: 350, sound: 'live_crowd_cheer', volume: 0.7 }] },
  { id: 'office', file: '06_gm_office', label: '단장실 입장', durationMs: 4500, focus: [0.74, 0.5], cues: [{ atMs: 0, sound: 'cine_whoosh', volume: 0.35 }, { atMs: 500, sound: 'cine_title_hit', volume: 0.35 }], choice: { key: 'firstTask', atMs: 2000 } },
];
/** 선택 직후 반응 문구를 보여주는 최소 시간 */
const REACTION_MS = 2600;

/** 구단별 보정 (서울 듀오스 16:9 웰컴/계약서 초점 보정) */
const CLUB_TUNING: Partial<Record<string, { aspect?: number; focus?: Partial<Record<SceneId, [number, number]>>; stamp?: [number, number] }>> = {
  lg: { focus: { welcome: [0.5, 0.5], contract: [0.52, 0.6] }, stamp: [0.56, 0.72] },
};
/**
 * 전용 취임식 이미지(public/cinematics/inauguration/{구단 코드}/0N_*.jpg)가 있는 구단 코드.
 * 전 10개 가상 구단(KPB) 전용 로고·엠블럼이 반영된 16:9 시네마틱 에셋을 사용합니다.
 */
const INAUGURATION_IMAGE_CLUBS = new Set<string>([
  'doosan',
  'hanwha',
  'kia',
  'kiwoom',
  'kt',
  'lg',
  'lotte',
  'nc',
  'samsung',
  'ssg',
]);
/**
 * 로스터 패치(ZIP)로 넣은 취임식 이미지의 기본 보정값.
 * 서울(LG) 와이드(1920×712) 이미지용 초점·도장 위치 — inauguration.json 으로 덮어쓸 수 있음
 */
const PATCH_WIDE_TUNING: Partial<Record<string, { focus?: Partial<Record<SceneId, [number, number]>>; stamp?: [number, number] }>> = {
  lg: { focus: { welcome: [0.64, 0.5], contract: [0.28, 0.6] }, stamp: [0.3, 0.76] },
};
const DEFAULT_ASPECT = 1672 / 941;
const DEFAULT_STAMP: [number, number] = [0.62, 0.68];
const CROSSFADE_MS = 700;
const PRELOAD_WAIT_MS = 2500;
const CONTROLS_HIDE_MS = 2600;

const KEYFRAMES = `
@keyframes gmSceneIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes gmKen { from { transform: scale(1.02); } to { transform: scale(1.1); } }
@keyframes gmDrift { from { transform: scale(1.06) translateX(1.2%); } to { transform: scale(1.1) translateX(-1.2%); } }
@keyframes gmPan { from { transform: scale(1.14) translateX(3%); } to { transform: scale(1.14) translateX(-3%); } }
@keyframes gmPush { from { transform: scale(1); } to { transform: scale(1.12); } }
@keyframes gmUp { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: translateY(0); } }
@keyframes gmFromLeft { from { opacity: 0; transform: translateX(-48px); } to { opacity: 1; transform: translateX(0); } }
@keyframes gmFromRight { from { opacity: 0; transform: translateX(48px); } to { opacity: 1; transform: translateX(0); } }
@keyframes gmFromBottom { from { opacity: 0; transform: translateY(100%); } to { opacity: 1; transform: translateY(0); } }
@keyframes gmBar { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes gmFlash { 0% { opacity: 0; } 25% { opacity: .22; } 100% { opacity: 0; } }
@keyframes gmStamp { 0% { opacity: 0; transform: translate(-50%, -50%) rotate(-12deg) scale(2.3); } 55% { opacity: 1; transform: translate(-50%, -50%) rotate(-12deg) scale(.93); } 100% { opacity: 1; transform: translate(-50%, -50%) rotate(-12deg) scale(1); } }
@keyframes gmShake { 0%, 100% { transform: translate(0, 0); } 25% { transform: translate(3px, -2px); } 50% { transform: translate(-2px, 2px); } 75% { transform: translate(1px, 1px); } }
@keyframes gmLightsUp { from { opacity: .62; } to { opacity: 0; } }
@keyframes gmToBlack { from { opacity: 0; } to { opacity: 1; } }
@keyframes gmGlow { 0%, 100% { opacity: .55; } 50% { opacity: .9; } }
@keyframes gmProgress { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes gmTicker { from { transform: translateX(0); } to { transform: translateX(-50%); } }
@keyframes gmDot { 0%, 100% { opacity: .25; transform: translateY(0); } 50% { opacity: 1; transform: translateY(-4px); } }
.gm-cine.gm-paused, .gm-cine.gm-paused * { animation-play-state: paused !important; }
.gm-cine.gm-hold .gm-scene, .gm-cine.gm-hold .gm-scene *, .gm-cine.gm-hold .gm-prog { animation-play-state: paused !important; }
.gm-choice-btn { transition: transform .15s ease, background-color .15s ease, border-color .15s ease; }
.gm-choice-btn:hover, .gm-choice-btn:focus-visible { transform: translateY(-2px); }
.gm-cine.gm-lite .gm-move { animation: none !important; }
.gm-cine.gm-lite .gm-txt { animation-name: gmSceneIn !important; }
`;

/** 애니메이션 단축 (지속 · 지연 ms) */
function a(name: string, dur: number, delay = 0, ease = 'cubic-bezier(.22,1,.36,1)'): React.CSSProperties {
  return { animation: `${name} ${dur}ms ${ease} ${delay}ms both` };
}

function gmLabelOf(career: CareerSave): string {
  const raw = career.gmName?.trim();
  if (!raw || raw === '단장') return '신임 단장';
  return raw.endsWith('단장') ? raw : `${raw} 단장`;
}

/**
 * 장면 배경: 이미지 비율을 유지한 채 화면을 꽉 채우고(cover) 초점이 화면 안에 오도록 배치.
 * children 은 이미지 좌표계(%) 위에 겹쳐짐 (계약서 위 도장 등). 이미지 실패 시 공용 배경 + 구단 로고.
 */
const SceneImage: React.FC<{
  src: string | null;
  fallbackSrc: string;
  aspect: number;
  focus: [number, number];
  teamId: TeamId;
  tint: string;
  motion: React.CSSProperties;
  children?: React.ReactNode;
}> = ({ src, fallbackSrc, aspect, focus, teamId, tint, motion, children }) => {
  const [failed, setFailed] = useState(!src);
  const [fx, fy] = focus;
  if (failed) {
    return (
      <div className="absolute inset-0 overflow-hidden bg-[#05080f]">
        <div className="gm-move absolute inset-0" style={motion}>
          <img src={fallbackSrc} alt="" draggable={false} className="absolute inset-0 w-full h-full object-cover" />
        </div>
        <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${tint}66 0%, rgba(5,8,15,.55) 60%, rgba(5,8,15,.8) 100%)` }} />
        <div className="absolute right-[6vw] top-[12vh] w-[min(22vw,180px)] h-[min(22vw,180px)] rounded-full bg-white/95 p-[3%] flex items-center justify-center shadow-[0_16px_40px_rgba(0,0,0,.55)]">
          <TeamLogo teamId={teamId} size="xl" bare className="!w-full !h-full" />
        </div>
        <div className="absolute inset-0">{children}</div>
      </div>
    );
  }
  const W = `max(100vw, calc(100vh * ${aspect}))`;
  const H = `max(100vh, calc(100vw / ${aspect}))`;
  return (
    <div className="absolute inset-0 overflow-hidden bg-black">
      <div
        className="absolute"
        style={{
          width: W,
          height: H,
          left: `clamp(calc(100vw - ${W}), calc(50vw - ${W} * ${fx}), 0px)`,
          top: `clamp(calc(100vh - ${H}), calc(50vh - ${H} * ${fy}), 0px)`,
        }}
      >
        <div className="gm-move absolute inset-0" style={{ transformOrigin: `${fx * 100}% ${fy * 100}%`, ...motion }}>
          <img
            src={src!}
            alt=""
            draggable={false}
            decoding="async"
            onError={() => setFailed(true)}
            className="absolute inset-0 w-full h-full select-none"
          />
          {children}
        </div>
      </div>
    </div>
  );
};

export const GmAppointmentCinematic: React.FC<Props> = ({ career, onComplete }) => {
  const teamId = career.playerTeamId;
  const info = KBO_TEAMS[teamId];
  const exp = teamId === '신생' ? career.expansion?.profile ?? getActiveExpansionProfile() : null;
  const clubName = exp?.name || info.name;
  const english = teamEnglishName(teamId);
  const c = teamColors(teamId);
  const gmLabel = gmLabelOf(career);
  const season = career.season;
  const code = TEAM_STADIUM_ASSET_CODE[teamId] ?? 'expansion';
  const tuning = CLUB_TUNING[code] ?? {};
  const aspect = tuning.aspect ?? DEFAULT_ASPECT;
  const stamp = tuning.stamp ?? DEFAULT_STAMP;
  /** 전용 장면 이미지가 있는 구단만 사용 (없으면 바로 대체 배경 + 가상 구단 로고) */
  const hasClubImages = teamId !== '신생' && INAUGURATION_IMAGE_CLUBS.has(code);
  const lite = useMemo(() => loadSpringCampCinematicSettings().lite || prefersReducedMotion(), []);

  const stadiumName = useMemo(() => {
    const id = career.stadiumSystem?.teamOps?.[teamId]?.currentStadiumId;
    const st = id ? career.stadiumSystem?.stadiums?.[id] : undefined;
    return st?.name || exp?.stadiumName || info.stadium;
  }, [career, teamId, exp, info]);
  const stadiumEn = stadiumEnglishName(stadiumName, teamId);
  const ownStadiumImg = useMemo(() => {
    const id = career.stadiumSystem?.teamOps?.[teamId]?.currentStadiumId;
    const st = id ? career.stadiumSystem?.stadiums?.[id] : undefined;
    const path = st?.imagePath || exp?.stadiumImagePath;
    return path ? resolvePublicAssetUrl(path) : teamStadiumImage(teamId);
  }, [career, teamId, exp]);
  /** 시즌 목표: 실제 게임 데이터만 사용 (없으면 숨김) */
  const seasonGoal = exp?.clubGoal || career.ownerEval?.targetRankLabel || '';

  /** 로스터 패치(ZIP)로 넣은 이 구단의 취임식 이미지 (있는 장면만 덮어씀) */
  const customClub = useMemo(() => (teamId !== '신생' ? getCustomInaugurationClubImages(teamId) : null), [teamId]);

  /** 장면별 이미지·비율·초점·도장 위치 (패치 이미지 우선, 없으면 기본 이미지) */
  const sceneVisual = useCallback(
    (i: number): { src: string | null; aspect: number; focus: [number, number]; stamp: [number, number] } => {
      const s = SCENES[i];
      const custom = customClub?.scenes[s.id];
      if (custom && customClub) {
        const customAspect = customClub.aspect ?? DEFAULT_ASPECT;
        const wide = customAspect > 2.2 ? PATCH_WIDE_TUNING[code] ?? {} : {};
        return {
          src: custom,
          aspect: customAspect,
          focus: customClub.focus?.[s.id] ?? wide.focus?.[s.id] ?? s.focus,
          stamp: customClub.stamp ?? wide.stamp ?? DEFAULT_STAMP,
        };
      }
      return {
        src: hasClubImages ? resolvePublicAssetUrl(`/cinematics/inauguration/${code}/${s.file}.jpg`) : null,
        aspect,
        focus: tuning.focus?.[s.id] ?? s.focus,
        stamp,
      };
    },
    [customClub, hasClubImages, code, aspect, tuning, stamp]
  );
  const srcOf = useCallback((i: number) => sceneVisual(i).src, [sceneVisual]);
  const fallbackOf = (i: number) => (SCENES[i].id === 'stadium' ? ownStadiumImg : commonNightImg);

  // ── 재생 상태 ──────────────────────────────────────────
  const [idx, setIdx] = useState(0);
  const [epoch, setEpoch] = useState(0);
  const [prev, setPrev] = useState<{ i: number; epoch: number } | null>(null);
  const [paused, setPaused] = useState(false);
  const [autoPaused, setAutoPaused] = useState(false);
  const [loaded, setLoaded] = useState<Record<number, boolean>>({});
  const [muted, setMuted] = useState<boolean>(() => !audioManager.getSettings().masterEnabled);
  const [controlsVisible, setControlsVisible] = useState(true);
  // 인터랙티브 선택 상태
  const [answers, setAnswers] = useState<GmInaugurationAnswers>({});
  const answersRef = useRef<GmInaugurationAnswers>({});
  const [choiceOpen, setChoiceOpen] = useState(false);
  /** 이번 방문(epoch)에서 선택을 마친 장면 */
  const [answeredEpoch, setAnsweredEpoch] = useState<number | null>(null);

  const doneRef = useRef(false);
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;
  const elapsedRef = useRef(0);
  const resetElapsedRef = useRef(true);
  const hideTimerRef = useRef<number | null>(null);

  const allSounds = useMemo(() => Array.from(new Set(SCENES.flatMap((s) => s.cues.map((q) => q.sound)))), []);
  const stopSounds = useCallback(() => {
    for (const s of allSounds) audioManager.stopEvent(s);
  }, [allSounds]);

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    stopSounds();
    completeRef.current({ ...answersRef.current });
  }, [stopSounds]);

  const goTo = useCallback(
    (next: number) => {
      if (doneRef.current) return;
      if (next >= SCENES.length) {
        finish();
        return;
      }
      const target = Math.max(0, next);
      stopSounds();
      resetElapsedRef.current = true;
      setChoiceOpen(false);
      setAnsweredEpoch(null);
      setPrev(target !== idx ? { i: idx, epoch } : null);
      setIdx(target);
      setEpoch((e) => e + 1);
    },
    [finish, idx, epoch, stopSounds]
  );

  // 이미지 로딩: 현재 장면은 표시 전에 대기(최대 2.5초) · 다음 장면은 미리 로딩
  useEffect(() => {
    let alive = true;
    const mark = (i: number) => alive && setLoaded((m) => (m[i] ? m : { ...m, [i]: true }));
    const cur = srcOf(idx);
    if (!loaded[idx]) {
      const t = window.setTimeout(() => mark(idx), PRELOAD_WAIT_MS);
      (cur ? loadCineImage(cur) : Promise.resolve()).then(() => {
        window.clearTimeout(t);
        mark(idx);
      });
    }
    const nxt = idx + 1 < SCENES.length ? srcOf(idx + 1) : null;
    if (nxt) loadCineImage(nxt).then(() => mark(idx + 1));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, srcOf]);

  const ready = !!loaded[idx];
  const scene = SCENES[idx];

  // 장면 타이머 · 효과음 (일시정지 시 남은 시간 보존)
  const choicePending = Boolean(scene.choice) && answeredEpoch !== epoch;
  useEffect(() => {
    if (!ready || paused || choiceOpen || doneRef.current) return;
    if (resetElapsedRef.current) {
      elapsedRef.current = 0;
      resetElapsedRef.current = false;
    }
    const base = elapsedRef.current;
    const startedAt = performance.now();
    const timers: number[] = [
      choicePending
        ? window.setTimeout(() => {
            stopSounds();
            setChoiceOpen(true);
          }, Math.max(0, scene.choice!.atMs - base))
        : window.setTimeout(
            () => goTo(idx + 1),
            Math.max(scene.choice ? REACTION_MS : 0, scene.durationMs - base)
          ),
    ];
    for (const cue of scene.cues) {
      if (cue.atMs < base) continue;
      if (choicePending && cue.atMs > scene.choice!.atMs) continue;
      timers.push(
        window.setTimeout(() => {
          if (!doneRef.current) audioManager.play(cue.sound, cue.volume ? { volumeScale: cue.volume } : undefined);
        }, cue.atMs - base)
      );
    }
    return () => {
      for (const t of timers) window.clearTimeout(t);
      if (!resetElapsedRef.current) elapsedRef.current = base + (performance.now() - startedAt);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, epoch, ready, paused, choiceOpen, choicePending]);

  const choose = useCallback(
    (optionId: string) => {
      const key = SCENES[idx].choice?.key;
      if (!key || !choiceOpen || doneRef.current) return;
      const next = { ...answersRef.current, [key]: optionId };
      answersRef.current = next;
      setAnswers(next);
      setAnsweredEpoch(epoch);
      setChoiceOpen(false);
      audioManager.play('cine_title_hit', { volumeScale: 0.4 });
    },
    [idx, epoch, choiceOpen]
  );

  // 크로스페이드가 끝난 이전 장면 제거
  useEffect(() => {
    if (prev === null || !ready) return;
    const t = window.setTimeout(() => setPrev(null), CROSSFADE_MS + 50);
    return () => window.clearTimeout(t);
  }, [prev, ready, epoch]);

  // 조작 UI 표시 (마우스 이동 · 터치 시 잠시 표시)
  const pokeControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => setControlsVisible(false), CONTROLS_HIDE_MS);
  }, []);

  const togglePause = useCallback(() => {
    setAutoPaused(false);
    setPaused((p) => {
      if (!p) stopSounds();
      return !p;
    });
  }, [stopSounds]);

  // 키보드 · 음소거 구독 · 탭 비활성화 시 자동 일시정지 · 정리
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const openKey = choiceOpen ? SCENES[idx].choice?.key : undefined;
      if (openKey && /^[1-9]$/.test(e.key)) {
        const opt = GM_INAUGURATION_QUESTIONS[openKey].options[Number(e.key) - 1];
        if (opt) {
          e.preventDefault();
          choose(opt.id);
        }
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        finish();
      } else if (e.key === 'ArrowRight') {
        if (choiceOpen) return;
        e.preventDefault();
        goTo(idx + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goTo(idx - 1);
      } else if (e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        togglePause();
      }
      pokeControls();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finish, goTo, idx, togglePause, pokeControls, choiceOpen, choose]);

  useEffect(() => {
    const unsub = audioManager.subscribe((s) => setMuted(!s.masterEnabled));
    const onVis = () => {
      if (document.hidden) {
        setPaused((p) => {
          if (!p) {
            setAutoPaused(true);
            stopSounds();
          }
          return true;
        });
      } else {
        setAutoPaused((ap) => {
          if (ap) setPaused(false);
          return false;
        });
      }
    };
    document.addEventListener('visibilitychange', onVis);
    pokeControls();
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', onVis);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      stopSounds();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const motionFor = (s: SceneDef): React.CSSProperties => {
    const d = s.durationMs + CROSSFADE_MS;
    switch (s.id) {
      case 'welcome':
        return { animation: `gmKen ${d}ms ease-out both` };
      case 'announcement':
        return { animation: `gmDrift ${d}ms ease-in-out both` };
      case 'press':
        return { animation: `gmKen ${d}ms ease-out both` };
      case 'contract':
        return { animation: `gmPush ${d}ms cubic-bezier(.3,.1,.3,1) both` };
      case 'stadium':
        return { animation: `gmPan ${d}ms ease-in-out both` };
      case 'office':
        return { animation: `gmPush ${d}ms ease-out both` };
      default:
        return {};
    }
  };

  const renderScene = (i: number, isCurrent: boolean, sceneEpoch: number) => {
    const s = SCENES[i];
    const visual = sceneVisual(i);
    const bg = (children?: React.ReactNode) => (
      <SceneImage
        src={visual.src}
        fallbackSrc={fallbackOf(i)}
        aspect={visual.aspect}
        focus={visual.focus}
        teamId={teamId}
        tint={c.primary}
        motion={motionFor(s)}
      >
        {children}
      </SceneImage>
    );
    const wrapStyle: React.CSSProperties = isCurrent ? a('gmSceneIn', i === 0 ? 900 : CROSSFADE_MS, 0, 'ease-out') : {};

    let body: React.ReactNode = null;
    switch (s.id) {
      case 'welcome':
        body = (
          <>
            {bg()}
            <div className="absolute inset-0 bg-gradient-to-t sm:bg-gradient-to-r from-black/80 via-black/25 sm:from-transparent sm:via-black/20 to-transparent sm:to-black/80" />
            <div
              className="gm-move absolute -right-[10vw] top-1/2 -translate-y-1/2 w-[60vw] h-[80vh] rounded-full blur-3xl"
              style={{ background: `radial-gradient(circle, ${c.bright}55 0%, transparent 65%)`, animation: 'gmGlow 3.2s ease-in-out infinite' }}
            />
            <div className="absolute left-[7vw] right-[7vw] bottom-[14vh] sm:left-auto sm:right-[6vw] sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:max-w-[46vw] text-left sm:text-right">
              <div className="gm-txt font-black italic tracking-[0.2em] text-white/85 text-[clamp(14px,1.8vw,24px)]" style={a('gmFromRight', 700, 350)}>
                WELCOME TO
              </div>
              <div
                className="gm-txt mt-1 font-black italic uppercase text-white leading-[0.92] tracking-tight text-[clamp(38px,6.6vw,104px)] drop-shadow-[0_8px_30px_rgba(0,0,0,.75)]"
                style={a('gmFromRight', 800, 550)}
              >
                {english}
              </div>
              <div className="mt-3 sm:ml-auto h-[3px] w-28 origin-left sm:origin-right" style={{ background: c.bright, ...a('gmBar', 500, 1050) }} />
              <div className="gm-txt mt-3 text-white font-extrabold text-[clamp(16px,2vw,28px)] drop-shadow" style={a('gmUp', 600, 1250)}>
                {clubName} 단장으로 부임합니다
              </div>
              <div className="gm-txt mt-1 text-white/70 text-xs sm:text-sm font-bold" style={a('gmUp', 600, 1500)}>
                {gmLabel} · {season}시즌
              </div>
            </div>
          </>
        );
        break;

      case 'announcement':
        body = (
          <>
            {bg()}
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/30" />
            <div className="gm-txt absolute left-[5vw] top-[6vh] flex items-center gap-2" style={a('gmFromLeft', 600, 250)}>
              <span className="px-2.5 py-1 rounded-sm text-[11px] sm:text-xs font-black tracking-[0.18em] text-white" style={{ background: c.primary }}>
                OFFICIAL ANNOUNCEMENT
              </span>
              <span className="px-2 py-1 rounded-sm bg-black/55 text-[11px] sm:text-xs font-bold text-white/85 tracking-wide">KPB GM NEWS</span>
            </div>
            {/* 뉴스 하단 자막 */}
            <div className="absolute left-0 right-0 bottom-[9vh] sm:bottom-[11vh] px-[4vw]">
              <div className="overflow-hidden" style={{ ...a('gmFromBottom', 600, 450) }}>
                <div className="flex items-stretch max-w-[1180px]">
                  <div className="shrink-0 flex items-center justify-center px-3 sm:px-5 bg-white" style={{ borderLeft: `6px solid ${c.primary}` }}>
                    <TeamLogo teamId={teamId} size="lg" bare className="!w-11 !h-11 sm:!w-16 sm:!h-16" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="h-7 sm:h-8 flex items-center px-3 sm:px-4 text-[11px] sm:text-[13px] font-black tracking-[0.14em] text-white" style={{ background: `linear-gradient(90deg, ${c.primary}, ${c.secondary})` }}>
                      {season} 시즌 · 구단 공식 발표
                    </div>
                    <div className="bg-[#f3f5f8] px-3 sm:px-4 py-2 sm:py-3">
                      <div className="gm-txt text-[#0b1020] font-black text-[clamp(17px,2.6vw,36px)] leading-tight truncate" style={a('gmFromLeft', 600, 800)}>
                        {clubName}, 신임 단장 선임 발표
                      </div>
                      <div className="gm-txt mt-0.5 text-slate-600 font-bold text-[clamp(12px,1.4vw,18px)] truncate" style={a('gmFromLeft', 600, 1050)}>
                        새로운 시즌을 위한 구단 운영 체제 출범
                      </div>
                    </div>
                  </div>
                </div>
                <div className="max-w-[1180px] h-7 sm:h-8 bg-[#0b1020]/90 overflow-hidden flex items-center">
                  <div className="gm-move whitespace-nowrap text-[11px] sm:text-[13px] font-bold text-white/80" style={{ animation: 'gmTicker 18s linear infinite' }}>
                    {Array.from({ length: 2 }, (_, k) => (
                      <span key={k} className="inline-block pr-10">
                        {gmLabel} 선임 · {clubName} {season}시즌 프런트 출범 · 연고지 {exp?.cityLabel || info.city} · 홈구장 {stadiumName} ·{' '}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </>
        );
        break;

      case 'press':
        body = (
          <>
            {bg()}
            <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/30 to-transparent" />
            <div className="pointer-events-none absolute inset-0 bg-white" style={a('gmFlash', 520, 650, 'ease-out')} />
            <div className="pointer-events-none absolute inset-0 bg-white" style={a('gmFlash', 480, 1650, 'ease-out')} />
            <div className="absolute left-[6vw] top-1/2 -translate-y-1/2 max-w-[44vw] min-w-[260px]">
              <div className="h-[3px] w-20 origin-left mb-3" style={{ background: c.bright, ...a('gmBar', 500, 300) }} />
              <div className="gm-txt font-black italic tracking-[0.16em] text-white/85 text-[clamp(13px,1.6vw,20px)]" style={a('gmFromLeft', 600, 400)}>
                NEW GENERAL MANAGER
              </div>
              <div className="gm-txt mt-1 font-black text-white text-[clamp(30px,4.6vw,68px)] leading-[1.02] drop-shadow-[0_6px_24px_rgba(0,0,0,.7)]" style={a('gmFromLeft', 700, 600)}>
                {clubName}
              </div>
              <div className="gm-txt mt-2 text-white/90 font-extrabold text-[clamp(15px,1.9vw,26px)]" style={a('gmUp', 600, 950)}>
                신임 단장 취임 기자회견
              </div>
              <div className="gm-txt mt-1 text-white/60 font-bold text-xs sm:text-sm" style={a('gmUp', 600, 1200)}>
                {gmLabel}
              </div>
            </div>
          </>
        );
        break;

      case 'contract':
        body = (
          <>
            <div className="absolute inset-0 gm-move" style={isCurrent ? { animation: 'gmShake 200ms linear 1150ms 1' } : undefined}>
              {bg(
                <div
                  className="absolute"
                  style={{ left: `${visual.stamp[0] * 100}%`, top: `${visual.stamp[1] * 100}%`, ...a('gmStamp', 420, 1000, 'cubic-bezier(.2,1.4,.4,1)') }}
                >
                  <div
                    className="w-[clamp(110px,11vw,200px)] aspect-square rounded-full border-[5px] border-[#c8102e] flex flex-col items-center justify-center text-[#c8102e] bg-white/10 opacity-90 drop-shadow-[0_2px_2px_rgba(120,0,0,.25)]"
                    style={{ boxShadow: 'inset 0 0 0 4px rgba(255,255,255,.0), inset 0 0 0 7px #c8102e' }}
                  >
                    <span className="text-[clamp(9px,0.8vw,13px)] font-black tracking-[0.22em]">{english.split(' ')[0]}</span>
                    <span className="text-[clamp(20px,2.1vw,38px)] font-black leading-none tracking-tight">계약 완료</span>
                    <span className="mt-0.5 text-[clamp(8px,0.7vw,11px)] font-black tracking-[0.2em]">CONTRACT</span>
                  </div>
                </div>
              )}
            </div>
            <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-transparent to-black/20 pointer-events-none" />
            <div className="absolute left-[6vw] top-[10vh] max-w-[80vw]">
              <div className="gm-txt font-black italic text-white tracking-tight text-[clamp(28px,4.4vw,64px)] leading-none drop-shadow-[0_6px_24px_rgba(0,0,0,.7)]" style={a('gmFromLeft', 600, 1300)}>
                CONTRACT FINALIZED
              </div>
              <div className="mt-3 h-[3px] w-24 origin-left" style={{ background: c.bright, ...a('gmBar', 450, 1550) }} />
              <div className="gm-txt mt-3 text-white/90 font-extrabold text-[clamp(15px,1.9vw,26px)]" style={a('gmUp', 550, 1650)}>
                새로운 도전이 시작됩니다
              </div>
            </div>
          </>
        );
        break;

      case 'stadium':
        body = (
          <>
            {bg()}
            <div className="pointer-events-none absolute inset-0 bg-black" style={a('gmLightsUp', 1600, 150, 'ease-out')} />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
            <div className="absolute left-[6vw] right-[6vw] bottom-[11vh] flex flex-col sm:flex-row sm:items-end sm:justify-between gap-5">
              <div className="min-w-0">
                <div className="gm-txt font-black italic tracking-[0.3em] text-[clamp(13px,1.5vw,20px)]" style={{ color: '#f5d77a', ...a('gmFromLeft', 600, 500) }}>
                  OUR HOME
                </div>
                <div className="gm-txt mt-1 font-black text-white text-[clamp(30px,4.6vw,70px)] leading-[1.02] drop-shadow-[0_6px_24px_rgba(0,0,0,.7)]" style={a('gmFromLeft', 750, 700)}>
                  {stadiumName}
                </div>
                {stadiumEn && (
                  <div className="gm-txt mt-1 font-bold italic tracking-[0.12em] text-white/65 text-[clamp(12px,1.4vw,19px)] uppercase" style={a('gmFromLeft', 650, 950)}>
                    {stadiumEn}
                  </div>
                )}
              </div>
              {seasonGoal && (
                <div
                  className="gm-txt shrink-0 self-start sm:self-auto flex items-center gap-3 rounded-lg border border-[#f5d77a]/45 bg-black/55 backdrop-blur-sm px-4 py-3 shadow-[0_10px_30px_rgba(0,0,0,.5)]"
                  style={a('gmFromRight', 650, 1500)}
                >
                  <div className="w-11 h-11 rounded-full flex items-center justify-center" style={{ background: 'radial-gradient(circle at 35% 30%, #fff3c4, #d4a537 60%, #8a6414)' }}>
                    <Trophy className="w-6 h-6 text-[#3b2a05]" />
                  </div>
                  <div>
                    <div className="text-[10px] sm:text-[11px] font-black tracking-[0.28em] text-[#f5d77a]">SEASON GOAL</div>
                    <div className="text-white font-black text-[clamp(15px,1.6vw,22px)] leading-tight">{seasonGoal}</div>
                  </div>
                </div>
              )}
            </div>
          </>
        );
        break;

      case 'office':
        body = (
          <>
            {bg()}
            <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/25 to-transparent" />
            <div className="absolute left-[6vw] top-1/2 -translate-y-1/2 max-w-[48vw] min-w-[260px]">
              <div className="gm-txt font-black italic text-white tracking-tight text-[clamp(36px,5.6vw,88px)] leading-none drop-shadow-[0_8px_30px_rgba(0,0,0,.75)]" style={a('gmFromLeft', 800, 500)}>
                WELCOME, GM
              </div>
              <div className="mt-4 h-[3px] w-24 origin-left" style={{ background: c.bright, ...a('gmBar', 500, 1000) }} />
              <div className="gm-txt mt-4 text-white/90 font-extrabold text-[clamp(16px,1.9vw,27px)] leading-snug" style={a('gmUp', 700, 1250)}>
                이제, 구단의 미래를 이끌어가십시오.
              </div>
              <div className="gm-txt mt-2 text-white/60 font-bold text-xs sm:text-sm" style={a('gmUp', 600, 1550)}>
                {clubName} · {gmLabel}
              </div>
            </div>
            {isCurrent && <div className="pointer-events-none absolute inset-0 bg-black" style={a('gmToBlack', 800, s.durationMs - 800, 'ease-in')} />}
          </>
        );
        break;
    }

    return (
      <div key={`scene-${i}-${sceneEpoch}`} className="gm-scene absolute inset-0" style={wrapStyle} aria-hidden={!isCurrent}>
        {body}
      </div>
    );
  };

  return (
    <div
      className={`gm-cine fixed inset-0 z-[220] bg-black overflow-hidden select-none ${paused ? 'gm-paused' : ''} ${choiceOpen ? 'gm-hold' : ''} ${lite ? 'gm-lite' : ''} ${
        controlsVisible || paused || choiceOpen ? '' : 'cursor-none'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={`${clubName} 단장 취임식`}
      aria-busy={!ready}
      onMouseMove={pokeControls}
      onTouchStart={pokeControls}
    >
      <style>{KEYFRAMES}</style>

      {ready ? (
        <>
          {prev !== null && prev.i !== idx && renderScene(prev.i, false, prev.epoch)}
          {renderScene(idx, true, epoch)}
        </>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center gap-2" aria-label="연출 준비 중">
          {[0, 1, 2].map((k) => (
            <span key={k} className="w-2 h-2 rounded-full" style={{ background: c.bright, animation: `gmDot 900ms ease-in-out ${k * 150}ms infinite` }} />
          ))}
        </div>
      )}

      {/* 인터랙티브 선택지 (장면 정지) */}
      {ready && choiceOpen && scene.choice && (() => {
        const q = GM_INAUGURATION_QUESTIONS[scene.choice.key];
        const prevPick = answers[q.key];
        return (
          <div
            className="absolute inset-x-0 bottom-[9vh] sm:bottom-[10vh] z-10 flex justify-center px-3 sm:px-6"
            role="group"
            aria-label={q.prompt}
          >
            <div
              className="w-full max-w-[760px] rounded-xl border border-white/15 bg-[#05080f]/85 backdrop-blur-md shadow-[0_20px_60px_rgba(0,0,0,.6)] p-4 sm:p-5"
              style={a('gmUp', 450, 0)}
            >
              <div className="flex items-center gap-2 mb-1">
                <span className="h-[3px] w-8 rounded" style={{ background: c.bright }} />
                <span className="text-[10px] sm:text-[11px] font-black tracking-[0.24em] text-white/60">YOUR DECISION</span>
              </div>
              <div className="text-white font-black text-[clamp(16px,2vw,24px)] leading-snug">{q.prompt}</div>
              <div className="text-white/55 text-xs sm:text-sm font-bold mt-0.5 mb-3">{q.sub}</div>
              <div className={`grid gap-2 ${q.options.length === 4 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
                {q.options.map((o, k) => (
                  <button
                    key={o.id}
                    type="button"
                    autoFocus={k === 0}
                    onClick={() => choose(o.id)}
                    className="gm-choice-btn text-left rounded-lg border bg-white/[0.06] hover:bg-white/[0.14] px-3 py-2.5 cursor-pointer"
                    style={{ borderColor: prevPick === o.id ? c.bright : 'rgba(255,255,255,.14)' }}
                  >
                    <div className="flex items-start gap-2">
                      <span
                        className="shrink-0 mt-0.5 w-5 h-5 rounded text-[11px] font-black flex items-center justify-center text-black"
                        style={{ background: c.bright }}
                      >
                        {k + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-white font-extrabold text-[13px] sm:text-sm leading-snug">{o.line}</div>
                        <div className="mt-1 text-[11px] font-bold text-white/45">
                          {o.tag} · {o.effectNote}
                        </div>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* 선택 직후 반응 */}
      {ready && !choiceOpen && scene.choice && answeredEpoch === epoch && (() => {
        const opt = findGmInaugurationOption(scene.choice.key, answers[scene.choice.key]);
        if (!opt) return null;
        const isLast = scene.choice.key === 'firstTask';
        return (
          <div className="pointer-events-none absolute inset-x-0 bottom-[11vh] z-10 flex justify-center px-4">
            <div
              className="max-w-[640px] rounded-lg bg-black/70 backdrop-blur-sm border-l-4 px-4 py-3 text-center sm:text-left"
              style={{ borderColor: c.bright, ...a('gmUp', 450, 0) }}
            >
              <div className="text-[10px] sm:text-[11px] font-black tracking-[0.22em]" style={{ color: c.bright }}>
                {opt.tag.toUpperCase()}
              </div>
              <div className="text-white font-bold text-sm sm:text-base leading-snug mt-0.5">{opt.reaction}</div>
              {isLast && (
                <div className="mt-2 text-white/85 text-xs sm:text-sm font-extrabold">
                  당신의 단장 칭호 · <span style={{ color: '#f5d77a' }}>{resolveGmInaugurationTitle(answers)}</span>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* 상단: 장면 표시 · 건너뛰기 (항상 표시) */}
      <div className="absolute top-3 sm:top-4 left-3 sm:left-5 right-3 sm:right-5 flex items-center justify-between pointer-events-none">
        <div
          className={`text-[10px] sm:text-[11px] font-black tracking-[0.24em] text-white/70 transition-opacity duration-300 ${controlsVisible || paused ? 'opacity-100' : 'opacity-0'}`}
        >
          {String(idx + 1).padStart(2, '0')} / {String(SCENES.length).padStart(2, '0')} · {scene.label}
          {paused && <span className="ml-2 text-white">· 일시정지</span>}
        </div>
        <button
          type="button"
          onClick={finish}
          className="pointer-events-auto flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-black/45 hover:bg-black/70 text-white text-xs font-bold tracking-wide cursor-pointer"
        >
          <FastForward className="w-3.5 h-3.5" /> 건너뛰기 <span className="hidden sm:inline text-white/50">ESC</span>
        </button>
      </div>

      {/* 하단: 조작 (마우스 이동·터치 시 표시) */}
      <div
        className={`absolute inset-x-0 bottom-0 pb-[max(10px,env(safe-area-inset-bottom))] pt-10 bg-gradient-to-t from-black/70 to-transparent transition-opacity duration-300 ${
          controlsVisible || paused ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center justify-center gap-1.5 sm:gap-2">
          {[
            { label: '이전 장면', icon: SkipBack, onClick: () => goTo(idx - 1) },
            { label: paused ? '재생' : '일시정지', icon: paused ? Play : Pause, onClick: togglePause, big: true },
            { label: '다음 장면', icon: SkipForward, onClick: () => !choiceOpen && goTo(idx + 1) },
            { label: muted ? '사운드 켜기' : '사운드 끄기', icon: muted ? VolumeX : Volume2, onClick: () => audioManager.toggleMasterMute() },
          ].map(({ label, icon: Icon, onClick, big }) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              title={label}
              onClick={() => {
                onClick();
                pokeControls();
              }}
              className={`${big ? 'w-11 h-11' : 'w-9 h-9'} rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center cursor-pointer`}
            >
              <Icon className={big ? 'w-5 h-5' : 'w-4 h-4'} />
            </button>
          ))}
        </div>
      </div>

      {/* 진행 표시 (장면별 구간) — 항상 얇게 표시 */}
      <div className="absolute inset-x-0 bottom-0 flex gap-[3px] h-[3px] px-0">
        {SCENES.map((s, i) => (
          <div key={s.id} className="relative flex-1 bg-white/15 overflow-hidden" style={{ flexGrow: s.durationMs }}>
            {i < idx && <div className="absolute inset-0" style={{ background: c.bright }} />}
            {i === idx && ready && (
              <div key={epoch} className="gm-prog absolute inset-0 origin-left" style={{ background: c.bright, animation: `gmProgress ${s.durationMs}ms linear both` }} />
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
