import { useCallback, useEffect, useState } from 'react';
import type { FeedItem } from '@shared/schema';

const BOOKMARKS_KEY = 'ai-pulse-bookmarks-v1';
const READ_KEY = 'ai-pulse-read-v1';

export interface SavedBookmark {
  id: string;
  titleZh: string;
  url: string;
  platform: FeedItem['platform'];
  summaryZh: string;
  tags: string[];
  savedAt: string;
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function useBookmarks() {
  const [bookmarks, setBookmarks] = useState<Record<string, SavedBookmark>>(() =>
    readStorage<Record<string, SavedBookmark>>(BOOKMARKS_KEY, {})
  );
  const [readIds, setReadIds] = useState<string[]>(() => readStorage<string[]>(READ_KEY, []));

  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarks));
    } catch {
      // ignore storage quota errors
    }
  }, [bookmarks]);

  useEffect(() => {
    try {
      localStorage.setItem(READ_KEY, JSON.stringify(readIds.slice(-300)));
    } catch {
      // ignore
    }
  }, [readIds]);

  const isBookmarked = useCallback((id: string) => Boolean(bookmarks[id]), [bookmarks]);

  const toggleBookmark = useCallback((item: FeedItem) => {
    setBookmarks((prev) => {
      const next = { ...prev };
      if (next[item.id]) {
        delete next[item.id];
      } else {
        next[item.id] = {
          id: item.id,
          titleZh: item.titleZh,
          url: item.url,
          platform: item.platform,
          summaryZh: item.summaryZh,
          tags: item.tags,
          savedAt: new Date().toISOString(),
        };
      }
      return next;
    });
  }, []);

  const removeBookmark = useCallback((id: string) => {
    setBookmarks((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const markRead = useCallback((id: string) => {
    setReadIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const isRead = useCallback((id: string) => readIds.includes(id), [readIds]);

  const exportMarkdown = useCallback(() => {
    const list = Object.values(bookmarks).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
    if (list.length === 0) return '';
    const lines = [
      `# AI Pulse Daily 收藏夹 (${new Date().toISOString().slice(0, 10)})`,
      '',
      ...list.map(
        (b, i) =>
          `${i + 1}. **[${b.titleZh}](${b.url})** \`[${b.platform}]\`\n   - ${b.summaryZh}\n   - 标签：${b.tags.join(', ')}`
      ),
      '',
    ];
    return lines.join('\n');
  }, [bookmarks]);

  return {
    bookmarks,
    bookmarkCount: Object.keys(bookmarks).length,
    isBookmarked,
    toggleBookmark,
    removeBookmark,
    markRead,
    isRead,
    exportMarkdown,
  };
}
