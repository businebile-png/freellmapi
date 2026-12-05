/**
 * Brand colours expressed in hex for surfaces outside the application
 * (Beacons product page, social visuals, PDF exports). The application itself
 * uses the OKLCH tokens declared in app/globals.css, which these values match.
 */
export const BRAND = {
  name: "PRODUCT RADAR",
  colors: {
    page: "#0A0F1C",
    surface: "#121A2B",
    surfaceRaised: "#18223A",
    rule: "#26324D",
    text: "#E8EDF7",
    textMuted: "#9AA6BD",
    accent: "#4C8DFF",
    accentInk: "#06101F",
    link: "#7FB0FF",
  },
} as const;
