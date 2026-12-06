import type { ReactNode } from "react";

/**
 * The three panes under the top bar. Each pane has a minimum width and the row wraps: below about
 * 1130 px the panes drop onto their own lines, and on a phone they stack as left, preview, inspector.
 */
export function EditorLayout({
  top,
  left,
  centre,
  right,
}: {
  top: ReactNode;
  left?: ReactNode;
  centre?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      {top}
      <div className="flex flex-1 flex-wrap items-stretch">
        <nav
          aria-label="Pages and sections"
          className="flex flex-[1_1_248px] flex-col gap-5 border-r bg-card px-3 py-4"
        >
          {left}
        </nav>
        {/* The preview takes nearly all spare width: its grow factor is 999 against 1. */}
        <main className="flex min-w-0 flex-[999_1_560px] flex-col bg-preview">
          <h1 className="sr-only">Editor</h1>
          {centre}
        </main>
        <aside
          aria-label="Section settings"
          className="flex flex-[1_1_320px] flex-col border-l bg-card"
        >
          {right}
        </aside>
      </div>
    </div>
  );
}
