import { z } from 'zod';

export const PlatformIdSchema = z.enum([
  'hot-topics',
  'github',
  'x',
  'reddit',
  'youtube',
  'bilibili',
  'douyin',
  'xiaohongshu',
  'hackernews',
  'huggingface',
  'rss',
]);

export type PlatformId = z.infer<typeof PlatformIdSchema>;

export const TechCategorySchema = z.enum([
  'llm-models',
  'ai-agents',
  'open-source',
  'dev-tools',
  'research-papers',
  'industry-trends',
]);

export type TechCategory = z.infer<typeof TechCategorySchema>;

export const KolRegionSchema = z.enum(['china', 'global']);
export type KolRegion = z.infer<typeof KolRegionSchema>;

export const KolStanceSchema = z.enum([
  'insight',
  'release',
  'technical',
  'bullish',
  'cautious',
]);
export type KolStance = z.infer<typeof KolStanceSchema>;

export const KolMetaSchema = z.object({
  kolId: z.string(),
  name: z.string(),
  region: KolRegionSchema,
  role: z.string(),
  avatarFallback: z.string().max(4).optional(),
  accentHex: z.string().optional(),
  keyQuote: z.string(),
  stance: KolStanceSchema.default('insight'),
});

export type KolMeta = z.infer<typeof KolMetaSchema>;

export const KolDirectoryEntrySchema = z.object({
  id: z.string(),
  name: z.string(),
  nameZh: z.string(),
  region: KolRegionSchema,
  role: z.string(),
  focus: z.array(z.string()).default([]),
  avatarFallback: z.string().optional(),
  accentHex: z.string().optional(),
  xHandle: z.string().optional(),
  hasRss: z.boolean().default(false),
  todayPostCount: z.number().int().nonnegative().default(0),
});

export type KolDirectoryEntry = z.infer<typeof KolDirectoryEntrySchema>;

export const VideoTopicSchema = z.enum([
  'kol-talk',
  'ai-trends',
  'career-hiring',
  'tech-demo',
]);

export type VideoTopic = z.infer<typeof VideoTopicSchema>;

export const FeedItemSchema = z.object({
  id: z.string().min(1),
  platform: PlatformIdSchema,
  sourceName: z.string().min(1),
  isDemo: z.boolean().default(false),
  titleZh: z.string().min(1),
  originalTitle: z.string().min(1),
  attractiveHook: z.string().default(''),
  summaryZh: z.string().min(1),
  useCases: z.array(z.string()).max(4).default([]),
  keyTakeaways: z.array(z.string()).max(4).default([]),
  url: z.string().url(),
  author: z.object({
    name: z.string().min(1),
    handle: z.string().optional(),
    avatarUrl: z.string().optional(),
  }),
  kolMeta: KolMetaSchema.optional(),
  media: z
    .object({
      type: z.enum(['image', 'video', 'repo_card', 'none']),
      thumbnailUrl: z.string().optional(),
      durationSec: z.number().optional(),
      embedUrl: z.string().optional(),
      videoId: z.string().optional(),
      videoTopic: VideoTopicSchema.optional(),
    })
    .optional(),
  metrics: z.object({
    primaryLabel: z.string().min(1),
    primaryValue: z.number().nonnegative(),
    secondaryLabel: z.string().optional(),
    secondaryValue: z.number().nonnegative().optional(),
  }),
  category: TechCategorySchema,
  tags: z.array(z.string()).max(6).default([]),
  aiScore: z.number().min(0).max(10),
  viralScore: z.number().min(0).max(100).default(60),
  normalizedHotScore: z.number().min(0).max(100),
  publishedAt: z.string(),
  fetchedAt: z.string(),
  isLastHour: z.boolean().default(false),
  subreddit: z.string().optional(),
  language: z.enum(['zh', 'en', 'other']).default('en'),
});

export type FeedItem = z.infer<typeof FeedItemSchema>;

export const GitHubTopRepoSchema = z.object({
  rank: z.number().int().positive(),
  fullName: z.string(),
  owner: z.string(),
  name: z.string(),
  url: z.string().url(),
  description: z.string(),
  language: z.string().default('Unknown'),
  stars: z.number().int().nonnegative(),
  forks: z.number().int().nonnegative(),
  topics: z.array(z.string()).default([]),
  isAiRelated: z.boolean().default(false),
  pushedAt: z.string(),
});

export type GitHubTopRepo = z.infer<typeof GitHubTopRepoSchema>;

export const GitHubVelocityRepoSchema = z.object({
  rank: z.number().int().positive(),
  fullName: z.string(),
  owner: z.string(),
  name: z.string(),
  url: z.string().url(),
  description: z.string(),
  language: z.string().default('Unknown'),
  stars: z.number().int().nonnegative(),
  forks: z.number().int().nonnegative(),
  starsPerHour: z.number().nonnegative(),
  starsDelta: z.number().nonnegative(),
  starsToday: z.number().int().nonnegative().optional(),
  velocitySource: z.enum(['measured-1h', 'trending-avg', 'new-repo-rate']),
  sparkline: z.array(z.number()).default([]),
  isAiRelated: z.boolean().default(false),
  createdAt: z.string().optional(),
});

export type GitHubVelocityRepo = z.infer<typeof GitHubVelocityRepoSchema>;

export const GitHubRankingsSchema = z.object({
  updatedAt: z.string(),
  measuredBaselineReady: z.boolean().default(false),
  trackedPoolSize: z.number().int().nonnegative().default(0),
  top100: z.array(GitHubTopRepoSchema).default([]),
  hourlyVelocityTop50: z.array(GitHubVelocityRepoSchema).default([]),
});

export type GitHubRankings = z.infer<typeof GitHubRankingsSchema>;

export const PlatformStatusSchema = z.object({
  platform: PlatformIdSchema,
  provider: z.string(),
  status: z.enum(['ok', 'partial', 'unconfigured', 'error', 'demo']),
  fetchedCount: z.number().int().nonnegative(),
  keptCount: z.number().int().nonnegative(),
  durationMs: z.number().nonnegative(),
  message: z.string().optional(),
});

export type PlatformStatus = z.infer<typeof PlatformStatusSchema>;

export const DigestHighlightSchema = z.object({
  title: z.string(),
  reason: z.string(),
  itemId: z.string().optional(),
  platforms: z.array(PlatformIdSchema).default([]),
});

export type DigestHighlight = z.infer<typeof DigestHighlightSchema>;

export const DailyDigestSchema = z.object({
  headline: z.string(),
  overview: z.string(),
  highlights: z.array(DigestHighlightSchema),
  emergingKeywords: z.array(z.string()),
});

export type DailyDigest = z.infer<typeof DailyDigestSchema>;

export const ViralTopicTypeSchema = z.enum([
  'kol-hot-take',
  'career-hiring',
  'trending-tech',
  'industry-drama',
]);

export type ViralTopicType = z.infer<typeof ViralTopicTypeSchema>;

export const ViralRemixSchema = z.object({
  sourceItemId: z.string(),
  sourceTitle: z.string(),
  sourceAuthor: z.string(),
  sourcePlatform: PlatformIdSchema,
  sourceUrl: z.string().url(),
  viralTopicType: ViralTopicTypeSchema,
  viralScore: z.number().min(0).max(100),
  whyItWillGoViral: z.string(),
  oneSentenceShareHook: z.string(),
  depthAnalysis: z
    .object({
      facts: z.array(z.string()).default([]),
      rootCause: z.string().default(''),
      underlyingProblem: z.string().default(''),
      takeaways: z.array(z.string()).default([]),
    })
    .optional(),
  candidateItemIds: z.array(z.string()).default([]),
  xiaohongshu: z.object({
    titles: z.array(z.string()).min(1),
    body: z.string(),
    slides: z.array(
      z.object({
        page: z.number().int().positive(),
        heading: z.string(),
        subtext: z.string(),
        visualHint: z.string(),
      })
    ),
    hashtags: z.array(z.string()),
    pinnedComment: z.string(),
  }),
  douyin: z.object({
    title: z.string(),
    stopHook: z.string(),
    stayGap: z.string(),
    emotionalArc: z.string(),
    scriptBeats: z.array(
      z.object({
        timeRange: z.string(),
        visual: z.string(),
        voiceover: z.string(),
        beatLogic: z.string(),
      })
    ),
    hashtags: z.array(z.string()),
    pinnedComment: z.string(),
  }),
  x: z
    .object({
      singlePost: z.string(),
      threadTweets: z.array(z.string()).min(1),
      hashtags: z.array(z.string()),
      quoteComment: z.string(),
    })
    .optional(),
});

export type ViralRemix = z.infer<typeof ViralRemixSchema>;

export const DailySnapshotSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  generatedAt: z.string(),
  refreshIntervalMinutes: z.number().int().positive().default(360),
  aiMode: z.enum(['llm', 'rule-fallback']),
  llmModel: z.string().optional(),
  digest: DailyDigestSchema,
  platformStatuses: z.array(PlatformStatusSchema),
  kolDirectory: z.array(KolDirectoryEntrySchema).default([]),
  githubRankings: GitHubRankingsSchema.optional(),
  dailyViralPick: ViralRemixSchema.optional(),
  items: z.array(FeedItemSchema),
});

export type DailySnapshot = z.infer<typeof DailySnapshotSchema>;

export const ArchiveEntrySchema = z.object({
  date: z.string(),
  headline: z.string(),
  itemCount: z.number().int().nonnegative(),
  aiMode: z.enum(['llm', 'rule-fallback']),
  platformsActive: z.array(PlatformIdSchema),
});

export type ArchiveEntry = z.infer<typeof ArchiveEntrySchema>;

export const ArchiveIndexSchema = z.object({
  updatedAt: z.string(),
  latestDate: z.string(),
  entries: z.array(ArchiveEntrySchema),
});

export type ArchiveIndex = z.infer<typeof ArchiveIndexSchema>;

export interface PlatformMeta {
  id: PlatformId;
  label: string;
  shortLabel: string;
  accentHex: string;
  badgeBgClass: string;
  description: string;
  requiresKey: boolean;
  envHints: string[];
  setupSummary: string;
}

export const PLATFORM_ORDER: PlatformId[] = [
  'hot-topics',
  'github',
  'x',
  'reddit',
  'youtube',
  'bilibili',
  'douyin',
  'xiaohongshu',
  'hackernews',
  'huggingface',
  'rss',
];

export const PLATFORM_META: Record<PlatformId, PlatformMeta> = {
  'hot-topics': {
    id: 'hot-topics',
    label: '全网热榜',
    shortLabel: '全网热榜',
    accentHex: '#ff0080',
    badgeBgClass: 'bg-[#ff0080]/12 text-[#ff0080] border-[#ff0080]/25',
    description: '百度实时热搜、今日头条热榜、IT之家大众科技热点与 V2EX 职场/AI 高赞热议（二创首选）',
    requiresKey: false,
    envHints: [],
    setupSummary: '开箱即用，零 Key 直连国内四大实时大众热榜，已内置社交平台合规过滤，专供爆款二创选题。',
  },
  github: {
    id: 'github',
    label: 'GitHub',
    shortLabel: 'GitHub',
    accentHex: '#171717',
    badgeBgClass: 'bg-[#171717]/10 text-[#171717] border-[#171717]/20',
    description: '全站星标 Top 100 + 过去 1 小时星标增速最快 Top 50',
    requiresKey: false,
    envHints: ['GITHUB_TOKEN (推荐，解除匿名限流)'],
    setupSummary: '开箱即用；配置 GITHUB_TOKEN 后每 6 小时可稳定刷新 Top 100 与 200+ 仓库增速池。',
  },
  x: {
    id: 'x',
    label: 'X (Twitter)',
    shortLabel: 'X',
    accentHex: '#0070f3',
    badgeBgClass: 'bg-[#0070f3]/12 text-[#0070f3] border-[#0070f3]/25',
    description: '每 6 小时刷新 X (Twitter) 最新发表的 AI 帖子与一线大V动态',
    requiresKey: true,
    envHints: ['X_BEARER_TOKEN (官方 API v2)', 'APIFY_API_TOKEN', 'TAVILY_API_KEY', 'RSSHUB_BASE_URL'],
    setupSummary:
      '支持直接填入官方 X_BEARER_TOKEN（X API v2 按过去 6 小时精准抓取），或通过 Apify / Tavily / RSSHub 级联接入。',
  },
  reddit: {
    id: 'reddit',
    label: 'Reddit',
    shortLabel: 'Reddit',
    accentHex: '#ff4500',
    badgeBgClass: 'bg-[#ff4500]/12 text-[#ff4500] border-[#ff4500]/25',
    description: '每 6 小时刷新 r/LocalLLaMA、r/MachineLearning、r/ClaudeAI、r/OpenAI 等 8 大 AI 板块新文章',
    requiresKey: false,
    envHints: ['REDDIT_CLIENT_ID + REDDIT_CLIENT_SECRET (可选 OAuth 提速)'],
    setupSummary:
      '开箱即用（公开 JSON + Atom RSS 双通道直连）；配置 Reddit OAuth2 凭据后配额更高更稳。',
  },
  youtube: {
    id: 'youtube',
    label: 'YouTube',
    shortLabel: 'YouTube',
    accentHex: '#ff0033',
    badgeBgClass: 'bg-[#ff0033]/12 text-[#ff0033] border-[#ff0033]/25',
    description: '海内外顶级 AI 科技大V访谈、AI 趋势深度拆解与硅谷招聘职场视频（零 Key 官频直连）',
    requiresKey: false,
    envHints: ['config/videos.json (自由增删频道)', 'YOUTUBE_API_KEY (可选全网检索)'],
    setupSummary: '开箱即用，零 Key 直连 13 位全球顶级 AI 大V与官方频道 Atom 视频流，支持站内嵌播。',
  },
  bilibili: {
    id: 'bilibili',
    label: 'B站 (Bilibili)',
    shortLabel: 'B站',
    accentHex: '#00a1d6',
    badgeBgClass: 'bg-[#00a1d6]/12 text-[#00a1d6] border-[#00a1d6]/25',
    description: '国内科技区与知识区热门 AI 趋势解读、大V发言与程序员招聘职场视频（免费直连）',
    requiresKey: false,
    envHints: ['config/videos.json (自由调整关键词与分区)'],
    setupSummary: '开箱即用，直连 B站科技区与知识区公开热榜并按 AI 趋势/招聘精准过滤，支持站内嵌播。',
  },
  douyin: {
    id: 'douyin',
    label: '抖音',
    shortLabel: '抖音',
    accentHex: '#00E5D1',
    badgeBgClass: 'bg-[#00E5D1]/15 text-[#22EAD8] border-[#00E5D1]/30',
    description: '中文科技圈热门 AI 评测、实操演示与硬核科普短视频',
    requiresKey: true,
    envHints: ['TIKHUB_API_KEY', 'APIFY_API_TOKEN', 'TAVILY_API_KEY'],
    setupSummary:
      '推荐配置 TIKHUB_API_KEY 获取高赞视频与封面，或配置 TAVILY_API_KEY 免费检索当日热议技术短视频。',
  },
  xiaohongshu: {
    id: 'xiaohongshu',
    label: '小红书',
    shortLabel: '小红书',
    accentHex: '#FF4D5A',
    badgeBgClass: 'bg-[#FF4D5A]/15 text-[#FF6B76] border-[#FF4D5A]/30',
    description: 'AI 编程工作流、Agent 实战笔记、提示词工程与工具测评',
    requiresKey: true,
    envHints: ['TIKHUB_API_KEY', 'APIFY_API_TOKEN', 'TAVILY_API_KEY', 'RSSHUB_BASE_URL'],
    setupSummary:
      '支持 TikHub / Apify 精准拉取近 24h AI 爆款笔记，或通过 Tavily 免费检索小红书科技热帖。',
  },
  hackernews: {
    id: 'hackernews',
    label: 'Hacker News',
    shortLabel: 'HN',
    accentHex: '#FF7A1A',
    badgeBgClass: 'bg-[#FF7A1A]/15 text-[#FF9447] border-[#FF7A1A]/30',
    description: '硅谷工程师深度讨论、系统架构与 AI 基础设施热点',
    requiresKey: false,
    envHints: [],
    setupSummary: '开箱即用，直连官方 Firebase 免费公开接口。',
  },
  huggingface: {
    id: 'huggingface',
    label: 'Hugging Face',
    shortLabel: 'HF 论文',
    accentHex: '#F5B82E',
    badgeBgClass: 'bg-[#F5B82E]/15 text-[#F7C95A] border-[#F5B82E]/30',
    description: '每日全球社区投票最热的开源模型与前沿 AI 论文',
    requiresKey: false,
    envHints: [],
    setupSummary: '开箱即用，直连 Hugging Face Daily Papers 官方开放接口。',
  },
  rss: {
    id: 'rss',
    label: '官方博客 / RSS',
    shortLabel: '博客',
    accentHex: '#34D399',
    badgeBgClass: 'bg-[#34D399]/15 text-[#4ADEA8] border-[#34D399]/30',
    description: '一线 AI 实验室官博与开发者精选深度长文',
    requiresKey: false,
    envHints: ['config/sources.json'],
    setupSummary: '开箱即用，可在 config/sources.json 自由追加任意 RSS 或 RSSHub 订阅源。',
  },
};

export interface CategoryMeta {
  id: TechCategory;
  label: string;
  enLabel: string;
}

export const CATEGORY_LIST: CategoryMeta[] = [
  { id: 'llm-models', label: '大模型与底座', enLabel: 'Foundation Models' },
  { id: 'ai-agents', label: 'AI Agent', enLabel: 'Agents & MCP' },
  { id: 'open-source', label: '热门开源', enLabel: 'Open Source' },
  { id: 'dev-tools', label: 'AI 编程工具', enLabel: 'Dev Tools' },
  { id: 'research-papers', label: '前沿论文', enLabel: 'Research' },
  { id: 'industry-trends', label: '行业动态', enLabel: 'Industry' },
];

export const CATEGORY_META: Record<TechCategory, CategoryMeta> = Object.fromEntries(
  CATEGORY_LIST.map((c) => [c.id, c])
) as Record<TechCategory, CategoryMeta>;

export const KOL_STANCE_META: Record<
  KolStance,
  { label: string; colorClass: string }
> = {
  insight: {
    label: '前沿观点',
    colorClass: 'bg-sky-500/12 text-sky-400 border-sky-500/30',
  },
  release: {
    label: '重磅发布',
    colorClass: 'bg-[#FF4D2E]/14 text-[#FF6B4A] border-[#FF4D2E]/35',
  },
  technical: {
    label: '硬核拆解',
    colorClass: 'bg-violet-500/14 text-violet-400 border-violet-500/30',
  },
  bullish: {
    label: '强烈看好',
    colorClass: 'bg-emerald-500/14 text-emerald-400 border-emerald-500/30',
  },
  cautious: {
    label: '冷静反思',
    colorClass: 'bg-amber-500/14 text-amber-400 border-amber-500/30',
  },
};
