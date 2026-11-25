// Turns the Playwright JSON report of the live-site check into a short Markdown report.
// Usage: node scripts/live-report.mjs test-results/live.json
import { existsSync, readFileSync } from "node:fs";

const report = JSON.parse(readFileSync(process.argv[2], "utf8"));
const rows = [];

function walk(suite, trail) {
  const here = suite.title && !suite.title.endsWith(".ts") ? [...trail, suite.title] : trail;
  for (const spec of suite.specs ?? []) {
    for (const t of spec.tests ?? []) {
      const last = t.results?.at(-1);
      const status = last?.status ?? "skipped";
      const outcome =
        t.status === "flaky" ? "passed on retry" : status === "passed" ? "passed" : status;
      const error = (last?.error?.message ?? "")
        .replace(/\u001b\[[0-9;]*m/g, "")
        .split("\n")
        .filter(Boolean)
        .slice(0, 6)
        .join(" / ");
      const notes = (t.annotations ?? [])
        .filter((a) => a.description)
        .map((a) => `${a.type}: ${a.description}`)
        .join("; ");
      rows.push({
        area: here.join(" › "),
        name: spec.title.replace(" @mobile", ""),
        project: t.projectName,
        outcome,
        error,
        notes,
        ms: last?.duration ?? 0,
      });
    }
  }
  for (const child of suite.suites ?? []) walk(child, here);
}
for (const suite of report.suites ?? []) walk(suite, []);

const count = (o) => rows.filter((r) => r.outcome === o).length;
const failed = rows.filter((r) => !["passed", "passed on retry", "skipped"].includes(r.outcome));
const cell = (s) => String(s).replace(/\|/g, "\\|").slice(0, 400);

const out = [];
out.push("# Live site check");
out.push("");
out.push(`- Site: ${process.env.LIVE_URL ?? "https://taleofmusic.com"}`);
out.push(`- Date (UTC): ${new Date().toISOString().slice(0, 16).replace("T", " ")}`);
if (process.env.GITHUB_RUN_ID) {
  out.push(
    `- Run: ${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`,
  );
}
out.push(
  `- Result: **${failed.length === 0 ? "all checks passed" : `${failed.length} failed`}** — ${count("passed")} passed, ${count("passed on retry")} passed on retry, ${count("skipped")} skipped`,
);
const warmPath = "test-results/live-warmup.json";
if (existsSync(warmPath)) {
  const w = JSON.parse(readFileSync(warmPath, "utf8"));
  const s = (m) => `${(m.ms / 1000).toFixed(1)} s (status ${m.status || m.error})`;
  out.push(
    `- First request after a quiet spell: ${s(w.first)}; app running for ${w.uptimeSeconds ?? "?"} s; home page ${s(w.home)}, then ${s(w.again)}`,
  );
}
out.push("");
if (failed.length > 0) {
  out.push("## Failed");
  out.push("");
  for (const r of failed) {
    out.push(`- **${cell(r.area)} › ${cell(r.name)}** (${r.project}): ${cell(r.error)}`);
  }
  out.push("");
}
out.push("## All checks");
out.push("");
out.push("| Area | Check | Screen | Result | Time | Notes |");
out.push("| --- | --- | --- | --- | --- | --- |");
for (const r of rows) {
  out.push(
    `| ${cell(r.area)} | ${cell(r.name)} | ${r.project} | ${r.outcome} | ${(r.ms / 1000).toFixed(1)} s | ${cell(r.notes)} |`,
  );
}
process.stdout.write(`${out.join("\n")}\n`);
