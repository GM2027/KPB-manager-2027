import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ListMusic,
  Music,
  Pause,
  Play,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { audioManager, AudioSettings } from '../audio/audioManager';
import { bgmManager } from '../audio/bgmManager';
import { BGM_PLAYLIST } from '../audio/bgmPlaylist';

interface BgmMiniControlsProps {
  variant?: 'pill' | 'bordered';
  compact?: boolean;
}

const subscribe = (cb: () => void) => bgmManager.subscribe(cb);
const getSnapshot = () => bgmManager.getState();

/**
 * 타이틀 · 대시보드 상단바용 미니 배경음악(BGM) 컨트롤
 * - 현재 재생 곡명 표시 · 재생/일시정지 · 다음 곡 넘기기 원클릭 지원
 * - 노래 음량 조절 팝오버 및 2열(두 줄) 곡 목록 즉시 선택 지원
 */
export const BgmMiniControls: React.FC<BgmMiniControlsProps> = ({
  variant = 'bordered',
  compact = false,
}) => {
  const bgm = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const [audio, setAudio] = useState<AudioSettings>(() => audioManager.getSettings());
  const [panelOpen, setPanelOpen] = useState(false);
  const [showTracks, setShowTracks] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lastBgmVolRef = useRef<number>(audio.bgmVolume > 0 ? audio.bgmVolume : 65);

  useEffect(() => {
    return audioManager.subscribe((next) => {
      setAudio(next);
      if (next.bgmVolume > 0) {
        lastBgmVolRef.current = next.bgmVolume;
      }
    });
  }, []);

  useEffect(() => {
    if (!panelOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPanelOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPanelOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [panelOpen]);

  const effectiveBgmVolume = bgm.enabled && audio.masterEnabled ? audio.bgmVolume : 0;

  const handleToggleMute = () => {
    if (effectiveBgmVolume > 0) {
      lastBgmVolRef.current = audio.bgmVolume > 0 ? audio.bgmVolume : 65;
      bgmManager.setBgmVolume(0);
    } else {
      bgmManager.setBgmVolume(lastBgmVolRef.current > 0 ? lastBgmVolRef.current : 65);
    }
  };

  const wrapperClass =
    variant === 'pill'
      ? 'inline-flex items-center gap-0.5 rounded-full bg-slate-900/5 dark:bg-white/10 px-1.5 py-0.5'
      : 'inline-flex items-center gap-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/70 px-1 py-0.5';

  const VolumeIcon =
    effectiveBgmVolume <= 0 ? VolumeX : effectiveBgmVolume < 50 ? Volume1 : Volume2;

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <div
        className={wrapperClass}
        title={`배경음악 (${bgm.currentIndex + 1}/${bgm.totalTracks}): ${bgm.currentTrack.title} · 음량 ${effectiveBgmVolume}%`}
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

        {bgm.repeatOne && (
          <button
            type="button"
            data-no-click-sound="true"
            onClick={() => bgmManager.toggleRepeatOne()}
            aria-label="한 곡 반복 해제"
            title="한 곡 반복 중 (클릭하면 중복방지 랜덤 재생으로 전환)"
            className="p-1 rounded bg-amber-500/20 text-amber-600 dark:text-amber-300 hover:bg-amber-500/30 transition-colors cursor-pointer"
          >
            <Repeat1 className="w-3 h-3" />
          </button>
        )}

        <button
          type="button"
          data-no-click-sound="true"
          onClick={() => setPanelOpen((v) => !v)}
          aria-label="노래 음량 및 곡 목록 열기"
          aria-expanded={panelOpen}
          title={`노래 음량 조절 (${effectiveBgmVolume}%) · 곡 목록`}
          className={`inline-flex items-center gap-0.5 px-1.5 py-1 rounded text-[10px] font-mono-stats font-bold transition-colors cursor-pointer ${
            panelOpen
              ? 'bg-orange-500/15 text-orange-600 dark:text-orange-300'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-900/10 dark:hover:bg-white/10'
          }`}
        >
          <VolumeIcon
            className={`w-3.5 h-3.5 shrink-0 ${
              effectiveBgmVolume > 0 ? 'text-orange-500' : 'text-slate-400'
            }`}
          />
          {!compact && <span className="hidden sm:inline">{effectiveBgmVolume}%</span>}
        </button>
      </div>

      {panelOpen && (
        <div
          role="dialog"
          aria-label="배경음악 음량 및 곡 목록"
          className={`absolute right-0 top-full mt-2 z-[70] rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-2xl p-3 space-y-2.5 text-xs ${
            showTracks ? 'w-[min(92vw,420px)]' : 'w-[min(88vw,288px)]'
          }`}
        >
          {/* 헤더 */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Music className={`w-3.5 h-3.5 shrink-0 ${bgm.isPlaying ? 'text-orange-500 animate-pulse' : 'text-slate-400'}`} />
              <span className="font-bold text-slate-900 dark:text-white truncate">
                배경음악
              </span>
              <span
                title={`전체 ${bgm.totalTracks}곡 중복 없이 한 바퀴 순환 재생 중 (${bgm.playedInCycle}/${bgm.totalTracks}곡 재생)`}
                className="font-mono-stats text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0"
              >
                {bgm.playedInCycle}/{bgm.totalTracks}
              </span>
              {bgm.repeatOne ? (
                <button
                  type="button"
                  data-no-click-sound="true"
                  onClick={() => bgmManager.toggleRepeatOne()}
                  title="한 곡 반복 중 · 클릭하면 중복방지 랜덤 재생으로 전환"
                  className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 font-semibold inline-flex items-center gap-0.5 shrink-0 cursor-pointer hover:bg-amber-500/30"
                >
                  <Repeat1 className="w-2.5 h-2.5" />
                  한 곡 반복
                </button>
              ) : (
                <button
                  type="button"
                  data-no-click-sound="true"
                  onClick={() => bgmManager.reshuffleAndNext()}
                  title="중복방지 스마트 랜덤 재생 중 · 클릭하면 남은 곡을 다시 섞고 새 곡 재생"
                  className="text-[10px] px-1.5 py-0.5 rounded bg-orange-500/10 text-orange-600 dark:text-orange-300 font-semibold inline-flex items-center gap-0.5 shrink-0 cursor-pointer hover:bg-orange-500/20"
                >
                  <Shuffle className="w-2.5 h-2.5" />
                  스마트 랜덤
                </button>
              )}
            </div>
            <button
              type="button"
              data-no-click-sound="true"
              onClick={() => setPanelOpen(false)}
              aria-label="닫기"
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 현재 곡 + 재생 컨트롤 */}
          <div className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 px-2.5 py-2">
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                {bgm.currentTrack.title}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                {bgm.currentTrack.mood}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                data-no-click-sound="true"
                onClick={() => bgmManager.prevTrack()}
                title="이전 곡"
                className="p-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <SkipBack className="w-3 h-3" />
              </button>
              <button
                type="button"
                data-no-click-sound="true"
                onClick={() => bgmManager.togglePlayPause()}
                title={bgm.isPlaying ? '일시정지' : '재생'}
                className="p-1.5 rounded bg-orange-600 hover:bg-orange-500 text-white cursor-pointer"
              >
                {bgm.isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              </button>
              <button
                type="button"
                data-no-click-sound="true"
                onClick={() => bgmManager.nextTrack(false)}
                title="다음 곡"
                className="p-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <SkipForward className="w-3 h-3" />
              </button>
              <button
                type="button"
                data-no-click-sound="true"
                onClick={() => bgmManager.toggleRepeatOne()}
                title={bgm.repeatOne ? '한 곡 반복 해제' : '현재 곡 반복'}
                aria-label={bgm.repeatOne ? '한 곡 반복 해제' : '현재 곡 반복'}
                className={`p-1 rounded border transition-colors cursor-pointer ${
                  bgm.repeatOne
                    ? 'border-amber-500/60 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400'
                }`}
              >
                <Repeat1 className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* 노래 음량 슬라이더 */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <button
                type="button"
                data-no-click-sound="true"
                onClick={handleToggleMute}
                className="inline-flex items-center gap-1 font-bold text-slate-700 dark:text-slate-200 hover:text-orange-600 dark:hover:text-orange-400 cursor-pointer"
              >
                <VolumeIcon className={`w-3.5 h-3.5 ${effectiveBgmVolume > 0 ? 'text-orange-500' : 'text-slate-400'}`} />
                <span>노래 음량</span>
              </button>
              <span className="font-mono-stats font-bold text-orange-600 dark:text-orange-400">
                {effectiveBgmVolume}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={effectiveBgmVolume}
              aria-label="노래 음량 조절"
              onChange={(e) => bgmManager.setBgmVolume(Number(e.target.value))}
              className="w-full accent-orange-600 cursor-pointer"
            />
            <div className="grid grid-cols-4 gap-1">
              {[0, 35, 70, 100].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  data-no-click-sound="true"
                  onClick={() => bgmManager.setBgmVolume(preset)}
                  className={`py-0.5 rounded text-[10px] font-mono-stats font-bold border transition-colors cursor-pointer ${
                    effectiveBgmVolume === preset
                      ? 'border-orange-500/60 bg-orange-500/15 text-orange-700 dark:text-orange-300'
                      : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {preset === 0 ? '음소거' : `${preset}%`}
                </button>
              ))}
            </div>
          </div>

          {/* 2열 곡 목록 토글 */}
          <div className="pt-1 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <button
              type="button"
              data-no-click-sound="true"
              onClick={() => setShowTracks((v) => !v)}
              className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg bg-slate-100/80 dark:bg-slate-800/80 hover:bg-slate-200/70 dark:hover:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <ListMusic className="w-3.5 h-3.5 text-orange-500" />
                <span>노래 목록 ({BGM_PLAYLIST.length}곡)</span>
              </span>
              {showTracks ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {showTracks && (
              <div className="max-h-56 overflow-y-auto grid grid-cols-2 gap-1 p-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70">
                {BGM_PLAYLIST.map((track, idx) => {
                  const active = track.id === bgm.currentTrack.id;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      data-no-click-sound="true"
                      title={`${String(idx + 1).padStart(2, '0')}. ${track.title} · ${track.mood}`}
                      onClick={() => bgmManager.selectTrack(track.id)}
                      className={`min-w-0 px-2 py-1.5 rounded border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-orange-500/50 bg-orange-500/15 text-orange-700 dark:text-orange-300 font-bold'
                          : 'border-slate-200/70 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-1 min-w-0">
                        <span className="font-mono-stats text-[9px] text-slate-400 shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="truncate text-[10px] flex-1">{track.title}</span>
                        {active && bgm.isPlaying && (
                          <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-pulse shrink-0" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
