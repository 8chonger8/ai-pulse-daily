import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ChevronDown, ChevronUp, Cpu, Layers, Radio } from 'lucide-react';
import { PLATFORM_META, type DailySnapshot, type PlatformId } from '@shared/schema';
import { TypedTicker } from './visuals/TypedTicker';

const HeroSignalCanvas3D = lazy(() => import('./visuals/HeroSignalCanvas3D'));

interface DailyDigestBannerProps {
  snapshot: DailySnapshot;
  selectedPlatform: PlatformId | 'all';
  isDark: boolean;
  focusMode: boolean;
}

export function DailyDigestBanner({
  snapshot,
  selectedPlatform,
  isDark,
  focusMode,
}: DailyDigestBannerProps) {
  const [expanded, setExpanded] = useState(true);
  const heroRef = useRef<HTMLElement>(null);
  const itemCountRef = useRef<HTMLSpanElement>(null);
  const platformCountRef = useRef<HTMLSpanElement>(null);
  const topScoreRef = useRef<HTMLSpanElement>(null);

  const activePlatformCount = new Set(snapshot.items.map((i) => i.platform)).size;
  const maxAiScore = snapshot.items.reduce((acc, cur) => Math.max(acc, cur.aiScore), 0);
  const accentHex =
    selectedPlatform === 'all' ? '#FF4D2E' : PLATFORM_META[selectedPlatform].accentHex;

  const tickerStrings = [
    `今日已自动汇聚 ${snapshot.items.length} 条高信噪比 AI / 大模型 / Agent 动态`,
    ...snapshot.digest.highlights.slice(0, 3).map((h) => `焦点：${h.title}`),
  ];

  useEffect(() => {
    if (!heroRef.current) return;

    const ctx = gsap.context(() => {
      if (focusMode) {
        gsap.set('.hero-stagger', { clearProps: 'transform,opacity' });
        if (itemCountRef.current) itemCountRef.current.textContent = String(snapshot.items.length);
        if (platformCountRef.current) platformCountRef.current.textContent = String(activePlatformCount);
        if (topScoreRef.current) topScoreRef.current.textContent = maxAiScore.toFixed(1);
        return;
      }

      gsap.fromTo(
        '.hero-stagger',
        { y: 18, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.7,
          stagger: 0.07,
          ease: 'power3.out',
          overwrite: 'auto',
          clearProps: 'transform,opacity',
        }
      );

      const counterState = { items: 0, platforms: 0, score: 0 };
      gsap.to(counterState, {
        items: snapshot.items.length,
        platforms: activePlatformCount,
        score: maxAiScore,
        duration: 1.05,
        ease: 'power2.out',
        onUpdate: () => {
          if (itemCountRef.current) {
            itemCountRef.current.textContent = String(Math.round(counterState.items));
          }
          if (platformCountRef.current) {
            platformCountRef.current.textContent = String(Math.round(counterState.platforms));
          }
          if (topScoreRef.current) {
            topScoreRef.current.textContent = counterState.score.toFixed(1);
          }
        },
      });
    }, heroRef);

    return () => ctx.revert();
  }, [snapshot.date, snapshot.items.length, activePlatformCount, maxAiScore, focusMode]);

  return (
    <section
      ref={heroRef}
      className="relative overflow-hidden border-b border-[var(--hairline)]"
    >
      {/* 3D Interactive Signal Field Background */}
      {!focusMode && (
        <Suspense fallback={null}>
          <HeroSignalCanvas3D accentHex={accentHex} isDark={isDark} />
        </Suspense>
      )}

      <div className="relative z-10 mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8 lg:py-16">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          {/* Editorial Masthead Left */}
          <div className="lg:col-span-8">
            <div className="hero-stagger flex flex-wrap items-center gap-2.5">
              <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-3 py-1 text-[11px] font-medium text-[var(--accent)]">
                <Radio className="h-3 w-3" />
                ISSUE {snapshot.date}
              </span>
              <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--bg-surface)]/80 px-3 py-1 text-[11px] text-[var(--ink-secondary)]">
                <Cpu className="h-3 w-3" />
                {snapshot.aiMode === 'llm'
                  ? `AI 精炼 (${snapshot.llmModel ?? 'LLM'})`
                  : '规则引擎模式（配置 LLM_API_KEY 升级 AI 简报）'}
              </span>
            </div>

            <h1 className="hero-stagger mt-5 font-editorial text-4xl sm:text-5xl lg:text-[3.5rem] leading-[1.08] tracking-tight text-[var(--ink-primary)]">
              {snapshot.digest.headline}
            </h1>

            {/* Typed.js Real-time Intelligence Telemetry Line */}
            <div className="hero-stagger mt-4 flex items-center gap-2 font-mono-tech text-xs sm:text-sm text-[var(--ink-secondary)] min-h-[1.5rem]">
              <span className="text-[var(--accent)] shrink-0">&gt;_</span>
              <TypedTicker strings={tickerStrings} disabled={focusMode} />
            </div>
          </div>

          {/* Right Editorial Telemetry Grid */}
          <div className="hero-stagger lg:col-span-4">
            <div className="grid grid-cols-3 divide-x divide-[var(--hairline)] rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)]/85 backdrop-blur-md">
              <div className="p-4">
                <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                  精选情报
                </div>
                <div className="mt-1 font-mono-tech text-2xl font-bold text-[var(--ink-primary)]">
                  <span ref={itemCountRef}>{snapshot.items.length}</span>
                </div>
              </div>
              <div className="p-4">
                <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                  活跃平台
                </div>
                <div className="mt-1 font-mono-tech text-2xl font-bold text-[var(--ink-primary)]">
                  <span ref={platformCountRef}>{activePlatformCount}</span>
                </div>
              </div>
              <div className="p-4">
                <div className="font-mono-tech text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
                  最高评分
                </div>
                <div className="mt-1 font-mono-tech text-2xl font-bold text-[var(--accent)]">
                  <span ref={topScoreRef}>{maxAiScore.toFixed(1)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Collapsible Executive Briefing Strip */}
        <div className="hero-stagger mt-8 rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)]/88 backdrop-blur-md">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex w-full items-center justify-between px-5 py-3.5 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[var(--accent)]" />
              <span className="text-xs sm:text-sm font-semibold text-[var(--ink-primary)]">
                今日 AI 技术简报 · Executive Briefing
              </span>
            </div>
            <span className="inline-flex items-center gap-1 font-mono-tech text-[11px] text-[var(--ink-muted)]">
              {expanded ? '收起' : '展开'}
              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </span>
          </button>

          {expanded && (
            <div className="border-t border-[var(--hairline)] px-5 py-4 text-sm leading-relaxed text-[var(--ink-secondary)]">
              {snapshot.digest.overview}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
