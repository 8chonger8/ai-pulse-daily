import { Suspense, lazy, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  Bookmark,
  Calendar,
  Clock,
  Moon,
  Radar,
  Sparkles,
  Sun,
  User,
  Wand2,
  Wind,
} from 'lucide-react';
import type { ArchiveIndex, PlatformStatus } from '@shared/schema';
import { formatNextUpdateCountdown } from '@/utils/format';

const LottiePulseBadge = lazy(() => import('./visuals/LottiePulseBadge'));

export type ActivePage = 'radar' | 'studio' | 'personal';

interface HeaderProps {
  activePage: ActivePage;
  onSwitchPage: (page: ActivePage) => void;
  selectedDate: string | null;
  archive: ArchiveIndex | null;
  onSelectDate: (date: string) => void;
  platformStatuses: PlatformStatus[];
  onOpenStatusModal: () => void;
  bookmarkCount: number;
  onlyBookmarks: boolean;
  onToggleOnlyBookmarks: () => void;
  todoCompletedCount: number;
  todoTotalCount: number;
  isDark: boolean;
  onToggleTheme: () => void;
  focusMode: boolean;
  onToggleFocusMode: () => void;
}

export function Header({
  activePage,
  onSwitchPage,
  selectedDate,
  archive,
  onSelectDate,
  platformStatuses,
  onOpenStatusModal,
  bookmarkCount,
  onlyBookmarks,
  onToggleOnlyBookmarks,
  todoCompletedCount,
  todoTotalCount,
  isDark,
  onToggleTheme,
  focusMode,
  onToggleFocusMode,
}: HeaderProps) {
  const [countdown, setCountdown] = useState(formatNextUpdateCountdown);

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown(formatNextUpdateCountdown());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const okCount = platformStatuses.filter(
    (s) => s.status === 'ok' || s.status === 'partial' || s.status === 'demo'
  ).length;
  const totalCount = platformStatuses.length || 8;

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--hairline)] bg-[var(--bg-canvas)]/94 backdrop-blur-md">
      {/* Signature Vercel 3px Multi-Color Spectrum Rail */}
      <div className="vercel-spectrum-bar h-[3px] w-full" />

      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 sm:gap-3 px-4 sm:px-6 lg:px-8">
        {/* Left: Brand Lockup + Primary 2-Page Segmented Nav */}
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={() => onSwitchPage('radar')}
            className="flex items-center gap-2 min-w-0 cursor-pointer"
          >
            <Suspense
              fallback={<span className="h-2.5 w-2.5 rounded-full bg-[#0070f3]" />}
            >
              <LottiePulseBadge disabled={focusMode} />
            </Suspense>
            <span className="text-base leading-none text-[var(--ink-primary)]">▲</span>
            <span className="text-sm font-extrabold tracking-tight text-[var(--ink-primary)]">
              AI PULSE
            </span>
          </button>

          {/* 2-Page Navigation Switcher: 情报雷达 | 个人空间 */}
          <nav
            aria-label="主界面导航"
            className="inline-flex items-center rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] p-0.5"
          >
            <button
              type="button"
              onClick={() => onSwitchPage('radar')}
              className={`relative rounded-md px-2.5 sm:px-3 py-1 text-xs font-semibold cursor-pointer ${
                activePage === 'radar'
                  ? 'text-white dark:text-black'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {activePage === 'radar' && (
                <motion.span
                  layoutId="main-nav-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-md bg-[#171717] dark:bg-[#ededed]"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                <Radar className="h-3.5 w-3.5" />
                <span>情报雷达</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSwitchPage('studio')}
              className={`relative rounded-md px-2.5 sm:px-3 py-1 text-xs font-semibold cursor-pointer ${
                activePage === 'studio'
                  ? 'text-white dark:text-black'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {activePage === 'studio' && (
                <motion.span
                  layoutId="main-nav-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-md bg-[#171717] dark:bg-[#ededed]"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                <Wand2 className="h-3.5 w-3.5" />
                <span>爆款二创</span>
                <span className="h-1.5 w-1.5 rounded-full bg-[#ff0080]" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSwitchPage('personal')}
              className={`relative rounded-md px-2.5 sm:px-3 py-1 text-xs font-semibold cursor-pointer ${
                activePage === 'personal'
                  ? 'text-white dark:text-black'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              {activePage === 'personal' && (
                <motion.span
                  layoutId="main-nav-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-md bg-[#171717] dark:bg-[#ededed]"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                <User className="h-3.5 w-3.5" />
                <span>个人空间</span>
                <span
                  className={`font-mono-tech rounded px-1 py-0.2 text-[10px] ${
                    activePage === 'personal'
                      ? 'bg-white/20 text-white dark:bg-black/15 dark:text-black'
                      : 'bg-[#0070f3]/12 text-[#0070f3]'
                  }`}
                >
                  {todoCompletedCount}/{todoTotalCount}
                </span>
              </span>
            </button>
          </nav>
        </div>

        {/* Center Telemetry (Desktop): Archive + Live 1h Countdown */}
        <div className="hidden lg:flex items-center gap-2">
          {activePage === 'radar' && archive && archive.entries.length > 0 && (
            <label className="inline-flex items-center gap-1.5 rounded-md border border-[var(--hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs text-[var(--ink-secondary)]">
              <Calendar className="h-3.5 w-3.5 text-[var(--ink-primary)]" />
              <select
                value={selectedDate ?? archive.latestDate}
                onChange={(e) => onSelectDate(e.target.value)}
                aria-label="选择历史日期快照"
                className="font-mono-tech bg-transparent text-xs font-medium text-[var(--ink-primary)] outline-none cursor-pointer"
              >
                {archive.entries.map((entry) => (
                  <option
                    key={entry.date}
                    value={entry.date}
                    className="bg-[var(--bg-surface)] text-[var(--ink-primary)]"
                  >
                    {entry.date} ({entry.itemCount}条)
                  </option>
                ))}
              </select>
            </label>
          )}

          <div
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono-tech text-[11px] text-[var(--ink-secondary)]"
            title="GitHub Actions 每整点自动同步一次最新 X / Reddit / GitHub Top 100 & 1h 增速 Top 50"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#29bc9b]" />
            <Clock className="h-3 w-3 text-[var(--ink-muted)]" />
            <span>每小时刷新 · {countdown}</span>
          </div>
        </div>

        {/* Right Utility Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenStatusModal}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
            title="查看 8 大平台数据源实时采集监控"
          >
            <Activity className="h-3.5 w-3.5 text-[#29bc9b]" />
            <span className="font-mono-tech text-[11px]">
              {okCount}/{totalCount}
            </span>
          </button>

          {activePage === 'radar' && (
            <button
              type="button"
              onClick={onToggleOnlyBookmarks}
              className={`hidden sm:inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs cursor-pointer ${
                onlyBookmarks
                  ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--bg-canvas)]'
                  : 'border-[var(--hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)]'
              }`}
              title="在信息流中筛选收藏"
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span className="font-mono-tech text-[11px]">{bookmarkCount}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleFocusMode}
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs cursor-pointer ${
              focusMode
                ? 'border-[#0070f3] bg-[#0070f3]/10 text-[#0070f3]'
                : 'border-[var(--hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)]'
            }`}
            title={focusMode ? '当前为静谧模式，点击恢复全部动画 UI 效果' : '点击切换静谧阅读模式'}
          >
            {focusMode ? <Wind className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
            <span className="hidden xl:inline">{focusMode ? '静谧模式' : '动效全开'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="切换明暗主题"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
