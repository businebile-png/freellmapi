import "@fontsource-variable/mona-sans";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { PRODUCT_SUMMARY, PRODUCT_TAGLINE } from "@/content/offer-copy";
import { parseTheme, THEME_COOKIE, THEME_PAGE_COLOR } from "@/lib/theme";

async function chosenTheme() {
  return parseTheme((await cookies()).get(THEME_COOKIE)?.value);
}

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: {
    default: "PRODUCT RADAR : étudiez un produit avant de le tester",
    template: "%s | PRODUCT RADAR",
  },
  description: PRODUCT_SUMMARY,
  applicationName: "PRODUCT RADAR",
  openGraph: {
    type: "website",
    locale: "fr_FR",
    siteName: "PRODUCT RADAR",
    title: `PRODUCT RADAR : ${PRODUCT_TAGLINE}`,
    description: PRODUCT_SUMMARY,
    images: [{ url: "/brand/og-1200x630.png", width: 1200, height: 630, alt: "PRODUCT RADAR" }],
  },
  robots: { index: true, follow: true },
};

export async function generateViewport(): Promise<Viewport> {
  const theme = await chosenTheme();
  if (theme) return { themeColor: THEME_PAGE_COLOR[theme], colorScheme: theme };
  return {
    themeColor: [
      { media: "(prefers-color-scheme: light)", color: THEME_PAGE_COLOR.light },
      { media: "(prefers-color-scheme: dark)", color: THEME_PAGE_COLOR.dark },
    ],
    colorScheme: "dark light",
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The stored choice is rendered by the server, so the page never flashes the other theme.
  const theme = await chosenTheme();
  return (
    <html lang="fr" data-theme={theme ?? undefined}>
      <body className="flex min-h-dvh flex-col">
        <a
          href="#contenu"
          className="sr-only rounded-sm bg-accent px-3 py-2 text-accent-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50"
        >
          Aller au contenu
        </a>
        {children}
      </body>
    </html>
  );
}
