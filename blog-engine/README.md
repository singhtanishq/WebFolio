# WebFolio Insights

Cloudflare Worker webfolio-insights serves /blogs/, the RSS feed, article sitemap, /llms.txt and /llms-full.txt. The rest of the portfolio stays on GitHub Pages. D1 stores articles, slot claims, queue cursors and image metadata. R2 stores WebP covers. KV holds verified compressed snapshots for older articles.

## Schedule and recovery

Cloudflare publishes at 01:45, 09:45 and 17:45 UTC (07:15, 15:15 and 23:15 India time). Unique slots and an atomic update prevent double publication. Every cron run checks a durable cursor and can catch up three missed slots. Recovery timestamps reflect actual publication time. The half-hour follow-up prioritizes recovery and leaves discovery time when stock is safe. The two-hour follow-up refills independently and cleans expired news.

GitHub runs hourly at minute 20 UTC. It uses short-lived OIDC credentials from the main branch workflow. Fresh discovery has two attempts per eight-hour slot with space above the 30-draft safety target. Current events require primary and independent evidence. Official documentation, matched World Bank observations and tested JavaScript examples provide alternatives. The two extra places are a ceiling for normal discovery. Low stock enables emergency retries within the daily budget. Source checks, automated review and word limits do not guarantee accuracy or originality.

The independent covers job handles published gaps first, then fallback artwork and upcoming drafts. It validates 768 by 432 WebP images under 70,000 bytes before R2 storage. Publication prefers covered posts, then news and documentation, then a different category. A temporary shared illustration protects the publishing schedule if custom generation lags.

## Operations

Run node --test blog-engine/worker.test.mjs with Node 24 and python3 blog-engine/discovery_test.py. Deploy worker.mjs as an ES module retaining AI, ARCHIVE, BLOG and COVERS and all three crons. Pushes run Actions but do not deploy the Worker. Check /blogs/health, the daily workflow summary and python3 .github/tests/live.py after deployment. The site quality schedule runs every four hours.

If a release misbehaves, roll back the Worker to the previous known-good version in Cloudflare, revert the corresponding Git commit, confirm all bindings and schedules, and re-run the workflow. Preserve the slot cursor and article rows. Verify feed, covers and discovery files. Never commit production exports or credentials. Before schema changes take a private D1 export and verify a restore into a separate database. Preserve R2 and KV objects separately. A code rollback cannot restore deleted data.

Monitor storage, AI and operation allowances, source availability, stale slots, cover gaps and repeated topics. The finite tutorial catalogue and data updates cannot promise indefinite publication. Older imported posts predate current length requirements.
