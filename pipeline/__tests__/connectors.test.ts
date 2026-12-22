import { describe, expect, it } from 'vitest';
import { loadSourcesConfig, type PipelineEnv } from '../config.js';
import { douyinConnector } from '../connectors/douyin.js';
import { parseGitHubTrendingHtml } from '../connectors/github.js';
import { parseRssOrAtomXml } from '../connectors/rss.js';
import { xConnector } from '../connectors/x.js';
import { xiaohongshuConnector } from '../connectors/xiaohongshu.js';

const config = loadSourcesConfig();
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

describe('connectors', () => {
  it('parses GitHub Trending HTML into normalized RawFeedItems', () => {
    const sampleHtml = `
      <article class="Box-row">
        <h2><a href="/deepseek-ai/DeepSeek-R2">deepseek-ai / DeepSeek-R2</a></h2>
        <p>Open-weight reasoning model with efficient MoE architecture.</p>
        <span itemprop="programmingLanguage">Python</span>
        <a href="/deepseek-ai/DeepSeek-R2/stargazers">42,500</a>
        <span class="float-sm-right">2,310 stars today</span>
      </article>
    `;

    const items = parseGitHubTrendingHtml(sampleHtml, now.toISOString());
    expect(items).toHaveLength(1);
    expect(items[0].url).toBe('https://github.com/deepseek-ai/DeepSeek-R2');
    expect(items[0].metrics.primaryValue).toBe(42500);
    expect(items[0].metrics.secondaryValue).toBe(2310);
  });

  it('parses RSS 2.0 XML feeds accurately', () => {
    const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0"><channel>
        <title>AI Lab Blog</title>
        <item>
          <title>Introducing Fast Agent Runtime</title>
          <link>https://example.ai/blog/agent-runtime</link>
          <description><![CDATA[<p>A new runtime for low-latency coding agents.</p>]]></description>
          <pubDate>Mon, 21 Dec 2026 06:00:00 GMT</pubDate>
        </item>
      </channel></rss>`;

    const items = parseRssOrAtomXml(rssXml, 'rss', 'AI Lab Blog', now.toISOString());
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('Introducing Fast Agent Runtime');
    expect(items[0].content).toContain('low-latency coding agents');
  });

  it('returns unconfigured status cleanly for X / Douyin / Xiaohongshu when no keys are set', async () => {
    const [xRes, dyRes, xhsRes] = await Promise.all([
      xConnector.run({ config, env: emptyEnv, now }),
      douyinConnector.run({ config, env: emptyEnv, now }),
      xiaohongshuConnector.run({ config, env: emptyEnv, now }),
    ]);

    expect(xRes.status).toBe('unconfigured');
    expect(dyRes.status).toBe('unconfigured');
    expect(xhsRes.status).toBe('unconfigured');
  });

  it('routes X connector to Tavily when TAVILY_API_KEY is configured', async () => {
    const mockFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          results: [
            {
              title: 'New MCP Server Benchmark on X',
              url: 'https://x.com/dev_researcher/status/123456',
              content: 'Benchmarked 12 MCP coding agents on real production repos.',
              score: 0.91,
              published_date: '2026-12-21T04:00:00Z',
            },
          ],
        }),
        { status: 200 }
      );

    const res = await xConnector.run({
      config,
      env: { ...emptyEnv, TAVILY_API_KEY: 'tvly-test' },
      now,
      fetchImpl: mockFetch,
    });

    expect(res.status).toBe('ok');
    expect(res.provider).toBe('Tavily Search API');
    expect(res.items[0].author.handle).toBe('@dev_researcher');
  });
});
