import type { InjuryBodyPart, InjurySeverity } from '../types/kbo';

export interface InjuryKind {
  description: string;
  bodyPart: InjuryBodyPart;
  /** 결장 일수 범위 */
  minDays: number;
  maxDays: number;
  /** 같은 정도의 부상 안에서 나올 비중 */
  weight: number;
}

/** 부상 종류별 결장 기간. 근육 손상·인대 부상은 며칠 만에 낫지 않으므로 '경미'에는 넣지 않음 */
export const INJURY_CATALOG: Record<'타자' | '투수', Record<InjurySeverity, InjuryKind[]>> = {
  타자: {
    경미: [
      { description: '경기 중 타박상', bodyPart: '근육 피로', minDays: 2, maxDays: 5, weight: 3 },
      { description: '다리 근육 경련', bodyPart: '근육 피로', minDays: 2, maxDays: 4, weight: 2 },
      { description: '허리 근육 뭉침', bodyPart: '허리', minDays: 3, maxDays: 7, weight: 2 },
      { description: '손목 통증', bodyPart: '손목·손가락', minDays: 4, maxDays: 8, weight: 1 },
    ],
    보통: [
      { description: '햄스트링 염좌', bodyPart: '햄스트링', minDays: 18, maxDays: 30, weight: 3 },
      { description: '내복사근 손상', bodyPart: '내복사근', minDays: 21, maxDays: 35, weight: 2 },
      { description: '발목 염좌', bodyPart: '발목', minDays: 12, maxDays: 21, weight: 2 },
      { description: '종아리 근육 손상', bodyPart: '발목', minDays: 14, maxDays: 28, weight: 1 },
    ],
    장기: [
      { description: '햄스트링 부분 파열', bodyPart: '햄스트링', minDays: 42, maxDays: 70, weight: 3 },
      { description: '발목 인대 파열', bodyPart: '발목', minDays: 45, maxDays: 80, weight: 2 },
      { description: '손목 골절', bodyPart: '손목·손가락', minDays: 42, maxDays: 65, weight: 2 },
      { description: '무릎 인대 손상', bodyPart: '무릎', minDays: 70, maxDays: 120, weight: 1 },
    ],
  },
  투수: {
    경미: [
      { description: '전완부 근육 뭉침', bodyPart: '팔꿈치', minDays: 3, maxDays: 7, weight: 3 },
      { description: '손가락 물집', bodyPart: '손목·손가락', minDays: 4, maxDays: 9, weight: 2 },
      { description: '등 근육 뭉침', bodyPart: '허리', minDays: 3, maxDays: 6, weight: 2 },
    ],
    보통: [
      { description: '어깨 염증', bodyPart: '어깨', minDays: 18, maxDays: 32, weight: 3 },
      { description: '팔꿈치 염증', bodyPart: '팔꿈치', minDays: 18, maxDays: 32, weight: 3 },
      { description: '내복사근 손상', bodyPart: '내복사근', minDays: 21, maxDays: 35, weight: 2 },
      { description: '햄스트링 염좌', bodyPart: '햄스트링', minDays: 18, maxDays: 28, weight: 1 },
    ],
    장기: [
      { description: '팔꿈치 인대 손상', bodyPart: '팔꿈치', minDays: 60, maxDays: 120, weight: 3 },
      { description: '어깨 회전근 손상', bodyPart: '어깨', minDays: 60, maxDays: 110, weight: 2 },
      { description: '내복사근 파열', bodyPart: '내복사근', minDays: 42, maxDays: 60, weight: 1 },
    ],
  },
};

/** 부상 종류 선택 (roll: 0 이상의 정수) */
export function pickInjuryKind(role: '타자' | '투수', severity: InjurySeverity, roll: number): InjuryKind {
  const list = INJURY_CATALOG[role][severity];
  let left = Math.abs(Math.trunc(roll)) % list.reduce((sum, k) => sum + k.weight, 0);
  for (const kind of list) {
    if (left < kind.weight) return kind;
    left -= kind.weight;
  }
  return list[0];
}
