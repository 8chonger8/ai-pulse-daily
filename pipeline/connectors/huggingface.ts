import {
  cleanText,
  detectLanguage,
  fetchWithRetry,
  stableHashId,
  type ConnectorContext,
  type ConnectorResult,
  type RawFeedItem,
  type SourceConnector,
} from './types.js';

interface HfDailyPaperEntry {
  title?: string;
  summary?: string;
  publishedAt?: string;
  thumbnail?: string;
  numComments?: number;
  paper?: {
    id: string;
    title: string;
    summary?: string;
    upvotes?: number;
    publishedAt?: string;
    ai_summary?: string;
    ai_keywords?: string[];
    authors?: Array<{ name?: string }>;
    githubRepo?: string;
  };
}

export const huggingFaceConnector: SourceConnector = {
  platform: 'huggingface',
  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const started = Date.now();
    const fetchImpl = ctx.fetchImpl ?? fetch;

    try {
      const res = await fetchWithRetry('https://huggingface.co/api/daily_papers', {
        fetchImpl,
        timeoutMs: 15000,
      });
      if (!res.ok) {
        return {
          platform: 'huggingface',
          provider: 'Hugging Face Daily Papers API',
          status: 'error',
          items: [],
          durationMs: Date.now() - started,
          message: `HTTP ${res.status}`,
        };
      }

      const data = (await res.json()) as HfDailyPaperEntry[];
      const items: RawFeedItem[] = [];

      for (const entry of data) {
        const paper = entry.paper;
        if (!paper?.id) continue;
        const title = cleanText(paper.title || entry.title, 220);
        if (!title) continue;

        const abstractText = cleanText(
          paper.ai_summary || entry.summary || paper.summary || '',
          560
        );
        const firstAuthor = paper.authors?.[0]?.name || 'HF Research';
        const authorLabel =
          (paper.authors?.length ?? 0) > 1 ? `${firstAuthor} et al.` : firstAuthor;

        items.push({
          id: stableHashId('huggingface', paper.id),
          platform: 'huggingface',
          sourceName: 'Hugging Face Daily Papers',
          title,
          content: abstractText || `Hugging Face 今日热门 AI 论文：${title}`,
          url: `https://huggingface.co/papers/${paper.id}`,
          author: {
            name: authorLabel,
            handle: paper.githubRepo ? '含开源代码' : `arXiv:${paper.id}`,
          },
          media: entry.thumbnail
            ? { type: 'image', thumbnailUrl: entry.thumbnail }
            : { type: 'none' },
          metrics: {
            primaryLabel: 'Upvotes',
            primaryValue: paper.upvotes ?? 0,
            secondaryLabel: '讨论',
            secondaryValue: entry.numComments ?? 0,
          },
          publishedAt: entry.publishedAt || paper.publishedAt || ctx.now.toISOString(),
          language: detectLanguage(`${title} ${abstractText}`),
          rawTags: [...(paper.ai_keywords ?? []).slice(0, 4), 'Paper'],
        });
      }

      items.sort((a, b) => b.metrics.primaryValue - a.metrics.primaryValue);

      return {
        platform: 'huggingface',
        provider: 'Hugging Face Daily Papers API',
        status: 'ok',
        items: items.slice(0, ctx.config.huggingface.maxItems),
        durationMs: Date.now() - started,
      };
    } catch (err) {
      return {
        platform: 'huggingface',
        provider: 'Hugging Face Daily Papers API',
        status: 'error',
        items: [],
        durationMs: Date.now() - started,
        message: (err as Error).message,
      };
    }
  },
};
