import { Player } from '../types/kbo';
import { MEASURED_PITCHER_VELOCITY, MEASURED_PITCHER_VELOCITY_OVERRIDES } from './measuredPitchData';

export interface VerifiedPitcherVelocity {
  name: string;
  /** 보도로 확인된 시즌 평균 구속 (km/h, 주 패스트볼 기준) */
  avg: number;
  /** 수치가 나온 시즌 (확인된 경우) */
  season?: 2025 | 2026;
  /** 보정 전 게임에 들어 있던 기본 평균 구속 (기존 세이브에는 차이만 반영해 성장분을 보존) */
  prevAvg: number;
  /** 최고 구속 기록이 별도로 알려진 투수: 평균만 바꾸고 최고 구속은 유지 */
  keepMax?: boolean;
}

/**
 * 언론 보도(스탯티즈·KBO PTS 인용 포함)에서 시즌 평균 구속이 확인된 투수만 등록합니다.
 * 확인되지 않은 투수의 수치는 추정으로 채우지 않습니다. (조사일 2026-12-12)
 */
export const VERIFIED_PITCHER_VELOCITY: Record<string, VerifiedPitcherVelocity> = {
};

/** 2차 보정: 사용자가 제공한 실제 평균 구속 표 (2026-12-12, 73명). prevAvg는 1차 보정 이후 게임 값 */
export const USER_PROVIDED_PITCHER_VELOCITY: Record<string, VerifiedPitcherVelocity> = {
};

/** 3차: 추가 언론 보도 확인분 (조사일 2026-12-14) */
export const ADDITIONAL_PITCHER_VELOCITY: Record<string, VerifiedPitcherVelocity> = {} as Record<string, VerifiedPitcherVelocity>;

/** 보정 차수 순서. 새 자료는 뒤에 추가하면 기존 세이브에도 아직 반영되지 않은 차수만 순서대로 적용됩니다. */
const VELOCITY_BATCHES: readonly Readonly<Record<string, VerifiedPitcherVelocity>>[] = [
  VERIFIED_PITCHER_VELOCITY,
  USER_PROVIDED_PITCHER_VELOCITY,
  ADDITIONAL_PITCHER_VELOCITY,
  MEASURED_PITCHER_VELOCITY,
  MEASURED_PITCHER_VELOCITY_OVERRIDES,
];

const round1 = (v: number) => Number(v.toFixed(1));

/**
 * 실제 평균 구속 표를 차수별로 선수당 1회만 반영합니다.
 * - 새 게임: 원본 값이 이미 최신이면 표시만 남김
 * - 기존 세이브: (실제 - 예전 기본값) 차이만 더해 훈련·노쇠화로 바뀐 구속을 보존
 * - 에디터로 수정한 선수: 구속이 예전 기본값 그대로일 때만 반영
 */
export function applyVerifiedPitcherVelocityInPlace(p: Player, userEdited: boolean, isNewGame = false): void {
  if (p.role !== '투수' || p.originType === 'virtual') return;
  const done = p.verifiedVelocityVersion ?? (p.verifiedVelocityApplied ? 1 : 0);
  if (done >= VELOCITY_BATCHES.length) return;
  const entries = VELOCITY_BATCHES.map((batch) => {
    const entry = batch[p.permanentId ?? p.id] ?? batch[p.id];
    return entry && entry.name === p.name ? entry : undefined;
  });
  let pending = entries.slice(done).filter((e): e is VerifiedPitcherVelocity => Boolean(e));
  if (pending.length === 0) return;
  const pit = p.ootpRatings?.pitching;
  const current = pit?.avgVelocityKmh ?? p.pitchRepertoire?.avgVelocityKmh;
  if (current === undefined) return;
  p.verifiedVelocityApplied = true;
  p.verifiedVelocityVersion = VELOCITY_BATCHES.length;
  // 새 게임 원본 값이 이미 어느 차수의 값이면 그 다음 차수부터 적용 (차이를 두 번 더하지 않음)
  if (done === 0) {
    const at = pending.map((e) => Math.abs(current - e.avg) < 0.05).lastIndexOf(true);
    pending = pending.slice(at + 1);
    if (pending.length === 0) return;
  }

  const isEdited = userEdited || Boolean(p.ootpRatings?.userEdited);
  let avg = current;
  let max = pit?.maxVelocityKmh ?? p.pitchRepertoire?.maxVelocityKmh ?? current + 5;
  for (const entry of pending) {
    if (isEdited && Math.abs(avg - entry.prevAvg) >= 0.05) continue;
    // 새 게임은 성장분이 없으므로 생성된 기본값과 무관하게 실제 평균 구속으로 맞춤
    const delta = entry.avg - (isNewGame ? avg : entry.prevAvg);
    avg = round1(avg + delta);
    max = round1(Math.max(avg + 2.8, entry.keepMax ? max : max + delta));
  }
  if (avg === current) return;
  if (pit) {
    pit.avgVelocityKmh = avg;
    pit.maxVelocityKmh = max;
  }
  if (p.pitchRepertoire) {
    p.pitchRepertoire.avgVelocityKmh = avg;
    p.pitchRepertoire.maxVelocityKmh = max;
  }
}
