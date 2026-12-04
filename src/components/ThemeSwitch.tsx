"use client";

import { useEffect, useState } from "react";

type Theme = "system" | "light" | "dark";
const KEY = "pb-theme";
export const THEME_KEY = KEY;

/** Runs before paint (inlined in the root layout) so a saved theme never flashes. */
export const THEME_BOOT = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export function ThemeSwitch() {
  const [theme, setTheme] = useState<Theme>("system");
  useEffect(() => {
    const t = localStorage.getItem(KEY);
    if (t === "light" || t === "dark") setTheme(t);
  }, []);

  function pick(t: Theme) {
    setTheme(t);
    const root = document.documentElement;
    if (t === "system") {
      localStorage.removeItem(KEY);
      delete root.dataset.theme;
    } else {
      localStorage.setItem(KEY, t);
      root.dataset.theme = t;
    }
  }

  return (
    <div className="seg" role="group" aria-label="Display mode">
      {(["light", "dark", "system"] as const).map((t) => (
        <button key={t} type="button" aria-pressed={theme === t} onClick={() => pick(t)}>
          {t === "light" ? "Light" : t === "dark" ? "Dark" : "Auto"}
        </button>
      ))}
    </div>
  );
}
