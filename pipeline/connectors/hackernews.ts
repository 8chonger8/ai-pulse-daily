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

interface HnItem {
  id: number;
  title?: string;
  url?: string;
  text?: string;
  by?: string;
  score?: number;
  descendants?: number;
  time?: number;
  type?: string;
}

export const hackerNewsConnector: SourceConnector = {
  platform: 'hackernews',
  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const started = Date.now();
    const fetchImpl = ctx.fetchImpl ?? fetch;

    try {
      const topRes = await fetchWithRetry(
        'https://hacker-news.firebaseio.com/v0/topstories.json',
        { fetchImpl, timeoutMs: 12000 }
      );
      if (!topRes.ok) {
        return {
          platform: 'hackernews',
          provider: 'Hacker News Firebase API',
          status: 'error',
          items: [],
          durationMs: Date.now() - started,
          message: `HTTP ${topRes.status}`,
        };
      }

      const ids = ((await topRes.json()) as number[]).slice(0, ctx.config.hackernews.topStoriesScan);
      const fetched: HnItem[] = [];
      const batchSize = 15;

      for (let i = 0; i < ids.length; i += batchSize) {
        const chunk = ids.slice(i, i + batchSize);
        const results = await Promise.allSettled(
          chunk.map(async (id) => {
            const res = await fetchWithRetry(
              `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
              { fetchImpl, timeoutMs: 8000, retries: 1 }
            );
            if (!res.ok) return null;
            return (await res.json()) as HnItem;
          })
        );
        for (const r of results) {
          if (r.status === 'fulfilled' && r.value) fetched.push(r.value);
        }
      }

      const cutoffSec = Math.floor(ctx.now.getTime() / 1000) - 48 * 3600;
      const items: RawFeedItem[] = [];

      for (const story of fetched) {
        if (!story.title || story.type !== 'story') continue;
        if ((story.score ?? 0) < ctx.config.hackernews.minScore) continue;
        if (story.time && story.time < cutoffSec) continue;

        const targetUrl = story.url || `https://news.ycombinator.com/item?id=${story.id}`;
        const summary = cleanText(
          story.text || `Hacker News 热议话题（${story.score ?? 0} 分，${story.descendants ?? 0} 条技术讨论）。`,
          420
        );

        items.push({
          id: stableHashId('hackernews', String(story.id)),
          platform: 'hackernews',
          sourceName: 'Hacker News',
          title: cleanText(story.title, 200),
          content: summary,
          url: targetUrl,
          author: {
            name: story.by || 'HN Contributor',
            handle: story.by ? `@${story.by}` : undefined,
          },
          media: { type: 'none' },
          metrics: {
            primaryLabel: 'Points',
            primaryValue: story.score ?? 0,
            secondaryLabel: '评论',
            secondaryValue: story.descendants ?? 0,
          },
          publishedAt: story.time
            ? new Date(story.time * 1000).toISOString()
            : ctx.now.toISOString(),
          language: detectLanguage(story.title),
          rawTags: ['Hacker News'],
        });
      }

      items.sort((a, b) => b.metrics.primaryValue - a.metrics.primaryValue);

      return {
        platform: 'hackernews',
        provider: 'Hacker News Firebase API',
        status: 'ok',
        items: items.slice(0, ctx.config.hackernews.maxItems * 2),
        durationMs: Date.now() - started,
      };
    } catch (err) {
      return {
        platform: 'hackernews',
        provider: 'Hacker News Firebase API',
        status: 'error',
        items: [],
        durationMs: Date.now() - started,
        message: (err as Error).message,
      };
    }
  },
};
