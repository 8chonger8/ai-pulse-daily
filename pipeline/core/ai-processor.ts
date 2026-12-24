import {
  KolStanceSchema,
  TechCategorySchema,
  type DailyDigest,
  type FeedItem,
  type PlatformId,
  type TechCategory,
  type ViralRemix,
} from '../../shared/schema.js';
import {
  buildRuleViralRemix,
  computeViralPotentialScore,
  craftAttractiveHook,
  craftChineseSummary,
  craftChineseTitle,
  inferUseCases,
  pickDailyViralCandidates,
} from '../../shared/viral-remix.js';
import type { PipelineEnv } from '../config.js';
import { fetchWithRetry } from '../connectors/types.js';
import type { RankedRawItem } from './dedup-and-rank.js';

interface LlmEnrichedItem {
  id: string;
  isTechRelevant?: boolean;
  aiScore?: number;
  viralScore?: number;
  titleZh?: string;
  attractiveHook?: string;
  summaryZh?: string;
  useCases?: string[];
  keyTakeaways?: string[];
  category?: string;
  tags?: string[];
  keyQuoteZh?: string;
  stance?: string;
}

export function extractJsonFromLlmText<T>(rawText: string): T | null {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  try {
    return JSON.parse(candidate) as T;
  } catch {
    const startObj = candidate.indexOf('{');
    const endObj = candidate.lastIndexOf('}');
    if (startObj !== -1 && endObj > startObj) {
      try {
        return JSON.parse(candidate.slice(startObj, endObj + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function inferCategoryByRules(item: RankedRawItem): TechCategory {
  const text = `${item.title} ${item.content} ${(item.rawTags ?? []).join(' ')}`.toLowerCase();
  if (item.platform === 'huggingface' || /\b(arxiv|paper|benchmark|dataset|theorem)\b|论文|评测/.test(text)) {
    return 'research-papers';
  }
  if (/\b(agent|agentic|mcp|multi-agent|workflow|claw|manus|autonomous)\b|智能体|工作流/.test(text)) {
    return 'ai-agents';
  }
  if (/\b(cursor|copilot|ide|cli|sdk|coding|compiler|editor|vscode|claude code|codex)\b|编程|效率工具/.test(text)) {
    return 'dev-tools';
  }
  if (/\b(deepseek|qwen|llama|gemini|gpt|claude|mistral|vlm|multimodal|reasoning|fp8|lora|quantization|vllm|sglang)\b|大模型|开源模型|多模态/.test(text)) {
    return 'llm-models';
  }
  if (item.platform === 'github' || /\b(open source|repo|framework|library)\b|开源/.test(text)) {
    return 'open-source';
  }
  return 'industry-trends';
}

const KNOWN_TAG_PATTERNS: Array<[RegExp, string]> = [
  [/\bmcp\b|model context protocol/i, 'MCP'],
  [/\bdeepseek\b/i, 'DeepSeek'],
  [/\bclaude\b/i, 'Claude'],
  [/\bgemini\b/i, 'Gemini'],
  [/\bopenai\b|\bgpt-?\d/i, 'OpenAI'],
  [/\bqwen\b/i, 'Qwen'],
  [/\bllama\b/i, 'Llama'],
  [/\bagent(ic)?\b|智能体/i, 'AI Agent'],
  [/\brag\b/i, 'RAG'],
  [/\bvllm\b|\bsglang\b/i, 'Inference'],
  [/\bollama\b/i, 'Local LLM'],
  [/\bmultimodal\b|\bvlm\b|多模态/i, 'Multimodal'],
  [/\breasoning\b|\brlhf\b|\bgrpo\b|推理/i, 'Reasoning'],
  [/\bcoding\b|\bcursor\b|\bcopilot\b|编程/i, 'AI Coding'],
  [/\brust\b/i, 'Rust'],
  [/\bpython\b/i, 'Python'],
  [/\btypescript\b/i, 'TypeScript'],
  [/\bopen[- ]?source\b|开源/i, 'Open Source'],
];

function extractRuleTags(item: RankedRawItem): string[] {
  const haystack = `${item.title} ${item.content} ${(item.rawTags ?? []).join(' ')}`;
  const tags: string[] = [];
  for (const [pattern, label] of KNOWN_TAG_PATTERNS) {
    if (pattern.test(haystack) && !tags.includes(label)) {
      tags.push(label);
    }
    if (tags.length >= 4) break;
  }
  for (const raw of item.rawTags ?? []) {
    const clean = raw.trim();
    if (clean && clean.length <= 18 && !tags.includes(clean) && tags.length < 4) {
      tags.push(clean);
    }
  }
  return tags.length > 0 ? tags : ['AI Tech'];
}

function buildRuleTakeaways(item: RankedRawItem): string[] {
  const takeaways: string[] = [];
  const sentences = item.content
    .split(/(?<=[。！？!?])\s*|(?<=\.)\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 16 && !/^本文来自|^原标题|^来源信号/.test(s));

  for (const s of sentences) {
    const clean = s.length > 130 ? `${s.slice(0, 128).trim()}…` : s;
    if (!takeaways.includes(clean)) {
      takeaways.push(clean);
    }
    if (takeaways.length >= 3) break;
  }

  if (takeaways.length === 0) {
    if (item.metrics.secondaryLabel && (item.metrics.secondaryValue ?? 0) > 0) {
      takeaways.push(
        `社区热度：${item.metrics.primaryLabel} ${item.metrics.primaryValue.toLocaleString()}，${item.metrics.secondaryLabel} ${item.metrics.secondaryValue?.toLocaleString()}`
      );
    } else {
      takeaways.push(
        `来源信号：${item.sourceName}（${item.metrics.primaryLabel} ${item.metrics.primaryValue.toLocaleString()}）`
      );
    }
  }
  return takeaways.slice(0, 3);
}

function smartTruncate(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace > maxLen * 0.65 ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.replace(/[—\-:,，；;]+$/, '').trim()}…`;
}

const GENERIC_PLATFORM_TAGS = new Set([
  'hacker news',
  'github trending',
  'paper',
  'ai tech',
  'openai news',
  'hugging face blog',
  "simon willison's weblog",
  'x',
  '抖音',
  '小红书',
  'tavily',
]);

export function buildRuleDigest(items: FeedItem[], date: string): DailyDigest {
  const topItems = items.slice(0, 5);
  const tagFreq = new Map<string, number>();
  const platformSet = new Set<PlatformId>();

  for (const item of items) {
    platformSet.add(item.platform);
    for (const tag of item.tags) {
      if (GENERIC_PLATFORM_TAGS.has(tag.toLowerCase())) continue;
      tagFreq.set(tag, (tagFreq.get(tag) ?? 0) + 1);
    }
  }

  const emergingKeywords = Array.from(tagFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k)
    .slice(0, 12);

  if (emergingKeywords.length < 6) {
    for (const fallback of ['LLM', 'AI Agent', 'MCP', 'Open Source', 'Reasoning', 'AI Coding']) {
      if (!emergingKeywords.includes(fallback)) emergingKeywords.push(fallback);
    }
  }

  const topTitle = topItems[0]?.titleZh || '今日全网 AI 与开源生态热点汇总';
  return {
    headline: `${date} AI 技术脉搏：${smartTruncate(topTitle, 52)}`,
    overview: `今日共从 ${platformSet.size} 个技术与社交数据源精选 ${items.length} 条高信号动态，重点聚焦 ${emergingKeywords
      .slice(0, 4)
      .join('、')} 等核心方向。当前以高效规则模式完成去重与分类，在环境变量中配置 LLM_API_KEY（支持 DeepSeek / Gemini / OpenAI）即可解锁深度中文翻译与跨平台趋势洞察。`,
    highlights: topItems.map((it) => ({
      title: it.titleZh,
      reason: it.summaryZh.slice(0, 96),
      itemId: it.id,
      platforms: [it.platform],
    })),
    emergingKeywords: emergingKeywords.slice(0, 12),
  };
}

export function processWithRulesFallback(
  candidates: RankedRawItem[],
  date: string,
  nowIso: string
): { items: FeedItem[]; digest: DailyDigest } {
  const items: FeedItem[] = candidates.map((raw) => {
    const category = inferCategoryByRules(raw);
    const tags = extractRuleTags(raw);
    const aiScore = Number(
      Math.max(5.5, Math.min(9.6, 5.4 + raw.topicMatchScore * 0.32 + raw.normalizedHotScore * 0.015)).toFixed(1)
    );
    const titleZh = craftChineseTitle({
      rawTitle: raw.title,
      language: raw.language,
      category,
      platform: raw.platform,
      kolName: raw.kolMeta?.name,
      videoTopic: raw.media?.videoTopic,
    });
    const attractiveHook = craftAttractiveHook({
      titleZh,
      content: raw.content,
      language: raw.language,
      platform: raw.platform,
      category,
      metrics: raw.metrics,
      kolMeta: raw.kolMeta,
      videoTopic: raw.media?.videoTopic,
    });
    const useCases = inferUseCases({
      title: raw.title,
      content: raw.content,
      category,
      platform: raw.platform,
      tags,
    });
    const summaryZh = craftChineseSummary({
      rawContent: raw.content,
      language: raw.language,
      sourceName: raw.sourceName,
      attractiveHook,
      useCases,
      metrics: raw.metrics,
    });
    const viralScore = computeViralPotentialScore({
      platform: raw.platform,
      title: raw.title,
      content: raw.content,
      normalizedHotScore: raw.normalizedHotScore,
      kolMeta: raw.kolMeta,
      metrics: raw.metrics,
    });

    return {
      id: raw.id,
      platform: raw.platform,
      sourceName: raw.sourceName,
      isDemo: Boolean(raw.isDemo),
      titleZh,
      originalTitle: raw.title.slice(0, 180),
      attractiveHook,
      summaryZh,
      useCases,
      keyTakeaways: buildRuleTakeaways(raw),
      url: raw.url,
      author: raw.author,
      kolMeta: raw.kolMeta,
      media: raw.media ?? { type: 'none' },
      metrics: raw.metrics,
      category,
      tags,
      aiScore,
      viralScore,
      normalizedHotScore: raw.normalizedHotScore,
      publishedAt: raw.publishedAt,
      fetchedAt: nowIso,
      isLastHour: Boolean(raw.isLastHour),
      subreddit: raw.subreddit,
      language: raw.language,
    };
  });

  items.sort((a, b) => b.normalizedHotScore * 0.6 + b.aiScore * 4 - (a.normalizedHotScore * 0.6 + a.aiScore * 4));
  return {
    items,
    digest: buildRuleDigest(items, date),
  };
}

async function callOpenAiCompatible(params: {
  env: PipelineEnv;
  systemPrompt: string;
  userPrompt: string;
  fetchImpl: typeof fetch;
}): Promise<string> {
  const { env, systemPrompt, userPrompt, fetchImpl } = params;
  const endpoint = `${env.LLM_BASE_URL}/chat/completions`;
  const res = await fetchWithRetry(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${env.LLM_API_KEY}`,
    },
    body: JSON.stringify({
      model: env.LLM_MODEL,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
    fetchImpl,
    timeoutMs: 45000,
    retries: 1,
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`LLM HTTP ${res.status}: ${errBody.slice(0, 180)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error('LLM returned empty content');
  return text;
}

export async function processCandidates(params: {
  candidates: RankedRawItem[];
  env: PipelineEnv;
  date: string;
  now: Date;
  skipLlm?: boolean;
  fetchImpl?: typeof fetch;
}): Promise<{
  items: FeedItem[];
  digest: DailyDigest;
  dailyViralPick?: ViralRemix;
  aiMode: 'llm' | 'rule-fallback';
  llmModel?: string;
}> {
  const { candidates, env, date, now, skipLlm = false, fetchImpl = fetch } = params;
  const nowIso = now.toISOString();

  if (skipLlm || !env.LLM_API_KEY || candidates.length === 0) {
    const fallback = processWithRulesFallback(candidates, date, nowIso);
    const viralCandidates = pickDailyViralCandidates(fallback.items);
    const dailyViralPick =
      viralCandidates.length > 0
        ? buildRuleViralRemix(
            viralCandidates[0],
            viralCandidates.map((c) => c.id)
          )
        : undefined;
    return { ...fallback, dailyViralPick, aiMode: 'rule-fallback' };
  }

  try {
    const batchSize = 10;
    const enrichedById = new Map<string, LlmEnrichedItem>();

    const itemSystemPrompt = `你是一位资深 AI 架构师兼爆款科技主编。
任务：把每条来自 GitHub、X、Reddit、YouTube、B站、抖音、小红书、Hacker News、Hugging Face 的原帖与大V发言视频深度加工为高可读性中文情报。
要求：
1. 严格返回 JSON 对象：{"items": [...]}，不要附加任何额外解释。
2. 每个元素字段：
   - id: 原样返回输入 id
   - isTechRelevant: boolean（AI/技术/科技大V言论/科技招聘/高热行业话题为 true；纯娱乐八卦广告为 false）
   - aiScore: number（0-10，保留1位小数，技术/行业参考价值）
   - viralScore: number（0-100 整数，大众传播与点击爆款潜力：大V犀利观点、招聘薪资趋势、反常识热议话题打高分）
   - titleZh: string（全中文信达雅高可读标题，20-45字，英文原帖必须自然翻译为中文）
   - attractiveHook: string（提取这篇帖子最吸引人点击的核心看点/亮点，25-60字，拒绝空话）
   - summaryZh: string（2-3句中文摘要，点明背景、核心亮点与结论，60-140字）
   - useCases: string[]（2-3条具体适用场景与适用人群，每条12-32字）
   - keyTakeaways: string[]（2-3条短要点，每条不超过36字）
   - category: 必须是 "llm-models" | "ai-agents" | "open-source" | "dev-tools" | "research-papers" | "industry-trends" 之一
   - tags: string[]（2-4个精准短标签）
   - 若输入包含 isKol: true，额外输出：
     - keyQuoteZh: string（提炼该大V此条帖子最犀利的一句话中文金句，30-75字）
     - stance: "insight" | "release" | "technical" | "bullish" | "cautious" 之一`;

    for (let i = 0; i < candidates.length; i += batchSize) {
      const batch = candidates.slice(i, i + batchSize);
      const compactInput = batch.map((b) => ({
        id: b.id,
        platform: b.platform,
        isKol: Boolean(b.kolMeta),
        kolName: b.kolMeta?.name,
        title: b.title,
        content: b.content.slice(0, 380),
        metrics: b.metrics,
        rawTags: b.rawTags,
      }));

      const rawResp = await callOpenAiCompatible({
        env,
        systemPrompt: itemSystemPrompt,
        userPrompt: JSON.stringify({ items: compactInput }),
        fetchImpl,
      });

      const parsed = extractJsonFromLlmText<{ items?: LlmEnrichedItem[] }>(rawResp);
      for (const item of parsed?.items ?? []) {
        if (item?.id) enrichedById.set(item.id, item);
      }
    }

    const finalItems: FeedItem[] = [];
    for (const raw of candidates) {
      const llm = enrichedById.get(raw.id);
      if (llm && llm.isTechRelevant === false && !raw.isDemo) {
        continue;
      }
      const aiScore =
        typeof llm?.aiScore === 'number'
          ? Math.max(0, Math.min(10, Number(llm.aiScore.toFixed(1))))
          : Number(Math.max(5.5, Math.min(9.0, 5.5 + raw.topicMatchScore * 0.3)).toFixed(1));
      if (aiScore < 5.0 && !raw.isDemo) continue;

      const parsedCategory = TechCategorySchema.safeParse(llm?.category);
      const category: TechCategory = parsedCategory.success
        ? parsedCategory.data
        : inferCategoryByRules(raw);

      const parsedStance = KolStanceSchema.safeParse(llm?.stance);
      const enrichedKolMeta = raw.kolMeta
        ? {
            ...raw.kolMeta,
            keyQuote: llm?.keyQuoteZh?.trim() || raw.kolMeta.keyQuote,
            stance: parsedStance.success ? parsedStance.data : raw.kolMeta.stance,
          }
        : undefined;

      const tags =
        Array.isArray(llm?.tags) && llm.tags.length > 0
          ? llm.tags.slice(0, 5)
          : extractRuleTags(raw);
      const titleZh =
        llm?.titleZh?.trim() ||
        craftChineseTitle({
          rawTitle: raw.title,
          language: raw.language,
          category,
          platform: raw.platform,
          kolName: raw.kolMeta?.name,
          videoTopic: raw.media?.videoTopic,
        });
      const attractiveHook =
        llm?.attractiveHook?.trim() ||
        craftAttractiveHook({
          titleZh,
          content: raw.content,
          language: raw.language,
          platform: raw.platform,
          category,
          metrics: raw.metrics,
          kolMeta: enrichedKolMeta,
          videoTopic: raw.media?.videoTopic,
        });
      const useCases =
        Array.isArray(llm?.useCases) && llm.useCases.length > 0
          ? llm.useCases.slice(0, 3)
          : inferUseCases({
              title: raw.title,
              content: raw.content,
              category,
              platform: raw.platform,
              tags,
            });
      const viralScore =
        typeof llm?.viralScore === 'number'
          ? Math.max(0, Math.min(100, Math.round(llm.viralScore)))
          : computeViralPotentialScore({
              platform: raw.platform,
              title: raw.title,
              content: raw.content,
              normalizedHotScore: raw.normalizedHotScore,
              kolMeta: enrichedKolMeta,
              metrics: raw.metrics,
            });

      finalItems.push({
        id: raw.id,
        platform: raw.platform,
        sourceName: raw.sourceName,
        isDemo: Boolean(raw.isDemo),
        titleZh,
        originalTitle: raw.title.slice(0, 180),
        attractiveHook,
        summaryZh:
          llm?.summaryZh?.trim() ||
          craftChineseSummary({
            rawContent: raw.content,
            language: raw.language,
            sourceName: raw.sourceName,
            attractiveHook,
            useCases,
            metrics: raw.metrics,
          }),
        useCases,
        keyTakeaways:
          Array.isArray(llm?.keyTakeaways) && llm.keyTakeaways.length > 0
            ? llm.keyTakeaways.slice(0, 3)
            : buildRuleTakeaways(raw),
        url: raw.url,
        author: raw.author,
        kolMeta: enrichedKolMeta,
        media: raw.media ?? { type: 'none' },
        metrics: raw.metrics,
        category,
        tags,
        aiScore,
        viralScore,
        normalizedHotScore: raw.normalizedHotScore,
        publishedAt: raw.publishedAt,
        fetchedAt: nowIso,
        isLastHour: Boolean(raw.isLastHour),
        subreddit: raw.subreddit,
        language: raw.language,
      });
    }

    finalItems.sort(
      (a, b) => b.aiScore * 5 + b.normalizedHotScore * 0.55 - (a.aiScore * 5 + a.normalizedHotScore * 0.55)
    );

    // Synthesize Daily Digest
    const digestSystemPrompt = `你是 AI Pulse Daily 的首席技术编辑。请根据今日精选的跨平台热点列表，撰写一份高密度、有洞见的《每日 AI 技术简报》。
严格返回 JSON 对象：
{
  "headline": "一句话今日头版主标题（24-48字，具备编辑部大刊质感）",
  "overview": "今日全局趋势洞察（120-200字，提炼今日最值得关注的技术主线与跨平台共识）",
  "highlights": [
    {
      "title": "亮点短标题",
      "reason": "为什么今天必看（40-75字）",
      "itemId": "对应输入中的 id",
      "platforms": ["对应平台 id"]
    }
  ],
  "emergingKeywords": ["8-12个今日高频核心技术词"]
}`;

    const topForDigest = finalItems.slice(0, 14).map((i) => ({
      id: i.id,
      platform: i.platform,
      titleZh: i.titleZh,
      summaryZh: i.summaryZh,
      tags: i.tags,
      aiScore: i.aiScore,
      hotScore: i.normalizedHotScore,
    }));

    const digestRaw = await callOpenAiCompatible({
      env,
      systemPrompt: digestSystemPrompt,
      userPrompt: JSON.stringify({ date, items: topForDigest }),
      fetchImpl,
    });

    const parsedDigest = extractJsonFromLlmText<Partial<DailyDigest>>(digestRaw);
    const fallbackDigest = buildRuleDigest(finalItems, date);

    const digest: DailyDigest = {
      headline: parsedDigest?.headline?.trim() || fallbackDigest.headline,
      overview: parsedDigest?.overview?.trim() || fallbackDigest.overview,
      highlights:
        Array.isArray(parsedDigest?.highlights) && parsedDigest.highlights.length > 0
          ? parsedDigest.highlights.slice(0, 5).map((h) => ({
              title: h.title || '今日精选',
              reason: h.reason || '',
              itemId: h.itemId,
              platforms: Array.isArray(h.platforms) ? h.platforms : [],
            }))
          : fallbackDigest.highlights,
      emergingKeywords:
        Array.isArray(parsedDigest?.emergingKeywords) && parsedDigest.emergingKeywords.length >= 4
          ? parsedDigest.emergingKeywords.slice(0, 12)
          : fallbackDigest.emergingKeywords,
    };

    const viralCandidates = pickDailyViralCandidates(finalItems);
    const dailyViralPick =
      viralCandidates.length > 0
        ? buildRuleViralRemix(
            viralCandidates[0],
            viralCandidates.map((c) => c.id)
          )
        : undefined;

    return {
      items: finalItems,
      digest,
      dailyViralPick,
      aiMode: 'llm',
      llmModel: env.LLM_MODEL,
    };
  } catch (err) {
    console.warn(`[AI Processor] LLM 处理失败，已平滑降级为规则模式: ${(err as Error).message}`);
    const fallback = processWithRulesFallback(candidates, date, nowIso);
    const viralCandidates = pickDailyViralCandidates(fallback.items);
    const dailyViralPick =
      viralCandidates.length > 0
        ? buildRuleViralRemix(
            viralCandidates[0],
            viralCandidates.map((c) => c.id)
          )
        : undefined;
    return { ...fallback, dailyViralPick, aiMode: 'rule-fallback' };
  }
}
