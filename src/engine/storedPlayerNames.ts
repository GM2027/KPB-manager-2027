import type { CareerSave } from '../types/kbo';

/**
 * 선수 개명(로스터 패치 등) 뒤에도 세이브 곳곳에 따로 저장된 이름을 현재 이름으로 맞춥니다.
 * - playerId가 함께 있는 기록(FA 입찰·이적·수상 등): 선수의 현재 이름으로 교체
 * - 뉴스·거래 내역 같은 문장: renames에 있는 옛 이름이 독립된 단어로 쓰인 경우만 교체
 * - 현재 쓰이고 있는 이름과 같은 옛 이름은 다른 선수를 가리킬 수 있어 문장에서는 바꾸지 않음
 */

const PLAYER_NAME_KEY = /^(\w*[pP]layer)Name$/;
const PERSON_NAME_KEY = /^(\w*[pP]layerName|\w*[mM]vpName|leaderName|batterName|captainName|starterName|\w*[mM]anagerName|\w*Leader)$/;
const TEXT_KEY = /(headline|body|summary|note|description|detail|message|title|text|label|reason|comment|content)$/i;
/** 이름 뒤에 바로 붙을 수 있는 말 */
const PARTICLE =
  /^(이|가|은|는|을|를|의|와|과|도|만|에|에게|에게서|께서|으로|로|이나|나|까지|부터|보다|처럼|마저|조차|라는|이라는|이다|이며|이고|선수|투수|포수)$/;
/** 한 사람의 이름만 담긴 문자열 ("A·B", "A 외 2명" 같은 표기는 문장으로 처리) */
const SINGLE_NAME = /^[가-힣A-Za-z .'()\-0-9]+$/;

function replaceNamesInText(text: string, renames: ReadonlyMap<string, string>): string {
  let out = text;
  // 띄어쓰기가 있는 이름(외국인 선수)
  for (const [from, to] of renames) if (from.includes(' ') && out.includes(from)) out = out.split(from).join(to);
  return out.replace(/[가-힣]+/g, (word) => {
    for (let len = Math.min(4, word.length); len >= 2; len--) {
      const to = renames.get(word.slice(0, len));
      if (!to) continue;
      const rest = word.slice(len);
      if (rest === '' || (len >= 3 && PARTICLE.test(rest))) return to + rest;
    }
    return word;
  });
}

/** 바뀐 문자열 수를 돌려줌 */
export function syncStoredPlayerNamesInPlace(career: CareerSave, renames: Iterable<readonly [string, string]>): number {
  const currentNames = new Set(
    [
      ...Object.values(career.players),
      ...(career.draftState?.candidates ?? []),
      ...(career.amateurAndOverseas?.prospects ?? []),
      ...(career.ulsanWhales?.roster ?? []),
      ...Object.values(career.coaches ?? {}).flat(),
      ...(career.faCoaches ?? []),
    ].map((p) => p?.name)
  );
  const map = new Map<string, string>();
  const ambiguous = new Set<string>();
  for (const [from, to] of renames) {
    if (!from || !to || from === to || currentNames.has(from)) continue;
    if (map.has(from) && map.get(from) !== to) ambiguous.add(from);
    map.set(from, to);
  }
  for (const name of ambiguous) map.delete(name);

  let changed = 0;
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) if (item && typeof item === 'object') visit(item);
      return;
    }
    const obj = node as Record<string, unknown>;
    for (const key of Object.keys(obj)) {
      const value = obj[key];
      if (value && typeof value === 'object') {
        visit(value);
        continue;
      }
      if (typeof value !== 'string' || value.length < 2) continue;
      let next = value;
      const idPrefix = PLAYER_NAME_KEY.exec(key)?.[1];
      const id = idPrefix ? obj[`${idPrefix}Id`] : undefined;
      const linked = typeof id === 'string' ? career.players[id] : undefined;
      if (linked && SINGLE_NAME.test(value) && !/외 \d+명/.test(value)) next = linked.name;
      else if (map.size > 0 && (PERSON_NAME_KEY.test(key) || TEXT_KEY.test(key))) next = replaceNamesInText(value, map);
      if (next !== value) {
        obj[key] = next;
        changed += 1;
      }
    }
  };
  // 에디터 되돌리기용 원본은 수정 전 상태 그대로 보존
  for (const [key, value] of Object.entries(career)) {
    if (key !== 'editorOriginals' && value && typeof value === 'object') visit(value);
  }
  return changed;
}
