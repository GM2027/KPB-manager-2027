import { CareerSave, Player } from '../types/kbo';

/**
 * 언론·구단 발표로 확인된 국내 선수 2026시즌 연봉 (억 원, 조사일 2026-12-14)
 * 키는 `구단::이름`. 확인하지 못한 선수는 넣지 않습니다.
 * (v18 DB에 확정 연봉이 이미 들어 있는 선수는 DB 값이 우선)
 */
export const CONFIRMED_2026_SALARY_BILLION: Readonly<Record<string, number>> = {
  // LG (구단 보도자료: 주요 선수 15명 연봉 계약 현황)
  'LG::문보경': 4.8, 'LG::신민재': 3.8, 'LG::손주영': 2.9, 'LG::문성주': 2.8, 'LG::이정용': 2.7,
  'LG::유영찬': 2.4, 'LG::구본혁': 2.3, 'LG::송승기': 1.36, 'LG::이지강': 1.1, 'LG::정우영': 1.0,
  'LG::장시환': 1.0, 'LG::최지명': 1.0, 'LG::박명근': 0.9,
  // SSG (뉴시스 2026-01-31)
  'SSG::조형우': 1.25, 'SSG::이로운': 2.0, 'SSG::박성한': 4.2, 'SSG::조병현': 2.5, 'SSG::김민': 2.1,
  'SSG::고명준': 1.6, 'SSG::정준재': 1.3, 'SSG::김건우': 0.65, '삼성::박시후': 0.95, 'SSG::박시후': 0.95,
  // 삼성 (경북매일·머니투데이 2026-01-25)
  '삼성::배찬승': 0.9, '삼성::김성윤': 2.0, '삼성::이재현': 2.9, '삼성::김영웅': 2.2, '삼성::이호성': 1.0,
  '삼성::이승민': 1.05, '삼성::양창섭': 0.85, '삼성::박승규': 0.8,
  // KT (미디어펜·스포츠타임스 2026-01-15)
  'KT::안현민': 1.8, 'KT::소형준': 3.3, 'KT::오원석': 2.3, 'KT::한승혁': 3.0, 'KT::이상동': 1.0, 'KT::원상현': 0.7,
  // KIA (OSEN 2026-01-15)
  'KIA::김도영': 2.5, 'KIA::성영탁': 1.2, 'KIA::전상현': 3.1, 'KIA::김태형': 0.6, 'KIA::오선우': 1.2,
  'KIA::김규성': 0.9, 'KIA::윤도현': 0.55, 'KIA::김호령': 2.5, 'KIA::주효상': 0.55,
  // 두산 (OSEN·노컷뉴스·연합뉴스 2026-01-20)
  '두산::김택연': 2.2, '두산::오명진': 1.12, '두산::박준순': 0.69, '두산::최승용': 1.55, '두산::곽빈': 3.05,
  // 한화 (연합뉴스 2026-01-22)
  '한화::김서현': 1.68, '한화::문현빈': 2.3, '한화::문동주': 2.2, '한화::김종수': 1.17, '한화::이진영': 1.1, '한화::정우주': 0.7,
  // 롯데 (미디어펜 2026-01-22)
  '롯데::전민재': 1.1, '롯데::김강현': 0.9, '롯데::정현수': 0.9, '롯데::나균안': 1.8, '롯데::정철원': 1.8,
  // NC (엑스포츠뉴스 2026-01-22)
  'NC::김주원': 3.5, 'NC::전사민': 1.3, 'NC::류진욱': 2.0, 'NC::김진호': 1.3, 'NC::배재환': 1.2, 'NC::손주환': 0.8,
  'NC::김형준': 2.0, 'NC::김휘집': 2.4, 'NC::천재환': 1.0,
  // 키움 (구단 발표 2026-01-20)
  '키움::안우진': 4.8, '키움::하영민': 2.1, '키움::임지열': 1.1, '키움::이주형': 1.35, '키움::오석주': 0.78, '키움::오선진': 0.8,
};

/** 2027시즌 연봉이 이미 발표된 선수 */
export const CONFIRMED_2027_SALARY_BILLION: Readonly<Record<string, { annual: number; note: string }>> = {
  'KIA::김도영': { annual: 8.0, note: '2027시즌 연봉 8억 원 재계약 (2026-12-13 KIA 발표 · KBO 6년 차 최고액)' },
};

export const ESTIMATED_2027_CONTRACT_NOTE = '2027 보류선수 (v18 재보정 DB)';
const MIN_SALARY_2027 = 0.33;

/** FA 자격 전 선수의 연봉 비율 (연차별, FA 시장가 대비) */
const PRE_FA_SHARE = [0.2, 0.32, 0.45, 0.56, 0.66, 0.75, 0.85, 0.95];
/** 공개 연봉을 확인하지 못한 FA 자격 전 선수의 추정 상한 (억 원) */
const PRE_FA_CAP = [0.5, 1.4, 2.4, 3.4, 4.5, 5.5, 7.0, 9.0];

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
  const market = marketSalaryByAbilityBillion(p.ability, p.age);
  const target = market * (PRE_FA_SHARE[sy] ?? 1);
  const base = CONFIRMED_2026_SALARY_BILLION[key];
  const round = (v: number) => Number(Math.max(MIN_SALARY_2027, v).toFixed(v >= 2 ? 1 : 2));
  if (base !== undefined) {
    return { annual: base, note: `${ESTIMATED_2027_CONTRACT_NOTE} · 2026 확정 연봉 기준 (2027 연봉 미발표)` };
  }
  return {
    annual: round(Math.min(PRE_FA_CAP[sy] ?? Infinity, target)),
    note: `${ESTIMATED_2027_CONTRACT_NOTE} · 연봉 미확인 (연차·능력치 추정)`,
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
    if (p.category !== '국내' || p.originType === 'virtual' || edited.has(p.id)) continue;
    if (ct.note !== ESTIMATED_2027_CONTRACT_NOTE || ct.status !== '확정' || ct.currency !== 'KRW') continue;
    if (hasOfficialSalary(p)) continue;
    // 이적했거나 이번 겨울에 연봉을 협상한 선수는 유지
    if (ct.pendingExtension || (ct.signingBonus ?? 0) > 0) continue;
    const years = Math.max(1, ct.years ?? 1);
    const before = Math.abs((ct.totalValue ?? 0) - ct.annualSalary * years);
    if (before > 0.05) continue;
    const next = estimateRealistic2027Salary(p);
    p.contract = {
      ...ct,
      annualSalary: next.annual,
      totalValue: Number((next.annual * years).toFixed(2)),
      note: next.note,
    };
  }
}