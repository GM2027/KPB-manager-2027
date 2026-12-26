import React, { useEffect } from 'react';
import {
  ChevronRight,
  Clock,
  ExternalLink,
  Heart,
  Lock,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  FAIRY_SUPPORT_CONFIG,
  FairySupportConfig,
  getFairySupportState,
} from '../config/supportConfig';

interface FairySupportFooterMenuProps {
  isMobileUi: boolean;
  onOpenModal: () => void;
  config?: FairySupportConfig;
}

/**
 * 메인 화면(TitleScreen) 하단에 자연스럽게 통합되는 Fairy 개발자 후원 메뉴.
 * PC에서는 슬림한 가로 배너 바, 모바일에서는 터치하기 편한 컴팩트 카드 형태로 반응형 표시됩니다.
 */
export const FairySupportFooterMenu: React.FC<FairySupportFooterMenuProps> = ({
  isMobileUi,
  onOpenModal,
  config = FAIRY_SUPPORT_CONFIG,
}) => {
  const support = getFairySupportState(config);

  return (
    <button
      type="button"
      onClick={onOpenModal}
      aria-label={`개발자 후원 메뉴 열기 (${support.providerName} ${support.canOpenExternal ? '연동 가능' : '준비 중'})`}
      className={`group relative w-full overflow-hidden rounded-2xl border border-violet-300/70 dark:border-violet-400/25 bg-white/82 dark:bg-[#0d0a1f]/78 backdrop-blur-xl text-left shadow-[0_10px_30px_-14px_rgba(124,58,237,0.35)] hover:border-violet-400 dark:hover:border-violet-400/50 hover:shadow-[0_14px_36px_-12px_rgba(139,92,246,0.48)] transition-all cursor-pointer ${
        isMobileUi ? 'px-3.5 py-2.5' : 'px-4 py-2.5 sm:px-5 sm:py-3'
      }`}
    >
      {/* 상단 Fairy 퍼플 헤어라인 액센트 */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-violet-500 to-fuchsia-500 opacity-85"
      />

      {/* 은은한 Fairy 보라색 앰비언트 글로우 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-10 h-28 w-44 rounded-full bg-violet-500/15 dark:bg-violet-500/20 blur-2xl transition-opacity group-hover:opacity-100 opacity-75"
      />

      <div className="relative z-10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <span className="relative flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-purple-600 to-fuchsia-600 text-white shadow-[0_6px_18px_-4px_rgba(124,58,237,0.7)]">
            <Heart className="h-4 w-4 fill-white/25" />
            <Sparkles className="absolute -right-1 -top-1 h-3 w-3 text-violet-200 drop-shadow" />
          </span>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs sm:text-[13px] font-black tracking-tight text-slate-900 dark:text-white">
                개발자 후원
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/12 dark:bg-violet-400/18 border border-violet-400/30 px-2 py-px text-[10px] font-extrabold tracking-wide text-violet-700 dark:text-violet-300">
                <Sparkles className="h-2.5 w-2.5" />
                {support.providerName}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-px text-[10px] font-bold ${
                  support.canOpenExternal
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                    : 'bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-300 border border-slate-300/60 dark:border-white/10'
                }`}
              >
                {support.canOpenExternal ? '후원 가능' : '준비 중'}
              </span>
            </div>

            <p className="mt-0.5 truncate text-[11px] text-slate-600 dark:text-slate-300/80">
              {support.canOpenExternal
                ? `KPB GM 2027 업데이트를 ${support.providerName}에서 응원하실 수 있습니다.`
                : `향후 ${support.providerName} 후원 서비스 연동 예정 · 현재 준비 중`}
            </p>
          </div>
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-xl border border-violet-300/80 dark:border-violet-400/30 bg-violet-500/10 dark:bg-violet-500/18 text-violet-700 dark:text-violet-200 text-[11px] font-bold transition-colors group-hover:bg-violet-600 group-hover:text-white group-hover:border-violet-500 ${
            isMobileUi ? 'px-2.5 py-1.5' : 'px-3 py-1.5'
          }`}
        >
          <span className={isMobileUi ? 'sr-only' : 'hidden sm:inline'}>안내 보기</span>
          <ChevronRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </button>
  );
};

interface FairySupportHeaderButtonProps {
  isMobileUi: boolean;
  onOpenModal: () => void;
  config?: FairySupportConfig;
}

/**
 * 메인 화면 상단 바의 눈에 띄는 '후원하기' 버튼.
 * 후원 페이지가 연동되어 있으면 바로 외부 Fairy 페이지를 새 탭으로 열고, 아니면 안내 모달을 엽니다.
 */
export const FairySupportHeaderButton: React.FC<FairySupportHeaderButtonProps> = ({
  isMobileUi,
  onOpenModal,
  config = FAIRY_SUPPORT_CONFIG,
}) => {
  const support = getFairySupportState(config);
  const className = `relative inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-600 via-purple-600 to-fuchsia-600 text-white text-xs font-extrabold shadow-[0_6px_18px_-6px_rgba(168,85,247,0.85)] hover:brightness-110 hover:-translate-y-px transition-all cursor-pointer whitespace-nowrap ${
    isMobileUi ? 'px-3 py-2' : 'px-3.5 py-2'
  }`;
  const inner = (
    <>
      <span aria-hidden="true" className="absolute inset-0 rounded-full ring-2 ring-fuchsia-400/60 animate-pulse" />
      <Heart className="relative h-3.5 w-3.5 fill-white/40" />
      <span className="relative">후원하기</span>
    </>
  );
  if (support.canOpenExternal && support.safeSupportUrl) {
    return (
      <a
        href={support.safeSupportUrl}
        target="_blank"
        rel="noopener noreferrer"
        title={`${support.providerName}에서 KPB GM 2027 개발 후원하기 (새 탭)`}
        aria-label={`${support.providerName}에서 개발자 후원하기 (새 탭에서 열림)`}
        className={className}
      >
        {inner}
      </a>
    );
  }
  return (
    <button type="button" onClick={onOpenModal} title="개발자 후원 안내" className={className}>
      {inner}
    </button>
  );
};

interface FairySupportFeaturedBannerProps {
  isMobileUi: boolean;
  onOpenModal: () => void;
  config?: FairySupportConfig;
}

/**
 * 메인 메뉴 바로 아래에 크게 보이는 개발자 후원 배너.
 * 바로 후원 페이지로 가는 버튼과 후원 안내(모달) 버튼을 함께 제공합니다.
 */
export const FairySupportFeaturedBanner: React.FC<FairySupportFeaturedBannerProps> = ({
  isMobileUi,
  onOpenModal,
  config = FAIRY_SUPPORT_CONFIG,
}) => {
  const support = getFairySupportState(config);
  const displayUrl = support.safeSupportUrl?.replace(/^https:\/\//, '').replace(/\/$/, '') ?? null;

  return (
    <div className="relative overflow-clip rounded-2xl border border-fuchsia-400/50 bg-gradient-to-br from-violet-700 via-purple-700 to-fuchsia-600 text-white shadow-[0_16px_40px_-14px_rgba(147,51,234,0.75)]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -top-12 h-36 w-36 rounded-full bg-fuchsia-300/30 blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-10 -bottom-14 h-36 w-36 rounded-full bg-violet-300/20 blur-2xl"
      />

      <div className={`relative z-10 flex gap-3 ${isMobileUi ? 'flex-col p-3.5' : 'flex-col sm:flex-row sm:items-center p-4'}`}>
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/30">
            <Heart className="h-5 w-5 fill-white/40 animate-pulse" />
            <Sparkles className="absolute -right-1 -top-1 h-3.5 w-3.5 text-fuchsia-100" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-black tracking-tight">개발자 후원</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/18 px-2 py-px text-[10px] font-extrabold">
                <Sparkles className="h-2.5 w-2.5" />
                {support.providerName}
              </span>
            </div>
            <p className="mt-0.5 text-[11.5px] leading-snug text-white/85">
              {support.canOpenExternal
                ? 'KPB GM 2027은 무료 게임입니다. 후원은 업데이트와 새 기능 개발에 큰 힘이 됩니다.'
                : `향후 ${support.providerName} 후원 서비스 연동 예정 · 현재 준비 중`}
            </p>
            {displayUrl && (
              <p className="mt-0.5 truncate font-mono-stats text-[10.5px] text-fuchsia-100/90">{displayUrl}</p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {support.canOpenExternal && support.safeSupportUrl ? (
            <a
              href={support.safeSupportUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${support.providerName}에서 후원하기 (새 탭에서 열림)`}
              className={`inline-flex flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-xl bg-white text-violet-700 text-xs font-black shadow-md hover:bg-fuchsia-50 hover:-translate-y-px transition-all ${
                isMobileUi ? 'px-4 py-2.5' : 'px-4 py-2'
              }`}
            >
              <Heart className="h-3.5 w-3.5 fill-violet-500/30" />
              후원하기
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          ) : null}
          <button
            type="button"
            onClick={onOpenModal}
            className={`inline-flex items-center justify-center gap-1 rounded-xl border border-white/40 bg-white/10 text-white text-xs font-bold hover:bg-white/20 transition-colors cursor-pointer ${
              isMobileUi ? 'px-3 py-2.5' : 'px-3 py-2'
            }`}
          >
            안내
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

interface FairySupportModalProps {
  open: boolean;
  onClose: () => void;
  config?: FairySupportConfig;
}

/**
 * Fairy 개발자 후원 안내 모달.
 * - 설정값(`enabled`, `supportUrl`)이 비활성화되어 있으면 실제 결제·외부 연결을 완전히 차단하고 '준비 중' 상태로 표시합니다.
 * - 앱 내에서 결제 정보나 개인정보를 일절 입력·수집하지 않습니다.
 */
export const FairySupportModal: React.FC<FairySupportModalProps> = ({
  open,
  onClose,
  config = FAIRY_SUPPORT_CONFIG,
}) => {
  const support = getFairySupportState(config);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="fairy-support-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="ui-popup fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-violet-300/60 dark:border-violet-500/30 bg-white dark:bg-[#0d0a1c] shadow-[0_28px_80px_-16px_rgba(88,28,135,0.55)]">
        {/* 상단 Fairy 퍼플 포인트 그라디언트 라인 */}
        <div className="h-1 w-full bg-gradient-to-r from-violet-600 via-purple-500 to-fuchsia-500" />

        {/* 헤더 */}
        <div className="relative flex items-center justify-between gap-3 border-b border-slate-200/80 dark:border-violet-400/15 px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-purple-600 to-fuchsia-600 text-white shadow-md">
              <Heart className="h-4 w-4 fill-white/25" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2
                  id="fairy-support-modal-title"
                  className="truncate text-sm sm:text-base font-black text-slate-900 dark:text-white"
                >
                  개발자 후원
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/12 dark:bg-violet-400/20 px-2 py-0.5 text-[10px] font-extrabold text-violet-700 dark:text-violet-200">
                  <Sparkles className="h-2.5 w-2.5" />
                  {support.providerName}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                KPB GM 2027 · Developer Support
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="개발자 후원 창 닫기"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 본문 */}
        <div className="max-h-[78vh] overflow-y-auto p-5 space-y-4">
          {/* 현재 연동 상태 배너 */}
          <div
            className={`rounded-xl border p-3.5 ${
              support.canOpenExternal
                ? 'border-violet-400/40 bg-violet-50/80 dark:bg-violet-950/35'
                : 'border-violet-300/60 dark:border-violet-400/25 bg-gradient-to-br from-violet-50/90 via-purple-50/60 to-white dark:from-violet-950/45 dark:via-purple-950/25 dark:to-slate-900/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-violet-800 dark:text-violet-200">
                {support.canOpenExternal ? (
                  <>
                    <Sparkles className="h-3.5 w-3.5 text-violet-500" />
                    {support.providerName} 후원 페이지 연동됨
                  </>
                ) : (
                  <>
                    <Clock className="h-3.5 w-3.5 text-violet-500" />
                    연동 준비 중 (결제 연결 비활성화)
                  </>
                )}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                  support.canOpenExternal
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-violet-600/15 text-violet-700 dark:text-violet-200'
                }`}
              >
                {support.canOpenExternal ? 'ACTIVE' : 'COMING SOON'}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              {support.canOpenExternal
                ? `아래 버튼을 통해 외부 ${support.providerName} 공식 후원 페이지로 안전하게 이동할 수 있습니다.`
                : support.comingSoonNotice}
            </p>
          </div>

          {/* 후원 안내 요약 */}
          <div className="space-y-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            <p>{support.description}</p>
            <ul className="space-y-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/75 dark:bg-white/[0.03] p-3.5">
              <li className="flex items-start gap-2">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
                <span>
                  후원은 전적으로 선택 사항이며, 게임 내 모든 기능과 저장 데이터는 후원 여부와 관계없이 동일하게 유지됩니다.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
                <span>
                  KPB GM 2027 앱 내에서는 어떠한 결제 정보나 개인정보도 수집·저장하지 않으며, 정식 연동 시 외부{' '}
                  {support.providerName} 페이지로만 연결됩니다.
                </span>
              </li>
            </ul>
          </div>

          {/* 액션 버튼 */}
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 dark:border-white/15 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              닫기
            </button>

            {support.canOpenExternal && support.safeSupportUrl ? (
              <a
                href={support.safeSupportUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 via-purple-600 to-fuchsia-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-[0_10px_24px_-8px_rgba(124,58,237,0.75)] hover:brightness-110 transition-all"
              >
                <Heart className="h-3.5 w-3.5 fill-white/25" />
                <span>{support.providerName}에서 후원하기</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : (
              <button
                type="button"
                disabled
                aria-disabled="true"
                title="현재 Fairy 후원 서비스 연동을 준비 중입니다."
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-violet-300/60 dark:border-violet-400/25 bg-violet-500/15 dark:bg-violet-500/20 px-4 py-2.5 text-xs font-extrabold text-violet-700/75 dark:text-violet-200/70 cursor-not-allowed"
              >
                <Clock className="h-3.5 w-3.5" />
                <span>{support.providerName} 후원 준비 중</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
