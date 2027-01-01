/**
 * KPB GM 2027 — 실시간 3D 중계 화면 (WebGL · three.js · React Three Fiber)
 *
 * - 경기 엔진(LiveBaseballGame)은 그대로 두고, 엔진 상태 스냅샷의 변화만 읽어 재생한다.
 * - 3D 쪽에서는 경기 진행·기록·세이브를 절대 호출하지 않는다 (렌더링 오류가 경기 데이터에 영향 없음).
 * - 재생이 끝나면 onPlaybackState(false) 로 알려, 자동 중계가 다음 진행을 요청하도록 한다.
 */
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence } from 'motion/react';
import { InningSlate, slateHoldMs } from './InningSlate';
import { FinalSlate, finalSlateMs } from './FinalSlate';
import { ChampionTitle, championTitleMs } from './ChampionTitle';
import type { ChampionCaption } from './types';
import { BroadcastGraphics, type BroadcastData, type PitchReadout } from './BroadcastGraphics';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import { planIdle, planPlayback } from './playbackPlanner';
import { Ball, PitchPath } from './scene/BallAndCamera';
import { BroadcastCamera } from './scene/BroadcastCamera';
import { isTense, situationOf } from './broadcast/director';
import { replayPlan, type ReplayPlan } from './broadcast/replay';
import { atBatScene, championScene, finalScene, halfStartScene, introScene, pitchingChangeScene } from './broadcast/scenes';
import { Crowd } from './scene/Crowd';
import type { CrowdLodSettings } from './scene/crowdField';
import { Figure } from './scene/Figure';
import { GlbFigure } from './scene/GlbFigure';
import { disposeUniformTextures } from './scene/uniformMaterial';
import { setLetteringQuality } from './scene/lettering';
import { grassPresetFor } from './grassPresets';
import { setFieldWet } from './scene/fieldMaterial';
import { setPbrTier } from './scene/pbrTextures';
import { setShellEnvironment, setShellNight } from './scene/shellPbr';
import { disposeGlbMaterials, loadGlbAssets, type GlbAssets } from './scene/glbAssets';
import { PlaybackContext, playSpeed, type PlaybackState } from './scene/playbackState';
import { disposeRigCaches } from './scene/rig';
import { drawBigboard, drawSajikBoard, drawScoreboard, Stadium } from './scene/Stadium';
import { Fireworks } from './scene/Fireworks';
import { StadiumShell, isBigboardShell, isNativeShell, isSajikBoardShell, setCrowdOccupancy, setFacadeLights, stadiumShellKey, useStadiumShell } from './scene/StadiumShell';
import { Exterior } from './scene/Exterior';
import { finishLook, ScreenFx } from './scene/ScreenFx';
import { Weather } from './scene/Weather';
import { fireworkColors } from './teamPalette';
import { Ceremony, preloadCeremony } from './scene/Ceremony';
import { FieldFx } from './scene/FieldFx';
import { audioManager, type SpatialSound } from '../audio/audioManager';
import type { CameraShot, Live3DSnapshot, PlaybackScript, SoundCue } from './types';
import type { Vec3 } from './fieldGeometry';
import { defaultLive3DQuality, type Live3DQuality } from './webgl';
import { LIVE3D_ASSET_BASE, LIVE3D_ASSET_CREDITS } from './assetRegistry';
import { resolvePublicAssetUrl } from '../utils/assetUrl';
import { resolveRestoredLive3DRate, type Live3DNonZeroRate } from '../utils/liveSpectatorPrefs';

export type Live3DMode = 'pitch' | 'pa' | 'highlight';
export type Live3DCamera = 'auto' | CameraShot | 'free';
type Lighting = 'auto' | 'day' | 'dusk' | 'night';

/** 하늘 텍스처 (등장방형 파노라마) — 날씨·시간대별 */
type SkyKind = 'clear_day' | 'sunset' | 'overcast' | 'rain' | 'night';
const SKY_URL = (k: SkyKind) => `${LIVE3D_ASSET_BASE}/textures/sky/sky_${k}.jpg`;
/** 하늘별 수평선 색 (안개·배경 색) · 배경 밝기 */
const SKY_LOOK: Record<SkyKind, { fog: string; intensity: number }> = {
  clear_day: { fog: '#a9c8ec', intensity: 1 },
  sunset: { fog: '#c99a7e', intensity: 1 },
  overcast: { fog: '#8a96a6', intensity: 0.95 },
  rain: { fog: '#7a8593', intensity: 0.85 },
  night: { fog: '#0a1120', intensity: 1 },
};
const skyCache = new Map<SkyKind, Promise<THREE.Texture>>();
function loadSky(k: SkyKind): Promise<THREE.Texture> {
  let p = skyCache.get(k);
  if (!p) {
    p = new THREE.TextureLoader().loadAsync(resolvePublicAssetUrl(SKY_URL(k))).then((t) => {
      t.mapping = THREE.EquirectangularReflectionMapping;
      t.colorSpace = THREE.SRGBColorSpace;
      if (k === 'clear_day' || k === 'sunset') t.userData.sun = brightestOf(t.image as CanvasImageSource);
      return t;
    });
    p.catch(() => skyCache.delete(k));
    skyCache.set(k, p);
  }
  return p;
}
/** 하늘 사진에서 가장 밝은 곳 = 해의 방향 (렌즈 플레어·햇살 위치) */
function brightestOf(img: CanvasImageSource): THREE.Vector3 | null {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(img, 0, 0, 128, 64);
  const d = g.getImageData(0, 0, 128, 64).data;
  let top = 0;
  for (let i = 0; i < 128 * 32; i++) top = Math.max(top, d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]);
  const sum = new THREE.Vector3();
  for (let i = 0; i < 128 * 32; i++) {
    if (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2] < top - 12) continue;
    const a = (((i % 128) + 0.5) / 128 - 0.5) * Math.PI * 2;
    const e = (0.5 - (Math.floor(i / 128) + 0.5) / 64) * Math.PI;
    sum.add(new THREE.Vector3(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)));
  }
  return top > 600 && sum.lengthSq() > 0 ? sum.normalize() : null;
}
/** 경기 날씨·시간대 → 하늘 종류. 야간 경기 1~2회는 해 질 녘(노을) 하늘 */
function pickSky(weather: string | undefined, phase: 'day' | 'dusk' | 'night'): SkyKind {
  const wet = weather === '소나기';
  const grey = weather === '흐림' || weather === '안개';
  if (phase === 'night') return 'night';
  if (wet) return 'rain';
  if (grey) return 'overcast';
  return phase === 'dusk' ? 'sunset' : 'clear_day';
}

export interface Live3DHud {
  pitcherName: string;
  pitcherSub: string;
  pitcherPhoto?: string;
  batterName: string;
  batterSub: string;
  batterPhoto?: string;
  lastLog?: string;
  /** TV 중계 스타일 그래픽 데이터 (없으면 기존 간단 그래픽) */
  broadcast?: BroadcastData;
}

export interface Live3DStageProps {
  snapshot: Live3DSnapshot;
  mode: Live3DMode;
  hud: Live3DHud;
  onPlaybackState: (busy: boolean) => void;
  /** 재생 장면이 결과 순간에 도달 — 이때부터 점수·문자중계 등 결과를 표시해도 됨 */
  onReveal?: () => void;
  onSound: (cue: SoundCue, volume?: number, spatial?: SpatialSound) => void;
  onFatal: (message: string) => void;
  /** 한국시리즈 우승 세레머니를 끝까지 보여 준 뒤 */
  onCeremonyEnd?: () => void;
  /** 자동 중계 켜짐 — 켜는 순간 장면 일시정지를 풂 */
  autoPlaying?: boolean;
  sfxVolume: number;
  onSfxVolume: (v: number) => void;
  /** 배속·화면 설정 버튼을 놓을 바깥 자리 (없으면 화면 오른쪽 위) */
  rateSlot?: HTMLElement | null;
  settingsSlot?: HTMLElement | null;
  /** 하단 투수·타자 바 표시 */
  bar?: boolean;
}

interface Settings {
  quality: Live3DQuality;
  camera: Live3DCamera;
  rate: 0 | 1 | 2 | 4 | 8;
  /** 일시정지(0x) 상태에서 경기를 종료/이탈해도 다음 경기에서 직전 배속을 복원 */
  lastRate: Live3DNonZeroRate;
  lighting: Lighting;
  replay: boolean;
  /** 자동 카메라 전환 (끄면 중계 카메라에서 타구만 따라감) */
  autoCut: boolean;
  /** 특수 연출 (소개·클로즈업·덕아웃·관중석·교체 장면) */
  special: boolean;
  showFps: boolean;
  /** 투구 궤적 선 표시 */
  pitchPath: boolean;
  /** 날아가는 공 뒤의 잔상 */
  ballTrail: boolean;
  /** 화면이 느려지면 효과·해상도를 자동으로 낮추고, 여유가 생기면 되돌림 */
  autoQuality: boolean;
  /** 선수 모델: 3D 모델(GLB) / 간이 모델(절차적) */
  model: 'glb' | 'simple';
}

const SETTINGS_KEY = 'kbo-live3d-settings-v1';

/**
 * 자동 화질 조절 단계 [해상도 배율, 효과 단계]. 느린 PC 에서는 화소 수가 비용의 대부분이라 해상도를 먼저 조금 낮추고 효과는 되도록 남김.
 * 한 번 맞춘 단계는 다음 경기 화면에서도 이어 씀 (새로고침하면 처음부터)
 */
const AUTO_STEPS: readonly (readonly [number, 0 | 1 | 2])[] = [[1, 2], [0.88, 2], [0.76, 2], [0.76, 1], [0.66, 1], [0.66, 0]];
let lastAutoLevel = 0;

function loadSettings(): Settings {
  const def: Settings = {
    quality: defaultLive3DQuality(),
    camera: 'auto',
    rate: 1,
    lastRate: 1,
    lighting: 'auto',
    replay: true,
    autoCut: true,
    special: true,
    showFps: false,
    pitchPath: true,
    ballTrail: true,
    autoQuality: true,
    model: 'glb',
  };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return def;
    const p = JSON.parse(raw) as Partial<Settings>;
    const restoredRate = resolveRestoredLive3DRate(p.rate, p.lastRate, 1);
    return {
      ...def,
      ...p,
      rate: restoredRate,
      lastRate: restoredRate,
    };
  } catch {
    return def;
  }
}

/** 관중 표시 (새 인스턴스 관중 · 끄려면 false) */
const SHOW_CROWD = true;

/** 화질별 최대 렌더 픽셀 수 (CSS 크기 × 배율²) */
const MAX_RENDER_PIXELS: Record<Live3DQuality, number> = { low: 0.9e6, medium: 1.6e6, high: 2.2e6, ultra: 2.8e6 };

const QUALITY: Record<Live3DQuality, { dpr: number; /** 관중 상한 · 거리별 단계 */ crowd: number; crowdLod: CrowdLodSettings; shadowMap: number; shadows: boolean; trail: boolean; aa: boolean; label: string }> = {
  low: { dpr: 0.85, crowd: 9000, crowdLod: { nearPx: 90, midPx: 34, nearMax: 160, pbr: false }, shadowMap: 1024, shadows: false, trail: false, aa: false, label: '낮음' },
  medium: { dpr: 1.25, crowd: 16000, crowdLod: { nearPx: 64, midPx: 26, nearMax: 420, pbr: false }, shadowMap: 2048, shadows: true, trail: false, aa: true, label: '보통' },
  high: { dpr: 1.75, crowd: 26000, crowdLod: { nearPx: 52, midPx: 20, nearMax: 900, pbr: true }, shadowMap: 4096, shadows: true, trail: true, aa: true, label: '높음' },
  ultra: { dpr: 2, crowd: 40000, crowdLod: { nearPx: 44, midPx: 16, nearMax: 1600, pbr: true }, shadowMap: 4096, shadows: true, trail: true, aa: true, label: '울트라' },
};

const CAMERA_LABEL: Partial<Record<Live3DCamera, string>> = {
  auto: '실제 방송 시점',
  broadcast: '고정 투구 시점',
  free: '자유 시점',
  aerial: '전체 경기장 시점',
  catcher: '포수 뒤',
  first: '1루 측면',
  third: '3루 측면',
  batter: '타자 클로즈업',
  pitcher: '투수 클로즈업',
  infield: '내야 전체',
  outfield: '외야 타구 추적',
  homerun: '홈런 추적',
  runner: '주자 추적',
};

interface CaptionState {
  id: number;
  text: string;
  sub?: string;
  tone: 'normal' | 'big' | 'gold';
  inning?: { inning: number; half: 'top' | 'bottom' };
  champion?: ChampionCaption;
  final?: boolean;
}

// ─────────────────────────── Scene internals ───────────────────────────

interface DriverProps {
  onTick: (st: PlaybackState, dt: number) => void;
  onFps: (fps: number, calls: number, tris: number) => void;
  /** 그림자를 두 프레임에 한 번만 다시 그림 (GPU 부담 감소) */
  halfRateShadows: boolean;
}

const Driver: React.FC<DriverProps> = ({ onTick, onFps, halfRateShadows }) => {
  const pb = useContext(PlaybackContext);
  const acc = useRef({ frames: 0, time: 0 });
  const { gl } = useThree();
  const frameNo = useRef(0);
  useEffect(() => {
    gl.shadowMap.autoUpdate = !halfRateShadows;
    gl.shadowMap.needsUpdate = true;
  }, [gl, halfRateShadows]);
  useFrame((_, dtRaw) => {
    if (halfRateShadows) {
      frameNo.current += 1;
      if (frameNo.current % 2 === 0) gl.shadowMap.needsUpdate = true;
    }
    if (!pb) return;
    const dt = Math.min(0.1, dtRaw);
    onTick(pb.current, dt);
    const a = acc.current;
    a.frames += 1;
    a.time += dtRaw;
    if (a.time >= 1) {
      onFps(a.frames / a.time, gl.info.render.calls, gl.info.render.triangles);
      a.frames = 0;
      a.time = 0;
    }
  });
  return null;
};

const Lights: React.FC<{ night: boolean; dome: boolean; shadows: boolean; shadowMap: number; sky: SkyKind | null; weather?: string; inning: number }> = ({
  night,
  dome,
  shadows,
  shadowMap,
  sky,
  weather,
  inning,
}) => {
  const { scene } = useThree();
  const sun = useRef<THREE.DirectionalLight>(null);
  useEffect(() => {
    const look = sky ? SKY_LOOK[sky] : null;
    const bg = look ? look.fog : dome ? '#2a2f38' : night ? '#060b16' : '#8fb9e8';
    scene.background = new THREE.Color(bg);
    // [패치 2026.12.17-2] 경기장 안 뿌연 안개 제거: '안개' 날씨도 화면 안개를 넣지 않고, 먼 원경(구장 바깥 배경)만 하늘색으로 자연스럽게 섞음
    //  (항공·원거리 중계 카메라에서도 그라운드가 뿌옇지 않도록 시작 거리를 넓힘 · 날씨 값 자체와 경기 결과는 그대로)
    //  '안개' 는 그라운드가 아니라 외야 너머부터 옅게 덮임
    const mist = !dome && weather === '안개';
    const fogNear = dome ? 220 : mist ? 150 : weather === '소나기' ? 380 : 480;
    const fogFar = mist ? 900 : weather === '소나기' ? 1100 : 1500;
    // 밤안개는 도시 불빛을 받아 하늘보다 밝음
    scene.fog = new THREE.Fog(mist && night ? '#2b3442' : bg, fogNear, fogFar);
    setFieldWet(!dome && weather === '소나기' ? 0.85 : 0, night ? '#39424f' : '#8d9aab');
    scene.userData.sun = null;
    setShellNight(night);
    // 돔 안에는 하늘이 비치지 않음 (직전 구장의 하늘이 남아 외벽이 파랗게 물들던 문제)
    if (dome) setShellEnvironment(null);
    if (!sky) return;
    let alive = true;
    loadSky(sky)
      .then((t) => {
        if (!alive) return;
        scene.background = t;
        scene.userData.sun = dome ? null : t.userData.sun ?? null;
        if (!dome) setShellEnvironment(t);
        scene.backgroundIntensity = look!.intensity;
        // 파노라마의 해 방향(u≈0.75 = +Z, 홈플레이트 뒤)이 주 조명 방향과 비슷하도록 회전 없음
        scene.backgroundRotation.set(0, 0, 0);
      })
      .catch(() => {
        // 하늘 텍스처를 못 불러오면 단색 배경 유지
      });
    return () => {
      alive = false;
    };
  }, [scene, night, dome, sky, weather]);
  useEffect(() => {
    const l = sun.current;
    if (!l) return;
    l.target.position.set(0, 0, -40);
    l.target.updateMatrixWorld();
    const cam = l.shadow.camera as THREE.OrthographicCamera;
    cam.left = -85;
    cam.right = 85;
    cam.top = 95;
    cam.bottom = -95;
    cam.near = 10;
    cam.far = 400;
    cam.updateProjectionMatrix();
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.04;
    // 그림자 가장자리: 해상도가 높을수록 조금 더 번지게 해 계단 모양을 없앰
    l.shadow.radius = shadowMap >= 2048 ? 4 : 2.2;
  }, [shadowMap]);
  // 흐림·비 오는 낮: 햇빛 약하게, 하늘빛(환경광) 회색으로
  const grey = !night && !dome && (sky === 'overcast' || sky === 'rain');
  const dusk = !dome && sky === 'sunset';
  // 노을: 해가 낮아 그림자가 길고 빛이 따뜻함 · 밤: 조명탑 쪽 높은 빛
  // 낮 경기는 회가 갈수록 해가 기울고 빛이 조금씩 따뜻해짐
  const late = night || dome || dusk ? 0 : Math.min(1, Math.max(0, inning - 1) / 8);
  const sunPos: [number, number, number] = dusk ? [-115, 72, 45] : night || dome ? [35, 120, 45] : [-70 - 38 * late, 110 - 34 * late, 40 + 8 * late];
  const dayColor = useMemo(() => new THREE.Color('#fffaf0').lerp(new THREE.Color('#ffe6bf'), late * 0.8), [late]);
  return (
    <>
      <hemisphereLight
        args={[
          night ? (dusk ? '#cdbccb' : '#c3cbe6') : grey ? '#c9d1db' : '#dbeafe',
          night ? '#3a4636' : '#66785a',
          // 잔잔한 빛: 직사광을 낮추고 사방에서 오는 빛을 늘려 명암 차이를 줄임
          night ? (dusk ? 1 : 0.95) : dome ? 1.15 : grey ? 1.35 : 1.35,
        ]}
      />
      <directionalLight
        ref={sun}
        position={sunPos}
        intensity={night ? 1.6 : dome ? 1.35 : grey ? (sky === 'rain' ? 1 : 1.2) : 2.05}
        color={night ? (dusk ? '#ffdcb8' : '#fff1da') : grey ? '#eef2f7' : dayColor}
        castShadow={shadows}
        shadow-mapSize-width={shadowMap}
        shadow-mapSize-height={shadowMap}
      />
      <directionalLight position={[-50, 70, -110]} intensity={night ? 0.7 : 0.5} color={night ? '#f1efe8' : '#ffffff'} />
      {!night && !dome ? null : <ambientLight intensity={0.25} />}
    </>
  );
};

// ─────────────────────────── Stage ───────────────────────────

const Live3DStage: React.FC<Live3DStageProps> = ({ snapshot, mode, hud: liveHud, onPlaybackState, onReveal, onSound, onFatal, onCeremonyEnd, autoPlaying, sfxVolume, onSfxVolume, rateSlot, settingsSlot, bar = true }) => {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  /** 자동 품질 효과 단계: 2 = 모든 효과, 1 = 무거운 효과(음영·잔상) 끔, 0 = 후처리 끔 */
  const [autoLevel, setAutoLevel] = useState(lastAutoLevel);
  const stepAuto = (d: 1 | -1) => setAutoLevel((v) => (lastAutoLevel = Math.max(0, Math.min(AUTO_STEPS.length - 1, v + d))));
  const [dprScale, fxLevel] = AUTO_STEPS[autoLevel];
  const cameraRef = useRef<THREE.Camera | null>(null);
  // 중계 화면(CSS) 크기 — 렌더 픽셀 수 상한 계산용
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageArea, setStageArea] = useState(0);
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setStageArea(el.clientWidth * el.clientHeight));
    ro.observe(el);
    setStageArea(el.clientWidth * el.clientHeight);
    return () => ro.disconnect();
  }, []);
  // GLB 선수 모델·모션 (실패 시 간이 모델 유지)
  const [glbAssets, setGlbAssets] = useState<GlbAssets | null>(null);
  const [glbState, setGlbState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  useEffect(() => {
    if (settings.model !== 'glb' || glbState !== 'idle') return;
    setGlbState('loading');
    let alive = true;
    loadGlbAssets()
      .then((a) => {
        if (!alive) return;
        setGlbAssets(a);
        setGlbState('ready');
      })
      .catch((e) => {
        console.warn('[live3d] GLB 에셋 불러오기 실패 — 간이 모델 사용', e);
        if (alive) setGlbState('error');
      });
    return () => {
      alive = false;
      setGlbState((s) => (s === 'loading' ? 'idle' : s));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.model]);
  const glb = settings.model === 'glb' ? glbAssets : null;
  const [caption, setCaption] = useState<CaptionState | null>(null);
  /** 홈런 축포 신호 (늘어날 때마다 한 번 발사 · 표시 전용) */
  const [fireworks, setFireworks] = useState(0);
  const [fps, setFps] = useState<number | null>(null);
  const [replayOn, setReplayOn] = useState(false);
  /** 리플레이 시작·구간 전환·복귀 때 지나가는 화면 전환 효과 */
  const [wipe, setWipe] = useState(0);
  const [showBatted, setShowBatted] = useState<PlaybackScript['battedBall']>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const q = QUALITY[settings.quality];
  setLetteringQuality(settings.quality);
  setPbrTier(settings.quality);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // 저장 실패는 무시 (시크릿 모드 등)
    }
  }, [settings]);

  const snapRef = useRef(snapshot);
  const prevSnapRef = useRef(snapshot);
  const busyRef = useRef(false);
  const pendingFinalRef = useRef(false);
  /** 이어서 보여 줄 장면 (투수 교체 → 타석 등장) */
  const queueRef = useRef<PlaybackScript[]>([]);
  /** 지금 장면 직전의 경기 상황 (연출·리플레이 판단용) */
  const situationRef = useRef(situationOf(snapshot));
  const cursor = useRef({ sound: 0, caption: 0 });
  const cbRef = useRef({ onPlaybackState, onReveal, onSound, onCeremonyEnd, mode });
  cbRef.current = { onPlaybackState, onReveal, onSound, onCeremonyEnd, mode };
  const captionSeq = useRef(0);

  const pbRef = useRef<PlaybackState>({
    script: planIdle(snapshot),
    t: 0,
    rate: settings.rate,
    excite: 0,
    replay: false,
    cameraOverride: settings.camera === 'auto' ? null : settings.camera,
    switchedAtMs: performance.now(),
    ballPos: null,
    actorPos: new Map(),
    step: 0,
  });
  const [castKey, setCastKey] = useState(pbRef.current.script.key);
  // 화면 표시 상태(스코어 바·볼카운트·전광판·선수 이름): 재생 장면이 결과 순간(script.revealT)에 도달한 뒤에만 새 상태를 보여 줌
  //  (경기 결과가 3D 장면보다 먼저 뜨지 않도록 — 표시 전용)
  const liveHudRef = useRef(liveHud);
  liveHudRef.current = liveHud;
  const latestRef = useRef({ snapshot, hud: liveHud });
  const [shown, setShown] = useState(latestRef.current);
  const revealedRef = useRef(false);
  /** 홈플레이트에 도착한 투구 id — 구속·투구 수 표시용 */
  const [arrivedPitchId, setArrivedPitchId] = useState<string | number | null>(null);
  /** 도착한 투구의 회전수·위치 (표시용) */
  const [pitchInfo, setPitchInfo] = useState<PitchReadout | null>(null);
  /** '투구 다시보기'로 재생할 직전 투구 장면 */
  const [lastPitchScene, setLastPitchScene] = useState<PlaybackScript | null>(null);
  const boardSnap = shown.snapshot;
  const hud = shown.hud;
  const revealBoard = useCallback(() => {
    const latest = latestRef.current;
    setShown((cur) => (cur === latest ? cur : latest));
    if (revealedRef.current) return;
    revealedRef.current = true;
    cbRef.current.onReveal?.();
  }, []);

  pbRef.current.rate = settings.rate;
  pbRef.current.cameraOverride = settings.camera === 'auto' ? null : settings.camera;

  const [busy, setBusyState] = useState(false);
  const setBusy = useCallback((b: boolean) => {
    if (busyRef.current === b) return;
    busyRef.current = b;
    setBusyState(b);
    // 장면 일시정지(❚❚) 중에는 자동 중계가 다음 투구로 넘어가지 않도록 계속 '재생 중'으로 알림
    cbRef.current.onPlaybackState(b || settingsRef.current.rate === 0);
  }, []);
  const paused = settings.rate === 0;
  useEffect(() => {
    cbRef.current.onPlaybackState(busyRef.current || paused);
  }, [paused]);
  /** 일시정지를 풀고 직전 배속으로 (다음 투구·자동 중계를 누르면 투수가 바로 던지도록) */
  const resumeScene = useCallback(() => {
    const cur = settingsRef.current;
    if (cur.rate !== 0) return;
    settingsRef.current = { ...cur, rate: cur.lastRate };
    pbRef.current.rate = cur.lastRate;
    setSettings((s) => (s.rate === 0 ? { ...s, rate: s.lastRate } : s));
  }, []);
  useEffect(() => {
    if (autoPlaying) resumeScene();
  }, [autoPlaying, resumeScene]);

  const start = useCallback(
    (script: PlaybackScript, opts?: { idle?: boolean; replay?: boolean; plan?: ReplayPlan }) => {
      const st = pbRef.current;
      if (st.replay || opts?.plan) setWipe((n) => n + 1);
      const jump = st.replay || Boolean(opts?.replay);
      st.script = script;
      st.plan = opts?.plan ?? null;
      st.segment = 0;
      st.t = st.plan ? st.plan.segments[0].t0 : 0;
      st.step = 0;
      st.replay = Boolean(opts?.replay);
      st.switchedAtMs = performance.now();
      if (jump) st.snapAtMs = st.switchedAtMs;
      cursor.current = { sound: 0, caption: 0 };
      setReplayOn(Boolean(opts?.replay));
      setShowBatted(null);
      setCastKey(script.key + (opts?.replay ? ':r' : ''));
      setBusy(!opts?.idle);
      // 결과 시각이 없는 장면(정지 화면·이닝 시작 등)이나 일시정지 중에는 바로 공개
      if (typeof script.revealT !== 'number' || st.rate <= 0) {
        revealBoard();
      }
    },
    [setBusy, revealBoard]
  );

  /** 경기 종료 → (한국시리즈 우승 확정이면) 트로피 세레머니 */
  const playFinal = useCallback(
    (s: Live3DSnapshot) => {
      const award = championScene(s);
      if (award) preloadCeremony();
      queueRef.current = award ? [award] : [];
      start(finalScene(s));
    },
    [start]
  );

  /** 여러 장면을 차례로 재생 */
  const playAll = useCallback(
    (list: PlaybackScript[]) => {
      queueRef.current = list.slice(1);
      start(list[0]);
    },
    [start]
  );

  // 첫 화면: 경기 시작 인트로
  useEffect(() => {
    const s = snapshot;
    if (s.inning === 1 && s.half === 'top' && !s.lastPitch && !s.isFinal) {
      // 문구는 넣지 않음: 매치업·라인업·투수 카드(BroadcastGraphics)가 같은 정보를 보여 주므로 겹쳐 보임
      start(introScene(s));
    } else if (s.isFinal && s.champion) {
      // 3D 화면을 불러오는 사이에 우승이 확정된 경우에도 세레머니를 보여 줌
      playFinal(s);
    }
    return () => {
      // 언마운트 시 대기 상태 해제 (자동 중계가 멈추지 않도록)
      cbRef.current.onPlaybackState(false);
      cbRef.current.onReveal?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 엔진 상태 변화 → 재생 스크립트
  useEffect(() => {
    snapRef.current = snapshot;
    const prev = prevSnapRef.current;
    prevSnapRef.current = snapshot;
    // 이전 장면을 다 보기 전에 다음으로 넘긴 경우: 이전 결과까지는 표시
    const before = latestRef.current;
    setShown((cur) => (cur === before ? cur : before));
    latestRef.current = { snapshot, hud: liveHudRef.current };
    if (prev.version !== snapshot.version) {
      revealedRef.current = false;
      resumeScene();
    }
    const cfg = settingsRef.current;
    // 특수 연출은 한 공씩 보는 중계의 1·2배속에서만 (고배속·타석 단위·주요 장면에서는 생략)
    const special = cfg.special && (cfg.rate || cfg.lastRate) <= 2 && cbRef.current.mode === 'pitch' && !snapshot.isFinal;
    const sameHalf = prev.half === snapshot.half && prev.inning === snapshot.inning;
    const scenes: PlaybackScript[] = [];
    if (special && sameHalf && snapshot.phase !== 'HALF_END') {
      if (snapshot.fielders.P && prev.fielders.P && prev.fielders.P.id !== snapshot.fielders.P.id) scenes.push(pitchingChangeScene(snapshot));
      const pinch = Boolean(prev.batter && snapshot.batter && prev.batter.id !== snapshot.batter.id) && (prev.version === snapshot.version || (prev.phase === 'PRE_PA' && snapshot.phase === 'IN_PA'));
      if (pinch || (prev.phase === 'PRE_PA' && snapshot.phase === 'IN_PA')) {
        const s = atBatScene(snapshot, pinch, isTense(situationOf(snapshot)));
        if (s) scenes.push(s);
      }
    }
    if (prev.version === snapshot.version) {
      // 교체·수비 위치 변경 등 진행 없는 변화: 재생 중이 아니면 교체 장면 또는 정지 장면
      if (busyRef.current || pbRef.current.script.ceremony) return;
      situationRef.current = situationOf(snapshot);
      if (scenes.length) playAll(scenes);
      else start(planIdle(snapshot), { idle: true });
      return;
    }
    queueRef.current = [];
    situationRef.current = situationOf(prev);
    let script: PlaybackScript | null = null;
    try {
      script = planPlayback({ prev, next: snapshot, special });
    } catch (err) {
      console.error('[3D 중계] 재생 스크립트 생성 실패 — 정지 장면으로 대체', err);
      script = null;
    }
    if (snapshot.isFinal && !prev.isFinal) pendingFinalRef.current = true;
    if (script) {
      if (cbRef.current.mode === 'highlight' && !script.highlight) {
        start(planIdle(snapshot), { idle: true });
        if (pendingFinalRef.current) {
          pendingFinalRef.current = false;
          playFinal(snapshot);
        }
      } else {
        start(script);
      }
      return;
    }
    if (pendingFinalRef.current) {
      pendingFinalRef.current = false;
      playFinal(snapshot);
      return;
    }
    situationRef.current = situationOf(snapshot);
    if ((prev.half !== snapshot.half || prev.inning !== snapshot.inning) && !snapshot.isFinal && snapshot.phase !== 'HALF_END') {
      start(halfStartScene(snapshot, special));
      return;
    }
    if (scenes.length) {
      playAll(scenes);
      return;
    }
    start(planIdle(snapshot), { idle: true });
  }, [snapshot, start, playAll, resumeScene]);

  /** 소리가 나는 자리를 지금 카메라에서 본 위치로 */
  const hear = useCallback((cue: SoundCue, volume: number | undefined, at: Vec3 | null) => {
    const cam = cameraRef.current;
    if (!cam) return cbRef.current.onSound(cue, volume);
    const s = snapRef.current;
    const offenseHome = pbRef.current.script.offenseTeamId === s.home.teamId;
    // 함성·응원은 공격 팀 응원석(1루 홈 · 3루 원정), 축포는 외야 뒤, 판정은 홈플레이트
    const spot: Vec3 =
      cue === 'cheer' || cue === 'homerun' || cue === 'chant'
        ? [offenseHome ? 44 : -44, 9, 8]
        : cue === 'ooh'
          ? [0, 10, 34]
          : cue === 'fireworks'
            ? [0, 35, -s.stadium.dims.centerM - 20]
            : cue === 'umpire' || cue === 'strikeout'
              ? [0, 1.6, 1]
              : at ?? [0, 1, 0];
    const v = new THREE.Vector3(...spot).applyMatrix4(cam.matrixWorldInverse);
    cbRef.current.onSound(cue, volume, { at: [v.x, v.y, v.z], dome: s.stadium.isDome });
  }, []);
  const onFoley = useCallback((cue: SoundCue, at: Vec3, volume: number) => {
    if (pbRef.current.rate <= 2) hear(cue, volume, at);
  }, [hear]);
  const ambienceAt = useRef(0);

  // 매 프레임: 재생 시각 진행 · 효과음 · 자막 · 종료 처리
  const onTick = useCallback(
    (st: PlaybackState, dt: number) => {
      const sc = st.script;
      st.frame = (st.frame ?? 0) + 1;
      st.excite = Math.max(0, st.excite - dt * 0.45);
      // 관중 소리: 카메라가 관중석에 가까울수록 크게, 가까운 쪽에서
      ambienceAt.current -= dt;
      const eye = cameraRef.current?.position;
      if (eye && ambienceAt.current <= 0) {
        ambienceAt.current = 0.3;
        const near = Math.min(1, Math.max(0, (Math.hypot(eye.x, eye.z + 40) - 20) / 60));
        const side = new THREE.Vector3(1, 0, 0).applyQuaternion(cameraRef.current!.quaternion);
        audioManager.tuneStadiumAmbience(0.7 + near * 0.6 + st.excite * 0.7, ((side.x * eye.x + side.z * (eye.z + 40)) / 90) * 0.8, snapRef.current.stadium.isDome);
      }
      st.step = 0;
      if (st.rate <= 0) return;
      // 우승 세레머니는 배속으로 넘기지 않음 (배속을 높여 보던 경기에서도 온전히 보이도록)
      const rate = sc.ceremony ? Math.min(1, st.rate) : st.rate;
      st.step = dt * rate * playSpeed(st);
      st.t += st.step;
      const c = cursor.current;
      while (c.sound < sc.sounds.length && sc.sounds[c.sound].t <= st.t) {
        const s = sc.sounds[c.sound];
        if (s.cue === 'cheer' || s.cue === 'homerun') st.excite = Math.min(1, st.excite + (s.cue === 'homerun' ? 1 : 0.7));
        // 홈런 축포 (리플레이 제외)
        if (s.cue === 'fireworks' && !st.replay) setFireworks((v) => v + 1);
        if (!st.replay && rate <= 4) hear(s.cue, s.volume, st.ballPos);
        c.sound += 1;
      }
      while (c.caption < sc.caption.length && sc.caption[c.caption].t <= st.t) {
        const cap = sc.caption[c.caption];
        if (!st.replay) {
          captionSeq.current += 1;
          setCaption({ id: captionSeq.current, text: cap.text, sub: cap.sub, tone: cap.tone, inning: cap.inning, champion: cap.champion, final: cap.final });
        }
        c.caption += 1;
      }
      if (sc.battedBall && !st.replay && typeof sc.contactT === 'number' && st.t > sc.contactT + 0.3) {
        setShowBatted((cur) => (cur === sc.battedBall ? cur : sc.battedBall));
      }
      if (typeof sc.pitchT === 'number' && st.t >= sc.pitchT && sc.pitch) {
        const id = sc.pitch.id;
        setArrivedPitchId(id);
        const f = sc.pitchFlight;
        if (f) {
          setPitchInfo((cur) => (cur?.id === id ? cur : { id, rpm: f.rpm, zone: f.zone }));
          setLastPitchScene((cur) => (cur === sc ? cur : sc));
        }
      }
      if (!st.replay && typeof sc.revealT === 'number' && st.t >= sc.revealT) revealBoard();
      // 리플레이: 구간이 끝나면 다음 각도로
      const seg = st.plan?.segments[st.segment ?? 0];
      const segEnd = Boolean(seg && st.t >= seg.t1);
      if (segEnd && st.plan && (st.segment ?? 0) + 1 < st.plan.segments.length) {
        st.segment = (st.segment ?? 0) + 1;
        st.t = st.plan.segments[st.segment].t0;
        st.switchedAtMs = st.snapAtMs = performance.now();
        setWipe((n) => n + 1);
        return;
      }
      if (busyRef.current && (segEnd || st.t >= sc.duration)) {
        revealBoard();
        // 리플레이 (홈런 · 호수비 · 승부처 삼진 · 도루 · 결정적 득점) — 방금 재생한 기록을 다른 각도로
        if (!st.replay && settingsRef.current.replay && st.rate <= 2 && cbRef.current.mode !== 'pa') {
          const plan = replayPlan(sc, situationRef.current);
          if (plan) {
            start(sc, { replay: true, plan });
            return;
          }
        }
        // 세레머니가 끝나면 무대를 그대로 둠 (빈 경기장으로 돌아가지 않음)
        if (sc.ceremony) {
          setBusy(false);
          cbRef.current.onCeremonyEnd?.();
          return;
        }
        const more = queueRef.current.shift();
        if (more) {
          start(more);
          return;
        }
        const snap = snapRef.current;
        if (pendingFinalRef.current) {
          pendingFinalRef.current = false;
          playFinal(snap);
          return;
        }
        start(planIdle(snap), { idle: true });
      }
    },
    [start, revealBoard, hear]
  );

  const onFps = useCallback((f: number, calls: number, tris: number) => {
    setFps(Math.round(f));
    (window as unknown as { __live3dStats?: unknown }).__live3dStats = {
      fps: Math.round(f * 10) / 10,
      drawCalls: calls,
      triangles: tris,
      quality: settingsRef.current.quality,
    };
  }, []);

  // 자막 자동 숨김
  useEffect(() => {
    if (!caption) return;
    const t = setTimeout(() => setCaption((c) => (c?.id === caption.id ? null : c)), caption.inning ? slateHoldMs(settingsRef.current.rate) : caption.final ? finalSlateMs(settingsRef.current.rate) : caption.champion ? championTitleMs(caption.champion.kind, Math.min(1, settingsRef.current.rate)) : caption.tone === 'normal' ? 1900 : 2600);
    return () => clearTimeout(t);
  }, [caption]);

  // 전광판 텍스처
  const boardCanvas = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 768;
    c.height = 320;
    return c;
  }, []);
  const boardTex = useMemo(() => {
    const t = new THREE.CanvasTexture(boardCanvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [boardCanvas]);
  // 실제 구장 LED 에 입힌 상하 반전 사본 텍스처 — 사본은 원본의 needsUpdate 를 따라가지 않으므로 다시 그릴 때마다 직접 갱신
  const ledCloneRef = useRef<THREE.Texture | null>(null);
  useEffect(() => {
    const snapshot = boardSnap;
    drawScoreboard(boardCanvas, {
      awayName: snapshot.away.shortName,
      homeName: snapshot.home.shortName,
      awayColor: snapshot.away.primary,
      homeColor: snapshot.home.primary,
      linescore: snapshot.linescore,
      awayRuns: snapshot.awayRuns,
      homeRuns: snapshot.homeRuns,
      awayHits: snapshot.awayHits,
      homeHits: snapshot.homeHits,
      balls: snapshot.balls,
      strikes: snapshot.strikes,
      outs: snapshot.phase === 'HALF_END' ? 0 : snapshot.outs,
      inning: snapshot.inning,
      half: snapshot.half,
      stadiumName: snapshot.stadium.name,
      message: snapshot.isFinal ? 'FINAL' : undefined,
    });
    boardTex.needsUpdate = true;
    if (ledCloneRef.current) ledCloneRef.current.needsUpdate = true;
  }, [boardSnap, boardCanvas, boardTex]);

  // GPU 리소스 해제
  useEffect(
    () => () => {
      boardTex.dispose();
      disposeRigCaches();
      disposeGlbMaterials();
      disposeUniformTextures();
    },
    [boardTex]
  );

  const night = settings.lighting === 'night' || settings.lighting === 'dusk' || (settings.lighting === 'auto' && snapshot.isNightDefault);
  // 하늘: 야간 경기는 1~2회 노을 → 3회부터 밤하늘 (조명 '노을' 고정 선택 시 계속 노을)
  const skyPhase: 'day' | 'dusk' | 'night' =
    settings.lighting === 'dusk' ? 'dusk' : !night ? 'day' : settings.lighting === 'auto' && snapshot.inning <= 2 ? 'dusk' : 'night';
  const script = pbRef.current.script;
  const cast = useMemo(() => script.cast, [castKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const cameraOptions = useMemo(() => ({ rate: settings.rate || settings.lastRate, autoCut: settings.autoCut, special: settings.special }), [settings.rate, settings.lastRate, settings.autoCut, settings.special]);
  const teamOf = (tid: string) => (tid === snapshot.home.teamId ? snapshot.home : snapshot.away);
  const offenseTeam = teamOf(script.offenseTeamId);
  const defenseTeam = teamOf(script.defenseTeamId);
  // 구장 3D 모델 (3D 선수 모델 모드 · 그래픽 '낮음' 제외) — 실패·미지원 구장은 절차 관중석
  //  실제 크기 모델(대전 한화생명 볼파크)은 화질별 LOD: 높음·최상 = LOD0, 보통 = LOD1, 낮음 = LOD2
  const shellKey0 = settings.model === 'glb' ? stadiumShellKey(snapshot.stadium.name, snapshot.home.teamId, snapshot.stadium.season) : null;
  // 돔: 외피까지 지은 구장은 바깥에서 볼 때 하늘이 보임 (안쪽 조명은 그대로), 간이 지붕은 예전처럼 어두운 배경
  const sky = snapshot.stadium.isDome && shellKey0 !== 'kiwoom' ? null : pickSky(snapshot.weather, skyPhase);
  // 잔디: 구장 ID 로 예초 무늬·색을 고름 (구장 모델을 안 쓰는 화질에서도 같은 무늬)
  const grassPreset = useMemo(
    () => grassPresetFor(stadiumShellKey(snapshot.stadium.name, snapshot.home.teamId, snapshot.stadium.season), snapshot.stadium.name, snapshot.stadium.isDome),
    [snapshot.stadium.name, snapshot.home.teamId, snapshot.stadium.season, snapshot.stadium.isDome]
  );
  const shellKey = shellKey0 && (settings.quality !== 'low' || isNativeShell(shellKey0)) ? shellKey0 : null;
  const shellLod = settings.quality === 'low' ? 2 : settings.quality === 'medium' ? 1 : 0;
  const shell = useStadiumShell(shellKey, snapshot.stadium.dims, shellLod);
  // 초대형 빅보드 구장(인천 SSG 랜더스필드): 가로로 긴 전광판 화면 — 선수 정보·구속·주자·연출 포함
  const bigboard = isBigboardShell(shellKey);
  const bigCanvas = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1280;
    c.height = 362;
    return c;
  }, []);
  const bigTex = useMemo(() => {
    const t = new THREE.CanvasTexture(bigCanvas);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [bigCanvas]);
  useEffect(() => () => bigTex.dispose(), [bigTex]);
  // 재생 장면이 없거나 끝났으면 바로 최신 상태 표시 (재생 중이면 결과 순간·장면 끝에서 onTick 이 갱신)
  useEffect(() => {
    if (!busyRef.current) revealBoard();
  }, [snapshot, busy, revealBoard]);
  // 연출 문구는 새 배너(seq 변경)가 나왔을 때 한 번, 약 4.5초만 표시 (엔진 배너는 여러 투구 동안 남아 있음)
  const [boardBanner, setBoardBanner] = useState<Live3DSnapshot['banner']>(null);
  const boardBannerSeq = useRef<number | null>(boardSnap.banner?.seq ?? null);
  const boardBannerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const b = boardSnap.banner;
    if (!b || b.seq === boardBannerSeq.current) return;
    boardBannerSeq.current = b.seq;
    setBoardBanner(b);
    if (boardBannerTimer.current) clearTimeout(boardBannerTimer.current);
    boardBannerTimer.current = setTimeout(() => setBoardBanner((cur) => (cur === b ? null : cur)), 4500);
  }, [boardSnap]);
  useEffect(() => () => {
    if (boardBannerTimer.current) clearTimeout(boardBannerTimer.current);
  }, []);
  useEffect(() => {
    if (!bigboard) return;
    const sn = boardSnap;
    const bi = sn.boardInfo;
    drawBigboard(bigCanvas, {
      awayName: sn.away.shortName,
      homeName: sn.home.shortName,
      awayColor: sn.away.primary,
      homeColor: sn.home.primary,
      homeTeamId: sn.home.teamId,
      linescore: sn.linescore,
      awayRuns: sn.awayRuns,
      homeRuns: sn.homeRuns,
      awayHits: sn.awayHits,
      homeHits: sn.homeHits,
      balls: sn.balls,
      strikes: sn.strikes,
      outs: sn.phase === 'HALF_END' ? 0 : sn.outs,
      inning: sn.inning,
      half: sn.half,
      isFinal: sn.isFinal,
      batter: sn.batter ? { name: sn.batter.name, number: sn.batter.number, line: bi?.batterLine } : null,
      pitcher: bi?.pitcher ? { name: bi.pitcher.name, number: bi.pitcher.number, line: bi.pitcherLine, pitchCount: sn.pitcherPitchCount } : null,
      lastPitch: sn.lastPitch ? { kmh: sn.lastPitch.velocityKmh, type: sn.lastPitch.pitchType } : null,
      bases: [Boolean(sn.bases[0]), Boolean(sn.bases[1]), Boolean(sn.bases[2])],
      banner: boardBanner ? { kind: boardBanner.kind, title: boardBanner.title, subtitle: boardBanner.subtitle } : null,
    });
    bigTex.needsUpdate = true;
    if (ledCloneRef.current) ledCloneRef.current.needsUpdate = true;
  }, [bigboard, boardSnap, boardBanner, bigCanvas, bigTex]);
  // 사직야구장 전광판 (원본 모델 전광판 비율 40.6 × 18.1m)
  const sajikBoard = isSajikBoardShell(shellKey);
  const sajikCanvas = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1332;
    c.height = 600;
    return c;
  }, []);
  const sajikTex = useMemo(() => {
    const t = new THREE.CanvasTexture(sajikCanvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [sajikCanvas]);
  useEffect(() => () => sajikTex.dispose(), [sajikTex]);
  useEffect(() => {
    if (!sajikBoard) return;
    const sn = boardSnap;
    const bi = sn.boardInfo;
    const offenseHome = sn.half === 'bottom';
    const offense = offenseHome ? sn.home : sn.away;
    const defense = offenseHome ? sn.away : sn.home;
    const lineup = (offenseHome ? bi?.lineups?.home : bi?.lineups?.away) ?? [];
    const fielders: Record<string, string> = {};
    for (const [pos, p] of Object.entries(sn.fielders)) fielders[pos] = p.name;
    const batterIndex = sn.batter ? lineup.findIndex((r) => r.name === sn.batter!.name) : -1;
    drawSajikBoard(sajikCanvas, {
      awayName: sn.away.shortName,
      homeName: sn.home.shortName,
      awayColor: sn.away.primary,
      homeColor: sn.home.primary,
      linescore: sn.linescore,
      awayRuns: sn.awayRuns,
      homeRuns: sn.homeRuns,
      awayHits: sn.awayHits,
      homeHits: sn.homeHits,
      awayErrors: bi?.awayErrors ?? 0,
      homeErrors: bi?.homeErrors ?? 0,
      balls: sn.balls,
      strikes: sn.strikes,
      outs: sn.phase === 'HALF_END' ? 0 : sn.outs,
      inning: sn.inning,
      half: sn.half,
      isFinal: sn.isFinal,
      defenseName: defense.shortName,
      fielders,
      offenseName: offense.shortName,
      lineup,
      batterIndex,
      batter: sn.batter
        ? { name: sn.batter.name, number: sn.batter.number, pos: batterIndex >= 0 ? lineup[batterIndex].pos : undefined, today: bi?.batterToday, season: bi?.batterLine }
        : null,
      pitcher: bi?.pitcher ? { name: bi.pitcher.name, number: bi.pitcher.number, line: bi.pitcherLine, pitchCount: sn.pitcherPitchCount } : null,
      lastPitchKmh: sn.lastPitch ? sn.lastPitch.velocityKmh : null,
      bases: [Boolean(sn.bases[0]), Boolean(sn.bases[1]), Boolean(sn.bases[2])],
    });
    sajikTex.needsUpdate = true;
    if (ledCloneRef.current) ledCloneRef.current.needsUpdate = true;
  }, [sajikBoard, boardSnap, sajikCanvas, sajikTex]);
  const ledTex = sajikBoard ? sajikTex : bigboard ? bigTex : boardTex;
  // 실제 구장 모델의 관중 그림판은 쓰지 않음 (새 관중으로 교체 · 항상 숨김)
  useEffect(() => setCrowdOccupancy(shell, snapshot.stadium.occupancy), [shell, snapshot.stadium.occupancy]);
  useEffect(() => setFacadeLights(shell, boardSnap.homeRuns, boardSnap.awayRuns), [shell, boardSnap.homeRuns, boardSnap.awayRuns]);
  // 실제 구장 전광판에 경기 전광판 화면 입히기
  useEffect(() => {
    const led = shell?.led;
    if (!led || !ledTex) return;
    const prev = led.material;
    // GLB UV 는 위쪽이 v=0 (flipY=false) 인데 캔버스 텍스처는 flipY=true → 상하 반전 사본 사용
    //  (캔버스는 원본과 공유 · 사본의 갱신 표시는 ledCloneRef 로 전광판을 다시 그릴 때마다 올림)
    const tex = ledTex.clone();
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (!shell.ledUvBottomUp) {
      tex.repeat.y = -1;
      tex.offset.y = 1;
    }
    tex.needsUpdate = true;
    ledCloneRef.current = tex;
    const m = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    led.material = m;
    const sides = (shell.sideScreens ?? []).map((s): [THREE.Mesh, THREE.Material | THREE.Material[]] => [s, s.material]);
    for (const [s] of sides) s.material = m;
    return () => {
      for (const [s, was] of sides) s.material = was;
      if (ledCloneRef.current === tex) ledCloneRef.current = null;
      led.material = prev;
      m.dispose();
      tex.dispose();
    };
  }, [shell, ledTex]);
  // 색감·잔상·플레어 (보통 이상) — 자동 품질이 낮추면 무거운 것부터 끔
  const fx = settings.autoQuality ? fxLevel : 2;
  const { weather } = snapshot;
  const dome = snapshot.stadium.isDome;
  const look = useMemo(() => {
    if (settings.quality === 'low' || fx < 1) return null;
    const grey = sky === 'overcast' || sky === 'rain';
    const l = finishLook({ night, dome, dusk: sky === 'sunset', grey, hot: (snapshot.month ?? 0) >= 6 && (snapshot.month ?? 0) <= 8 && weather === '맑음', tier: settings.quality });
    return fx < 2 ? { ...l, motion: 0, shafts: 0 } : l;
  }, [settings.quality, fx, sky, night, dome, weather, snapshot.month]);
  const flagColors = useMemo<[string, string]>(() => [snapshot.home.primary, snapshot.home.secondary], [snapshot.home.primary, snapshot.home.secondary]);

  // 렌더 해상도: 화면 배율과 무관하게 화질 설정 배율로 슈퍼샘플링 (고해상도 화면은 화면 배율까지, 최대 2배)
  const deviceDpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const dpr0 = Math.min(2, settings.quality === 'low' ? Math.min(deviceDpr, q.dpr) : Math.max(q.dpr, Math.min(deviceDpr, settings.quality === 'medium' ? 1.5 : 2)));
  // 렌더 픽셀 수 상한: 큰 화면(전체 화면·고해상도 모니터)에서 슈퍼샘플링이 GPU 를 과부하시키지 않도록
  const pixelBudget = MAX_RENDER_PIXELS[settings.quality];
  const dprCap = stageArea > 0 ? Math.max(0.75, Math.sqrt(pixelBudget / stageArea)) : dpr0;
  // 성능 자동 조절로 낮추더라도 보통 이상 화질은 화면 실제 해상도(1배) 밑으로 내려가지 않게 (흐릿한 화면 방지)
  const dprFloor = settings.quality === 'low' ? 0.5 : Math.min(1, dpr0);
  const dpr = Math.max(dprFloor, Math.min(dpr0, dprCap) * (settings.autoQuality ? dprScale : 1));

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) =>
    setSettings((s) => {
      if (k === 'rate') {
        const nextRate = v as Settings['rate'];
        return { ...s, rate: nextRate, lastRate: nextRate === 0 ? s.lastRate : nextRate };
      }
      return { ...s, [k]: v };
    });

  // 구속·투구 수는 공이 도착한 순간, 나머지 결과는 결과 순간에 표시
  const viewSnap = useMemo<Live3DSnapshot>(
    () => (boardSnap !== snapshot && snapshot.lastPitch && snapshot.lastPitch.id === arrivedPitchId && snapshot.lastPitch.id !== boardSnap.lastPitch?.id
        ? { ...boardSnap, lastPitch: snapshot.lastPitch, pitcherPitchCount: snapshot.pitcherPitchCount }
        : boardSnap),
    [arrivedPitchId, boardSnap, snapshot]
  );
  const lp = viewSnap.lastPitch;
  const bb = showBatted;
  const awayBatting = viewSnap.half === 'top';
  const tv = hud.broadcast ?? null;

  const rateControl = (
    <div className="inline-flex rounded-md overflow-hidden border border-white/15 bg-black/60" data-testid="live3d-rate">
      {([0, 1, 2, 4, 8] as const).map((r) => (
        <button
          key={r}
          type="button"
          onClick={() => set('rate', r)}
          className={`min-w-[32px] px-1.5 py-1.5 text-[12px] font-black cursor-pointer ${settings.rate === r ? 'bg-amber-400 text-slate-950' : 'text-slate-200 hover:bg-white/10'}`}
          title={r === 0 ? '일시정지' : `${r}배속`}
        >
          {r === 0 ? '❚❚' : `${r}x`}
        </button>
      ))}
    </div>
  );
  const settingsButton = (
    <button type="button" onClick={() => setPanelOpen((v) => !v)} className="px-2.5 py-1.5 rounded-md text-[12px] font-black bg-black/60 border border-white/15 text-slate-100 hover:bg-white/10 cursor-pointer" data-testid="live3d-settings-toggle">
      화면 설정
    </button>
  );

  return (
    <div ref={stageRef} className="relative w-full h-full bg-black select-none overflow-hidden" data-testid="live3d-stage">
      <PlaybackContext.Provider value={pbRef}>
        <Canvas
          key={settings.quality}
          shadows={q.shadows ? { type: THREE.PCFShadowMap } : false}
          dpr={dpr}
          gl={{ antialias: q.aa, powerPreference: 'high-performance', preserveDrawingBuffer: false }}
          camera={{ fov: 13, near: 0.3, far: 1400, position: [1.6, 6.2, -52] }}
          onCreated={({ gl, scene, camera }) => {
            cameraRef.current = camera;
            if (import.meta.env.DEV) (window as unknown as { __live3dDebug?: unknown }).__live3dDebug = { gl, scene, camera, pb: pbRef };
            const el = gl.domElement;
            el.addEventListener('webglcontextlost', (e) => {
              e.preventDefault();
              // 그래픽 설정 변경·화면 종료로 캔버스를 정리할 때의 정상 해제는 무시
              setTimeout(() => {
                if (el.isConnected) onFatal('WebGL 그래픽 컨텍스트가 끊어져 2D 문자 중계로 전환했습니다.');
              }, 120);
            });
          }}
        >
          <PlaybackContext.Provider value={pbRef}>
            <PerformanceMonitor
              flipflops={8}
              onDecline={() => {
                if (!settingsRef.current.autoQuality) return;
                stepAuto(1);
              }}
              onIncline={() => {
                if (settingsRef.current.autoQuality) stepAuto(-1);
              }}
            />
            <Lights night={night} dome={snapshot.stadium.isDome} shadows={q.shadows} shadowMap={q.shadowMap} sky={sky} weather={snapshot.weather} inning={snapshot.inning} />
            <Weather weather={weather} dome={dome} night={night && sky !== 'sunset'} tier={settings.quality} shell={shell?.object ?? null} colors={flagColors} />
            <Stadium
              fieldTexSize={settings.quality === 'low' ? 1024 : settings.quality === 'medium' ? 2048 : 3072}
              grass={grassPreset}
              dims={snapshot.stadium.dims}
              isDome={snapshot.stadium.isDome}
              night={night}
              homePrimary={snapshot.home.primary}
              homeSecondary={snapshot.home.secondary}
              scoreboardTexture={boardTex}
              shadows={q.shadows}
              fieldModels={glb?.field ?? null}
              shellLoaded={Boolean(shell)}
              shellNative={Boolean(shell?.native)}
            />
            {shell && <StadiumShell shell={shell} />}
            <Exterior shellKey={shellKey} stadiumName={snapshot.stadium.name} tier={settings.quality} night={night ? (sky === 'sunset' ? 0.4 : 1) : 0} />
            {/* 후처리: 보통 = 음영·색 보정, 높음 이상 = 밤 빛 번짐·클로즈업 배경 흐림·잔상·플레어 */}
            {settings.quality !== 'low' && fx > 0 && <ScreenFx ao={fx > 1} dof={settings.quality !== 'medium'} bloom={night && settings.quality !== 'medium' ? 0.13 : 0} look={look} />}
            {SHOW_CROWD && (<Crowd dims={snapshot.stadium.dims} maxCount={q.crowd} lod={q.crowdLod} isPostseason={snapshot.isPostseason} winner={!snapshot.isFinal || snapshot.homeRuns === snapshot.awayRuns ? null : snapshot.homeRuns > snapshot.awayRuns ? 'home' : 'away'} occupancy={snapshot.stadium.occupancy} homeColor={snapshot.home.primary} awayColor={snapshot.away.primary} homeTeamId={snapshot.home.teamId} awayTeamId={snapshot.away.teamId} seats={shell?.seats ?? null} seatLift={shell?.seatLift ?? 0} />)}
            {cast.map((m) => {
              const team = m.side === 'offense' ? offenseTeam : m.side === 'defense' ? defenseTeam : null;
              const isHome = (m.side === 'offense' ? offenseTeam : defenseTeam).teamId === snapshot.home.teamId;
              return glb ? (
                <GlbFigure key={`g:${m.actorId}:${m.person?.id ?? ''}`} member={m} team={team} isHome={isHome} shadows={q.shadows} assets={glb} />
              ) : (
                <Figure key={`${m.actorId}:${m.person?.id ?? ''}`} member={m} team={team} isHome={isHome} shadows={q.shadows} />
              );
            })}
            {settings.pitchPath && <PitchPath />}
            <FieldFx tier={settings.quality} dims={snapshot.stadium.dims} turf={Boolean(grassPreset.turf)} wet={!dome && weather === '소나기'} night={night} dirt={grassPreset.dirt} grass={grassPreset.color} onFoley={onFoley} />
            <Ball trail={q.trail && settings.ballTrail} shadows={q.shadows} model={glb?.ball ?? null} />
            {script.ceremony && <Ceremony team={script.ceremony.team} tier={settings.quality} night={night} />}
            <Fireworks trigger={fireworks} centerM={snapshot.stadium.dims.centerM} shells={settings.quality === 'low' ? 4 : 7} sparks={settings.quality === 'low' ? 90 : settings.quality === 'medium' ? 200 : 320} colors={fireworkColors(offenseTeam)} indoor={snapshot.stadium.isDome} />
            <BroadcastCamera enabled={settings.camera !== 'free'} dome={snapshot.stadium.isDome} dims={snapshot.stadium.dims} park={shellKey} homeTeamId={snapshot.home.teamId} options={cameraOptions} situation={situationRef} />
            {settings.camera === 'free' && <OrbitControls makeDefault target={[0, 0, -25]} maxPolarAngle={Math.PI * 0.49} minDistance={5} maxDistance={260} />}
            <Driver onTick={onTick} onFps={onFps} halfRateShadows={q.shadows && settings.quality !== 'ultra'} />
          </PlaybackContext.Provider>
        </Canvas>
      </PlaybackContext.Provider>

      {/* ── 방송 그래픽: 스코어 버그 ── */}
      {tv ? (
        <BroadcastGraphics snapshot={viewSnap} data={tv} batted={bb} playing={busy} pitchInfo={pitchInfo} bar={bar} />
      ) : (
      <div className="absolute left-2 top-2 pointer-events-none" data-testid="live3d-scorebug">
        <div className="flex items-stretch rounded-md overflow-hidden shadow-xl border border-white/15 text-white text-[12px] font-black bg-black/70 backdrop-blur-sm">
          <div className="flex flex-col">
            {[
              [viewSnap.away, viewSnap.awayRuns, awayBatting],
              [viewSnap.home, viewSnap.homeRuns, !awayBatting],
            ].map(([t, r, bat], i) => (
              <div key={i} className="flex items-center gap-1.5 px-2 py-0.5" style={{ borderLeft: `4px solid ${(t as Live3DSnapshot['away']).primary}` }}>
                <span className="w-10 truncate">{(t as Live3DSnapshot['away']).shortName}</span>
                {bat && !viewSnap.isFinal && <span className="text-amber-300 text-[9px]">●</span>}
                <span className="ml-auto tabular-nums text-[15px]">{r as number}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-col items-center justify-center px-2 bg-white/10">
            <span className="text-[10px]">{viewSnap.isFinal ? 'FIN' : `${viewSnap.half === 'top' ? '▲' : '▼'}${viewSnap.inning}`}</span>
            <svg viewBox="0 0 30 22" className="w-7 h-5">
              {[
                [22, 12, 0],
                [15, 5, 1],
                [8, 12, 2],
              ].map(([x, y, i]) => (
                <rect key={i} x={x - 3.5} y={y - 3.5} width={7} height={7} transform={`rotate(45 ${x} ${y})`} fill={viewSnap.bases[i] ? '#fbbf24' : 'rgba(255,255,255,0.18)'} stroke="rgba(255,255,255,0.6)" strokeWidth={0.8} />
              ))}
            </svg>
          </div>
          <div className="flex flex-col justify-center gap-0.5 px-2">
            {[
              ['B', viewSnap.balls, 3, '#22c55e'],
              ['S', viewSnap.strikes, 2, '#facc15'],
              ['O', viewSnap.phase === 'HALF_END' ? 0 : viewSnap.outs, 2, '#ef4444'],
            ].map(([l, n, m, c]) => (
              <div key={l as string} className="flex items-center gap-0.5">
                <span className="w-2.5 text-[9px] text-slate-300">{l as string}</span>
                {Array.from({ length: m as number }).map((_, i) => (
                  <span key={i} className="w-1.5 h-1.5 rounded-full" style={{ background: i < (n as number) ? (c as string) : 'rgba(255,255,255,0.18)' }} />
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="mt-1 text-[10px] text-slate-200 font-bold bg-black/55 rounded px-1.5 py-0.5 inline-block">
          투구수 {viewSnap.pitcherPitchCount}
        </div>
      </div>
      )}

      {/* ── 설정 ── */}
      <div className="absolute right-2 top-2 flex flex-col items-end gap-1 z-10">
        <div className="flex items-center gap-1">
          {fps !== null && settings.showFps && (
            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-black/60 text-emerald-300" data-testid="live3d-fps">
              {fps} FPS
            </span>
          )}
          {rateSlot ? createPortal(rateControl, rateSlot) : rateControl}
          {settingsSlot ? createPortal(settingsButton, settingsSlot) : settingsButton}
        </div>
        {lastPitchScene && !busy && !snapshot.isFinal && (
          <button
            type="button"
            onClick={() => {
              resumeScene();
              start(lastPitchScene, { replay: true });
            }}
            className="px-2.5 py-1.5 rounded-md text-[12px] font-black bg-black/60 border border-white/15 text-slate-100 hover:bg-white/10 cursor-pointer"
            data-testid="live3d-pitch-replay"
          >
            투구 다시보기
          </button>
        )}
        {panelOpen && (
          <div className="w-64 rounded-lg bg-[#0b1b36]/95 border border-white/15 p-3 space-y-2.5 text-[13px] text-slate-100 backdrop-blur">
            <label className="flex items-center justify-between gap-2">
              카메라
              <select value={settings.camera} onChange={(e) => set('camera', e.target.value as Live3DCamera)} className="bg-slate-900 border border-white/15 rounded px-1.5 py-1 text-[13px]" data-testid="live3d-camera">
                {(Object.keys(CAMERA_LABEL) as Live3DCamera[]).map((k) => (
                  <option key={k} value={k}>
                    {CAMERA_LABEL[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center justify-between gap-2">
              그래픽
              <select value={settings.quality} onChange={(e) => set('quality', e.target.value as Live3DQuality)} className="bg-slate-900 border border-white/15 rounded px-1.5 py-1 text-[13px]" data-testid="live3d-quality">
                {(Object.keys(QUALITY) as Live3DQuality[]).map((k) => (
                  <option key={k} value={k}>
                    {QUALITY[k].label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center justify-between gap-2">
              선수 모델
              <select value={settings.model} onChange={(e) => set('model', e.target.value as Settings['model'])} className="bg-slate-900 border border-white/15 rounded px-1.5 py-1 text-[13px]" data-testid="live3d-model">
                <option value="glb">3D 모델</option>
                <option value="simple">간이 모델 (가벼움)</option>
              </select>
            </label>
            <label className="flex items-center justify-between gap-2">
              조명
              <select value={settings.lighting} onChange={(e) => set('lighting', e.target.value as Lighting)} className="bg-slate-900 border border-white/15 rounded px-1.5 py-1 text-[13px]">
                <option value="auto">경기 일정 기준</option>
                <option value="day">주간 경기</option>
                <option value="dusk">해 질 녘 (노을)</option>
                <option value="night">야간 경기</option>
              </select>
            </label>
            <label className="flex items-center justify-between gap-2">
              효과음
              <input type="range" min={0} max={100} value={sfxVolume} onChange={(e) => onSfxVolume(Number(e.target.value))} className="w-28 accent-amber-400" />
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={settings.replay} onChange={(e) => set('replay', e.target.checked)} className="accent-amber-400" /> 리플레이
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={settings.autoCut} onChange={(e) => set('autoCut', e.target.checked)} className="accent-amber-400" data-testid="live3d-auto-cut" /> 자동 카메라 전환
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={settings.special} onChange={(e) => set('special', e.target.checked)} className="accent-amber-400" data-testid="live3d-special" /> 특수 연출 (소개·교체·덕아웃·관중석)
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={settings.pitchPath} onChange={(e) => set('pitchPath', e.target.checked)} className="accent-amber-400" data-testid="live3d-pitch-path" /> 투구 궤적 표시
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={settings.ballTrail} onChange={(e) => set('ballTrail', e.target.checked)} className="accent-amber-400" data-testid="live3d-ball-trail" /> 공 잔상 표시 (높음 이상)
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={settings.autoQuality} onChange={(e) => set('autoQuality', e.target.checked)} className="accent-amber-400" data-testid="live3d-auto-quality" /> 느려지면 자동으로 화질 조절
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={settings.showFps} onChange={(e) => set('showFps', e.target.checked)} className="accent-amber-400" /> FPS 표시
            </label>
            <div className="text-[9.5px] text-slate-400 leading-snug pt-1 border-t border-white/10">
              {settings.model === 'simple' ? '선수 모델: 간이 모델' : glb ? LIVE3D_ASSET_CREDITS : glbState === 'error' ? '3D 모델을 불러오지 못해 간이 모델로 표시 중' : '3D 모델 불러오는 중…'}
              {settings.camera === 'free' ? ' · 자유 시점: 드래그 회전, 휠 확대' : ''}
            </div>
          </div>
        )}
      </div>

      {/* ── 자막 연출 ── */}
      <AnimatePresence>
        {caption?.inning && !replayOn && <InningSlate key={caption.id} inning={caption.inning.inning} half={caption.inning.half} s={viewSnap} data={tv} />}
        {caption?.champion && <ChampionTitle key={caption.id} c={caption.champion} />}
        {caption?.final && <FinalSlate key={caption.id} s={viewSnap} />}
      </AnimatePresence>
      {caption && !caption.inning && !caption.champion && !caption.final && (
        <div key={caption.id} className="absolute inset-x-0 top-[30%] flex justify-center pointer-events-none" data-testid="live3d-caption">
          <div
            className={`relative overflow-hidden pl-7 pr-6 py-2.5 rounded-[6px] text-center shadow-[0_8px_28px_rgba(0,0,0,.55),inset_0_1px_0_rgba(255,255,255,.25)] border animate-[live3dpop_0.35s_ease-out] ${
              caption.tone === 'gold'
                ? 'bg-gradient-to-b from-yellow-300 via-amber-400 to-amber-600 text-slate-950 border-yellow-100/70'
                : caption.tone === 'big'
                  ? 'bg-gradient-to-b from-[#2a2f42] via-[#141722] to-[#07080d] text-white border-white/25'
                  : 'bg-gradient-to-b from-[#1d2130]/90 to-[#07080d]/90 text-white border-white/15'
            }`}
          >
            {/* 왼쪽 강조 띠 + 상단 광택 */}
            <span className={`absolute left-0 inset-y-0 w-[6px] ${caption.tone === 'gold' ? 'bg-red-600' : 'bg-[#1d4ed8]'}`} />
            <span className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/20 to-transparent pointer-events-none" />
            <div className={`relative ${caption.tone === 'normal' ? 'text-lg' : 'text-2xl sm:text-3xl'} font-black tracking-tight drop-shadow-[0_2px_0_rgba(0,0,0,.25)]`}>{caption.text}</div>
            {caption.sub && <div className="relative text-[12px] font-bold opacity-90 mt-0.5">{caption.sub}</div>}
          </div>
        </div>
      )}
      {replayOn && (
        <div className="absolute left-1/2 -translate-x-1/2 top-3 flex items-center overflow-hidden rounded-[5px] border border-white/25 bg-[#0b1b36]/90 text-white pointer-events-none shadow-lg" data-testid="live3d-replay">
          <span className="w-1.5 self-stretch bg-amber-400" />
          <span className="px-3 py-1 text-[15px] font-black tracking-[0.22em]">REPLAY</span>
        </div>
      )}
      {wipe > 0 && (
        <div key={wipe} className="absolute inset-0 overflow-hidden pointer-events-none z-[5]" data-testid="live3d-wipe">
          <div className="absolute -inset-y-6 left-0 w-[55%] animate-[live3dwipe_0.55s_cubic-bezier(.5,0,.3,1)_both]" style={{ background: 'linear-gradient(90deg,transparent 0,#f5b301 0 7%,#0b1b36 7% 88%,#1d4ed8 88% 96%,transparent 96%)' }} />
        </div>
      )}

      {/* ── 하단: 투수 · 타자 · 투구/타구 정보 ── */}
      {!tv && (
      <div className="absolute inset-x-0 bottom-0 p-2 flex items-end justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-1.5 bg-black/65 rounded-md px-1.5 py-1 max-w-[42%]" data-testid="live3d-pitcher">
          {hud.pitcherPhoto && <img src={hud.pitcherPhoto} alt="" className="w-7 h-7 rounded object-cover object-top bg-slate-700" />}
          <div className="min-w-0">
            <div className="text-[10px] text-sky-300 font-black">투수</div>
            <div className="text-[12px] font-black text-white truncate">{hud.pitcherName}</div>
            <div className="text-[10px] text-slate-300 truncate">{hud.pitcherSub}</div>
          </div>
        </div>
        <div className="flex flex-col items-center gap-1 min-w-0">
          {bb ? (
            <div className="bg-black/70 rounded-md px-2 py-1 text-[11px] font-bold text-white text-center" data-testid="live3d-batted">
              타구속도 <span className="text-amber-300">{Math.round(bb.exitVeloKmh)}km/h</span> · 발사각 {Math.round(bb.launchDeg)}° · 비거리 {Math.round(bb.distanceM)}m
            </div>
          ) : lp ? (
            <div className="bg-black/70 rounded-md px-2 py-1 text-[11px] font-bold text-white" data-testid="live3d-pitchinfo">
              {lp.pitchType} <span className="text-amber-300 text-[13px] font-black">{lp.velocityKmh}</span>km/h{pitchInfo?.id === lp.id ? ` · ${pitchInfo.rpm.toLocaleString()} RPM · ${pitchInfo.zone}` : ''} · {lp.label}
            </div>
          ) : null}
          {hud.lastLog && <div className="max-w-full bg-black/55 rounded px-2 py-0.5 text-[10.5px] text-slate-100 truncate">{hud.lastLog}</div>}
        </div>
        <div className="flex items-center gap-1.5 bg-black/65 rounded-md px-1.5 py-1 max-w-[42%]" data-testid="live3d-batter">
          <div className="min-w-0 text-right">
            <div className="text-[10px] text-amber-300 font-black">타자</div>
            <div className="text-[12px] font-black text-white truncate">{hud.batterName}</div>
            <div className="text-[10px] text-slate-300 truncate">{hud.batterSub}</div>
          </div>
          {hud.batterPhoto && <img src={hud.batterPhoto} alt="" className="w-7 h-7 rounded object-cover object-top bg-slate-700" />}
        </div>
      </div>
      )}
      <style>{`@keyframes live3dwipe{0%{transform:translateX(-115%) skewX(-16deg)}100%{transform:translateX(200%) skewX(-16deg)}}@keyframes live3dpop{0%{transform:scale(.7);opacity:0}100%{transform:scale(1);opacity:1}}`}</style>
    </div>
  );
};

export default Live3DStage;
