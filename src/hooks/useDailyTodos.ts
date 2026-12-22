import { useCallback, useEffect, useMemo, useState } from 'react';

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

type TodosByDate = Record<string, TodoItem[]>;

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
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as TodosByDate;
    }
    return {};
  } catch {
    return {};
  }
}

function makeTodoId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `todo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function useDailyTodos() {
  const today = useMemo(() => getTodayDateStr(), []);
  const [activeDate, setActiveDate] = useState<string>(today);
  const [store, setStore] = useState<TodosByDate>(() => loadTodosStore());

  useEffect(() => {
    try {
      localStorage.setItem(TODOS_STORAGE_KEY, JSON.stringify(store));
    } catch {
      // ignore quota errors
    }
  }, [store]);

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
    (text: string, priority: TodoPriority = 'normal') => {
      const clean = text.trim();
      if (!clean) return;
      const item: TodoItem = {
        id: makeTodoId(),
        text: clean,
        completed: false,
        priority,
        createdAt: new Date().toISOString(),
      };
      setStore((prev) => ({
        ...prev,
        [activeDate]: [item, ...(prev[activeDate] ?? [])],
      }));
    },
    [activeDate]
  );

  const toggleTodo = useCallback(
    (id: string) => {
      setStore((prev) => {
        const list = prev[activeDate] ?? [];
        const next = list.map((t) =>
          t.id === id
            ? {
                ...t,
                completed: !t.completed,
                completedAt: !t.completed ? new Date().toISOString() : undefined,
              }
            : t
        );
        return { ...prev, [activeDate]: next };
      });
    },
    [activeDate]
  );

  const updateTodoText = useCallback(
    (id: string, nextText: string) => {
      const clean = nextText.trim();
      if (!clean) return;
      setStore((prev) => {
        const list = prev[activeDate] ?? [];
        return {
          ...prev,
          [activeDate]: list.map((t) => (t.id === id ? { ...t, text: clean } : t)),
        };
      });
    },
    [activeDate]
  );

  const removeTodo = useCallback(
    (id: string) => {
      setStore((prev) => ({
        ...prev,
        [activeDate]: (prev[activeDate] ?? []).filter((t) => t.id !== id),
      }));
    },
    [activeDate]
  );

  const clearCompleted = useCallback(() => {
    setStore((prev) => ({
      ...prev,
      [activeDate]: (prev[activeDate] ?? []).filter((t) => !t.completed),
    }));
  }, [activeDate]);

  const carryOverYesterday = useCallback(() => {
    setStore((prev) => {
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
  }, [activeDate, yesterdayDate]);

  const goPrevDay = useCallback(() => {
    setActiveDate((d) => shiftDateStr(d, -1));
  }, []);

  const goNextDay = useCallback(() => {
    setActiveDate((d) => shiftDateStr(d, 1));
  }, []);

  const goToday = useCallback(() => {
    setActiveDate(today);
  }, [today]);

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

  return {
    today,
    activeDate,
    isToday: activeDate === today,
    todos,
    todayTotalCount: todayTodos.length,
    todayCompletedCount,
    yesterdayUnfinishedCount: yesterdayUnfinished.length,
    recent7Days,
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
  };
}
