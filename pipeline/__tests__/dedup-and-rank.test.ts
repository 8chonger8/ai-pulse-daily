import { describe, expect, it } from 'vitest';
import { loadSourcesConfig } from '../config.js';
import type { RawFeedItem } from '../connectors/types.js';
import {
  canonicalizeUrl,
  computeTopicMatchScore,
  dedupAndRankItems,
  normalizePlatformScores,
} from '../core/dedup-and-rank.js';

const config = loadSourcesConfig();
const now = new Date('2026-12-21T08:00:00Z');

function makeItem(overrides: Partial<RawFeedItem>): RawFeedItem {
  return {
    id: overrides.id ?? 'id_1',
    platform: overrides.platform ?? 'github',
    sourceName: overrides.sourceName ?? 'GitHub',
    title: overrides.title ?? 'DeepSeek MCP Coding Agent',
    content: overrides.content ?? 'Open source LLM agent framework using MCP and RAG',
    url: overrides.url ?? 'https://github.com/org/repo',
    author: overrides.author ?? { name: 'org' },
    metrics: overrides.metrics ?? { primaryLabel: 'Stars', primaryValue: 1200 },
    publishedAt: overrides.publishedAt ?? now.toISOString(),
    language: overrides.language ?? 'en',
    ...overrides,
  };
}

describe('dedup-and-rank', () => {
  it('strips tracking query params and normalizes trailing slash', () => {
    const a = canonicalizeUrl('https://github.com/OpenAI/Swarm/?utm_source=x&ref=hn#readme');
    const b = canonicalizeUrl('https://github.com/OpenAI/Swarm');
    expect(a).toBe(b);
  });

  it('filters noise blocklist items and boosts AI topic keywords', () => {
    const noise = computeTopicMatchScore(
      makeItem({ title: '今日星座运势与明星八卦', content: '减肥食谱推荐' }),
      config.aiTopicKeywords
    );
    expect(noise.blocked).toBe(true);

    const aiHit = computeTopicMatchScore(
      makeItem({ title: 'DeepSeek Agent with MCP', content: 'vLLM FP8 inference' }),
      config.aiTopicKeywords
    );
    expect(aiHit.blocked).toBe(false);
    expect(aiHit.score).toBeGreaterThanOrEqual(5);
  });

  it('deduplicates same-day URLs and skips recent historical URLs unless surging', () => {
    const items = [
      makeItem({ id: 'a1', url: 'https://github.com/org/dup?utm_source=a', metrics: { primaryLabel: 'Stars', primaryValue: 500 } }),
      makeItem({ id: 'a2', url: 'https://github.com/org/dup?utm_source=b', metrics: { primaryLabel: 'Stars', primaryValue: 500 } }),
      makeItem({ id: 'old1', url: 'https://github.com/org/seen-yesterday', title: 'Seen Yesterday LLM', metrics: { primaryLabel: 'Stars', primaryValue: 800, secondaryLabel: '今日新增', secondaryValue: 50 } }),
      makeItem({ id: 'surge1', url: 'https://github.com/org/surging-today', title: 'Surging Today Agent', metrics: { primaryLabel: 'Stars', primaryValue: 4000, secondaryLabel: '今日新增', secondaryValue: 1200 } }),
    ];

    const recent = new Set([
      canonicalizeUrl('https://github.com/org/seen-yesterday'),
      canonicalizeUrl('https://github.com/org/surging-today'),
    ]);

    const ranked = dedupAndRankItems({ items, recentUrls: recent, config, now });
    const ids = ranked.map((r) => r.id);
    expect(ids).toContain('a1');
    expect(ids).not.toContain('a2');
    expect(ids).not.toContain('old1');
    expect(ids).toContain('surge1');
  });

  it('normalizes scores across platforms with vastly different metric scales', () => {
    const items = [
      makeItem({ id: 'gh_low', platform: 'github', metrics: { primaryLabel: 'Stars', primaryValue: 200 } }),
      makeItem({ id: 'gh_high', platform: 'github', metrics: { primaryLabel: 'Stars', primaryValue: 50000 } }),
      makeItem({ id: 'dy_low', platform: 'douyin', metrics: { primaryLabel: '点赞', primaryValue: 1000 } }),
      makeItem({ id: 'dy_high', platform: 'douyin', metrics: { primaryLabel: '点赞', primaryValue: 900000 } }),
    ];

    const scoreMap = normalizePlatformScores(items, now);
    expect(scoreMap.get('gh_high')!).toBeGreaterThan(scoreMap.get('gh_low')!);
    expect(scoreMap.get('dy_high')!).toBeGreaterThan(scoreMap.get('dy_low')!);
    expect(scoreMap.get('gh_high')!).toBeLessThanOrEqual(100);
    expect(scoreMap.get('dy_low')!).toBeGreaterThanOrEqual(15);
  });
});
