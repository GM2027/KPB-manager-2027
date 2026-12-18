import { Player } from '../types/kbo';
import { MEASURED_PITCHER_VELOCITY, MEASURED_PITCHER_VELOCITY_OVERRIDES } from './measuredPitchData';

export interface VerifiedPitcherVelocity {
  name: string;
  /** 보도로 확인된 시즌 평균 구속 (km/h, 주 패스트볼 기준) */
  avg: number;
  /** 수치가 나온 시즌 (확인된 경우) */
  season?: 2025 | 2026;
  /** 보정 전 게임에 들어 있던 기본 평균 구속 (기존 세이브에는 차이만 반영해 성장분을 보존) */
  prevAvg: number;
  /** 최고 구속 기록이 별도로 알려진 투수: 평균만 바꾸고 최고 구속은 유지 */
  keepMax?: boolean;
}

/**
 * 언론 보도(스탯티즈·KBO PTS 인용 포함)에서 시즌 평균 구속이 확인된 투수만 등록합니다.
 * 확인되지 않은 투수의 수치는 추정으로 채우지 않습니다. (조사일 2026-12-12)
 */
export const VERIFIED_PITCHER_VELOCITY: Record<string, VerifiedPitcherVelocity> = {
  // KIA
  'KBO-PL-662711': { name: '전상훈', avg: 142.4, season: 2026, prevAvg: 147.8 },
  'KBO-PL-292879': { name: '조상욱', avg: 145.5, season: 2025, prevAvg: 149.2 },
  'KBO-PL-523422': { name: '김범승', avg: 147.2, season: 2025, prevAvg: 148.0 },
  'KBO-PL-878706': { name: '정해용', avg: 146.5, season: 2025, prevAvg: 147.8 },
  'KBO-PL-120263': { name: '성영태', avg: 144.9, season: 2026, prevAvg: 147.4 },
  'KBO-PL-375346': { name: '곽도균', avg: 144.9, season: 2025, prevAvg: 148.6 },
  'KBO-PL-251312': { name: '황동한', avg: 142.9, season: 2026, prevAvg: 141.7 },
  // LG
  'KBO-PL-422006': { name: '임찬균', avg: 140.6, season: 2026, prevAvg: 142.5 },
  // 한화
  'KBO-PL-137717': { name: '정우준', avg: 151.1, season: 2025, prevAvg: 152.5 },
  // SSG
  'KBO-PL-518109': { name: '전영진', avg: 147.3, season: 2026, prevAvg: 147.7 },
  // 삼성
  'KBO-PL-491252': { name: '원태일', avg: 146.7, season: 2026, prevAvg: 146.2 },
  'KBO-PL-903938': { name: '김재유', avg: 144.6, season: 2026, prevAvg: 146.8 },
  'KBO-PL-102584': { name: '최원탁', avg: 146.9, season: 2026, prevAvg: 146.6 },
  // NC
  'KBO-PL-434763': { name: '구창준', avg: 141.0, season: 2026, prevAvg: 145.8 },
  // KT
  'KBO-PL-496534': { name: '고영필', avg: 135.5, season: 2026, prevAvg: 136.2 },
  'KBO-PL-116199': { name: '박영훈', avg: 148.5, season: 2026, prevAvg: 149.2 },
  'KBO-PL-820976': { name: '스기모트', avg: 148.9, season: 2026, prevAvg: 148.0 },
  'KBO-PL-160064': { name: '한승현', avg: 148.9, season: 2026, prevAvg: 147.7 },
  // 롯데
  'KBO-PL-451113': { name: '로드리게즈', avg: 152.0, season: 2026, prevAvg: 151.0 },
  'KBO-PL-475626': { name: '최준영', avg: 150.3, season: 2025, prevAvg: 149.6 },
  'KBO-PL-149209': { name: '김원종', avg: 146.5, season: 2025, prevAvg: 147.2 },
  // 키움
  'KBO-PL-151390': { name: '유트', avg: 148.8, season: 2026, prevAvg: 148.2 },
  'KBO-PL-298932': { name: '전준필', avg: 151.2, season: 2026, prevAvg: 141.6 },
  'KBO-PL-723123': { name: '정현욱', avg: 143.7, season: 2026, prevAvg: 147.2 },
  // 두산
  'KBO-PL-628136': { name: '곽범', avg: 153.6, season: 2026, prevAvg: 152.2 },
  'KBO-PL-901495': { name: '최민식', avg: 143.7, season: 2026, prevAvg: 149.6 },
};

/** 2차 보정: 사용자가 제공한 실제 평균 구속 표 (2026-12-12, 73명). prevAvg는 1차 보정 이후 게임 값 */
export const USER_PROVIDED_PITCHER_VELOCITY: Record<string, VerifiedPitcherVelocity> = {
  // KIA
  'KBO-PL-683908': { name: '김시현', avg: 139.0, prevAvg: 147.6 },
  'KBO-PL-507223': { name: '김기현', avg: 140.2, prevAvg: 148.1 },
  'KBO-PL-120263': { name: '성영태', avg: 139.7, prevAvg: 144.9 },
  'KBO-PL-215077': { name: '홍건휘', avg: 142.5, prevAvg: 147.6 },
  'KBO-PL-325486': { name: '네이르', avg: 144.7, prevAvg: 148.9 },
  'KBO-PL-864739': { name: '김태현', avg: 148.0, prevAvg: 143.7 },
  'KBO-PL-928998': { name: '양현중', avg: 138.5, prevAvg: 140.9 },
  'KBO-PL-557788': { name: '올렌', avg: 149.1, prevAvg: 151.8 },
  'KBO-PL-411799': { name: '이의린', avg: 150.3, prevAvg: 147.5 },
  'KBO-PL-292879': { name: '조상욱', avg: 144.0, prevAvg: 145.5 },
  // 삼성
  'KBO-PL-412046': { name: '김무선', avg: 151.0, prevAvg: 141.1 },
  'KBO-PL-381851': { name: '육선열', avg: 142.0, prevAvg: 148.8 },
  'KBO-PL-194395': { name: '백정훈', avg: 137.9, prevAvg: 144.0 },
  'KBO-PL-858697': { name: '장찬휘', avg: 143.1, prevAvg: 147.8 },
  'KBO-PL-222017': { name: '최지건', avg: 143.7, prevAvg: 148.2 },
  'KBO-PL-491252': { name: '원태일', avg: 145.3, prevAvg: 146.7 },
  'KBO-PL-430922': { name: '배찬성', avg: 151.6, prevAvg: 151.6 },
  'KBO-PL-102584': { name: '최원탁', avg: 144.5, prevAvg: 146.9 },
  'KBO-PL-582896': { name: '후라드', avg: 144.8, prevAvg: 147.0 },
  // LG
  'KBO-PL-735734': { name: '준 케네딘', avg: 142.2, prevAvg: 148.3 },
  'KBO-PL-973470': { name: '이종진', avg: 145.9, prevAvg: 140.6 },
  'KBO-PL-558882': { name: '고우식', avg: 150.1, prevAvg: 153.2 },
  'KBO-PL-405250': { name: '김유용', avg: 142.9, prevAvg: 150.1 },
  'KBO-PL-202293': { name: '성동훈', avg: 145.5, prevAvg: 140.8 },
  'KBO-PL-422006': { name: '임찬균', avg: 140.5, prevAvg: 140.6 },
  'KBO-PL-857177': { name: '손주용', avg: 146.0, prevAvg: 146.8 },
  'KBO-PL-117813': { name: '김영욱', avg: 150.8, prevAvg: 152.0 },
  'KBO-PL-912837': { name: '톨허스토', avg: 145.6, prevAvg: 149.4 },
  // 두산
  'KBO-PL-909892': { name: '김영훈', avg: 145.4, prevAvg: 139.6 },
  'KBO-PL-371155': { name: '김한종', avg: 148.9, prevAvg: 142.9 },
  'KBO-PL-909872': { name: '최준후', avg: 148.9, prevAvg: 144.7 },
  'KBO-PL-628136': { name: '곽범', avg: 152.0, prevAvg: 153.6, keepMax: true },
  'KBO-PL-857972': { name: '이영한', avg: 150.8, prevAvg: 150.4 },
  'KBO-PL-438997': { name: '최승영', avg: 142.5, prevAvg: 144.8 },
  // KT
  'KBO-PL-722301': { name: '이정환', avg: 147.3, prevAvg: 142.0 },
  'KBO-PL-589991': { name: '김민민', avg: 142.8, prevAvg: 147.9 },
  'KBO-PL-496534': { name: '고영필', avg: 135.7, prevAvg: 135.5 },
  'KBO-PL-896079': { name: '소형진', avg: 143.9, prevAvg: 144.8 },
  'KBO-PL-116199': { name: '박영훈', avg: 148.7, prevAvg: 148.5 },
  // SSG
  'KBO-PL-736232': { name: '김민종', avg: 144.5, prevAvg: 148.8 },
  'KBO-PL-919095': { name: '서진영', avg: 141.1, prevAvg: 145.2 },
  'KBO-PL-240668': { name: '페드라 아빌로', avg: 150.6, prevAvg: 146.3 },
  'KBO-PL-772789': { name: '이로우', avg: 147.3, prevAvg: 150.6 },
  'KBO-PL-505207': { name: '노경윤', avg: 145.4, prevAvg: 143.5 },
  // 롯데
  'KBO-PL-252994': { name: '정현서', avg: 141.6, prevAvg: 148.0 },
  'KBO-PL-292326': { name: '김창현', avg: 146.5, prevAvg: 139.9 },
  'KBO-PL-259588': { name: '이승훈', avg: 147.7, prevAvg: 143.9 },
  'KBO-PL-703524': { name: '박세용', avg: 146.7, prevAvg: 146.5 },
  'KBO-PL-323242': { name: '윤성범', avg: 150.9, prevAvg: 153.5, keepMax: true },
  'KBO-PL-195326': { name: '홍민건', avg: 150.7, prevAvg: 150.7 },
  // 한화
  'KBO-PL-851974': { name: '강재문', avg: 143.6, prevAvg: 151.3 },
  'KBO-PL-328484': { name: '황준수', avg: 142.9, prevAvg: 150.0 },
  'KBO-PL-802990': { name: '권민균', avg: 139.2, prevAvg: 145.5 },
  'KBO-PL-873946': { name: '장유후', avg: 148.1, prevAvg: 140.6 },
  'KBO-PL-734000': { name: '원종훈', avg: 151.0, prevAvg: 143.0 },
  'KBO-PL-525206': { name: '류현준', avg: 141.1, prevAvg: 141.3 },
  'KBO-PL-151852': { name: '문동준', avg: 150.3, prevAvg: 154.2, keepMax: true },
  'KBO-PL-857759': { name: '김서훈', avg: 150.0, prevAvg: 153.8, keepMax: true },
  // NC
  'KBO-PL-491541': { name: '임정후', avg: 136.6, prevAvg: 146.8 },
  'KBO-PL-516715': { name: '김태강', avg: 143.8, prevAvg: 149.3 },
  'KBO-PL-415200': { name: '이재한', avg: 138.6, prevAvg: 144.4 },
  'KBO-PL-730443': { name: '김태환', avg: 148.1, prevAvg: 143.7 },
  'KBO-PL-434763': { name: '구창준', avg: 142.8, prevAvg: 141.0 },
  'KBO-PL-570010': { name: '신영욱', avg: 150.0, prevAvg: 152.6 },
  // 키움
  // 육성선수는 영구 ID가 나중에 부여되므로 기본 ID로 등록
  '키움-육성-1-김서진': { name: '김서진', avg: 149.5, prevAvg: 139.6 },
  'KBO-PL-747314': { name: '김동균', avg: 149.1, prevAvg: 142.3 },
  'KBO-PL-439213': { name: '임진준', avg: 145.4, prevAvg: 140.0 },
  'KBO-PL-977459': { name: '김연준', avg: 142.1, prevAvg: 137.0 },
  'KBO-PL-941182': { name: '박윤승', avg: 142.0, prevAvg: 146.0 },
  'KBO-PL-773016': { name: '안우준', avg: 153.5, prevAvg: 154.0, keepMax: true },
  'KBO-PL-102236': { name: '박준훈', avg: 152.3, prevAvg: 151.5 },
  'KBO-PL-976222': { name: '알칸타로', avg: 150.9, prevAvg: 151.6 },
  'KBO-PL-298932': { name: '전준필', avg: 149.7, prevAvg: 151.2, keepMax: true },
};

/** 3차: 추가 언론 보도 확인분 (조사일 2026-12-14) */
export const ADDITIONAL_PITCHER_VELOCITY: Record<string, VerifiedPitcherVelocity> = {
  'KBO-PL-580377': { name: '이용철', avg: 145.7, season: 2026, prevAvg: 148.2 },
  'KBO-PL-819888': { name: '양창석', avg: 146.7, season: 2026, prevAvg: 148.0 },
  'KBO-PL-962239': { name: '임지문', avg: 152.9, season: 2025, prevAvg: 150.1 },
};

/** 보정 차수 순서. 새 자료는 뒤에 추가하면 기존 세이브에도 아직 반영되지 않은 차수만 순서대로 적용됩니다. */
const VELOCITY_BATCHES: readonly Readonly<Record<string, VerifiedPitcherVelocity>>[] = [
  VERIFIED_PITCHER_VELOCITY,
  USER_PROVIDED_PITCHER_VELOCITY,
  ADDITIONAL_PITCHER_VELOCITY,
  MEASURED_PITCHER_VELOCITY,
  MEASURED_PITCHER_VELOCITY_OVERRIDES,
];

const round1 = (v: number) => Number(v.toFixed(1));

/**
 * 실제 평균 구속 표를 차수별로 선수당 1회만 반영합니다.
 * - 새 게임: 원본 값이 이미 최신이면 표시만 남김
 * - 기존 세이브: (실제 - 예전 기본값) 차이만 더해 훈련·노쇠화로 바뀐 구속을 보존
 * - 에디터로 수정한 선수: 구속이 예전 기본값 그대로일 때만 반영
 */
export function applyVerifiedPitcherVelocityInPlace(p: Player, userEdited: boolean, isNewGame = false): void {
  if (p.role !== '투수' || p.originType === 'virtual') return;
  const done = p.verifiedVelocityVersion ?? (p.verifiedVelocityApplied ? 1 : 0);
  if (done >= VELOCITY_BATCHES.length) return;
  const entries = VELOCITY_BATCHES.map((batch) => {
    const entry = batch[p.permanentId ?? p.id] ?? batch[p.id];
    return entry && entry.name === p.name ? entry : undefined;
  });
  let pending = entries.slice(done).filter((e): e is VerifiedPitcherVelocity => Boolean(e));
  if (pending.length === 0) return;
  const pit = p.ootpRatings?.pitching;
  const current = pit?.avgVelocityKmh ?? p.pitchRepertoire?.avgVelocityKmh;
  if (current === undefined) return;
  p.verifiedVelocityApplied = true;
  p.verifiedVelocityVersion = VELOCITY_BATCHES.length;
  // 새 게임 원본 값이 이미 어느 차수의 값이면 그 다음 차수부터 적용 (차이를 두 번 더하지 않음)
  if (done === 0) {
    const at = pending.map((e) => Math.abs(current - e.avg) < 0.05).lastIndexOf(true);
    pending = pending.slice(at + 1);
    if (pending.length === 0) return;
  }

  const isEdited = userEdited || Boolean(p.ootpRatings?.userEdited);
  let avg = current;
  let max = pit?.maxVelocityKmh ?? p.pitchRepertoire?.maxVelocityKmh ?? current + 5;
  for (const entry of pending) {
    if (isEdited && Math.abs(avg - entry.prevAvg) >= 0.05) continue;
    // 새 게임은 성장분이 없으므로 생성된 기본값과 무관하게 실제 평균 구속으로 맞춤
    const delta = entry.avg - (isNewGame ? avg : entry.prevAvg);
    avg = round1(avg + delta);
    max = round1(Math.max(avg + 2.8, entry.keepMax ? max : max + delta));
  }
  if (avg === current) return;
  if (pit) {
    pit.avgVelocityKmh = avg;
    pit.maxVelocityKmh = max;
  }
  if (p.pitchRepertoire) {
    p.pitchRepertoire.avgVelocityKmh = avg;
    p.pitchRepertoire.maxVelocityKmh = max;
  }
}
