import type { VideoTopic } from '../../shared/schema.js';
import { loadVideosConfig } from '../config.js';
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
import { classifyVideoTopic } from './youtube.js';

export interface BilibiliApiVideo {
  bvid?: string;
  title?: string;
  desc?: string;
  pic?: string;
  duration?: number;
  pubdate?: number;
  tname?: string;
  owner?: {
    mid?: number;
    name?: string;
    face?: string;
  };
  stat?: {
    view?: number;
    like?: number;
    danmaku?: number;
    reply?: number;
    favorite?: number;
  };
}

interface BilibiliApiResponse {
  code?: number;
  message?: string;
  data?: {
    list?: BilibiliApiVideo[];
  };
}

const BILI_STRONG_AI_OR_CAREER_RE =
  /(?<![a-z0-9])(ai|aigc|llm|gpt-?\d*o?|claude|gemini|deepseek|qwen|agent|openai|anthropic|nvidia|mcp|cursor|copilot|sora)(?![a-z0-9])|人工智能|大模型|智能体|具身智能|人形机器人|程序员|写代码|写程序|招聘|求职|薪资|年薪|裁员|面试|职场|校招|社招|大模型趋势|开源模型/i;

const BILI_NOISE_RE =
  /原神|蒙德|游戏本|雷蛇|外设|耳机|手机评测|轻薄本|续航|OLED|探店|Vlog|穿搭|美妆|动漫|二次元/i;

function matchKeywordBoundary(haystack: string, kw: string): boolean {
  const clean = kw.trim().toLowerCase();
  if (!clean) return false;
  if (/^[a-z0-9_-]+$/.test(clean)) {
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i').test(haystack);
  }
  return haystack.includes(clean);
}

function normalizeHttpsUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  return trimmed.replace(/^http:\/\//i, 'https://');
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
      return '技术实测';
  }
}

export function parseBilibiliRankingList(
  list: BilibiliApiVideo[],
  sourceLabel: string,
  filterKeywords: string[],
  nowIso: string
): Array<RawFeedItem & { _matchScore: number }> {
  const nowMs = Date.parse(nowIso);
  const lowerKeywords = filterKeywords.map((k) => k.toLowerCase());
  const parsed: Array<RawFeedItem & { _matchScore: number }> = [];

  for (const item of list) {
    const bvid = item.bvid?.trim();
    const title = cleanText(item.title, 150);
    if (!bvid || !title) continue;

    const desc = cleanText(item.desc, 480);
    const tname = cleanText(item.tname, 30);
    const authorName = cleanText(item.owner?.name, 50) || 'B站科技 UP主';
    const titleAndAuthor = `${title} ${authorName} ${tname}`;
    const haystack = `${title} ${desc} ${tname} ${authorName}`.toLowerCase();

    if (BILI_NOISE_RE.test(title) && !BILI_STRONG_AI_OR_CAREER_RE.test(title)) {
      continue;
    }

    let kwHits = 0;
    for (const kw of lowerKeywords) {
      if (matchKeywordBoundary(haystack, kw)) kwHits += 1;
    }

    const strongTitleHit = BILI_STRONG_AI_OR_CAREER_RE.test(titleAndAuthor);
    const strongFullHit = BILI_STRONG_AI_OR_CAREER_RE.test(haystack);
    if (!strongTitleHit && !(strongFullHit && kwHits >= 2)) {
      continue;
    }

    const pubMs =
      typeof item.pubdate === 'number' && item.pubdate > 0
        ? item.pubdate * 1000
        : nowMs;
    const publishedAt = new Date(pubMs).toISOString();
    const isLastHour = nowMs - pubMs <= 3_600_000;

    const views = Math.max(0, Number(item.stat?.view ?? 0));
    const likes = Math.max(0, Number(item.stat?.like ?? 0));
    const videoTopic = classifyVideoTopic(`${title} ${desc}`, 'ai-trends');

    const content =
      desc && desc !== '-' && desc.length >= 12
        ? desc
        : `${sourceLabel} 热门视频（UP主：${authorName}，分区：${tname || '科技知识'}）：${title}`;

    const rawTags = [
      topicTagLabel(videoTopic),
      'B站',
      ...(tname ? [tname] : []),
    ];

    const matchScore =
      kwHits * 2.2 +
      (strongTitleHit ? 5 : strongFullHit ? 3 : 0) +
      (videoTopic === 'career-hiring' ? 3.5 : videoTopic === 'kol-talk' ? 2.5 : 1.5) +
      Math.log10(1 + views);

    const detectedLang = detectLanguage(title) === 'zh' ? 'zh' : detectLanguage(`${title} ${content}`);

    parsed.push({
      id: stableHashId('bilibili', bvid),
      platform: 'bilibili',
      sourceName: sourceLabel,
      title,
      content,
      url: `https://www.bilibili.com/video/${bvid}`,
      author: {
        name: authorName,
        avatarUrl: normalizeHttpsUrl(item.owner?.face),
      },
      media: {
        type: 'video',
        thumbnailUrl: normalizeHttpsUrl(item.pic),
        durationSec:
          typeof item.duration === 'number' && item.duration > 0 ? item.duration : undefined,
        embedUrl: `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(
          bvid
        )}&high_quality=1&autoplay=0&danmaku=0`,
        videoId: bvid,
        videoTopic,
      },
      metrics: {
        primaryLabel: '播放',
        primaryValue: Math.max(views, 100),
        ...(likes > 0 ? { secondaryLabel: '点赞', secondaryValue: likes } : {}),
      },
      publishedAt,
      isLastHour,
      language: detectedLang,
      rawTags,
      _matchScore: matchScore,
    });
  }

  return parsed;
}

export const bilibiliConnector: SourceConnector = {
  platform: 'bilibili',
  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const started = Date.now();
    const fetchImpl = ctx.fetchImpl ?? fetch;
    const videosConfig = loadVideosConfig();
    const nowIso = ctx.now.toISOString();

    const headers = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      Referer: 'https://www.bilibili.com',
      Accept: 'application/json, text/plain, */*',
    };

    const endpoints: Array<{ url: string; label: string }> = [
      ...videosConfig.bilibiliPartitions.map((p) => ({
        url: `https://api.bilibili.com/x/web-interface/ranking/v2?rid=${p.rid}&type=all`,
        label: p.label,
      })),
      {
        url: 'https://api.bilibili.com/x/web-interface/popular?ps=40&pn=1',
        label: 'B站全站综合热门',
      },
    ];

    const byBvid = new Map<string, RawFeedItem & { _matchScore: number }>();
    let okEndpoints = 0;

    await Promise.allSettled(
      endpoints.map(async (ep) => {
        try {
          const res = await fetchWithRetry(ep.url, {
            fetchImpl,
            headers,
            timeoutMs: 12000,
            retries: 1,
          });
          if (!res.ok) return;
          const json = (await res.json()) as BilibiliApiResponse;
          if (json.code !== 0 || !Array.isArray(json.data?.list)) return;
          okEndpoints += 1;
          const matched = parseBilibiliRankingList(
            json.data.list,
            ep.label,
            videosConfig.bilibiliFilterKeywords,
            nowIso
          );
          for (const item of matched) {
            const key = item.media?.videoId || item.id;
            const existing = byBvid.get(key);
            if (!existing || item._matchScore > existing._matchScore) {
              byBvid.set(key, item);
            }
          }
        } catch {
          // isolate single endpoint errors
        }
      })
    );

    const ranked = Array.from(byBvid.values())
      .sort((a, b) => b._matchScore - a._matchScore)
      .slice(0, videosConfig.maxBilibiliItems)
      .map(({ _matchScore: _, ...rest }) => rest);

    return {
      platform: 'bilibili',
      provider: 'B站科技/知识热榜公开接口 (免登录直连)',
      status: ranked.length > 0 ? 'ok' : okEndpoints > 0 ? 'partial' : 'error',
      items: ranked,
      durationMs: Date.now() - started,
      message:
        ranked.length > 0
          ? `从 ${okEndpoints} 个 B站热榜筛选出 ${ranked.length} 条 AI 趋势/招聘/科技视频`
          : 'B站热榜暂未匹配到相关 AI/招聘视频',
    };
  },
};
