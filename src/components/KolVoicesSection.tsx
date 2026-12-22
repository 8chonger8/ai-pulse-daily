import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, Globe, MapPin, Quote, Users } from 'lucide-react';
import {
  KOL_STANCE_META,
  PLATFORM_META,
  type FeedItem,
  type KolDirectoryEntry,
  type KolRegion,
} from '@shared/schema';
import { formatCompactCount, formatRelativeTime } from '@/utils/format';

interface KolVoicesSectionProps {
  items: FeedItem[];
  kolDirectory: KolDirectoryEntry[];
  focusMode: boolean;
  onInspectItem: (item: FeedItem) => void;
  onOpenDirectory: () => void;
}

export function KolVoicesSection({
  items,
  kolDirectory,
  focusMode,
  onInspectItem,
  onOpenDirectory,
}: KolVoicesSectionProps) {
  const [regionFilter, setRegionFilter] = useState<'all' | KolRegion>('all');
  const [selectedKolId, setSelectedKolId] = useState<string | null>(null);

  const kolItems = useMemo(() => items.filter((i) => Boolean(i.kolMeta)), [items]);

  const counts = useMemo(() => {
    let china = 0;
    let global = 0;
    for (const item of kolItems) {
      if (item.kolMeta?.region === 'china') china += 1;
      else if (item.kolMeta?.region === 'global') global += 1;
    }
    return { all: kolItems.length, china, global };
  }, [kolItems]);

  const activeKolsInRegion = useMemo(() => {
    const postCount = new Map<string, number>();
    for (const it of kolItems) {
      if (it.kolMeta) {
        postCount.set(it.kolMeta.kolId, (postCount.get(it.kolMeta.kolId) ?? 0) + 1);
      }
    }
    return kolDirectory
      .filter((k) => (regionFilter === 'all' ? true : k.region === regionFilter))
      .filter((k) => (postCount.get(k.id) ?? 0) > 0)
      .sort((a, b) => (postCount.get(b.id) ?? 0) - (postCount.get(a.id) ?? 0));
  }, [kolDirectory, kolItems, regionFilter]);

  const visibleVoices = useMemo(() => {
    return kolItems
      .filter((it) => {
        if (regionFilter !== 'all' && it.kolMeta?.region !== regionFilter) return false;
        if (selectedKolId && it.kolMeta?.kolId !== selectedKolId) return false;
        return true;
      })
      .slice(0, 9);
  }, [kolItems, regionFilter, selectedKolId]);

  if (kolItems.length === 0 && kolDirectory.length === 0) return null;

  const regionTabs: Array<{ id: 'all' | KolRegion; label: string; count: number }> = [
    { id: 'all', label: '全部大V', count: counts.all },
    { id: 'china', label: '国内科技大V', count: counts.china },
    { id: 'global', label: '海外科技大V', count: counts.global },
  ];

  return (
    <section
      id="section-kol-voices"
      className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-10"
    >
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0070f3]">
            04 / VOICES &amp; THOUGHT LEADERS
          </span>
          <h2 className="mt-0.5 text-lg sm:text-xl font-bold tracking-tight text-[var(--ink-primary)]">
            国内外科技大V每日言论与帖子
          </h2>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            持续追踪海内外一线 AI 掌门人、科学家与硬核技术博主的每日原声与核心观点
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Region Switcher with Motion spring layoutId */}
          <div className="inline-flex items-center rounded-full border border-[var(--hairline)] bg-[var(--bg-surface)] p-1">
            {regionTabs.map((tab) => {
              const active = regionFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setRegionFilter(tab.id);
                    setSelectedKolId(null);
                  }}
                  className={`relative rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'text-[var(--ink-primary)]'
                      : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="kol-region-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[var(--bg-subtle)] border border-[var(--hairline-strong)]"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    <span>{tab.label}</span>
                    <span className="font-mono-tech text-[10px] text-[var(--ink-muted)]">
                      {tab.count}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onOpenDirectory}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)] transition cursor-pointer"
          >
            <Users className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>大V名录 ({kolDirectory.length})</span>
          </button>
        </div>
      </div>

      {/* Quick KOL Avatar Strip */}
      {activeKolsInRegion.length > 0 && (
        <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedKolId(null)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
              selectedKolId === null
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)]'
            }`}
          >
            全部活跃大V ({activeKolsInRegion.length})
          </button>

          {activeKolsInRegion.map((kol) => {
            const active = selectedKolId === kol.id;
            const accent = kol.accentHex || '#FF4D2E';
            return (
              <button
                key={kol.id}
                type="button"
                onClick={() => setSelectedKolId(active ? null : kol.id)}
                className={`shrink-0 inline-flex items-center gap-2 rounded-full border py-1 pl-1.5 pr-3 text-xs transition cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--bg-surface)] text-[var(--ink-primary)] ring-1 ring-[var(--accent)]/40'
                    : 'border-[var(--hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-full font-mono-tech text-[10px] font-bold text-white"
                  style={{ backgroundColor: accent }}
                >
                  {kol.avatarFallback || kol.nameZh.slice(0, 1)}
                </span>
                <span className="font-medium">{kol.name}</span>
                <span className="font-mono-tech text-[10px] text-[var(--ink-muted)]">
                  {kol.todayPostCount}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Editorial Pull-Quote Cards */}
      <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {visibleVoices.map((item, idx) => {
          const kol = item.kolMeta!;
          const stanceMeta = KOL_STANCE_META[kol.stance];
          const platformMeta = PLATFORM_META[item.platform];
          const accent = kol.accentHex || platformMeta.accentHex;

          return (
            <motion.article
              key={item.id}
              initial={focusMode ? false : { opacity: 0, y: 12 }}
              whileInView={focusMode ? undefined : { opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={
                focusMode
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 320, damping: 28, delay: Math.min(idx * 0.04, 0.2) }
              }
              whileHover={focusMode ? undefined : { y: -3 }}
              onClick={() => onInspectItem(item)}
              className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-5 transition-colors hover:border-[var(--hairline-strong)] cursor-pointer"
            >
              {/* Subtle vertical accent line */}
              <div
                className="pointer-events-none absolute inset-y-0 left-0 w-[3px] opacity-80"
                style={{ backgroundColor: accent }}
              />

              <div>
                {/* KOL Identity Header */}
                <div className="flex items-start justify-between gap-2 pl-1">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-mono-tech text-xs font-bold text-white shadow-sm"
                      style={{ backgroundColor: accent }}
                    >
                      {kol.avatarFallback || kol.name.slice(0, 1)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-[var(--ink-primary)]">
                          {kol.name}
                        </span>
                        <span
                          className="inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 font-mono-tech text-[9.5px] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]"
                          title={kol.region === 'china' ? '国内科技大V' : '海外科技大V'}
                        >
                          {kol.region === 'china' ? (
                            <>
                              <MapPin className="h-2.5 w-2.5 text-[var(--accent)]" />
                              国内
                            </>
                          ) : (
                            <>
                              <Globe className="h-2.5 w-2.5 text-sky-400" />
                              海外
                            </>
                          )}
                        </span>
                      </div>
                      <p className="truncate text-[11px] text-[var(--ink-muted)]">{kol.role}</p>
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${stanceMeta.colorClass}`}
                  >
                    {stanceMeta.label}
                  </span>
                </div>

                {/* Editorial Pull-Quote Block */}
                <blockquote className="relative mt-4 rounded-xl border border-[var(--hairline)] bg-[var(--bg-canvas)]/70 px-4 py-3.5 pl-4">
                  <Quote
                    className="mb-1.5 h-4 w-4 opacity-50"
                    style={{ color: accent }}
                  />
                  <p className="text-[13.5px] font-medium leading-relaxed text-[var(--ink-primary)] line-clamp-3">
                    “{kol.keyQuote}”
                  </p>
                </blockquote>

                {/* Post Title Context */}
                <h3 className="mt-3 pl-1 text-xs font-semibold leading-snug text-[var(--ink-secondary)] group-hover:text-[var(--accent)] transition-colors line-clamp-2">
                  {item.titleZh}
                </h3>
              </div>

              {/* Footer */}
              <div className="mt-4 flex items-center justify-between border-t border-[var(--hairline)] pt-3 pl-1 text-[11px]">
                <div className="flex items-center gap-2 font-mono-tech text-[var(--ink-muted)]">
                  <span
                    className="inline-flex items-center gap-1 font-medium"
                    style={{ color: platformMeta.accentHex }}
                  >
                    {platformMeta.shortLabel}
                  </span>
                  {item.isDemo && (
                    <span className="rounded bg-amber-500/12 px-1.5 py-0.5 text-[9.5px] text-amber-500">
                      示例
                    </span>
                  )}
                  <span>· {formatRelativeTime(item.publishedAt)}</span>
                  {item.metrics.primaryValue > 200 && (
                    <span>· {formatCompactCount(item.metrics.primaryValue)}</span>
                  )}
                </div>

                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-0.5 font-medium text-[var(--ink-secondary)] hover:text-[var(--accent)] transition"
                >
                  原帖
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </motion.article>
          );
        })}
      </div>
    </section>
  );
}
