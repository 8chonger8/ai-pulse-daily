import { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Flame,
  Play,
  Sparkles,
  Target,
  Wand2,
} from 'lucide-react';
import {
  CATEGORY_META,
  KOL_STANCE_META,
  PLATFORM_META,
  type FeedItem,
} from '@shared/schema';
import {
  formatCompactCount,
  formatDuration,
  formatRelativeTime,
} from '@/utils/format';

interface FeedCardProps {
  item: FeedItem;
  index: number;
  bookmarked: boolean;
  read: boolean;
  focusMode: boolean;
  onToggleBookmark: (item: FeedItem) => void;
  onInspect: (item: FeedItem) => void;
  onClickTag: (tag: string) => void;
  onRemixItem?: (item: FeedItem) => void;
  onPlayVideo?: (item: FeedItem) => void;
}

export function FeedCard({
  item,
  index,
  bookmarked,
  read,
  focusMode,
  onToggleBookmark,
  onInspect,
  onClickTag,
  onRemixItem,
  onPlayVideo,
}: FeedCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const platformMeta = PLATFORM_META[item.platform];
  const categoryMeta = CATEGORY_META[item.category];
  const durationLabel = formatDuration(item.media?.durationSec);
  const showThumbnail = Boolean(item.media?.thumbnailUrl && !imgFailed);
  const showEnglishSub =
    item.originalTitle &&
    item.originalTitle.trim().toLowerCase() !== item.titleZh.trim().toLowerCase();

  return (
    <motion.article
      layout={!focusMode}
      initial={focusMode ? false : { opacity: 0, y: 14 }}
      whileInView={focusMode ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={
        focusMode
          ? { duration: 0 }
          : {
              type: 'spring',
              stiffness: 320,
              damping: 28,
              delay: Math.min(index * 0.03, 0.24),
            }
      }
      whileHover={focusMode ? undefined : { y: -4 }}
      onClick={() => {
        if (item.media?.type === 'video' && onPlayVideo) {
          onPlayVideo(item);
        } else {
          onInspect(item);
        }
      }}
      className={`group relative flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-5 transition-colors duration-200 hover:border-[var(--hairline-strong)] cursor-pointer ${
        read ? 'opacity-82' : ''
      }`}
    >
      {/* Subtle left/top accent rail */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] opacity-60 group-hover:opacity-100 transition-opacity"
        style={{ backgroundColor: platformMeta.accentHex }}
      />

      <div>
        {/* Meta Top Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
              style={{
                borderColor: `${platformMeta.accentHex}40`,
                backgroundColor: `${platformMeta.accentHex}14`,
                color: platformMeta.accentHex,
              }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: platformMeta.accentHex }}
              />
              {platformMeta.shortLabel}
            </span>

            <span className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--ink-secondary)]">
              {categoryMeta.label}
            </span>

            {item.kolMeta && (
              <span className="rounded-md border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--accent)]">
                {item.kolMeta.region === 'china' ? '国内大V' : '海外大V'} ·{' '}
                {KOL_STANCE_META[item.kolMeta.stance].label}
              </span>
            )}

            {item.isDemo && (
              <span className="rounded-md border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 font-mono-tech text-[10px] text-amber-500">
                示例预览
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 font-mono-tech text-[11px]">
            <span
              className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 font-semibold text-[var(--accent)]"
              title="AI 技术含金量评分"
            >
              <Sparkles className="h-3 w-3" />
              {item.aiScore.toFixed(1)}
            </span>
            <span className="text-[var(--ink-muted)]">
              {formatRelativeTime(item.publishedAt)}
            </span>
          </div>
        </div>

        {/* Optional Media Thumbnail with Referrer Protection & Clean Fallback */}
        {showThumbnail && (
          <div className="relative mt-3.5 aspect-[16/8.6] w-full overflow-hidden rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)]">
            <img
              src={item.media!.thumbnailUrl}
              alt={item.titleZh}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
            {item.media?.type === 'video' && (
              <div className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-0.5 font-mono-tech text-[10px] text-white backdrop-blur-sm">
                <Play className="h-2.5 w-2.5 fill-current" />
                {durationLabel ?? 'VIDEO'}
              </div>
            )}
          </div>
        )}

        {/* Video badge fallback when media is video without cover image */}
        {!showThumbnail && item.media?.type === 'video' && (
          <div
            className="mt-3.5 flex items-center justify-between rounded-xl border border-[var(--hairline)] px-3.5 py-2.5"
            style={{
              background: `linear-gradient(120deg, ${platformMeta.accentHex}16 0%, transparent 72%)`,
            }}
          >
            <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--ink-primary)]">
              <span
                className="flex h-6 w-6 items-center justify-center rounded-full text-black"
                style={{ backgroundColor: platformMeta.accentHex }}
              >
                <Play className="h-3 w-3 fill-current ml-0.5" />
              </span>
              点击跳转原平台观看短视频
            </span>
            {durationLabel && (
              <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                {durationLabel}
              </span>
            )}
          </div>
        )}

        {/* Title & Original Subtitle */}
        <h3 className="mt-3.5 text-[15px] sm:text-base font-bold leading-snug text-[var(--ink-primary)] group-hover:text-[var(--accent)] transition-colors line-clamp-2">
          {item.titleZh}
        </h3>

        {showEnglishSub && (
          <p className="mt-1 font-mono-tech text-[11px] text-[var(--ink-muted)] line-clamp-1">
            {item.originalTitle}
          </p>
        )}

        {/* KOL Pull-Quote Highlight when item is from a tracked KOL */}
        {item.kolMeta && (
          <blockquote className="mt-2.5 rounded-lg border-l-2 border-[var(--accent)] bg-[var(--bg-canvas)]/70 px-3 py-2 text-xs italic leading-relaxed text-[var(--ink-primary)] line-clamp-2">
            “{item.kolMeta.keyQuote}”
          </blockquote>
        )}

        {/* Processed Highlight #1: Most Attractive Hook (最吸睛看点) */}
        {item.attractiveHook && (
          <div className="mt-2.5 rounded-lg border border-[#0070f3]/20 bg-[#0070f3]/[0.06] px-3 py-2">
            <div className="flex items-center gap-1 font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#0070f3]">
              <Flame className="h-3 w-3" />
              最吸睛看点
            </div>
            <p className="mt-0.5 text-xs font-medium leading-relaxed text-[var(--ink-primary)] line-clamp-2">
              {item.attractiveHook}
            </p>
          </div>
        )}

        {/* Processed Highlight #2: Chinese Summary */}
        <p className="mt-2.5 text-xs leading-relaxed text-[var(--ink-secondary)] line-clamp-2">
          {item.summaryZh}
        </p>

        {/* Processed Highlight #3: Applicable Use Cases (适用场景) */}
        {item.useCases && item.useCases.length > 0 && (
          <div className="mt-2.5 space-y-1">
            <div className="flex items-center gap-1 font-mono-tech text-[10px] font-semibold text-[var(--ink-muted)]">
              <Target className="h-3 w-3 text-[#29bc9b]" />
              适用场景
            </div>
            <ul className="space-y-1">
              {item.useCases.slice(0, 2).map((uc, i) => (
                <li
                  key={i}
                  className="flex items-start gap-1.5 text-[11.5px] leading-snug text-[var(--ink-secondary)]"
                >
                  <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-[#29bc9b]" />
                  <span className="line-clamp-1">{uc}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Clickable Tags */}
        {item.tags.length > 0 && (
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {item.tags.slice(0, 4).map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClickTag(tag);
                }}
                className="font-mono-tech rounded-md border border-[var(--hairline)] bg-[var(--bg-subtle)]/55 px-2 py-0.5 text-[10.5px] text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition cursor-pointer"
              >
                #{tag}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Footer Rail */}
      <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--hairline)] pt-3">
        <div className="min-w-0">
          <div className="truncate text-xs font-medium text-[var(--ink-primary)]">
            {item.author.name}
            {item.author.handle && (
              <span className="ml-1.5 font-mono-tech text-[10.5px] font-normal text-[var(--ink-muted)]">
                {item.author.handle}
              </span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-2 font-mono-tech text-[11px] text-[var(--ink-muted)]">
            <span className="inline-flex items-center gap-1">
              <Flame className="h-3 w-3 text-[var(--accent)]" />
              {item.metrics.primaryLabel} {formatCompactCount(item.metrics.primaryValue)}
            </span>
            {item.metrics.secondaryLabel && (item.metrics.secondaryValue ?? 0) > 0 && (
              <span>
                · {item.metrics.secondaryLabel}{' '}
                {formatCompactCount(item.metrics.secondaryValue!)}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onRemixItem && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRemixItem(item);
              }}
              title="二创并发布到抖音 / 小红书"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--hairline)] px-2 text-[11px] font-medium text-[var(--ink-secondary)] hover:border-[#ff0080]/50 hover:text-[#ff0080] cursor-pointer"
            >
              <Wand2 className="h-3 w-3" />
              <span className="hidden sm:inline">二创</span>
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleBookmark(item);
            }}
            aria-label={bookmarked ? '取消收藏' : '加入收藏'}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer ${
              bookmarked
                ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--hairline)] text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {bookmarked ? (
              <BookmarkCheck className="h-3.5 w-3.5" />
            ) : (
              <Bookmark className="h-3.5 w-3.5" />
            )}
          </button>

          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            aria-label="在新标签页打开原帖"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--hairline)] px-2.5 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition"
          >
            <span>原文</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </motion.article>
  );
}
