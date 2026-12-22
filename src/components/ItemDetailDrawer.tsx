import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  Flame,
  Sparkles,
  Target,
  Wand2,
  X,
} from 'lucide-react';
import { CATEGORY_META, KOL_STANCE_META, PLATFORM_META, type FeedItem } from '@shared/schema';
import { formatCompactCount, formatRelativeTime } from '@/utils/format';

interface ItemDetailDrawerProps {
  item: FeedItem | null;
  bookmarked: boolean;
  onClose: () => void;
  onToggleBookmark: (item: FeedItem) => void;
  onClickTag: (tag: string) => void;
  onRemixItem?: (item: FeedItem) => void;
}

export function ItemDetailDrawer({
  item,
  bookmarked,
  onClose,
  onToggleBookmark,
  onClickTag,
  onRemixItem,
}: ItemDetailDrawerProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  const handleCopyMarkdown = async () => {
    if (!item) return;
    const md = [
      `### [${item.titleZh}](${item.url})`,
      `- **平台**：${PLATFORM_META[item.platform].label} (${item.sourceName})`,
      `- **AI 评分**：${item.aiScore.toFixed(1)}/10 · **热度**：${item.metrics.primaryLabel} ${formatCompactCount(item.metrics.primaryValue)}`,
      `- **核心摘要**：${item.summaryZh}`,
      ...(item.keyTakeaways.length > 0
        ? ['- **关键要点**：', ...item.keyTakeaways.map((t) => `  - ${t}`)]
        : []),
      `- **标签**：${item.tags.map((t) => `#${t}`).join(' ')}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <AnimatePresence>
      {item && (
        <div className="fixed inset-0 z-50 flex justify-end">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />

          {/* Spring Slide-over Panel */}
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-[var(--hairline)] bg-[var(--bg-surface)] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[var(--hairline)] px-6 py-4">
              <div className="flex items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium"
                  style={{
                    borderColor: `${PLATFORM_META[item.platform].accentHex}45`,
                    backgroundColor: `${PLATFORM_META[item.platform].accentHex}16`,
                    color: PLATFORM_META[item.platform].accentHex,
                  }}
                >
                  {PLATFORM_META[item.platform].label}
                </span>
                <span className="font-mono-tech text-xs text-[var(--ink-muted)]">
                  {CATEGORY_META[item.category].label}
                </span>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="关闭详情抽屉"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold leading-snug text-[var(--ink-primary)]">
                  {item.titleZh}
                </h2>
                {item.originalTitle !== item.titleZh && (
                  <p className="mt-2 font-mono-tech text-xs leading-relaxed text-[var(--ink-muted)]">
                    {item.originalTitle}
                  </p>
                )}
              </div>

              {/* Metrics Strip */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-canvas)]/70 p-3">
                  <div className="font-mono-tech text-[10px] text-[var(--ink-muted)]">AI 含金量</div>
                  <div className="mt-1 inline-flex items-center gap-1 font-mono-tech text-lg font-bold text-[var(--accent)]">
                    <Sparkles className="h-4 w-4" />
                    {item.aiScore.toFixed(1)}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-canvas)]/70 p-3">
                  <div className="font-mono-tech text-[10px] text-[var(--ink-muted)]">
                    {item.metrics.primaryLabel}
                  </div>
                  <div className="mt-1 inline-flex items-center gap-1 font-mono-tech text-lg font-bold text-[var(--ink-primary)]">
                    <Flame className="h-4 w-4 text-amber-500" />
                    {formatCompactCount(item.metrics.primaryValue)}
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-canvas)]/70 p-3">
                  <div className="font-mono-tech text-[10px] text-[var(--ink-muted)]">综合热度</div>
                  <div className="mt-1 font-mono-tech text-lg font-bold text-[var(--ink-primary)]">
                    {item.normalizedHotScore}
                    <span className="text-xs font-normal text-[var(--ink-muted)]">/100</span>
                  </div>
                </div>
              </div>

              {/* Featured KOL Pull-Quote when available */}
              {item.kolMeta && (
                <div className="rounded-2xl border border-[var(--accent)]/30 bg-[var(--accent-soft)]/50 p-4">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--ink-primary)]">
                      {item.kolMeta.name} ·{' '}
                      <span className="font-normal text-[var(--ink-secondary)]">
                        {item.kolMeta.role}
                      </span>
                    </span>
                    <span className="font-mono-tech text-[10px] text-[var(--accent)]">
                      {item.kolMeta.region === 'china' ? '国内大V' : '海外大V'} /{' '}
                      {KOL_STANCE_META[item.kolMeta.stance].label}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-medium leading-relaxed text-[var(--ink-primary)]">
                    “{item.kolMeta.keyQuote}”
                  </p>
                </div>
              )}

              {/* Attractive Hook (最吸睛看点) */}
              {item.attractiveHook && (
                <div className="rounded-xl border border-[#0070f3]/25 bg-[#0070f3]/8 p-4">
                  <div className="flex items-center gap-1.5 font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-[#0070f3]">
                    <Flame className="h-3.5 w-3.5" />
                    最吸引人的核心看点
                  </div>
                  <p className="mt-1.5 text-sm font-medium leading-relaxed text-[var(--ink-primary)]">
                    {item.attractiveHook}
                  </p>
                </div>
              )}

              {/* Applicable Use Cases (适用场景) */}
              {item.useCases && item.useCases.length > 0 && (
                <div>
                  <h3 className="flex items-center gap-1.5 font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                    <Target className="h-3.5 w-3.5 text-[#29bc9b]" />
                    适用场景与推荐人群
                  </h3>
                  <ul className="mt-2.5 space-y-2">
                    {item.useCases.map((uc, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 rounded-xl border border-[#29bc9b]/25 bg-[#29bc9b]/[0.06] px-3.5 py-2.5 text-sm text-[var(--ink-primary)]"
                      >
                        <span className="font-mono-tech mt-0.5 text-xs font-bold text-[#29bc9b]">
                          ✓
                        </span>
                        <span>{uc}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Summary */}
              <div>
                <h3 className="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                  核心技术摘要
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-primary)]">
                  {item.summaryZh}
                </p>
              </div>

              {/* Key Takeaways */}
              {item.keyTakeaways.length > 0 && (
                <div>
                  <h3 className="font-mono-tech text-[11px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                    关键洞察要点
                  </h3>
                  <ul className="mt-2.5 space-y-2">
                    {item.keyTakeaways.map((point, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2.5 rounded-xl border border-[var(--hairline)] bg-[var(--bg-canvas)]/55 px-3.5 py-2.5 text-sm text-[var(--ink-secondary)]"
                      >
                        <span className="font-mono-tech mt-0.5 text-xs font-semibold text-[var(--accent)]">
                          0{idx + 1}
                        </span>
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Author & Source Metadata */}
              <div className="rounded-xl border border-[var(--hairline)] p-4 text-xs text-[var(--ink-secondary)] space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[var(--ink-muted)]">作者 / 发布者</span>
                  <span className="font-medium text-[var(--ink-primary)]">
                    {item.author.name} {item.author.handle ?? ''}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-muted)]">采集通道</span>
                  <span className="font-mono-tech">{item.sourceName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-muted)]">发布时间</span>
                  <span className="font-mono-tech">{formatRelativeTime(item.publishedAt)}</span>
                </div>
              </div>

              {/* Tags */}
              {item.tags.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {item.tags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        onClickTag(tag);
                        onClose();
                      }}
                      className="font-mono-tech rounded-full border border-[var(--hairline)] bg-[var(--bg-subtle)] px-3 py-1 text-xs text-[var(--ink-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition cursor-pointer"
                    >
                      #{tag}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Footer Action Bar */}
            <div className="flex items-center gap-2.5 border-t border-[var(--hairline)] px-6 py-4">
              <button
                type="button"
                onClick={() => onToggleBookmark(item)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium transition cursor-pointer ${
                  bookmarked
                    ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--hairline)] text-[var(--ink-primary)] hover:border-[var(--hairline-strong)]'
                }`}
              >
                {bookmarked ? (
                  <>
                    <BookmarkCheck className="h-4 w-4" />
                    已收藏
                  </>
                ) : (
                  <>
                    <Bookmark className="h-4 w-4" />
                    收藏
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--hairline)] px-3 py-2.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[var(--hairline-strong)] transition cursor-pointer"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                {copied ? '已复制 MD' : '复制 MD'}
              </button>

              {onRemixItem && (
                <button
                  type="button"
                  onClick={() => {
                    onRemixItem(item);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#ff0080]/40 bg-[#ff0080]/10 px-3 py-2.5 text-xs font-semibold text-[#ff0080] hover:bg-[#ff0080]/18 cursor-pointer"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>二创发布</span>
                </button>
              )}

              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-[var(--ink-primary)] px-4 py-2.5 text-xs font-semibold text-[var(--bg-canvas)] hover:opacity-90 transition"
              >
                <span>查看原帖</span>
                <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
