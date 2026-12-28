import { normalizePortraitPatchPathKey } from '../data/portraitPatchHashIndex';
import { isVirtualForeignPortraitUrl } from '../data/portraitUrlKinds';
import { LICENSED_REAL_PLAYER_PORTRAITS, resolveLicensedRealPlayerPhoto } from '../data/playerPortraitRegistry';
import type { Player, TeamId } from '../types/kbo';

/** 사진 키(ID · 구단::이름 · path::…)를 패치 안의 실제 사진 키로 바꾼다. 없으면 null */
export type PatchPortraitKeyResolver = (key: string) => string | null;

/** 등록 선수마다 정해진 사진들: 이 사진은 주인이 따로 있으므로 이름만 같은 다른 선수에게 쓰지 않는다 */
function collectOwnedPortraitKeys(resolve: PatchPortraitKeyResolver): Set<string> {
  const owned = new Set<string>();
  for (const entry of Object.values(LICENSED_REAL_PLAYER_PORTRAITS)) {
    const key = normalizePortraitPatchPathKey(entry.url);
    const hit = key ? resolve(key) : null;
    if (hit) owned.add(hit);
  }
  return owned;
}

const ownedCache = new WeakMap<object, Set<string>>();

/** 사진 등록이 없는 선수가 처음 몸담은 구단 (이적 후에도 원래 구단 폴더의 사진을 찾기 위함) */
function getPortraitOriginTeamId(player: Player): TeamId | undefined {
  const fromId =
    /^(?:reserve2027|military2027|sangmu-real)-([^-]+)-/.exec(player.id)?.[1] ?? /^([^-]+)-육성-/.exec(player.id)?.[1];
  if (fromId) return fromId as TeamId;
  return player.rookieInfo ? player.careerTeamHistory?.find((h) => h.teamId)?.teamId ?? undefined : undefined;
}

/**
 * 이름으로 연결되는 패치 사진 선택 (동명이인 구분)
 * - 본인 고유 사진이 있으면 소속 구단이 바뀌어도 항상 그 사진을 쓴다
 * - 없으면 원소속 구단 → 현재 구단 폴더 순서로 찾되, 다른 등록 선수의 사진은 쓰지 않는다
 * - 주인이 정해지지 않은 사진(사용자가 새로 넣은 파일)은 예전처럼 현재 구단·이름으로 연결
 */
export function pickNamedPatchPortraitKey(
  player: Player,
  resolve: PatchPortraitKeyResolver,
  cacheToken: object
): string | null {
  const byTeam = (teamId: string) => resolve(`${teamId}::${player.name}`);
  const licensed = resolveLicensedRealPlayerPhoto(player);
  const ownPath =
    licensed && !isVirtualForeignPortraitUrl(licensed.url) ? normalizePortraitPatchPathKey(licensed.url) : null;
  const own = ownPath ? resolve(ownPath) : null;
  if (own) return own;
  const origin = getPortraitOriginTeamId(player);
  if (origin && origin !== player.teamId) {
    const hit = byTeam(origin);
    if (hit) return hit;
  }

  for (const hit of [byTeam(player.teamId), resolve(`name::${player.name}`)]) {
    if (!hit) continue;
    if (origin && origin === player.teamId) return hit;
    let owned = ownedCache.get(cacheToken);
    if (!owned) {
      owned = collectOwnedPortraitKeys(resolve);
      ownedCache.set(cacheToken, owned);
    }
    if (!owned.has(hit)) return hit;
  }
  return null;
}
