import crypto from 'node:crypto';
import type { KolMeta, PlatformId } from '../../shared/schema.js';
import type { PipelineEnv, SourcesConfig } from '../config.js';

export interface RawFeedItem {
  id: string;
  platform: PlatformId;
  sourceName: string;
  isDemo?: boolean;
  title: string;
  content: string;
  url: string;
  author: {
    name: string;
    handle?: string;
    avatarUrl?: string;
  };
  kolMeta?: KolMeta;
  media?: {
    type: 'image' | 'video' | 'repo_card' | 'none';
    thumbnailUrl?: string;
    durationSec?: number;
    embedUrl?: string;
    videoId?: string;
    videoTopic?: 'kol-talk' | 'ai-trends' | 'career-hiring' | 'tech-demo';
  };
  metrics: {
    primaryLabel: string;
    primaryValue: number;
    secondaryLabel?: string;
    secondaryValue?: number;
  };
  publishedAt: string;
  isLastHour?: boolean;
  subreddit?: string;
  language: 'zh' | 'en' | 'other';
  rawTags?: string[];
}

export interface ConnectorResult {
  platform: PlatformId;
  provider: string;
  status: 'ok' | 'partial' | 'unconfigured' | 'error' | 'demo';
  items: RawFeedItem[];
  durationMs: number;
  message?: string;
}

export interface ConnectorContext {
  config: SourcesConfig;
  env: PipelineEnv;
  now: Date;
  fetchImpl?: typeof fetch;
}

export interface SourceConnector {
  platform: PlatformId;
  run(ctx: ConnectorContext): Promise<ConnectorResult>;
}

export function stableHashId(platform: PlatformId, uniqueKey: string): string {
  const digest = crypto.createHash('sha1').update(`${platform}:${uniqueKey}`).digest('hex');
  return `${platform}_${digest.slice(0, 12)}`;
}

export function detectLanguage(text: string): 'zh' | 'en' | 'other' {
  const chineseChars = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const latinChars = (text.match(/[a-zA-Z]/g) || []).length;
  if (chineseChars >= 4 && chineseChars * 2 >= latinChars) return 'zh';
  if (latinChars >= 6) return 'en';
  return chineseChars > 0 ? 'zh' : 'other';
}

export function cleanText(input: string | undefined | null, maxLength = 600): string {
  if (!input) return '';
  const stripped = input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(
      /<\/?(?:p|div|span|br|hr|a|img|figure|figcaption|ul|ol|li|h[1-6]|strong|em|b|i|u|code|pre|blockquote|table|thead|tbody|tr|td|th|section|article|iframe)\b[^>]*>/gi,
      ' '
    )
    .replace(/&nbsp;/gi, ' ')
    .replace(/&ldquo;/gi, '“')
    .replace(/&rdquo;/gi, '”')
    .replace(/&lsquo;/gi, '‘')
    .replace(/&rsquo;/gi, '’')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&hellip;/gi, '…')
    .replace(/&middot;/gi, '·')
    .replace(/&(?:zwnj|zwj|lrm|rlm);/gi, '')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/[\u200b-\u200f\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return stripped.length > maxLength ? `${stripped.slice(0, maxLength - 1)}…` : stripped;
}

export async function fetchWithRetry(
  url: string,
  options: RequestInit & { timeoutMs?: number; retries?: number; fetchImpl?: typeof fetch } = {}
): Promise<Response> {
  const { timeoutMs = 18000, retries = 2, fetchImpl = fetch, ...init } = options;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers = new Headers(init.headers);
      if (!headers.has('User-Agent')) {
        headers.set(
          'User-Agent',
          'Mozilla/5.0 (compatible; AIPulseDailyBot/1.0; +https://github.com/ai-pulse-daily)'
        );
      }
      const res = await fetchImpl(url, {
        ...init,
        headers,
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429)) {
        return res;
      }
      lastError = new Error(`HTTP ${res.status} for ${url}`);
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
    }

    if (attempt < retries) {
      await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
