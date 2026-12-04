import type { ReactNode } from 'react';

interface SummaryPanelProps {
  title: string;
  /** Muted text at the top right, e.g. "October". */
  context?: ReactNode;
  /** The period the panel covers, as a pill at the top right, e.g. "Sep 1 – Nov 30, 2026". */
  timeframe?: ReactNode;
  /** True while newer figures load: the current ones stay, dimmed. */
  busy?: boolean;
  children: ReactNode;
}

export function SummaryPanel({ title, context, timeframe, busy, children }: SummaryPanelProps) {
  return (
    <section className="card summary-panel" aria-busy={busy || undefined}>
      <header className="summary-panel__header">
        <h2>{title}</h2>
        {context && <span className="summary-panel__context">{context}</span>}
        {timeframe && <span className="summary-panel__timeframe">{timeframe}</span>}
      </header>
      <div className="summary-panel__body">{children}</div>
    </section>
  );
}
