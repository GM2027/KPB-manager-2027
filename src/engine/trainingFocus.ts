import { Player, TrainingFocus } from '../types/kbo';

type Focus = Exclude<TrainingFocus, null>;

/** 타자가 고를 수 있는 집중 훈련 ('타격'은 컨택·파워·선구안을 고르게 올리는 종합 훈련) */
export const BATTER_TRAINING_FOCUSES: Focus[] = ['타격', '컨택', '파워', '선구안', '수비', '주루', '체력'];
/** 투수가 고를 수 있는 집중 훈련 */
export const PITCHER_TRAINING_FOCUSES: Focus[] = ['구위', '구속', '변화구', '제구', '체력'];

export const TRAINING_FOCUS_DESCRIPTIONS: Record<Focus, string> = {
  타격: '컨택·파워·선구안을 고르게 성장',
  컨택: '안타 생산(BABIP)·삼진 회피 위주로 성장',
  파워: '홈런·2루타 파워 위주로 성장',
  선구안: '볼넷을 고르는 눈(선구안) 위주로 성장',
  수비: '수비 범위·실책 방지(포수는 프레이밍·블로킹) 성장',
  주루: '주력·주루 판단·도루 성장',
  구위: '구위·피안타 억제 위주로 성장',
  구속: '평균·최고 구속과 구위 성장 (25세 이하가 가장 잘 오름)',
  변화구: '보유 변화구 완성도·무브먼트 위주로 성장',
  제구: '제구력·피홈런 억제 위주로 성장',
  체력: '피로 회복이 빨라지고 투수는 스태미나 성장',
};

const BATTING = new Set<Focus>(['타격', '컨택', '파워', '선구안']);
const STUFF = new Set<Focus>(['구위', '구속', '변화구']);

/** 타격 계열 훈련 여부 (경기 중 타격 보정은 세부 종목과 무관하게 기존 '타격'과 같은 크기) */
export function isBattingFocus(f: TrainingFocus | undefined): boolean {
  return !!f && BATTING.has(f);
}

/** 구위 계열 훈련 여부 (경기 중 구위 보정은 기존 '구위'와 같은 크기) */
export function isStuffFocus(f: TrainingFocus | undefined): boolean {
  return !!f && STUFF.has(f);
}

export function getTrainingFocusOptions(p: Pick<Player, 'role' | 'isTwoWay'>): TrainingFocus[] {
  if (p.isTwoWay) {
    return [null, ...BATTER_TRAINING_FOCUSES, ...PITCHER_TRAINING_FOCUSES.filter((f) => f !== '체력')];
  }
  return [null, ...(p.role === '투수' ? PITCHER_TRAINING_FOCUSES : BATTER_TRAINING_FOCUSES)];
}

/** 선수 역할에 맞는 훈련을 배정했는지 여부 (성장 판정 가점 조건) */
export function isTrainingFocusMatched(p: Pick<Player, 'role' | 'isTwoWay' | 'trainingFocus'>): boolean {
  const f = p.trainingFocus;
  if (!f) return false;
  return getTrainingFocusOptions(p).includes(f);
}

/** 추천과 같은 계열의 훈련이면 추천을 따른 것으로 본다 (타격 ↔ 컨택·파워·선구안, 구위 ↔ 구속·변화구) */
export function followsTrainingRecommendation(current: TrainingFocus, recommended: TrainingFocus): boolean {
  if (current === recommended) return true;
  return (
    (isBattingFocus(current) && isBattingFocus(recommended)) ||
    (isStuffFocus(current) && isStuffFocus(recommended))
  );
}

function recommendBattingFocus(p: Player): { focus: Focus; reason: string } {
  const b = p.ootpRatings?.batting;
  const fallback = {
    focus: '타격' as Focus,
    reason:
      p.potential - p.ability >= 5
        ? `타격 잠재력(${p.potential}) 조기 개화`
        : '타율·장타력(OPS) 생산성 극대화',
  };
  if (!b) return fallback;
  const areas: { focus: Focus; label: string; cur: number; room: number }[] = [
    {
      focus: '컨택',
      label: '컨택',
      cur: (b.babip.cur + b.avoidK.cur) / 2,
      room: (b.babip.pot + b.avoidK.pot - b.babip.cur - b.avoidK.cur) / 2,
    },
    {
      focus: '파워',
      label: '파워',
      cur: (b.hrPower.cur + b.gapPower.cur) / 2,
      room: (b.hrPower.pot + b.gapPower.pot - b.hrPower.cur - b.gapPower.cur) / 2,
    },
    { focus: '선구안', label: '선구안', cur: b.eye.cur, room: b.eye.pot - b.eye.cur },
  ];
  const ranked = [...areas].sort((x, y) => y.room - x.room);
  // 성장 여지가 한쪽에 뚜렷하게 몰려 있을 때만 세부 훈련을 추천하고, 고르면 종합 훈련 유지
  if (ranked[0].room >= 4 && ranked[0].room - ranked[1].room >= 3) {
    return {
      focus: ranked[0].focus,
      reason: `${ranked[0].label} 성장 여지가 가장 큼 (현재 ${Math.round(ranked[0].cur)} · 여지 +${Math.round(ranked[0].room)})`,
    };
  }
  return fallback;
}

/** 선수 역할·포지션·연령·잠재력·피로도를 종합해 집중 훈련 항목을 추천합니다. */
export function recommendTrainingFocus(player: Player): { focus: Focus; reason: string } {
  if (player.fatigue >= 55 || player.age >= 36) {
    return {
      focus: '체력',
      reason:
        player.fatigue >= 55
          ? `누적 피로(${player.fatigue}%) 관리 및 부상 예방`
          : `베테랑(${player.age}세) 내구성·컨디션 유지`,
    };
  }
  if (player.role === '투수') {
    const gap = player.potential - player.ability;
    const velo = player.ootpRatings?.pitching?.avgVelocityKmh;
    if (player.age <= 25 && gap >= 5 && velo !== undefined && velo < 144) {
      return { focus: '구속', reason: `유망주(${player.age}세) 평균 구속 ${velo.toFixed(1)}km/h 끌어올리기` };
    }
    if (player.pitchRole === '마무리' || player.pitchRole === '필승조') {
      return { focus: '구위', reason: '불펜 핵심 탈삼진·압도적 구위 강화' };
    }
    if (player.age <= 25 && gap >= 5) {
      return { focus: '구위', reason: `유망주(${player.age}세 · 잠재 ${player.potential}) 구위 잠재력 개방` };
    }
    return { focus: '제구', reason: '이닝 소화력·볼넷 억제(WHIP 안정화)' };
  }
  if ((player.position === 'C' || player.position === 'SS' || player.position === '2B') && player.ability < 80) {
    return { focus: '수비', reason: `센터라인(${player.position}) 수비 안정성 및 실책 억제` };
  }
  if (player.position === 'CF' && player.age <= 27) {
    return { focus: '주루', reason: '외야 기동력·도루 및 수비 범위 극대화' };
  }
  return recommendBattingFocus(player);
}
