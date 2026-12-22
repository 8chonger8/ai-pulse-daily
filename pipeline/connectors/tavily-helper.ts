import type { PlatformId } from '../../shared/schema.js';
import {
  cleanText,
  detectLanguage,
  fetchWithRetry,
  stableHashId,
  type RawFeedItem,
} from './types.js';

interface TavilyResult {
  title: string;
  url: string;
  content: string;
  score?: number;
  published_date?: string;
}

interface TavilyResponse {
  results?: TavilyResult[];
}

export async function searchViaTavily(params: {
  apiKey: string;
  platform: PlatformId;
  sourceName: string;
  queries: string[];
  includeDomains: string[];
  maxResultsPerQuery?: number;
  now: Date;
  fetchImpl: typeof fetch;
}): Promise<RawFeedItem[]> {
  const {
    apiKey,
    platform,
    sourceName,
    queries,
    includeDomains,
    maxResultsPerQuery = 6,
    now,
    fetchImpl,
  } = params;

  const dedupMap = new Map<string, RawFeedItem>();

  for (const query of queries) {
    const res = await fetchWithRetry('https://api.tavily.com/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        topic: 'general',
        search_depth: 'basic',
        days: 2,
        max_results: maxResultsPerQuery,
        include_domains: includeDomains,
      }),
      fetchImpl,
      timeoutMs: 18000,
      retries: 1,
    });

    if (!res.ok) {
      throw new Error(`Tavily HTTP ${res.status}`);
    }

    const json = (await res.json()) as TavilyResponse;
    for (const r of json.results ?? []) {
      if (!r.url || !r.title) continue;
      const key = r.url.split('?')[0].toLowerCase();
      if (dedupMap.has(key)) continue;

      const title = cleanText(r.title, 180);
      const content = cleanText(r.content, 520);
      const parsedDate = r.published_date ? new Date(r.published_date) : null;
      const publishedAt =
        parsedDate && !Number.isNaN(parsedDate.getTime())
          ? parsedDate.toISOString()
          : now.toISOString();

      let handle: string | undefined;
      if (platform === 'x') {
        const m = r.url.match(/(?:x\.com|twitter\.com)\/([A-Za-z0-9_]+)/i);
        if (m && !['i', 'search', 'hashtag', 'explore'].includes(m[1].toLowerCase())) {
          handle = `@${m[1]}`;
        }
      }

      dedupMap.set(key, {
        id: stableHashId(platform, key),
        platform,
        sourceName,
        title,
        content: content || title,
        url: r.url,
        author: {
          name: handle ? handle.slice(1) : sourceName,
          handle,
        },
        media: { type: platform === 'douyin' ? 'video' : 'none' },
        metrics: {
          primaryLabel: '相关热度',
          primaryValue: Math.round((r.score ?? 0.65) * 1000),
        },
        publishedAt,
        language: detectLanguage(`${title} ${content}`),
        rawTags: [platform.toUpperCase(), 'Tavily'],
      });
    }
  }

  return Array.from(dedupMap.values());
}
