# Verification report

- Commit: `c457637e446ecc0c5878f548e8db75818060344d`
- Run: https://github.com/dsulkowski71/taleofmusic/actions/runs/45647726881
- Date (UTC): 2026-11-25 15:40

## Tool versions

| Tool | Version |
| --- | --- |
| OS | Ubuntu 26.04.1 LTS |
| Node.js | v24.22.3 |
| pnpm | 10.34.9 |
| PostgreSQL server | 16.16 (Debian 16.16-1.pgdg13+1) |

## Checks

| # | Command | Exit code | Result |
| --- | --- | --- | --- |
| 1 | `pnpm install --frozen-lockfile` | 0 | VERIFIED |
| 2 | `pnpm lint` | 0 | VERIFIED |
| 3 | `pnpm format:check` | 0 | VERIFIED |
| 4 | `pnpm typecheck` | 0 | VERIFIED |
| 5 | `pnpm test` | 0 | VERIFIED |
| 6 | `pnpm db:check` | 0 | VERIFIED |
| 7 | `pnpm db:generate (no new migration expected)` | 0 | VERIFIED |
| 8 | `pnpm db:migrate (empty database)` | 0 | VERIFIED |
| 9 | `pnpm db:migrate (again, idempotent)` | 0 | VERIFIED |
| 10 | `pnpm test:db` | 0 | VERIFIED |
| 11 | `pnpm build` | 0 | VERIFIED |
| 12 | `standalone package complete (server.js, static, public)` | 0 | VERIFIED |
| 13 | `no .env files in the standalone package` | 0 | VERIFIED |
| 14 | `server secret not in browser files (.next/static)` | 0 | VERIFIED |
| 15 | `standalone server starts and answers /api/health` | 0 | VERIFIED |
| 16 | `playwright install chromium` | 0 | VERIFIED |
| 17 | `pnpm test:e2e` | 0 | VERIFIED |
| 18 | `pnpm audit --prod (known vulnerabilities)` | 0 | VERIFIED |

## Vulnerable packages (pnpm audit --prod)

| Severity | Package | Vulnerable | Patched | Via | Advisory |
| --- | --- | --- | --- | --- | --- |

## Output (last 25 lines of each command)

### 1. `pnpm install --frozen-lockfile` — exit 0

```
devDependencies:
+ @axe-core/playwright 4.14.1
+ @playwright/test 1.65.1
+ @tailwindcss/postcss 4.3.5
+ @testing-library/jest-dom 6.9.1
+ @testing-library/react 16.3.3
+ @types/node 24.19.2
+ @types/nodemailer 7.0.12
+ @types/pg 8.23.1
+ @types/react 19.3.0
+ @types/react-dom 19.3.0
+ @vitejs/plugin-react 6.3.0
+ drizzle-kit 0.31.11
+ eslint 9.39.5
+ eslint-config-next 16.4.6
+ eslint-config-prettier 10.1.8
+ jsdom 27.4.0
+ prettier 3.10.1
+ prettier-plugin-tailwindcss 0.8.1
+ tailwindcss 4.3.5
+ tw-animate-css 1.4.0
+ typescript 5.9.3
+ vitest 5.1.1

Done in 11.3s using pnpm v10.34.9
```

### 2. `pnpm lint` — exit 0

```

> taleofmusic@0.1.0 lint /home/runner/work/taleofmusic/taleofmusic
> eslint . --max-warnings 0

```

### 3. `pnpm format:check` — exit 0

```

> taleofmusic@0.1.0 format:check /home/runner/work/taleofmusic/taleofmusic
> prettier --check .

Checking formatting...
All matched files use Prettier code style!
```

### 4. `pnpm typecheck` — exit 0

```

> taleofmusic@0.1.0 typecheck /home/runner/work/taleofmusic/taleofmusic
> next typegen && tsc --noEmit

Generating route types...
✓ Types generated successfully
```

### 5. `pnpm test` — exit 0

```
 ✓ src/server/admin/basic-auth.test.ts (10 tests) 8ms
 ✓ src/server/search/rate-limit.test.ts (3 tests) 6ms
 ✓ src/lib/seo/metadata.test.ts (4 tests) 6ms
 ✓ src/lib/validation/common.test.ts (4 tests) 7ms
 ✓ src/features/community/report-schema.test.ts (2 tests) 8ms
 ✓ src/config/env.test.ts (5 tests) 8ms
 ✓ src/lib/errors.test.ts (3 tests) 5ms
 ✓ src/services/health.test.ts (2 tests) 5ms
 ✓ src/lib/text/normalize.test.ts (9 tests) 7ms
 ✓ src/server/auth/password.test.ts (1 test) 938ms
   ✓ password hashing (1)
     ✓ verifies the right password only, with a fresh salt each time 937ms
 ✓ src/components/ui/button.test.tsx (2 tests) 200ms
 ✓ src/lib/paging/page-param.test.ts (2 tests) 5ms
 ✓ src/lib/utils.test.ts (2 tests) 11ms

 Test Files  36 passed (36)
      Tests  316 passed (316)
   Start at  15:41:09
   Duration  34.36s (environment 60%, setup 17%, tests 13%, import 7%, transform 2%, worker 1%)

Environment  jsdom was created 36 times · 18.01s total, 60% of tracked time
             create it once per worker with pool: 'vmThreads' (keeps per-file isolation) or isolate: false (shares it across files)
             learn more: https://vitest.dev/guide/improving-performance#test-environments

```

### 6. `pnpm db:check` — exit 0

```

> taleofmusic@0.1.0 db:check /home/runner/work/taleofmusic/taleofmusic
> drizzle-kit check

No config path provided, using default 'drizzle.config.ts'
Reading config file '/home/runner/work/taleofmusic/taleofmusic/drizzle.config.ts'
Everything's fine 🐶🔥
```

### 7. `pnpm db:generate (no new migration expected)` — exit 0

```
stages 7 columns 0 indexes 2 fks
track_artists 4 columns 1 indexes 2 fks
tracks 12 columns 1 indexes 1 fks
venues 11 columns 1 indexes 1 fks
dj_set_artists 4 columns 1 indexes 2 fks
dj_sets 17 columns 4 indexes 5 fks
set_sources 13 columns 1 indexes 1 fks
tracklist_entries 14 columns 2 indexes 2 fks
content_reports 12 columns 1 indexes 1 fks
email_tokens 7 columns 1 indexes 1 fks
sessions 4 columns 1 indexes 1 fks
submission_events 9 columns 1 indexes 2 fks
submission_evidence 5 columns 1 indexes 1 fks
submission_votes 4 columns 0 indexes 2 fks
submissions 17 columns 4 indexes 4 fks
track_media_links 9 columns 1 indexes 3 fks
users 12 columns 0 indexes 0 fks
admin_audit_log 11 columns 2 indexes 1 fks
set_daily_views 3 columns 1 indexes 1 fks
set_likes 3 columns 1 indexes 2 fks
track_likes 3 columns 1 indexes 2 fks
view_salts 2 columns 0 indexes 0 fks
view_seen 2 columns 1 indexes 0 fks

No schema changes, nothing to migrate 😴
```

### 8. `pnpm db:migrate (empty database)` — exit 0

```

> taleofmusic@0.1.0 db:migrate /home/runner/work/taleofmusic/taleofmusic
> drizzle-kit migrate

No config path provided, using default 'drizzle.config.ts'
Reading config file '/home/runner/work/taleofmusic/taleofmusic/drizzle.config.ts'
Using 'pg' driver for database querying
[⣷] applying migrations...[2K[1G[⣯] applying migrations...[2K[1G[⣟] applying migrations...[2K[1G[✓] migrations applied successfully!```

### 9. `pnpm db:migrate (again, idempotent)` — exit 0

```

> taleofmusic@0.1.0 db:migrate /home/runner/work/taleofmusic/taleofmusic
> drizzle-kit migrate

No config path provided, using default 'drizzle.config.ts'
Reading config file '/home/runner/work/taleofmusic/taleofmusic/drizzle.config.ts'
Using 'pg' driver for database querying
[⣷] applying migrations...[2K[1G[✓] migrations applied successfully!```

### 10. `pnpm test:db` — exit 0

```
 ✓ src/server/sets/set-service.db.test.ts (9 tests) 309ms
 ✓ src/server/catalog/editing.db.test.ts (7 tests) 387ms
 ✓ src/server/sets/public-sets.db.test.ts (10 tests) 389ms
 ✓ src/server/auth/email-flows.db.test.ts (7 tests) 2829ms
   ✓ email links (5)
     ✓ reset the password and sign out other devices 693ms
   ✓ settings and profile (2)
     ✓ changes the password only with the current one, keeping this device signed in 914ms
 ✓ src/server/engagement/engagement.db.test.ts (4 tests) 831ms
   ✓ likes (1)
     ✓ likes once per member, can be undone, and ranks from three members 716ms
 ✓ src/server/community/reports.db.test.ts (4 tests) 748ms
   ✓ account deletion (1)
     ✓ needs the password and removes the account with its sessions 696ms
 ✓ src/server/charts/charts.db.test.ts (3 tests) 452ms
 ✓ src/server/community/media-links.db.test.ts (2 tests) 347ms

 Test Files  14 passed (14)
      Tests  113 passed (113)
   Start at  15:41:50
   Duration  24.97s (tests 57%, import 39%, transform 4%)

    Isolate  14 workers spawned · ~115ms startup each (spawn + environment, per file)
             at least ~1.50s faster with isolate: false — reuses workers across files instead of one per file

```

### 11. `pnpm build` — exit 0

```
├ ƒ /moderation/[id]
├ ○ /privacy
├ ƒ /report
├ ○ /robots.txt
├ ƒ /search
├ ƒ /sets
├ ƒ /sets/[slug]
├ ƒ /sets/new
├ ƒ /sign-in
├ ƒ /sign-up
├ ƒ /sitemap.xml
├ ○ /terms
├ ƒ /tracks
├ ƒ /tracks/[slug]
└ ƒ /venues/[slug]


ƒ Proxy (Middleware)

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand

[prepare-standalone] copied .next/static -> .next/standalone/.next/static
[prepare-standalone] copied public -> .next/standalone/public
[prepare-standalone] standalone package ready in .next/standalone
```

### 12. `standalone package complete (server.js, static, public)` — exit 0

```
51M	.next/standalone
```

### 13. `no .env files in the standalone package` — exit 0

```
```

### 14. `server secret not in browser files (.next/static)` — exit 0

```
```

### 15. `standalone server starts and answers /api/health` — exit 0

```
curl: (7) Failed to connect to localhost port 3100 after 1 ms: Could not connect to server
{"status":"ok","version":"0.1.0","uptimeSeconds":1,"timestamp":"2026-11-25T15:42:49.060Z","checks":{"database":"configured"}}```

### 16. `playwright install chromium` — exit 0

```
|                                                                                |   0% of 2.2 MiB
|■■■■■■■■                                                                        |  10% of 2.2 MiB
|■■■■■■■■■■■■■■■■                                                                |  20% of 2.2 MiB
|■■■■■■■■■■■■■■■■■■■■■■■■                                                        |  30% of 2.2 MiB
|■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■                                                |  40% of 2.2 MiB
|■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■                                        |  50% of 2.2 MiB
|■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■                                |  60% of 2.2 MiB
|■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■                        |  70% of 2.2 MiB
|■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■                |  80% of 2.2 MiB
|■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■        |  90% of 2.2 MiB
|■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■| 100% of 2.2 MiB
FFmpeg (playwright ffmpeg v1013) downloaded to /home/runner/.cache/ms-playwright/ffmpeg-1013
Downloading Chrome Headless Shell 159.0.8154.6 (playwright chromium-headless-shell v1255) from https://cdn.playwright.dev/builds/cft/159.0.8154.6/linux64/chrome-headless-shell-linux64.zip
|                                                                                |   0% of 125.7 MiB
|■■■■■■■■                                                                        |  10% of 125.7 MiB
|■■■■■■■■■■■■■■■■                                                                |  20% of 125.7 MiB
|■■■■■■■■■■■■■■■■■■■■■■■■                                                        |  30% of 125.7 MiB
|■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■                                                |  40% of 125.7 MiB
|■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■                                        |  50% of 125.7 MiB
|■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■                                |  60% of 125.7 MiB
|■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■                        |  70% of 125.7 MiB
|■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■                |  80% of 125.7 MiB
|■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■        |  90% of 125.7 MiB
|■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■■| 100% of 125.7 MiB
Chrome Headless Shell 159.0.8154.6 (playwright chromium-headless-shell v1255) downloaded to /home/runner/.cache/ms-playwright/chromium_headless_shell-1255
```

### 17. `pnpm test:e2e` — exit 0

```
> taleofmusic@0.1.0 test:e2e /home/runner/work/taleofmusic/taleofmusic
> playwright test


Running 102 tests using 1 worker
··········[WebServer] ⨯ Error [AppError]: Not found.
[WebServer]     at k (.next/server/chunks/ssr/[root-of-the-server]__0dges4-dlrrb5._.js:1:2087)
[WebServer]     at async n (.next/server/chunks/ssr/src_app_admin_page_tsx_2179ca-6szw48._.js:1:203) {
[WebServer]   code: 'NOT_FOUND',
[WebServer]   status: 404,
[WebServer]   details: undefined,
[WebServer]   digest: '605891700'
[WebServer] }
[WebServer] ⨯ Error [AppError]: Not found.
[WebServer]     at k (.next/server/chunks/ssr/[root-of-the-server]__0dges4-dlrrb5._.js:1:2087)
[WebServer]     at async r (.next/server/chunks/ssr/_0pcjr6mke8f7i._.js:1:710) {
[WebServer]   code: 'NOT_FOUND',
[WebServer]   status: 404,
[WebServer]   details: undefined,
[WebServer]   digest: '3497294343'
[WebServer] }
······································································
······················
  102 passed (1.8m)
::notice title=🎭 Playwright Run Summary::  102 passed (1.8m)
```

### 18. `pnpm audit --prod (known vulnerabilities)` — exit 0

```
No known vulnerabilities found
```
