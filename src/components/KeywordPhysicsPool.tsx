import { useEffect, useRef, useState } from 'react';
import Matter from 'matter-js';
import { RotateCcw, Sparkles, Grid2x2 } from 'lucide-react';

interface KeywordPhysicsPoolProps {
  keywords: string[];
  activeKeyword: string | null;
  onSelectKeyword: (keyword: string | null) => void;
  isDark: boolean;
  focusMode: boolean;
}

interface PillBodyMeta {
  body: Matter.Body;
  keyword: string;
  width: number;
  height: number;
  accentIdx: number;
}

const PILL_ACCENTS_DARK = [
  { bg: '#111111', border: '#2e2e2e', text: '#ededed' },
  { bg: '#0c1524', border: 'rgba(0,112,243,0.45)', text: '#93c5fd' },
  { bg: '#161024', border: 'rgba(121,40,202,0.45)', text: '#d8b4fe' },
  { bg: '#0b1d1a', border: 'rgba(80,227,194,0.4)', text: '#99f6e4' },
  { bg: '#1f0d18', border: 'rgba(255,0,128,0.4)', text: '#fbcfe8' },
];

const PILL_ACCENTS_LIGHT = [
  { bg: '#ffffff', border: '#d4d4d4', text: '#171717' },
  { bg: '#f0f7ff', border: 'rgba(0,112,243,0.35)', text: '#0761d1' },
  { bg: '#f7f2ff', border: 'rgba(121,40,202,0.32)', text: '#4c2889' },
  { bg: '#effcf9', border: 'rgba(41,188,155,0.4)', text: '#0f766e' },
  { bg: '#fff0f7', border: 'rgba(255,0,128,0.3)', text: '#be185d' },
];

export default function KeywordPhysicsPool({
  keywords,
  activeKeyword,
  onSelectKeyword,
  isDark,
  focusMode,
}: KeywordPhysicsPoolProps) {
  const [usePhysics, setUsePhysics] = useState(!focusMode);
  const [dropSeed, setDropSeed] = useState(0);
  const [arenaWidth, setArenaWidth] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const activeRef = useRef(activeKeyword);
  const darkRef = useRef(isDark);
  const onSelectRef = useRef(onSelectKeyword);
  activeRef.current = activeKeyword;
  darkRef.current = isDark;
  onSelectRef.current = onSelectKeyword;

  useEffect(() => {
    setUsePhysics(!focusMode);
  }, [focusMode]);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let lastMeasured = Math.round(el.clientWidth);
    let timer: ReturnType<typeof setTimeout> | null = null;
    const ro = new ResizeObserver((entries) => {
      const nextW = Math.round(entries[0]?.contentRect.width ?? el.clientWidth);
      if (nextW < 100 || Math.abs(nextW - lastMeasured) <= 18) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        lastMeasured = nextW;
        setArenaWidth(nextW);
      }, 120);
    });
    ro.observe(el);
    return () => {
      if (timer) clearTimeout(timer);
      ro.disconnect();
    };
  }, [usePhysics, focusMode]);

  useEffect(() => {
    if (!usePhysics || focusMode) return;
    const container = wrapRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas || keywords.length === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = Math.max(280, Math.round(container.clientWidth));
    const height = 228;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const engine = Matter.Engine.create({
      gravity: { x: 0, y: 1.15, scale: 0.001 },
    });

    const wallThick = 48;
    const walls = [
      // Bottom floor
      Matter.Bodies.rectangle(width / 2, height + wallThick / 2 - 2, width + 80, wallThick, {
        isStatic: true,
        restitution: 0.42,
      }),
      // Top ceiling so thrown pills never leave the arena
      Matter.Bodies.rectangle(width / 2, -wallThick / 2, width + 80, wallThick, {
        isStatic: true,
      }),
      // Left wall
      Matter.Bodies.rectangle(-wallThick / 2, height / 2, wallThick, height + 120, {
        isStatic: true,
      }),
      // Right wall
      Matter.Bodies.rectangle(width + wallThick / 2, height / 2, wallThick, height + 120, {
        isStatic: true,
      }),
    ];
    Matter.Composite.add(engine.world, walls);

    // Measure text and spawn chamfered pills cleanly inside the visible arena
    ctx.font = '600 12.5px "JetBrains Mono", "Noto Sans SC", sans-serif';
    const isNarrow = width < 520;
    const maxPills = isNarrow ? 9 : 14;
    const cols = Math.max(2, Math.floor((width - 28) / (isNarrow ? 116 : 148)));

    const pills: PillBodyMeta[] = keywords.slice(0, maxPills).map((kw, idx) => {
      const label = `# ${kw}`;
      const textW = ctx.measureText(label).width;
      const pillW = Math.min(width - 32, Math.max(76, Math.ceil(textW + 26)));
      const pillH = isNarrow ? 30 : 34;

      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cellW = (width - 24) / cols;
      const jitter = (((idx * 37 + dropSeed * 29) % 21) - 10);
      const rawX = 12 + cellW * (col + 0.5) + jitter;
      const minX = pillW / 2 + 8;
      const maxX = Math.max(minX, width - pillW / 2 - 8);
      const x = Math.max(minX, Math.min(maxX, rawX));
      const y = Math.min(height - pillH - 12, 26 + row * (pillH + 10) + (col % 2) * 8);

      const body = Matter.Bodies.rectangle(x, y, pillW, pillH, {
        chamfer: { radius: Math.floor(pillH / 2) - 1 },
        restitution: 0.48,
        friction: 0.25,
        frictionAir: 0.015,
        angle: ((idx % 5) - 2) * 0.08,
      });

      return {
        body,
        keyword: kw,
        width: pillW,
        height: pillH,
        accentIdx: idx % PILL_ACCENTS_DARK.length,
      };
    });

    Matter.Composite.add(
      engine.world,
      pills.map((p) => p.body)
    );

    const mouse = Matter.Mouse.create(canvas);
    mouse.pixelRatio = 1;
    // Prevent Matter.js from hijacking wheel scrolling
    const mouseEl = mouse.element as HTMLElement & {
      removeEventListener: HTMLElement['removeEventListener'];
    };
    const mAny = mouse as unknown as { mousewheel?: EventListener };
    if (mAny.mousewheel) {
      mouseEl.removeEventListener('mousewheel', mAny.mousewheel);
      mouseEl.removeEventListener('DOMMouseScroll', mAny.mousewheel);
      mouseEl.removeEventListener('wheel', mAny.mousewheel);
    }

    const mouseConstraint = Matter.MouseConstraint.create(engine, {
      mouse,
      constraint: {
        stiffness: 0.18,
        render: { visible: false },
      },
    });
    Matter.Composite.add(engine.world, mouseConstraint);

    let pointerStart: { x: number; y: number } | null = null;

    const getLocalPoint = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const handlePointerDown = (e: PointerEvent) => {
      pointerStart = getLocalPoint(e);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (!pointerStart) return;
      const end = getLocalPoint(e);
      const dist = Math.hypot(end.x - pointerStart.x, end.y - pointerStart.y);
      pointerStart = null;
      if (dist > 8) return; // Dragged rather than clicked

      const hitBodies = Matter.Query.point(
        pills.map((p) => p.body),
        end
      );
      if (hitBodies.length > 0) {
        const hitMeta = pills.find((p) => p.body.id === hitBodies[0].id);
        if (hitMeta) {
          onSelectRef.current(
            activeRef.current === hitMeta.keyword ? null : hitMeta.keyword
          );
        }
      }
    };

    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointerup', handlePointerUp);

    let rafId = 0;
    let lastTs = performance.now();

    const drawRoundRect = (
      c: CanvasRenderingContext2D,
      x: number,
      y: number,
      w: number,
      h: number,
      r: number
    ) => {
      c.beginPath();
      c.moveTo(x + r, y);
      c.lineTo(x + w - r, y);
      c.quadraticCurveTo(x + w, y, x + w, y + r);
      c.lineTo(x + w, y + h - r);
      c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      c.lineTo(x + r, y + h);
      c.quadraticCurveTo(x, y + h, x, y + h - r);
      c.lineTo(x, y + r);
      c.quadraticCurveTo(x, y, x + r, y);
      c.closePath();
    };

    const renderFrame = (nowTs: number) => {
      const delta = Math.min(24, Math.max(8, nowTs - lastTs));
      lastTs = nowTs;
      Matter.Engine.update(engine, delta);

      ctx.clearRect(0, 0, width, height);
      const palette = darkRef.current ? PILL_ACCENTS_DARK : PILL_ACCENTS_LIGHT;
      const activeKw = activeRef.current;

      for (const pill of pills) {
        // Keep pills safely bounded inside the visible arena
        if (
          pill.body.position.y > height + 40 ||
          pill.body.position.y < -40 ||
          pill.body.position.x < -40 ||
          pill.body.position.x > width + 40
        ) {
          Matter.Body.setPosition(pill.body, { x: width / 2, y: 40 });
          Matter.Body.setVelocity(pill.body, { x: 0, y: 0 });
        }
        const { x, y } = pill.body.position;
        const angle = pill.body.angle;
        const isActive = activeKw === pill.keyword;
        const theme = palette[pill.accentIdx];

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);

        drawRoundRect(
          ctx,
          -pill.width / 2,
          -pill.height / 2,
          pill.width,
          pill.height,
          pill.height / 2
        );

        ctx.fillStyle = isActive ? '#0070f3' : theme.bg;
        ctx.fill();
        ctx.lineWidth = isActive ? 1.5 : 1;
        ctx.strokeStyle = isActive ? '#3291ff' : theme.border;
        ctx.stroke();

        ctx.fillStyle = isActive ? '#FFFFFF' : theme.text;
        ctx.font = '600 12.5px "JetBrains Mono", "Noto Sans SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`# ${pill.keyword}`, 0, 0.5);
        ctx.restore();
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointerup', handlePointerUp);
      Matter.Mouse.clearSourceEvents(mouse);
      Matter.World.clear(engine.world, false);
      Matter.Engine.clear(engine);
    };
  }, [keywords, usePhysics, focusMode, dropSeed, arenaWidth]);

  if (keywords.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-8">
      <div className="rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--hairline)] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0070f3]">
              06 / SIGNAL GRAVITY
            </span>
            <h2 className="text-sm font-semibold text-[var(--ink-primary)]">
              今日高频 AI 热词
            </h2>
            <span className="hidden sm:inline text-xs text-[var(--ink-muted)]">
              {usePhysics
                ? '可鼠标抓取抛甩 · 单击任意胶囊即刻筛选下方情报'
                : '点击标签快速过滤今日相关技术动态'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {activeKeyword && (
              <button
                type="button"
                onClick={() => onSelectKeyword(null)}
                className="font-mono-tech rounded-full border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] text-[var(--accent)] hover:opacity-85 transition cursor-pointer"
              >
                清除: #{activeKeyword} ×
              </button>
            )}
            {usePhysics && !focusMode && (
              <button
                type="button"
                onClick={() => setDropSeed((s) => s + 1)}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--hairline)] px-2.5 py-1 text-xs text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)] transition cursor-pointer"
                title="重新掉落物理胶囊"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                重抛
              </button>
            )}
            {!focusMode && (
              <button
                type="button"
                onClick={() => setUsePhysics((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--hairline)] px-2.5 py-1 text-xs text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)] transition cursor-pointer"
              >
                {usePhysics ? (
                  <>
                    <Grid2x2 className="h-3.5 w-3.5" />
                    切换极简词云
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3.5 w-3.5" />
                    物理重力池
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {usePhysics && !focusMode ? (
          <div
            ref={wrapRef}
            className="relative h-[228px] w-full studio-grain select-none cursor-grab active:cursor-grabbing"
          >
            <canvas ref={canvasRef} className="block h-full w-full" />
            <div className="pointer-events-none absolute top-2.5 right-3 font-mono-tech text-[10px] tracking-wider text-[var(--ink-muted)] opacity-70">
              MATTER.JS PHYSICS ENGINE
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2 px-5 py-4">
            {keywords.map((kw) => {
              const active = activeKeyword === kw;
              return (
                <button
                  key={kw}
                  type="button"
                  onClick={() => onSelectKeyword(active ? null : kw)}
                  className={`font-mono-tech rounded-full border px-3 py-1.5 text-xs transition cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--hairline)] bg-[var(--bg-subtle)]/60 text-[var(--ink-secondary)] hover:border-[var(--hairline-strong)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  # {kw}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
