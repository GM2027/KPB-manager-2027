/**
 * 실측 구종 사용률·평균 구속 (VISUAL BASEBALL https://visualbaseball.com/pitching 의 시즌 표, 조사일 2026-12-14)
 * 2026시즌 기준이며, 2026 등판이 없거나 8이닝 미만이면 표본이 더 큰 2025·2024시즌 값을 사용합니다.
 * 사용률 4% 미만 구종은 제외하고 100%로 환산. 동명이인은 개인 페이지로 구분했습니다.
 */
import type { PitchTypeName } from '../types/kbo';

const CODE: Readonly<Record<string, PitchTypeName>> = {
  F: '포심', T: '투심', C: '커터', S: '슬라이더', W: '스위퍼', U: '커브', H: '체인지업', P: '포크볼',
};

/** 선수 ID → [이름, 시즌, 구종 코드+사용률(%)] */
export const MEASURED_PITCH_MIX: Readonly<Record<string, readonly [string, number, string]>> = {
};

export function getMeasuredPitchMix(id: string, name: string): { name: PitchTypeName; usagePct: number }[] | undefined {
  const row = MEASURED_PITCH_MIX[id];
  if (!row || row[0] !== name) return undefined;
  return [...row[2].matchAll(/([A-Z])(\d+)/g)].map((x) => ({ name: CODE[x[1]], usagePct: Number(x[2]) }));
}

/** 선수 ID → 실측 시즌 평균 구속 (km/h, 주 패스트볼). 보도·사용자 제공 구속 표에 없는 투수만 등록. prevAvg는 정정 전 게임 기본값 */
export const MEASURED_PITCHER_VELOCITY: Readonly<Record<string, { name: string; avg: number; prevAvg: number }>> = {
};

/** 예전 구속 표에 있던 투수 중 2026 실측과 다른 값 정정 (사용자 요청 2026-12-14) */
export const MEASURED_PITCHER_VELOCITY_OVERRIDES: Readonly<Record<string, { name: string; avg: number; prevAvg: number; keepMax?: boolean }>> = {
};
