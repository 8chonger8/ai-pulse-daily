import * as cheerio from 'cheerio';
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

function parseCompactNumber(raw: string): number {
  const normalized = raw.replace(/,/g, '').trim().toLowerCase();
  const match = normalized.match(/([\d.]+)\s*([km])?/);
  if (!match) return 0;
  const base = Number.parseFloat(match[1]);
  if (Number.isNaN(base)) return 0;
  if (match[2] === 'k') return Math.round(base * 1000);
  if (match[2] === 'm') return Math.round(base * 1_000_000);
  return Math.round(base);
}

export function parseGitHubTrendingHtml(html: string, nowIso: string): RawFeedItem[] {
  const $ = cheerio.load(html);
  const items: RawFeedItem[] = [];

  $('article.Box-row').each((_, el) => {
    const repoLink = $(el).find('h2 a').attr('href')?.trim();
    if (!repoLink) return;
    const repoPath = repoLink.replace(/^\/+|\/+$/g, '');
    const [owner, repo] = repoPath.split('/');
    if (!owner || !repo) return;

    const description = cleanText($(el).find('p').first().text(), 360);
    const languageText = cleanText($(el).find('[itemprop="programmingLanguage"]').first().text(), 40);
    const starLinkText = $(el).find(`a[href="/${repoPath}/stargazers"]`).text();
    const totalStars = parseCompactNumber(starLinkText);

    const todayText = $(el).find('span.float-sm-right').text() || $(el).text();
    const todayMatch = todayText.match(/([\d,]+)\s+stars\s+today/i);
    const starsToday = todayMatch ? parseCompactNumber(todayMatch[1]) : 0;

    const url = `https://github.com/${repoPath}`;
    const fullTitle = `${repoPath}${description ? ` — ${description.slice(0, 90)}` : ''}`;

    items.push({
      id: stableHashId('github', repoPath.toLowerCase()),
      platform: 'github',
      sourceName: 'GitHub Trending',
      title: fullTitle,
      content: description || `GitHub 热门开源仓库 ${repoPath}（今日新增 ${starsToday} Stars）。`,
      url,
      author: {
        name: owner,
        handle: `@${owner}`,
        avatarUrl: `https://github.com/${owner}.png?size=80`,
      },
      media: {
        type: 'repo_card',
        thumbnailUrl: `https://opengraph.githubassets.com/1/${repoPath}`,
      },
      metrics: {
        primaryLabel: 'Stars',
        primaryValue: totalStars,
        secondaryLabel: '今日新增',
        secondaryValue: starsToday,
      },
      publishedAt: nowIso,
      language: detectLanguage(`${repo} ${description}`),
      rawTags: [languageText, 'GitHub Trending'].filter(Boolean),
    });
  });

  return items;
}

interface GitHubSearchResponse {
  items?: Array<{
    full_name: string;
    name: string;
    html_url: string;
    description: string | null;
    stargazers_count: number;
    forks_count: number;
    language: string | null;
    topics?: string[];
    pushed_at: string;
    created_at: string;
    owner?: {
      login: string;
      avatar_url?: string;
    };
  }>;
}

export const githubConnector: SourceConnector = {
  platform: 'github',
  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const started = Date.now();
    const fetchImpl = ctx.fetchImpl ?? fetch;
    const nowIso = ctx.now.toISOString();
    const byRepo = new Map<string, RawFeedItem>();
    const notes: string[] = [];

    // 1) GitHub Trending daily page
    try {
      const res = await fetchWithRetry('https://github.com/trending?since=daily', {
        fetchImpl,
        timeoutMs: 15000,
      });
      if (res.ok) {
        const html = await res.text();
        const trendingItems = parseGitHubTrendingHtml(html, nowIso);
        for (const item of trendingItems) {
          byRepo.set(item.url.toLowerCase(), item);
        }
      } else {
        notes.push(`Trending HTTP ${res.status}`);
      }
    } catch (err) {
      notes.push(`Trending 失败: ${(err as Error).message}`);
    }

    // 2) GitHub Search API for recently active high-star AI repositories
    const sevenDaysAgo = new Date(ctx.now.getTime() - 7 * 24 * 3600 * 1000)
      .toISOString()
      .slice(0, 10);
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
    };
    if (ctx.env.GITHUB_TOKEN) {
      headers.Authorization = `Bearer ${ctx.env.GITHUB_TOKEN}`;
    }

    for (const q of ctx.config.github.searchQueries.slice(0, 3)) {
      try {
        const fullQuery = `${q} pushed:>=${sevenDaysAgo}`;
        const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(
          fullQuery
        )}&sort=stars&order=desc&per_page=8`;
        const res = await fetchWithRetry(url, {
          headers,
          fetchImpl,
          timeoutMs: 15000,
          retries: 1,
        });
        if (!res.ok) {
          notes.push(`Search(${q}) HTTP ${res.status}`);
          continue;
        }
        const data = (await res.json()) as GitHubSearchResponse;
        for (const repo of data.items ?? []) {
          const key = repo.html_url.toLowerCase();
          if (byRepo.has(key)) continue;
          const desc = cleanText(repo.description, 360);
          byRepo.set(key, {
            id: stableHashId('github', repo.full_name.toLowerCase()),
            platform: 'github',
            sourceName: 'GitHub AI Search',
            title: `${repo.full_name}${desc ? ` — ${desc.slice(0, 90)}` : ''}`,
            content: desc || `近期活跃的高星 AI 开源项目 ${repo.full_name}。`,
            url: repo.html_url,
            author: {
              name: repo.owner?.login || repo.full_name.split('/')[0],
              handle: `@${repo.owner?.login || repo.full_name.split('/')[0]}`,
              avatarUrl: repo.owner?.avatar_url,
            },
            media: {
              type: 'repo_card',
              thumbnailUrl: `https://opengraph.githubassets.com/1/${repo.full_name}`,
            },
            metrics: {
              primaryLabel: 'Stars',
              primaryValue: repo.stargazers_count,
              secondaryLabel: 'Forks',
              secondaryValue: repo.forks_count,
            },
            publishedAt: repo.pushed_at || repo.created_at || nowIso,
            language: detectLanguage(`${repo.name} ${desc}`),
            rawTags: [repo.language || '', ...(repo.topics ?? []).slice(0, 4)].filter(Boolean),
          });
        }
      } catch (err) {
        notes.push(`Search 异常: ${(err as Error).message}`);
      }
    }

    const items = Array.from(byRepo.values()).slice(0, ctx.config.github.maxItems * 2);
    const status = items.length > 0 ? (notes.length > 0 ? 'partial' : 'ok') : 'error';

    return {
      platform: 'github',
      provider: ctx.env.GITHUB_TOKEN ? 'GitHub Trending + API (Auth)' : 'GitHub Trending + Public API',
      status,
      items,
      durationMs: Date.now() - started,
      message: notes.length > 0 ? notes.join(' | ') : undefined,
    };
  },
};
