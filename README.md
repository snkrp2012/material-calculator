# Alloy — China → Cambodia material calculator

A responsive React website for China → Cambodia procurement. The default examples are **Aluminum / tonne** and **Copper / tonne**, with **one tonne each**, priced in **Chinese yuan (CNY)**. Their editable material prices use the dated SMM reference snapshots, not delivered supplier quotes.

The new sample workspace uses the `alloy-quotation-tonnes-v2` localStorage entry. Older cable quotations remain untouched in `alloy-quotation-v1`. The original screenshot's USD 490,235.42 total is retained as a regression-test fixture only.

**Yuan price alignment:** USD/CNY now comes from [SMM's RMB base exchange rate](https://www.metal.com/rmb-base-exchange-rate), whose public headline showed **6.6944 on 22 Dec 2026**, rather than a separate FX provider. Using that rate, aluminum's USD 2,947.24/tonne headline displays as **CNY 19,730.00/tonne** (explicitly labeled converted). Copper uses the user's exact reported **CNY 97,750/tonne**, labeled reported rather than live-fetched; conversion of the rounded USD headline would give 97,750.02. Only untouched old sample/default-rate values are upgraded; custom material prices and non-default FX inputs are preserved. Money is rounded in the selected quotation currency to avoid double-rounding through USD cents.

## Run

Use **Node.js 24 LTS** (see `.nvmrc`); Node.js 22.12+ is required.

```powershell
npm install
npm run dev
```

Open **http://localhost:5173**. Vite proxies `/api` to the Express server on port 3001.

For a production build:

```powershell
npm run build
npm start
```

Open **http://localhost:3001**. Set `PORT` to change the production port. Deploy as a Node web service, not only as static files, to retain market refresh.

## Deployment

### Netlify

Connect the repository to Netlify and deploy from the project root. `netlify.toml`
sets Node 24, `npm run build`, the `dist` publish directory and the functions
directory. Uploading `dist` alone omits the API and hourly job.

Check `/api/health` for `{"ok":true}` and `/api/history` for JSON observations.
The production deploy collects hourly and **Save latest prices** collects on demand.
Netlify Blobs stores public prices across deploys. An empty store starts with
the 12 public observations from December 22–23, 2026 in `server/history-seed.json`.
The local `data/price-history.json` stays separate. Only successful provider
responses add observations. Check the `collect-prices` function logs for failures.

### Docker Compose (recommended)

Install Docker with Compose, then run:

```sh
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 app
```

The app is bound to **127.0.0.1:3001**. Put an HTTPS reverse proxy such as Caddy
or Nginx in front of it for public access. If the proxy runs in another container,
connect it to the Compose network and forward to `app:3001`.
The image runs as a non-root user and includes a `/api/health` health check.
The named `price-history` volume preserves observations across image updates.
Do **not** run `docker compose down -v` unless you intend to delete saved history.
Export saved history from the app and back up the volume before upgrades.

### Other Node hosting

- Runtime: Node 24; install/build: `npm ci && npm run check`.
- Start: `npm start`; set `NODE_ENV=production` and the platform's `PORT`.
- Mount a persistent writable disk and set `HISTORY_FILE` to an absolute file
  path on it (for example `/var/lib/alloy/price-history.json`).
- Run **one instance/worker** per history file. Do not enable horizontal scaling
  with the JSON store. Ephemeral/serverless hosting loses history and cannot
  guarantee hourly collection.
- Configure the platform health check as `GET /api/health`. This checks process
  availability, not upstream providers or history-disk health; check the history
  panel and logs for those failures.
- Allow at least 30 seconds for graceful shutdown and outbound HTTPS to the
  documented SMM/UFSOO sources.

`.env.example` documents supported settings. Supply them through your host,
shell, or container; the app does not automatically load `.env` files.

### Release checks

```sh
npm ci
npm run check
npm audit --omit=dev
npx playwright install chromium
npm run test:e2e
```

To run browser tests against the **built production server**, first run
`npm run build`, then in PowerShell:

```powershell
$env:PLAYWRIGHT_PRODUCTION = "1"
npm run test:e2e
Remove-Item Env:PLAYWRIGHT_PRODUCTION
```

Before public release, configure HTTPS/domain, verify source-data reuse licensing,
and confirm that shared, unauthenticated market history is suitable. Quotations
remain browser-local; there is no login or private server-side workspace.

## Features

- Add, edit, search, and delete per-tonne material quotation lines.
- Supplier-quoted EXW, FOB Shanghai and CIF Sihanoukville pricing.
- Optional EXW-based cost build-up: origin charges, ocean freight and insurance, allocated by EXW line value.
- Metal/FX adjustment formula adapted to kg of metal per tonne. One tonne = 1,000 kg.
- Cambodia duty, special tax, VAT, destination cost and deposit estimates.
- USD, CNY and KHR summary display.
- Chinese yuan (CNY / ¥) is the default for market references, material lines, totals, material editing and origin/destination costs. **Ocean freight defaults to a USD display and is always entered/exported in USD**, independently of the material currency; its ↔ button can show that individual price in yuan. Source surcharges default to CNY and can likewise be viewed in USD. Calculations convert freight at the configured rate when including it in quotation totals. The selected material currency is saved locally, and unchanged edits preserve original precision.
- Local-device autosave; CSV export; browser print/save-to-PDF.
- Responsive navigation, accessible forms/dialogs, reduced-motion and print styles.
- Ocean-freight listing for Shanghai → Sihanoukville from the user-provided UFSOO page: 20GP, 40GP and 40HQ rates, carrier/routing, listed transit and validity dates, separate CNY surcharges, manual refresh and clearly labeled snapshot fallback. Listed prices never change the calculation automatically.
- **Per-price ↔ exchange buttons** on market references, material unit prices/subtotals, freight listings, every listed surcharge, quotation summaries, taxes, deposits and adjusted totals. Each display independently switches between CNY and USD using the configured current CNY/USD rate. Conversion always starts from the original full-precision amount, never the last rounded display. These switches do not edit inputs, recalculate the quotation in a different currency, alter saved data or change CSV export currency. Freight still defaults to USD, surcharges/materials to CNY; the global quotation selector sets default material/summary display and export currency. Local switches reset on page reload or when that price's default currency changes. Print hides the buttons but retains the chosen price displays.
- **Price history from today:** persistent daily observations, Today / Last 7 days / Last 30 days / All saved filters, a gap-aware chart, original source dates/validity, per-observation currency conversion and raw CSV backup. No historical account or upload is needed to begin recording.

### Price-history recording and storage

The server records successfully retrieved **aluminum USD/tonne, copper USD/tonne, SMM USD/CNY and UFSOO 20GP / 40GP / 40HQ base USD/container prices**. Recording happens at server startup, on successful source API refresh and every hour **only while the Node server is running**. The latest successful observation per series per **UTC day** is retained. Source data may be cached for 15 minutes.

- The first observation is saved now, not backdated to the provider's quote date. Missed dates and past weeks/months remain empty; no backfill or interpolation is invented.
- Fallback snapshots, yesterday's cached retrievals and the manually reported copper CNY reference are **not** recorded as new live prices. History uses the fetched USD benchmark, so converting the rounded USD copper price can differ from the manual yuan reference by a few cents.
- Quote dates, observed dates and freight listing validity are separate. A retrieved freight offer can be expired; saving it never extends its listed validity.
- Yuan history uses the FX observation saved on the **same observed day**, not today's FX. If that day's FX is unavailable, the UI offers the original USD value rather than inventing a conversion.
- Fees/surcharges and user quotation/project inputs are not collected into price history.

The JSON file is **`data/price-history.json`** by default. Set **`HISTORY_FILE`** to an absolute path on persistent storage when deploying. Run one writer/server process per history file. Writes are serialized and atomically replace the file; malformed existing history is reported rather than discarded. Restarting the server or changing browsers preserves the file, but deleting it, replacing the deployment disk or using an ephemeral hosting filesystem will lose history. Keep a backup using **Export saved history** and back up the JSON file.

Endpoints: `GET /api/history` reads saved observations; `POST /api/history/collect` saves the latest available current quotes; source endpoints also save eligible observations. Failed history writes do not break the current-price calculator. This local app has no account isolation: price history on a server is shared across its browsers; quotation edits remain browser-local.

### Freight source and scope

[UFSOO's exact-route listing](https://en.ufsoo.com/fcl/shanghai-to-sihanoukville-oocl-1294173-7683.html), observed **22 Dec 2026**, lists **OOCL via Singapore**, transit **14 days**, effective **19 Dec 2026** through **16 Jan 2027**:

| Container | Listed ocean freight | At 6.6944 CNY/USD |
|---|---:|---:|
| 20GP | USD 695 | CNY 4,652.61 |
| 40GP | USD 1,300 | CNY 8,702.72 |
| 40HQ | USD 1,300 | CNY 8,702.72 |

`GET /api/freight` reads only visible cards and tables on that fixed public URL. Successful responses are cached for 15 minutes; failed fetches return a clearly labeled 22 Dec 2026 snapshot and retry after one minute. The validity window is evaluated separately from retrieval time: a newly fetched expired listing remains expired. The source's `ETC|ETD 3|6` notation is retained without guessing what its numbers mean.

The separate surcharge table shows CNY charges **THC, SC, DOC, MDF, TLX, EIR, BKF, VGM and AWF**. DOC 450, MDF 53, TLX 300 and AWF 43 appear as merged values without an explicit per-B/L, shipment or container basis. The app preserves that uncertainty and does not calculate a purported all-in total. Other rows retain the source's container-specific columns. Confirm billing basis, applicability, destination charges, cargo restrictions and availability with the listing agent.

Enter a forwarder-confirmed **USD** total for **all containers** in the freight field and account for confirmed CNY surcharges separately. Existing stored freight amounts already use USD and are preserved. Build mode includes freight once; supplier-CIF mode does not add it again. No booking, invoice generation or contact submission is performed. The listing panel is excluded from printed quotations to avoid presenting source offers as booked freight rates.

## Online data and limitations

- **Aluminum:** https://www.metal.com/aluminum?country_ids=1&currency_type=1
- **Copper:** https://www.metal.com/copper
- The backend reads **only publicly displayed headline prices**, not authenticated tables or hidden application state. These USD/tonne benchmarks may not match the CNY/kg tax basis of your supplier contract. A future source layout change can break parsing; this is not an official SMM API integration.
- **SMM licensing:** obtain appropriate permission/licensing before commercial publication, reuse or redistribution. No account, subscription or access restriction is bypassed. Replace the public parser with your licensed API adapter if needed.
- **USD/CNY:** https://www.metal.com/rmb-base-exchange-rate — public SMM USD/CNY headline, with source date and fetch status. Do not assume it is a bank settlement or Cambodian customs rate.
- **KHR:** a separate editable 22 Dec 2026 reference snapshot originally sourced from https://open.er-api.com/v6/latest/USD. It is not an SMM quote or a live-refreshed rate.
- Fetch requests have a 12-second timeout. Requests run in parallel and are cached for 15 minutes. Failed sources use explicitly labeled **22 Dec 2026 snapshots**, never silently labeled live.
- Provider update dates and retrieval timestamps are distinct. If a public headline does not expose a price date, the interface says so.
- Market refresh **does not automatically change quotations**. Copy reference prices on the adjustment page, verify the tax/benchmark basis, then explicitly enable adjustment.
- The two samples model 1,000 kg of their own metal per tonne and zero of the other metal. Actual supplier composition must be verified. Unknown metal content blocks adjusted rows until supplied.
- Sample material prices and baseline metal/FX inputs use the dated setup references. FOB and CIF supplier prices are blank. Build mode shows an indicative estimate, with warnings until logistics costs are provided; it does not imply free shipping or a confirmed delivered quote.
- Freight, insurance and clearance costs cannot be inferred reliably from a generic web price. They default to zero with warnings in cost-build mode and require a forwarder/insurer quote.
- Standard Cambodia VAT defaults to **10%**, based on [Trade.gov (13 Nov 2025)](https://www.trade.gov/country-commercial-guides/cambodia-import-tariffs). **0% duty is an unverified placeholder**, not a confirmed China-origin tariff. Check HS classification, preferential origin documentation, exemptions and customs value with [GDCE](https://customs.gov.kh/en) or a broker.
- [ICC Incoterms reference](https://iccwbo.org/business-solutions/incoterms-rules/incoterms-2020/). CIF is not duty-paid delivery and risk does not transfer at the destination just because freight is paid there.
- Bank details from the screenshot are intentionally excluded.

## Calculation conventions

Supplier mode preserves quoted prices. With adjustment enabled:

```text
P=(P0+(AL1-AL0)*Wa/R0/1.13+(C1-C0)*Wb/R0/1.13)*R0/R1
```

`P0` / `P`: original / adjusted USD per tonne internally; `AL0` / `AL1`: base / current aluminum price in CNY/kg; `C0` / `C1`: base / current copper price in CNY/kg; `Wa` / `Wb`: aluminum / copper kg per tonne; `R0` / `R1`: base / current CNY per USD. **1.13 is fixed**, not an editable tax setting. The result is converted to yuan using R1. Tonne-based weights are used directly. Only the legacy cable regression fixture divides kg/km weights by 1,000 to obtain kg/m.

Adjustment is enabled by default. Existing tonne workspaces are upgraded once to enable the requested formula without replacing materials, prices or other settings. Later choices to disable adjustment are respected. Original prices are retained, so recalculating does not compound adjustments.

Build mode adjusts EXW first, then adds current USD logistics. Insurance is modeled on 110% of CIF:

```text
FOB = EXW + allocated origin costs
CIF = (FOB + allocated ocean freight) / (1 - 1.1 × insurance rate)
Duty = CIF × duty rate
Special tax = (CIF + duty) × special-tax rate
VAT = (CIF + duty + special tax) × VAT rate
Landed estimate = CIF + duty + special tax + VAT + destination costs
```

Line totals and taxes round to cents in the selected quotation currency; calculations use full-precision unit prices. This is a planning model, not customs, tax or legal advice.

## Checks

```powershell
npm test
npm run build
```

Browser workflow tests (first install the Chromium test browser):

```powershell
npx playwright install chromium
npm run test:e2e
```

Quotes are saved only in browser localStorage, not in a database. Back them up using CSV. No login or multi-user sync is included.
