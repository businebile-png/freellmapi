/**
 * Completes the standalone build (`output: "standalone"`): Next.js leaves the
 * static assets and the public folder out of .next/standalone on purpose.
 *   npm run build && node scripts/copy-standalone-assets.mjs
 *   PORT=3000 HOSTNAME=0.0.0.0 node .next/standalone/server.js
 */
import { cpSync, existsSync } from "node:fs";

if (!existsSync(".next/standalone/server.js")) {
  console.error("Run `npm run build` first (.next/standalone/server.js not found).");
  process.exit(1);
}
cpSync(".next/static", ".next/standalone/.next/static", { recursive: true });
if (existsSync("public")) cpSync("public", ".next/standalone/public", { recursive: true });
console.log("standalone assets copied");
