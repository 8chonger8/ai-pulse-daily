import { useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Flame,
  Mic,
  Play,
  Target,
  TrendingUp,
  Video,
  Wand2,
} from 'lucide-react';
import {
  PLATFORM_META,
  type FeedItem,
  type PlatformId,
  type PlatformStatus,
  type VideoTopic,
} from '@shared/schema';
import { formatCompactCount, formatDuration, formatRelativeTime } from '@/utils/format';

interface VideoRadarSectionProps {
  items: FeedItem[];
  youtubeStatus?: PlatformStatus;
  bilibiliStatus?: PlatformStatus;
  isBookmarked: (id: string) => boolean;
  onToggleBookmark: (item: FeedItem) => void;
  onPlayVideo: (item: FeedItem) => void;
  onRemixItem: (item: FeedItem) => void;
}

type TopicFilter = 'all' | 'career-hiring' | 'ai-trends' | 'kol-talk';
type VideoPlatformFilter = 'all' | 'youtube' | 'bilibili' | 'douyin';

const HIRING_HINT_RE =
  /\b(hiring|hire|job|jobs|salary|layoff|career|interview|recruit|intern|leetcode|software engineer)\b|招聘|求职|薪资|年薪|裁员|面试|校招|社招|大厂|跳槽|职场|就业/i;

function resolveTopic(item: FeedItem): VideoTopic {
  if (item.media?.videoTopic) return item.media.videoTopic;
  const hay = `${item.titleZh} ${item.originalTitle} ${item.summaryZh} ${item.tags.join(' ')}`;
  if (HIRING_HINT_RE.test(hay)) return 'career-hiring';
  if (item.kolMeta) return 'kol-talk';
  return 'ai-trends';
}

const TOPIC_BADGE_MAP: Record<
  VideoTopic,
  { label: string; short: string; badgeClass: string }
> = {
  'career-hiring': {
    label: 'AI 招聘与职场',
    short: '招聘职场',
    badgeClass: 'bg-emerald-600/90 text-white border-emerald-400/40',
  },
  'ai-trends': {
    label: 'AI 趋势洞察',
    short: 'AI 趋势',
    badgeClass: 'bg-[#0070f3]/90 text-white border-[#60a5fa]/40',
  },
  'kol-talk': {
    label: '大V重磅发言',
    short: '大V发言',
    badgeClass: 'bg-[#171717]/90 text-white border-white/20',
  },
  'tech-demo': {
    label: '技术实操演示',
    short: '实操演示',
    badgeClass: 'bg-[#7928ca]/90 text-white border-purple-300/30',
  },
};

function VideoCard({
  item,
  topic,
  bookmarked,
  onToggleBookmark,
  onPlayVideo,
  onRemixItem,
}: {
  item: FeedItem;
  topic: VideoTopic;
  bookmarked: boolean;
  onToggleBookmark: (item: FeedItem) => void;
  onPlayVideo: (item: FeedItem) => void;
  onRemixItem: (item: FeedItem) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const platformMeta = PLATFORM_META[item.platform];
  const topicMeta = TOPIC_BADGE_MAP[topic];
  const durationLabel = formatDuration(item.media?.durationSec);
  const hasThumb = Boolean(item.media?.thumbnailUrl && !imgFailed);

  return (
    <article
      onClick={() => onPlayVideo(item)}
      className="group flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] hover:border-[var(--hairline-strong)] transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer"
    >
      <div>
        {/* 16:9 Thumbnail Stage */}
        <div className="relative aspect-video w-full overflow-hidden bg-[#0c0c0c] border-b border-[var(--hairline)]">
          {hasThumb ? (
            <img
              src={item.media!.thumbnailUrl}
              alt={item.titleZh}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
            />
          ) : (
            <div
              className="flex h-full w-full flex-col justify-between p-4"
              style={{
                background: `radial-gradient(circle at 20% 20%, ${platformMeta.accentHex}38 0%, #111111 65%, #070707 100%)`,
              }}
            >
              <div className="font-mono-tech text-[10px] uppercase tracking-widest text-white/60">
                {platformMeta.label} · VIDEO SIGNAL
              </div>
              <div className="text-sm font-bold text-white/90 line-clamp-2 pr-10">
                {item.titleZh}
              </div>
            </div>
          )}

          {/* Subtle vignette for readable pills */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-black/35" />

          {/* Top-left platform + topic badges */}
          <div className="absolute left-2.5 top-2.5 flex flex-wrap items-center gap-1.5">
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-xs"
              style={{ backgroundColor: platformMeta.accentHex }}
            >
              {platformMeta.shortLabel}
            </span>
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-medium backdrop-blur-sm ${topicMeta.badgeClass}`}
            >
              {topicMeta.short}
            </span>
          </div>

          {/* Top-right live embed or demo tag */}
          <div className="absolute right-2.5 top-2.5">
            {item.isDemo ? (
              <span className="rounded-md bg-amber-500/90 px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold text-black">
                示例预览
              </span>
            ) : item.media?.embedUrl ? (
              <span className="rounded-md bg-black/75 border border-white/15 px-1.5 py-0.5 font-mono-tech text-[10px] text-white backdrop-blur-sm">
                站内可播
              </span>
            ) : null}
          </div>

          {/* Center Play Button */}
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-black/65 text-white shadow-lg backdrop-blur-sm transition-transform duration-200 group-hover:scale-110 group-hover:bg-[#0070f3]">
              <Play className="h-5 w-5 fill-current ml-0.5" />
            </span>
          </div>

          {/* Bottom-left views & Bottom-right duration */}
          <div className="absolute inset-x-2.5 bottom-2 flex items-center justify-between font-mono-tech text-[10.5px] text-white/90">
            <span className="inline-flex items-center gap-1 rounded bg-black/65 px-1.5 py-0.5 backdrop-blur-xs">
              <Flame className="h-3 w-3 text-[#ff7a1a]" />
              {formatCompactCount(item.metrics.primaryValue)} {item.metrics.primaryLabel}
            </span>
            {durationLabel && (
              <span className="rounded bg-black/75 px-1.5 py-0.5 backdrop-blur-xs">
                {durationLabel}
              </span>
            )}
          </div>
        </div>

        {/* Content Area */}
        <div className="p-4">
          {/* Author + Time */}
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-semibold text-[var(--ink-primary)] truncate">
                {item.author.name}
              </span>
              {item.kolMeta?.role && (
                <span className="hidden sm:inline text-[var(--ink-muted)] truncate">
                  · {item.kolMeta.role}
                </span>
              )}
            </div>
            <span className="shrink-0 font-mono-tech text-[10.5px] text-[var(--ink-muted)]">
              {formatRelativeTime(item.publishedAt)}
            </span>
          </div>

          {/* Chinese Title */}
          <h3 className="mt-2 text-sm sm:text-[15px] font-bold leading-snug text-[var(--ink-primary)] group-hover:text-[#0070f3] transition-colors line-clamp-2">
            {item.titleZh}
          </h3>

          {/* Attractive Hook */}
          {item.attractiveHook && (
            <p className="mt-2 rounded-lg border border-[#0070f3]/20 bg-[#0070f3]/[0.05] px-2.5 py-1.5 text-[11.5px] leading-relaxed text-[var(--ink-primary)] line-clamp-2">
              <span className="font-semibold text-[#0070f3]">看点：</span>
              {item.attractiveHook}
            </p>
          )}

          {/* Primary Use Case */}
          {item.useCases && item.useCases[0] && (
            <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--ink-secondary)]">
              <Target className="h-3 w-3 shrink-0 text-[#29bc9b]" />
              <span className="truncate">{item.useCases[0]}</span>
            </div>
          )}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between gap-2 border-t border-[var(--hairline)] px-4 py-2.5 bg-[var(--bg-subtle)]/35">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPlayVideo(item);
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)] hover:text-[#0070f3] cursor-pointer"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          {item.media?.embedUrl ? '站内播放' : '查看详情'}
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemixItem(item);
            }}
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--hairline)] bg-[var(--bg-surface)] px-2 text-[11px] font-medium text-[var(--ink-secondary)] hover:border-[#ff0080]/50 hover:text-[#ff0080] cursor-pointer"
            title="将此视频核心观点一键二创为小红书/抖音文案"
          >
            <Wand2 className="h-3 w-3" />
            二创
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleBookmark(item);
            }}
            aria-label={bookmarked ? '取消收藏视频' : '收藏视频'}
            className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border bg-[var(--bg-surface)] cursor-pointer ${
              bookmarked
                ? 'border-[#0070f3]/45 text-[#0070f3]'
                : 'border-[var(--hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {bookmarked ? (
              <BookmarkCheck className="h-3.5 w-3.5" />
            ) : (
              <Bookmark className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>
    </article>
  );
}

export function VideoRadarSection({
  items,
  youtubeStatus,
  bilibiliStatus,
  isBookmarked,
  onToggleBookmark,
  onPlayVideo,
  onRemixItem,
}: VideoRadarSectionProps) {
  const [topicFilter, setTopicFilter] = useState<TopicFilter>('all');
  const [platformFilter, setPlatformFilter] = useState<VideoPlatformFilter>('all');
  const [expanded, setExpanded] = useState(false);

  const videoEntries = useMemo(() => {
    return items
      .filter(
        (i) =>
          i.media?.type === 'video' ||
          i.platform === 'youtube' ||
          i.platform === 'bilibili'
      )
      .map((item) => ({ item, topic: resolveTopic(item) }))
      .sort((a, b) => {
        // Prioritize real live videos first, then career-hiring & ai-trends freshness + hotScore
        const liveDiff = Number(a.item.isDemo) - Number(b.item.isDemo);
        if (liveDiff !== 0) return liveDiff;
        const scoreA =
          a.item.normalizedHotScore * 0.6 +
          a.item.viralScore * 0.4 +
          (a.topic === 'career-hiring' ? 12 : a.topic === 'ai-trends' ? 6 : 0);
        const scoreB =
          b.item.normalizedHotScore * 0.6 +
          b.item.viralScore * 0.4 +
          (b.topic === 'career-hiring' ? 12 : b.topic === 'ai-trends' ? 6 : 0);
        return scoreB - scoreA;
      });
  }, [items]);

  const counts = useMemo(() => {
    const byTopic: Record<TopicFilter, number> = {
      all: videoEntries.length,
      'career-hiring': 0,
      'ai-trends': 0,
      'kol-talk': 0,
    };
    const byPlatform: Record<VideoPlatformFilter, number> = {
      all: videoEntries.length,
      youtube: 0,
      bilibili: 0,
      douyin: 0,
    };
    for (const { item, topic } of videoEntries) {
      if (topic === 'career-hiring') byTopic['career-hiring'] += 1;
      else if (topic === 'ai-trends') byTopic['ai-trends'] += 1;
      else if (topic === 'kol-talk') byTopic['kol-talk'] += 1;

      if (item.platform === 'youtube') byPlatform.youtube += 1;
      else if (item.platform === 'bilibili') byPlatform.bilibili += 1;
      else if (item.platform === 'douyin') byPlatform.douyin += 1;
    }
    return { byTopic, byPlatform };
  }, [videoEntries]);

  const filtered = useMemo(() => {
    return videoEntries.filter(({ item, topic }) => {
      if (topicFilter !== 'all' && topic !== topicFilter) return false;
      if (platformFilter !== 'all' && item.platform !== platformFilter) return false;
      return true;
    });
  }, [videoEntries, topicFilter, platformFilter]);

  if (videoEntries.length === 0) return null;

  const visibleList = expanded ? filtered : filtered.slice(0, 6);

  const topicTabs: Array<{
    id: TopicFilter;
    label: string;
    icon: typeof Video;
    count: number;
  }> = [
    { id: 'all', label: '全部视频', icon: Video, count: counts.byTopic.all },
    {
      id: 'career-hiring',
      label: 'AI 招聘与职场',
      icon: Briefcase,
      count: counts.byTopic['career-hiring'],
    },
    {
      id: 'ai-trends',
      label: 'AI 趋势洞察',
      icon: TrendingUp,
      count: counts.byTopic['ai-trends'],
    },
    { id: 'kol-talk', label: '大V重磅发言', icon: Mic, count: counts.byTopic['kol-talk'] },
  ];

  const platformTabs: Array<{ id: VideoPlatformFilter; label: string; count: number; accent: string }> =
    [
      { id: 'all', label: '全视频源', count: counts.byPlatform.all, accent: '#171717' },
      {
        id: 'youtube',
        label: 'YouTube',
        count: counts.byPlatform.youtube,
        accent: PLATFORM_META['youtube' as PlatformId].accentHex,
      },
      {
        id: 'bilibili',
        label: 'B站',
        count: counts.byPlatform.bilibili,
        accent: PLATFORM_META['bilibili' as PlatformId].accentHex,
      },
      {
        id: 'douyin',
        label: '抖音',
        count: counts.byPlatform.douyin,
        accent: PLATFORM_META['douyin' as PlatformId].accentHex,
      },
    ];

  return (
    <section
      id="section-video-radar"
      className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-10 scroll-mt-20"
    >
      {/* Header Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0070f3]">
            03 / VIDEO RADAR · 大V发言 · AI 趋势 &amp; 招聘
          </span>
          <h2 className="mt-0.5 text-lg sm:text-xl font-bold tracking-tight text-[var(--ink-primary)]">
            海内外大V发言视频 · AI 趋势与招聘直击
          </h2>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            零 Key 直连 YouTube 13 位全球 AI 掌门人与播客官频 + B站科技/知识热榜 + 抖音短视频，点击卡片即可站内播放或一键二创
          </p>
        </div>

        {/* Live Connector Telemetry Pills */}
        <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[11px]">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[var(--ink-secondary)]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                youtubeStatus?.status === 'ok' || youtubeStatus?.status === 'partial'
                  ? 'bg-[#29bc9b]'
                  : 'bg-amber-500'
              }`}
            />
            YouTube {counts.byPlatform.youtube}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[var(--ink-secondary)]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                bilibiliStatus?.status === 'ok' || bilibiliStatus?.status === 'partial'
                  ? 'bg-[#29bc9b]'
                  : 'bg-amber-500'
              }`}
            />
            B站 {counts.byPlatform.bilibili}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[var(--ink-secondary)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#00E5D1]" />
            抖音 {counts.byPlatform.douyin}
          </span>
        </div>
      </div>

      {/* Filter Bar: Topic Pills + Platform Pills */}
      <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        {/* Topic Filter Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {topicTabs.map((tab) => {
            const active = topicFilter === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setTopicFilter(tab.id);
                  setExpanded(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                  active
                    ? 'border-[#171717] bg-[#171717] text-white dark:border-[#ededed] dark:bg-[#ededed] dark:text-black'
                    : 'border-[var(--hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
                <span
                  className={`font-mono-tech text-[10.5px] ${
                    active ? 'opacity-80' : 'text-[var(--ink-muted)]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Platform Filter Pills */}
        <div className="flex items-center gap-1 rounded-xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-1 self-start sm:self-auto">
          {platformTabs.map((pt) => {
            const active = platformFilter === pt.id;
            return (
              <button
                key={pt.id}
                type="button"
                onClick={() => {
                  setPlatformFilter(pt.id);
                  setExpanded(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                  active
                    ? 'bg-[#171717] text-white dark:bg-[#ededed] dark:text-black'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {pt.id !== 'all' && (
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: pt.accent }}
                  />
                )}
                {pt.label}
                <span className="font-mono-tech text-[10px] opacity-75">{pt.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Video Cards Grid */}
      {filtered.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-[var(--hairline-strong)] bg-[var(--bg-surface)] py-12 text-center">
          <p className="text-sm font-medium text-[var(--ink-primary)]">
            当前筛选条件下暂无视频
          </p>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            尝试切换回「全部视频」或「全视频源」查看全部大V发言与 AI 趋势视频
          </p>
        </div>
      ) : (
        <>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleList.map(({ item, topic }) => (
              <VideoCard
                key={item.id}
                item={item}
                topic={topic}
                bookmarked={isBookmarked(item.id)}
                onToggleBookmark={onToggleBookmark}
                onPlayVideo={onPlayVideo}
                onRemixItem={onRemixItem}
              />
            ))}
          </div>

          {filtered.length > 6 && (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                {expanded ? (
                  <>
                    收起视频列表
                    <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    展开全部 {filtered.length} 条大V与趋势视频
                    <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
