import fs from 'node:fs';
import path from 'node:path';
import type { DailySnapshot, PlatformId } from '../../shared/schema.js';
import type { SourcesConfig } from '../config.js';
import type { RawFeedItem } from '../connectors/types.js';

export interface RankedRawItem extends RawFeedItem {
  topicMatchScore: number;
  normalizedHotScore: number;
}

const TRACKING_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'ref',
  'fbclid',
  'gclid',
  'spm',
  'xsec_token',
];

export function canonicalizeUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    for (const key of TRACKING_PARAMS) {
      parsed.searchParams.delete(key);
    }
    parsed.hash = '';
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    return `${parsed.protocol}//${parsed.host.toLowerCase()}${pathname}${parsed.search}`;
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

export function loadRecentUrlSet(
  dailyDir: string,
  currentDate: string,
  lookbackDays: number
): Set<string> {
  const seen = new Set<string>();
  if (!fs.existsSync(dailyDir) || lookbackDays <= 0) return seen;

  const files = fs
    .readdirSync(dailyDir)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
    .filter((f) => f.slice(0, 10) < currentDate)
    .sort()
    .reverse()
    .slice(0, lookbackDays);

  for (const file of files) {
    try {
      const content = fs.readFileSync(path.join(dailyDir, file), 'utf-8');
      const snapshot = JSON.parse(content) as DailySnapshot;
      for (const item of snapshot.items ?? []) {
        if (!item.isDemo) {
          seen.add(canonicalizeUrl(item.url));
        }
      }
    } catch {
      // Ignore malformed historical file
    }
  }
  return seen;
}

export function computeTopicMatchScore(
  item: Pick<RawFeedItem, 'title' | 'content' | 'rawTags' | 'platform'>,
  keywords: SourcesConfig['aiTopicKeywords']
): { score: number; blocked: boolean } {
  const haystack = `${item.title} ${item.content} ${(item.rawTags ?? []).join(' ')}`.toLowerCase();

  for (const blockedWord of keywords.noiseBlocklist) {
    if (haystack.includes(blockedWord.toLowerCase())) {
      return { score: 0, blocked: true };
    }
  }

  let score = 0;
  for (const kw of keywords.highWeight) {
    if (haystack.includes(kw.toLowerCase())) score += 2.2;
  }
  for (const kw of keywords.mediumWeight) {
    if (haystack.includes(kw.toLowerCase())) score += 1.0;
  }

  // Native AI, verified KOL, video & mainstream hot-topic sources get a baseline boost
  if (item.platform === 'hot-topics') score += 5.0;
  if (item.platform === 'huggingface') score += 4.5;
  if (item.platform === 'youtube') score += 3.5;
  if (item.platform === 'bilibili') score += 3.2;
  if (item.platform === 'reddit') score += 3.0;
  if (item.platform === 'rss') score += 2.0;
  if ('kolMeta' in item && (item as RawFeedItem).kolMeta) score += 3.5;
  const vTopic = 'media' in item ? (item as RawFeedItem).media?.videoTopic : undefined;
  if (vTopic === 'career-hiring') score += 2.2;
  else if (vTopic === 'ai-trends') score += 1.5;

  return { score: Math.min(10, Number(score.toFixed(2))), blocked: false };
}

export function normalizePlatformScores(items: RawFeedItem[], now: Date): Map<string, number> {
  const result = new Map<string, number>();
  const byPlatform = new Map<PlatformId, RawFeedItem[]>();

  for (const item of items) {
    const list = byPlatform.get(item.platform) ?? [];
    list.push(item);
    byPlatform.set(item.platform, list);
  }

  for (const [, group] of byPlatform) {
    const rawLogs = group.map((item) => {
      const primary = Math.max(0, item.metrics.primaryValue);
      const secondary = Math.max(0, item.metrics.secondaryValue ?? 0);
      return Math.log10(1 + primary + 2.5 * secondary);
    });
    const minLog = Math.min(...rawLogs);
    const maxLog = Math.max(...rawLogs);
    const span = maxLog - minLog;

    group.forEach((item, idx) => {
      const baseNorm = span > 0.001 ? 35 + ((rawLogs[idx] - minLog) / span) * 60 : 72;
      const ageHours = Math.max(
        0,
        (now.getTime() - Date.parse(item.publishedAt || now.toISOString())) / 3_600_000
      );
      const freshnessBoost = ageHours <= 24 ? 5 : ageHours <= 48 ? 1 : -4;
      const finalScore = Math.max(15, Math.min(100, Math.round(baseNorm + freshnessBoost)));
      result.set(item.id, finalScore);
    });
  }

  return result;
}

export function dedupAndRankItems(params: {
  items: RawFeedItem[];
  recentUrls: Set<string>;
  config: SourcesConfig;
  now: Date;
}): RankedRawItem[] {
  const { items, recentUrls, config, now } = params;
  const seenUrls = new Set<string>();
  const seenTitles = new Set<string>();
  const filtered: RawFeedItem[] = [];

  for (const item of items) {
    const canon = canonicalizeUrl(item.url);
    const titleKey = item.title
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '')
      .slice(0, 48);

    if (seenUrls.has(canon) || (titleKey.length > 10 && seenTitles.has(titleKey))) {
      continue;
    }

    // Cross-day dedup: skip items already shown recently unless they have huge daily star surge
    const isSurgingGitHub =
      item.platform === 'github' &&
      item.metrics.secondaryLabel === '今日新增' &&
      (item.metrics.secondaryValue ?? 0) >= 600;
    if (!item.isDemo && recentUrls.has(canon) && !isSurgingGitHub) {
      continue;
    }

    const { blocked } = computeTopicMatchScore(item, config.aiTopicKeywords);
    if (blocked) continue;

    seenUrls.add(canon);
    if (titleKey.length > 10) seenTitles.add(titleKey);
    filtered.push(item);
  }

  const hotMap = normalizePlatformScores(filtered, now);
  const ranked: RankedRawItem[] = filtered.map((item) => {
    const { score } = computeTopicMatchScore(item, config.aiTopicKeywords);
    return {
      ...item,
      topicMatchScore: score,
      normalizedHotScore: hotMap.get(item.id) ?? 65,
    };
  });

  // Group cap per platform while preferring AI-relevant & hot items
  const byPlatform = new Map<PlatformId, RankedRawItem[]>();
  for (const item of ranked) {
    const list = byPlatform.get(item.platform) ?? [];
    list.push(item);
    byPlatform.set(item.platform, list);
  }

  const selected: RankedRawItem[] = [];
  for (const [platform, group] of byPlatform) {
    group.sort((a, b) => {
      const kolBoostA = a.kolMeta ? 28 : 0;
      const kolBoostB = b.kolMeta ? 28 : 0;
      const scoreA = a.topicMatchScore * 7 + a.normalizedHotScore * 0.55 + kolBoostA;
      const scoreB = b.topicMatchScore * 7 + b.normalizedHotScore * 0.55 + kolBoostB;
      return scoreB - scoreA;
    });

    // For general-purpose platforms (HN, GitHub), drop completely off-topic items if enough AI items exist
    const aiFocused = group.filter((i) => i.topicMatchScore >= 1.5 || i.isDemo || Boolean(i.kolMeta));
    const pool =
      platform === 'hackernews' && aiFocused.length >= 3
        ? aiFocused
        : aiFocused.length >= Math.min(4, group.length)
          ? aiFocused
          : group;

    const platformLimit =
      platform === 'rss' ||
      platform === 'reddit' ||
      platform === 'x' ||
      platform === 'youtube' ||
      platform === 'hot-topics'
        ? Math.max(config.maxItemsPerPlatform, 18)
        : platform === 'bilibili'
          ? Math.max(config.maxItemsPerPlatform, 12)
          : config.maxItemsPerPlatform;
    selected.push(...pool.slice(0, platformLimit));
  }

  selected.sort((a, b) => {
    const compA =
      a.normalizedHotScore * 0.65 +
      a.topicMatchScore * 5 +
      (a.platform === 'hot-topics' ? 16 : 0) +
      (a.kolMeta ? 18 : 0) +
      (a.media?.type === 'video' ? 14 : 0) +
      (a.isLastHour ? 12 : 0);
    const compB =
      b.normalizedHotScore * 0.65 +
      b.topicMatchScore * 5 +
      (b.platform === 'hot-topics' ? 16 : 0) +
      (b.kolMeta ? 18 : 0) +
      (b.media?.type === 'video' ? 14 : 0) +
      (b.isLastHour ? 12 : 0);
    return compB - compA;
  });

  return selected.slice(0, Math.max(config.maxTotalItems, 108));
}
