import type { KolMeta, KolStance, PlatformId } from '../../shared/schema.js';
import type { KolProfileConfig, KolsConfig, PipelineEnv } from '../config.js';
import { parseRssOrAtomXml } from './rss.js';
import { searchViaTavily } from './tavily-helper.js';
import {
  cleanText,
  detectLanguage,
  fetchWithRetry,
  stableHashId,
  type RawFeedItem,
} from './types.js';

export interface KolFetchSummary {
  items: RawFeedItem[];
  liveRssHits: number;
  socialHits: number;
  providersUsed: string[];
  notes: string[];
  durationMs: number;
}

export function inferKolStance(text: string): KolStance {
  const low = text.toLowerCase();
  if (/\b(release|launch|announc|open[- ]?sourc|v\d|introducing)\b|发布|开源|上线|推出/.test(low)) {
    return 'release';
  }
  if (/\b(warning|risk|overhyp|bubble|careful|skeptic|pitfall|fail|limit)\b|冷静|反思|泡沫|误区|避坑|质疑/.test(low)) {
    return 'cautious';
  }
  if (/\b(benchmark|architecture|kernel|quantiz|implementation|code|debug|latency|throughput)\b|架构|原理|实测|拆解|调优|底层/.test(low)) {
    return 'technical';
  }
  if (/\b(breakthrough|game[- ]?changer|incredible|massive|future|exciting)\b|重塑|突破|爆发|范式|未来/.test(low)) {
    return 'bullish';
  }
  return 'insight';
}

export function extractKeyQuote(title: string, content: string): string {
  const source = content.length >= 26 ? content : title;
  const firstSentence = source
    .split(/(?<=[。！？.!?])\s+/)
    .map((s) => s.trim())
    .find((s) => s.length >= 16);
  const chosen = firstSentence || title;
  return chosen.length > 120 ? `${chosen.slice(0, 118).trim()}…` : chosen;
}

export function buildKolMeta(kol: KolProfileConfig, title: string, content: string): KolMeta {
  return {
    kolId: kol.id,
    name: kol.nameZh,
    region: kol.region,
    role: kol.role,
    avatarFallback: kol.avatarFallback || kol.nameZh.slice(0, 2),
    accentHex: kol.accentHex,
    keyQuote: extractKeyQuote(title, content),
    stance: inferKolStance(`${title} ${content}`),
  };
}

export function matchKolFromText(
  kols: KolProfileConfig[],
  authorName: string,
  handle: string | undefined,
  url: string,
  title: string
): KolProfileConfig | undefined {
  const cleanHandle = handle?.replace(/^@/, '').toLowerCase();
  const lowAuthor = authorName.toLowerCase();
  const lowUrl = url.toLowerCase();
  const lowTitle = title.toLowerCase();

  for (const kol of kols) {
    if (cleanHandle && kol.channels.xHandle?.toLowerCase() === cleanHandle) return kol;
    if (cleanHandle && kol.channels.github?.toLowerCase() === cleanHandle) return kol;
    if (kol.channels.xHandle && lowUrl.includes(`x.com/${kol.channels.xHandle.toLowerCase()}`)) {
      return kol;
    }
    if (
      lowAuthor.includes(kol.name.toLowerCase()) ||
      lowAuthor.includes(kol.nameZh.toLowerCase())
    ) {
      return kol;
    }
    if (
      kol.name.length >= 2 &&
      (lowTitle.includes(kol.name.toLowerCase()) ||
        (kol.channels.xHandle && lowTitle.includes(`@${kol.channels.xHandle.toLowerCase()}`)))
    ) {
      return kol;
    }
  }
  return undefined;
}

export function attachKolMetaToItems(items: RawFeedItem[], kols: KolProfileConfig[]): RawFeedItem[] {
  return items.map((item) => {
    if (item.kolMeta) return item;
    const matched = matchKolFromText(
      kols,
      item.author.name,
      item.author.handle,
      item.url,
      item.title
    );
    if (!matched) return item;
    return {
      ...item,
      kolMeta: buildKolMeta(matched, item.title, item.content),
    };
  });
}

async function fetchKolDirectRss(
  kols: KolProfileConfig[],
  now: Date,
  fetchImpl: typeof fetch
): Promise<{ items: RawFeedItem[]; notes: string[] }> {
  const nowIso = now.toISOString();
  const items: RawFeedItem[] = [];
  const notes: string[] = [];

  const rssKols = kols.filter((k) => Boolean(k.channels.rssUrl));
  await Promise.allSettled(
    rssKols.map(async (kol) => {
      try {
        const res = await fetchWithRetry(kol.channels.rssUrl!, {
          fetchImpl,
          timeoutMs: 12000,
          retries: 1,
        });
        if (!res.ok) {
          notes.push(`${kol.name}: RSS HTTP ${res.status}`);
          return;
        }
        const xml = await res.text();
        const parsed = parseRssOrAtomXml(xml, 'rss', `${kol.nameZh} · 官方博客`, nowIso);
        // Keep newest 2 posts per KOL to preserve daily signal freshness
        for (const entry of parsed.slice(0, 2)) {
          items.push({
            ...entry,
            id: stableHashId('rss', `kol:${kol.id}:${entry.url}`),
            author: {
              name: kol.nameZh,
              handle: kol.channels.xHandle ? `@${kol.channels.xHandle}` : undefined,
            },
            metrics: {
              primaryLabel: kol.region === 'china' ? '国内大V专栏' : '海外大V专栏',
              primaryValue: 180,
            },
            kolMeta: buildKolMeta(kol, entry.title, entry.content),
            rawTags: [...kol.focus.slice(0, 3), ...(entry.rawTags ?? [])],
          });
        }
      } catch (err) {
        notes.push(`${kol.name}: ${(err as Error).message}`);
      }
    })
  );

  return { items, notes };
}

async function fetchKolViaRssHub(
  kols: KolProfileConfig[],
  baseUrl: string,
  now: Date,
  fetchImpl: typeof fetch
): Promise<RawFeedItem[]> {
  const nowIso = now.toISOString();
  const results: RawFeedItem[] = [];
  const xKols = kols.filter((k) => Boolean(k.channels.xHandle)).slice(0, 8);

  await Promise.allSettled(
    xKols.map(async (kol) => {
      try {
        const url = `${baseUrl}/twitter/user/${encodeURIComponent(kol.channels.xHandle!)}`;
        const res = await fetchWithRetry(url, { fetchImpl, timeoutMs: 12000, retries: 0 });
        if (!res.ok) return;
        const xml = await res.text();
        const parsed = parseRssOrAtomXml(xml, 'x', `${kol.nameZh} (X)`, nowIso);
        for (const entry of parsed.slice(0, 2)) {
          results.push({
            ...entry,
            id: stableHashId('x', `kol:${kol.id}:${entry.url}`),
            author: {
              name: kol.nameZh,
              handle: `@${kol.channels.xHandle}`,
            },
            kolMeta: buildKolMeta(kol, entry.title, entry.content),
            rawTags: [...kol.focus.slice(0, 3), 'X'],
          });
        }
      } catch {
        // Ignore individual RSSHub failures
      }
    })
  );

  return results;
}

async function fetchKolViaTavily(
  kols: KolProfileConfig[],
  apiKey: string,
  now: Date,
  fetchImpl: typeof fetch
): Promise<RawFeedItem[]> {
  const globalHandles = kols
    .filter((k) => k.region === 'global' && k.channels.xHandle)
    .map((k) => k.channels.xHandle!)
    .slice(0, 6);
  const chinaNames = kols
    .filter((k) => k.region === 'china')
    .map((k) => k.name)
    .slice(0, 6);

  const items: RawFeedItem[] = [];

  if (globalHandles.length > 0) {
    try {
      const globalRaw = await searchViaTavily({
        apiKey,
        platform: 'x',
        sourceName: '海外科技大V (Tavily)',
        queries: [`(${globalHandles.join(' OR ')}) AI LLM agent post`],
        includeDomains: ['x.com', 'twitter.com', 'substack.com'],
        maxResultsPerQuery: 6,
        now,
        fetchImpl,
      });
      for (const it of globalRaw) {
        const matched = matchKolFromText(kols, it.author.name, it.author.handle, it.url, it.title);
        if (matched) {
          items.push({
            ...it,
            author: {
              name: matched.nameZh,
              handle: matched.channels.xHandle ? `@${matched.channels.xHandle}` : it.author.handle,
            },
            kolMeta: buildKolMeta(matched, it.title, it.content),
          });
        }
      }
    } catch {
      // swallow to preserve isolation
    }
  }

  if (chinaNames.length > 0) {
    try {
      const chinaRaw = await searchViaTavily({
        apiKey,
        platform: 'x',
        sourceName: '国内科技大V (Tavily)',
        queries: [`(${chinaNames.join(' OR ')}) AI 大模型 Agent 观点`],
        includeDomains: ['x.com', 'xiaohongshu.com', 'douyin.com', 'weibo.com'],
        maxResultsPerQuery: 6,
        now,
        fetchImpl,
      });
      for (const it of chinaRaw) {
        const matched = matchKolFromText(kols, it.author.name, it.author.handle, it.url, it.title);
        if (matched) {
          let inferredPlatform: PlatformId = 'x';
          if (it.url.includes('xiaohongshu.com')) inferredPlatform = 'xiaohongshu';
          else if (it.url.includes('douyin.com')) inferredPlatform = 'douyin';

          items.push({
            ...it,
            platform: inferredPlatform,
            author: {
              name: matched.nameZh,
              handle: matched.channels.xHandle ? `@${matched.channels.xHandle}` : it.author.handle,
            },
            kolMeta: buildKolMeta(matched, it.title, it.content),
          });
        }
      }
    } catch {
      // swallow
    }
  }

  return items;
}

export async function runKolTracker(params: {
  kolsConfig: KolsConfig;
  env: PipelineEnv;
  now: Date;
  fetchImpl?: typeof fetch;
}): Promise<KolFetchSummary> {
  const { kolsConfig, env, now, fetchImpl = fetch } = params;
  const started = Date.now();
  const providersUsed: string[] = [];
  const notes: string[] = [];

  if (kolsConfig.kols.length === 0) {
    return {
      items: [],
      liveRssHits: 0,
      socialHits: 0,
      providersUsed: [],
      notes: ['未配置大V名录'],
      durationMs: 0,
    };
  }

  // Tier 1: Direct official blogs / Atom / RSS (zero-key live!)
  const rssRes = await fetchKolDirectRss(kolsConfig.kols, now, fetchImpl);
  if (rssRes.items.length > 0) providersUsed.push('大V官方博客/RSS');
  notes.push(...rssRes.notes);

  // Tier 2 & 3: Optional RSSHub / Tavily social timelines
  const socialItems: RawFeedItem[] = [];
  if (env.RSSHUB_BASE_URL) {
    const hubItems = await fetchKolViaRssHub(kolsConfig.kols, env.RSSHUB_BASE_URL, now, fetchImpl);
    if (hubItems.length > 0) {
      providersUsed.push('RSSHub 大V时间线');
      socialItems.push(...hubItems);
    }
  }

  if (env.TAVILY_API_KEY) {
    const tavItems = await fetchKolViaTavily(kolsConfig.kols, env.TAVILY_API_KEY, now, fetchImpl);
    if (tavItems.length > 0) {
      providersUsed.push('Tavily 大V定向检索');
      socialItems.push(...tavItems);
    }
  }

  const combined = [...socialItems, ...rssRes.items];
  return {
    items: combined.slice(0, kolsConfig.maxKolItems),
    liveRssHits: rssRes.items.length,
    socialHits: socialItems.length,
    providersUsed,
    notes,
    durationMs: Date.now() - started,
  };
}

export function buildDemoKolRemarks(
  kols: KolProfileConfig[],
  existingKolIds: Set<string>,
  now: Date
): RawFeedItem[] {
  const byId = new Map(kols.map((k) => [k.id, k]));
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600 * 1000).toISOString();

  const templates: Array<{
    kolId: string;
    platform: PlatformId;
    title: string;
    content: string;
    keyQuote: string;
    stance: KolStance;
    url: string;
    primaryLabel: string;
    primaryValue: number;
    secondaryLabel: string;
    secondaryValue: number;
    hours: number;
    tags: string[];
  }> = [
    {
      kolId: 'karpathy',
      platform: 'x',
      title: 'Karpathy 谈下一代软件工程：从 Vibe Coding 迈向“可验证的自主 Agent 工厂”',
      content:
        'We are moving past single-turn prompt engineering. The real leverage in 2026 is designing crisp verification harnesses, eval loops, and sandboxed tools so coding agents can iterate overnight without drifting.',
      keyQuote:
        '真正的杠杆不再是写单轮提示词，而是设计严格的验证闭环与沙盒评测体系，让 Coding Agent 能整夜自主迭代不跑偏。',
      stance: 'insight',
      url: 'https://x.com/karpathy',
      primaryLabel: 'Likes',
      primaryValue: 18400,
      secondaryLabel: 'Reposts',
      secondaryValue: 3920,
      hours: 2,
      tags: ['AI Coding', 'AI Agent', 'Eval'],
    },
    {
      kolId: 'drjimfan',
      platform: 'x',
      title: 'Jim Fan：具身智能的“数据飞轮拐点”已经出现，仿真合成轨迹首次追平真机遥操作',
      content:
        'Physics-grounded synthetic trajectories combined with Vision-Language-Action (VLA) policies are unlocking zero-shot manipulation generalization across unseen kitchen and warehouse scenes.',
      keyQuote:
        '结合物理仿真的合成轨迹与 VLA 策略，正首次在未见过的真实场景中解锁零样本泛化能力，具身智能的数据飞轮拐点已至。',
      stance: 'bullish',
      url: 'https://x.com/DrJimFan',
      primaryLabel: 'Likes',
      primaryValue: 9650,
      secondaryLabel: 'Reposts',
      secondaryValue: 1840,
      hours: 4,
      tags: ['Embodied AI', 'VLA', 'Robotics'],
    },
    {
      kolId: 'linjunyang',
      platform: 'x',
      title: '林俊旸谈开源模型演进：原生多模态与长程 Agent 强化学习将成为下一代底座标配',
      content:
        '开源社区正在迅速缩小与闭源旗舰在复杂工具调用和视觉推理上的差距，关键在于将端到端环境交互奖励直接纳入后训练阶段，而非仅靠静态 SFT 堆数据。',
      keyQuote:
        '端到端环境交互强化学习正取代静态 SFT 成为开源大模型突破复杂 Agent 任务上限的核心引擎。',
      stance: 'technical',
      url: 'https://x.com/JustinLin610',
      primaryLabel: 'Likes',
      primaryValue: 5420,
      secondaryLabel: 'Reposts',
      secondaryValue: 1120,
      hours: 3,
      tags: ['Qwen', 'Open Source', 'RL'],
    },
    {
      kolId: 'guizang',
      platform: 'xiaohongshu',
      title: '歸藏深度实测：把多模态模型接入前端设计流，如何消除一眼假的“AI 模板味”',
      content:
        'AI 写网页最容易翻车的是千篇一律的紫蓝渐变和扁平卡片。用明确的瑞士编辑网格、克制配色加物理动效组件库作为设计约束，生成质感直接跃升到设计工作室水准。',
      keyQuote:
        'AI 做界面一眼假不是模型能力不够，而是缺少清晰的版式网格、字阶对比和克制配色约束。',
      stance: 'insight',
      url: 'https://x.com/op7418',
      primaryLabel: '点赞',
      primaryValue: 14200,
      secondaryLabel: '收藏',
      secondaryValue: 11300,
      hours: 5,
      tags: ['AI Design', 'Multimodal', 'AI Coding'],
    },
    {
      kolId: 'kazike',
      platform: 'douyin',
      title: '数字生命卡兹克：2026 国内开源模型与 Agent 工具横评，普通开发者该怎么选栈？',
      content:
        '连续一周高强度实测国内外 6 套主流大模型与 Agent CLI，从代码重构准确率、长上下文稳定性、API 性价比三个维度给出可直接抄作业的组合建议。',
      keyQuote:
        '别盲目追单一旗舰，用高性价比国产推理模型跑批量流水线 + 顶级编程模型把关架构，成本立降 70%。',
      stance: 'cautious',
      url: 'https://www.douyin.com/search/%E6%95%B0%E5%AD%97%E7%94%9F%E5%91%BD%E5%8D%A1%E5%85%B9%E5%85%8B%20AI',
      primaryLabel: '点赞',
      primaryValue: 36800,
      secondaryLabel: '评论',
      secondaryValue: 2150,
      hours: 6,
      tags: ['LLM', 'AI Agent', 'Benchmark'],
    },
    {
      kolId: 'lijigang',
      platform: 'xiaohongshu',
      title: '李继刚分享：别再写“保姆式”提示词了，给 Agent 写目标函数与反例边界才有效',
      content:
        '强推理模型时代，过度细碎的步骤指令反而束缚模型规划能力。更高效的做法是清晰定义验收标准、约束边界与失败反例，让模型自己推演最优路径。',
      keyQuote:
        '强推理时代，少写保姆式步骤，多写清晰的目标函数、反例边界和验收标准，模型表现反而高出一个量级。',
      stance: 'insight',
      url: 'https://x.com/lijigang_com',
      primaryLabel: '点赞',
      primaryValue: 12900,
      secondaryLabel: '收藏',
      secondaryValue: 10400,
      hours: 7,
      tags: ['Prompt', 'Reasoning', 'AI Agent'],
    },
  ];

  const items: RawFeedItem[] = [];
  for (const tpl of templates) {
    if (existingKolIds.has(tpl.kolId)) continue;
    const kol = byId.get(tpl.kolId);
    if (!kol) continue;

    items.push({
      id: stableHashId(tpl.platform, `demo-kol:${tpl.kolId}`),
      platform: tpl.platform,
      sourceName: `${kol.nameZh} (大V示例 · 配 Key 自动同步实时贴)`,
      isDemo: true,
      title: cleanText(tpl.title, 150),
      content: cleanText(tpl.content, 440),
      url: tpl.url,
      author: {
        name: kol.nameZh,
        handle: kol.channels.xHandle ? `@${kol.channels.xHandle}` : undefined,
      },
      kolMeta: {
        kolId: kol.id,
        name: kol.nameZh,
        region: kol.region,
        role: kol.role,
        avatarFallback: kol.avatarFallback || kol.nameZh.slice(0, 2),
        accentHex: kol.accentHex,
        keyQuote: tpl.keyQuote,
        stance: tpl.stance,
      },
      media:
        tpl.platform === 'douyin'
          ? { type: 'video', videoTopic: 'ai-trends' }
          : { type: 'none' },
      metrics: {
        primaryLabel: tpl.primaryLabel,
        primaryValue: tpl.primaryValue,
        secondaryLabel: tpl.secondaryLabel,
        secondaryValue: tpl.secondaryValue,
      },
      publishedAt: hoursAgo(tpl.hours),
      language: detectLanguage(`${tpl.title} ${tpl.content}`),
      rawTags: tpl.tags,
    });
  }

  return items;
}
