import "@fontsource-variable/mona-sans";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { PRODUCT_SUMMARY, PRODUCT_TAGLINE } from "@/content/offer-copy";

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

export const viewport: Viewport = {
  themeColor: "#0a0f1c",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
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
