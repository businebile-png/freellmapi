import type { MetadataRoute } from "next";

export const dynamic = "force-dynamic";

const PUBLIC_PAGES: { path: string; priority: number }[] = [
  { path: "/", priority: 1 },
  { path: "/fonctionnalites", priority: 0.8 },
  { path: "/tarifs", priority: 0.8 },
  { path: "/faq", priority: 0.6 },
  { path: "/contact", priority: 0.5 },
  { path: "/inscription", priority: 0.5 },
  { path: "/conditions", priority: 0.3 },
  { path: "/remboursement", priority: 0.3 },
  { path: "/confidentialite", priority: 0.3 },
  { path: "/mentions-legales", priority: 0.3 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  return PUBLIC_PAGES.map((page) => ({ url: `${base}${page.path}`, changeFrequency: "monthly", priority: page.priority }));
}
