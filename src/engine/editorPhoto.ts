/**
 * 에디터에서 직접 올린 선수 사진 표시 (Player.editorPhoto)
 * licensedPhotoUrl 에는 로스터 패치가 넣은 사진도 들어가므로, 사용자가 고른 사진인지 따로 기억해 패치 사진보다 먼저 보여 준다.
 */
import type { EditorChangeLogEntry, Player } from '../types/kbo';

/** 게임에 넣어 두었던 사진 경로는 파일이 없어 표시하지 않음 */
const BUNDLED = /\/portraits\//i;

/** 수정 후 사진 주소로 본 표시 값 — 사진을 바꾸지 않았으면 이전 표시를 그대로 유지 */
export function nextEditorPhotoFlag(original: Pick<Player, 'licensedPhotoUrl' | 'editorPhoto'> | null, nextUrl: string | undefined): true | undefined {
  const url = (nextUrl ?? '').trim();
  if (!url || BUNDLED.test(url)) return undefined;
  if (original && (original.licensedPhotoUrl ?? '').trim() === url) return original.editorPhoto;
  return true;
}

/** 이 표시가 생기기 전에 올린 사진: 에디터 수정 내역에 사진 변경이 남아 있으면 사용자가 올린 사진으로 본다 */
export function markEarlierEditorPhotosInPlace(
  players: Record<string, Player> | Player[],
  history: EditorChangeLogEntry[] | undefined
): number {
  if (!history?.length) return 0;
  const list = Array.isArray(players) ? players : Object.values(players);
  const edited = new Set(
    history
      .filter((h) => (h.targetType === 'PLAYER' || h.targetType === 'NEW_PLAYER') && h.diffs?.some((d) => d.field === 'licensedPhotoUrl'))
      .map((h) => h.targetId)
  );
  let count = 0;
  for (const p of list) {
    if (!p || p.editorPhoto || !edited.has(p.id) || !nextEditorPhotoFlag(null, p.licensedPhotoUrl)) continue;
    p.editorPhoto = true;
    count += 1;
  }
  return count;
}
