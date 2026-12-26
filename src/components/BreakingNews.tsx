/**
 * 주요 계약·트레이드 속보 (표시 전용)
 * - 새로 올라온 기사 가운데 주요 계약과 트레이드만 골라 화면 위에 잠깐 띄운다.
 * - 처음 접속하거나 다른 세이브로 바꿀 때 이미 있던 기사는 속보로 띄우지 않는다.
 */
import { ArrowRight, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import React, { useEffect, useRef, useState } from 'react';
import { TEAM_UI_THEMES } from '../data/realKboHistories';
import { inferNewsEventType } from '../data/newsImageCatalog';
import type { CareerSave, NewsArticle, NewsEventType } from '../types/kbo';
import { TeamLogo } from './TeamLogo';

const DEAL: NewsEventType[] = ['MEGA_DEAL', 'FA_SIGNING', 'FOREIGN_SIGNING', 'CONTRACT_EXTENSION'];
const TRADE: NewsEventType[] = ['BLOCKBUSTER_TRADE', 'TRADE'];
const SHOW_MS = 6000;
const MAX_QUEUE = 3;

interface Flash {
  article: NewsArticle;
  kind: '트레이드' | '계약';
  weight: number;
}

/** 새 기사 중 속보로 띄울 것만 고른다 (중요도 높은 순, 최대 3건) */
export function pickBreakingNews(fresh: NewsArticle[], myTeam: string): Flash[] {
  return fresh
    .map((article): Flash | null => {
      const type = inferNewsEventType(article);
      const kind = TRADE.includes(type) ? '트레이드' : DEAL.includes(type) ? '계약' : null;
      if (!kind) return null;
      const mine = [article.teamId, article.secondaryTeamId, article.fromTeamId, article.toTeamId].includes(myTeam as never);
      const big = type === 'MEGA_DEAL' || type === 'BLOCKBUSTER_TRADE' || article.importance === 'special';
      const major = big || article.importance === 'major' || Boolean(article.isHighlight);
      // 우리 구단 소식은 모두, 다른 구단은 주요 소식만
      if (!mine && !major) return null;
      return { article, kind, weight: (mine ? 4 : 0) + (big ? 2 : 0) + (major ? 1 : 0) };
    })
    .filter((x): x is Flash => x !== null)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, MAX_QUEUE);
}

export const BreakingNews: React.FC<{ career: CareerSave; paused: boolean; onOpenNews: () => void }> = ({ career, paused, onOpenNews }) => {
  const seen = useRef<{ careerId: string; ids: Set<string> } | null>(null);
  const [queue, setQueue] = useState<Flash[]>([]);
  const feed = career.newsFeed;

  useEffect(() => {
    const list = feed ?? [];
    if (!seen.current || seen.current.careerId !== career.careerId) {
      seen.current = { careerId: career.careerId, ids: new Set(list.map((n) => n.id)) };
      setQueue([]);
      return;
    }
    const known = seen.current.ids;
    const fresh = list.filter((n) => !known.has(n.id));
    if (fresh.length === 0) return;
    seen.current.ids = new Set(list.map((n) => n.id));
    const picks = pickBreakingNews(fresh, career.playerTeamId);
    if (picks.length > 0) setQueue((q) => [...q, ...picks].slice(-MAX_QUEUE));
  }, [feed, career.careerId, career.playerTeamId]);

  const cur = paused ? null : queue[0] ?? null;
  const curId = cur?.article.id;
  useEffect(() => {
    if (!curId) return;
    const t = window.setTimeout(() => setQueue((q) => q.slice(1)), SHOW_MS);
    return () => window.clearTimeout(t);
  }, [curId]);

  const a = cur?.article;
  const from = a?.fromTeamId ?? (cur?.kind === '트레이드' ? a?.secondaryTeamId : undefined);
  const to = a?.toTeamId ?? a?.teamId;
  const theme = to ? TEAM_UI_THEMES[to] : undefined;

  return (
    <div className="fixed inset-x-0 top-2 sm:top-3 z-[60] flex justify-center px-2 pointer-events-none" aria-live="polite">
      <AnimatePresence mode="wait">
        {a && cur && (
          <motion.article
            key={a.id}
            initial={{ opacity: 0, y: -28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
            className="pointer-events-auto w-full max-w-2xl rounded-lg overflow-hidden bg-white text-slate-950 shadow-[0_12px_36px_-8px_rgba(0,0,0,.6)] flex"
            data-testid="breaking-news"
          >
            <div className="shrink-0 w-[72px] sm:w-24 flex flex-col items-center justify-center text-center py-2.5" style={{ background: theme?.primaryLight ?? '#b91c1c', color: theme?.onPrimary ?? '#fff' }}>
              <span className="text-lg sm:text-xl font-black leading-tight">속보</span>
              <span className="text-[12px] sm:text-[13px] font-bold">{cur.kind}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setQueue((q) => q.slice(1));
                onOpenNews();
              }}
              className="flex-1 min-w-0 px-3 py-2.5 text-left hover:bg-slate-50"
            >
              <span className="flex items-center gap-1.5 mb-0.5">
                {from && from !== to && (
                  <>
                    <TeamLogo teamId={from} size="xs" />
                    <ArrowRight className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  </>
                )}
                {to && <TeamLogo teamId={to} size="xs" />}
                {a.contractSummary && <span className="text-[13px] font-extrabold text-slate-800 truncate">{a.contractSummary}</span>}
              </span>
              <span className="block text-[14px] sm:text-[15px] font-extrabold leading-snug line-clamp-2">{a.headline.replace(/^\s*(\[[^\]]{1,12}\]\s*)+/, '')}</span>
            </button>
            <button type="button" aria-label="속보 닫기" onClick={() => setQueue((q) => q.slice(1))} className="shrink-0 px-2.5 text-slate-500 hover:text-slate-950 hover:bg-slate-100">
              <X className="w-4 h-4" />
            </button>
          </motion.article>
        )}
      </AnimatePresence>
    </div>
  );
};
