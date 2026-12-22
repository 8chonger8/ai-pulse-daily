import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Film,
  Flame,
  Image as ImageIcon,
  Send,
  Settings2,
  Sparkles,
  Wand2,
  Webhook,
} from 'lucide-react';
import { PLATFORM_META, type FeedItem, type ViralRemix } from '@shared/schema';
import {
  buildRuleViralRemix,
  getViralTopicLabel,
  pickDailyViralCandidates,
} from '@shared/viral-remix';

const WEBHOOK_STORAGE_KEY = 'ai-pulse-publish-webhooks-v1';

interface PublishWebhookConfig {
  xhsWebhookUrl: string;
  douyinWebhookUrl: string;
  authToken: string;
}

type CoverThemeId = 'swiss-bw' | 'xhs-red' | 'editorial-cream';

const COVER_THEMES: Record<
  CoverThemeId,
  {
    label: string;
    bg: string;
    cardBg: string;
    ink: string;
    subInk: string;
    accent: string;
    badgeBg: string;
    badgeText: string;
  }
> = {
  'swiss-bw': {
    label: '极简黑白',
    bg: '#111113',
    cardBg: '#1b1b1f',
    ink: '#ffffff',
    subInk: '#b4b4bc',
    accent: '#00dfd8',
    badgeBg: '#0070f3',
    badgeText: '#ffffff',
  },
  'xhs-red': {
    label: '爆款红黑',
    bg: '#16090b',
    cardBg: '#261014',
    ink: '#ffffff',
    subInk: '#f4c7ce',
    accent: '#ff2442',
    badgeBg: '#ff2442',
    badgeText: '#ffffff',
  },
  'editorial-cream': {
    label: '暖纸大刊',
    bg: '#f7f4ec',
    cardBg: '#ffffff',
    ink: '#141413',
    subInk: '#57544d',
    accent: '#cc543a',
    badgeBg: '#141413',
    badgeText: '#faf9f5',
  },
};

function loadWebhooks(): PublishWebhookConfig {
  try {
    const raw = localStorage.getItem(WEBHOOK_STORAGE_KEY);
    if (!raw) return { xhsWebhookUrl: '', douyinWebhookUrl: '', authToken: '' };
    const parsed = JSON.parse(raw) as Partial<PublishWebhookConfig>;
    return {
      xhsWebhookUrl: parsed.xhsWebhookUrl ?? '',
      douyinWebhookUrl: parsed.douyinWebhookUrl ?? '',
      authToken: parsed.authToken ?? '',
    };
  } catch {
    return { xhsWebhookUrl: '', douyinWebhookUrl: '', authToken: '' };
  }
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const chars = Array.from(text);
  const lines: string[] = [];
  let current = '';

  for (const ch of chars) {
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth && current.length > 0) {
      lines.push(current);
      current = ch;
      if (lines.length >= maxLines) break;
    } else {
      current = test;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  } else if (lines.length === maxLines && chars.join('').length > lines.join('').length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, -1)}…`;
  }
  return lines;
}

interface ContentRemixStudioProps {
  items: FeedItem[];
  dailyViralPick?: ViralRemix;
  customSourceItem: FeedItem | null;
  onSelectSourceItem: (item: FeedItem) => void;
  onBackToRadar: () => void;
}

export function ContentRemixStudio({
  items,
  dailyViralPick,
  customSourceItem,
  onSelectSourceItem,
  onBackToRadar,
}: ContentRemixStudioProps) {
  const candidates = useMemo(() => pickDailyViralCandidates(items), [items]);

  const activeItem: FeedItem | null = useMemo(() => {
    if (customSourceItem) return customSourceItem;
    if (dailyViralPick) {
      const found = items.find((i) => i.id === dailyViralPick.sourceItemId);
      if (found) return found;
    }
    return candidates[0] ?? items[0] ?? null;
  }, [customSourceItem, dailyViralPick, items, candidates]);

  const activeRemix: ViralRemix | null = useMemo(() => {
    if (!activeItem) return dailyViralPick ?? null;
    if (dailyViralPick && dailyViralPick.sourceItemId === activeItem.id) {
      return dailyViralPick;
    }
    return buildRuleViralRemix(
      activeItem,
      candidates.map((c) => c.id)
    );
  }, [activeItem, dailyViralPick, candidates]);

  const [channelTab, setChannelTab] = useState<'xiaohongshu' | 'douyin'>('xiaohongshu');
  const [selectedTitleIdx, setSelectedTitleIdx] = useState(0);
  const [xhsTitle, setXhsTitle] = useState('');
  const [xhsBody, setXhsBody] = useState('');
  const [xhsTags, setXhsTags] = useState('');
  const [dyTitle, setDyTitle] = useState('');
  const [dyBeats, setDyBeats] = useState<ViralRemix['douyin']['scriptBeats']>([]);
  const [coverTheme, setCoverTheme] = useState<CoverThemeId>('swiss-bw');
  const [toast, setToast] = useState<string | null>(null);
  const [webhookOpen, setWebhookOpen] = useState(false);
  const [webhooks, setWebhooks] = useState<PublishWebhookConfig>(loadWebhooks);
  const [pushingPlatform, setPushingPlatform] = useState<'xiaohongshu' | 'douyin' | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Sync editable state whenever activeRemix switches
  useEffect(() => {
    if (!activeRemix) return;
    setSelectedTitleIdx(0);
    setXhsTitle(activeRemix.xiaohongshu.titles[0] ?? activeRemix.sourceTitle);
    setXhsBody(activeRemix.xiaohongshu.body);
    setXhsTags(activeRemix.xiaohongshu.hashtags.join(' '));
    setDyTitle(activeRemix.douyin.title);
    setDyBeats(activeRemix.douyin.scriptBeats);
  }, [activeRemix]);

  // Persist webhook settings
  useEffect(() => {
    try {
      localStorage.setItem(WEBHOOK_STORAGE_KEY, JSON.stringify(webhooks));
    } catch {
      // ignore
    }
  }, [webhooks]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4200);
  };

  // Render high-resolution 1080x1440 (3:4) Xiaohongshu cover onto Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeRemix) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 1080;
    const H = 1440;
    canvas.width = W;
    canvas.height = H;
    const th = COVER_THEMES[coverTheme];

    // Background
    ctx.fillStyle = th.bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle architectural grid lines
    ctx.strokeStyle =
      coverTheme === 'editorial-cream' ? 'rgba(20,20,19,0.06)' : 'rgba(255,255,255,0.055)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 72) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y < H; y += 72) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Top Accent Bar
    ctx.fillStyle = th.accent;
    ctx.fillRect(0, 0, W, 18);

    // Top Category Pill
    const badgeLabel = `${getViralTopicLabel(activeRemix.viralTopicType)} · 爆款指数 ${activeRemix.viralScore}`;
    ctx.font = '700 32px "Noto Sans SC", "Inter", sans-serif';
    const badgeW = Math.min(W - 144, ctx.measureText(badgeLabel).width + 64);
    ctx.fillStyle = th.badgeBg;
    ctx.beginPath();
    ctx.roundRect(72, 96, badgeW, 68, 34);
    ctx.fill();
    ctx.fillStyle = th.badgeText;
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeLabel, 104, 131);

    // Main Headline (Big bold Xiaohongshu editorial impact)
    const displayTitle = xhsTitle.replace(/^[🔥💥⚠️📌💡👇]+\s*/, '').trim();
    ctx.fillStyle = th.ink;
    ctx.font = '800 84px "Noto Sans SC", "Inter", sans-serif';
    ctx.textBaseline = 'top';
    const headlineLines = wrapCanvasText(ctx, displayTitle, W - 144, 4);
    let yCursor = 230;
    for (const line of headlineLines) {
      ctx.fillText(line, 72, yCursor);
      yCursor += 114;
    }

    // Accent Divider
    ctx.fillStyle = th.accent;
    ctx.fillRect(72, yCursor + 24, 140, 10);

    // Recessed Quote / Core Hook Card
    const cardTop = Math.max(yCursor + 78, 760);
    const cardH = 380;
    ctx.fillStyle = th.cardBg;
    ctx.beginPath();
    ctx.roundRect(72, cardTop, W - 144, cardH, 32);
    ctx.fill();
    ctx.strokeStyle =
      coverTheme === 'editorial-cream' ? 'rgba(20,20,19,0.12)' : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = th.accent;
    ctx.font = '700 28px "JetBrains Mono", "Noto Sans SC", sans-serif';
    ctx.fillText('CORE TAKEAWAY · 核心看点', 116, cardTop + 44);

    ctx.fillStyle = th.subInk;
    ctx.font = '600 42px "Noto Sans SC", "Inter", sans-serif';
    const hookText =
      activeItem?.attractiveHook || activeRemix.oneSentenceShareHook || activeRemix.whyItWillGoViral;
    const hookLines = wrapCanvasText(ctx, hookText, W - 232, 4);
    let hy = cardTop + 106;
    for (const hl of hookLines) {
      ctx.fillText(hl, 116, hy);
      hy += 62;
    }

    // Footer Signature Strip
    ctx.fillStyle = th.subInk;
    ctx.font = '600 28px "JetBrains Mono", "Noto Sans SC", sans-serif';
    ctx.fillText(
      `来源：${PLATFORM_META[activeRemix.sourcePlatform].label} · ${activeRemix.sourceAuthor}`,
      72,
      H - 130
    );
    ctx.fillStyle = th.accent;
    ctx.font = '700 30px "JetBrains Mono", sans-serif';
    ctx.fillText('▲ AI PULSE STUDIO', 72, H - 80);
  }, [activeRemix, activeItem, xhsTitle, coverTheme, channelTab]);

  if (!activeRemix || !activeItem) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center text-sm text-[var(--ink-secondary)]">
        暂无可用于二创的热门帖子，请先运行数据采集管线。
      </div>
    );
  }

  const downloadCoverPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `xhs-cover-${activeItem.id}.png`;
    a.click();
  };

  const buildXhsFullText = () =>
    `${xhsTitle}\n\n${xhsBody}\n\n${xhsTags}\n\n---\n【置顶首评参考】${activeRemix.xiaohongshu.pinnedComment}`;

  const buildDouyinFullText = () =>
    [
      `【抖音发布标题】\n${dyTitle}`,
      `\n【黄金前 3 秒钩子 (STOP)】\n${activeRemix.douyin.stopHook}`,
      `\n【45秒分镜口播逐字稿】`,
      ...dyBeats.map(
        (b) =>
          `[${b.timeRange}] (${b.beatLogic})\n画面：${b.visual}\n口播：${b.voiceover}`
      ),
      `\n【置顶首评】\n${activeRemix.douyin.pinnedComment}`,
    ].join('\n');

  const copyText = async (text: string, id: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      showToast(`已复制：${label}`);
      setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 2200);
    } catch {
      showToast('剪贴板受限，请手动全选文本框复制');
    }
  };

  const handleOneClickPublish = async (target: 'xiaohongshu' | 'douyin') => {
    if (target === 'xiaohongshu') {
      await copyText(buildXhsFullText(), 'pub-xhs', '小红书完整标题 + 正文 + 标签');
      downloadCoverPng();
      window.open('https://creator.xiaohongshu.com/publish/publish', '_blank', 'noopener,noreferrer');
      showToast('已复制小红书文案 + 下载 1080×1440 高清封面，并打开小红书创作者发布页（Ctrl+V 即发）');
    } else {
      await copyText(buildDouyinFullText(), 'pub-dy', '抖音标题 + 口播脚本 + 标签');
      window.open(
        'https://creator.douyin.com/creator-micro/content/upload',
        '_blank',
        'noopener,noreferrer'
      );
      showToast('已复制抖音标题与口播脚本，并打开抖音创作者上传中心！');
    }
  };

  const handleWebhookPush = async (target: 'xiaohongshu' | 'douyin') => {
    const endpoint =
      target === 'xiaohongshu' ? webhooks.xhsWebhookUrl.trim() : webhooks.douyinWebhookUrl.trim();
    if (!endpoint) {
      setWebhookOpen(true);
      showToast(`请先在下方填入您的 ${target === 'xiaohongshu' ? '小红书' : '抖音'} Webhook 桥接地址`);
      return;
    }

    setPushingPlatform(target);
    try {
      const coverDataUrl =
        target === 'xiaohongshu' && canvasRef.current
          ? canvasRef.current.toDataURL('image/png')
          : undefined;

      const payload =
        target === 'xiaohongshu'
          ? {
              platform: 'xiaohongshu',
              sourceUrl: activeRemix.sourceUrl,
              title: xhsTitle,
              body: xhsBody,
              hashtags: xhsTags.split(/\s+/).filter(Boolean),
              slides: activeRemix.xiaohongshu.slides,
              pinnedComment: activeRemix.xiaohongshu.pinnedComment,
              coverPngBase64: coverDataUrl,
            }
          : {
              platform: 'douyin',
              sourceUrl: activeRemix.sourceUrl,
              title: dyTitle,
              stopHook: activeRemix.douyin.stopHook,
              scriptBeats: dyBeats,
              hashtags: activeRemix.douyin.hashtags,
              pinnedComment: activeRemix.douyin.pinnedComment,
            };

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (webhooks.authToken.trim()) {
        headers.Authorization = `Bearer ${webhooks.authToken.trim()}`;
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      showToast(`已成功通过 Webhook 推送至 ${target === 'xiaohongshu' ? '小红书' : '抖音'} 自动发布流水线！`);
    } catch (err) {
      showToast(`Webhook 推送失败：${(err as Error).message}（请检查接口跨域与服务状态）`);
    } finally {
      setPushingPlatform(null);
    }
  };

  const exportVoxBeatsJson = () => {
    const beatsDoc = {
      topic: dyTitle,
      aspect: '9:16',
      language: 'zh',
      arc: 'man_in_hole',
      beats: dyBeats.map((b, idx) => ({
        id: idx + 1,
        time_range: b.timeRange,
        narration: b.voiceover,
        title_cn: idx === 0 ? xhsTitle.slice(0, 18) : `要点 0${idx}`,
        scene: b.visual,
        feel: b.beatLogic,
      })),
    };
    const blob = new Blob([`${JSON.stringify(beatsDoc, null, 2)}\n`], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vox-director-${activeItem.id}.beats.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已导出 Vox Director beats.json 分镜文件（适合 30–60 秒科普/观点讲解拼贴片）');
  };

  return (
    <div className="pb-24">
      {/* Studio Toast Notification */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 max-w-md rounded-xl border border-[var(--ink-primary)] bg-[var(--ink-primary)] px-4 py-3 text-xs font-medium text-[var(--bg-canvas)] shadow-2xl">
          {toast}
        </div>
      )}

      {/* Top Masthead */}
      <section className="relative border-b border-[var(--hairline)] bg-[var(--bg-canvas)] vercel-grid-bg">
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20"
          style={{
            background: 'linear-gradient(180deg, transparent 0%, var(--bg-canvas) 100%)',
          }}
        />

        <div className="relative z-10 mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onBackToRadar}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono-tech text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <ArrowLeft className="h-3 w-3" />
                  返回情报雷达
                </button>
                <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-full border border-[#ff0080]/35 bg-[#ff0080]/10 px-2.5 py-1 text-[11px] font-semibold text-[#ff0080]">
                  <Wand2 className="h-3 w-3" />
                  DAILY VIRAL REMIX STUDIO
                </span>
              </div>

              <h1 className="mt-4 font-editorial text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--ink-primary)]">
                每日爆款选材 · 抖音 &amp; 小红书一键二创发布台
              </h1>
              <p className="mt-2 max-w-3xl text-sm text-[var(--ink-secondary)]">
                每天自动挑选 1 条最具点击率与破圈潜力的高热素材（大V犀利言论 / AI 招聘与职场风向 / 热门争议话题），基于 <strong>5 步爆款叙事心理学</strong> 自动生成小红书图文（含高清 3:4 封面）与抖音口播脚本，一键发布。
              </p>
            </div>

            <button
              type="button"
              onClick={() => setWebhookOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 self-start lg:self-auto rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <Settings2 className="h-3.5 w-3.5 text-[#0070f3]" />
              <span>自动发布 Webhook 桥接</span>
            </button>
          </div>

          {/* Optional Webhook Bridge Configuration Drawer */}
          {webhookOpen && (
            <div className="mt-5 rounded-2xl border border-[var(--hairline-strong)] bg-[var(--bg-surface)] p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-primary)]">
                  <Webhook className="h-4 w-4 text-[#0070f3]" />
                  <span>配置全自动发布 Webhook（兼容 n8n / Make / 本地开源 social-auto-upload）</span>
                </div>
                <span className="font-mono-tech text-[10.5px] text-[var(--ink-muted)]">
                  仅保存在本机 localStorage
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                说明：小红书与抖音官方未向个人开发者开放免审核一键发帖 API。不填写 Webhook 时，下方按钮会执行<strong>官方合规零封号直达流程</strong>（自动复制排版文案 + 下载封面图 + 直达官方创作者发布页）；若您已自建 n8n 或本地发布桥接服务，填入地址即可实现真正的静默 POST 自动推送。
              </p>
              <div className="grid gap-3 md:grid-cols-3">
                <input
                  type="url"
                  value={webhooks.xhsWebhookUrl}
                  onChange={(e) => setWebhooks((w) => ({ ...w, xhsWebhookUrl: e.target.value }))}
                  placeholder="小红书发布 Webhook URL (可选)"
                  className="rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[#0070f3]"
                />
                <input
                  type="url"
                  value={webhooks.douyinWebhookUrl}
                  onChange={(e) =>
                    setWebhooks((w) => ({ ...w, douyinWebhookUrl: e.target.value }))
                  }
                  placeholder="抖音发布 Webhook URL (可选)"
                  className="rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[#0070f3]"
                />
                <input
                  type="password"
                  value={webhooks.authToken}
                  onChange={(e) => setWebhooks((w) => ({ ...w, authToken: e.target.value }))}
                  placeholder="Bearer Token / Secret (可选)"
                  className="rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink-primary)] outline-none focus:border-[#0070f3]"
                />
              </div>
            </div>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-8 space-y-6">
        {/* 01: Today's Viral Pick & Candidate Switcher */}
        <section className="rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.14em] text-[#ff0080]">
                  01 / TODAY&apos;S VIRAL PICK
                </span>
                <span className="rounded-full bg-[#ff0080]/10 border border-[#ff0080]/30 px-2.5 py-0.5 text-[11px] font-semibold text-[#ff0080]">
                  {getViralTopicLabel(activeRemix.viralTopicType)}
                </span>
                <span className="font-mono-tech inline-flex items-center gap-1 rounded-full bg-[#0070f3]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#0070f3]">
                  <Flame className="h-3 w-3" />
                  爆款潜力 {activeRemix.viralScore}/100
                </span>
              </div>

              <h2 className="mt-2.5 text-lg sm:text-xl font-bold text-[var(--ink-primary)]">
                {activeRemix.sourceTitle}
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-[var(--ink-secondary)]">
                <strong>入选理由：</strong>
                {activeRemix.whyItWillGoViral}
              </p>
              <p className="mt-1.5 rounded-lg border border-[var(--hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--ink-primary)]">
                <span className="font-mono-tech font-semibold text-[#0070f3]">
                  一句话社交货币（观众转发给朋友的原话）：
                </span>
                “{activeRemix.oneSentenceShareHook}”
              </p>
            </div>

            <a
              href={activeRemix.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--ink-primary)] hover:border-[#0070f3] hover:text-[#0070f3]"
            >
              查看原帖 ({PLATFORM_META[activeRemix.sourcePlatform].shortLabel})
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>

          {/* Hot Candidates Quick Switcher */}
          {candidates.length > 1 && (
            <div className="mt-4 border-t border-[var(--hairline)] pt-3.5">
              <div className="mb-2 font-mono-tech text-[11px] text-[var(--ink-muted)]">
                切换今日备选高热话题（涵盖大V言论 / 招聘职场 / 行业爆款）：
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {candidates.map((cand, idx) => {
                  const selected = cand.id === activeItem.id;
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => onSelectSourceItem(cand)}
                      className={`shrink-0 max-w-[260px] rounded-xl border px-3 py-2 text-left text-xs cursor-pointer ${
                        selected
                          ? 'border-[#171717] bg-[#171717] text-white dark:border-[#ededed] dark:bg-[#ededed] dark:text-black'
                          : 'border-[var(--hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-mono-tech text-[10px] opacity-80">
                        <span>
                          #{idx + 1} {PLATFORM_META[cand.platform].shortLabel}
                        </span>
                        <span>爆款 {cand.viralScore}</span>
                      </div>
                      <div className="mt-0.5 truncate font-semibold">{cand.titleZh}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* 02: Dual-Platform Remix Workbench & One-Click Publish Bar */}
        <section className="rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-[var(--hairline)] bg-[var(--bg-subtle)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-surface)] p-0.5 self-start">
              <button
                type="button"
                onClick={() => setChannelTab('xiaohongshu')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  channelTab === 'xiaohongshu'
                    ? 'bg-[#ff2442] text-white'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                📕 小红书爆款图文包
              </button>
              <button
                type="button"
                onClick={() => setChannelTab('douyin')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  channelTab === 'douyin'
                    ? 'bg-[#171717] text-white dark:bg-[#ededed] dark:text-black'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                🎵 抖音 45s 爆款脚本包
              </button>
            </div>

            {/* One-Click Publish Action Cluster */}
            <div className="flex flex-wrap items-center gap-2">
              {channelTab === 'xiaohongshu' ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleOneClickPublish('xiaohongshu')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff2442] px-4 py-2 text-xs font-semibold text-white hover:opacity-92 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    一键发布到小红书（复制文案+下封面+直达）
                  </button>
                  {webhooks.xhsWebhookUrl && (
                    <button
                      type="button"
                      disabled={pushingPlatform === 'xiaohongshu'}
                      onClick={() => handleWebhookPush('xiaohongshu')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#0070f3] bg-[#0070f3]/10 px-3 py-2 text-xs font-semibold text-[#0070f3] cursor-pointer"
                    >
                      <Webhook className="h-3.5 w-3.5" />
                      {pushingPlatform === 'xiaohongshu' ? '推送中...' : 'Webhook 静默直发'}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleOneClickPublish('douyin')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#171717] dark:bg-[#ededed] px-4 py-2 text-xs font-semibold text-white dark:text-black hover:opacity-90 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    一键发布到抖音（复制脚本+直达上传台）
                  </button>
                  <button
                    type="button"
                    onClick={exportVoxBeatsJson}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-muted)] cursor-pointer"
                    title="导出为 Vox Director 分镜文件，适合科普/观点类拼贴短片"
                  >
                    <Film className="h-3.5 w-3.5 text-[#0070f3]" />
                    导出 Vox beats.json
                  </button>
                  {webhooks.douyinWebhookUrl && (
                    <button
                      type="button"
                      disabled={pushingPlatform === 'douyin'}
                      onClick={() => handleWebhookPush('douyin')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#0070f3] bg-[#0070f3]/10 px-3 py-2 text-xs font-semibold text-[#0070f3] cursor-pointer"
                    >
                      <Webhook className="h-3.5 w-3.5" />
                      {pushingPlatform === 'douyin' ? '推送中...' : 'Webhook 静默直发'}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {channelTab === 'xiaohongshu' ? (
            <div className="grid gap-6 p-5 lg:grid-cols-12">
              {/* Left 7 Cols: Editable XHS Titles, Body, Hashtags, Carousel Slides */}
              <div className="lg:col-span-7 space-y-5">
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--ink-primary)]">
                      1. 选择或微调爆款标题（3 组高点击备选）
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(xhsTitle, 'xhs-t', '小红书标题')}
                      className="inline-flex items-center gap-1 font-mono-tech text-[11px] text-[#0070f3] cursor-pointer"
                    >
                      {copiedId === 'xhs-t' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      复制标题
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {activeRemix.xiaohongshu.titles.map((t, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          setSelectedTitleIdx(i);
                          setXhsTitle(t);
                        }}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                          selectedTitleIdx === i
                            ? 'border-[#ff2442] bg-[#ff2442]/10 text-[#ff2442]'
                            : 'border-[var(--hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                        }`}
                      >
                        备选标题 {i + 1}
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={xhsTitle}
                    onChange={(e) => setXhsTitle(e.target.value)}
                    className="w-full rounded-xl border border-[var(--hairline-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm font-semibold text-[var(--ink-primary)] outline-none focus:border-[#ff2442]"
                  />
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--ink-primary)]">
                      2. 小红书正文（支持直接编辑 · {xhsBody.length} 字）
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(buildXhsFullText(), 'xhs-all', '小红书完整发布文案')}
                      className="inline-flex items-center gap-1 font-mono-tech text-[11px] text-[#0070f3] cursor-pointer"
                    >
                      {copiedId === 'xhs-all' ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      复制全文+标签
                    </button>
                  </div>
                  <textarea
                    rows={11}
                    value={xhsBody}
                    onChange={(e) => setXhsBody(e.target.value)}
                    className="w-full rounded-xl border border-[var(--hairline-strong)] bg-[var(--bg-canvas)] p-3.5 text-xs sm:text-sm leading-relaxed text-[var(--ink-primary)] outline-none focus:border-[#ff2442]"
                  />
                </div>

                <div>
                  <label className="block mb-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                    3. 精准爆款话题标签
                  </label>
                  <input
                    type="text"
                    value={xhsTags}
                    onChange={(e) => setXhsTags(e.target.value)}
                    className="w-full rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)] px-3.5 py-2 font-mono-tech text-xs text-[#0070f3] outline-none focus:border-[#0070f3]"
                  />
                </div>

                {/* 4-Slide Carousel Outline */}
                <div>
                  <h3 className="mb-2.5 text-xs font-semibold text-[var(--ink-primary)]">
                    4. 图文分页大纲（建议 4 页滑屏，提升完播与收藏率）
                  </h3>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {activeRemix.xiaohongshu.slides.map((s) => (
                      <div
                        key={s.page}
                        className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)]/70 p-3.5"
                      >
                        <div className="font-mono-tech text-[10px] font-bold text-[#ff2442]">
                          P{s.page} · {s.heading}
                        </div>
                        <p className="mt-1 text-xs font-medium text-[var(--ink-primary)]">
                          {s.subtext}
                        </p>
                        <p className="mt-1.5 text-[11px] text-[var(--ink-muted)]">
                          画面：{s.visualHint}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right 5 Cols: Real-Time 3:4 High-Res Xiaohongshu Cover Generator */}
              <div className="lg:col-span-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                    <ImageIcon className="h-4 w-4 text-[#ff2442]" />
                    <span>实时 3:4 小红书高清封面（1080×1440）</span>
                  </div>
                  <button
                    type="button"
                    onClick={downloadCoverPng}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[#0070f3] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    下载 PNG
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {(Object.keys(COVER_THEMES) as CoverThemeId[]).map((tid) => (
                    <button
                      key={tid}
                      type="button"
                      onClick={() => setCoverTheme(tid)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer ${
                        coverTheme === tid
                          ? 'border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--bg-canvas)]'
                          : 'border-[var(--hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      {COVER_THEMES[tid].label}
                    </button>
                  ))}
                </div>

                <div className="overflow-hidden rounded-2xl border border-[var(--hairline-strong)] shadow-lg bg-black/5">
                  <canvas
                    ref={canvasRef}
                    className="block w-full h-auto aspect-[3/4]"
                  />
                </div>

                <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)] p-3.5 text-xs">
                  <div className="font-semibold text-[var(--ink-primary)]">💬 置顶首评建议</div>
                  <p className="mt-1 text-[var(--ink-secondary)] leading-relaxed">
                    {activeRemix.xiaohongshu.pinnedComment}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            /* Douyin 45s Short-Video Script Panel (Tuan Le 5-Step Viral Engine) */
            <div className="p-5 space-y-5">
              {/* 5-Step Psychology Scorecard */}
              <div className="grid gap-3 md:grid-cols-3">
                <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)] p-3.5">
                  <div className="font-mono-tech text-[10px] font-bold uppercase text-[#ff0080]">
                    STEP 1 · STOP (0.5秒停滑钩子)
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-primary)]">
                    {activeRemix.douyin.stopHook}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)] p-3.5">
                  <div className="font-mono-tech text-[10px] font-bold uppercase text-[#0070f3]">
                    STEP 2 · STAY (信息缺口留存)
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-primary)]">
                    {activeRemix.douyin.stayGap}
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)] p-3.5">
                  <div className="font-mono-tech text-[10px] font-bold uppercase text-[#29bc9b]">
                    STEP 4 · FINISH (情绪反转弧线)
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-primary)]">
                    {activeRemix.douyin.emotionalArc}
                  </p>
                </div>
              </div>

              {/* Editable Douyin Publish Title */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--ink-primary)]">
                    抖音发布标题与话题标签
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(buildDouyinFullText(), 'dy-all', '抖音完整脚本与标题')}
                    className="inline-flex items-center gap-1 font-mono-tech text-[11px] text-[#0070f3] cursor-pointer"
                  >
                    {copiedId === 'dy-all' ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    复制全套脚本
                  </button>
                </div>
                <input
                  type="text"
                  value={dyTitle}
                  onChange={(e) => setDyTitle(e.target.value)}
                  className="w-full rounded-xl border border-[var(--hairline-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm font-semibold text-[var(--ink-primary)] outline-none focus:border-[#0070f3]"
                />
              </div>

              {/* Editable Beat-by-Beat Voiceover Script */}
              <div className="space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                  <Sparkles className="h-4 w-4 text-[#0070f3]" />
                  <span>45 秒高完播分镜口播逐字稿（可直接修改每段台词）</span>
                </div>

                {dyBeats.map((beat, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)]/55 p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[11px]">
                      <span className="rounded bg-[#171717] dark:bg-[#ededed] px-2 py-0.5 font-bold text-white dark:text-black">
                        {beat.timeRange}
                      </span>
                      <span className="text-[#0070f3] font-semibold">{beat.beatLogic}</span>
                    </div>
                    <p className="text-xs text-[var(--ink-muted)]">
                      <strong>画面与剪辑：</strong>
                      {beat.visual}
                    </p>
                    <textarea
                      rows={2}
                      value={beat.voiceover}
                      onChange={(e) => {
                        const next = [...dyBeats];
                        next[idx] = { ...next[idx], voiceover: e.target.value };
                        setDyBeats(next);
                      }}
                      className="w-full rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs sm:text-sm text-[var(--ink-primary)] outline-none focus:border-[#0070f3]"
                    />
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)] p-3.5 text-xs">
                <div className="font-semibold text-[var(--ink-primary)]">💬 抖音评论区置顶首评</div>
                <p className="mt-1 text-[var(--ink-secondary)]">
                  {activeRemix.douyin.pinnedComment}
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
