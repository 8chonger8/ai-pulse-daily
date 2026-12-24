import {
  CATEGORY_META,
  PLATFORM_META,
  type FeedItem,
  type PlatformId,
  type TechCategory,
  type ViralRemix,
  type ViralTopicType,
} from './schema.js';

const CAREER_HIRING_RE =
  /\b(hiring|hire|job|jobs|salary|layoff|career|interview|recruit|engineer role|compensation|intern)\b|招聘|年薪|薪资|裁员|面试|求职|职场|校招|社招|跳槽|打工人|上班|退休|副业|程序员的时代/i;

const DRAMA_DEBATE_RE =
  /\b(dead|overhyp|bubble|replace|controvers|debate|vs\b|war|lawsuit|quit|fired|warning|shock)\b|淘汰|取代|泡沫|争议|揭秘|避坑|反转|崩盘|暴论|反思|吐槽|吵翻|名存实亡|改革|阵痛|真相|惊呆/i;

const MASS_HOT_TOPIC_RE =
  /热搜|热榜|全网|爆火|普通人|打工人|职场|招聘|薪资|裁员|面试|大厂|副业|赚钱|免费|神器|颠覆|淘汰|马斯克|雷军|华为|苹果|小米|su7|特斯拉|英伟达|豪车|手机|汽车|新能源|房价|教育|英语|消费|生活|AI时代|未来|趋势|实测|争议|真相|吐槽|改革|时代结束|过去了|商业模式|造车|毛利/i;

/**
 * Posts that already uncover the WHY (root causes, mechanisms, financial/structural reality)
 * make dramatically deeper and higher-saving Xiaohongshu / Douyin remixes.
 */
const DEEP_EXPLANATORY_SOURCE_RE =
  /为什么|原因|背后|本质|真相|揭秘|揭露|深度|拆解|复盘|反思|困局|代价|逻辑|结构|矛盾|内幕|时代结束|过去了|凭什么|谁在|藏住了|如何应对|怎么选|杜邦|商业模式|拐点|现实|why|truth|behind|analysis|deep dive|reality|problem/i;

const SHALLOW_STUB_RE =
  /头条实时热榜关注度达|百度热搜实时飙升话题|社区高热讨论帖（\d+ 条真实/;

/**
 * Hardcore / niche engineering jargon that underperforms on Xiaohongshu & Douyin.
 * Heavily penalized during viral selection so `#studio` picks relatable hot topics.
 */
const HARDCORE_TECH_PENALTY_RE =
  /\b(opentelemetry|telemetry|kernel|cuda|fp4|fp8|kv[- ]?cache|compiler|quantization|vllm|sglang|monorepo|pull request|arxiv|theorem|sdk|cli|rust|c\+\+|dockerfile|kubernetes|webpack|linux kernel|rfc|pull-request|syscall|wasm|llvm|onnx|triton|tensorrt|sharding|raft|grpc|protobuf|sqlite|postgres|regex|ast)\b|内核|编译器|量化|链路追踪|底层源码|单元测试|汇编|微架构|字节码|静态类型|指针/i;

export type ViralPickMode = 'hot-mass' | 'career-hiring' | 'kol-talk' | 'tech-tools';
export type RemixAngle = 'deep-insight' | 'sharp-debate' | 'practical-guide';

/**
 * Decode stray HTML named/numeric entities and strip syndication bylines
 * so already-ingested JSON posts & live remix copy render cleanly.
 */
export function sanitizeEditorialText(input: string | undefined | null): string {
  if (!input) return '';
  return input
    .replace(/&ldquo;/gi, '“')
    .replace(/&rdquo;/gi, '”')
    .replace(/&lsquo;/gi, '‘')
    .replace(/&rsquo;/gi, '’')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&hellip;/gi, '…')
    .replace(/&middot;/gi, '·')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&(?:zwnj|zwj|lrm|rlm);/gi, '')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;|&#x27;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/[\u200b-\u200f\ufeff]/g, '')
    .replace(/^[（(][^）)]{0,50}(?:经授权发布|本文作者为|本文转自|来源[:：])[^）)]{0,30}[）)]\s*/g, '')
    .replace(/^文\s*[|｜/]\s*[^\s，。]{1,20}\s+/g, '')
    .replace(/(?:图片|题图|配图)(?:系|由|来源|来自)[^\s，。]{1,14}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isHardcoreNicheTech(text: string): boolean {
  return HARDCORE_TECH_PENALTY_RE.test(text);
}

export function hasExplanatoryDepth(text: string): boolean {
  return DEEP_EXPLANATORY_SOURCE_RE.test(text);
}

export function classifyViralTopicType(item: {
  titleZh?: string;
  originalTitle?: string;
  summaryZh?: string;
  kolMeta?: FeedItem['kolMeta'];
}): ViralTopicType {
  const hay = `${item.titleZh ?? ''} ${item.originalTitle ?? ''} ${item.summaryZh ?? ''} ${item.kolMeta?.keyQuote ?? ''}`;
  if (CAREER_HIRING_RE.test(hay)) return 'career-hiring';
  if (DRAMA_DEBATE_RE.test(hay)) return 'industry-drama';
  if (item.kolMeta) return 'kol-hot-take';
  return 'trending-tech';
}

export function computeViralPotentialScore(item: {
  platform: PlatformId;
  title: string;
  content: string;
  normalizedHotScore: number;
  kolMeta?: FeedItem['kolMeta'];
  metrics: { primaryValue: number; secondaryValue?: number };
}): number {
  const hay = `${item.title} ${item.content} ${item.kolMeta?.keyQuote ?? ''}`;
  let score = item.normalizedHotScore * 0.42;

  // 1) Strong boost for mass-appeal platforms & deep Chinese editorial/hot sources
  if (item.platform === 'hot-topics') score += 22;
  else if (item.platform === 'bilibili' || item.platform === 'douyin' || item.platform === 'xiaohongshu') {
    score += 17;
  } else if (item.platform === 'x' || item.platform === 'youtube') {
    score += 10;
  }

  // 2) Strongly reward posts that ALREADY reveal facts + root causes / deep reasoning!
  const isStub = SHALLOW_STUB_RE.test(item.content) || item.content.trim().length < 48;
  if (DEEP_EXPLANATORY_SOURCE_RE.test(hay)) score += 20;
  if (!isStub && item.content.trim().length >= 110) score += 14;
  else if (isStub) score -= 18;

  // 3) Mass-appeal topics: careers/hiring, relatable debates, consumer tech, concrete figures
  if (CAREER_HIRING_RE.test(hay)) score += 16;
  if (MASS_HOT_TOPIC_RE.test(hay)) score += 12;
  if (DRAMA_DEBATE_RE.test(hay)) score += 10;
  if (item.kolMeta) score += 9;
  if (/\d+%|\d+x|\d+ 倍|\d+万|\d+美元|成本|毛利|免费/.test(hay)) score += 7;
  if ((item.metrics.secondaryValue ?? 0) >= 500) score += 5;

  // Chinese titles perform dramatically better on Xiaohongshu / Douyin than raw English titles
  const zhChars = (item.title.match(/[\u4e00-\u9fff]/g) || []).length;
  if (zhChars >= 8) score += 9;
  else if (zhChars < 3) score -= 12;

  // 4) Strict anti-geek penalty: avoid pure coding/kernel/paper/repo topics in viral studio
  if (HARDCORE_TECH_PENALTY_RE.test(hay)) {
    score -= 38;
  }
  if (
    (item.platform === 'github' || item.platform === 'huggingface' || item.platform === 'hackernews') &&
    !CAREER_HIRING_RE.test(hay) &&
    !MASS_HOT_TOPIC_RE.test(hay)
  ) {
    score -= 22;
  }

  return Math.max(18, Math.min(99, Math.round(score)));
}

const PHRASE_GLOSSARY: Array<[RegExp, string]> = [
  [/\bopen[- ]?source\b/gi, '开源'],
  [/\bmulti[- ]?agent\b/gi, '多智能体'],
  [/\bcoding agent(s)?\b/gi, 'AI 编程智能体'],
  [/\bai agent(s)?\b/gi, 'AI 智能体'],
  [/\breasoning model(s)?\b/gi, '推理大模型'],
  [/\bquantization\b/gi, '量化加速'],
  [/\bbenchmark(s|ing)?\b/gi, '性能实测'],
  [/\bworkflow(s)?\b/gi, '工作流'],
  [/\bframework\b/gi, '框架'],
  [/\barchitecture\b/gi, '架构'],
  [/\bmultimodal\b/gi, '多模态'],
  [/\bweb component\b/gi, 'Web 组件'],
  [/\bhiring\b/gi, '招聘趋势'],
  [/\bsoftware engineer(s|ing)?\b/gi, '软件工程师'],
  [/\blayoff(s)?\b/gi, '裁员潮'],
  [/\binterview(s|ing)?\b/gi, '深度访谈/面试'],
  [/\bsalary|salaries\b/gi, '薪资'],
  [/\bcareer(s)?\b/gi, '职业发展'],
  [/\bstartup(s)?\b/gi, '创业公司'],
  [/\bfounder(s)?\b/gi, '创始人'],
  [/\bpredictions?\b/gi, '趋势预测'],
  [/\bfuture of ai\b/gi, 'AI 未来趋势'],
  [/\bpodcast\b/gi, '播客对谈'],
];

export function craftChineseTitle(params: {
  rawTitle: string;
  language: 'zh' | 'en' | 'other';
  category: TechCategory;
  platform: PlatformId;
  kolName?: string;
  videoTopic?: 'kol-talk' | 'ai-trends' | 'career-hiring' | 'tech-demo';
}): string {
  const { rawTitle, language, category, platform, kolName, videoTopic } = params;
  const clean = rawTitle.trim();
  if (language === 'zh') {
    return clean.slice(0, 120);
  }

  let translated = clean;
  for (const [pattern, zh] of PHRASE_GLOSSARY) {
    translated = translated.replace(pattern, zh);
  }

  const prefix =
    platform === 'hot-topics'
      ? '【全网热议】'
      : platform === 'youtube'
        ? videoTopic === 'career-hiring'
          ? `【AI 招聘职场视频 · ${kolName ?? 'YouTube'}】`
          : videoTopic === 'ai-trends'
            ? `【AI 趋势视频 · ${kolName ?? 'YouTube'}】`
            : `【大V发言视频 · ${kolName ?? 'YouTube'}】`
        : platform === 'bilibili'
          ? '【B站热门视频】'
          : kolName
            ? `【大V原声 · ${kolName}】`
            : platform === 'github'
              ? '【开源飙升】'
              : platform === 'huggingface'
                ? '【前沿论文】'
                : platform === 'reddit'
                  ? '【Reddit 热议】'
                  : platform === 'hackernews'
                    ? '【硅谷热议】'
                    : `【${CATEGORY_META[category].label}】`;

  const body = translated.length > 96 ? `${translated.slice(0, 94).trim()}…` : translated;
  return `${prefix}${body}`;
}

export function craftAttractiveHook(params: {
  titleZh: string;
  content: string;
  language: 'zh' | 'en' | 'other';
  platform: PlatformId;
  category: TechCategory;
  metrics: { primaryLabel: string; primaryValue: number; secondaryLabel?: string; secondaryValue?: number };
  kolMeta?: FeedItem['kolMeta'];
  videoTopic?: 'kol-talk' | 'ai-trends' | 'career-hiring' | 'tech-demo';
}): string {
  const { content, language, platform, category, metrics, kolMeta, videoTopic } = params;

  if (platform === 'hot-topics') {
    const cleanFirst = content
      .split(/(?<=[。！？!?])\s*/)
      .map((s) => s.trim())
      .find(
        (s) =>
          s.length >= 18 &&
          !SHALLOW_STUB_RE.test(s) &&
          !/^本文来自|^原文标题|^【导语】/.test(s)
      );
    if (cleanFirst) {
      return cleanFirst.length > 88 ? `${cleanFirst.slice(0, 86)}…` : cleanFirst;
    }
    const heatStr =
      metrics.primaryValue >= 10000
        ? `${Math.round(metrics.primaryValue / 10000)} 万`
        : `${metrics.primaryValue.toLocaleString()}`;
    return `全网超 ${heatStr} 关注的热议焦点，背后折射出普通人最切身的现实矛盾。`;
  }

  if (videoTopic === 'career-hiring' || CAREER_HIRING_RE.test(`${params.titleZh} ${content}`)) {
    return `直击 AI 时代招聘门槛、薪资结构与岗位洗牌真相，拆解高溢价核心能力与职场突围路径（${PLATFORM_META[platform].shortLabel} ${metrics.primaryValue.toLocaleString()} ${metrics.primaryLabel}）。`;
  }

  if (platform === 'youtube' && kolMeta) {
    return `${kolMeta.name}（${kolMeta.role}）最新视频发言：深度拆解一线 AI 技术演进与行业风向，支持站内直接播放。`;
  }

  if (platform === 'bilibili') {
    return `B站高热科技/知识区视频（${metrics.primaryValue.toLocaleString()} 播放），直击国内一线 AI 趋势与开发者关注焦点，支持站内嵌播。`;
  }

  if (kolMeta?.keyQuote) {
    return `大V暴论：${kolMeta.keyQuote.slice(0, 76)}`;
  }

  if (platform === 'github' && metrics.secondaryLabel === '今日新增' && (metrics.secondaryValue ?? 0) > 0) {
    return `单日暴涨 +${metrics.secondaryValue?.toLocaleString()} Stars（总计 ${metrics.primaryValue.toLocaleString()}），社区开发者正在密集上手的爆款开源项目。`;
  }

  if (language === 'zh') {
    const first = content
      .split(/(?<=[。！？!?])\s*/)
      .map((s) => s.trim())
      .find((s) => s.length >= 14);
    if (first) return first.length > 82 ? `${first.slice(0, 80)}…` : first;
  }

  const statHint =
    metrics.primaryValue > 100
      ? `（${PLATFORM_META[platform].shortLabel} 热度 ${metrics.primaryValue.toLocaleString()} ${metrics.primaryLabel}）`
      : '';

  switch (category) {
    case 'ai-agents':
      return `聚焦自主 Agent 工程化落地与多步任务闭环，直接压缩人工干预与试错成本${statHint}。`;
    case 'llm-models':
      return `展示最新大模型推理加速、架构演进或本地低成本部署方案，实操参考价值极高${statHint}。`;
    case 'dev-tools':
      return `面向开发者日常提效的新锐 AI 编程工具链与工作流实践，上手即可显著提速${statHint}。`;
    case 'research-papers':
      return `前沿研究给出清晰可复现的新思路与基准提升，适合快速跟踪下一代模型方向${statHint}。`;
    case 'open-source':
      return `高星开源仓库提供开箱即用的源码与集成范式，可直接复用进个人或团队项目${statHint}。`;
    default:
      return `引发海内外科技圈密集讨论的高关注热点，折射 AI 行业最新竞争与产品风向${statHint}。`;
  }
}

export function inferUseCases(params: {
  title: string;
  content: string;
  category: TechCategory;
  platform: PlatformId;
  tags: string[];
}): string[] {
  const hay = `${params.title} ${params.content} ${params.tags.join(' ')}`.toLowerCase();
  const cases: string[] = [];

  if (params.platform === 'hot-topics' && !CAREER_HIRING_RE.test(hay)) {
    cases.push('关心社会民生、消费体验与日常热点的普通网友');
    cases.push('想快速看懂全网热搜背后真实利弊与趋势的观察者');
  }

  if (CAREER_HIRING_RE.test(hay)) {
    cases.push('准备 AI / 研发岗位跳槽、面试复盘与薪资谈判的职场人');
    cases.push('想调整技术栈方向、避开被自动化替代岗位的开发者');
  }
  if (/\bmcp\b|agent|智能体|工作流|workflow/.test(hay)) {
    cases.push('搭建个人或团队自动化 AI Agent 工作流与工具调用链路');
  }
  if (/\bvllm\b|\bsglang\b|\bollama\b|quantiz|fp8|fp4|本地部署|单卡/.test(hay)) {
    cases.push('消费级 GPU / 私有化环境低成本部署与推理性能优化');
  }
  if (/coding|cursor|claude code|codex|编程|前端|design|monorepo/.test(hay)) {
    cases.push('提升 AI 辅助编程代码质量、界面美学与大型仓库重构效率');
  }
  if (/rag|search|vector|检索/.test(hay)) {
    cases.push('构建高精度企业知识库问答与代码库智能检索系统');
  }
  if (params.platform === 'huggingface' || params.category === 'research-papers') {
    cases.push('算法工程师/研究者快速追踪前沿论文架构与实验结论');
  }

  if (cases.length < 2) {
    switch (params.category) {
      case 'open-source':
        cases.push('快速评估可直接集成到业务中的高星开源组件');
        cases.push('独立开发者寻找二次开发灵感与参考架构');
        break;
      case 'llm-models':
        cases.push('技术选型决策者对比不同底座模型能力与 API 性价比');
        cases.push('关注大模型最新能力边界的产品经理与创业者');
        break;
      case 'industry-trends':
        cases.push('科技自媒体与内容创作者追踪当日破圈热议选题');
        cases.push('创业者与技术管理者把握 AI 行业竞争格局变化');
        break;
      default:
        cases.push('每天 5 分钟跟进 AI 领域最新高价值工程实战经验');
        cases.push('作为团队内部分享或技术周报的精选参考素材');
    }
  }

  return Array.from(new Set(cases)).slice(0, 3);
}

export function craftChineseSummary(params: {
  rawContent: string;
  language: 'zh' | 'en' | 'other';
  sourceName: string;
  attractiveHook: string;
  useCases: string[];
  metrics: { primaryLabel: string; primaryValue: number; secondaryLabel?: string; secondaryValue?: number };
}): string {
  const { rawContent, language, sourceName, attractiveHook, useCases, metrics } = params;
  if (language === 'zh' && rawContent.length >= 20) {
    return rawContent.slice(0, 480);
  }

  const metricStr =
    metrics.secondaryLabel && (metrics.secondaryValue ?? 0) > 0
      ? `${metrics.primaryLabel} ${metrics.primaryValue.toLocaleString()} / ${metrics.secondaryLabel} ${metrics.secondaryValue?.toLocaleString()}`
      : `${metrics.primaryLabel} ${metrics.primaryValue.toLocaleString()}`;

  const excerpt = rawContent.length > 10 ? ` 原文核心要点：${rawContent.slice(0, 125)}…` : '';
  return `【中文精炼】来自 ${sourceName}（${metricStr}）。${attractiveHook} 典型适用于：${useCases[0] ?? '日常 AI 效率提升'}。${excerpt}`;
}

const TOPIC_TYPE_META: Record<
  ViralTopicType,
  { label: string; hookPrefix: string; arc: string; hashtags: string[] }
> = {
  'career-hiring': {
    label: 'AI 招聘与职场风向',
    hookPrefix: '大厂招聘风向彻底变了',
    arc: '升→跌→升（打破旧认知 → 揭示招聘真实门槛 → 给出立刻能用的破局行动）',
    hashtags: ['#AI招聘', '#程序员求职', '#大模型时代', '#职场干货', '#技术转型', '#AI趋势', '#高薪技能'],
  },
  'kol-hot-take': {
    label: '一线科技大V犀利言论',
    hookPrefix: '圈内顶级大V刚放出大实话',
    arc: '跌→升（戳破行业常见误区 → 抛出大V一线真实判断 → 给出普通人实操建议）',
    hashtags: ['#AI前沿', '#科技大V观点', '#大模型', '#AIAgent', '#科技热议', '#认知升级', '#人工智能'],
  },
  'industry-drama': {
    label: '全网高争议热门话题',
    hookPrefix: '全网都在吵翻的热议话题',
    arc: '跌→升→跌（抛出争议事件 → 拆解正反两派底层逻辑 → 结尾抛问引发评论区站队）',
    hashtags: ['#全网热议', '#热点解读', '#社会观察', '#真实看法', '#普通人视角', '#热搜话题', '#干货分享'],
  },
  'trending-tech': {
    label: '高热度破圈 AI 黑科技',
    hookPrefix: '刚刷爆外网的免费 AI 神器',
    arc: '跌→升（对比传统低效做法 → 展示新方案碾压级效果 → 拆解3步上手场景）',
    hashtags: ['#AI工具', '#效率神器', '#开源项目', '#AIAgent', '#AI编程', '#打工人的效率神器', '#科技情报'],
  },
};

export function getViralTopicLabel(type: ViralTopicType): string {
  return TOPIC_TYPE_META[type].label;
}

function fitXhsTitle20(raw: string): string {
  const trimmed = raw.replace(/\s+/g, ' ').trim();
  const chars = Array.from(trimmed);
  if (chars.length <= 20) return trimmed;
  return `${chars.slice(0, 19).join('')}…`;
}

function extractCleanSentences(item: FeedItem): string[] {
  const rawPool = sanitizeEditorialText(
    [
      item.summaryZh,
      ...(item.keyTakeaways ?? []),
      item.kolMeta?.keyQuote ?? '',
    ]
      .join('。')
      .replace(/【中文精炼】来自[^。]+。?/g, '')
      .replace(/原文核心要点[:：]/g, '')
      .replace(/来源信号[:：][^。]+。?/g, '')
      .replace(/社区热度[:：][^。]+。?/g, '')
  );

  // Never split decimal numbers or stock tickers like 36.5亿 / 002428.SZ on bare ASCII dots
  const parts = rawPool
    .split(/(?<=[。！？!?])\s*|(?<=\.)\s+|\n+/)
    .map((s) => s.trim())
    .filter(
      (s) =>
        s.length >= 14 &&
        !SHALLOW_STUB_RE.test(s) &&
        !/^典型适用于[:：]/.test(s)
    );

  const unique: string[] = [];
  for (const s of parts) {
    const key = s.slice(0, 22);
    if (!unique.some((u) => u.slice(0, 22) === key)) {
      unique.push(s.length > 110 ? `${s.slice(0, 108)}…` : s);
    }
  }
  return unique;
}

function synthesizeDepthAnalysis(item: FeedItem, cleanTitle: string): {
  facts: string[];
  rootCause: string;
  underlyingProblem: string;
  takeaways: string[];
  closingQuestion: string;
  domainHashtags: string[];
} {
  // Match domain on title + opening lead so stray words deep in body never misclassify the topic!
  const titleAndLead = `${cleanTitle} ${item.summaryZh.slice(0, 140)}`;
  const sentences = extractCleanSentences(item);

  const causalSentence = sentences.find((s) =>
    /因为|背后|本质|原因|意味着|核心|逻辑|不再|正在|其实|导致|推动|倒逼|成本|红利|阶段|毛利|竞争|而不是|不是.*而是/.test(s)
  );
  const factSentences = sentences.filter((s) => s !== causalSentence).slice(0, 2);

  // Build crisp factual grounding (always clarify WHO / WHAT / KEY DATA first)
  const facts: string[] = [];
  if (factSentences.length > 0) {
    facts.push(...factSentences);
  } else if (sentences.length > 0) {
    facts.push(sentences[0]);
  } else {
    facts.push(`事件核心：${item.author.name} 在 ${PLATFORM_META[item.platform].label} 披露/热议「${cleanTitle}」。`);
  }
  if (facts.length === 1 && item.metrics.primaryValue >= 1000) {
    facts.push(
      `现场反响：该议题在 ${PLATFORM_META[item.platform].label} 迅速发酵，${item.metrics.primaryLabel} 已达 ${item.metrics.primaryValue.toLocaleString()}，引发从业者与普通网友密集讨论。`
    );
  }

  // Domain-aware deep Root Cause + Underlying Structural Problem (substance over fluff!)
  if (/程序员|写代码|招聘|求职|薪资|年薪|裁员|面试|jobs?|hiring|software engineer|coding/i.test(titleAndLead)) {
    return {
      facts,
      rootCause:
        causalSentence ||
        '表层看是招聘门槛变严或岗位缩水，真正诱因是 AI 把「标准化执行与重复编码」的边际成本压缩到了趋近于零，企业不再愿意为纯人力堆时长买单。',
      underlyingProblem:
        '这件事折射出一个残酷的结构现实：过去十年靠「熟练度 + 信息差」就能拿高薪的中间层正在快速塌陷。真正被淘汰的不是某个岗位名称，而是只会按指令交付、缺乏业务判断与结果兜底能力的工作方式。',
      takeaways: [
        '别再只拿「会写多少代码/会背多少八股」当简历亮点，换成「用 AI 工具独立闭环解决过什么业务问题」',
        '把精力往上游挪：拆解需求、控制质量验收、懂真实业务成本，才是 AI 最难取代的溢价区',
        '趁现在把高频重复工作沉淀成自己的自动化工作流，先让自己成为团队里效率 3 倍的那个人',
      ],
      closingQuestion: '你现在的工作里，有多少比例是「AI 两分钟就能做完的重复执行」？',
      domainHashtags: ['#职场真相', '#AI招聘趋势', '#普通人破局', '#认知升级', '#职业规划', '#深度思考'],
    };
  }

  if (/200\s*美元|平权|定价|毛利|商业模式|收税|2B|杜邦|token|算力/i.test(titleAndLead)) {
    return {
      facts,
      rootCause:
        causalSentence ||
        '早期巨头为了抢占用户心智贴钱做「普惠低价」，但随着推理算力与高质量数据成本飙升，厂商必然转向高毛利分层定价，靠重度专业用户和企业预算回血。',
      underlyingProblem:
        '折射出的深层问题是「技术平权窗口期正在收窄」：当顶级智能从人人都买得起的通用工具，变成按阶层与资本分层供给的生产资料，未来的差距不再是「知不知道 AI」，而是「谁能把高价值工具转化为稳定产出」。',
      takeaways: [
        '趁平权红利还在，尽快摸清 2–3 个高性价比开源/国产模型组合，降低对单一高价订阅的依赖',
        '付费工具值不值，不看参数跑分，只看它能不能帮你直接省下高价值时间或带来真金白银的回报',
        '与其盲目追每一个新模型，不如先沉淀一套属于自己的核心工作流与私有知识库',
      ],
      closingQuestion: '如果顶级 AI 月费涨到普通人肉疼的价格，你会继续付费还是转向开源平替？',
      domainHashtags: ['#AI商业真相', '#科技深度观察', '#普通人红利', '#认知觉醒', '#行业趋势', '#深度好文'],
    };
  }

  if (/agent|智能体|央国企|大标|办公助手|企业级|当工具卖/i.test(titleAndLead)) {
    return {
      facts,
      rootCause:
        causalSentence ||
        '绝大多数厂商还在卷「帮个人写 PPT、自动点网页」的浅层桌面助手，但企业掏真金白银买单的从来不是多一个软件工具，而是能直接嵌入业务流程、交付确定结果的生产力。',
      underlyingProblem:
        '这折射出当下 AI 行业最真实的泡沫与分水岭：90% 的 AI 产品只是给旧流程套壳“炫技”，个人用着新鲜却撑不起商业闭环；真正能穿越周期的，是敢深入脏活累活、对最终经营结果负责的系统级重构。',
      takeaways: [
        '评估任何 AI 产品或项目，别只看 Demo 酷不酷，直接问：它能不能替团队省下真金白银或直接创收？',
        '做 AI 副业或产品转型时，避开和大厂硬卷通用聊天壳，深扎一个细分行业流程反而壁垒最高',
        '普通职场人学 AI 别停在“问问答答”，学会把 Agent 串进自己每天的报表、检索与交付链路才值钱',
      ],
      closingQuestion: '你日常用过的 AI 工具里，是「真能替你干活」的多，还是「玩两天就吃灰」的多？',
      domainHashtags: ['#AIAgent真相', '#商业底层逻辑', '#行业深度', '#企业数字化', '#认知升级', '#深度观察'],
    };
  }

  if (/造车|汽车|豪车|新能源|座舱|手机|苹果|华为|小米|su7|追觅|品牌|消费|OATLY|零售|方向盘/i.test(titleAndLead)) {
    return {
      facts,
      rootCause:
        causalSentence ||
        '很多品牌在流量红利期习惯靠「堆参数、造概念、打价格战」快速起量，但一旦市场回归理性，脱离真实日常高频痛点的伪创新和脆弱现金流就会立刻现原形。',
      underlyingProblem:
        '这件事背后暴露的是当下消费与硬件行业的普遍通病——「技术展示欲」远大于「对真实使用者的尊重」。厂商在发布会卷出一百个花哨卖点，消费者却只想要「好用、省心、不折腾」的基本功。',
      takeaways: [
        '买大件产品别被发布会黑话带节奏，优先看真实老车主/老用户用了半年后的口碑与维修成本',
        '真正的好产品不是让你学一堆复杂功能，而是默默帮用户「少做事、少操心」',
        '所有靠资本补贴或单一爆款撑起来的商业故事，最终都要回归复购率与真实体验检验',
      ],
      closingQuestion: '你买过最让你觉得「发布会吹上天、到手却很鸡肋」的产品是什么？',
      domainHashtags: ['#商业观察', '#消费真相', '#产品思维', '#行业深度', '#避坑指南', '#清醒消费'],
    };
  }

  if (/打车|改革|交通|房价|医保|教育|英语|上班|退休|寒潮|民生|政策|生活/i.test(titleAndLead)) {
    return {
      facts,
      rootCause:
        causalSentence ||
        '任何存量规则调整在过渡期都会触发多方利益再分配：新旧机制并行时，平台效率、从业者收入与普通用户的即时体验往往很难同时兼得。',
      underlyingProblem:
        '表面上大家在吐槽一次具体的不便，更深层反映的其实是「宏观效率优化」与「个体切身获得感」之间的落差——规则设计者看到的是全局指标，而普通人每天承受的是实打实的时间与情绪成本。',
      takeaways: [
        '看热搜事件别急着情绪站队，先拆分「谁受益、谁承担过渡成本、规则有没有给足缓冲期」',
        '面对行业或城市服务过渡期，提前备好替代方案比原地抱怨更能保护自己的日常效率',
        '真正经得起检验的改革，最终一定会倒逼服务方回到「透明规则 + 真实体验」上来',
      ],
      closingQuestion: '面对这类「长期看合理、短期却很折腾」的变化，你觉得阵痛成本该由谁来兜底？',
      domainHashtags: ['#社会观察', '#热点深度解读', '#普通人视角', '#底层逻辑', '#真实思考', '#全网热议'],
    };
  }

  // General AI / Tech / KOL deep analysis fallback (still concrete & insightful)
  return {
    facts,
    rootCause:
      causalSentence ||
      '表面是一场技术能力或产品的单点更新，真正驱动力是头部玩家正在从「展示炫技 Demo」加速转向「争夺真实场景落地与用户心智入口」。',
    underlyingProblem:
      '折射出当下 AI 与科技圈最值得警惕的深层问题：信息噪音增速远超真实认知增速。大多数人每天刷几十条「颠覆/史诗级更新」，却很少静下心验证哪一项真正改变了自己手头的效率与竞争力。',
    takeaways: [
      '判断一条科技热点值不值得跟，只问一句：它有没有把某件高成本的事变便宜 10 倍？',
      '少把时间耗在追热点焦虑上，挑一个真实生活/工作痛点跑通最小闭环，比刷 100 篇评测更有用',
      '保持独立判断：越是全网一致狂欢或一致唱衰的时候，越值得翻看一手数据与反面论据',
    ],
    closingQuestion: '这波看似声势浩大的新变化，你觉得是真拐点，还是又一次焦虑营销？',
    domainHashtags: ['#深度观察', '#AI趋势真相', '#认知升级', '#底层逻辑', '#普通人怎么看', '#科技思考'],
  };
}

/**
 * Generates an editorial-depth 4-layer (Facts -> Root Cause -> Underlying Problem -> Takeaways)
 * remix package for Xiaohongshu (<=20-char title + 4 infographic slides), Douyin, and X.
 */
export function buildRuleViralRemix(
  item: FeedItem,
  candidateItemIds: string[] = [],
  angle: RemixAngle = 'deep-insight'
): ViralRemix {
  const topicType = classifyViralTopicType(item);
  const cleanTitle = sanitizeEditorialText(item.titleZh).replace(/^【[^】]+】/, '').trim();
  const shortCore = Array.from(cleanTitle).slice(0, 14).join('');
  const sourceLabel = PLATFORM_META[item.platform].label;
  const depth = synthesizeDepthAnalysis(item, cleanTitle);

  // Angle-aware title templates (all strictly <= 20 chars for Xiaohongshu!)
  const xhsTitles =
    angle === 'sharp-debate'
      ? [
          fitXhsTitle20(`别被带偏！${shortCore}`),
          fitXhsTitle20(`全网吵翻：${shortCore}`),
          fitXhsTitle20(`说句扎心的：${shortCore}`),
        ]
      : angle === 'practical-guide'
        ? [
            fitXhsTitle20(`普通人必看：${shortCore}`),
            fitXhsTitle20(`避坑指南！${shortCore}`),
            fitXhsTitle20(`3步看懂：${shortCore}`),
          ]
        : [
            fitXhsTitle20(`撕开真相：${shortCore}`),
            fitXhsTitle20(`看懂背后原因！${shortCore}`),
            fitXhsTitle20(`比表面更扎心：${shortCore}`),
          ];

  const introLine =
    angle === 'sharp-debate'
      ? `说句可能得罪人的大实话：关于「${cleanTitle}」，网上绝大多数讨论根本没说到点子上 👇`
      : angle === 'practical-guide'
        ? `刷到「${cleanTitle}」先别光顾着焦虑，直接拆出背后逻辑和普通人立刻能用的应对清单 👇`
        : `先别急着划走，今天把「${cleanTitle}」背后的来龙去脉和真正扎心的问题一次讲透 👇`;

  const xhsBody = [
    introLine,
    '',
    `📌 一、先把事实讲清楚（不带情绪还原）`,
    ...depth.facts.map((f) => `• ${f}`),
    '',
    `🔍 二、为什么会出现这个现象？（核心缘由）`,
    `${depth.rootCause}`,
    '',
    `⚠️ 三、比事件本身更值得深思的问题`,
    `${depth.underlyingProblem}`,
    '',
    `💡 四、普通人看懂之后的 3 条清醒建议`,
    ...depth.takeaways.map((t, idx) => `${idx + 1}️⃣ ${t}`),
    '',
    `👇 评论区认真聊聊：${depth.closingQuestion}`,
  ].join('\n');

  const xhsSlides = [
    {
      page: 1,
      heading: fitXhsTitle20(cleanTitle),
      subtext: depth.underlyingProblem.slice(0, 72),
      visualHint: '小红书原生高点击封面：荧光笔重点划词 + 核心痛点副标题 + 左滑引导',
    },
    {
      page: 2,
      heading: '先把事实讲清楚',
      subtext: depth.facts.join('\n'),
      visualHint: '事实脉络还原卡：编号拆解关键经过、数据与出处',
    },
    {
      page: 3,
      heading: '现象背后真正的问题',
      subtext: `${depth.rootCause}\n---\n${depth.underlyingProblem}`,
      visualHint: '双层对照信息图：上半区「直接缘由」→ 向下箭头 → 下半区高亮「折射出的深层问题」',
    },
    {
      page: 4,
      heading: '普通人的清醒破局指南',
      subtext: `${depth.takeaways.map((t, i) => `${i + 1}. ${t}`).join('\n')}\n---\n${depth.closingQuestion}`,
      visualHint: '行动清单卡 + 底部争议提问互动卡（拉高评论与收藏率）',
    },
  ];

  const extraTags = item.tags
    .filter((t) => !/^(全网热榜|百度热搜|头条热榜|社区热议|虎嗅深度|爱范儿|钛媒体|YouTube|B站|AI Tech)$/i.test(t))
    .slice(0, 2)
    .map((t) => (t.startsWith('#') ? t : `#${t.replace(/\s+/g, '')}`));
  const mergedTags = Array.from(new Set([...depth.domainHashtags, ...extraTags])).slice(0, 8);

  // X (Twitter) prefers restrained, high-signal 2–3 hashtags (no tag spam!)
  const xHashtags = Array.from(
    new Set([
      ...(/ai|agent|gpt|claude|deepseek|大模型|智能体/i.test(`${cleanTitle} ${item.summaryZh}`)
        ? ['#AI', '#TechTrends']
        : ['#深度观察', '#商业趋势']),
      ...(mergedTags[0] ? [mergedTags[0]] : []),
    ])
  ).slice(0, 3);

  const fitTweet = (text: string, maxChars = 270): string => {
    const chars = Array.from(text.trim());
    if (chars.length <= maxChars) return text.trim();
    return `${chars.slice(0, maxChars - 1).join('')}…`;
  };

  const xOpening =
    angle === 'sharp-debate'
      ? `说个反共识观点：关于「${cleanTitle}」，很多人都在讨论表面热闹，却刻意回避了最扎心的真问题：`
      : angle === 'practical-guide'
        ? `拆解完「${cleanTitle}」的一手事实与底层逻辑，提炼出普通人最该记住的 3 点：`
        : `关于「${cleanTitle}」，很多人只看到了表面新闻，却忽略了背后最值得警惕的问题：`;

  const xSinglePost = [
    xOpening,
    '',
    `1/ 事实脉络：${depth.facts[0]}`,
    `2/ 真实缘由：${depth.rootCause}`,
    `3/ 折射出的深层问题：${depth.underlyingProblem}`,
    '',
    `普通人/从业者最该关注的一点：${depth.takeaways[0]}`,
    '',
    `${depth.closingQuestion}`,
    '',
    `${xHashtags.join(' ')}`,
  ].join('\n');

  const xThreadTweets = [
    fitTweet(
      angle === 'sharp-debate'
        ? `1/4 说句逆耳实话：关于「${cleanTitle}」，多数人的关注点根本跑偏了。\n\n把事实和深层矛盾摊开看，这才是真正值得警惕的事 🧵👇\n\n${xHashtags.join(' ')}`
        : angle === 'practical-guide'
          ? `1/4 看完「${cleanTitle}」别只顾着围观，4 条推文带你理清事实、看透原因，并给普通人 3 条实操建议 🧵👇\n\n${xHashtags.join(' ')}`
          : `1/4 关于「${cleanTitle}」，别只看表面热闹。\n\n把一手事实和背后逻辑拆开看，它真正折射出的问题比事件本身更值得警惕 🧵👇\n\n${xHashtags.join(' ')}`,
      260
    ),
    fitTweet(
      `2/4 先把事实讲清楚（来自 ${sourceLabel}）：\n\n• ${depth.facts[0]}${depth.facts[1] ? `\n• ${depth.facts[1]}` : ''}`,
      265
    ),
    fitTweet(
      `3/4 为什么会发生？又暴露了什么深层问题？\n\n直接缘由：${depth.rootCause}\n\n深层矛盾：${depth.underlyingProblem}`,
      268
    ),
    fitTweet(
      `4/4 清醒破局视角：\n\n• ${depth.takeaways[0]}\n• ${depth.takeaways[1] ?? depth.takeaways[0]}\n\n你怎么看？${depth.closingQuestion}\n原文参考：${item.url}`,
      270
    ),
  ];

  const stopHook = `停一下，先别急着对「${shortCore}」下结论——大多数人只看到了表面热闹，却漏掉了背后最扎心的那个问题。`;
  const stayGap = `把来龙去脉扒清楚之后你会发现，真正决定走向的根本不是新闻里说的那句话，而是藏在底层的结构变化。`;
  const oneSentenceShareHook = `这篇把「${shortCore}」背后的真实原因和隐患讲透了，看完比刷十条碎新闻都清醒。`;

  const scriptBeats = [
    {
      timeRange: '00:00 - 00:04',
      visual: '首帧黑金高反差大字弹出核心问题，底部配新闻原出处角标建立可信度',
      voiceover: stopHook,
      beatLogic: 'STOP 反直觉切入（拒绝浅层复述标题）',
    },
    {
      timeRange: '00:04 - 00:15',
      visual: '快节奏事实卡片逐条切入，高亮关键数字与原帖事实依据',
      voiceover: `先把事实讲清楚：${depth.facts[0]} ${depth.facts[1] ?? ''}`,
      beatLogic: 'FACT 清晰还原事实（建立信息密度与信任感）',
    },
    {
      timeRange: '00:15 - 00:30',
      visual: '上下双栏对比动画：「表面现象」变灰，「真实缘由 & 深层问题」荧光高亮放大',
      voiceover: `很多人以为这只是偶然事件，但是看透缘由你会明白：${depth.rootCause} 更扎心的是——${depth.underlyingProblem}`,
      beatLogic: 'DEPTH 缘由拆解 + 折射深层问题（核心思想内涵）',
    },
    {
      timeRange: '00:30 - 00:42',
      visual: '3 条极简清单依次拍入画面，重点词加荧光色下划线',
      voiceover: `因此，普通人真正该做的是这三件事：第一，${depth.takeaways[0]}；第二，${depth.takeaways[1]}。`,
      beatLogic: 'FINISH 清醒破局建议（因果落地，促成收藏）',
    },
    {
      timeRange: '00:42 - 00:50',
      visual: '定格大字提问卡片 + 底部引导评论区各抒己见',
      voiceover: `最后把问题留给评论区：${depth.closingQuestion} 欢迎留下你的真实经历，转给你身边正在关心这件事的朋友一起聊聊。`,
      beatLogic: 'SEND 高阶观点互动（拉动长评与转发）',
    },
  ];

  return {
    sourceItemId: item.id,
    sourceTitle: item.titleZh,
    sourceAuthor: item.author.name,
    sourcePlatform: item.platform,
    sourceUrl: item.url,
    viralTopicType: topicType,
    viralScore: item.viralScore,
    whyItWillGoViral: `兼具「真实事实细节 + 深层缘由拆解 + 大众现实共鸣」（综合深度爆款分 ${item.viralScore}/100）：来自 ${sourceLabel}，不流于表面情绪，极易触发小红书高收藏与抖音评论区深度讨论。`,
    oneSentenceShareHook,
    depthAnalysis: {
      facts: depth.facts,
      rootCause: depth.rootCause,
      underlyingProblem: depth.underlyingProblem,
      takeaways: depth.takeaways,
    },
    candidateItemIds,
    xiaohongshu: {
      titles: xhsTitles,
      body: xhsBody,
      slides: xhsSlides,
      hashtags: mergedTags,
      pinnedComment: `完整深度拆解都在图里了～${depth.closingQuestion} 欢迎在评论区聊聊你的亲身感受！`,
    },
    douyin: {
      title: `${fitXhsTitle20(`看透真相：${shortCore}`)} ${mergedTags.slice(0, 3).join(' ')}`,
      stopHook,
      stayGap,
      emotionalArc: '还原事实 → 拆解缘由 → 点破深层问题 → 给出清醒建议',
      scriptBeats,
      hashtags: mergedTags,
      pinnedComment: `${depth.closingQuestion} 评论区说说你的真实看法 👇`,
    },
    x: {
      singlePost: xSinglePost,
      threadTweets: xThreadTweets,
      hashtags: xHashtags,
      quoteComment: `补充原文链接方便查证与延伸阅读：${item.url} — ${depth.closingQuestion}`,
    },
  };
}

export function pickDailyViralCandidates(
  items: FeedItem[],
  mode: ViralPickMode = 'hot-mass'
): FeedItem[] {
  const scored = items.map((item) => {
    const hay = `${item.titleZh} ${item.originalTitle} ${item.summaryZh} ${item.tags.join(' ')}`;
    const recomputed = computeViralPotentialScore({
      platform: item.platform,
      title: item.titleZh,
      content: item.summaryZh,
      normalizedHotScore: item.normalizedHotScore,
      kolMeta: item.kolMeta,
      metrics: item.metrics,
    });
    let rankScore = recomputed * 0.72 + item.viralScore * 0.28;

    // Bonus for deep explanatory articles that already reveal root causes & real facts
    const isRichDeep =
      DEEP_EXPLANATORY_SOURCE_RE.test(hay) &&
      !SHALLOW_STUB_RE.test(item.summaryZh) &&
      item.summaryZh.length >= 90;
    if (isRichDeep) rankScore += 18;
    if (SHALLOW_STUB_RE.test(item.summaryZh)) rankScore -= 14;

    if (mode === 'hot-mass') {
      if (item.platform === 'hot-topics') rankScore += 14;
      if (item.platform === 'bilibili' || item.platform === 'douyin' || item.platform === 'xiaohongshu') {
        rankScore += 9;
      }
      if (isHardcoreNicheTech(hay)) rankScore -= 32;
    } else if (mode === 'career-hiring') {
      if (CAREER_HIRING_RE.test(hay) || item.media?.videoTopic === 'career-hiring') rankScore += 34;
      if (isHardcoreNicheTech(hay)) rankScore -= 22;
    } else if (mode === 'kol-talk') {
      if (item.kolMeta || item.media?.videoTopic === 'kol-talk') rankScore += 28;
      if (isHardcoreNicheTech(hay)) rankScore -= 18;
    } else if (mode === 'tech-tools') {
      if (item.category === 'dev-tools' || item.category === 'ai-agents' || item.platform === 'bilibili') {
        rankScore += 18;
      }
    }

    if (item.isDemo) rankScore -= 14;

    return { item, rankScore };
  });

  scored.sort((a, b) => b.rankScore - a.rankScore);
  return scored.slice(0, 8).map((s) => s.item);
}
