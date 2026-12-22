import fs from 'node:fs';
import path from 'node:path';
import type {
  GitHubRankings,
  GitHubTopRepo,
  GitHubVelocityRepo,
} from '../../shared/schema.js';
import type { PipelineEnv, SourcesConfig } from '../config.js';
import { parseGitHubTrendingHtml } from '../connectors/github.js';
import { cleanText, fetchWithRetry } from '../connectors/types.js';

export interface StarHistoryEntry {
  ts: number;
  stars: number;
}

export type StarHistoryStore = Record<string, StarHistoryEntry[]>;

export interface VelocityCandidate {
  fullName: string;
  owner: string;
  name: string;
  url: string;
  description: string;
  language: string;
  stars: number;
  forks: number;
  starsToday?: number;
  topics: string[];
  createdAt?: string;
}

interface GitHubApiRepo {
  full_name: string;
  name: string;
  html_url: string;
  description: string | null;
  stargazers_count: number;
  forks_count: number;
  language: string | null;
  topics?: string[];
  created_at: string;
  pushed_at: string;
  owner?: { login: string };
}

const AI_DETECTOR_RE =
  /\b(ai|llm|gpt|claude|gemini|deepseek|qwen|llama|agent|agentic|mcp|rag|vlm|vllm|sglang|ollama|transformer|diffusion|neural|machine[- ]?learning|deep[- ]?learning|pytorch|tensorflow|langchain|autogpt|stable[- ]?diffusion|whisper|multimodal|copilot|reasoning)\b|大模型|智能体|人工智能/i;

export function detectAiRepo(
  fullName: string,
  description: string,
  topics: string[]
): boolean {
  return AI_DETECTOR_RE.test(`${fullName} ${description} ${topics.join(' ')}`);
}

function buildGithubHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export async function fetchGitHubTop100(params: {
  env: PipelineEnv;
  now: Date;
  stateDir: string;
  fetchImpl?: typeof fetch;
}): Promise<GitHubTopRepo[]> {
  const { env, now, stateDir, fetchImpl = fetch } = params;
  const cachePath = path.join(stateDir, 'github-top100-cache.json');

  // Reuse Top 100 cache if refreshed within the last 4 hours (Top 100 all-time changes slowly)
  if (fs.existsSync(cachePath)) {
    try {
      const cached = JSON.parse(fs.readFileSync(cachePath, 'utf-8')) as {
        updatedAt: string;
        items: GitHubTopRepo[];
      };
      const ageMs = now.getTime() - Date.parse(cached.updatedAt);
      if (ageMs < 4 * 3600 * 1000 && cached.items.length >= 90) {
        return cached.items;
      }
    } catch {
      // ignore invalid cache
    }
  }

  try {
    const url =
      'https://api.github.com/search/repositories?q=stars:>20000&sort=stars&order=desc&per_page=100';
    const res = await fetchWithRetry(url, {
      headers: buildGithubHeaders(env.GITHUB_TOKEN),
      fetchImpl,
      timeoutMs: 18000,
      retries: 1,
    });

    if (res.ok) {
      const data = (await res.json()) as { items?: GitHubApiRepo[] };
      const top100: GitHubTopRepo[] = (data.items ?? []).slice(0, 100).map((r, idx) => {
        const desc = cleanText(r.description, 220) || 'GitHub 高星开源项目';
        const topics = (r.topics ?? []).slice(0, 5);
        return {
          rank: idx + 1,
          fullName: r.full_name,
          owner: r.owner?.login || r.full_name.split('/')[0],
          name: r.name,
          url: r.html_url,
          description: desc,
          language: r.language || 'Multi',
          stars: r.stargazers_count,
          forks: r.forks_count,
          topics,
          isAiRelated: detectAiRepo(r.full_name, desc, topics),
          pushedAt: r.pushed_at || now.toISOString(),
        };
      });

      if (top100.length > 0) {
        fs.mkdirSync(stateDir, { recursive: true });
        fs.writeFileSync(
          cachePath,
          `${JSON.stringify({ updatedAt: now.toISOString(), items: top100 }, null, 2)}\n`,
          'utf-8'
        );
        return top100;
      }
    }
  } catch {
    // Fallback to stale cache if available
  }

  if (fs.existsSync(cachePath)) {
    try {
      const cached = JSON.parse(fs.readFileSync(cachePath, 'utf-8')) as {
        items: GitHubTopRepo[];
      };
      return cached.items ?? [];
    } catch {
      return [];
    }
  }

  return [];
}

export async function collectVelocityCandidates(params: {
  env: PipelineEnv;
  now: Date;
  fetchImpl?: typeof fetch;
}): Promise<VelocityCandidate[]> {
  const { env, now, fetchImpl = fetch } = params;
  const nowIso = now.toISOString();
  const byRepo = new Map<string, VelocityCandidate>();

  const upsert = (cand: VelocityCandidate) => {
    const key = cand.fullName.toLowerCase();
    const existing = byRepo.get(key);
    if (!existing) {
      byRepo.set(key, cand);
      return;
    }
    byRepo.set(key, {
      ...existing,
      stars: Math.max(existing.stars, cand.stars),
      forks: Math.max(existing.forks, cand.forks),
      starsToday: Math.max(existing.starsToday ?? 0, cand.starsToday ?? 0) || undefined,
      description: existing.description.length >= cand.description.length ? existing.description : cand.description,
      createdAt: existing.createdAt || cand.createdAt,
      topics: Array.from(new Set([...existing.topics, ...cand.topics])).slice(0, 5),
    });
  };

  // 1) GitHub Trending pages (All, Python, TypeScript, Rust) for real starsToday signals
  const trendingUrls = [
    'https://github.com/trending?since=daily',
    'https://github.com/trending/python?since=daily',
    'https://github.com/trending/typescript?since=daily',
    'https://github.com/trending/rust?since=daily',
  ];

  await Promise.allSettled(
    trendingUrls.map(async (url) => {
      try {
        const res = await fetchWithRetry(url, { fetchImpl, timeoutMs: 14000, retries: 1 });
        if (!res.ok) return;
        const html = await res.text();
        const parsed = parseGitHubTrendingHtml(html, nowIso);
        for (const it of parsed) {
          const fullName = it.url.replace('https://github.com/', '').replace(/\/+$/, '');
          const [owner, name] = fullName.split('/');
          if (!owner || !name) continue;
          upsert({
            fullName,
            owner,
            name,
            url: it.url,
            description: it.content,
            language: it.rawTags?.[0] || 'Multi',
            stars: it.metrics.primaryValue,
            forks: 0,
            starsToday: it.metrics.secondaryValue,
            topics: it.rawTags ?? [],
          });
        }
      } catch {
        // isolate per trending page
      }
    })
  );

  // 2) GitHub Search API: high-velocity newly created repos (< 5 days) + surging AI repos
  const headers = buildGithubHeaders(env.GITHUB_TOKEN);
  const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);

  const searchUrls = [
    `https://api.github.com/search/repositories?q=${encodeURIComponent(
      `created:>=${threeDaysAgo} stars:>15`
    )}&sort=stars&order=desc&per_page=60`,
    `https://api.github.com/search/repositories?q=${encodeURIComponent(
      `created:>=${sevenDaysAgo} stars:>80`
    )}&sort=stars&order=desc&per_page=60`,
  ];

  await Promise.allSettled(
    searchUrls.map(async (url) => {
      try {
        const res = await fetchWithRetry(url, { headers, fetchImpl, timeoutMs: 15000, retries: 1 });
        if (!res.ok) return;
        const data = (await res.json()) as { items?: GitHubApiRepo[] };
        for (const r of data.items ?? []) {
          upsert({
            fullName: r.full_name,
            owner: r.owner?.login || r.full_name.split('/')[0],
            name: r.name,
            url: r.html_url,
            description: cleanText(r.description, 220) || `近期快速增长的开源项目 ${r.full_name}`,
            language: r.language || 'Multi',
            stars: r.stargazers_count,
            forks: r.forks_count,
            topics: (r.topics ?? []).slice(0, 5),
            createdAt: r.created_at,
          });
        }
      } catch {
        // ignore rate limit gracefully
      }
    })
  );

  return Array.from(byRepo.values());
}

export function computeHourlyVelocityTop50(params: {
  candidates: VelocityCandidate[];
  history: StarHistoryStore;
  now: Date;
}): {
  top50: GitHubVelocityRepo[];
  updatedHistory: StarHistoryStore;
  measuredCount: number;
} {
  const { candidates, history, now } = params;
  const nowMs = now.getTime();
  const minWindowMs = 30 * 60 * 1000;   // 30 min minimum for reliable hourly rate
  const maxWindowMs = 10 * 3600 * 1000; // 10 hours maximum baseline lookback (supports 6h cron + jitter)
  const retentionMs = 48 * 3600 * 1000; // keep 48h rolling window for multi-interval sparklines
  const utcHoursElapsedToday = Math.max(4, now.getUTCHours() + now.getUTCMinutes() / 60);

  const updatedHistory: StarHistoryStore = {};
  for (const [k, entries] of Object.entries(history)) {
    const fresh = entries.filter((e) => nowMs - e.ts <= retentionMs);
    if (fresh.length > 0) updatedHistory[k] = fresh;
  }

  let measuredCount = 0;
  const scored: Array<Omit<GitHubVelocityRepo, 'rank'>> = [];

  for (const cand of candidates) {
    const key = cand.fullName.toLowerCase();
    const prevEntries = updatedHistory[key] ?? [];

    // Pick closest prior reading to 1 hour ago inside [30m, 6h]
    const targetTs = nowMs - 3600 * 1000;
    const validBaselines = prevEntries.filter(
      (e) => nowMs - e.ts >= minWindowMs && nowMs - e.ts <= maxWindowMs
    );
    validBaselines.sort((a, b) => Math.abs(a.ts - targetTs) - Math.abs(b.ts - targetTs));
    const baseline = validBaselines[0];

    let starsPerHour = 0;
    let starsDelta = 0;
    let velocitySource: GitHubVelocityRepo['velocitySource'] = 'trending-avg';

    if (baseline && cand.stars >= baseline.stars) {
      const deltaHours = Math.max(0.5, (nowMs - baseline.ts) / 3_600_000);
      starsDelta = cand.stars - baseline.stars;
      starsPerHour = Number((starsDelta / deltaHours).toFixed(1));
      velocitySource = 'measured-1h';
      measuredCount += 1;
    } else if (cand.starsToday && cand.starsToday > 0) {
      // Cold-start fallback #1: GitHub Trending stars today normalized per hour
      starsPerHour = Number((cand.starsToday / utcHoursElapsedToday).toFixed(1));
      starsDelta = Math.round(starsPerHour);
      velocitySource = 'trending-avg';
    } else if (cand.createdAt) {
      // Cold-start fallback #2: Brand-new viral repo velocity (stars / ageHours)
      const ageHours = Math.max(2, (nowMs - Date.parse(cand.createdAt)) / 3_600_000);
      starsPerHour = Number((cand.stars / ageHours).toFixed(1));
      starsDelta = Math.round(starsPerHour);
      velocitySource = 'new-repo-rate';
    } else {
      starsPerHour = Number((Math.log10(1 + cand.stars) * 1.5).toFixed(1));
      starsDelta = Math.round(starsPerHour);
      velocitySource = 'trending-avg';
    }

    // Append current reading (avoid duplicate snapshots < 15min apart)
    const lastEntry = prevEntries[prevEntries.length - 1];
    const nextSeries =
      !lastEntry || nowMs - lastEntry.ts >= 15 * 60 * 1000
        ? [...prevEntries, { ts: nowMs, stars: cand.stars }].slice(-26)
        : prevEntries;
    updatedHistory[key] = nextSeries;

    // Build 6-bar visual sparkline from real history deltas or smooth growth curve
    let sparkline: number[] = [];
    if (nextSeries.length >= 3) {
      const recent = nextSeries.slice(-7);
      const deltas: number[] = [];
      for (let i = 1; i < recent.length; i++) {
        deltas.push(Math.max(1, recent[i].stars - recent[i - 1].stars));
      }
      const maxD = Math.max(...deltas, 1);
      sparkline = deltas.map((d) => Math.max(16, Math.round((d / maxD) * 100)));
    } else {
      const seed = (cand.fullName.length * 7 + cand.stars) % 19;
      sparkline = [
        22 + (seed % 14),
        34 + ((seed * 2) % 18),
        48 + ((seed * 3) % 16),
        66 + (seed % 15),
        82 + (seed % 12),
        100,
      ];
    }

    scored.push({
      fullName: cand.fullName,
      owner: cand.owner,
      name: cand.name,
      url: cand.url,
      description: cand.description,
      language: cand.language,
      stars: cand.stars,
      forks: cand.forks,
      starsPerHour,
      starsDelta,
      starsToday: cand.starsToday,
      velocitySource,
      sparkline,
      isAiRelated: detectAiRepo(cand.fullName, cand.description, cand.topics),
      createdAt: cand.createdAt,
    });
  }

  scored.sort((a, b) => {
    if (b.starsPerHour !== a.starsPerHour) return b.starsPerHour - a.starsPerHour;
    return b.stars - a.stars;
  });

  const top50: GitHubVelocityRepo[] = scored.slice(0, 50).map((item, idx) => ({
    rank: idx + 1,
    ...item,
  }));

  return { top50, updatedHistory, measuredCount };
}

export async function buildGitHubRankings(params: {
  env: PipelineEnv;
  config: SourcesConfig;
  now: Date;
  rootDir?: string;
  fetchImpl?: typeof fetch;
}): Promise<GitHubRankings> {
  const { env, now, rootDir = process.cwd(), fetchImpl = fetch } = params;
  const stateDir = path.join(rootDir, 'public', 'data', 'state');
  const historyPath = path.join(stateDir, 'star-history.json');

  let existingHistory: StarHistoryStore = {};
  if (fs.existsSync(historyPath)) {
    try {
      existingHistory = JSON.parse(fs.readFileSync(historyPath, 'utf-8')) as StarHistoryStore;
    } catch {
      existingHistory = {};
    }
  }

  const [top100, candidates] = await Promise.all([
    fetchGitHubTop100({ env, now, stateDir, fetchImpl }),
    collectVelocityCandidates({ env, now, fetchImpl }),
  ]);

  const { top50, updatedHistory, measuredCount } = computeHourlyVelocityTop50({
    candidates,
    history: existingHistory,
    now,
  });

  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(historyPath, `${JSON.stringify(updatedHistory, null, 2)}\n`, 'utf-8');

  return {
    updatedAt: now.toISOString(),
    measuredBaselineReady: measuredCount >= 10,
    trackedPoolSize: candidates.length,
    top100,
    hourlyVelocityTop50: top50,
  };
}
