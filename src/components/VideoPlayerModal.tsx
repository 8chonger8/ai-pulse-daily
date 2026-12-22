import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Briefcase,
  Flame,
  Mic,
  Play,
  Sparkles,
  Target,
  TrendingUp,
  Video,
  Wand2,
  X,
} from 'lucide-react';
import { PLATFORM_META, type FeedItem, type VideoTopic } from '@shared/schema';
import { formatCompactCount, formatDuration, formatRelativeTime } from '@/utils/format';

interface VideoPlayerModalProps {
  item: FeedItem | null;
  bookmarked: boolean;
  onClose: () => void;
  onToggleBookmark: (item: FeedItem) => void;
  onRemixItem: (item: FeedItem) => void;
}

function getTopicDisplay(topic?: VideoTopic) {
  switch (topic) {
    case 'career-hiring':
      return {
        label: 'AI 招聘与职场',
        icon: Briefcase,
        badgeClass:
          'border-emerald-500/35 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
      };
    case 'ai-trends':
      return {
        label: 'AI 趋势洞察',
        icon: TrendingUp,
        badgeClass: 'border-[#0070f3]/35 bg-[#0070f3]/12 text-[#0070f3]',
      };
    case 'kol-talk':
      return {
        label: '大V重磅发言',
        icon: Mic,
        badgeClass: 'border-[#7928ca]/35 bg-[#7928ca]/12 text-[#7928ca] dark:text-[#b785f6]',
      };
    default:
      return {
        label: '前沿技术视频',
        icon: Video,
        badgeClass:
          'border-[var(--hairline-strong)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]',
      };
  }
}

export function VideoPlayerModal({
  item,
  bookmarked,
  onClose,
  onToggleBookmark,
  onRemixItem,
}: VideoPlayerModalProps) {
  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  const platformMeta = item ? PLATFORM_META[item.platform] : null;
  const topicMeta = item ? getTopicDisplay(item.media?.videoTopic) : null;
  const TopicIcon = topicMeta?.icon ?? Video;
  const durationLabel = item ? formatDuration(item.media?.durationSec) : null;

  return (
    <AnimatePresence>
      {item && platformMeta && topicMeta && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="视频播放与中文情报拆解"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/75 backdrop-blur-sm"
          />

          {/* Cinema Split Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="relative z-10 flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[var(--hairline-strong)] bg-[var(--bg-surface)] shadow-2xl"
          >
            {/* Modal Top Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[var(--hairline)] px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                  style={{
                    borderColor: `${platformMeta.accentHex}45`,
                    backgroundColor: `${platformMeta.accentHex}16`,
                    color: platformMeta.accentHex,
                  }}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: platformMeta.accentHex }}
                  />
                  {platformMeta.label}
                </span>

                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${topicMeta.badgeClass}`}
                >
                  <TopicIcon className="h-3 w-3" />
                  {topicMeta.label}
                </span>

                {item.isDemo && (
                  <span className="rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 font-mono-tech text-[10px] text-amber-600 dark:text-amber-400">
                    示例预览
                  </span>
                )}

                <span className="hidden md:inline font-mono-tech text-[11px] text-[var(--ink-muted)] truncate">
                  {item.sourceName}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)]"
                >
                  原平台打开
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="关闭视频播放窗"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--hairline)] text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Split Content Area */}
            <div className="grid flex-1 overflow-y-auto lg:grid-cols-12">
              {/* Left 7 cols: Video Player */}
              <div className="lg:col-span-7 flex flex-col bg-[#080808] p-3 sm:p-5">
                {item.media?.embedUrl ? (
                  <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-black shadow-lg">
                    <iframe
                      src={item.media.embedUrl}
                      title={item.titleZh}
                      className="h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                    />
                  </div>
                ) : (
                  <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-[#111111] via-[#1a1a1a] to-[#0c0c0c] flex flex-col items-center justify-center p-6 text-center">
                    {item.media?.thumbnailUrl && (
                      <img
                        src={item.media.thumbnailUrl}
                        alt={item.titleZh}
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 h-full w-full object-cover opacity-30"
                      />
                    )}
                    <div className="relative z-10 flex flex-col items-center max-w-md">
                      <span
                        className="flex h-14 w-14 items-center justify-center rounded-full text-white shadow-lg"
                        style={{ backgroundColor: platformMeta.accentHex }}
                      >
                        <Play className="h-6 w-6 fill-current ml-0.5" />
                      </span>
                      <p className="mt-4 text-sm font-semibold text-white">
                        {platformMeta.label} 限制第三方站外直接嵌播
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-white/70">
                        请点击下方按钮在 {platformMeta.label} 观看原视频，右侧已为您提取中文核心看点、适用场景与二创入口。
                      </p>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-black hover:opacity-90"
                      >
                        前往 {platformMeta.label} 观看完整视频
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                )}

                {/* Player Telemetry Bar */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-tech text-white/65">
                  <div className="flex items-center gap-3">
                    <span>
                      {item.metrics.primaryLabel} {formatCompactCount(item.metrics.primaryValue)}
                    </span>
                    {item.metrics.secondaryLabel && (item.metrics.secondaryValue ?? 0) > 0 && (
                      <span>
                        {item.metrics.secondaryLabel}{' '}
                        {formatCompactCount(item.metrics.secondaryValue!)}
                      </span>
                    )}
                    {durationLabel && <span>时长 {durationLabel}</span>}
                  </div>
                  <span>若当前网络无法加载播放器，请点右上角「原平台打开」</span>
                </div>
              </div>

              {/* Right 5 cols: Processed Chinese Breakdown & Remix CTA */}
              <div className="lg:col-span-5 flex flex-col border-t lg:border-t-0 lg:border-l border-[var(--hairline)] bg-[var(--bg-surface)]">
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  {/* Title & Original */}
                  <div>
                    <h2 className="text-base sm:text-lg font-bold leading-snug text-[var(--ink-primary)]">
                      {item.titleZh}
                    </h2>
                    {item.originalTitle !== item.titleZh && (
                      <p className="mt-1.5 font-mono-tech text-[11px] leading-relaxed text-[var(--ink-muted)]">
                        {item.originalTitle}
                      </p>
                    )}
                  </div>

                  {/* Author / KOL Profile */}
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)]/60 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--ink-primary)] truncate">
                        {item.author.name}
                      </div>
                      <div className="text-[11px] text-[var(--ink-muted)] truncate">
                        {item.kolMeta?.role || item.sourceName}
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono-tech text-[11px]">
                      <div className="inline-flex items-center gap-1 font-semibold text-[#0070f3]">
                        <Sparkles className="h-3 w-3" />
                        {item.aiScore.toFixed(1)}
                      </div>
                      <div className="text-[10px] text-[var(--ink-muted)]">
                        {formatRelativeTime(item.publishedAt)}
                      </div>
                    </div>
                  </div>

                  {/* Attractive Hook */}
                  {item.attractiveHook && (
                    <div className="rounded-xl border border-[#0070f3]/25 bg-[#0070f3]/[0.06] p-3.5">
                      <div className="flex items-center gap-1.5 font-mono-tech text-[10.5px] font-semibold uppercase tracking-wider text-[#0070f3]">
                        <Flame className="h-3.5 w-3.5" />
                        最吸睛看点
                      </div>
                      <p className="mt-1 text-xs font-medium leading-relaxed text-[var(--ink-primary)]">
                        {item.attractiveHook}
                      </p>
                    </div>
                  )}

                  {/* Summary */}
                  <div>
                    <div className="font-mono-tech text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                      中文核心摘要
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                      {item.summaryZh}
                    </p>
                  </div>

                  {/* Use Cases */}
                  {item.useCases && item.useCases.length > 0 && (
                    <div>
                      <div className="flex items-center gap-1.5 font-mono-tech text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                        <Target className="h-3.5 w-3.5 text-[#29bc9b]" />
                        适用场景与受众
                      </div>
                      <ul className="mt-1.5 space-y-1.5">
                        {item.useCases.map((uc, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 rounded-lg border border-[var(--hairline)] bg-[var(--bg-subtle)]/40 px-3 py-2 text-xs text-[var(--ink-primary)]"
                          >
                            <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#29bc9b]" />
                            <span>{uc}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Tags */}
                  {item.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {item.tags.map((tag) => (
                        <span
                          key={tag}
                          className="font-mono-tech rounded-md border border-[var(--hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10.5px] text-[var(--ink-secondary)]"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Sticky Action Footer */}
                <div className="flex items-center gap-2 border-t border-[var(--hairline)] p-4 bg-[var(--bg-surface)]">
                  <button
                    type="button"
                    onClick={() => {
                      onRemixItem(item);
                      onClose();
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#171717] text-white dark:bg-[#ededed] dark:text-black px-4 py-2.5 text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    以此视频二创小红书 / 抖音
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleBookmark(item)}
                    aria-label={bookmarked ? '取消收藏' : '加入收藏'}
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border cursor-pointer ${
                      bookmarked
                        ? 'border-[#0070f3]/45 bg-[#0070f3]/10 text-[#0070f3]'
                        : 'border-[var(--hairline-strong)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {bookmarked ? (
                      <BookmarkCheck className="h-4 w-4" />
                    ) : (
                      <Bookmark className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
