import { Swiper, SwiperSlide } from 'swiper/react';
import { EffectCoverflow, Keyboard, Pagination } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/effect-coverflow';
import 'swiper/css/pagination';
import { ArrowUpRight, Flame, Sparkles } from 'lucide-react';
import {
  PLATFORM_META,
  type DigestHighlight,
  type FeedItem,
} from '@shared/schema';
import { formatCompactCount } from '@/utils/format';

interface HighlightsSwiperProps {
  highlights: DigestHighlight[];
  itemsById: Map<string, FeedItem>;
  onInspectItem: (item: FeedItem) => void;
  focusMode: boolean;
}

export function HighlightsSwiper({
  highlights,
  itemsById,
  onInspectItem,
  focusMode,
}: HighlightsSwiperProps) {
  if (highlights.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mt-8">
      <div className="mb-3 flex items-end justify-between gap-4">
        <div>
          <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0070f3]">
            05 / FRONT PAGE CURATION
          </span>
          <h2 className="mt-0.5 text-lg sm:text-xl font-bold tracking-tight text-[var(--ink-primary)]">
            跨平台重磅精选 · 3D 轮播速览
          </h2>
        </div>
        <span className="hidden sm:inline-flex items-center gap-1.5 font-mono-tech text-[11px] text-[var(--ink-muted)]">
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
          左右滑动 / 键盘方向键切换
        </span>
      </div>

      <Swiper
        modules={[EffectCoverflow, Keyboard, Pagination]}
        effect={focusMode ? 'slide' : 'coverflow'}
        grabCursor
        centeredSlides={highlights.length >= 3}
        initialSlide={highlights.length >= 3 ? 1 : 0}
        slidesPerView={1.08}
        spaceBetween={16}
        breakpoints={{
          640: { slidesPerView: 1.6, spaceBetween: 20 },
          1024: { slidesPerView: 2.4, spaceBetween: 24 },
        }}
        coverflowEffect={{
          rotate: 10,
          stretch: 0,
          depth: 110,
          modifier: 1.15,
          slideShadows: false,
        }}
        keyboard={{ enabled: true }}
        pagination={{ clickable: true }}
        className="studio-swiper"
      >
        {highlights.map((hl, idx) => {
          const linkedItem = hl.itemId ? itemsById.get(hl.itemId) : undefined;
          const mainPlatform = hl.platforms[0] ?? linkedItem?.platform ?? 'github';
          const meta = PLATFORM_META[mainPlatform];

          return (
            <SwiperSlide key={`${hl.title}-${idx}`} className="!h-auto">
              <article
                onClick={() => {
                  if (linkedItem) onInspectItem(linkedItem);
                }}
                className="group relative flex h-full min-h-[224px] flex-col justify-between overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 transition-all duration-300 hover:border-[var(--hairline-strong)] cursor-pointer"
              >
                {/* Top subtle platform accent bar */}
                <div
                  className="absolute inset-x-0 top-0 h-[2px] opacity-85"
                  style={{ backgroundColor: meta.accentHex }}
                />

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-tech text-xs font-semibold text-[var(--ink-muted)]">
                        {String(idx + 1).padStart(2, '0')} / {String(highlights.length).padStart(2, '0')}
                      </span>
                      <span
                        className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
                        style={{
                          borderColor: `${meta.accentHex}44`,
                          backgroundColor: `${meta.accentHex}16`,
                          color: meta.accentHex,
                        }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: meta.accentHex }}
                        />
                        {meta.label}
                      </span>
                    </div>

                    {linkedItem && (
                      <span className="inline-flex items-center gap-1 font-mono-tech text-[11px] text-[var(--ink-secondary)]">
                        <Flame className="h-3.5 w-3.5 text-[var(--accent)]" />
                        AI {linkedItem.aiScore.toFixed(1)}
                      </span>
                    )}
                  </div>

                  <h3 className="mt-3.5 text-base sm:text-lg font-bold leading-snug text-[var(--ink-primary)] line-clamp-2 group-hover:text-[var(--accent)] transition-colors">
                    {hl.title}
                  </h3>

                  <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-[var(--ink-secondary)] line-clamp-3">
                    {hl.reason}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-[var(--hairline)] pt-3.5 text-xs">
                  <div className="font-mono-tech text-[var(--ink-muted)]">
                    {linkedItem ? (
                      <>
                        {linkedItem.metrics.primaryLabel}{' '}
                        <span className="font-semibold text-[var(--ink-primary)]">
                          {formatCompactCount(linkedItem.metrics.primaryValue)}
                        </span>
                        {linkedItem.metrics.secondaryLabel &&
                        (linkedItem.metrics.secondaryValue ?? 0) > 0 ? (
                          <span className="ml-2">
                            · {linkedItem.metrics.secondaryLabel}{' '}
                            {formatCompactCount(linkedItem.metrics.secondaryValue!)}
                          </span>
                        ) : null}
                      </>
                    ) : (
                      <span>跨平台编辑精选</span>
                    )}
                  </div>

                  {linkedItem && (
                    <a
                      href={linkedItem.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 font-medium text-[var(--ink-secondary)] hover:text-[var(--accent)] transition"
                    >
                      原文
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              </article>
            </SwiperSlide>
          );
        })}
      </Swiper>
    </section>
  );
}
