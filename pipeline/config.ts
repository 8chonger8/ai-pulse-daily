import fs from 'node:fs';
import path from 'node:path';

export interface RssFeedConfig {
  name: string;
  url: string;
}

export interface SourcesConfig {
  maxArchiveDays: number;
  dedupLookbackDays: number;
  maxItemsPerPlatform: number;
  maxTotalItems: number;
  aiTopicKeywords: {
    highWeight: string[];
    mediumWeight: string[];
    noiseBlocklist: string[];
  };
  github: {
    enabled: boolean;
    searchQueries: string[];
    maxItems: number;
  };
  hackernews: {
    enabled: boolean;
    topStoriesScan: number;
    minScore: number;
    maxItems: number;
  };
  huggingface: {
    enabled: boolean;
    maxItems: number;
  };
  x: {
    enabled: boolean;
    officialQuery?: string;
    queries: string[];
    maxItems: number;
  };
  reddit?: {
    enabled: boolean;
    subreddits: string[];
    maxItems: number;
  };
  douyin: {
    enabled: boolean;
    keywords: string[];
    maxItems: number;
  };
  xiaohongshu: {
    enabled: boolean;
    keywords: string[];
    maxItems: number;
  };
  rss: {
    enabled: boolean;
    maxItems: number;
    feeds: RssFeedConfig[];
  };
}

export interface PipelineEnv {
  LLM_API_KEY?: string;
  LLM_BASE_URL: string;
  LLM_MODEL: string;
  GITHUB_TOKEN?: string;
  X_BEARER_TOKEN?: string;
  REDDIT_CLIENT_ID?: string;
  REDDIT_CLIENT_SECRET?: string;
  TAVILY_API_KEY?: string;
  TIKHUB_API_KEY?: string;
  TIKHUB_BASE_URL: string;
  APIFY_API_TOKEN?: string;
  APIFY_X_ACTOR_ID: string;
  APIFY_DOUYIN_ACTOR_ID: string;
  APIFY_XHS_ACTOR_ID: string;
  RSSHUB_BASE_URL?: string;
  X_RSSHUB_ROUTES: string[];
  XHS_RSSHUB_ROUTES: string[];
  DOUYIN_RSSHUB_ROUTES: string[];
}

export function loadDotEnv(rootDir: string = process.cwd()): void {
  const envPath = path.join(rootDir, '.env');
  if (!fs.existsSync(envPath)) return;

  const content = fs.readFileSync(envPath, 'utf-8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function splitCsv(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function loadPipelineEnv(): PipelineEnv {
  loadDotEnv();
  return {
    LLM_API_KEY: process.env.LLM_API_KEY?.trim() || undefined,
    LLM_BASE_URL: (process.env.LLM_BASE_URL?.trim() || 'https://api.deepseek.com/v1').replace(/\/+$/, ''),
    LLM_MODEL: process.env.LLM_MODEL?.trim() || 'deepseek-chat',
    GITHUB_TOKEN: process.env.GITHUB_TOKEN?.trim() || undefined,
    X_BEARER_TOKEN: process.env.X_BEARER_TOKEN?.trim() || undefined,
    REDDIT_CLIENT_ID: process.env.REDDIT_CLIENT_ID?.trim() || undefined,
    REDDIT_CLIENT_SECRET: process.env.REDDIT_CLIENT_SECRET?.trim() || undefined,
    TAVILY_API_KEY: process.env.TAVILY_API_KEY?.trim() || undefined,
    TIKHUB_API_KEY: process.env.TIKHUB_API_KEY?.trim() || undefined,
    TIKHUB_BASE_URL: (process.env.TIKHUB_BASE_URL?.trim() || 'https://api.tikhub.io').replace(/\/+$/, ''),
    APIFY_API_TOKEN: process.env.APIFY_API_TOKEN?.trim() || undefined,
    APIFY_X_ACTOR_ID: process.env.APIFY_X_ACTOR_ID?.trim() || 'apidojo/tweet-scraper',
    APIFY_DOUYIN_ACTOR_ID: process.env.APIFY_DOUYIN_ACTOR_ID?.trim() || 'clockworks/tiktok-scraper',
    APIFY_XHS_ACTOR_ID:
      process.env.APIFY_XHS_ACTOR_ID?.trim() || 'easyapi/rednote-xiaohongshu-search-scraper',
    RSSHUB_BASE_URL: process.env.RSSHUB_BASE_URL?.trim()?.replace(/\/+$/, '') || undefined,
    X_RSSHUB_ROUTES: splitCsv(process.env.X_RSSHUB_ROUTES),
    XHS_RSSHUB_ROUTES: splitCsv(process.env.XHS_RSSHUB_ROUTES),
    DOUYIN_RSSHUB_ROUTES: splitCsv(process.env.DOUYIN_RSSHUB_ROUTES),
  };
}

export interface KolProfileConfig {
  id: string;
  name: string;
  nameZh: string;
  region: 'china' | 'global';
  role: string;
  focus: string[];
  avatarFallback?: string;
  accentHex?: string;
  channels: {
    xHandle?: string;
    github?: string;
    rssUrl?: string;
    douyinKeyword?: string;
    xiaohongshuKeyword?: string;
    searchKeywords?: string[];
  };
}

export interface KolsConfig {
  maxKolItems: number;
  kols: KolProfileConfig[];
}

export function loadSourcesConfig(rootDir: string = process.cwd()): SourcesConfig {
  const configPath = path.join(rootDir, 'config', 'sources.json');
  const raw = fs.readFileSync(configPath, 'utf-8');
  return JSON.parse(raw) as SourcesConfig;
}

export interface YoutubeChannelConfig {
  id: string;
  name: string;
  role: string;
  region: 'china' | 'global';
  channelId: string;
  defaultTopic: 'kol-talk' | 'ai-trends' | 'career-hiring' | 'tech-demo';
  accentHex?: string;
}

export interface VideosConfig {
  maxYoutubeItems: number;
  maxBilibiliItems: number;
  youtubeChannels: YoutubeChannelConfig[];
  bilibiliPartitions: Array<{ rid: number; label: string }>;
  bilibiliFilterKeywords: string[];
}

export function loadKolsConfig(rootDir: string = process.cwd()): KolsConfig {
  const configPath = path.join(rootDir, 'config', 'kols.json');
  if (!fs.existsSync(configPath)) {
    return { maxKolItems: 16, kols: [] };
  }
  const raw = fs.readFileSync(configPath, 'utf-8');
  return JSON.parse(raw) as KolsConfig;
}

export function loadVideosConfig(rootDir: string = process.cwd()): VideosConfig {
  const configPath = path.join(rootDir, 'config', 'videos.json');
  if (!fs.existsSync(configPath)) {
    return {
      maxYoutubeItems: 16,
      maxBilibiliItems: 10,
      youtubeChannels: [],
      bilibiliPartitions: [],
      bilibiliFilterKeywords: [],
    };
  }
  const raw = fs.readFileSync(configPath, 'utf-8');
  return JSON.parse(raw) as VideosConfig;
}
