import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Clock,
  Flame,
  KeyRound,
  MessageSquare,
  Repeat2,
  Target,
  ThumbsUp,
  Wand2,
} from 'lucide-react';
import type { FeedItem, PlatformStatus } from '@shared/schema';
import { formatCompactCount, formatRelativeTime } from '@/utils/format';

interface HourlyStreamsPanelProps {
  items: FeedItem[];
  xStatus?: PlatformStatus;
  redditStatus?: PlatformStatus;
  onInspectItem: (item: FeedItem) => void;
  onRemixItem?: (item: FeedItem) => void;
}

export function HourlyStreamsPanel({
  items,
  xStatus,
  redditStatus,
  onInspectItem,
  onRemixItem,
}: HourlyStreamsPanelProps) {
  const [selectedSub, setSelectedSub] = useState<string>('all');

  const xItems = useMemo(
    () =>
      items
        .filter((i) => i.platform === 'x')
        .sort((a, b) => {
          if (a.isLastHour !== b.isLastHour) return a.isLastHour ? -1 : 1;
          return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
        }),
    [items]
  );

  const redditAll = useMemo(
    () =>
      items
        .filter((i) => i.platform === 'reddit')
        .sort((a, b) => {
          if (a.isLastHour !== b.isLastHour) return a.isLastHour ? -1 : 1;
          return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
        }),
    [items]
  );

  const subreddits = useMemo(() => {
    const set = new Set<string>();
    for (const r of redditAll) {
      if (r.subreddit) set.add(r.subreddit);
    }
    return Array.from(set).slice(0, 6);
  }, [redditAll]);

  const redditFiltered = useMemo(() => {
    if (selectedSub === 'all') return redditAll;
    return redditAll.filter((r) => r.subreddit === selectedSub);
  }, [redditAll, selectedSub]);

  return (
    <section
      id="section-hourly-streams"
      className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-10"
    >
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0070f3]">
            02 / LIVE AI STREAMS
          </span>
          <h2 className="mt-0.5 text-lg sm:text-xl font-bold tracking-tight text-[var(--ink-primary)]">
            X (Twitter) &amp; Reddit 最新 AI 新帖直击
          </h2>
        </div>
        <span className="inline-flex items-center gap-1.5 font-mono-tech text-[11px] text-[var(--ink-muted)]">
          <Clock className="h-3.5 w-3.5 text-[#29bc9b]" />
          每 6 小时自动拉取最新 AI 动态（02/08/14/20 点）
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Left Column: X (Twitter) Hourly AI Posts */}
        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] overflow-hidden flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] bg-[var(--bg-subtle)] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--ink-primary)] font-mono-tech text-xs font-bold text-[var(--bg-canvas)]">
                𝕏
              </span>
              <span className="text-sm font-bold text-[var(--ink-primary)]">
                X (Twitter) · AI 实时新帖
              </span>
            </div>
            <span className="font-mono-tech text-[11px] text-[#0070f3]">
              {xStatus?.status === 'ok'
                ? `LIVE · ${xItems.length} 条`
                : xStatus?.status === 'demo'
                  ? `预览 ${xItems.length} 条 · 可配 X_BEARER_TOKEN`
                  : '待配置 X_BEARER_TOKEN'}
            </span>
          </div>

          {xItems.length === 0 ? (
            <div className="p-6 text-xs text-[var(--ink-secondary)] space-y-2.5">
              <div className="flex items-center gap-2 font-semibold text-[var(--ink-primary)]">
                <KeyRound className="h-4 w-4 text-[#0070f3]" />
                配置 X_BEARER_TOKEN 立即开启每 6 小时官方 X API v2 自动同步
              </div>
              <p>
                在 GitHub Secrets 或本地 <code className="font-mono-tech">.env</code> 中填入{' '}
                <code className="font-mono-tech text-[#0070f3]">X_BEARER_TOKEN</code>
                （或备选 <code className="font-mono-tech">APIFY_API_TOKEN</code> /{' '}
                <code className="font-mono-tech">TAVILY_API_KEY</code>），系统将每 6 小时自动抓取过去 6 小时高热 AI 推文。
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--hairline)]">
              {xItems.slice(0, 6).map((item) => (
                <article
                  key={item.id}
                  onClick={() => onInspectItem(item)}
                  className="group p-4 sm:px-5 hover:bg-[var(--bg-subtle)] transition cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="truncate font-semibold text-[var(--ink-primary)]">
                        {item.author.name}
                      </span>
                      {item.author.handle && (
                        <span className="truncate font-mono-tech text-[11px] text-[var(--ink-muted)]">
                          {item.author.handle}
                        </span>
                      )}
                      {item.isLastHour && (
                        <span className="shrink-0 rounded bg-[#0070f3]/12 px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold text-[#0070f3]">
                          1H NEW
                        </span>
                      )}
                      {item.isDemo && (
                        <span className="shrink-0 rounded bg-amber-500/12 px-1.5 py-0.5 font-mono-tech text-[10px] text-amber-600 dark:text-amber-400">
                          示例
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 font-mono-tech text-[11px] text-[var(--ink-muted)]">
                      {formatRelativeTime(item.publishedAt)}
                    </span>
                  </div>

                  <h3 className="mt-1.5 text-xs sm:text-[13px] font-semibold leading-snug text-[var(--ink-primary)] group-hover:text-[#0070f3] transition-colors line-clamp-2">
                    {item.titleZh}
                  </h3>
                  {item.attractiveHook && (
                    <p className="mt-1.5 flex items-start gap-1 text-xs font-medium leading-relaxed text-[var(--ink-primary)] line-clamp-2">
                      <Flame className="mt-0.5 h-3 w-3 shrink-0 text-[#0070f3]" />
                      <span>{item.attractiveHook}</span>
                    </p>
                  )}
                  {item.useCases && item.useCases[0] && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-[var(--ink-secondary)] line-clamp-1">
                      <Target className="h-3 w-3 shrink-0 text-[#29bc9b]" />
                      <span>适用：{item.useCases[0]}</span>
                    </p>
                  )}

                  <div className="mt-2.5 flex items-center justify-between font-mono-tech text-[11px] text-[var(--ink-muted)]">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <ThumbsUp className="h-3 w-3" />
                        {formatCompactCount(item.metrics.primaryValue)}
                      </span>
                      {(item.metrics.secondaryValue ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Repeat2 className="h-3 w-3" />
                          {formatCompactCount(item.metrics.secondaryValue!)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5">
                      {onRemixItem && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemixItem(item);
                          }}
                          className="inline-flex items-center gap-0.5 text-[#ff0080] hover:underline cursor-pointer"
                        >
                          <Wand2 className="h-3 w-3" /> 二创
                        </button>
                      )}
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-0.5 text-[var(--ink-secondary)] hover:text-[#0070f3]"
                      >
                        原帖 <ArrowUpRight className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        {/* Right Column: Reddit Hourly AI Articles */}
        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] overflow-hidden flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] bg-[var(--bg-subtle)] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#ff4500] font-mono-tech text-xs font-bold text-white">
                r/
              </span>
              <span className="text-sm font-bold text-[var(--ink-primary)]">
                Reddit · AI 板块每 6 小时新文章
              </span>
            </div>
            <span className="font-mono-tech text-[11px] text-[#ff4500]">
              {redditStatus?.status === 'ok'
                ? `LIVE · ${redditAll.length} 篇`
                : `共 ${redditAll.length} 篇`}
            </span>
          </div>

          {/* Subreddit Quick Filter Bar */}
          {subreddits.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[var(--hairline)] px-4 py-2">
              <button
                type="button"
                onClick={() => setSelectedSub('all')}
                className={`shrink-0 rounded-md px-2 py-0.5 font-mono-tech text-[11px] transition cursor-pointer ${
                  selectedSub === 'all'
                    ? 'bg-[var(--ink-primary)] text-[var(--bg-canvas)] font-semibold'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                全部板块
              </button>
              {subreddits.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setSelectedSub(sub)}
                  className={`shrink-0 rounded-md px-2 py-0.5 font-mono-tech text-[11px] transition cursor-pointer ${
                    selectedSub === sub
                      ? 'bg-[#ff4500] text-white font-semibold'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  {sub}
                </button>
              ))}
            </div>
          )}

          <div className="divide-y divide-[var(--hairline)]">
            {redditFiltered.slice(0, 6).map((item) => (
              <article
                key={item.id}
                onClick={() => onInspectItem(item)}
                className="group p-4 sm:px-5 hover:bg-[var(--bg-subtle)] transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 font-mono-tech text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-[#ff4500]">
                      {item.subreddit || item.author.handle || 'r/AI'}
                    </span>
                    {item.isLastHour && (
                      <span className="rounded bg-[#29bc9b]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#29bc9b]">
                        1H NEW
                      </span>
                    )}
                    {item.isDemo && (
                      <span className="rounded bg-amber-500/12 px-1.5 py-0.5 text-[10px] text-amber-600 dark:text-amber-400">
                        示例
                      </span>
                    )}
                  </div>
                  <span className="text-[var(--ink-muted)]">
                    {formatRelativeTime(item.publishedAt)}
                  </span>
                </div>

                <h3 className="mt-1.5 text-xs sm:text-[13px] font-semibold leading-snug text-[var(--ink-primary)] group-hover:text-[#0070f3] transition-colors line-clamp-2">
                  {item.titleZh}
                </h3>
                {item.attractiveHook && (
                  <p className="mt-1.5 flex items-start gap-1 text-xs font-medium leading-relaxed text-[var(--ink-primary)] line-clamp-2">
                    <Flame className="mt-0.5 h-3 w-3 shrink-0 text-[#ff4500]" />
                    <span>{item.attractiveHook}</span>
                  </p>
                )}
                {item.useCases && item.useCases[0] && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-[var(--ink-secondary)] line-clamp-1">
                    <Target className="h-3 w-3 shrink-0 text-[#29bc9b]" />
                    <span>适用：{item.useCases[0]}</span>
                  </p>
                )}

                <div className="mt-2.5 flex items-center justify-between font-mono-tech text-[11px] text-[var(--ink-muted)]">
                  <div className="flex items-center gap-3">
                    <span>▲ {formatCompactCount(item.metrics.primaryValue)}</span>
                    {(item.metrics.secondaryValue ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="h-3 w-3" />
                        {formatCompactCount(item.metrics.secondaryValue!)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5">
                    {onRemixItem && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemixItem(item);
                        }}
                        className="inline-flex items-center gap-0.5 text-[#ff0080] hover:underline cursor-pointer"
                      >
                        <Wand2 className="h-3 w-3" /> 二创
                      </button>
                    )}
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-0.5 text-[var(--ink-secondary)] hover:text-[#0070f3]"
                    >
                      阅读 <ArrowUpRight className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
