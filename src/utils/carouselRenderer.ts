import { PLATFORM_META, type FeedItem, type ViralRemix } from '@shared/schema';
import { getViralTopicLabel } from '@shared/viral-remix';

export type CoverThemeId = 'swiss-bw' | 'xhs-red' | 'editorial-cream';

export interface CoverThemeStyle {
  label: string;
  bg: string;
  cardBg: string;
  ink: string;
  subInk: string;
  accent: string;
  badgeBg: string;
  badgeText: string;
}

export const COVER_THEMES: Record<CoverThemeId, CoverThemeStyle> = {
  'swiss-bw': {
    label: '极简黑白',
    bg: '#111113',
    cardBg: '#1b1b1f',
    ink: '#ffffff',
    subInk: '#c4c4cc',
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
    if (ch === '\n') {
      if (current) lines.push(current);
      current = '';
      if (lines.length >= maxLines) break;
      continue;
    }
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

function drawGridBackground(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  themeId: CoverThemeId,
  th: CoverThemeStyle
) {
  ctx.fillStyle = th.bg;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle =
    themeId === 'editorial-cream' ? 'rgba(20,20,19,0.06)' : 'rgba(255,255,255,0.055)';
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
}

/**
 * Renders Slide 1 (Cover) or Slides 2..4 (Key Takeaway Cards) at crisp 1080x1440 (3:4) resolution.
 */
export function renderSlideToCanvas(params: {
  canvas: HTMLCanvasElement;
  slideIndex: number; // 0 = cover, 1..3 = inner slides
  themeId: CoverThemeId;
  xhsTitle: string;
  remix: ViralRemix;
  item: FeedItem;
}): void {
  const { canvas, slideIndex, themeId, xhsTitle, remix, item } = params;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = 1080;
  const H = 1440;
  canvas.width = W;
  canvas.height = H;
  const th = COVER_THEMES[themeId];
  const borderCol =
    themeId === 'editorial-cream' ? 'rgba(20,20,19,0.12)' : 'rgba(255,255,255,0.12)';

  drawGridBackground(ctx, W, H, themeId, th);

  if (slideIndex === 0) {
    // Slide 1: Editorial Magazine Cover
    const badgeLabel = `${getViralTopicLabel(remix.viralTopicType)} · 热度 ${remix.viralScore}`;
    ctx.font = '700 32px "Noto Sans SC", "Inter", sans-serif';
    const badgeW = Math.min(W - 144, ctx.measureText(badgeLabel).width + 64);
    ctx.fillStyle = th.badgeBg;
    ctx.beginPath();
    ctx.roundRect(72, 96, badgeW, 68, 34);
    ctx.fill();
    ctx.fillStyle = th.badgeText;
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeLabel, 104, 131);

    const displayTitle = xhsTitle.replace(/^[🔥💥⚠️📌💡👇]+\s*/, '').trim();
    ctx.fillStyle = th.ink;
    ctx.font = '800 84px "Noto Sans SC", "Inter", sans-serif';
    ctx.textBaseline = 'top';
    const headlineLines = wrapCanvasText(ctx, displayTitle, W - 144, 4);
    let yCursor = 230;
    for (const line of headlineLines) {
      ctx.fillText(line, 72, yCursor);
      yCursor += 116;
    }

    // Accent Divider
    ctx.fillStyle = th.accent;
    ctx.fillRect(72, yCursor + 24, 140, 10);

    // Core Hook Card
    const cardTop = Math.max(yCursor + 78, 760);
    const cardH = 380;
    ctx.fillStyle = th.cardBg;
    ctx.beginPath();
    ctx.roundRect(72, cardTop, W - 144, cardH, 32);
    ctx.fill();
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = th.accent;
    ctx.font = '700 28px "JetBrains Mono", "Noto Sans SC", sans-serif';
    ctx.fillText('HOT TAKE · 核心看点', 116, cardTop + 44);

    ctx.fillStyle = th.subInk;
    ctx.font = '600 42px "Noto Sans SC", "Inter", sans-serif';
    const hookText =
      item.attractiveHook || remix.oneSentenceShareHook || remix.whyItWillGoViral;
    const hookLines = wrapCanvasText(ctx, hookText, W - 232, 4);
    let hy = cardTop + 106;
    for (const hl of hookLines) {
      ctx.fillText(hl, 116, hy);
      hy += 62;
    }
  } else {
    // Inner Slides (Page 2 / 3 / 4)
    const slide = remix.xiaohongshu.slides[slideIndex] ?? {
      page: slideIndex + 1,
      heading: `核心要点 0${slideIndex}`,
      subtext: item.summaryZh,
      visualHint: '',
    };

    // Page indicator pill
    const pillText = `PAGE 0${slideIndex + 1} / 0${Math.min(4, remix.xiaohongshu.slides.length)}`;
    ctx.font = '700 28px "JetBrains Mono", "Noto Sans SC", sans-serif';
    const pw = ctx.measureText(pillText).width + 56;
    ctx.fillStyle = th.badgeBg;
    ctx.beginPath();
    ctx.roundRect(72, 96, pw, 60, 30);
    ctx.fill();
    ctx.fillStyle = th.badgeText;
    ctx.textBaseline = 'middle';
    ctx.fillText(pillText, 100, 127);

    // Slide Heading
    ctx.fillStyle = th.ink;
    ctx.font = '800 72px "Noto Sans SC", "Inter", sans-serif';
    ctx.textBaseline = 'top';
    const headLines = wrapCanvasText(ctx, slide.heading, W - 144, 2);
    let yCursor = 216;
    for (const line of headLines) {
      ctx.fillText(line, 72, yCursor);
      yCursor += 98;
    }

    ctx.fillStyle = th.accent;
    ctx.fillRect(72, yCursor + 18, 120, 10);

    // Main Detail Card
    const cardTop = yCursor + 72;
    const cardH = 680;
    ctx.fillStyle = th.cardBg;
    ctx.beginPath();
    ctx.roundRect(72, cardTop, W - 144, cardH, 32);
    ctx.fill();
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = th.ink;
    ctx.font = '600 46px "Noto Sans SC", "Inter", sans-serif';
    const bodyText =
      slideIndex === 2 && item.useCases.length > 0
        ? item.useCases.map((u, i) => `${i + 1}. ${u}`).join('\n')
        : slide.subtext;
    const bodyLines = wrapCanvasText(ctx, bodyText, W - 240, 7);
    let by = cardTop + 72;
    for (const bl of bodyLines) {
      ctx.fillText(bl, 120, by);
      by += 76;
    }
  }

  // Shared Footer Signature Strip
  ctx.fillStyle = th.subInk;
  ctx.font = '600 28px "JetBrains Mono", "Noto Sans SC", sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(
    `来源：${PLATFORM_META[remix.sourcePlatform].label} · ${remix.sourceAuthor}`,
    72,
    H - 134
  );
  ctx.fillStyle = th.accent;
  ctx.font = '700 30px "JetBrains Mono", sans-serif';
  ctx.fillText('▲ AI PULSE STUDIO', 72, H - 84);
}

/**
 * Generates up to 4 HD 1080x1440 PNG data URLs off-screen for one-click auto-upload
 * into Xiaohongshu / Douyin Creator Center.
 */
export function generateAllSlideDataUrls(params: {
  themeId: CoverThemeId;
  xhsTitle: string;
  remix: ViralRemix;
  item: FeedItem;
  count?: number;
}): Array<{ filename: string; dataUrl: string }> {
  const { themeId, xhsTitle, remix, item, count = 4 } = params;
  const total = Math.min(count, Math.max(1, remix.xiaohongshu.slides.length));
  const results: Array<{ filename: string; dataUrl: string }> = [];

  for (let i = 0; i < total; i++) {
    const offscreen = document.createElement('canvas');
    renderSlideToCanvas({
      canvas: offscreen,
      slideIndex: i,
      themeId,
      xhsTitle,
      remix,
      item,
    });
    results.push({
      filename: `ai-pulse-${item.id}-slide-${i + 1}.png`,
      dataUrl: offscreen.toDataURL('image/png'),
    });
  }
  return results;
}
