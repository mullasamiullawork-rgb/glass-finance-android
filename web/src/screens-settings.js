/* Finance Tracker — Settings, categories manager, export/backup/restore/import, erase. */
(function () {
  const GF = window.GF, D = GF.D, esc = GF.esc, $ = GF.$, $$ = GF.$$;
  GF.hooks.settingsSections = GF.hooks.settingsSections || [];
  const toggle = (id, on, label, desc) => `<button class="toggle" role="switch" id="${id}" aria-checked="${on}" aria-label="${label}"${desc ? ` aria-describedby="${desc}"` : ""}></button>`;
  const row = (title, sub, right, act, subId) => `<${act ? `button data-act="${act}"` : "div"} class="item"><span class="meta"><span class="t">${title}</span>${sub ? `<span class="s"${subId ? ` id="${subId}"` : ""}>${sub}</span>` : ""}</span>${right || (act ? `<span class="chev">${GF.icon("chev")}</span>` : "")}</${act ? "button" : "div"}>`;

  GF.screen("settings", {
    tab: "more",
    title: () => "Settings",
    render() {
      const s = GF.store.data.settings;
      return `${GF.topbar("Settings", { back: true })}
      <h2 class="h2">Profile</h2><div class="card glass"><label class="field" style="margin:0"><span>Your name</span><input class="input" id="st-name" value="${esc(s.name)}" maxlength="30" autocomplete="given-name"></label></div>
      <h2 class="h2">Appearance</h2><div class="card glass"><div class="seg" role="group" aria-label="Theme">${[["system", "System"], ["light", "Light"], ["dark", "Dark"]].map(([k, l]) => `<button type="button" data-act="setTheme" data-v="${k}" aria-pressed="${s.theme === k}">${l}</button>`).join("")}</div>
        <p class="tiny muted" style="margin:12px 0 6px" id="st-apptheme-desc">App theme for the whole app. Gold gives every screen the warm ivory and gold look; Normal keeps the classic clear look. Light or Dark above still applies either way.</p>
        <div class="seg apptheme-seg" role="group" aria-label="App theme" aria-describedby="st-apptheme-desc">${[["gold", "Gold theme"], ["normal", "Normal theme"]].map(([k, l]) => `<button type="button" data-act="setAppTheme" data-v="${k}" aria-pressed="${(s.appTheme || "gold") === k}">${l}</button>`).join("")}</div>
        <p class="tiny muted" style="margin:12px 0 6px" id="st-fx-desc">Visual effects. Auto keeps the background still behind the glass so scrolling stays smooth; Smooth uses lighter blur; Glass lets the background drift briefly after you change screens; Reduced turns blur and motion off.</p>
        <div class="seg" role="group" aria-label="Visual effects" aria-describedby="st-fx-desc">${[["auto", "Auto"], ["smooth", "Smooth"], ["glass", "Glass"], ["reduced", "Reduced"]].map(([k, l]) => `<button type="button" data-act="setEffects" data-v="${k}" aria-pressed="${(s.effects || "auto") === k}">${l}</button>`).join("")}</div></div>
      <h2 class="h2">Preferences</h2><div class="list glass">
        ${row("Haptics", "Small vibrations on taps, where supported", toggle("st-hap", s.haptics, "Haptics", "st-hap-desc"), undefined, "st-hap-desc")}
        ${row("Gliding tab lens", "The selection in tabs like All / Income / Expense glides as a glass lens. Off: a still highlight", `<button class="toggle" role="switch" id="st-glide" data-k="tabGlide" aria-checked="${s.tabGlide !== false}" aria-label="Gliding tab lens" aria-describedby="st-glide-desc"></button>`, undefined, "st-glide-desc")}
        ${row("Slide to save", "Add transaction saves with a slide; the Save button stays as a tap fallback. Off: tap Save only", `<button class="toggle" role="switch" id="st-slide" data-k="saveSlide" aria-checked="${s.saveSlide !== false}" aria-label="Slide to save" aria-describedby="st-slide-desc"></button>`, undefined, "st-slide-desc")}
        ${row("Hide balances by default", "Show ₹•••• until you tap the eye", toggle("st-hide", s.hideBalances, "Hide balances by default", "st-hide-desc"), undefined, "st-hide-desc")}
        ${row("Categories", GF.store.data.categories.length + " categories", "", "catManager")}
      </div>
      <h2 class="h2">MTF defaults (Groww)</h2><div class="card glass"><p class="tiny muted" style="margin:0 0 8px">Defaults for new MTF holdings. Each holding keeps its own margin % from Groww; interest is estimated, no live Groww sync.</p><div class="grid2"><label class="field"><span>Interest rate (% per day)</span><input class="input amt" id="st-mtf-rate" inputmode="decimal" value="${s.mtfRatePctPerDay != null ? s.mtfRatePctPerDay : 0.041}"></label><label class="field"><span>Pledge charge (\u20b9)</span><input class="input amt" id="st-mtf-pledge" inputmode="decimal" value="${s.mtfPledgeCharge != null ? GF.fromPaise(s.mtfPledgeCharge) : "20"}"></label></div></div>
      <h2 class="h2">Market data</h2><div class="card glass" id="st-mkt"><p class="tiny muted" style="margin:0 0 8px">Prices are tried in this order: <b>Upstox</b> (live, with your free read-only Analytics Token; for holdings that have an ISIN) → <b>EODHD</b> (your own key, delayed 15–20 min) → <b>Yahoo Finance</b> (unofficial, delayed ~15 min, no key) → the <b>last cached price</b> with its age → your <b>manual</b> value. Each price shows a Live, Delayed, Cached or Manual badge. Keys are stored only on this phone in the Android Keystore — never in backups or exports — and no key is built into the app.</p>
        <label class="field"><span>Upstox Analytics Token (optional)</span><input class="input" id="st-upstox-key" type="password" autocomplete="off" maxlength="2000" placeholder="${GF.mktHasKey && GF.mktHasKey("upstox") ? "Saved on this phone" : "Optional"}" /></label>
        <label class="field"><span>EODHD API key (optional)</span><input class="input" id="st-eodhd-key" type="password" autocomplete="off" maxlength="80" placeholder="${GF.mktHasKey && GF.mktHasKey("eodhd") ? "Saved on this phone" : "Optional — the app works without one"}" /></label>
        <div class="grid2" style="margin-top:8px"><button class="btn primary" id="st-eodhd-save" type="button">Save keys</button><button class="btn" id="st-eodhd-clear" type="button">Remove keys</button></div>
        <button class="btn block" id="st-mkt-test" type="button" style="margin-top:8px">Test market data</button>
        <p class="tiny muted" id="st-eodhd-status" style="margin:8px 0 0"></p></div>
      ${GF.hooks.settingsSections.map((f) => f()).join("")}
      <h2 class="h2">Your data</h2><div class="list glass">
        ${row("Export", "CSV or JSON for a date range", "", "exportSheet")}
        ${row("Back up", "Everything, as one JSON file", "", "backup")}
        ${row("Restore", "From a Finance Tracker backup", "", "restore")}
        ${row("Import transactions", "From a CSV or JSON file", "", "importFile")}
        ${GF.store.hasSample() ? row("Clear sample data", "Remove every demo item", "", "clearSample") : ""}
        ${row('<span class="exp">Erase all data</span>', "Start over with an empty app", "", "eraseAll")}
        ${row("More actions", "Theme, view and data shortcuts", GF.icon("more"), "settingsMore")}
      </div>
      <p class="tiny muted" style="text-align:center">${GF.native && GF.native.AutoTrack ? "Saved on this phone in the app's database, with automatic backups. Updates keep your data." : GF.store.persistent ? "Saved in this browser only (localStorage)." : "⚠ Storage unavailable — changes are kept only until you close this tab."} Version ${GF.VERSION} · data format v${GF.SCHEMA}.</p>`;
    },
    mount(root) {
      $("#st-name", root).onchange = (e) => { GF.store.setSettings({ name: e.target.value.trim() }); GF.toast("Name saved"); };
      { const rEl = $("#st-mtf-rate", root); if (rEl) rEl.onchange = () => { const v = parseFloat(rEl.value); if (isFinite(v) && v >= 0) { GF.store.setSettings({ mtfRatePctPerDay: v }); GF.toast("MTF rate saved"); } }; }
      { const pEl = $("#st-mtf-pledge", root); if (pEl) pEl.onchange = () => { const v = GF.toPaise(pEl.value); if (v >= 0) { GF.store.setSettings({ mtfPledgeCharge: v }); GF.toast("Pledge charge saved"); } }; }
      { const saveEl = $("#st-eodhd-save", root), clearEl = $("#st-eodhd-clear", root), testEl = $("#st-mkt-test", root), keyEl = $("#st-eodhd-key", root), upEl = $("#st-upstox-key", root), statusEl = $("#st-eodhd-status", root);
        const drawStatus = () => { const u = GF.mktHasKey("upstox"), e = GF.mktHasKey("eodhd"); if (statusEl) statusEl.textContent = (u || e) ? "Saved on this phone: " + [u ? "Upstox token" : "", e ? "EODHD key" : ""].filter(Boolean).join(" and ") + ". Yahoo stays as the fallback." : "No keys saved — Yahoo prices (unofficial, delayed) are being used."; if (keyEl) keyEl.placeholder = e ? "Saved on this phone" : "Optional — the app works without one"; if (upEl) upEl.placeholder = u ? "Saved on this phone" : "Optional"; };
        drawStatus(); if (GF.mktSyncKeys) GF.mktSyncKeys().then(drawStatus).catch(() => {});
        if (saveEl) saveEl.onclick = async () => { const ek = keyEl ? keyEl.value.trim() : "", uk = upEl ? upEl.value.trim() : ""; if (!ek && !uk) return GF.toast("Type a key first"); const res = []; if (uk) res.push(await GF.mktSetKey("upstox", uk)); if (ek) res.push(await GF.mktSetKey("eodhd", ek)); if (keyEl) keyEl.value = ""; if (upEl) upEl.value = ""; drawStatus(); const bad = res.find((r) => !r.ok); GF.toast(bad ? "Couldn't save: " + bad.error : "Saved in the phone's secure Keystore"); if (!bad && GF.mktRefresh) GF.mktRefresh({ force: true }).catch(() => {}); };
        if (clearEl) clearEl.onclick = async () => { const ok = await GF.confirm({ title: "Remove market data keys?", msg: "The Upstox token and EODHD key are deleted from this phone. Prices fall back to Yahoo (unofficial, delayed).", ok: "Remove keys" }); if (!ok) return; await GF.mktSetKey("upstox", ""); await GF.mktSetKey("eodhd", ""); drawStatus(); GF.toast("Keys removed"); };
        if (testEl) testEl.onclick = async () => { if (testEl.disabled) return; testEl.disabled = true; const prev = testEl.textContent; testEl.textContent = "Testing…"; const lines = []; try { for (const p of GF.MKT_PROVIDERS) { if (p !== "yahoo" && !GF.mktHasKey(p)) { lines.push(GF.MKT_NAMES[p] + ": no key"); continue; } const r = await GF.mktTestProvider(p); lines.push(GF.MKT_NAMES[p] + ": " + (r && r.ok ? "OK · RELIANCE ₹" + GF.fromPaise(r.price) + (r.kind === "live" ? " (live)" : " (delayed)") : "failed — " + ((r && r.error) || "no answer"))); } } finally { testEl.disabled = false; testEl.textContent = prev; } if (statusEl) statusEl.textContent = lines.join(" · "); };
      }
      [["st-glide", "tabGlide"], ["st-slide", "saveSlide"]].forEach(([id, k]) => {
        const el = $("#" + id, root);
        if (el) el.onclick = () => { const next = GF.store.data.settings[k] === false; GF.store.setSettings({ [k]: next }, true); el.setAttribute("aria-checked", String(next)); GF.haptic(); };
      });
      [["st-hap", "haptics"], ["st-hide", "hideBalances"]].forEach(([id, k]) => {
        const el = $("#" + id, root);
        el.onclick = () => {
          const next = !GF.store.data.settings[k];
          GF.store.setSettings({ [k]: next }, true);
          el.setAttribute("aria-checked", String(next));
          if (k === "hideBalances") GF.hidden = next;
          GF.haptic();
        };
      });
    },
  });
  GF.acts.setEffects = (el) => { GF.store.setSettings({ effects: el.dataset.v }, true); GF.applyEffects && GF.applyEffects();
    document.querySelectorAll('[data-act="setEffects"]').forEach((b) => b.setAttribute("aria-pressed", String(b === el))); GF.toast("Visual effects: " + el.textContent); };
  GF.acts.setTheme = (el) => { GF.store.setSettings({ theme: el.dataset.v }, true); GF.applyTheme();
    document.querySelectorAll('[data-act="setTheme"]').forEach((b) => b.setAttribute("aria-pressed", String(b === el)));
  };
  // v8.2.7: Gold/Normal app theme. Saved in settings.appTheme (default gold) and
  // applied at once via GF.applyTheme (data-apptheme on <html>); no re-render, so
  // no tab blink, and the choice survives restart and backup restore.
  GF.acts.setAppTheme = (el) => { const v = el.dataset.v === "normal" ? "normal" : "gold";
    GF.store.setSettings({ appTheme: v }, true); GF.applyTheme();
    document.querySelectorAll('[data-act="setAppTheme"]').forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
    GF.haptic(); GF.toast(v === "gold" ? "Gold theme on" : "Normal theme on"); };
  GF.acts.settingsMore = (el) => {
    if (!GF.glassMenu || !el) return;
    const s = GF.store.data.settings;
    const setTheme = (v) => {
      GF.store.setSettings({ theme: v }, true); GF.applyTheme();
      document.querySelectorAll('[data-act="setTheme"]').forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
    };
    const setAppThemeV = (v) => {
      GF.store.setSettings({ appTheme: v }, true); GF.applyTheme();
      document.querySelectorAll('[data-act="setAppTheme"]').forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === v)));
    };
    GF.glassMenu(el, [
      { type: "group", label: "Theme", items: [
        { type: "radio", group: "theme", value: "system", label: "System", checked: s.theme === "system", onValueChange: setTheme },
        { type: "radio", group: "theme", value: "light", label: "Light", checked: s.theme === "light", onValueChange: setTheme },
        { type: "radio", group: "theme", value: "dark", label: "Dark", checked: s.theme === "dark", onValueChange: setTheme },
      ] },
      { type: "group", label: "App theme", items: [
        { type: "radio", group: "apptheme", value: "gold", label: "Gold theme", checked: (s.appTheme || "gold") === "gold", onValueChange: setAppThemeV },
        { type: "radio", group: "apptheme", value: "normal", label: "Normal theme", checked: s.appTheme === "normal", onValueChange: setAppThemeV },
      ] },
      { type: "separator" },
      { type: "checkbox", label: "Hide balances", icon: "eye", checked: !!s.hideBalances, onCheckedChange: (on) => { GF.store.setSettings({ hideBalances: on }, true); GF.hidden = on; const sw = document.getElementById("st-hide"); if (sw) sw.setAttribute("aria-checked", String(on)); } },
      { type: "separator" },
      { type: "sub", label: "Your data", icon: "download", items: [
        { type: "item", label: "Export transactions…", icon: "download", onSelect: () => GF.acts.exportSheet() },
        { type: "item", label: "Back up (JSON)", icon: "archive", onSelect: () => GF.acts.backup() },
        { type: "item", label: "Restore from backup…", icon: "upload", onSelect: () => GF.acts.restore() },
        { type: "item", label: "Import transactions…", icon: "upload", onSelect: () => GF.acts.importFile() },
      ] },
    ], { label: "Settings actions", align: "start", side: "top", tempo: "quick", over: "center" });
  };

  /* Categories manager */
  const CAT_COLORS = ["#ff8a5b", "#3b82f6", "#f43f5e", "#64748b", "#0ea5e9", "#f59e0b", "#10b981", "#2563eb"];
  GF.acts.catManager = () => {
    const draw = (el) => {
      const d = GF.store.data;
      const counts = new Map();
      for (const t of d.transactions) if (t.categoryId) counts.set(t.categoryId, (counts.get(t.categoryId) || 0) + 1);
      $(".sbody", el).innerHTML = `<div class="list" style="background:var(--glass-3)">${d.categories.map((c) => `<div class="item">${GF.catIcon(c)}<span class="meta"><span class="t">${esc(c.name)}</span><span class="s">${c.kind === "both" ? "Income and expense" : c.kind === "income" ? "Income" : "Expense"} · ${counts.get(c.id) || 0} uses</span></span><button class="iconbtn" data-ren="${c.id}" aria-label="Edit ${esc(c.name)}">${GF.icon("edit")}</button>${c.id === "cat_other" ? "" : `<button class="iconbtn" data-del="${c.id}" aria-label="Delete ${esc(c.name)}" style="color:var(--expense)">${GF.icon("trash")}</button>`}</div>`).join("")}</div>
      <h3 style="margin:16px 4px 8px;font-size:16px">New category</h3>
      <div class="row"><input class="input" id="cn-icon" value="🏷️" maxlength="4" style="width:64px;text-align:center" aria-label="Icon (emoji)"><input class="input" id="cn-name" placeholder="Name, e.g. Gym" maxlength="30"></div>
      <div class="seg" id="cn-kind" style="margin:10px 0"><button type="button" data-v="expense" aria-pressed="true">↓ Expense</button><button type="button" data-v="income" aria-pressed="false">↑ Income</button><button type="button" data-v="both" aria-pressed="false">Both</button></div>
      <button class="btn primary block" id="cn-add">Add category</button>`;
      let kind = "expense";
      $$("#cn-kind button", el).forEach((b) => (b.onclick = () => { kind = b.dataset.v; $$("#cn-kind button", el).forEach((x) => x.setAttribute("aria-pressed", x === b)); }));
      $("#cn-add", el).onclick = () => {
        const name = $("#cn-name", el).value.trim();
        if (!name) return GF.toast("Enter a name");
        if (d.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) return GF.toast("That category already exists");
        GF.store.upsert("categories", { name, icon: $("#cn-icon", el).value.trim() || "🏷️", kind, color: CAT_COLORS[d.categories.length % CAT_COLORS.length] });
        draw(el); GF.toast("Category added");
      };
      $$("[data-ren]", el).forEach((b) => (b.onclick = () => {
        const c = d.categories.find((x) => x.id === b.dataset.ren);
        if (!c) return;
        let col = c.color || CAT_COLORS[0];
        GF.sheet({
          title: "Edit category",
          body: `<div class="row"><input class="input" id="ce-icon" value="${esc(c.icon || "🏷️")}" maxlength="4" style="width:64px;text-align:center" aria-label="Icon (emoji)"><input class="input" id="ce-name" value="${esc(c.name)}" maxlength="30" autofocus></div>
            <label class="field" style="margin-top:10px"><span>Colour</span></label><div class="chips" id="ce-col" style="margin-bottom:12px">${CAT_COLORS.map((hx) => `<button type="button" class="chip" data-v="${hx}" aria-pressed="${col.toLowerCase() === hx}" aria-label="Colour ${hx}" style="width:44px;background:${hx}"></button>`).join("")}</div>
            <button class="btn primary block" id="ce-save">Save category</button>`,
          mount(sh) {
            $$("#ce-col .chip", sh).forEach((x) => (x.onclick = () => { col = x.dataset.v; $$("#ce-col .chip", sh).forEach((y) => y.setAttribute("aria-pressed", String(y === x))); }));
            $("#ce-save", sh).onclick = () => {
              const nn = $("#ce-name", sh).value.trim().slice(0, 30);
              if (!nn) return GF.toast("Enter a name");
              if (d.categories.some((x) => x.id !== c.id && x.name.toLowerCase() === nn.toLowerCase())) return GF.toast("That category already exists");
              c.name = nn; c.icon = $("#ce-icon", sh).value.trim() || "🏷️"; c.color = col;
              GF.store.upsert("categories", c);
              GF.closeSheet();
              draw(el);
              GF.toast("Category updated");
            };
          },
        });
      }));
      $$("[data-del]", el).forEach((b) => (b.onclick = async () => {
        const c = d.categories.find((x) => x.id === b.dataset.del);
        if (!c || c.id === "cat_other") return;
        const n = counts.get(c.id) || 0;
        const ok = await GF.confirm({ title: `Delete ${c.name}?`, msg: `${n ? `Its ${n} transaction${n > 1 ? "s" : ""} move to Other. ` : ""}Its budgets are removed.`, ok: "Delete category", danger: true });
        if (!ok) return;
        d.transactions.forEach((t) => { if (t.categoryId === c.id) t.categoryId = "cat_other"; });
        d.bills.forEach((t) => { if (t.categoryId === c.id) t.categoryId = "cat_other"; });
        d.recurring.forEach((t) => { if (t.categoryId === c.id) t.categoryId = "cat_other"; });
        d.budgets = d.budgets.filter((x) => x.categoryId !== c.id);
        GF.store.remove("categories", c.id);
        draw(el); GF.toast("Category deleted");
      }));
    };
    GF.sheet({ title: "Categories", body: "", mount: draw });
  };

  /* Export */
  const csvCell = (v) => { v = String(v ?? ""); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  GF.toCSV = (txs) => {
    const head = ["id", "date", "time", "type", "amount", "category", "account", "toAccount", "merchant", "note", "paymentMethod"];
    const lines = txs.map((t) => [t.id, t.dateTime.slice(0, 10), t.dateTime.slice(11, 16), t.type, GF.fromPaise(t.amount), t.type === "transfer" ? "" : GF.cat(t.categoryId).name, (GF.acc(t.accountId) || {}).name, (GF.acc(t.toAccountId) || {}).name, t.merchant, t.note, t.paymentMethod].map(csvCell).join(","));
    return [head.join(","), ...lines].join("\n");
  };
  GF.acts.exportSheet = () => {
    const d = GF.store.data, sorted = [...d.transactions].sort((a, b) => (a.dateTime < b.dateTime ? -1 : 1));
    const first = sorted[0] ? sorted[0].dateTime.slice(0, 10) : D.today();
    GF.sheet({
      title: "Export transactions",
      body: `<div class="grid2"><label class="field"><span>From</span><input class="input" type="date" id="ex-from" value="${first}"></label><label class="field"><span>To</span><input class="input" type="date" id="ex-to" value="${D.today()}"></label></div>
      <p class="small muted" id="ex-n"></p>
      <div class="grid2"><button class="btn primary" id="ex-csv">Download CSV</button><button class="btn primary" id="ex-json">Download JSON</button></div>
      <button class="btn block" id="ex-copy" style="margin-top:10px">${GF.icon("copy")} Copy CSV instead</button>`,
      mount(el) {
        const pick = () => sorted.filter((t) => GF.calc.inRange(t, $("#ex-from", el).value, $("#ex-to", el).value));
        const upd = () => ($("#ex-n", el).textContent = pick().length + " transactions in range. Amounts in rupees in CSV, paise in JSON.");
        upd(); $("#ex-from", el).onchange = upd; $("#ex-to", el).onchange = upd;
        const name = (ext) => `glassfinance-${$("#ex-from", el).value}-to-${$("#ex-to", el).value}.${ext}`;
        $("#ex-csv", el).onclick = () => GF.download(name("csv"), GF.toCSV(pick()), "text/csv");
        $("#ex-json", el).onclick = () => GF.download(name("json"), JSON.stringify({ schema: GF.SCHEMA, exported: new Date().toISOString(), transactions: pick() }, null, 2), "application/json");
        $("#ex-copy", el).onclick = () => GF.copySheet("CSV export", GF.toCSV(pick()));
      },
    });
  };
  GF.acts.backup = () => GF.download(`glassfinance-backup-${D.today()}.json`, JSON.stringify(GF.store.data, null, 1), "application/json");

  /* Restore */
  GF.restoreFrom = (obj) => {
    const err = GF.store.validate(obj);
    if (err) return GF.sheet({ title: "Can't restore", body: `<div class="errbox">${esc(err)}</div><p class="muted small">Pick a backup made with Finance Tracker's Back up option.</p>` });
    GF.sheet({
      title: "Restore backup",
      body: `<p class="muted">The backup has ${obj.accounts.length} accounts and ${obj.transactions.length} transactions.</p>
      <div class="list" style="background:var(--glass-3)">${row("Replace everything", "Your current data is removed first", "", "")}${row("Merge", "Add new items; items with the same id are updated", "", "")}</div>
      <div class="grid2"><button class="btn danger" id="rs-rep">Replace</button><button class="btn primary" id="rs-mer">Merge</button></div>`,
      mount(el) {
        $("#rs-rep", el).onclick = () => GF.closeAll(async () => { if (await GF.confirm({ title: "Replace all data?", msg: "Everything on this device is replaced by the backup.", ok: "Replace", danger: true })) { GF.store.replaceAll(obj); GF.applyTheme(); GF.toast("Backup restored"); } });
        $("#rs-mer", el).onclick = () => GF.closeAll(() => { GF.store.mergeAll(obj); GF.toast("Backup merged"); });
      },
    });
  };
  GF.acts.restore = async () => {
    const f = await GF.readFile(".json,application/json");
    if (!f) return;
    let obj; try { obj = JSON.parse(f.text); } catch (e) { return GF.toast("That file isn't valid JSON"); }
    GF.restoreFrom(obj);
  };

  /* Import CSV / JSON transactions */
  GF.parseCSV = (text) => {
    const rows = []; let r = [], c = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
      else if (ch === '"') q = true; else if (ch === ",") { r.push(c); c = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; r.push(c); rows.push(r); r = []; c = ""; }
      else c += ch;
    }
    if (c || r.length) { r.push(c); rows.push(r); }
    return rows.filter((x) => x.some((v) => v.trim()));
  };
  const validYMD = (y, mo, day) => mo >= 1 && mo <= 12 && day >= 1 && day <= 31 && y >= 1970 && y <= 2100;
  const normDate = (s) => { s = (s || "").trim(); let m; if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return validYMD(+m[1], +m[2], +m[3]) ? m[0] : null; if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/))) return validYMD(+m[3], +m[2], +m[1]) ? `${m[3]}-${D.pad(m[2])}-${D.pad(m[1])}` : null; return null; };
  GF.importRows = (objs) => {
    const d = GF.store.data; let ok = 0, skip = 0, newAcc = 0;
    const seenIds = new Set(d.transactions.map((t) => t.id));
    const findAcc = (name) => {
      const nm = String(name || "").trim();
      if (!nm) return null;
      let a = d.accounts.find((x) => x.name.toLowerCase() === nm.toLowerCase());
      if (!a) { a = { id: GF.uid(), name: nm, type: "bank", icon: "🏦", color: "#64748b", opening: 0, archived: false }; d.accounts.push(a); newAcc++; }
      return a.id;
    };
    const findCat = (name) => (d.categories.find((x) => x.name.toLowerCase() === String(name || "").trim().toLowerCase()) || { id: "cat_other" }).id;
    objs.forEach((o) => {
      const type = String(o.type || "").toLowerCase().trim();
      const date = normDate(o.date || o.dateTime);
      const time = (o.time || (o.dateTime || "").slice(11, 16) || "12:00").trim();
      const amount = typeof o.amount === "number" && o.accountId ? Math.round(o.amount) : Math.abs(GF.toPaise(o.amount));
      const hasAcc = (o.accountId && GF.acc(o.accountId)) || String(o.account || "").trim();
      const hasToAcc = type !== "transfer" || ((o.toAccountId && GF.acc(o.toAccountId)) || String(o.toAccount || "").trim());
      if (!["income", "expense", "transfer"].includes(type) || !date || !amount || !hasAcc || !hasToAcc) { skip++; return; }
      if (o.id && seenIds.has(String(o.id))) { skip++; return; } // already present
      const accountId = o.accountId && GF.acc(o.accountId) ? o.accountId : findAcc(o.account);
      const toAccountId = type === "transfer" ? (o.toAccountId && GF.acc(o.toAccountId) ? o.toAccountId : findAcc(o.toAccount)) : null;
      if (type === "transfer" && (!toAccountId || toAccountId === accountId)) { skip++; return; }
      const id = o.id ? String(o.id) : GF.uid();
      seenIds.add(id);
      d.transactions.push({ id, type, amount, accountId, toAccountId, categoryId: type === "transfer" ? null : o.categoryId && d.categories.some((c) => c.id === o.categoryId) ? o.categoryId : findCat(o.category), dateTime: date + "T" + (/^\d{1,2}:\d{2}$/.test(time) ? time.padStart(5, "0") : "12:00"), merchant: String(o.merchant || "").slice(0, 60), note: String(o.note || "").slice(0, 200), paymentMethod: GF.PAYMENT_METHODS.includes(o.paymentMethod) ? o.paymentMethod : "UPI", isSample: false });
      ok++;
    });
    GF.store.save();
    GF.sheet({ title: "Import finished", body: `<p><b>${ok}</b> transaction${ok === 1 ? "" : "s"} imported${skip ? `, <b>${skip}</b> skipped (missing type, date, amount or account)` : ""}.${newAcc ? ` ${newAcc} new account${newAcc > 1 ? "s were" : " was"} created.` : ""}</p><p class="small muted">CSV columns: date, time, type, amount, category, account, toAccount, merchant, note, paymentMethod.</p>` });
  };
  GF.acts.importFile = async () => {
    const f = await GF.readFile(".csv,.json,text/csv,application/json");
    if (!f) return;
    if (/\.json$/i.test(f.name) || f.text.trim().startsWith("{") || f.text.trim().startsWith("[")) {
      let obj; try { obj = JSON.parse(f.text); } catch (e) { return GF.toast("That file isn't valid JSON"); }
      if (obj && obj.accounts && obj.categories) return GF.restoreFrom(obj);
      const arr = Array.isArray(obj) ? obj : obj && obj.transactions;
      if (!Array.isArray(arr)) return GF.toast("No transactions found in that file");
      return GF.importRows(arr);
    }
    const rows = GF.parseCSV(f.text);
    if (rows.length < 2) return GF.toast("The CSV has no rows");
    const head = rows[0].map((h) => h.trim().replace(/^\ufeff/, ""));
    GF.importRows(rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]]))).map((o) => ({ ...o, id: o.id || undefined })));
  };

  GF.acts.eraseAll = async () => {
    if (await GF.confirm({ title: "Erase all data?", msg: "Every account, transaction, budget, goal, bill and recurring item in the app is deleted. Automatic backups are kept, so you can still restore from Settings → Backups & updates.", ok: "Erase everything", danger: true, typed: "DELETE" })) {
      GF.store.eraseAll(); GF.toast("All data erased"); GF.go("#/home");
    }
  };
})();
