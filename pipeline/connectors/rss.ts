import { XMLParser } from 'fast-xml-parser';
import type { PlatformId } from '../../shared/schema.js';
import {
  cleanText,
  detectLanguage,
  fetchWithRetry,
  stableHashId,
  type ConnectorContext,
  type ConnectorResult,
  type RawFeedItem,
  type SourceConnector,
} from './types.js';

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: true,
  processEntities: false,
});

function toArray<T>(val: T | T[] | undefined | null): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function extractLink(rawLink: unknown): string {
  if (typeof rawLink === 'string') return rawLink.trim();
  if (Array.isArray(rawLink)) {
    const alt = rawLink.find(
      (l) => typeof l === 'object' && l && (l as Record<string, string>)['@_rel'] === 'alternate'
    );
    return extractLink(alt ?? rawLink[0]);
  }
  if (rawLink && typeof rawLink === 'object') {
    const rec = rawLink as Record<string, unknown>;
    if (typeof rec['@_href'] === 'string') return rec['@_href'].trim();
    if (typeof rec['#text'] === 'string') return rec['#text'].trim();
  }
  return '';
}

function extractText(val: unknown): string {
  if (typeof val === 'string') return val;
  if (val && typeof val === 'object') {
    const rec = val as Record<string, unknown>;
    if (typeof rec['#text'] === 'string') return rec['#text'];
  }
  return '';
}

export function parseRssOrAtomXml(
  xml: string,
  platform: PlatformId,
  sourceName: string,
  nowIso: string
): RawFeedItem[] {
  const parsed = xmlParser.parse(xml) as Record<string, unknown>;
  const items: RawFeedItem[] = [];

  // RSS 2.0
  const rssChannel = (parsed.rss as Record<string, unknown> | undefined)?.channel as
    | Record<string, unknown>
    | undefined;
  if (rssChannel) {
    for (const entry of toArray(rssChannel.item as Record<string, unknown> | Record<string, unknown>[])) {
      const title = cleanText(extractText(entry.title), 220);
      const url = extractLink(entry.link) || cleanText(extractText(entry.guid), 300);
      if (!title || !url.startsWith('http')) continue;
      const content = cleanText(
        extractText(entry['content:encoded']) || extractText(entry.description),
        520
      );
      const pubDate = extractText(entry.pubDate) || extractText(entry['dc:date']);
      const parsedDate = pubDate ? new Date(pubDate) : null;
      const iso =
        parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : nowIso;
      const authorName =
        cleanText(extractText(entry['dc:creator']) || extractText(entry.author), 60) || sourceName;

      items.push({
        id: stableHashId(platform, url),
        platform,
        sourceName,
        title,
        content: content || title,
        url,
        author: { name: authorName },
        media: { type: 'none' },
        metrics: {
          primaryLabel: '精选推荐',
          primaryValue: 100,
        },
        publishedAt: iso,
        language: detectLanguage(`${title} ${content}`),
        rawTags: [sourceName],
      });
    }
    return items;
  }

  // Atom
  const feed = parsed.feed as Record<string, unknown> | undefined;
  if (feed) {
    for (const entry of toArray(feed.entry as Record<string, unknown> | Record<string, unknown>[])) {
      const title = cleanText(extractText(entry.title), 220);
      const url = extractLink(entry.link);
      if (!title || !url.startsWith('http')) continue;
      const content = cleanText(
        extractText(entry.summary) || extractText(entry.content),
        520
      );
      const dateRaw = extractText(entry.published) || extractText(entry.updated);
      const parsedDate = dateRaw ? new Date(dateRaw) : null;
      const iso =
        parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : nowIso;
      const authorObj = entry.author as Record<string, unknown> | undefined;
      const authorName = cleanText(extractText(authorObj?.name), 60) || sourceName;

      items.push({
        id: stableHashId(platform, url),
        platform,
        sourceName,
        title,
        content: content || title,
        url,
        author: { name: authorName },
        media: { type: 'none' },
        metrics: {
          primaryLabel: '精选推荐',
          primaryValue: 100,
        },
        publishedAt: iso,
        language: detectLanguage(`${title} ${content}`),
        rawTags: [sourceName],
      });
    }
  }

  return items;
}

export async function fetchRssHubRoutes(
  baseUrl: string,
  routes: string[],
  platform: PlatformId,
  now: Date,
  fetchImpl: typeof fetch
): Promise<RawFeedItem[]> {
  const all: RawFeedItem[] = [];
  const nowIso = now.toISOString();

  for (const route of routes) {
    const cleanRoute = route.startsWith('/') ? route : `/${route}`;
    const url = `${baseUrl}${cleanRoute}`;
    const res = await fetchWithRetry(url, { fetchImpl, timeoutMs: 15000, retries: 1 });
    if (!res.ok) continue;
    const xml = await res.text();
    const parsed = parseRssOrAtomXml(xml, platform, `RSSHub (${cleanRoute})`, nowIso);
    all.push(...parsed.slice(0, 6));
  }
  return all;
}

export const rssConnector: SourceConnector = {
  platform: 'rss',
  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const started = Date.now();
    const fetchImpl = ctx.fetchImpl ?? fetch;
    const nowIso = ctx.now.toISOString();
    const allItems: RawFeedItem[] = [];
    const errors: string[] = [];

    await Promise.allSettled(
      ctx.config.rss.feeds.map(async (feed) => {
        try {
          const res = await fetchWithRetry(feed.url, {
            fetchImpl,
            timeoutMs: 14000,
            retries: 1,
          });
          if (!res.ok) {
            errors.push(`${feed.name}: HTTP ${res.status}`);
            return;
          }
          const xml = await res.text();
          const parsed = parseRssOrAtomXml(xml, 'rss', feed.name, nowIso);
          // Keep the newest 4 items per blog feed to keep signal fresh
          allItems.push(...parsed.slice(0, 4));
        } catch (err) {
          errors.push(`${feed.name}: ${(err as Error).message}`);
        }
      })
    );

    allItems.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

    return {
      platform: 'rss',
      provider: `RSS / Atom (${ctx.config.rss.feeds.length} 源)`,
      status: allItems.length > 0 ? (errors.length > 0 ? 'partial' : 'ok') : 'error',
      items: allItems.slice(0, ctx.config.rss.maxItems),
      durationMs: Date.now() - started,
      message: errors.length > 0 ? errors.join(' | ') : undefined,
    };
  },
};
