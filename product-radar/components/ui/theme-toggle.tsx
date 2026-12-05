"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { t } from "@/lib/i18n";
import { THEME_COOKIE, THEME_PAGE_COLOR, type Theme } from "@/lib/theme";

const LIGHT_QUERY = "(prefers-color-scheme: light)";

/** Theme in effect: the stored choice, or else the system preference. */
function currentTheme(): Theme {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === "light" || chosen === "dark") return chosen;
  return window.matchMedia(LIGHT_QUERY).matches ? "light" : "dark";
}

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const media = window.matchMedia(LIGHT_QUERY);
  media.addEventListener("change", onChange);
  return () => {
    observer.disconnect();
    media.removeEventListener("change", onChange);
  };
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${THEME_COOKIE}=${theme}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.setAttribute("content", THEME_PAGE_COLOR[theme]);
    meta.removeAttribute("media");
  }
}

/**
 * Switches between the dark and the light theme. The choice is kept in a
 * cookie so the server renders the next page in the same theme. Every
 * button on the page follows the same state.
 */
export function ThemeToggle({ variant = "icon", className = "" }: { variant?: "icon" | "row"; className?: string }) {
  // Before hydration the server cannot know the system preference; it renders the dark label and React corrects it.
  const theme = useSyncExternalStore(subscribe, currentTheme, () => "dark" as Theme);
  const next: Theme = theme === "dark" ? "light" : "dark";
  const label = next === "light" ? t().theme.toLight : t().theme.toDark;
  const Icon = next === "light" ? Sun : Moon;

  if (variant === "row") {
    return (
      <button
        type="button"
        onClick={() => applyTheme(next)}
        className={`flex min-h-10 w-full items-center gap-3 rounded-md px-3 text-sm text-muted hover:bg-raised hover:text-text ${className}`}
      >
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        {label}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => applyTheme(next)}
      aria-label={label}
      title={label}
      className={`inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-rule text-muted hover:border-rule-strong hover:text-text ${className}`}
    >
      <Icon className="size-4" aria-hidden="true" />
    </button>
  );
}
