import React, { useSyncExternalStore } from 'react';
import { Music, Pause, Play, SkipForward } from 'lucide-react';
import { bgmManager } from '../audio/bgmManager';

interface BgmMiniControlsProps {
  variant?: 'pill' | 'bordered';
  compact?: boolean;
}

const subscribe = (cb: () => void) => bgmManager.subscribe(cb);
const getSnapshot = () => bgmManager.getState();

/**
 * 타이틀 · 대시보드 상단바용 미니 배경음악(BGM) 컨트롤
 * - 현재 재생 곡명 표시 · 재생/일시정지 · 다음 곡 넘기기 원클릭 지원
 */
export const BgmMiniControls: React.FC<BgmMiniControlsProps> = ({
  variant = 'bordered',
  compact = false,
}) => {
  const bgm = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const wrapperClass =
    variant === 'pill'
      ? 'inline-flex items-center gap-0.5 rounded-full bg-slate-900/5 dark:bg-white/10 px-1.5 py-0.5'
      : 'inline-flex items-center gap-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/70 px-1 py-0.5';

  return (
    <div
      className={wrapperClass}
      title={`배경음악 (${bgm.currentIndex + 1}/${bgm.totalTracks}): ${bgm.currentTrack.title}`}
    >
      <button
        type="button"
        data-no-click-sound="true"
        onClick={() => bgmManager.togglePlayPause()}
        aria-label={bgm.isPlaying ? '배경음악 일시정지' : '배경음악 재생'}
        title={bgm.isPlaying ? `일시정지 · ${bgm.currentTrack.title}` : `재생 · ${bgm.currentTrack.title}`}
        className="inline-flex items-center gap-1 px-1.5 py-1 rounded text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-900/10 dark:hover:bg-white/10 transition-colors cursor-pointer"
      >
        <Music
          className={`w-3.5 h-3.5 shrink-0 ${
            bgm.isPlaying ? 'text-orange-500 animate-pulse' : 'text-slate-400'
          }`}
        />
        {bgm.isPlaying ? (
          <Pause className="w-3 h-3 shrink-0 text-orange-500" />
        ) : (
          <Play className="w-3 h-3 shrink-0 text-slate-500 dark:text-slate-300" />
        )}
        {!compact && (
          <span className="hidden xl:inline max-w-[110px] truncate text-[11px]">
            {bgm.currentTrack.title}
          </span>
        )}
      </button>
      <button
        type="button"
        data-no-click-sound="true"
        onClick={() => bgmManager.nextTrack(false)}
        aria-label="다음 배경음악"
        title="다음 곡 재생"
        className="p-1 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10 transition-colors cursor-pointer"
      >
        <SkipForward className="w-3 h-3" />
      </button>
    </div>
  );
};
