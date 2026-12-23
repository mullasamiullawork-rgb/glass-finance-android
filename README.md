# Finance Tracker for Android

A private, offline personal finance app for Android with a Liquid Glass–inspired interface and **automatic tracking of UPI payments you send and receive**. Built for INR (₹). All data stays on your phone.

| | |
|---|---|
| Package | `com.samiulla.glassfinance` |
| Platform | Android 7.0+ (API 24), targets Android 16 (API 36), tested setup for Android 15 |
| Stack | Capacitor 8 · Kotlin · Room · vanilla JS UI · GitHub Actions |

---

---

## Bank and stock logos

Account and holding rows show the brand's real logo in a small opaque white tile (the same solid tile in light and dark mode, so logos are never recoloured or inverted and the initials fallback never shows through a logo), matched automatically from the bank name you pick or the stock ticker — `SBI`, `BoB`, `SBIN.NS`, `sbin.bo` and `.NS`/`.BO` variants all resolve, and the same company shows the same logo on either exchange. Logos are bundled inside the app (36 banks and 89 stocks in this build, mostly Nifty 50 / Sensex names plus BSE and NSE) and work fully offline. Tiles never hotlink an image: a bundled logo or a locally cached logo is always a local file or a data URL.

For a stock you add later that is not bundled, the app tries, when online, to resolve that exact ticker's logo from Financial Modeling Prep's ticker-keyed image service (.NS first, then .BO), validates it (image type, sane size, not tiny/blurry art), and caches it on your phone as a data URL so it then shows offline. Bundled logos always win. Tickers whose service art was verified wrong or unverifiable (for example VEDL and MOTHERSON), tiny art, and any failure fall back to the clean initials tile instead of a wrong-brand or broken image. This automatic step needs internet the first time for that ticker and covers tickers the service has correctly; it is not a guarantee for every possible ticker. If the first try fails because the phone is offline, it retries after a short pause on a later render instead of staying on initials for the whole session; a ticker the service does not have at all stays on initials for that session. A holding added by company name without a ticker (for example “Kotak Mahindra Bank” or “Eicher Motors”) derives its ticker in-app from a well-known name map so the automatic logo can still resolve. Groww (listed November 2025, ticker GROWW) is bundled from Groww's official groww.in logo asset because the resolver service has no Groww art yet.

The bundled set is finite: banks and stocks without a verifiable public logo get a clean initials tile instead of a wrong-brand or broken image. Every shipped logo was visually checked against its brand before bundling, and wrong-brand matches found during sourcing (for example a subsidiary's logo under a parent company's name) were dropped, not shipped. Logos are trademarks of their respective owners and are used here only to identify your own accounts and holdings in this personal app — nominative use, with no affiliation with or endorsement by any bank or company.

## What's new in v7 — instant money entry, top glass button group, layered search, refreshed switches and cards

- Money entry is no longer laggy: tapping the Add sheet keypad updates only the amount text in place — no screen rebuild, no SVG displacement repaint on sheet buttons, no live-region announcement per keystroke. Slide-to-confirm still saves a completed valid Income/Expense exactly once; incomplete slides and invalid entries save nothing.
- The Home top bar is one frosted glass button group (adapted from upstream `glass-button-group.tsx`): Settings, Search and Eye share one glass body, Plus stands apart in clearer glass — it is now the single plus entry point, and the old floating plus button was removed. Reveal labels appear beside the icon on wider phones; on narrow phones the icons stay with their labels for screen readers. All four targets are 44px, including on 360px-wide screens (there the group's own spacing tightens so it fits with no horizontal overflow).
- The search bar now sits at the top of Home in place of the greeting (adapted from upstream `glass-search.tsx`): its glass field is the upstream 48px pill, an empty focused field buds layer droplets off its end (Transactions, Accounts, Categories, Bills), and typing melts them back as the one glass surface grows down into flat ranked results across all six finance layers (Budgets and Goals included), each row showing its layer. Tapping a droplet or the in-surface chips scopes the field to one layer; a best-match completion, Escape/Backspace clearing and arrow-key/Enter navigation work; choosing a result opens it and empties the field. Slower layers join when they finish without blocking faster ones, and stale results can never overwrite a newer query. The top group's Search item now scrolls to and focuses this field. The standalone #/search route still works.
- Switches follow upstream `controls/Switch.tsx` (label + description + checked): existing settings only, descriptions are the app's real help text wired with `aria-describedby`, exact stored keys unchanged, toggles update in place with no blink, and the ON state is neutral (the upstream blue accent was overridden to the app's neutral palette).
- Cards match the upstream `glass-card.tsx` look on the existing surfaces — total balance, income, expenses, savings, bank accounts, investment portfolio, budget progress, financial goals, recent transactions and analytics — at the source tint/frost/shadow values, with the source dark rim line and a tight static rim-bend band lit top-left plus a fixed specular, so they read as frosted liquid glass and stay still under the pointer. The upstream per-frame `live` repaint and colour rows do not ship: the platform frost already follows scrolling natively, and static cards keep low-end phones smooth (money entry stays instant). Reduced-motion and reduced-transparency fallbacks are kept.
- Upstream React/WebGL2 components cannot run verbatim in this vanilla Capacitor app; each was faithfully adapted in CSS/JS (see THIRD_PARTY_NOTICE-liquid-glass.md). Package, signer, database and data are unchanged, so v7 installs over earlier builds keeping data.

## What's new in v6.12 — neutral frosted finance cards

- Refines the existing total-balance, income/expense/savings, bank-account, investment-portfolio, budget-progress, financial-goal, recent-transaction and analytics surfaces with a consistent translucent frosted material, subtle reflections, fine borders and soft layered depth. Light and dark themes keep the cards readable; reduced-transparency mode stays supported.
- On phone widths, cards use only a light 3px backdrop frost, and transaction rows share one surface instead of layering blur on every row. The card face and selected navigation state stay neutral; tab selection remains static with no moving lens.
- The supplied GlassCard depends on the project's React/WebGL2 renderer and cannot run unchanged in this app's vanilla-JS Capacitor WebView. v6.12 adapts the card's material, source tint levels, shape, sheen and shadows in CSS; it adds no financial sections or fabricated records.

## What's new in v6.11 — static tabs and slide-to-confirm

- New Income and Expense transactions use a frosted slide-to-confirm control. Releasing early saves nothing; completing the slide validates and saves once, with a brief saved state. Keyboard and screen-reader controls remain available. Editing transactions and Transfers keep the regular Save button.
- The moving selection lens was removed from the main navigation, Bills and Analytics. Their selected tabs now use a still, neutral frosted highlight with clear text contrast in light and dark themes. The separate glass-button press/release effect remains.
- These are CSS/JavaScript adaptations for the existing Capacitor app; the upstream React/WebGL2 component cannot be used verbatim. Package, database and existing finance data are unchanged.

## What's new in v6.0 — Premium Liquid Glass refresh

A UI-only refresh of the existing app (same package `com.samiulla.glassfinance`, same database and data format `5.0`, so it installs over v5 and keeps every record). Based on the design documented at <https://liquidglass.onemorethink.dev/docs> (Bilal Gurser's open-source Liquid Glass UI, MIT).

- **The documented kit is React + WebGL2** (one shared canvas engine, `React 19` + `Tailwind v4` + UI SDK). It cannot run verbatim inside this app's vanilla-JS Capacitor WebView, and porting its shader engine would hurt performance on a phone, so v6 recreates the intended material with CSS: layered translucent gradients, a top rim highlight with a soft bottom rim (the refracted-edge look), a diagonal sheen, and soft tinted ambient shadows. The heavy backdrop blur is kept only on the floating tab bar and sheets; cards use a lighter blur so scrolling stays smooth on the Poco M6 Pro.
- **Follow-the-light glass:** on mouse/pen, a soft specular highlight follows the pointer over glass surfaces (rAF-throttled, disabled for touch scrolling and reduced-motion).
- **Tab selection:** the original v6.0 travelling lens was removed in v6.11; tabs now use a static, neutral frosted selected state with no sliding lens.
- **Controls as glass, panels plain** (the docs' screen-layout rule): buttons, chips, segmented controls, toggles (knob swells as it crosses), sheets with a glass grabber, and the floating Quick Add button all share the one material, with 8px/12px/16px spacing and 44–48px control rows.
- **Light and dark** tuned separately (rim and sheen strengths differ); `prefers-reduced-transparency` and `prefers-reduced-motion` are honoured.
- Screenshots of the refreshed screens (light + dark, demo data): [`docs/screenshots/`](docs/screenshots/) — `home.png`, `home-dark.png`, `transactions.png`, `budget.png`, `analytics.png`, `accounts.png`, `goals.png`, `more.png`, `settings.png`.
- Nothing functional changed: transactions, accounts, transfers, budgets, analytics, goals, bills, recurring, investments with live prices, search, insights, the offline assistant, backup/restore and PIN lock are exactly as in v5.

## What's new in v5.0 — live market prices (NSE/BSE)

- **Automatic stock prices.** Add a holding's exchange symbol (e.g. RELIANCE on NSE, TCS on BSE) and the app fetches prices itself — no manual updates, no fake numbers. Prices come from **Yahoo Finance** (free, no API key) through a native Android plugin, so nothing keyed sits in the web code.
- **Honest labels, always.** Every price is labelled: *Delayed · Yahoo* (Yahoo free quotes are typically ~15 min behind the exchange, not tick-by-tick), *Cached price* (last good fetch, kept when the network or provider fails), or *Manual/Override*. The Investments screen shows market hours (Mon–Fri 09:15–15:30 IST) and the last refresh time.
- **Portfolio dashboard**: total value, invested capital, unrealised + realised P/L, return %, today's gain/loss, allocation by asset type, growth chart, and per-holding charts (1D/1W/1M/3M/6M/1Y/ALL).
- **Buy / sell / dividend recording** with average-cost realised P&L (dividends are income, never cost), plus a **watchlist** for symbols you follow without owning.
- **Financial health score (0–100)** computed only from your own stored data: savings rate, cash buffer, debt load, diversification.
- **Morphing Liquid Glass bottom nav**: the active tab is a glass pill that springs between Home, Transactions, Budget, Analytics and More.
- **Data format v5** adds investment transactions, the watchlist and the price cache. The upgrade is additive — all v4 data carries over untouched, with an untouched pre-upgrade copy kept first, as always.

### How live prices work (and their limits)
- Provider: Yahoo Finance chart API (`query2.finance.yahoo.com`), called from Kotlin — the WebView never calls it directly. No API key is needed or stored.
- Symbols: NSE → `RELIANCE.NS`, BSE → `TCS.BO`. Mutual funds, gold and other assets stay manual/imported (labelled as such). Most NSE/BSE ETFs can link like stocks.
- Refresh happens when you open Investments / a holding / the watchlist, throttled to once per 15 minutes, plus a manual Refresh button. There is no background sync, so prices do not update while the app is closed.
- Outside market hours the chart ends at the last close. If Yahoo rate-limits (429) or is unreachable, the app keeps the last cached price and says so.
- **Bringing your own key (future):** the provider sits behind one native plugin (`MarketData`). To switch providers, replace that plugin's URL/key handling — no screen changes needed. The app never falls back to invented prices.

## What's new in v3.0 — your data now survives every update
- **Updates keep your data, always.** Every debug APK is now signed with one fixed key committed in the repo (`android/keystore/debug.keystore`), so a new version installs *over* the old one. (Until v2 each build was secretly signed with a brand-new key, so Android refused updates and the old app had to be uninstalled — which deleted everything.) CI now fails if an APK is ever signed with a different key.
- **Version numbers only go up**: versionCode = 30000 + build number (v2 used 1–20), versionName `3.0.<build>`.
- **Automatic backups**: after every change and on every launch — hourly + daily snapshots inside the app, plus one JSON file per day in **Documents/FinanceTracker** (stays even if the app is uninstalled; can be switched off).
- **Restore offer**: if the app ever starts empty, it finds your newest backup and offers to restore it; otherwise it offers *Restore from a backup file* (.json, encrypted .gfbackup, or a Documents/FinanceTracker file).
- **Settings → Backups & updates**: back up now, restore any automatic backup, restore from a file, what's new.
- **Safer storage**: the ledger is saved to the app's database (Room) and localStorage on every change; on start the newest copy with real data wins, demo data can never overwrite real data, unreadable data is set aside instead of being replaced, and an untouched copy is kept before any data-format upgrade (data format v3).
- **Google backup on**: Android's Google backup and phone-to-phone transfer now include the app's data.
- Room schema is exported and committed (`android/app/schemas`), with a migration test that upgrades every past schema and checks no row is lost. Destructive migration is never used.

## What's new in v2.0
- Renamed to **Finance Tracker** (same package `com.samiulla.glassfinance`, so it installs over v1 and keeps your data).
- Bills and Recurring can repeat **every 3 months** or **every 6 months**; the bill form previews the next two due dates.
- Month-end bills keep their day (31 Jan → 28 Feb → 31 Mar instead of sticking on the 28th).
- Smoother Liquid Glass: background orbs no longer use a live blur filter, lighter backdrop blur, spring press feedback, eased sheets and screen changes.
- Home quick actions (Expense, Income, Transfer, Bills), More as glass tiles, fixed overlapping text on bill rows and swipe actions showing through transaction rows.

## Install on your phone (no PC needed)

1. On your Android phone, open **https://github.com/mullasamiullawork-rgb/glass-finance-android/releases**.
2. Open the **"Finance Tracker (latest debug build)"** pre-release and tap **`FinanceTracker-debug.apk`** to download it.
3. Open the downloaded file. If Android asks, allow **"Install unknown apps"** for your browser (Chrome → Allow from this source), then tap **Install**.
4. Open Finance Tracker → **More → Automatic Tracking → Allow notification access**.
   - On Android 13+ you may see **"Restricted setting"** for apps installed from a file. Fix: *Settings → Apps → Finance Tracker → ⋮ (top-right) → Allow restricted settings*, then grant notification access again.
   - On Xiaomi/POCO (HyperOS/MIUI): also set *Settings → Apps → Finance Tracker → Battery saver → **No restrictions*** and enable **Autostart**, so Android doesn't stop the tracker in the background.

Alternative: every build is also attached as a zipped artifact on the **Actions** tab (sign-in required, download → unzip → install).

> **Updating (v3 and later):** download the newer APK and install it over the old one — no uninstall. All data is kept.
>
> **One-time move from v2 → v3:** v2 builds were each signed with a different random key, so Android can't update v2 to v3 ("App not installed" / "conflicts with an existing package"). Do this once: in v2 open **Settings → Back up** (and/or **Encrypted backup**) and save the file somewhere safe (Downloads/Drive) → uninstall v2 → install v3 → on the welcome screen tap **Restore from a backup file** and pick that file. After this, updates never need an uninstall again.
>
> About the committed debug key: `android/keystore/debug.keystore` (store/key password `android`, alias `androiddebugkey`) is a **debug-only** key, committed on purpose so every build — CI or local — has the same signature. Anyone can build an APK with it, which is acceptable for a personal debug build installed from this repo's Releases page; for a public/Play release use the separate release key (below), which is never committed.

---

## What it does

**Ledger & planning** — Home dashboard, transactions (search, filter, sort, swipe actions), Quick Add with keypad, quick amounts and recent merchants, multiple accounts (cash, bank, savings, wallet/UPI, credit card) with transfers that never count as income or expense, monthly and category budgets with warnings, analytics (week → year, custom), goals, savings tracker, bills with reminders, recurring transactions (daily/weekly/monthly/yearly/custom, idempotent auto-posting), insights, an offline assistant that answers from your data only, global search, PIN lock, encrypted backups, CSV/JSON export & import, PDF summary, light/dark/system themes.

**Automatic tracking** (Android app):

| Source | Status | How |
|---|---|---|
| A. UPI app notifications — Paytm, Google Pay, PhonePe, BHIM, Amazon Pay, CRED, MobiKwik, super.money, FamApp, Navi | ✅ Implemented, unit-tested with fixtures | `NotificationListenerService`; per-app parsers in a configurable registry |
| B. Bank SMS alerts (SBI, HDFC, ICICI, Axis, Kotak, BoB, Canara, Union, PNB, IPPB, Indian Bank, Paytm/Airtel Payments Bank…) | ✅ Implemented, unit-tested | Read from the **notification** of your SMS app (Google Messages, Xiaomi/POCO Messages, Samsung, Truecaller, OnePlus). **No `READ_SMS` permission.** OTPs, promotions and personal messages are discarded unread |
| C. Bank transaction history | ✅ CSV statement import (tested) · ❌ Account Aggregator not connected | AA needs an RBI-regulated FIU partner (e.g. Setu, Finarkein, or a bank FIU), a business entity, contract and API keys. Interface is ready (`GF.providers`) |
| D. Payments started from Finance Tracker | ✅ Implemented | UPI deep-link intent; the app's reply is recorded as **provisional/pending**, never as bank-settled. Some UPI apps restrict intent payments |

Every detection goes through one **reconciliation engine**, so a payment seen by Paytm, then by an SBI SMS, then in a statement is **one** transaction that gets upgraded:

- `PROVISIONAL` — one payment-app notification
- `CONFIRMED` — a bank alert, or two independent sources agree
- `BANK_VERIFIED` — matched to an imported bank statement

Classification: Expense · Income (shown as *Money received*, never assumed to be earnings) · Refund · Transfer · Reversal · Unknown, with statuses Successful / Pending / Failed / Reversed. Pending, failed and unclassified records never touch balances. Merchant categories (Food, Transport, Groceries, Shopping, Health, Bills, Education, Subscriptions, Entertainment, Other) are automatic and **your corrections are remembered** per merchant.

Balances: each account shows the **calculated ledger balance**, the **actual bank balance you enter**, and the **last balance reported by a bank alert/statement** — never presented as a live bank balance.

---

## Architecture

```
web/                      UI (vanilla JS modules, no framework) — built into www/
  src/store.js            versioned schema (v2) + migrations, amounts in integer paise
  src/calc.js             pure calculations (balances, totals, budgets, ranges)
  src/native.js           Capacitor bridge: back button, haptics, share/save files, Room mirror, local notifications
  src/autotrack.js        mirrors reconciled native records into the ledger (idempotent by id)
  src/screens-*.js        Home, Transactions, Budget, Analytics, Accounts, Goals, Bills,
                          Savings, Recurring, Insights, Assistant, Search, Settings, Automatic Tracking
android/app/src/main/java/com/samiulla/glassfinance/
  MainActivity.kt         registers the AutoTrack plugin, system screenshots allowed so users can capture any screen to explain issues
  autotrack/core/         PURE Kotlin, no Android imports → fully unit-tested
    Model.kt              ParsedPayment, DetectedTx, enums (direction, kind, status, source, verification)
    Parsers.kt            UpiAppParser, BankSmsParser, PaymentAppRegistry, privacy filters (OTP/promo/requests)
    Engine.kt             Reconciler, Classifier, Categorizer
  autotrack/data/Db.kt    Room: detected_tx, detection_log (outcomes only, no text), merchant_rule, app_state
  autotrack/PaymentNotificationListener.kt   drops every non-supported package before reading anything
  autotrack/AutoTrackRepository.kt           parse → reconcile → persist on one serial background thread
  autotrack/AutoTrackPlugin.kt               JS API: status, settings, list/update, diagnostics, statement import, UPI pay
```

**Persistence (v3):** the ledger (JSON, data format `GF.SCHEMA` = 3) is written on every change to localStorage *and* the Room `app_state` table. Before loading, `persist.js` reads the Room copy; `GF.pickBest` chooses the copy with real data, saved most recently (demo data never wins, unreadable copies are parked under `glassfinance.v1.unreadable.*`). Older formats are upgraded by `GF.migrations[n]` after an untouched copy is saved (`glassfinance.v1.pre-v3` + a native `premigration-*.json`). `LedgerBackups.kt` keeps 12 hourly + 14 daily snapshots in `files/backups/` and (Android 10+) one file per day, last 7, in `Documents/FinanceTracker/`. Detected transactions live in Room and keep arriving while the UI is closed. Room: `exportSchema=true`, schemas committed in `android/app/schemas/`, explicit `MIGRATIONS` only (never destructive), `DbMigrationTest` upgrades every committed schema. Android backup is on (`allowBackup=true`, `backup_rules.xml` / `data_extraction_rules.xml` cover database, shared prefs, files and WebView storage) — note Google only restores it into an app signed with the same key.

**Privacy:** no internet calls are made by the app; notification text is parsed in memory and never stored; no Accessibility Service, no SMS permission, no contacts, no location; UPI PINs, OTPs and passwords are never requested or stored. You can turn tracking off per app, delete all automatic-tracking data, or erase everything.

**Future-ready:** provider interfaces for Account Aggregator, cloud sync, receipt OCR, investments, loans/EMI, credit score and family finance are declared but report `isAvailable() = false` — nothing fake is wired in.

- **Biometric Unlock**: Native Android `BiometricPrompt` fingerprint/face unlock integrated with the 4-digit PIN lock.
- **Native PDF Summary**: Direct Android `PdfDocument` export shared via `FileProvider` (no print-dialog workaround needed on Android).
- **Account Aggregator (RBI / Sahamati)**: Direct Account Aggregator integration requires an RBI/SEBI/IRDAI/PFRDA-regulated Financial Information User (FIU) entity, ReBIT callback API implementation, sandbox testing (Finvu, OneMoney, NADL, Digio), Sahamati-empaneled certifier audit, and per-fetch settlement fees (effective Dec 1, 2026) — see `https://sahamati.org.in/financial-information-user-fiu/`. Until an FIU partner is connected, Finance Tracker uses the local `GF.providers` interface and Bank Statement CSV import.

---

## Development

Requirements: Node 22+, JDK 21, Android SDK (API 36) — or just push and let GitHub Actions build.

```bash
npm ci
npm test                    # web tests (jsdom): screens, self-test, transfers, persistence, assistant, search, mirroring, encryption
npm run build               # web/ → www/
npx cap sync android        # copy www/ and plugins into android/
cd android
./gradlew testDebugUnitTest # Kotlin: parsers, reconciliation, categoriser (JVM) + Room/repository (Robolectric)
./gradlew assembleDebug     # → android/app/build/outputs/apk/debug/app-debug.apk
```

Regenerate the icon and splash: `python3 scripts/make-icons.py`.

Add a payment app: append one line to `PaymentAppRegistry.apps` (and its package to `<queries>` in the manifest), add a fixture and a test in `ParserTest.kt`.

### Tests (fixtures in `android/app/src/test/.../Fixtures.kt` — invented sample texts, never real data)

| # | Case | Where |
|---|---|---|
| 1–4 | Paytm, Google Pay, PhonePe, BHIM successful payments (+ Amazon Pay) | `ParserTest` |
| 5–6 | Incoming / outgoing UPI | `ParserTest` |
| 7–10 | Refund, reversal, failed, pending | `ParserTest`, `ReconcilerTest` |
| 11 | Duplicate bank SMS + UPI notification → one transaction | `ReconcilerTest` |
| 12–14 | Missing merchant, missing reference, unsupported format | `ParserTest` |
| 15 | Notification access revoked is detected | `RepositoryTest` (Robolectric) |
| 16–17 | App restart, Room persistence | `RepositoryTest` |
| 18 | Offline / OTP never stored | `RepositoryTest` |
| 19 | Bank statement import reconciles | `RepositoryTest`, web self-test |
| 20 | Provisional → bank-verified reconciliation | `ReconcilerTest` |
| — | Same-amount payments are **not** merged; different refs never merge; idempotent replay | `ReconcilerTest` |
| — | Calculations, transfers, recurring idempotency, INR formatting, statement CSV | `tests/web`, in-app *Settings → Run self-test* |
| — | v2 data carries over to v3; native copy used when WebView storage is empty; demo never overwrites real data; unreadable data kept; auto-backup on change; restore from newest backup / plain or encrypted file; migrations | `tests/web/persistence.test.mjs` |
| — | Every committed Room schema upgrades to the current one with all rows kept; every version step has a migration | `DbMigrationTest` (Robolectric) |
| — | Backup snapshots: hourly/daily rotation, pre-migration copies never pruned, safe file names | `LedgerBackupsTest` (Robolectric) |

Real-device behaviour (exact notification wording on your phone, OEM background limits) can only be verified on the device: use **Automatic Tracking → Detection diagnostics → Test a notification format**.

---

## CI/CD

- **`.github/workflows/android-build.yml`** — on push to `main`, pull requests and manual dispatch: web tests → build → `cap sync` → Kotlin unit tests → `assembleDebug` (versionCode 30000 + run number) → verifies the APK, **its signing key (must be the committed debug key) and versionCode** → uploads it as an artifact and refreshes the **debug-latest** pre-release.
- **`.github/workflows/android-release.yml`** — on tags `v*.*.*` or manual dispatch: builds a **signed release APK** and attaches it to a GitHub Release.

### Release signing (one-time)

Create a keystore (on any computer or in Termux): `keytool -genkeypair -v -keystore release.jks -alias glassfinance -keyalg RSA -keysize 2048 -validity 10000`, then add these repository secrets (*Settings → Secrets and variables → Actions*): `ANDROID_KEYSTORE_BASE64` (`base64 -w0 release.jks`), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Push a tag like `v1.0.0`. Keystores and passwords are never committed (`.gitignore`).

---

## Known limitations

- Automatic tracking only sees payments whose notification (or bank SMS notification) actually appears on the phone. If an app shows no notification, or Android/HyperOS kills the listener, that payment is missed — import a bank statement to fill gaps.
- Notification wording differs by app version and bank; parsers cover common formats and will need new patterns over time (diagnostics shows what was ignored).
- Account Aggregator sync is not connected (requires a regulated FIU partner).
- Debug and release builds use different signing keys, so you can't update one with the other.
- The Documents/FinanceTracker backups are plain JSON (readable by apps you grant file access to). Turn them off in *Settings → Backups & updates* if you prefer; use *Encrypted backup* for copies you share or upload.
- After a full uninstall + reinstall, Android doesn't let the new install see the old install's files automatically — pick the file with *Restore from a backup file*.
- Bill reminders are scheduled local notifications; the PIN is a local privacy lock, not encryption (Android's file-based encryption protects data at rest).
