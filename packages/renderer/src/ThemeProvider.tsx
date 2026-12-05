import type { Theme } from "@site-builder/schema";
import type { CSSProperties, ReactNode } from "react";

// Quoted, so a font name from a document stays a name and cannot add CSS declarations.
const fontStack = (name: string) => `${JSON.stringify(name)}, system-ui, sans-serif`;

/** Exposes the site theme as `--site-*` CSS variables to everything inside it. */
export function ThemeProvider({ theme, children }: { theme: Theme; children: ReactNode }) {
  const variables = {
    "--site-bg": theme.colors.bg,
    "--site-ink": theme.colors.ink,
    "--site-accent": theme.colors.accent,
    "--site-font-heading": fontStack(theme.fonts.heading),
    "--site-font-body": fontStack(theme.fonts.body),
    "--site-radius": `${theme.radius}px`,
  } as CSSProperties;
  return (
    <div className="site-theme" style={variables}>
      {children}
    </div>
  );
}
