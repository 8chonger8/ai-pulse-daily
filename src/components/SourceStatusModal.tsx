import { AnimatePresence, motion } from 'motion/react';
import { Activity, CheckCircle2, AlertTriangle, HelpCircle, X } from 'lucide-react';
import { PLATFORM_META, type DailySnapshot, type PlatformStatus } from '@shared/schema';

interface SourceStatusModalProps {
  open: boolean;
  snapshot: DailySnapshot | null;
  onClose: () => void;
}

function StatusBadge({ status }: { status: PlatformStatus['status'] }) {
  switch (status) {
    case 'ok':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono-tech text-[11px] text-emerald-400">
          <CheckCircle2 className="h-3 w-3" />
          LIVE
        </span>
      );
    case 'partial':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 font-mono-tech text-[11px] text-amber-400">
          <AlertTriangle className="h-3 w-3" />
          PARTIAL
        </span>
      );
    case 'demo':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2.5 py-0.5 font-mono-tech text-[11px] text-sky-400">
          DEMO 预览
        </span>
      );
    case 'unconfigured':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 font-mono-tech text-[11px] text-[var(--ink-muted)]">
          <HelpCircle className="h-3 w-3" />
          待配置 Key
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 font-mono-tech text-[11px] text-rose-400">
          ERROR
        </span>
      );
  }
}

export function SourceStatusModal({ open, snapshot, onClose }: SourceStatusModalProps) {
  return (
    <AnimatePresence>
      {open && snapshot && (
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
            className="relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--hairline)] px-6 py-4">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[var(--accent)]" />
                <h2 className="text-base font-bold text-[var(--ink-primary)]">
                  多平台采集监控与配置状态
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭监控面板"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[70vh] overflow-y-auto p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--hairline)] bg-[var(--bg-canvas)] px-4 py-3 font-mono-tech text-xs text-[var(--ink-secondary)]">
                <span>快照日期：{snapshot.date}</span>
                <span>
                  处理引擎：
                  {snapshot.aiMode === 'llm'
                    ? `LLM (${snapshot.llmModel ?? 'OpenAI Compat'})`
                    : '规则降级模式'}
                </span>
              </div>

              {snapshot.platformStatuses.map((s) => {
                const meta = PLATFORM_META[s.platform];
                return (
                  <div
                    key={s.platform}
                    className="rounded-xl border border-[var(--hairline)] p-4 transition hover:border-[var(--hairline-strong)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: meta.accentHex }}
                        />
                        <span className="text-sm font-semibold text-[var(--ink-primary)]">
                          {meta.label}
                        </span>
                        <span className="font-mono-tech text-xs text-[var(--ink-muted)]">
                          {s.provider}
                        </span>
                      </div>
                      <StatusBadge status={s.status} />
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono-tech text-[11px] text-[var(--ink-muted)]">
                      <span>
                        抓取 {s.fetchedCount} 条 → 精选保留 {s.keptCount} 条
                      </span>
                      <span>耗时 {s.durationMs} ms</span>
                    </div>

                    {s.message && (
                      <p className="mt-2 text-xs text-[var(--ink-secondary)]">{s.message}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
