/**
 * 3D 중계 — 렌더링 전용 데이터 타입
 * 경기 엔진(LiveBaseballGame) 상태를 읽기 전용으로 복사한 스냅샷만 사용하며,
 * 3D 쪽에서는 경기 결과·기록·세이브를 절대 변경하지 않는다.
 */
import type { LiveBanner, LiveBattedBall, LiveHalf, LivePhase, LivePickoff, LivePitch, LivePlayFlash } from '../engine/liveGameEngine';
import type { FieldDimensions, Vec3 } from './fieldGeometry';
import type { PitcherTraits } from './pitchPhysics';

export type Hand = 'L' | 'R';

export interface Live3DPerson {
  id: string;
  name: string;
  number: number | null;
  throws: Hand;
  bats: Hand | 'S';
  /** 투구폼 (오버핸드·쓰리쿼터·사이드암·언더핸드 · 투수만) */
  armSlot?: string;
  /** 3D 체형 모델 (외국인 선수 전용 모델 · 없으면 기본 선수 모델) */
  body?: Live3DBody;
  /** 투구 궤적용 능력치 (투수만 · 표시 전용) */
  pitching?: { grades: Record<string, number>; movement?: number; control?: number };
}

/** 전광판 타순 한 줄 (표시 전용) */
export interface Live3DBoardLineupRow {
  name: string;
  pos: string;
  /** 시즌 타율 '.287' (기록 없으면 생략) */
  avg?: string;
}

export type Live3DBody = 'foreign_w' | 'foreign_b' | 'foreign_l';

export interface Live3DTeamLook {
  teamId: string;
  shortName: string;
  primary: string;
  secondary: string;
}

export interface Live3DSnapshot {
  /** 엔진 version (진행 1단계마다 증가) */
  version: number;
  away: Live3DTeamLook;
  home: Live3DTeamLook;
  awayRuns: number;
  homeRuns: number;
  awayHits: number;
  homeHits: number;
  inning: number;
  half: LiveHalf;
  outs: number;
  balls: number;
  strikes: number;
  phase: LivePhase;
  isFinal: boolean;
  alignment: 'normal' | 'infield_in' | 'dp_depth';
  /** 수비 위치(P·C·1B…RF) → 수비 선수 */
  fielders: Record<string, Live3DPerson>;
  batter: Live3DPerson | null;
  /** 1·2·3루 주자 (없으면 null) */
  bases: [Live3DPerson | null, Live3DPerson | null, Live3DPerson | null];
  pitcherPitchCount: number;
  /** 투수 피로 0(싱싱함) ~ 1(지침) — 투구 궤적 표시용 */
  pitcherFatigue?: number;
  /** 전광판(빅보드) 표시용 선수 정보 — 시즌 성적 문자열 (읽기 전용 · 없으면 표시 생략) */
  boardInfo?: {
    pitcher: Live3DPerson | null;
    /** 예: '타율 .287 · 12홈런' */
    batterLine?: string;
    /** 예: '평균자책점 3.21' */
    pitcherLine?: string;
    /** 오늘 경기 타자 기록 (예: '2타수 1안타 1타점') — 사직 전광판 */
    batterToday?: string;
    /** 양 팀 현재 타순 (이름·수비 위치·시즌 타율) — 사직 전광판 */
    lineups?: { away: Live3DBoardLineupRow[]; home: Live3DBoardLineupRow[] };
    awayErrors?: number;
    homeErrors?: number;
  };
  lastPitch: LivePitch | null;
  lastPlay: LivePlayFlash | null;
  /** 마지막 견제구 */
  lastPickoff?: LivePickoff | null;
  banner: LiveBanner | null;
  linescore: { away: (number | null)[]; home: (number | null)[] };
  stadium: {
    name: string;
    isDome: boolean;
    capacity: number;
    occupancy: number;
    dims: FieldDimensions;
    /** 경기 시즌 (시즌별 구장 모델 선택 — 예: 2027~2031 잠실 대체 구장) */
    season?: number;
  };
  isNightDefault: boolean;
  /** 경기 날씨 (맑음·흐림·강풍·안개·소나기·돔구장) — 3D 하늘·조명 표시 전용 */
  weather?: string;
  isPostseason: boolean;
  /** 이 경기로 한국시리즈 우승이 확정됐을 때만: 우승팀과 단상에 설 선수 (첫 번째 = 주장 · 표시 전용) */
  champion?: { team: Live3DTeamLook; season: number; players: Live3DPerson[]; wins: number; losses: number; captain?: string };
  /** 경기 달 (1~12) — 여름 낮 아지랑이 표시용 */
  month?: number;
}

// ─────────────────────────── Playback script ───────────────────────────

export type ClipName =
  | 'idle'
  | 'field_ready'
  | 'catcher_squat'
  | 'swing_miss'
  | 'umpire_stance'
  | 'umpire_call'
  | 'umpire_ready'
  | 'umpire_punch'
  | 'umpire_out'
  | 'umpire_safe'
  | 'umpire_foul'
  | 'umpire_fair'
  | 'umpire_homer'
  | 'umpire_walk'
  | 'pitch_set'
  | 'pitch_windup'
  | 'pitch_stretch'
  | 'pitch_follow'
  | 'pickoff'
  | 'bat_stance'
  | 'swing'
  | 'check_swing'
  | 'hit_by_pitch'
  | 'bunt'
  | 'run'
  | 'jog'
  | 'slide'
  | 'slide_head'
  | 'lead'
  | 'catch_ground'
  | 'catch_throw'
  | 'catch_fly'
  | 'throw'
  | 'tag'
  | 'celebrate'
  | 'walk'
  | 'clap'
  | 'cheer'
  | 'spray'
  | 'trophy_hold'
  | 'trophy_lift';

export interface ActorKey {
  /** 재생 시작 기준 초 (1배속) */
  t: number;
  pos?: Vec3;
  clip?: ClipName;
  /** 이 동작을 시작하고 핵심 순간(송구 릴리스)까지 남은 시간 (초) — 없으면 CLIP_MOTION_MAP 의 sync */
  lead?: number;
  /** 바라볼 지면 좌표 (없으면 이동 방향) */
  look?: Vec3;
  visible?: boolean;
}

export interface ActorTrack {
  /** 'F:SS' (수비), 'B' (타자), 'R:<playerId>' (주자), 'U:HP' (심판) */
  actorId: string;
  keys: ActorKey[];
}

export interface BallKey {
  t: number;
  pos: Vec3;
}

export type CameraShot =
  | 'broadcast'
  | 'catcher'
  | 'batter'
  | 'infield'
  | 'outfield'
  | 'aerial'
  | 'homerun'
  | 'fireworks'
  | 'runner'
  | 'pitcher'
  | 'catcher_close'
  | 'mound'
  | 'duel'
  | 'dolly'
  | 'relay'
  | 'landing'
  | 'foul'
  | 'fielder'
  | 'base'
  | 'plate'
  | 'first'
  | 'third'
  | 'dugout'
  | 'crowd'
  | 'celebration'
  | 'ceremony'
  | 'ceremony_side'
  | 'ceremony_crane'
  | 'trophy'
  | 'path';

/** 시상식·우승 그래픽(ChampionTitle)에 쓰는 내용 — wins·losses = 우승팀 기준 시리즈 전적 */
export interface ChampionCaption {
  kind: 'award' | 'win';
  team: Live3DTeamLook;
  season: number;
  wins: number;
  losses: number;
  opponent: string;
  captain?: string;
}

/** 방송 카메라가 읽는 경기 이벤트 (재생 장면 안에서 실제로 일어나는 순간) */
export type BroadcastEventType =
  | 'idle'
  | 'set'
  | 'call'
  | 'foul'
  | 'strikeout'
  | 'walk'
  | 'contact'
  | 'catch'
  | 'error'
  | 'gather'
  | 'final_run'
  | 'throw'
  | 'score'
  | 'over_fence'
  | 'trot'
  | 'steal'
  | 'pickoff'
  | 'intro'
  | 'starter'
  | 'half_start'
  | 'pitching_change'
  | 'pinch_hit'
  | 'at_bat'
  | 'final'
  | 'ceremony';

export interface BroadcastEvent {
  t: number;
  type: BroadcastEventType;
  actorId?: string;
  /** 1~3루 · 4 = 홈 */
  base?: number;
  pos?: Vec3;
  /** 끝나는 시각 (송구 도착·도루 도착) */
  until?: number;
  /** 판정·타구 종류 등 */
  detail?: string;
}

export type SoundCue = 'bat' | 'mitt' | 'glove' | 'cheer' | 'homerun' | 'strikeout' | 'umpire' | 'ooh' | 'fireworks' | 'chant' | 'step' | 'throw' | 'slide' | 'bounce';

export interface CastMember {
  actorId: string;
  person: Live3DPerson | null;
  side: 'offense' | 'defense' | 'umpire';
  /** 수비 위치 또는 'B'(타자)·'R'(주자)·'U'·'T'(덕아웃 앞 동료) */
  role: string;
  /** 우승 세레머니 소품 (trophy = 트로피를 함께 드는 선수 · 모두 메달을 검) */
  prop?: 'medal' | 'bottle' | 'trophy';
}

export interface PitchFlightInfo {
  tRelease: number;
  tPlate: number;
  /** 포수 미트에 들어가는 시각 (타격이면 null) */
  tMitt: number | null;
  /** 미트가 공을 받는 위치 */
  mitt: Vec3 | null;
  /** 배트에 맞는 투구 (배트를 공에 맞춤) */
  contact: boolean;
  release: Vec3;
  target: Vec3;
  traits: PitcherTraits;
  rpm: number;
  /** 회전축 (단위 벡터) */
  spinAxis: Vec3;
  /** '몸쪽 낮게' */
  zone: string;
  /** 회전이 만든 변화 (cm) · 던지는 팔 쪽 +, 위 + */
  horizontalCm: number;
  inducedCm: number;
  dropCm: number;
}

export interface PlaybackScript {
  key: string;
  duration: number;
  cast: CastMember[];
  offenseTeamId: string;
  defenseTeamId: string;
  ball: BallKey[];
  actors: ActorTrack[];
  events: BroadcastEvent[];
  sounds: { t: number; cue: SoundCue; volume?: number }[];
  /** 화면 중앙 연출 문구 */
  /** inning: 작은 자막 대신 이닝 시작 그래픽(InningSlate)으로 표시 */
  caption: { t: number; text: string; sub?: string; tone: 'normal' | 'big' | 'gold'; inning?: { inning: number; half: 'top' | 'bottom' }; champion?: ChampionCaption; final?: boolean }[];
  /** 'highlight' 이면 주요 장면 모드에서도 재생 */
  highlight: boolean;
  /** 결과 검증용 요약 (테스트·디버그) */
  summary: {
    outcome: string;
    ballCaughtInAir: boolean;
    ballOverFence: boolean;
    batterEndBase: number | null;
  };
  battedBall: LiveBattedBall | null;
  pitch: LivePitch | null;
  /** 타격(컨택) 시각 — 타구 정보 표시 시점 */
  contactT?: number | null;
  /** 투구가 홈플레이트에 도착하는 시각 — 구속·투구 수 표시 시점 (없으면 결과와 함께) */
  pitchT?: number | null;
  /** 결과(점수·주자·볼카운트·문자중계)를 화면에 공개하는 시각 — 없으면 장면 시작과 함께 공개 */
  revealT?: number | null;
  /** 투구 전 공을 투수가 쥐고 있는 구간 (글러브 → 던지는 손 → 릴리스) — 없으면 공 궤적 키 그대로 */
  pitchHold?: { actorId: string; t0: number; tRelease: number } | null;
  /** 야수가 공을 쥐고 있다가 던지는 구간: 글러브(tGot~) → 던지는 손(tMove~) → 릴리스 */
  throwHolds?: { actorId: string; tGot: number; tMove: number; tRelease: number }[];
  /** 송구를 받은 선수가 글러브에 공을 쥐고 있는 구간 */
  receives?: { actorId: string; t: number; until: number }[];
  /** 한국시리즈 우승 세레머니 장면 (무대·트로피·색종이를 그림) */
  ceremony?: { team: Live3DTeamLook; season: number };
  /** 투구 비행 정보 (궤적 선·회전수 표시 · 실제 손 위치에서 다시 계산할 때 사용) */
  pitchFlight?: PitchFlightInfo | null;
}
