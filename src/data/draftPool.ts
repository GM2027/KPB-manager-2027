import { calculateKoreanFullAge, generateVirtualBirthDate } from '../engine/ageEngine';
import { convertAmateurAbilityToProEntry, evaluateUnifiedRookieDraftRatings } from '../engine/ratingEvaluationEngine';
import { SeededRng } from '../engine/rng';
import { DraftCandidate, DraftPickSlot, DraftState, Position, TeamId } from '../types/kbo';
import { resolveCandidateHandedness } from '../utils/handedness';
import { DRAFT_ORDER_2026, INITIAL_VIRTUAL_DRAFT_ORDER_2028 } from './kboTeams';

/** 신인 드래프트 기수당 극희귀 투타겸업(이도류) 신인 등장 확률 (6% — 평균 약 16~17시즌당 1명, 기수당 최대 1명) */
export const DRAFT_TWO_WAY_CLASS_PROBABILITY = 0.06;

export interface ConfirmedHanwhaRookieRaw {
  pickNotation: string;
  round: number;
  pickInRound: number;
  draftId: number;
  name: string;
  age: number;
  originType: '고졸' | '대학' | '독립리그';
  school: string;
  role: '투수' | '타자';
  position: Position;
  ability: number;
  potential: number;
  signingBonusBillion: number;
  amateurSummary: string;
}

// 마스터 v4.58 확정 한화 신인 11명 (ID, 학교, 나이, 능력, 잠재, 계약금 절대 불변)
export const CONFIRMED_HANWHA_ROOKIES: ConfirmedHanwhaRookieRaw[] = [
  {
    pickNotation: '1R 9순위',
    round: 1,
    pickInRound: 9,
    draftId: 6,
    name: '김우준',
    age: 19,
    originType: '고졸',
    school: '서울고',
    role: '투수',
    position: 'SP',
    ability: 56,
    potential: 91,
    signingBonusBillion: 3.2,
    amateurSummary: '18경기 8승3패 ERA 2.18, 72.1IP 91K, 최고 148km/h (가상 기록)',
  },
  {
    pickNotation: '2R 9순위',
    round: 2,
    pickInRound: 9,
    draftId: 19,
    name: '이재완',
    age: 19,
    originType: '고졸',
    school: '경북고',
    role: '투수',
    position: 'RP',
    ability: 53,
    potential: 86,
    signingBonusBillion: 2.0,
    amateurSummary: '21경기 3승2패 5SV 4HLD ERA 2.76, 29.1IP 39K 12BB WHIP 1.23, 최고 146km/h (가상 기록)',
  },
  {
    pickNotation: '3R 9순위',
    round: 3,
    pickInRound: 9,
    draftId: 69,
    name: '조재완',
    age: 19,
    originType: '고졸',
    school: '장충고',
    role: '타자',
    position: 'CF',
    ability: 47,
    potential: 88,
    signingBonusBillion: 1.5,
    amateurSummary: '30G AVG .321, 35H, 4HR, 24RBI, 19SB, OBP .410 SLG .463 OPS .873 (가상 기록)',
  },
  {
    pickNotation: '4R 9순위',
    round: 4,
    pickInRound: 9,
    draftId: 67,
    name: '조현진',
    age: 19,
    originType: '고졸',
    school: '충암고',
    role: '타자',
    position: 'SS',
    ability: 46,
    potential: 87,
    signingBonusBillion: 1.2,
    amateurSummary: '31G AVG .296, 34H, 3HR, 22RBI, 16SB, OBP .375 SLG .420 OPS .795 (가상 기록)',
  },
  {
    pickNotation: '5R 9순위',
    round: 5,
    pickInRound: 9,
    draftId: 147,
    name: '권현진',
    age: 23,
    originType: '독립리그',
    school: '연천 미라클(독립)',
    role: '타자',
    position: 'LF',
    ability: 40,
    potential: 80,
    signingBonusBillion: 0.6,
    amateurSummary: '43G AVG .281, 44H, 2HR, 26RBI, 15SB, OBP .352 SLG .411 OPS .763 (가상 기록)',
  },
  {
    pickNotation: '6R 9순위',
    round: 6,
    pickInRound: 9,
    draftId: 88,
    name: '장지현',
    age: 19,
    originType: '고졸',
    school: '장충고',
    role: '타자',
    position: '3B',
    ability: 47,
    potential: 85,
    signingBonusBillion: 0.7,
    amateurSummary: '고교 주전 3루수 유망주 (세부 수치 미확인 · 가상 기록)',
  },
  {
    pickNotation: '7R 9순위',
    round: 7,
    pickInRound: 9,
    draftId: 92,
    name: '임시욱',
    age: 23,
    originType: '대학',
    school: '동국대',
    role: '타자',
    position: 'RF',
    ability: 48,
    potential: 83,
    signingBonusBillion: 0.6,
    amateurSummary: '34G AVG .288, 39H, 5HR, 29RBI, 11SB, OBP .366 SLG .451 OPS .817 (가상 기록)',
  },
  {
    pickNotation: '8R 9순위',
    round: 8,
    pickInRound: 9,
    draftId: 129,
    name: '서재완',
    age: 23,
    originType: '대학',
    school: '한양대',
    role: '타자',
    position: '2B',
    ability: 42,
    potential: 81,
    signingBonusBillion: 0.4,
    amateurSummary: '36G AVG .312, 43H, 3HR, 26RBI, 17SB, OBP .398 SLG .421 OPS .819 (가상 기록)',
  },
  {
    pickNotation: '9R 9순위',
    round: 9,
    pickInRound: 9,
    draftId: 59,
    name: '강재완',
    age: 19,
    originType: '고졸',
    school: '경기고',
    role: '타자',
    position: 'C',
    ability: 51,
    potential: 89,
    signingBonusBillion: 0.7,
    amateurSummary: '고교 상위권 포수 유망주 (세부 수치 미확인 · 가상 기록)',
  },
  {
    pickNotation: '10R 9순위',
    round: 10,
    pickInRound: 9,
    draftId: 116,
    name: '오우준',
    age: 23,
    originType: '대학',
    school: '성균관대',
    role: '타자',
    position: '3B',
    ability: 45,
    potential: 81,
    signingBonusBillion: 0.3,
    amateurSummary: '36G AVG .275, 38H, 4HR, 28RBI, 7SB, OBP .356 SLG .433 OPS .789 (가상 기록)',
  },
  {
    pickNotation: '11R 9순위',
    round: 11,
    pickInRound: 9,
    draftId: 135,
    name: '신민제',
    age: 23,
    originType: '대학',
    school: '경희대',
    role: '타자',
    position: '1B',
    ability: 41,
    potential: 81,
    signingBonusBillion: 0.2,
    amateurSummary: '37G AVG .291, 39H, 6HR, 35RBI, 3SB, OBP .370 SLG .474 OPS .844 (가상 기록)',
  },
];

const HIGH_SCHOOLS = [
  '서울고', '경북고', '장충고', '충암고', '경기고', '덕수고', '휘문고', '광주일고',
  '부산고', '북일고', '마산용마고', '유신고', '성남고', '배명고', '인천고', '대구고',
];
const UNIVERSITIES = [
  '동국대', '한양대', '성균관대', '경희대', '연세대', '고려대', '중앙대', '인하대',
  '동의대', '홍익대', '단국대', '건국대',
];
const INDEP_CLUBS = [
  '연천 미라클(독립)', '파주 챌린저스(독립)', '성남 맥파이스(독립)', '수원 파인이그스(독립)', '가평 웨일스(독립)',
];

const DRAFT_SURNAMES = ['김', '이', '박', '정', '최', '조', '강', '윤', '장', '임', '오', '서', '신', '권', '황', '송'];
const DRAFT_GIVEN_FIRST = ['도', '현', '재', '민', '서', '우', '지', '승', '준', '태', '영', '성', '주', '유', '시', '건'];
const DRAFT_GIVEN_SECOND = ['진', '호', '원', '준', '우', '현', '석', '훈', '혁', '빈', '수', '환', '성', '결', '율', '찬'];

// 실제 KBO 신인 드래프트 포지션 비중 반영 (투수 ~50% · 센터라인/포수 우대 · 1루수/코너외야 적정 비중)
const POSITIONS_POOL: { role: '투수' | '타자'; pos: Position }[] = [
  { role: '투수', pos: 'SP' },
  { role: '투수', pos: 'SP' },
  { role: '투수', pos: 'SP' },
  { role: '투수', pos: 'SP' },
  { role: '투수', pos: 'SP' },
  { role: '투수', pos: 'SP' },
  { role: '투수', pos: 'RP' },
  { role: '투수', pos: 'RP' },
  { role: '투수', pos: 'RP' },
  { role: '투수', pos: 'RP' },
  { role: '타자', pos: 'C' },
  { role: '타자', pos: 'C' },
  { role: '타자', pos: 'SS' },
  { role: '타자', pos: 'SS' },
  { role: '타자', pos: 'CF' },
  { role: '타자', pos: 'CF' },
  { role: '타자', pos: '3B' },
  { role: '타자', pos: '2B' },
  { role: '타자', pos: 'LF' },
  { role: '타자', pos: 'RF' },
  { role: '타자', pos: '1B' },
];

export function generate150DraftCandidates(
  seed: number,
  includeConfirmedHanwha = false,
  draftSeason = 2028,
  candidateCount = 150
): DraftCandidate[] {
  const rng = new SeededRng(seed);
  const confirmedById = new Map<number, ConfirmedHanwhaRookieRaw>();
  if (includeConfirmedHanwha) {
    for (const r of CONFIRMED_HANWHA_ROOKIES) {
      confirmedById.set(r.draftId, r);
    }
  }

  const usedNames = new Set<string>([
    ...(includeConfirmedHanwha ? CONFIRMED_HANWHA_ROOKIES.map((r) => r.name) : []),
    // 실존 MLB·해외파 선수와의 가상 신인 동명이인 혼동 방지
    '이정휘',
    '김하승',
    '김혜승',
    '배지훈',
    '장현섭',
    '심준식',
    '엄형철',
    '송성민',
    '박효진',
    '고우식',
  ]);

  const candidates: DraftCandidate[] = [];
  let elite90PotCount = 0;
  const totalCandidates = Math.max(150, candidateCount);
  for (let id = 1; id <= totalCandidates; id++) {
    const fixed = confirmedById.get(id);
    if (fixed) {
      const fixedHand = resolveCandidateHandedness({
        id,
        name: `${fixed.name} (신인)`,
        school: fixed.school,
        role: fixed.role,
        position: fixed.position,
      });
      candidates.push({
        id,
        name: `${fixed.name} (신인)`,
        age: fixed.age,
        originType: fixed.originType,
        school: fixed.school,
        role: fixed.role,
        position: fixed.position,
        throws: fixedHand.throws,
        bats: fixedHand.bats,
        ability: fixed.ability,
        potential: fixed.potential,
        amateurSummary: fixed.amateurSummary,
        draftedBy: '한화',
        pickNotation: fixed.pickNotation,
        signingBonusBillion: fixed.signingBonusBillion,
      });
      continue;
    }

    // 1라운드 상위권에도 즉시전력감 대졸 유망주(예: 4·8·14·20순위권) 현실 배치
    const originType: '고졸' | '대학' | '독립리그' =
      id <= 25
        ? id === 4 || id === 8 || id === 14 || id === 20 || id === 24
          ? '대학'
          : '고졸'
        : id <= 88
        ? '고졸'
        : id <= 132
        ? '대학'
        : '독립리그';

    // 현실적인 신인 나이 다양화: 고졸(18~19), 대학 얼리/졸업(20~24), 독립리그(21~26)
    // 고졸은 반드시 고교 졸업 예정자(만 18~19세)로만 출전, 대학/독립리그는 기존 분포 유지
    const age =
      originType === '고졸'
        ? 19
        : originType === '대학'
        ? rng.next() < 0.25
          ? rng.int(20, 21) // 얼리 드래프트
          : rng.int(22, 24)
        : rng.int(21, 26);

    const school =
      originType === '고졸'
        ? HIGH_SCHOOLS[(id * 3 + rng.int(0, 5)) % HIGH_SCHOOLS.length]
        : originType === '대학'
        ? UNIVERSITIES[(id + rng.int(0, 4)) % UNIVERSITIES.length]
        : INDEP_CLUBS[(id + rng.int(0, 2)) % INDEP_CLUBS.length];

    let baseName = '';
    for (let attempt = 0; attempt < 60; attempt++) {
      const surname = DRAFT_SURNAMES[rng.int(0, DRAFT_SURNAMES.length - 1)];
      const g1 = DRAFT_GIVEN_FIRST[rng.int(0, DRAFT_GIVEN_FIRST.length - 1)];
      const g2 = DRAFT_GIVEN_SECOND[rng.int(0, DRAFT_GIVEN_SECOND.length - 1)];
      // 같은 글자 중복 금지 (예: 김우우, 박준준, 서서진 방지)
      if (g1 === g2 || surname === g1 || surname === g2) continue;
      const candidate = surname + g1 + g2;
      if (!usedNames.has(candidate)) {
        baseName = candidate;
        usedNames.add(candidate);
        break;
      }
    }
    if (!baseName) {
      const fallbackSurnames = ['한', '안', '유', '홍', '문', '양', '배', '백'];
      baseName = `${fallbackSurnames[id % fallbackSurnames.length]}도현`;
    }

    const slot = POSITIONS_POOL[rng.int(0, POSITIONS_POOL.length - 1)];
    // 기존 실제 KBO 선수와 동일한 통합 능력치 평가 엔진(ratingEvaluationEngine) 적용
    const rawRoll = rng.next();
    const tierScore = id <= 12 ? 0.68 + rawRoll * 0.32 : id <= 35 ? 0.35 + rawRoll * 0.45 : rawRoll * 0.68;
    const isSuperRareElite =
      id <= 3 && elite90PotCount < 1 && rng.next() < 0.16;
    if (isSuperRareElite) elite90PotCount += 1;
    const unifiedRookie = evaluateUnifiedRookieDraftRatings({
      originType,
      tierScore,
      rankIndex: id,
      isSuperRareElite,
      jitter: rng.next(),
    });
    const ability = unifiedRookie.ability;
    const potential = unifiedRookie.potential;

    // 스카우트 등급·계약금은 아마추어 기량 기준 유지 (입단 OVR 환산으로 계약금 분포가 바뀌지 않도록)
    const composite = potential * 0.68 + unifiedRookie.amateurAbility * 0.32;
    const scoutGrade: DraftCandidate['scoutGrade'] =
      composite >= 72.5
        ? 'S'
        : composite >= 68
        ? 'A+'
        : composite >= 64
        ? 'A'
        : composite >= 60
        ? 'B+'
        : composite >= 56
        ? 'B'
        : 'C';

    const scoutTag =
      scoutGrade === 'S'
        ? slot.role === '투수'
          ? '초특급 에이스감'
          : '초특급 5툴 거포'
        : unifiedRookie.amateurAbility >= 57
        ? '1군 즉시전력감'
        : potential >= 88
        ? '최상위 잠재력'
        : slot.role === '투수'
        ? slot.pos === 'SP'
          ? '선발 육성형'
          : '강속구 불펜감'
        : ['C', 'SS', 'CF'].includes(slot.pos)
        ? '센터라인 핵심'
        : '공수 밸런스형';

    // 현실적인 KBO 계약금 분포 (0.2억 ~ 5.2억 원)
    let bonusRaw = 0.2;
    if (scoutGrade === 'S') bonusRaw = 3.2 + rng.next() * 2.0; // 3.2 ~ 5.2억
    else if (scoutGrade === 'A+') bonusRaw = 1.8 + rng.next() * 1.4; // 1.8 ~ 3.2억
    else if (scoutGrade === 'A') bonusRaw = 1.0 + rng.next() * 0.9; // 1.0 ~ 1.9억
    else if (scoutGrade === 'B+') bonusRaw = 0.6 + rng.next() * 0.5; // 0.6 ~ 1.1억
    else if (scoutGrade === 'B') bonusRaw = 0.3 + rng.next() * 0.4; // 0.3 ~ 0.7억
    else bonusRaw = 0.2 + rng.next() * 0.2; // 0.2 ~ 0.4억
    const bonus = Number(bonusRaw.toFixed(1));

    const amateurSummary =
      slot.role === '투수'
        ? `[가상 신인] ${rng.int(12, 24)}G ERA ${(1.75 + (1 - tierScore) * 2.6).toFixed(2)}, ${rng.int(30, 78)}IP, 최고 ${rng.int(143, 155)}km/h`
        : `[가상 신인] ${rng.int(24, 40)}G AVG .${rng.int(268, 385)}, ${rng.int(1, 11)}HR, ${rng.int(12, 38)}RBI`;

    // Scouting uncertainty: top 10 candidates are well-scouted ('보통'), rank 11+ have wider fog-of-war ('미확인')
    const scoutAccuracy: DraftCandidate['scoutAccuracy'] = id <= 10 ? '보통' : '미확인';
    const errRange = id <= 10 ? 3 : id <= 30 ? 8 : 11;
    const scoutedAbility = Math.max(32, Math.min(74, ability + rng.int(-errRange, errRange)));
    const scoutedPotential = Math.max(
      scoutedAbility + 5,
      Math.min(96, potential + rng.int(-errRange, errRange))
    );
    const pitcherDraftTraits = [
      '위기관리 강심장',
      '성장 가속형',
      '철완 내구성',
      '빠른 1군 적응',
      '구위 급상승형',
      '제구 안정형',
      '안정적 워크에식',
    ];
    const batterDraftTraits = [
      '클러치 강심장',
      '성장 가속형',
      '강철 체력',
      '빠른 1군 적응',
      '대형 거포 잠재',
      '정교한 컨택형',
      '안정적 워크에식',
    ];
    const roleHiddenTraits = slot.role === '투수' ? pitcherDraftTraits : batterDraftTraits;
    const hiddenTrait =
      potential >= 88
        ? roleHiddenTraits[rng.int(0, 5)]
        : rng.next() < 0.35
        ? roleHiddenTraits[rng.int(0, roleHiddenTraits.length - 1)]
        : undefined;

    // 가상 신인 전용 생년월일 생성 로직 (실제 신인 DB 로더 v18Importer와 완전 분리)
    // 고졸은 드래프트 당해(draftSeason-1) 개막~지명일에도 항상 만 18~19세가 되도록 학년 출생구간(4월~익년 3월)에 배치
    let birthYear: number;
    let birthDate: string;
    let resolvedAge: number;
    if (originType === '고졸') {
      // 한국 현행 학제(1~12월 동일 출생연도 기준): draftSeason 고졸 신인은 모두 draftSeason - 19년생
      // (예: 2028 신인 드래프트 고졸 = 2009년생, 데뷔 시즌 만 18~19세)
      birthYear = draftSeason - 19;
      birthDate = generateVirtualBirthDate(rng, birthYear);
      resolvedAge = calculateKoreanFullAge(birthDate, `${draftSeason}-03-28`) ?? 18;
    } else {
      birthYear = draftSeason - age;
      birthDate = generateVirtualBirthDate(rng, birthYear);
      resolvedAge = calculateKoreanFullAge(birthDate, `${draftSeason}-01-01`) ?? age;
    }

    const candHand = resolveCandidateHandedness({
      id,
      name: `${baseName}`,
      birthYear,
      school,
      role: slot.role,
      position: slot.pos,
    });

    candidates.push({
      id,
      name: `${baseName}`,
      age: resolvedAge,
      birthYear,
      birthDate,
      throws: candHand.throws,
      bats: candHand.bats,
      originType,
      school,
      role: slot.role,
      position: slot.pos,
      ability,
      potential,
      scoutedAbility,
      scoutedPotential,
      scoutAccuracy,
      hiddenTrait,
      scoutGrade,
      scoutTag,
      amateurSummary,
      signingBonusBillion: bonus,
    });
  }

  // 극희귀 확률(6%/기수, 기수당 최대 1명)로 세대 초월 투타겸업(이도류) 신인 1명 등장
  // (보존 마스터 2026 한화 고정 드래프트 풀에는 절대 개입하지 않으며, 독립 RNG를 사용해 기존 풀 결정론성 유지)
  if (!includeConfirmedHanwha && candidates.length >= 8) {
    const twoWayRng = new SeededRng(
      ((seed * 2654435761) ^ (draftSeason * 1013904223) ^ 0x9e3779b9) >>> 0
    );
    if (twoWayRng.next() < DRAFT_TWO_WAY_CLASS_PROBABILITY) {
      const targetIdx = twoWayRng.int(0, Math.min(7, candidates.length - 1));
      const c = candidates[targetIdx];
      const secondaryPool: Position[] = ['RF', 'CF', '1B', '3B', 'DH'];
      const secondaryPos = secondaryPool[twoWayRng.int(0, secondaryPool.length - 1)];
      // 아마추어 기준 기량(56~63)을 먼저 산출한 뒤(난수 순서 유지) 프로 입단 OVR로 환산 (고졸 52~55 · 대졸 52~56, POT 91+ 유지)
      const twAmateurAbility = Math.max(56, Math.min(63, Math.max(c.ability + 3, 56 + twoWayRng.int(0, 6))));
      const twAbility = Math.max(52, convertAmateurAbilityToProEntry(twAmateurAbility, c.originType));
      const twPotential = Math.max(91, Math.min(96, Math.max(c.potential + 3, 91 + twoWayRng.int(0, 5))));
      const twErr = twoWayRng.int(-2, 2);
      const twEra = (1.65 + twoWayRng.next() * 0.85).toFixed(2);
      const twIp = twoWayRng.int(48, 76);
      const twVelo = twoWayRng.int(150, 156);
      const twAvg = twoWayRng.int(345, 415);
      const twHr = twoWayRng.int(6, 13);
      const twOps = (0.98 + twoWayRng.next() * 0.18).toFixed(3);

      c.role = '투수';
      c.position = 'SP';
      c.isTwoWay = true;
      c.twoWaySecondaryPosition = secondaryPos;
      const twoWayHand = resolveCandidateHandedness({
        id: c.id,
        name: c.name,
        birthYear: c.birthYear,
        school: c.school,
        role: '투수',
        position: 'SP',
        isTwoWay: true,
      });
      c.throws = twoWayHand.throws;
      c.bats = twoWayHand.bats;
      c.ability = twAbility;
      c.potential = twPotential;
      c.scoutedAbility = Math.max(48, Math.min(60, twAbility + twErr));
      c.scoutedPotential = Math.max(88, Math.min(97, twPotential + twoWayRng.int(-2, 2)));
      c.scoutAccuracy = '보통';
      c.scoutGrade = 'S';
      c.scoutTag = '세대 초월 투타겸업';
      c.hiddenTrait = '성장 가속형';
      c.signingBonusBillion = Number(
        Math.max(c.signingBonusBillion, 4.3 + twoWayRng.next() * 1.2).toFixed(1)
      );
      c.amateurSummary = `[극희귀 투타겸업] 투구 ERA ${twEra} ${twIp}IP 최고 ${twVelo}km/h · 타격 AVG .${twAvg} ${twHr}HR OPS ${twOps} (SP/${secondaryPos})`;
    }
  }

  // 하위 라운드 로또(Sleeper Gems): 4~11라운드 구간(id 36~148)에 숨겨진 고잠재력(POT 81~88) 로또 유망주 3명 배치
  // 초기 스카우트 등급·추정치는 평범하게 유지해 하위 라운드까지 내려오며, 정밀 스카우트 또는 다음 시즌 합류 후 진가가 드러남
  if (!includeConfirmedHanwha && candidates.length >= 60) {
    const sleeperRng = new SeededRng(
      ((seed * 1597334677) ^ (draftSeason * 3812015801) ^ 0x5bf03635) >>> 0
    );
    const sleeperPool = candidates.filter(
      (c) => c.id >= 36 && c.id <= Math.min(148, candidates.length) && !c.isTwoWay && !c.draftedBy
    );
    const sleeperTraits = ['성장 가속형', '대형 거포 잠재', '구위 급상승형', '빠른 1군 적응', '클러치 강심장'];
    const usedSleeperIds = new Set<number>();
    const targetSleeperCount = Math.min(3, sleeperPool.length);
    for (let s = 0; s < targetSleeperCount; s += 1) {
      let picked: DraftCandidate | null = null;
      for (let attempt = 0; attempt < 25; attempt += 1) {
        const cand = sleeperPool[sleeperRng.int(0, sleeperPool.length - 1)];
        if (!usedSleeperIds.has(cand.id)) {
          picked = cand;
          usedSleeperIds.add(cand.id);
          break;
        }
      }
      if (!picked) continue;
      const truePot = sleeperRng.int(81, 88);
      const trueAb = Math.min(54, Math.max(picked.ability, picked.ability + sleeperRng.int(2, 5)));
      picked.ability = trueAb;
      picked.potential = Math.max(picked.potential, truePot);
      // 초기 추정치·등급은 의도적으로 평범한 중하위권 수준 유지 (하위 라운드 로또 감성)
      picked.scoutAccuracy = '미확인';
      picked.scoutedAbility = Math.max(34, Math.min(54, trueAb - sleeperRng.int(1, 5)));
      picked.scoutedPotential = Math.max(64, Math.min(77, truePot - sleeperRng.int(7, 13)));
      if (!picked.hiddenTrait) {
        picked.hiddenTrait = sleeperTraits[sleeperRng.int(0, sleeperTraits.length - 1)];
      }
    }

    // 클래스 전체 POT 80+ 희소성 유지 (로또 3명 포함 총 8명 이내, 상위 5순위는 보존)
    const pot80List = candidates.filter((c) => c.potential >= 80);
    if (pot80List.length > 8) {
      const trimCandidates = pot80List
        .filter((c) => !usedSleeperIds.has(c.id) && c.id > 5 && !c.isTwoWay)
        .sort((a, b) => a.potential - b.potential || b.id - a.id);
      let excess = pot80List.length - 8;
      for (const tc of trimCandidates) {
        if (excess <= 0) break;
        tc.potential = 79;
        if (typeof tc.scoutedPotential === 'number') {
          tc.scoutedPotential = Math.min(tc.scoutedPotential, 79);
        }
        excess -= 1;
      }
    }
  }

  return candidates;
}

function hashDraftRangeJitter(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 드래프트 화면에 보이는 후보 순서 (지금까지 알려진 예상 능력·잠재 기준) */
export function compareDraftCandidatesForBoard(a: DraftCandidate, b: DraftCandidate): number {
  const valueOf = (c: DraftCandidate) => {
    const precise = c.scoutAccuracy === '정밀';
    const ability = precise ? c.ability : (c.scoutedAbility ?? c.ability);
    const potential = precise ? c.potential : (c.scoutedPotential ?? c.potential);
    return potential * 0.65 + ability + (c.isTwoWay ? 10 : 0);
  };
  return valueOf(b) - valueOf(a);
}

/**
 * 신인 드래프트 후보/미합류 지명 신인의 예상 능력/잠재 범위 문자열 산출.
 * - 상위 10순위권: 비교적 좁은 예상 범위 (±4/±5 → 정밀 스카우트 시 ±2/±3)
 * - 11~30순위권: 넓은 예상 범위 (±7/±9 → 정밀 스카우트 시 ±3/±4)
 * - 31순위 이하(하위 라운드 로또 구간): 매우 넓은 예상 범위 (±9/±12 → 정밀 스카우트 시 ±4/±5)
 * - 정밀 스카우트를 완료해도 정확한 단일 수치는 다음 시즌 구단 합류 후 공개됨
 */
export function getDraftCandidateDisplayRange(
  careerId: string,
  c: Pick<DraftCandidate, 'id' | 'ability' | 'potential' | 'scoutedAbility' | 'scoutedPotential' | 'scoutAccuracy'>
): {
  ovrMin: number;
  ovrMax: number;
  potMin: number;
  potMax: number;
  ovrText: string;
  potText: string;
  ovrHalfWidth: number;
  potHalfWidth: number;
  tierNote: string;
} {
  const isTop10 = c.id <= 10;
  const isMidTier = c.id > 10 && c.id <= 30;
  const isPrecise = c.scoutAccuracy === '정밀';
  const ovrHalfWidth = isPrecise ? (isTop10 ? 2 : isMidTier ? 3 : 4) : isTop10 ? 4 : isMidTier ? 7 : 9;
  const potHalfWidth = isPrecise ? (isTop10 ? 3 : isMidTier ? 4 : 5) : isTop10 ? 5 : isMidTier ? 9 : 12;

  const baseOvr = isPrecise ? c.ability : (c.scoutedAbility ?? c.ability);
  const basePot = isPrecise ? c.potential : (c.scoutedPotential ?? c.potential);
  const ovrShift = (hashDraftRangeJitter(`${careerId}:dovr:${c.id}:${isPrecise ? 1 : 0}`) % 3) - 1;
  const potShift = (hashDraftRangeJitter(`${careerId}:dpot:${c.id}:${isPrecise ? 1 : 0}`) % 3) - 1;

  const clampR = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));
  let ovrMin = clampR(baseOvr - ovrHalfWidth + ovrShift, 30, 88);
  let ovrMax = clampR(baseOvr + ovrHalfWidth + ovrShift, ovrMin + 2, 92);
  if (isPrecise) {
    ovrMin = Math.min(ovrMin, c.ability);
    ovrMax = Math.max(ovrMax, c.ability);
  }
  let potMin = clampR(basePot - potHalfWidth + potShift, Math.max(45, ovrMin + 4), 95);
  let potMax = clampR(basePot + potHalfWidth + potShift, potMin + 3, 99);
  if (isPrecise) {
    potMin = Math.min(potMin, c.potential);
    potMax = Math.max(potMax, c.potential);
  }

  const tierNote = isPrecise
    ? '정밀 추정(합류 후 확정)'
    : isTop10
      ? '상위권 예상'
      : isMidTier
        ? '미확인(오차 넓음)'
        : '하위 로또 구간';

  return {
    ovrMin,
    ovrMax,
    potMin,
    potMax,
    ovrText: `${ovrMin}~${ovrMax}`,
    potText: `${potMin}~${potMax}`,
    ovrHalfWidth,
    potHalfWidth,
    tierNote,
  };
}

/**
 * 아마추어 유망주(고교·대학)용 드래프트 일관성 범위 표기 산출
 * - 드래프트 후보 풀에 이미 등록된 선수면 getDraftCandidateDisplayRange 결과를 그대로 공유하여
 *   드래프트 메뉴와 아마추어 메뉴 간 어빌/포텐 범위가 100% 일치하도록 유지합니다.
 * - 아직 드래프트 풀에 합류하지 않은 유망주도 예상 순위 구간(#1~10 / #11~30 / #31+)에 따라
 *   드래프트와 동일한 오차 폭(±4/±5 · ±7/±9 · ±9/±12)으로 변동 범위를 표기합니다.
 */
export function getAmateurProspectDisplayRange(
  careerId: string,
  prospect: {
    permanentId: string;
    projectedDraftRank?: number;
    ability: number;
    potential: number;
  },
  matchedDraftCandidate?: Pick<
    DraftCandidate,
    'id' | 'ability' | 'potential' | 'scoutedAbility' | 'scoutedPotential' | 'scoutAccuracy'
  > | null
): {
  ovrMin: number;
  ovrMax: number;
  potMin: number;
  potMax: number;
  ovrText: string;
  potText: string;
  tierNote: string;
} {
  if (matchedDraftCandidate) {
    return getDraftCandidateDisplayRange(careerId, matchedDraftCandidate);
  }
  const rank = prospect.projectedDraftRank ?? 50;
  const isTop10 = rank <= 10;
  const isMidTier = rank > 10 && rank <= 30;
  const ovrHalfWidth = isTop10 ? 4 : isMidTier ? 7 : 9;
  const potHalfWidth = isTop10 ? 5 : isMidTier ? 9 : 12;

  const ovrShift = (hashDraftRangeJitter(`${careerId}:amovr:${prospect.permanentId}`) % 3) - 1;
  const potShift = (hashDraftRangeJitter(`${careerId}:ampot:${prospect.permanentId}`) % 3) - 1;
  const clampR = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));
  const ovrMin = clampR(prospect.ability - ovrHalfWidth + ovrShift, 30, 88);
  const ovrMax = clampR(prospect.ability + ovrHalfWidth + ovrShift, ovrMin + 2, 92);
  const potMin = clampR(prospect.potential - potHalfWidth + potShift, Math.max(45, ovrMin + 4), 95);
  const potMax = clampR(prospect.potential + potHalfWidth + potShift, potMin + 3, 99);
  const tierNote = isTop10 ? '상위권 예상' : isMidTier ? '미확인(오차 넓음)' : '하위 로또 구간';

  return {
    ovrMin,
    ovrMax,
    potMin,
    potMax,
    ovrText: `${ovrMin}~${ovrMax}`,
    potText: `${potMin}~${potMax}`,
    tierNote,
  };
}

export interface DraftRecommendationItem {
  candidate: DraftCandidate;
  score: number;
  reason: string;
}

/**
 * Computes top AI scout recommended draft picks balancing BPA (Best Player Available) and club positional needs.
 */
export function getRecommendedDraftCandidates(
  ds: DraftState,
  teamPlayers: { role: '투수' | '타자'; position: Position; age: number; ability: number; rosterTier: string }[],
  limit = 3
): DraftRecommendationItem[] {
  const available = ds.candidates.filter((c) => !c.draftedBy);
  if (available.length === 0) return [];

  const active1st = teamPlayers.filter((p) => p.rosterTier === '1군');
  const spCount = active1st.filter((p) => p.position === 'SP' && p.age <= 30).length;
  const catcherAvg =
    active1st.filter((p) => p.position === 'C').reduce((s, p) => s + p.ability, 0) /
    Math.max(1, active1st.filter((p) => p.position === 'C').length);
  const ssAvg =
    active1st.filter((p) => p.position === 'SS' || p.position === '2B').reduce((s, p) => s + p.ability, 0) /
    Math.max(1, active1st.filter((p) => p.position === 'SS' || p.position === '2B').length);

  const currentRound = Math.max(1, ds.currentRound || 1);
  const scored = available.map((c) => {
    const isExact = c.scoutAccuracy === '정밀';
    const evalAb = isExact ? c.ability : (c.scoutedAbility ?? c.ability);
    const evalPot = isExact ? c.potential : (c.scoutedPotential ?? c.potential);
    const abLabel = isExact ? `${evalAb}` : `${evalAb}±`;
    const potLabel = isExact ? `${evalPot}` : `${evalPot}±`;
    const isIndepNonReturnee = c.originType === '독립리그' && !c.isOverseasReturnee;
    const potWeight = currentRound <= 2 ? 1.25 : currentRound <= 5 ? 1.0 : 0.78;
    const abWeight = currentRound <= 2 ? 0.42 : currentRound <= 5 ? 0.52 : 0.62;
    const youthBonus = currentRound <= 2 && c.age <= 19 ? 3.2 : currentRound <= 5 && c.age <= 19 ? 1.5 : 0;
    const indepEarlyPen =
      isIndepNonReturnee && evalPot < 86
        ? currentRound === 1
          ? -14
          : currentRound === 2
          ? -10
          : currentRound === 3
          ? -5
          : 0
        : 0;
    const posRoundAdj =
      currentRound <= 2
        ? c.position === 'SP'
          ? 3.2
          : c.position === 'RP'
          ? 1.6
          : c.position === 'SS' || c.position === 'C' || c.position === 'CF'
          ? 1.8
          : c.position === '1B'
          ? -2.4
          : c.position === 'LF'
          ? -1.4
          : 0
        : 0;
    const bpa =
      evalPot * potWeight +
      evalAb * abWeight +
      youthBonus +
      indepEarlyPen +
      posRoundAdj -
      Math.max(0, c.age - 20) * 0.8;
    let needBonus = 0;
    let reason = `최상위 종합 가치 (${c.scoutGrade ?? 'A'}급 · 잠재 ${potLabel})`;

    if (c.isTwoWay) {
      needBonus += 12.0;
      reason = `극희귀 투타겸업(이도류) 특급 유망주 · SP/${c.twoWaySecondaryPosition ?? 'RF'} (잠재 ${potLabel})`;
    } else if (c.isOverseasReturnee) {
      needBonus += 4.0;
      reason = `해외파 드래프트 복귀 특급 자원 · ${c.school} (${abLabel}/${potLabel})`;
    } else if (c.position === 'SP' && spCount < 3) {
      needBonus += 3.8;
      reason = `젊은 선발진 보강 추천 · ${c.originType} ${c.age}세 (잠재 ${potLabel})`;
    } else if (c.position === 'C' && catcherAvg < 76) {
      needBonus += 3.4;
      reason = `안방 포수 유망주 보강 추천 · ${c.school} (${abLabel}/${potLabel})`;
    } else if ((c.position === 'SS' || c.position === '2B') && ssAvg < 76) {
      needBonus += 2.8;
      reason = `센터라인 내야 보강 추천 · ${c.scoutTag ?? c.originType}`;
    } else if (evalPot >= 85 && c.age <= 19) {
      needBonus += 2.6;
      reason = `상위 라운드 고졸 핵심 유망주 (잠재 ${potLabel}) · ${c.school}`;
    } else if (evalAb >= 56 && c.originType === '대학' && currentRound >= 2) {
      needBonus += 1.6;
      reason = `즉시전력 대졸 유망주 (${c.age}세 · 능력 ${abLabel})`;
    }

    return {
      candidate: c,
      score: Number((bpa + needBonus).toFixed(2)),
      reason,
    };
  });

  return scored.sort((a, b) => b.score - a.score).slice(0, limit);
}

export function createCompletedHanwhaDraftState(): DraftState {
  const candidates = generate150DraftCandidates(46001, true, 2026);
  const picks = CONFIRMED_HANWHA_ROOKIES.map((r) => ({
    round: r.round,
    pickInRound: r.pickInRound,
    pickNotation: r.pickNotation,
    teamId: '한화' as TeamId,
    candidateId: r.draftId,
    playerName: r.name,
    position: r.position,
    ability: r.ability,
    potential: r.potential,
    signingBonusBillion: r.signingBonusBillion,
  }));

  return {
    season: 2026,
    completed: true,
    currentRound: 11,
    currentPickInRound: 10,
    draftOrder: [...DRAFT_ORDER_2026],
    candidates,
    picks,
  };
}

/**
 * 제11구단 창단 모드 전용 신인 드래프트 전체 지명 슬롯 시퀀스 생성 (매년 9월 15일 공식 개최)
 * - 2027.09.15 (2028 드래프트, 창단 1년차): 우선 지명 2장 -> 일반 1R(11장, 신생 1순위) -> 추가 특별 지명 5장 -> 일반 2~11R(110장) = 128픽 (신생 18장)
 * - 2028.09.15 (2029 드래프트, 창단 2년차): 우선 지명 2장 -> 일반 1~11R(121장, 전년도 역순) = 123픽 (신생 13장)
 * - 2029.09.15+ (2030+ 드래프트): 특별 지명 혜택 종료 -> 일반 1~11R(121장) = 121픽 (신생 11장)
 */
export function buildExpansionDraftPickSchedule(
  season: number,
  regularOrder: TeamId[],
  expansionTeamId: TeamId = '신생',
  round1OrderOverride?: TeamId[],
  privilegeOverride?: 'FIRST_YEAR' | 'SECOND_YEAR' | 'EQUAL'
): DraftPickSlot[] {
  const slots: DraftPickSlot[] = [];
  let slotIndex = 1;

  const isFirstExpansionDraft = privilegeOverride
    ? privilegeOverride === 'FIRST_YEAR'
    : season <= 2028; // 2027.09.15 개최 2028 신인 드래프트 (창단 1년차 특례 18장 · 총 128픽)
  const isSecondExpansionDraft = privilegeOverride
    ? privilegeOverride === 'SECOND_YEAR'
    : season === 2029; // 2028.09.15 개최 2029 신인 드래프트 (창단 2년차 특례 13장 · 총 123픽)

  // 1) 신생 구단 특별 우선 지명 2회 (2027.09.15 / 2028.09.15)
  if (isFirstExpansionDraft || isSecondExpansionDraft) {
    for (let p = 1; p <= 2; p++) {
      slots.push({
        slotIndex: slotIndex++,
        round: 0,
        pickInRound: p,
        pickNotation: `우선-${p}`,
        teamId: expansionTeamId,
        kind: 'PRIORITY',
      });
    }
  }

  // 2) 일반 1라운드 (창단 첫 해는 신생 구단 전체 1순위 보장)
  const r1Base =
    round1OrderOverride && round1OrderOverride.length === regularOrder.length
      ? round1OrderOverride
      : regularOrder;
  const r1Order = isFirstExpansionDraft
    ? [expansionTeamId, ...r1Base.filter((t) => t !== expansionTeamId)]
    : r1Base;
  for (let i = 0; i < r1Order.length; i++) {
    slots.push({
      slotIndex: slotIndex++,
      round: 1,
      pickInRound: i + 1,
      pickNotation: `1R-${i + 1}`,
      teamId: r1Order[i],
      kind: 'REGULAR',
    });
  }

  // 3) 창단 첫 해(2027) 한정: 1라운드 종료 직후 신생 구단 추가 특별 지명 5회
  if (isFirstExpansionDraft) {
    for (let s = 1; s <= 5; s++) {
      slots.push({
        slotIndex: slotIndex++,
        round: 101,
        pickInRound: s,
        pickNotation: `특별-${s}`,
        teamId: expansionTeamId,
        kind: 'EXTRA_SPECIAL',
      });
    }
  }

  // 4) 일반 2~11라운드
  const r2To11Order = isFirstExpansionDraft
    ? [expansionTeamId, ...regularOrder.filter((t) => t !== expansionTeamId)]
    : regularOrder;
  for (let r = 2; r <= 11; r++) {
    for (let i = 0; i < r2To11Order.length; i++) {
      slots.push({
        slotIndex: slotIndex++,
        round: r,
        pickInRound: i + 1,
        pickNotation: `${r}R-${i + 1}`,
        teamId: r2To11Order[i],
        kind: 'REGULAR',
      });
    }
  }

  return slots;
}

export function createFreshDraftState(
  season: number,
  seed: number,
  customDraftOrder?: TeamId[],
  options?: {
    isExpansion11?: boolean;
    round1OrderOverride?: TeamId[];
    expansionPrivilegeOverride?: 'FIRST_YEAR' | 'SECOND_YEAR' | 'EQUAL';
  }
): DraftState {
  const rng = new SeededRng(seed + 77);
  const is11 = Boolean(options?.isExpansion11 || (customDraftOrder && customDraftOrder.length === 11));
  const isFirstExpansionOrder = options?.expansionPrivilegeOverride
    ? options.expansionPrivilegeOverride === 'FIRST_YEAR'
    : season <= 2028;
  const order =
    customDraftOrder && (customDraftOrder.length === 10 || customDraftOrder.length === 11)
      ? [...customDraftOrder]
      : is11
      ? (isFirstExpansionOrder
          ? ['신생' as TeamId, ...INITIAL_VIRTUAL_DRAFT_ORDER_2028]
          : [...INITIAL_VIRTUAL_DRAFT_ORDER_2028, '신생' as TeamId])
      : season >= 2028
      ? [...INITIAL_VIRTUAL_DRAFT_ORDER_2028]
      : [...DRAFT_ORDER_2026];

  const candidateCount = is11 ? 175 : 150;
  const candidates = generate150DraftCandidates(rng.int(1000, 99999), false, season, candidateCount);

  if (is11) {
    const pickSchedule = buildExpansionDraftPickSchedule(
      season,
      order,
      '신생',
      options?.round1OrderOverride,
      options?.expansionPrivilegeOverride
    );
    const firstSlot = pickSchedule[0];
    return {
      season,
      completed: false,
      proEntryOvrCalibrated: true,
      twoWayProEntryCalibrated: true,
    collegeReadinessCalibrated: true,
      currentRound: firstSlot?.round ?? 1,
      currentPickInRound: firstSlot?.pickInRound ?? 1,
      draftOrder: order,
      pickSchedule,
      currentSlotIndex: 0,
      unusedPickCount: 0,
      candidates,
      picks: [],
    };
  }

  return {
    season,
    completed: false,
    proEntryOvrCalibrated: true,
    twoWayProEntryCalibrated: true,
    collegeReadinessCalibrated: true,
    currentRound: 1,
    currentPickInRound: 1,
    draftOrder: order,
    candidates,
    picks: [],
  };
}
