# WebFolio Insights

The portfolio stays on GitHub Pages. Cloudflare Worker `webfolio-insights` serves only `tanishqsingh.in/blogs` and `tanishqsingh.in/blogs/*`, with KV namespace `webfolio-insights` and Workers AI binding `AI`. No new paid subscription or external AI key. The repository stores the Worker source and workflow; deploy the Worker through Cloudflare whenever its source changes (do not assume a Git push deploys it).

## Daily pipeline

The workflow runs at 07:15 IST (01:45 UTC); GitHub scheduled jobs may be delayed. It discovers recent items from official and independent publisher RSS, Google Trends RSS for India/US/GB, and GDELT for discovery. It skips days without matching primary and independent evidence. Public primary article text is retrieved where available, independent articles use public feed excerpts. It never bypasses paywalls. The Worker calls Llama 3.3 70B twice at most (writer and reviewer), with a daily attempt key. Sources are treated as untrusted text; citations are restricted to supplied sources. All drafts require editorial release, as automated verification is not a guarantee.

## Review and publish

1. Open [GitHub Actions](https://github.com/singhtanishq/WebFolio/actions/workflows/daily-blog.yml), open the latest Daily Insights run, and read the job summary. If the system skipped the day it does not publish.
2. Read the actual linked sources and confirm every claim, title, date, and attribution.
3. Run workflow manually using action=publish and the approved draft date (YYYY-MM-DD). This writes only the verified draft into the public index. A duplicate publication is rejected.
4. Alternatively, a reviewed editorial approval commit may update `blog-engine/editorial-approval.json` with the exact draft date and original slug; this triggers a release on main after validation. The initial article uses this workflow with a source-checked headline and revised explanatory text.
5. Review mode displays an existing draft; generate mode discovers a new one. Same-day attempts are limited, so retries after a failed generation may require the next day's run.

The GitHub OIDC access token must identify the exact repository ID, main branch, and daily-blog.yml workflow, with the dedicated audience. No persistent keys should be added to the public repository. Public GET routes cannot call AI or publish.

## Site links

- https://tanishqsingh.in/blogs/
- https://tanishqsingh.in/blogs/editorial/
- https://tanishqsingh.in/blogs/feed.xml
- https://tanishqsingh.in/blogs/sitemap.xml

## Zero-cost controls

Keep Cloudflare on Workers Free, use only standard public GitHub-hosted runners, and never add billing or paid model providers. A single daily generation attempt and maximum two calls constrain usage. Free-plan quota exhaustion stops processing; the system skips rather than using a paid fallback. Monitor Cloudflare daily account-wide quota and Actions runs. The Worker and KV quotas are shared with other account workloads. No change was made to contact-api or the Shadow AI assessment.

## Rollback

Remove the two blog-only Worker routes to stop serving the blog. Revert the integration commit in GitHub to remove navigation and sitemap links. Disable the daily workflow if stopping generation; retain KV for recovery. Do not alter existing portfolio DNS or other API Workers.
