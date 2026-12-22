import { describe, expect, it } from 'vitest';
import { loadKolsConfig, type PipelineEnv } from '../config.js';
import {
  attachKolMetaToItems,
  inferKolStance,
  runKolTracker,
} from '../connectors/kol.js';
import type { RawFeedItem } from '../connectors/types.js';

const kolsConfig = loadKolsConfig();
const now = new Date('2026-12-21T08:00:00Z');

const emptyEnv: PipelineEnv = {
  LLM_BASE_URL: 'https://api.deepseek.com/v1',
  LLM_MODEL: 'deepseek-chat',
  TIKHUB_BASE_URL: 'https://api.tikhub.io',
  APIFY_X_ACTOR_ID: 'apidojo/tweet-scraper',
  APIFY_DOUYIN_ACTOR_ID: 'clockworks/tiktok-scraper',
  APIFY_XHS_ACTOR_ID: 'easyapi/rednote-xiaohongshu-search-scraper',
  X_RSSHUB_ROUTES: [],
  XHS_RSSHUB_ROUTES: [],
  DOUYIN_RSSHUB_ROUTES: [],
};

describe('kol tracker', () => {
  it('loads curated China and Global tech KOLs from config/kols.json', () => {
    const china = kolsConfig.kols.filter((k) => k.region === 'china');
    const global = kolsConfig.kols.filter((k) => k.region === 'global');
    expect(china.length).toBeGreaterThanOrEqual(5);
    expect(global.length).toBeGreaterThanOrEqual(5);
  });

  it('infers KOL stance accurately from Chinese and English remarks', () => {
    expect(inferKolStance('We just open-sourced v2.0 model weights')).toBe('release');
    expect(inferKolStance('冷静反思当前 Agent 框架的五大常见误区')).toBe('cautious');
    expect(inferKolStance('Deep dive into FP8 quantization kernel latency benchmark')).toBe('technical');
  });

  it('cross-attributes raw social items to tracked KOLs automatically', () => {
    const raw: RawFeedItem[] = [
      {
        id: 'x_test1',
        platform: 'x',
        sourceName: 'X',
        title: 'Notes on LLM eval harnesses',
        content: 'Verification loops beat single-turn prompting in real coding repos.',
        url: 'https://x.com/karpathy/status/12345',
        author: { name: 'Andrej Karpathy', handle: '@karpathy' },
        metrics: { primaryLabel: 'Likes', primaryValue: 12000 },
        publishedAt: now.toISOString(),
        language: 'en',
      },
    ];

    const enriched = attachKolMetaToItems(raw, kolsConfig.kols);
    expect(enriched[0].kolMeta?.kolId).toBe('karpathy');
    expect(enriched[0].kolMeta?.region).toBe('global');
    expect(enriched[0].kolMeta?.keyQuote).toContain('Verification loops');
  });

  it('fetches KOL direct RSS feeds cleanly with mocked XML responses', async () => {
    const mockAtom = `<?xml version="1.0" encoding="UTF-8"?>
      <feed xmlns="http://www.w3.org/2005/Atom">
        <title>Blog</title>
        <entry>
          <title>Building Reliable Coding Agents</title>
          <link rel="alternate" href="https://example.com/agents-2026" />
          <summary>Structured verification harnesses dramatically cut agent hallucinations.</summary>
          <published>2026-12-21T03:00:00Z</published>
        </entry>
      </feed>`;

    const mockFetch: typeof fetch = async () => new Response(mockAtom, { status: 200 });
    const summary = await runKolTracker({
      kolsConfig: {
        maxKolItems: 10,
        kols: kolsConfig.kols.filter((k) => k.id === 'baoyu' || k.id === 'simonw'),
      },
      env: emptyEnv,
      now,
      fetchImpl: mockFetch,
    });

    expect(summary.liveRssHits).toBe(2);
    expect(summary.items.every((i) => Boolean(i.kolMeta))).toBe(true);
  });
});
