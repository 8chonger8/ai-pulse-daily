import { XMLParser } from 'fast-xml-parser';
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

const rssXmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  processEntities: false,
  trimValues: true,
});

/**
 * Compliance & brand-safety filter for Xiaohongshu / Douyin viral remix topics:
 * excludes sensitive political, corruption, violent crime, disaster fatality, and war news.
 */
const SOCIAL_SAFE_BLOCK_RE =
  /习近平|李强|政治局|国务院|中纪委|双开|落马|腐败|违纪|审查调查|市委书记|省委|政协|人大常委会|外交部|国防部|解放军|台海|南海|导弹|空袭|枪击|凶杀|杀人|死刑|自杀|遇难|身亡|坠亡|失联|地震|洪水|火灾|疫情|反腐|党纪|老干部|统战|巡视组|逮捕|判刑|涉黑|诈骗团伙|赌博/i;

const TECH_CAREER_TAG_RE =
  /ai|人工智能|大模型|deepseek|openai|gpt|claude|gemini|机器人|招聘|求职|裁员|薪资|年薪|面试|职场|大厂|打工人|程序员|互联网|商业模式|消费/i;

const DEEP_EXPLANATORY_RE =
  /为什么|原因|背后|本质|真相|揭秘|揭露|深度|拆解|复盘|反思|困局|代价|逻辑|结构|矛盾|内幕|时代结束|过去了|凭什么|谁在|藏住了|如何应对|怎么选|普通人|淘汰|颠覆|泡沫|拐点/i;

const MASS_APPEAL_BOOST_RE =
  /ai|人工智能|大模型|deepseek|openai|gpt|claude|机器人|招聘|求职|裁员|薪资|年薪|面试|职场|大厂|打工人|普通人|副业|赚钱|创业|华为|苹果|小米|su7|特斯拉|马斯克|雷军|英伟达|手机|汽车|新能源|豪车|房价|教育|英语|上班|退休|消费|改革|吐槽|热议|争议|趋势|未来|免费|神器|颠覆|淘汰|效率|程序员|互联网|商业|品牌|算命|造车/i;

export function isSafeForSocialRemix(text: string): boolean {
  return !SOCIAL_SAFE_BLOCK_RE.test(text);
}

function stripArticleBoilerplate(rawHtmlOrText: string, maxLen = 1050): string {
  const cleaned = cleanText(rawHtmlOrText, maxLen + 300)
    .replace(/^本文来自微信公众号[:：]\s*[^，。\s]+(?:\s*[，,]\s*(?:作者|编辑|题图来自)[:：]\s*[^，。\s]+)*(?:\s*[，,]\s*原文标题[:：]\s*《[^》]+》)?/g, '')
    .replace(/^[（(][^）)]{0,50}(?:经授权发布|本文作者为|本文转自|来源[:：])[^）)]{0,30}[）)]\s*/g, '')
    .replace(/^文\s*[|｜/]\s*[^\s，。]{1,20}\s+/g, '')
    .replace(/原文标题[:：]\s*《[^》]+》/g, '')
    .replace(/(?:图片|题图|配图)(?:系|由|来源|来自)[^\s，。]{1,14}/g, '')
    .replace(/【导语】/g, '')
    .replace(/#欢迎关注爱范儿官方微信公众号[\s\S]*$/g, '')
    .replace(/更多精彩内容第一时间为您奉上。?/g, '')
    .replace(/^\s*[|｜•·—\-:：，,]+\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

function extractFirstImgUrl(rawHtml: string): string | undefined {
  const match = rawHtml.match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
  return match?.[1];
}

function asArray<T>(val: T | T[] | undefined): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

export function parseDeepEditorialRss(
  xml: string,
  sourceName: string,
  sourceTag: string,
  nowIso: string,
  maxItems = 8
): RawFeedItem[] {
  const doc = rssXmlParser.parse(xml) as {
    rss?: { channel?: { item?: Record<string, unknown> | Array<Record<string, unknown>> } };
  };
  const rawItems = asArray(doc?.rss?.channel?.item);
  const scored: Array<{ item: RawFeedItem; rank: number }> = [];

  for (let i = 0; i < Math.min(rawItems.length, 45); i++) {
    const entry = rawItems[i];
    const title = cleanText(typeof entry.title === 'string' ? entry.title : '', 140);
    const link = typeof entry.link === 'string' ? entry.link.trim() : '';
    if (!title || title.length < 8 || !link) continue;

    const rawEncoded =
      typeof entry['content:encoded'] === 'string' ? entry['content:encoded'] : '';
    const rawDesc = typeof entry.description === 'string' ? entry.description : '';
    const bestRawHtml = rawEncoded.length > rawDesc.length ? rawEncoded : rawDesc;

    const content = stripArticleBoilerplate(bestRawHtml, 1050);
    if (!isSafeForSocialRemix(`${title} ${content}`)) continue;
    // Require real factual substance (not empty link stubs)
    if (content.length < 36) continue;

    const pubRaw = typeof entry.pubDate === 'string' ? entry.pubDate : nowIso;
    const parsedPub = Date.parse(pubRaw);
    const publishedAt = Number.isNaN(parsedPub) ? nowIso : new Date(parsedPub).toISOString();
    const author =
      cleanText(
        typeof entry['dc:creator'] === 'string'
          ? entry['dc:creator']
          : typeof entry.author === 'string'
            ? entry.author
            : '',
        40
      ) || sourceTag;
    const thumb = extractFirstImgUrl(bestRawHtml);

    const hasDepth = DEEP_EXPLANATORY_RE.test(`${title} ${content.slice(0, 350)}`);
    const hasMassAppeal = MASS_APPEAL_BOOST_RE.test(`${title} ${content.slice(0, 350)}`);
    const hasTechCareer = TECH_CAREER_TAG_RE.test(`${title} ${content.slice(0, 350)}`);

    // Rank strongly for articles that combine mass relevance + clear root-cause explanation + rich text
    const rank =
      (hasDepth ? 32 : 0) +
      (hasMassAppeal ? 24 : 0) +
      (content.length >= 260 ? 22 : content.length >= 100 ? 12 : 0) -
      i * 0.45;

    const tags = [
      sourceTag,
      ...(hasDepth ? ['深度缘由拆解'] : ['深度观察']),
      ...(hasTechCareer ? ['科技职场热点'] : ['商业社会观察']),
    ];

    scored.push({
      rank,
      item: {
        id: stableHashId('hot-topics', `${sourceTag}:${link}`),
        platform: 'hot-topics',
        sourceName,
        title,
        content,
        url: link,
        author: { name: author },
        media: thumb ? { type: 'image', thumbnailUrl: thumb } : { type: 'none' },
        metrics: {
          primaryLabel: '深度热度',
          primaryValue: Math.round(92000 + rank * 800),
        },
        publishedAt,
        isLastHour: !Number.isNaN(parsedPub) && Date.now() - parsedPub <= 6 * 3600 * 1000,
        language: detectLanguage(`${title} ${content}`),
        rawTags: tags,
      },
    });
  }

  scored.sort((a, b) => b.rank - a.rank);
  return scored.slice(0, maxItems).map((s) => s.item);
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
      content: `头条实时热榜关注度达 ${Math.round(hotVal / 10000)} 万：「${title}」。该话题正在全网快速发酵，引发围绕利益平衡、执行落地与普通人切身体验的广泛热议。`,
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
    const desc = cleanText(entry.desc, 360);
    if (!title || title.length < 6 || !isSafeForSocialRemix(`${title} ${desc}`)) continue;
    const url = entry.url?.trim() || `https://www.baidu.com/s?wd=${encodeURIComponent(title)}`;
    const hotScore = Math.max(
      200000,
      Number(entry.hotScore ?? 0) || Math.max(500000, 4800000 - i * 160000)
    );
    const thumb = entry.img?.startsWith('http')
      ? entry.img.replace(/^http:\/\//i, 'https://')
      : undefined;

    items.push({
      id: stableHashId('hot-topics', `baidu:${title}`),
      platform: 'hot-topics',
      sourceName: '百度实时热搜榜',
      title,
      content:
        desc && desc.length >= 16
          ? desc
          : `百度热搜实时飙升话题：「${title}」，引发大量网友围绕背后原因与现实影响展开讨论。`,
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
    const body = cleanText(entry.content, 650);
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
      sourceName: `V2EX 深度热议 · ${nodeLabel}`,
      title,
      content:
        body && body.length >= 24
          ? body
          : `社区高热讨论帖（${replies} 条真实一线回复）：「${title}」，呈现了大量从业者与普通用户的真实经历和分歧。`,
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
      rawTags: [
        '一线实录',
        nodeLabel,
        ...(TECH_CAREER_TAG_RE.test(`${title} ${body}`) ? ['职场AI热点'] : []),
      ],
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

    const deepItems: RawFeedItem[] = [];
    const hotBoardItems: RawFeedItem[] = [];
    const activeSources: string[] = [];

    const tasks = [
      // 1) Huxiu Full-Text Deep Analysis RSS (richest facts + root-cause business/tech/society journalism!)
      (async () => {
        const res = await fetchWithRetry('https://www.huxiu.com/rss/0.xml', {
          fetchImpl,
          headers,
          timeoutMs: 12000,
          retries: 1,
        });
        if (!res.ok) return;
        const xml = await res.text();
        const parsed = parseDeepEditorialRss(xml, '虎嗅 · 深度商业与社会拆解', '虎嗅深度', nowIso, 6);
        if (parsed.length > 0) {
          activeSources.push('虎嗅深度');
          deepItems.push(...parsed);
        }
      })(),

      // 2) Ifanr Deep Consumer-Tech & AI Lifestyle Analysis
      (async () => {
        const res = await fetchWithRetry('https://www.ifanr.com/feed', {
          fetchImpl,
          headers,
          timeoutMs: 10000,
          retries: 1,
        });
        if (!res.ok) return;
        const xml = await res.text();
        const parsed = parseDeepEditorialRss(xml, '爱范儿 · AI 与消费趋势深评', '爱范儿', nowIso, 4);
        if (parsed.length > 0) {
          activeSources.push('爱范儿');
          deepItems.push(...parsed);
        }
      })(),

      // 3) TMTPost Industry & Workplace Deep Commentary
      (async () => {
        const res = await fetchWithRetry('https://www.tmtpost.com/rss.xml', {
          fetchImpl,
          headers,
          timeoutMs: 10000,
          retries: 1,
        });
        if (!res.ok) return;
        const xml = await res.text();
        const parsed = parseDeepEditorialRss(xml, '钛媒体 · 行业真相与职场观察', '钛媒体', nowIso, 4);
        if (parsed.length > 0) {
          activeSources.push('钛媒体');
          deepItems.push(...parsed);
        }
      })(),

      // 4) V2EX Hot Long-Form Practitioner Debates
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
            ...parsed.filter((p) => p.content.length >= 60 && MASS_APPEAL_BOOST_RE.test(`${p.title} ${p.content}`)),
            ...parsed.filter((p) => p.content.length >= 60 && !MASS_APPEAL_BOOST_RE.test(`${p.title} ${p.content}`)),
            ...parsed,
          ];
          const seen = new Set<string>();
          for (const it of prioritized) {
            if (seen.has(it.id)) continue;
            seen.add(it.id);
            deepItems.push(it);
            if (seen.size >= 4) break;
          }
        }
      })(),

      // 5) Baidu Realtime Hot Search (prefer entries that include real factual description)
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
          const richDescFirst = [
            ...parsed.filter((p) => !p.content.startsWith('百度热搜实时飙升')),
            ...parsed.filter((p) => p.content.startsWith('百度热搜实时飙升')),
          ];
          hotBoardItems.push(...richDescFirst.slice(0, 3));
        }
      })(),

      // 6) Toutiao Hot Board (keep top 3 safe mainstream hot topics as timely radar supplement)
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
          const prioritized = [
            ...parsed.filter((p) => MASS_APPEAL_BOOST_RE.test(p.title)),
            ...parsed.filter((p) => !MASS_APPEAL_BOOST_RE.test(p.title)),
          ];
          hotBoardItems.push(...prioritized.slice(0, 3));
        }
      })(),
    ];

    await Promise.allSettled(tasks);

    // Prioritize rich fact+cause deep articles first, then timely hot board items
    const merged = [...deepItems.slice(0, 14), ...hotBoardItems.slice(0, 5)].slice(0, 18);

    return {
      platform: 'hot-topics',
      provider: `深度热议与全网热榜直连 (${activeSources.join(' / ') || '无响应'})`,
      status: merged.length > 0 ? 'ok' : 'partial',
      items: merged,
      durationMs: Date.now() - started,
      message:
        merged.length > 0
          ? `已接入 ${activeSources.length} 个深度与热榜源，精选 ${merged.length} 篇带完整事实与缘由拆解的爆款素材`
          : '热榜与深度源暂时无响应',
    };
  },
};
