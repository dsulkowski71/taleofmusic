# Live site check

- Site: https://taleofmusic.com
- Date (UTC): 2026-12-19 10:55
- Run: https://github.com/dsulkowski71/taleofmusic/actions/runs/50478394067
- Result: **2 failed** — 69 passed, 0 passed on retry, 0 skipped
- First request after a quiet spell: 0.8 s (status 200); app running for 25543 s; home page 0.5 s (status 200), then 0.2 s (status 200)

## Failed

- **every public page opens without errors › /charts** (desktop): Error: console: Failed to load resource: the server responded with a status of 404 () / expect(received).toEqual(expected) // deep equality / - Expected  - 1 / + Received  + 3 / - Array [] / + Array [
- **every public page opens without errors › /charts** (mobile): Error: console: Failed to load resource: the server responded with a status of 404 () / expect(received).toEqual(expected) // deep equality / - Expected  - 1 / + Received  + 3 / - Array [] / + Array [

## All checks

| Area | Check | Screen | Result | Time | Notes |
| --- | --- | --- | --- | --- | --- |
| server and database | health check answers and the database is reachable | desktop | passed | 1.4 s | health: {"status":"ok","version":"0.1.0","uptimeSeconds":25546,"timestamp":"2026-12-19T10:51:58.984Z","checks":{"database":"configured"},"release":"1797574809","databaseConnection":"ok"} |
| server and database | the home page answers within 3 seconds | desktop | passed | 1.6 s | timings-ms: 1221, 176, 224 |
| every public page opens without errors | / | desktop | passed | 6.7 s |  |
| every public page opens without errors | / | mobile | passed | 5.3 s |  |
| every public page opens without errors | /sets | desktop | passed | 12.2 s |  |
| every public page opens without errors | /sets | mobile | passed | 11.7 s |  |
| every public page opens without errors | /artists | desktop | passed | 8.3 s |  |
| every public page opens without errors | /artists | mobile | passed | 5.1 s |  |
| every public page opens without errors | /tracks | desktop | passed | 6.9 s |  |
| every public page opens without errors | /tracks | mobile | passed | 5.3 s |  |
| every public page opens without errors | /festivals | desktop | passed | 7.5 s |  |
| every public page opens without errors | /festivals | mobile | passed | 4.6 s |  |
| every public page opens without errors | /events | desktop | passed | 5.1 s |  |
| every public page opens without errors | /events | mobile | passed | 4.4 s |  |
| every public page opens without errors | /charts | desktop | failed | 5.2 s |  |
| every public page opens without errors | /charts | mobile | failed | 5.8 s |  |
| every public page opens without errors | /id-hunter | desktop | passed | 5.3 s |  |
| every public page opens without errors | /id-hunter | mobile | passed | 4.0 s |  |
| every public page opens without errors | /search?q=trance | desktop | passed | 5.9 s |  |
| every public page opens without errors | /search?q=trance | mobile | passed | 5.3 s |  |
| every public page opens without errors | /sign-in | desktop | passed | 3.2 s |  |
| every public page opens without errors | /sign-in | mobile | passed | 2.2 s |  |
| every public page opens without errors | /sign-up | desktop | passed | 3.3 s |  |
| every public page opens without errors | /sign-up | mobile | passed | 3.8 s |  |
| every public page opens without errors | /forgot-password | desktop | passed | 3.5 s |  |
| every public page opens without errors | /forgot-password | mobile | passed | 3.9 s |  |
| every public page opens without errors | /sets/new | desktop | passed | 3.4 s |  |
| every public page opens without errors | /sets/new | mobile | passed | 3.5 s |  |
| every public page opens without errors | /sets/new?url=https%3A%2F%2Fwww.mixcloud.com%2Fcybermauz%2Fcybermauz-in-the-mix-514-trance-session-xl%2F | desktop | passed | 3.9 s |  |
| every public page opens without errors | /sets/new?url=https%3A%2F%2Fwww.mixcloud.com%2Fcybermauz%2Fcybermauz-in-the-mix-514-trance-session-xl%2F | mobile | passed | 2.4 s |  |
| every public page opens without errors | /report | desktop | passed | 3.7 s |  |
| every public page opens without errors | /report | mobile | passed | 2.2 s |  |
| every public page opens without errors | /privacy | desktop | passed | 3.6 s |  |
| every public page opens without errors | /privacy | mobile | passed | 2.1 s |  |
| every public page opens without errors | /terms | desktop | passed | 3.2 s |  |
| every public page opens without errors | /terms | mobile | passed | 2.1 s |  |
| links | every link on the site leads to a working page | desktop | passed | 165.8 s | links: 3428 found, 120 opened |
| links | an unknown address shows the not-found page with status 404 | desktop | passed | 2.2 s |  |
| addresses and security | http and www lead to https://taleofmusic.com | desktop | passed | 6.4 s |  |
| addresses and security | security headers are sent | desktop | passed | 1.2 s |  |
| addresses and security | the editor panel asks for a password | desktop | passed | 1.7 s |  |
| addresses and security | member pages send visitors to sign in; moderation stays hidden | desktop | passed | 3.2 s |  |
| addresses and security | maintenance cannot be started without the token | desktop | passed | 0.6 s |  |
| addresses and security | plays from other websites are ignored | desktop | passed | 0.7 s |  |
| addresses and security | private files are not served | desktop | passed | 3.3 s |  |
| search engines | robots.txt and sitemap.xml are served | desktop | passed | 1.9 s |  |
| search engines | pages carry the right indexing tag, title, description and canonical | desktop | passed | 5.7 s |  |
| search engines | structured data on the home page is valid JSON | desktop | passed | 1.4 s |  |
| using the site | search finds results as you type and on the results page | desktop | passed | 6.6 s |  |
| using the site | a pasted Mixcloud link is recognised and visitors can add it without an account | desktop | passed | 1.3 s |  |
| using the site | the sign-in form refuses a wrong password with a clear message | desktop | passed | 2.7 s |  |
| using the site | a set page shows its tracklist and player (when sets exist) | desktop | passed | 5.8 s |  |
| using the site | static files are cached by browsers | desktop | passed | 2.4 s |  |
| accessibility | / passes automatic accessibility checks | desktop | passed | 10.6 s |  |
| accessibility | / passes automatic accessibility checks | mobile | passed | 5.7 s |  |
| accessibility | /sets passes automatic accessibility checks | desktop | passed | 15.3 s |  |
| accessibility | /sets passes automatic accessibility checks | mobile | passed | 10.8 s |  |
| accessibility | /charts passes automatic accessibility checks | desktop | passed | 8.6 s |  |
| accessibility | /charts passes automatic accessibility checks | mobile | passed | 6.8 s |  |
| accessibility | /sign-in passes automatic accessibility checks | desktop | passed | 5.9 s |  |
| accessibility | /sign-in passes automatic accessibility checks | mobile | passed | 2.9 s |  |
| accessibility | /sets/new passes automatic accessibility checks | desktop | passed | 4.9 s |  |
| accessibility | /sets/new passes automatic accessibility checks | mobile | passed | 4.0 s |  |
| screenshots | screenshot / | desktop | passed | 7.8 s |  |
| screenshots | screenshot / | mobile | passed | 5.4 s |  |
| screenshots | screenshot /sets | desktop | passed | 14.1 s |  |
| screenshots | screenshot /sets | mobile | passed | 11.1 s |  |
| screenshots | screenshot /charts | desktop | passed | 6.3 s |  |
| screenshots | screenshot /charts | mobile | passed | 5.3 s |  |
| screenshots | screenshot /sets/new | desktop | passed | 4.1 s |  |
| screenshots | screenshot /sets/new | mobile | passed | 4.0 s |  |
