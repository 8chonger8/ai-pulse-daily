import { parseRssOrAtomXml } from './rss.js';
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

/**
 * Compliance & brand-safety filter for Xiaohongshu / Douyin viral remix topics:
 * excludes sensitive political, corruption, violent crime, disaster fatality, and war news
 * so auto-picked trending topics remain safe and engaging for creator accounts.
 */
const SOCIAL_SAFE_BLOCK_RE =
  /习近平|李强|政治局|国务院|中纪委|双开|落马|腐败|违纪|审查调查|市委书记|省委|政协|人大常委会|外交部|国防部|解放军|台海|南海|导弹|空袭|枪击|凶杀|杀人|死刑|自杀|遇难|身亡|坠亡|失联|地震|洪水|火灾|疫情|反腐|党纪|老干部|统战|巡视组|逮捕|判刑|涉黑|诈骗团伙|赌博/i;

const TECH_CAREER_TAG_RE =
  /ai|人工智能|大模型|deepseek|openai|gpt|claude|机器人|招聘|求职|裁员|薪资|年薪|面试|职场|大厂|打工人|程序员|互联网/i;

const MASS_APPEAL_BOOST_RE =
  /ai|人工智能|大模型|deepseek|openai|gpt|claude|机器人|招聘|求职|裁员|薪资|年薪|面试|职场|大厂|打工人|普通人|副业|赚钱|创业|华为|苹果|小米|su7|特斯拉|马斯克|雷军|英伟达|手机|汽车|新能源|豪车|房价|教育|英语|上班|退休|消费|改革|吐槽|热议|争议|趋势|未来|免费|神器|颠覆|淘汰|效率|程序员|互联网/i;

export function isSafeForSocialRemix(text: string): boolean {
  return !SOCIAL_SAFE_BLOCK_RE.test(text);
}

export interface ToutiaoHotEntry {
  ClusterId?: string | number;
  ClusterIdStr?: string;
  Title?: string;
  HotValue?: string | number;
  Label?: string;
  Url?: string;
  Image?: { url?: string };
}

export function parseToutiaoHotBoard(
  entries: ToutiaoHotEntry[],
  nowIso: string
): RawFeedItem[] {
  const items: RawFeedItem[] = [];
  for (const entry of entries) {
    const title = cleanText(entry.Title, 120);
    if (!title || title.length < 6 || !isSafeForSocialRemix(title)) continue;
    const rawUrl = entry.Url?.trim();
    if (!rawUrl) continue;

    // Strip bulky tracking query params from Toutiao trending URLs
    let cleanUrl = rawUrl;
    try {
      const u = new URL(rawUrl);
      cleanUrl = `${u.origin}${u.pathname}`;
    } catch {
      // keep raw
    }

    const hotVal = Math.max(100000, Number(entry.HotValue ?? 0) || 500000);
    const idKey = String(entry.ClusterIdStr || entry.ClusterId || title);
    const thumb = entry.Image?.url?.startsWith('http') ? entry.Image.url : undefined;
    const isHotTechOrCareer = TECH_CAREER_TAG_RE.test(title);

    items.push({
      id: stableHashId('hot-topics', `toutiao:${idKey}`),
      platform: 'hot-topics',
      sourceName: '今日头条 · 全网实时热榜',
      title,
      content: `全网实时热议焦点（热度 ${Math.round(hotVal / 10000)} 万）：「${title}」，引发大量网友围观讨论，正反两派观点正在评论区激烈交锋。`,
      url: cleanUrl,
      author: { name: '今日头条热榜' },
      media: thumb ? { type: 'image', thumbnailUrl: thumb } : { type: 'none' },
      metrics: {
        primaryLabel: '热度',
        primaryValue: hotVal,
      },
      publishedAt: nowIso,
      isLastHour: true,
      language: 'zh',
      rawTags: [
        '全网热榜',
        ...(isHotTechOrCareer ? ['科技职场热点'] : ['大众热议']),
        ...(entry.Label === 'hot' ? ['爆'] : []),
      ],
    });
  }
  return items;
}

export interface BaiduHotEntry {
  word?: string;
  desc?: string;
  hotScore?: string | number;
  url?: string;
  img?: string;
  isTop?: boolean;
}

export function parseBaiduHotBoard(entries: BaiduHotEntry[], nowIso: string): RawFeedItem[] {
  const items: RawFeedItem[] = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry.isTop) continue;
    const title = cleanText(entry.word, 120);
    const desc = cleanText(entry.desc, 260);
    if (!title || title.length < 6 || !isSafeForSocialRemix(`${title} ${desc}`)) continue;
    const url = entry.url?.trim() || `https://www.baidu.com/s?wd=${encodeURIComponent(title)}`;
    const hotScore = Math.max(200000, Number(entry.hotScore ?? 0) || Math.max(500000, 4800000 - i * 160000));
    const thumb = entry.img?.startsWith('http') ? entry.img.replace(/^http:\/\//i, 'https://') : undefined;

    items.push({
      id: stableHashId('hot-topics', `baidu:${title}`),
      platform: 'hot-topics',
      sourceName: '百度实时热搜榜',
      title,
      content:
        desc && desc.length >= 14
          ? desc
          : `百度热搜实时飙升话题：「${title}」，全网搜索热度持续攀升，引发广泛热议与围观。`,
      url,
      author: { name: '百度热搜' },
      media: thumb ? { type: 'image', thumbnailUrl: thumb } : { type: 'none' },
      metrics: {
        primaryLabel: '热搜指数',
        primaryValue: hotScore,
      },
      publishedAt: nowIso,
      isLastHour: true,
      language: 'zh',
      rawTags: [
        '百度热搜',
        TECH_CAREER_TAG_RE.test(`${title} ${desc}`) ? '科技职场热点' : '全民热议',
      ],
    });
  }
  return items;
}

export interface V2exHotEntry {
  id?: number;
  title?: string;
  content?: string;
  url?: string;
  replies?: number;
  created?: number;
  node?: { title?: string; name?: string };
  member?: { username?: string };
}

export function parseV2exHotTopics(entries: V2exHotEntry[], nowIso: string): RawFeedItem[] {
  const items: RawFeedItem[] = [];
  for (const entry of entries) {
    const title = cleanText(entry.title, 130);
    const body = cleanText(entry.content, 360);
    if (!title || title.length < 6 || !isSafeForSocialRemix(`${title} ${body}`)) continue;
    const replies = Number(entry.replies ?? 0);
    if (replies < 35) continue;

    const url = entry.url?.trim() || (entry.id ? `https://www.v2ex.com/t/${entry.id}` : '');
    if (!url) continue;

    const pubIso =
      typeof entry.created === 'number' && entry.created > 0
        ? new Date(entry.created * 1000).toISOString()
        : nowIso;
    const nodeLabel = entry.node?.title || '热议';

    items.push({
      id: stableHashId('hot-topics', `v2ex:${entry.id ?? title}`),
      platform: 'hot-topics',
      sourceName: `V2EX 热议 · ${nodeLabel}`,
      title,
      content:
        body && body.length >= 20
          ? body
          : `社区高热讨论帖（${replies} 条真实回复）：「${title}」，网友观点针锋相对，讨论度极高。`,
      url,
      author: {
        name: entry.member?.username ? `@${entry.member.username}` : 'V2EX 热议',
      },
      media: { type: 'none' },
      metrics: {
        primaryLabel: '热评',
        primaryValue: replies,
      },
      publishedAt: pubIso,
      isLastHour: Date.now() - Date.parse(pubIso) <= 6 * 3600 * 1000,
      language: detectLanguage(`${title} ${body}`),
      rawTags: ['社区热议', nodeLabel, ...(TECH_CAREER_TAG_RE.test(title) ? ['职场AI热点'] : [])],
    });
  }
  return items;
}

export const hotTopicsConnector: SourceConnector = {
  platform: 'hot-topics',
  async run(ctx: ConnectorContext): Promise<ConnectorResult> {
    const started = Date.now();
    const fetchImpl = ctx.fetchImpl ?? fetch;
    const nowIso = ctx.now.toISOString();
    const headers = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    };

    const collected: RawFeedItem[] = [];
    const activeSources: string[] = [];

    const tasks = [
      // 1) Toutiao Hot Board (millions-level mainstream hot topics)
      (async () => {
        const res = await fetchWithRetry(
          'https://www.toutiao.com/hot-event/hot-board/?origin=toutiao_pc',
          { fetchImpl, headers, timeoutMs: 10000, retries: 1 }
        );
        if (!res.ok) return;
        const json = (await res.json()) as { data?: ToutiaoHotEntry[] };
        const parsed = parseToutiaoHotBoard(json.data ?? [], nowIso);
        if (parsed.length > 0) {
          activeSources.push('头条热榜');
          // Prefer mass-appeal tech/career/consumer topics first, then top mainstream topics
          const prioritized = [
            ...parsed.filter((p) => MASS_APPEAL_BOOST_RE.test(p.title)),
            ...parsed.filter((p) => !MASS_APPEAL_BOOST_RE.test(p.title)),
          ];
          collected.push(...prioritized.slice(0, 6));
        }
      })(),

      // 2) Baidu Realtime Hot Search
      (async () => {
        const res = await fetchWithRetry(
          'https://top.baidu.com/api/board?platform=wise&tab=realtime',
          { fetchImpl, headers, timeoutMs: 10000, retries: 1 }
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          data?: { cards?: Array<{ content?: Array<{ content?: BaiduHotEntry[] }> }> };
        };
        const rawList = json?.data?.cards?.[0]?.content?.[0]?.content ?? [];
        const parsed = parseBaiduHotBoard(rawList, nowIso);
        if (parsed.length > 0) {
          activeSources.push('百度热搜');
          const prioritized = [
            ...parsed.filter((p) => MASS_APPEAL_BOOST_RE.test(`${p.title} ${p.content}`)),
            ...parsed.filter((p) => !MASS_APPEAL_BOOST_RE.test(`${p.title} ${p.content}`)),
          ];
          collected.push(...prioritized.slice(0, 5));
        }
      })(),

      // 3) V2EX Hot Discussions (workplace, AI, consumer tech debates)
      (async () => {
        const res = await fetchWithRetry('https://www.v2ex.com/api/topics/hot.json', {
          fetchImpl,
          headers,
          timeoutMs: 10000,
          retries: 1,
        });
        if (!res.ok) return;
        const json = (await res.json()) as V2exHotEntry[];
        const parsed = parseV2exHotTopics(Array.isArray(json) ? json : [], nowIso);
        if (parsed.length > 0) {
          activeSources.push('V2EX热议');
          const prioritized = [
            ...parsed.filter((p) => MASS_APPEAL_BOOST_RE.test(`${p.title} ${p.content}`)),
            ...parsed.filter((p) => !MASS_APPEAL_BOOST_RE.test(`${p.title} ${p.content}`)),
          ];
          collected.push(...prioritized.slice(0, 5));
        }
      })(),

      // 4) IT之家 mainstream consumer tech / AI / EV / big-tech news
      (async () => {
        const res = await fetchWithRetry('https://www.ithome.com/rss/', {
          fetchImpl,
          headers,
          timeoutMs: 10000,
          retries: 1,
        });
        if (!res.ok) return;
        const xml = await res.text();
        const rssItems = parseRssOrAtomXml(xml, 'hot-topics', 'IT之家 · 大众科技热点', nowIso)
          .filter((it) => isSafeForSocialRemix(`${it.title} ${it.content}`))
          .filter((it) => MASS_APPEAL_BOOST_RE.test(`${it.title} ${it.content}`));
        if (rssItems.length > 0) {
          activeSources.push('IT之家');
          collected.push(
            ...rssItems.slice(0, 4).map((it, idx) => ({
              ...it,
              metrics: { primaryLabel: '关注度', primaryValue: 85000 - idx * 8000 },
              rawTags: ['大众科技热点', 'IT之家'],
            }))
          );
        }
      })(),
    ];

    await Promise.allSettled(tasks);

    return {
      platform: 'hot-topics',
      provider: `全网大众热榜直连 (${activeSources.join(' / ') || '无响应'})`,
      status: collected.length > 0 ? 'ok' : 'partial',
      items: collected.slice(0, 18),
      durationMs: Date.now() - started,
      message:
        collected.length > 0
          ? `已接入 ${activeSources.length} 个大众热榜，精选 ${collected.length} 条非极客高热破圈话题`
          : '全网热榜暂时无响应',
    };
  },
};
