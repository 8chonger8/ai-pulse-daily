import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  CalendarDays,
  CheckCircle2,
  Download,
  ListPlus,
  Trash2,
  User,
} from 'lucide-react';
import { PLATFORM_META } from '@shared/schema';
import type { SavedBookmark } from '@/hooks/useBookmarks';
import type { TodoItem, TodoPriority } from '@/hooks/useDailyTodos';
import { DailyTodoPanel } from './DailyTodoPanel';

interface RecentDayStat {
  date: string;
  shortLabel: string;
  total: number;
  completed: number;
}

interface PersonalWorkspacePageProps {
  activeDate: string;
  isToday: boolean;
  todos: TodoItem[];
  todayCompletedCount: number;
  todayTotalCount: number;
  yesterdayUnfinishedCount: number;
  recent7Days: RecentDayStat[];
  bookmarks: SavedBookmark[];
  focusMode: boolean;
  onSelectTodoDate: (date: string) => void;
  onGoPrevDay: () => void;
  onGoNextDay: () => void;
  onGoToday: () => void;
  onAddTodo: (text: string, priority: TodoPriority) => void;
  onToggleTodo: (id: string) => void;
  onUpdateTodoText: (id: string, nextText: string) => void;
  onRemoveTodo: (id: string) => void;
  onClearCompleted: () => void;
  onCarryOverYesterday: () => void;
  onRemoveBookmarkById: (id: string) => void;
  onExportBookmarks: () => void;
  onBackToRadar: () => void;
}

export function PersonalWorkspacePage({
  activeDate,
  isToday,
  todos,
  todayCompletedCount,
  todayTotalCount,
  yesterdayUnfinishedCount,
  recent7Days,
  bookmarks,
  focusMode,
  onSelectTodoDate,
  onGoPrevDay,
  onGoNextDay,
  onGoToday,
  onAddTodo,
  onToggleTodo,
  onUpdateTodoText,
  onRemoveTodo,
  onClearCompleted,
  onCarryOverYesterday,
  onRemoveBookmarkById,
  onExportBookmarks,
  onBackToRadar,
}: PersonalWorkspacePageProps) {
  const [convertedIds, setConvertedIds] = useState<Record<string, boolean>>({});

  const weekCompleted = useMemo(
    () => recent7Days.reduce((acc, d) => acc + d.completed, 0),
    [recent7Days]
  );
  const todayRate =
    todayTotalCount > 0 ? Math.round((todayCompletedCount / todayTotalCount) * 100) : 0;

  const handleTurnBookmarkIntoTodo = (bm: SavedBookmark) => {
    if (!isToday) onGoToday();
    onAddTodo(`精读：${bm.titleZh}`, 'normal');
    setConvertedIds((prev) => ({ ...prev, [bm.id]: true }));
  };

  return (
    <div className="pb-24">
      {/* Personal Workspace Masthead (Vercel Swiss Grid) */}
      <section className="relative border-b border-[var(--hairline)] bg-[var(--bg-canvas)] vercel-grid-bg">
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20"
          style={{
            background: 'linear-gradient(180deg, transparent 0%, var(--bg-canvas) 100%)',
          }}
        />

        <div className="relative z-10 mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onBackToRadar}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono-tech text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <ArrowLeft className="h-3 w-3" />
                  返回情报雷达
                </button>
                <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-full border border-[#0070f3]/30 bg-[#0070f3]/10 px-2.5 py-1 text-[11px] font-semibold text-[#0070f3]">
                  <User className="h-3 w-3" />
                  PERSONAL WORKSPACE
                </span>
              </div>

              <h1 className="mt-4 font-editorial text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--ink-primary)]">
                个人工作台 · 每日待办与收藏库
              </h1>
              <p className="mt-2 text-sm text-[var(--ink-secondary)]">
                专注管理每天的技术学习与工作任务，所有数据自动保存在本机浏览器中；也可将情报雷达收藏的文章一键转为今日待办。
              </p>
            </div>

            {/* 3 Personal Summary KPI Tiles */}
            <div className="grid grid-cols-3 gap-2.5 sm:min-w-[360px]">
              <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-3.5">
                <div className="font-mono-tech text-[10px] uppercase text-[var(--ink-muted)]">
                  今日完成率
                </div>
                <div className="mt-1 font-mono-tech text-2xl font-extrabold text-[#0070f3]">
                  {todayRate}%
                </div>
                <div className="mt-0.5 font-mono-tech text-[10.5px] text-[var(--ink-muted)]">
                  {todayCompletedCount}/{todayTotalCount} 任务
                </div>
              </div>

              <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-3.5">
                <div className="font-mono-tech text-[10px] uppercase text-[var(--ink-muted)]">
                  近 7 日已完成
                </div>
                <div className="mt-1 font-mono-tech text-2xl font-extrabold text-[var(--ink-primary)]">
                  {weekCompleted}
                </div>
                <div className="mt-0.5 font-mono-tech text-[10.5px] text-[#29bc9b]">
                  持续积累
                </div>
              </div>

              <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-3.5">
                <div className="font-mono-tech text-[10px] uppercase text-[var(--ink-muted)]">
                  已收藏情报
                </div>
                <div className="mt-1 font-mono-tech text-2xl font-extrabold text-[var(--ink-primary)]">
                  {bookmarks.length}
                </div>
                <div className="mt-0.5 font-mono-tech text-[10.5px] text-[var(--ink-muted)]">
                  支持导出 MD
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 01: Dedicated Daily To-Do List */}
      <DailyTodoPanel
        activeDate={activeDate}
        isToday={isToday}
        todos={todos}
        yesterdayUnfinishedCount={yesterdayUnfinishedCount}
        focusMode={focusMode}
        onGoPrevDay={onGoPrevDay}
        onGoNextDay={onGoNextDay}
        onGoToday={onGoToday}
        onAddTodo={onAddTodo}
        onToggleTodo={onToggleTodo}
        onUpdateTodoText={onUpdateTodoText}
        onRemoveTodo={onRemoveTodo}
        onClearCompleted={onClearCompleted}
        onCarryOverYesterday={onCarryOverYesterday}
      />

      {/* 02: 7-Day Daily Completion Tracker */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-8">
        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-[#0070f3]" />
              <h2 className="text-sm font-bold text-[var(--ink-primary)]">
                02 / 近 7 日待办打卡概览
              </h2>
            </div>
            <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
              点击任意日期切换查看当天清单
            </span>
          </div>

          <div className="grid grid-cols-7 gap-2">
            {recent7Days.map((day) => {
              const selected = day.date === activeDate;
              const pct = day.total > 0 ? Math.round((day.completed / day.total) * 100) : 0;
              const allDone = day.total > 0 && day.completed === day.total;

              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => onSelectTodoDate(day.date)}
                  className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                    selected
                      ? 'border-[#0070f3] bg-[#0070f3]/8 ring-1 ring-[#0070f3]/30'
                      : 'border-[var(--hairline)] bg-[var(--bg-subtle)]/50 hover:border-[var(--hairline-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono-tech text-[10.5px]">
                    <span
                      className={
                        selected
                          ? 'font-bold text-[#0070f3]'
                          : 'font-medium text-[var(--ink-secondary)]'
                      }
                    >
                      {day.shortLabel}
                    </span>
                    {allDone && <CheckCircle2 className="h-3 w-3 text-[#29bc9b]" />}
                  </div>
                  <div className="mt-2 font-mono-tech text-xs font-bold text-[var(--ink-primary)]">
                    {day.completed}/{day.total}
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: allDone ? '#29bc9b' : '#0070f3',
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 03: Personal Saved Intel Bookmarks Library */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-8">
        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] bg-[var(--bg-subtle)] px-5 py-4">
            <div>
              <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0070f3]">
                03 / SAVED INTEL LIBRARY
              </span>
              <h2 className="mt-0.5 text-base sm:text-lg font-bold text-[var(--ink-primary)]">
                我的收藏情报库 ({bookmarks.length})
              </h2>
            </div>

            {bookmarks.length > 0 && (
              <button
                type="button"
                onClick={onExportBookmarks}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-muted)] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                导出全部为 Markdown
              </button>
            )}
          </div>

          {bookmarks.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <Bookmark className="mx-auto h-7 w-7 text-[var(--ink-muted)]" />
              <p className="mt-3 text-sm font-medium text-[var(--ink-primary)]">
                还没有收藏任何技术情报
              </p>
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                在「情报雷达」中点击任意卡片的收藏按钮，即可沉淀到这里并一键转为今日待办
              </p>
              <button
                type="button"
                onClick={onBackToRadar}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#171717] dark:bg-[#ededed] px-3.5 py-2 text-xs font-semibold text-white dark:text-black cursor-pointer"
              >
                去情报雷达逛逛
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--hairline)]">
              {bookmarks.map((bm) => {
                const pMeta = PLATFORM_META[bm.platform];
                const converted = Boolean(convertedIds[bm.id]);
                return (
                  <div
                    key={bm.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between hover:bg-[var(--bg-subtle)]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 font-mono-tech text-[11px]">
                        <span className="rounded border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-semibold text-[var(--ink-primary)]">
                          {pMeta?.shortLabel ?? bm.platform}
                        </span>
                        <span className="text-[var(--ink-muted)]">
                          收藏于 {bm.savedAt.slice(0, 10)}
                        </span>
                      </div>
                      <a
                        href={bm.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-[var(--ink-primary)] hover:text-[#0070f3]"
                      >
                        <span className="line-clamp-1">{bm.titleZh}</span>
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                      </a>
                      <p className="mt-1 text-xs text-[var(--ink-secondary)] line-clamp-1">
                        {bm.summaryZh}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleTurnBookmarkIntoTodo(bm)}
                        disabled={converted}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                          converted
                            ? 'border-[#29bc9b]/40 bg-[#29bc9b]/10 text-[#29bc9b]'
                            : 'border-[var(--hairline-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[#0070f3] hover:text-[#0070f3]'
                        }`}
                      >
                        <ListPlus className="h-3.5 w-3.5" />
                        {converted ? '已加入待办' : '转为今日待办'}
                      </button>

                      <button
                        type="button"
                        onClick={() => onRemoveBookmarkById(bm.id)}
                        aria-label="移除收藏"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--hairline)] text-[var(--ink-muted)] hover:border-[#ee0000]/40 hover:text-[#ee0000] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
