import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  CalendarDays,
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  ExternalLink,
  History,
  ListPlus,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { PLATFORM_META } from '@shared/schema';
import type { SavedBookmark } from '@/hooks/useBookmarks';
import type {
  CloudSyncState,
  TodoHistoryDay,
  TodoItem,
  TodoPriority,
} from '@/hooks/useDailyTodos';
import type { GistSyncConfig } from '@/utils/todoSync';
import { DailyTodoPanel } from './DailyTodoPanel';

interface RecentDayStat {
  date: string;
  shortLabel: string;
  total: number;
  completed: number;
}

interface PersonalWorkspacePageProps {
  today: string;
  activeDate: string;
  isToday: boolean;
  todos: TodoItem[];
  todayCompletedCount: number;
  todayTotalCount: number;
  yesterdayUnfinishedCount: number;
  recent7Days: RecentDayStat[];
  allHistoryDays: TodoHistoryDay[];
  totalHistoricalTodos: number;
  recoveredFromBackup: boolean;
  cloudConfig: GistSyncConfig;
  cloudState: CloudSyncState;
  cloudMessage: string;
  bookmarks: SavedBookmark[];
  focusMode: boolean;
  onSelectTodoDate: (date: string) => void;
  onGoPrevDay: () => void;
  onGoNextDay: () => void;
  onGoToday: () => void;
  onAddTodo: (text: string, priority: TodoPriority, targetDate?: string) => void;
  onToggleTodo: (id: string, targetDate?: string) => void;
  onUpdateTodoText: (id: string, nextText: string, targetDate?: string) => void;
  onRemoveTodo: (id: string, targetDate?: string) => void;
  onClearCompleted: () => void;
  onCarryOverYesterday: () => void;
  onExportTodosJson: () => string;
  onImportTodosJson: (raw: string) => { ok: boolean; importedTotal: number; error?: string };
  onConnectAndSyncCloud: (
    token: string,
    autoSync?: boolean
  ) => Promise<{ ok: boolean; message: string }>;
  onRemoveBookmarkById: (id: string) => void;
  onExportBookmarks: () => void;
  onBackToRadar: () => void;
}

export function PersonalWorkspacePage({
  today,
  activeDate,
  isToday,
  todos,
  todayCompletedCount,
  todayTotalCount,
  yesterdayUnfinishedCount,
  recent7Days,
  allHistoryDays,
  totalHistoricalTodos,
  recoveredFromBackup,
  cloudConfig,
  cloudState,
  cloudMessage,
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
  onExportTodosJson,
  onImportTodosJson,
  onConnectAndSyncCloud,
  onRemoveBookmarkById,
  onExportBookmarks,
  onBackToRadar,
}: PersonalWorkspacePageProps) {
  const [convertedIds, setConvertedIds] = useState<Record<string, boolean>>({});
  const [syncPanelOpen, setSyncPanelOpen] = useState(false);
  const [tokenDraft, setTokenDraft] = useState(cloudConfig.token);
  const [backupNotice, setBackupNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [historySearch, setHistorySearch] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const weekCompleted = useMemo(
    () => recent7Days.reduce((acc, d) => acc + d.completed, 0),
    [recent7Days]
  );
  const todayRate =
    todayTotalCount > 0 ? Math.round((todayCompletedCount / todayTotalCount) * 100) : 0;

  const filteredHistoryDays = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return allHistoryDays;
    return allHistoryDays
      .map((day) => ({
        ...day,
        todos: day.todos.filter(
          (t) => t.text.toLowerCase().includes(q) || day.date.includes(q)
        ),
      }))
      .filter((day) => day.todos.length > 0);
  }, [allHistoryDays, historySearch]);

  const handleTurnBookmarkIntoTodo = (bm: SavedBookmark) => {
    onAddTodo(`精读：${bm.titleZh}`, 'normal', today);
    if (!isToday) onGoToday();
    setConvertedIds((prev) => ({ ...prev, [bm.id]: true }));
  };

  const handleDownloadTodosBackup = () => {
    const json = onExportTodosJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ai-pulse-todos-backup-${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupNotice({
      kind: 'ok',
      text: `已导出全部 ${totalHistoricalTodos} 条待办记录到本地 JSON 备份文件`,
    });
  };

  const handleImportFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const res = onImportTodosJson(text);
      if (res.ok) {
        setBackupNotice({
          kind: 'ok',
          text: `成功导入并合并 ${res.importedTotal} 条历史待办（已自动保留现有记录）`,
        });
      } else {
        setBackupNotice({ kind: 'err', text: res.error || '导入失败' });
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleSaveCloudSync = async () => {
    const res = await onConnectAndSyncCloud(tokenDraft, true);
    setBackupNotice({ kind: res.ok ? 'ok' : 'err', text: res.message });
    if (res.ok && tokenDraft.trim()) {
      setSyncPanelOpen(false);
    }
  };

  const handleManualSyncNow = async () => {
    if (!cloudConfig.token) {
      setSyncPanelOpen(true);
      return;
    }
    const res = await onConnectAndSyncCloud(cloudConfig.token, true);
    setBackupNotice({ kind: res.ok ? 'ok' : 'err', text: res.message });
  };

  const handleDisconnectCloud = async () => {
    setTokenDraft('');
    const res = await onConnectAndSyncCloud('', false);
    setBackupNotice({ kind: 'ok', text: res.message });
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
              <div className="flex flex-wrap items-center gap-2">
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
                本地采用 <strong>localStorage + IndexedDB 双写防丢 + 多标签实时同步</strong>；如需换电脑/清缓存永不丢失，可一键开启「GitHub 私人云端同步」（仅本人可见）。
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
                  累计 {totalHistoricalTodos} 条记录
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

          {/* Storage Shield & Private Cloud Sync Action Strip */}
          <div className="mt-6 rounded-xl border border-[var(--hairline-strong)] bg-[var(--bg-surface)] p-3.5 sm:px-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {cloudConfig.token ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#29bc9b]/40 bg-[#29bc9b]/12 px-2.5 py-1 font-mono-tech text-[11px] font-semibold text-[#18987b] dark:text-[#29bc9b]">
                    <Cloud className="h-3.5 w-3.5" />
                    {cloudState === 'syncing'
                      ? '私人云端同步中...'
                      : cloudState === 'error'
                        ? '云端同步异常'
                        : '私人云端已开启 (Secret Gist)'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] px-2.5 py-1 font-mono-tech text-[11px] font-medium text-[var(--ink-secondary)]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#0070f3]" />
                    本机双引擎防丢（localStorage + IndexedDB）
                  </span>
                )}

                {recoveredFromBackup && (
                  <span className="rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    已自动从 IndexedDB 恢复待办记录
                  </span>
                )}

                {cloudMessage && (
                  <span className="text-[11px] text-[var(--ink-muted)]">{cloudMessage}</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {cloudConfig.token && (
                  <button
                    type="button"
                    onClick={handleManualSyncNow}
                    disabled={cloudState === 'syncing'}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-muted)] cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${cloudState === 'syncing' ? 'animate-spin' : ''}`}
                    />
                    立即同步
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSyncPanelOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                    cloudConfig.token
                      ? 'border-[var(--hairline-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]'
                      : 'border-[#0070f3]/40 bg-[#0070f3]/10 text-[#0070f3] hover:bg-[#0070f3]/16'
                  }`}
                >
                  <Lock className="h-3.5 w-3.5" />
                  {cloudConfig.token ? '云端同步设置' : '开启私人云端同步（防清缓存丢失）'}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadTodosBackup}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  导出 JSON
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  导入恢复
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportFileChange}
                  className="hidden"
                />
              </div>
            </div>

            {backupNotice && (
              <div
                className={`mt-2.5 rounded-lg border px-3 py-2 text-xs ${
                  backupNotice.kind === 'ok'
                    ? 'border-[#29bc9b]/35 bg-[#29bc9b]/10 text-[#147a63] dark:text-[#29bc9b]'
                    : 'border-red-500/35 bg-red-500/10 text-red-600 dark:text-red-400'
                }`}
              >
                {backupNotice.text}
              </div>
            )}

            {/* Collapsible GitHub Private Gist Sync Drawer */}
            {syncPanelOpen && (
              <div className="mt-3.5 border-t border-[var(--hairline)] pt-3.5 space-y-3">
                <div className="flex flex-col gap-1 text-xs text-[var(--ink-secondary)]">
                  <div className="font-semibold text-[var(--ink-primary)] flex items-center gap-1.5">
                    <Cloud className="h-3.5 w-3.5 text-[#0070f3]" />
                    GitHub 私人 Secret Gist 云端同步（免费 · 跨电脑/清缓存永不丢失 · 朋友绝对不可见）
                  </div>
                  <p>
                    1. 点击右侧链接创建一个<strong>仅勾选 <code className="font-mono-tech">gist</code> 权限</strong>的 Token（无需仓库读写权限），粘贴到下方并点「连接并双向同步」。
                  </p>
                  <p>
                    2. 你的待办会实时备份到自己账号下的 <strong>私密 Secret Gist</strong>；Token 仅存放在你当前浏览器中，其他打开网页的朋友完全看不到你的任务。
                  </p>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="password"
                    value={tokenDraft}
                    onChange={(e) => setTokenDraft(e.target.value)}
                    placeholder="粘贴你的 GitHub Token（ghp_...，只需 gist 权限）"
                    className="flex-1 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-canvas)] px-3 py-2 font-mono-tech text-xs text-[var(--ink-primary)] outline-none focus:border-[#0070f3]"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href="https://github.com/settings/tokens/new?scopes=gist&description=AI-Pulse-Personal-Todos"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--bg-muted)]"
                    >
                      去创建 gist Token
                      <ExternalLink className="h-3 w-3" />
                    </a>
                    <button
                      type="button"
                      onClick={handleSaveCloudSync}
                      disabled={cloudState === 'syncing' || !tokenDraft.trim()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#171717] dark:bg-[#ededed] px-3.5 py-2 text-xs font-semibold text-white dark:text-black hover:opacity-90 disabled:opacity-40 cursor-pointer"
                    >
                      <Cloud className="h-3.5 w-3.5" />
                      连接并双向同步
                    </button>
                    {cloudConfig.token && (
                      <button
                        type="button"
                        onClick={handleDisconnectCloud}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-500/35 px-2.5 py-2 text-xs font-medium text-red-500 hover:bg-red-500/10 cursor-pointer"
                      >
                        <CloudOff className="h-3.5 w-3.5" />
                        断开
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 01: Dedicated Daily To-Do List */}
      <DailyTodoPanel
        activeDate={activeDate}
        isToday={isToday}
        todos={todos}
        yesterdayUnfinishedCount={yesterdayUnfinishedCount}
        allHistoryDays={allHistoryDays}
        focusMode={focusMode}
        onSelectDate={onSelectTodoDate}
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

      {/* 02: 7-Day Daily Completion Tracker + Full History Archive */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-8">
        <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-5 space-y-5">
          <div className="flex items-center justify-between gap-2">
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

          {/* All Historical Dates Timeline & Quick Search */}
          <div className="border-t border-[var(--hairline)] pt-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[var(--ink-secondary)]" />
                <h3 className="text-xs font-bold text-[var(--ink-primary)]">
                  全部历史待办档案（共 {allHistoryDays.length} 天 · {totalHistoricalTodos} 条任务）
                </h3>
              </div>
              {allHistoryDays.length > 0 && (
                <div className="relative sm:w-60">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
                  <input
                    type="text"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder="搜索任意历史日期或任务关键词..."
                    className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] py-1.5 pl-8 pr-3 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[#0070f3]"
                  />
                </div>
              )}
            </div>

            {filteredHistoryDays.length === 0 ? (
              <p className="mt-3 text-xs text-[var(--ink-muted)]">
                {allHistoryDays.length === 0
                  ? '暂无历史待办记录。添加任务后这里会自动按天归档，支持跨日搜索与一键回溯。'
                  : '未找到匹配该关键词的历史任务。'}
              </p>
            ) : (
              <div className="mt-3 space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {filteredHistoryDays.map((day) => (
                  <div
                    key={day.date}
                    className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)]/40 p-3"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <button
                        type="button"
                        onClick={() => onSelectTodoDate(day.date)}
                        className="font-mono-tech text-xs font-bold text-[#0070f3] hover:underline cursor-pointer"
                      >
                        {day.date} {day.date === today ? '(今天)' : ''}
                      </button>
                      <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                        已完成 {day.completed}/{day.total}
                      </span>
                    </div>
                    <ul className="space-y-1.5">
                      {day.todos.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => onToggleTodo(item.id, day.date)}
                            className="flex items-center gap-2 text-left min-w-0 cursor-pointer"
                          >
                            <span
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                item.completed
                                  ? 'border-[#0070f3] bg-[#0070f3] text-white'
                                  : 'border-[var(--hairline-strong)] bg-[var(--bg-surface)]'
                              }`}
                            >
                              {item.completed && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                            </span>
                            <span
                              className={`truncate ${
                                item.completed
                                  ? 'line-through text-[var(--ink-muted)]'
                                  : 'text-[var(--ink-primary)]'
                              }`}
                            >
                              {item.text}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveTodo(item.id, day.date)}
                            aria-label="删除该历史任务"
                            className="shrink-0 text-[var(--ink-muted)] hover:text-[#ee0000] cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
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
