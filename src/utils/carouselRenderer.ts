import { PLATFORM_META, type FeedItem, type ViralRemix } from '@shared/schema';
import { getViralTopicLabel } from '@shared/viral-remix';

export type CoverThemeId =
  | 'xhs-memo'
  | 'xhs-magazine'
  | 'douyin-impact'
  | 'xhs-bold'
  | 'x-editorial';

export interface CoverThemeStyle {
  label: string;
  platformHint: 'xiaohongshu' | 'douyin' | 'x';
  isLight: boolean;
  bg: string;
  cardBg: string;
  mutedCardBg: string;
  ink: string;
  subInk: string;
  accent: string;
  secondaryAccent: string;
  highlightFill: string;
  badgeBg: string;
  badgeText: string;
  border: string;
}

export const COVER_THEMES: Record<CoverThemeId, CoverThemeStyle> = {
  'xhs-memo': {
    label: '📕 荧光手账',
    platformHint: 'xiaohongshu',
    isLight: true,
    bg: '#fcf9f2',
    cardBg: '#ffffff',
    mutedCardBg: '#f5efe2',
    ink: '#1c1917',
    subInk: '#57534e',
    accent: '#e11d48',
    secondaryAccent: '#1d4ed8',
    highlightFill: 'rgba(253, 224, 71, 0.72)',
    badgeBg: '#1c1917',
    badgeText: '#fcf9f2',
    border: 'rgba(28, 25, 23, 0.12)',
  },
  'xhs-magazine': {
    label: '📰 杂志大刊',
    platformHint: 'xiaohongshu',
    isLight: true,
    bg: '#f5f4ef',
    cardBg: '#ffffff',
    mutedCardBg: '#eceae2',
    ink: '#111111',
    subInk: '#525252',
    accent: '#dc2626',
    secondaryAccent: '#0f172a',
    highlightFill: 'rgba(220, 38, 38, 0.13)',
    badgeBg: '#dc2626',
    badgeText: '#ffffff',
    border: 'rgba(17, 17, 17, 0.14)',
  },
  'douyin-impact': {
    label: '🎵 抖音黑金',
    platformHint: 'douyin',
    isLight: false,
    bg: '#0b0c10',
    cardBg: '#151822',
    mutedCardBg: '#11131b',
    ink: '#ffffff',
    subInk: '#cbd5e1',
    accent: '#fbbf24',
    secondaryAccent: '#00dfd8',
    highlightFill: 'rgba(251, 191, 36, 0.22)',
    badgeBg: '#fbbf24',
    badgeText: '#0b0c10',
    border: 'rgba(255, 255, 255, 0.13)',
  },
  'xhs-bold': {
    label: '🔥 红黑大字报',
    platformHint: 'xiaohongshu',
    isLight: false,
    bg: '#14090c',
    cardBg: '#221015',
    mutedCardBg: '#1b0c10',
    ink: '#ffffff',
    subInk: '#f3cfd6',
    accent: '#ff2442',
    secondaryAccent: '#fde047',
    highlightFill: 'rgba(255, 36, 66, 0.28)',
    badgeBg: '#ff2442',
    badgeText: '#ffffff',
    border: 'rgba(255, 255, 255, 0.14)',
  },
  'x-editorial': {
    label: '𝕏 暗夜深评',
    platformHint: 'x',
    isLight: false,
    bg: '#000000',
    cardBg: '#16181c',
    mutedCardBg: '#0d0f12',
    ink: '#e7e9ea',
    subInk: '#8b98a5',
    accent: '#1d9bf0',
    secondaryAccent: '#00ba7c',
    highlightFill: 'rgba(29, 155, 240, 0.22)',
    badgeBg: '#1d9bf0',
    badgeText: '#ffffff',
    border: 'rgba(231, 233, 234, 0.14)',
  },
};

const NO_LINE_START_PUNCT = /^[，。！？；：、）】》」”’…,.!?;:)\]]$/;

/**
 * Tokenizes mixed CJK + English/numeric text so ASCII words & percentages (e.g. "90%", "Agent", "2026")
 * never get split mid-word across lines, and avoids leading CJK closing punctuation at line start.
 */
function tokenizeForWrap(text: string): string[] {
  const tokens: string[] = [];
  const regex = /\n|[A-Za-z0-9]+(?:[.%+-][A-Za-z0-9]+)*%?|./gu;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    tokens.push(m[0]);
  }
  return tokens;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const tokens = tokenizeForWrap(text.trim());
  const lines: string[] = [];
  let current = '';
  let overflowed = false;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === '\n') {
      if (current) lines.push(current.trimEnd());
      current = '';
      if (lines.length >= maxLines) {
        overflowed = i < tokens.length - 1;
        break;
      }
      continue;
    }

    const test = current + tok;
    const isTrailingPunct = NO_LINE_START_PUNCT.test(tok);
    // Allow minor slack for trailing CJK punctuation so commas/periods don't orphan on next line
    const limit = isTrailingPunct ? maxWidth + 26 : maxWidth;

    if (ctx.measureText(test).width > limit && current.length > 0) {
      lines.push(current.trimEnd());
      current = tok.trimStart();
      if (lines.length >= maxLines) {
        overflowed = true;
        break;
      }
    } else {
      current = test;
    }
  }

  if (!overflowed && current && lines.length < maxLines) {
    lines.push(current.trimEnd());
  } else if (overflowed && lines.length >= maxLines) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = `${last.replace(/[，。！？；：、\s]+$/, '').slice(0, -1)}…`;
  }
  return lines.slice(0, maxLines);
}

function drawPlatformBackdrop(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  themeId: CoverThemeId,
  th: CoverThemeStyle
) {
  ctx.fillStyle = th.bg;
  ctx.fillRect(0, 0, W, H);

  if (themeId === 'xhs-memo') {
    // Authentic Xiaohongshu notebook dot-grid texture
    ctx.fillStyle = 'rgba(130, 110, 80, 0.16)';
    for (let x = 44; x < W; x += 44) {
      for (let y = 44; y < H; y += 44) {
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Top warm stationery tape bar
    ctx.fillStyle = th.accent;
    ctx.fillRect(0, 0, W, 14);
  } else if (themeId === 'xhs-magazine') {
    // Editorial Swiss double-rule top frame
    ctx.fillStyle = th.ink;
    ctx.fillRect(64, 54, W - 128, 5);
    ctx.fillRect(64, 65, W - 128, 1.5);
  } else if (themeId === 'douyin-impact') {
    // Douyin cinematic radial spotlights (warm gold top-right + cyan bottom-left)
    const g1 = ctx.createRadialGradient(W * 0.85, H * 0.14, 40, W * 0.85, H * 0.14, 560);
    g1.addColorStop(0, 'rgba(251, 191, 36, 0.18)');
    g1.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(W * 0.15, H * 0.88, 30, W * 0.15, H * 0.88, 520);
    g2.addColorStop(0, 'rgba(0, 223, 216, 0.14)');
    g2.addColorStop(1, 'rgba(0, 223, 216, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // Subtle vertical technical guide lines
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 1;
    for (let x = 90; x < W; x += 180) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    ctx.fillStyle = th.accent;
    ctx.fillRect(0, 0, W, 12);
  } else if (themeId === 'x-editorial') {
    // Authentic X dark mode subtle blue radial aura + hairline architectural frame
    const g = ctx.createRadialGradient(W * 0.85, H * 0.12, 30, W * 0.85, H * 0.12, 620);
    g.addColorStop(0, 'rgba(29, 155, 240, 0.18)');
    g.addColorStop(1, 'rgba(29, 155, 240, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(231, 233, 234, 0.05)';
    ctx.lineWidth = 1;
    for (let x = 80; x < W; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    ctx.fillStyle = th.accent;
    ctx.fillRect(0, 0, W, 10);
  } else {
    // xhs-bold: dramatic crimson diagonal energy bar
    const g = ctx.createRadialGradient(W * 0.2, H * 0.2, 40, W * 0.2, H * 0.2, 620);
    g.addColorStop(0, 'rgba(255, 36, 66, 0.22)');
    g.addColorStop(1, 'rgba(255, 36, 66, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = th.accent;
    ctx.fillRect(0, 0, W, 18);
  }
}

function drawRoundedCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string,
  strokeWidth = 2,
  withShadow = false
) {
  ctx.save();
  if (withShadow) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.08)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
  }
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.restore();

  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = strokeWidth;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.stroke();
  }
}

function drawHighlighterStroke(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x - 10, y, w + 20, h, 10);
  ctx.fill();
  ctx.restore();
}

function drawFooterBar(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  slideIndex: number,
  th: CoverThemeStyle,
  sourceLabel: string
) {
  const yBase = H - 102;
  ctx.strokeStyle = th.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(64, yBase - 24);
  ctx.lineTo(W - 64, yBase - 24);
  ctx.stroke();

  // Left: source & cue
  ctx.fillStyle = th.subInk;
  ctx.font = '600 26px "Noto Sans SC", "Inter", sans-serif';
  ctx.textBaseline = 'middle';
  const leftText =
    slideIndex === 0
      ? `左滑看事实与深层真相  →`
      : slideIndex < 3
        ? `来源：${sourceLabel} · 继续左滑 →`
        : `来源：${sourceLabel} · 点赞收藏防走丢`;
  ctx.fillText(leftText, 64, yBase + 16);

  // Right: 4-page carousel indicator dots
  const dotSpacing = 28;
  const startX = W - 64 - dotSpacing * 3;
  for (let i = 0; i < 4; i++) {
    const active = i === slideIndex;
    ctx.fillStyle = active ? th.accent : th.border;
    ctx.beginPath();
    if (active) {
      ctx.roundRect(startX + i * dotSpacing - 12, yBase + 10, 26, 12, 6);
    } else {
      ctx.arc(startX + i * dotSpacing, yBase + 16, 6, 0, Math.PI * 2);
    }
    ctx.fill();
  }
}

/**
 * Renders 4 platform-native editorial infographic slides at crisp 1080x1440 (3:4):
 *  - Slide 0 (P1): High-impact Cover with highlighter / dual-color typography & core problem hook
 *  - Slide 1 (P2): Clear Fact Breakdown Cards (先把事实讲清楚)
 *  - Slide 2 (P3): Root Cause vs Underlying Structural Problem Split Infographic (现象缘由 → 折射深层问题)
 *  - Slide 3 (P4): Actionable Takeaways + High-Engagement Question CTA Card (清醒破局 + 评论互动)
 */
export function renderSlideToCanvas(params: {
  canvas: HTMLCanvasElement;
  slideIndex: number;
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
  const sourceLabel = `${PLATFORM_META[remix.sourcePlatform].shortLabel} · ${remix.sourceAuthor}`;

  const facts =
    remix.depthAnalysis?.facts && remix.depthAnalysis.facts.length > 0
      ? remix.depthAnalysis.facts
      : [item.summaryZh.slice(0, 120)];
  const rootCause =
    remix.depthAnalysis?.rootCause ||
    item.attractiveHook ||
    '表层新闻之下，往往是成本结构与利益分配在发生深刻变化。';
  const underlyingProblem =
    remix.depthAnalysis?.underlyingProblem ||
    remix.whyItWillGoViral;
  const takeaways =
    remix.depthAnalysis?.takeaways && remix.depthAnalysis.takeaways.length > 0
      ? remix.depthAnalysis.takeaways
      : item.useCases.length > 0
        ? item.useCases
        : ['看懂底层逻辑比追表面热点更有用', '把精力押注在不可替代的判断力上'];

  drawPlatformBackdrop(ctx, W, H, themeId, th);

  if (slideIndex === 0) {
    // ================= P1: PLATFORM-NATIVE COVER =================
    const topY = themeId === 'xhs-magazine' ? 98 : 88;
    const badgeLabel =
      themeId === 'douyin-impact'
        ? `深度热评 · ${getViralTopicLabel(remix.viralTopicType)}`
        : `${getViralTopicLabel(remix.viralTopicType)} · 深度拆解`;

    ctx.font = '700 30px "Noto Sans SC", "Inter", sans-serif';
    const badgeW = Math.min(W - 140, ctx.measureText(badgeLabel).width + 56);
    drawRoundedCard(ctx, 64, topY, badgeW, 60, 30, th.badgeBg);
    ctx.fillStyle = th.badgeText;
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeLabel, 92, topY + 31);

    // Date stamp on top-right
    ctx.fillStyle = th.subInk;
    ctx.font = '600 26px "JetBrains Mono", "Noto Sans SC", sans-serif';
    const dateStr = (item.publishedAt || new Date().toISOString()).slice(0, 10).replace(/-/g, '.');
    const dateW = ctx.measureText(dateStr).width;
    ctx.fillText(dateStr, W - 64 - dateW, topY + 31);

    // Oversized High-Impact Headline
    const cleanTitle = xhsTitle.replace(/^[🔥💥⚠️📌💡👇]+\s*/, '').trim();
    ctx.font = '900 88px "Noto Sans SC", "Inter", sans-serif';
    ctx.textBaseline = 'top';
    const headlineLines = wrapCanvasText(ctx, cleanTitle, W - 128, 4);
    let yCursor = topY + 114;

    headlineLines.forEach((line, idx) => {
      const lineW = ctx.measureText(line).width;
      // Highlighter brush behind second line on light XHS themes!
      if ((themeId === 'xhs-memo' || themeId === 'xhs-magazine') && idx === Math.min(1, headlineLines.length - 1)) {
        drawHighlighterStroke(ctx, 64, yCursor + 48, Math.min(lineW, W - 128), 44, th.highlightFill);
      }
      // Dual-color gold/red pop on dark Douyin / Bold themes!
      if (!th.isLight && idx === Math.min(1, headlineLines.length - 1)) {
        ctx.fillStyle = th.accent;
      } else {
        ctx.fillStyle = th.ink;
      }
      ctx.fillText(line, 64, yCursor);
      yCursor += 118;
    });

    // Editorial Accent Rule
    ctx.fillStyle = th.accent;
    ctx.fillRect(64, yCursor + 14, 130, 10);

    // Core Insight Pull-Quote Card (shows DEPTH right on the cover!)
    const cardTop = Math.max(yCursor + 66, 730);
    const cardH = 390;
    drawRoundedCard(ctx, 64, cardTop, W - 128, cardH, 30, th.cardBg, th.border, 2, th.isLight);

    // Left bold accent stripe
    ctx.fillStyle = th.accent;
    ctx.beginPath();
    ctx.roundRect(64, cardTop + 36, 10, cardH - 72, 5);
    ctx.fill();

    // Big decorative quotation mark
    ctx.fillStyle = th.accent;
    ctx.font = '900 84px Georgia, serif';
    ctx.fillText('“', 102, cardTop + 20);

    ctx.font = '700 26px "Noto Sans SC", "Inter", sans-serif';
    ctx.fillText('比表面新闻更扎心的真相', 162, cardTop + 44);

    ctx.fillStyle = th.ink;
    ctx.font = '600 40px "Noto Sans SC", "Inter", sans-serif';
    const coverInsightLines = wrapCanvasText(ctx, underlyingProblem, W - 240, 4);
    let iy = cardTop + 114;
    for (const il of coverInsightLines) {
      ctx.fillText(il, 108, iy);
      iy += 60;
    }

    // 3-Step Roadmap Pill Bar above footer
    const roadY = cardTop + cardH + 34;
    drawRoundedCard(ctx, 64, roadY, W - 128, 72, 18, th.mutedCardBg, th.border, 1.5);
    ctx.fillStyle = th.subInk;
    ctx.font = '700 27px "Noto Sans SC", "Inter", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('P2 事实脉络还原   →   P3 缘由与深层问题   →   P4 普通人破局', 102, roadY + 37);
  } else if (slideIndex === 1) {
    // ================= P2: CLEAR FACTUAL BREAKDOWN =================
    const topY = themeId === 'xhs-magazine' ? 96 : 84;
    ctx.fillStyle = th.accent;
    ctx.font = '800 30px "JetBrains Mono", "Noto Sans SC", sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText('01 / FACT CHECK', 64, topY);

    ctx.fillStyle = th.ink;
    ctx.font = '900 72px "Noto Sans SC", "Inter", sans-serif';
    ctx.fillText('先把事实讲清楚', 64, topY + 46);

    // Sub-headline quoting exact topic
    ctx.fillStyle = th.subInk;
    ctx.font = '600 32px "Noto Sans SC", "Inter", sans-serif';
    const subLines = wrapCanvasText(
      ctx,
      `关于「${item.titleZh.replace(/^【[^】]+】/, '').trim()}」的一手脉络`,
      W - 128,
      2
    );
    let yCursor = topY + 144;
    for (const sl of subLines) {
      ctx.fillText(sl, 64, yCursor);
      yCursor += 46;
    }

    yCursor += 30;
    const displayFacts = facts.slice(0, 3);
    const cardGap = 28;
    const availH = H - 154 - yCursor;
    const eachH = Math.min(340, Math.floor((availH - cardGap * (displayFacts.length - 1)) / displayFacts.length));

    displayFacts.forEach((factText, idx) => {
      drawRoundedCard(ctx, 64, yCursor, W - 128, eachH, 26, th.cardBg, th.border, 2, th.isLight);

      // Number badge pill
      drawRoundedCard(ctx, 98, yCursor + 30, 128, 44, 22, th.badgeBg);
      ctx.fillStyle = th.badgeText;
      ctx.font = '700 24px "JetBrains Mono", "Noto Sans SC", sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText(`事实 0${idx + 1}`, 120, yCursor + 53);

      ctx.fillStyle = th.ink;
      ctx.font = '600 38px "Noto Sans SC", "Inter", sans-serif';
      ctx.textBaseline = 'top';
      const maxFactLines = eachH >= 300 ? 4 : 3;
      const fLines = wrapCanvasText(ctx, factText, W - 204, maxFactLines);
      let fy = yCursor + 96;
      for (const fl of fLines) {
        ctx.fillText(fl, 98, fy);
        fy += 54;
      }

      yCursor += eachH + cardGap;
    });
  } else if (slideIndex === 2) {
    // ================= P3: ROOT CAUSE vs UNDERLYING PROBLEM SPLIT =================
    const topY = themeId === 'xhs-magazine' ? 96 : 84;
    ctx.fillStyle = th.accent;
    ctx.font = '800 30px "JetBrains Mono", "Noto Sans SC", sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText('02 / DEEP INSIGHT', 64, topY);

    ctx.fillStyle = th.ink;
    ctx.font = '900 68px "Noto Sans SC", "Inter", sans-serif';
    ctx.fillText('撕开表象，看懂真正的问题', 64, topY + 46);

    // Top Box: Root Cause (Why did this happen?)
    const box1Y = topY + 158;
    const box1H = 410;
    drawRoundedCard(ctx, 64, box1Y, W - 128, box1H, 28, th.mutedCardBg, th.border, 2);

    drawRoundedCard(ctx, 100, box1Y + 34, 340, 48, 24, th.cardBg, th.border, 1.5);
    ctx.fillStyle = th.subInk;
    ctx.font = '700 26px "Noto Sans SC", "Inter", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('🔍 直接缘由 · 为什么会发生', 124, box1Y + 59);

    ctx.fillStyle = th.ink;
    ctx.font = '600 38px "Noto Sans SC", "Inter", sans-serif';
    ctx.textBaseline = 'top';
    const causeLines = wrapCanvasText(ctx, rootCause, W - 204, 5);
    let cy = box1Y + 110;
    for (const cl of causeLines) {
      ctx.fillText(cl, 100, cy);
      cy += 55;
    }

    // Center Visual Transition Pill
    const midY = box1Y + box1H + 22;
    drawRoundedCard(ctx, W / 2 - 190, midY, 380, 56, 28, th.accent);
    ctx.fillStyle = themeId === 'douyin-impact' ? '#0b0c10' : '#ffffff';
    ctx.font = '800 26px "Noto Sans SC", "Inter", sans-serif';
    ctx.textBaseline = 'middle';
    const arrowLabel = '▼ 折射出的深层问题 ▼';
    const aw = ctx.measureText(arrowLabel).width;
    ctx.fillText(arrowLabel, W / 2 - aw / 2, midY + 29);

    // Bottom Box: Underlying Structural Problem (High Emphasis!)
    const box2Y = midY + 78;
    const box2H = H - 148 - box2Y;
    drawRoundedCard(ctx, 64, box2Y, W - 128, box2H, 28, th.cardBg, th.accent, 3.5, th.isLight);

    // Highlighted header inside box 2
    drawHighlighterStroke(ctx, 104, box2Y + 34, 380, 46, th.highlightFill);
    ctx.fillStyle = th.ink;
    ctx.font = '800 30px "Noto Sans SC", "Inter", sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText('⚠️ 真正值得警惕的底层矛盾', 104, box2Y + 38);

    ctx.fillStyle = th.ink;
    ctx.font = '700 40px "Noto Sans SC", "Inter", sans-serif';
    const probLines = wrapCanvasText(ctx, underlyingProblem, W - 208, 6);
    let py = box2Y + 108;
    for (const pl of probLines) {
      ctx.fillText(pl, 104, py);
      py += 58;
    }
  } else {
    // ================= P4: ORDINARY PEOPLE TAKEAWAYS + INTERACTIVE QUESTION =================
    const topY = themeId === 'xhs-magazine' ? 96 : 84;
    ctx.fillStyle = th.accent;
    ctx.font = '800 30px "JetBrains Mono", "Noto Sans SC", sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText('03 / ACTIONABLE PERSPECTIVE', 64, topY);

    ctx.fillStyle = th.ink;
    ctx.font = '900 68px "Noto Sans SC", "Inter", sans-serif';
    ctx.fillText('普通人看懂后的 3 条建议', 64, topY + 46);

    let yCursor = topY + 156;
    const itemsList = takeaways.slice(0, 3);
    const cardH = 224;
    const gap = 22;

    itemsList.forEach((tip, idx) => {
      drawRoundedCard(ctx, 64, yCursor, W - 128, cardH, 24, th.cardBg, th.border, 2, th.isLight);

      // Big circle number
      ctx.fillStyle = th.accent;
      ctx.beginPath();
      ctx.arc(124, yCursor + 66, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = themeId === 'douyin-impact' ? '#0b0c10' : '#ffffff';
      ctx.font = '800 30px "JetBrains Mono", sans-serif';
      ctx.textBaseline = 'middle';
      const numStr = `0${idx + 1}`;
      ctx.fillText(numStr, 124 - ctx.measureText(numStr).width / 2, yCursor + 67);

      ctx.fillStyle = th.ink;
      ctx.font = '600 36px "Noto Sans SC", "Inter", sans-serif';
      ctx.textBaseline = 'top';
      const tLines = wrapCanvasText(ctx, tip, W - 266, 3);
      let ty = yCursor + 42;
      for (const tl of tLines) {
        ctx.fillText(tl, 178, ty);
        ty += 52;
      }

      yCursor += cardH + gap;
    });

    // Bottom High-Conversion Comment Question Card
    const ctaY = yCursor + 12;
    const ctaH = Math.max(190, H - 148 - ctaY);
    drawRoundedCard(ctx, 64, ctaY, W - 128, ctaH, 26, th.badgeBg);
    ctx.fillStyle = th.badgeText;
    ctx.font = '700 26px "Noto Sans SC", "Inter", sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText('💬 评论区留下你的真实看法', 100, ctaY + 30);

    const questionText =
      remix.douyin.pinnedComment.replace(/评论区.*$/, '').trim() ||
      '看完这件事背后的真相，你站哪一边？';
    ctx.font = '800 38px "Noto Sans SC", "Inter", sans-serif';
    const qLines = wrapCanvasText(ctx, questionText, W - 200, 2);
    let qy = ctaY + 80;
    for (const ql of qLines) {
      ctx.fillText(ql, 100, qy);
      qy += 52;
    }
  }

  drawFooterBar(ctx, W, H, slideIndex, th, sourceLabel);
}

/**
 * Renders native 16:9 landscape (1600x900) HD visual cards specifically optimized for X (Twitter)
 * timeline feeds so images display crisp with zero vertical cropping.
 *  - cardIndex 0: Editorial Thesis Cover (Headline + Underlying Structural Problem)
 *  - cardIndex 1: Two-Column Infographic (Left: Facts & Root Cause | Right: Deeper Problem & Takeaways)
 */
export function renderXCardToCanvas(params: {
  canvas: HTMLCanvasElement;
  cardIndex: number; // 0 = cover, 1 = deep split breakdown
  themeId?: CoverThemeId;
  headline: string;
  remix: ViralRemix;
  item: FeedItem;
}): void {
  const { canvas, cardIndex, themeId = 'x-editorial', headline, remix, item } = params;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = 1600;
  const H = 900;
  canvas.width = W;
  canvas.height = H;
  const th = COVER_THEMES[themeId];
  const sourceLabel = `${PLATFORM_META[remix.sourcePlatform].shortLabel} · ${remix.sourceAuthor}`;
  const facts =
    remix.depthAnalysis?.facts && remix.depthAnalysis.facts.length > 0
      ? remix.depthAnalysis.facts
      : [item.summaryZh.slice(0, 120)];
  const rootCause = remix.depthAnalysis?.rootCause || item.attractiveHook || item.summaryZh;
  const underlyingProblem = remix.depthAnalysis?.underlyingProblem || remix.whyItWillGoViral;
  const takeaways = remix.depthAnalysis?.takeaways ?? item.useCases ?? [];

  drawPlatformBackdrop(ctx, W, H, themeId, th);

  // Top Header Strip
  ctx.fillStyle = th.badgeBg;
  const pillText = cardIndex === 0 ? `𝕏 DEEP BRIEF · ${getViralTopicLabel(remix.viralTopicType)}` : '𝕏 FACT → ROOT CAUSE → DEEPER ISSUE';
  ctx.font = '700 24px "JetBrains Mono", "Noto Sans SC", sans-serif';
  const pw = Math.min(680, ctx.measureText(pillText).width + 48);
  drawRoundedCard(ctx, 72, 54, pw, 48, 24, th.badgeBg);
  ctx.fillStyle = th.badgeText;
  ctx.textBaseline = 'middle';
  ctx.fillText(pillText, 96, 79);

  const dateStr = (item.publishedAt || new Date().toISOString()).slice(0, 10);
  ctx.fillStyle = th.subInk;
  ctx.font = '600 24px "JetBrains Mono", "Noto Sans SC", sans-serif';
  const rightMeta = `${sourceLabel}  ·  ${dateStr}`;
  ctx.fillText(rightMeta, W - 72 - ctx.measureText(rightMeta).width, 79);

  if (cardIndex === 0) {
    // Card 1 (16:9 X Timeline Cover): Big Left/Top Headline + Crisp Bottom Thesis Box
    const cleanHead = headline.replace(/^【[^】]+】/, '').replace(/^[🔥💥⚠️📌💡👇]+\s*/, '').trim();
    ctx.font = '900 72px "Noto Sans SC", "Inter", sans-serif';
    ctx.textBaseline = 'top';
    const hLines = wrapCanvasText(ctx, cleanHead, W - 144, 3);
    let y = 148;
    hLines.forEach((line, idx) => {
      ctx.fillStyle = idx === Math.min(1, hLines.length - 1) ? th.accent : th.ink;
      ctx.fillText(line, 72, y);
      y += 96;
    });

    ctx.fillStyle = th.accent;
    ctx.fillRect(72, y + 12, 120, 8);

    // Bottom 2-column summary strip: Left Fact, Right Deeper Problem
    const boxY = Math.max(y + 48, 456);
    const boxH = H - 108 - boxY;
    const colW = (W - 144 - 32) / 2;

    drawRoundedCard(ctx, 72, boxY, colW, boxH, 24, th.mutedCardBg, th.border, 2);
    ctx.fillStyle = th.subInk;
    ctx.font = '700 24px "Noto Sans SC", "Inter", sans-serif';
    ctx.fillText('01 · 事实脉络', 108, boxY + 30);
    ctx.fillStyle = th.ink;
    ctx.font = '600 32px "Noto Sans SC", "Inter", sans-serif';
    const fLines = wrapCanvasText(ctx, facts[0], colW - 72, 4);
    let fy = boxY + 80;
    for (const fl of fLines) {
      ctx.fillText(fl, 108, fy);
      fy += 46;
    }

    const rX = 72 + colW + 32;
    drawRoundedCard(ctx, rX, boxY, colW, boxH, 24, th.cardBg, th.accent, 2.5);
    ctx.fillStyle = th.accent;
    ctx.font = '700 24px "Noto Sans SC", "Inter", sans-serif';
    ctx.fillText('02 · 折射的深层问题', rX + 36, boxY + 30);
    ctx.fillStyle = th.ink;
    ctx.font = '700 32px "Noto Sans SC", "Inter", sans-serif';
    const pLines = wrapCanvasText(ctx, underlyingProblem, colW - 72, 4);
    let py = boxY + 80;
    for (const pl of pLines) {
      ctx.fillText(pl, rX + 36, py);
      py += 46;
    }
  } else {
    // Card 2 (16:9 Deep Breakdown Infographic): Cause -> Problem -> 2 Actionable Perspectives
    const topY = 136;
    const colW = (W - 144 - 32) / 2;
    const fullH = H - 108 - topY;

    // Left column: Facts + Root Cause stacked
    const leftTopH = 290;
    drawRoundedCard(ctx, 72, topY, colW, leftTopH, 24, th.mutedCardBg, th.border, 2);
    ctx.fillStyle = th.accent;
    ctx.font = '700 24px "Noto Sans SC", "Inter", sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText('🔍 现象背后的核心缘由', 108, topY + 28);
    ctx.fillStyle = th.ink;
    ctx.font = '600 32px "Noto Sans SC", "Inter", sans-serif';
    const cLines = wrapCanvasText(ctx, rootCause, colW - 72, 4);
    let cy = topY + 78;
    for (const cl of cLines) {
      ctx.fillText(cl, 108, cy);
      cy += 46;
    }

    const leftBotY = topY + leftTopH + 24;
    const leftBotH = topY + fullH - leftBotY;
    drawRoundedCard(ctx, 72, leftBotY, colW, leftBotH, 24, th.cardBg, th.accent, 2.5);
    ctx.fillStyle = th.accent;
    ctx.font = '800 24px "Noto Sans SC", "Inter", sans-serif';
    ctx.fillText('⚠️ 暴露的底层矛盾', 108, leftBotY + 28);
    ctx.fillStyle = th.ink;
    ctx.font = '700 32px "Noto Sans SC", "Inter", sans-serif';
    const p2Lines = wrapCanvasText(ctx, underlyingProblem, colW - 72, 5);
    let p2y = leftBotY + 78;
    for (const pl of p2Lines) {
      ctx.fillText(pl, 108, p2y);
      p2y += 46;
    }

    // Right column: Clear Takeaways for X readers
    const rX = 72 + colW + 32;
    drawRoundedCard(ctx, rX, topY, colW, fullH, 24, th.cardBg, th.border, 2);
    ctx.fillStyle = th.secondaryAccent;
    ctx.font = '800 26px "Noto Sans SC", "Inter", sans-serif';
    ctx.fillText('💡 给从业者与普通人的清醒判断', rX + 36, topY + 32);

    let ty = topY + 96;
    takeaways.slice(0, 3).forEach((tip, idx) => {
      drawRoundedCard(ctx, rX + 36, ty, colW - 72, 162, 18, th.mutedCardBg, th.border, 1.5);
      ctx.fillStyle = th.accent;
      ctx.font = '800 24px "JetBrains Mono", sans-serif';
      ctx.fillText(`0${idx + 1}`, rX + 60, ty + 24);
      ctx.fillStyle = th.ink;
      ctx.font = '600 29px "Noto Sans SC", "Inter", sans-serif';
      const tLines = wrapCanvasText(ctx, tip, colW - 156, 3);
      let lineY = ty + 22;
      for (const tl of tLines) {
        ctx.fillText(tl, rX + 108, lineY);
        lineY += 42;
      }
      ty += 182;
    });
  }

  // Bottom minimal brand rail
  ctx.fillStyle = th.subInk;
  ctx.font = '600 22px "JetBrains Mono", "Noto Sans SC", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('▲ AI PULSE STUDIO · IN-DEPTH RADAR', 72, H - 52);
  const tagNote = cardIndex === 0 ? '16:9 X TIMELINE CARD · 1/2' : '16:9 X DEEP BREAKDOWN · 2/2';
  ctx.fillText(tagNote, W - 72 - ctx.measureText(tagNote).width, H - 52);
}

export function generateXCardDataUrls(params: {
  themeId?: CoverThemeId;
  headline: string;
  remix: ViralRemix;
  item: FeedItem;
}): Array<{ filename: string; dataUrl: string }> {
  const { themeId = 'x-editorial', headline, remix, item } = params;
  const results: Array<{ filename: string; dataUrl: string }> = [];
  for (let i = 0; i < 2; i++) {
    const offscreen = document.createElement('canvas');
    renderXCardToCanvas({
      canvas: offscreen,
      cardIndex: i,
      themeId,
      headline,
      remix,
      item,
    });
    results.push({
      filename: `ai-pulse-x-${item.id}-card-${i + 1}.png`,
      dataUrl: offscreen.toDataURL('image/png'),
    });
  }
  return results;
}

/**
 * Generates all 4 platform-native HD 1080x1440 PNG data URLs off-screen for one-click auto-upload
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
  const total = Math.min(count, 4);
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
      filename: `ai-pulse-${item.id}-p${i + 1}.png`,
      dataUrl: offscreen.toDataURL('image/png'),
    });
  }
  return results;
}
