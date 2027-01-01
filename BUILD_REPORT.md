# Finance Tracker (Glass Finance) — v8.0 Liquid Glass build report

Package `com.samiulla.glassfinance` · Capacitor 8 Android app, UI in vanilla JS modules (`web/src`, load order in
`web/modules.json`, bundled by `scripts/build-web.mjs`), native Kotlin plugins (`MarketDataPlugin`, AutoTrack, Room).
This is **not** a React app, so the official `bilalgursen/liquid-glass` React components cannot be dropped in;
their behaviour is ported to vanilla JS with the upstream constants, and the attribution is in
`THIRD_PARTY_NOTICE-liquid-glass.md` (MIT, including the unzoid/moerat tab-bar motion notice).

v8.0 ships in stages. Each stage is a separate commit on `main`, built by GitHub Actions
(`.github/workflows/android-build.yml`), and only counted as shipped once its CI run is green.

## Version and install

* Single source of truth: `package.json` `version`. versionName = `<version>-debug`.
* versionCode from 8.0.0 = `MAJOR*10000 + MINOR*100 + PATCH` (8.0.0 → 80000, 8.0.1 → 80001). Every 8.x code is
  above the last 7.0.x build (7.0.62 → 30062), so it installs **over** 7.0.52 and keeps all data.
* CI fails the build unless the APK is signed with the fixed key
  (cert SHA-256 `a4d562908912046c3aa1590c37996c13dcac5b7c25f36ca71d2740279c1507ab`), the package and label are
  unchanged, and the APK versionCode/versionName equal the derived values.

**Install:** open the repository's Releases page → `debug-latest` pre-release → download
`FinanceTracker-debug.apk` on the phone → open it → allow "install unknown apps" for the browser if asked →
Update. Do not uninstall first (that would delete the app's data); the same key means it updates in place.

### Release build

`android/app/build.gradle` already has a `release` signing config that is used **only** when
`GF_KEYSTORE_PATH` / `GF_KEYSTORE_PASSWORD` / key alias env vars are present. No release keystore exists in this
repository and none was created: a Play-ready release needs a private upload key that only Sami should hold
(generate once with `keytool -genkeypair -v -keystore release.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`,
store it as GitHub secrets, never commit it). Note that an APK signed with a new release key **cannot** update the
debug-signed app already on the phone; switching keys means a one-time backup → uninstall → install → restore.
Until then the shipped APK is debug-signed with the fixed committed key.

## 8.3.0 (versionCode 80300) — full bug/error audit, speed & smoothness upgrades, new features

| Area | Treatment |
|---|---|
| Bug & crash fixes (web) | Fixed `ReferenceError: mount is not defined` crash when switching Buy/Sell/Dividend tabs in `invTxAdd` (`screens-v5.js`); added sell quantity ≤ held check; saved picked company name in Watchlist search. Removed 5 stray `>` characters rendered below topbars (`screens-v4.js`: Net Worth, Investments fallback, Import holdings, Loans, Loan detail). Fixed double-escaped titles in confirm dialogs and topbars (`screens-bills.js`, `screens-goals.js`, `screens-money.js`, `screens-v4.js`, `screens-v5.js`). Fixed Financial Health Score cash buffer math (was dividing by days elapsed instead of converting to monthly spend × 30). Fixed month-end rollover in `loanPay` via `GF.nextDue`. Fixed backwards `"Later"` label on Financial Calendar (now `"Upcoming & recent"` vs `"Earlier (past due)"`). Fixed Indian `DD/MM/YYYY` parsing in holdings CSV import and unknown month abbreviations returning `Invalid Date` in bank statement parser. Fixed CSV transaction import creating ghost accounts on skipped rows and added calendar-date bounds + `Set` dedupe. Fixed encrypted backup `btoa(...u8)` stack overflow (now chunked 8 KB). Guarded deleted accounts in `printSummary`. Fixed offline assistant `"money"` false-matching `"Money received"`. Fixed `native.js` to cancel scheduled bill reminders when disabled. Fixed `readFile` hanging on cancel, `countUp` detached-node loops, `pointerId` checks on sheet drag and row swipe, `autotrack.js` `occurredAt`/array guards, and `store.validate` `dateTime`/negative amount checks. |
| Bug & safety fixes (Android) | `MarketDataPlugin.fetchUpstox` now supports `propagateErrors = true` so `Settings → Market data → Test` reports real Upstox errors (e.g. invalid/expired token) instead of `"no price returned"`. Wrapped `BiometricPrompt.authenticate` in `try/catch` for lifecycle safety. Capped `AutoTrackRepository.recentKeys` to 500 entries. |
| Speed & smoothness | Single-pass O(A+T) `C.balances(data)` and single-scan `C.budgetSummary`; reused balances on Home and Accounts; single-pass bucketing in Analytics `barChart`; computed 6-month Savings totals once; used `Set` in `runRecurring`. Added `beforeSave` hook so Net Worth & Portfolio snapshots persist on the same save. Cached `store.serialize()` JSON to eliminate triple `JSON.stringify` in `persist.js`. Skipped redundant `store.save(true)` when auto-sync returns 0 items. Cached tab-bar DOM nodes in `app.js`, skipped forced `getComputedStyle` on `lens-gl.js` frames without a transform, and cached button geometries in `GlassTabs` while gliding. Removed redundant `Thread.sleep(400)` in `MarketDataPlugin.fetchMany` (Yahoo already paced at 350 ms). |
| New features | **Analytics**: average daily spend + tappable **Top merchants** card (opens filtered Transactions). **Budget**: monthly pace indicator (on track vs ahead of pace + avg/day). **Transactions**: one-tap **Duplicate** in detail sheet + **Export CSV** in totals popover. **Bills & Recurring**: **Undo** toast for bill payment and recurring post/skip. **Categories manager**: full glass Edit sheet (icon, name, no-purple colour swatches) and glass Delete confirm replacing blocking `prompt()`/`confirm()`. **Native PDF summary**: added Spending by Category breakdown, header/section dividers, right-aligned amounts, word wrapping, and page footers. |

Verified locally: `scripts/audit-purple.mjs` (0 hits), web suite **240/240** (9 new tests in `tests/web/v830-updates.test.mjs`), Android Kotlin & Robolectric unit tests **75/75**, signed debug APK verified (`com.samiulla.glassfinance`, `versionCode 80300`, `versionName 8.3.0-debug`, fixed signing key SHA-256 `a4d56290...07ab`).

## 8.2.9 (versionCode 80209) — Hark-audit crash/price fixes + fast Transactions opening

Hark (another agent Samiulla tried) reported four crash and price bugs it had fixed in its own
saved-but-unbuilt copy of 8.2.8, plus Transactions opening dropping from 1.7 s to 0.18 s. Its fixes
never reached this repository, so each was re-found, reproduced and fixed here. Its half-done monthly
report and home-screen shortcuts are **not** in this build (not asked for; nothing half-built ships).

| Area | Treatment |
|---|---|
| ₹0 quotes (price) | Yahoo sometimes returns `regularMarketPrice: 0` or `null`. Both parsers (Kotlin `MarketParser.parseChart` and the JS mirror `GF.parseYahooChart`) now treat non-positive/non-finite/null as absent and fall back to the last chart point; no usable price anywhere means no quote. Chart points with non-positive closes are dropped. |
| Day-change poison (price) | `previousClose: 0`/null previously became prevClose 0, which also divided-by-zero the day % into Infinity at the bridge. Now falls through to `chartPreviousClose`, else no day change; `quoteToJs` additionally guards prevClose > 0 and finite %. |
| One bad symbol killed all prices (price) | `fetchJson` `JSONException`s (malformed/HTML provider bodies) escaped the per-symbol/per-host `IOException` catches and rejected the whole `fetchMany` batch, so the web layer marked **every** holding "not updated". Hosts, symbols, Upstox chunks and search now fail per-item and continue; an Upstox chunk failure keeps earlier chunks' quotes. The ISIN map lookup (`isins[it]!!`) is normalised (trim/case) with no non-null assertion left to NPE. |
| Corrupt-row poisoning (crash) | `DetectedTxEntity.toCore()` used `Enum.valueOf` on stored strings: one legacy/unknown value threw on every list/ingest forever. Reads are lenient now (UNKNOWN/PENDING/PROVISIONAL defaults, unknown sources dropped). |
| Bridge input guards (crash) | `AutoTrackPlugin.update` safe-parses kind/status and rejects amount ≤ 0 instead of throwing; `importStatement` isolates each row (bad rows skipped and counted as `skipped`, earlier rows survive, a retry cannot duplicate them); `upiResult` rejects cleanly if ingest fails instead of leaving the call hanging, and never records a zero amount; `testParse` resolves parsed=false on a parser blow-up; settings intents and `setConfig` element reads are guarded. |
| Background-thread safety (crash) | Executor lambda in `handle()` and the diagnostics log in AutoTrack's catch can no longer escape; the detected-listener callback failing can no longer fail a completed DB write or import loop; `PaymentNotificationListener` extracts notification extras inside a guard so one malformed notification cannot kill the listener; the Repository warm-up moved off the main thread at cold start. |
| PDF leak | `exportPdfSummary` now closes the `PdfDocument` in a `finally` (drawing/writing failures used to leak it). |
| Transactions speed | Opening Transactions rendered **every** filtered transaction (swipe wrapper + buttons per row): measured 2.1 s for ~2,250 rows in a desktop DOM harness. It now renders the first 100 rows and a "Show more" button reveals the next 100 at a time; the summary count/totals still cover the full filtered list, and search/type/sort/filter changes reset to the first page. Search also resolves each account/bank name once per query instead of per transaction. Same harness after the fix: ~0.15 s at 2,250 rows and ~0.16 s at 8,000 rows. Day-group subtotals cover the rows currently shown. |

Preserved: everything from 8.2.8 (Gold/Normal switch, navy ₹ logo, 7.0.56 tabs base — the deleted
7.0.58 tabs stay out), plain Save / slide-only Add-transaction save, sheet scroll-lock and no-blink
fixes, data formats, package and fixed signing key; installs over 8.2.8 keeping data. Prices are
still delayed (Yahoo ~15 min; Upstox/EODHD keys stay on-phone only, never shipped in the APK).

Verified here: new failing-first tests for the zero/null price shapes (both parsers) and the
Transactions first-page behaviour; web suite 231/231 locally; Android unit tests locally (see CI for
the authoritative run); CI builds and verifies the APK (package, versionCode 80209, fixed signing key).

## 8.2.8 (versionCode 80208) — app launcher logo from Samiulla's supplied image

Samiulla picked his own logo over generated references ("use this"): a deep navy tile with a clear
liquid-glass pyramid, a gold rupee symbol and a gold rising arrow. Logo only — no UI, theme (Gold/Normal),
layout, handler or data change in this build.

| Area | Treatment |
|---|---|
| Derivation | `scripts/make-icons.py` now builds from the committed supplied image `resources/logo-source.jpg` (1500×1500). The navy tile is found with a blue-dominant mask and cropped tight (source box 147,146 to 1353,1353), so the black background and the small sparkle outside the tile (1383–1452) never appear in the icon. Near-black corner triangles inside the crop are filled from the tile pixel sampled 48px inward, making the square full-bleed navy with no black corners. |
| Android icons | Legacy `ic_launcher` and `ic_launcher_round` regenerated at mdpi–xxxhdpi (48–192px) from the cropped tile with the previous rounded-square and circle masks. Adaptive icon: background is the tile's own navy gradient blurred; foreground is the tile at 88% of the 108dp canvas with transparent rounded corners (pyramid apex stays inside the safe zone; circle and squircle mask simulations checked, no clipping of pyramid, rupee or arrow). The monochrome layer is now a solid silhouette of the pyramid and arrow (luminance ≥75 plus a morphology close) instead of the previous foreground, which would have tinted as a solid square under Android 13+ themed icons. `resources/icon-1024.png` is the new 1024 master. |
| Splash | The app already reuses the launcher mark on the splash screen (the Android 12+ animated splash icon is the launcher foreground, and the legacy splash images carry the old mark), so the splash screens are regenerated too: deep navy gradient sampled from the tile edges, the new tile centered, "Finance Tracker" text below, in every density, portrait and landscape. The notification status icon (`ic_stat_glass`) is unchanged. |
| Preserved | Everything else exactly as 8.2.7: Gold/Normal app themes and all screens, layout, typography, bank/stock logos, handlers, scrolling, sheet scroll-lock, no-blink fixes, plain Save (slide-only in Add transaction), fast numpad, the 7.0.56 bottom tabs, and all data. The deleted 7.0.58 tabs are not reintroduced. |

Verified here: the derived master, adaptive circle/squircle simulations, legacy icons at 48–192px, the
monochrome silhouette and the splash were rendered and inspected — the pyramid, gold rupee and arrow stay
recognisable down to 48px and no black background or sparkle appears anywhere. Web suite passes locally
228/228 after `npm run build`; CI builds and verifies the APK (package, versionCode 80208, fixed signing key).

## 8.2.7 (versionCode 80207) — whole-app ivory/gold rollout + Gold/Normal app-theme switch in Settings

Samiulla approved adding the ivory gold theme to the whole app, then asked for a Settings switch so he can
flip between the gold theme and the normal theme easily. Both ship in this build.

| Area | Treatment |
|---|---|
| App-theme switch | Settings → Appearance gains an "App theme" segmented switch (Gold theme / Normal theme) in a card, plus the same radio choice in the More actions menu. The choice is saved in `settings.appTheme` on the phone (same storage as everything else, so it survives restart, updates and backup restore) and applies instantly on tap by setting `data-apptheme` on `<html>` through `GF.applyTheme` — no re-render, no blink, no data loss. Default is Gold. Light/Dark/System keeps working independently in both app themes. |
| Gold ON (default) | Every remaining surface takes the approved warm ivory/cream frosted glass with gold-tinged rims (deep charcoal-navy glass in dark mode): page grounds, Home top glass button group, searches and Automatic tracking card, Budget, Analytics, Investments surrounding cards/charts/lists, Goals, Settings, More, the accounts list and account-detail lower Bank/ledger card and History, plain balance heroes (accounts total, net worth, loans, holding detail), all remaining add/edit sheets, glass dropdown menus and the bottom bar (warm cream bar, navy-gold travelling lens/resting pill with cream-white selected label on every screen). Selected segmented tabs, chips and category tiles are the navy-gold pill everywhere (including the gliding GlassTabs lens), primary buttons are cream-gold, inputs are warm cream (dark glass in dark mode). |
| Normal | Exactly the 8.2.6 look: no v8.2.7 rule matches, so the pre-rollout neutral frosted surfaces return on the newly themed screens, while the already-approved pieces stay as they were in both themes — Home navy-gold main/account cards and cream Expense/Income/Transfer/Bills buttons, account-detail navy-gold hero, the Add transaction ivory sheet with Income green / Expense red / Transfer blue and gold slide-to-save only, and Transactions + Bills with their navy-gold selected pills and the Bills navy-gold Due now hero. The only Normal-mode change is the new switch itself. |
| Preserved | Layout, typography, logos, counts, dates, amounts, chart data, handlers, grouping, scrolling, sheet scroll-lock, no-blink/visible-selection and Date reel fixes, fixed dropdown menus, plain Save with no tick (slide-only in Add transaction as built), fast numpad, the 7.0.56 bottom tabs with the springy lens only in the main bottom tabs, and all data. The deleted 7.0.58 tabs are not reintroduced. |

Screenshot-checked (headless Chromium, 412px, real renders via the app's own route rendering): every main
screen (Home, Transactions, Budget, Analytics, Investments, Bills, Goals, More, Settings, account detail)
in Gold and Normal, light and dark, plus the Add transaction sheet and a generic add sheet, and the
Gold → Normal → Gold tap sequence in Settings with the choice still applied after a reload. Two first-pass
defects were caught in these screenshots and fixed before commit (the Goals hero amount inheriting the dark
text colour on its new navy ground, and selected chips in dark generic sheets showing cream text on cream).
Web suite and
the colour audit pass locally; CI builds and verifies the APK.

## 8.2.6 (versionCode 80206) — ivory/gold Transactions and Bills screens

Transactions and Bills screens only; the Home navy-gold cards, ivory quick actions, Add transaction
sheet (8.2.5), account detail card, investment portfolio card, other screens/tabs and every Save
button are unchanged. Backgrounds/material only: layout, typography, icons, counts, dates, amounts,
grouping, sticky day heads, scrolling, search/filter/sort, bill tabs, Mark as paid/Edit/add handlers
and the in-place no-blink refresh paths are preserved. Both screens are scoped by a class the router
view receives in each screen's `mount` (`screen-tx` / `screen-bills`), so nothing leaks elsewhere.

| Area | Treatment |
|---|---|
| Page | Warm ivory gradient ground (deep charcoal-navy in dark mode) with warm orbs, set on `body` only while one of these two views is mounted (`body:has(#view.screen-tx/screen-bills)`), so the sticky headers blend into the page and the class clears itself on navigation. |
| Transactions controls | Round sort/filter buttons and the search bar are cream frosted glass with gold-tinged rims. The type tabs sit on a cream glass track; unselected labels are dark ink, and the selected tab is a deep navy pill with a gold rim and cream-white text in both modes, overriding the global static white `.seg-tabs` selection for this track only. |
| Transactions list | Today/Yesterday (and sorted) groups are cream frosted glass cards with gold-tinged rims and warm shadows in light mode, deep charcoal-navy glass with the same gold rim in dark mode. Colourful category icon tiles and their red down / green up badges are kept; income stays green and expense red in amounts and day totals, transfers blue. |
| Bills hero (`Due now`) | The same navy-gold treatment as the Home main and account-detail balance heroes: deep navy Liquid Glass ground, gold trim/rings, gold amount (pink when money is due now), with the Overdue / Next 30 days tiles near-white in light mode and dark glass in dark mode so both stay readable. |
| Bills controls + list | Round back/+ buttons, the status track (Upcoming selected as the same navy-gold pill; Due today / Overdue / Paid (n) cream glass), grouped bill cards, the Due-in/state badges and the Mark as paid / Edit buttons all take the coordinated cream glass with gold-tinged rims in light mode (deep charcoal-navy glass with the gold rim in dark mode; Mark as paid / Edit stay cream glass with dark ink in dark mode, matching the 8.2.5 sheet keys). |
| Bottom bar | On Transactions only, the travelling lens takes the reference navy-gold pill with cream-white selected label over a warm cream bar (the WebGL rim canvas still paints over the navy DOM lens). On Bills the bar keeps its frosted lens as-is, warmed to the page. Motion, hit targets and tab behaviour are unchanged. |

Screenshot-checked (headless Chromium, 412px, real Transactions and Bills renders with seeded sample
data): light and dark — selected navy-gold pills, cream grouped cards/search/buttons, navy-gold Due now
hero, green income / red expense amounts and day totals, and readable labels throughout. Three
first-pass contrast/override defects were caught in screenshot checks and fixed before commit (the
global `.seg-tabs` `!important` white selection and grey unselected labels, the Bills hero Overdue
value inheriting cream on its light tile, and the bottom bar's light resting pill on Transactions,
which the screen-scoped rules now override). Web suite and the colour audit pass locally; CI builds and verifies the APK.

## 8.2.5 (versionCode 80205) — ivory/gold Add transaction sheet, semantic type tabs, slide-only save

Add/Edit transaction sheet only (`.qa-sheet`, added by `sheet-add.js` to this sheet alone); the Home
navy-gold cards, ivory quick actions, account detail card, investment portfolio card, tabs, other
sheets and their Save buttons are unchanged. Backgrounds/material and the bottom save control only:
layout, handlers, fast numpad entry, sheet scroll-lock and the no-blink visible-selection fixes are
preserved.

| Area | Treatment |
|---|---|
| Sheet | Warm ivory/cream frosted Liquid Glass with a gold-tinged rim and gold grab handle in light mode; deep charcoal-navy glass with the same gold rim in dark mode. |
| Type tabs + amount | Samiulla's semantic colours (reference A2382896): Income green, Expense red, Transfer blue. Unselected tabs show their semantic-colour icon/text; the selected tab gets its own semantic-colour pill fill and rim (soft tints in light, translucent colour-mix fills in dark). The amount follows the selected type (Income green +, Expense red −, Transfer blue ⇄); `setAmount` now also syncs the amount colour class on a type switch (previously only the text changed). |
| Quick chips + numpad | Cream frosted glass with dark ink and gold-tinged borders in both modes. The existing fast-keypad speed rules still govern press/transition behaviour. |
| Categories | Cream glass tiles with category icons in deep navy circular gold-ring badges; the selected tile is deeper cream with a gold border and ring, clearly visible in light and dark (labels stay dark ink on the cream tiles in dark mode too). |
| Bottom save | With Slide to save on (the default), the slide is now the only save control in this sheet — the standalone tap Save underneath it is removed. The slide is restyled to the sheet theme: cream-gold frosted track with a gold rim, deep navy trailing fill, navy gold-ringed circular handle with a cream chevron, and a readable dark-gold "Slide to save" label. It drives the exact same `save()` handler, validation, duplicate warning and exactly-once guard; held, pending, success (gold disc), failed (red label), disabled and focus states are preserved. Turning "Slide to save" off in Settings still falls back to the plain tap Save alone (unchanged v7.5 behaviour). The v81/v7054 web tests were updated to this slide-only spec; the slide-off tap-only test is unchanged. |

Screenshot-checked (headless Chromium, 412px, real Add transaction render): light and dark with each
tab selected (semantic pill fill/rim and amount colour verified per type), a selected category tile,
and the sheet bottom showing only the gold slide with no tap Save underneath. Web suite (228/228) and
the colour audit pass locally; CI builds and verifies the APK.

## 8.2.4 (versionCode 80204) — navy-gold account detail Balance card

Backgrounds/material only, on the 8.2.3 base; no layout, typography, icons, logos, labels, handlers or other
screens changed. The Home navy-gold account/main cards, ivory quick actions and investment portfolio card are unchanged.

| Card | Treatment |
|---|---|
| Account detail top Balance card (`acct-hero`) | The same navy-gold look as the Home account/main cards from Samiulla's screenshots (27 Dec, 3:54/3:55pm, where this card was still plain white/grey): deep navy Liquid Glass gradient with sheen, gold border/trim and faint gold rings top-right, gold Balance label, gold balance amount (negative pink), and each bank's own colour (--bt from BANK_TINTS) only as a faint glow inside the navy (bottom-right, stronger in dark mode). The Opening / Money in / Money out tiles become near-white frosted tiles so their labels and values stay readable on the navy. |

Screenshot-checked (headless Chromium, 412px, real account detail render with his Grameen/SBI accounts): detail
Balance card in light and dark — navy-gold ground, white-readable tiles, Bank/ledger card and History unchanged.
Web suite and the colour audit pass locally; CI builds and verifies the APK.

## 8.2.3 (versionCode 80203) — navy-gold Home account cards

Backgrounds/material only, on the 8.2.2 base; no layout, typography, icons, logos, labels, handlers or other
screens changed. The navy-gold main balance card and the investment portfolio card are unchanged.

| Card | Treatment |
|---|---|
| Home account cards (`btint`) | The navy-gold look from Samiulla's screenshot (27 Dec, 3:01pm): deep navy gradient with a soft Liquid Glass sheen over it, gold border/trim and faint gold rings top-right, each bank's own colour kept only as a faint glow inside the navy (bottom-right, stronger in dark mode). Logo tiles become white circles with a gold rim; account names read white and balances gold (negative balances pink), readable in light and dark. |
| Home quick actions (Expense / Income / Transfer / Bills) | Soft warm ivory/cream Liquid Glass surfaces with sheen and a thin gold-tinged rim, replacing the semantic tints from 8.2.2: each icon sits in a deep navy circular badge with a thin gold ring and cream/gold glyph, labels black and readable. Same in dark mode on a slightly deeper cream. Icons, labels and handlers unchanged. |

Screenshot-checked (headless Chromium, 412px, seeded data with his Grameen/SBI accounts): Home in light and dark —
navy-gold account cards with circular white logo badges, gold balances, readable white names, and ivory quick
actions with navy-gold icon badges. Web suite and the
colour audit pass locally; CI builds and verifies the APK.

## 8.2.2 (versionCode 80202) — per-bank tinted glass account cards + tinted quick actions

Backgrounds/material only, on the 8.2.1 base; no layout, typography, icons, logos, labels, handlers or other
screens changed. The investment portfolio card is unchanged from 8.2.1.

| Card | Treatment |
|---|---|
| Home total balance (`home-hero`) | The navy-gold look from Samiulla's screenshot: deep navy gradient with soft gold/blue glows and faint gold rings top-right, gold border, gold balance text; KPI tiles near-white in light mode (first/Income tile navy-gold, as in the screenshot) and dark glass in dark mode. |
| Home account cards (`btint`) | Back to a tint in each bank's own logo colour (`GF.BANK_TINTS`, 33 banks + account-colour fallback; AP Grameen spelling aliases added so that spelling resolves too), mixed *through* the existing translucent frosted Liquid Glass surface — diagonal wash + bottom-right glow under the glass blur/sheen, thin tinted rim, layered shadow. Stronger wash in dark mode. Logos (white tiles), names and balances keep their existing colours, so they stay readable on the frosted tint in both modes. |
| Home quick actions (Expense / Income / Transfer / Bills) | Same glass material with each action's colour mixed through it: soft red, green, blue, and a muted soft tint for Bills; icon chips and labels unchanged and readable in light and dark. |

Screenshot-checked (headless Chromium, 412px, seeded sample data): Home in light and dark — navy-gold hero,
per-bank tints (SBI blue, Paytm, HDFC visible), tinted quick actions, all logos/balances/labels readable.
Web suite and the colour audit pass locally; CI builds and verifies the APK.

## 8.2.1 (versionCode 80201) — fresh card backgrounds only

Backgrounds only, on three cards; no layout, typography, data, handlers or other screens changed.

| Card | New background |
|---|---|
| Home total balance (`home-hero`) | Deep emerald gradient (`#04211E` → `#065F54` → `#0C7A66`) with two soft radial glows; KPI tiles stay near-white in light mode and dark glass in dark mode; text lifted to white/mint only for contrast. |
| Home account cards (`btint`) | Diagonal wash + bottom-right glow derived from each bank's primary logo colour (`GF.BANK_TINTS` / `GF.bankTintForAccount` in `brands.js`, e.g. SBI `#2251A3`, AP Grameena `#2E9E4F`, HDFC `#004C8F`, Paytm `#002E6E`); unmatched accounts fall back to their account colour. Deep tinted grounds in dark mode. |
| Investments portfolio (`pf-hero`) | Deep graphite-teal gradient with a warm gold glow top-right and teal glow bottom-left, coordinated with the emerald above; Refresh prices becomes a gold button in light mode. |

Screenshot-checked (headless Chromium, 412px, seeded data): Home and Investments in light and dark — logos, balances
and KPI values readable on all three new grounds (two contrast fixes from the first pass: plain KPI values darkened on
the light tiles, KPI labels lightened on dark tiles). Web suite 228/228 and the purple audit pass locally.

## 8.2.0 (versionCode 80200) — final v8 build: prices, Keystore keys, WebGL2 lens, controls

| Item | What changed |
|---|---|
| 8.1 controls (shipped as checkpoint 8.1.0 / 80100) | `glass-controls.js`: GlassTabs with gliding lens (Transactions All / Income / Expense / Transfers), GlassSlideToConfirm with tap-Save fallback (saves exactly once), GlassPopover, GlassSelect, GlassSlider, GlassAccordion, GlassToast; Settings → Preferences "Gliding tab lens" and "Slide to save". |
| 8.1.0 CSS fix | The 8.1.0 rebase over 8.0.2–8.0.4 left merge-conflict markers in `styles.css` (the 8.0.2–8.0.4 sheet/chip rules could be skipped by the parser). Resolved (both sections kept) and guarded by `tests/web/v82-integrity.test.mjs`. |
| Prepayment sliders | `#/prepay`: GlassSliders for monthly extra (0–2× EMI), one-time extra (0–outstanding principal) and month (1–remaining term). Slider writes the field while dragging; results refresh in place on release; typing moves the slider. `C.prepayCompare` unchanged. |
| Upstox (ported from e27356b) | `UpstoxApi` (pure, in `MarketParser.kt`): ISIN instrument keys (`NSE_EQ|INE…`, BSE for `.BO`), batched LTP v3 (≤500 keys), invalid-token → AUTH error. Holdings get an optional ISIN field. `backup-v5-local` was read only, never pushed. |
| Provider order | `ProviderOrder`: Upstox (live, token + ISIN) → EODHD (delayed, key) → Yahoo (unofficial, delayed) → web: last cached price with age → manual value. |
| Keys in Keystore | `SecureKeys.kt`: AES-256-GCM with a non-exportable Android Keystore key; prefs file `gf_secure_keys` excluded from Google backup and device transfer (`backup_rules.xml`, `data_extraction_rules.xml`). Plugin methods `setKey`, `keyStatus`, `testProvider`; keys never cross the bridge per call and are never returned to JS. A legacy `localStorage` EODHD key is migrated on first start with the native layer and wiped from WebView storage. |
| Badges | Live · Upstox / Delayed · EODHD / Delayed · Yahoo / Cached · Nm ago / Manual (holding, portfolio hero, holding detail). |
| Settings → Market data | Upstox token + EODHD key fields (password inputs), Save keys, Remove keys (confirms), Test market data (one real request per provider, no fallback, shows price and live/delayed). |
| WebGL2 tab-bar lens | `lens-gl.js`: one shared canvas above the DOM lens, rounded-rect SDF rim + specular arc + faint dispersion in the neutral palette. No render loop: a MutationObserver on the DOM lens style schedules one rAF frame per change, so it idles when still. Only when `GF.fx.webglLens` (WebGL2, not low-memory, motion allowed, Auto/Glass); context loss → `GF.onMemoryPressure` → CSS lens. Verified in headless Chromium (SwiftShader) light + dark. |

**Tests run (local, 2026-12-27):** web suite 33 files, all green (`node --test`, incl. new `v82-integrity`, `v82-prepay-slider`,
updated `v7053` key-migration/badge test, date-reel made robust to CI load by polling instead of fixed 900 ms waits).
Kotlin `MarketParserTest` 19/19 on the JVM (7 new: Upstox key/ISIN, LTP parse, unrequested keys, auth error, bad
response, URL encoding, provider order). Gradle unit tests + APK build + signing/versionCode checks run in CI.

**Perf (headless Chromium, 4× CPU throttle, `perf/perf.mjs`):** Auto: tab 36.7 / scroll 60.0 / sheet 40.9 fps;
Glass: 34.1 / 59.4 / 33.2 fps. 8.0.0 baseline 25.4 / 58.4 / 31.4 — no regression.

**Not tested / limits:** no device or emulator run (UI checked in jsdom + headless Chromium only); live Upstox and
EODHD calls untested without Sami's token/key (parsers tested on recorded fixtures); Upstox only prices holdings
that have an ISIN; `MarketDataPlugin`/`SecureKeys` compile only in CI (no local Android SDK); WebGL lens checked on
SwiftShader, not a Poco GPU; Play Store needs the private release key (below), not this debug key. Section-4 screen
audit was limited to the screens touched in 8.1/8.2 (Transactions, Add/Edit sheet, Settings, Investments/holding,
prepay, tab bar) plus the existing light/dark glass tests; no pixel review of every screen.

## Stage 1 (8.0.0) — version, symbols, idle-still background, no purple

| Item | What changed |
|---|---|
| Version label | `package.json` 8.0.0; new versionCode rule above; release title/notes no longer hard-code an old version. Settings/What's new read the injected build version. |
| `&` symbols | Base symbols keep `&` and `-` (URL-encoded per request, e.g. `M%26M.NS`, verified live against Yahoo). Legacy spellings map for fetching only (stored holding never rewritten): `MANDM→M&M`, `MANDMFIN→M&MFIN`, `JANDKBANK→J&KBANK`, `BAJAJAUTO→BAJAJ-AUTO`. |
| BSE scrip codes | `web/src/bse-codes.js` (generated by `scripts/gen-bse-codes.py` from the public Upstox BSE instrument master, 5,658 equity scrips) maps 6-digit codes to tickers (500520 → M&M) and always prices them on BSE. Kotlin `YahooSymbols` never retries a numeric code on NSE; `EodhdSymbols` uses `.BSE` only for codes. |
| Tab bar | The GlassTabBar motion port from 7.0.55 is kept (upstream `TAB_BAR` springs, lift 16, magnify 0.16, drag stretch, spring back, rAF only while moving). It now also respects the in-app Reduced effects mode. |
| Background animation | The orbs no longer animate at idle (paused, plain gradients, no live `filter:blur`). New Settings → Appearance → **Visual effects**: Auto (default) / Smooth / Glass / Reduced (`web/src/effects.js`). |
| No purple | Every purple/violet/indigo literal replaced (CSS, JS palettes, defaults, Android `colorPrimary`, notification colour). Colours already saved in the user's data are **not** rewritten; `GF.uiColor()` renders any purple hue as slate. `scripts/audit-purple.mjs` runs inside the test suite and fails on any new purple literal. |

### Performance (relative only — headless Chromium, 4× CPU throttle, no GPU in the sandbox; `/workspace/work/perf/perf.mjs`)

| Build | Tab switches | List scroll | Add sheet |
|---|---|---|---|
| 7.0.62 (before) | 11.0 fps | 18.0 fps | 11.7 fps |
| 8.0.0 Auto | 25.4 fps | 58.4 fps | 31.4 fps |

These are not phone measurements. The Poco M6 Pro has a GPU the sandbox lacks, so absolute numbers on the
phone will differ; the relative gain comes from removing the per-frame re-blur of every glass surface.

## Fallbacks (honest list)

* **Glass material** is CSS (`backdrop-filter`, layered gradients, rims, SVG displacement on buttons). It is an
  adaptation of the kit's look, **not** the kit's WebGL2 refraction shader.
* **Tab-bar lens**: the upstream motion is ported verbatim; the lens itself is drawn with CSS (rim, frost, label
  magnification by `1 + 0.16·size`). The upstream `tabLens` WebGL2 shader (page snapshot refraction + chromatic
  rim) is not running in this stage. `effects.js` already detects WebGL2 / low memory (`data-lens="webgl|css"`) so a
  shader lens can be enabled only where it is safe.
* Without WebGL2, with low memory, or with Reduced effects / OS reduce-motion, the app uses the plain CSS path.

## Tests

Run here (sandbox): full web suite `node --test tests/web/*.test.mjs` (jsdom), Kotlin `MarketParserTest`
compiled and run with kotlinc + JUnit locally; CI runs the web suite, `./gradlew testDebugUnitTest`
(parsers, Room migrations, backups) and `assembleDebug` with the signing/version checks.

**Not run:** no Android emulator or physical device is available in this environment, so nothing here has been
tested on the Poco M6 Pro or any phone — screen opening, touch, keyboard, WebView rendering and real frame
rates on device are untested. Please report anything that looks or behaves wrong.
