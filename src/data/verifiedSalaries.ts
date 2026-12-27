import { CareerSave, Player } from '../types/kbo';

/**
 * 언론·구단 발표로 확인된 국내 선수 2026시즌 연봉 (억 원, 조사일 2026-12-14)
 * 키는 `구단::이름`. 확인하지 못한 선수는 넣지 않습니다.
 * (v18 DB에 확정 연봉이 이미 들어 있는 선수는 DB 값이 우선)
 */
export const CONFIRMED_2026_SALARY_BILLION: Readonly<Record<string, number>> = {
  // LG (구단 보도자료: 주요 선수 15명 연봉 계약 현황)
  'LG::문보강': 4.8, 'LG::신민제': 3.8, 'LG::손주용': 2.9, 'LG::문성준': 2.8, 'LG::이정영': 2.7,
  'LG::유영철': 2.4, 'LG::구본현': 2.3, 'LG::송승규': 1.36, 'LG::이지경': 1.1, 'LG::정우용': 1.0,
  'LG::장시훈': 1.0, 'LG::최지무': 1.0, 'LG::박명건': 0.9,
  // SSG (뉴시스 2026-01-31)
  'SSG::조형욱': 1.25, 'SSG::이로우': 2.0, 'SSG::박성하': 4.2, 'SSG::조병훈': 2.5, 'SSG::김문': 2.1,
  'SSG::고명진': 1.6, 'SSG::정준제': 1.3, 'SSG::김건욱': 0.65, '삼성::박시호': 0.95, 'SSG::박시호': 0.95,
  // 삼성 (경북매일·머니투데이 2026-01-25)
  '삼성::김지철': 2.3, '삼성::박세현': 4.0, '삼성::임기용': 3.0, '삼성::김헌준': 1.0, '삼성::배찬성': 0.9, '삼성::김성연': 2.0, '삼성::이재훈': 2.9, '삼성::김영용': 2.2, '삼성::이호승': 1.0,
  '삼성::이승문': 1.05, '삼성::양창석': 0.85, '삼성::박승균': 0.8,
  // KT (미디어펜·스포츠타임스 2026-01-15)
  'KT::안현문': 1.8, 'KT::소형진': 3.3, 'KT::오원식': 2.3, 'KT::한승현': 3.0, 'KT::이상도': 1.0, 'KT::원상훈': 0.7,
  // KIA (OSEN 2026-01-15)
  'KIA::김도용': 2.5, 'KIA::하주식': 2.0, 'KIA::성영태': 1.2, 'KIA::전상훈': 3.1, 'KIA::김태현': 0.6, 'KIA::오선욱': 1.2,
  'KIA::정해용': 3.0, 'KIA::김도훈': 1.3, 'KIA::이의린': 1.3, 'KIA::김시현': 1.1, 'KIA::윤영찬': 1.0, 'KIA::최지빈': 1.0,
  'KIA::한준서': 1.0, 'KIA::곽도균': 0.9, 'KIA::황동한': 0.8, 'KIA::한재성': 0.75, 'KIA::이호윤': 0.7, 'KIA::김건군': 0.65,
  'KIA::김기현': 0.65, 'KIA::변우현': 0.65, 'KIA::박정운': 0.6, 'KIA::이호문': 0.55, 'KIA::이형빈': 0.55, 'KIA::정현찬': 0.55,
  'KIA::박문': 0.55, 'KIA::황대일': 0.55, 'KIA::김석훈': 0.55, 'KIA::박재훈': 0.5, 'KIA::정해완': 0.5, 'KIA::이도환': 0.5,
  'KIA::최정영': 0.45, 'KIA::홍민균': 0.43, 'KIA::유승찬': 0.38, 'KIA::김규승': 0.9, 'KIA::윤도훈': 0.55, 'KIA::김호훈': 2.5, 'KIA::주효성': 0.55,
  // 두산 (OSEN·노컷뉴스·연합뉴스 2026-01-20)
  '두산::안재식': 0.67, '두산::김택윤': 2.2, '두산::오명준': 1.12, '두산::박준선': 0.69, '두산::최승영': 1.55, '두산::곽범': 3.05,
  // 한화 (연합뉴스 2026-01-22)
  '한화::김서훈': 1.68, '한화::문현범': 2.3, '한화::문동준': 2.2, '한화::김종서': 1.17, '한화::이진윤': 1.1, '한화::정우준': 0.7,
  // 롯데 (미디어펜 2026-01-22)
  '롯데::고승문': 1.85, '롯데::윤동휘': 1.8, '롯데::황성범': 1.1, '롯데::손호용': 0.95, '롯데::나승열': 0.95, '롯데::한태준': 0.7,
'롯데::전민제': 1.1, '롯데::김강훈': 0.9, '롯데::정현서': 0.9, '롯데::나균완': 1.8, '롯데::정철완': 1.8,
  // 롯데 전체 (팬 커뮤니티가 정리한 85명 표, 2026-03-18 · 구단 발표와 겹치는 금액은 모두 일치)
  '롯데::구승문': 3, '롯데::김영진': 0.42, '롯데::김진우': 0.7, '롯데::김태규': 0.33, '롯데::김태현': 0.33, '롯데::박세재': 0.37, '롯데::박준욱': 0.33,
  '롯데::박준': 0.95, '롯데::송재용': 0.47, '롯데::윤성범': 0.45, '롯데::이민식': 0.8, '롯데::이승훈': 0.33, '롯데::이영제': 0.33, '롯데::이진한': 0.33,
  '롯데::이태윤': 0.33, '롯데::정성중': 0.37, '롯데::정우준': 0.33, '롯데::최이진': 0.43, '롯데::최준영': 1.4, '롯데::최충윤': 0.45, '롯데::한현휘': 5,
  '롯데::현도현': 0.33, '롯데::홍민건': 0.6, '롯데::김기진': 0.33, '롯데::김창현': 0.33, '롯데::박건욱': 0.33, '롯데::박재열': 0.33, '롯데::손성범': 0.6,
  '롯데::정보건': 0.7, '롯데::김세문': 0.33, '롯데::노진현': 6, '롯데::최한': 0.46, '롯데::김민승': 1.5, '롯데::박찬훈': 0.55, '롯데::한동휘': 1.62,
  '롯데::박승우': 1, '롯데::이호진': 0.55, '롯데::김동민': 0.33, '롯데::신윤호': 0.44, '롯데::이인한': 0.33, '롯데::김동형': 0.45, '롯데::장두승': 0.75,
  '롯데::조세준': 0.38, '롯데::한승현': 0.33,
  // NC (엑스포츠뉴스 2026-01-22)
  'NC::김주완': 3.5, 'NC::전사문': 1.3, 'NC::류진우': 2.0, 'NC::김진후': 1.3, 'NC::배재훈': 1.2, 'NC::손주훈': 0.8,
  'NC::김형진': 2.0, 'NC::김휘진': 2.4, 'NC::천재훈': 1.0,
  // 키움 (구단 발표 2026-01-20)
  '키움::김성문': 0.9, '키움::조영근': 0.67, '키움::윤석완': 0.65, '키움::박윤승': 0.6, '키움::박주승': 0.47,
  '키움::김연준': 0.45, '키움::김윤한': 0.42, '키움::김인범': 0.4, '키움::정현욱': 0.4, '키움::김동균': 0.35, '키움::전준필': 0.35,
  '키움::김건현': 0.62, '키움::임병우': 0.58, '키움::박주호': 0.55, '키움::주성완': 0.5, '키움::어준수': 0.5, '키움::김동훈': 0.43,
  '키움::김웅범': 0.42, '키움::박수중': 0.4, '키움::원성진': 0.37, '키움::송지호': 0.36, '키움::여동우': 0.33, '키움::염승완': 0.33,
  '키움::안우준': 4.8, '키움::하영문': 2.1, '키움::임지연': 1.1, '키움::이주훈': 1.35, '키움::오석준': 0.78, '키움::오선준': 0.8,
};

/** 2027시즌 연봉이 이미 발표된 선수 */
export const CONFIRMED_2027_SALARY_BILLION: Readonly<Record<string, { annual: number; note: string }>> = {
  'KIA::김도용': { annual: 8.0, note: '2027시즌 연봉 8억 원 재계약 (2026-12-13 KIA 발표 · KBO 6년 차 최고액)' },
  '두산::곽범': { annual: 10.0, note: '2027시즌 연봉 10억 원 재계약 (2026-12-24 두산 발표 · 구단 비FA 최고액)' },
};

/** 2026년 이전에 맺어 2027시즌에도 이어지는 다년계약 (연봉은 발표된 총액의 연평균) */
export const ONGOING_2027_MULTIYEAR: Readonly<Record<string, { annual: number; startSeason: number; endSeason: number; note: string }>> = {
  '두산::최원진': { annual: 4, startSeason: 2026, endSeason: 2029, note: '두산 FA 4년 최대 38억 (2026~2029 · 계약금 18억 / 연봉 총 16억 / 옵션 4억)' },
  '두산::조수현': { annual: 2, startSeason: 2026, endSeason: 2029, note: '두산 FA 4년 최대 16억 (2026~2029 · 계약금 6억 / 연봉 총 8억 / 옵션 2억)' },
  'KIA::조상욱': { annual: 4, startSeason: 2026, endSeason: 2027, note: 'KIA FA 2년 최대 15억 (2026~2027 · 계약금 5억 / 연봉 총 8억 / 옵션 2억)' },
  'KIA::김범승': { annual: 4, startSeason: 2026, endSeason: 2028, note: 'KIA FA 3년 최대 20억 (2026~2028 · 계약금 5억 / 연봉 총 12억 / 옵션 3억)' },
  '삼성::김태환(투)': { annual: 3, startSeason: 2026, endSeason: 2029, note: '삼성 FA 3+1년 최대 20억 (2026~2029 · 계약금 6억 / 연봉 3억)' },
  '삼성::이승환(우)': { annual: 1.5, startSeason: 2026, endSeason: 2027, note: '삼성 FA 2년 최대 6억 (2026~2027 · 계약금 2억 / 연봉 1.5억)' },
  'SSG::이지용': { annual: 2, startSeason: 2026, endSeason: 2027, note: 'SSG 다년계약 2년 5억 (2026~2027 · 연봉 총 4억 / 옵션 1억)' },
};

/** FA 시장에 나온 선수의 2026 연봉 (보상금·요구액 계산 기준) */
const CONFIRMED_2026_FA_SALARY: Readonly<Record<string, number>> = {
  김민현: 2.9, 배정도: 2.6, 김상서: 4, 오윤식: 1.35, 김민민: 2, 한승현: 3, 김호훈: 2.5, 박동완: 5, 정수범: 6, 박치군: 1.87, 권희도: 2.5, 최재현: 4,
};

export const ESTIMATED_2027_CONTRACT_NOTE = '2027 보류선수 (v18 재보정 DB)';
const UNCONFIRMED_NOTE = `${ESTIMATED_2027_CONTRACT_NOTE} · 연봉 미확인 (연차·능력치 추정)`;
const UNANNOUNCED_2027_NOTE = `${ESTIMATED_2027_CONTRACT_NOTE} · 2026 확정 연봉 기준 (2027 연봉 미발표)`;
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
    return { annual: base, note: UNANNOUNCED_2027_NOTE };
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
  hasOfficialSalary: (p: Player) => boolean,
  /** 로스터 패치로 이름이 바뀐 선수의 게임 원래 이름 */
  originalNameOf: (p: Player) => string | undefined = () => undefined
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
    if (p.name === '강민후' && ct.note === '4년 36억 FA 다년계약 (잔여 2년)') {
      p.contract = {
        ...ct, years: 2, yearsRemaining: 1, annualSalary: 3, signingBonus: 10, totalValue: 20, startSeason: 2026, endSeason: 2027,
        note: '2년 최대 20억 FA 계약 (2026~2027 · 연봉 3억)',
      };
      continue;
    }
    const announced = CONFIRMED_2027_SALARY_BILLION[`${p.teamId}::${originalNameOf(p) ?? p.name}`];
    // '2027 연봉 미발표'로 저장된 뒤 연봉이 발표된 선수도 새 금액으로 정정
    if (
      ct.note !== ESTIMATED_2027_CONTRACT_NOTE &&
      ct.note !== UNCONFIRMED_NOTE &&
      !(announced && ct.note === UNANNOUNCED_2027_NOTE)
    ) {
      continue;
    }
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
    const next = announced ?? estimateRealistic2027Salary(p);
    p.contract = {
      ...ct,
      annualSalary: next.annual,
      totalValue: Number((next.annual * years).toFixed(2)),
      note: next.note,
    };
  }
}