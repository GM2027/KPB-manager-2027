import { CareerSave, Player } from '../types/kbo';

/**
 * 언론·구단 발표로 확인된 국내 선수 2026시즌 연봉 (억 원, 조사일 2026-12-14)
 * 키는 `구단::이름`. 확인하지 못한 선수는 넣지 않습니다.
 * (v18 DB에 확정 연봉이 이미 들어 있는 선수는 DB 값이 우선)
 */
export const CONFIRMED_2026_SALARY_BILLION: Readonly<Record<string, number>> = {
};

/** 2027시즌 연봉이 이미 발표된 선수 */
export const CONFIRMED_2027_SALARY_BILLION: Readonly<Record<string, { annual: number; note: string }>> = {
  'KIA::(실명 삭제)': { annual: 8.0, note: '2027시즌 연봉 8억 원 재계약 (2026-12-13 KIA 발표 · KBO 6년 차 최고액)' },
};

/** 2026년 이전에 맺어 2027시즌에도 이어지는 다년계약 (연봉은 발표된 총액의 연평균) */
export const ONGOING_2027_MULTIYEAR: Readonly<Record<string, { annual: number; startSeason: number; endSeason: number; note: string }>> = {} as Readonly<Record<string, { annual: number; startSeason: number; endSeason: number; note: string }>>;

/** FA 시장에 나온 선수의 2026 연봉 (보상금·요구액 계산 기준) */
const CONFIRMED_2026_FA_SALARY: Readonly<Record<string, number>> = {} as Readonly<Record<string, number>>;

export const ESTIMATED_2027_CONTRACT_NOTE = '2027 보류선수 (v18 재보정 DB)';
const UNCONFIRMED_NOTE = `${ESTIMATED_2027_CONTRACT_NOTE} · 연봉 미확인 (연차·능력치 추정)`;
const MIN_SALARY_2027 = 0.33;

/**
 * 연봉을 확인하지 못한 선수의 추정표 (억 원). 2026 연봉이 확인된 국내 선수 147명의 분포에 맞춘 값
 * 행: 연차(0·2·4·6·9년 이상), 열: 능력치(55·62·68·75·81)
 */
const EST_SERVICE = [0, 2, 4, 6, 9];
const EST_OVR = [55, 62, 68, 75, 81];
const EST_SALARY = [
  [0.33, 0.35, 0.45, 0.65, 0.8],
  [0.36, 0.48, 0.75, 1.0, 1.15],
  [0.42, 0.65, 0.98, 1.35, 2.1],
  [0.5, 0.95, 1.25, 1.9, 2.9],
  [0.6, 1.1, 1.4, 2.3, 4.0],
];

/** 구간 위치 (표 밖은 끝값으로 고정) */
function interpolateIndex(axis: number[], v: number): [number, number] {
  if (v <= axis[0]) return [0, 0];
  for (let i = 1; i < axis.length; i++) {
    if (v <= axis[i]) return [i - 1, (v - axis[i - 1]) / (axis[i] - axis[i - 1])];
  }
  return [axis.length - 2, 1];
}

function estimateSalaryByServiceAndAbility(serviceYears: number, ovr: number): number {
  const [r, rt] = interpolateIndex(EST_SERVICE, serviceYears);
  const [c, ct] = interpolateIndex(EST_OVR, ovr);
  const at = (row: number) => EST_SALARY[row][c] * (1 - ct) + EST_SALARY[row][c + 1] * ct;
  // 최상위권은 능력치 1당 6%씩 추가
  return (at(r) * (1 - rt) + at(r + 1) * rt) * (1 + Math.max(0, ovr - 81) * 0.06);
}

/** 능력치만 본 시장가 (기존 추정식과 동일한 기준) */
export function marketSalaryByAbilityBillion(ovr: number, age: number): number {
  if (ovr >= 84) return 8.5 + (ovr - 84) * 1.4;
  if (ovr >= 78) return 4.0 + (ovr - 78) * 0.7;
  if (ovr >= 72) return 1.8 + (ovr - 72) * 0.35;
  if (ovr >= 65) return 0.8 + (ovr - 65) * 0.14;
  return age >= 27 ? 0.55 : MIN_SALARY_2027;
}

export function estimateRealistic2027Salary(
  p: Pick<Player, 'teamId' | 'name' | 'ability' | 'age' | 'serviceYears'>
): { annual: number; note: string } {
  const key = `${p.teamId}::${p.name}`;
  const confirmed = CONFIRMED_2027_SALARY_BILLION[key];
  if (confirmed) return confirmed;
  const sy = Math.max(0, Math.floor(p.serviceYears ?? 0));
  const base = CONFIRMED_2026_SALARY_BILLION[key];
  const round = (v: number) => Number(Math.max(MIN_SALARY_2027, v).toFixed(v >= 2 ? 1 : 2));
  if (base !== undefined) {
    return { annual: base, note: `${ESTIMATED_2027_CONTRACT_NOTE} · 2026 확정 연봉 기준 (2027 연봉 미발표)` };
  }
  return {
    annual: round(estimateSalaryByServiceAndAbility(sy, p.ability)),
    note: UNCONFIRMED_NOTE,
  };
}

/**
 * 능력치만으로 부풀려졌던 추정 연봉을 선수별 1회 정정.
 * 새 게임과 2027 개막 전 세이브만, 계약 문구가 예전 추정값 그대로이고 에디터로 수정하지 않은 선수만 대상
 * (재계약·이적·다년계약·FA 계약은 문구가 달라 제외)
 */
export function applyRealistic2027SalariesInPlace(
  career: CareerSave,
  hasOfficialSalary: (p: Player) => boolean
): void {
  if (career.season !== 2027 || career.gamesPlayed > 0) return;
  if (career.phase === 'POSTSEASON' || career.phase === 'OFFSEASON') return;
  const edited = new Set(Object.keys(career.editorOriginals?.players ?? {}));
  for (const p of Object.values(career.players)) {
    const ct = p.contract;
    if (!ct || p.category !== '국내' || p.originType === 'virtual' || edited.has(p.id)) continue;
    if (p.rosterTier === 'FA') {
      const last = CONFIRMED_2026_FA_SALARY[p.name];
      if (last !== undefined && /^FA 승인 .등급 \(계약 미확정/.test((ct.note ?? '').replace(/^2027 /, ''))) {
        p.contract = { ...ct, annualSalary: last, totalValue: last };
      }
      continue;
    }
    if (p.name === '__removed_real_name__' && ct.note === '4년 36억 FA 다년계약 (잔여 2년)') {
      p.contract = {
        ...ct, years: 2, yearsRemaining: 1, annualSalary: 3, signingBonus: 10, totalValue: 20, startSeason: 2026, endSeason: 2027,
        note: '2년 최대 20억 FA 계약 (2026~2027 · 연봉 3억)',
      };
      continue;
    }
    if (ct.note !== ESTIMATED_2027_CONTRACT_NOTE && ct.note !== UNCONFIRMED_NOTE) continue;
    if (ct.status !== '확정' || ct.currency !== 'KRW' || hasOfficialSalary(p)) continue;
    // 이적했거나 이번 겨울에 연봉을 협상한 선수는 유지
    if (ct.pendingExtension || (ct.signingBonus ?? 0) > 0) continue;
    const years = Math.max(1, ct.years ?? 1);
    const before = Math.abs((ct.totalValue ?? 0) - ct.annualSalary * years);
    if (before > 0.05) continue;
    const ongoing = ONGOING_2027_MULTIYEAR[`${p.teamId}::${p.name}`];
    if (ongoing) {
      const span = ongoing.endSeason - ongoing.startSeason + 1;
      p.contract = {
        ...ct,
        years: span,
        yearsRemaining: ongoing.endSeason - 2026,
        startSeason: ongoing.startSeason,
        endSeason: ongoing.endSeason,
        annualSalary: ongoing.annual,
        totalValue: Number((ongoing.annual * span).toFixed(2)),
        note: ongoing.note,
      };
      continue;
    }
    const next = estimateRealistic2027Salary(p);
    p.contract = {
      ...ct,
      annualSalary: next.annual,
      totalValue: Number((next.annual * years).toFixed(2)),
      note: next.note,
    };
  }
}