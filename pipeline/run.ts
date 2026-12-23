import path from 'node:path';
import type {
  DailySnapshot,
  KolDirectoryEntry,
  PlatformId,
  PlatformStatus,
} from '../shared/schema.js';
import { loadKolsConfig, loadPipelineEnv, loadSourcesConfig } from './config.js';
import { buildDemoSocialResults } from './connectors/demo-social.js';
import { bilibiliConnector } from './connectors/bilibili.js';
import { douyinConnector } from './connectors/douyin.js';
import { githubConnector } from './connectors/github.js';
import { hackerNewsConnector } from './connectors/hackernews.js';
import { hotTopicsConnector } from './connectors/hot-topics.js';
import { huggingFaceConnector } from './connectors/huggingface.js';
import {
  attachKolMetaToItems,
  buildDemoKolRemarks,
  runKolTracker,
} from './connectors/kol.js';
import { redditConnector } from './connectors/reddit.js';
import { rssConnector } from './connectors/rss.js';
import type { ConnectorResult, RawFeedItem, SourceConnector } from './connectors/types.js';
import { xConnector } from './connectors/x.js';
import { xiaohongshuConnector } from './connectors/xiaohongshu.js';
import { youtubeConnector } from './connectors/youtube.js';
import { processCandidates } from './core/ai-processor.js';
import { dedupAndRankItems, loadRecentUrlSet } from './core/dedup-and-rank.js';
import { buildGitHubRankings } from './core/star-velocity.js';
import { getShanghaiDateString, writeDailySnapshot } from './core/storage.js';

function parseCliArgs(argv: string[]) {
  const withDemoSocial = argv.includes('--with-demo-social');
  const skipLlm = argv.includes('--skip-llm');
  const dateArg = argv.find((a) => a.startsWith('--date='))?.split('=')[1];
  return { withDemoSocial, skipLlm, dateArg };
}

async function main() {
  const started = Date.now();
  const { withDemoSocial, skipLlm, dateArg } = parseCliArgs(process.argv.slice(2));
  const now = new Date();
  const date = dateArg || getShanghaiDateString(now);

  const env = loadPipelineEnv();
  const config = loadSourcesConfig();
  const kolsConfig = loadKolsConfig();

  console.log(`\n[AI Pulse 6h] 启动每 6 小时多平台采集与增速测算管线 — 日期: ${date}`);
  console.log(
    `[AI Pulse Hourly] 关注国内外科技大V: ${kolsConfig.kols.length} 位 | LLM 模式: ${
      !skipLlm && env.LLM_API_KEY ? `启用 (${env.LLM_MODEL})` : '规则降级模式（未配置 LLM_API_KEY）'
    }`
  );

  const connectors: SourceConnector[] = [
    hotTopicsConnector,
    ...(config.github.enabled ? [githubConnector] : []),
    ...(config.x.enabled ? [xConnector] : []),
    ...(config.reddit?.enabled !== false ? [redditConnector] : []),
    youtubeConnector,
    bilibiliConnector,
    ...(config.douyin.enabled ? [douyinConnector] : []),
    ...(config.xiaohongshu.enabled ? [xiaohongshuConnector] : []),
    ...(config.hackernews.enabled ? [hackerNewsConnector] : []),
    ...(config.huggingface.enabled ? [huggingFaceConnector] : []),
    ...(config.rss.enabled ? [rssConnector] : []),
  ];

  const [settled, kolSummary, githubRankings] = await Promise.all([
    Promise.allSettled(connectors.map((c) => c.run({ config, env, now }))),
    runKolTracker({ kolsConfig, env, now }),
    buildGitHubRankings({ env, config, now }),
  ]);

  const resultsByPlatform = new Map<PlatformId, ConnectorResult>();
  settled.forEach((res, idx) => {
    const platform = connectors[idx].platform;
    if (res.status === 'fulfilled') {
      resultsByPlatform.set(platform, res.value);
    } else {
      resultsByPlatform.set(platform, {
        platform,
        provider: 'Unknown',
        status: 'error',
        items: [],
        durationMs: 0,
        message: res.reason instanceof Error ? res.reason.message : String(res.reason),
      });
    }
  });

  // Optional demo fallback ONLY for unconfigured or blocked platforms in demo preview mode
  if (withDemoSocial) {
    const missingSocial = (['x', 'reddit', 'douyin', 'xiaohongshu'] as PlatformId[]).filter((p) => {
      const r = resultsByPlatform.get(p);
      return !r || r.status === 'unconfigured' || r.items.length === 0;
    });
    const demoMap = buildDemoSocialResults(missingSocial, now);
    for (const [p, demoResult] of demoMap) {
      resultsByPlatform.set(p, demoResult);
    }
  }

  const platformItems: RawFeedItem[] = [];
  for (const result of resultsByPlatform.values()) {
    platformItems.push(...result.items);
  }

  let mergedRaw: RawFeedItem[] = attachKolMetaToItems(
    [...kolSummary.items, ...platformItems],
    kolsConfig.kols
  );

  if (withDemoSocial) {
    const existingKolIds = new Set(
      mergedRaw.map((i) => i.kolMeta?.kolId).filter((id): id is string => Boolean(id))
    );
    const demoKolItems = buildDemoKolRemarks(kolsConfig.kols, existingKolIds, now);
    mergedRaw = [...demoKolItems, ...mergedRaw];
  }

  const dailyDir = path.join(process.cwd(), 'public', 'data', 'daily');
  const recentUrls = loadRecentUrlSet(dailyDir, date, config.dedupLookbackDays);

  const rankedCandidates = dedupAndRankItems({
    items: mergedRaw,
    recentUrls,
    config,
    now,
  });

  const processed = await processCandidates({
    candidates: rankedCandidates,
    env,
    date,
    now,
    skipLlm,
  });

  const keptCountByPlatform = new Map<PlatformId, number>();
  const postCountByKol = new Map<string, number>();
  for (const item of processed.items) {
    keptCountByPlatform.set(item.platform, (keptCountByPlatform.get(item.platform) ?? 0) + 1);
    if (item.kolMeta?.kolId) {
      postCountByKol.set(item.kolMeta.kolId, (postCountByKol.get(item.kolMeta.kolId) ?? 0) + 1);
    }
  }

  const kolDirectory: KolDirectoryEntry[] = kolsConfig.kols.map((k) => ({
    id: k.id,
    name: k.name,
    nameZh: k.nameZh,
    region: k.region,
    role: k.role,
    focus: k.focus,
    avatarFallback: k.avatarFallback,
    accentHex: k.accentHex,
    xHandle: k.channels.xHandle,
    hasRss: Boolean(k.channels.rssUrl),
    todayPostCount: postCountByKol.get(k.id) ?? 0,
  }));

  const platformStatuses: PlatformStatus[] = Array.from(resultsByPlatform.values()).map((r) => ({
    platform: r.platform,
    provider: r.provider,
    status: r.status,
    fetchedCount: r.items.length,
    keptCount: keptCountByPlatform.get(r.platform) ?? 0,
    durationMs: r.durationMs,
    message: r.message,
  }));

  const snapshot: DailySnapshot = {
    date,
    generatedAt: now.toISOString(),
    refreshIntervalMinutes: 360,
    aiMode: processed.aiMode,
    llmModel: processed.llmModel,
    digest: processed.digest,
    platformStatuses,
    kolDirectory,
    githubRankings,
    dailyViralPick: processed.dailyViralPick,
    items: processed.items,
  };

  const paths = writeDailySnapshot({
    snapshot,
    maxArchiveDays: config.maxArchiveDays,
  });

  const totalKolPosts = processed.items.filter((i) => Boolean(i.kolMeta)).length;
  const totalVideos = processed.items.filter((i) => i.media?.type === 'video').length;
  console.log('\n[AI Pulse Hourly] 各平台与专项榜单采集摘要:');
  for (const s of platformStatuses) {
    console.log(
      `  - ${s.platform.padEnd(14)} | ${s.status.padEnd(12)} | 抓取 ${String(s.fetchedCount).padStart(2)} -> 保留 ${String(
        s.keptCount
      ).padStart(2)} | ${s.durationMs}ms | ${s.provider}${s.message ? ` (${s.message})` : ''}`
    );
  }
  console.log(
    `  - ${'video-radar'.padEnd(14)} | ok           | 站内可播视频共 ${String(totalVideos).padStart(2)} 条 (含大V发言 / AI趋势 / 招聘职场)`
  );
  console.log(
    `  - ${'tech-kols'.padEnd(14)} | ${kolSummary.items.length > 0 ? 'ok'.padEnd(12) : 'partial'.padEnd(12)} | 直连 ${String(
      kolSummary.liveRssHits + kolSummary.socialHits
    ).padStart(2)} -> 大V言论 ${String(totalKolPosts).padStart(2)} 条 | ${kolSummary.durationMs}ms`
  );
  console.log(
    `  - ${'gh-rankings'.padEnd(14)} | ok           | 全站 Top100: ${githubRankings.top100.length} 项 | 1h 增速 Top50: ${githubRankings.hourlyVelocityTop50.length} 项 (追踪池 ${githubRankings.trackedPoolSize} 仓库, ${
      githubRankings.measuredBaselineReady ? '实测1h差分' : '冷启动均速估算'
    })`
  );
  if (processed.dailyViralPick) {
    console.log(
      `  - ${'viral-pick'.padEnd(14)} | ok           | 爆款指数 ${processed.dailyViralPick.viralScore}/100 | ${processed.dailyViralPick.sourceTitle.slice(0, 44)}`
    );
  }
  console.log(
    `\n[AI Pulse Hourly] 完成! 共生成 ${processed.items.length} 条精选情报 + GitHub 双榜单，总耗时 ${(
      (Date.now() - started) /
      1000
    ).toFixed(2)}s`
  );
  console.log(`[AI Pulse Hourly] 快照已写入: ${paths.dailyPath}`);
}

main().catch((err) => {
  console.error('[AI Pulse Hourly] 管线运行失败:', err);
  process.exit(1);
});
