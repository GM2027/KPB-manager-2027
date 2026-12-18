import { CareerSave, Player } from '../types/kbo';

/**
 * 언론·구단 발표로 확인된 국내 선수 2026시즌 연봉 (억 원, 조사일 2026-12-14)
 * 키는 `구단::이름`. 확인하지 못한 선수는 넣지 않습니다.
 * (v18 DB에 확정 연봉이 이미 들어 있는 선수는 DB 값이 우선)
 */
export const CONFIRMED_2026_SALARY_BILLION: Readonly<Record<string, number>> = {
  // LG (구단 보도자료: 주요 선수 15명 연봉 계약 현황)
  'LG::이은혁': 4.8, 'LG::손호철': 3.8, 'LG::송나혁': 2.9, 'LG::이동기': 2.8, 'LG::남태완': 2.7,
  'LG::지효운': 2.4, 'LG::고형석': 2.3, 'LG::민찬기': 1.36, 'LG::김범겸': 1.1, 'LG::배호혁': 1.0,
  'LG::백경원': 1.0, 'LG::김민오': 1.0, 'LG::윤승우': 0.9,
  // SSG (뉴시스 2026-01-31)
  'SSG::최동오': 1.25, 'SSG::강시오': 2.0, 'SSG::이나빈': 4.2, 'SSG::이휘현': 2.5, 'SSG::최한': 2.1,
  'SSG::한준식': 1.6, 'SSG::김윤규': 1.3, 'SSG::이훈성': 0.65, '삼성::강인건': 0.95, 'SSG::강인건': 0.95,
  // 삼성 (경북매일·머니투데이 2026-01-25)
  '삼성::박성석': 2.3, '삼성::김은오': 4.0, '삼성::안강민': 3.0, '삼성::이건우': 1.0, '삼성::김윤영': 0.9, '삼성::정태윤': 2.0, '삼성::조겸교': 2.9, '삼성::김서호': 2.2, '삼성::이한찬': 1.0,
  '삼성::김주한': 1.05, '삼성::오상민': 0.85, '삼성::강솔수': 0.8,
  // KT (미디어펜·스포츠타임스 2026-01-15)
  'KT::박강완': 1.8, 'KT::최솔태': 3.3, 'KT::권결오': 2.3, 'KT::전영환': 3.0, 'KT::최종겸': 1.0, 'KT::유태재': 0.7,
  // KIA (OSEN 2026-01-15)
  'KIA::김결빈': 2.5, 'KIA::강종교': 2.0, 'KIA::황휘웅': 1.2, 'KIA::박경교': 3.1, 'KIA::정강규': 0.6, 'KIA::전휘결': 1.2,
  'KIA::최유기': 3.0, 'KIA::홍하열': 1.3, 'KIA::박은하': 1.3, 'KIA::백윤규': 1.1, 'KIA::손현오': 1.0, 'KIA::손은운': 1.0,
  'KIA::이수후': 1.0, 'KIA::박종웅': 0.9, 'KIA::박상석': 0.8, 'KIA::최준락': 0.75, 'KIA::김수기': 0.7, 'KIA::강철식': 0.65,
  'KIA::노은민': 0.65, 'KIA::이태훈': 0.65, 'KIA::김준윤': 0.6, 'KIA::정휘규': 0.55, 'KIA::박동겸': 0.55, 'KIA::김종서': 0.55,
  'KIA::박태': 0.55, 'KIA::김한서': 0.55, 'KIA::장기한': 0.55, 'KIA::조훈수': 0.5, 'KIA::윤수서': 0.5, 'KIA::김동기': 0.5,
  'KIA::한도우': 0.45, 'KIA::고로후': 0.43, 'KIA::정철교': 0.38, 'KIA::황예운': 0.9, 'KIA::강인현': 0.55, 'KIA::조담기': 2.5, 'KIA::정은락': 0.55,
  // 두산 (OSEN·노컷뉴스·연합뉴스 2026-01-20)
  '두산::김혁수': 0.67, '두산::문범건': 2.2, '두산::허세근': 1.12, '두산::장상석': 0.69, '두산::성경종': 1.55, '두산::최솔': 3.05,
  // 한화 (연합뉴스 2026-01-22)
  '한화::김태하': 1.68, '한화::양겸종': 2.3, '한화::이준운': 2.2, '한화::임시준': 1.17, '한화::이호규': 1.1, '한화::이은서': 0.7,
  // 롯데 (미디어펜 2026-01-22)
  '롯데::장강열': 1.85, '롯데::최하찬': 1.8, '롯데::권인범': 1.1, '롯데::정시영': 0.95, '롯데::전경엽': 0.95, '롯데::이선범': 0.7,
'롯데::김태우': 1.1, '롯데::김범열': 0.9, '롯데::윤민철': 0.9, '롯데::박세교': 1.8, '롯데::최로찬': 1.8,
  // 롯데 전체 (팬 커뮤니티가 정리한 85명 표, 2026-03-18 · 구단 발표와 겹치는 금액은 모두 일치)
  '롯데::김세환': 3, '롯데::전휘열': 0.42, '롯데::이기빈': 0.7, '롯데::김선하': 0.33, '롯데::김태현': 0.33, '롯데::김훈범': 0.37, '롯데::이용혁': 0.33,
  '롯데::염도빈': 0.95, '롯데::이나철': 0.47, '롯데::방용근': 0.45, '롯데::황나기': 0.8, '롯데::박주건': 0.33, '롯데::차호엽': 0.33, '롯데::김상후': 0.33,
  '롯데::손강성': 0.33, '롯데::김경민': 0.37, '롯데::정우준': 0.33, '롯데::박세락': 0.43, '롯데::윤준철': 1.4, '롯데::구기하': 0.45, '롯데::김다서': 5,
  '롯데::허하윤': 0.33, '롯데::김휘태': 0.6, '롯데::이종호': 0.33, '롯데::정성서': 0.33, '롯데::심규완': 0.33, '롯데::김승락': 0.33, '롯데::이재겸': 0.6,
  '롯데::김주철': 0.7, '롯데::김성형': 0.33, '롯데::서훈율': 6, '롯데::박건': 0.46, '롯데::김결후': 1.5, '롯데::김준혁': 0.55, '롯데::김효환': 1.62,
  '롯데::홍형근': 1, '롯데::유시락': 0.55, '롯데::오도우': 0.33, '롯데::정시성': 0.44, '롯데::이인한': 0.33, '롯데::양서율': 0.45, '롯데::박종빈': 0.75,
  '롯데::노호환': 0.38, '롯데::한승현': 0.33,
  // NC (엑스포츠뉴스 2026-01-22)
  'NC::박진서': 3.5, 'NC::홍민후': 1.3, 'NC::엄재후': 2.0, 'NC::최건후': 1.3, 'NC::양건교': 1.2, 'NC::김도식': 0.8,
  'NC::김승겸': 2.0, 'NC::윤진혁': 2.4, 'NC::한영윤': 1.0,
  // 키움 (구단 발표 2026-01-20)
  '키움::홍호엽': 0.9, '키움::정로재': 0.67, '키움::신효락': 0.65, '키움::권정철': 0.6, '키움::한건형': 0.47,
  '키움::송하오': 0.45, '키움::유범웅': 0.42, '키움::김인범': 0.4, '키움::정용민': 0.4, '키움::박휘우': 0.35, '키움::정석한': 0.35,
  '키움::조도교': 0.62, '키움::박율철': 0.58, '키움::오로윤': 0.55, '키움::윤찬호': 0.5, '키움::허지범': 0.5, '키움::이원빈': 0.43,
  '키움::김석겸': 0.42, '키움::정하섭': 0.4, '키움::양인식': 0.37, '키움::석인엽': 0.36, '키움::김결철': 0.33, '키움::권현형': 0.33,
  '키움::김결재': 4.8, '키움::서은혁': 2.1, '키움::최윤수': 1.1, '키움::김진엽': 1.35, '키움::박철완': 0.78, '키움::김인찬': 0.8,
};

/** 2027시즌 연봉이 이미 발표된 선수 */
export const CONFIRMED_2027_SALARY_BILLION: Readonly<Record<string, { annual: number; note: string }>> = {
  'KIA::김결빈': { annual: 8.0, note: '2027시즌 연봉 8억 원 재계약 (2026-12-13 KIA 발표 · KBO 6년 차 최고액)' },
};

/** 2026년 이전에 맺어 2027시즌에도 이어지는 다년계약 (연봉은 발표된 총액의 연평균) */
export const ONGOING_2027_MULTIYEAR: Readonly<Record<string, { annual: number; startSeason: number; endSeason: number; note: string }>> = {
  '두산::이휘진': { annual: 4, startSeason: 2026, endSeason: 2029, note: '두산 FA 4년 최대 38억 (2026~2029 · 계약금 18억 / 연봉 총 16억 / 옵션 4억)' },
  '두산::정지현': { annual: 2, startSeason: 2026, endSeason: 2029, note: '두산 FA 4년 최대 16억 (2026~2029 · 계약금 6억 / 연봉 총 8억 / 옵션 2억)' },
  'KIA::이원하': { annual: 4, startSeason: 2026, endSeason: 2027, note: 'KIA FA 2년 최대 15억 (2026~2027 · 계약금 5억 / 연봉 총 8억 / 옵션 2억)' },
  'KIA::김겸엽': { annual: 4, startSeason: 2026, endSeason: 2028, note: 'KIA FA 3년 최대 20억 (2026~2028 · 계약금 5억 / 연봉 총 12억 / 옵션 3억)' },
  '삼성::김정훈(투)': { annual: 3, startSeason: 2026, endSeason: 2029, note: '삼성 FA 3+1년 최대 20억 (2026~2029 · 계약금 6억 / 연봉 3억)' },
  '삼성::김호규(우)': { annual: 1.5, startSeason: 2026, endSeason: 2027, note: '삼성 FA 2년 최대 6억 (2026~2027 · 계약금 2억 / 연봉 1.5억)' },
  'SSG::이훈운': { annual: 2, startSeason: 2026, endSeason: 2027, note: 'SSG 다년계약 2년 5억 (2026~2027 · 연봉 총 4억 / 옵션 1억)' },
};

/** FA 시장에 나온 선수의 2026 연봉 (보상금·요구액 계산 기준) */
const CONFIRMED_2026_FA_SALARY: Readonly<Record<string, number>> = {
  신기수: 2.9, 성호오: 2.6, 이세환: 4, 이은엽: 1.35, 서영철: 2, 전영환: 3, 조담기: 2.5, 서현찬: 5, 정훈식: 6, 이영서: 1.87, 권수오: 2.5, 주호근: 4,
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
    if (p.name === '김호혁' && ct.note === '4년 36억 FA 다년계약 (잔여 2년)') {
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