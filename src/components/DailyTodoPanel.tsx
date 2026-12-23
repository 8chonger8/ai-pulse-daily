import { useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CornerDownLeft,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { TodoHistoryDay, TodoItem, TodoPriority } from '@/hooks/useDailyTodos';

interface DailyTodoPanelProps {
  activeDate: string;
  isToday: boolean;
  todos: TodoItem[];
  yesterdayUnfinishedCount: number;
  allHistoryDays?: TodoHistoryDay[];
  focusMode: boolean;
  onSelectDate?: (date: string) => void;
  onGoPrevDay: () => void;
  onGoNextDay: () => void;
  onGoToday: () => void;
  onAddTodo: (text: string, priority: TodoPriority, targetDate?: string) => void;
  onToggleTodo: (id: string) => void;
  onUpdateTodoText: (id: string, nextText: string) => void;
  onRemoveTodo: (id: string) => void;
  onClearCompleted: () => void;
  onCarryOverYesterday: () => void;
}

type TodoFilter = 'all' | 'active' | 'completed';

const PRIORITY_META: Record<
  TodoPriority,
  { label: string; dotClass: string; pillClass: string }
> = {
  high: {
    label: '重要',
    dotClass: 'bg-[#ff0080]',
    pillClass: 'border-[#ff0080]/30 bg-[#ff0080]/10 text-[#ff0080]',
  },
  normal: {
    label: '常规',
    dotClass: 'bg-[#0070f3]',
    pillClass: 'border-[#0070f3]/30 bg-[#0070f3]/10 text-[#0070f3]',
  },
  low: {
    label: '随时',
    dotClass: 'bg-[var(--ink-muted)]',
    pillClass: 'border-[var(--hairline-strong)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]',
  },
};

export function DailyTodoPanel({
  activeDate,
  isToday,
  todos,
  yesterdayUnfinishedCount,
  allHistoryDays = [],
  focusMode,
  onSelectDate,
  onGoPrevDay,
  onGoNextDay,
  onGoToday,
  onAddTodo,
  onToggleTodo,
  onUpdateTodoText,
  onRemoveTodo,
  onClearCompleted,
  onCarryOverYesterday,
}: DailyTodoPanelProps) {
  const [draft, setDraft] = useState('');
  const [priority, setPriority] = useState<TodoPriority>('normal');
  const [filter, setFilter] = useState<TodoFilter>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

  const completedCount = useMemo(
    () => todos.filter((t) => t.completed).length,
    [todos]
  );
  const pendingCount = todos.length - completedCount;
  const progressPct =
    todos.length > 0 ? Math.round((completedCount / todos.length) * 100) : 0;

  const visibleTodos = useMemo(() => {
    const filtered = todos.filter((t) => {
      if (filter === 'active') return !t.completed;
      if (filter === 'completed') return t.completed;
      return true;
    });
    // Sort unfinished first, then by priority (high -> normal -> low), then newest
    const pWeight: Record<TodoPriority, number> = { high: 0, normal: 1, low: 2 };
    return [...filtered].sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (pWeight[a.priority] !== pWeight[b.priority]) {
        return pWeight[a.priority] - pWeight[b.priority];
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [todos, filter]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onAddTodo(draft, priority);
    setDraft('');
  };

  const startEdit = (item: TodoItem) => {
    setEditingId(item.id);
    setEditingText(item.text);
  };

  const commitEdit = () => {
    if (editingId && editingText.trim()) {
      onUpdateTodoText(editingId, editingText);
    }
    setEditingId(null);
    setEditingText('');
  };

  return (
    <section
      id="section-daily-todo"
      className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-8"
    >
      <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] overflow-hidden">
        {/* Header Bar */}
        <div className="flex flex-col gap-3 border-b border-[var(--hairline)] bg-[var(--bg-subtle)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0070f3]">
                01 / DAILY FOCUS &amp; TO-DO
              </span>
              {todos.length > 0 && progressPct === 100 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#29bc9b]/15 px-2 py-0.5 font-mono-tech text-[10px] font-semibold text-[#29bc9b]">
                  <CheckCircle2 className="h-3 w-3" />
                  今日全部达成
                </span>
              )}
            </div>
            <h2 className="mt-0.5 text-lg sm:text-xl font-bold tracking-tight text-[var(--ink-primary)]">
              每日待办清单
            </h2>
          </div>

          {/* Date Switcher & Progress */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-surface)] p-0.5 font-mono-tech text-xs">
              <button
                type="button"
                onClick={onGoPrevDay}
                aria-label="查看前一天待办"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="inline-flex items-center gap-1.5 px-2.5 font-semibold text-[var(--ink-primary)]">
                <Calendar className="h-3.5 w-3.5 text-[#0070f3]" />
                {activeDate}
                {isToday && (
                  <span className="rounded bg-[#0070f3]/12 px-1.5 py-0.5 text-[10px] text-[#0070f3]">
                    今天
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={onGoNextDay}
                aria-label="查看后一天待办"
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {!isToday && (
              <button
                type="button"
                onClick={onGoToday}
                className="rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono-tech text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-muted)] cursor-pointer"
              >
                回到今天
              </button>
            )}

            <div className="flex items-center gap-2 rounded-lg border border-[var(--hairline)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono-tech text-xs">
              <span className="text-[var(--ink-muted)]">完成进度</span>
              <span className="font-bold text-[var(--ink-primary)]">
                {completedCount}/{todos.length}
              </span>
              <span className="text-[#0070f3] font-semibold">{progressPct}%</span>
            </div>
          </div>
        </div>

        {/* Hairline Animated Progress Bar */}
        <div className="h-[3px] w-full bg-[var(--bg-muted)]">
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${progressPct}%`,
              background:
                progressPct === 100
                  ? '#29bc9b'
                  : 'linear-gradient(90deg, #007cf0 0%, #00dfd8 100%)',
            }}
          />
        </div>

        <div className="p-5 space-y-4">
          {/* Quick Add Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 sm:flex-row">
            <div className="relative flex-1">
              <Plus className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={`记录 ${isToday ? '今天' : activeDate} 要完成的任务（按 Enter 快速添加）...`}
                aria-label="输入每日待办任务"
                className="w-full rounded-xl border border-[var(--hairline-strong)] bg-[var(--bg-canvas)] py-2.5 pl-10 pr-4 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[#0070f3]"
              />
            </div>

            <div className="flex items-center gap-2">
              {/* Priority Selector */}
              <div className="inline-flex items-center rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)] p-1">
                {(['high', 'normal', 'low'] as TodoPriority[]).map((p) => {
                  const active = priority === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriority(p)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer ${
                        active
                          ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs border border-[var(--hairline-strong)]'
                          : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${PRIORITY_META[p].dotClass}`} />
                      {PRIORITY_META[p].label}
                    </button>
                  );
                })}
              </div>

              <button
                type="submit"
                disabled={!draft.trim()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#171717] dark:bg-[#ededed] px-4 py-2.5 text-xs font-semibold text-white dark:text-black hover:opacity-90 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>添加任务</span>
              </button>
            </div>
          </form>

          {/* Filter & Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `全部 (${todos.length})` },
                  { id: 'active', label: `待完成 (${pendingCount})` },
                  { id: 'completed', label: `已完成 (${completedCount})` },
                ] as Array<{ id: TodoFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-md px-2.5 py-1 font-mono-tech text-[11px] font-medium cursor-pointer ${
                    filter === tab.id
                      ? 'bg-[#171717] text-white dark:bg-[#ededed] dark:text-black'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {yesterdayUnfinishedCount > 0 && (
                <button
                  type="button"
                  onClick={onCarryOverYesterday}
                  className="inline-flex items-center gap-1 rounded-md border border-[#0070f3]/35 bg-[#0070f3]/10 px-2.5 py-1 font-mono-tech text-[11px] font-medium text-[#0070f3] hover:opacity-90 cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  顺延昨日未完 ({yesterdayUnfinishedCount})
                </button>
              )}
              {completedCount > 0 && (
                <button
                  type="button"
                  onClick={onClearCompleted}
                  className="font-mono-tech text-[11px] text-[var(--ink-muted)] hover:text-[#ee0000] cursor-pointer"
                >
                  清除已完成
                </button>
              )}
            </div>
          </div>

          {/* Todo List Items */}
          {visibleTodos.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--hairline-strong)] bg-[var(--bg-subtle)]/50 px-4 py-8 text-center">
              <p className="text-sm font-medium text-[var(--ink-primary)]">
                {todos.length === 0
                  ? `${isToday ? '今天' : activeDate}还没有记录待办任务`
                  : filter === 'active'
                    ? '当前没有待完成任务，干得漂亮！'
                    : '暂无已完成的任务'}
              </p>
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                在上方输入你的计划并按回车添加，任务自动双写至浏览器 localStorage + IndexedDB，开启上方「私人云端同步」后换设备也永不丢失
              </p>
              {todos.length === 0 && allHistoryDays.length > 0 && onSelectDate && (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                  <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                    其他有记录的日期：
                  </span>
                  {allHistoryDays
                    .filter((d) => d.date !== activeDate)
                    .slice(0, 5)
                    .map((d) => (
                      <button
                        key={d.date}
                        type="button"
                        onClick={() => onSelectDate(d.date)}
                        className="font-mono-tech rounded-full border border-[#0070f3]/35 bg-[#0070f3]/8 px-2.5 py-1 text-[11px] font-medium text-[#0070f3] hover:bg-[#0070f3]/15 cursor-pointer"
                      >
                        {d.date} ({d.completed}/{d.total})
                      </button>
                    ))}
                </div>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-[var(--hairline)] rounded-xl border border-[var(--hairline)] overflow-hidden">
              <AnimatePresence initial={false}>
                {visibleTodos.map((item) => {
                  const isEditing = editingId === item.id;
                  const pMeta = PRIORITY_META[item.priority];

                  return (
                    <motion.li
                      key={item.id}
                      layout={!focusMode}
                      initial={focusMode ? false : { opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={focusMode ? undefined : { opacity: 0, height: 0 }}
                      transition={{ duration: 0.18 }}
                      className={`group flex items-center gap-3 px-4 py-3 bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] ${
                        item.completed ? 'opacity-65' : ''
                      }`}
                    >
                      {/* Checkbox Button */}
                      <button
                        type="button"
                        onClick={() => onToggleTodo(item.id)}
                        aria-label={item.completed ? `取消完成 ${item.text}` : `标记完成 ${item.text}`}
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border cursor-pointer ${
                          item.completed
                            ? 'border-[#0070f3] bg-[#0070f3] text-white'
                            : 'border-[var(--hairline-strong)] bg-[var(--bg-canvas)] hover:border-[#0070f3]'
                        }`}
                      >
                        {item.completed && <Check className="h-3.5 w-3.5 stroke-[2.75]" />}
                      </button>

                      {/* Task Text or Inline Editor */}
                      <div className="min-w-0 flex-1">
                        {isEditing ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              autoFocus
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitEdit();
                                if (e.key === 'Escape') {
                                  setEditingId(null);
                                  setEditingText('');
                                }
                              }}
                              onBlur={commitEdit}
                              className="w-full rounded-md border border-[#0070f3] bg-[var(--bg-canvas)] px-2.5 py-1 text-sm text-[var(--ink-primary)] outline-none"
                            />
                            <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-[#0070f3]" />
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              onDoubleClick={() => startEdit(item)}
                              onClick={() => onToggleTodo(item.id)}
                              className={`text-sm cursor-pointer select-none ${
                                item.completed
                                  ? 'line-through text-[var(--ink-muted)]'
                                  : 'font-medium text-[var(--ink-primary)]'
                              }`}
                            >
                              {item.text}
                            </span>
                            <span
                              className={`rounded border px-1.5 py-0.5 font-mono-tech text-[10px] ${pMeta.pillClass}`}
                            >
                              {pMeta.label}
                            </span>
                            {item.completed && (
                              <span className="font-mono-tech text-[10px] text-[#29bc9b]">
                                已完成
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Row Actions */}
                      <div className="flex items-center gap-1 opacity-70 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                        {!isEditing && (
                          <button
                            type="button"
                            onClick={() => startEdit(item)}
                            aria-label="编辑任务"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemoveTodo(item.id)}
                          aria-label="删除任务"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[#ee0000]/10 hover:text-[#ee0000] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
