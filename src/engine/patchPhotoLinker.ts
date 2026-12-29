import { createNewCareer } from '../data/newGameTemplate';
import type { CareerSave, Player, TeamId } from '../types/kbo';
import { getOwnPatchPortraitPathKey } from './patchPortraitKey';
import { applyRosterPatchToCareerInPlace, resolvePatchPortraitKey, type RosterPatchPackage } from './rosterPatchEngine';

export interface PatchPhotoLinkItem {
  teamId: TeamId;
  /** 사진 파일 이름 (확장자 제외) */
  fileName: string;
  /** 연결했거나 비슷한 선수 이름 */
  playerName?: string;
}

export interface PatchPhotoLinkReport {
  /** 파일 이름이 조금 달랐지만 선수를 특정해 연결한 사진 */
  linked: PatchPhotoLinkItem[];
  /** 어느 선수의 사진인지 알 수 없는 사진 */
  unlinked: PatchPhotoLinkItem[];
}

const clean = (s: string) => s.normalize('NFC').replace(/\s+/g, '');

/** 두 이름의 차이: swap = 글자 순서만 바뀜, vowel = 한 글자의 모음만 다름, near = 한 글자가 다름 */
export function compareKoreanNames(a: string, b: string): 'same' | 'swap' | 'vowel' | 'near' | 'different' {
  const x = [...clean(a)];
  const y = [...clean(b)];
  if (x.join('') === y.join('')) return 'same';
  if (x.length !== y.length || x.length < 2) return 'different';
  const diff = x.map((_, i) => i).filter((i) => x[i] !== y[i]);
  if (diff.length === 2) return x[diff[0]] === y[diff[1]] && x[diff[1]] === y[diff[0]] ? 'swap' : 'different';
  if (diff.length !== 1) return 'different';
  // 성만 다른 경우는 다른 사람
  if (diff[0] === 0) return 'different';
  const parts = (c: string) => {
    const code = c.charCodeAt(0) - 0xac00;
    return code >= 0 && code < 11172 ? [Math.floor(code / 588), code % 28] : null;
  };
  const p = parts(x[diff[0]]);
  const q = parts(y[diff[0]]);
  return p && q && p[0] === q[0] && p[1] === q[1] ? 'vowel' : 'near';
}

/**
 * 이름이 맞지 않아 쓰이지 않는 구단 폴더의 선수 사진을 찾아 선수와 연결한다 (patch.portraitAliases에 추가).
 * - 후보: 사진이 없는 선수만. 같은 구단에서 글자 순서·모음만 다른 선수가 한 명이거나, 이름이 같은 선수가 리그에 한 명일 때만 연결
 * - 그 밖에는 다른 사람의 사진이 붙지 않도록 안내만 한다
 */
export function linkMisnamedPatchPhotosInPlace(patch: RosterPatchPackage, career?: CareerSave): PatchPhotoLinkReport {
  const report: PatchPhotoLinkReport = { linked: [], unlinked: [] };
  const files: (PatchPhotoLinkItem & { key: string })[] = [];
  for (const [alias, key] of Object.entries(patch.portraitAliases ?? {})) {
    const m = /^([^:]+)::(.+)$/.exec(alias);
    if (!m || m[1] === 'name' || m[1] === 'path' || !/[가-힣]/.test(m[2]) || /^path::(virtual|ulsan)/.test(key)) continue;
    // 별칭이 아니라 실제 파일 이름과 같은 항목만
    if (clean(key.split(/[/:]/).pop() ?? '') !== clean(m[2])) continue;
    files.push({ teamId: m[1] as TeamId, fileName: m[2], key });
  }
  if (files.length === 0) return report;

  const base = createNewCareer({ teamId: 'LG', seed: 2027, skipPreGameEditor: true });
  applyRosterPatchToCareerInPlace(base, patch);
  const players = Object.values(base.players);
  const everyone: Player[] = [...players, ...Object.values(career?.players ?? {})];
  const used = new Set<string>();
  for (const p of everyone) {
    const key = resolvePatchPortraitKey(patch, p);
    if (key) used.add(key);
  }
  const photoless = players.filter((p) => !resolvePatchPortraitKey(patch, p));
  const withPhoto = new Set(everyone.filter((p) => !photoless.includes(p)).map((p) => clean(p.name)));
  const otherNames = new Set(
    [base, ...(career ? [career] : [])].flatMap((c) => [
      ...(c.ulsanWhales?.roster ?? []).map((u) => clean(u.name)),
      ...(c.amateurAndOverseas?.overseasPlayers ?? []).map((o) => clean(o.name)),
    ])
  );

  const picks: { file: (typeof files)[number]; player: Player }[] = [];
  for (const file of files) {
    if (used.has(file.key)) continue;
    const sameName = photoless.filter((p) => clean(p.name) === clean(file.fileName));
    // 이미 사진이 있는 선수의 다른 사진·해외파·울산 선수 사진은 이름 오류가 아님
    if (sameName.length === 0 && (withPhoto.has(clean(file.fileName)) || otherNames.has(clean(file.fileName)))) continue;
    const team = photoless.filter((p) => p.teamId === file.teamId);
    const sure =
      sameName.length > 0
        ? sameName
        : team.filter((p) => ['swap', 'vowel'].includes(compareKoreanNames(p.name, file.fileName)));
    if (sure.length === 1) {
      picks.push({ file, player: sure[0] });
      continue;
    }
    const near = team.filter((p) => compareKoreanNames(p.name, file.fileName) !== 'different');
    report.unlinked.push({ teamId: file.teamId, fileName: file.fileName, playerName: near.length === 1 ? near[0].name : undefined });
  }

  for (const { file, player } of picks) {
    if (picks.filter((x) => x.player === player).length > 1) {
      report.unlinked.push({ teamId: file.teamId, fileName: file.fileName, playerName: player.name });
      continue;
    }
    const aliases = (patch.portraitAliases ??= {});
    aliases[`${player.teamId}::${player.name}`] = file.key;
    // 이적해도 유지되도록 선수 고유 사진 자리에도 연결 (나중에 맞는 이름의 파일을 넣으면 그 파일이 우선)
    const own = getOwnPatchPortraitPathKey(player);
    if (own && !aliases[own]) aliases[own] = file.key;
    report.linked.push({ teamId: file.teamId, fileName: file.fileName, playerName: player.name });
  }
  return report;
}
