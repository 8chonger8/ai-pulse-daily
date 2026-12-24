import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw, Inbox } from 'lucide-react';
import type { FeedItem, PlatformId, PlatformStatus, TechCategory } from '@shared/schema';
import { useDailyData } from './hooks/useDailyData';
import { useBookmarks } from './hooks/useBookmarks';
import { useDailyTodos } from './hooks/useDailyTodos';
import { useMotionPreference } from './hooks/useMotionPreference';
import { SmoothScrollProvider } from './components/motion/SmoothScrollProvider';
import { Header, type ActivePage } from './components/Header';
import { VercelHeroAnimated } from './components/visuals/VercelHeroAnimated';
import { ContentRemixStudio } from './components/ContentRemixStudio';
import { PersonalWorkspacePage } from './components/PersonalWorkspacePage';
import { GitHubRankingsPanel } from './components/GitHubRankingsPanel';
import { HourlyStreamsPanel } from './components/HourlyStreamsPanel';
import { VideoRadarSection } from './components/VideoRadarSection';
import { VideoPlayerModal } from './components/VideoPlayerModal';
import { KolVoicesSection } from './components/KolVoicesSection';
import { KolDirectoryModal } from './components/KolDirectoryModal';
import { HighlightsSwiper } from './components/HighlightsSwiper';
import { FilterBar, type SortKey } from './components/FilterBar';
import { FeedCard } from './components/FeedCard';
import { ItemDetailDrawer } from './components/ItemDetailDrawer';
import { PlatformSetupGuide } from './components/PlatformSetupGuide';
import { SourceStatusModal } from './components/SourceStatusModal';

const KeywordPhysicsPool = lazy(() => import('./components/KeywordPhysicsPool'));

function getInitialPageFromHash(): ActivePage {
  if (typeof window !== 'undefined') {
    if (window.location.hash === '#personal') return 'personal';
    if (window.location.hash === '#studio') return 'studio';
  }
  return 'radar';
}

export default function App() {
  const { snapshot, archive, selectedDate, loading, error, selectDate, reload } = useDailyData();
  const {
    bookmarks,
    bookmarkCount,
    isBookmarked,
    toggleBookmark,
    removeBookmark,
    markRead,
    isRead,
    exportMarkdown,
  } = useBookmarks();
  const { focusMode, toggleFocusMode } = useMotionPreference();
  const dailyTodos = useDailyTodos();

  const [activePage, setActivePage] = useState<ActivePage>(getInitialPageFromHash);
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformId | 'all'>('all');
  const [selectedCategory, setSelectedCategory] = useState<TechCategory | 'all'>('all');
  const [selectedKeyword, setSelectedKeyword] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('recommended');
  const [onlyBookmarks, setOnlyBookmarks] = useState(false);
  const [onlyKol, setOnlyKol] = useState(false);
  const [inspectedItem, setInspectedItem] = useState<FeedItem | null>(null);
  const [playingVideo, setPlayingVideo] = useState<FeedItem | null>(null);
  const [remixSourceItem, setRemixSourceItem] = useState<FeedItem | null>(null);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [kolModalOpen, setKolModalOpen] = useState(false);

  const handleSwitchPage = useCallback((page: ActivePage) => {
    setActivePage(page);
    if (page === 'studio') {
      // Entering Studio directly from nav starts at Step 1 (target hot-post selection)
      setRemixSourceItem(null);
    }
    if (typeof window !== 'undefined') {
      const nextHash =
        page === 'personal' ? '#personal' : page === 'studio' ? '#studio' : '#radar';
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, '', nextHash);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const handleOpenRemixForItem = useCallback((item: FeedItem) => {
    setRemixSourceItem(item);
    setActivePage('studio');
    if (typeof window !== 'undefined') {
      if (window.location.hash !== '#studio') {
        window.history.replaceState(null, '', '#studio');
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setActivePage(getInitialPageFromHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      localStorage.setItem('ai-pulse-theme-v2', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('ai-pulse-theme-v2', 'light');
    }
  }, [isDark]);

  const itemsById = useMemo(() => {
    const map = new Map<string, FeedItem>();
    for (const it of snapshot?.items ?? []) map.set(it.id, it);
    return map;
  }, [snapshot]);

  const statusByPlatform = useMemo(() => {
    const map = new Map<PlatformId, PlatformStatus>();
    for (const s of snapshot?.platformStatuses ?? []) map.set(s.platform, s);
    return map;
  }, [snapshot]);

  const countsByPlatform = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const it of snapshot?.items ?? []) {
      counts[it.platform] = (counts[it.platform] ?? 0) + 1;
    }
    return counts;
  }, [snapshot]);

  const kolPostCount = useMemo(
    () => (snapshot?.items ?? []).filter((i) => Boolean(i.kolMeta)).length,
    [snapshot]
  );

  const savedBookmarkList = useMemo(
    () => Object.values(bookmarks).sort((a, b) => b.savedAt.localeCompare(a.savedAt)),
    [bookmarks]
  );

  const filteredItems = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    const kw = selectedKeyword?.toLowerCase() ?? null;

    const list = snapshot.items.filter((item) => {
      if (onlyBookmarks && !isBookmarked(item.id)) return false;
      if (onlyKol && !item.kolMeta) return false;
      if (selectedPlatform !== 'all' && item.platform !== selectedPlatform) return false;
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;

      if (kw) {
        const hay = `${item.titleZh} ${item.originalTitle} ${item.summaryZh} ${item.kolMeta?.name ?? ''} ${item.kolMeta?.keyQuote ?? ''} ${item.subreddit ?? ''} ${item.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }

      if (q) {
        const hay = `${item.titleZh} ${item.originalTitle} ${item.summaryZh} ${item.author.name} ${item.kolMeta?.name ?? ''} ${item.kolMeta?.keyQuote ?? ''} ${item.subreddit ?? ''} ${item.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    list.sort((a, b) => {
      if (sortKey === 'aiScore') return b.aiScore - a.aiScore;
      if (sortKey === 'hotScore') return b.normalizedHotScore - a.normalizedHotScore;
      if (sortKey === 'latest') return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
      return (
        b.aiScore * 5 +
        b.normalizedHotScore * 0.55 +
        (b.isLastHour ? 8 : 0) -
        (a.aiScore * 5 + a.normalizedHotScore * 0.55 + (a.isLastHour ? 8 : 0))
      );
    });

    return list;
  }, [
    snapshot,
    onlyBookmarks,
    onlyKol,
    isBookmarked,
    selectedPlatform,
    selectedCategory,
    selectedKeyword,
    searchQuery,
    sortKey,
  ]);

  const handleInspect = (item: FeedItem) => {
    markRead(item.id);
    if (item.media?.type === 'video') {
      setPlayingVideo(item);
      return;
    }
    setInspectedItem(item);
  };

  const handlePlayVideo = (item: FeedItem) => {
    markRead(item.id);
    setPlayingVideo(item);
  };

  const handleJumpToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) el.scrollIntoView({ behavior: focusMode ? 'auto' : 'smooth', block: 'start' });
  };

  const handleExportBookmarks = () => {
    const md = exportMarkdown();
    if (!md) return;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ai-pulse-bookmarks-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activePlatformStatus =
    selectedPlatform !== 'all' ? statusByPlatform.get(selectedPlatform) : undefined;
  const showSetupGuide =
    selectedPlatform !== 'all' &&
    filteredItems.length === 0 &&
    !onlyBookmarks &&
    !searchQuery &&
    activePlatformStatus?.status === 'unconfigured';

  return (
    <SmoothScrollProvider enabled={!focusMode}>
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
        <Header
          activePage={activePage}
          onSwitchPage={handleSwitchPage}
          selectedDate={selectedDate}
          archive={archive}
          onSelectDate={selectDate}
          platformStatuses={snapshot?.platformStatuses ?? []}
          onOpenStatusModal={() => setStatusModalOpen(true)}
          bookmarkCount={bookmarkCount}
          onlyBookmarks={onlyBookmarks}
          onToggleOnlyBookmarks={() => setOnlyBookmarks((v) => !v)}
          todoCompletedCount={dailyTodos.todayCompletedCount}
          todoTotalCount={dailyTodos.todayTotalCount}
          isDark={isDark}
          onToggleTheme={() => setIsDark((v) => !v)}
          focusMode={focusMode}
          onToggleFocusMode={toggleFocusMode}
        />

        {activePage === 'studio' ? (
          <main className="bg-[var(--bg-subtle)]/45 min-h-[calc(100vh-3.75rem)]">
            <ContentRemixStudio
              items={snapshot?.items ?? []}
              dailyViralPick={snapshot?.dailyViralPick}
              customSourceItem={remixSourceItem}
              onSelectSourceItem={setRemixSourceItem}
              onBackToRadar={() => handleSwitchPage('radar')}
            />
          </main>
        ) : activePage === 'personal' ? (
          <main className="bg-[var(--bg-subtle)]/45 min-h-[calc(100vh-3.75rem)]">
            <PersonalWorkspacePage
              today={dailyTodos.today}
              activeDate={dailyTodos.activeDate}
              isToday={dailyTodos.isToday}
              todos={dailyTodos.todos}
              todayCompletedCount={dailyTodos.todayCompletedCount}
              todayTotalCount={dailyTodos.todayTotalCount}
              yesterdayUnfinishedCount={dailyTodos.yesterdayUnfinishedCount}
              recent7Days={dailyTodos.recent7Days}
              allHistoryDays={dailyTodos.allHistoryDays}
              totalHistoricalTodos={dailyTodos.totalHistoricalTodos}
              recoveredFromBackup={dailyTodos.recoveredFromBackup}
              cloudConfig={dailyTodos.cloudConfig}
              cloudState={dailyTodos.cloudState}
              cloudMessage={dailyTodos.cloudMessage}
              bookmarks={savedBookmarkList}
              focusMode={focusMode}
              onSelectTodoDate={dailyTodos.setActiveDate}
              onGoPrevDay={dailyTodos.goPrevDay}
              onGoNextDay={dailyTodos.goNextDay}
              onGoToday={dailyTodos.goToday}
              onAddTodo={dailyTodos.addTodo}
              onToggleTodo={dailyTodos.toggleTodo}
              onUpdateTodoText={dailyTodos.updateTodoText}
              onRemoveTodo={dailyTodos.removeTodo}
              onClearCompleted={dailyTodos.clearCompleted}
              onCarryOverYesterday={dailyTodos.carryOverYesterday}
              onExportTodosJson={dailyTodos.exportTodosJson}
              onImportTodosJson={dailyTodos.importTodosJson}
              onConnectAndSyncCloud={dailyTodos.connectAndSyncCloud}
              onRemoveBookmarkById={removeBookmark}
              onExportBookmarks={handleExportBookmarks}
              onBackToRadar={() => handleSwitchPage('radar')}
            />
          </main>
        ) : loading && !snapshot ? (
          <main className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
            <div className="space-y-4">
              <div className="h-8 w-52 animate-pulse rounded-full bg-[var(--bg-subtle)]" />
              <div className="h-16 w-3/4 animate-pulse rounded-2xl bg-[var(--bg-subtle)]" />
              <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-64 animate-pulse rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)]"
                  />
                ))}
              </div>
            </div>
          </main>
        ) : error && !snapshot ? (
          <main className="mx-auto max-w-xl px-4 py-24 text-center">
            <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-8">
              <h2 className="text-lg font-bold">无法加载实时情报快照</h2>
              <p className="mt-2 text-sm text-[var(--ink-secondary)]">{error}</p>
              <button
                type="button"
                onClick={reload}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[var(--ink-primary)] px-4 py-2 text-xs font-semibold text-[var(--bg-canvas)] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                重新加载
              </button>
            </div>
          </main>
        ) : snapshot ? (
          <main className="pb-24 bg-[var(--bg-subtle)]/45">
            {/* Hero: Vercel Architectural Grid + Animated Beams + Signal Flow + Border Beam KPIs + Slow Calm Marquee */}
            <VercelHeroAnimated
              snapshot={snapshot}
              focusMode={focusMode}
              onJumpToSection={handleJumpToSection}
              onOpenPersonalPage={() => handleSwitchPage('personal')}
            />

            {/* 01: GitHub 过去 1 小时增速 Top 50 & 全站星标 Top 100 */}
            <GitHubRankingsPanel rankings={snapshot.githubRankings} />

            {/* 02: X (Twitter) & Reddit 每小时实时 AI 新帖直击 */}
            <HourlyStreamsPanel
              items={snapshot.items}
              xStatus={statusByPlatform.get('x')}
              redditStatus={statusByPlatform.get('reddit')}
              onInspectItem={handleInspect}
              onRemixItem={handleOpenRemixForItem}
            />

            {/* 03: 海内外科技大V发言视频 · AI 趋势与招聘直击 */}
            <VideoRadarSection
              items={snapshot.items}
              youtubeStatus={statusByPlatform.get('youtube')}
              bilibiliStatus={statusByPlatform.get('bilibili')}
              isBookmarked={isBookmarked}
              onToggleBookmark={toggleBookmark}
              onPlayVideo={handlePlayVideo}
              onRemixItem={handleOpenRemixForItem}
            />

            {/* 04: 国内外科技大V每日言论与帖子 */}
            <KolVoicesSection
              items={snapshot.items}
              kolDirectory={snapshot.kolDirectory ?? []}
              focusMode={focusMode}
              onInspectItem={handleInspect}
              onOpenDirectory={() => setKolModalOpen(true)}
            />

            {/* 05: Swiper 3D Coverflow 跨平台重磅精选 */}
            <HighlightsSwiper
              highlights={snapshot.digest.highlights}
              itemsById={itemsById}
              onInspectItem={handleInspect}
              focusMode={focusMode}
            />

            {/* 06: Matter.js 重力碰撞 AI 热词池 */}
            <Suspense fallback={null}>
              <KeywordPhysicsPool
                keywords={snapshot.digest.emergingKeywords}
                activeKeyword={selectedKeyword}
                onSelectKeyword={setSelectedKeyword}
                isDark={isDark}
                focusMode={focusMode}
              />
            </Suspense>

            {/* 07: 全平台统一筛选栏 */}
            <FilterBar
              selectedPlatform={selectedPlatform}
              onSelectPlatform={(p) => {
                setSelectedPlatform(p);
                setOnlyBookmarks(false);
              }}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              sortKey={sortKey}
              onSortChange={setSortKey}
              countsByPlatform={countsByPlatform}
              totalItems={snapshot.items.length}
              statusByPlatform={statusByPlatform}
              bookmarkCount={bookmarkCount}
              onExportBookmarks={handleExportBookmarks}
              onlyKol={onlyKol}
              onToggleOnlyKol={() => setOnlyKol((v) => !v)}
              kolPostCount={kolPostCount}
            />

            {/* 07 Grid */}
            <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-6">
              <div className="mb-4 flex items-center justify-between text-xs text-[var(--ink-muted)]">
                <div className="font-mono-tech">
                  07 / UNIFIED STREAM · 当前显示{' '}
                  <span className="font-semibold text-[var(--ink-primary)]">
                    {filteredItems.length}
                  </span>{' '}
                  条情报
                  {selectedKeyword ? ` · 筛选词 #${selectedKeyword}` : ''}
                  {onlyKol ? ' · 仅看科技大V' : ''}
                  {onlyBookmarks ? ' · 仅看收藏' : ''}
                </div>
                {(selectedPlatform !== 'all' ||
                  selectedCategory !== 'all' ||
                  selectedKeyword ||
                  searchQuery ||
                  onlyKol ||
                  onlyBookmarks) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPlatform('all');
                      setSelectedCategory('all');
                      setSelectedKeyword(null);
                      setSearchQuery('');
                      setOnlyKol(false);
                      setOnlyBookmarks(false);
                    }}
                    className="text-[#0070f3] hover:underline cursor-pointer"
                  >
                    重置全部筛选
                  </button>
                )}
              </div>

              {showSetupGuide ? (
                <PlatformSetupGuide
                  platform={selectedPlatform}
                  status={activePlatformStatus}
                />
              ) : filteredItems.length === 0 ? (
                <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] py-16 text-center">
                  <Inbox className="mx-auto h-8 w-8 text-[var(--ink-muted)]" />
                  <p className="mt-3 text-sm font-medium text-[var(--ink-primary)]">
                    当前筛选条件下暂无匹配情报
                  </p>
                  <p className="mt-1 text-xs text-[var(--ink-muted)]">
                    尝试清空关键词或切换其他平台频道查看最新 AI 热点
                  </p>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredItems.map((item, idx) => (
                    <FeedCard
                      key={item.id}
                      item={item}
                      index={idx}
                      bookmarked={isBookmarked(item.id)}
                      read={isRead(item.id)}
                      focusMode={focusMode}
                      onToggleBookmark={toggleBookmark}
                      onInspect={handleInspect}
                      onPlayVideo={handlePlayVideo}
                      onRemixItem={handleOpenRemixForItem}
                      onClickTag={(tag) =>
                        setSelectedKeyword((prev) => (prev === tag ? null : tag))
                      }
                    />
                  ))}
                </div>
              )}
            </section>
          </main>
        ) : null}

        {/* Vercel Stark Footer */}
        <footer className="border-t border-[var(--hairline)] bg-[var(--bg-surface)] py-7">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-[var(--ink-muted)] sm:flex-row sm:px-6 lg:px-8">
            <div className="flex items-center gap-2">
              <span className="font-bold text-[var(--ink-primary)]">▲ AI PULSE</span>
              <span>· 基于 Vercel DESIGN.md 规范 · 每 6 小时自动刷新</span>
            </div>
            <div className="font-mono-tech text-[11px]">
              X API v2 · Reddit AI · YouTube &amp; B站大V视频 · GitHub Top 100 &amp; 1h Velocity Top 50
            </div>
          </div>
        </footer>

        <VideoPlayerModal
          item={playingVideo}
          bookmarked={playingVideo ? isBookmarked(playingVideo.id) : false}
          onClose={() => setPlayingVideo(null)}
          onToggleBookmark={toggleBookmark}
          onRemixItem={handleOpenRemixForItem}
        />

        <ItemDetailDrawer
          item={inspectedItem}
          bookmarked={inspectedItem ? isBookmarked(inspectedItem.id) : false}
          onClose={() => setInspectedItem(null)}
          onToggleBookmark={toggleBookmark}
          onRemixItem={handleOpenRemixForItem}
          onClickTag={(tag) => setSelectedKeyword(tag)}
        />

        <SourceStatusModal
          open={statusModalOpen}
          snapshot={snapshot}
          onClose={() => setStatusModalOpen(false)}
        />

        <KolDirectoryModal
          open={kolModalOpen}
          kolDirectory={snapshot?.kolDirectory ?? []}
          onClose={() => setKolModalOpen(false)}
        />
      </div>
    </SmoothScrollProvider>
  );
}
