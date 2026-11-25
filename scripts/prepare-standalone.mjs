/**
 * Completes the Next.js standalone build so it can run on its own:
 * `next build` with `output: "standalone"` does not copy static assets,
 * so we copy `.next/static` and `public` into `.next/standalone`.
 *
 * Afterwards `.next/standalone` is the complete package to upload to SEOHOST
 * (startup file: server.js).
 */
import { cpSync, existsSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const standaloneDir = path.join(root, ".next", "standalone");

if (!existsSync(standaloneDir)) {
  console.error('[prepare-standalone] .next/standalone not found. Is output: "standalone" set?');
  process.exit(1);
}

const copies = [
  { from: path.join(root, ".next", "static"), to: path.join(standaloneDir, ".next", "static") },
  { from: path.join(root, "public"), to: path.join(standaloneDir, "public") },
  // Migration SQL, applied from the admin panel (System) on the server.
  { from: path.join(root, "drizzle"), to: path.join(standaloneDir, "drizzle") },
];

for (const { from, to } of copies) {
  if (!existsSync(from)) continue;
  cpSync(from, to, { recursive: true, force: true });
  console.info(
    `[prepare-standalone] copied ${path.relative(root, from)} -> ${path.relative(root, to)}`,
  );
}

console.info("[prepare-standalone] standalone package ready in .next/standalone");
