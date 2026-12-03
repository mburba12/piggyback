# OCR and AI: what Piggyback uses and what it costs

Goal: the lowest running cost that still works. Prices are Anthropic list prices per million
tokens (Haiku 5.5: $0.10 in / $0.50 out; Opus 5.5: $4 in / $20 out).

| Job | System | Cost per use | Why |
|---|---|---|---|
| Receipt OCR + fields (store, time, lines, tax, total) | Claude Haiku 5.5, one vision call, JSON output (`src/lib/ai/receipt.ts`) | ≈ $0.0005 (≈ 1.5k image tokens + 400 out) | Reads and structures in one step. Google Vision ($1.50 / 1,000 after 1,000 free a month) or AWS Textract / Azure receipts (≈ $10 / 1,000) cost more and still need structuring. |
| Matching receipt lines to orders | Word matching on the server | $0 | Product names are known from the order; no model needed. |
| Product screenshot → name, size, price range | Claude Opus 5.5 + web search (`analyzeProduct`) | ≈ $0.02–0.05 + search fees | Needs today's shelf price. Option to cut cost: switch to Haiku without web search (≈ $0.0005) and rely on the price in the screenshot + the 10% buffer. |
| Restaurant confirmation check (paid? order #) | Claude Opus 5.5, no search | ≈ $0.01 | Can move to Haiku the same way. |
| Fraud signals | Rules in `src/lib/fraud.ts` | $0 | Counting rules are enough at this size. |
| Maps / GPS | Leaflet + OpenStreetMap tiles, browser GPS | $0 | Paid tiles only at scale. |

**Monthly estimate at 10,000 store orders / 3,000 trips:** receipts ≈ $1.50, product screenshots
≈ $200–500 with Opus + search (≈ $5 on Haiku). The product price check is the only real cost;
moving it to Haiku is a one-line change (`cheap: true`) if estimates stay accurate enough.

**No key set:** receipts are typed by the runner (total + tax), screenshots use the offline
estimate. Everything still works.
