import { useEffect, useState } from "react";

export type StudioTheme = "light" | "dark";
const KEY = "studio-theme";

function stored(): StudioTheme {
  try {
    return window.localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

/**
 * The studio's light or dark colours (`html.cv-studio` in app.css), remembered in this browser. The
 * classes go on <html>, so dialogs that portal to <body> follow, and come off when the canvas
 * editor closes: the section editor keeps its own colours.
 */
export function useStudioTheme(): [StudioTheme, () => void] {
  const [theme, setTheme] = useState<StudioTheme>(stored);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("cv-studio");
    root.classList.toggle("dark", theme === "dark");
    return () => root.classList.remove("cv-studio", "dark");
  }, [theme]);
  const flip = () =>
    setTheme((current) => {
      const next = current === "dark" ? "light" : "dark";
      try {
        window.localStorage.setItem(KEY, next);
      } catch {
        // Private mode: the choice lasts until the page closes.
      }
      return next;
    });
  return [theme, flip];
}
