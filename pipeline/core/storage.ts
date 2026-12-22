import fs from 'node:fs';
import path from 'node:path';
import {
  ArchiveIndexSchema,
  DailySnapshotSchema,
  type ArchiveEntry,
  type DailySnapshot,
  type PlatformId,
} from '../../shared/schema.js';

export function getShanghaiDateString(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

export function writeDailySnapshot(params: {
  snapshot: DailySnapshot;
  rootDir?: string;
  maxArchiveDays?: number;
}): {
  dailyPath: string;
  latestPath: string;
  indexPath: string;
} {
  const { snapshot, rootDir = process.cwd(), maxArchiveDays = 90 } = params;
  const validated = DailySnapshotSchema.parse(snapshot);

  const dataDir = path.join(rootDir, 'public', 'data');
  const dailyDir = path.join(dataDir, 'daily');
  fs.mkdirSync(dailyDir, { recursive: true });

  const dailyPath = path.join(dailyDir, `${validated.date}.json`);
  const latestPath = path.join(dataDir, 'latest.json');
  const indexPath = path.join(dataDir, 'index.json');

  const serialized = `${JSON.stringify(validated, null, 2)}\n`;
  fs.writeFileSync(dailyPath, serialized, 'utf-8');
  fs.writeFileSync(latestPath, serialized, 'utf-8');

  // Rebuild archive index & prune files beyond retention window
  const dailyFiles = fs
    .readdirSync(dailyDir)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .sort()
    .reverse();

  const keptFiles = dailyFiles.slice(0, maxArchiveDays);
  const prunedFiles = dailyFiles.slice(maxArchiveDays);
  for (const oldFile of prunedFiles) {
    fs.unlinkSync(path.join(dailyDir, oldFile));
  }

  const entries: ArchiveEntry[] = [];
  for (const file of keptFiles) {
    try {
      const parsed = DailySnapshotSchema.parse(
        JSON.parse(fs.readFileSync(path.join(dailyDir, file), 'utf-8'))
      );
      const platformsActive = Array.from(
        new Set(parsed.items.map((item) => item.platform))
      ) as PlatformId[];
      entries.push({
        date: parsed.date,
        headline: parsed.digest.headline,
        itemCount: parsed.items.length,
        aiMode: parsed.aiMode,
        platformsActive,
      });
    } catch {
      // Skip corrupted snapshot
    }
  }

  const indexPayload = ArchiveIndexSchema.parse({
    updatedAt: validated.generatedAt,
    latestDate: entries[0]?.date ?? validated.date,
    entries,
  });

  fs.writeFileSync(indexPath, `${JSON.stringify(indexPayload, null, 2)}\n`, 'utf-8');

  return { dailyPath, latestPath, indexPath };
}
