# Insights publishing and corrections

The production Worker webfolio-insights serves the blog, RSS, sitemap and both llms files. GitHub Pages serves the rest of the portfolio. The repository workflow runs hourly. Publishing is independent of GitHub runner timing. The Worker claims 01:45, 09:45 and 17:45 UTC (07:15, 15:15 and 23:15 India time). Two follow-up cron schedules recover interruptions. D1 enforces a unique article per slot. Recovery can catch up three slots at a time.

## What counts as ready

Check /blogs/health and the daily GitHub Actions summary together. ready counts eligible long-form articles, including the remaining emergency supply. reviewedReady counts fresh discovery articles in that supply. A successful workflow means the job ran. Look for an actual prepared record, its evidence and a matching cover before claiming replenishment. The goal is 60 articles with up to two extra discovery positions. A verified evergreen replacement can retire one older template while the safety supply is at least 30. The target is a ceiling, not a prediction of the approval rate.

News goes through primary and independent source checks. Incident coverage needs two independent domains as well as official evidence. A trend score is a discovery signal only. Documentation questions rotate across sources. New model drafts go through source mapping, structure checks, word counts, overlap checks and a separate model review. The automated format score is not a factual accuracy rating. Some external sources will be inaccessible, and a failed review can leave the inventory unchanged.

The case-study generator is a legacy emergency measure below nine drafts. It uses executable checks, but lacks the full review process for model articles. Automatic generation of additional World Bank comparisons is disabled. Cover generation uses AI and Pillow with a bounded daily budget, 768 by 432 WebP and a 70,000 byte ceiling. R2 stores the result. An emergency shared illustration covers generation delays.

## Monitoring and corrections

Review editorial_log for rejections, article_quality for fingerprints and dates, article_evidence for paragraph source mappings, article_updates for monitoring dates and source_health for content changes and broken URLs. The maintenance job checks up to 12 sources and five due articles per run. A changed source is a reason to investigate. News updates require corroboration, and automated documentation revisions apply only to eligible single-source guides. Other changes, including dataset revisions, need separate review. Avoid sending any account or reader data to a model.

Keep the slug and publication time when correcting an article. Save the old row in article_revisions, validate the correction and update the compressed body, title, description, word count, source list, modification time, evidence and fingerprint together. Restore only the affected revision if needed and regenerate its metadata. Verify canonical URL, actual cover, original publication time and updated dates in the sitemap, RSS, llms index and article. The full text feed includes the latest ten posts. Avoid flushing unrelated caches.

## Release checks

Run node --test blog-engine/worker.test.mjs with Node 24 and python3 blog-engine/discovery_test.py. Apply additive schema updates to ARCHIVE after preserving a private backup and testing a restore. Keep production snapshots out of Git. Deploy worker.mjs separately from GitHub with AI, ARCHIVE, BLOG and COVERS intact and verify all three schedules. Run python3 .github/tests/live.py from the repository root. Preserve the D1 slot cursor, R2 objects and versioned KV archives on rollback. Avoid deleting any existing revisions.

Review daily generation spend and throughput. If fewer than three articles qualify per day over a sustained period, inventory shrinks. Neither a full reserve nor free services guarantee uninterrupted future publication.
