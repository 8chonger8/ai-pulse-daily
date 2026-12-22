import { describe, expect, it } from 'vitest';
import { DailySnapshotSchema } from '../../shared/schema.js';
import type { PipelineEnv } from '../config.js';
import {
  extractJsonFromLlmText,
  processCandidates,
} from '../core/ai-processor.js';
import type { RankedRawItem } from '../core/dedup-and-rank.js';

const now = new Date('2026-12-21T08:00:00Z');

const sampleCandidates: RankedRawItem[] = [
  {
    id: 'github_abc123',
    platform: 'github',
    sourceName: 'GitHub Trending',
    title: 'openai/agent-sdk — Multi-agent workflow toolkit',
    content: 'Lightweight TypeScript & Python SDK for building reliable MCP-powered AI agents.',
    url: 'https://github.com/openai/agent-sdk',
    author: { name: 'openai', handle: '@openai' },
    metrics: { primaryLabel: 'Stars', primaryValue: 9800, secondaryLabel: '今日新增', secondaryValue: 1400 },
    publishedAt: now.toISOString(),
    language: 'en',
    rawTags: ['TypeScript', 'MCP'],
    topicMatchScore: 8.5,
    normalizedHotScore: 95,
  },
  {
    id: 'x_noise999',
    platform: 'x',
    sourceName: 'X',
    title: 'Random celebrity lunch photo',
    content: 'Just had a nice sandwich today.',
    url: 'https://x.com/user/status/999',
    author: { name: 'someone' },
    metrics: { primaryLabel: 'Likes', primaryValue: 300 },
    publishedAt: now.toISOString(),
    language: 'en',
    topicMatchScore: 0.2,
    normalizedHotScore: 40,
  },
];

const baseEnv: PipelineEnv = {
  LLM_BASE_URL: 'https://mock-llm.local/v1',
  LLM_MODEL: 'mock-model',
  TIKHUB_BASE_URL: 'https://api.tikhub.io',
  APIFY_X_ACTOR_ID: 'apidojo/tweet-scraper',
  APIFY_DOUYIN_ACTOR_ID: 'clockworks/tiktok-scraper',
  APIFY_XHS_ACTOR_ID: 'easyapi/rednote-xiaohongshu-search-scraper',
  X_RSSHUB_ROUTES: [],
  XHS_RSSHUB_ROUTES: [],
  DOUYIN_RSSHUB_ROUTES: [],
};

describe('ai-processor', () => {
  it('extracts JSON safely even when wrapped in markdown code fences', () => {
    const raw = '```json\n{"items":[{"id":"1","aiScore":9.1}]}\n```';
    const parsed = extractJsonFromLlmText<{ items: Array<{ id: string; aiScore: number }> }>(raw);
    expect(parsed?.items[0].aiScore).toBe(9.1);
  });

  it('gracefully falls back to rule engine when LLM_API_KEY is absent and passes Zod schema', async () => {
    const result = await processCandidates({
      candidates: sampleCandidates,
      env: baseEnv,
      date: '2026-12-21',
      now,
    });

    expect(result.aiMode).toBe('rule-fallback');
    expect(result.items.length).toBe(2);
    expect(result.items[0].category).toBe('ai-agents');

    const snapshot = DailySnapshotSchema.parse({
      date: '2026-12-21',
      generatedAt: now.toISOString(),
      aiMode: result.aiMode,
      digest: result.digest,
      platformStatuses: [],
      items: result.items,
    });
    expect(snapshot.digest.emergingKeywords.length).toBeGreaterThanOrEqual(4);
  });

  it('calls OpenAI-compatible LLM, filters irrelevant items, and builds LLM digest', async () => {
    let callCount = 0;
    const mockFetch: typeof fetch = async () => {
      callCount += 1;
      if (callCount === 1) {
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    items: [
                      {
                        id: 'github_abc123',
                        isTechRelevant: true,
                        aiScore: 9.4,
                        titleZh: 'OpenAI 开源多智能体 MCP 编排 SDK',
                        summaryZh: '提供轻量级 TypeScript 与 Python 多智能体编排框架，原生支持 MCP 工具协议与状态回溯。',
                        keyTakeaways: ['原生兼容 MCP 协议', '支持异步并发子代理调度'],
                        category: 'ai-agents',
                        tags: ['MCP', 'AI Agent', 'Open Source'],
                      },
                      {
                        id: 'x_noise999',
                        isTechRelevant: false,
                        aiScore: 1.0,
                        titleZh: '无关生活动态',
                        summaryZh: '非技术内容',
                        keyTakeaways: [],
                        category: 'industry-trends',
                        tags: [],
                      },
                    ],
                  }),
                },
              },
            ],
          }),
          { status: 200 }
        );
      }

      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  headline: 'MCP 成为多智能体工程化标准，开源 Agent 框架迎来爆发',
                  overview: '今日开源社区围绕 MCP 工具协议与轻量化多智能体编排展开热烈实践。',
                  highlights: [
                    {
                      title: 'OpenAI 开源多智能体 MCP 编排 SDK',
                      reason: '大幅降低多代理工具调用的工程接入复杂度。',
                      itemId: 'github_abc123',
                      platforms: ['github'],
                    },
                  ],
                  emergingKeywords: ['MCP', 'AI Agent', 'TypeScript', 'Open Source'],
                }),
              },
            },
          ],
        }),
        { status: 200 }
      );
    };

    const result = await processCandidates({
      candidates: sampleCandidates,
      env: { ...baseEnv, LLM_API_KEY: 'test-key' },
      date: '2026-12-21',
      now,
      fetchImpl: mockFetch,
    });

    expect(result.aiMode).toBe('llm');
    expect(result.items).toHaveLength(1);
    expect(result.items[0].titleZh).toBe('OpenAI 开源多智能体 MCP 编排 SDK');
    expect(result.digest.headline).toContain('MCP');
  });
});
