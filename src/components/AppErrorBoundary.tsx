import React from 'react';
import { AlertTriangle, Download, RotateCcw } from 'lucide-react';
import { exportCareerJson, listContinueOptions, loadCareerByIdAsync } from '../storage/careerStorage';

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  backupNote: string | null;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      backupNote: null,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<AppErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error?.message || '예기치 못한 화면 렌더링 오류가 발생했습니다.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // Keep diagnostic trace in console for debugging
    console.error('[KBO GM 2027 ErrorBoundary]', error, info.componentStack);
  }

  handleEmergencyBackup = async () => {
    try {
      const opts = listContinueOptions();
      const targetId = opts.lastPlayedCareer?.careerId ?? opts.savedCareers[0]?.careerId;
      if (!targetId) {
        this.setState({ backupNote: '저장된 세이브 슬롯을 찾지 못했습니다.' });
        return;
      }
      const loaded = await loadCareerByIdAsync(targetId);
      if (!loaded) {
        this.setState({ backupNote: '세이브 데이터를 불러오지 못했습니다.' });
        return;
      }
      const raw = exportCareerJson(loaded);
      const blob = new Blob([raw], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `KBO_GM_EMERGENCY_BACKUP_${loaded.playerTeamId}_${loaded.season}.json`;
      a.click();
      URL.revokeObjectURL(url);
      this.setState({
        backupNote: `[${loaded.label}] 세이브 긴급 백업 JSON 파일을 다운로드했습니다.`,
      });
    } catch (err) {
      this.setState({
        backupNote: err instanceof Error ? err.message : '긴급 백업 중 오류가 발생했습니다.',
      });
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-lg rounded-xl border border-rose-500/40 bg-slate-900 p-6 space-y-4 shadow-2xl">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-rose-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h1 className="text-base font-black text-white">
                화면 처리 중 일시적인 오류가 발생했습니다
              </h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                진행 중이던 세이브 데이터는 브라우저 저장소에 안전하게 보관되어 있습니다. 아래 버튼으로 긴급 백업을 내려받거나 새로고침해 이어서 플레이하세요.
              </p>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-rose-300 break-all">
            {this.state.errorMessage}
          </div>

          {this.state.backupNote && (
            <div className="p-2.5 rounded-lg bg-emerald-950/50 border border-emerald-500/40 text-xs text-emerald-300 font-semibold">
              {this.state.backupNote}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={this.handleEmergencyBackup}
              className="px-3.5 py-2 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>세이브 긴급 백업 (JSON)</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>새로고침하여 복구</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
