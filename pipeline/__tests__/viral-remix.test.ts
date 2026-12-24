import { describe, expect, it } from 'vitest';
import type { FeedItem } from '../../shared/schema.js';
import {
  buildRuleViralRemix,
  classifyViralTopicType,
  computeViralPotentialScore,
  craftAttractiveHook,
  craftChineseTitle,
  inferUseCases,
  pickDailyViralCandidates,
  sanitizeEditorialText,
} from '../../shared/viral-remix.js';

const sampleHiringItem: FeedItem = {
  id: 'x_hiring_1',
  platform: 'x',
  sourceName: 'X',
  isDemo: false,
  titleZh: '硅谷一线大厂最新 AI 招聘标准曝光：不再考八股文，现场用 Agent 交付系统',
  originalTitle: 'AI engineering hiring standards in 2026',
  attractiveHook: '直击 AI 时代招聘与薪资结构变化，拆解高溢价核心技能。',
  summaryZh: '硅谷一线 AI 实验室正在全面改革技术面试流程。',
  useCases: ['准备 AI 岗位跳槽与薪资谈判的开发者', '想调整技术栈避开替代风险的职场人'],
  keyTakeaways: ['不再死记硬背八股文', '系统架构品味溢价 35%+'],
  url: 'https://x.com/example/status/1',
  author: { name: 'Hiring Pulse', handle: '@sv_hiring' },
  metrics: { primaryLabel: 'Likes', primaryValue: 9800, secondaryLabel: 'Reposts', secondaryValue: 2600 },
  category: 'industry-trends',
  tags: ['AI招聘', '大厂面试'],
  aiScore: 9.1,
  viralScore: 95,
  normalizedHotScore: 94,
  publishedAt: '2026-12-22T07:00:00Z',
  fetchedAt: '2026-12-22T07:30:00Z',
  isLastHour: true,
  language: 'zh',
};

describe('per-post Chinese editorial processing and viral remix engine', () => {
  it('translates and contextualizes English titles into Chinese with clear hooks and use cases', () => {
    const titleZh = craftChineseTitle({
      rawTitle: 'Open-Source Multi-Agent Coding Agent Benchmark Framework',
      language: 'en',
      category: 'ai-agents',
      platform: 'github',
    });
    expect(titleZh).toContain('【开源飙升】');
    expect(titleZh).toContain('开源');
    expect(titleZh).toContain('多智能体');

    const hook = craftAttractiveHook({
      titleZh,
      content: 'Fast agent benchmark with MCP.',
      language: 'en',
      platform: 'github',
      category: 'ai-agents',
      metrics: { primaryLabel: 'Stars', primaryValue: 8200, secondaryLabel: '今日新增', secondaryValue: 1350 },
    });
    expect(hook).toContain('1,350');

    const useCases = inferUseCases({
      title: 'MCP Coding Agent Workflow',
      content: 'Automates TypeScript repo refactors',
      category: 'ai-agents',
      platform: 'github',
      tags: ['MCP', 'AI Coding'],
    });
    expect(useCases.length).toBeGreaterThanOrEqual(2);
  });

  it('scores and prioritizes non-pure-tech viral topics like hiring and KOL hot takes', () => {
    expect(classifyViralTopicType(sampleHiringItem)).toBe('career-hiring');
    const viralScore = computeViralPotentialScore({
      platform: 'x',
      title: sampleHiringItem.titleZh,
      content: sampleHiringItem.summaryZh,
      normalizedHotScore: 92,
      metrics: { primaryValue: 9800, secondaryValue: 2600 },
    });
    expect(viralScore).toBeGreaterThanOrEqual(75);

    const lowTechItem: FeedItem = {
      ...sampleHiringItem,
      id: 'gh_low',
      platform: 'github',
      titleZh: '普通小工具库',
      viralScore: 55,
      normalizedHotScore: 50,
    };
    const picked = pickDailyViralCandidates([lowTechItem, sampleHiringItem]);
    expect(picked[0].id).toBe('x_hiring_1');
  });

  it('generates complete Xiaohongshu carousel and Tuan Le 5-step Douyin script remix package', () => {
    const remix = buildRuleViralRemix(sampleHiringItem, ['x_hiring_1']);
    expect(remix.viralTopicType).toBe('career-hiring');
    expect(remix.xiaohongshu.titles.length).toBe(3);
    expect(remix.xiaohongshu.slides.length).toBeGreaterThanOrEqual(4);
    expect(remix.xiaohongshu.hashtags.length).toBeGreaterThanOrEqual(5);
    expect(remix.douyin.stopHook.length).toBeGreaterThan(10);
    expect(remix.douyin.scriptBeats.length).toBe(5);
    expect(remix.oneSentenceShareHook.length).toBeGreaterThan(10);
    expect(remix.x).toBeDefined();
    expect(remix.x!.singlePost.length).toBeGreaterThan(40);
    expect(remix.x!.threadTweets).toHaveLength(4);
    for (const tw of remix.x!.threadTweets) {
      expect(Array.from(tw).length).toBeLessThanOrEqual(280);
    }
    expect(remix.x!.hashtags.length).toBeLessThanOrEqual(3);
  });

  it('produces distinct editorial titles and X hooks across all 3 remix angles while preserving length limits', () => {
    const deep = buildRuleViralRemix(sampleHiringItem, ['x_hiring_1'], 'deep-insight');
    const sharp = buildRuleViralRemix(sampleHiringItem, ['x_hiring_1'], 'sharp-debate');
    const practical = buildRuleViralRemix(sampleHiringItem, ['x_hiring_1'], 'practical-guide');

    expect(deep.xiaohongshu.titles[0]).not.toBe(sharp.xiaohongshu.titles[0]);
    expect(sharp.xiaohongshu.titles[0]).not.toBe(practical.xiaohongshu.titles[0]);
    expect(deep.x!.singlePost).not.toBe(sharp.x!.singlePost);
    expect(deep.x!.threadTweets[0]).not.toBe(practical.x!.threadTweets[0]);

    for (const pkg of [deep, sharp, practical]) {
      for (const title of pkg.xiaohongshu.titles) {
        expect(Array.from(title).length).toBeLessThanOrEqual(20);
      }
      expect(pkg.x!.threadTweets).toHaveLength(4);
      for (const tw of pkg.x!.threadTweets) {
        expect(Array.from(tw).length).toBeLessThanOrEqual(280);
      }
    }
  });

  it('decodes stray HTML entities and strips media syndication bylines cleanly', () => {
    const dirty =
      '（本文作者为 DataEye，钛媒体经授权发布）文｜DataEye 把决策拆解为&ldquo;找谁做&rdquo;&zwnj;与&mdash;成本核算。';
    const cleaned = sanitizeEditorialText(dirty);
    expect(cleaned).not.toContain('&ldquo;');
    expect(cleaned).not.toContain('&zwnj;');
    expect(cleaned).not.toContain('经授权发布');
    expect(cleaned).toContain('“找谁做”');
    expect(cleaned).toContain('—成本核算');
  });
});
