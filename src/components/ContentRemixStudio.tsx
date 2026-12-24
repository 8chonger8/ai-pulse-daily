import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Briefcase,
  Check,
  Copy,
  Download,
  Film,
  Flame,
  Image as ImageIcon,
  Mic,
  Puzzle,
  Rocket,
  Send,
  Settings2,
  Sparkles,
  Wand2,
  Webhook,
  Zap,
} from 'lucide-react';
import { PLATFORM_META, type FeedItem, type ViralRemix } from '@shared/schema';
import {
  buildRuleViralRemix,
  getViralTopicLabel,
  pickDailyViralCandidates,
  type ViralPickMode,
} from '@shared/viral-remix';
import {
  COVER_THEMES,
  generateAllSlideDataUrls,
  generateXCardDataUrls,
  renderSlideToCanvas,
  renderXCardToCanvas,
  type CoverThemeId,
} from '@/utils/carouselRenderer';

const WEBHOOK_STORAGE_KEY = 'ai-pulse-publish-webhooks-v1';
const LOCAL_EXTENSION_DIR =
  'C:\\Users\\15623\\.gemini\\antigravity\\scratch\\ai-pulse-daily\\extension';

interface PublishWebhookConfig {
  xhsWebhookUrl: string;
  douyinWebhookUrl: string;
  xWebhookUrl: string;
  authToken: string;
}

function loadWebhooks(): PublishWebhookConfig {
  try {
    const raw = localStorage.getItem(WEBHOOK_STORAGE_KEY);
    if (!raw) return { xhsWebhookUrl: '', douyinWebhookUrl: '', xWebhookUrl: '', authToken: '' };
    const parsed = JSON.parse(raw) as Partial<PublishWebhookConfig>;
    return {
      xhsWebhookUrl: parsed.xhsWebhookUrl ?? '',
      douyinWebhookUrl: parsed.douyinWebhookUrl ?? '',
      xWebhookUrl: parsed.xWebhookUrl ?? '',
      authToken: parsed.authToken ?? '',
    };
  } catch {
    return { xhsWebhookUrl: '', douyinWebhookUrl: '', xWebhookUrl: '', authToken: '' };
  }
}

function resolvePublicAsset(relativePath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  return `${cleanBase}${relativePath.replace(/^\/+/, '')}`;
}

interface ContentRemixStudioProps {
  items: FeedItem[];
  dailyViralPick?: ViralRemix;
  customSourceItem: FeedItem | null;
  onSelectSourceItem: (item: FeedItem) => void;
  onBackToRadar: () => void;
}

const PICK_MODE_TABS: Array<{ id: ViralPickMode; label: string; icon: typeof Flame }> = [
  { id: 'hot-mass', label: '全网最热（去技术化）', icon: Flame },
  { id: 'career-hiring', label: '职场招聘与普通人', icon: Briefcase },
  { id: 'kol-talk', label: '大V犀利观点', icon: Mic },
  { id: 'tech-tools', label: '破圈实用神器', icon: Rocket },
];

export function ContentRemixStudio({
  items,
  dailyViralPick,
  customSourceItem,
  onSelectSourceItem,
  onBackToRadar,
}: ContentRemixStudioProps) {
  const [pickMode, setPickMode] = useState<ViralPickMode>('hot-mass');
  const candidates = useMemo(() => pickDailyViralCandidates(items, pickMode), [items, pickMode]);

  const activeItem: FeedItem | null = useMemo(() => {
    if (customSourceItem) return customSourceItem;
    // Prefer top anti-geek candidate for the chosen mode first!
    if (candidates.length > 0) return candidates[0];
    if (dailyViralPick) {
      const found = items.find((i) => i.id === dailyViralPick.sourceItemId);
      if (found) return found;
    }
    return items[0] ?? null;
  }, [customSourceItem, dailyViralPick, items, candidates]);

  const activeRemix: ViralRemix | null = useMemo(() => {
    if (!activeItem) return dailyViralPick ?? null;
    return buildRuleViralRemix(
      activeItem,
      candidates.map((c) => c.id)
    );
  }, [activeItem, dailyViralPick, candidates]);

  const [channelTab, setChannelTab] = useState<'xiaohongshu' | 'douyin' | 'x'>('xiaohongshu');
  const [xPostMode, setXPostMode] = useState<'thread' | 'single'>('thread');
  const [selectedTitleIdx, setSelectedTitleIdx] = useState(0);
  const [xhsTitle, setXhsTitle] = useState('');
  const [xhsBody, setXhsBody] = useState('');
  const [xhsTags, setXhsTags] = useState('');
  const [dyTitle, setDyTitle] = useState('');
  const [dyBody, setDyBody] = useState('');
  const [dyBeats, setDyBeats] = useState<ViralRemix['douyin']['scriptBeats']>([]);
  const [xSinglePost, setXSinglePost] = useState('');
  const [xThreadTweets, setXThreadTweets] = useState<string[]>([]);
  const [xCardIdx, setXCardIdx] = useState(0);
  const [coverTheme, setCoverTheme] = useState<CoverThemeId>('xhs-memo');
  const [previewSlideIdx, setPreviewSlideIdx] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [webhookOpen, setWebhookOpen] = useState(false);
  const [extGuideOpen, setExtGuideOpen] = useState(false);
  const [extVersion, setExtVersion] = useState<string | null>(() =>
    typeof document !== 'undefined' ? document.documentElement.dataset.aiPulseExtension || null : null
  );
  const [autofillingTarget, setAutofillingTarget] = useState<'xiaohongshu' | 'douyin' | 'x' | null>(
    null
  );
  const [webhooks, setWebhooks] = useState<PublishWebhookConfig>(loadWebhooks);
  const [pushingPlatform, setPushingPlatform] = useState<'xiaohongshu' | 'douyin' | 'x' | null>(
    null
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Detect AI Pulse Auto-Fill browser extension on mount
  useEffect(() => {
    const onMsg = (event: MessageEvent) => {
      if (event.source !== window || !event.data || typeof event.data !== 'object') return;
      if (event.data.type === 'AI_PULSE_EXT_READY') {
        setExtVersion(String(event.data.version || '1.0.0'));
      }
    };
    window.addEventListener('message', onMsg);
    if (document.documentElement.dataset.aiPulseExtension) {
      setExtVersion(document.documentElement.dataset.aiPulseExtension);
    }
    window.postMessage({ type: 'AI_PULSE_EXT_PING' }, '*');
    const retry = window.setTimeout(() => {
      if (document.documentElement.dataset.aiPulseExtension) {
        setExtVersion(document.documentElement.dataset.aiPulseExtension);
      } else {
        window.postMessage({ type: 'AI_PULSE_EXT_PING' }, '*');
      }
    }, 600);

    return () => {
      window.removeEventListener('message', onMsg);
      window.clearTimeout(retry);
    };
  }, []);

  // Sync editable state whenever activeRemix switches
  useEffect(() => {
    if (!activeRemix) return;
    setSelectedTitleIdx(0);
    setPreviewSlideIdx(0);
    setXCardIdx(0);
    setXhsTitle(activeRemix.xiaohongshu.titles[0] ?? activeRemix.sourceTitle);
    setXhsBody(activeRemix.xiaohongshu.body);
    setXhsTags(activeRemix.xiaohongshu.hashtags.join(' '));
    const cleanDyTitle = activeRemix.douyin.title.replace(/#[^\s]+/g, '').trim();
    setDyTitle(Array.from(cleanDyTitle).slice(0, 30).join(''));
    setDyBody(
      [
        activeRemix.douyin.stopHook,
        '',
        activeRemix.xiaohongshu.body,
      ].join('\n')
    );
    setDyBeats(activeRemix.douyin.scriptBeats);
    setXSinglePost(activeRemix.x?.singlePost ?? activeRemix.xiaohongshu.body);
    setXThreadTweets(
      activeRemix.x?.threadTweets ?? [
        `1/2 ${activeRemix.sourceTitle}\n\n${activeRemix.oneSentenceShareHook}`,
        `2/2 ${activeRemix.whyItWillGoViral}`,
      ]
    );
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
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 5200);
  };

  // Render active visual onto Canvas: 3:4 (1080x1440) for XHS/Douyin, 16:9 (1600x900) for X
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !activeRemix || !activeItem) return;
    if (channelTab === 'x') {
      renderXCardToCanvas({
        canvas,
        cardIndex: xCardIdx,
        themeId: coverTheme,
        headline: activeRemix.sourceTitle,
        remix: activeRemix,
        item: activeItem,
      });
      return;
    }
    renderSlideToCanvas({
      canvas,
      slideIndex: previewSlideIdx,
      themeId: coverTheme,
      xhsTitle,
      remix: activeRemix,
      item: activeItem,
    });
  }, [activeRemix, activeItem, xhsTitle, coverTheme, channelTab, previewSlideIdx, xCardIdx]);

  if (!activeRemix || !activeItem) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center text-sm text-[var(--ink-secondary)]">
        暂无可用于二创的热门帖子，请先运行数据采集管线。
      </div>
    );
  }

  const downloadAllSlidesPng = () => {
    const slides =
      channelTab === 'x'
        ? generateXCardDataUrls({
            themeId: coverTheme,
            headline: activeRemix.sourceTitle,
            remix: activeRemix,
            item: activeItem,
          })
        : generateAllSlideDataUrls({
            themeId: coverTheme,
            xhsTitle,
            remix: activeRemix,
            item: activeItem,
            count: 4,
          });
    slides.forEach((s, idx) => {
      setTimeout(() => {
        const a = document.createElement('a');
        a.href = s.dataUrl;
        a.download = s.filename;
        a.click();
      }, idx * 180);
    });
    showToast(
      channelTab === 'x'
        ? `正在下载全部 ${slides.length} 张 16:9 X 深度信息图 PNG`
        : `正在下载全部 ${slides.length} 张 1080×1440 高清轮播图文 PNG`
    );
  };

  const downloadCurrentSlidePng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `ai-pulse-${activeItem.id}-slide-${previewSlideIdx + 1}.png`;
    a.click();
  };

  const buildXhsFullText = () =>
    `${xhsTitle}\n\n${xhsBody}\n\n${xhsTags}\n\n---\n【置顶首评参考】${activeRemix.xiaohongshu.pinnedComment}`;

  const buildDouyinFullText = () =>
    [
      `【抖音发布标题】\n${dyTitle}`,
      `\n【图文正文与标签】\n${dyBody}\n${xhsTags}`,
      `\n【45秒分镜口播逐字稿】`,
      ...dyBeats.map(
        (b) =>
          `[${b.timeRange}] (${b.beatLogic})\n画面：${b.visual}\n口播：${b.voiceover}`
      ),
      `\n【置顶首评】\n${activeRemix.douyin.pinnedComment}`,
    ].join('\n');

  const buildXFullText = () =>
    xPostMode === 'thread' ? xThreadTweets.join('\n\n---\n\n') : xSinglePost;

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

  /**
   * Sends generated HD PNGs + text directly to our Edge/Chrome auto-fill extension,
   * opening Xiaohongshu / Douyin / X (Twitter) composer and filling everything automatically
   * so the user only reviews and clicks Publish.
   */
  const handleAutoFillPublish = async (target: 'xiaohongshu' | 'douyin' | 'x') => {
    const detectedVer = extVersion || document.documentElement.dataset.aiPulseExtension || '';
    const isExtReady = Boolean(detectedVer);

    if (!isExtReady) {
      setExtGuideOpen(true);
      showToast(
        '请先花 20 秒在 Edge/Chrome 加载免费自动填稿插件，即可自动上传配图并填好文案（无需手动贴文案和传图）！'
      );
      return;
    }

    if (target === 'x' && detectedVer === '1.0.0') {
      setExtGuideOpen(true);
      showToast(
        '你当前的插件为 v1.0.0，请在 edge://extensions 中点击该插件卡片的「↻ 刷新」按钮升级到 v1.1.0 即可支持 X 自动填稿！'
      );
      return;
    }

    setAutofillingTarget(target);
    try {
      const images =
        target === 'x'
          ? generateXCardDataUrls({
              themeId: coverTheme,
              headline: activeRemix.sourceTitle,
              remix: activeRemix,
              item: activeItem,
            })
          : generateAllSlideDataUrls({
              themeId: coverTheme,
              xhsTitle: target === 'xiaohongshu' ? xhsTitle : dyTitle || xhsTitle,
              remix: activeRemix,
              item: activeItem,
              count: 4,
            });

      const payload =
        target === 'xiaohongshu'
          ? {
              platform: 'xiaohongshu',
              title: xhsTitle,
              body: xhsBody,
              hashtags: xhsTags,
              images,
            }
          : target === 'douyin'
            ? {
                platform: 'douyin',
                title: dyTitle || xhsTitle,
                body: dyBody || xhsBody,
                hashtags: xhsTags,
                images,
              }
            : {
                platform: 'x',
                xMode: xPostMode,
                body: xSinglePost,
                threadTweets: xThreadTweets,
                images,
              };

      const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

      const ack = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
        const timer = window.setTimeout(() => {
          window.removeEventListener('message', onAck);
          resolve({ ok: false, error: '插件响应超时，请刷新页面后重试' });
        }, 6000);

        const onAck = (event: MessageEvent) => {
          if (
            event.source === window &&
            event.data?.type === 'AI_PULSE_PUBLISH_ACK' &&
            event.data?.requestId === requestId
          ) {
            window.clearTimeout(timer);
            window.removeEventListener('message', onAck);
            resolve({ ok: Boolean(event.data.ok), error: event.data.error });
          }
        };
        window.addEventListener('message', onAck);
        window.postMessage({ type: 'AI_PULSE_PUBLISH_DRAFT', requestId, payload }, '*');
      });

      if (ack.ok) {
        const platformMsg =
          target === 'xiaohongshu'
            ? '小红书创作者发布页，并开始自动上传 4 张高清图文 + 填入标题正文！你审核无误后直接点红色「发布」即可。'
            : target === 'douyin'
              ? '抖音创作者发布页，并开始自动上传 4 张高清图文 + 填入标题正文！你审核无误后直接点红色「发布」即可。'
              : `X (Twitter) 发推页，并开始自动上传 2 张 16:9 深度信息图 + 自动填入${
                  xPostMode === 'thread' ? ' 4 连推 Thread' : '深度推文'
                }！你审核无误后直接点蓝色「发帖 / Post」即可。`;
        showToast(`✅ 已自动打开${platformMsg}`);
      } else {
        showToast(`自动填稿未响应：${ack.error || '请确认浏览器已启用插件并刷新本页'}`);
      }
    } finally {
      setAutofillingTarget(null);
    }
  };

  const handleManualFallbackPublish = async (target: 'xiaohongshu' | 'douyin' | 'x') => {
    if (target === 'xiaohongshu') {
      await copyText(buildXhsFullText(), 'pub-xhs', '小红书完整标题 + 正文 + 标签');
      downloadCurrentSlidePng();
      window.open('https://creator.xiaohongshu.com/publish/publish', '_blank', 'noopener,noreferrer');
    } else if (target === 'douyin') {
      await copyText(buildDouyinFullText(), 'pub-dy', '抖音标题 + 图文/脚本 + 标签');
      window.open(
        'https://creator.douyin.com/creator-micro/content/upload?default-tab=3',
        '_blank',
        'noopener,noreferrer'
      );
    } else {
      const tweetText = xPostMode === 'thread' ? xThreadTweets[0] || xSinglePost : xSinglePost;
      await copyText(buildXFullText(), 'pub-x', 'X 完整推文内容');
      downloadAllSlidesPng();
      window.open(
        `https://x.com/intent/post?text=${encodeURIComponent(tweetText)}`,
        '_blank',
        'noopener,noreferrer'
      );
    }
  };

  const handleWebhookPush = async (target: 'xiaohongshu' | 'douyin' | 'x') => {
    const endpoint =
      target === 'xiaohongshu'
        ? webhooks.xhsWebhookUrl.trim()
        : target === 'douyin'
          ? webhooks.douyinWebhookUrl.trim()
          : webhooks.xWebhookUrl.trim();
    if (!endpoint) {
      setWebhookOpen(true);
      const label = target === 'xiaohongshu' ? '小红书' : target === 'douyin' ? '抖音' : 'X';
      showToast(`请先在下方填入您的 ${label} Webhook 桥接地址`);
      return;
    }

    setPushingPlatform(target);
    try {
      const images =
        target === 'x'
          ? generateXCardDataUrls({
              themeId: coverTheme,
              headline: activeRemix.sourceTitle,
              remix: activeRemix,
              item: activeItem,
            })
          : generateAllSlideDataUrls({
              themeId: coverTheme,
              xhsTitle,
              remix: activeRemix,
              item: activeItem,
              count: 4,
            });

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
              coverPngBase64: images[0]?.dataUrl,
              images,
            }
          : target === 'douyin'
            ? {
                platform: 'douyin',
                sourceUrl: activeRemix.sourceUrl,
                title: dyTitle,
                body: dyBody,
                stopHook: activeRemix.douyin.stopHook,
                scriptBeats: dyBeats,
                hashtags: activeRemix.douyin.hashtags,
                pinnedComment: activeRemix.douyin.pinnedComment,
                images,
              }
            : {
                platform: 'x',
                sourceUrl: activeRemix.sourceUrl,
                mode: xPostMode,
                singlePost: xSinglePost,
                threadTweets: xThreadTweets,
                images,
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
      const label = target === 'xiaohongshu' ? '小红书' : target === 'douyin' ? '抖音' : 'X';
      showToast(`已成功通过 Webhook 推送至 ${label} 自动发布流水线！`);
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

  const xhsTitleCharCount = Array.from(xhsTitle.trim()).length;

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
                全网最热选材 · 小红书 / 抖音 / X 自动填稿发布台
              </h1>
              <p className="mt-2 max-w-3xl text-sm text-[var(--ink-secondary)]">
                自动过滤枯燥底层技术文档，直连<strong>虎嗅深度、爱范儿、钛媒体、V2EX、百度/头条热榜</strong>，按「事实 → 缘由 → 深层问题 → 破局」一键生成<strong>小红书 4 图、抖音图文与 X 单推/4 连推 Thread（含 16:9 暗夜信息图）</strong>，自动填进三平台发布页，审核后直接点发布。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
              <button
                type="button"
                onClick={() => setExtGuideOpen((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                  extVersion
                    ? 'border-[#29bc9b]/45 bg-[#29bc9b]/12 text-[#147a63] dark:text-[#29bc9b]'
                    : 'border-[#ff0080]/40 bg-[#ff0080]/10 text-[#ff0080] hover:bg-[#ff0080]/16'
                }`}
              >
                <Puzzle className="h-3.5 w-3.5" />
                {extVersion
                  ? `✅ 自动填稿插件已连接 (v${extVersion})`
                  : '安装免费自动填稿插件（免贴文案传图）'}
              </button>

              <button
                type="button"
                onClick={() => setWebhookOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <Settings2 className="h-3.5 w-3.5" />
                <span>Webhook</span>
              </button>
            </div>
          </div>

          {/* 20-Second Browser Extension Install Card */}
          {extGuideOpen && (
            <div className="mt-5 rounded-2xl border border-[#0070f3]/35 bg-[var(--bg-surface)] p-5 shadow-sm space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--ink-primary)]">
                  <Zap className="h-4 w-4 text-[#0070f3]" />
                  <span>
                    20 秒在 Edge / Chrome 启用「AI Pulse 一键自动填稿插件」（完全免费 · 复用你已登录的小红书/抖音账号）
                  </span>
                </div>
                <span className="font-mono-tech text-[11px] text-[#29bc9b]">
                  自动传 4 张图 + 填标题正文 · 审核后你点发布
                </span>
              </div>

              <ol className="grid gap-2.5 md:grid-cols-3 text-xs text-[var(--ink-secondary)]">
                <li className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)]/60 p-3">
                  <div className="font-bold text-[var(--ink-primary)]">① 打开浏览器扩展管理页</div>
                  <p className="mt-1">
                    在 Edge 地址栏输入 <code className="font-mono-tech text-[#0070f3]">edge://extensions</code>（Chrome 输入{' '}
                    <code className="font-mono-tech text-[#0070f3]">chrome://extensions</code>），打开右侧或左侧的<strong>「开发人员模式」</strong>开关。
                  </p>
                </li>
                <li className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)]/60 p-3">
                  <div className="font-bold text-[var(--ink-primary)]">② 加载解压缩的扩展</div>
                  <p className="mt-1">
                    点<strong>「加载解压缩的扩展」</strong>：本机直接选项目下的 <code className="font-mono-tech">extension</code> 文件夹；其他电脑点击下方「下载插件包 (.zip)」解压后选中即可。
                  </p>
                </li>
                <li className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)]/60 p-3">
                  <div className="font-bold text-[var(--ink-primary)]">③ 刷新本页即刻三端自动填稿</div>
                  <p className="mt-1">
                    刷新本页后顶部变绿<strong>「✅ 自动填稿插件已连接 (v1.1.0)」</strong>（旧版 v1.0.0 在扩展页点一下 ↻ 刷新即可升级支持 X），以后点小红书/抖音/X 按钮全自动传图填文案，审核满意直接点发布！
                  </p>
                </li>
              </ol>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href={resolvePublicAsset('downloads/ai-pulse-autofill-extension.zip')}
                  download="ai-pulse-autofill-extension.zip"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#171717] dark:bg-[#ededed] px-3.5 py-2 text-xs font-semibold text-white dark:text-black hover:opacity-90"
                >
                  <Download className="h-3.5 w-3.5" />
                  下载免费插件压缩包 (.zip)
                </a>
                <button
                  type="button"
                  onClick={() => copyText(LOCAL_EXTENSION_DIR, 'ext-path', '本机 extension 文件夹路径')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] px-3 py-2 font-mono-tech text-xs font-medium text-[var(--ink-primary)] hover:border-[#0070f3] cursor-pointer"
                >
                  {copiedId === 'ext-path' ? (
                    <Check className="h-3.5 w-3.5 text-[#29bc9b]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  复制本机扩展文件夹路径
                </button>
              </div>
            </div>
          )}

          {/* Optional Webhook Bridge Configuration Drawer */}
          {webhookOpen && (
            <div className="mt-5 rounded-2xl border border-[var(--hairline-strong)] bg-[var(--bg-surface)] p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-primary)]">
                  <Webhook className="h-4 w-4 text-[#0070f3]" />
                  <span>进阶：Webhook 桥接（可选，兼容 n8n / Make / 自建自动发帖服务）</span>
                </div>
                <span className="font-mono-tech text-[10.5px] text-[var(--ink-muted)]">
                  仅保存在本机 localStorage
                </span>
              </div>
              <div className="grid gap-3 md:grid-cols-4">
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
                  type="url"
                  value={webhooks.xWebhookUrl}
                  onChange={(e) => setWebhooks((w) => ({ ...w, xWebhookUrl: e.target.value }))}
                  placeholder="X (Twitter) 发布 Webhook URL (可选)"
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
        {/* 01: Today's Hot Viral Pick & Mode Filter */}
        <section className="rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-5">
          {/* Anti-geek topic mode pills */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-3.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {PICK_MODE_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = pickMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setPickMode(tab.id);
                      const nextList = pickDailyViralCandidates(items, tab.id);
                      if (nextList[0]) onSelectSourceItem(nextList[0]);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      active
                        ? 'border-[#171717] bg-[#171717] text-white dark:border-[#ededed] dark:bg-[#ededed] dark:text-black'
                        : 'border-[var(--hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>
            <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
              已自动降权底层代码/论文/内核类极客帖
            </span>
          </div>

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.14em] text-[#ff0080]">
                  01 / TODAY&apos;S HOT TOPIC PICK
                </span>
                <span className="rounded-full bg-[#ff0080]/10 border border-[#ff0080]/30 px-2.5 py-0.5 text-[11px] font-semibold text-[#ff0080]">
                  {getViralTopicLabel(activeRemix.viralTopicType)}
                </span>
                <span className="font-mono-tech inline-flex items-center gap-1 rounded-full bg-[#0070f3]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#0070f3]">
                  <Flame className="h-3 w-3" />
                  爆款指数 {activeRemix.viralScore}/100
                </span>
              </div>

              <h2 className="mt-2.5 text-lg sm:text-xl font-bold text-[var(--ink-primary)]">
                {activeRemix.sourceTitle}
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-[var(--ink-secondary)]">
                <strong>入选理由：</strong>
                {activeRemix.whyItWillGoViral}
              </p>

              {/* 3-Layer Depth Analysis Preview: Clear Facts -> Root Cause -> Underlying Problem */}
              {activeRemix.depthAnalysis && (
                <div className="mt-3 grid gap-2.5 md:grid-cols-3">
                  <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)]/70 p-3">
                    <div className="font-mono-tech text-[10.5px] font-bold text-[#0070f3]">
                      01 · 事实脉络还原
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--ink-primary)] line-clamp-3">
                      {activeRemix.depthAnalysis.facts[0]}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)]/70 p-3">
                    <div className="font-mono-tech text-[10.5px] font-bold text-[#7928ca] dark:text-[#b785f6]">
                      02 · 现象背后缘由
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--ink-primary)] line-clamp-3">
                      {activeRemix.depthAnalysis.rootCause}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#ff0080]/25 bg-[#ff0080]/[0.05] p-3">
                    <div className="font-mono-tech text-[10.5px] font-bold text-[#ff0080]">
                      03 · 折射的深层问题
                    </div>
                    <p className="mt-1 text-xs font-medium leading-relaxed text-[var(--ink-primary)] line-clamp-3">
                      {activeRemix.depthAnalysis.underlyingProblem}
                    </p>
                  </div>
                </div>
              )}

              <p className="mt-2.5 rounded-lg border border-[var(--hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--ink-primary)]">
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
              查看原热帖 ({PLATFORM_META[activeRemix.sourcePlatform].shortLabel})
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          </div>

          {/* Hot Candidates Quick Switcher */}
          {candidates.length > 1 && (
            <div className="mt-4 border-t border-[var(--hairline)] pt-3.5">
              <div className="mb-2 font-mono-tech text-[11px] text-[var(--ink-muted)]">
                点选切换今日最热备选话题（优先全网热搜 / 职场热点 / B站大众爆款 / 大V热议）：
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

        {/* 02: Dual-Platform Auto-Fill Workbench */}
        <section className="rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-[var(--hairline)] bg-[var(--bg-subtle)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex flex-wrap rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-surface)] p-0.5 self-start">
              <button
                type="button"
                onClick={() => {
                  setChannelTab('xiaohongshu');
                  if (coverTheme === 'douyin-impact' || coverTheme === 'x-editorial') {
                    setCoverTheme('xhs-memo');
                  }
                }}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  channelTab === 'xiaohongshu'
                    ? 'bg-[#ff2442] text-white'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                📕 小红书 4 图
              </button>
              <button
                type="button"
                onClick={() => {
                  setChannelTab('douyin');
                  if (
                    coverTheme === 'xhs-memo' ||
                    coverTheme === 'xhs-magazine' ||
                    coverTheme === 'x-editorial'
                  ) {
                    setCoverTheme('douyin-impact');
                  }
                }}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  channelTab === 'douyin'
                    ? 'bg-[#171717] text-white dark:bg-[#ededed] dark:text-black'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                🎵 抖音图文 &amp; 脚本
              </button>
              <button
                type="button"
                onClick={() => {
                  setChannelTab('x');
                  setCoverTheme('x-editorial');
                }}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  channelTab === 'x'
                    ? 'bg-[#1d9bf0] text-white'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                𝕏 X (Twitter) 推文 &amp; Thread
              </button>
            </div>

            {/* One-Click Auto-Fill Action Cluster */}
            <div className="flex flex-wrap items-center gap-2">
              {channelTab === 'xiaohongshu' ? (
                <>
                  <button
                    type="button"
                    disabled={autofillingTarget === 'xiaohongshu'}
                    onClick={() => handleAutoFillPublish('xiaohongshu')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff2442] px-4 py-2 text-xs font-semibold text-white hover:opacity-92 disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {autofillingTarget === 'xiaohongshu'
                      ? '正在合成 4 图并打开小红书...'
                      : '一键自动填好到小红书（传 4 图+填文案，审核即发）'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleManualFallbackPublish('xiaohongshu')}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline)] bg-[var(--bg-surface)] px-2.5 py-2 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                    title="未装插件时的手动降级模式"
                  >
                    复制并手动打开
                  </button>
                  {webhooks.xhsWebhookUrl && (
                    <button
                      type="button"
                      disabled={pushingPlatform === 'xiaohongshu'}
                      onClick={() => handleWebhookPush('xiaohongshu')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#0070f3] bg-[#0070f3]/10 px-3 py-2 text-xs font-semibold text-[#0070f3] cursor-pointer"
                    >
                      <Webhook className="h-3.5 w-3.5" />
                      {pushingPlatform === 'xiaohongshu' ? '推送中...' : 'Webhook 推送'}
                    </button>
                  )}
                </>
              ) : channelTab === 'douyin' ? (
                <>
                  <button
                    type="button"
                    disabled={autofillingTarget === 'douyin'}
                    onClick={() => handleAutoFillPublish('douyin')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#171717] dark:bg-[#ededed] px-4 py-2 text-xs font-semibold text-white dark:text-black hover:opacity-90 disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {autofillingTarget === 'douyin'
                      ? '正在合成 4 图并打开抖音...'
                      : '一键自动填好到抖音图文（传 4 图+填文案，审核即发）'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleManualFallbackPublish('douyin')}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline)] bg-[var(--bg-surface)] px-2.5 py-2 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                  >
                    复制并手动打开
                  </button>
                  <button
                    type="button"
                    onClick={exportVoxBeatsJson}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-muted)] cursor-pointer"
                    title="导出为 Vox Director 分镜文件，适合科普/观点类拼贴短片"
                  >
                    <Film className="h-3.5 w-3.5 text-[#0070f3]" />
                    Vox beats.json
                  </button>
                  {webhooks.douyinWebhookUrl && (
                    <button
                      type="button"
                      disabled={pushingPlatform === 'douyin'}
                      onClick={() => handleWebhookPush('douyin')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#0070f3] bg-[#0070f3]/10 px-3 py-2 text-xs font-semibold text-[#0070f3] cursor-pointer"
                    >
                      <Webhook className="h-3.5 w-3.5" />
                      {pushingPlatform === 'douyin' ? '推送中...' : 'Webhook 推送'}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={autofillingTarget === 'x'}
                    onClick={() => handleAutoFillPublish('x')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1d9bf0] px-4 py-2 text-xs font-semibold text-white hover:opacity-92 disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {autofillingTarget === 'x'
                      ? '正在合成 16:9 配图并打开 X...'
                      : `一键自动填好到 X（传 2 张 16:9 图 + ${
                          xPostMode === 'thread' ? '4 连推 Thread' : '深度单推'
                        }，审核即发）`}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleManualFallbackPublish('x')}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline)] bg-[var(--bg-surface)] px-2.5 py-2 text-[11px] font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                    title="未装插件时通过 X 官方 Intent 预填首条并下载配图"
                  >
                    官方直达并下载配图
                  </button>
                  {webhooks.xWebhookUrl && (
                    <button
                      type="button"
                      disabled={pushingPlatform === 'x'}
                      onClick={() => handleWebhookPush('x')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#1d9bf0] bg-[#1d9bf0]/10 px-3 py-2 text-xs font-semibold text-[#1d9bf0] cursor-pointer"
                    >
                      <Webhook className="h-3.5 w-3.5" />
                      {pushingPlatform === 'x' ? '推送中...' : 'Webhook 推送'}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="grid gap-6 p-5 lg:grid-cols-12">
            {/* Left 7 Cols: Channel-Specific Editable Copy */}
            <div className="lg:col-span-7 space-y-5">
              {channelTab === 'xiaohongshu' ? (
                <>
                  <div>
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--ink-primary)]">
                        1. 小红书爆款标题（严格适配 20 字上限 · 当前{' '}
                        <span
                          className={
                            xhsTitleCharCount > 20 ? 'text-[#ff2442] font-bold' : 'text-[#29bc9b]'
                          }
                        >
                          {xhsTitleCharCount}/20
                        </span>
                        ）
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(xhsTitle, 'xhs-t', '小红书标题')}
                        className="inline-flex items-center gap-1 font-mono-tech text-[11px] text-[#0070f3] cursor-pointer"
                      >
                        {copiedId === 'xhs-t' ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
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
                        2. 小红书正文（自动填入编辑框 · {xhsBody.length} 字）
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
                        复制全文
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
                      3. 爆款话题标签（将自动附加至正文末尾）
                    </label>
                    <input
                      type="text"
                      value={xhsTags}
                      onChange={(e) => setXhsTags(e.target.value)}
                      className="w-full rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)] px-3.5 py-2 font-mono-tech text-xs text-[#0070f3] outline-none focus:border-[#0070f3]"
                    />
                  </div>
                </>
              ) : channelTab === 'douyin' ? (
                <>
                  {/* Douyin Image-Post Editable Title + Body (auto-filled!) */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--ink-primary)]">
                        1. 抖音作品标题（自动填入 · 建议 30 字内）
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(buildDouyinFullText(), 'dy-all', '抖音完整图文与脚本')}
                        className="inline-flex items-center gap-1 font-mono-tech text-[11px] text-[#0070f3] cursor-pointer"
                      >
                        {copiedId === 'dy-all' ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        复制全套
                      </button>
                    </div>
                    <input
                      type="text"
                      value={dyTitle}
                      onChange={(e) => setDyTitle(e.target.value)}
                      className="w-full rounded-xl border border-[var(--hairline-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm font-semibold text-[var(--ink-primary)] outline-none focus:border-[#0070f3]"
                    />
                  </div>

                  <div>
                    <label className="block mb-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                      2. 抖音作品简介正文（自动填入抖音图文发布框，并自动附带下方标签）
                    </label>
                    <textarea
                      rows={8}
                      value={dyBody}
                      onChange={(e) => setDyBody(e.target.value)}
                      className="w-full rounded-xl border border-[var(--hairline-strong)] bg-[var(--bg-canvas)] p-3.5 text-xs sm:text-sm leading-relaxed text-[var(--ink-primary)] outline-none focus:border-[#0070f3]"
                    />
                  </div>

                  <div>
                    <label className="block mb-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                      3. 抖音热门话题标签
                    </label>
                    <input
                      type="text"
                      value={xhsTags}
                      onChange={(e) => setXhsTags(e.target.value)}
                      className="w-full rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)] px-3.5 py-2 font-mono-tech text-xs text-[#0070f3] outline-none focus:border-[#0070f3]"
                    />
                  </div>

                  {/* Optional 45s Oral Script for Users Who Prefer Shooting Video */}
                  <div className="space-y-2.5 pt-2 border-t border-[var(--hairline)]">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                      <Sparkles className="h-4 w-4 text-[#0070f3]" />
                      <span>附赠：45 秒口播短视频逐字稿（如需拍视频可直接使用）</span>
                    </div>
                    {dyBeats.map((beat, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)]/55 p-3 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[10.5px]">
                          <span className="rounded bg-[#171717] dark:bg-[#ededed] px-1.5 py-0.5 font-bold text-white dark:text-black">
                            {beat.timeRange}
                          </span>
                          <span className="text-[#0070f3] font-semibold">{beat.beatLogic}</span>
                        </div>
                        <textarea
                          rows={2}
                          value={beat.voiceover}
                          onChange={(e) => {
                            const next = [...dyBeats];
                            next[idx] = { ...next[idx], voiceover: e.target.value };
                            setDyBeats(next);
                          }}
                          className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--ink-primary)] outline-none focus:border-[#0070f3]"
                        />
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  {/* X (Twitter) Thread / Single Post Workbench */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setXPostMode('thread')}
                        className={`rounded-md px-3 py-1 font-semibold cursor-pointer ${
                          xPostMode === 'thread'
                            ? 'bg-[#1d9bf0] text-white'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        🧵 4 连推 Thread（免费账号零截断）
                      </button>
                      <button
                        type="button"
                        onClick={() => setXPostMode('single')}
                        className={`rounded-md px-3 py-1 font-semibold cursor-pointer ${
                          xPostMode === 'single'
                            ? 'bg-[#1d9bf0] text-white'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        📝 单条深度长推（X Premium）
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(buildXFullText(), 'x-all', 'X 完整推文内容')}
                      className="inline-flex items-center gap-1 font-mono-tech text-[11px] text-[#1d9bf0] cursor-pointer"
                    >
                      {copiedId === 'x-all' ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      复制全部推文
                    </button>
                  </div>

                  {xPostMode === 'thread' ? (
                    <div className="space-y-3">
                      {xThreadTweets.map((tweet, idx) => {
                        const charLen = Array.from(tweet).length;
                        return (
                          <div
                            key={idx}
                            className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)]/55 p-3.5 space-y-2"
                          >
                            <div className="flex items-center justify-between font-mono-tech text-[11px]">
                              <span className="font-bold text-[#1d9bf0]">
                                Tweet {idx + 1}/{xThreadTweets.length}{' '}
                                {idx === 0 ? '· 自动附带 2 张 16:9 深度信息图' : ''}
                              </span>
                              <span
                                className={
                                  charLen > 280
                                    ? 'text-[#ff2442] font-bold'
                                    : 'text-[var(--ink-muted)]'
                                }
                              >
                                {charLen}/280 字符
                              </span>
                            </div>
                            <textarea
                              rows={idx === 0 ? 4 : 4}
                              value={tweet}
                              onChange={(e) => {
                                const next = [...xThreadTweets];
                                next[idx] = e.target.value;
                                setXThreadTweets(next);
                              }}
                              className="w-full rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-canvas)] p-2.5 text-xs sm:text-sm leading-relaxed text-[var(--ink-primary)] outline-none focus:border-[#1d9bf0]"
                            />
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-semibold text-[var(--ink-primary)]">
                          X 深度单条长推（自动填入发推框 + 附带 2 张 16:9 配图）
                        </span>
                        <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                          {Array.from(xSinglePost).length} 字
                        </span>
                      </div>
                      <textarea
                        rows={13}
                        value={xSinglePost}
                        onChange={(e) => setXSinglePost(e.target.value)}
                        className="w-full rounded-xl border border-[var(--hairline-strong)] bg-[var(--bg-canvas)] p-3.5 text-xs sm:text-sm leading-relaxed text-[var(--ink-primary)] outline-none focus:border-[#1d9bf0]"
                      />
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Right 5 Cols: Real-Time Visual Infographic Previewer (3:4 for XHS/Douyin, 16:9 for X) */}
            <div className="lg:col-span-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                  <ImageIcon
                    className={`h-4 w-4 ${channelTab === 'x' ? 'text-[#1d9bf0]' : 'text-[#ff2442]'}`}
                  />
                  <span>
                    {channelTab === 'x'
                      ? '自动合成 2 张 16:9 X 深度信息图（1600×900）'
                      : '自动合成 4 张高清图文（1080×1440）'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={downloadAllSlidesPng}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-primary)] hover:border-[#0070f3] cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  {channelTab === 'x' ? '下载 2 张 16:9 图' : '下载全部 4 图'}
                </button>
              </div>

              {/* Theme Picker + Slide Page Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(Object.keys(COVER_THEMES) as CoverThemeId[]).map((tid) => (
                    <button
                      key={tid}
                      type="button"
                      onClick={() => setCoverTheme(tid)}
                      className={`rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                        coverTheme === tid
                          ? 'border-[#171717] bg-[#171717] text-white dark:border-[#ededed] dark:bg-[#ededed] dark:text-black'
                          : 'border-[var(--hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      {COVER_THEMES[tid].label}
                    </button>
                  ))}
                </div>

                {channelTab === 'x' ? (
                  <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline)] bg-[var(--bg-subtle)] p-0.5 font-mono-tech text-[11px]">
                    {['16:9 封面卡', '16:9 拆解图'].map((label, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setXCardIdx(idx)}
                        className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer ${
                          xCardIdx === idx
                            ? 'bg-[#1d9bf0] text-white'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline)] bg-[var(--bg-subtle)] p-0.5 font-mono-tech text-[11px]">
                    {['封面', 'P2事实', 'P3真相', 'P4破局'].map((label, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setPreviewSlideIdx(idx)}
                        className={`rounded-md px-2 py-0.5 font-semibold cursor-pointer ${
                          previewSlideIdx === idx
                            ? 'bg-[#0070f3] text-white'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="overflow-hidden rounded-2xl border border-[var(--hairline-strong)] shadow-lg bg-black/5">
                <canvas
                  ref={canvasRef}
                  className={`block w-full h-auto ${
                    channelTab === 'x' ? 'aspect-[16/9]' : 'aspect-[3/4]'
                  }`}
                />
              </div>

              <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)] p-3.5 text-xs space-y-1.5">
                <div className="font-semibold text-[var(--ink-primary)]">
                  {channelTab === 'x'
                    ? '💬 X 自评补充（发完后放评论区，不伤主推算法权重）'
                    : '💬 置顶首评参考（发完后可放评论区引流）'}
                </div>
                <p className="text-[var(--ink-secondary)] leading-relaxed break-all">
                  {channelTab === 'xiaohongshu'
                    ? activeRemix.xiaohongshu.pinnedComment
                    : channelTab === 'douyin'
                      ? activeRemix.douyin.pinnedComment
                      : activeRemix.x?.quoteComment ?? activeRemix.sourceUrl}
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
