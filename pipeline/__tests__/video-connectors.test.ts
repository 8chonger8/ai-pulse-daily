import { describe, expect, it } from 'vitest';
import { parseBilibiliRankingList, type BilibiliApiVideo } from '../connectors/bilibili.js';
import { classifyVideoTopic, parseYoutubeAtomXml } from '../connectors/youtube.js';

describe('youtube & bilibili video connectors', () => {
  it('parses YouTube Atom XML with embedUrl, hqdefault thumbnail, KOL meta, and hiring topic classification', () => {
    const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
      <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
        <entry>
          <id>yt:video:abc123XYZ99</id>
          <yt:videoId>abc123XYZ99</yt:videoId>
          <title>How AI Labs Are Hiring Software Engineers in 2026 (Salary &amp; Interview Shift)</title>
          <link rel="alternate" href="https://www.youtube.com/watch?v=abc123XYZ99"/>
          <published>2026-12-22T07:30:00+00:00</published>
          <media:group>
            <media:description>Deep dive into how AI startups evaluate candidates, coding agent interviews, and compensation trends.</media:description>
            <media:thumbnail url="https://i4.ytimg.com/vi/abc123XYZ99/hqdefault.jpg"/>
            <media:community>
              <media:starRating count="4210" average="4.95"/>
              <media:statistics views="185400"/>
            </media:community>
          </media:group>
        </entry>
      </feed>`;

    const items = parseYoutubeAtomXml(
      sampleXml,
      {
        id: 'ycombinator',
        name: 'Y Combinator',
        role: '硅谷 AI 创业与招聘趋势',
        region: 'global',
        channelId: 'UCcefcZRL2oaA_uBNeo5UOWg',
        defaultTopic: 'career-hiring',
        accentHex: '#ff6600',
      },
      '2026-12-22T08:00:00.000Z'
    );

    expect(items).toHaveLength(1);
    const v = items[0];
    expect(v.platform).toBe('youtube');
    expect(v.url).toBe('https://www.youtube.com/watch?v=abc123XYZ99');
    expect(v.media?.type).toBe('video');
    expect(v.media?.embedUrl).toBe('https://www.youtube-nocookie.com/embed/abc123XYZ99?rel=0');
    expect(v.media?.thumbnailUrl).toBe('https://i.ytimg.com/vi/abc123XYZ99/hqdefault.jpg');
    expect(v.media?.videoTopic).toBe('career-hiring');
    expect(v.metrics.primaryValue).toBe(185400);
    expect(v.metrics.secondaryValue).toBe(4210);
    expect(v.isLastHour).toBe(true);
    expect(v.kolMeta?.name).toBe('Y Combinator');
  });

  it('filters Bilibili ranking videos for AI/hiring relevance, normalizes https cover, and generates embed player URL', () => {
    const sampleList: BilibiliApiVideo[] = [
      {
        bvid: 'BV1xx411c7mD',
        title: '2026 AI 大模型趋势与程序员招聘真相：这三类岗位薪资逆势暴涨',
        desc: '一线科技博主拆解最新大厂 AI 招聘与大模型 Agent 落地风向',
        pic: 'http://i1.hdslb.com/bfs/archive/sample-ai.jpg',
        duration: 620,
        pubdate: Math.floor(Date.parse('2026-12-22T06:00:00.000Z') / 1000),
        tname: '计算机技术',
        owner: { name: '硬核AI观察', face: 'http://i0.hdslb.com/bfs/face/avatar.jpg' },
        stat: { view: 325000, like: 19400 },
      },
      {
        bvid: 'BV1yy411c7mE',
        title: '今天去吃了一顿超辣火锅探店Vlog',
        desc: '美食日常记录',
        pic: 'http://i1.hdslb.com/bfs/archive/food.jpg',
        duration: 300,
        pubdate: Math.floor(Date.parse('2026-12-22T06:00:00.000Z') / 1000),
        tname: '美食',
        owner: { name: '干饭日记' },
        stat: { view: 500000, like: 30000 },
      },
    ];

    const matched = parseBilibiliRankingList(
      sampleList,
      'B站科技区热榜',
      ['ai', '大模型', '趋势', '招聘', '程序员', '薪资'],
      '2026-12-22T08:00:00.000Z'
    );

    expect(matched).toHaveLength(1);
    const v = matched[0];
    expect(v.platform).toBe('bilibili');
    expect(v.media?.videoId).toBe('BV1xx411c7mD');
    expect(v.media?.thumbnailUrl).toBe('https://i1.hdslb.com/bfs/archive/sample-ai.jpg');
    expect(v.author.avatarUrl).toBe('https://i0.hdslb.com/bfs/face/avatar.jpg');
    expect(v.media?.embedUrl).toContain('player.bilibili.com/player.html?bvid=BV1xx411c7mD');
    expect(v.media?.videoTopic).toBe('career-hiring');
    expect(v.media?.durationSec).toBe(620);
  });

  it('classifies video topics across career-hiring, ai-trends, and kol-talk', () => {
    expect(classifyVideoTopic('大厂 AI 招聘标准剧变与程序员面试建议')).toBe('career-hiring');
    expect(classifyVideoTopic('State of AI 2026: Agentic Reasoning & Scaling Predictions')).toBe(
      'ai-trends'
    );
    expect(classifyVideoTopic('Fireside keynote conversation with CEO on engineering culture')).toBe(
      'kol-talk'
    );
  });
});
