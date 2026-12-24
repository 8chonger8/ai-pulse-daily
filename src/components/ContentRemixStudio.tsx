import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileEdit,
  Film,
  Flame,
  Image as ImageIcon,
  Layers,
  Mic,
  Puzzle,
  Rocket,
  Search,
  Send,
  Settings2,
  Sparkles,
  Target,
  Wand2,
  Webhook,
  Zap,
} from 'lucide-react';
import { PLATFORM_META, type FeedItem, type PlatformId, type ViralRemix } from '@shared/schema';
import {
  buildRuleViralRemix,
  computeViralPotentialScore,
  getViralTopicLabel,
  hasExplanatoryDepth,
  pickDailyViralCandidates,
  sanitizeEditorialText,
  type RemixAngle,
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
import { formatCompactCount, formatRelativeTime } from '@/utils/format';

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

type LocateTrackMode = ViralPickMode | 'all';

const LOCATE_TRACK_TABS: Array<{ id: LocateTrackMode; label: string; icon: typeof Flame }> = [
  { id: 'hot-mass', label: '全网最热（深度揭秘）', icon: Flame },
  { id: 'career-hiring', label: '职场招聘与普通人', icon: Briefcase },
  { id: 'kol-talk', label: '大V犀利观点', icon: Mic },
  { id: 'tech-tools', label: '破圈实用神器', icon: Rocket },
  { id: 'all', label: '全站全部热点', icon: Layers },
];

const REMIX_ANGLES: Array<{ id: RemixAngle; label: string; desc: string }> = [
  {
    id: 'deep-insight',
    label: '深度剖析（推荐）',
    desc: '事实脉络 + 核心缘由 + 折射深层问题，最有内涵与收藏率',
  },
  {
    id: 'sharp-debate',
    label: '犀利反常识',
    desc: '直指认知误区与利益冲突，最易引发评论区深度讨论',
  },
  {
    id: 'practical-guide',
    label: '普通人红利与避坑',
    desc: '把热点翻译成普通人立刻能落地的应对策略，转发率高',
  },
];

const QUICK_PLATFORMS: Array<{ id: PlatformId | 'all'; label: string }> = [
  { id: 'all', label: '全部来源' },
  { id: 'hot-topics', label: '全网热榜' },
  { id: 'bilibili', label: 'B站' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'x', label: 'X' },
  { id: 'douyin', label: '抖音' },
  { id: 'xiaohongshu', label: '小红书' },
  { id: 'rss', label: '深度博客' },
];

export function ContentRemixStudio({
  items,
  dailyViralPick,
  customSourceItem,
  onSelectSourceItem,
  onBackToRadar,
}: ContentRemixStudioProps) {
  // Two-step workflow state:
  // - Step 1 ('locate'): Browse, filter, search or paste a target hot post & lock it
  // - Step 2 ('remix'): Generate 3-platform deep remix & auto-fill based on the locked post
  const [studioStep, setStudioStep] = useState<'locate' | 'remix'>(() =>
    customSourceItem ? 'remix' : 'locate'
  );
  const [locateInputTab, setLocateInputTab] = useState<'radar' | 'manual'>('radar');
  const [locateTrack, setLocateTrack] = useState<LocateTrackMode>('hot-mass');
  const [locatePlatform, setLocatePlatform] = useState<PlatformId | 'all'>('all');
  const [locateQuery, setLocateQuery] = useState('');
  const [remixAngle, setRemixAngle] = useState<RemixAngle>('deep-insight');

  // Manual external hot-post form state
  const [manualTitle, setManualTitle] = useState('');
  const [manualFacts, setManualFacts] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [manualPlatform, setManualPlatform] = useState<PlatformId>('hot-topics');

  // If user jumped in from a specific card's "二创" button, immediately lock it and enter Step 2
  const prevCustomIdRef = useRef<string | null>(customSourceItem?.id ?? null);
  useEffect(() => {
    if (customSourceItem && customSourceItem.id !== prevCustomIdRef.current) {
      prevCustomIdRef.current = customSourceItem.id;
      setStudioStep('remix');
    } else if (!customSourceItem) {
      prevCustomIdRef.current = null;
    }
  }, [customSourceItem]);

  // Build filtered discovery list for Step 1
  const discoveryList = useMemo(() => {
    const q = locateQuery.trim().toLowerCase();
    let pool: FeedItem[];

    if (locateTrack === 'all' || q || locatePlatform !== 'all') {
      pool = [...items].sort((a, b) => {
        const scoreA = computeViralPotentialScore({
          platform: a.platform,
          title: a.titleZh,
          content: a.summaryZh,
          normalizedHotScore: a.normalizedHotScore,
          kolMeta: a.kolMeta,
          metrics: a.metrics,
        });
        const scoreB = computeViralPotentialScore({
          platform: b.platform,
          title: b.titleZh,
          content: b.summaryZh,
          normalizedHotScore: b.normalizedHotScore,
          kolMeta: b.kolMeta,
          metrics: b.metrics,
        });
        return scoreB - scoreA;
      });
    } else {
      pool = pickDailyViralCandidates(items, locateTrack);
    }

    return pool
      .filter((it) => {
        if (locatePlatform !== 'all' && it.platform !== locatePlatform) return false;
        if (q) {
          const hay = `${it.titleZh} ${it.originalTitle} ${it.summaryZh} ${it.author.name} ${it.sourceName} ${it.tags.join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .slice(0, 18);
  }, [items, locateTrack, locatePlatform, locateQuery]);

  // Currently highlighted candidate in Step 1 (before locking)
  const [previewTargetItem, setPreviewTargetItem] = useState<FeedItem | null>(null);

  const selectedForStep1: FeedItem | null = useMemo(() => {
    if (previewTargetItem) return previewTargetItem;
    if (customSourceItem) return customSourceItem;
    return discoveryList[0] ?? items[0] ?? null;
  }, [previewTargetItem, customSourceItem, discoveryList, items]);

  // Locked target item used in Step 2 for generating all 3 platforms' remixes
  const lockedTargetItem: FeedItem | null = useMemo(() => {
    if (customSourceItem) return customSourceItem;
    if (previewTargetItem) return previewTargetItem;
    if (discoveryList[0]) return discoveryList[0];
    if (dailyViralPick) {
      const found = items.find((i) => i.id === dailyViralPick.sourceItemId);
      if (found) return found;
    }
    return items[0] ?? null;
  }, [customSourceItem, previewTargetItem, discoveryList, dailyViralPick, items]);

  const activeRemix: ViralRemix | null = useMemo(() => {
    if (!lockedTargetItem) return dailyViralPick ?? null;
    return buildRuleViralRemix(
      lockedTargetItem,
      discoveryList.slice(0, 8).map((c) => c.id),
      remixAngle
    );
  }, [lockedTargetItem, dailyViralPick, discoveryList, remixAngle]);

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
        setExtVersion(String(event.data.version || '1.1.0'));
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

  // Sync editable state whenever locked target or angle changes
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
    setDyBody([activeRemix.douyin.stopHook, '', activeRemix.xiaohongshu.body].join('\n'));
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

  // Render active visual onto Canvas when in Step 2
  useEffect(() => {
    if (studioStep !== 'remix') return;
    const canvas = canvasRef.current;
    if (!canvas || !activeRemix || !lockedTargetItem) return;
    if (channelTab === 'x') {
      renderXCardToCanvas({
        canvas,
        cardIndex: xCardIdx,
        themeId: coverTheme,
        headline: activeRemix.sourceTitle,
        remix: activeRemix,
        item: lockedTargetItem,
      });
      return;
    }
    renderSlideToCanvas({
      canvas,
      slideIndex: previewSlideIdx,
      themeId: coverTheme,
      xhsTitle,
      remix: activeRemix,
      item: lockedTargetItem,
    });
  }, [studioStep, activeRemix, lockedTargetItem, xhsTitle, coverTheme, channelTab, previewSlideIdx, xCardIdx]);

  const lockTargetAndEnterRemix = (item: FeedItem) => {
    setPreviewTargetItem(item);
    onSelectSourceItem(item);
    setStudioStep('remix');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLockManualHotPost = () => {
    const cleanTitle = manualTitle.trim();
    const cleanFacts = manualFacts.trim();
    if (!cleanTitle || cleanFacts.length < 15) {
      showToast('请填写热点标题，并在下方补充至少 15 字的事实经过或现象原因，二创才会更有深度');
      return;
    }
    let validUrl = 'https://8chonger8.github.io/ai-pulse-daily/';
    if (manualUrl.trim()) {
      try {
        validUrl = new URL(manualUrl.trim()).toString();
      } catch {
        // fallback to default safe URL
      }
    }
    const nowIso = new Date().toISOString();
    const customItem: FeedItem = {
      id: `manual_${Date.now()}`,
      platform: manualPlatform,
      sourceName: `手动定位热点 · ${PLATFORM_META[manualPlatform].shortLabel}`,
      isDemo: false,
      titleZh: cleanTitle,
      originalTitle: cleanTitle,
      attractiveHook: cleanFacts.slice(0, 90),
      summaryZh: cleanFacts.slice(0, 600),
      useCases: [],
      keyTakeaways: cleanFacts
        .split(/(?<=[。！？!?])\s*|\n+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 12)
        .slice(0, 4),
      url: validUrl,
      author: { name: '手动选题' },
      media: { type: 'none' },
      metrics: { primaryLabel: '手动指定', primaryValue: 100000 },
      category: 'industry-trends',
      tags: ['手动定位热点'],
      aiScore: 9.0,
      viralScore: 95,
      normalizedHotScore: 95,
      publishedAt: nowIso,
      fetchedAt: nowIso,
      isLastHour: true,
      language: 'zh',
    };
    lockTargetAndEnterRemix(customItem);
  };

  if (!activeRemix || !lockedTargetItem) {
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
            item: lockedTargetItem,
          })
        : generateAllSlideDataUrls({
            themeId: coverTheme,
            xhsTitle,
            remix: activeRemix,
            item: lockedTargetItem,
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
    a.download = `ai-pulse-${lockedTargetItem.id}-slide-${previewSlideIdx + 1}.png`;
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
        (b) => `[${b.timeRange}] (${b.beatLogic})\n画面：${b.visual}\n口播：${b.voiceover}`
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
              item: lockedTargetItem,
            })
          : generateAllSlideDataUrls({
              themeId: coverTheme,
              xhsTitle: target === 'xiaohongshu' ? xhsTitle : dyTitle || xhsTitle,
              remix: activeRemix,
              item: lockedTargetItem,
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
              item: lockedTargetItem,
            })
          : generateAllSlideDataUrls({
              themeId: coverTheme,
              xhsTitle,
              remix: activeRemix,
              item: lockedTargetItem,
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
    a.download = `vox-director-${lockedTargetItem.id}.beats.json`;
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

      {/* Top Masthead + 2-Step Workflow Stepper */}
      <section className="relative border-b border-[var(--hairline)] bg-[var(--bg-canvas)] vercel-grid-bg">
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20"
          style={{
            background: 'linear-gradient(180deg, transparent 0%, var(--bg-canvas) 100%)',
          }}
        />

        <div className="relative z-10 mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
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
                  2-STEP VIRAL REMIX STUDIO
                </span>
              </div>

              <h1 className="mt-3.5 font-editorial text-2xl sm:text-4xl font-extrabold tracking-tight text-[var(--ink-primary)]">
                先定位目标热点帖 · 再三端深度二创发布
              </h1>
              <p className="mt-1.5 max-w-3xl text-xs sm:text-sm text-[var(--ink-secondary)]">
                第一步先从全网深度热榜或外部链接中<strong>精准锁定 1 篇有事实、有缘由的目标原帖</strong>；第二步紧扣该帖自动生成<strong>小红书 4 图 / 抖音图文 / X 4 连推 Thread</strong>并一键自动填稿。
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

          {/* 2-Step Guided Stepper Bar */}
          <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setStudioStep('locate')}
              className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition cursor-pointer ${
                studioStep === 'locate'
                  ? 'border-[#171717] bg-[#171717] text-white dark:border-[#ededed] dark:bg-[#ededed] dark:text-black shadow-sm'
                  : 'border-[var(--hairline-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[#0070f3]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono-tech text-xs font-bold ${
                    studioStep === 'locate'
                      ? 'bg-[#0070f3] text-white'
                      : 'bg-[#29bc9b]/15 text-[#18987b] dark:text-[#29bc9b]'
                  }`}
                >
                  {studioStep === 'remix' ? <Check className="h-4 w-4" /> : '01'}
                </span>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold">
                    STEP 1 · 定位目标热点帖子
                  </div>
                  <div
                    className={`truncate text-[11px] ${
                      studioStep === 'locate' ? 'opacity-80' : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {studioStep === 'remix'
                      ? `已锁定：${lockedTargetItem.titleZh}`
                      : '筛选、搜索全站热点或手动粘贴外部热帖'}
                  </div>
                </div>
              </div>
              <Target className="h-4 w-4 shrink-0 opacity-75" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (selectedForStep1 && !customSourceItem) {
                  onSelectSourceItem(selectedForStep1);
                }
                setStudioStep('remix');
              }}
              className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition cursor-pointer ${
                studioStep === 'remix'
                  ? 'border-[#171717] bg-[#171717] text-white dark:border-[#ededed] dark:bg-[#ededed] dark:text-black shadow-sm'
                  : 'border-[var(--hairline-strong)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[#ff0080]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono-tech text-xs font-bold ${
                    studioStep === 'remix'
                      ? 'bg-[#ff0080] text-white'
                      : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)]'
                  }`}
                >
                  02
                </span>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold">
                    STEP 2 · 基于该帖三端深度二创 &amp; 自动填稿
                  </div>
                  <div
                    className={`truncate text-[11px] ${
                      studioStep === 'remix' ? 'opacity-80' : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    生成小红书 4 图 · 抖音图文 · X 4 连推 Thread 与原生配图
                  </div>
                </div>
              </div>
              <Wand2 className="h-4 w-4 shrink-0 opacity-75" />
            </button>
          </div>

          {/* 20-Second Browser Extension Install Card */}
          {extGuideOpen && (
            <div className="mt-4 rounded-2xl border border-[#0070f3]/35 bg-[var(--bg-surface)] p-5 shadow-sm space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--ink-primary)]">
                  <Zap className="h-4 w-4 text-[#0070f3]" />
                  <span>
                    20 秒在 Edge / Chrome 启用「AI Pulse 一键自动填稿插件 v1.1.0」（小红书 / 抖音 / X 全免费）
                  </span>
                </div>
                <span className="font-mono-tech text-[11px] text-[#29bc9b]">
                  自动传图 + 填标题正文 · 审核后你点发布
                </span>
              </div>

              <ol className="grid gap-2.5 md:grid-cols-3 text-xs text-[var(--ink-secondary)]">
                <li className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)]/60 p-3">
                  <div className="font-bold text-[var(--ink-primary)]">① 打开浏览器扩展管理页</div>
                  <p className="mt-1">
                    在 Edge 地址栏输入 <code className="font-mono-tech text-[#0070f3]">edge://extensions</code>（Chrome 输入{' '}
                    <code className="font-mono-tech text-[#0070f3]">chrome://extensions</code>），打开<strong>「开发人员模式」</strong>开关。
                  </p>
                </li>
                <li className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)]/60 p-3">
                  <div className="font-bold text-[var(--ink-primary)]">② 加载解压缩的扩展</div>
                  <p className="mt-1">
                    点<strong>「加载解压缩的扩展」</strong>：本机直接选 <code className="font-mono-tech">extension</code> 文件夹；其他电脑下载下方 `.zip` 解压后选中即可。
                  </p>
                </li>
                <li className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)]/60 p-3">
                  <div className="font-bold text-[var(--ink-primary)]">③ 刷新本页即刻三端自动填稿</div>
                  <p className="mt-1">
                    旧版 v1.0.0 在扩展页点一下 ↻ 刷新即可升级至 v1.1.0（新增 X 支持），之后点按钮全自动传图填文案！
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
            <div className="mt-4 rounded-2xl border border-[var(--hairline-strong)] bg-[var(--bg-surface)] p-5 shadow-sm space-y-3">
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

      {/* ==================== STEP 1: LOCATE TARGET HOT POST ==================== */}
      {studioStep === 'locate' ? (
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-7 space-y-5">
          {/* Source Mode Switcher: Radar Discovery vs Manual External Post */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-[var(--hairline-strong)] bg-[var(--bg-surface)] p-1">
              <button
                type="button"
                onClick={() => setLocateInputTab('radar')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  locateInputTab === 'radar'
                    ? 'bg-[#171717] text-white dark:bg-[#ededed] dark:text-black'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Target className="h-3.5 w-3.5" />
                从全站实时热点中定位 ({items.length} 篇)
              </button>
              <button
                type="button"
                onClick={() => setLocateInputTab('manual')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  locateInputTab === 'manual'
                    ? 'bg-[#171717] text-white dark:bg-[#ededed] dark:text-black'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <FileEdit className="h-3.5 w-3.5" />
                手动粘贴外部热点帖（微博/公众号/X/小红书）
              </button>
            </div>
            <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
              先选准带事实与缘由的好原帖，第二步二创更有深度
            </span>
          </div>

          {locateInputTab === 'manual' ? (
            <section className="rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-6 space-y-5 max-w-4xl">
              <div>
                <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-[#0070f3]">
                  STEP 1 · MANUAL TARGET HOT POST
                </span>
                <h2 className="mt-1 text-lg font-bold text-[var(--ink-primary)]">
                  手动指定你想二创的任意外部热点帖子
                </h2>
                <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                  在微博、公众号、小红书、抖音或 X 上看到任何爆款好帖？把标题和原帖核心事实/原因贴进来，系统会严格基于你提供的内容生成三端深度二创与高清配图。
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block mb-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                    1. 目标热点标题 *
                  </label>
                  <input
                    type="text"
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                    placeholder="例如：某大厂取消35岁限制背后：为什么今年一线招聘风向突然变了？"
                    className="w-full rounded-xl border border-[var(--hairline-strong)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[#0070f3]"
                  />
                </div>
                <div>
                  <label className="block mb-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                    原帖来源平台
                  </label>
                  <select
                    value={manualPlatform}
                    onChange={(e) => setManualPlatform(e.target.value as PlatformId)}
                    className="w-full rounded-xl border border-[var(--hairline-strong)] bg-[var(--bg-canvas)] px-3 py-2.5 text-sm text-[var(--ink-primary)] outline-none focus:border-[#0070f3]"
                  >
                    <option value="hot-topics">全网热榜 / 公众号</option>
                    <option value="xiaohongshu">小红书</option>
                    <option value="douyin">抖音</option>
                    <option value="x">X (Twitter)</option>
                    <option value="bilibili">B站</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block mb-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                  2. 原帖核心事实经过 &amp; 揭露的现象缘由 *（越具体，生成的事实卡与深度洞察越精准）
                </label>
                <textarea
                  rows={6}
                  value={manualFacts}
                  onChange={(e) => setManualFacts(e.target.value)}
                  placeholder="粘贴原帖关键事实、数字、引用观点或已经揭露的背后原因..."
                  className="w-full rounded-xl border border-[var(--hairline-strong)] bg-[var(--bg-canvas)] p-3.5 text-sm leading-relaxed text-[var(--ink-primary)] outline-none focus:border-[#0070f3]"
                />
              </div>

              <div>
                <label className="block mb-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                  3. 原帖参考链接（可选）
                </label>
                <input
                  type="url"
                  value={manualUrl}
                  onChange={(e) => setManualUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-[var(--hairline)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-mono-tech text-[var(--ink-primary)] outline-none focus:border-[#0070f3]"
                />
              </div>

              {/* Angle Selector */}
              <div>
                <div className="mb-2 text-xs font-semibold text-[var(--ink-primary)]">
                  4. 选择本次二创切入视角
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  {REMIX_ANGLES.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setRemixAngle(a.id)}
                      className={`rounded-xl border p-3 text-left cursor-pointer ${
                        remixAngle === a.id
                          ? 'border-[#0070f3] bg-[#0070f3]/8'
                          : 'border-[var(--hairline)] bg-[var(--bg-subtle)]/50 hover:border-[var(--hairline-strong)]'
                      }`}
                    >
                      <div className="text-xs font-bold text-[var(--ink-primary)]">{a.label}</div>
                      <div className="mt-0.5 text-[11px] text-[var(--ink-muted)]">{a.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={handleLockManualHotPost}
                className="inline-flex items-center gap-2 rounded-xl bg-[#171717] dark:bg-[#ededed] px-5 py-3 text-xs sm:text-sm font-bold text-white dark:text-black hover:opacity-90 cursor-pointer"
              >
                <span>锁定此自定义热点 · 进入 Step 2 生成三端二创</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </section>
          ) : (
            <div className="grid gap-6 lg:grid-cols-12 items-start">
              {/* Left 7 Cols: Search + Filter + Full Hot Post Picker Grid */}
              <div className="lg:col-span-7 space-y-4">
                {/* Track Filter Pills */}
                <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {LOCATE_TRACK_TABS.map((tab) => {
                      const Icon = tab.icon;
                      const active = locateTrack === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => {
                            setLocateTrack(tab.id);
                            setPreviewTargetItem(null);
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

                  {/* Search Input + Platform Quick Filter */}
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
                      <input
                        type="text"
                        value={locateQuery}
                        onChange={(e) => setLocateQuery(e.target.value)}
                        placeholder="按关键词搜索目标热点帖（如：AI招聘、程序员、DeepSeek、小米、商业模式）..."
                        className="w-full rounded-xl border border-[var(--hairline-strong)] bg-[var(--bg-canvas)] py-2 pl-9 pr-3 text-xs text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none focus:border-[#0070f3]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    {QUICK_PLATFORMS.map((pf) => (
                      <button
                        key={pf.id}
                        type="button"
                        onClick={() => {
                          setLocatePlatform(pf.id);
                          setPreviewTargetItem(null);
                        }}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                          locatePlatform === pf.id
                            ? 'bg-[#0070f3] text-white'
                            : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        {pf.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Target Candidate List */}
                <div className="space-y-2.5">
                  {discoveryList.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[var(--hairline-strong)] bg-[var(--bg-surface)] py-12 text-center text-xs text-[var(--ink-muted)]">
                      当前筛选条件下没有找到匹配帖子，试试清空关键词或切到「全部来源」
                    </div>
                  ) : (
                    discoveryList.map((cand, idx) => {
                      const isSelected = selectedForStep1?.id === cand.id;
                      const isDeep = hasExplanatoryDepth(`${cand.titleZh} ${cand.summaryZh}`);
                      const pMeta = PLATFORM_META[cand.platform];

                      return (
                        <article
                          key={cand.id}
                          onClick={() => setPreviewTargetItem(cand)}
                          className={`rounded-2xl border p-4 transition cursor-pointer ${
                            isSelected
                              ? 'border-[#0070f3] bg-[#0070f3]/[0.05] ring-1 ring-[#0070f3]/35'
                              : 'border-[var(--hairline)] bg-[var(--bg-surface)] hover:border-[var(--hairline-strong)]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono-tech font-bold text-[var(--ink-muted)]">
                                #{String(idx + 1).padStart(2, '0')}
                              </span>
                              <span
                                className="rounded-full px-2 py-0.5 font-semibold"
                                style={{
                                  backgroundColor: `${pMeta.accentHex}18`,
                                  color: pMeta.accentHex,
                                }}
                              >
                                {pMeta.shortLabel}
                              </span>
                              {isDeep && (
                                <span className="rounded-full border border-[#29bc9b]/35 bg-[#29bc9b]/12 px-2 py-0.5 font-medium text-[#147a63] dark:text-[#29bc9b]">
                                  含现象缘由分析
                                </span>
                              )}
                              <span className="text-[var(--ink-muted)]">{cand.author.name}</span>
                            </div>

                            <div className="flex items-center gap-2 font-mono-tech">
                              <span className="text-[#ff0080] font-bold">
                                爆款 {cand.viralScore}
                              </span>
                              <span className="text-[var(--ink-muted)]">
                                {formatRelativeTime(cand.publishedAt)}
                              </span>
                            </div>
                          </div>

                          <h3 className="mt-2 text-sm sm:text-[15px] font-bold leading-snug text-[var(--ink-primary)]">
                            {sanitizeEditorialText(cand.titleZh)}
                          </h3>
                          <p className="mt-1.5 text-xs leading-relaxed text-[var(--ink-secondary)] line-clamp-2">
                            {sanitizeEditorialText(cand.summaryZh)}
                          </p>

                          <div className="mt-3 flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--hairline)]">
                            <span className="font-mono-tech text-[11px] text-[var(--ink-muted)]">
                              {cand.metrics.primaryLabel} {formatCompactCount(cand.metrics.primaryValue)} ·{' '}
                              {cand.sourceName}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                lockTargetAndEnterRemix(cand);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#171717] dark:bg-[#ededed] px-3 py-1.5 text-[11px] font-semibold text-white dark:text-black hover:opacity-90 cursor-pointer"
                            >
                              锁定并二创
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Right 5 Cols: Sticky Target Preview & Lock-In Card */}
              <aside className="lg:col-span-5 lg:sticky lg:top-20 rounded-2xl border border-[var(--hairline-strong)] bg-[var(--bg-surface)] p-5 shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tech inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0070f3]">
                    <Target className="h-3.5 w-3.5" />
                    当前拟定位的目标原帖
                  </span>
                  {selectedForStep1 && (
                    <a
                      href={selectedForStep1.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#0070f3] hover:underline"
                    >
                      先看原文
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>

                {selectedForStep1 ? (
                  <>
                    <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)]/60 p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-tech">
                        <span className="rounded bg-[#171717] dark:bg-[#ededed] px-2 py-0.5 font-semibold text-white dark:text-black">
                          {PLATFORM_META[selectedForStep1.platform].label}
                        </span>
                        <span className="text-[#ff0080] font-bold">
                          爆款潜力 {selectedForStep1.viralScore}/100
                        </span>
                        <span className="text-[var(--ink-muted)]">
                          {selectedForStep1.author.name}
                        </span>
                      </div>

                      <h2 className="text-base font-bold leading-snug text-[var(--ink-primary)]">
                        {sanitizeEditorialText(selectedForStep1.titleZh)}
                      </h2>

                      <p className="text-xs leading-relaxed text-[var(--ink-secondary)] max-h-40 overflow-y-auto">
                        {sanitizeEditorialText(selectedForStep1.summaryZh)}
                      </p>
                    </div>

                    {/* Choose Remix Angle before entering Step 2 */}
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-[var(--ink-primary)]">
                        选择基于此帖的二创切入视角：
                      </div>
                      <div className="space-y-1.5">
                        {REMIX_ANGLES.map((a) => {
                          const active = remixAngle === a.id;
                          return (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => setRemixAngle(a.id)}
                              className={`flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left cursor-pointer ${
                                active
                                  ? 'border-[#0070f3] bg-[#0070f3]/[0.07]'
                                  : 'border-[var(--hairline)] bg-[var(--bg-subtle)]/40 hover:border-[var(--hairline-strong)]'
                              }`}
                            >
                              <CheckCircle2
                                className={`mt-0.5 h-4 w-4 shrink-0 ${
                                  active ? 'text-[#0070f3]' : 'text-[var(--ink-muted)] opacity-40'
                                }`}
                              />
                              <div>
                                <div className="text-xs font-bold text-[var(--ink-primary)]">
                                  {a.label}
                                </div>
                                <div className="text-[11px] text-[var(--ink-muted)]">{a.desc}</div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => lockTargetAndEnterRemix(selectedForStep1)}
                      className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#ff0080] px-4 py-3 text-sm font-bold text-white shadow-md hover:opacity-92 cursor-pointer"
                    >
                      <Wand2 className="h-4 w-4" />
                      <span>确认定位此帖 · 开始三端深度二创</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </>
                ) : null}
              </aside>
            </div>
          )}
        </div>
      ) : (
        /* ==================== STEP 2: 3-PLATFORM REMIX BASED ON LOCKED POST ==================== */
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-7 space-y-6">
          {/* Locked Target Post Banner + 3-Layer Depth Analysis */}
          <section className="rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-tech inline-flex items-center gap-1 rounded-full bg-[#29bc9b]/15 border border-[#29bc9b]/35 px-2.5 py-0.5 text-[11px] font-bold text-[#147a63] dark:text-[#29bc9b]">
                    <CheckCircle2 className="h-3 w-3" />
                    已锁定目标原帖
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
                <p className="mt-1 text-xs text-[var(--ink-muted)]">
                  来源：{PLATFORM_META[activeRemix.sourcePlatform].label} · {activeRemix.sourceAuthor} · 所有三端文案与配图均严格围绕此目标帖生成
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setStudioStep('locate')}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[#0070f3] cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  返回 Step 1 换目标帖
                </button>
                <a
                  href={activeRemix.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:text-[#0070f3]"
                >
                  查看原帖
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            {/* Quick Angle Switcher inside Step 2 */}
            <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
              <span className="font-mono-tech text-[11px] text-[var(--ink-muted)] mr-1">
                二创切入视角：
              </span>
              {REMIX_ANGLES.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setRemixAngle(a.id)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                    remixAngle === a.id
                      ? 'border-[#171717] bg-[#171717] text-white dark:border-[#ededed] dark:bg-[#ededed] dark:text-black'
                      : 'border-[var(--hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>

            {/* 3-Layer Depth Analysis Preview: Clear Facts -> Root Cause -> Underlying Problem */}
            {activeRemix.depthAnalysis && (
              <div className="mt-3.5 grid gap-2.5 md:grid-cols-3">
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
          </section>

          {/* 3-Platform Auto-Fill Workbench */}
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
                                rows={4}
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

              {/* Right 5 Cols: Real-Time Visual Infographic Previewer */}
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
      )}
    </div>
  );
}
