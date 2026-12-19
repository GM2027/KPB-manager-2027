/**
 * ZIP 로스터 패치용 새 게임 구단 선택 배너 ("CHOOSE YOUR CLUB / 당신의 팀을 선택하세요") 커스텀 이미지 레지스트리
 * - cinematics/gmflow/choose-your-club.*, ui/choose-your-club.*, 루트 choose-your-club.* / club-select.* / 구단선택.* 등 자동 인식
 * - NewGameWizard가 useSyncExternalStore로 구독하여 패치 적용·해제 시 즉시 반영됩니다.
 */

const CLUB_SELECT_STEM_ALIASES = new Set<string>([
  'choose_your_club',
  'chooseyourclub',
  'choose_club',
  'chooseclub',
  'club_select',
  'clubselect',
  'club_select_banner',
  'team_select',
  'teamselect',
  'team_select_banner',
  'select_club',
  'select_team',
  'new_game_banner',
  'newgame_banner',
  '구단선택',
  '구단_선택',
  '구단선택배너',
  '구단선택화면',
  '팀선택',
  '팀_선택',
  '팀선택배너',
  '팀선택화면',
]);

const CLUB_SELECT_DEDICATED_DIRS = [
  'choose_your_club',
  'choose-your-club',
  'chooseyourclub',
  'club_select',
  'club-select',
  'team_select',
  'team-select',
  '구단선택',
  '팀선택',
];

function normalizeStem(raw: string): string {
  return raw
    .normalize('NFC')
    .trim()
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/[\s-]+/g, '_');
}

export function isClubSelectImageAssetPath(entryPath: string): boolean {
  if (!entryPath) return false;
  const clean = entryPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = clean.split('/').filter(Boolean);
  if (parts.length === 0) return false;

  const base = parts[parts.length - 1];
  const stem = normalizeStem(base);
  const compactStem = stem.replace(/_/g, '');

  // 전용 폴더 (club_select/*, choose-your-club/*, 구단선택/*, 팀선택/* 등) 내부의 이미지
  const dirParts = parts.slice(0, -1).map((seg) => seg.normalize('NFC').trim().toLowerCase());
  const inDedicatedDir = dirParts.some((seg) =>
    CLUB_SELECT_DEDICATED_DIRS.some((dir) => seg === dir || seg.includes('구단선택') || seg.includes('팀선택'))
  );
  if (inDedicatedDir) {
    return true;
  }

  // 파일명이 choose-your-club / club-select / team-select / 구단선택 / 팀선택 등인 경우
  // (루트 직결, cinematics/gmflow/*, gmflow/*, ui/*, banners/*, images/* 등 모든 위치 지원)
  if (CLUB_SELECT_STEM_ALIASES.has(stem) || CLUB_SELECT_STEM_ALIASES.has(compactStem)) {
    return true;
  }

  return false;
}

let activeCustomClubSelectImage: string | null = null;
const listeners = new Set<() => void>();

export function setActiveCustomClubSelectImage(dataUrl?: string | null): void {
  const next = typeof dataUrl === 'string' && dataUrl.trim().length > 0 ? dataUrl.trim() : null;
  if (activeCustomClubSelectImage === next) return;
  activeCustomClubSelectImage = next;
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  }
}

export function getCustomClubSelectImageSnapshot(): string | null {
  return activeCustomClubSelectImage;
}

export function subscribeCustomClubSelectImage(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
