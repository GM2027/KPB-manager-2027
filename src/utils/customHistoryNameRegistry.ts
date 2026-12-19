/**
 * 로스터 패치(.zip)로 지정된 영구결번 레전드 · KPB 역대 공식 기록 아카이브 이름 오버라이드 전역 레지스트리
 * - 기존 세이브 파일 구조를 변경하지 않고 UI/아카이브/등번호판에 즉시 반영
 * - 패치 해제(null) 시 즉시 기본 이름으로 원복
 */
import type { TeamId } from '../types/kbo';

export interface CustomHistoryNamesPayload {
  /** 기존(가상) 이름 -> 패치 이름 치환 맵 (예: { "이승열": "이승엽", "최진": "최정" }) */
  nameMap?: Record<string, string>;
  /** `${teamId}::${number}` -> 영구결번 선수명 (예: { "삼성::36": "이승엽" }) */
  retiredNumberNames?: Record<string, string>;
  /** 정규화된 기록 라벨 -> 공식 기록 보유자 문자열 */
  recordHolderOverrides?: Record<string, string>;
}

let activeNameMap: Record<string, string> = {};
let sortedNameEntries: [string, string][] = [];
let activeRetiredNumberNames: Record<string, string> = {};
let activeRecordHolderOverrides: Record<string, string> = {};
let version = 0;
const listeners = new Set<() => void>();

export function normalizeArchiveRecordLabelKey(label: string): string {
  return (label ?? '')
    .normalize('NFC')
    .trim()
    .replace(/\bKPB\b/gi, 'KBO')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function buildRetiredNumberOverrideKey(
  teamId: TeamId | string,
  uniformNumber: number
): string {
  return `${String(teamId).trim()}::${Math.round(uniformNumber)}`;
}

function notify(): void {
  version += 1;
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  }
}

export function setActiveCustomHistoryNames(payload: CustomHistoryNamesPayload | null): void {
  const nextNameMap: Record<string, string> = {};
  if (payload?.nameMap) {
    for (const [fromRaw, toRaw] of Object.entries(payload.nameMap)) {
      const from = fromRaw.normalize('NFC').trim();
      const to = (toRaw ?? '').normalize('NFC').trim();
      if (from && to && from !== to) {
        nextNameMap[from] = to;
      }
    }
  }

  const nextRetired: Record<string, string> = {};
  if (payload?.retiredNumberNames) {
    for (const [keyRaw, valRaw] of Object.entries(payload.retiredNumberNames)) {
      const key = keyRaw.trim();
      const val = (valRaw ?? '').normalize('NFC').trim();
      if (key && val) {
        nextRetired[key] = val;
      }
    }
  }

  const nextRecords: Record<string, string> = {};
  if (payload?.recordHolderOverrides) {
    for (const [labelRaw, holderRaw] of Object.entries(payload.recordHolderOverrides)) {
      const key = normalizeArchiveRecordLabelKey(labelRaw);
      const holder = (holderRaw ?? '').normalize('NFC').trim();
      if (key && holder) {
        nextRecords[key] = holder;
      }
    }
  }

  activeNameMap = nextNameMap;
  // 긴 이름부터 먼저 치환하여 부분 문자열 충돌 방지
  sortedNameEntries = Object.entries(nextNameMap).sort((a, b) => b[0].length - a[0].length);
  activeRetiredNumberNames = nextRetired;
  activeRecordHolderOverrides = nextRecords;
  notify();
}

export function getActiveCustomHistoryNames(): {
  nameMap: Record<string, string>;
  retiredNumberNames: Record<string, string>;
  recordHolderOverrides: Record<string, string>;
} {
  return {
    nameMap: { ...activeNameMap },
    retiredNumberNames: { ...activeRetiredNumberNames },
    recordHolderOverrides: { ...activeRecordHolderOverrides },
  };
}

export function hasActiveCustomHistoryNames(): boolean {
  return (
    sortedNameEntries.length > 0 ||
    Object.keys(activeRetiredNumberNames).length > 0 ||
    Object.keys(activeRecordHolderOverrides).length > 0
  );
}

export function applyCustomHistoryNameWithMap(
  text: string,
  entries: ReadonlyArray<readonly [string, string]>
): string {
  if (!text || entries.length === 0) return text;
  let out = text.normalize('NFC');
  for (const [from, to] of entries) {
    if (from && to && from !== to && out.includes(from)) {
      out = out.split(from).join(to);
    }
  }
  return out;
}

export function applyCustomHistoryName(text: string): string {
  return applyCustomHistoryNameWithMap(text, sortedNameEntries);
}

export function resolveCustomRetiredLegendName(
  teamId: TeamId | string,
  uniformNumber: number | undefined,
  fallbackName: string
): string {
  if (uniformNumber !== undefined && Number.isFinite(uniformNumber)) {
    const direct = activeRetiredNumberNames[buildRetiredNumberOverrideKey(teamId, uniformNumber)];
    if (direct) return direct;
  }
  return applyCustomHistoryName(fallbackName);
}

export function resolveCustomArchiveHolder(label: string, fallbackHolder: string): string {
  const direct = activeRecordHolderOverrides[normalizeArchiveRecordLabelKey(label)];
  if (direct) return applyCustomHistoryName(direct);
  return applyCustomHistoryName(fallbackHolder);
}

export function subscribeCustomHistoryNames(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getCustomHistoryNamesVersion(): number {
  return version;
}
