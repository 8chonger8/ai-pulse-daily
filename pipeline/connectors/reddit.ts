import { parseRssOrAtomXml } from './rss.js';
import { searchViaTavily } from './tavily-helper.js';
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

interface RedditListingChild {
  data?: {
    id?: string;
    subreddit?: string;
    subreddit_name_prefixed?: string;
    title?: string;
    selftext?: string;
    author?: string;
    permalink?: string;
    url?: string;
    ups?: number;
    score?: number;
    num_comments?: number;
    created_utc?: number;
    stickied?: boolean;
    over_18?: boolean;
    link_flair_text?: string | null;
  };
}

interface RedditListingResponse {
  data?: {
    children?: RedditListingChild[];
  };
}

const DEFAULT_SUBREDDITS = [
  'LocalLLaMA',
  'MachineLearning',
  'artificial',
  'OpenAI',
  'ClaudeAI',
  'AI_Agents',
  'LLMDevs',
  'singularity',
];

const REDDIT_USER_AGENT = 'web:ai-pulse-daily:v2.0 (hourly AI research dashboard)';

export function parseRedditListingJson(
  payload: RedditListingResponse,
  now: Date
): RawFeedItem[] {
  const items: RawFeedItem[] = [];
  const oneHourAgoMs = now.getTime() - 65 * 60 * 1000;

  for (const child of payload.data?.children ?? []) {
    const d = child.data;
    if (!d?.id || !d.title || d.stickied || d.over_18) continue;

    const sub = d.subreddit_name_prefixed || (d.subreddit ? `r/${d.subreddit}` : 'r/AI');
    const publishedMs = d.created_utc ? d.created_utc * 1000 : now.getTime();
    const publishedAt = new Date(publishedMs).toISOString();
    const isLastHour = publishedMs >= oneHourAgoMs;

    const permalinkUrl = d.permalink
      ? `https://www.reddit.com${d.permalink}`
      : d.url || `https://www.reddit.com/comments/${d.id}`;

    const bodyText = cleanText(
      d.selftext ||
        `来自 ${sub} 的最新 AI 技术讨论帖（${d.score ?? d.ups ?? 0} Upvotes，${d.num_comments ?? 0} 条评论）。`,
      480
    );

    items.push({
      id: stableHashId('reddit', d.id),
      platform: 'reddit',
      sourceName: `Reddit ${sub}`,
      title: cleanText(d.title, 200),
      content: bodyText,
      url: permalinkUrl,
      author: {
        name: d.author ? `u/${d.author}` : sub,
        handle: sub,
      },
      media: { type: 'none' },
      metrics: {
        primaryLabel: 'Upvotes',
        primaryValue: Math.max(0, d.score ?? d.ups ?? 0),
        secondaryLabel: 'Comments',
        secondaryValue: Math.max(0, d.num_comments ?? 0),
      },
      publishedAt,
      isLastHour,
      subreddit: sub,
      language: detectLanguage(`${d.title} ${bodyText}`),
      rawTags: [sub, d.link_flair_text || ''].filter(Boolean),
    });
  }

  return items;
}

async function fetchRedditOAuthToken(
  clientId: string,
  clientSecret: string,
  fetchImpl: typeof fetch
): Promise<string> {
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const res = await fetchWithRetry('https://www.reddit.com/api/v1/access_token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': REDDIT_USER_AGENT,
    },
    body: 'grant_type=client_credentials',
    fetchImpl,
    timeoutMs: 12000,
    retries: 1,
  });
  if (!res.ok) throw new Error(`Reddit OAuth HTTP ${res.status}`);
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) throw new Error('Reddit OAuth missing access_token');
  return data.access_token;
}

export const redditConnector: SourceConnector = {
  platform: 'reddit',
  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const started = Date.now();
    const fetchImpl = ctx.fetchImpl ?? fetch;
    const subs = ctx.config.reddit?.subreddits?.length
      ? ctx.config.reddit.subreddits
      : DEFAULT_SUBREDDITS;
    const maxItems = ctx.config.reddit?.maxItems ?? 20;
    const multiSub = subs.join('+');
    const oneHourAgoMs = ctx.now.getTime() - 65 * 60 * 1000;

    // 1) Official Reddit OAuth2 API if configured
    if (ctx.env.REDDIT_CLIENT_ID && ctx.env.REDDIT_CLIENT_SECRET) {
      try {
        const token = await fetchRedditOAuthToken(
          ctx.env.REDDIT_CLIENT_ID,
          ctx.env.REDDIT_CLIENT_SECRET,
          fetchImpl
        );
        const [newRes, hotRes] = await Promise.all([
          fetchWithRetry(`https://oauth.reddit.com/r/${multiSub}/new?limit=40&raw_json=1`, {
            headers: { Authorization: `Bearer ${token}`, 'User-Agent': REDDIT_USER_AGENT },
            fetchImpl,
            timeoutMs: 14000,
          }),
          fetchWithRetry(`https://oauth.reddit.com/r/${multiSub}/hot?limit=25&raw_json=1`, {
            headers: { Authorization: `Bearer ${token}`, 'User-Agent': REDDIT_USER_AGENT },
            fetchImpl,
            timeoutMs: 14000,
          }),
        ]);

        const merged = new Map<string, RawFeedItem>();
        for (const r of [newRes, hotRes]) {
          if (!r.ok) continue;
          const items = parseRedditListingJson((await r.json()) as RedditListingResponse, ctx.now);
          for (const it of items) merged.set(it.id, it);
        }

        const sorted = Array.from(merged.values()).sort((a, b) => {
          if (Boolean(a.isLastHour) !== Boolean(b.isLastHour)) {
            return a.isLastHour ? -1 : 1;
          }
          return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
        });

        return {
          platform: 'reddit',
          provider: `Reddit Official OAuth2 (${subs.length} AI 板块)`,
          status: sorted.length > 0 ? 'ok' : 'partial',
          items: sorted.slice(0, maxItems),
          durationMs: Date.now() - started,
        };
      } catch {
        // Fall through to free public endpoints
      }
    }

    // 2) Free Direct Public JSON Endpoint
    try {
      const [newRes, hotRes] = await Promise.all([
        fetchWithRetry(`https://www.reddit.com/r/${multiSub}/new.json?limit=40&raw_json=1`, {
          headers: { 'User-Agent': REDDIT_USER_AGENT, Accept: 'application/json' },
          fetchImpl,
          timeoutMs: 12000,
          retries: 1,
        }),
        fetchWithRetry(`https://www.reddit.com/r/${multiSub}/hot.json?limit=25&raw_json=1`, {
          headers: { 'User-Agent': REDDIT_USER_AGENT, Accept: 'application/json' },
          fetchImpl,
          timeoutMs: 12000,
          retries: 1,
        }),
      ]);

      const merged = new Map<string, RawFeedItem>();
      for (const r of [newRes, hotRes]) {
        if (!r.ok) continue;
        const items = parseRedditListingJson((await r.json()) as RedditListingResponse, ctx.now);
        for (const it of items) merged.set(it.id, it);
      }

      if (merged.size > 0) {
        const sorted = Array.from(merged.values()).sort((a, b) => {
          if (Boolean(a.isLastHour) !== Boolean(b.isLastHour)) {
            return a.isLastHour ? -1 : 1;
          }
          return (
            b.metrics.primaryValue +
            (Date.parse(b.publishedAt) > ctx.now.getTime() - 6 * 3600 * 1000 ? 80 : 0) -
            (a.metrics.primaryValue +
              (Date.parse(a.publishedAt) > ctx.now.getTime() - 6 * 3600 * 1000 ? 80 : 0))
          );
        });

        return {
          platform: 'reddit',
          provider: `Reddit Public JSON (${subs.length} AI 板块)`,
          status: 'ok',
          items: sorted.slice(0, maxItems),
          durationMs: Date.now() - started,
        };
      }
    } catch {
      // Fall through to Reddit Atom RSS
    }

    // 3) Free Direct Atom RSS Fallback
    try {
      const rssUrl = `https://www.reddit.com/r/${multiSub}/new.rss?limit=35`;
      const res = await fetchWithRetry(rssUrl, {
        headers: { 'User-Agent': REDDIT_USER_AGENT, Accept: 'application/atom+xml, application/xml' },
        fetchImpl,
        timeoutMs: 14000,
        retries: 1,
      });

      if (res.ok) {
        const xml = await res.text();
        const parsed = parseRssOrAtomXml(xml, 'reddit', 'Reddit AI (RSS)', ctx.now.toISOString());
        const enriched = parsed.map((item) => {
          const subMatch = item.url.match(/\/r\/([^/]+)/i);
          const sub = subMatch ? `r/${subMatch[1]}` : 'r/AI';
          return {
            ...item,
            sourceName: `Reddit ${sub}`,
            subreddit: sub,
            isLastHour: Date.parse(item.publishedAt) >= oneHourAgoMs,
            author: { name: item.author.name, handle: sub },
            metrics: { primaryLabel: '最新文章', primaryValue: 100 },
            rawTags: [sub, 'Reddit'],
          };
        });

        if (enriched.length > 0) {
          return {
            platform: 'reddit',
            provider: `Reddit Atom RSS (${subs.length} AI 板块)`,
            status: 'ok',
            items: enriched.slice(0, maxItems),
            durationMs: Date.now() - started,
          };
        }
      }
    } catch {
      // Fall through to Tavily if configured
    }

    // 4) Tavily Search fallback for Reddit when anonymous Reddit IPs are rate-limited
    if (ctx.env.TAVILY_API_KEY) {
      try {
        const tavItems = await searchViaTavily({
          apiKey: ctx.env.TAVILY_API_KEY,
          platform: 'reddit',
          sourceName: 'Reddit AI (Tavily)',
          queries: ['site:reddit.com/r/LocalLLaMA OR site:reddit.com/r/MachineLearning AI LLM'],
          includeDomains: ['reddit.com'],
          maxResultsPerQuery: 8,
          now: ctx.now,
          fetchImpl,
        });
        const tagged = tavItems.map((it) => {
          const m = it.url.match(/\/r\/([^/]+)/i);
          const sub = m ? `r/${m[1]}` : 'r/LocalLLaMA';
          return { ...it, subreddit: sub, isLastHour: Date.parse(it.publishedAt) >= oneHourAgoMs };
        });
        if (tagged.length > 0) {
          return {
            platform: 'reddit',
            provider: 'Tavily Search API (Reddit)',
            status: 'ok',
            items: tagged.slice(0, maxItems),
            durationMs: Date.now() - started,
          };
        }
      } catch {
        // continue to error status
      }
    }

    return {
      platform: 'reddit',
      provider: 'Reddit AI Connector',
      status: 'error',
      items: [],
      durationMs: Date.now() - started,
      message: 'Reddit 公开接口临时限流，配置 REDDIT_CLIENT_ID 与 REDDIT_CLIENT_SECRET 可稳定直连 OAuth2。',
    };
  },
};
