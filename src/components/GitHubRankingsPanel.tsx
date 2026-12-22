import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Search,
  Sparkles,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import type { GitHubRankings } from '@shared/schema';
import { formatCompactCount } from '@/utils/format';

interface GitHubRankingsPanelProps {
  rankings?: GitHubRankings;
}

export function GitHubRankingsPanel({ rankings }: GitHubRankingsPanelProps) {
  const [activeTab, setActiveTab] = useState<'hourly50' | 'top100'>('hourly50');
  const [onlyAi, setOnlyAi] = useState(false);
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState(false);

  const hourlyFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rankings?.hourlyVelocityTop50 ?? []).filter((r) => {
      if (onlyAi && !r.isAiRelated) return false;
      if (!q) return true;
      return `${r.fullName} ${r.description} ${r.language}`.toLowerCase().includes(q);
    });
  }, [rankings, onlyAi, search]);

  const top100Filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rankings?.top100 ?? []).filter((r) => {
      if (onlyAi && !r.isAiRelated) return false;
      if (!q) return true;
      return `${r.fullName} ${r.description} ${r.language} ${r.topics.join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [rankings, onlyAi, search]);

  if (!rankings || (rankings.hourlyVelocityTop50.length === 0 && rankings.top100.length === 0)) {
    return null;
  }

  const visibleHourly = expanded ? hourlyFiltered : hourlyFiltered.slice(0, 12);
  const visibleTop100 = expanded ? top100Filtered : top100Filtered.slice(0, 12);
  const totalInCurrent = activeTab === 'hourly50' ? hourlyFiltered.length : top100Filtered.length;

  return (
    <section
      id="section-github-rankings"
      className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-10"
    >
      <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] overflow-hidden">
        {/* Top Bar */}
        <div className="flex flex-col gap-3 border-b border-[var(--hairline)] bg-[var(--bg-subtle)] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0070f3]">
                01 / GITHUB RANKINGS ENGINE
              </span>
              <span className="font-mono-tech rounded border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] text-[var(--ink-secondary)]">
                追踪池 {rankings.trackedPoolSize} 仓库 ·{' '}
                {rankings.measuredBaselineReady ? '实测 1h 快照差分' : '首次冷启动均速估算'}
              </span>
            </div>
            <h2 className="mt-1 text-lg sm:text-xl font-bold tracking-tight text-[var(--ink-primary)]">
              GitHub 过去 1 小时增速 Top 50 &amp; 全站星标 Top 100
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Motion layoutId Tab Switcher */}
            <div className="inline-flex rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-surface)] p-0.5">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('hourly50');
                  setExpanded(false);
                }}
                className={`relative rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  activeTab === 'hourly50'
                    ? 'text-white dark:text-black'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {activeTab === 'hourly50' && (
                  <motion.span
                    layoutId="gh-ranking-tab"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-md bg-[#171717] dark:bg-[#ededed]"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  <TrendingUp className="h-3.5 w-3.5" />
                  1h 增速 Top {rankings.hourlyVelocityTop50.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('top100');
                  setExpanded(false);
                }}
                className={`relative rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  activeTab === 'top100'
                    ? 'text-white dark:text-black'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {activeTab === 'top100' && (
                  <motion.span
                    layoutId="gh-ranking-tab"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-md bg-[#171717] dark:bg-[#ededed]"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  <Trophy className="h-3.5 w-3.5" />
                  全站星标 Top {rankings.top100.length}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setOnlyAi((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                onlyAi
                  ? 'border-[#0070f3] bg-[#0070f3]/10 text-[#0070f3]'
                  : 'border-[var(--hairline-strong)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              仅看 AI 项目
            </button>

            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="筛选仓库 / 语言..."
                className="w-40 sm:w-48 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-surface)] py-1.5 pl-8 pr-3 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[#0070f3]"
              />
            </div>
          </div>
        </div>

        {/* Precision Swiss Monochrome Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--hairline)] bg-[var(--bg-subtle)]/60 font-mono-tech text-[11px] uppercase text-[var(--ink-muted)]">
                <th className="py-2.5 pl-5 pr-2 w-14">Rank</th>
                <th className="py-2.5 px-3">Repository</th>
                <th className="py-2.5 px-3 hidden md:table-cell w-28">Lang</th>
                {activeTab === 'hourly50' ? (
                  <>
                    <th className="py-2.5 px-3 hidden lg:table-cell w-28">Trend</th>
                    <th className="py-2.5 px-3 text-right w-36">1h Velocity</th>
                    <th className="py-2.5 pl-3 pr-5 text-right w-28">Total Stars</th>
                  </>
                ) : (
                  <>
                    <th className="py-2.5 px-3 text-right w-32">Total Stars</th>
                    <th className="py-2.5 pl-3 pr-5 text-right w-28">Forks</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--hairline)]">
              {activeTab === 'hourly50'
                ? visibleHourly.map((r) => (
                    <tr
                      key={r.fullName}
                      className="group hover:bg-[var(--bg-subtle)] transition-colors"
                    >
                      <td className="py-3 pl-5 pr-2 font-mono-tech text-xs font-semibold text-[var(--ink-muted)]">
                        #{String(r.rank).padStart(2, '0')}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <a
                            href={r.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs sm:text-[13px] font-semibold text-[var(--ink-primary)] group-hover:text-[#0070f3] transition-colors"
                          >
                            <span>{r.fullName}</span>
                            <ArrowUpRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                          </a>
                          {r.isAiRelated && (
                            <span className="rounded border border-[#0070f3]/30 bg-[#0070f3]/10 px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold text-[#0070f3]">
                              AI
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--ink-secondary)] line-clamp-1">
                          {r.description}
                        </p>
                      </td>
                      <td className="py-3 px-3 hidden md:table-cell font-mono-tech text-xs text-[var(--ink-secondary)]">
                        {r.language}
                      </td>
                      <td className="py-3 px-3 hidden lg:table-cell">
                        <div className="flex h-5 items-end gap-0.5">
                          {(r.sparkline.length > 0 ? r.sparkline : [25, 40, 58, 72, 88, 100]).map(
                            (v, i) => (
                              <span
                                key={i}
                                className="w-1.5 rounded-t bg-[#0070f3]/80"
                                style={{ height: `${Math.max(18, Math.min(100, v))}%` }}
                              />
                            )
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tech">
                        <div className="text-xs sm:text-[13px] font-bold text-[#0070f3]">
                          +{r.starsPerHour} ★/hr
                        </div>
                        <div className="text-[10px] text-[var(--ink-muted)]">
                          {r.velocitySource === 'measured-1h'
                            ? '实测 1h 增量'
                            : r.velocitySource === 'trending-avg'
                              ? `今日 +${formatCompactCount(r.starsToday ?? 0)}`
                              : '新仓高速飙升'}
                        </div>
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right font-mono-tech text-xs font-semibold text-[var(--ink-primary)]">
                        ★ {formatCompactCount(r.stars)}
                      </td>
                    </tr>
                  ))
                : visibleTop100.map((r) => (
                    <tr
                      key={r.fullName}
                      className="group hover:bg-[var(--bg-subtle)] transition-colors"
                    >
                      <td className="py-3 pl-5 pr-2 font-mono-tech text-xs font-semibold text-[var(--ink-muted)]">
                        #{String(r.rank).padStart(2, '0')}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <a
                            href={r.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs sm:text-[13px] font-semibold text-[var(--ink-primary)] group-hover:text-[#0070f3] transition-colors"
                          >
                            <span>{r.fullName}</span>
                            <ArrowUpRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 transition-opacity" />
                          </a>
                          {r.isAiRelated && (
                            <span className="rounded border border-[#0070f3]/30 bg-[#0070f3]/10 px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold text-[#0070f3]">
                              AI
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--ink-secondary)] line-clamp-1">
                          {r.description}
                        </p>
                      </td>
                      <td className="py-3 px-3 hidden md:table-cell font-mono-tech text-xs text-[var(--ink-secondary)]">
                        {r.language}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tech text-xs sm:text-[13px] font-bold text-[var(--ink-primary)]">
                        ★ {formatCompactCount(r.stars)}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right font-mono-tech text-xs text-[var(--ink-secondary)]">
                        {formatCompactCount(r.forks)}
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>

        {/* Expand / Collapse Footer */}
        {totalInCurrent > 12 && (
          <div className="border-t border-[var(--hairline)] bg-[var(--bg-subtle)]/50 px-5 py-3 text-center">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-4 py-1.5 font-mono-tech text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-muted)] transition cursor-pointer"
            >
              {expanded ? (
                <>
                  收起榜单
                  <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  展开查看完整 {totalInCurrent} 个项目
                  <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
