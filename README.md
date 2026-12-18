# Pulse

[Open the live dashboard](https://pulse-ops-codechan892.warmmica512.chatgpt.site/) · [Inspect the usage API](https://pulse-ops-codechan892.warmmica512.chatgpt.site/api/usage)

A morning operations dashboard for eight services, October 1–30, 2026.

## Run locally

From the repository root with Node.js 20 or later, run `npm start` and open [the dashboard](http://127.0.0.1:3000). No dependency install, database, API keys or build step required. The server defaults to the local machine. HOST and PORT are optional overrides.

The live demo uses a Cloudflare Worker. Run `node build-worker.js` to package the same page and cleaned API response into `dist/server/index.js`. The worker embeds the snapshot at build time. Rebuild and redeploy to publish a new dataset.

## What to check first

Select **Inspect search**. From October 17–23 to October 24–30, its error rate rose from 0.84% to 2.70%. Search accounted for 42,156 of the 62,655 errors across all services in the final week (67.3%). Switch to **P95 latency** to see response time climb from 225 ms on October 20 to 1,389 ms on October 30. Start by checking search deployments and dependency latency around October 21, when the rise began. The snapshot alone cannot identify a cause.

Use the service and inclusive date filters to scope the whole dashboard. Hover, tap or focus the chart and use arrow keys to inspect a day. Orange dots mark partial totals. Gaps indicate missing readings. Search narrows just the table by service or region. Select a column heading to sort. The URL preserves filters, search and chart selection. Reset restores the overview.

## How to check it

Run `npm test` for nine automated checks. The server test starts a separate instance on a free port and checks the page, assets, API and rejected requests. The data tests cover duplicate handling, cost and latency gaps, weighted rates, comparison periods and the alert's share of all errors.

| Try this locally | Expected result |
| --- | --- |
| [All services](http://127.0.0.1:3000/) | 44,229,319 reported requests, 0.38% error rate, $16,713.25 recorded spend |
| [Search in the last week](http://127.0.0.1:3000/?service=search&from=2026-10-24&to=2026-10-30) | 1,564,182 requests and 42,156 errors |
| [Gateway on October 19](http://127.0.0.1:3000/?service=web-gateway&from=2026-10-19&to=2026-10-19) | Blank metrics and no trend comparison |
| [Search on October 9](http://127.0.0.1:3000/?service=search&from=2026-10-09&to=2026-10-09&metric=cost) | 273,809 requests with unknown cost |

## Implementation

1. At startup, server.js reads the supplied JSON and calls clean in usage.js. GET [/api/usage](http://127.0.0.1:3000/api/usage) returns cleaned rows, services, dates and audit notes. Restart after changing the file.
2. public/app.js filters the snapshot locally. At this size a single fetch keeps every view consistent. usage.js sums requests, divides total errors by total requests and sums priced entries in integer cents. Latest p95 comes from the last selected date. Daily percentiles cannot be combined into a period percentile from this data.
3. The error trend compares the last seven selected days with the previous seven. For shorter ranges each window uses half the selected days rounded down, ending on the final day. A rise of at least 0.5 percentage points triggers an alert. Rates and differences are calculated before rounding for display. A missing day or a period with zero requests suppresses the comparison for that service. The share of all errors appears only when the latest window has complete coverage across services.

## Data decisions

The original 241 rows are preserved in service-usage.json. Open **Data quality** for the six notes behind the 239 retained service-days.

| Observation | Treatment |
| --- | --- |
| Identical payments-api entry on Oct 12 | Counted once using service, region and date. |
| Conflicting Payments-API on Oct 19 | Normalized case and kept the canonical lowercase entry. Excluded the other 588,035 requests pending verification. |
| Missing web-gateway on Oct 19 | Left a gap. The conflicting row resembles gateway traffic but its identity is unverified. Aggregate totals are partial. |
| Missing media-resize and auth-api p95 on Oct 5 and 15 | Retained the other metrics and left latency unknown. |
| Search cost of −$130.28 on Oct 9 | Excluded only this amount pending confirmation of a credit. Spend covers 238 records. |

The parser assumes this snapshot's schema and one region per service. It fills the calendar between the first and last reported dates so fully missing days remain visible as gaps. The dashboard is a local viewer for a trusted file.

## What I would change

Replace the shared alert threshold with service-specific reliability targets and a minimum traffic requirement. A half-point rise means very different things for a low-volume reporting job and a busy gateway.
