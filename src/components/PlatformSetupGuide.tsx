import { KeyRound, Terminal } from 'lucide-react';
import { PLATFORM_META, type PlatformId, type PlatformStatus } from '@shared/schema';

interface PlatformSetupGuideProps {
  platform: PlatformId;
  status?: PlatformStatus;
}

export function PlatformSetupGuide({ platform, status }: PlatformSetupGuideProps) {
  const meta = PLATFORM_META[platform];

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-[var(--hairline)] bg-[var(--bg-surface)] p-6 sm:p-8">
      <div className="flex items-center gap-3">
        <span
          className="flex h-10 w-10 items-center justify-center rounded-xl border"
          style={{
            borderColor: `${meta.accentHex}44`,
            backgroundColor: `${meta.accentHex}16`,
            color: meta.accentHex,
          }}
        >
          <KeyRound className="h-5 w-5" />
        </span>
        <div>
          <h3 className="text-base sm:text-lg font-bold text-[var(--ink-primary)]">
            {meta.label} 数据源尚未激活
          </h3>
          <p className="text-xs text-[var(--ink-muted)]">
            {status?.message ?? meta.setupSummary}
          </p>
        </div>
      </div>

      <div className="mt-5 space-y-3 text-sm text-[var(--ink-secondary)]">
        <p>{meta.setupSummary}</p>
        <div className="rounded-xl border border-[var(--hairline)] bg-[var(--bg-canvas)] p-4">
          <div className="flex items-center gap-1.5 font-mono-tech text-[11px] text-[var(--ink-muted)]">
            <Terminal className="h-3.5 w-3.5" />
            在本地 .env 或 GitHub Repository Secrets 中配置以下任一凭据即可自动激活：
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {meta.envHints.map((hint) => (
              <code
                key={hint}
                className="font-mono-tech rounded-lg border border-[var(--hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--accent)]"
              >
                {hint}
              </code>
            ))}
          </div>
        </div>
        <p className="text-xs text-[var(--ink-muted)]">
          提示：本地开发想提前预览 {meta.label} 卡片效果，可运行{' '}
          <code className="font-mono-tech rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[var(--ink-primary)]">
            npm run pipeline:demo
          </code>
          （会明确标注「示例预览」徽标，不影响生产模式真实性）。
        </p>
      </div>
    </div>
  );
}
