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

interface TikHubDouyinItem {
  aweme_info?: {
    aweme_id?: string;
    desc?: string;
    create_time?: number;
    author?: {
      nickname?: string;
      unique_id?: string;
      avatar_thumb?: { url_list?: string[] };
    };
    statistics?: {
      digg_count?: number;
      comment_count?: number;
      share_count?: number;
    };
    video?: {
      duration?: number;
      cover?: { url_list?: string[] };
    };
  };
}

async function fetchDouyinViaTikHub(ctx: ConnectorContext): Promise<RawFeedItem[]> {
  const fetchImpl = ctx.fetchImpl ?? fetch;
  const dedup = new Map<string, RawFeedItem>();

  for (const keyword of ctx.config.douyin.keywords.slice(0, 3)) {
    const endpoint = `${ctx.env.TIKHUB_BASE_URL}/api/v1/douyin/app/v3/fetch_general_search_result?keyword=${encodeURIComponent(
      keyword
    )}&offset=0&count=10&sort_type=1&publish_time=1`;

    const res = await fetchWithRetry(endpoint, {
      headers: {
        Authorization: `Bearer ${ctx.env.TIKHUB_API_KEY}`,
        Accept: 'application/json',
      },
      fetchImpl,
      timeoutMs: 20000,
      retries: 1,
    });

    if (!res.ok) {
      throw new Error(`TikHub Douyin HTTP ${res.status}`);
    }

    const payload = (await res.json()) as { data?: { data?: TikHubDouyinItem[] } };
    const list = payload.data?.data ?? [];

    for (const entry of list) {
      const info = entry.aweme_info;
      if (!info?.aweme_id || !info.desc) continue;
      const desc = cleanText(info.desc, 420);
      if (dedup.has(info.aweme_id)) continue;

      const thumb = info.video?.cover?.url_list?.[0];
      const durationSec = info.video?.duration ? Math.round(info.video.duration / 1000) : undefined;

      dedup.set(info.aweme_id, {
        id: stableHashId('douyin', info.aweme_id),
        platform: 'douyin',
        sourceName: '抖音 (TikHub)',
        title: desc.split(/[#\n]/)[0]?.trim().slice(0, 120) || desc.slice(0, 120),
        content: desc,
        url: `https://www.douyin.com/video/${info.aweme_id}`,
        author: {
          name: info.author?.nickname || '抖音创作者',
          handle: info.author?.unique_id ? `@${info.author.unique_id}` : undefined,
          avatarUrl: info.author?.avatar_thumb?.url_list?.[0],
        },
        media: {
          type: 'video',
          thumbnailUrl: thumb,
          durationSec,
        },
        metrics: {
          primaryLabel: '点赞',
          primaryValue: info.statistics?.digg_count ?? 0,
          secondaryLabel: '评论',
          secondaryValue: info.statistics?.comment_count ?? 0,
        },
        publishedAt: info.create_time
          ? new Date(info.create_time * 1000).toISOString()
          : ctx.now.toISOString(),
        language: detectLanguage(desc),
        rawTags: ['抖音', keyword],
      });
    }
  }

  return Array.from(dedup.values()).sort(
    (a, b) => b.metrics.primaryValue - a.metrics.primaryValue
  );
}

async function fetchDouyinViaApify(ctx: ConnectorContext): Promise<RawFeedItem[]> {
  const fetchImpl = ctx.fetchImpl ?? fetch;
  const actorId = ctx.env.APIFY_DOUYIN_ACTOR_ID.replace('/', '~');
  const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(
    actorId
  )}/run-sync-get-dataset-items?token=${encodeURIComponent(ctx.env.APIFY_API_TOKEN!)}&timeout=60`;

  const res = await fetchWithRetry(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      searchQueries: ctx.config.douyin.keywords,
      resultsPerPage: ctx.config.douyin.maxItems,
    }),
    fetchImpl,
    timeoutMs: 65000,
    retries: 0,
  });

  if (!res.ok) throw new Error(`Apify Douyin HTTP ${res.status}`);
  const rows = (await res.json()) as Array<Record<string, unknown>>;

  return rows
    .map((r): RawFeedItem | null => {
      const id = String(r.id ?? r.awemeId ?? '');
      const text = cleanText(String(r.text ?? r.desc ?? ''), 400);
      const url = String(r.webVideoUrl ?? r.url ?? (id ? `https://www.douyin.com/video/${id}` : ''));
      if (!text || !url) return null;
      return {
        id: stableHashId('douyin', id || url),
        platform: 'douyin',
        sourceName: '抖音 (Apify)',
        title: text.slice(0, 120),
        content: text,
        url,
        author: { name: String((r.authorMeta as Record<string, unknown>)?.name ?? '抖音科技') },
        media: { type: 'video' },
        metrics: {
          primaryLabel: '点赞',
          primaryValue: Number(r.diggCount ?? r.likes ?? 0),
          secondaryLabel: '评论',
          secondaryValue: Number(r.commentCount ?? 0),
        },
        publishedAt: ctx.now.toISOString(),
        language: detectLanguage(text),
        rawTags: ['抖音'],
      };
    })
    .filter((x): x is RawFeedItem => x !== null);
}

export const douyinConnector: SourceConnector = {
  platform: 'douyin',
  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const started = Date.now();
    const fetchImpl = ctx.fetchImpl ?? fetch;

    if (ctx.env.TIKHUB_API_KEY) {
      try {
        const items = await fetchDouyinViaTikHub(ctx);
        return {
          platform: 'douyin',
          provider: 'TikHub Douyin API',
          status: items.length > 0 ? 'ok' : 'partial',
          items: items.slice(0, ctx.config.douyin.maxItems),
          durationMs: Date.now() - started,
        };
      } catch (err) {
        if (!ctx.env.APIFY_API_TOKEN && !ctx.env.TAVILY_API_KEY) {
          return {
            platform: 'douyin',
            provider: 'TikHub Douyin API',
            status: 'error',
            items: [],
            durationMs: Date.now() - started,
            message: (err as Error).message,
          };
        }
      }
    }

    if (ctx.env.APIFY_API_TOKEN) {
      try {
        const items = await fetchDouyinViaApify(ctx);
        return {
          platform: 'douyin',
          provider: 'Apify Scraper',
          status: items.length > 0 ? 'ok' : 'partial',
          items: items.slice(0, ctx.config.douyin.maxItems),
          durationMs: Date.now() - started,
        };
      } catch (err) {
        if (!ctx.env.TAVILY_API_KEY) {
          return {
            platform: 'douyin',
            provider: 'Apify Scraper',
            status: 'error',
            items: [],
            durationMs: Date.now() - started,
            message: (err as Error).message,
          };
        }
      }
    }

    if (ctx.env.RSSHUB_BASE_URL && ctx.env.DOUYIN_RSSHUB_ROUTES.length > 0) {
      try {
        const items = await fetchRssHubRoutes(
          ctx.env.RSSHUB_BASE_URL,
          ctx.env.DOUYIN_RSSHUB_ROUTES,
          'douyin',
          ctx.now,
          fetchImpl
        );
        return {
          platform: 'douyin',
          provider: 'RSSHub (抖音)',
          status: items.length > 0 ? 'ok' : 'partial',
          items: items.slice(0, ctx.config.douyin.maxItems),
          durationMs: Date.now() - started,
        };
      } catch {
        // continue to Tavily
      }
    }

    if (ctx.env.TAVILY_API_KEY) {
      try {
        const items = await searchViaTavily({
          apiKey: ctx.env.TAVILY_API_KEY,
          platform: 'douyin',
          sourceName: '抖音 (Tavily 实时检索)',
          queries: ['AI 大模型 Agent 开源 实测 抖音', 'AI编程 DeepSeek Claude 工具 抖音'],
          includeDomains: ['douyin.com'],
          maxResultsPerQuery: 5,
          now: ctx.now,
          fetchImpl,
        });
        return {
          platform: 'douyin',
          provider: 'Tavily Search API',
          status: items.length > 0 ? 'ok' : 'partial',
          items: items.slice(0, ctx.config.douyin.maxItems),
          durationMs: Date.now() - started,
        };
      } catch (err) {
        return {
          platform: 'douyin',
          provider: 'Tavily Search API',
          status: 'error',
          items: [],
          durationMs: Date.now() - started,
          message: (err as Error).message,
        };
      }
    }

    return {
      platform: 'douyin',
      provider: '未配置采集凭据',
      status: 'unconfigured',
      items: [],
      durationMs: Date.now() - started,
      message: '配置 TIKHUB_API_KEY、APIFY_API_TOKEN 或 TAVILY_API_KEY 即可每日自动拉取抖音 AI 热门短视频。',
    };
  },
};
