"use client";

import { useEffect, useState } from "react";
import { THEME_KEY } from "@/components/ThemeSwitch";

/**
 * Corner light/dark toggle for the marketing templates. Uses the same saved
 * setting (html[data-theme] + localStorage) as the in-app Display mode switch.
 */
export function ThemeToggle() {
  const [dark, setDark] = useState<boolean | null>(null);

  useEffect(() => {
    const set = document.documentElement.dataset.theme;
    setDark(set ? set === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches);
  }, []);

  function flip() {
    const next = !dark;
    setDark(next);
    const t = next ? "dark" : "light";
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem(THEME_KEY, t); } catch {}
  }

  return (
    <button type="button" onClick={flip} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"} title={dark ? "Light theme" : "Dark theme"}
      style={{ position: "fixed", right: 18, bottom: 18, zIndex: 50, width: 48, height: 48, borderRadius: 999, border: "1px solid var(--line)",
        background: "var(--raised)", color: "var(--ink)", boxShadow: "0 6px 20px rgba(0,0,0,.18)", cursor: "pointer", display: "grid", placeItems: "center",
        visibility: dark === null ? "hidden" : "visible" }}>
      {dark ? (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.5" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
      ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21 14.5A9 9 0 0 1 9.5 3a9 9 0 1 0 11.5 11.5z" /></svg>
      )}
    </button>
  );
}
