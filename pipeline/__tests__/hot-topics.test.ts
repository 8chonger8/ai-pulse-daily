import { describe, expect, it } from 'vitest';
import type { FeedItem } from '../../shared/schema.js';
import {
  buildRuleViralRemix,
  computeViralPotentialScore,
  isHardcoreNicheTech,
  pickDailyViralCandidates,
} from '../../shared/viral-remix.js';
import {
  isSafeForSocialRemix,
  parseBaiduHotBoard,
  parseDeepEditorialRss,
  parseToutiaoHotBoard,
  parseV2exHotTopics,
} from '../connectors/hot-topics.js';

describe('hot-topics collector and anti-geek viral picker', () => {
  it('filters sensitive political/crime topics while keeping safe mainstream hot topics', () => {
    expect(isSafeForSocialRemix('60万豪车被车主吐槽按键像电饭煲')).toBe(true);
    expect(isSafeForSocialRemix('你们真的分得清 ai 的强弱吗?')).toBe(true);
    expect(isSafeForSocialRemix('某官员被双开：搞家族式腐败')).toBe(false);
    expect(isSafeForSocialRemix('某地突发火灾造成人员遇难')).toBe(false);
  });

  it('parses Toutiao, Baidu, and V2EX live hot boards cleanly', () => {
    const nowIso = '2026-12-23T12:00:00.000Z';
    const tt = parseToutiaoHotBoard(
      [
        {
          ClusterId: '101',
          Title: '上海：打车改革阵痛期请大家谅解',
          HotValue: '12297482',
          Url: 'https://www.toutiao.com/trending/101/?utm_source=abc',
        },
        {
          ClusterId: '102',
          Title: '某官员违纪审查调查被双开',
          HotValue: '9999999',
          Url: 'https://www.toutiao.com/trending/102/',
        },
      ],
      nowIso
    );
    expect(tt).toHaveLength(1);
    expect(tt[0].platform).toBe('hot-topics');
    expect(tt[0].url).toBe('https://www.toutiao.com/trending/101/');

    const bd = parseBaiduHotBoard(
      [
        { word: '置顶领导新闻', isTop: true },
        { word: '60万豪车被车主吐槽按键像电饭煲', desc: '车主热议车机设计', hotScore: 4800000 },
      ],
      nowIso
    );
    expect(bd).toHaveLength(1);
    expect(bd[0].title).toContain('60万豪车');

    const v2 = parseV2exHotTopics(
      [
        { id: 1266813, title: '你们真的分得清 ai 的强弱吗?', replies: 194, url: 'https://www.v2ex.com/t/1266813', node: { title: '程序员' } },
        { id: 999, title: '回复很少的帖子', replies: 5, url: 'https://www.v2ex.com/t/999' },
      ],
      nowIso
    );
    expect(v2).toHaveLength(1);
    expect(v2[0].metrics.primaryValue).toBe(194);
  });

  it('heavily penalizes hardcore geeky posts and prioritizes mainstream hot topics with <=20-char XHS titles', () => {
    expect(isHardcoreNicheTech('Using OpenTelemetry Traces for CUDA Kernel Profiling')).toBe(true);

    const geekyItem: FeedItem = {
      id: 'rss_geek',
      platform: 'rss',
      sourceName: 'Simon Willison',
      isDemo: false,
      titleZh: 'Using OpenTelemetry Traces with FP4 KV-Cache Kernel Compiler',
      originalTitle: 'Using OpenTelemetry Traces with FP4 KV-Cache Kernel Compiler',
      attractiveHook: '底层链路追踪与内核量化编译优化。',
      summaryZh: 'Detailed OpenTelemetry trace profiling for CUDA kernel quantization.',
      useCases: ['底层系统开发者'],
      keyTakeaways: ['OpenTelemetry'],
      url: 'https://example.com/otel',
      author: { name: 'Simon Willison' },
      metrics: { primaryLabel: '热度', primaryValue: 200 },
      category: 'dev-tools',
      tags: ['OpenTelemetry'],
      aiScore: 8.8,
      viralScore: 82,
      normalizedHotScore: 88,
      publishedAt: '2026-12-23T10:00:00.000Z',
      fetchedAt: '2026-12-23T12:00:00.000Z',
      isLastHour: true,
      language: 'en',
    };

    const hotMassItem: FeedItem = {
      ...geekyItem,
      id: 'hot_mass_1',
      platform: 'hot-topics',
      sourceName: '今日头条 · 全网实时热榜',
      titleZh: '你们真的分得清 AI 的强弱吗？普通人选对工具直接省一半时间',
      originalTitle: '你们真的分得清 AI 的强弱吗？',
      attractiveHook: '全网热议话题，194 条高赞讨论直击普通人用 AI 避坑真相。',
      summaryZh: '社区热议普通人日常怎么分辨不同 AI 的真实能力边界。',
      category: 'industry-trends',
      tags: ['全网热榜', '职场AI热点'],
      viralScore: 94,
      normalizedHotScore: 95,
      language: 'zh',
    };

    const geekScore = computeViralPotentialScore({
      platform: geekyItem.platform,
      title: geekyItem.titleZh,
      content: geekyItem.summaryZh,
      normalizedHotScore: geekyItem.normalizedHotScore,
      metrics: geekyItem.metrics,
    });
    const massScore = computeViralPotentialScore({
      platform: hotMassItem.platform,
      title: hotMassItem.titleZh,
      content: hotMassItem.summaryZh,
      normalizedHotScore: hotMassItem.normalizedHotScore,
      metrics: hotMassItem.metrics,
    });
    expect(massScore).toBeGreaterThan(geekScore + 30);

    const picked = pickDailyViralCandidates([geekyItem, hotMassItem], 'hot-mass');
    expect(picked[0].id).toBe('hot_mass_1');

    const remix = buildRuleViralRemix(hotMassItem);
    for (const t of remix.xiaohongshu.titles) {
      expect(Array.from(t).length).toBeLessThanOrEqual(20);
    }
    expect(remix.depthAnalysis).toBeDefined();
    expect(remix.depthAnalysis!.facts.length).toBeGreaterThanOrEqual(1);
    expect(remix.depthAnalysis!.rootCause.length).toBeGreaterThan(15);
    expect(remix.depthAnalysis!.underlyingProblem.length).toBeGreaterThan(20);
  });

  it('parses deep editorial RSS (Huxiu/Ifanr/TMTPost), strips boilerplate, and prioritizes causal articles over shallow stubs', () => {
    const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">
        <channel>
          <title>虎嗅</title>
          <item>
            <title>GPT-Ada 发布后，普通人花 200 美元买到顶级 AI 的时代结束了</title>
            <link>https://www.huxiu.com/article/999001.html</link>
            <pubDate>Wed, 23 Dec 2026 12:00:00 GMT</pubDate>
            <description><![CDATA[本文来自微信公众号：深度观察，作者：张三，原文标题：《测试》随着推理算力成本指数级攀升，头部 AI 厂商正在取消低价普惠套餐，转向按企业级算力分层收费。背后原因是单次深度推理消耗的显卡成本已超过订阅收入，这也折射出普通人与巨头之间正在拉开新的效率鸿沟。]]></description>
          </item>
        </channel>
      </rss>`;

    const parsed = parseDeepEditorialRss(
      rssXml,
      '虎嗅 · 深度商业与社会拆解',
      '虎嗅深度',
      '2026-12-23T14:00:00.000Z'
    );
    expect(parsed).toHaveLength(1);
    expect(parsed[0].content).not.toContain('本文来自微信公众号');
    expect(parsed[0].content).toContain('推理算力成本');
    expect(parsed[0].rawTags).toContain('深度缘由拆解');

    const deepScore = computeViralPotentialScore({
      platform: 'hot-topics',
      title: parsed[0].title,
      content: parsed[0].content,
      normalizedHotScore: 86,
      metrics: { primaryValue: 120000 },
    });
    const stubScore = computeViralPotentialScore({
      platform: 'hot-topics',
      title: '某城市出台新措施引发热议',
      content: '头条实时热榜关注度达 800 万：「某城市出台新措施引发热议」。',
      normalizedHotScore: 95,
      metrics: { primaryValue: 8000000 },
    });
    expect(deepScore).toBeGreaterThan(stubScore);
  });
});
