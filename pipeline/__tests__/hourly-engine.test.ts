import { describe, expect, it } from 'vitest';
import { loadSourcesConfig, type PipelineEnv } from '../config.js';
import { parseRedditListingJson } from '../connectors/reddit.js';
import { xConnector } from '../connectors/x.js';
import {
  computeHourlyVelocityTop50,
  detectAiRepo,
  type StarHistoryStore,
  type VelocityCandidate,
} from '../core/star-velocity.js';

const config = loadSourcesConfig();
const now = new Date('2026-12-21T06:00:00Z');

const baseEnv: PipelineEnv = {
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

describe('hourly X v2, Reddit, and GitHub velocity engine', () => {
  it('calls official X API v2 recent search when X_BEARER_TOKEN is set and marks past-1h posts', async () => {
    const thirtyMinsAgo = new Date(now.getTime() - 30 * 60 * 1000).toISOString();
    let capturedUrl = '';

    const mockFetch: typeof fetch = async (input) => {
      capturedUrl = String(input);
      return new Response(
        JSON.stringify({
          data: [
            {
              id: '1999000111222',
              text: 'Just released an open-source MCP agent router with 3x lower latency.',
              created_at: thirtyMinsAgo,
              author_id: 'u_42',
              public_metrics: { like_count: 850, retweet_count: 190, quote_count: 25 },
            },
          ],
          includes: {
            users: [{ id: 'u_42', name: 'Alex Builder', username: 'alex_ai' }],
          },
        }),
        { status: 200 }
      );
    };

    const res = await xConnector.run({
      config,
      env: { ...baseEnv, X_BEARER_TOKEN: 'test-x-bearer' },
      now,
      fetchImpl: mockFetch,
    });

    expect(capturedUrl).toContain('https://api.x.com/2/tweets/search/recent');
    expect(res.status).toBe('ok');
    expect(res.provider).toContain('X Official API v2');
    expect(res.items).toHaveLength(1);
    expect(res.items[0].isLastHour).toBe(true);
    expect(res.items[0].author.handle).toBe('@alex_ai');
    expect(res.items[0].metrics.primaryValue).toBe(850);
  });

  it('parses Reddit multi-subreddit JSON listings and flags last-hour AI articles', () => {
    const twentyMinsAgoSec = Math.floor((now.getTime() - 20 * 60 * 1000) / 1000);
    const fiveHoursAgoSec = Math.floor((now.getTime() - 5 * 3600 * 1000) / 1000);

    const items = parseRedditListingJson(
      {
        data: {
          children: [
            {
              data: {
                id: 'rd_fresh',
                subreddit: 'LocalLLaMA',
                subreddit_name_prefixed: 'r/LocalLLaMA',
                title: 'FP4 quantization benchmark on RTX 5090',
                selftext: 'Measured 140 tok/s with vLLM.',
                author: 'quant_guru',
                permalink: '/r/LocalLLaMA/comments/rd_fresh/fp4/',
                score: 320,
                num_comments: 44,
                created_utc: twentyMinsAgoSec,
              },
            },
            {
              data: {
                id: 'rd_older',
                subreddit: 'ClaudeAI',
                subreddit_name_prefixed: 'r/ClaudeAI',
                title: 'MCP Server tips',
                author: 'dev2',
                permalink: '/r/ClaudeAI/comments/rd_older/mcp/',
                score: 90,
                num_comments: 12,
                created_utc: fiveHoursAgoSec,
              },
            },
          ],
        },
      },
      now
    );

    expect(items).toHaveLength(2);
    expect(items[0].subreddit).toBe('r/LocalLLaMA');
    expect(items[0].isLastHour).toBe(true);
    expect(items[1].isLastHour).toBe(false);
  });

  it('computes exact measured 1-hour GitHub star velocity and ranks Top 50 cleanly', () => {
    const oneHourAgoMs = now.getTime() - 60 * 60 * 1000;
    const history: StarHistoryStore = {
      'deepseek-ai/fast-agent': [{ ts: oneHourAgoMs, stars: 5000 }],
      'org/steady-repo': [{ ts: oneHourAgoMs, stars: 10000 }],
    };

    const candidates: VelocityCandidate[] = [
      {
        fullName: 'deepseek-ai/fast-agent',
        owner: 'deepseek-ai',
        name: 'fast-agent',
        url: 'https://github.com/deepseek-ai/fast-agent',
        description: 'Fast AI coding agent',
        language: 'Python',
        stars: 5360,
        forks: 210,
        topics: ['ai', 'agent'],
      },
      {
        fullName: 'org/steady-repo',
        owner: 'org',
        name: 'steady-repo',
        url: 'https://github.com/org/steady-repo',
        description: 'General utility library',
        language: 'Go',
        stars: 10045,
        forks: 400,
        topics: ['cli'],
      },
      {
        fullName: 'neworg/viral-mcp',
        owner: 'neworg',
        name: 'viral-mcp',
        url: 'https://github.com/neworg/viral-mcp',
        description: 'Brand new MCP tool server',
        language: 'TypeScript',
        stars: 480,
        forks: 30,
        topics: ['mcp'],
        createdAt: new Date(now.getTime() - 4 * 3600 * 1000).toISOString(),
      },
    ];

    const { top50, measuredCount, updatedHistory } = computeHourlyVelocityTop50({
      candidates,
      history,
      now,
    });

    expect(measuredCount).toBe(2);
    expect(top50[0].fullName).toBe('deepseek-ai/fast-agent');
    expect(top50[0].starsPerHour).toBe(360);
    expect(top50[0].velocitySource).toBe('measured-1h');
    expect(top50[1].fullName).toBe('neworg/viral-mcp');
    expect(top50[1].starsPerHour).toBe(120);
    expect(top50[1].velocitySource).toBe('new-repo-rate');
    expect(top50[2].starsPerHour).toBe(45);
    expect(updatedHistory['deepseek-ai/fast-agent']).toHaveLength(2);
    expect(detectAiRepo('deepseek-ai/fast-agent', 'Fast AI coding agent', ['ai'])).toBe(true);
    expect(detectAiRepo('org/steady-repo', 'General utility library', ['cli'])).toBe(false);
  });
});
