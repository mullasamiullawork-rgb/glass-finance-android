/* Finance Tracker — keeps your data safe across app updates.
   - Before the ledger loads, the copy in the native database is read and compared with localStorage;
     the copy with real data, saved most recently, wins (demo data never beats real data).
   - Every change is written to localStorage AND the native database, then an automatic backup is made
     (app storage: hourly + daily snapshots; Documents/FinanceTracker: one file per day).
   - Old data is upgraded with GF.migrations and an untouched copy is kept first (pre-migration backup).
   - On a fresh/empty start, the newest backup with your data is offered for restore, or a backup file can be picked.
   Nothing here deletes data on an update or a version change. */
(function () {
  const GF = window.GF, esc = GF.esc, $ = GF.$;
  GF.hooks.preload = GF.hooks.preload || [];
  GF.hooks.boot = GF.hooks.boot || [];
  GF.hooks.appState = GF.hooks.appState || [];
  GF.hooks.settingsSections = GF.hooks.settingsSections || [];
  const AT = () => GF.native && GF.native.AutoTrack;
  const LAST_KEY = "glassfinance.lastBackup";
  const P = (GF.persist = { nativeReadOk: false, nativeHadUserData: false, lastBackup: null, backupError: null });
  try { P.lastBackup = JSON.parse(localStorage.getItem(LAST_KEY) || "null"); } catch (e) {}

  P.describe = (obj) => { const c = GF.countUserData(obj); return `${c.transactions} transaction${c.transactions === 1 ? "" : "s"} and ${c.accounts} account${c.accounts === 1 ? "" : "s"}`; };
  P.when = (ms) => new Date(ms).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

  /** Newest readable backup that holds real user data. `read(item)` returns its JSON text. */
  P.chooseRestore = async (items, read) => {
    for (const it of (items || []).slice(0, 12)) {
      try {
        const obj = JSON.parse(await read(it));
        if (GF.hasUserData(obj) && !GF.store.validate(obj)) return { item: it, obj };
      } catch (e) {}
    }
    return null;
  };

  /** A backup file's text → ledger object. Handles plain JSON and password-encrypted .gfbackup files. */
  P.parseBackupText = async (text, askPass = GF.askPass) => {
    let j;
    try { j = JSON.parse(text); } catch (e) { throw new Error("That file isn't a Finance Tracker backup."); }
    if (j && j.format === "glassfinance-encrypted") {
      const pass = askPass ? await askPass("Backup password") : null;
      if (!pass) return null;
      try { return await GF.decryptBackup(text, pass); } catch (e) { throw new Error("Wrong password or damaged file."); }
    }
    return j;
  };

  /* 1. Read the native copy before the ledger loads. */
  GF.hooks.preload.push(async () => {
    if (!AT()) return;
    try {
      const r = await AT().loadState();
      P.nativeReadOk = true;
      if (r && r.json) {
        GF.store.addSource("native", r.json);
        try { P.nativeHadUserData = GF.hasUserData(JSON.parse(r.json)); } catch (e) {}
      }
    } catch (e) { P.nativeReadOk = false; }
  });

  /* 2. Write every change to the native database, then make an automatic backup. */
  let stateTimer = null, backupTimer = null;
  const writeState = () => {
    clearTimeout(stateTimer); stateTimer = null;
    const d = GF.store.data;
    if (!AT() || !d) return;
    // Never replace real data (or a copy we couldn't read) with demo data.
    if (!GF.hasUserData(d) && (P.nativeHadUserData || !P.nativeReadOk)) return;
    const real = GF.hasUserData(d);
    AT().saveState({ json: GF.store.serialize ? GF.store.serialize() : JSON.stringify(d) }).then(() => { if (real) P.nativeHadUserData = true; }).catch(() => {});
  };
  P.backupNow = async ({ force } = {}) => {
    clearTimeout(backupTimer); backupTimer = null;
    const d = GF.store.data;
    if (!AT() || !d || !GF.hasUserData(d)) return null; // demo data is never backed up over your backups
    if (!force && d.settings.autoBackup === false) return null;
    try {
      const r = await AT().autoBackup({ json: GF.store.serialize ? GF.store.serialize() : JSON.stringify(d), documents: d.settings.backupToDocuments !== false });
      P.lastBackup = { at: r.at || Date.now(), documents: !!r.documents, file: r.internal };
      P.backupError = null;
      try { localStorage.setItem(LAST_KEY, JSON.stringify(P.lastBackup)); } catch (e) {}
      return P.lastBackup;
    } catch (e) { P.backupError = String((e && e.message) || e); return null; }
  };
  GF.hooks.afterSave.push(() => {
    if (!AT()) return;
    clearTimeout(stateTimer); stateTimer = setTimeout(writeState, 300);
    clearTimeout(backupTimer); backupTimer = setTimeout(() => P.backupNow(), 4000);
  });
  P.flush = () => { if (stateTimer) writeState(); if (backupTimer) P.backupNow(); };
  GF.hooks.appState.push((active) => { if (!active) P.flush(); });

  /* 3. Restore. */
  P.restore = async (obj) => {
    if (GF.hasUserData(GF.store.data)) await P.backupNow({ force: true }); // keep what's there now, just in case
    GF.store.replaceAll(obj);
    GF.applyTheme();
    GF.toast("Your data is back");
    P.backupNow();
  };
  P.restoreFromFile = async () => {
    const f = await GF.readFile(".gfbackup,.json,application/octet-stream,application/json");
    if (!f) return;
    let obj;
    try { obj = await P.parseBackupText(f.text); } catch (e) { return GF.toast(e.message); }
    if (!obj) return;
    const err = GF.store.validate(obj);
    if (err) return GF.sheet({ title: "Can't restore", body: `<div class="errbox">${esc(err)}</div><p class="muted small">Pick a file made with Back up, Encrypted backup, or an automatic backup from Documents/FinanceTracker.</p>` });
    if (await GF.confirm({ title: "Restore this backup?", msg: `It has ${esc(P.describe(obj))}. The data now in the app is replaced (a backup of it is kept first).`, ok: "Restore" })) await P.restore(obj);
  };
  P.pickAutoBackup = async () => {
    if (!AT()) return GF.toast("Automatic backups are made by the Android app");
    let items = [];
    try { items = (await AT().listBackups()).items || []; } catch (e) {}
    if (!items.length) return GF.sheet({ title: "No automatic backups yet", body: `<p class="muted">A backup is made a few seconds after every change and each time you open the app. You can still restore from a file.</p><button class="btn primary block" id="pb-file">Restore from a backup file</button>`, mount(el) { $("#pb-file", el).onclick = () => GF.closeAll(() => P.restoreFromFile()); } });
    const label = (it) => (it.source === "documents" ? "Documents/FinanceTracker · " : it.name.startsWith("premigration") ? "Before upgrade · " : it.name.startsWith("daily") ? "Daily · " : "Hourly · ") + P.when(it.modified);
    GF.sheet({
      title: "Automatic backups",
      body: `<p class="tiny muted">Newest first. Tap one to restore it.</p><div class="list glass">${items.slice(0, 30).map((it, i) => `<button class="item" data-i="${i}"><span class="meta"><span class="t">${esc(label(it))}</span><span class="s">${Math.max(1, Math.round(it.size / 1024))} KB</span></span></button>`).join("")}</div>`,
      mount(el) {
        el.querySelectorAll("[data-i]").forEach((b) => (b.onclick = async () => {
          const it = items[Number(b.dataset.i)];
          let obj;
          try { obj = JSON.parse((await AT().readBackup({ id: it.id })).json); } catch (e) { return GF.toast("That backup couldn't be read"); }
          const err = GF.store.validate(obj);
          if (err) return GF.toast(err);
          GF.closeAll(async () => {
            if (await GF.confirm({ title: "Restore this backup?", msg: `${esc(label(it))}: ${esc(P.describe(obj))}. The data now in the app is replaced (a backup of it is kept first).`, ok: "Restore" })) await P.restore(obj);
          });
        }));
      },
    });
  };

  /** Fresh or empty start: offer the newest backup with your data, or a backup file. */
  P.offerRestore = async () => {
    let found = null;
    if (AT()) {
      try {
        const items = (await AT().listBackups()).items || [];
        found = await P.chooseRestore(items, async (it) => (await AT().readBackup({ id: it.id })).json);
      } catch (e) {}
    }
    if (found) {
      const ok = await GF.confirm({ title: "Restore your data?", msg: `Finance Tracker found a backup from ${esc(P.when(found.item.modified))} with ${esc(P.describe(found.obj))}. Restore it now?`, ok: "Restore my data" });
      if (ok) await P.restore(found.obj);
      return;
    }
    GF.sheet({
      title: "Welcome to Finance Tracker " + GF.VERSION,
      body: `<p class="muted">Updating from an older version and your data isn't here? Restore the backup file you saved — a <b>.json</b> from Back up, a <b>.gfbackup</b> encrypted backup, or a file from <b>Documents/FinanceTracker</b>.</p>
        <p class="tiny muted">From now on your data carries over to every new version automatically, and backups are made for you.</p>
        <button class="btn primary block" id="wl-file">Restore from a backup file</button>
        <button class="btn block" id="wl-new" style="margin-top:8px">Start fresh</button>`,
      mount(el) {
        $("#wl-file", el).onclick = () => GF.closeAll(() => P.restoreFromFile());
        $("#wl-new", el).onclick = () => GF.closeSheet();
      },
    });
  };

  /* 4. What's new. */
  P.WHATS_NEW = [
    ["🛠️", "8.3: bug fixes across Investments, Loans, Calendar & Backups", "Fixes a crash when switching Buy/Sell/Dividend tabs on a holding, stray '>' characters on Net Worth/Loans/Import screens, double-escaped names in confirm dialogs and titles, the Financial Health cash-buffer months calculation, month-end loan payment dates, reversed 'Later' calendar label, Indian DD/MM CSV date parsing, ghost accounts from skipped CSV rows, encrypted backup crash on large ledgers, Upstox test error reporting, and bill reminder cancellation when turned off."],
    ["⚡", "8.3: faster & smoother everywhere", "Single-pass account balance, budget, savings, and analytics calculations; tab bar and gliding-lens animations avoid repeated DOM/layout reads; cached save serialization avoids triple JSON encoding; duplicate auto-sync writes removed; redundant delay dropped from multi-stock price refreshes."],
    ["✨", "8.3: Top merchants, pace indicator, Duplicate, Undo & PDF upgrade", "Analytics adds average daily spend and a tappable Top merchants card. Budget shows whether you're on track with your monthly pace. Transaction details gain one-tap Duplicate and the totals popover gains Export CSV. Paying a bill or posting/skipping a recurring item now supports Undo. Categories manager uses sleek glass edit/confirm sheets (icon + name + colour). Native PDF summaries add Spending by Category, dividers, right-aligned amounts, and page numbers."],
    ["📈", "8.2: live prices with Upstox, keys in the secure Keystore", "Settings → Market data: add your free Upstox Analytics Token for live NSE/BSE prices on holdings that have an ISIN (add it in the holding's edit sheet), and/or your EODHD key. Prices are tried Upstox → EODHD → Yahoo (unofficial, delayed) → last cached price (with its age) → your manual value, and every price shows a Live, Delayed, Cached or Manual badge. Tap Test market data to check each source. Keys are now sealed in the Android Keystore and kept out of every backup; a key you saved before is moved there automatically."],
    ["✨", "8.2: real glass lens in the tab bar", "On phones with WebGL2 the bottom tab bar's lens now has a true glass rim and light catch, drawn only while it moves so it costs nothing when still. Smooth/Reduced effects, reduced motion or older GPUs keep the frosted lens exactly as before."],
    ["🏠", "8.2: prepayment sliders", "The loan prepayment calculator has glass sliders for the monthly extra, the one-time amount and the month it is paid — results update when you let go. Typing an exact amount still works."],
    ["🛠", "8.2: smoother 8.1 styles", "Fixes a styling glitch that slipped into 8.1.0 (some 8.0.2–8.0.4 sheet and chip styles could be skipped). Same data, everything carries over."],
    ["✨", "8.1: gliding glass tabs and slide to save", "Transactions now has All / Income / Expense / Transfers tabs with a glass lens that glides to the one you pick. Add/Edit transaction can be saved by sliding the glass thumb across — or by tapping Save as before; either way it saves exactly once. New glass pickers, sliders, expandable sections and toasts. Settings → Preferences lets you turn off the gliding lens or slide-to-save."],
    ["◎", "8.0.4: tapping a category no longer blanks the pill", "In New bill and Add/Edit transaction, tapping a different category now moves the highlight with its icon and name showing straight away — no empty pill or tile flashing in between. Same look, same data, everything carries over."],
    ["◎", "8.0.3: tabs switch without blinking, smoother date reel", "Tapping a different category, chip or tab in add/edit sheets no longer makes the screen blink or flash — the highlight simply moves. The date reel also glides and settles smoothly on the chosen day with no jump-back. Same look, same data, everything carries over."],
    ["◎", "8.0.2: selected option stands out", "In add and edit sheets the option you have chosen — category, how a bill repeats, the account it is usually paid from, and the same selectors in Add/Edit transaction — now shows as a bright glass pill with a clear edge, while the others stay flatter and quieter. Just tap a different one and the highlight moves straight to it. Same frosted-white look, same data, nothing else changes."],
    ["⚡", "8.0.1: sheets scroll smoothly", "Add/Edit transaction and the other sheets now scroll within their own glass panel — not the screen behind them. Scrolling reaches the account and date fields, payment method, note and Save; the sheet keeps its scroll and closes back to the same page position. Sheet open/close and scrolling are lighter on your phone, with the same look and tap-to-save."],
    ["⚡", "8.0: much smoother scrolling", "The soft background behind the glass no longer moves while you use the app, so cards, the bottom bar and sheets stop re-drawing on every frame. Settings → Appearance → Visual effects: Auto (default), Smooth (lighter blur), Glass (background drifts briefly after you change screens) or Reduced (no blur or motion)."],
    ["⚪", "8.0: no purple anywhere", "Every accent is now neutral white, silver and charcoal with restrained blue and green. Category, account and goal colours you picked before are kept in your data; any purple ones simply show in slate."],
    ["&", "8.0: J&K Bank, BAJAJ-AUTO and BSE codes", "Holdings saved as JANDKBANK or BAJAJAUTO now price as J&KBANK and BAJAJ-AUTO, and a holding saved with a 6-digit BSE code (like 500520) prices as its ticker (M&M) on BSE instead of failing."],
    ["✨", "Save is plain text now", "The big Save button at the bottom of Add/Edit transaction and the other sheets no longer has a tick before the word Save — just the plain word in the same glass button. Tap Save exactly as before; nothing else changes and your data carries over."],
    ["✨", "Cards are now clear glass", "Balance, portfolio, budget, account and list cards now use the clear Liquid Glass card material — the page and its soft background glow stay visible through the card instead of a flat white box, with the light catching the rim and corners. Headline cards (total balance, portfolio, net worth) use the clearest glass; everyday cards and lists use a lighter frost so every amount stays easy to read in light and dark. Same numbers, same data, tabs and menus unchanged."],
    ["✨", "Menus on clearer glass, right below their button", "Accounts → Manage and the other menus now sit just under the button you tapped — never under the clock or squeezed against the screen edge — on clearer frosted glass the page softly shows through. The focused first item is a light sheen instead of a grey block. Every menu item still does exactly what it did before, and delete still asks first."],
    ["✨", "Menus unfold from their button", "Sort, Accounts \u2192 Manage, the account actions button and Settings \u2192 More actions now open as liquid glass that unfolds from the tapped button and folds back into it when you choose an item, tap outside or press Android back. Every item still does exactly what it did before \u2014 sorting transactions, theme, hide balances, add, edit, archive and delete account (delete still asks first), actual balance, export, backup, restore and import. Tabs stay exactly as they were in 7.0.56, in the same frosted-white look with no purple. Your data carries over as always."],
    ["✨", "Buttons upgraded to liquid glass", "Every button — Save, Add, Edit, Delete, Transfer, Backup, Restore, Export and Import, in screens, sheets and menus — now uses the same clear glass material with a leading icon where it helps. Press and hold-drag a button and it follows your finger, stretches like gel and springs back; tap-to-save still saves exactly once, and delete buttons keep their warning colour. Same data, same screens, same bottom tabs."],
    ["✨", "Bottom tabs upgraded", "Press a bottom tab and the selection lifts into a glass lens; drag across tabs and it follows, stretching with your speed, while the bar swells under your finger and stretches past its ends before springing back. Same five screens, same data — nothing else changes."],
    ["✨", "Complete liquid-glass redesign", "Every screen now uses the same neutral frosted-white glass look — cards, lists, buttons, menus, sheets, inputs and charts — in light and dark themes. The springy lens still moves only in the bottom navigation, so tabs stay fast and clear."],
    ["🧾", "Glass sheets and toasts", "Add, edit and confirm sheets now sit on a frosted glass pane, and brief messages like Saved appear as small glass toasts instead of solid pills. Nothing about saving changes: tap Save once, exactly as before."],
    ["📈", "Stronger live prices", "Prices now try a second Yahoo host automatically when the first one fails. In Settings → Live prices you can also add your own free EODHD key so documented EODHD prices are tried first, with Yahoo as backup — the key stays only on your phone, and prices stay labelled delayed."],
    ["&", "M&M and other & stocks fixed", "Symbols like M&M now fetch the correct price and logo. Older holdings saved as MANDM keep working too, without changing how they are stored."],
    ["🏷️", "Version label fixed", "Settings now shows the real app version — the same number on every new build, so you can always tell which release you are on."],
    ["✨", "Richer liquid glass", "The bottom navigation lens and glass cards get a brighter edge light and a springier movement, in the same neutral frosted-white look."],
    ["🔒", "Your data now carries over to every new version", "Updates install over the old app and keep everything. The app is always signed with the same key now."],
    ["💾", "Automatic backups", "A backup is made after every change and each time you open the app: hourly and daily copies inside the app, plus one file a day in Documents/FinanceTracker."],
    ["♻️", "Easy restore", "If the app ever starts empty, it offers to bring back your latest backup. Settings → Backups & updates lets you restore any backup or a file."],
    ["☁️", "Google backup", "Your data is included in Android's Google backup and phone-to-phone transfer."],
    ["🛡️", "Safer upgrades", "Before your data is upgraded to a newer format, an untouched copy is saved first."],
  ];
  P.showWhatsNew = (markSeen) => {
    GF.sheet({
      title: "What's new in " + GF.VERSION,
      body: `<div class="list glass">${P.WHATS_NEW.map(([ic, t, s]) => `<div class="item"><span class="meta"><span class="t">${ic} ${esc(t)}</span><span class="s">${esc(s)}</span></span></div>`).join("")}</div><button class="btn primary block" id="wn-ok" style="margin-top:12px">Got it</button>`,
      mount(el) { $("#wn-ok", el).onclick = () => GF.closeSheet(); },
    });
    if (markSeen && GF.store.data.meta.whatsNewSeen !== GF.VERSION) { GF.store.data.meta.whatsNewSeen = GF.VERSION; GF.store.save(true); }
  };

  /* 5. On launch. First (before the PIN lock): keep an untouched pre-upgrade copy and make a fresh backup. */
  GF.hooks.boot.unshift(async () => {
    const s = GF.store;
    if (AT() && s.preMigration) {
      const pm = s.preMigration;
      s.preMigration = null;
      AT().preMigrationBackup({ json: pm.json, label: `schema${pm.from}-to-${pm.to}` }).catch(() => {});
    }
    if (AT() && !s.freshInstall) P.backupNow();
  });
  /* Then (after unlock): offer a restore on an empty start, or show what's new once per version. */
  GF.hooks.boot.push(async () => {
    const s = GF.store;
    if (s.freshInstall) {
      s.data.meta.whatsNewSeen = GF.VERSION; s.save(true);
      if (AT()) setTimeout(() => P.offerRestore(), 700);
      return;
    }
    if (GF.hasUserData(s.data) && s.data.meta.whatsNewSeen !== GF.VERSION) setTimeout(() => P.showWhatsNew(true), 900);
  });

  /* 6. Settings → Backups & updates. */
  const tog = (k, on, label, desc) => `<button class="toggle" role="switch" data-act="persistToggle" data-k="${k}" aria-checked="${on}" aria-label="${label}"${desc ? ` aria-describedby="${desc}"` : ""}></button>`;
  const row = (title, sub, right, act, subId) => `<${act ? `button data-act="${act}"` : "div"} class="item"><span class="meta"><span class="t">${title}</span>${sub ? `<span class="s"${subId ? ` id="${subId}"` : ""}>${sub}</span>` : ""}</span>${right || (act ? `<span class="chev">${GF.icon("chev")}</span>` : "")}</${act ? "button" : "div"}>`;
  GF.hooks.settingsSections.push(() => {
    const st = GF.store.data.settings, lb = P.lastBackup;
    const last = !AT() ? "Made by the Android app" : P.backupError ? "⚠ Last backup failed: " + esc(P.backupError) : lb ? "Last backup " + P.when(lb.at) + (lb.documents ? " · also in Documents" : "") : "No backup yet — made after your next change";
    return `<h2 class="h2">Backups & updates</h2><div class="list glass">
      ${AT() ? row("Automatic backups", last, tog("autoBackup", st.autoBackup !== false, "Automatic backups", "autoBackup-desc"), undefined, "autoBackup-desc") : ""}
      ${AT() ? row("Also save in Documents", "Documents/FinanceTracker · stays even if the app is uninstalled", tog("backupToDocuments", st.backupToDocuments !== false, "Also save in Documents", "backupToDocuments-desc"), undefined, "backupToDocuments-desc") : ""}
      ${AT() ? row("Back up now", "", "", "persistBackupNow") : ""}
      ${AT() ? row("Restore an automatic backup", "Hourly, daily and before-upgrade copies", "", "persistPick") : ""}
      ${row("Restore from a backup file", ".json, .gfbackup or a Documents/FinanceTracker file", "", "persistFile")}
      ${row("What's new in " + GF.VERSION, "", "", "whatsNew")}
    </div>`;
  });
  GF.acts = GF.acts || {};
  GF.acts.persistToggle = (el) => { const k = el.dataset.k, next = GF.store.data.settings[k] === false; GF.store.setSettings({ [k]: next }, true); el.setAttribute("aria-checked", String(next)); GF.haptic && GF.haptic(); };
  GF.acts.persistBackupNow = async () => { const r = await P.backupNow({ force: true }); GF.toast(r ? "Backed up" + (r.documents ? " · also in Documents/FinanceTracker" : "") : P.backupError ? "Backup failed: " + P.backupError : "Nothing of yours to back up yet"); GF.render(); };
  GF.acts.persistPick = () => P.pickAutoBackup();
  GF.acts.persistFile = () => P.restoreFromFile();
  GF.acts.whatsNew = () => P.showWhatsNew(true);
})();
