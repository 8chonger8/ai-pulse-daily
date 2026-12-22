import { AnimatePresence, motion } from 'motion/react';
import { Globe, MapPin, Rss, Users, X } from 'lucide-react';
import type { KolDirectoryEntry } from '@shared/schema';

interface KolDirectoryModalProps {
  open: boolean;
  kolDirectory: KolDirectoryEntry[];
  onClose: () => void;
}

export function KolDirectoryModal({ open, kolDirectory, onClose }: KolDirectoryModalProps) {
  const chinaKols = kolDirectory.filter((k) => k.region === 'china');
  const globalKols = kolDirectory.filter((k) => k.region === 'global');

  const renderGroup = (title: string, icon: React.ReactNode, list: KolDirectoryEntry[]) => (
    <div>
      <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
        {icon}
        <span>
          {title} ({list.length})
        </span>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {list.map((kol) => (
          <div
            key={kol.id}
            className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-canvas)]/60 p-3.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono-tech text-xs font-bold text-white"
                  style={{ backgroundColor: kol.accentHex || '#FF4D2E' }}
                >
                  {kol.avatarFallback || kol.nameZh.slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[var(--ink-primary)]">
                    {kol.nameZh}
                  </div>
                  <div className="truncate text-[11px] text-[var(--ink-muted)]">{kol.role}</div>
                </div>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 font-mono-tech text-[10px] ${
                  kol.todayPostCount > 0
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-[var(--bg-subtle)] text-[var(--ink-muted)]'
                }`}
              >
                今日 {kol.todayPostCount} 条
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 font-mono-tech text-[10px] text-[var(--ink-muted)]">
              {kol.xHandle && (
                <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 border border-[var(--hairline)]">
                  @{kol.xHandle}
                </span>
              )}
              {kol.hasRss && (
                <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/10 px-1.5 py-0.5 text-emerald-400">
                  <Rss className="h-2.5 w-2.5" />
                  官博直连
                </span>
              )}
              {kol.focus.slice(0, 2).map((tag) => (
                <span
                  key={tag}
                  className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[var(--ink-secondary)]"
                >
                  #{tag}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/65 backdrop-blur-sm"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className="relative z-10 w-full max-w-3xl overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--hairline)] px-6 py-4">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[var(--accent)]" />
                <h2 className="text-base font-bold text-[var(--ink-primary)]">
                  国内外科技大V关注名录
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭大V名录"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[72vh] overflow-y-auto p-6 space-y-6">
              <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-canvas)] px-4 py-3 text-xs text-[var(--ink-secondary)] leading-relaxed">
                系统每天自动通过 <strong>官方博客 RSS/Atom（免费直连）</strong> +{' '}
                <strong>RSSHub / Tavily / Apify / TikHub（配置 Key 自动激活）</strong>{' '}
                采集以下大V的最新帖子与言论。您可随时编辑项目根目录的{' '}
                <code className="font-mono-tech rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[var(--accent)]">
                  config/kols.json
                </code>{' '}
                自由增删任何国内外科技博主。
              </div>

              {renderGroup('国内科技与 AI 大V', <MapPin className="h-3.5 w-3.5 text-[var(--accent)]" />, chinaKols)}
              {renderGroup('海外科技与 AI 大V', <Globe className="h-3.5 w-3.5 text-sky-400" />, globalKols)}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
