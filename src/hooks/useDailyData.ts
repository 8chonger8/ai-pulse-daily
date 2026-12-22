import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArchiveIndexSchema,
  DailySnapshotSchema,
  type ArchiveIndex,
  type DailySnapshot,
} from '@shared/schema';

interface DailyDataState {
  snapshot: DailySnapshot | null;
  archive: ArchiveIndex | null;
  selectedDate: string | null;
  loading: boolean;
  error: string | null;
  selectDate: (date: string) => void;
  reload: () => void;
}

function resolveDataUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  return `${cleanBase}${relativePath.replace(/^\/+/, '')}`;
}

export function useDailyData(): DailyDataState {
  const [snapshot, setSnapshot] = useState<DailySnapshot | null>(null);
  const [archive, setArchive] = useState<ArchiveIndex | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const cacheRef = useRef<Map<string, DailySnapshot>>(new Map());

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [latestRes, indexRes] = await Promise.all([
        fetch(resolveDataUrl('data/latest.json'), { cache: 'no-cache' }),
        fetch(resolveDataUrl('data/index.json'), { cache: 'no-cache' }).catch(() => null),
      ]);

      if (!latestRes.ok) {
        throw new Error(`未找到今日数据快照（HTTP ${latestRes.status}），请先运行 npm run pipeline`);
      }

      const latestParsed = DailySnapshotSchema.parse(await latestRes.json());
      cacheRef.current.set(latestParsed.date, latestParsed);
      setSnapshot(latestParsed);
      setSelectedDate(latestParsed.date);

      if (indexRes && indexRes.ok) {
        const indexParsed = ArchiveIndexSchema.parse(await indexRes.json());
        setArchive(indexParsed);
      } else {
        setArchive({
          updatedAt: latestParsed.generatedAt,
          latestDate: latestParsed.date,
          entries: [
            {
              date: latestParsed.date,
              headline: latestParsed.digest.headline,
              itemCount: latestParsed.items.length,
              aiMode: latestParsed.aiMode,
              platformsActive: Array.from(new Set(latestParsed.items.map((i) => i.platform))),
            },
          ],
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const selectDate = useCallback(async (date: string) => {
    setSelectedDate(date);
    const cached = cacheRef.current.get(date);
    if (cached) {
      setSnapshot(cached);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(resolveDataUrl(`data/daily/${date}.json`), { cache: 'no-cache' });
      if (!res.ok) throw new Error(`加载 ${date} 快照失败 (HTTP ${res.status})`);
      const parsed = DailySnapshotSchema.parse(await res.json());
      cacheRef.current.set(date, parsed);
      setSnapshot(parsed);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    snapshot,
    archive,
    selectedDate,
    loading,
    error,
    selectDate,
    reload: loadInitial,
  };
}
