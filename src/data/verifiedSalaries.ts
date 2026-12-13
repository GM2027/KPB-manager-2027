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
  '삼성::김지찬': 2.3, '삼성::박세혁': 4.0, '삼성::임기영': 3.0, '삼성::김헌곤': 1.0, '삼성::배찬승': 0.9, '삼성::김성윤': 2.0, '삼성::이재현': 2.9, '삼성::김영웅': 2.2, '삼성::이호성': 1.0,
  '삼성::이승민': 1.05, '삼성::양창섭': 0.85, '삼성::박승규': 0.8,
  // KT (미디어펜·스포츠타임스 2026-01-15)
  'KT::안현민': 1.8, 'KT::소형준': 3.3, 'KT::오원석': 2.3, 'KT::한승혁': 3.0, 'KT::이상동': 1.0, 'KT::원상현': 0.7,
  // KIA (OSEN 2026-01-15)
  'KIA::김도영': 2.5, 'KIA::하주석': 2.0, 'KIA::성영탁': 1.2, 'KIA::전상현': 3.1, 'KIA::김태형': 0.6, 'KIA::오선우': 1.2,
  'KIA::정해영': 3.0, 'KIA::김도현': 1.3, 'KIA::이의리': 1.3, 'KIA::김시훈': 1.1, 'KIA::윤영철': 1.0, 'KIA::최지민': 1.0,
  'KIA::한준수': 1.0, 'KIA::곽도규': 0.9, 'KIA::황동하': 0.8, 'KIA::한재승': 0.75, 'KIA::이호연': 0.7, 'KIA::김건국': 0.65,
  'KIA::김기훈': 0.65, 'KIA::변우혁': 0.65, 'KIA::박정우': 0.6, 'KIA::이호민': 0.55, 'KIA::이형범': 0.55, 'KIA::정현창': 0.55,
  'KIA::박민': 0.55, 'KIA::황대인': 0.55, 'KIA::김석환': 0.55, 'KIA::박재현': 0.5, 'KIA::정해원': 0.5, 'KIA::이도현': 0.5,
  'KIA::최정용': 0.45, 'KIA::홍민규': 0.43, 'KIA::유승철': 0.38, 'KIA::김규성': 0.9, 'KIA::윤도현': 0.55, 'KIA::김호령': 2.5, 'KIA::주효상': 0.55,
  // 두산 (OSEN·노컷뉴스·연합뉴스 2026-01-20)
  '두산::안재석': 0.67, '두산::김택연': 2.2, '두산::오명진': 1.12, '두산::박준순': 0.69, '두산::최승용': 1.55, '두산::곽빈': 3.05,
  // 한화 (연합뉴스 2026-01-22)
  '한화::김서현': 1.68, '한화::문현빈': 2.3, '한화::문동주': 2.2, '한화::김종수': 1.17, '한화::이진영': 1.1, '한화::정우주': 0.7,
  // 롯데 (미디어펜 2026-01-22)
  '롯데::고승민': 1.85, '롯데::윤동희': 1.8, '롯데::황성빈': 1.1, '롯데::손호영': 0.95, '롯데::나승엽': 0.95, '롯데::한태양': 0.7,
'롯데::전민재': 1.1, '롯데::김강현': 0.9, '롯데::정현수': 0.9, '롯데::나균안': 1.8, '롯데::정철원': 1.8,
  // 롯데 전체 (팬 커뮤니티가 정리한 85명 표, 2026-03-18 · 구단 발표와 겹치는 금액은 모두 일치)
  '롯데::구승민': 3, '롯데::김영준': 0.42, '롯데::김진욱': 0.7, '롯데::김태균': 0.33, '롯데::김태현': 0.33, '롯데::박세진': 0.37, '롯데::박준우': 0.33,
  '롯데::박진': 0.95, '롯데::송재영': 0.47, '롯데::윤성빈': 0.45, '롯데::이민석': 0.8, '롯데::이승헌': 0.33, '롯데::이영재': 0.33, '롯데::이진하': 0.33,
  '롯데::이태연': 0.33, '롯데::정성종': 0.37, '롯데::정우준': 0.33, '롯데::최이준': 0.43, '롯데::최준용': 1.4, '롯데::최충연': 0.45, '롯데::한현희': 5,
  '롯데::현도훈': 0.33, '롯데::홍민기': 0.6, '롯데::김기준': 0.33, '롯데::김창훈': 0.33, '롯데::박건우': 0.33, '롯데::박재엽': 0.33, '롯데::손성빈': 0.6,
  '롯데::정보근': 0.7, '롯데::김세민': 0.33, '롯데::노진혁': 6, '롯데::최항': 0.46, '롯데::김민성': 1.5, '롯데::박찬형': 0.55, '롯데::한동희': 1.62,
  '롯데::박승욱': 1, '롯데::이호준': 0.55, '롯데::김동현': 0.33, '롯데::신윤후': 0.44, '롯데::이인한': 0.33, '롯데::김동혁': 0.45, '롯데::장두성': 0.75,
  '롯데::조세진': 0.38, '롯데::한승현': 0.33,
  // NC (엑스포츠뉴스 2026-01-22)
  'NC::김주원': 3.5, 'NC::전사민': 1.3, 'NC::류진욱': 2.0, 'NC::김진호': 1.3, 'NC::배재환': 1.2, 'NC::손주환': 0.8,
  'NC::김형준': 2.0, 'NC::김휘집': 2.4, 'NC::천재환': 1.0,
  // 키움 (구단 발표 2026-01-20)
  '키움::김성민': 0.9, '키움::조영건': 0.67, '키움::윤석원': 0.65, '키움::박윤성': 0.6, '키움::박주성': 0.47,
  '키움::김연주': 0.45, '키움::김윤하': 0.42, '키움::김인범': 0.4, '키움::정현우': 0.4, '키움::김동규': 0.35, '키움::전준표': 0.35,
  '키움::김건희': 0.62, '키움::임병욱': 0.58, '키움::박주홍': 0.55, '키움::주성원': 0.5, '키움::어준서': 0.5, '키움::김동헌': 0.43,
  '키움::김웅빈': 0.42, '키움::박수종': 0.4, '키움::원성준': 0.37, '키움::송지후': 0.36, '키움::여동욱': 0.33, '키움::염승원': 0.33,
  '키움::안우진': 4.8, '키움::하영민': 2.1, '키움::임지열': 1.1, '키움::이주형': 1.35, '키움::오석주': 0.78, '키움::오선진': 0.8,
};

/** 2027시즌 연봉이 이미 발표된 선수 */
export const CONFIRMED_2027_SALARY_BILLION: Readonly<Record<string, { annual: number; note: string }>> = {
  'KIA::김도영': { annual: 8.0, note: '2027시즌 연봉 8억 원 재계약 (2026-12-13 KIA 발표 · KBO 6년 차 최고액)' },
};

/** 2026년 이전에 맺어 2027시즌에도 이어지는 다년계약 (연봉은 발표된 총액의 연평균) */
export const ONGOING_2027_MULTIYEAR: Readonly<Record<string, { annual: number; startSeason: number; endSeason: number; note: string }>> = {
  '두산::최원준': { annual: 4, startSeason: 2026, endSeason: 2029, note: '두산 FA 4년 최대 38억 (2026~2029 · 계약금 18억 / 연봉 총 16억 / 옵션 4억)' },
  '두산::조수행': { annual: 2, startSeason: 2026, endSeason: 2029, note: '두산 FA 4년 최대 16억 (2026~2029 · 계약금 6억 / 연봉 총 8억 / 옵션 2억)' },
  'KIA::조상우': { annual: 4, startSeason: 2026, endSeason: 2027, note: 'KIA FA 2년 최대 15억 (2026~2027 · 계약금 5억 / 연봉 총 8억 / 옵션 2억)' },
  'KIA::김범수': { annual: 4, startSeason: 2026, endSeason: 2028, note: 'KIA FA 3년 최대 20억 (2026~2028 · 계약금 5억 / 연봉 총 12억 / 옵션 3억)' },
  '삼성::김태훈(투)': { annual: 3, startSeason: 2026, endSeason: 2029, note: '삼성 FA 3+1년 최대 20억 (2026~2029 · 계약금 6억 / 연봉 3억)' },
  '삼성::이승현(우)': { annual: 1.5, startSeason: 2026, endSeason: 2027, note: '삼성 FA 2년 최대 6억 (2026~2027 · 계약금 2억 / 연봉 1.5억)' },
  'SSG::이지영': { annual: 2, startSeason: 2026, endSeason: 2027, note: 'SSG 다년계약 2년 5억 (2026~2027 · 연봉 총 4억 / 옵션 1억)' },
};

/** FA 시장에 나온 선수의 2026 연봉 (보상금·요구액 계산 기준) */
const CONFIRMED_2026_FA_SALARY: Readonly<Record<string, number>> = {
  김민혁: 2.9, 배정대: 2.6, 김상수: 4, 오윤석: 1.35, 김민수: 2, 한승혁: 3, 김호령: 2.5, 박동원: 5, 정수빈: 6, 박치국: 1.87, 권희동: 2.5, 최재훈: 4,
};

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
    if (p.name === '강민호' && ct.note === '4년 36억 FA 다년계약 (잔여 2년)') {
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