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
import { fetchRssHubRoutes } from './rss.js';
import { searchViaTavily } from './tavily-helper.js';

interface XApiV2Tweet {
  id: string;
  text: string;
  created_at?: string;
  author_id?: string;
  lang?: string;
  public_metrics?: {
    like_count?: number;
    retweet_count?: number;
    reply_count?: number;
    quote_count?: number;
    impression_count?: number;
  };
}

interface XApiV2Response {
  data?: XApiV2Tweet[];
  includes?: {
    users?: Array<{
      id: string;
      name: string;
      username: string;
      profile_image_url?: string;
    }>;
  };
}

export async function fetchXViaOfficialV2(ctx: ConnectorContext): Promise<RawFeedItem[]> {
  const token = ctx.env.X_BEARER_TOKEN!;
  const fetchImpl = ctx.fetchImpl ?? fetch;
  const sixHoursAgoIso = new Date(ctx.now.getTime() - 6 * 60 * 60 * 1000).toISOString();
  const query =
    ctx.config.x.officialQuery ||
    '(AI OR LLM OR "AI Agent" OR OpenAI OR Claude OR DeepSeek OR Gemini OR Qwen OR MCP) -is:retweet';

  const params = new URLSearchParams({
    query,
    start_time: sixHoursAgoIso,
    max_results: String(Math.min(50, Math.max(10, ctx.config.x.maxItems * 2))),
    sort_order: 'recency',
    'tweet.fields': 'created_at,public_metrics,lang,author_id',
    expansions: 'author_id',
    'user.fields': 'name,username,profile_image_url',
  });

  const endpoint = `https://api.x.com/2/tweets/search/recent?${params.toString()}`;
  const res = await fetchWithRetry(endpoint, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
    fetchImpl,
    timeoutMs: 18000,
    retries: 1,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`X API v2 HTTP ${res.status}: ${errText.slice(0, 120)}`);
  }

  const payload = (await res.json()) as XApiV2Response;
  const usersById = new Map(
    (payload.includes?.users ?? []).map((u) => [u.id, u])
  );
  const cutoffMs = ctx.now.getTime() - 65 * 60 * 1000;

  const items: RawFeedItem[] = [];
  for (const tweet of payload.data ?? []) {
    const rawText = cleanText(tweet.text, 520);
    if (!rawText) continue;
    const author = tweet.author_id ? usersById.get(tweet.author_id) : undefined;
    const handle = author?.username ? `@${author.username}` : undefined;
    const url = author?.username
      ? `https://x.com/${author.username}/status/${tweet.id}`
      : `https://x.com/i/web/status/${tweet.id}`;

    const publishedAt = tweet.created_at || ctx.now.toISOString();
    const isLastHour = Date.parse(publishedAt) >= cutoffMs;
    const likes = tweet.public_metrics?.like_count ?? 0;
    const reposts =
      (tweet.public_metrics?.retweet_count ?? 0) + (tweet.public_metrics?.quote_count ?? 0);

    const firstLine = rawText.split(/[\n。!?]/)[0]?.trim() || rawText.slice(0, 110);

    items.push({
      id: stableHashId('x', tweet.id),
      platform: 'x',
      sourceName: 'X API v2 (1h 实时)',
      title: firstLine.slice(0, 140),
      content: rawText,
      url,
      author: {
        name: author?.name || author?.username || 'X User',
        handle,
        avatarUrl: author?.profile_image_url,
      },
      media: { type: 'none' },
      metrics: {
        primaryLabel: 'Likes',
        primaryValue: likes,
        secondaryLabel: 'Reposts',
        secondaryValue: reposts,
      },
      publishedAt,
      isLastHour,
      language: detectLanguage(rawText),
      rawTags: ['X', '1h Live'],
    });
  }

  items.sort(
    (a, b) =>
      b.metrics.primaryValue +
      (b.metrics.secondaryValue ?? 0) * 3 -
      (a.metrics.primaryValue + (a.metrics.secondaryValue ?? 0) * 3)
  );
  return items;
}

interface ApifyTweetItem {
  id?: string;
  url?: string;
  text?: string;
  fullText?: string;
  likeCount?: number;
  retweetCount?: number;
  replyCount?: number;
  createdAt?: string;
  author?: {
    name?: string;
    userName?: string;
    profilePicture?: string;
  };
  media?: Array<{ media_url_https?: string; type?: string }>;
}

async function fetchXViaApify(ctx: ConnectorContext): Promise<RawFeedItem[]> {
  const token = ctx.env.APIFY_API_TOKEN!;
  const fetchImpl = ctx.fetchImpl ?? fetch;
  const actorId = ctx.env.APIFY_X_ACTOR_ID.replace('/', '~');
  const sinceDate = new Date(ctx.now.getTime() - 24 * 3600 * 1000).toISOString().slice(0, 10);

  const searchTerms = ctx.config.x.queries.map((q) => `${q} since:${sinceDate}`);
  const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(
    actorId
  )}/run-sync-get-dataset-items?token=${encodeURIComponent(token)}&timeout=60`;

  const res = await fetchWithRetry(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      searchTerms,
      maxItems: ctx.config.x.maxItems,
      sort: 'Latest',
    }),
    fetchImpl,
    timeoutMs: 65000,
    retries: 0,
  });

  if (!res.ok) throw new Error(`Apify X HTTP ${res.status}`);

  const rows = (await res.json()) as ApifyTweetItem[];
  const cutoffMs = ctx.now.getTime() - 65 * 60 * 1000;
  const items: RawFeedItem[] = [];

  for (const row of rows) {
    const rawText = cleanText(row.fullText || row.text, 520);
    const url = row.url || (row.id ? `https://x.com/i/web/status/${row.id}` : '');
    if (!rawText || !url) continue;

    const firstSentence = rawText.split(/[\n。!?]/)[0]?.trim() || rawText.slice(0, 110);
    const mediaThumb = row.media?.[0]?.media_url_https;
    const publishedAt = row.createdAt ? new Date(row.createdAt).toISOString() : ctx.now.toISOString();

    items.push({
      id: stableHashId('x', row.id || url),
      platform: 'x',
      sourceName: 'X (Apify)',
      title: firstSentence.slice(0, 140),
      content: rawText,
      url,
      author: {
        name: row.author?.name || row.author?.userName || 'X User',
        handle: row.author?.userName ? `@${row.author.userName}` : undefined,
        avatarUrl: row.author?.profilePicture,
      },
      media: mediaThumb ? { type: 'image', thumbnailUrl: mediaThumb } : { type: 'none' },
      metrics: {
        primaryLabel: 'Likes',
        primaryValue: row.likeCount ?? 0,
        secondaryLabel: 'Reposts',
        secondaryValue: row.retweetCount ?? 0,
      },
      publishedAt,
      isLastHour: Date.parse(publishedAt) >= cutoffMs,
      language: detectLanguage(rawText),
      rawTags: ['X'],
    });
  }

  return items;
}

export const xConnector: SourceConnector = {
  platform: 'x',
  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const started = Date.now();
    const fetchImpl = ctx.fetchImpl ?? fetch;

    // Provider Priority 1: Direct Official X API v2 (Exact 1-hour AI stream)
    if (ctx.env.X_BEARER_TOKEN) {
      try {
        const items = await fetchXViaOfficialV2(ctx);
        return {
          platform: 'x',
          provider: 'X Official API v2 (1h Recent Search)',
          status: items.length > 0 ? 'ok' : 'partial',
          items: items.slice(0, ctx.config.x.maxItems),
          durationMs: Date.now() - started,
        };
      } catch (err) {
        if (!ctx.env.APIFY_API_TOKEN && !ctx.env.TAVILY_API_KEY && !ctx.env.RSSHUB_BASE_URL) {
          return {
            platform: 'x',
            provider: 'X Official API v2',
            status: 'error',
            items: [],
            durationMs: Date.now() - started,
            message: (err as Error).message,
          };
        }
      }
    }

    // Provider Priority 2: Apify
    if (ctx.env.APIFY_API_TOKEN) {
      try {
        const items = await fetchXViaApify(ctx);
        return {
          platform: 'x',
          provider: 'Apify Tweet Scraper',
          status: items.length > 0 ? 'ok' : 'partial',
          items: items.slice(0, ctx.config.x.maxItems),
          durationMs: Date.now() - started,
        };
      } catch (err) {
        if (!ctx.env.TAVILY_API_KEY && !(ctx.env.RSSHUB_BASE_URL && ctx.env.X_RSSHUB_ROUTES.length)) {
          return {
            platform: 'x',
            provider: 'Apify Tweet Scraper',
            status: 'error',
            items: [],
            durationMs: Date.now() - started,
            message: (err as Error).message,
          };
        }
      }
    }

    // Provider Priority 3: RSSHub
    if (ctx.env.RSSHUB_BASE_URL && ctx.env.X_RSSHUB_ROUTES.length > 0) {
      try {
        const items = await fetchRssHubRoutes(
          ctx.env.RSSHUB_BASE_URL,
          ctx.env.X_RSSHUB_ROUTES,
          'x',
          ctx.now,
          fetchImpl
        );
        return {
          platform: 'x',
          provider: 'RSSHub (X)',
          status: items.length > 0 ? 'ok' : 'partial',
          items: items.slice(0, ctx.config.x.maxItems),
          durationMs: Date.now() - started,
        };
      } catch (err) {
        if (!ctx.env.TAVILY_API_KEY) {
          return {
            platform: 'x',
            provider: 'RSSHub (X)',
            status: 'error',
            items: [],
            durationMs: Date.now() - started,
            message: (err as Error).message,
          };
        }
      }
    }

    // Provider Priority 4: Tavily
    if (ctx.env.TAVILY_API_KEY) {
      try {
        const items = await searchViaTavily({
          apiKey: ctx.env.TAVILY_API_KEY,
          platform: 'x',
          sourceName: 'X (Tavily 实时检索)',
          queries: [
            'AI agent LLM open source release benchmark',
            'DeepSeek Claude Gemini OpenAI developer announcement',
          ],
          includeDomains: ['x.com', 'twitter.com'],
          maxResultsPerQuery: 6,
          now: ctx.now,
          fetchImpl,
        });
        return {
          platform: 'x',
          provider: 'Tavily Search API',
          status: items.length > 0 ? 'ok' : 'partial',
          items: items.slice(0, ctx.config.x.maxItems),
          durationMs: Date.now() - started,
        };
      } catch (err) {
        return {
          platform: 'x',
          provider: 'Tavily Search API',
          status: 'error',
          items: [],
          durationMs: Date.now() - started,
          message: (err as Error).message,
        };
      }
    }

    return {
      platform: 'x',
      provider: '未配置 X 采集凭据',
      status: 'unconfigured',
      items: [],
      durationMs: Date.now() - started,
      message: '配置官方 X_BEARER_TOKEN（推荐每 6 小时直连 X API v2）或 APIFY_API_TOKEN / TAVILY_API_KEY 即可自动刷新 X 新帖。',
    };
  },
};
