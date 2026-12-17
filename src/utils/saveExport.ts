import { KBO_TEAMS } from '../data/kboTeams';
import {
  exportCareerJson,
  formatStorageBytes,
  loadCareerByIdAsync,
} from '../storage/careerStorage';
import { CareerSave } from '../types/kbo';

export interface SaveExportResult {
  filename: string;
  byteSize: number;
  formattedSize: string;
  rawJson: string;
}

function sanitizeFilenameSegment(raw: string): string {
  return raw
    .trim()
    .replace(/[\\/:*?"<>|\s]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

function formatExportTimestamp(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}${m}${d}_${hh}${mm}`;
}

/**
 * 저장 슬롯/구단/시즌 정보를 담은 읽기 쉬운 세이브 파일명을 생성합니다.
 * 예: KPB_GM_2027_KIA_62G_20261209_0130.json (가져오기는 파일 이름과 무관 · 예전 KBO_GM_ 파일도 그대로 불러옴)
 */
export function buildCareerExportFilename(career: CareerSave, suffix?: string): string {
  const team = KBO_TEAMS[career.playerTeamId];
  const clubSegment = sanitizeFilenameSegment(
    career.expansion?.profile?.shortName ||
      career.expansion?.profile?.name ||
      team?.shortName ||
      career.playerTeamId
  );
  const seasonSegment = `${career.season}`;
  const gamesSegment = `${career.gamesPlayed}G`;
  const stamp = formatExportTimestamp();
  const extra = suffix ? `_${sanitizeFilenameSegment(suffix)}` : '';
  return `KPB_GM_${seasonSegment}_${clubSegment}_${gamesSegment}${extra}_${stamp}.json`;
}

/**
 * CareerSave를 검증·직렬화하여 브라우저에서 .json 파일로 다운로드합니다.
 * (exportCareerJson을 사용하므로 importCareerJson과 100% 호환됩니다.)
 */
export function downloadCareerSaveJson(career: CareerSave, suffix?: string): SaveExportResult {
  const rawJson = exportCareerJson(career);
  const filename = buildCareerExportFilename(career, suffix);
  const blob = new Blob([rawJson], { type: 'application/json;charset=utf-8' });
  const byteSize = blob.size;
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  // Safari 및 모바일 브라우저에서 다운로드 시작 전 URL 해제 방지
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);

  return {
    filename,
    byteSize,
    formattedSize: formatStorageBytes(byteSize),
    rawJson,
  };
}

/**
 * CareerSave JSON 문자열을 클립보드에 복사합니다.
 */
export async function copyCareerSaveJsonToClipboard(
  career: CareerSave
): Promise<{ byteSize: number; formattedSize: string }> {
  const rawJson = exportCareerJson(career);
  const byteSize = new Blob([rawJson]).size;

  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    await navigator.clipboard.writeText(rawJson);
  } else {
    const textarea = document.createElement('textarea');
    textarea.value = rawJson;
    textarea.setAttribute('readonly', 'true');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    if (!ok) {
      throw new Error('클립보드 복사를 지원하지 않는 브라우저입니다. JSON 파일 저장을 이용해주세요.');
    }
  }

  return {
    byteSize,
    formattedSize: formatStorageBytes(byteSize),
  };
}

/**
 * 메모리/LocalStorage/IndexedDB 어디에 있든 슬롯 ID로 전체 CareerSave를 비동기 로드합니다.
 */
export async function loadCareerForExportAsync(careerId: string): Promise<CareerSave | null> {
  return await loadCareerByIdAsync(careerId);
}

/**
 * 슬롯 ID를 받아 .json 파일로 다운로드합니다.
 */
export async function exportCareerByIdDownloadAsync(
  careerId: string
): Promise<SaveExportResult & { career: CareerSave }> {
  const loaded = await loadCareerForExportAsync(careerId);
  if (!loaded) {
    throw new Error('선택한 세이브 슬롯 데이터를 불러오지 못했습니다.');
  }
  const result = downloadCareerSaveJson(loaded);
  return { ...result, career: loaded };
}

/**
 * 슬롯 ID를 받아 JSON 텍스트를 클립보드에 복사합니다.
 */
export async function exportCareerByIdClipboardAsync(
  careerId: string
): Promise<{ career: CareerSave; byteSize: number; formattedSize: string }> {
  const loaded = await loadCareerForExportAsync(careerId);
  if (!loaded) {
    throw new Error('선택한 세이브 슬롯 데이터를 불러오지 못했습니다.');
  }
  const result = await copyCareerSaveJsonToClipboard(loaded);
  return { ...result, career: loaded };
}
