import type { TodoItem, TodoPriority } from '@/hooks/useDailyTodos';

export type TodosByDate = Record<string, TodoItem[]>;

const IDB_NAME = 'ai-pulse-personal-backup-db';
const IDB_VERSION = 1;
const IDB_STORE = 'kv';
const IDB_TODOS_KEY = 'daily-todos-v1';

export const GIST_SYNC_CONFIG_KEY = 'ai-pulse-gist-sync-config-v1';
const GIST_FILENAME = 'ai-pulse-personal-todos.json';

export interface GistSyncConfig {
  token: string;
  gistId: string;
  autoSync: boolean;
  lastSyncedAt?: string;
}

export interface TodoBackupPayload {
  version: 1;
  updatedAt: string;
  todosByDate: TodosByDate;
}

const VALID_PRIORITIES = new Set<TodoPriority>(['high', 'normal', 'low']);

export function sanitizeTodosStore(raw: unknown): TodosByDate {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: TodosByDate = {};
  for (const [dateKey, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !Array.isArray(list)) continue;
    const cleanItems: TodoItem[] = [];
    const seenIds = new Set<string>();
    for (const entry of list) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : '';
      const text = typeof obj.text === 'string' ? obj.text.trim() : '';
      if (!id || !text || seenIds.has(id)) continue;
      seenIds.add(id);
      const priority: TodoPriority = VALID_PRIORITIES.has(obj.priority as TodoPriority)
        ? (obj.priority as TodoPriority)
        : 'normal';
      cleanItems.push({
        id,
        text,
        completed: Boolean(obj.completed),
        priority,
        createdAt:
          typeof obj.createdAt === 'string' && obj.createdAt
            ? obj.createdAt
            : new Date().toISOString(),
        completedAt: typeof obj.completedAt === 'string' ? obj.completedAt : undefined,
      });
    }
    if (cleanItems.length > 0) {
      result[dateKey] = cleanItems;
    }
  }
  return result;
}

export function countAllTodos(store: TodosByDate): number {
  let total = 0;
  for (const list of Object.values(store)) {
    total += list.length;
  }
  return total;
}

/**
 * Lossless union merge across two date-keyed todo stores (e.g. local + cloud or two tabs).
 * Keeps every unique item ID; when IDs collide, prefers the more recently updated item
 * (completed state or latest completedAt/createdAt).
 */
export function mergeTodosStores(primary: TodosByDate, secondary: TodosByDate): TodosByDate {
  const allDates = new Set([...Object.keys(primary), ...Object.keys(secondary)]);
  const merged: TodosByDate = {};

  for (const date of allDates) {
    const byId = new Map<string, TodoItem>();
    for (const item of secondary[date] ?? []) {
      byId.set(item.id, item);
    }
    for (const item of primary[date] ?? []) {
      const existing = byId.get(item.id);
      if (!existing) {
        byId.set(item.id, item);
      } else {
        const tsPrimary = Date.parse(item.completedAt || item.createdAt || '') || 0;
        const tsSecondary = Date.parse(existing.completedAt || existing.createdAt || '') || 0;
        byId.set(item.id, tsPrimary >= tsSecondary ? item : existing);
      }
    }
    const items = Array.from(byId.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    if (items.length > 0) {
      merged[date] = items;
    }
  }

  return merged;
}

export function parseTodoBackupJson(jsonText: string): TodosByDate | null {
  try {
    const parsed = JSON.parse(jsonText) as unknown;
    if (!parsed || typeof parsed !== 'object') return null;
    const obj = parsed as Record<string, unknown>;
    if (obj.todosByDate && typeof obj.todosByDate === 'object') {
      return sanitizeTodosStore(obj.todosByDate);
    }
    return sanitizeTodosStore(parsed);
  } catch {
    return null;
  }
}

export function serializeTodoBackupJson(store: TodosByDate): string {
  const payload: TodoBackupPayload = {
    version: 1,
    updatedAt: new Date().toISOString(),
    todosByDate: sanitizeTodosStore(store),
  };
  return JSON.stringify(payload, null, 2);
}

function openBackupDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveTodosToIndexedDb(store: TodosByDate): Promise<void> {
  const db = await openBackupDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(store, IDB_TODOS_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadTodosFromIndexedDb(): Promise<TodosByDate | null> {
  const db = await openBackupDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_TODOS_KEY);
      req.onsuccess = () => {
        db.close();
        resolve(req.result ? sanitizeTodosStore(req.result) : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export function loadGistSyncConfig(): GistSyncConfig {
  try {
    const raw = localStorage.getItem(GIST_SYNC_CONFIG_KEY);
    if (!raw) return { token: '', gistId: '', autoSync: true };
    const parsed = JSON.parse(raw) as Partial<GistSyncConfig>;
    return {
      token: typeof parsed.token === 'string' ? parsed.token.trim() : '',
      gistId: typeof parsed.gistId === 'string' ? parsed.gistId.trim() : '',
      autoSync: parsed.autoSync !== false,
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : undefined,
    };
  } catch {
    return { token: '', gistId: '', autoSync: true };
  }
}

export function saveGistSyncConfig(config: GistSyncConfig): void {
  try {
    localStorage.setItem(GIST_SYNC_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

interface GitHubGistFile {
  filename?: string;
  content?: string;
}

interface GitHubGistResponse {
  id: string;
  description?: string;
  public?: boolean;
  updated_at?: string;
  files?: Record<string, GitHubGistFile>;
}

function gistHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
  };
}

/**
 * Finds an existing private AI Pulse backup gist in the user's GitHub account
 * so switching browsers/computers only needs the Token (no need to memorize Gist ID).
 */
export async function findExistingBackupGistId(
  token: string,
  fetchImpl: typeof fetch = fetch
): Promise<string | null> {
  const res = await fetchImpl('https://api.github.com/gists?per_page=30', {
    headers: gistHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`GitHub 鉴权失败（HTTP ${res.status}），请确认 Token 勾选了 gist 权限`);
  }
  const list = (await res.json()) as GitHubGistResponse[];
  const found = list.find(
    (g) => Boolean(g.files && g.files[GIST_FILENAME])
  );
  return found?.id ?? null;
}

export async function pullTodosFromPrivateGist(params: {
  token: string;
  gistId?: string;
  fetchImpl?: typeof fetch;
}): Promise<{ gistId: string | null; todosByDate: TodosByDate }> {
  const { token, fetchImpl = fetch } = params;
  const resolvedId = params.gistId?.trim() || (await findExistingBackupGistId(token, fetchImpl));
  if (!resolvedId) {
    return { gistId: null, todosByDate: {} };
  }

  const res = await fetchImpl(`https://api.github.com/gists/${encodeURIComponent(resolvedId)}`, {
    headers: gistHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`拉取云端备份失败（HTTP ${res.status}）`);
  }
  const gist = (await res.json()) as GitHubGistResponse;
  const file = gist.files?.[GIST_FILENAME];
  const parsed = file?.content ? parseTodoBackupJson(file.content) : null;
  return {
    gistId: gist.id,
    todosByDate: parsed ?? {},
  };
}

export async function pushTodosToPrivateGist(params: {
  token: string;
  gistId?: string;
  todosByDate: TodosByDate;
  fetchImpl?: typeof fetch;
}): Promise<{ gistId: string; syncedAt: string }> {
  const { token, todosByDate, fetchImpl = fetch } = params;
  const content = serializeTodoBackupJson(todosByDate);
  let targetId = params.gistId?.trim() || (await findExistingBackupGistId(token, fetchImpl));

  if (targetId) {
    const res = await fetchImpl(`https://api.github.com/gists/${encodeURIComponent(targetId)}`, {
      method: 'PATCH',
      headers: gistHeaders(token),
      body: JSON.stringify({
        description: 'AI Pulse 个人空间待办清单（私人加密备份，仅本人可见）',
        files: {
          [GIST_FILENAME]: { content },
        },
      }),
    });
    if (!res.ok) {
      throw new Error(`同步到云端失败（HTTP ${res.status}）`);
    }
    const updated = (await res.json()) as GitHubGistResponse;
    return {
      gistId: updated.id,
      syncedAt: updated.updated_at || new Date().toISOString(),
    };
  }

  // Create a brand-new SECRET (public: false) gist
  const createRes = await fetchImpl('https://api.github.com/gists', {
    method: 'POST',
    headers: gistHeaders(token),
    body: JSON.stringify({
      description: 'AI Pulse 个人空间待办清单（私人备份，仅本人可见）',
      public: false,
      files: {
        [GIST_FILENAME]: { content },
      },
    }),
  });
  if (!createRes.ok) {
    throw new Error(`创建云端私密备份失败（HTTP ${createRes.status}），请确认 Token 勾选了 gist 权限`);
  }
  const created = (await createRes.json()) as GitHubGistResponse;
  targetId = created.id;
  return {
    gistId: targetId,
    syncedAt: created.updated_at || new Date().toISOString(),
  };
}
