import { XMLParser } from 'fast-xml-parser';
import type { VideoTopic } from '../../shared/schema.js';
import { loadVideosConfig, type YoutubeChannelConfig } from '../config.js';
import { extractKeyQuote, inferKolStance } from './kol.js';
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
  processEntities: false,
  trimValues: true,
});

const CAREER_HIRING_VIDEO_RE =
  /\b(hiring|hire|job|jobs|salary|layoff|layoffs|career|interview|recruit|intern|compensation|leetcode|resume|workplace|promotion|junior|senior engineer|software engineer|replace programmers|coding job|tech job)\b|招聘|求职|薪资|年薪|裁员|面试|校招|社招|大厂|跳槽|职场|就业|转行|程序员出路/i;

const AI_TRENDS_VIDEO_RE =
  /\b(trend|trends|future|2025|2026|2027|agi|asi|forecast|prediction|state of ai|benchmark|agent|agentic|reasoning|scaling|paradigm|breakthrough|frontier|shift|market|bubble|economy|disrupt|superintelligence|world model|robotics)\b|趋势|未来|风向|预测|格局|爆发|拐点|商业化|变革|时代|洗牌|大模型|智能体/i;

const KOL_TALK_VIDEO_RE =
  /\b(podcast|conversation|fireside|keynote|talk|speech|episode|q&a|ama|panel|lex fridman|dwarkesh|ceo|founder|chief scientist)\b|访谈|对谈|演讲|发言|专访|圆桌|播客|对话/i;

export function classifyVideoTopic(text: string, fallback: VideoTopic = 'ai-trends'): VideoTopic {
  if (CAREER_HIRING_VIDEO_RE.test(text)) return 'career-hiring';
  if (KOL_TALK_VIDEO_RE.test(text)) return 'kol-talk';
  if (AI_TRENDS_VIDEO_RE.test(text)) return 'ai-trends';
  return fallback === 'career-hiring' ? 'ai-trends' : fallback;
}

function asArray<T>(val: T | T[] | undefined): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function extractVideoId(entry: Record<string, unknown>, linkUrl: string): string {
  const direct = entry['yt:videoId'];
  if (typeof direct === 'string' && direct.trim()) return direct.trim();

  const rawId = typeof entry.id === 'string' ? entry.id : '';
  if (rawId.startsWith('yt:video:')) {
    return rawId.slice('yt:video:'.length).trim();
  }

  try {
    const u = new URL(linkUrl);
    const v = u.searchParams.get('v');
    if (v) return v;
    const shortsMatch = u.pathname.match(/\/shorts\/([A-Za-z0-9_-]{6,})/);
    if (shortsMatch) return shortsMatch[1];
  } catch {
    // ignore URL parse error
  }
  return '';
}

function extractHref(linkField: unknown): string {
  if (typeof linkField === 'string') return linkField;
  if (Array.isArray(linkField)) {
    const alt = linkField.find(
      (l) => typeof l === 'object' && l !== null && (l as Record<string, unknown>)['@_rel'] === 'alternate'
    );
    const first = alt ?? linkField[0];
    if (typeof first === 'object' && first !== null) {
      return String((first as Record<string, unknown>)['@_href'] ?? '');
    }
  }
  if (typeof linkField === 'object' && linkField !== null) {
    return String((linkField as Record<string, unknown>)['@_href'] ?? '');
  }
  return '';
}

function topicTagLabel(topic: VideoTopic): string {
  switch (topic) {
    case 'career-hiring':
      return 'AI招聘职场';
    case 'ai-trends':
      return 'AI趋势';
    case 'kol-talk':
      return '大V发言';
    default:
      return '技术演示';
  }
}

export function parseYoutubeAtomXml(
  xml: string,
  channel: YoutubeChannelConfig,
  nowIso: string
): RawFeedItem[] {
  const doc = xmlParser.parse(xml) as {
    feed?: {
      entry?: Record<string, unknown> | Array<Record<string, unknown>>;
    };
  };
  const entries = asArray(doc?.feed?.entry);
  const nowMs = Date.parse(nowIso);
  const items: RawFeedItem[] = [];

  for (const entry of entries) {
    const rawLink = extractHref(entry.link);
    const videoId = extractVideoId(entry, rawLink);
    if (!videoId) continue;

    // Skip YouTube Shorts only if title is empty; keep meaningful clips
    const title = cleanText(typeof entry.title === 'string' ? entry.title : '', 160);
    if (!title) continue;

    const mediaGroup = (entry['media:group'] ?? {}) as Record<string, unknown>;
    const rawDesc =
      typeof mediaGroup['media:description'] === 'string' ? mediaGroup['media:description'] : '';
    const content = cleanText(rawDesc, 540) || `${channel.name}（${channel.role}）最新视频分享：${title}`;

    const mediaCommunity = (mediaGroup['media:community'] ?? {}) as Record<string, unknown>;
    const stats = (mediaCommunity['media:statistics'] ?? {}) as Record<string, unknown>;
    const rating = (mediaCommunity['media:starRating'] ?? {}) as Record<string, unknown>;
    const views = Number(stats['@_views'] ?? 0) || 0;
    const ratingCount = Number(rating['@_count'] ?? 0) || 0;

    const rawThumbObj = mediaGroup['media:thumbnail'] as Record<string, unknown> | undefined;
    const fallbackThumb =
      typeof rawThumbObj?.['@_url'] === 'string' ? rawThumbObj['@_url'] : undefined;
    const thumbnailUrl = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
    const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`;

    const pubRaw =
      (typeof entry.published === 'string' && entry.published) ||
      (typeof entry.updated === 'string' && entry.updated) ||
      nowIso;
    const parsedPub = Date.parse(pubRaw);
    const publishedAt = Number.isNaN(parsedPub) ? nowIso : new Date(parsedPub).toISOString();
    const isLastHour = !Number.isNaN(parsedPub) && nowMs - parsedPub <= 3_600_000;

    const videoTopic = classifyVideoTopic(`${title} ${content}`, channel.defaultTopic);
    const avatarFallback = channel.name
      .split(/\s+/)
      .map((p) => p[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase();

    items.push({
      id: stableHashId('youtube', videoId),
      platform: 'youtube',
      sourceName: `YouTube · ${channel.name}`,
      title,
      content,
      url: canonicalUrl,
      author: {
        name: channel.name,
        handle: `@${channel.id}`,
      },
      kolMeta: {
        kolId: channel.id,
        name: channel.name,
        region: channel.region,
        role: channel.role,
        avatarFallback: avatarFallback || channel.name.slice(0, 2),
        accentHex: channel.accentHex || '#ff0033',
        keyQuote: extractKeyQuote(title, content),
        stance: inferKolStance(`${title} ${content}`),
      },
      media: {
        type: 'video',
        thumbnailUrl: thumbnailUrl || fallbackThumb,
        embedUrl,
        videoId,
        videoTopic,
      },
      metrics: {
        primaryLabel: '观看',
        primaryValue: Math.max(views, 100),
        ...(ratingCount > 0
          ? { secondaryLabel: '点赞', secondaryValue: ratingCount }
          : {}),
      },
      publishedAt,
      isLastHour,
      language: detectLanguage(`${title} ${content}`),
      rawTags: [topicTagLabel(videoTopic), 'YouTube', channel.name],
    });
  }

  return items;
}

function pickChannelVideos(entries: RawFeedItem[]): RawFeedItem[] {
  if (entries.length === 0) return [];
  const chosen: RawFeedItem[] = [];
  const recentPool = entries.slice(0, 6);

  // Always take the newest video from this KOL channel
  chosen.push(recentPool[0]);

  // Prefer a second recent video that focuses on AI hiring/career or AI trends
  const focusedSecond = recentPool
    .slice(1)
    .find(
      (item) =>
        item.media?.videoTopic === 'career-hiring' || item.media?.videoTopic === 'ai-trends'
    );
  if (focusedSecond) {
    chosen.push(focusedSecond);
  } else if (recentPool[1]) {
    chosen.push(recentPool[1]);
  }

  return chosen;
}

export const youtubeConnector: SourceConnector = {
  platform: 'youtube',
  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const started = Date.now();
    const fetchImpl = ctx.fetchImpl ?? fetch;
    const videosConfig = loadVideosConfig();
    const channels = videosConfig.youtubeChannels;
    const nowIso = ctx.now.toISOString();

    if (channels.length === 0) {
      return {
        platform: 'youtube',
        provider: 'YouTube 官方频道 Atom 流',
        status: 'unconfigured',
        items: [],
        durationMs: Date.now() - started,
        message: 'config/videos.json 未配置 YouTube 大V频道列表',
      };
    }

    const collected: RawFeedItem[] = [];
    let okChannels = 0;

    await Promise.allSettled(
      channels.map(async (channel) => {
        try {
          const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(
            channel.channelId
          )}`;
          const res = await fetchWithRetry(feedUrl, {
            fetchImpl,
            timeoutMs: 12000,
            retries: 1,
            headers: {
              Accept: 'application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
            },
          });
          if (!res.ok) return;
          const xml = await res.text();
          const parsed = parseYoutubeAtomXml(xml, channel, nowIso);
          if (parsed.length > 0) {
            okChannels += 1;
            collected.push(...pickChannelVideos(parsed));
          }
        } catch {
          // isolate single channel errors
        }
      })
    );

    const nowMs = ctx.now.getTime();
    const scoreVideo = (v: RawFeedItem) => {
      const ageDays = Math.min(45, Math.max(0, (nowMs - Date.parse(v.publishedAt)) / 86_400_000));
      const topicBoost =
        v.media?.videoTopic === 'career-hiring'
          ? 2.2
          : v.media?.videoTopic === 'ai-trends'
            ? 1.4
            : 1.0;
      return Math.log10(1 + v.metrics.primaryValue) * 1.15 - ageDays * 0.04 + topicBoost;
    };

    // Guarantee at least 1 top video per active KOL channel first, then fill remaining slots by score
    const primaryPerChannel = new Map<string, RawFeedItem>();
    const extras: RawFeedItem[] = [];
    for (const v of collected) {
      const chKey = v.kolMeta?.kolId || v.author.name;
      if (!primaryPerChannel.has(chKey)) {
        primaryPerChannel.set(chKey, v);
      } else {
        extras.push(v);
      }
    }
    const primaryList = Array.from(primaryPerChannel.values()).sort(
      (a, b) => scoreVideo(b) - scoreVideo(a)
    );
    extras.sort((a, b) => scoreVideo(b) - scoreVideo(a));

    const capped = [...primaryList, ...extras].slice(0, videosConfig.maxYoutubeItems);
    const status =
      capped.length === 0
        ? 'error'
        : okChannels >= Math.ceil(channels.length * 0.7)
          ? 'ok'
          : 'partial';

    return {
      platform: 'youtube',
      provider: 'YouTube 官方频道 Atom 流 (零 Key 直连)',
      status,
      items: capped,
      durationMs: Date.now() - started,
      message: `直连 ${okChannels}/${channels.length} 个顶级 AI 大V与官方频道`,
    };
  },
};
