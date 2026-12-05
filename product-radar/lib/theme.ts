/**
 * Colour theme shared by the server (root layout) and the theme button.
 * No choice stored: the system preference decides (CSS media query).
 */
export const THEME_COOKIE = "theme";
export const THEMES = ["dark", "light"] as const;
export type Theme = (typeof THEMES)[number];

/** Page colour of each theme, for the browser's theme-color. Keep in sync with app/globals.css. */
export const THEME_PAGE_COLOR: Record<Theme, string> = { dark: "#0a0f1c", light: "#f8f9fc" };

export function parseTheme(value: string | undefined | null): Theme | null {
  return value === "dark" || value === "light" ? value : null;
}
