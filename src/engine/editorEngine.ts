import { nextEditorPhotoFlag } from './editorPhoto';
import { normalizeMlbPostingLimit } from './mlbPostingLimit';
import { getDefaultTeamName, TEAM_NAME_LIMITS } from '../utils/customTeamNameRegistry';
import { DEFAULT_INVESTMENTS } from '../data/financesData';
import { getActiveTeamIds, KBO_TEAMS } from '../data/kboTeams';
import {
  enforceOvrPotInvariantInPlace,
  getKboMinSalaryBillion,
} from '../data/v18Importer';
import {
  BatterStats,
  CareerSave,
  ClubInvestments,
  Coach,
  CoachEditorPatch,
  CoachSubRatings,
  DraftCandidate,
  EditorChangeLogEntry,
  EditorFieldDiff,
  HiddenTrait,
  InjuryRecord,
  InjurySeverity,
  MilitaryStatus,
  MoraleState,
  OotpPlayerRatings,
  OverseasLeagueLevel,
  OverseasPlayerRecord,
  PitcherStats,
  PitchingArmSlot,
  Player,
  PlayerCategory,
  PlayerRole,
  Position,
  PreGameEditorStore,
  PreGameRetiredNumberPatch,
  RetiredNumberRecord,
  RosterTier,
  StadiumEntity,
  StadiumTurfType,
  StadiumType,
  TeamId,
  TicketPricePolicy,
} from '../types/kbo';
import {
  allocateTeamUniformNumber,
  ensurePlayerUniformNumberUniqueInPlace,
} from '../data/playerMetadata';
import {
  detachDepartedPlayerFromClubInPlace,
  isDepartedOrNonClubTier,
} from './departedPlayerCleanup';
import { calculateKoreanFullAge, parseIsoDate, syncAllAgesToDateInPlace } from './ageEngine';
import { appendPlayerTeamHistoryInPlace } from './leagueLifeEngine';
import { ensureClubFinancesInPlace } from './clubFinancesEngine';
import { isMilitaryServing } from './militaryEngine';
import {
  ALL_HITTER_LINEUP_POSITIONS,
  ensurePlayerPositionProficiencyInPlace,
} from './positionEngine';
import { reconcileTeamLineupPositionsInPlace } from './lineupValidationEngine';
import {
  computeOotpOverall,
  computeOotpPotential,
  ensurePlayerOotpRatingsInPlace,
  evaluatePitcherRoleFit,
  reconcilePlayerOotpRatingsWithOvrPotInPlace,
  syncLegacyRatingsFromOotpInPlace,
} from './ootpRatingsEngine';
import { getTeamRetiredNumbers, syncMlbExportsWithOverseasInPlace } from './franchiseSystems';
import {
  inferClubRosterCompetition,
  normalizeOverseasLeagueLevel,
} from './overseasProgressionEngine';
import { getCurrentCareerDate } from './salaryCapEngine';
import { emptyBatterStats, emptyPitcherStats } from './stats';
import {
  formatEditorImageSummary,
  isValidEditorImageUrl,
} from '../utils/customTeamLogoRegistry';

export const PITCHER_EDITOR_HIDDEN_TRAITS: HiddenTrait[] = [
  '큰경기강세',
  '유리몸',
  '철강왕',
  '꾸준함',
  '슬로우스타터',
  '멘탈에이스',
  '분위기메이커',
];

export const BATTER_EDITOR_HIDDEN_TRAITS: HiddenTrait[] = [
  '큰경기강세',
  '유리몸',
  '철강왕',
  '꾸준함',
  '슬로우스타터',
  '클러치히터',
  '분위기메이커',
  '좌투킬러',
  '우투킬러',
];

export const ALL_HIDDEN_TRAITS: HiddenTrait[] = [
  '큰경기강세',
  '유리몸',
  '철강왕',
  '꾸준함',
  '슬로우스타터',
  '클러치히터',
  '멘탈에이스',
  '분위기메이커',
  '좌투킬러',
  '우투킬러',
];

export const ALL_MILITARY_STATUSES: MilitaryStatus[] = [
  '군필',
  '미필',
  '복무 중',
  '입대 예정',
  '예술·체육요원',
  '면제',
  '해당 없음',
  '미확인',
];

export const ALL_PITCH_ROLES: NonNullable<Player['pitchRole']>[] = [
  '선발',
  '마무리',
  '필승조',
  '중간',
  '추격조',
  '롱릴리프',
];

export const ALL_ROSTER_TIERS: RosterTier[] = [
  '1군',
  '2군',
  '육성',
  '대기',
  'FA',
  '해외이적',
  '은퇴',
];

export const ALL_MORALE_STATES: MoraleState[] = ['만족', '보통', '불만', '평가 대기'];

export const ALL_OVERSEAS_LEAGUES: OverseasLeagueLevel[] = [
  'MLB',
  'AAA',
  'AA',
  'A+',
  'NPB',
  'FA/방출',
];

export interface PlayerEditorDraft {
  id: string;
  name: string;
  birthDate: string; // '' or YYYY-MM-DD
  nationality: string;
  category: PlayerCategory;
  heightCm: number | '';
  weightKg: number | '';
  throws: 'L' | 'R' | '';
  bats: 'L' | 'R' | 'S' | '';
  /** 투구폼 (투수 · 빈 값이면 기본 표기) */
  armSlot?: PitchingArmSlot | '';
  school?: string;
  debutYear?: number | '';
  draftYear?: number | '';
  uniformNumber: number | '';
  role: PlayerRole;
  ability: number;
  potential: number;
  // Sub-ratings (1..99)
  contactProxy: number;
  powerProxy: number;
  eyeProxy: number;
  speedProxy: number;
  defenseProxy: number;
  stuffProxy: number;
  controlProxy: number;
  movementProxy: number;
  staminaProxy: number;
  /** OOTP 스타일 전체 세부 능력치 (타격·투구·구종·수비·주루·성향) */
  ootpRatings: OotpPlayerRatings;
  // Positions & Pitch Role
  position: Position;
  secondaryPositions: Position[];
  positionProficiency: Partial<Record<Position, number>>;
  pitchRole: NonNullable<Player['pitchRole']>;
  // Team, Military, Contract, FA
  teamId: TeamId;
  rosterTier: RosterTier;
  militaryStatus: MilitaryStatus;
  /** 복무 형태 (복무 중일 때만 사용) */
  militaryServiceBranch?: '상무' | '현역';
  militaryDischargeDate: string;
  annualSalary: number;
  signingBonus: number;
  incentiveTotalBillion: number;
  clearPendingExtension: boolean;
  years: number;
  yearsRemaining: number;
  isFAEligible: boolean;
  faGrade: 'A' | 'B' | 'C' | '';
  // Condition, Injury, Morale, Trait
  hasInjury: boolean;
  injuryDescription: string;
  injurySeverity: InjurySeverity;
  injuryDaysRemaining: number;
  fatigue: number;
  form: number;
  morale: MoraleState;
  dissatisfaction: number;
  hiddenTrait: HiddenTrait | '';
  /** 사용자 지정 프로필 사진 URL / Data URL (빈 문자열이면 기본 사진 또는 실루엣) */
  licensedPhotoUrl: string;
  /** 투타겸업(이도류) 여부 & 겸업 야수 포지션 */
  isTwoWay?: boolean;
  twoWaySecondaryPosition?: Position | '';
  /** 성장 곡선 프로필 */
  growthCurveProfile?: NonNullable<Player['growthCurveProfile']> | '';
  /** 1군 서비스 연수 · 구단 소속 시즌 */
  serviceYears?: number;
  clubTenureSeasons?: number;
  /** 외국인·아시아쿼터 KBO 적응도 (0~100) 및 적응 성향 */
  kboAdaptation?: number;
  foreignAdaptationProfile?: NonNullable<Player['foreignAdaptationProfile']> | '';
}

export interface NewPlayerEditorForm {
  name: string;
  teamId: TeamId;
  role: PlayerRole;
  position: Position;
  secondaryPositions: Position[];
  pitchRole: NonNullable<Player['pitchRole']>;
  birthDate: string;
  nationality: string;
  category: PlayerCategory;
  heightCm: number | '';
  weightKg: number | '';
  throws: 'L' | 'R';
  bats: 'L' | 'R' | 'S';
  uniformNumber: number | '';
  ability: number;
  potential: number;
  contactProxy: number;
  powerProxy: number;
  eyeProxy: number;
  speedProxy: number;
  defenseProxy: number;
  stuffProxy: number;
  controlProxy: number;
  movementProxy: number;
  staminaProxy: number;
  rosterTier: RosterTier;
  militaryStatus: MilitaryStatus;
  annualSalary: number;
  years: number;
  hiddenTrait: HiddenTrait | '';
  school: string;
  /** 사용자 지정 프로필 사진 URL / Data URL (선택) */
  licensedPhotoUrl?: string;
}

export interface ClubFinancesEditorDraft {
  teamId: TeamId;
  cashBalanceBillion: number;
  ownerBudgetCapBillion: number;
  ticketPricePolicy: TicketPricePolicy;
  krwUnpaidBillion: number;
  usdUnpaid: number;
  investments: ClubInvestments;
}

export interface OverseasEditorDraft {
  permanentId: string;
  name: string;
  birthDate: string;
  age: number;
  role: PlayerRole;
  position: Position;
  ability: number;
  potential: number;
  league: OverseasLeagueLevel;
  clubName: string;
  originalKboTeamId: TeamId | '';
  annualSalaryUsdThousands: number;
  contractYearsRemaining: number;
  militaryStatus: MilitaryStatus;
  returnRestrictionActive: boolean;
  photoUrl?: string;
}

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function cloneObj<T>(val: T): T {
  return structuredClone(val);
}

export const ALL_ARM_SLOTS: PitchingArmSlot[] = ['오버핸드', '쓰리쿼터', '사이드암', '언더핸드'];

/** 현재 투구폼 (직접 지정한 값 → 기존 언더·사이드 표기 → 미지정) */
export function getPitcherArmSlot(p: Player): PitchingArmSlot | '' {
  const rep = p.pitchRepertoire;
  if (!rep) return '';
  if (rep.armSlot) return rep.armSlot;
  return rep.throws.endsWith('언') ? '언더핸드' : rep.throws.endsWith('사') ? '사이드암' : '';
}

export function playerToEditorDraft(p: Player): PlayerEditorDraft {
  const ootpCopy = cloneObj(ensurePlayerOotpRatingsInPlace(p));
  const bat = p.v18Ratings?.batting;
  const pit = p.v18Ratings?.pitching;
  return {
    id: p.id,
    name: p.name,
    birthDate: p.birthDate ?? '',
    nationality: p.nationality ?? (p.category === '국내' ? '한국' : '미국'),
    category: p.category,
    heightCm: p.heightCm ?? '',
    weightKg: p.weightKg ?? '',
    throws: p.throws ?? '',
    bats: p.bats ?? '',
    armSlot: getPitcherArmSlot(p),
    school: p.school ?? '',
    debutYear: p.debutYear ?? '',
    draftYear: p.draftYear ?? p.acquisitionInfo?.draftYear ?? '',
    uniformNumber: p.uniformNumber ?? '',
    role: p.role,
    ability: p.ability,
    potential: p.potential,
    contactProxy: clamp(Math.round(bat?.contact ?? p.ability), 1, 100),
    powerProxy: clamp(Math.round(bat?.power ?? p.ability), 1, 100),
    eyeProxy: clamp(Math.round(bat?.discipline ?? p.ability), 1, 100),
    speedProxy: clamp(Math.round(bat?.speed ?? Math.max(35, p.ability - 5)), 1, 100),
    defenseProxy: clamp(Math.round(bat?.fielding ?? p.ability), 1, 100),
    stuffProxy: clamp(Math.round(pit?.stuff ?? p.ability), 1, 100),
    controlProxy: clamp(Math.round(pit?.control ?? p.ability), 1, 100),
    movementProxy: clamp(Math.round(pit?.hr_prevention ?? p.ability), 1, 100),
    staminaProxy: clamp(Math.round(pit?.stamina_proxy ?? (p.position === 'SP' ? 68 : 50)), 1, 100),
    ootpRatings: ootpCopy,
    position: p.position,
    secondaryPositions: [...(p.secondaryPositions ?? [])],
    positionProficiency: { ...(p.positionProficiency ?? {}) },
    pitchRole: p.pitchRole ?? (p.position === 'CL' ? '마무리' : p.position === 'RP' ? '중간' : '선발'),
    teamId: p.teamId,
    rosterTier: p.rosterTier,
    militaryStatus: p.militaryStatus === '상무복무' ? '복무 중' : (p.militaryStatus ?? '미확인'),
    militaryServiceBranch: p.militaryServiceBranch ?? '상무',
    militaryDischargeDate: p.militaryDischargeDate ?? '',
    annualSalary: Number((p.contract.annualSalary ?? 0.33).toFixed(2)),
    signingBonus: Number((p.contract.signingBonus ?? 0).toFixed(2)),
    incentiveTotalBillion: Number((p.contract.incentiveTotalBillion ?? 0).toFixed(2)),
    clearPendingExtension: false,
    years: Math.max(1, p.contract.years ?? 1),
    yearsRemaining: Math.max(0, p.contract.yearsRemaining ?? 1),
    isFAEligible: Boolean(p.contract.isFAEligible),
    faGrade: p.contract.faGrade ?? '',
    hasInjury: Boolean(p.injury),
    injuryDescription: p.injury?.description ?? '근육 피로',
    injurySeverity: p.injury?.severity ?? '경미',
    injuryDaysRemaining: p.injury?.daysRemaining ?? 7,
    fatigue: Math.round(p.fatigue ?? 0),
    form: Math.round(p.form ?? 0),
    morale: p.morale ?? '보통',
    dissatisfaction: Math.round(p.dissatisfaction ?? 0),
    hiddenTrait: p.hiddenTrait ?? '',
    licensedPhotoUrl: p.licensedPhotoUrl ?? '',
    isTwoWay: Boolean(p.isTwoWay),
    twoWaySecondaryPosition: p.twoWaySecondaryPosition ?? '',
    growthCurveProfile: p.growthCurveProfile ?? '표준',
    serviceYears: Math.max(0, Math.round(p.serviceYears ?? 0)),
    clubTenureSeasons: Math.max(0, Math.round(p.clubTenureSeasons ?? 0)),
    kboAdaptation: Math.round(p.kboAdaptation ?? 75),
    foreignAdaptationProfile: p.foreignAdaptationProfile ?? '표준',
  };
}

export function validatePlayerEditorDraft(
  career: CareerSave,
  original: Player,
  draft: PlayerEditorDraft
): { valid: boolean; errors: string[]; warnings: string[]; diffs: EditorFieldDiff[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const trimmedName = draft.name.trim();

  if (!trimmedName) errors.push('선수 이름은 비워둘 수 없습니다.');
  if (draft.birthDate) {
    if (!parseIsoDate(draft.birthDate)) {
      errors.push('생년월일 형식이 올바르지 않습니다 (YYYY-MM-DD 형식 입력).');
    } else {
      const y = Number(draft.birthDate.slice(0, 4));
      const minBirthYear = 1950;
      const maxBirthYear = Math.max(2015, (career.season || 2027) - 15);
      if (y < minBirthYear || y > maxBirthYear) {
        errors.push(`생년월일 출생연도는 ${minBirthYear}~${maxBirthYear} 사이여야 합니다.`);
      }
    }
  }
  if (draft.heightCm !== '' && (!Number.isFinite(Number(draft.heightCm)) || draft.heightCm < 150 || draft.heightCm > 220)) {
    errors.push('신장은 150~220cm 범위여야 합니다.');
  }
  if (draft.weightKg !== '' && (!Number.isFinite(Number(draft.weightKg)) || draft.weightKg < 50 || draft.weightKg > 155)) {
    errors.push('체중은 50~155kg 범위여야 합니다.');
  }
  if (draft.uniformNumber !== '' && (!Number.isFinite(Number(draft.uniformNumber)) || draft.uniformNumber < 0 || draft.uniformNumber > 199)) {
    errors.push('등번호는 0~199 범위여야 합니다.');
  }
  for (const [label, y] of [
    ['1군 데뷔 연도', draft.debutYear],
    ['입단(드래프트) 연도', draft.draftYear],
  ] as const) {
    if (y === undefined || y === '') continue;
    if (!Number.isInteger(Number(y)) || Number(y) < 1982 || Number(y) > (career.season || 2027) + 1) {
      errors.push(`${label}는 1982~${(career.season || 2027) + 1} 사이여야 합니다.`);
    }
  }
  if (!Number.isFinite(draft.ability) || draft.ability < 1 || draft.ability > 99) errors.push('오버롤은 1~99 범위여야 합니다.');
  if (!Number.isFinite(draft.potential) || draft.potential < 1 || draft.potential > 99) errors.push('포텐셜은 1~99 범위여야 합니다.');
  if (Number.isFinite(draft.ability) && Number.isFinite(draft.potential) && draft.ability > draft.potential) {
    errors.push('오버롤(OVR)은 포텐셜(POT)보다 클 수 없습니다.');
  }

  const subChecks =
    draft.role === '타자'
      ? [
          ['컨택', draft.contactProxy],
          ['파워', draft.powerProxy],
          ['선구안', draft.eyeProxy],
          ['주루', draft.speedProxy],
          ['수비', draft.defenseProxy],
        ]
      : [
          ['구위', draft.stuffProxy],
          ['제구', draft.controlProxy],
          ['무브먼트', draft.movementProxy],
          ['스태미나', draft.staminaProxy],
        ];
  for (const [label, val] of subChecks) {
    const numVal = Number(val);
    if (!Number.isFinite(numVal) || numVal < 1 || numVal > 100) errors.push(`${label} 세부 능력치는 1~100 범위여야 합니다.`);
  }

  if (!Number.isFinite(draft.years) || draft.years < 1 || draft.years > 15) errors.push('계약 기간은 1~15년 범위여야 합니다.');
  if (!Number.isFinite(draft.yearsRemaining) || draft.yearsRemaining < 0 || draft.yearsRemaining > draft.years) {
    errors.push('잔여 계약 연수는 0 이상, 총 계약 기간 이하여야 합니다.');
  }
  if (!Number.isFinite(draft.annualSalary) || draft.annualSalary < 0) errors.push('연봉은 0 이상이어야 합니다.');
  if (!Number.isFinite(draft.signingBonus) || draft.signingBonus < 0) errors.push('계약금은 0 이상이어야 합니다.');
  if (!Number.isFinite(draft.incentiveTotalBillion ?? 0) || (draft.incentiveTotalBillion ?? 0) < 0) {
    errors.push('옵션(인센티브) 총액은 0 이상이어야 합니다.');
  }
  if (!Number.isFinite(draft.fatigue) || draft.fatigue < 0 || draft.fatigue > 100) errors.push('피로도는 0~100 범위여야 합니다.');
  if (!Number.isFinite(draft.dissatisfaction) || draft.dissatisfaction < 0 || draft.dissatisfaction > 100) errors.push('불만도는 0~100 범위여야 합니다.');
  if (draft.licensedPhotoUrl && !isValidEditorImageUrl(draft.licensedPhotoUrl)) {
    errors.push('프로필 사진 URL 형식이 올바르지 않습니다 (이미지 업로드 또는 http(s)://, /경로 입력).');
  }
  if (!Number.isFinite(draft.form) || draft.form < -5 || draft.form > 5) errors.push('컨디션(폼)은 -5~+5 범위여야 합니다.');
  if (draft.hasInjury && (!Number.isFinite(draft.injuryDaysRemaining) || draft.injuryDaysRemaining < 1 || draft.injuryDaysRemaining > 365)) {
    errors.push('부상 잔여 일수는 1~365일 범위여야 합니다.');
  }
  if (draft.militaryDischargeDate && !parseIsoDate(draft.militaryDischargeDate)) {
    errors.push('전역 예정일 형식이 올바르지 않습니다 (YYYY-MM-DD).');
  }

  // 동명이인 안내 (KBO 실존 동명이인 예: KIA 유선건 2명, KIA 김유석 2명, SSG 이결섭 2명 등의 정상 편집을 차단하지 않음)
  const normName = trimmedName.replace(/\s+/g, '');
  const origNormName = original.name.replace(/\s+/g, '');
  const dup = Object.values(career.players).find(
    (other) =>
      other.id !== original.id &&
      other.rosterTier !== '은퇴' &&
      other.name.replace(/\s+/g, '') === normName &&
      ((draft.birthDate && other.birthDate && other.birthDate === draft.birthDate) ||
        (other.teamId === draft.teamId && other.role === draft.role))
  );
  if (dup) {
    if (normName !== origNormName && draft.birthDate && dup.birthDate && dup.birthDate === draft.birthDate) {
      warnings.push(
        `동명이인·동일 생년월일 선수(${KBO_TEAMS[dup.teamId].shortName} ${dup.name} · ${dup.age}세)가 존재합니다. 별도 고유 ID로 저장됩니다.`
      );
    } else {
      warnings.push(
        `동명이인 선수(${KBO_TEAMS[dup.teamId].shortName} ${dup.name} · ${dup.age}세 · ${dup.rosterTier})가 리그에 존재합니다 — 선택한 선수(${original.id})만 개별 수정됩니다.`
      );
    }
  }

  // Uniform number warning (auto-handled safely)
  if (
    draft.uniformNumber !== '' &&
    draft.rosterTier !== '은퇴' &&
    draft.rosterTier !== '해외이적' &&
    draft.rosterTier !== 'FA' &&
    draft.rosterTier !== '제외후보'
  ) {
    const numConflict = Object.values(career.players).find(
      (other) =>
        other.id !== original.id &&
        other.teamId === draft.teamId &&
        other.rosterTier !== '은퇴' &&
        other.rosterTier !== '해외이적' &&
        other.rosterTier !== 'FA' &&
        other.rosterTier !== '제외후보' &&
        other.uniformNumber === draft.uniformNumber
    );
    if (numConflict) {
      warnings.push(
        `${KBO_TEAMS[draft.teamId].shortName}에 등번호 #${draft.uniformNumber} 사용 선수(${numConflict.name})가 이미 존재합니다.`
      );
    }
  }

  // Build crisp Before -> After diff list
  const diffs: EditorFieldDiff[] = [];
  const pushDiff = (field: string, label: string, b: unknown, a: unknown) => {
    const bs = b === undefined || b === null || b === '' ? '없음' : String(b);
    const as = a === undefined || a === null || a === '' ? '없음' : String(a);
    if (bs !== as) diffs.push({ field, label, before: bs, after: as });
  };

  const origDraft = playerToEditorDraft(original);
  pushDiff('name', '이름', origDraft.name, trimmedName);
  pushDiff('birthDate', '생년월일', origDraft.birthDate, draft.birthDate);
  pushDiff('nationality', '국적', origDraft.nationality, draft.nationality.trim());
  pushDiff('category', '신분 구분', origDraft.category, draft.category);
  pushDiff('heightCm', '신장(cm)', origDraft.heightCm, draft.heightCm);
  pushDiff('weightKg', '체중(kg)', origDraft.weightKg, draft.weightKg);
  pushDiff('throws', '투구손', origDraft.throws, draft.throws);
  pushDiff('bats', '타격손', origDraft.bats, draft.bats);
  if (draft.armSlot !== undefined) pushDiff('armSlot', '투구폼', origDraft.armSlot || '기본', draft.armSlot || '기본');
  if (draft.school !== undefined) pushDiff('school', '출신 학교', origDraft.school, draft.school.trim());
  if (draft.debutYear !== undefined) pushDiff('debutYear', '1군 데뷔 연도', origDraft.debutYear, draft.debutYear);
  if (draft.draftYear !== undefined) pushDiff('draftYear', '입단(드래프트) 연도', origDraft.draftYear, draft.draftYear);
  pushDiff('uniformNumber', '등번호', origDraft.uniformNumber, draft.uniformNumber);
  pushDiff('ability', '오버롤(OVR)', origDraft.ability, draft.ability);
  pushDiff('potential', '포텐셜(POT)', origDraft.potential, draft.potential);
  if (draft.role === '타자') {
    pushDiff('contactProxy', '컨택', origDraft.contactProxy, draft.contactProxy);
    pushDiff('powerProxy', '파워', origDraft.powerProxy, draft.powerProxy);
    pushDiff('eyeProxy', '선구안', origDraft.eyeProxy, draft.eyeProxy);
    pushDiff('speedProxy', '주루', origDraft.speedProxy, draft.speedProxy);
    pushDiff('defenseProxy', '수비', origDraft.defenseProxy, draft.defenseProxy);
    pushDiff('position', '주 포지션', origDraft.position, draft.position);
    pushDiff(
      'secondaryPositions',
      '보조 포지션',
      origDraft.secondaryPositions.join(', '),
      draft.secondaryPositions.filter((s) => s !== draft.position).join(', ')
    );
    const profChanges: string[] = [];
    for (const pos of ALL_HITTER_LINEUP_POSITIONS) {
      const bVal = Math.round(origDraft.positionProficiency[pos] ?? 0);
      const aVal = Math.round(draft.positionProficiency[pos] ?? 0);
      if (bVal !== aVal) profChanges.push(`${pos}:${bVal}→${aVal}`);
    }
    if (profChanges.length > 0) {
      diffs.push({
        field: 'positionProficiency',
        label: '포지션별 숙련도',
        before: '기존 숙련도',
        after: profChanges.join(', '),
      });
    }
  } else {
    pushDiff('stuffProxy', '구위', origDraft.stuffProxy, draft.stuffProxy);
    pushDiff('controlProxy', '제구', origDraft.controlProxy, draft.controlProxy);
    pushDiff('movementProxy', '무브먼트', origDraft.movementProxy, draft.movementProxy);
    pushDiff('staminaProxy', '스태미나', origDraft.staminaProxy, draft.staminaProxy);
    pushDiff('position', '투수 포지션', origDraft.position, draft.position);
    pushDiff('pitchRole', '투수 보직', origDraft.pitchRole, draft.pitchRole);
  }
  pushDiff('teamId', '소속 구단', KBO_TEAMS[origDraft.teamId].shortName, KBO_TEAMS[draft.teamId].shortName);
  if (draft.category === '국내' && isMilitaryServing(draft.militaryStatus) && draft.rosterTier !== '대기') {
    errors.push('군 복무 중 선수의 로스터 등급은 "대기"로 고정됩니다. 병역 상태를 먼저 변경해 주세요.');
  }
  pushDiff('rosterTier', '로스터 등급', origDraft.rosterTier, draft.rosterTier);
  pushDiff('militaryStatus', '병역 상태', origDraft.militaryStatus, draft.militaryStatus);
  if (draft.militaryServiceBranch && isMilitaryServing(draft.militaryStatus)) {
    pushDiff(
      'militaryServiceBranch',
      '복무 형태',
      isMilitaryServing(origDraft.militaryStatus) ? origDraft.militaryServiceBranch : '',
      draft.militaryServiceBranch
    );
  }
  pushDiff('militaryDischargeDate', '전역 예정일', origDraft.militaryDischargeDate, draft.militaryDischargeDate);
  const salUnit = draft.category === '국내' ? '억' : '$';
  pushDiff('annualSalary', `연봉(${salUnit})`, origDraft.annualSalary, draft.annualSalary);
  pushDiff('signingBonus', `계약금(${salUnit})`, origDraft.signingBonus, draft.signingBonus);
  if (draft.category === '국내') {
    pushDiff(
      'incentiveTotalBillion',
      '옵션 총액(억)',
      origDraft.incentiveTotalBillion,
      Number((draft.incentiveTotalBillion ?? 0).toFixed(2))
    );
  }
  if (draft.clearPendingExtension && original.contract.pendingExtension) {
    diffs.push({
      field: 'pendingExtension',
      label: '예약 비FA 다년계약',
      before: `${original.contract.pendingExtension.startSeason}~${original.contract.pendingExtension.endSeason} (${original.contract.pendingExtension.totalValue}억)`,
      after: '해제',
    });
  }
  pushDiff('years', '계약 기간(년)', origDraft.years, draft.years);
  pushDiff('yearsRemaining', '잔여 기간(년)', origDraft.yearsRemaining, draft.yearsRemaining);
  pushDiff('isFAEligible', 'FA 자격', origDraft.isFAEligible ? '취득' : '미취득', draft.isFAEligible ? '취득' : '미취득');
  pushDiff('faGrade', 'FA 등급', origDraft.faGrade || '미지정', draft.faGrade || '미지정');
  pushDiff(
    'injury',
    '부상 상태',
    origDraft.hasInjury ? `${origDraft.injuryDescription}(${origDraft.injurySeverity}/${origDraft.injuryDaysRemaining}일)` : '건강',
    draft.hasInjury ? `${draft.injuryDescription}(${draft.injurySeverity}/${draft.injuryDaysRemaining}일)` : '건강'
  );
  pushDiff('fatigue', '피로도', origDraft.fatigue, draft.fatigue);
  pushDiff('form', '컨디션(폼)', origDraft.form, draft.form);
  pushDiff('morale', '사기', origDraft.morale, draft.morale);
  pushDiff('dissatisfaction', '불만도', origDraft.dissatisfaction, draft.dissatisfaction);
  pushDiff('hiddenTrait', '선수 특성', origDraft.hiddenTrait || '없음', draft.hiddenTrait || '없음');
  if ((origDraft.licensedPhotoUrl ?? '').trim() !== (draft.licensedPhotoUrl ?? '').trim()) {
    diffs.push({
      field: 'licensedPhotoUrl',
      label: '프로필 사진',
      before: formatEditorImageSummary(origDraft.licensedPhotoUrl, '기본 프로필'),
      after: formatEditorImageSummary(draft.licensedPhotoUrl, '기본 프로필'),
    });
  }

  // OOTP 세부 능력치 변경 비교
  const oB = origDraft.ootpRatings;
  const oA = draft.ootpRatings;
  if (oB && oA) {
    if (oB.batting && oA.batting) {
      const batPairs: [keyof Pick<NonNullable<OotpPlayerRatings['batting']>, 'babip' | 'avoidK' | 'gapPower' | 'hrPower' | 'eye' | 'vsLHP' | 'vsRHP'>, string][] = [
        ['babip', 'BABIP'],
        ['avoidK', '삼진 회피'],
        ['gapPower', '갭 파워'],
        ['hrPower', '홈런 파워'],
        ['eye', '선구안'],
        ['vsLHP', '좌완 상대'],
        ['vsRHP', '우완 상대'],
      ];
      for (const [k, label] of batPairs) {
        pushDiff(`ootp.bat.${k}`, `타격:${label}`, `${oB.batting[k].cur}/${oB.batting[k].pot}`, `${oA.batting[k].cur}/${oA.batting[k].pot}`);
      }
      pushDiff('ootp.bat.sacBunt', '희생번트', oB.batting.sacBunt, oA.batting.sacBunt);
      pushDiff('ootp.bat.buntForHit', '기습번트', oB.batting.buntForHit, oA.batting.buntForHit);
    }
    if (oB.pitching && oA.pitching) {
      const pitPairs: [keyof Pick<NonNullable<OotpPlayerRatings['pitching']>, 'stuff' | 'movement' | 'control' | 'hrPrevent' | 'hitPrevent' | 'vsLHB' | 'vsRHB'>, string][] = [
        ['stuff', '구위'],
        ['movement', '무브먼트'],
        ['control', '제구력'],
        ['hrPrevent', '피홈런 억제'],
        ['hitPrevent', '피안타 억제'],
        ['vsLHB', '좌타 상대'],
        ['vsRHB', '우타 상대'],
      ];
      for (const [k, label] of pitPairs) {
        pushDiff(`ootp.pit.${k}`, `투구:${label}`, `${oB.pitching[k].cur}/${oB.pitching[k].pot}`, `${oA.pitching[k].cur}/${oA.pitching[k].pot}`);
      }
      pushDiff('ootp.pit.stamina', '투수 체력', oB.pitching.stamina, oA.pitching.stamina);
      pushDiff('ootp.pit.holdRunner', '주자 견제', oB.pitching.holdRunner, oA.pitching.holdRunner);
      pushDiff('ootp.pit.avgVelo', '평균 구속', oB.pitching.avgVelocityKmh, oA.pitching.avgVelocityKmh);
      pushDiff('ootp.pit.maxVelo', '최고 구속', oB.pitching.maxVelocityKmh, oA.pitching.maxVelocityKmh);
      pushDiff('ootp.pit.gbRate', '땅볼 유도율(%)', oB.pitching.groundballRate, oA.pitching.groundballRate);
      const bPitchStr = oB.pitching.pitches.map((x) => `${x.name}:${x.cur}/${x.pot}(${x.usagePct}%)`).join(', ');
      const aPitchStr = oA.pitching.pitches.map((x) => `${x.name}:${x.cur}/${x.pot}(${x.usagePct}%)`).join(', ');
      pushDiff('ootp.pit.pitches', '구종 구성', bPitchStr, aPitchStr);
    }
    const defKeys: [keyof OotpPlayerRatings['defense'], string][] = [
      ['infieldRange', '내야 범위'],
      ['infieldError', '내야 실책방지'],
      ['infieldArm', '내야 송구'],
      ['turnDP', '병살 처리'],
      ['outfieldRange', '외야 범위'],
      ['outfieldError', '외야 실책방지'],
      ['outfieldArm', '외야 송구'],
      ['catcherBlocking', '포수 블로킹'],
      ['catcherFraming', '포수 프레이밍'],
      ['catcherArm', '포수 송구'],
    ];
    for (const [k, label] of defKeys) {
      pushDiff(`ootp.def.${k}`, `수비:${label}`, oB.defense[k], oA.defense[k]);
    }
    const runKeys: [keyof OotpPlayerRatings['baserunning'], string][] = [
      ['speed', '주력'],
      ['stealTendency', '도루 시도성향'],
      ['stealAbility', '도루 능력'],
      ['baserunning', '주루 판단력'],
    ];
    for (const [k, label] of runKeys) {
      pushDiff(`ootp.run.${k}`, `주루:${label}`, oB.baserunning[k], oA.baserunning[k]);
    }
    const persKeys: [keyof OotpPlayerRatings['personality'], string][] = [
      ['professionalism', '프로의식'],
      ['workEthic', '훈련 태도'],
      ['loyalty', '충성심'],
      ['greed', '금전 선호도'],
      ['leadership', '리더십'],
      ['adaptability', '적응력'],
      ['durability', '내구성'],
    ];
    for (const [k, label] of persKeys) {
      pushDiff(`ootp.pers.${k}`, `성향:${label}`, oB.personality[k], oA.personality[k]);
    }
  }

  // 추가 확장 항목 (이도류 · 성장곡선 · 서비스연수 · 구단소속 · 외국인 적응도)
  if (draft.isTwoWay !== undefined) {
    pushDiff('isTwoWay', '투타겸업(이도류)', original.isTwoWay ? '활성' : '비활성', draft.isTwoWay ? '활성' : '비활성');
  }
  if (draft.isTwoWay && draft.twoWaySecondaryPosition) {
    pushDiff(
      'twoWaySecondaryPosition',
      '이도류 겸업 포지션',
      original.twoWaySecondaryPosition ?? '미지정',
      draft.twoWaySecondaryPosition
    );
  }
  if (draft.growthCurveProfile) {
    pushDiff(
      'growthCurveProfile',
      '성장 곡선',
      original.growthCurveProfile ?? '표준',
      draft.growthCurveProfile
    );
  }
  if (draft.serviceYears !== undefined) {
    pushDiff(
      'serviceYears',
      '1군 서비스 연수',
      `${original.serviceYears ?? 0}시즌`,
      `${clamp(Math.round(draft.serviceYears), 0, 25)}시즌`
    );
  }
  if (draft.clubTenureSeasons !== undefined) {
    pushDiff(
      'clubTenureSeasons',
      '구단 소속 시즌',
      `${original.clubTenureSeasons ?? 0}시즌`,
      `${clamp(Math.round(draft.clubTenureSeasons), 0, 25)}시즌`
    );
  }
  if (draft.category !== '국내' && draft.kboAdaptation !== undefined) {
    pushDiff(
      'kboAdaptation',
      'KBO 적응도',
      Math.round(original.kboAdaptation ?? 75),
      clamp(Math.round(draft.kboAdaptation), 0, 100)
    );
  }
  if (draft.category !== '국내' && draft.foreignAdaptationProfile) {
    pushDiff(
      'foreignAdaptationProfile',
      '외국인 적응 성향',
      original.foreignAdaptationProfile ?? '표준',
      draft.foreignAdaptationProfile
    );
  }

  return { valid: errors.length === 0, errors, warnings, diffs };
}

function removePlayerFromTeamOrders(career: CareerSave, teamId: TeamId, playerId: string): void {
  const ts = career.teams[teamId];
  if (!ts) return;
  ts.lineupOrder = ts.lineupOrder.filter((id) => id !== playerId);
  delete ts.lineupPositions[playerId];
  ts.benchOrder = ts.benchOrder.filter((id) => id !== playerId);
  ts.rotationOrder = ts.rotationOrder.filter((id) => id !== playerId);
  ts.bullpenOrder = ts.bullpenOrder.filter((id) => id !== playerId);
}

function syncPlayerToTeamOrdersInPlace(career: CareerSave, p: Player, prevTeamId: TeamId): void {
  if (prevTeamId !== p.teamId) {
    removePlayerFromTeamOrders(career, prevTeamId, p.id);
  }
  const serving = isMilitaryServing(p.militaryStatus);
  const inactive =
    serving ||
    p.rosterTier === '2군' ||
    p.rosterTier === '육성' ||
    p.rosterTier === '대기' ||
    p.rosterTier === 'FA' ||
    p.rosterTier === '은퇴' ||
    p.rosterTier === '해외이적' ||
    p.rosterTier === '제외후보';

  if (inactive) {
    removePlayerFromTeamOrders(career, p.teamId, p.id);
    reconcileTeamLineupPositionsInPlace(career, p.teamId);
    if (prevTeamId && prevTeamId !== p.teamId) {
      reconcileTeamLineupPositionsInPlace(career, prevTeamId);
    }
    p.gameDayActive = false;
    if (serving && career.pendingFaProtection) {
      career.pendingFaProtection.protectedIds = career.pendingFaProtection.protectedIds.filter(
        (id) => id !== p.id
      );
    }
    return;
  }

  // Active 1군 placement
  const ts = career.teams[p.teamId];
  if (!ts) return;
  p.gameDayActive = true;
  if (p.role === '투수') {
    const isSp = p.position === 'SP' || p.pitchRole === '선발';
    if (isSp) {
      ts.bullpenOrder = ts.bullpenOrder.filter((id) => id !== p.id);
      if (!ts.rotationOrder.includes(p.id)) {
        if (ts.rotationOrder.length < 5) {
          ts.rotationOrder.push(p.id);
        } else if (p.isTwoWay) {
          const weakest = ts.rotationOrder
            .map((id, idx) => ({ id, idx, pl: career.players[id] }))
            .filter((x) => x.pl && !x.pl.isTwoWay)
            .sort((a, b) => (a.pl?.ability ?? 99) - (b.pl?.ability ?? 99))[0];
          if (weakest?.pl) {
            ts.rotationOrder[weakest.idx] = p.id;
            weakest.pl.pitchRole = '롱릴리프';
            if (!ts.bullpenOrder.includes(weakest.pl.id)) ts.bullpenOrder.push(weakest.pl.id);
          } else {
            ts.bullpenOrder.push(p.id);
          }
        } else {
          ts.bullpenOrder.push(p.id);
        }
      }
    } else {
      ts.rotationOrder = ts.rotationOrder.filter((id) => id !== p.id);
      if (!ts.bullpenOrder.includes(p.id)) {
        if (p.position === 'CL' || p.pitchRole === '마무리') ts.bullpenOrder.unshift(p.id);
        else ts.bullpenOrder.push(p.id);
      }
    }
  } else {
    const inLineup = ts.lineupOrder.includes(p.id);
    if (inLineup) {
      // Ensure assigned position is valid & unique if primary changed
      if (!ts.lineupPositions[p.id]) ts.lineupPositions[p.id] = p.position;
      reconcileTeamLineupPositionsInPlace(career, p.teamId);
    } else if (!ts.benchOrder.includes(p.id)) {
      ts.benchOrder.push(p.id);
    }
  }
  if (prevTeamId && prevTeamId !== p.teamId) {
    reconcileTeamLineupPositionsInPlace(career, prevTeamId);
  }
}

/** 화면에 보관하는 에디터 수정 내역 수 (수정한 내용 자체는 개수 제한 없이 유지) */
export const EDITOR_HISTORY_LIMIT = 120;

/** 취소하려는 수정 이전에 같은 대상을 고친 적이 있는지. rest = 이 항목을 뺀 나머지 내역(최신순) */
export function hadEarlierEditorEdit(
  entry: EditorChangeLogEntry,
  rest: EditorChangeLogEntry[],
  types: EditorChangeLogEntry['targetType'][] = [entry.targetType]
): boolean {
  if (entry.hadEarlierEdit !== undefined) return entry.hadEarlierEdit;
  // 예전 기록: 내역이 가득 찼으면 처음 수정이 목록에서 빠졌을 수 있으므로 있었던 것으로 본다
  return (
    rest.length >= EDITOR_HISTORY_LIMIT - 1 ||
    rest.some((h) => types.includes(h.targetType) && h.targetId === entry.targetId)
  );
}

export function applyPlayerEditToCareer(
  career: CareerSave,
  draft: PlayerEditorDraft,
  mode: 'PREGAME' | 'INGAME'
): { nextCareer: CareerSave; logEntry: EditorChangeLogEntry } {
  const original = career.players[draft.id];
  if (!original) throw new Error('수정할 선수를 찾을 수 없습니다.');

  const check = validatePlayerEditorDraft(career, original, draft);
  if (!check.valid) throw new Error(check.errors.join('\n'));
  if (check.diffs.length === 0) throw new Error('변경된 항목이 없습니다.');

  const next = cloneObj(career);
  if (!next.editorOriginals) next.editorOriginals = {};
  if (!next.editorOriginals.players) next.editorOriginals.players = {};
  if (next.editorOriginals.players[original.id] === undefined) {
    next.editorOriginals.players[original.id] = cloneObj(original);
  }

  const prevSnapshot = cloneObj(original);
  const p = next.players[draft.id];
  const prevTeamId = p.teamId;
  const dateIso = getCurrentCareerDate(next).isoDate;

  p.name = draft.name.trim();
  p.birthDate = draft.birthDate ? draft.birthDate : null;
  if (p.birthDate && parseIsoDate(p.birthDate)) {
    p.birthYear = Number(p.birthDate.slice(0, 4));
    const exactAge = calculateKoreanFullAge(p.birthDate, dateIso);
    if (exactAge !== null) p.age = exactAge;
  }
  p.category = draft.category;
  p.nationality = draft.nationality.trim() || (draft.category === '국내' ? '한국' : '미국');
  p.heightCm = draft.heightCm === '' ? null : Math.round(Number(draft.heightCm));
  p.weightKg = draft.weightKg === '' ? null : Math.round(Number(draft.weightKg));
  p.throws = draft.throws === '' ? null : draft.throws;
  p.bats = draft.bats === '' ? null : draft.bats;
  if (p.bats && p.battingProfile) {
    p.battingProfile = {
      ...p.battingProfile,
      bats: p.bats === 'S' ? '양타' : p.bats === 'L' ? '좌타' : '우타',
    };
  }
  if (p.throws && p.pitchRepertoire) {
    const nextRepThrows =
      p.throws === 'L'
        ? '좌투'
        : p.pitchRepertoire.throws.includes('좌')
        ? '우투'
        : p.pitchRepertoire.throws;
    if (nextRepThrows !== p.pitchRepertoire.throws) {
      p.pitchRepertoire = {
        ...p.pitchRepertoire,
        throws: nextRepThrows,
      };
    }
  }
  const isChanged = (field: string) => check.diffs.some((d) => d.field === field);
  if (p.pitchRepertoire && draft.armSlot !== undefined && (isChanged('armSlot') || isChanged('throws'))) {
    const left = p.pitchRepertoire.throws.startsWith('좌');
    const slot = draft.armSlot || undefined;
    p.pitchRepertoire = {
      ...p.pitchRepertoire,
      armSlot: slot,
      throws:
        slot === '언더핸드'
          ? left ? '좌언' : '우언'
          : slot === '사이드암'
          ? left ? '좌사' : '우사'
          : left ? '좌투' : '우투',
    };
  }
  if (isChanged('school')) p.school = draft.school?.trim() || null;
  if (isChanged('debutYear')) p.debutYear = draft.debutYear === '' ? null : Number(draft.debutYear);
  if (isChanged('draftYear')) {
    const year = draft.draftYear === '' ? null : Number(draft.draftYear);
    p.draftYear = year;
    if (p.acquisitionInfo) p.acquisitionInfo = { ...p.acquisitionInfo, draftYear: year ?? undefined };
  }
  p.uniformNumber = draft.uniformNumber === '' ? undefined : Math.round(Number(draft.uniformNumber));
  const trimmedPhotoUrl = (draft.licensedPhotoUrl ?? '').trim();
  p.licensedPhotoUrl = trimmedPhotoUrl.length > 0 ? trimmedPhotoUrl : undefined;
  p.editorPhoto = nextEditorPhotoFlag(original, trimmedPhotoUrl);

  const manualOvrPotChanged =
    Math.round(draft.ability) !== original.ability ||
    Math.round(draft.potential) !== original.potential;
  const hasOotpDiff = check.diffs.some((d) => d.field.startsWith('ootp.'));
  const hasProxyDiff = check.diffs.some((d) => d.field.endsWith('Proxy'));

  p.ability = clamp(Math.round(draft.ability), 1, 99);
  p.potential = clamp(Math.max(p.ability, Math.round(draft.potential)), 1, 99);

  // OOTP 세부 능력치 반영 및 보직 적합도·레거시 v18Ratings/pitchRepertoire 즉시 동기화
  const editedOotp = cloneObj(draft.ootpRatings);
  // Proxy 슬라이더 변경 시 해당 세부 항목을 직접 수정하지 않은 항목만 Proxy 값 반영
  if (hasProxyDiff) {
    const hasDiffField = (field: string) => check.diffs.some((d) => d.field === field);
    if (draft.role === '타자' && editedOotp.batting) {
      if (hasDiffField('contactProxy') && !hasDiffField('ootp.bat.babip') && !hasDiffField('ootp.bat.avoidK')) {
        const v = clamp(Math.round(draft.contactProxy), 1, 100);
        editedOotp.batting.babip.cur = v;
        editedOotp.batting.babip.pot = Math.max(editedOotp.batting.babip.pot, v);
        editedOotp.batting.avoidK.cur = v;
        editedOotp.batting.avoidK.pot = Math.max(editedOotp.batting.avoidK.pot, v);
      }
      if (hasDiffField('powerProxy') && !hasDiffField('ootp.bat.hrPower') && !hasDiffField('ootp.bat.gapPower')) {
        const v = clamp(Math.round(draft.powerProxy), 1, 100);
        editedOotp.batting.hrPower.cur = v;
        editedOotp.batting.hrPower.pot = Math.max(editedOotp.batting.hrPower.pot, v);
        editedOotp.batting.gapPower.cur = v;
        editedOotp.batting.gapPower.pot = Math.max(editedOotp.batting.gapPower.pot, v);
      }
      if (hasDiffField('eyeProxy') && !hasDiffField('ootp.bat.eye')) {
        const v = clamp(Math.round(draft.eyeProxy), 1, 100);
        editedOotp.batting.eye.cur = v;
        editedOotp.batting.eye.pot = Math.max(editedOotp.batting.eye.pot, v);
      }
      if (hasDiffField('speedProxy') && !hasDiffField('ootp.run.speed')) {
        const v = clamp(Math.round(draft.speedProxy), 1, 100);
        editedOotp.baserunning.speed = v;
      }
      if (hasDiffField('defenseProxy') && !hasDiffField('ootp.def.infieldRange') && !hasDiffField('ootp.def.outfieldRange')) {
        const v = clamp(Math.round(draft.defenseProxy), 1, 100);
        editedOotp.defense.infieldRange = v;
        editedOotp.defense.outfieldRange = v;
      }
    } else if (draft.role === '투수' && editedOotp.pitching) {
      if (hasDiffField('stuffProxy') && !hasDiffField('ootp.pit.stuff')) {
        const v = clamp(Math.round(draft.stuffProxy), 1, 100);
        editedOotp.pitching.stuff.cur = v;
        editedOotp.pitching.stuff.pot = Math.max(editedOotp.pitching.stuff.pot, v);
      }
      if (hasDiffField('controlProxy') && !hasDiffField('ootp.pit.control')) {
        const v = clamp(Math.round(draft.controlProxy), 1, 100);
        editedOotp.pitching.control.cur = v;
        editedOotp.pitching.control.pot = Math.max(editedOotp.pitching.control.pot, v);
      }
      if (hasDiffField('movementProxy') && !hasDiffField('ootp.pit.movement') && !hasDiffField('ootp.pit.hrPrevent')) {
        const v = clamp(Math.round(draft.movementProxy), 1, 100);
        editedOotp.pitching.movement.cur = v;
        editedOotp.pitching.movement.pot = Math.max(editedOotp.pitching.movement.pot, v);
        editedOotp.pitching.hrPrevent.cur = v;
        editedOotp.pitching.hrPrevent.pot = Math.max(editedOotp.pitching.hrPrevent.pot, v);
      }
      if (hasDiffField('staminaProxy') && !hasDiffField('ootp.pit.stamina')) {
        editedOotp.pitching.stamina = clamp(Math.round(draft.staminaProxy), 1, 100);
      }
    }
  }
  if (editedOotp.batting) {
    for (const k of ['babip', 'avoidK', 'gapPower', 'hrPower', 'eye', 'vsLHP', 'vsRHP'] as const) {
      editedOotp.batting[k].cur = clamp(Math.round(editedOotp.batting[k].cur), 1, 100);
      editedOotp.batting[k].pot = clamp(Math.max(editedOotp.batting[k].cur, Math.round(editedOotp.batting[k].pot)), editedOotp.batting[k].cur, 100);
    }
    editedOotp.batting.sacBunt = clamp(Math.round(editedOotp.batting.sacBunt), 1, 100);
    editedOotp.batting.buntForHit = clamp(Math.round(editedOotp.batting.buntForHit), 1, 100);
  }
  if (editedOotp.pitching) {
    for (const k of ['stuff', 'movement', 'control', 'hrPrevent', 'hitPrevent', 'vsLHB', 'vsRHB'] as const) {
      editedOotp.pitching[k].cur = clamp(Math.round(editedOotp.pitching[k].cur), 1, 100);
      editedOotp.pitching[k].pot = clamp(Math.max(editedOotp.pitching[k].cur, Math.round(editedOotp.pitching[k].pot)), editedOotp.pitching[k].cur, 100);
    }
    editedOotp.pitching.stamina = clamp(Math.round(editedOotp.pitching.stamina), 1, 100);
    editedOotp.pitching.holdRunner = clamp(Math.round(editedOotp.pitching.holdRunner), 1, 100);
    editedOotp.pitching.avgVelocityKmh = Number(clamp(editedOotp.pitching.avgVelocityKmh, 120, 165).toFixed(1));
    editedOotp.pitching.maxVelocityKmh = Number(clamp(Math.max(editedOotp.pitching.avgVelocityKmh + 1, editedOotp.pitching.maxVelocityKmh), 122, 170).toFixed(1));
    editedOotp.pitching.groundballRate = clamp(Math.round(editedOotp.pitching.groundballRate), 20, 80);
    for (const pt of editedOotp.pitching.pitches) {
      pt.cur = clamp(Math.round(pt.cur), 1, 100);
      pt.pot = clamp(Math.max(pt.cur, Math.round(pt.pot)), pt.cur, 100);
      pt.usagePct = clamp(Math.round(pt.usagePct), 1, 100);
    }
    const fit = evaluatePitcherRoleFit(editedOotp.pitching);
    editedOotp.pitching.starterFit = fit.starterFit;
    editedOotp.pitching.relieverFit = fit.relieverFit;
  }
  for (const k of Object.keys(editedOotp.defense) as (keyof OotpPlayerRatings['defense'])[]) {
    editedOotp.defense[k] = clamp(Math.round(editedOotp.defense[k]), 1, 100);
  }
  for (const k of Object.keys(editedOotp.baserunning) as (keyof OotpPlayerRatings['baserunning'])[]) {
    editedOotp.baserunning[k] = clamp(Math.round(editedOotp.baserunning[k]), 1, 100);
  }
  for (const k of Object.keys(editedOotp.personality) as (keyof OotpPlayerRatings['personality'])[]) {
    editedOotp.personality[k] = clamp(Math.round(editedOotp.personality[k]), 1, 100);
  }

  p.position = draft.position;
  if (p.role === '타자') {
    p.secondaryPositions = Array.from(
      new Set(draft.secondaryPositions.filter((sp) => sp !== draft.position))
    );
    const cleanedProf: Partial<Record<Position, number>> = {};
    for (const pos of ALL_HITTER_LINEUP_POSITIONS) {
      const v = draft.positionProficiency[pos];
      if (typeof v === 'number' && Number.isFinite(v)) {
        cleanedProf[pos] = clamp(Math.round(v), 0, 100);
      }
    }
    p.positionProficiency = cleanedProf;
    ensurePlayerPositionProficiencyInPlace(p);
  } else {
    p.pitchRole = draft.pitchRole;
  }

  if (hasOotpDiff || hasProxyDiff || manualOvrPotChanged) {
    editedOotp.userEdited = true;
  }
  p.ootpRatings = editedOotp;
  // OOTP 세부 능력치만 수정한 경우 포지션·보직 가중치 공식으로 OVR/POT 자동 재산출;
  // OVR/POT를 직접 수정한 경우(세부 능력치 동시 수정 포함) 세부 비율은 보존하되 새 OVR/POT에 맞춰 동기화
  if ((hasOotpDiff || hasProxyDiff) && !manualOvrPotChanged) {
    p.ability = clamp(computeOotpOverall(p), 25, 99);
    p.potential = clamp(Math.max(p.ability, computeOotpPotential(p)), p.ability, 99);
  } else if (manualOvrPotChanged) {
    reconcilePlayerOotpRatingsWithOvrPotInPlace(p);
  }
  syncLegacyRatingsFromOotpInPlace(p, true);

  p.teamId = draft.teamId;
  if (prevTeamId !== draft.teamId) {
    const prevClub = next.teams[prevTeamId];
    if (prevClub?.leadership) {
      if (prevClub.leadership.captainPlayerId === p.id) prevClub.leadership.captainPlayerId = null;
      if (prevClub.leadership.actingCaptainPlayerId === p.id) prevClub.leadership.actingCaptainPlayerId = null;
    }
    const prevCb = next.competitiveBalance?.clubs?.[prevTeamId];
    if (prevCb && prevCb.exceptionPlayerId === p.id) {
      prevCb.exceptionPlayerId = null;
    }
    if (next.pendingFaProtection?.protectedIds?.includes(p.id)) {
      next.pendingFaProtection.protectedIds = next.pendingFaProtection.protectedIds.filter((id) => id !== p.id);
    }
    if (next.tradeBlock?.playerIds?.includes(p.id)) {
      next.tradeBlock.playerIds = next.tradeBlock.playerIds.filter((id) => id !== p.id);
    }
    p.markedForOffseasonRelease = false;
    p.userTradeBlocked = undefined;
    p.franchiseLongTermSigned = false;
    appendPlayerTeamHistoryInPlace(p, draft.teamId, next.season, '에디터 소속 변경', {
      transferDate: dateIso,
      moveType: '트레이드',
      fromTeamId: prevTeamId,
    });
  }

  p.militaryStatus = p.category !== '국내' ? '해당 없음' : draft.militaryStatus;
  p.militaryChangedInGame = true;
  p.militaryDischargeDate = draft.militaryDischargeDate || undefined;
  if (isMilitaryServing(p.militaryStatus)) {
    p.rosterTier = '대기';
    p.militaryServiceBranch = draft.militaryServiceBranch ?? p.militaryServiceBranch ?? '상무';
    p.militaryEnlistDate = p.militaryEnlistDate ?? dateIso;
    p.militaryEnlistedSeason = p.militaryEnlistedSeason ?? next.season;
    p.militaryEnlistedRound = p.militaryEnlistedRound ?? next.gamesPlayed;
    const dischargeYear = draft.militaryDischargeDate
      ? Number(draft.militaryDischargeDate.slice(0, 4))
      : next.season + 2;
    const dischargeMonth = draft.militaryDischargeDate
      ? Number(draft.militaryDischargeDate.slice(5, 7))
      : 6;
    p.militaryReturnSeason = Number.isFinite(dischargeYear) ? dischargeYear : next.season + 2;
    p.militaryReturnRound =
      Number.isFinite(dischargeMonth) && dischargeMonth > 3
        ? Math.min(144, Math.round((dischargeMonth - 3) * 20))
        : 0;
    p.militaryNote = `에디터 ${p.militaryServiceBranch} 복무 설정 (${p.militaryDischargeDate ? `${p.militaryDischargeDate} 전역 예정` : '군보류'})`;
  } else {
    const wasServing = isMilitaryServing(original.militaryStatus);
    // 복무 중 선수를 에디터에서 면제/예술·체육요원/군필 등으로 해제할 때 로스터가 '대기'에 고착되지 않도록 자동 2군 복귀
    p.rosterTier = wasServing && draft.rosterTier === '대기' ? '2군' : draft.rosterTier;
    p.militaryServiceBranch = undefined;
    p.militaryEnlistDate = undefined;
    p.militaryDischargeDate = undefined;
    p.militaryEnlistedSeason = undefined;
    p.militaryEnlistedRound = undefined;
    p.militaryReturnSeason = undefined;
    p.militaryReturnRound = undefined;
    if (next.sangmuApplicantIds?.includes(p.id)) {
      next.sangmuApplicantIds = next.sangmuApplicantIds.filter((id) => id !== p.id);
    }
    if (wasServing && (p.uniformNumber === undefined || p.uniformNumber >= 100)) {
      p.uniformNumber = allocateTeamUniformNumber(
        next.players,
        p.teamId,
        false,
        undefined,
        getTeamRetiredNumbers(next, p.teamId)
      );
    }
    if (p.militaryStatus === '군필' && !p.militaryNote) {
      p.militaryNote = '에디터 병역 필 설정';
    }
  }

  const nextCurrency: 'KRW' | 'USD' = draft.category === '국내' ? 'KRW' : 'USD';
  const nextYears = Math.max(1, Math.round(draft.years));
  const nextYearsRem = Math.max(0, Math.round(draft.yearsRemaining));
  const nextIncentiveTotal =
    nextCurrency === 'KRW'
      ? Number(Math.max(0, draft.incentiveTotalBillion ?? p.contract.incentiveTotalBillion ?? 0).toFixed(2))
      : 0;
  const totalVal = Number(
    (draft.annualSalary * nextYears + draft.signingBonus + nextIncentiveTotal).toFixed(2)
  );
  const contractTermsEdited = check.diffs.some((d) =>
    ['annualSalary', 'signingBonus', 'incentiveTotalBillion', 'years', 'yearsRemaining', 'category'].includes(
      d.field
    )
  );
  const departedRoster =
    p.rosterTier === 'FA' ||
    p.rosterTier === '은퇴' ||
    p.rosterTier === '해외이적' ||
    p.rosterTier === '제외후보';
  const shouldClearPendingExt =
    Boolean(draft.clearPendingExtension) ||
    departedRoster ||
    nextCurrency !== 'KRW' ||
    prevTeamId !== draft.teamId ||
    contractTermsEdited;
  const yearsOrRemEdited = check.diffs.some(
    (d) => d.field === 'years' || d.field === 'yearsRemaining'
  );
  const computedEndSeason =
    yearsOrRemEdited
      ? nextYearsRem > 0
        ? next.season + nextYearsRem - 1
        : Math.max(next.season - 1, p.contract.startSeason ?? next.season)
      : p.contract.endSeason;
  const computedStartSeason =
    yearsOrRemEdited && computedEndSeason !== undefined
      ? computedEndSeason - nextYears + 1
      : p.contract.startSeason;
  p.contract = {
    ...p.contract,
    currency: nextCurrency,
    annualSalary: Number(draft.annualSalary.toFixed(2)),
    signingBonus: Number(draft.signingBonus.toFixed(2)),
    incentiveTotalBillion: nextIncentiveTotal > 0 ? nextIncentiveTotal : undefined,
    incentiveBonusBillion:
      nextIncentiveTotal > 0 ? Number((nextIncentiveTotal / nextYears).toFixed(2)) : undefined,
    years: nextYears,
    yearsRemaining: nextYearsRem,
    startSeason: computedStartSeason,
    endSeason: computedEndSeason,
    totalValue: totalVal,
    isFAEligible: draft.isFAEligible,
    faGrade: draft.faGrade === '' ? null : draft.faGrade,
    status: p.rosterTier === 'FA' ? 'FA' : nextYearsRem <= 0 ? '만료' : '확정',
    pendingExtension: shouldClearPendingExt ? undefined : p.contract.pendingExtension,
  };
  if (p.rosterTier === 'FA') {
    p.formerTeamId = p.formerTeamId ?? prevTeamId;
  }

  if (draft.hasInjury) {
    const days = clamp(Math.round(draft.injuryDaysRemaining), 1, 365);
    const inj: InjuryRecord = {
      id: p.injury?.id ?? `inj-ed-${Date.now()}`,
      playerId: p.id,
      playerName: p.name,
      teamId: p.teamId,
      description: draft.injuryDescription.trim() || '부상 치료 중',
      severity: draft.injurySeverity,
      daysTotal: Math.max(days, p.injury?.daysTotal ?? days),
      daysRemaining: days,
      occurredRound: next.gamesPlayed,
      occurredDate: dateIso,
      rehabProgress: 0,
      medicalClearance: '재활중',
    };
    p.injury = inj;
  } else {
    p.injury = null;
  }

  p.fatigue = clamp(Math.round(draft.fatigue), 0, 100);
  p.form = clamp(Math.round(draft.form), -5, 5);
  p.morale = draft.morale;
  p.dissatisfaction = clamp(Math.round(draft.dissatisfaction), 0, 100);
  p.hiddenTrait = draft.hiddenTrait === '' ? undefined : draft.hiddenTrait;

  // 확장 항목 반영: 투타겸업(이도류) · 성장곡선 · 서비스연수 · 구단소속 · 외국인 적응도
  if (draft.isTwoWay !== undefined) {
    p.isTwoWay = Boolean(draft.isTwoWay);
    if (p.isTwoWay) {
      p.twoWaySecondaryPosition =
        (draft.twoWaySecondaryPosition && draft.twoWaySecondaryPosition !== 'SP' && draft.twoWaySecondaryPosition !== 'RP' && draft.twoWaySecondaryPosition !== 'CL'
          ? draft.twoWaySecondaryPosition
          : p.twoWaySecondaryPosition ?? 'DH');
      if (!p.twoWayAltStats) {
        p.twoWayAltStats = p.role === '투수' ? emptyBatterStats(false) : emptyPitcherStats(false);
      }
      if (!p.twoWayAltPostseasonStats) {
        p.twoWayAltPostseasonStats = p.role === '투수' ? emptyBatterStats(false) : emptyPitcherStats(false);
      }
      // 이미 이도류인 선수의 다른 항목(세부 능력치 등)을 수정할 때는 기존 세부 능력치를 초기화하지 않음
      if (!original.isTwoWay || !p.ootpRatings?.batting || !p.ootpRatings?.pitching) {
        p.ootpRatings = undefined;
        ensurePlayerOotpRatingsInPlace(p);
      }
    } else {
      p.twoWaySecondaryPosition = undefined;
    }
  }
  if (draft.growthCurveProfile) {
    p.growthCurveProfile = draft.growthCurveProfile;
  }
  if (draft.serviceYears !== undefined) {
    p.serviceYears = clamp(Math.round(draft.serviceYears), 0, 25);
  }
  if (draft.clubTenureSeasons !== undefined) {
    p.clubTenureSeasons = clamp(Math.round(draft.clubTenureSeasons), 0, 25);
  }
  if (draft.category !== '국내') {
    if (draft.kboAdaptation !== undefined) {
      p.kboAdaptation = clamp(Math.round(draft.kboAdaptation), 0, 100);
    }
    if (draft.foreignAdaptationProfile) {
      p.foreignAdaptationProfile = draft.foreignAdaptationProfile;
    }
  }

  if (isDepartedOrNonClubTier(p.rosterTier)) {
    detachDepartedPlayerFromClubInPlace(next, p, prevTeamId);
  } else {
    ensurePlayerUniformNumberUniqueInPlace(next.players, p, getTeamRetiredNumbers(next, p.teamId));
  }
  syncPlayerToTeamOrdersInPlace(next, p, prevTeamId);
  enforceOvrPotInvariantInPlace(next.players);
  syncAllAgesToDateInPlace(next);

  // 해외이적 상태인 선수를 에디터에서 개명·수정하면 해외파 추적 명단·복귀풀·MLB 현황에도 동기화
  if (p.rosterTier === '해외이적' || original.name !== p.name) {
    const pPerm = p.permanentId ?? p.id;
    let touchedOverseas = false;
    for (const ov of next.amateurAndOverseas?.overseasPlayers ?? []) {
      if (ov.sourceKboPlayerId === p.id || ov.permanentId === pPerm) {
        ov.name = p.name;
        if (p.rosterTier === '해외이적') {
          ov.ability = p.ability;
          ov.potential = p.potential;
          ov.age = p.age;
          ov.position = p.position;
          ov.role = p.role;
        }
        touchedOverseas = true;
      }
    }
    for (const pool of next.overseasReturnPool ?? []) {
      if (pool.permanentId === pPerm || (original.name !== p.name && pool.playerName === original.name)) {
        pool.playerName = p.name;
      }
    }
    for (const exp of next.mlbExports ?? []) {
      if (exp.permanentId === pPerm || (original.name !== p.name && exp.playerName === original.name)) {
        exp.playerName = p.name;
        exp.position = p.position;
        exp.role = p.role;
      }
    }
    if (touchedOverseas) {
      syncMlbExportsWithOverseasInPlace(next);
    }
  }

  const logEntry: EditorChangeLogEntry = {
    id: `ed-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    mode,
    targetType: 'PLAYER',
    targetId: p.id,
    targetLabel: `${KBO_TEAMS[p.teamId].shortName} ${p.name} (${p.position})`,
    summary: `${p.name} 수정 (${check.diffs.length}개 항목: ${check.diffs.slice(0, 3).map((d) => d.label).join(', ')}${check.diffs.length > 3 ? ' 외' : ''})`,
    diffs: check.diffs,
    prevSnapshot,
    hadEarlierEdit: career.editorOriginals?.players?.[p.id] !== undefined,
  };
  next.editorHistory = [logEntry, ...(next.editorHistory ?? [])].slice(0, EDITOR_HISTORY_LIMIT);
  next.updatedAt = new Date().toISOString();

  return { nextCareer: next, logEntry };
}

export function validateNewPlayerForm(
  career: CareerSave,
  form: NewPlayerEditorForm
): { valid: boolean; errors: string[]; diffs: EditorFieldDiff[] } {
  const errors: string[] = [];
  const trimmedName = form.name.trim();
  if (!trimmedName) errors.push('선수 이름을 입력해 주세요.');
  if (form.birthDate) {
    if (!parseIsoDate(form.birthDate)) {
      errors.push('생년월일 형식은 YYYY-MM-DD 여야 합니다.');
    } else {
      const y = Number(form.birthDate.slice(0, 4));
      const minBirthYear = 1950;
      const maxBirthYear = Math.max(2015, (career.season || 2027) - 15);
      if (y < minBirthYear || y > maxBirthYear) {
        errors.push(`생년월일 출생연도는 ${minBirthYear}~${maxBirthYear} 사이여야 합니다.`);
      }
    }
  }
  if (!Number.isFinite(form.ability) || form.ability < 1 || form.ability > 99) errors.push('오버롤은 1~99 범위여야 합니다.');
  if (!Number.isFinite(form.potential) || form.potential < 1 || form.potential > 99) errors.push('포텐셜은 1~99 범위여야 합니다.');
  if (Number.isFinite(form.ability) && Number.isFinite(form.potential) && form.ability > form.potential) {
    errors.push('오버롤(OVR)은 포텐셜(POT)을 초과할 수 없습니다.');
  }
  const minSal = getKboMinSalaryBillion(career.season);
  if (
    !Number.isFinite(form.annualSalary) ||
    (form.annualSalary < minSal &&
      form.rosterTier !== 'FA' &&
      form.rosterTier !== '은퇴' &&
      form.rosterTier !== '해외이적')
  ) {
    errors.push(`${career.season}시즌 최저 연봉(${minSal}억 원) 이상으로 입력해 주세요.`);
  }
  if (!Number.isFinite(form.years) || form.years < 1 || form.years > 12) errors.push('계약 기간은 1~12년 범위여야 합니다.');
  if (form.licensedPhotoUrl && !isValidEditorImageUrl(form.licensedPhotoUrl)) {
    errors.push('프로필 사진 URL 형식이 올바르지 않습니다 (이미지 업로드 또는 http(s)://, /경로 입력).');
  }

  const normName = trimmedName.replace(/\s+/g, '');
  const dup = Object.values(career.players).find(
    (other) =>
      other.rosterTier !== '은퇴' &&
      other.rosterTier !== '해외이적' &&
      other.name.replace(/\s+/g, '') === normName &&
      ((form.birthDate && other.birthDate === form.birthDate) || other.teamId === form.teamId)
  );
  if (dup) {
    errors.push(`이미 동일 선수(${KBO_TEAMS[dup.teamId].shortName} ${dup.name})가 등록되어 있습니다.`);
  }

  const diffs: EditorFieldDiff[] = [
    { field: 'name', label: '신규 선수명', before: '미등록', after: trimmedName || '-' },
    { field: 'teamId', label: '소속 구단', before: '-', after: `${KBO_TEAMS[form.teamId].name} (${form.rosterTier})` },
    {
      field: 'position',
      label: '포지션 · 보직',
      before: '-',
      after: form.role === '투수' ? `${form.position} (${form.pitchRole})` : `${form.position}${form.secondaryPositions.length ? ` / 보조: ${form.secondaryPositions.join(',')}` : ''}`,
    },
    { field: 'ratings', label: '능력치 (OVR/POT)', before: '-', after: `${form.ability} / ${form.potential}` },
    { field: 'military', label: '병역 상태', before: '-', after: form.category !== '국내' ? '해당 없음' : form.militaryStatus },
    { field: 'contract', label: '계약 조건', before: '-', after: `${form.years}년 연봉 ${form.annualSalary.toFixed(2)}억` },
    ...((form.licensedPhotoUrl ?? '').trim()
      ? [
          {
            field: 'licensedPhotoUrl',
            label: '프로필 사진',
            before: '기본 실루엣',
            after: formatEditorImageSummary(form.licensedPhotoUrl, '기본 실루엣'),
          },
        ]
      : []),
  ];

  return { valid: errors.length === 0, errors, diffs };
}

export function createNewPlayerInCareer(
  career: CareerSave,
  form: NewPlayerEditorForm,
  mode: 'PREGAME' | 'INGAME'
): { nextCareer: CareerSave; createdPlayer: Player; logEntry: EditorChangeLogEntry } {
  const check = validateNewPlayerForm(career, form);
  if (!check.valid) throw new Error(check.errors.join('\n'));

  const next = cloneObj(career);
  const dateIso = getCurrentCareerDate(next).isoDate;
  const pid = `ed-custom-${form.teamId}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  const birthDate = form.birthDate && parseIsoDate(form.birthDate) ? form.birthDate : null;
  const birthYear = birthDate ? Number(birthDate.slice(0, 4)) : next.season - 22;
  const age = birthDate ? (calculateKoreanFullAge(birthDate, dateIso) ?? 22) : 22;
  const milStatus: MilitaryStatus = form.category !== '국내' ? '해당 없음' : form.militaryStatus;
  const serving = isMilitaryServing(milStatus);
  const rosterTier: RosterTier = serving ? '대기' : form.rosterTier;

  const isForeignNew = form.category !== '국내';
  const contractYears = Math.round(form.years);
  const storedAnnualSalary = isForeignNew
    ? form.annualSalary >= 10000
      ? Math.round(form.annualSalary)
      : Math.round((form.annualSalary * 100_000_000) / 1350)
    : Number(form.annualSalary.toFixed(2));
  const storedTotalValue = isForeignNew
    ? Math.round(storedAnnualSalary * contractYears)
    : Number((storedAnnualSalary * contractYears).toFixed(2));

  const newPlayer: Player = {
    id: pid,
    originType: 'real',
    permanentId: `KBO-CUSTOM-${pid}`,
    name: form.name.trim(),
    teamId: form.teamId,
    formerTeamId: rosterTier === 'FA' ? form.teamId : undefined,
    category: form.category,
    role: form.role,
    position: form.position,
    pitchRole: form.role === '투수' ? form.pitchRole : undefined,
    secondaryPositions:
      form.role === '타자'
        ? Array.from(new Set(form.secondaryPositions.filter((s) => s !== form.position)))
        : undefined,
    age,
    birthYear,
    birthDate,
    heightCm: form.heightCm === '' ? null : Math.round(Number(form.heightCm)),
    weightKg: form.weightKg === '' ? null : Math.round(Number(form.weightKg)),
    throws: form.throws,
    bats: form.bats,
    school: form.school.trim() || null,
    nationality: form.nationality.trim() || (form.category === '국내' ? '한국' : '미국'),
    uniformNumber: form.uniformNumber === '' ? undefined : Math.round(Number(form.uniformNumber)),
    ability: clamp(Math.round(form.ability), 1, 99),
    potential: clamp(Math.max(Math.round(form.ability), Math.round(form.potential)), 1, 99),
    abilityStatus: '확정',
    form: 0,
    fatigue: 0,
    lastPitchedRound: 0,
    consecutiveAppearances: 0,
    rosterTier,
    gameDayActive: rosterTier === '1군',
    militaryStatus: milStatus,
    militaryChangedInGame: true,
    militaryNote: serving ? '에디터 신규 생성 (군 복무 중)' : `에디터 신규 생성 (${milStatus})`,
    contract: {
      status: rosterTier === 'FA' ? 'FA' : '확정',
      currency: isForeignNew ? 'USD' : 'KRW',
      years: contractYears,
      yearsRemaining: contractYears,
      annualSalary: storedAnnualSalary,
      signingBonus: 0,
      totalValue: storedTotalValue,
      startSeason: next.season,
      endSeason: next.season + contractYears - 1,
      isFAEligible: false,
      faGrade: null,
      note: '단장 에디터 신규 생성 선수',
    },
    injury: null,
    morale: '보통',
    dissatisfaction: 0,
    trainingFocus: null,
    serviceYears: 1,
    clubTenureSeasons: 1,
    seasonRatingDelta: 0,
    lastEvaluatedAtTeamGames: next.gamesPlayed,
    hiddenTrait: form.hiddenTrait === '' ? undefined : form.hiddenTrait,
    licensedPhotoUrl: (form.licensedPhotoUrl ?? '').trim() || undefined,
    editorPhoto: nextEditorPhotoFlag(null, form.licensedPhotoUrl),
    stats: form.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false),
    postseasonStats: form.role === '타자' ? emptyBatterStats(false) : emptyPitcherStats(false),
    careerTeamHistory: [
      {
        teamId: form.teamId,
        teamLabel: KBO_TEAMS[form.teamId].shortName,
        fromSeason: next.season,
        toSeason: next.season,
        moveType: '신인 드래프트',
        transferDate: dateIso,
        note: '단장 에디터 신규 등록',
      },
    ],
    dataVerification: {
      verifiedAt: dateIso,
      bioSource: '단장 에디터 직접 생성',
    },
  };

  if (newPlayer.role === '타자') {
    ensurePlayerPositionProficiencyInPlace(newPlayer);
  }
  // OVR/POT·포지션·보직에 맞춰 현실적 구속·체력·주력·수비 세부 능력치를 생성한 뒤 레거시 프록시 동기화
  ensurePlayerOotpRatingsInPlace(newPlayer);
  syncLegacyRatingsFromOotpInPlace(newPlayer, true);
  newPlayer.originType = 'virtual';

  next.players[newPlayer.id] = newPlayer;
  if (!isDepartedOrNonClubTier(newPlayer.rosterTier)) {
    ensurePlayerUniformNumberUniqueInPlace(next.players, newPlayer, getTeamRetiredNumbers(next, newPlayer.teamId));
  }
  if (!next.editorOriginals) next.editorOriginals = {};
  if (!next.editorOriginals.players) next.editorOriginals.players = {};
  next.editorOriginals.players[newPlayer.id] = null; // null = created by editor

  syncPlayerToTeamOrdersInPlace(next, newPlayer, newPlayer.teamId);
  enforceOvrPotInvariantInPlace(next.players);

  const logEntry: EditorChangeLogEntry = {
    id: `ed-new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    mode,
    targetType: 'NEW_PLAYER',
    targetId: newPlayer.id,
    targetLabel: `${KBO_TEAMS[newPlayer.teamId].shortName} ${newPlayer.name} (${newPlayer.position})`,
    summary: `신규 선수 생성: ${KBO_TEAMS[newPlayer.teamId].shortName} ${newPlayer.name} (${newPlayer.position} · OVR ${newPlayer.ability}/${newPlayer.potential})`,
    diffs: check.diffs,
    prevSnapshot: null,
  };
  next.editorHistory = [logEntry, ...(next.editorHistory ?? [])].slice(0, EDITOR_HISTORY_LIMIT);
  next.updatedAt = new Date().toISOString();

  return { nextCareer: next, createdPlayer: newPlayer, logEntry };
}

export function applyOverseasEditToCareer(
  career: CareerSave,
  draft: OverseasEditorDraft,
  mode: 'PREGAME' | 'INGAME'
): { nextCareer: CareerSave; logEntry: EditorChangeLogEntry; updatedOverseas: OverseasPlayerRecord } {
  const list = career.amateurAndOverseas?.overseasPlayers ?? [];
  const origIdx = list.findIndex((o) => o.permanentId === draft.permanentId);
  if (origIdx < 0) throw new Error('대상 해외 진출 선수를 찾을 수 없습니다.');
  const orig = list[origIdx];

  if (!draft.name.trim()) throw new Error('선수 이름을 입력해 주세요.');
  if (draft.birthDate) {
    if (!parseIsoDate(draft.birthDate)) {
      throw new Error('생년월일 형식이 올바르지 않습니다 (YYYY-MM-DD 형식 입력).');
    }
    const y = Number(draft.birthDate.slice(0, 4));
    const minBirthYear = 1950;
    const maxBirthYear = Math.max(2015, (career.season || 2027) - 15);
    if (y < minBirthYear || y > maxBirthYear) {
      throw new Error(`생년월일 출생연도는 ${minBirthYear}~${maxBirthYear} 사이여야 합니다.`);
    }
  }
  if (draft.ability < 1 || draft.ability > 99 || draft.potential < 1 || draft.potential > 99) {
    throw new Error('오버롤과 포텐셜은 1~99 범위여야 합니다.');
  }
  if (draft.ability > draft.potential) throw new Error('오버롤은 포텐셜보다 클 수 없습니다.');

  const diffs: EditorFieldDiff[] = [];
  const push = (field: string, label: string, b: unknown, a: unknown) => {
    const bs = b === undefined || b === null || b === '' ? '없음' : String(b);
    const as = a === undefined || a === null || a === '' ? '없음' : String(a);
    if (bs !== as) diffs.push({ field, label, before: bs, after: as });
  };
  push('name', '이름', orig.name, draft.name.trim());
  push('birthDate', '생년월일', orig.birthDate ?? '', draft.birthDate ?? '');
  push('age', '나이', orig.age, Math.round(draft.age));
  push('role', '역할', orig.role, draft.role);
  push('league', '해외 리그', orig.league, draft.league);
  push('clubName', '해외 소속팀', orig.clubName, draft.clubName.trim());
  push('position', '포지션', orig.position, draft.position);
  push('ability', '오버롤', orig.ability, draft.ability);
  push('potential', '포텐셜', orig.potential, draft.potential);
  push('originalKboTeamId', 'KBO 원소속', orig.originalKboTeamId ?? '없음', draft.originalKboTeamId || '없음');
  push(
    'annualSalaryUsdThousands',
    '연봉(천 USD)',
    Math.round(orig.annualSalaryUsdThousands ?? 0),
    Math.max(0, Math.round(draft.annualSalaryUsdThousands))
  );
  push(
    'contractYearsRemaining',
    '잔여 계약(년)',
    Math.round(orig.contractYearsRemaining ?? 0),
    Math.max(0, Math.round(draft.contractYearsRemaining))
  );
  const normMil = (s?: string) => (s === '복무중' ? '복무 중' : s ?? '미확인');
  push('militaryStatus', '병역 상태', normMil(orig.militaryStatus), normMil(draft.militaryStatus));
  if (draft.photoUrl !== undefined) {
    push('photoUrl', '프로필 사진', orig.photoUrl ? '지정됨' : '기본', draft.photoUrl.trim() ? (draft.photoUrl.trim() === orig.photoUrl ? '지정됨' : '새 사진') : '기본');
  }
  push(
    'returnRestrictionActive',
    '제107조 2년 제한',
    orig.returnRestrictionActive ? '적용 중' : '해제',
    draft.returnRestrictionActive ? '적용 중' : '해제'
  );
  if (diffs.length === 0) throw new Error('변경된 항목이 없습니다.');

  const next = cloneObj(career);
  if (!next.editorOriginals) next.editorOriginals = {};
  if (!next.editorOriginals.overseas) next.editorOriginals.overseas = {};
  if (!next.editorOriginals.overseas[orig.permanentId]) {
    next.editorOriginals.overseas[orig.permanentId] = cloneObj(orig);
  }

  const target = next.amateurAndOverseas!.overseasPlayers[origIdx];
  target.name = draft.name.trim();
  target.birthDate = draft.birthDate && parseIsoDate(draft.birthDate) ? draft.birthDate : target.birthDate;
  if (target.birthDate) target.birthYear = Number(target.birthDate.slice(0, 4));
  target.age = clamp(Math.round(draft.age), 17, 46);
  target.role = draft.role;
  target.position = draft.position;
  target.ability = clamp(Math.round(draft.ability), 1, 99);
  target.potential = clamp(Math.max(target.ability, Math.round(draft.potential)), 1, 99);
  target.league = normalizeOverseasLeagueLevel(draft.league);
  target.clubName = draft.clubName.trim() || target.clubName;
  target.rosterCompetition = inferClubRosterCompetition(target.clubName);
  if (target.league === 'FA/방출' && target.status === '현역') {
    target.status = '방출대기';
  } else if (target.league !== 'FA/방출' && target.status === '방출대기') {
    target.status = '현역';
  }
  if (target.currentSeasonStats) {
    target.currentSeasonStats.league = target.league;
    target.currentSeasonStats.clubName = target.clubName;
  }
  if (target.seasonStatsByLevel?.[target.league]) {
    target.seasonStatsByLevel[target.league]!.clubName = target.clubName;
  }
  target.originalKboTeamId = draft.originalKboTeamId === '' ? null : draft.originalKboTeamId;
  target.annualSalaryUsdThousands = Math.max(0, Math.round(draft.annualSalaryUsdThousands));
  target.contractYearsRemaining = Math.max(0, Math.round(draft.contractYearsRemaining));
  if (draft.militaryStatus === '예술·체육요원') {
    target.militaryStatus = '면제';
    target.militaryNote = '예술·체육요원';
  } else if (draft.militaryStatus === '입대 예정') {
    target.militaryStatus = '미필';
    target.militaryNote = '입대 예정';
  } else {
    target.militaryStatus =
      draft.militaryStatus === '복무 중' || draft.militaryStatus === '상무복무'
        ? '복무중'
        : draft.militaryStatus === '군필' || draft.militaryStatus === '미필' || draft.militaryStatus === '면제'
        ? draft.militaryStatus
        : undefined;
  }
  target.returnRestrictionActive = draft.returnRestrictionActive;
  if (draft.photoUrl !== undefined) target.photoUrl = draft.photoUrl.trim() ? draft.photoUrl.trim() : undefined;
  // 연결된 해외 복귀 풀 및 원본 KBO 해외이적 레코드도 함께 동기화
  for (const pool of next.overseasReturnPool ?? []) {
    if (pool.permanentId === target.permanentId || pool.playerName === orig.name) {
      pool.playerName = target.name;
      pool.age = target.age;
      pool.ability = target.ability;
      pool.potential = target.potential;
      pool.role = target.role;
      pool.position = target.position;
      pool.originalKboTeamId = target.originalKboTeamId;
    }
  }
  if (target.sourceKboPlayerId && next.players[target.sourceKboPlayerId]) {
    const srcP = next.players[target.sourceKboPlayerId];
    srcP.name = target.name;
    if (srcP.rosterTier === '해외이적') {
      srcP.age = target.age;
      srcP.ability = target.ability;
      srcP.potential = target.potential;
      srcP.role = target.role;
      srcP.position = target.position;
    }
  }
  syncMlbExportsWithOverseasInPlace(next);

  const logEntry: EditorChangeLogEntry = {
    id: `ed-ov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    mode,
    targetType: 'OVERSEAS',
    targetId: target.permanentId,
    targetLabel: `[해외] ${target.name} (${target.league})`,
    summary: `해외 진출 선수 수정: ${target.name} (${diffs.length}개 항목)`,
    diffs,
    prevSnapshot: cloneObj(orig),
    hadEarlierEdit: Boolean(career.editorOriginals?.overseas?.[orig.permanentId]),
  };
  next.editorHistory = [logEntry, ...(next.editorHistory ?? [])].slice(0, EDITOR_HISTORY_LIMIT);
  next.updatedAt = new Date().toISOString();

  return { nextCareer: next, logEntry, updatedOverseas: cloneObj(target) };
}

/** 코치 세부 능력치 한글 라벨 */
export const COACH_SUB_RATING_LABELS: Record<keyof CoachSubRatings, string> = {
  tactics: '경기 전술',
  lineupMgmt: '라인업·선수 활용',
  pitchingChange: '투수 교체·불펜 운용',
  leadership: '리더십',
  playerManagement: '선수 관리',
  tacticalUnderstanding: '전술 이해도',
  stuffCoaching: '구위 지도',
  controlCoaching: '제구·구종 지도',
  development: '투수 성장 지도',
  conditionMgmt: '컨디션·피로 관리',
  contactCoaching: '컨택 지도',
  powerCoaching: '장타 지도',
  eyeCoaching: '선구안 지도',
  slumpCare: '성장·슬럼프 관리',
  framing: '프레이밍·볼배합',
  pitchCalling: '투수 리드',
  catcherDefense: '도루저지·블로킹',
  chemistry: '투포수 호흡',
  infieldDefense: '내야 수비',
  outfieldDefense: '외야 수비',
  errorReduction: '실책 억제',
  baseRunning: '주루·중계 플레이',
  dataAnalysis: '데이터 분석',
  opponentScouting: '상대 전력 분석',
  gamePrep: '경기 준비·게임 플랜',
  feedbackCoaching: '선수 피드백',
  sendJudgment: '홈 쇄도 판단',
  advanceRunning: '추가 진루 유도',
  situationAwareness: '상황 판단',
  signExecution: '작전·사인 전달',
  stealCoaching: '도루 지도',
  startRead: '스타트·투수 동작 파악',
  leadCoaching: '리드·귀루 지도',
  runningTechnique: '베이스 러닝 기술',
  injuryPrevention: '부상 예방',
  strengthTraining: '체력·근력 강화',
  fatigueRecovery: '피로 회복',
  rehabMgmt: '재활 관리',
};

/** 역할별 편집 가능한 코치 세부 능력치 */
export const COACH_ROLE_SUB_KEYS: Record<Coach['role'], (keyof CoachSubRatings)[]> = {
  감독: ['tactics', 'lineupMgmt', 'pitchingChange', 'leadership'],
  수석코치: ['leadership', 'playerManagement', 'tacticalUnderstanding'],
  투수코치: ['stuffCoaching', 'controlCoaching', 'development', 'conditionMgmt'],
  타격코치: ['contactCoaching', 'powerCoaching', 'eyeCoaching', 'slumpCare'],
  배터리코치: ['framing', 'pitchCalling', 'catcherDefense', 'chemistry'],
  수비코치: ['infieldDefense', 'outfieldDefense', 'errorReduction', 'baseRunning'],
  QC코치: ['dataAnalysis', 'opponentScouting', 'gamePrep', 'feedbackCoaching'],
  '3루코치': ['sendJudgment', 'advanceRunning', 'situationAwareness', 'signExecution'],
  주루코치: ['stealCoaching', 'startRead', 'leadCoaching', 'runningTechnique'],
  트레이닝코치: ['injuryPrevention', 'strengthTraining', 'fatigueRecovery', 'rehabMgmt'],
};

function applyCoachPatchInPlace(coach: Coach, patch: CoachEditorPatch): void {
  if (!coach.originalSeedName && coach.name) {
    coach.originalSeedName = coach.name;
  }
  coach.name = patch.name.trim() || coach.name;
  coach.ability = clamp(Math.round(patch.ability), 30, 99);
  if (typeof patch.tacticalRating === 'number') coach.tacticalRating = clamp(Math.round(patch.tacticalRating), 30, 99);
  if (typeof patch.developmentRating === 'number') {
    coach.developmentRating = clamp(Math.round(patch.developmentRating), 30, 99);
  }
  if (patch.subRatings) {
    const next: CoachSubRatings = { ...(coach.subRatings ?? {}) };
    for (const [k, v] of Object.entries(patch.subRatings) as [keyof CoachSubRatings, number | undefined][]) {
      if (typeof v === 'number' && Number.isFinite(v)) next[k] = clamp(Math.round(v), 30, 99);
    }
    coach.subRatings = next;
  }
}

/** 코치 이름·종합/전술/육성·세부 능력치 수정 (프리게임/인게임 공용 · 소속 구단 및 FA 감독·코치 모두 지원) */
export function applyCoachEditToCareer(
  career: CareerSave,
  coachId: string,
  patch: CoachEditorPatch,
  mode: 'PREGAME' | 'INGAME'
): { nextCareer: CareerSave; logEntry: EditorChangeLogEntry } {
  const list =
    patch.teamId === 'FA'
      ? (career.faCoaches ?? [])
      : (career.coaches?.[patch.teamId] ?? []);
  const orig = list.find((c) => c.id === coachId);
  if (!orig) throw new Error('대상 코치를 찾을 수 없습니다.');
  if (!patch.name.trim()) throw new Error('코치 이름을 입력해 주세요.');

  const after = cloneObj(orig);
  applyCoachPatchInPlace(after, patch);
  const diffs: EditorFieldDiff[] = [];
  const push = (field: string, label: string, b: unknown, a: unknown) => {
    const bs = b === undefined || b === null ? '없음' : String(b);
    const as = a === undefined || a === null ? '없음' : String(a);
    if (bs !== as) diffs.push({ field, label, before: bs, after: as });
  };
  push('name', '이름', orig.name, after.name);
  push('ability', '종합 능력', orig.ability, after.ability);
  push('tacticalRating', '전술 능력', orig.tacticalRating, after.tacticalRating);
  push('developmentRating', '육성 능력', orig.developmentRating, after.developmentRating);
  for (const k of Object.keys(COACH_SUB_RATING_LABELS) as (keyof CoachSubRatings)[]) {
    push(`sub.${k}`, COACH_SUB_RATING_LABELS[k], orig.subRatings?.[k], after.subRatings?.[k]);
  }
  if (diffs.length === 0) throw new Error('변경된 항목이 없습니다.');

  const next = cloneObj(career);
  if (mode === 'INGAME') {
    if (!next.editorOriginals) next.editorOriginals = {};
    if (!next.editorOriginals.coaches) next.editorOriginals.coaches = {};
    if (!next.editorOriginals.coaches[coachId]) next.editorOriginals.coaches[coachId] = cloneObj(orig);
  }
  const targetList =
    patch.teamId === 'FA' ? (next.faCoaches ?? []) : next.coaches[patch.teamId];
  const target = targetList.find((c) => c.id === coachId)!;
  const origNameBeforeEdit = target.originalSeedName ?? target.name;
  applyCoachPatchInPlace(target, patch);
  // 소속 구단 코치 이름 변경 시 이미 FA 풀에 동일 원본 시드명이 중복 존재하면 즉시 정리
  if (patch.teamId !== 'FA' && Array.isArray(next.faCoaches) && origNameBeforeEdit) {
    next.faCoaches = next.faCoaches.filter(
      (fc) => (fc.originalSeedName ?? fc.name) !== origNameBeforeEdit
    );
  }

  const teamLabel =
    patch.teamId === 'FA' ? 'FA' : (KBO_TEAMS[patch.teamId]?.shortName ?? patch.teamId);
  const logEntry: EditorChangeLogEntry = {
    id: `ed-coach-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    mode,
    targetType: 'COACH',
    targetId: coachId,
    targetLabel: `[${patch.teamId === 'FA' ? 'FA 코치' : '코치'}] ${teamLabel} ${orig.role} ${target.name}`,
    summary: `${patch.teamId === 'FA' ? 'FA 코치' : '코치'} 수정: ${target.name} (${diffs.length}개 항목)`,
    diffs,
    prevSnapshot: cloneObj(orig),
    hadEarlierEdit: Boolean(career.editorOriginals?.coaches?.[coachId]),
  };
  next.editorHistory = [logEntry, ...(next.editorHistory ?? [])].slice(0, EDITOR_HISTORY_LIMIT);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, logEntry };
}
export function diffClubFinancesDraft(
  career: CareerSave,
  draft: ClubFinancesEditorDraft
): { valid: boolean; errors: string[]; diffs: EditorFieldDiff[] } {
  const errors: string[] = [];
  if (!Number.isFinite(draft.cashBalanceBillion) || draft.cashBalanceBillion < -500 || draft.cashBalanceBillion > 5000) {
    errors.push('보유 현금은 -500억 ~ 5,000억 범위여야 합니다.');
  }
  if (!Number.isFinite(draft.ownerBudgetCapBillion) || draft.ownerBudgetCapBillion < 30 || draft.ownerBudgetCapBillion > 1000) {
    errors.push('구단주 예산 상한은 30억 ~ 1,000억 범위여야 합니다.');
  }
  if (
    !Number.isFinite(draft.krwUnpaidBillion) ||
    draft.krwUnpaidBillion < 0 ||
    !Number.isFinite(draft.usdUnpaid) ||
    draft.usdUnpaid < 0
  ) {
    errors.push('미지급 채무는 0 이상이어야 합니다.');
  }
  const facKeys: (keyof ClubInvestments)[] = [
    'stadiumLevel',
    'academyLevel',
    'marketingLevel',
    'medicalLevel',
  ];
  for (const k of facKeys) {
    const lv = draft.investments[k];
    if (!Number.isFinite(lv) || lv < 1 || lv > 5) errors.push('구단 시설 레벨은 1~5 범위여야 합니다.');
  }

  const f = career.finances;
  const curInv = f.investments ?? DEFAULT_INVESTMENTS;
  const diffs: EditorFieldDiff[] = [];
  const push = (field: string, label: string, b: unknown, a: unknown) => {
    if (String(b) !== String(a)) diffs.push({ field, label, before: String(b), after: String(a) });
  };
  push('cashBalanceBillion', '구단 보유 현금', `${(f.cashBalanceBillion ?? 0).toFixed(1)}억`, `${draft.cashBalanceBillion.toFixed(1)}억`);
  push(
    'ownerBudgetCapBillion',
    '구단주 예산 상한',
    `${(f.ownerBudgetCapBillion ?? 150).toFixed(1)}억`,
    `${draft.ownerBudgetCapBillion.toFixed(1)}억`
  );
  push('ticketPricePolicy', '티켓 가격 정책', f.ticketPricePolicy ?? '표준', draft.ticketPricePolicy);
  push('krwUnpaidBillion', '원화 미지급금', `${(f.krwUnpaidBillion ?? 0).toFixed(1)}억`, `${draft.krwUnpaidBillion.toFixed(1)}억`);
  push(
    'usdUnpaid',
    '외화 미지급금(USD)',
    `$${Math.round(f.usdUnpaid ?? 0).toLocaleString()}`,
    `$${Math.round(draft.usdUnpaid).toLocaleString()}`
  );
  push('stadiumLevel', '구장 시설 Lv', curInv.stadiumLevel, draft.investments.stadiumLevel);
  push('academyLevel', '육성 아카데미 Lv', curInv.academyLevel, draft.investments.academyLevel);
  push('marketingLevel', '마케팅 Lv', curInv.marketingLevel, draft.investments.marketingLevel);
  push('medicalLevel', '메디컬 Lv', curInv.medicalLevel, draft.investments.medicalLevel);

  return { valid: errors.length === 0, errors, diffs };
}

export function applyClubFinancesEditToCareer(
  career: CareerSave,
  draft: ClubFinancesEditorDraft,
  mode: 'PREGAME' | 'INGAME'
): { nextCareer: CareerSave; logEntry: EditorChangeLogEntry } {
  const check = diffClubFinancesDraft(career, draft);
  if (!check.valid) throw new Error(check.errors.join('\n'));
  if (check.diffs.length === 0) throw new Error('변경된 구단 재정·예산 항목이 없습니다.');

  const next = cloneObj(career);
  if (!next.editorOriginals) next.editorOriginals = {};
  if (!next.editorOriginals.finances) {
    next.editorOriginals.finances = cloneObj(career.finances);
  }
  const prevFinances = cloneObj(career.finances);

  next.finances.cashBalanceBillion = Number(draft.cashBalanceBillion.toFixed(2));
  next.finances.ownerBudgetCapBillion = Number(draft.ownerBudgetCapBillion.toFixed(1));
  next.finances.ticketPricePolicy = draft.ticketPricePolicy;
  next.finances.krwUnpaidBillion = Number(draft.krwUnpaidBillion.toFixed(2));
  next.finances.usdUnpaid = Math.round(draft.usdUnpaid);
  next.finances.investments = { ...draft.investments };
  if (next.finances.cashBalanceBillion >= 0) {
    next.finances.spendingFrozenReason = null;
    next.finances.cumulativeDeficitBillion = 0;
  } else {
    next.finances.spendingFrozenReason = `구단 운영 적자(${next.finances.cashBalanceBillion.toFixed(1)}억) 발생 — 신규 대형 FA·외국인 지출 제한`;
    next.finances.cumulativeDeficitBillion = Number(Math.abs(next.finances.cashBalanceBillion).toFixed(2));
  }
  ensureClubFinancesInPlace(next);

  const logEntry: EditorChangeLogEntry = {
    id: `ed-fin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    mode,
    targetType: 'FINANCES',
    targetId: draft.teamId,
    targetLabel: `${KBO_TEAMS[draft.teamId].name} 재정 · 예산`,
    summary: `${KBO_TEAMS[draft.teamId].shortName} 재정·예산 수정 (${check.diffs.length}개 항목)`,
    diffs: check.diffs,
    prevSnapshot: prevFinances,
    hadEarlierEdit: Boolean(career.editorOriginals?.finances),
  };
  next.editorHistory = [logEntry, ...(next.editorHistory ?? [])].slice(0, EDITOR_HISTORY_LIMIT);
  next.updatedAt = new Date().toISOString();

  return { nextCareer: next, logEntry };
}

/** 구단 로고 이미지 변경 또는 기본 로고 복원 (빈 문자열 전달 시 기본 로고로 복원) */
export function applyTeamLogoEditToCareer(
  career: CareerSave,
  teamId: TeamId,
  logoUrl: string,
  mode: 'PREGAME' | 'INGAME'
): { nextCareer: CareerSave; logEntry: EditorChangeLogEntry } {
  const trimmed = logoUrl.trim();
  if (trimmed && !isValidEditorImageUrl(trimmed)) {
    throw new Error('구단 로고 이미지 URL 형식이 올바르지 않습니다 (이미지 업로드 또는 http(s)://, /경로 입력).');
  }

  const prevLogo = career.customTeamLogos?.[teamId] ?? null;
  const nextLogo = trimmed.length > 0 ? trimmed : null;
  if (prevLogo === nextLogo) {
    throw new Error('변경된 구단 로고 이미지가 없습니다.');
  }

  const next = cloneObj(career);
  if (!next.editorOriginals) next.editorOriginals = {};
  if (!next.editorOriginals.teamLogos) next.editorOriginals.teamLogos = {};
  if (next.editorOriginals.teamLogos[teamId] === undefined) {
    next.editorOriginals.teamLogos[teamId] = prevLogo;
  }

  if (!next.customTeamLogos) next.customTeamLogos = {};
  if (nextLogo) {
    next.customTeamLogos[teamId] = nextLogo;
  } else {
    delete next.customTeamLogos[teamId];
  }

  const diffs: EditorFieldDiff[] = [
    {
      field: 'teamLogo',
      label: `${KBO_TEAMS[teamId].shortName} 구단 로고`,
      before: formatEditorImageSummary(prevLogo, '기본 구단 로고'),
      after: formatEditorImageSummary(nextLogo, '기본 구단 로고'),
    },
  ];

  const logEntry: EditorChangeLogEntry = {
    id: `ed-logo-${teamId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    mode,
    targetType: 'TEAM_LOGO',
    targetId: teamId,
    targetLabel: `${KBO_TEAMS[teamId].name} 로고`,
    summary: nextLogo
      ? `${KBO_TEAMS[teamId].shortName} 구단 로고 변경 (${formatEditorImageSummary(nextLogo)})`
      : `${KBO_TEAMS[teamId].shortName} 구단 로고 기본 복원`,
    diffs,
    prevSnapshot: prevLogo,
    hadEarlierEdit: career.editorOriginals?.teamLogos?.[teamId] !== undefined,
  };
  next.editorHistory = [logEntry, ...(next.editorHistory ?? [])].slice(0, EDITOR_HISTORY_LIMIT);
  next.updatedAt = new Date().toISOString();

  return { nextCareer: next, logEntry };
}

/** 구단 홈구장명을 커리어 내 stadiumSystem · customStadiums · expansion 프로필에 일괄 동기화 */
export function syncTeamStadiumNameInCareerInPlace(
  career: CareerSave,
  teamId: TeamId,
  stadiumName: string
): void {
  const trimmed = stadiumName.trim();
  if (!trimmed) return;
  const curId = career.stadiumSystem?.teamOps?.[teamId]?.currentStadiumId;
  if (curId && career.stadiumSystem?.stadiums?.[curId]) {
    career.stadiumSystem.stadiums[curId].name = trimmed;
  }
  if (career.customStadiums?.[teamId]) {
    career.customStadiums[teamId]!.stadiumName = trimmed;
  }
  if (teamId === '신생' && career.expansion?.profile) {
    career.expansion.profile.stadiumName = trimmed;
  }
}

/** 세이브 이름에 들어 있는 내 구단명을 새 이름으로 교체 (사용자가 직접 지은 이름은 그대로) */
function renameClubInCareerLabelInPlace(career: CareerSave, teamId: TeamId, from: string, to: string): void {
  if (teamId !== career.playerTeamId || !from || from === to) return;
  if (career.label?.includes(from)) career.label = career.label.replace(from, to);
}

/**
 * 구단명·약칭·홈구장명 변경 또는 기본값 복원 (빈 문자열이면 해당 항목 기본값 복원)
 * @param patchBase 로스터 패치가 적용 중일 때 그 패치의 구단명 (이 값을 기본값으로 삼음)
 */
export function applyTeamNameEditToCareer(
  career: CareerSave,
  teamId: TeamId,
  name: string,
  shortName: string,
  mode: 'PREGAME' | 'INGAME',
  stadium?: string,
  patchBase?: { name: string; shortName: string; stadium?: string } | null
): { nextCareer: CareerSave; logEntry: EditorChangeLogEntry } {
  const appDef =
    teamId === '신생' && career.expansion?.profile
      ? {
          name: career.expansion.profile.name,
          shortName: career.expansion.profile.shortName,
          stadium: career.expansion.profile.stadiumName || KBO_TEAMS['신생']?.stadium || '신생 구장',
        }
      : getDefaultTeamName(teamId);
  if (!appDef) throw new Error('해당 구단의 구단명·구장명을 변경할 수 없습니다.');
  const def =
    teamId !== '신생' && patchBase
      ? {
          name: patchBase.name || appDef.name,
          shortName: patchBase.shortName || appDef.shortName,
          stadium: patchBase.stadium || appDef.stadium,
        }
      : appDef;
  const trimmedName = name.trim();
  const trimmedShort = shortName.trim();
  const hasStadiumArg = stadium !== undefined;
  const trimmedStadium = hasStadiumArg ? stadium.trim() : undefined;
  if (trimmedName.length > TEAM_NAME_LIMITS.nameMax) {
    throw new Error(`구단명은 최대 ${TEAM_NAME_LIMITS.nameMax}자까지 입력할 수 있습니다.`);
  }
  if (trimmedShort.length > TEAM_NAME_LIMITS.shortNameMax) {
    throw new Error(`약칭은 최대 ${TEAM_NAME_LIMITS.shortNameMax}자까지 입력할 수 있습니다.`);
  }
  if (trimmedStadium !== undefined && trimmedStadium.length > TEAM_NAME_LIMITS.stadiumMax) {
    throw new Error(`구장명은 최대 ${TEAM_NAME_LIMITS.stadiumMax}자까지 입력할 수 있습니다.`);
  }
  const prev = career.customTeamNames?.[teamId] ?? null;
  const curStadiumId = career.stadiumSystem?.teamOps?.[teamId]?.currentStadiumId;
  const savedStadium = curStadiumId ? career.stadiumSystem?.stadiums?.[curStadiumId]?.name : undefined;
  // 구장 데이터가 앱 기본 이름 그대로면 '따로 고친 구장명'이 아님 (패치 적용 중에는 패치 구장명이 현재 이름)
  const currentSystemStadium = savedStadium === appDef.stadium ? undefined : savedStadium;
  const currentEffectiveName = prev?.name ?? def.name;
  const currentEffectiveShort = prev?.shortName ?? def.shortName;
  const currentEffectiveStadium = prev?.stadium ?? currentSystemStadium ?? def.stadium;

  const resolvedName = trimmedName || def.name;
  const resolvedShort = trimmedShort || def.shortName;
  const resolvedStadium = hasStadiumArg
    ? trimmedStadium || def.stadium
    : prev?.stadium ?? currentSystemStadium ?? def.stadium;

  const isDefault =
    teamId !== '신생' &&
    resolvedName === def.name &&
    resolvedShort === def.shortName &&
    resolvedStadium === def.stadium;
  const nextEntry = isDefault
    ? null
    : {
        name: resolvedName,
        shortName: resolvedShort,
        ...(resolvedStadium !== appDef.stadium || def.stadium !== appDef.stadium || teamId === '신생'
          ? { stadium: resolvedStadium }
          : {}),
      };
  if (
    resolvedName === currentEffectiveName &&
    resolvedShort === currentEffectiveShort &&
    resolvedStadium === currentEffectiveStadium
  ) {
    throw new Error('변경된 구단명 또는 구장명이 없습니다.');
  }
  const prevLabel = `${currentEffectiveName} (${currentEffectiveShort}) · ${currentEffectiveStadium}`;
  const nextLabel = `${resolvedName} (${resolvedShort}) · ${resolvedStadium}`;

  const next = cloneObj(career);
  if (!next.editorOriginals) next.editorOriginals = {};
  if (!next.editorOriginals.teamNames) next.editorOriginals.teamNames = {};
  const prevConcrete =
    teamId === '신생'
      ? {
          name: currentEffectiveName,
          shortName: currentEffectiveShort,
          stadium: currentEffectiveStadium,
        }
      : prev
        ? { ...prev }
        : currentSystemStadium && currentSystemStadium !== def.stadium
          ? { name: def.name, shortName: def.shortName, stadium: currentSystemStadium }
          : null;
  if (next.editorOriginals.teamNames[teamId] === undefined) {
    next.editorOriginals.teamNames[teamId] = prevConcrete ? { ...prevConcrete } : null;
  }
  if (!next.customTeamNames) next.customTeamNames = {};
  if (nextEntry) next.customTeamNames[teamId] = nextEntry;
  else delete next.customTeamNames[teamId];
  if (teamId === '신생' && next.expansion?.profile) {
    next.expansion.profile.name = resolvedName;
    next.expansion.profile.shortName = resolvedShort;
  }
  syncTeamStadiumNameInCareerInPlace(next, teamId, resolvedStadium);
  renameClubInCareerLabelInPlace(next, teamId, currentEffectiveName, resolvedName);

  const diffs: EditorChangeLogEntry['diffs'] = [];
  if (resolvedName !== currentEffectiveName || resolvedShort !== currentEffectiveShort) {
    diffs.push({
      field: 'teamName',
      label: '구단명 (약칭)',
      before: `${currentEffectiveName} (${currentEffectiveShort})`,
      after: `${resolvedName} (${resolvedShort})`,
    });
  }
  if (resolvedStadium !== currentEffectiveStadium) {
    diffs.push({
      field: 'stadiumName',
      label: '홈 구장명',
      before: currentEffectiveStadium,
      after: resolvedStadium,
    });
  }

  const logEntry: EditorChangeLogEntry = {
    id: `ed-name-${teamId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    mode,
    targetType: 'TEAM_NAME',
    targetId: teamId,
    targetLabel: `${def.name} 구단·구장명`,
    summary: nextEntry ? `구단·구장명 변경: ${prevLabel} → ${nextLabel}` : `구단·구장명 기본 복원: ${nextLabel}`,
    diffs,
    prevSnapshot:
      teamId === '신생'
        ? prevConcrete
          ? { ...prevConcrete }
          : null
        : prev
          ? { ...prev }
          : null,
    hadEarlierEdit: career.editorOriginals?.teamNames?.[teamId] !== undefined,
  };
  next.editorHistory = [logEntry, ...(next.editorHistory ?? [])].slice(0, EDITOR_HISTORY_LIMIT);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, logEntry };
}

/** 특정 구단 1개의 로고를 에디터 수정 전 원본(기본 로고)으로 복구 */
export function restoreSingleTeamLogoOriginalInCareer(
  career: CareerSave,
  teamId: TeamId
): CareerSave {
  const next = cloneObj(career);
  const orig = next.editorOriginals?.teamLogos?.[teamId];
  if (!next.customTeamLogos) next.customTeamLogos = {};
  if (orig) {
    next.customTeamLogos[teamId] = orig;
  } else {
    delete next.customTeamLogos[teamId];
  }
  if (next.editorOriginals?.teamLogos) {
    delete next.editorOriginals.teamLogos[teamId];
  }
  next.editorHistory = (next.editorHistory ?? []).filter(
    (e) => !(e.targetType === 'TEAM_LOGO' && e.targetId === teamId)
  );
  next.updatedAt = new Date().toISOString();
  return next;
}

/** 직전 에디터 변경 1건 취소 (Undo) */
export function undoLastEditorChangeInCareer(career: CareerSave): {
  nextCareer: CareerSave;
  undoneEntry: EditorChangeLogEntry;
} {
  const hist = career.editorHistory ?? [];
  if (hist.length === 0) throw new Error('취소할 에디터 수정 내역이 없습니다.');

  const latest = hist[0];
  const next = cloneObj(career);
  next.editorHistory = hist.slice(1);

  if (latest.targetType === 'NEW_PLAYER') {
    const target = next.players[latest.targetId];
    if (target) {
      const removedTeamId = target.teamId;
      detachDepartedPlayerFromClubInPlace(next, target, removedTeamId);
      removePlayerFromTeamOrders(next, removedTeamId, target.id);
      delete next.players[latest.targetId];
      reconcileTeamLineupPositionsInPlace(next, removedTeamId);
    }
    if (next.editorOriginals?.players) {
      delete next.editorOriginals.players[latest.targetId];
    }
  } else if (latest.targetType === 'PLAYER' && latest.prevSnapshot) {
    const prevPlayer = cloneObj(latest.prevSnapshot as Player);
    const curPlayer = next.players[latest.targetId];
    if (curPlayer && curPlayer.teamId !== prevPlayer.teamId) {
      const oldTeam = next.teams[curPlayer.teamId];
      if (oldTeam?.leadership) {
        if (oldTeam.leadership.captainPlayerId === curPlayer.id) oldTeam.leadership.captainPlayerId = null;
        if (oldTeam.leadership.actingCaptainPlayerId === curPlayer.id) oldTeam.leadership.actingCaptainPlayerId = null;
      }
      const oldCb = next.competitiveBalance?.clubs?.[curPlayer.teamId];
      if (oldCb && oldCb.exceptionPlayerId === curPlayer.id) oldCb.exceptionPlayerId = null;
      if (next.pendingFaProtection?.protectedIds?.includes(curPlayer.id)) {
        next.pendingFaProtection.protectedIds = next.pendingFaProtection.protectedIds.filter((id) => id !== curPlayer.id);
      }
      if (next.tradeBlock?.playerIds?.includes(curPlayer.id)) {
        next.tradeBlock.playerIds = next.tradeBlock.playerIds.filter((id) => id !== curPlayer.id);
      }
      removePlayerFromTeamOrders(next, curPlayer.teamId, curPlayer.id);
    }
    next.players[prevPlayer.id] = prevPlayer;
    syncPlayerToTeamOrdersInPlace(next, prevPlayer, curPlayer?.teamId ?? prevPlayer.teamId);
    const stillTouched = hadEarlierEditorEdit(latest, next.editorHistory, ['PLAYER', 'NEW_PLAYER']);
    if (!stillTouched && next.editorOriginals?.players) {
      delete next.editorOriginals.players[latest.targetId];
    }
  } else if (latest.targetType === 'OVERSEAS' && latest.prevSnapshot && next.amateurAndOverseas) {
    const prevOv = cloneObj(latest.prevSnapshot as OverseasPlayerRecord);
    const idx = next.amateurAndOverseas.overseasPlayers.findIndex(
      (o) => o.permanentId === prevOv.permanentId
    );
    if (idx >= 0) next.amateurAndOverseas.overseasPlayers[idx] = prevOv;
    syncMlbExportsWithOverseasInPlace(next);
    const stillTouched = hadEarlierEditorEdit(latest, next.editorHistory);
    if (!stillTouched && next.editorOriginals?.overseas) {
      delete next.editorOriginals.overseas[latest.targetId];
    }
  } else if (latest.targetType === 'FINANCES' && latest.prevSnapshot) {
    next.finances = cloneObj(latest.prevSnapshot as CareerSave['finances']);
    ensureClubFinancesInPlace(next);
    if (next.clubFinances?.[next.playerTeamId] && next.finances.cashBalanceBillion !== null) {
      next.clubFinances[next.playerTeamId]!.cashBalanceBillion = next.finances.cashBalanceBillion;
    }
    const stillTouched = hadEarlierEditorEdit(latest, next.editorHistory);
    if (!stillTouched && next.editorOriginals) {
      delete next.editorOriginals.finances;
    }
  } else if (latest.targetType === 'TEAM_LOGO') {
    const tid = latest.targetId as TeamId;
    const prevLogo = (latest.prevSnapshot as string | null | undefined) ?? null;
    if (!next.customTeamLogos) next.customTeamLogos = {};
    if (prevLogo) {
      next.customTeamLogos[tid] = prevLogo;
    } else {
      delete next.customTeamLogos[tid];
    }
    const stillTouched = hadEarlierEditorEdit(latest, next.editorHistory);
    if (!stillTouched && next.editorOriginals?.teamLogos) {
      delete next.editorOriginals.teamLogos[tid];
    }
  } else if (latest.targetType === 'COACH' && latest.prevSnapshot) {
    const prevCoach = cloneObj(latest.prevSnapshot as Coach);
    if (prevCoach.teamId === 'FA') {
      const faList = next.faCoaches ?? [];
      const idx = faList.findIndex((c) => c.id === prevCoach.id);
      if (idx >= 0) faList[idx] = prevCoach;
    } else {
      const list = next.coaches[prevCoach.teamId as TeamId];
      const idx = list ? list.findIndex((c) => c.id === prevCoach.id) : -1;
      if (list && idx >= 0) list[idx] = prevCoach;
    }
    const stillTouched = hadEarlierEditorEdit(latest, next.editorHistory);
    if (!stillTouched && next.editorOriginals?.coaches) delete next.editorOriginals.coaches[latest.targetId];
  } else if (latest.targetType === 'TEAM_NAME') {
    const tid = latest.targetId as TeamId;
    const prevName = (latest.prevSnapshot as { name: string; shortName: string; stadium?: string } | null | undefined) ?? null;
    const def = getDefaultTeamName(tid);
    if (!next.customTeamNames) next.customTeamNames = {};
    const undoneName = next.customTeamNames[tid]?.name ?? KBO_TEAMS[tid].name;
    if (prevName) {
      next.customTeamNames[tid] = { ...prevName };
    } else {
      delete next.customTeamNames[tid];
    }
    const restoredStadium = prevName?.stadium ?? def?.stadium;
    if (restoredStadium) syncTeamStadiumNameInCareerInPlace(next, tid, restoredStadium);
    renameClubInCareerLabelInPlace(next, tid, undoneName, prevName?.name ?? def?.name ?? undoneName);
    if (tid === '신생' && next.expansion?.profile && prevName) {
      next.expansion.profile.name = prevName.name;
      next.expansion.profile.shortName = prevName.shortName;
      if (prevName.stadium) next.expansion.profile.stadiumName = prevName.stadium;
    }
    const stillTouched = hadEarlierEditorEdit(latest, next.editorHistory);
    if (!stillTouched && next.editorOriginals?.teamNames) {
      delete next.editorOriginals.teamNames[tid];
    }
  } else if (latest.targetType === 'TEAM_BULK' && latest.prevSnapshot) {
    const snap = latest.prevSnapshot as Record<string, Player>;
    for (const [pid, prevPl] of Object.entries(snap)) {
      if (next.players[pid]) next.players[pid] = cloneObj(prevPl);
    }
  } else if (latest.targetType === 'PLAYER_STATS' && latest.prevSnapshot) {
    const prevPl = cloneObj(latest.prevSnapshot as Player);
    next.players[prevPl.id] = prevPl;
  } else if (latest.targetType === 'STADIUM' && latest.prevSnapshot) {
    const snap = latest.prevSnapshot as {
      teamId: TeamId;
      stadiumId: string;
      stadium: StadiumEntity;
      teamCapacity: number;
      teamParkFactor: number;
    };
    if (next.stadiumSystem?.stadiums && snap.stadiumId) {
      next.stadiumSystem.stadiums[snap.stadiumId] = cloneObj(snap.stadium);
    }
    if (KBO_TEAMS[snap.teamId]) {
      KBO_TEAMS[snap.teamId].capacity = snap.teamCapacity;
      KBO_TEAMS[snap.teamId].parkFactor = snap.teamParkFactor;
    }
  } else if (latest.targetType === 'CLUB_STATUS' && latest.prevSnapshot) {
    const snap = latest.prevSnapshot as {
      ownerEval?: CareerSave['ownerEval'];
      analyticsStaffBonus?: number;
      tradeDeadlineRound?: number;
    };
    next.ownerEval = snap.ownerEval ? cloneObj(snap.ownerEval) : undefined;
    next.analyticsStaffBonus = snap.analyticsStaffBonus;
    next.tradeDeadlineRound = snap.tradeDeadlineRound;
  } else if (latest.targetType === 'DRAFT' && latest.prevSnapshot) {
    next.draftState = cloneObj(latest.prevSnapshot as CareerSave['draftState']);
  } else if (latest.targetType === 'RETIRED_NUMBER' && latest.prevSnapshot) {
    const snap = latest.prevSnapshot as {
      leagueHistory?: CareerSave['leagueHistory'];
      clubLegendsHof?: CareerSave['clubLegendsHof'];
    };
    if (snap.leagueHistory) next.leagueHistory = cloneObj(snap.leagueHistory);
    if (snap.clubLegendsHof) next.clubLegendsHof = cloneObj(snap.clubLegendsHof);
  }

  enforceOvrPotInvariantInPlace(next.players);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, undoneEntry: latest };
}

function cleanupEditorDepartedClubRefsInPlace(
  career: CareerSave,
  oldTeamId: TeamId,
  playerId: string
): void {
  const oldTeam = career.teams[oldTeamId];
  if (oldTeam?.leadership) {
    if (oldTeam.leadership.captainPlayerId === playerId) oldTeam.leadership.captainPlayerId = null;
    if (oldTeam.leadership.actingCaptainPlayerId === playerId) oldTeam.leadership.actingCaptainPlayerId = null;
  }
  const oldCb = career.competitiveBalance?.clubs?.[oldTeamId];
  if (oldCb && oldCb.exceptionPlayerId === playerId) oldCb.exceptionPlayerId = null;
  if (career.pendingFaProtection?.protectedIds?.includes(playerId)) {
    career.pendingFaProtection.protectedIds = career.pendingFaProtection.protectedIds.filter((id) => id !== playerId);
  }
  if (career.tradeBlock?.playerIds?.includes(playerId)) {
    career.tradeBlock.playerIds = career.tradeBlock.playerIds.filter((id) => id !== playerId);
  }
  removePlayerFromTeamOrders(career, oldTeamId, playerId);
}

/** 특정 선수 1명을 에디터 최초 수정 전 원본으로 복구 */
export function restoreSinglePlayerOriginalInCareer(
  career: CareerSave,
  playerId: string
): CareerSave {
  const origMap = career.editorOriginals?.players;
  if (!origMap || !(playerId in origMap)) {
    throw new Error('이 선수는 에디터로 수정된 이력이 없습니다.');
  }
  const next = cloneObj(career);
  const orig = origMap[playerId];
  const cur = next.players[playerId];
  if (orig === null) {
    const removedTeamId = cur?.teamId;
    if (cur) cleanupEditorDepartedClubRefsInPlace(next, cur.teamId, cur.id);
    delete next.players[playerId];
    if (removedTeamId) reconcileTeamLineupPositionsInPlace(next, removedTeamId);
  } else {
    if (cur && cur.teamId !== orig.teamId) {
      cleanupEditorDepartedClubRefsInPlace(next, cur.teamId, cur.id);
    }
    next.players[playerId] = cloneObj(orig);
    syncPlayerToTeamOrdersInPlace(next, next.players[playerId], cur?.teamId ?? orig.teamId);
  }
  delete next.editorOriginals!.players![playerId];
  next.editorHistory = (next.editorHistory ?? []).filter((e) => e.targetId !== playerId);
  next.updatedAt = new Date().toISOString();
  return next;
}

/** 인게임 에디터로 수정한 모든 선수·해외파·재정을 최초 원본 상태로 일괄 복구 */
export function restoreAllEditorOriginalsInCareer(career: CareerSave): CareerSave {
  const origs = career.editorOriginals;
  if (!origs) throw new Error('복구할 에디터 원본 데이터가 없습니다.');
  const next = cloneObj(career);

  if (origs.players) {
    for (const [pid, origPl] of Object.entries(origs.players)) {
      const cur = next.players[pid];
      if (origPl === null) {
        const removedTeamId = cur?.teamId;
        if (cur) cleanupEditorDepartedClubRefsInPlace(next, cur.teamId, pid);
        delete next.players[pid];
        if (removedTeamId) reconcileTeamLineupPositionsInPlace(next, removedTeamId);
      } else {
        if (cur && cur.teamId !== origPl.teamId) {
          cleanupEditorDepartedClubRefsInPlace(next, cur.teamId, pid);
        }
        next.players[pid] = cloneObj(origPl);
        syncPlayerToTeamOrdersInPlace(next, next.players[pid], cur?.teamId ?? origPl.teamId);
      }
    }
  }
  if (origs.overseas && next.amateurAndOverseas) {
    for (const [permId, origOv] of Object.entries(origs.overseas)) {
      const idx = next.amateurAndOverseas.overseasPlayers.findIndex((o) => o.permanentId === permId);
      if (idx >= 0) next.amateurAndOverseas.overseasPlayers[idx] = cloneObj(origOv);
    }
    syncMlbExportsWithOverseasInPlace(next);
  }
  if (origs.coaches) {
    for (const [coachId, origCoach] of Object.entries(origs.coaches)) {
      const list = next.coaches[origCoach.teamId as TeamId];
      const idx = list ? list.findIndex((c) => c.id === coachId) : -1;
      if (list && idx >= 0) list[idx] = cloneObj(origCoach);
    }
  }
  if (origs.finances) {
    next.finances = cloneObj(origs.finances);
    ensureClubFinancesInPlace(next);
    if (next.clubFinances?.[next.playerTeamId] && next.finances.cashBalanceBillion !== null) {
      next.clubFinances[next.playerTeamId]!.cashBalanceBillion = next.finances.cashBalanceBillion;
    }
  }
  if (origs.teamLogos) {
    if (!next.customTeamLogos) next.customTeamLogos = {};
    for (const [tidKey, origLogo] of Object.entries(origs.teamLogos)) {
      const tid = tidKey as TeamId;
      if (origLogo) {
        next.customTeamLogos[tid] = origLogo;
      } else {
        delete next.customTeamLogos[tid];
      }
    }
  }

  if (origs.teamNames) {
    if (!next.customTeamNames) next.customTeamNames = {};
    for (const [tidKey, origName] of Object.entries(origs.teamNames)) {
      const tid = tidKey as TeamId;
      const def = getDefaultTeamName(tid);
      const editedName = next.customTeamNames[tid]?.name ?? KBO_TEAMS[tid].name;
      renameClubInCareerLabelInPlace(next, tid, editedName, origName?.name ?? def?.name ?? editedName);
      if (origName) next.customTeamNames[tid] = { ...origName };
      else delete next.customTeamNames[tid];
      if (tid === '신생' && next.expansion?.profile && origName) {
        next.expansion.profile.name = origName.name;
        next.expansion.profile.shortName = origName.shortName;
        if (origName.stadium) next.expansion.profile.stadiumName = origName.stadium;
      }
      const restoredStadium = origName?.stadium ?? def?.stadium;
      if (restoredStadium) syncTeamStadiumNameInCareerInPlace(next, tid, restoredStadium);
    }
  }

  next.editorOriginals = {};
  next.editorHistory = [];
  enforceOvrPotInvariantInPlace(next.players);
  next.updatedAt = new Date().toISOString();
  return next;
}

/**
 * 프리게임 에디터 수정 사항을 '새 게임 생성' 초기 데이터에만 적용합니다.
 * (기존 세이브 데이터는 절대 변경하지 않음)
 */
export function applyPreGameEditorStoreToNewCareerInPlace(
  career: CareerSave,
  store: PreGameEditorStore
): number {
  let appliedCount = 0;

  // 1) 기존 선수 수정 오버라이드 적용
  for (const [pid, patched] of Object.entries(store.playerPatches ?? {})) {
    if (!patched) continue;
    const existing = career.players[pid];
    if (!existing) continue;
    const prevTeam = existing.teamId;
    if (prevTeam !== patched.teamId) {
      cleanupEditorDepartedClubRefsInPlace(career, prevTeam, pid);
    }
    career.players[pid] = cloneObj(patched);
    if (isDepartedOrNonClubTier(patched.rosterTier)) {
      detachDepartedPlayerFromClubInPlace(career, career.players[pid], prevTeam);
    }
    syncPlayerToTeamOrdersInPlace(career, career.players[pid], prevTeam);
    appliedCount += 1;
  }

  // 2) 프리게임 신규 생성 선수 추가 (중복 방지)
  for (const created of store.createdPlayers ?? []) {
    if (!created) continue;
    const dup = Object.values(career.players).some(
      (p) =>
        p.id === created.id ||
        (p.name.replace(/\s+/g, '') === created.name.replace(/\s+/g, '') &&
          p.teamId === created.teamId &&
          p.birthDate &&
          created.birthDate &&
          p.birthDate === created.birthDate)
    );
    if (dup) continue;
    career.players[created.id] = cloneObj(created);
    syncPlayerToTeamOrdersInPlace(career, career.players[created.id], created.teamId);
    appliedCount += 1;
  }

  // 3) 해외 진출 선수 수정 적용
  if (career.amateurAndOverseas) {
    for (const [permId, patchedOv] of Object.entries(store.overseasPatches ?? {})) {
      const idx = career.amateurAndOverseas.overseasPlayers.findIndex(
        (o) => o.permanentId === permId
      );
      if (idx >= 0) {
        career.amateurAndOverseas.overseasPlayers[idx] = cloneObj(patchedOv);
        appliedCount += 1;
      }
    }
  }

  // 3-1) 코치 이름·능력치 수정 적용 (10개 구단 소속 + FA 감독·코치 공통 · 원본 시드명 보존으로 FA 중복 복제 차단)
  const renamedActiveCoachOrigNames = new Set<string>();
  for (const [coachId, patch] of Object.entries(store.coachPatches ?? {})) {
    if (!patch) continue;
    if (patch.teamId === 'FA') {
      const faCoach = (career.faCoaches ?? []).find((c) => c.id === coachId);
      if (!faCoach) continue;
      applyCoachPatchInPlace(faCoach, patch);
      appliedCount += 1;
      continue;
    }
    const coach = career.coaches?.[patch.teamId]?.find((c) => c.id === coachId);
    if (!coach) continue;
    const origName = coach.originalSeedName ?? coach.name;
    if (origName) renamedActiveCoachOrigNames.add(origName);
    applyCoachPatchInPlace(coach, patch);
    appliedCount += 1;
  }
  if (renamedActiveCoachOrigNames.size > 0 && Array.isArray(career.faCoaches)) {
    career.faCoaches = career.faCoaches.filter(
      (fc) => !renamedActiveCoachOrigNames.has(fc.originalSeedName ?? fc.name)
    );
  }
  // 3-1b) 프리게임 영구결번 수정·추가·해제 적용
  for (const act of store.retiredNumberActions ?? []) {
    if (!act) continue;
    try {
      const { nextCareer } = applyRetiredNumberEditorActionInCareer(career, act);
      career.leagueHistory = nextCareer.leagueHistory;
      if (nextCareer.clubLegendsHof) {
        career.clubLegendsHof = nextCareer.clubLegendsHof;
      }
      appliedCount += 1;
    } catch {
      // 이미 삭제·중복된 항목은 안전 건너뜀
    }
  }
  // 3-2) 해고 금지 모드
  if (store.gmDismissalDisabled) {
    career.gmDismissalDisabled = true;
    appliedCount += 1;
  }
  // 3-3) 한 시즌 MLB 포스팅 최대 인원
  const postingLimit = normalizeMlbPostingLimit(store.maxMlbPostingsPerSeason);
  if (postingLimit > 1) {
    career.maxMlbPostingsPerSeason = postingLimit;
    appliedCount += 1;
  }
  // 3-4) 샌드박스 규칙 (부상 방지 · 트레이드 무조건 수락 · 능력치 전체 공개)
  if (store.editorNoInjuries) {
    career.editorNoInjuries = true;
    appliedCount += 1;
  }
  if (store.editorForceTrades) {
    career.editorForceTrades = true;
    appliedCount += 1;
  }
  if (store.editorRevealAllRatings) {
    career.editorRevealAllRatings = true;
    appliedCount += 1;
  }
  // 4) 선택한 구단의 초기 자금 · 예산 상한 · 시설 레벨 적용
  const tid = career.playerTeamId;
  let cashOverridden = false;
  if (typeof store.clubCashOverrides?.[tid] === 'number') {
    career.finances.cashBalanceBillion = Number(store.clubCashOverrides[tid]!.toFixed(2));
    career.finances.startingCashBillion = career.finances.cashBalanceBillion;
    cashOverridden = true;
    appliedCount += 1;
  }
  if (typeof store.clubBudgetCapOverrides?.[tid] === 'number') {
    career.finances.ownerBudgetCapBillion = Number(store.clubBudgetCapOverrides[tid]!.toFixed(1));
    appliedCount += 1;
  }
  if (store.clubFacilityOverrides?.[tid]) {
    career.finances.investments = {
      ...(career.finances.investments ?? DEFAULT_INVESTMENTS),
      ...store.clubFacilityOverrides[tid],
    };
    appliedCount += 1;
  }
  if (store.clubTicketPolicyOverrides?.[tid]) {
    career.finances.ticketPricePolicy = store.clubTicketPolicyOverrides[tid]!;
    appliedCount += 1;
  }
  if (typeof store.clubKrwUnpaidOverrides?.[tid] === 'number') {
    career.finances.krwUnpaidBillion = Number(Math.max(0, store.clubKrwUnpaidOverrides[tid]!).toFixed(2));
    appliedCount += 1;
  }
  // 5) 프리게임 구단 커스텀 로고 오버라이드 적용 (10개 구단 전체)
  if (store.clubLogoOverrides) {
    for (const [logoTid, logoUrl] of Object.entries(store.clubLogoOverrides)) {
      if (typeof logoUrl === 'string' && logoUrl.trim().length > 0) {
        if (!career.customTeamLogos) career.customTeamLogos = {};
        career.customTeamLogos[logoTid as TeamId] = logoUrl.trim();
        appliedCount += 1;
      }
    }
  }
  // 6) 프리게임 구단명·홈구장명 오버라이드 적용
  if (store.clubNameOverrides) {
    for (const [nameTid, entry] of Object.entries(store.clubNameOverrides)) {
      const tidKey = nameTid as TeamId;
      const def = getDefaultTeamName(tidKey);
      if (entry && def && (entry.name?.trim() || entry.shortName?.trim() || entry.stadium?.trim())) {
        if (!career.customTeamNames) career.customTeamNames = {};
        const patchedStadium = career.customTeamNames[tidKey]?.stadium;
        const resolvedStadium = entry.stadium?.trim() || patchedStadium || def.stadium;
        career.customTeamNames[tidKey] = {
          name: entry.name?.trim() || def.name,
          shortName: entry.shortName?.trim() || def.shortName,
          ...(resolvedStadium !== def.stadium ? { stadium: resolvedStadium } : {}),
        };
        if (resolvedStadium !== def.stadium || patchedStadium) {
          syncTeamStadiumNameInCareerInPlace(career, tidKey, resolvedStadium);
        }
        appliedCount += 1;
      }
    }
  }
  const budgetOverridden = typeof store.clubBudgetCapOverrides?.[tid] === 'number';
  if (cashOverridden || budgetOverridden) {
    ensureClubFinancesInPlace(career);
    const cb = career.finances.cashBalanceBillion;
    if (cashOverridden) {
      if (cb !== null && cb >= 0) {
        career.finances.spendingFrozenReason = undefined;
        career.finances.cumulativeDeficitBillion = 0;
      } else if (cb !== null && cb < 0) {
        career.finances.cumulativeDeficitBillion = Number(Math.abs(cb).toFixed(2));
        career.finances.spendingFrozenReason = `구단 운영 적자(${cb.toFixed(1)}억) 발생 — 신규 대형 FA·외국인 지출 제한`;
      }
      if (career.clubFinances?.[tid] && cb !== null) {
        career.clubFinances[tid]!.cashBalanceBillion = cb;
      }
    }
  }

  if (appliedCount > 0) {
    enforceOvrPotInvariantInPlace(career.players);
    syncAllAgesToDateInPlace(career);
    syncMlbExportsWithOverseasInPlace(career);
    // Ensure active club orders remain clean without duplicates (10 or 11 clubs)
    for (const t of getActiveTeamIds(career)) {
      const ts = career.teams[t];
      if (!ts) continue;
      ts.lineupOrder = Array.from(new Set(ts.lineupOrder)).filter((id) => career.players[id]?.teamId === t);
      ts.benchOrder = Array.from(new Set(ts.benchOrder)).filter((id) => career.players[id]?.teamId === t);
      ts.rotationOrder = Array.from(new Set(ts.rotationOrder)).filter((id) => career.players[id]?.teamId === t);
      ts.bullpenOrder = Array.from(new Set(ts.bullpenOrder)).filter((id) => career.players[id]?.teamId === t);
    }
  }

  return appliedCount;
}

// =============================================================================
// EXPANDED IN-GAME EDITOR ACTIONS (구단 일괄 · 구장 · 구단 상태 · 시즌 성적 · 드래프트 · 영구결번)
// =============================================================================

export type BulkTeamActionKind =
  | 'HEAL_ALL'
  | 'PEAK_CONDITION'
  | 'MAX_MORALE'
  | 'EXTEND_CONTRACTS'
  | 'ADJUST_RATINGS';

export function applyBulkTeamActionInCareer(
  career: CareerSave,
  teamId: TeamId,
  action: BulkTeamActionKind,
  ratingDelta = 0
): { nextCareer: CareerSave; affectedCount: number; logEntry: EditorChangeLogEntry } {
  const next = cloneObj(career);
  const activeClubPlayers = Object.values(next.players).filter(
    (p) =>
      p.teamId === teamId &&
      p.rosterTier !== '은퇴' &&
      p.rosterTier !== '해외이적' &&
      p.rosterTier !== 'FA' &&
      p.rosterTier !== '제외후보'
  );

  const prevSnap: Record<string, Player> = {};
  let affectedCount = 0;

  for (const p of activeClubPlayers) {
    if (action === 'HEAL_ALL') {
      if (!p.injury) continue;
      prevSnap[p.id] = cloneObj(p);
      p.injury = null;
      p.rehabGamesLeft = 0;
      affectedCount += 1;
    } else if (action === 'PEAK_CONDITION') {
      if (p.fatigue === 0 && p.form === 3 && p.morale === '만족' && (p.dissatisfaction ?? 0) === 0 && !p.injury) {
        continue;
      }
      prevSnap[p.id] = cloneObj(p);
      p.injury = null;
      p.fatigue = 0;
      p.form = 3;
      p.morale = '만족';
      p.dissatisfaction = 0;
      affectedCount += 1;
    } else if (action === 'MAX_MORALE') {
      if (p.morale === '만족' && (p.dissatisfaction ?? 0) === 0) continue;
      prevSnap[p.id] = cloneObj(p);
      p.morale = '만족';
      p.dissatisfaction = 0;
      affectedCount += 1;
    } else if (action === 'EXTEND_CONTRACTS') {
      prevSnap[p.id] = cloneObj(p);
      p.contract.years = Math.min(10, Math.max(1, (p.contract.years ?? 1) + 1));
      p.contract.yearsRemaining = Math.min(10, Math.max(1, (p.contract.yearsRemaining ?? 1) + 1));
      if (p.contract.endSeason !== undefined) {
        p.contract.endSeason += 1;
      }
      p.contract.totalValue = Number(
        ((p.contract.annualSalary ?? 0) * p.contract.years + (p.contract.signingBonus ?? 0)).toFixed(2)
      );
      affectedCount += 1;
    } else if (action === 'ADJUST_RATINGS') {
      const d = clamp(Math.round(ratingDelta), -15, 15);
      if (d === 0) continue;
      prevSnap[p.id] = cloneObj(p);
      const nextPot = clamp(p.potential + d, 35, 99);
      const nextOvr = clamp(p.ability + d, 35, nextPot);
      p.ability = nextOvr;
      p.potential = nextPot;
      reconcilePlayerOotpRatingsWithOvrPotInPlace(p);
      affectedCount += 1;
    }
  }

  if (affectedCount === 0) {
    throw new Error('변경 대상 선수가 없습니다.');
  }

  const labelMap: Record<BulkTeamActionKind, string> = {
    HEAL_ALL: '부상 선수 전원 완치',
    PEAK_CONDITION: '전원 부상완치·피로0·최상 컨디션',
    MAX_MORALE: '전원 사기 최고·불만 초기화',
    EXTEND_CONTRACTS: '전원 계약 +1년 연장',
    ADJUST_RATINGS: `구단 전체 능력치 ${ratingDelta >= 0 ? `+${ratingDelta}` : ratingDelta} 일괄 조정`,
  };

  const logEntry: EditorChangeLogEntry = {
    id: `ed-bulk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    mode: 'INGAME',
    targetType: 'TEAM_BULK',
    targetId: teamId,
    targetLabel: `${KBO_TEAMS[teamId].name} 선수단 일괄`,
    summary: `${KBO_TEAMS[teamId].shortName} ${labelMap[action]} (${affectedCount}명)`,
    diffs: [
      {
        field: action,
        label: labelMap[action],
        before: '적용 전',
        after: `${affectedCount}명 일괄 적용`,
      },
    ],
    prevSnapshot: prevSnap,
  };
  next.editorHistory = [logEntry, ...(next.editorHistory ?? [])].slice(0, EDITOR_HISTORY_LIMIT);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, affectedCount, logEntry };
}

export interface StadiumSpecEditorDraft {
  maxCapacity: number;
  leftM: number;
  leftCenterM: number;
  centerM: number;
  rightCenterM: number;
  rightM: number;
  fenceHeightM: number;
  stadiumType: StadiumType;
  turfType: StadiumTurfType;
  facilityGrade: number;
  aging: number;
  fanSatisfaction: number;
  pfRuns: number;
  pfHits: number;
  pfHr: number;
}

export function applyStadiumSpecEditInCareer(
  career: CareerSave,
  teamId: TeamId,
  draft: StadiumSpecEditorDraft
): { nextCareer: CareerSave; logEntry: EditorChangeLogEntry } {
  const next = cloneObj(career);
  const stId = next.stadiumSystem?.teamOps?.[teamId]?.currentStadiumId;
  const st = stId ? next.stadiumSystem?.stadiums?.[stId] : undefined;
  if (!st || !stId) {
    throw new Error('해당 구단의 구장 데이터를 찾을 수 없습니다.');
  }

  const prevSnap = {
    teamId,
    stadiumId: stId,
    stadium: cloneObj(st),
    teamCapacity: KBO_TEAMS[teamId].capacity,
    teamParkFactor: KBO_TEAMS[teamId].parkFactor,
  };

  const diffs: EditorFieldDiff[] = [];
  const push = (field: string, label: string, b: string | number, a: string | number) => {
    if (String(b) !== String(a)) diffs.push({ field, label, before: String(b), after: String(a) });
  };

  const nextCap = clamp(Math.round(draft.maxCapacity), 10000, 50000);
  const nextLeft = clamp(Math.round(draft.leftM), 90, 112);
  const nextLc = clamp(Math.round(draft.leftCenterM), 105, 126);
  const nextCenter = clamp(Math.round(draft.centerM), 112, 132);
  const nextRc = clamp(Math.round(draft.rightCenterM), 105, 126);
  const nextRight = clamp(Math.round(draft.rightM), 90, 112);
  const nextFence = clamp(Number(draft.fenceHeightM.toFixed(1)), 1.5, 10.0);
  const nextFac = clamp(Math.round(draft.facilityGrade), 1, 100);
  const nextAging = clamp(Math.round(draft.aging), 0, 100);
  const nextFan = clamp(Math.round(draft.fanSatisfaction), 1, 100);
  const nextPfRuns = clamp(Math.round(draft.pfRuns), 85, 120);
  const nextPfHits = clamp(Math.round(draft.pfHits), 85, 120);
  const nextPfHr = clamp(Math.round(draft.pfHr), 80, 125);

  push('maxCapacity', '수용 인원', st.maxCapacity, nextCap);
  push('leftM', '좌측 펜스(m)', st.dimensions.leftM, nextLeft);
  push('centerM', '중앙 펜스(m)', st.dimensions.centerM, nextCenter);
  push('rightM', '우측 펜스(m)', st.dimensions.rightM, nextRight);
  push('fenceHeightM', '펜스 높이(m)', st.dimensions.fenceHeightM, nextFence);
  push('stadiumType', '구장 형태', st.stadiumType, draft.stadiumType);
  push('turfType', '잔디 종류', st.turfType, draft.turfType);
  push('facilityGrade', '시설 등급', st.facilityGrade, nextFac);
  push('aging', '노후도', st.aging, nextAging);
  push('fanSatisfaction', '팬 만족도', st.fanSatisfaction, nextFan);
  push('pfRuns', '득점 파크팩터', st.parkFactors.runs, nextPfRuns);
  push('pfHr', '홈런 파크팩터', st.parkFactors.hr, nextPfHr);

  if (diffs.length === 0) {
    throw new Error('변경된 구장 항목이 없습니다.');
  }

  st.maxCapacity = nextCap;
  st.siteMaxCapacity = Math.max(st.siteMaxCapacity, nextCap);
  st.dimensions = {
    ...st.dimensions,
    leftM: nextLeft,
    leftCenterM: nextLc,
    centerM: nextCenter,
    rightCenterM: nextRc,
    rightM: nextRight,
    fenceHeightM: nextFence,
  };
  st.stadiumType = draft.stadiumType;
  st.turfType = draft.turfType;
  st.facilityGrade = nextFac;
  st.aging = nextAging;
  st.fanSatisfaction = nextFan;
  st.parkFactors = {
    ...st.parkFactors,
    runs: nextPfRuns,
    hits: nextPfHits,
    hr: nextPfHr,
    hrLhb: nextPfHr,
    hrRhb: nextPfHr,
  };
  KBO_TEAMS[teamId].capacity = nextCap;
  KBO_TEAMS[teamId].parkFactor = Number((nextPfRuns / 100).toFixed(2));

  const logEntry: EditorChangeLogEntry = {
    id: `ed-st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    mode: 'INGAME',
    targetType: 'STADIUM',
    targetId: stId,
    targetLabel: `${KBO_TEAMS[teamId].shortName} ${st.name}`,
    summary: `${st.name} 구장 제원·파크팩터 수정 (${diffs.length}건)`,
    diffs,
    prevSnapshot: prevSnap,
  };
  next.editorHistory = [logEntry, ...(next.editorHistory ?? [])].slice(0, EDITOR_HISTORY_LIMIT);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, logEntry };
}

export interface ClubStatusEditorDraft {
  ownerTrust: number;
  clearFired: boolean;
  analyticsStaffBonus: number;
  tradeDeadlineRound: number;
}

export function applyClubStatusEditInCareer(
  career: CareerSave,
  draft: ClubStatusEditorDraft
): { nextCareer: CareerSave; logEntry: EditorChangeLogEntry } {
  const next = cloneObj(career);
  const prevSnap = {
    ownerEval: next.ownerEval ? cloneObj(next.ownerEval) : undefined,
    analyticsStaffBonus: next.analyticsStaffBonus,
    tradeDeadlineRound: next.tradeDeadlineRound,
  };

  const diffs: EditorFieldDiff[] = [];
  const nextTrust = clamp(Math.round(draft.ownerTrust), 0, 100);
  const prevTrust = next.ownerEval?.ownerTrust ?? 70;
  if (prevTrust !== nextTrust) {
    diffs.push({ field: 'ownerTrust', label: '구단주 신뢰도', before: `${prevTrust}`, after: `${nextTrust}` });
  }
  if (!next.ownerEval) {
    next.ownerEval = {
      season: next.season,
      targetRank: 5,
      targetRankLabel: '5강 진출',
      targetProfitNote: '안정적 구단 운영',
      ownerTrust: nextTrust,
    };
  } else {
    next.ownerEval.ownerTrust = nextTrust;
  }
  if (draft.clearFired && next.ownerEval.isFired) {
    next.ownerEval.isFired = false;
    next.ownerEval.lastSeasonVerdict = '유임 (경고)';
    diffs.push({ field: 'isFired', label: '해임 상태', before: '해임 통보', after: '해제(유임)' });
  }

  const nextAnalytics = clamp(Math.round(draft.analyticsStaffBonus), 0, 10);
  const prevAnalytics = next.analyticsStaffBonus ?? 0;
  if (prevAnalytics !== nextAnalytics) {
    diffs.push({ field: 'analyticsStaffBonus', label: '전력분석·스카우트 역량', before: `${prevAnalytics}`, after: `${nextAnalytics}` });
    next.analyticsStaffBonus = nextAnalytics;
  }

  const nextDeadline = clamp(Math.round(draft.tradeDeadlineRound), 50, next.totalRegularGames || 144);
  const prevDeadline = next.tradeDeadlineRound ?? 100;
  if (prevDeadline !== nextDeadline) {
    diffs.push({ field: 'tradeDeadlineRound', label: '트레이드 마감 경기수', before: `${prevDeadline}G`, after: `${nextDeadline}G` });
    next.tradeDeadlineRound = nextDeadline;
  }

  if (diffs.length === 0) {
    throw new Error('변경된 구단 운영 상태 항목이 없습니다.');
  }

  const logEntry: EditorChangeLogEntry = {
    id: `ed-status-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    mode: 'INGAME',
    targetType: 'CLUB_STATUS',
    targetId: next.playerTeamId,
    targetLabel: `${KBO_TEAMS[next.playerTeamId].name} 구단 상태`,
    summary: `구단 운영 상태 수정 (${diffs.map((d) => d.label).join(', ')})`,
    diffs,
    prevSnapshot: prevSnap,
  };
  next.editorHistory = [logEntry, ...(next.editorHistory ?? [])].slice(0, EDITOR_HISTORY_LIMIT);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, logEntry };
}

export interface SeasonBatterStatsPatch {
  G: number;
  PA: number;
  AB: number;
  H: number;
  B2: number;
  B3: number;
  HR: number;
  RBI: number;
  R: number;
  SB: number;
  BB: number;
  SO: number;
}

export interface SeasonPitcherStatsPatch {
  G: number;
  GS: number;
  W: number;
  L: number;
  SV: number;
  HLD: number;
  outs: number;
  H: number;
  BB: number;
  SO: number;
  ER: number;
  HR: number;
}

export function applyPlayerSeasonStatsEditInCareer(
  career: CareerSave,
  playerId: string,
  patch: { kind: '타자'; stats: SeasonBatterStatsPatch } | { kind: '투수'; stats: SeasonPitcherStatsPatch }
): { nextCareer: CareerSave; logEntry: EditorChangeLogEntry } {
  const next = cloneObj(career);
  const p = next.players[playerId];
  if (!p) throw new Error('선수를 찾을 수 없습니다.');
  const prevSnap = cloneObj(p);
  const diffs: EditorFieldDiff[] = [];

  if (patch.kind === '타자') {
    const s = p.stats as BatterStats;
    const ns = patch.stats;
    const g = Math.max(0, Math.round(ns.G));
    const ab = Math.max(0, Math.round(ns.AB));
    const bb = Math.max(0, Math.round(ns.BB));
    const pa = Math.max(ab + bb, Math.round(ns.PA));
    const h = clamp(Math.round(ns.H), 0, ab);
    const hr = clamp(Math.round(ns.HR), 0, h);
    const b2 = clamp(Math.round(ns.B2), 0, Math.max(0, h - hr));
    const b3 = clamp(Math.round(ns.B3), 0, Math.max(0, h - hr - b2));
    const tb = h + b2 + 2 * b3 + 3 * hr;
    const rbi = Math.max(0, Math.round(ns.RBI));
    const r = Math.max(0, Math.round(ns.R));
    const sb = Math.max(0, Math.round(ns.SB));
    const so = clamp(Math.round(ns.SO), 0, ab);

    if ((s.G ?? 0) !== g) diffs.push({ field: 'G', label: '경기(G)', before: String(s.G ?? 0), after: String(g) });
    if ((s.H ?? 0) !== h) diffs.push({ field: 'H', label: '안타(H)', before: String(s.H ?? 0), after: String(h) });
    if ((s.HR ?? 0) !== hr) diffs.push({ field: 'HR', label: '홈런(HR)', before: String(s.HR ?? 0), after: String(hr) });
    if ((s.RBI ?? 0) !== rbi) diffs.push({ field: 'RBI', label: '타점(RBI)', before: String(s.RBI ?? 0), after: String(rbi) });
    if ((s.SB ?? 0) !== sb) diffs.push({ field: 'SB', label: '도루(SB)', before: String(s.SB ?? 0), after: String(sb) });

    p.stats = {
      ...s,
      G: g,
      PA: pa,
      AB: ab,
      H: h,
      B2: b2,
      B3: b3,
      HR: hr,
      TB: tb,
      RBI: rbi,
      R: r,
      SB: sb,
      BB: bb,
      SO: so,
      isSynthetic: false,
    };
  } else {
    const s = p.stats as PitcherStats;
    const ns = patch.stats;
    const g = Math.max(0, Math.round(ns.G));
    const gs = clamp(Math.round(ns.GS), 0, g);
    const w = Math.max(0, Math.round(ns.W));
    const l = Math.max(0, Math.round(ns.L));
    const sv = Math.max(0, Math.round(ns.SV));
    const hld = Math.max(0, Math.round(ns.HLD));
    const outs = Math.max(0, Math.round(ns.outs));
    const h = Math.max(0, Math.round(ns.H));
    const bb = Math.max(0, Math.round(ns.BB));
    const so = Math.max(0, Math.round(ns.SO));
    const er = Math.max(0, Math.round(ns.ER));
    const hr = Math.max(0, Math.round(ns.HR));

    if ((s.G ?? 0) !== g) diffs.push({ field: 'G', label: '경기(G)', before: String(s.G ?? 0), after: String(g) });
    if ((s.W ?? 0) !== w) diffs.push({ field: 'W', label: '승(W)', before: String(s.W ?? 0), after: String(w) });
    if ((s.SV ?? 0) !== sv) diffs.push({ field: 'SV', label: '세이브(SV)', before: String(s.SV ?? 0), after: String(sv) });
    if ((s.outs ?? 0) !== outs) diffs.push({ field: 'outs', label: '아웃카운트', before: String(s.outs ?? 0), after: String(outs) });
    if ((s.SO ?? 0) !== so) diffs.push({ field: 'SO', label: '탈삼진(SO)', before: String(s.SO ?? 0), after: String(so) });
    if ((s.ER ?? 0) !== er) diffs.push({ field: 'ER', label: '자책(ER)', before: String(s.ER ?? 0), after: String(er) });

    p.stats = {
      ...s,
      G: g,
      GS: gs,
      W: w,
      L: l,
      SV: sv,
      HLD: hld,
      outs,
      H: h,
      BB: bb,
      SO: so,
      ER: er,
      R: Math.max(er, s.R ?? er),
      HR: hr,
      isSynthetic: false,
    };
  }

  if (diffs.length === 0) {
    diffs.push({ field: 'stats', label: '시즌 성적', before: '수정 전', after: '반영 완료' });
  }

  const logEntry: EditorChangeLogEntry = {
    id: `ed-stats-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    mode: 'INGAME',
    targetType: 'PLAYER_STATS',
    targetId: p.id,
    targetLabel: `${KBO_TEAMS[p.teamId].shortName} ${p.name} 시즌 성적`,
    summary: `${p.name} ${next.season}시즌 성적 수정`,
    diffs,
    prevSnapshot: prevSnap,
  };
  next.editorHistory = [logEntry, ...(next.editorHistory ?? [])].slice(0, EDITOR_HISTORY_LIMIT);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, logEntry };
}

export interface DraftCandidateEditorPatch {
  name: string;
  school: string;
  position: Position;
  ability: number;
  potential: number;
  isTwoWay?: boolean;
  twoWaySecondaryPosition?: Position;
  revealFull?: boolean;
}

export function applyDraftCandidateEditInCareer(
  career: CareerSave,
  candidateId: number,
  patch: DraftCandidateEditorPatch
): { nextCareer: CareerSave; logEntry: EditorChangeLogEntry } {
  const next = cloneObj(career);
  if (!next.draftState?.candidates) {
    throw new Error('현재 시즌 신인 드래프트 풀이 없습니다.');
  }
  const prevDraft = cloneObj(next.draftState);
  const cand = next.draftState.candidates.find((c: DraftCandidate) => c.id === candidateId);
  if (!cand) throw new Error('드래프트 유망주를 찾을 수 없습니다.');

  const diffs: EditorFieldDiff[] = [];
  const nextName = patch.name.trim() || cand.name;
  const nextSchool = patch.school.trim() || cand.school;
  const nextOvr = clamp(Math.round(patch.ability), 35, 99);
  const nextPot = clamp(Math.round(patch.potential), nextOvr, 99);
  const nextRole: PlayerRole =
    patch.position === 'SP' || patch.position === 'RP' || patch.position === 'CL' ? '투수' : '타자';

  if (cand.name !== nextName) diffs.push({ field: 'name', label: '이름', before: cand.name, after: nextName });
  if (cand.school !== nextSchool) diffs.push({ field: 'school', label: '출신교', before: cand.school, after: nextSchool });
  if (cand.position !== patch.position) diffs.push({ field: 'position', label: '포지션', before: cand.position, after: patch.position });
  if (cand.ability !== nextOvr) diffs.push({ field: 'ability', label: 'OVR', before: String(cand.ability), after: String(nextOvr) });
  if (cand.potential !== nextPot) diffs.push({ field: 'potential', label: 'POT', before: String(cand.potential), after: String(nextPot) });
  if (Boolean(cand.isTwoWay) !== Boolean(patch.isTwoWay)) {
    diffs.push({ field: 'isTwoWay', label: '이도류', before: cand.isTwoWay ? 'ON' : 'OFF', after: patch.isTwoWay ? 'ON' : 'OFF' });
  }

  cand.name = nextName;
  cand.school = nextSchool;
  cand.position = patch.position;
  cand.role = nextRole;
  cand.ability = nextOvr;
  cand.potential = nextPot;
  cand.isTwoWay = Boolean(patch.isTwoWay);
  cand.twoWaySecondaryPosition = patch.isTwoWay ? (patch.twoWaySecondaryPosition ?? 'DH') : undefined;
  if (patch.revealFull || cand.scoutAccuracy === '정밀') {
    cand.scoutedAbility = nextOvr;
    cand.scoutedPotential = nextPot;
    cand.scoutAccuracy = '정밀';
  }

  const logEntry: EditorChangeLogEntry = {
    id: `ed-draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    mode: 'INGAME',
    targetType: 'DRAFT',
    targetId: String(candidateId),
    targetLabel: `드래프트 유망주 ${cand.name}`,
    summary: `신인 유망주 ${cand.name} 수정 (OVR ${nextOvr} / POT ${nextPot})`,
    diffs: diffs.length > 0 ? diffs : [{ field: 'scout', label: '스카우팅', before: '미확인', after: '정밀 공개' }],
    prevSnapshot: prevDraft,
  };
  next.editorHistory = [logEntry, ...(next.editorHistory ?? [])].slice(0, EDITOR_HISTORY_LIMIT);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, logEntry };
}

export function applyDraftRevealAllInCareer(
  career: CareerSave
): { nextCareer: CareerSave; revealedCount: number; logEntry: EditorChangeLogEntry } {
  const next = cloneObj(career);
  if (!next.draftState?.candidates?.length) {
    throw new Error('현재 시즌 신인 드래프트 풀이 없습니다.');
  }
  const prevDraft = cloneObj(next.draftState);
  let revealedCount = 0;
  for (const c of next.draftState.candidates) {
    c.scoutedAbility = c.ability;
    c.scoutedPotential = c.potential;
    c.scoutAccuracy = '정밀';
    revealedCount += 1;
  }
  const logEntry: EditorChangeLogEntry = {
    id: `ed-draft-rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    mode: 'INGAME',
    targetType: 'DRAFT',
    targetId: 'reveal-all',
    targetLabel: `${next.draftState.season} 신인 드래프트`,
    summary: `신인 유망주 전원 스카우팅 100% 공개 (${revealedCount}명)`,
    diffs: [{ field: 'scoutAccuracy', label: '스카우팅 정확도', before: '일부 안개', after: `${revealedCount}명 전원 정밀` }],
    prevSnapshot: prevDraft,
  };
  next.editorHistory = [logEntry, ...(next.editorHistory ?? [])].slice(0, EDITOR_HISTORY_LIMIT);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, revealedCount, logEntry };
}

export function applyDraftOrderEditInCareer(
  career: CareerSave,
  newOrder: TeamId[]
): { nextCareer: CareerSave; logEntry: EditorChangeLogEntry } {
  const next = cloneObj(career);
  if (!next.draftState) throw new Error('현재 시즌 신인 드래프트가 없습니다.');
  const prevDraft = cloneObj(next.draftState);
  const prevLabel = (next.draftState.draftOrder ?? []).map((t) => KBO_TEAMS[t].shortName).join(' → ');
  next.draftState.draftOrder = [...newOrder];
  const nextLabel = newOrder.map((t) => KBO_TEAMS[t].shortName).join(' → ');
  const logEntry: EditorChangeLogEntry = {
    id: `ed-draft-ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    mode: 'INGAME',
    targetType: 'DRAFT',
    targetId: 'draft-order',
    targetLabel: `${next.draftState.season} 드래프트 지명 순서`,
    summary: `신인 드래프트 1라운드 지명 순서 변경`,
    diffs: [{ field: 'draftOrder', label: '지명 순서', before: prevLabel, after: nextLabel }],
    prevSnapshot: prevDraft,
  };
  next.editorHistory = [logEntry, ...(next.editorHistory ?? [])].slice(0, EDITOR_HISTORY_LIMIT);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, logEntry };
}

export type RetiredNumberEditorAction = PreGameRetiredNumberPatch;

/** 프리게임 영구결번 액션 목록에 새 수정·추가·해제를 구단+등번호 단위로 깔끔하게 병합 */
export function mergePreGameRetiredNumberAction(
  existing: PreGameRetiredNumberPatch[],
  action: PreGameRetiredNumberPatch
): PreGameRetiredNumberPatch[] {
  const keyOf = (a: PreGameRetiredNumberPatch) => `${a.teamId}::${a.number}`;
  const targetKey = keyOf(action);
  const prevIdx = existing.findIndex((a) => keyOf(a) === targetKey);
  if (prevIdx < 0) return [...existing, action];

  const prev = existing[prevIdx];
  const next = [...existing];
  if (action.kind === 'REMOVE') {
    if (prev.kind === 'ADD') {
      next.splice(prevIdx, 1);
    } else {
      next[prevIdx] = action;
    }
    return next;
  }
  if (action.kind === 'EDIT' && prev.kind === 'ADD') {
    next[prevIdx] = {
      ...prev,
      playerName: action.playerName.trim() || prev.playerName,
      careerSummary: action.careerSummary.trim() || prev.careerSummary,
    };
    return next;
  }
  next[prevIdx] = action;
  return next;
}

export function applyRetiredNumberEditorActionInCareer(
  career: CareerSave,
  action: RetiredNumberEditorAction
): { nextCareer: CareerSave; logEntry: EditorChangeLogEntry } {
  const next = cloneObj(career);
  if (!next.leagueHistory) {
    next.leagueHistory = { retiredNumbers: [], hallOfFame: [], trophies: [], clubRecords: [] };
  }
  const prevSnap = {
    leagueHistory: cloneObj(next.leagueHistory),
    clubLegendsHof: next.clubLegendsHof ? cloneObj(next.clubLegendsHof) : undefined,
  };

  let summary = '';
  const diffs: EditorFieldDiff[] = [];

  if (action.kind === 'ADD') {
    const num = clamp(Math.round(action.number), 0, 99);
    const name = action.playerName.trim();
    if (!name) throw new Error('선수 이름을 입력해 주세요.');
    if (next.leagueHistory.retiredNumbers.some((r) => r.teamId === action.teamId && r.number === num)) {
      throw new Error(`${KBO_TEAMS[action.teamId].shortName} #${num}은(는) 이미 영구결번으로 등록되어 있습니다.`);
    }
    const rec: RetiredNumberRecord = {
      teamId: action.teamId,
      number: num,
      playerName: name,
      position: action.position,
      retiredSeason: clamp(Math.round(action.retiredSeason), 1982, next.season + 5),
      careerSummary: action.careerSummary.trim() || `${KBO_TEAMS[action.teamId].name} 프랜차이즈 영구결번 레전드`,
    };
    next.leagueHistory.retiredNumbers.push(rec);
    summary = `${KBO_TEAMS[action.teamId].shortName} 영구결번 #${num} ${name} 추가`;
    diffs.push({ field: 'retiredNumber', label: '영구결번 등록', before: '없음', after: `#${num} ${name}` });
  } else if (action.kind === 'EDIT') {
    const target = next.leagueHistory.retiredNumbers.find(
      (r) => r.teamId === action.teamId && r.number === action.number
    );
    if (!target) throw new Error('해당 영구결번 항목을 찾을 수 없습니다.');
    const oldName = target.playerName;
    const newName = action.playerName.trim() || oldName;
    const newSummary = action.careerSummary.trim() || target.careerSummary;
    if (oldName !== newName) {
      diffs.push({ field: 'playerName', label: '선수명', before: oldName, after: newName });
    }
    if (target.careerSummary !== newSummary) {
      diffs.push({ field: 'careerSummary', label: '업적', before: target.careerSummary.slice(0, 30), after: newSummary.slice(0, 30) });
    }
    target.playerName = newName;
    target.careerSummary = newSummary;
    for (const h of next.leagueHistory.hallOfFame ?? []) {
      if (h.teamId === action.teamId && h.playerName === oldName) {
        h.playerName = newName;
      }
    }
    for (const cl of next.clubLegendsHof ?? []) {
      if (cl.teamId === action.teamId && cl.uniformNumber === action.number) {
        cl.playerName = newName;
      }
    }
    summary = `${KBO_TEAMS[action.teamId].shortName} 영구결번 #${action.number} ${newName} 수정`;
  } else {
    const target = next.leagueHistory.retiredNumbers.find(
      (r) => r.teamId === action.teamId && r.number === action.number
    );
    if (!target) throw new Error('해당 영구결번 항목을 찾을 수 없습니다.');
    next.leagueHistory.retiredNumbers = next.leagueHistory.retiredNumbers.filter(
      (r) => !(r.teamId === action.teamId && r.number === action.number)
    );
    summary = `${KBO_TEAMS[action.teamId].shortName} 영구결번 #${action.number} ${target.playerName} 해제`;
    diffs.push({ field: 'retiredNumber', label: '영구결번 해제', before: `#${action.number} ${target.playerName}`, after: '해제됨' });
  }

  const logEntry: EditorChangeLogEntry = {
    id: `ed-ret-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    mode: 'INGAME',
    targetType: 'RETIRED_NUMBER',
    targetId: `${action.teamId}-${action.number}`,
    targetLabel: `${KBO_TEAMS[action.teamId].shortName} 영구결번 #${action.number}`,
    summary,
    diffs: diffs.length > 0 ? diffs : [{ field: 'retiredNumber', label: '영구결번', before: '-', after: summary }],
    prevSnapshot: prevSnap,
  };
  next.editorHistory = [logEntry, ...(next.editorHistory ?? [])].slice(0, EDITOR_HISTORY_LIMIT);
  next.updatedAt = new Date().toISOString();
  return { nextCareer: next, logEntry };
}
