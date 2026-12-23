import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  countAllTodos,
  loadGistSyncConfig,
  loadTodosFromIndexedDb,
  mergeTodosStores,
  parseTodoBackupJson,
  pullTodosFromPrivateGist,
  pushTodosToPrivateGist,
  sanitizeTodosStore,
  saveGistSyncConfig,
  saveTodosToIndexedDb,
  serializeTodoBackupJson,
  type GistSyncConfig,
  type TodosByDate,
} from '@/utils/todoSync';

const TODOS_STORAGE_KEY = 'ai-pulse-daily-todos-v1';

export type TodoPriority = 'high' | 'normal' | 'low';

export interface TodoItem {
  id: string;
  text: string;
  completed: boolean;
  priority: TodoPriority;
  createdAt: string;
  completedAt?: string;
}

export interface TodoHistoryDay {
  date: string;
  todos: TodoItem[];
  total: number;
  completed: number;
}

export type CloudSyncState = 'idle' | 'syncing' | 'synced' | 'error';

export function getTodayDateStr(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function shiftDateStr(dateStr: string, offsetDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + offsetDays));
  return dt.toISOString().slice(0, 10);
}

function loadTodosStore(): TodosByDate {
  try {
    const raw = localStorage.getItem(TODOS_STORAGE_KEY);
    if (!raw) return {};
    return sanitizeTodosStore(JSON.parse(raw));
  } catch {
    return {};
  }
}

function writeTodosToLocalStorage(store: TodosByDate): void {
  try {
    localStorage.setItem(TODOS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

function makeTodoId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `todo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function useDailyTodos() {
  const [today, setToday] = useState<string>(() => getTodayDateStr());
  const [activeDate, setActiveDate] = useState<string>(() => getTodayDateStr());
  const [store, setStore] = useState<TodosByDate>(() => loadTodosStore());
  const [recoveredFromBackup, setRecoveredFromBackup] = useState(false);

  // Optional GitHub Private Gist cloud sync
  const [cloudConfig, setCloudConfig] = useState<GistSyncConfig>(() => loadGistSyncConfig());
  const [cloudState, setCloudState] = useState<CloudSyncState>('idle');
  const [cloudMessage, setCloudMessage] = useState<string>('');
  const syncTimerRef = useRef<number | null>(null);
  const cloudConfigRef = useRef<GistSyncConfig>(cloudConfig);
  cloudConfigRef.current = cloudConfig;

  const persistStore = useCallback((nextStore: TodosByDate) => {
    writeTodosToLocalStorage(nextStore);
    void saveTodosToIndexedDb(nextStore);
  }, []);

  const scheduleCloudPush = useCallback((nextStore: TodosByDate) => {
    const cfg = cloudConfigRef.current;
    if (!cfg.token || !cfg.autoSync) return;
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(async () => {
      setCloudState('syncing');
      setCloudMessage('正在自动同步到私人云端...');
      try {
        const res = await pushTodosToPrivateGist({
          token: cfg.token,
          gistId: cfg.gistId,
          todosByDate: nextStore,
        });
        const updatedCfg: GistSyncConfig = {
          ...cloudConfigRef.current,
          gistId: res.gistId,
          lastSyncedAt: res.syncedAt,
        };
        setCloudConfig(updatedCfg);
        saveGistSyncConfig(updatedCfg);
        setCloudState('synced');
        setCloudMessage('已自动同步至你的私人 GitHub Gist');
      } catch (err) {
        setCloudState('error');
        setCloudMessage(err instanceof Error ? err.message : '云端同步失败');
      }
    }, 900);
  }, []);

  /**
   * Atomic read-modify-write: ALWAYS reads freshest localStorage first before applying
   * a mutation so an older open browser tab can NEVER overwrite newer todos from another tab.
   */
  const mutateStore = useCallback(
    (updater: (latest: TodosByDate) => TodosByDate) => {
      setStore((prev) => {
        const disk = loadTodosStore();
        const base = countAllTodos(disk) > 0 ? mergeTodosStores(prev, disk) : prev;
        const next = updater(base);
        persistStore(next);
        scheduleCloudPush(next);
        return next;
      });
    },
    [persistStore, scheduleCloudPush]
  );

  // 1) Auto-recover from IndexedDB mirror if localStorage was wiped, and mirror back cleanly
  useEffect(() => {
    let cancelled = false;
    void loadTodosFromIndexedDb().then((idbStore) => {
      if (cancelled) return;
      const localStore = loadTodosStore();
      if (idbStore && countAllTodos(idbStore) > 0) {
        const merged = mergeTodosStores(localStore, idbStore);
        if (countAllTodos(merged) > countAllTodos(localStore)) {
          setStore(merged);
          writeTodosToLocalStorage(merged);
          setRecoveredFromBackup(true);
        } else if (countAllTodos(localStore) > 0) {
          void saveTodosToIndexedDb(localStore);
        }
      } else if (countAllTodos(localStore) > 0) {
        void saveTodosToIndexedDb(localStore);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // 2) Cross-tab live synchronization via storage event
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === TODOS_STORAGE_KEY) {
        setStore(loadTodosStore());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // 3) Auto-rollover `today` if the browser stays open past midnight
  useEffect(() => {
    const checkDate = () => {
      const freshToday = getTodayDateStr();
      setToday((prevToday) => {
        if (prevToday !== freshToday) {
          setActiveDate((prevActive) => (prevActive === prevToday ? freshToday : prevActive));
          return freshToday;
        }
        return prevToday;
      });
    };
    const interval = window.setInterval(checkDate, 60_000);
    window.addEventListener('focus', checkDate);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', checkDate);
    };
  }, []);

  // 4) Auto-pull from private GitHub Gist on startup if user has configured cloud sync
  useEffect(() => {
    const cfg = cloudConfigRef.current;
    if (!cfg.token || !cfg.autoSync) return;
    let cancelled = false;
    setCloudState('syncing');
    setCloudMessage('正在从私人云端同步最新待办...');
    void pullTodosFromPrivateGist({ token: cfg.token, gistId: cfg.gistId })
      .then(({ gistId, todosByDate: remoteTodos }) => {
        if (cancelled) return;
        const localNow = loadTodosStore();
        const merged = mergeTodosStores(localNow, remoteTodos);
        setStore(merged);
        persistStore(merged);
        const updatedCfg: GistSyncConfig = {
          ...cloudConfigRef.current,
          gistId: gistId || cloudConfigRef.current.gistId,
          lastSyncedAt: new Date().toISOString(),
        };
        setCloudConfig(updatedCfg);
        saveGistSyncConfig(updatedCfg);
        setCloudState('synced');
        setCloudMessage(`已与私人云端同步（共 ${countAllTodos(merged)} 条历史任务）`);
      })
      .catch((err) => {
        if (cancelled) return;
        setCloudState('error');
        setCloudMessage(err instanceof Error ? err.message : '启动拉取云端失败');
      });
    return () => {
      cancelled = true;
    };
  }, [persistStore]);

  const todos = useMemo(() => store[activeDate] ?? [], [store, activeDate]);
  const todayTodos = useMemo(() => store[today] ?? [], [store, today]);
  const todayCompletedCount = useMemo(
    () => todayTodos.filter((t) => t.completed).length,
    [todayTodos]
  );

  const yesterdayDate = useMemo(() => shiftDateStr(activeDate, -1), [activeDate]);
  const yesterdayUnfinished = useMemo(
    () => (store[yesterdayDate] ?? []).filter((t) => !t.completed),
    [store, yesterdayDate]
  );

  const addTodo = useCallback(
    (text: string, priority: TodoPriority = 'normal', targetDate?: string) => {
      const clean = text.trim();
      if (!clean) return;
      const dateKey = targetDate || activeDate;
      const item: TodoItem = {
        id: makeTodoId(),
        text: clean,
        completed: false,
        priority,
        createdAt: new Date().toISOString(),
      };
      mutateStore((prev) => ({
        ...prev,
        [dateKey]: [item, ...(prev[dateKey] ?? [])],
      }));
    },
    [activeDate, mutateStore]
  );

  const toggleTodo = useCallback(
    (id: string, targetDate?: string) => {
      const dateKey = targetDate || activeDate;
      mutateStore((prev) => {
        const list = prev[dateKey] ?? [];
        const next = list.map((t) =>
          t.id === id
            ? {
                ...t,
                completed: !t.completed,
                completedAt: !t.completed ? new Date().toISOString() : undefined,
              }
            : t
        );
        return { ...prev, [dateKey]: next };
      });
    },
    [activeDate, mutateStore]
  );

  const updateTodoText = useCallback(
    (id: string, nextText: string, targetDate?: string) => {
      const clean = nextText.trim();
      if (!clean) return;
      const dateKey = targetDate || activeDate;
      mutateStore((prev) => {
        const list = prev[dateKey] ?? [];
        return {
          ...prev,
          [dateKey]: list.map((t) => (t.id === id ? { ...t, text: clean } : t)),
        };
      });
    },
    [activeDate, mutateStore]
  );

  const removeTodo = useCallback(
    (id: string, targetDate?: string) => {
      const dateKey = targetDate || activeDate;
      mutateStore((prev) => {
        const nextList = (prev[dateKey] ?? []).filter((t) => t.id !== id);
        const copy = { ...prev };
        if (nextList.length > 0) copy[dateKey] = nextList;
        else delete copy[dateKey];
        return copy;
      });
    },
    [activeDate, mutateStore]
  );

  const clearCompleted = useCallback(() => {
    mutateStore((prev) => {
      const nextList = (prev[activeDate] ?? []).filter((t) => !t.completed);
      const copy = { ...prev };
      if (nextList.length > 0) copy[activeDate] = nextList;
      else delete copy[activeDate];
      return copy;
    });
  }, [activeDate, mutateStore]);

  const carryOverYesterday = useCallback(() => {
    mutateStore((prev) => {
      const yList = (prev[yesterdayDate] ?? []).filter((t) => !t.completed);
      if (yList.length === 0) return prev;
      const existingTexts = new Set((prev[activeDate] ?? []).map((t) => t.text));
      const additions: TodoItem[] = yList
        .filter((t) => !existingTexts.has(t.text))
        .map((t) => ({
          ...t,
          id: makeTodoId(),
          createdAt: new Date().toISOString(),
          completed: false,
          completedAt: undefined,
        }));
      if (additions.length === 0) return prev;
      return {
        ...prev,
        [activeDate]: [...additions, ...(prev[activeDate] ?? [])],
      };
    });
  }, [activeDate, yesterdayDate, mutateStore]);

  const goPrevDay = useCallback(() => {
    setActiveDate((d) => shiftDateStr(d, -1));
  }, []);

  const goNextDay = useCallback(() => {
    setActiveDate((d) => shiftDateStr(d, 1));
  }, []);

  const goToday = useCallback(() => {
    setActiveDate(today);
  }, [today]);

  const exportTodosJson = useCallback(() => {
    const latest = mergeTodosStores(store, loadTodosStore());
    return serializeTodoBackupJson(latest);
  }, [store]);

  const importTodosJson = useCallback(
    (rawJson: string): { ok: boolean; importedTotal: number; error?: string } => {
      const parsed = parseTodoBackupJson(rawJson);
      if (!parsed) {
        return { ok: false, importedTotal: 0, error: 'JSON 格式无效，请选择由 AI Pulse 导出的待办备份文件' };
      }
      const importedTotal = countAllTodos(parsed);
      mutateStore((prev) => mergeTodosStores(prev, parsed));
      return { ok: true, importedTotal };
    },
    [mutateStore]
  );

  const connectAndSyncCloud = useCallback(
    async (nextToken: string, autoSync = true): Promise<{ ok: boolean; message: string }> => {
      const cleanToken = nextToken.trim();
      if (!cleanToken) {
        const cleared: GistSyncConfig = { token: '', gistId: '', autoSync: false };
        setCloudConfig(cleared);
        saveGistSyncConfig(cleared);
        setCloudState('idle');
        setCloudMessage('已关闭云端同步，仅使用本机双引擎备份');
        return { ok: true, message: '已断开云端同步' };
      }

      setCloudState('syncing');
      setCloudMessage('正在验证 GitHub Token 并双向合并云端待办...');
      try {
        const pulled = await pullTodosFromPrivateGist({
          token: cleanToken,
          gistId: cloudConfigRef.current.token === cleanToken ? cloudConfigRef.current.gistId : '',
        });
        const localNow = mergeTodosStores(store, loadTodosStore());
        const merged = mergeTodosStores(localNow, pulled.todosByDate);
        const pushed = await pushTodosToPrivateGist({
          token: cleanToken,
          gistId: pulled.gistId ?? undefined,
          todosByDate: merged,
        });

        setStore(merged);
        persistStore(merged);

        const savedCfg: GistSyncConfig = {
          token: cleanToken,
          gistId: pushed.gistId,
          autoSync,
          lastSyncedAt: pushed.syncedAt,
        };
        setCloudConfig(savedCfg);
        saveGistSyncConfig(savedCfg);
        setCloudState('synced');
        const msg = `云端双向同步成功！共保存 ${countAllTodos(merged)} 条任务至你的私人 Secret Gist`;
        setCloudMessage(msg);
        return { ok: true, message: msg };
      } catch (err) {
        const msg = err instanceof Error ? err.message : '云端同步失败';
        setCloudState('error');
        setCloudMessage(msg);
        return { ok: false, message: msg };
      }
    },
    [store, persistStore]
  );

  const recent7Days = useMemo(() => {
    const days: Array<{ date: string; shortLabel: string; total: number; completed: number }> = [];
    for (let offset = -6; offset <= 0; offset++) {
      const d = shiftDateStr(today, offset);
      const list = store[d] ?? [];
      days.push({
        date: d,
        shortLabel: offset === 0 ? '今天' : d.slice(5),
        total: list.length,
        completed: list.filter((t) => t.completed).length,
      });
    }
    return days;
  }, [store, today]);

  const allHistoryDays = useMemo<TodoHistoryDay[]>(() => {
    return Object.entries(store)
      .filter(([, list]) => list.length > 0)
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, list]) => ({
        date,
        todos: list,
        total: list.length,
        completed: list.filter((t) => t.completed).length,
      }));
  }, [store]);

  const totalHistoricalTodos = useMemo(() => countAllTodos(store), [store]);

  return {
    today,
    activeDate,
    isToday: activeDate === today,
    todos,
    todayTotalCount: todayTodos.length,
    todayCompletedCount,
    yesterdayUnfinishedCount: yesterdayUnfinished.length,
    recent7Days,
    allHistoryDays,
    totalHistoricalTodos,
    recoveredFromBackup,
    cloudConfig,
    cloudState,
    cloudMessage,
    setActiveDate,
    goPrevDay,
    goNextDay,
    goToday,
    addTodo,
    toggleTodo,
    updateTodoText,
    removeTodo,
    clearCompleted,
    carryOverYesterday,
    exportTodosJson,
    importTodosJson,
    connectAndSyncCloud,
  };
}
