import type { ReactNode } from 'react';

/** Touche clavier affichée (`Ctrl K`). */
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-md border border-kbd-line bg-kbd-bg px-1.5 py-0.5 font-mono text-[11px] text-kbd-ink">{children}</kbd>;
}
