import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  ArrowDownRight,
  ChevronDown,
  ChevronUp,
  Cpu,
  Flame,
  Layers,
  Play,
  Radio,
  Zap,
} from 'lucide-react';
import type { DailySnapshot } from '@shared/schema';
import { formatCompactCount } from '@/utils/format';
import { TypedTicker } from './TypedTicker';

interface VercelHeroAnimatedProps {
  snapshot: DailySnapshot;
  focusMode: boolean;
  onJumpToSection: (sectionId: string) => void;
  onOpenPersonalPage: () => void;
}

export function VercelHeroAnimated({
  snapshot,
  focusMode,
  onJumpToSection,
  onOpenPersonalPage,
}: VercelHeroAnimatedProps) {
  const [briefingOpen, setBriefingOpen] = useState(true);
  const heroRef = useRef<HTMLElement>(null);
  const xCountRef = useRef<HTMLSpanElement>(null);
  const redditCountRef = useRef<HTMLSpanElement>(null);
  const topVelRef = useRef<HTMLSpanElement>(null);
  const kolCountRef = useRef<HTMLSpanElement>(null);

  const xCount = snapshot.items.filter((i) => i.platform === 'x').length;
  const redditCount = snapshot.items.filter((i) => i.platform === 'reddit').length;
  const videoCount = snapshot.items.filter(
    (i) => i.media?.type === 'video' || i.platform === 'youtube' || i.platform === 'bilibili'
  ).length;
  const topVelocityRepo = snapshot.githubRankings?.hourlyVelocityTop50[0];
  const topVelocityVal = topVelocityRepo?.starsPerHour ?? 0;
  const top100Count = snapshot.githubRankings?.top100.length ?? 0;

  const tickerStrings = [
    `每 6 小时自动同步（02/08/14/20 点）：X (${xCount} 帖) · Reddit (${redditCount} 篇) · 大V视频 (${videoCount} 部) · GitHub 增速 Top 50`,
    ...(topVelocityRepo
      ? [
          `过去 1 小时 GitHub 增速榜首：${topVelocityRepo.fullName} (+${topVelocityRepo.starsPerHour} ★/hr)`,
        ]
      : []),
    ...snapshot.digest.highlights.slice(0, 2).map((h) => `精选焦点：${h.title}`),
  ];

  // Build Live Marquee items from fastest hourly GitHub movers + freshest X/Reddit/Video items
  const marqueeEntries = [
    ...(snapshot.githubRankings?.hourlyVelocityTop50.slice(0, 6).map((r) => ({
      tag: 'GH 1H',
      accent: '#0070f3',
      text: `#${String(r.rank).padStart(2, '0')} ${r.fullName}`,
      metric: `+${r.starsPerHour} ★/hr`,
      url: r.url,
    })) ?? []),
    ...snapshot.items
      .filter((i) => i.platform === 'youtube' || i.platform === 'bilibili')
      .slice(0, 4)
      .map((i) => ({
        tag: i.platform === 'youtube' ? 'YT VIDEO' : 'B站视频',
        accent: i.platform === 'youtube' ? '#ff0033' : '#00a1d6',
        text: i.titleZh.slice(0, 46),
        metric: `${formatCompactCount(i.metrics.primaryValue)} ${i.metrics.primaryLabel}`,
        url: i.url,
      })),
    ...snapshot.items
      .filter((i) => i.platform === 'x' || i.platform === 'reddit')
      .slice(0, 5)
      .map((i) => ({
        tag: i.platform === 'x' ? 'X 1H' : i.subreddit || 'REDDIT',
        accent: i.platform === 'x' ? '#171717' : '#ff4500',
        text: i.titleZh.slice(0, 48),
        metric: `${formatCompactCount(i.metrics.primaryValue)} ${i.metrics.primaryLabel}`,
        url: i.url,
      })),
  ];

  useEffect(() => {
    if (!heroRef.current) return;
    const ctx = gsap.context(() => {
      if (focusMode) {
        gsap.set('.v-hero-stagger', { clearProps: 'transform,opacity' });
        if (xCountRef.current) xCountRef.current.textContent = String(xCount);
        if (redditCountRef.current) redditCountRef.current.textContent = String(redditCount);
        if (topVelRef.current) topVelRef.current.textContent = `+${Math.round(topVelocityVal)}`;
        if (kolCountRef.current) kolCountRef.current.textContent = String(videoCount);
        return;
      }

      gsap.fromTo(
        '.v-hero-stagger',
        { y: 18, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.65,
          stagger: 0.06,
          ease: 'power3.out',
          overwrite: 'auto',
          clearProps: 'transform,opacity',
        }
      );

      const counters = { x: 0, reddit: 0, vel: 0, kol: 0 };
      gsap.to(counters, {
        x: xCount,
        reddit: redditCount,
        vel: topVelocityVal,
        kol: videoCount,
        duration: 1.1,
        ease: 'power2.out',
        onUpdate: () => {
          if (xCountRef.current) xCountRef.current.textContent = String(Math.round(counters.x));
          if (redditCountRef.current)
            redditCountRef.current.textContent = String(Math.round(counters.reddit));
          if (topVelRef.current)
            topVelRef.current.textContent = `+${Math.round(counters.vel)}`;
          if (kolCountRef.current)
            kolCountRef.current.textContent = String(Math.round(counters.kol));
        },
      });
    }, heroRef);

    return () => ctx.revert();
  }, [snapshot.generatedAt, xCount, redditCount, topVelocityVal, videoCount, focusMode]);

  return (
    <section
      ref={heroRef}
      className="relative overflow-hidden border-b border-[var(--hairline)] bg-[var(--bg-canvas)]"
    >
      {/* Architectural 40px Swiss Grid + Animated Fiber-Optic Grid Beams */}
      <div className="pointer-events-none absolute inset-0 vercel-grid-bg">
        {!focusMode && (
          <>
            {/* Horizontal traveling light beams aligned on 40px grid lines */}
            <div
              className="animate-grid-beam-x absolute left-0 top-[80px] h-[1px] w-72"
              style={{
                background:
                  'linear-gradient(90deg, transparent, #007cf0, #00dfd8, transparent)',
              }}
            />
            <div
              className="animate-grid-beam-x absolute left-0 top-[240px] h-[1px] w-96"
              style={{
                animationDelay: '2.4s',
                background:
                  'linear-gradient(90deg, transparent, #7928ca, #ff0080, transparent)',
              }}
            />
            {/* Vertical traveling light beams aligned on 40px grid lines */}
            <div
              className="animate-grid-beam-y absolute left-[20%] top-0 h-56 w-[1px]"
              style={{
                animationDelay: '1.1s',
                background:
                  'linear-gradient(180deg, transparent, #00dfd8, #007cf0, transparent)',
              }}
            />
            <div
              className="animate-grid-beam-y absolute right-[24%] top-0 h-64 w-[1px]"
              style={{
                animationDelay: '3.6s',
                background:
                  'linear-gradient(180deg, transparent, #ff0080, #7928ca, transparent)',
              }}
            />
          </>
        )}
        {/* Subtle bottom fade into clean surface */}
        <div
          className="absolute inset-x-0 bottom-0 h-28"
          style={{
            background:
              'linear-gradient(180deg, transparent 0%, var(--bg-canvas) 100%)',
          }}
        />
      </div>

      {/* Main Hero Container */}
      <div className="relative z-10 mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8 lg:py-14">
        {/* Corner Architectural Crosshairs (+) */}
        <span
          aria-hidden
          className="pointer-events-none hidden lg:block absolute left-6 top-5 font-mono-tech text-xs text-[var(--ink-muted)] opacity-50"
        >
          +
        </span>
        <span
          aria-hidden
          className="pointer-events-none hidden lg:block absolute right-6 top-5 font-mono-tech text-xs text-[var(--ink-muted)] opacity-50"
        >
          +
        </span>

        <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
          {/* Left 7 Cols: Stark Swiss Display Typography + Typed Telemetry + Briefing */}
          <div className="lg:col-span-7">
            <div className="v-hero-stagger flex flex-wrap items-center gap-2">
              <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-semibold text-[var(--ink-primary)]">
                <span className="h-2 w-2 rounded-full bg-[#29bc9b]" />
                LIVE · 6H SYNC · {snapshot.date}
              </span>
              <span className="font-mono-tech inline-flex items-center gap-1.5 rounded-full border border-[var(--hairline)] bg-[var(--bg-subtle)] px-3 py-1 text-[11px] text-[var(--ink-secondary)]">
                <Cpu className="h-3 w-3" />
                {snapshot.aiMode === 'llm'
                  ? `LLM 摘要 (${snapshot.llmModel ?? 'OpenAI'})`
                  : '高速规则引擎（可配 LLM_API_KEY）'}
              </span>
            </div>

            <h1 className="v-hero-stagger mt-5 font-editorial text-3xl sm:text-5xl font-extrabold leading-[1.08] text-[var(--ink-primary)]">
              全网 AI 信号、大V视频与{' '}
              <span className="bg-gradient-to-r from-[#007cf0] via-[#7928ca] to-[#ff0080] bg-clip-text text-transparent">
                GitHub 增速雷达
              </span>
            </h1>

            <p className="v-hero-stagger mt-3.5 text-sm sm:text-base leading-relaxed text-[var(--ink-secondary)] max-w-2xl">
              每 6 小时云端自动聚合 <strong>X (Twitter)</strong> 与 <strong>Reddit</strong> AI 新帖、<strong>GitHub 星标 Top {top100Count || 100}</strong> 与 <strong>增速最快 Top 50</strong>，以及 <strong>YouTube / B站 / 抖音</strong> 顶级科技大V发言、AI 趋势与招聘视频。
            </p>

            {/* Typed.js Real-time Telemetry Strip */}
            <div className="v-hero-stagger mt-4 flex items-center gap-2 rounded-xl border border-[var(--hairline)] bg-[var(--bg-subtle)]/90 px-3.5 py-2.5 font-mono-tech text-xs text-[var(--ink-secondary)]">
              <Radio className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              <div className="min-w-0 truncate">
                <TypedTicker strings={tickerStrings} disabled={focusMode} />
              </div>
            </div>

            {/* Quick Section Jump Pills */}
            <div className="v-hero-stagger mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onJumpToSection('section-github-rankings')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--ink-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--bg-canvas)] hover:opacity-90 cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5" />
                看 GitHub 1h 增速 Top 50
              </button>
              <button
                type="button"
                onClick={() => onJumpToSection('section-video-radar')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#ff0033]/35 bg-[#ff0033]/8 px-3.5 py-2 text-xs font-semibold text-[#ff0033] hover:bg-[#ff0033]/14 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                大V发言 &amp; 招聘视频 ({videoCount})
              </button>
              <button
                type="button"
                onClick={() => onJumpToSection('section-hourly-streams')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                X &amp; Reddit 新帖
                <ArrowDownRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onOpenPersonalPage}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#0070f3]/35 bg-[#0070f3]/8 px-3.5 py-2 text-xs font-semibold text-[#0070f3] hover:bg-[#0070f3]/15 cursor-pointer"
              >
                个人空间（待办）→
              </button>
            </div>
          </div>

          {/* Right 5 Cols: Animated Signal Flow Architecture SVG + Border-Beam KPI Matrix */}
          <div className="v-hero-stagger lg:col-span-5 space-y-3.5">
            {/* Animated Signal Flow Hub (Signature Magic UI / Vercel AnimatedBeam) */}
            <div className="relative rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)]/95 p-4 shadow-sm">
              <div className="mb-2 flex items-center justify-between font-mono-tech text-[10.5px] uppercase tracking-wider text-[var(--ink-muted)]">
                <span>6H INGESTION TOPOLOGY</span>
                <span className="text-[#29bc9b]">● 6H CYCLE · 4×/DAY</span>
              </div>

              <div className="relative h-[126px] w-full">
                <svg
                  viewBox="0 0 420 126"
                  className="h-full w-full overflow-visible"
                  fill="none"
                  aria-label="每小时多平台信号汇聚拓扑图"
                >
                  <defs>
                    <linearGradient id="beam-x" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#007cf0" stopOpacity="0.1" />
                      <stop offset="50%" stopColor="#007cf0" />
                      <stop offset="100%" stopColor="#00dfd8" />
                    </linearGradient>
                    <linearGradient id="beam-rd" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#ff4500" stopOpacity="0.1" />
                      <stop offset="50%" stopColor="#ff4500" />
                      <stop offset="100%" stopColor="#ff0080" />
                    </linearGradient>
                    <linearGradient id="beam-gh" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#7928ca" stopOpacity="0.1" />
                      <stop offset="50%" stopColor="#7928ca" />
                      <stop offset="100%" stopColor="#007cf0" />
                    </linearGradient>
                    <linearGradient id="beam-kol" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#29bc9b" stopOpacity="0.1" />
                      <stop offset="50%" stopColor="#29bc9b" />
                      <stop offset="100%" stopColor="#007cf0" />
                    </linearGradient>
                  </defs>

                  {/* Static subtle guide curves */}
                  <path d="M 96 20 C 165 20, 170 63, 210 63" stroke="var(--hairline-strong)" strokeWidth="1.2" />
                  <path d="M 96 63 C 155 63, 175 63, 210 63" stroke="var(--hairline-strong)" strokeWidth="1.2" />
                  <path d="M 96 106 C 165 106, 170 63, 210 63" stroke="var(--hairline-strong)" strokeWidth="1.2" />
                  <path d="M 324 63 C 280 63, 265 63, 210 63" stroke="var(--hairline-strong)" strokeWidth="1.2" />

                  {/* Animated luminous beams */}
                  {!focusMode && (
                    <>
                      <path d="M 96 20 C 165 20, 170 63, 210 63" stroke="url(#beam-x)" strokeWidth="2.2" strokeLinecap="round" className="animate-signal-dash" />
                      <path d="M 96 63 C 155 63, 175 63, 210 63" stroke="url(#beam-rd)" strokeWidth="2.2" strokeLinecap="round" className="animate-signal-dash" style={{ animationDelay: '0.6s' }} />
                      <path d="M 96 106 C 165 106, 170 63, 210 63" stroke="url(#beam-gh)" strokeWidth="2.2" strokeLinecap="round" className="animate-signal-dash" style={{ animationDelay: '1.2s' }} />
                      <path d="M 210 63 C 260 63, 285 63, 324 63" stroke="url(#beam-kol)" strokeWidth="2.2" strokeLinecap="round" className="animate-signal-dash" style={{ animationDelay: '1.8s' }} />
                    </>
                  )}
                </svg>

                {/* Left Source Node Pills */}
                <button
                  type="button"
                  onClick={() => onJumpToSection('section-hourly-streams')}
                  className="absolute left-0 top-[6px] inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono-tech text-[11px] font-semibold text-[var(--ink-primary)] shadow-xs hover:border-[#0070f3] transition cursor-pointer"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#0070f3]" />
                  X · 1h
                </button>
                <button
                  type="button"
                  onClick={() => onJumpToSection('section-hourly-streams')}
                  className="absolute left-0 top-[49px] inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono-tech text-[11px] font-semibold text-[var(--ink-primary)] shadow-xs hover:border-[#ff4500] transition cursor-pointer"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#ff4500]" />
                  Reddit · 1h
                </button>
                <button
                  type="button"
                  onClick={() => onJumpToSection('section-github-rankings')}
                  className="absolute left-0 top-[92px] inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono-tech text-[11px] font-semibold text-[var(--ink-primary)] shadow-xs hover:border-[#7928ca] transition cursor-pointer"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#7928ca]" />
                  GitHub 50
                </button>

                {/* Center Vercel Triangle Pulse Engine */}
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--ink-primary)] bg-[var(--ink-primary)] text-[var(--bg-canvas)] shadow-lg">
                  <span className="text-lg leading-none">▲</span>
                </div>

                {/* Right Output Node */}
                <button
                  type="button"
                  onClick={onOpenPersonalPage}
                  className="absolute right-0 top-[46px] inline-flex items-center gap-1.5 rounded-lg border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono-tech text-[11px] font-semibold text-[var(--ink-primary)] shadow-xs hover:border-[#29bc9b] cursor-pointer"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#29bc9b]" />
                  个人空间
                </button>
              </div>
            </div>

            {/* 4-Cell KPI Matrix with Rotating Border Beam on Featured Velocity Card */}
            <div className="grid grid-cols-2 gap-2.5">
              {/* Featured Border-Beam Card: GitHub 1h Top Velocity */}
              <div
                onClick={() => onJumpToSection('section-github-rankings')}
                className={`${
                  focusMode
                    ? 'border border-[var(--hairline-strong)]'
                    : 'border-beam-card p-[1.5px]'
                } rounded-xl cursor-pointer transition-transform hover:-translate-y-0.5`}
              >
                <div className="border-beam-inner rounded-[10.5px] p-3.5">
                  <div className="flex items-center justify-between font-mono-tech text-[10px] uppercase text-[var(--ink-muted)]">
                    <span>GH 1h 榜首增速</span>
                    <Flame className="h-3.5 w-3.5 text-[#0070f3]" />
                  </div>
                  <div className="mt-1 font-mono-tech text-2xl font-extrabold text-[#0070f3]">
                    <span ref={topVelRef}>+{Math.round(topVelocityVal)}</span>
                    <span className="ml-1 text-xs font-medium text-[var(--ink-muted)]">★/hr</span>
                  </div>
                </div>
              </div>

              <div
                onClick={() => onJumpToSection('section-hourly-streams')}
                className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-3.5 hover:border-[var(--hairline-strong)] transition-transform hover:-translate-y-0.5 cursor-pointer"
              >
                <div className="font-mono-tech text-[10px] uppercase text-[var(--ink-muted)]">
                  X (Twitter) AI 帖
                </div>
                <div className="mt-1 font-mono-tech text-2xl font-extrabold text-[var(--ink-primary)]">
                  <span ref={xCountRef}>{xCount}</span>
                  <span className="ml-1 text-xs font-normal text-[var(--ink-muted)]">条</span>
                </div>
              </div>

              <div
                onClick={() => onJumpToSection('section-hourly-streams')}
                className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-3.5 hover:border-[var(--hairline-strong)] transition-transform hover:-translate-y-0.5 cursor-pointer"
              >
                <div className="font-mono-tech text-[10px] uppercase text-[var(--ink-muted)]">
                  Reddit AI 新文章
                </div>
                <div className="mt-1 font-mono-tech text-2xl font-extrabold text-[var(--ink-primary)]">
                  <span ref={redditCountRef}>{redditCount}</span>
                  <span className="ml-1 text-xs font-normal text-[var(--ink-muted)]">篇</span>
                </div>
              </div>

              <div
                onClick={() => onJumpToSection('section-video-radar')}
                className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-3.5 hover:border-[var(--hairline-strong)] transition-transform hover:-translate-y-0.5 cursor-pointer"
              >
                <div className="font-mono-tech text-[10px] uppercase text-[var(--ink-muted)]">
                  大V发言 &amp; 趋势视频
                </div>
                <div className="mt-1 font-mono-tech text-2xl font-extrabold text-[var(--ink-primary)]">
                  <span ref={kolCountRef}>{videoCount}</span>
                  <span className="ml-1 text-xs font-normal text-[var(--ink-muted)]">部</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Collapsible Executive Briefing Bar */}
        <div className="v-hero-stagger mt-7 rounded-xl border border-[var(--hairline)] bg-[var(--bg-surface)]">
          <button
            type="button"
            onClick={() => setBriefingOpen((v) => !v)}
            className="flex w-full items-center justify-between px-4 py-3 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Layers className="h-4 w-4 shrink-0 text-[var(--ink-primary)]" />
              <span className="truncate text-xs sm:text-sm font-semibold text-[var(--ink-primary)]">
                今日 AI 情报简报 · {snapshot.digest.headline}
              </span>
            </div>
            <span className="ml-3 shrink-0 inline-flex items-center gap-1 font-mono-tech text-[11px] text-[var(--ink-muted)]">
              {briefingOpen ? '收起' : '展开'}
              {briefingOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </span>
          </button>
          {briefingOpen && (
            <div className="border-t border-[var(--hairline)] px-4 py-3 text-xs sm:text-sm leading-relaxed text-[var(--ink-secondary)]">
              {snapshot.digest.overview}
            </div>
          )}
        </div>
      </div>

      {/* Seamless Slow Live Signal Marquee Ribbon (125s gentle pace, pauses on hover) */}
      {marqueeEntries.length > 0 && (
        <div className="relative z-10 border-t border-[var(--hairline)] bg-[var(--bg-subtle)] py-2.5 overflow-hidden marquee-fade-mask">
          <div className={focusMode ? 'flex gap-4 overflow-x-auto px-4' : 'animate-marquee gap-4'}>
            {(focusMode ? marqueeEntries : [...marqueeEntries, ...marqueeEntries]).map((m, i) => (
              <a
                key={`${m.text}-${i}`}
                href={m.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[var(--hairline)] bg-[var(--bg-surface)] px-3 py-1 text-xs hover:border-[var(--hairline-strong)]"
              >
                <span
                  className="font-mono-tech text-[10px] font-bold uppercase"
                  style={{ color: m.accent === '#171717' ? 'var(--ink-primary)' : m.accent }}
                >
                  {m.tag}
                </span>
                <span className="max-w-[240px] truncate font-medium text-[var(--ink-primary)]">
                  {m.text}
                </span>
                <span className="font-mono-tech text-[11px] font-semibold text-[#0070f3]">
                  {m.metric}
                </span>
              </a>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
