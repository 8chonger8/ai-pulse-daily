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

interface TikHubXhsNote {
  note?: {
    id?: string;
    title?: string;
    desc?: string;
    timestamp?: number;
    liked_count?: number;
    comments_count?: number;
    collected_count?: number;
    type?: string;
    user?: {
      nickname?: string;
      images?: string;
    };
    images_list?: Array<{ url?: string }>;
  };
}

async function fetchXhsViaTikHub(ctx: ConnectorContext): Promise<RawFeedItem[]> {
  const fetchImpl = ctx.fetchImpl ?? fetch;
  const dedup = new Map<string, RawFeedItem>();

  for (const keyword of ctx.config.xiaohongshu.keywords.slice(0, 3)) {
    const endpoint = `${ctx.env.TIKHUB_BASE_URL}/api/v1/xiaohongshu/app/search_notes?keyword=${encodeURIComponent(
      keyword
    )}&page=1&sort=popularity_descending&note_type=0`;

    const res = await fetchWithRetry(endpoint, {
      headers: {
        Authorization: `Bearer ${ctx.env.TIKHUB_API_KEY}`,
        Accept: 'application/json',
      },
      fetchImpl,
      timeoutMs: 20000,
      retries: 1,
    });

    if (!res.ok) throw new Error(`TikHub Xiaohongshu HTTP ${res.status}`);

    const payload = (await res.json()) as { data?: { items?: TikHubXhsNote[] } };
    for (const row of payload.data?.items ?? []) {
      const note = row.note;
      if (!note?.id) continue;
      if (dedup.has(note.id)) continue;

      const title = cleanText(note.title || note.desc, 140);
      const desc = cleanText(note.desc || note.title, 440);
      if (!title) continue;

      dedup.set(note.id, {
        id: stableHashId('xiaohongshu', note.id),
        platform: 'xiaohongshu',
        sourceName: '小红书 (TikHub)',
        title,
        content: desc,
        url: `https://www.xiaohongshu.com/explore/${note.id}`,
        author: {
          name: note.user?.nickname || '小红书创作者',
          avatarUrl: note.user?.images,
        },
        media: {
          type: note.type === 'video' ? 'video' : 'image',
          thumbnailUrl: note.images_list?.[0]?.url,
        },
        metrics: {
          primaryLabel: '点赞',
          primaryValue: note.liked_count ?? 0,
          secondaryLabel: '收藏',
          secondaryValue: note.collected_count ?? note.comments_count ?? 0,
        },
        publishedAt: note.timestamp
          ? new Date(note.timestamp * 1000).toISOString()
          : ctx.now.toISOString(),
        language: detectLanguage(`${title} ${desc}`),
        rawTags: ['小红书', keyword],
      });
    }
  }

  return Array.from(dedup.values()).sort(
    (a, b) => b.metrics.primaryValue - a.metrics.primaryValue
  );
}

async function fetchXhsViaApify(ctx: ConnectorContext): Promise<RawFeedItem[]> {
  const fetchImpl = ctx.fetchImpl ?? fetch;
  const actorId = ctx.env.APIFY_XHS_ACTOR_ID.replace('/', '~');
  const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(
    actorId
  )}/run-sync-get-dataset-items?token=${encodeURIComponent(ctx.env.APIFY_API_TOKEN!)}&timeout=60`;

  const res = await fetchWithRetry(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      keywords: ctx.config.xiaohongshu.keywords,
      maxItems: ctx.config.xiaohongshu.maxItems,
    }),
    fetchImpl,
    timeoutMs: 65000,
    retries: 0,
  });

  if (!res.ok) throw new Error(`Apify Xiaohongshu HTTP ${res.status}`);
  const rows = (await res.json()) as Array<Record<string, unknown>>;

  return rows
    .map((r): RawFeedItem | null => {
      const id = String(r.noteId ?? r.id ?? '');
      const title = cleanText(String(r.title ?? r.desc ?? ''), 140);
      const url = String(r.url ?? (id ? `https://www.xiaohongshu.com/explore/${id}` : ''));
      if (!title || !url) return null;
      return {
        id: stableHashId('xiaohongshu', id || url),
        platform: 'xiaohongshu',
        sourceName: '小红书 (Apify)',
        title,
        content: cleanText(String(r.desc ?? title), 440),
        url,
        author: { name: String(r.authorName ?? '小红书技术博主') },
        media: {
          type: 'image',
          thumbnailUrl: typeof r.coverUrl === 'string' ? r.coverUrl : undefined,
        },
        metrics: {
          primaryLabel: '点赞',
          primaryValue: Number(r.likes ?? r.likedCount ?? 0),
          secondaryLabel: '收藏',
          secondaryValue: Number(r.collects ?? 0),
        },
        publishedAt: ctx.now.toISOString(),
        language: detectLanguage(title),
        rawTags: ['小红书'],
      };
    })
    .filter((x): x is RawFeedItem => x !== null);
}

export const xiaohongshuConnector: SourceConnector = {
  platform: 'xiaohongshu',
  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const started = Date.now();
    const fetchImpl = ctx.fetchImpl ?? fetch;

    if (ctx.env.TIKHUB_API_KEY) {
      try {
        const items = await fetchXhsViaTikHub(ctx);
        return {
          platform: 'xiaohongshu',
          provider: 'TikHub Xiaohongshu API',
          status: items.length > 0 ? 'ok' : 'partial',
          items: items.slice(0, ctx.config.xiaohongshu.maxItems),
          durationMs: Date.now() - started,
        };
      } catch (err) {
        if (!ctx.env.APIFY_API_TOKEN && !ctx.env.TAVILY_API_KEY) {
          return {
            platform: 'xiaohongshu',
            provider: 'TikHub Xiaohongshu API',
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
        const items = await fetchXhsViaApify(ctx);
        return {
          platform: 'xiaohongshu',
          provider: 'Apify Scraper',
          status: items.length > 0 ? 'ok' : 'partial',
          items: items.slice(0, ctx.config.xiaohongshu.maxItems),
          durationMs: Date.now() - started,
        };
      } catch (err) {
        if (!ctx.env.TAVILY_API_KEY) {
          return {
            platform: 'xiaohongshu',
            provider: 'Apify Scraper',
            status: 'error',
            items: [],
            durationMs: Date.now() - started,
            message: (err as Error).message,
          };
        }
      }
    }

    if (ctx.env.RSSHUB_BASE_URL && ctx.env.XHS_RSSHUB_ROUTES.length > 0) {
      try {
        const items = await fetchRssHubRoutes(
          ctx.env.RSSHUB_BASE_URL,
          ctx.env.XHS_RSSHUB_ROUTES,
          'xiaohongshu',
          ctx.now,
          fetchImpl
        );
        return {
          platform: 'xiaohongshu',
          provider: 'RSSHub (小红书)',
          status: items.length > 0 ? 'ok' : 'partial',
          items: items.slice(0, ctx.config.xiaohongshu.maxItems),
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
          platform: 'xiaohongshu',
          sourceName: '小红书 (Tavily 实时检索)',
          queries: ['AI Agent 工作流 实战 小红书', '开源大模型 AI编程 MCP 笔记 小红书'],
          includeDomains: ['xiaohongshu.com'],
          maxResultsPerQuery: 5,
          now: ctx.now,
          fetchImpl,
        });
        return {
          platform: 'xiaohongshu',
          provider: 'Tavily Search API',
          status: items.length > 0 ? 'ok' : 'partial',
          items: items.slice(0, ctx.config.xiaohongshu.maxItems),
          durationMs: Date.now() - started,
        };
      } catch (err) {
        return {
          platform: 'xiaohongshu',
          provider: 'Tavily Search API',
          status: 'error',
          items: [],
          durationMs: Date.now() - started,
          message: (err as Error).message,
        };
      }
    }

    return {
      platform: 'xiaohongshu',
      provider: '未配置采集凭据',
      status: 'unconfigured',
      items: [],
      durationMs: Date.now() - started,
      message: '配置 TIKHUB_API_KEY、APIFY_API_TOKEN、TAVILY_API_KEY 或自建 RSSHub 即可每日拉取小红书 AI 爆款笔记。',
    };
  },
};
