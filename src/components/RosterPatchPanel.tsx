import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileArchive,
  Info,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  applyRosterPatchToCareerInPlace,
  buildSampleRosterPatchZip,
  exportRosterPatchZipBytes,
  mergeRosterPatchPackages,
  parseRosterPatchZip,
  RosterPatchMeta,
} from '../engine/rosterPatchEngine';
import { linkMisnamedPatchPhotosInPlace, type PatchPhotoLinkReport } from '../engine/patchPhotoLinker';
import { KBO_TEAMS } from '../data/kboTeams';
import { loadPreGameEditorStore } from '../storage/editorStorage';
import {
  clearActiveRosterPatch,
  getActiveRosterPatch,
  hydrateActiveRosterPatch,
  loadRosterPatchMetaSync,
  saveActiveRosterPatch,
  subscribeRosterPatch,
} from '../storage/rosterPatchStorage';
import { CareerSave } from '../types/kbo';

interface RosterPatchPanelProps {
  /** 타이틀 설정 모달 등 좁은 영역용 컴팩트 레이아웃 */
  compact?: boolean;
  /** 진행 중인 세이브가 있을 때 즉시 반영 옵션 제공 */
  career?: CareerSave;
  onUpdateCareer?: (next: CareerSave, backup?: CareerSave) => void;
  onNotify?: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)}MB`;
}

export const RosterPatchPanel: React.FC<RosterPatchPanelProps> = ({
  compact = false,
  career,
  onUpdateCareer,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [meta, setMeta] = useState<RosterPatchMeta | null>(() => loadRosterPatchMetaSync());
  const [applyToCurrentSave, setApplyToCurrentSave] = useState<boolean>(Boolean(career && onUpdateCareer));
  const [mergeWithExisting, setMergeWithExisting] = useState<boolean>(true);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [photoReport, setPhotoReport] = useState<PatchPhotoLinkReport | null>(null);

  useEffect(() => {
    void hydrateActiveRosterPatch().then((p) => {
      setMeta(p?.meta ?? loadRosterPatchMetaSync());
    });
    return subscribeRosterPatch(() => {
      setMeta(getActiveRosterPatch()?.meta ?? loadRosterPatchMetaSync());
    });
  }, []);

  const handleZipFile = async (file: File | null | undefined) => {
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage(null);

    if (!file.name.toLowerCase().endsWith('.zip')) {
      const msg = '로스터 패치는 .zip 압축 파일만 지원합니다.';
      setErrorMessage(msg);
      onNotify?.(msg, 'error');
      return;
    }

    setPhotoReport(null);
    setBusy(true);
    setProgressText('ZIP 파일을 읽는 중...');
    try {
      const buffer = await file.arrayBuffer();
      const parsed = await parseRosterPatchZip(buffer, file.name, {
        onProgress: (done, total) => {
          setProgressText(`ZIP 패치 분석 중... (${done.toLocaleString()} / ${total.toLocaleString()})`);
        },
      });
      const existingPatch = mergeWithExisting ? getActiveRosterPatch() : null;
      const patch = existingPatch ? mergeRosterPatchPackages(existingPatch, parsed) : parsed;
      try {
        const report = linkMisnamedPatchPhotosInPlace(patch, career);
        if (report.linked.length > 0 || report.unlinked.length > 0) setPhotoReport(report);
      } catch {
        // 사진 이름 확인에 실패해도 패치 설치는 계속
      }
      setProgressText('브라우저 저장소에 패치를 반영하는 중...');
      await saveActiveRosterPatch(patch, (done, total) => {
        setProgressText(`프로필 이미지 저장 중... (${done.toLocaleString()} / ${total.toLocaleString()})`);
      });
      setMeta(patch.meta);

      let extraSummary = '';
      if (career && onUpdateCareer && applyToCurrentSave) {
        const backup = structuredClone(career);
        const next = structuredClone(career);
        const applied = applyRosterPatchToCareerInPlace(next, patch);
        onUpdateCareer(next, backup);
        extraSummary = ` · 현재 세이브 즉시 반영(구단 ${applied.teamsUpdated}, 선수 수정 ${applied.playersUpdated}/신규 ${applied.playersCreated}${applied.overseasUpdated > 0 ? `, 해외파 ${applied.overseasUpdated}` : ''}, 코치 ${applied.coachesUpdated}${(applied.historyNamesUpdated ?? 0) > 0 ? `, 레전드·기록 ${applied.historyNamesUpdated}` : ''}, 로고 ${applied.logosUpdated}, 프로필 ${applied.portraitsLinked})`;
      }

      const modeLabel = existingPatch ? '병합 설치' : '설치';
      const msg = `로스터 패치 [${patch.meta.name} v${patch.meta.version}] ${modeLabel} 완료! (프로필 ${patch.meta.portraitCount.toLocaleString()}장) 새 게임(나만의 구단 창단 포함) 시작 시 자동 적용됩니다${extraSummary}.`;
      setStatusMessage(msg);
      onNotify?.(msg, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ZIP 로스터 패치 적용 중 오류가 발생했습니다.';
      setErrorMessage(msg);
      onNotify?.(msg, 'error');
    } finally {
      setBusy(false);
      setProgressText(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleApplyInstalledToCurrentSave = () => {
    if (!career || !onUpdateCareer) return;
    const patch = getActiveRosterPatch();
    if (!patch) return;
    setErrorMessage(null);
    const backup = structuredClone(career);
    const next = structuredClone(career);
    const applied = applyRosterPatchToCareerInPlace(next, patch);
    onUpdateCareer(next, backup);
    const msg = `설치된 패치 [${patch.meta.name}]를 현재 세이브에 반영했습니다. (구단 ${applied.teamsUpdated} · 선수 수정 ${applied.playersUpdated}/신규 ${applied.playersCreated}${applied.overseasUpdated > 0 ? ` · 해외파 ${applied.overseasUpdated}` : ''} · 코치 ${applied.coachesUpdated}${(applied.historyNamesUpdated ?? 0) > 0 ? ` · 레전드·기록 ${applied.historyNamesUpdated}` : ''} · 로고 ${applied.logosUpdated} · 프로필 ${applied.portraitsLinked})`;
    setStatusMessage(msg);
    onNotify?.(msg, 'success');
  };

  const handleClearPatch = async () => {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await clearActiveRosterPatch();
      setMeta(null);
      setPhotoReport(null);
      const msg = '설치된 ZIP 로스터 패치를 해제하고 기본 리그 설정으로 복원했습니다.';
      setStatusMessage(msg);
      onNotify?.(msg, 'info');
    } finally {
      setBusy(false);
    }
  };

  const handleExportCurrentZip = () => {
    setErrorMessage(null);
    try {
      const result = exportRosterPatchZipBytes({
        career: career ?? null,
        preGameEditorStore: loadPreGameEditorStore(),
        activePatch: getActiveRosterPatch(),
      });
      const copy = new Uint8Array(result.bytes.byteLength);
      copy.set(result.bytes);
      const blob = new Blob([copy], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      const msg = `현재 설정을 [${result.fileName}]로 내보냈습니다. (구단 ${result.teamCount} · 선수 ${result.playerCount} · 코치 ${result.coachCount} · 로고 ${result.logoCount} · 스타디움 ${result.stadiumImageCount} · 취임식 ${result.inaugurationImageCount})`;
      setStatusMessage(msg);
      onNotify?.(msg, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ZIP 내보내기 중 오류가 발생했습니다.';
      setErrorMessage(msg);
      onNotify?.(msg, 'error');
    }
  };

  const handleDownloadSampleZip = () => {
    const zipBytes = buildSampleRosterPatchZip();
    const copy = new Uint8Array(zipBytes.byteLength);
    copy.set(zipBytes);
    const blob = new Blob([copy], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'KPB_roster_patch_sample.zip';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5 text-xs sm:text-sm">
            <FileArchive className="w-3.5 h-3.5 text-orange-500 shrink-0" />
            <span>로스터 패치 (.zip)</span>
            {meta ? (
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                적용 중 · v{meta.version}
              </span>
            ) : (
              <span className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[10px] font-semibold">
                미설치
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            구단명·선수 로스터(JSON/CSV)·코치·로고·프로필 사진이 담긴 .zip 파일을 넣으면 즉시 로스터 패치가 적용됩니다.
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
          >
            <Info className="w-3 h-3" />
            <span>구조 안내</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleExportCurrentZip}
            title="현재 구단명·로스터·에디터·로고·스타디움 설정을 공유용 .zip 로스터 패치로 내보냅니다"
            className="px-2.5 py-1 rounded border border-emerald-500/40 bg-emerald-500/10 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3 h-3" />
            <span>내보내기 .zip</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadSampleZip}
            className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3 h-3 text-orange-500" />
            <span>샘플 .zip</span>
          </button>
        </div>
      </div>

      {/* 드래그 앤 드롭 업로드 존 */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const dropped = e.dataTransfer.files?.[0];
          void handleZipFile(dropped);
        }}
        onClick={() => !busy && fileInputRef.current?.click()}
        className={`rounded-xl border-2 border-dashed transition-colors cursor-pointer ${
          compact ? 'px-3 py-3' : 'px-4 py-4'
        } ${
          dragging
            ? 'border-orange-500 bg-orange-500/10'
            : 'border-slate-300 dark:border-slate-700 hover:border-orange-400 bg-slate-50/70 dark:bg-slate-900/50'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".zip,application/zip,application/x-zip-compressed"
          className="hidden"
          onChange={(e) => void handleZipFile(e.target.files?.[0])}
        />
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-orange-500/15 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
              <Upload className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                {busy
                  ? progressText ?? 'ZIP 로스터 패치 분석 및 적용 중...'
                  : '여기에 로스터 패치 .zip 파일을 드래그하거나 클릭해서 선택하세요'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                patch.json · teams.json · players.json/csv · foreign.json · overseas.json · coaches.json · legends.json/records.json · overseas_clubs.json · logos/*(logos/overseas/* 포함) · awards/* · portraits/*(public_portraits 포함) · stadiums/* · inauguration/* · choose-your-club.* 자동 인식
              </div>
            </div>
          </div>
          <span className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold shrink-0">
            ZIP 선택
          </span>
        </div>
      </div>

      {meta && (
        <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={mergeWithExisting}
            onChange={(e) => setMergeWithExisting(e.target.checked)}
            className="w-3.5 h-3.5 accent-orange-600"
          />
          <span>기존 패치 유지하고 추가 병합 (프로필·스타디움·로고 ZIP을 따로 올려도 이전 패치 유지)</span>
        </label>
      )}

      {career && onUpdateCareer && (
        <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={applyToCurrentSave}
            onChange={(e) => setApplyToCurrentSave(e.target.checked)}
            className="w-3.5 h-3.5 accent-orange-600"
          />
          <span>업로드 시 현재 진행 중인 세이브 [{career.label}]에도 즉시 로스터 패치 반영 (실행 취소 백업 자동 생성)</span>
        </label>
      )}

      {/* 파일 이름이 선수 이름과 다른 사진 안내 */}
      {photoReport && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-2 text-[11px] text-slate-800 dark:text-slate-200" data-brand-raw="true">
          {photoReport.linked.length > 0 && (
            <div className="space-y-1">
              <div className="font-extrabold">이름이 조금 달라 자동으로 연결한 사진 {photoReport.linked.length}장</div>
              <ul className="space-y-0.5 max-h-40 overflow-y-auto">
                {photoReport.linked.map((it) => (
                  <li key={`l-${it.teamId}-${it.fileName}`} className="break-words">
                    {KBO_TEAMS[it.teamId]?.shortName ?? it.teamId} / {it.fileName} → {it.playerName}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {photoReport.unlinked.length > 0 && (
            <div className="space-y-1">
              <div className="font-extrabold">선수를 찾지 못한 사진 {photoReport.unlinked.length}장 (파일 이름을 선수 이름과 똑같이 바꿔 주세요)</div>
              <ul className="space-y-0.5 max-h-40 overflow-y-auto">
                {photoReport.unlinked.map((it) => (
                  <li key={`u-${it.teamId}-${it.fileName}`} className="break-words">
                    {KBO_TEAMS[it.teamId]?.shortName ?? it.teamId} / {it.fileName}
                    {it.playerName ? ` · 혹시 ${it.playerName} 선수인가요?` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* 현재 설치된 패치 요약 카드 */}
      {meta && (
        <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3 space-y-2 text-xs">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-0.5 min-w-0">
              <div className="font-extrabold text-emerald-900 dark:text-emerald-200 flex flex-wrap items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{meta.name}</span>
                <span className="font-mono-stats text-[10px] px-1.5 py-0.5 rounded bg-emerald-600/15">
                  v{meta.version}
                </span>
                <span className="font-mono-stats text-[10px] text-emerald-700 dark:text-emerald-300">
                  {formatBytes(meta.fileSizeBytes)}
                </span>
              </div>
              {meta.description && (
                <p className="text-[11px] text-emerald-800/90 dark:text-emerald-300/90">{meta.description}</p>
              )}
              <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] font-mono-stats text-emerald-800 dark:text-emerald-300">
                <span>구단 {meta.teamOverrideCount}</span>
                <span>·</span>
                <span>선수 {meta.playerEntryCount}</span>
                {(meta.overseasEntryCount ?? 0) > 0 && (
                  <>
                    <span>·</span>
                    <span>해외파 {meta.overseasEntryCount}</span>
                  </>
                )}
                <span>·</span>
                <span>코치 {meta.coachEntryCount}</span>
                <span>·</span>
                <span>로고 {meta.logoCount}</span>
                <span>·</span>
                <span>프로필 {meta.portraitCount}</span>
                {(meta.overseasClubCount ?? 0) > 0 && (
                  <>
                    <span>·</span>
                    <span>해외 구단 {meta.overseasClubCount}</span>
                  </>
                )}
                {(meta.overseasClubLogoCount ?? 0) > 0 && (
                  <>
                    <span>·</span>
                    <span>해외 구단 로고 {meta.overseasClubLogoCount}</span>
                  </>
                )}
                {(meta.inaugurationImageCount ?? 0) > 0 && (
                  <>
                    <span>·</span>
                    <span>취임식 {meta.inaugurationImageCount}</span>
                  </>
                )}
                {(meta.stadiumImageCount ?? 0) > 0 && (
                  <>
                    <span>·</span>
                    <span>스타디움 {meta.stadiumImageCount}</span>
                  </>
                )}
                {(meta.awardIconCount ?? 0) > 0 && (
                  <>
                    <span>·</span>
                    <span>아이콘 {meta.awardIconCount}</span>
                  </>
                )}
                {meta.hasClubSelectImage && (
                  <>
                    <span>·</span>
                    <span>구단선택 배너</span>
                  </>
                )}
                {(meta.historyNameCount ?? 0) > 0 && (
                  <>
                    <span>·</span>
                    <span>레전드·기록 {meta.historyNameCount}</span>
                  </>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {career && onUpdateCareer && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleApplyInstalledToCurrentSave}
                  className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                >
                  현재 세이브에 다시 적용
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleClearPatch()}
                className="px-2.5 py-1 rounded border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3 h-3" />
                <span>패치 해제</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {statusMessage && (
        <div className="p-2.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 flex items-start gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-[11px] font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {showGuide && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70 p-3 text-[11px] text-slate-600 dark:text-slate-300 space-y-1.5">
          <div className="font-bold text-slate-900 dark:text-white">ZIP 로스터 패치 지원 구조</div>
          <ul className="list-disc pl-4 space-y-0.5">
            <li><code>patch.json</code> (선택): 패치 이름/버전/설명, <code>disableVirtualBranding</code>, <code>brandingRules</code></li>
            <li><code>teams.json</code> (선택): 구단명·약칭·구장명·팀 컬러 오버라이드</li>
            <li><code>players.json</code> / <code>players.csv</code> / <code>foreign.json</code>: 국내·외국인·아시아쿼터 선수 이름·능력치·소속 수정 (ID·기존이름·생년월일 자동 매칭) 및 신규 선수 추가</li>
            <li><code>overseas.json</code> / <code>overseas.csv</code> (선택): 해외파 한국인 선수 이름·소속·능력치 수정 (<code>KBO-OVR-*</code>·기존이름·생년월일 자동 매칭 · <code>players.json</code>에 함께 넣어도 인식)</li>
            <li>
              <code>coaches.json</code> / <code>coaches.csv</code> / <code>managers.json</code> (선택): 10개 구단·FA 감독 및 코치 이름·능력치 수정 (<code>id</code>·<code>matchName</code>·구단+보직·<code>teams.json</code>의 <code>manager</code> 필드 자동 매칭)
            </li>
            <li>
              <code>legends.json</code> / <code>retired_numbers.json</code> / <code>records.json</code> /{' '}
              <code>archive.json</code> (또는 <code>영구결번.json</code>·<code>역대기록.json</code>·CSV): 영구결번 레전드 및 KPB 역대 공식 기록 아카이브 이름 수정 (현역·코치 이름 패치 시에도 아카이브 자동 연동)
            </li>
            <li><code>logos/LG.png</code>, <code>logos/HH.png</code>, <code>logos/SM.png</code>(상무), <code>logos/UL.png</code>(울산) 등: 구단 로고 일괄 교체</li>
            <li>
              <code>overseas_clubs.json</code> / <code>overseas_clubs.csv</code> (선택): 해외 구단(MLB/APB·NPB/JPB) 이름·약자·색상 변경 (예:{' '}
              <code>{'{ "디트로이트 모터스": { "name": "새 이름", "abbr": "NEW" } }'}</code> · 전체 구단 목록은 [샘플 .zip]에 들어 있습니다)
            </li>
            <li>
              <code>logos/overseas/DTM.png</code>, <code>logos/overseas/오사카 뱅갈스.png</code> 등: 해외 구단 로고 교체 (파일 이름은 기존 구단명 또는 약자 ·{' '}
              <code>logos/mlb/</code>·<code>logos/npb/</code> 폴더도 인식)
            </li>
            <li>
              <code>awards/</code> (또는 <code>logos/</code> · <code>icons/</code>): 우승 트로피(<code>trophy.png</code> / <code>kbo_korean_series_trophy.png</code>), 골든글러브(<code>golden_glove.png</code>), 올스타(<code>allstar.png</code>), 업적(<code>achievement.png</code>), MVP(<code>mvp.png</code>), 신인왕(<code>roy.png</code>), 리그 로고(<code>league_logo.png</code> / <code>KBO.png</code>) 아이콘 교체
            </li>
            <li>
              <code>portraits/LG/선수명.png</code>, <code>portraits/선수ID.png</code> 또는 <code>public_portraits</code> 폴더 전체
              (<code>kbo/*</code>·<code>ulsan/*</code>·<code>virtual/rookies/*</code>·<code>virtual-team/*</code>)를 그대로 압축해 넣으면
              국내·해외파·울산·가상 신인·외국인 프로필 사진이 자동 매칭됩니다.
            </li>
            <li>
              <code>inauguration/lg/01_welcome.webp</code> … <code>06_gm_office.webp</code>: 단장 취임식 장면 이미지 (구단 폴더
              lg·doosan·hanwha·kia·kiwoom·kt·lotte·nc·samsung·ssg, 상위 폴더 이름에 "취임식"이 들어가도 인식 · 넣은 장면만 교체)
            </li>
            <li><code>inauguration.json</code> (선택): 구단별 장면 초점(<code>focus</code>)·계약 도장 위치(<code>stamp</code>) 조정</li>
            <li>
              <code>stadiums/lg/existing.jpg</code>, <code>stadiums/lg/new-1.jpg</code>~<code>new-3.jpg</code> 또는{' '}
              <code>stadiums/LG.jpg</code>: 구단별 스타디움 이미지 교체 (상위 폴더 이름에 "구장"·"스타디움"이 들어가도 자동 인식 · 신생 구단은 <code>expansion/base-1~3</code>·<code>new-1~3</code>)
            </li>
            <li>
              <code>choose-your-club.webp</code> (또는 <code>.png</code>·<code>.jpg</code> /{' '}
              <code>cinematics/gmflow/choose-your-club.*</code> / <code>ui/choose-your-club.*</code> /{' '}
              <code>구단선택.*</code>): 새 게임 구단 선택(CHOOSE YOUR CLUB) 배너 이미지 교체
            </li>
          </ul>
          <p className="text-[10px] text-slate-500 dark:text-slate-400">
            패치는 브라우저 IndexedDB에 별도 저장되며, 기존 세이브 파일과 완전히 분리되어 언제든 해제·원복할 수 있습니다.
          </p>
        </div>
      )}
    </div>
  );
};
