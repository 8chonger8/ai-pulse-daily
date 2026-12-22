import { motion } from 'motion/react';
import { ArrowDownUp, Download, Search, Users, X } from 'lucide-react';
import {
  CATEGORY_LIST,
  PLATFORM_META,
  PLATFORM_ORDER,
  type PlatformId,
  type PlatformStatus,
  type TechCategory,
} from '@shared/schema';

export type SortKey = 'recommended' | 'aiScore' | 'hotScore' | 'latest';

interface FilterBarProps {
  selectedPlatform: PlatformId | 'all';
  onSelectPlatform: (platform: PlatformId | 'all') => void;
  selectedCategory: TechCategory | 'all';
  onSelectCategory: (category: TechCategory | 'all') => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sortKey: SortKey;
  onSortChange: (sort: SortKey) => void;
  countsByPlatform: Record<string, number>;
  totalItems: number;
  statusByPlatform: Map<PlatformId, PlatformStatus>;
  bookmarkCount: number;
  onExportBookmarks: () => void;
  onlyKol: boolean;
  onToggleOnlyKol: () => void;
  kolPostCount: number;
}

export function FilterBar({
  selectedPlatform,
  onSelectPlatform,
  selectedCategory,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  sortKey,
  onSortChange,
  countsByPlatform,
  totalItems,
  statusByPlatform,
  bookmarkCount,
  onExportBookmarks,
  onlyKol,
  onToggleOnlyKol,
  kolPostCount,
}: FilterBarProps) {
  const platformTabs: Array<{ id: PlatformId | 'all'; label: string; count: number; accent: string }> = [
    { id: 'all', label: '全部频道', count: totalItems, accent: '#FF4D2E' },
    ...PLATFORM_ORDER.map((pid) => ({
      id: pid,
      label: PLATFORM_META[pid].shortLabel,
      count: countsByPlatform[pid] ?? 0,
      accent: PLATFORM_META[pid].accentHex,
    })),
  ];

  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-10">
      <div className="space-y-4">
        {/* Row 1: Platform Channel Switcher with Motion layoutId spring pill */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {platformTabs.map((tab) => {
            const active = selectedPlatform === tab.id;
            const status = tab.id !== 'all' ? statusByPlatform.get(tab.id) : undefined;
            const isUnconfigured = status?.status === 'unconfigured';

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectPlatform(tab.id)}
                className={`relative shrink-0 inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'text-[var(--ink-primary)]'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="platform-active-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-surface)] shadow-sm"
                  />
                )}
                <span className="relative z-10 flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: isUnconfigured ? 'var(--ink-muted)' : tab.accent,
                      opacity: isUnconfigured ? 0.45 : 1,
                    }}
                  />
                  <span>{tab.label}</span>
                  <span className="font-mono-tech text-[10px] text-[var(--ink-muted)]">
                    {isUnconfigured ? '待配' : tab.count}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Row 2: Tech Category Pills + Search + Sort */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-y border-[var(--hairline)] py-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSelectCategory('all')}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-[var(--ink-primary)] text-[var(--bg-canvas)]'
                  : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
              }`}
            >
              全部领域
            </button>
            {CATEGORY_LIST.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onSelectCategory(cat.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[var(--ink-primary)] text-[var(--bg-canvas)]'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Only KOL Voices quick toggle */}
            <button
              type="button"
              onClick={onToggleOnlyKol}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                onlyKol
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                  : 'border-[var(--hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>仅看大V</span>
              <span className="font-mono-tech text-[10px] opacity-80">{kolPostCount}</span>
            </button>

            {/* Search Box */}
            <div className="relative flex-1 sm:w-60 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="搜索标题、摘要、标签、作者..."
                className="w-full rounded-xl border border-[var(--hairline)] bg-[var(--bg-surface)] py-1.5 pl-8 pr-7 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[var(--accent)] transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="清空搜索"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Sort Select */}
            <label className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--ink-secondary)]">
              <ArrowDownUp className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
              <select
                value={sortKey}
                onChange={(e) => onSortChange(e.target.value as SortKey)}
                aria-label="排序方式"
                className="bg-transparent text-xs font-medium text-[var(--ink-primary)] outline-none cursor-pointer"
              >
                <option value="recommended" className="bg-[var(--bg-surface)]">
                  综合推荐
                </option>
                <option value="aiScore" className="bg-[var(--bg-surface)]">
                  AI 含金量
                </option>
                <option value="hotScore" className="bg-[var(--bg-surface)]">
                  跨平台热度
                </option>
                <option value="latest" className="bg-[var(--bg-surface)]">
                  最新发布
                </option>
              </select>
            </label>

            {bookmarkCount > 0 && (
              <button
                type="button"
                onClick={onExportBookmarks}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)] transition cursor-pointer"
                title="将收藏夹导出为 Markdown 文件"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">导出收藏</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
