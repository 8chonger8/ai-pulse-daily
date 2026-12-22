import type { PlatformId } from '../../shared/schema.js';
import { stableHashId, type ConnectorResult, type RawFeedItem } from './types.js';

export function buildDemoSocialResults(
  missingPlatforms: PlatformId[],
  now: Date
): Map<PlatformId, ConnectorResult> {
  const map = new Map<PlatformId, ConnectorResult>();
  const nowIso = now.toISOString();
  const minsAgo = (m: number) => new Date(now.getTime() - m * 60 * 1000).toISOString();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600 * 1000).toISOString();

  if (missingPlatforms.includes('x')) {
    const items: RawFeedItem[] = [
      {
        id: stableHashId('x', 'demo-x-1'),
        platform: 'x',
        sourceName: 'X (1h 示例预览 · 配置 X_BEARER_TOKEN 自动直连)',
        isDemo: true,
        isLastHour: true,
        title: 'Multi-Agent 编排架构实测：通过 MCP + 异步子代理将复杂代码库重构耗时压缩 68%',
        content:
          'We benchmarked hierarchical coding agents using Model Context Protocol (MCP) tools with sandboxed verification loops. Splitting planning, retrieval, and test execution across specialized agents reduced token waste by 41% and cut wall-clock latency by 68%.',
        url: 'https://x.com/search?q=MCP+coding+agent+LLM',
        author: { name: 'Andrej Tech Notes', handle: '@ai_systems_lab' },
        media: { type: 'none' },
        metrics: { primaryLabel: 'Likes', primaryValue: 6420, secondaryLabel: 'Reposts', secondaryValue: 1380 },
        publishedAt: minsAgo(11),
        language: 'en',
        rawTags: ['MCP', 'Coding Agent', 'Benchmark'],
      },
      {
        id: stableHashId('x', 'demo-x-2'),
        platform: 'x',
        sourceName: 'X (1h 示例预览 · 配置 X_BEARER_TOKEN 自动直连)',
        isDemo: true,
        isLastHour: true,
        title: '开源推理模型 FP8 量化单卡部署实战：消费级 GPU 跑出 92 tok/s 的关键调优清单',
        content:
          'Step-by-step guide on running open-weight reasoning LLMs with FP8 KV-cache and speculative decoding on a single workstation GPU using vLLM and SGLang. Includes memory profiling charts and batching configs.',
        url: 'https://x.com/search?q=vLLM+SGLang+FP8+reasoning',
        author: { name: 'GPU Kernel Club', handle: '@kernel_craft' },
        media: { type: 'none' },
        metrics: { primaryLabel: 'Likes', primaryValue: 4190, secondaryLabel: 'Reposts', secondaryValue: 920 },
        publishedAt: minsAgo(27),
        language: 'en',
        rawTags: ['vLLM', 'SGLang', 'Quantization'],
      },
      {
        id: stableHashId('x', 'demo-x-3'),
        platform: 'x',
        sourceName: 'X (1h 示例预览 · 配置 X_BEARER_TOKEN 自动直连)',
        isDemo: true,
        isLastHour: true,
        title: '硅谷一线大厂最新 AI 招聘标准曝光：不再考死记硬背八股文，现场给 Agent 沙盒限时交付系统',
        content:
          'Major AI labs and tech companies are overhauling engineering hiring in 2026: instead of LeetCode memorization, candidates get a live coding agent + repo and are graded on architecture taste, verification loops, and debugging judgment. Senior AI Systems roles now command 35%+ salary premiums.',
        url: 'https://x.com/search?q=AI+engineering+hiring+2026+salary',
        author: { name: 'Silicon Valley Hiring Pulse', handle: '@sv_tech_careers' },
        media: { type: 'none' },
        metrics: { primaryLabel: 'Likes', primaryValue: 9840, secondaryLabel: 'Reposts', secondaryValue: 2640 },
        publishedAt: minsAgo(36),
        language: 'zh',
        rawTags: ['AI招聘', '大厂面试', '高薪趋势'],
      },
    ];
    map.set('x', {
      platform: 'x',
      provider: '演示预览模式（配置 X_BEARER_TOKEN 自动每小时直连）',
      status: 'demo',
      items,
      durationMs: 1,
      message: '当前为示例预览数据，配置官方 X_BEARER_TOKEN 或 APIFY/TAVILY 后每小时自动拉取 X 新帖。',
    });
  }

  if (missingPlatforms.includes('reddit')) {
    const items: RawFeedItem[] = [
      {
        id: stableHashId('reddit', 'demo-rd-1'),
        platform: 'reddit',
        sourceName: 'Reddit r/LocalLLaMA (示例兜底)',
        isDemo: true,
        isLastHour: true,
        subreddit: 'r/LocalLLaMA',
        title: '单卡 24GB 实测 FP4 KV-Cache 量化：70B 推理模型提速 2.1x 且长文本评测几乎无损',
        content:
          'Shared full vLLM / llama.cpp flags and perplexity benchmarks comparing FP4 KV-Cache vs Q8 on 32k context coding tasks.',
        url: 'https://www.reddit.com/r/LocalLLaMA/',
        author: { name: 'u/local_quant_dev', handle: 'r/LocalLLaMA' },
        media: { type: 'none' },
        metrics: { primaryLabel: 'Upvotes', primaryValue: 412, secondaryLabel: 'Comments', secondaryValue: 89 },
        publishedAt: minsAgo(14),
        language: 'en',
        rawTags: ['r/LocalLLaMA', 'Quantization', 'vLLM'],
      },
      {
        id: stableHashId('reddit', 'demo-rd-2'),
        platform: 'reddit',
        sourceName: 'Reddit r/ClaudeAI (示例兜底)',
        isDemo: true,
        isLastHour: true,
        subreddit: 'r/ClaudeAI',
        title: '用 VoltAgent DESIGN.md + MCP 自动审查前端视觉一致性的完整工作流复盘',
        content:
          'Putting a real brand DESIGN.md at repo root eliminated generic purple gradients and cut UI review rounds by 60%.',
        url: 'https://www.reddit.com/r/ClaudeAI/',
        author: { name: 'u/design_systems_eng', handle: 'r/ClaudeAI' },
        media: { type: 'none' },
        metrics: { primaryLabel: 'Upvotes', primaryValue: 286, secondaryLabel: 'Comments', secondaryValue: 64 },
        publishedAt: minsAgo(26),
        language: 'en',
        rawTags: ['r/ClaudeAI', 'MCP', 'AI Coding'],
      },
      {
        id: stableHashId('reddit', 'demo-rd-3'),
        platform: 'reddit',
        sourceName: 'Reddit r/MachineLearning (示例兜底)',
        isDemo: true,
        isLastHour: true,
        subreddit: 'r/MachineLearning',
        title: '[R] 论文拆解：用异步环境交互奖励替代静态 SFT，多步 Coding Agent 规划准确率提升 24%',
        content:
          'New RL post-training paper shows sandboxed test-feedback rewards outperform static trajectory distillation on long-horizon repo edits.',
        url: 'https://www.reddit.com/r/MachineLearning/',
        author: { name: 'u/ml_systems_paper', handle: 'r/MachineLearning' },
        media: { type: 'none' },
        metrics: { primaryLabel: 'Upvotes', primaryValue: 214, secondaryLabel: 'Comments', secondaryValue: 47 },
        publishedAt: minsAgo(41),
        language: 'en',
        rawTags: ['r/MachineLearning', 'Reasoning', 'AI Agent'],
      },
      {
        id: stableHashId('reddit', 'demo-rd-4'),
        platform: 'reddit',
        sourceName: 'Reddit r/OpenAI (示例兜底)',
        isDemo: true,
        isLastHour: true,
        subreddit: 'r/OpenAI',
        title: '对比实测主流推理模型在 20 万行 TypeScript Monorepo 跨文件重构的 Token 成本与成功率',
        content:
          'Benchmarked 5 frontier coding models across 40 real PR tasks measuring compile pass rate, unit test recovery, and total API cost.',
        url: 'https://www.reddit.com/r/OpenAI/',
        author: { name: 'u/ts_monorepo_bench', handle: 'r/OpenAI' },
        media: { type: 'none' },
        metrics: { primaryLabel: 'Upvotes', primaryValue: 179, secondaryLabel: 'Comments', secondaryValue: 58 },
        publishedAt: minsAgo(53),
        language: 'en',
        rawTags: ['r/OpenAI', 'AI Coding', 'Benchmark'],
      },
    ];
    map.set('reddit', {
      platform: 'reddit',
      provider: 'Reddit 示例兜底（配置 OAuth2 稳定直连）',
      status: 'demo',
      items,
      durationMs: 1,
      message: '当前网络直连 Reddit 受限，已展示兜底示例；配置 REDDIT_CLIENT_ID/SECRET 即可稳定直连。',
    });
  }

  if (missingPlatforms.includes('douyin')) {
    const items: RawFeedItem[] = [
      {
        id: stableHashId('douyin', 'demo-dy-1'),
        platform: 'douyin',
        sourceName: '抖音 (示例预览 · 配置 API 后自动替换)',
        isDemo: true,
        title: '大V现场发言实录：2026 AI 招聘正在彻底洗牌，这 3 类岗位年薪暴涨而纯执行岗加速萎缩',
        content:
          '一线科技大V深度拆解最新大厂与 AI 独角兽校招/社招 JD 变化：会写业务 CRUD 的初级岗竞争白热化，而懂 AI Agent 架构、评测闭环与垂直业务落地的复合型工程师薪资溢价超 40%。',
        url: 'https://www.douyin.com/search/AI%E6%8B%9B%E8%81%98%20%E7%A8%8B%E5%BA%8F%E5%91%98%E8%96%AA%E8%B5%84%E8%B6%8B%E5%8A%BF',
        author: { name: '硅谷一线科技观察', handle: '@sv_ai_trends' },
        media: { type: 'video', durationSec: 214, videoTopic: 'career-hiring' },
        metrics: { primaryLabel: '点赞', primaryValue: 64500, secondaryLabel: '评论', secondaryValue: 4820 },
        publishedAt: hoursAgo(2),
        language: 'zh',
        rawTags: ['AI招聘职场', '大V发言', 'AI趋势'],
      },
      {
        id: stableHashId('douyin', 'demo-dy-2'),
        platform: 'douyin',
        sourceName: '抖音 (示例预览 · 配置 API 后自动替换)',
        isDemo: true,
        title: '3 分钟看懂最新开源视觉大模型本地部署：笔记本离线识图写代码全流程演示',
        content:
          '手把手演示如何用 Ollama + 开源多模态视觉模型在本地电脑搭建离线代码助手，直接拖入 UI 设计稿自动生成 React + Tailwind 响应式页面，全程不花一分钱 API 费用。',
        url: 'https://www.douyin.com/search/AI%E5%A4%A7%E6%A8%A1%E5%9E%8B%20%E5%BC%80%E6%BA%90',
        author: { name: '极客硬件研究所', handle: '@geek_ai_lab' },
        media: { type: 'video', durationSec: 186, videoTopic: 'tech-demo' },
        metrics: { primaryLabel: '点赞', primaryValue: 48200, secondaryLabel: '评论', secondaryValue: 2340 },
        publishedAt: hoursAgo(4),
        language: 'zh',
        rawTags: ['多模态', 'Ollama', 'AI编程'],
      },
      {
        id: stableHashId('douyin', 'demo-dy-3'),
        platform: 'douyin',
        sourceName: '抖音 (示例预览 · 配置 API 后自动替换)',
        isDemo: true,
        title: '硬核拆解 AI Agent 趋势与浏览器自动操作原理：为什么大厂今年都在押注自主智能体？',
        content:
          '深度对比目前主流自主 Agent 控制浏览器的两条技术路线，结合硅谷投资人与一线 CTO 最新发言，预判 2026 下半年 AI Agent 在企业工作流与个人助手上的爆发拐点。',
        url: 'https://www.douyin.com/search/AI%20Agent%20%E8%B6%8B%E5%8A%BF',
        author: { name: '架构师老张聊AI', handle: '@arch_ai_talk' },
        media: { type: 'video', durationSec: 245, videoTopic: 'ai-trends' },
        metrics: { primaryLabel: '点赞', primaryValue: 29600, secondaryLabel: '评论', secondaryValue: 1680 },
        publishedAt: hoursAgo(8),
        language: 'zh',
        rawTags: ['AI Agent', 'AI趋势', '架构拆解'],
      },
    ];
    map.set('douyin', {
      platform: 'douyin',
      provider: '演示预览模式（配置 TIKHUB/TAVILY 自动切真）',
      status: 'demo',
      items,
      durationMs: 1,
      message: '当前为示例预览数据，配置 TIKHUB_API_KEY 或 TAVILY_API_KEY 后自动抓取抖音 AI 热门视频。',
    });
  }

  if (missingPlatforms.includes('xiaohongshu')) {
    const items: RawFeedItem[] = [
      {
        id: stableHashId('xiaohongshu', 'demo-xhs-1'),
        platform: 'xiaohongshu',
        sourceName: '小红书 (示例预览 · 配置 API 后自动替换)',
        isDemo: true,
        title: '实测 10 天总结：用开源 Agent + MCP 打造个人每日科技情报工作流（附完整提示词）',
        content:
          '分享一套零服务器运维的个人 AI 信息雷达方案：GitHub Actions 每天定时跑抓取脚本，调用 DeepSeek 做技术含金量打分和中文精炼摘要，把每天刷信息的时间从 2 小时压缩到 10 分钟。',
        url: 'https://www.xiaohongshu.com/search_result?keyword=AI%20Agent%20MCP',
        author: { name: '独立开发者阿K', handle: '@indie_dev_k' },
        media: { type: 'image' },
        metrics: { primaryLabel: '点赞', primaryValue: 11800, secondaryLabel: '收藏', secondaryValue: 9420 },
        publishedAt: hoursAgo(5),
        language: 'zh',
        rawTags: ['AI Agent', 'MCP', '效率工作流'],
      },
      {
        id: stableHashId('xiaohongshu', 'demo-xhs-2'),
        platform: 'xiaohongshu',
        sourceName: '小红书 (示例预览 · 配置 API 后自动替换)',
        isDemo: true,
        title: '一份给前端开发者的 AI 编程避坑笔记：如何让大模型写出“设计公司级”高级动效界面',
        content:
          '为什么 AI 生成的网站一眼假？核心在于缺少平滑滚动、弹簧微交互、版式留白和克制的色彩系统。整理了一套 Lenis + GSAP + Motion + Three.js 的实战搭配规范与代码分包技巧。',
        url: 'https://www.xiaohongshu.com/search_result?keyword=AI%E7%BC%96%E7%A8%8B%20%E5%89%8D%E7%AB%AF%E8%AE%BE%E8%AE%A1',
        author: { name: '像素与代码实验室', handle: '@pixel_code_studio' },
        media: { type: 'image' },
        metrics: { primaryLabel: '点赞', primaryValue: 8650, secondaryLabel: '收藏', secondaryValue: 7310 },
        publishedAt: hoursAgo(11),
        language: 'zh',
        rawTags: ['AI编程', '前端美学', '动效设计'],
      },
    ];
    map.set('xiaohongshu', {
      platform: 'xiaohongshu',
      provider: '演示预览模式（配置 TIKHUB/TAVILY 自动切真）',
      status: 'demo',
      items,
      durationMs: 1,
      message: '当前为示例预览数据，配置 TIKHUB_API_KEY 或 TAVILY_API_KEY 后自动抓取小红书 AI 爆款笔记。',
    });
  }

  // Ensure timestamps are valid
  void nowIso;
  return map;
}
