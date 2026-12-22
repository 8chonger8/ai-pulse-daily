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
  /\b(hiring|hire|job|salary|layoff|career|interview|recruit|engineer role|compensation|intern)\b|招聘|年薪|薪资|裁员|面试|求职|职场|大厂|校招|社招|跳槽/i;

const DRAMA_DEBATE_RE =
  /\b(dead|overhyp|bubble|replace|controvers|debate|vs\b|war|lawsuit|quit|fired|warning|shock)\b|淘汰|取代|泡沫|争议|揭秘|避坑|反转|崩盘|暴论|反思/i;

export function classifyViralTopicType(item: {
  titleZh?: string;
  originalTitle?: string;
  summaryZh?: string;
  kolMeta?: FeedItem['kolMeta'];
}): ViralTopicType {
  const hay = `${item.titleZh ?? ''} ${item.originalTitle ?? ''} ${item.summaryZh ?? ''} ${item.kolMeta?.keyQuote ?? ''}`;
  if (CAREER_HIRING_RE.test(hay)) return 'career-hiring';
  if (item.kolMeta) return 'kol-hot-take';
  if (DRAMA_DEBATE_RE.test(hay)) return 'industry-drama';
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
  let score = item.normalizedHotScore * 0.52;

  // Mass-appeal boosters: KOL opinions, hiring/career topics, controversy/debates, social traction
  if (item.kolMeta) score += 18;
  if (CAREER_HIRING_RE.test(hay)) score += 16;
  if (DRAMA_DEBATE_RE.test(hay)) score += 12;
  if (/\d+%|\d+x|\d+ 倍|分钟|小时|成本|免费|开源/.test(hay)) score += 7;
  if (
    item.platform === 'x' ||
    item.platform === 'xiaohongshu' ||
    item.platform === 'douyin' ||
    item.platform === 'youtube' ||
    item.platform === 'bilibili'
  ) {
    score += 8;
  }
  if ((item.metrics.secondaryValue ?? 0) >= 500) score += 6;

  return Math.max(35, Math.min(99, Math.round(score)));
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
    platform === 'youtube'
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
    return rawContent.slice(0, 220);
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
    hookPrefix: '全网都在吵翻的 AI 新变化',
    arc: '跌→升→跌（抛出争议事件 → 拆解正反两派底层逻辑 → 结尾抛问引发评论区站队）',
    hashtags: ['#AI热点', '#科技观察', '#人工智能', '#效率革命', '#行业真相', '#未来趋势', '#热议话题'],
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

/**
 * Generates a Tuan Le 5-Step (STOP / STAY / FEEL / FINISH / SEND) viral remix package
 * for both Xiaohongshu (illustrated carousel post) and Douyin (45-second short video script).
 */
export function buildRuleViralRemix(
  item: FeedItem,
  candidateItemIds: string[] = []
): ViralRemix {
  const topicType = classifyViralTopicType(item);
  const meta = TOPIC_TYPE_META[topicType];
  const cleanTitle = item.titleZh.replace(/^【[^】]+】/, '').trim();
  const shortCore = cleanTitle.slice(0, 32);
  const hook = item.attractiveHook || item.kolMeta?.keyQuote || item.summaryZh.slice(0, 64);
  const cases = item.useCases.length > 0 ? item.useCases : ['希望抢先抓住 AI 效率红利的职场人与开发者', '每天跟进海内外一线趋势的内容与产品从业者'];
  const sourceLabel = PLATFORM_META[item.platform].label;

  const xhsTitles = [
    `🔥 ${meta.hookPrefix}！${shortCore}，看完直接省走半年弯路`,
    `💥 刚刷爆 ${sourceLabel}：${item.author.name} 最新重磅分享，普通人怎么抓住这波红利？`,
    `⚠️ 别再按老方法卷了！关于「${shortCore}」的 3 个真实真相`,
  ];

  const xhsBody = [
    `姐妹/兄弟们，今天刷 ${sourceLabel} 看到这条直接头皮发麻 👇`,
    '',
    `📌 发生了什么？`,
    `${item.author.name} 刚刚放出一个在圈内疯传的新动态：「${cleanTitle}」`,
    '',
    `🔥 最炸裂的核心看点：`,
    `${hook}`,
    '',
    `💡 为什么这件事和你息息相关？（3 个直接落地场景）`,
    ...cases.map((c, idx) => `${idx + 1}️⃣ ${c}`),
    '',
    `🧠 我的 3 句大白话总结：`,
    `• 过去大家拼的是信息差和堆时间，但是现在真正的分水岭是“会不会借力新范式”`,
    `• 越早上手验证的人，越容易吃到第一波效率与薪资溢价`,
    `• 建议先点赞收藏，今天抽 10 分钟照着原帖实测一遍！`,
    '',
    `👇 评论区聊聊：你觉得这个趋势会最快改变哪个岗位？蹲一个神回复！`,
  ].join('\n');

  const xhsSlides = [
    {
      page: 1,
      heading: `${meta.hookPrefix}！`,
      subtext: shortCore,
      visualHint: '高对比杂志大字封面：大号黑体主标题 + 亮色数据角标（如热度/大V认证）',
    },
    {
      page: 2,
      heading: '为什么全网都在转？',
      subtext: hook.slice(0, 58),
      visualHint: `原帖关键截图拼贴 + 红框圈出核心金句与 ${sourceLabel} 爆款互动数据`,
    },
    {
      page: 3,
      heading: '普通人最直接的 3 个机会',
      subtext: cases.slice(0, 2).join('；'),
      visualHint: '三栏极简清单卡片，每条配一个醒目编号与痛点对比',
    },
    {
      page: 4,
      heading: '今天立刻能做的 1 件事',
      subtext: '收藏保存原链接，挑一个真实工作场景跑通最小闭环',
      visualHint: '极简行动清单 + 底部引导评论区互动提问',
    },
  ];

  const extraTags = item.tags
    .slice(0, 3)
    .map((t) => (t.startsWith('#') ? t : `#${t.replace(/\s+/g, '')}`));
  const mergedTags = Array.from(new Set([...meta.hashtags, ...extraTags])).slice(0, 9);

  const stopHook = `停一下！别再用去年的老思路看 AI 了——${item.author.name} 刚在 ${sourceLabel} 扔出一颗炸弹，半天刷爆全网！`;
  const stayGap = `很多人看完第一反应是焦虑，但是最反常识的真相，其实藏在最后那个绝大多数人没注意到的细节里。`;
  const oneSentenceShareHook = `快看这条：${item.author.name} 刚拆解了「${shortCore}」，看完直接明白这波 AI 趋势该往哪使劲！`;

  const scriptBeats = [
    {
      timeRange: '00:00 - 00:03',
      visual: '首帧大号花字居中弹出 + 轻快音效卡点，右上角贴「每日一线情报官」权威标签',
      voiceover: stopHook,
      beatLogic: 'STOP 0.5s 停滑 + 权威捷径（不开场硬广）',
    },
    {
      timeRange: '00:03 - 00:10',
      visual: `快速切入 ${sourceLabel} 原帖高赞数据截图放大特写，红笔高亮关键句`,
      voiceover: `${stayGap} 原帖核心就一句话：${hook}`,
      beatLogic: 'STAY 信息缺口（抛出悬念，答案留到后半段）',
    },
    {
      timeRange: '00:10 - 00:28',
      visual: '左右分屏对比图：左边“传统耗时做法”灰暗，右边“新范式结果”高亮弹出数字',
      voiceover: `以前大家总觉得这只是极客圈的自嗨，但是这次完全不一样！你看它真正戳中的场景：第一，${cases[0]}；第二，${cases[1] ?? '帮普通人把重复工作压缩到几分钟'}。`,
      beatLogic: 'FEEL Layer-3 情绪共鸣（但是 — 打破预期制造冲突）',
    },
    {
      timeRange: '00:28 - 00:42',
      visual: '节奏加快，3 张极简要点卡片依次拍入画面，配清脆打字机音效',
      voiceover: `因此，真正拉开差距的从来不是谁会背概念，而是谁今天就把这件事跑进自己的工作流。原帖细节和清单我都整理好了，先点个收藏免得划走找不到。`,
      beatLogic: 'FINISH 契诃夫之枪回收（因此 — 因果落地）',
    },
    {
      timeRange: '00:42 - 00:50',
      visual: '回到主画面定格，底部弹出互动投票花字：“A 立刻上手 / B 先观望”',
      voiceover: `最后问一句：面对这波变化，你会第一时间切入，还是继续观望？评论区打个 1 或 2，顺手转给你最卷的那个同事看看！`,
      beatLogic: 'SEND 社交货币 + 评论区互动钩子',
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
    whyItWillGoViral: `具备「${meta.label}」高破圈基因（传播潜力 ${item.viralScore}/100）：自带 ${sourceLabel} 高互动背书与清晰痛点反差，既适合程序员/职场人收藏，也极易在评论区引发观点碰撞。`,
    oneSentenceShareHook,
    candidateItemIds,
    xiaohongshu: {
      titles: xhsTitles,
      body: xhsBody,
      slides: xhsSlides,
      hashtags: mergedTags,
      pinnedComment: `原帖出处与完整实操清单已整理好！大家对「${shortCore}」还有什么疑问，评论区扣【清单】或直接留言交流～`,
    },
    douyin: {
      title: `${meta.hookPrefix}！${shortCore}，看完少走半年弯路 ${mergedTags.slice(0, 4).join(' ')}`,
      stopHook,
      stayGap,
      emotionalArc: meta.arc,
      scriptBeats,
      hashtags: mergedTags,
      pinnedComment: `这波变化你站哪一边？评论区留下你的行业/岗位，我抽 5 位帮你拆解具体落地用法 👇`,
    },
  };
}

export function pickDailyViralCandidates(items: FeedItem[]): FeedItem[] {
  return [...items]
    .sort((a, b) => {
      if (b.viralScore !== a.viralScore) return b.viralScore - a.viralScore;
      return b.normalizedHotScore - a.normalizedHotScore;
    })
    .slice(0, 6);
}
