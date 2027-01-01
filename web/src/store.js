/* Finance Tracker — data layer. Amounts are integer paise. */
(function () {
  const GF = (window.GF = window.GF || {});
  GF.hooks = GF.hooks || { beforeSave: [], afterSave: [], beforeRender: [], screens: {}, moreItems: [] };
  const KEY = "glassfinance.v1"; // localStorage key. Never renamed: older versions stored the ledger here.
  const SCHEMA = 5; // stored-data format. Only goes up; GF.migrations[n] upgrades n-1 → n without dropping anything.
  GF.VERSION = window.GF_BUILD_VERSION || "dev"; // Single source of truth: the package.json version, injected into the built www/index.html by scripts/build-web.mjs. Never hardcode a release version here — Settings and What's new read GF.VERSION.
  const COLLECTIONS = ["accounts", "categories", "transactions", "budgets", "goals", "recurring", "bills", "assets", "liabilities", "investments", "loans", "invTx", "watchlist"];
  GF.COLLECTIONS = COLLECTIONS;

  GF.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  GF.DEFAULT_CATEGORIES = [
    ["food", "Food", "🍔", "expense", "#ff8a5b"],
    ["transport", "Transportation", "🚌", "expense", "#3b82f6"],
    ["shopping", "Shopping", "🛍️", "expense", "#f43f5e"],
    ["entertainment", "Entertainment", "🎬", "expense", "#64748b"],
    ["education", "Education", "📚", "expense", "#0ea5e9"],
    ["bills", "Bills & Utilities", "💡", "expense", "#f59e0b"],
    ["health", "Health", "💊", "expense", "#10b981"],
    ["subscriptions", "Subscriptions", "📺", "expense", "#2563eb"],
    ["allowance", "Allowance", "💰", "income", "#16a34a"],
    ["freelance", "Freelance", "💻", "income", "#14b8a6"],
    ["gifts", "Gifts", "🎁", "income", "#f43f5e"],
    ["other", "Other", "🧩", "both", "#94a3b8"],
  ].map(([id, name, icon, kind, color]) => ({ id: "cat_" + id, name, icon, kind, color, system: id === "other" }));

  GF.PAYMENT_METHODS = ["Cash", "UPI", "Debit Card", "Credit Card", "Net Banking", "Wallet"];
  GF.ACCOUNT_TYPES = { cash: "💵 Cash", bank: "🏦 Bank", savings: "🐷 Savings", wallet: "📱 Wallet", credit: "💳 Credit card" };

  function emptyData() {
    return {
      schema: SCHEMA,
      accounts: [],
      categories: [...GF.DEFAULT_CATEGORIES, ...GF.EXTRA_CATEGORIES].map((c) => ({ ...c })),
      transactions: [],
      budgets: [],
      goals: [],
      recurring: [],
      bills: [],
      assets: [],
      liabilities: [],
      investments: [],
      loans: [],
      invTx: [],
      watchlist: [],
      settings: { name: "Sami", theme: "system", haptics: true, hideBalances: false, currency: "INR", pin: null, autoBackup: true, backupToDocuments: true, mktAuto: true, mktKey: "", billReminders: false, reminderDays: 1, mtfRatePctPerDay: 0.041, mtfPledgeCharge: 2000 },
      meta: { created: new Date().toISOString(), sampleBannerDismissed: false, seeded: false, rev: 0, networthSnapshots: [], priceCache: {}, portfolioSnapshots: [], lastPriceSync: null },
    };
  }
  GF.emptyData = emptyData;

  // Migrations keyed by target schema version: hook for later phases.
  GF.migrations = GF.migrations || {};
  GF.EXTRA_CATEGORIES = [
    { id: "cat_groceries", name: "Groceries", icon: "🛒", kind: "expense", color: "#22c55e" },
    { id: "cat_travel", name: "Travel", icon: "✈️", kind: "expense", color: "#06b6d4" },
    { id: "cat_salary", name: "Salary", icon: "💼", kind: "income", color: "#15803d" },
    { id: "cat_business", name: "Business", icon: "🏪", kind: "income", color: "#0d9488" },
    { id: "cat_interest", name: "Interest", icon: "🏦", kind: "income", color: "#0891b2" },
    { id: "cat_received", name: "Money received", icon: "📥", kind: "income", color: "#059669" },
    { id: "cat_refunds", name: "Refunds", icon: "↩️", kind: "income", color: "#475569" },
  ];
  /** True when the ledger holds anything the user made (not just the demo data). */
  const USER_COLLECTIONS = ["accounts", "transactions", "budgets", "goals", "recurring", "bills", "assets", "liabilities", "investments", "loans", "invTx", "watchlist"];
  GF.hasUserData = (d) => !!d && typeof d === "object" && USER_COLLECTIONS.some((c) => Array.isArray(d[c]) && d[c].some((x) => x && !x.isSample));
  GF.countUserData = (d) => ({ transactions: (d.transactions || []).filter((x) => !x.isSample).length, accounts: (d.accounts || []).filter((x) => !x.isSample).length });

  /** Picks the copy to load when there are several (localStorage, native database, …): real user data beats
      demo data, then the most recently saved, then the highest save counter. */
  GF.pickBest = (cands) => {
    const score = (c) => [GF.hasUserData(c.obj) ? 1 : 0, (c.obj.meta && c.obj.meta.savedAt) || "", (c.obj.meta && c.obj.meta.rev) || 0];
    let best = null;
    for (const c of cands) {
      if (!best) { best = c; continue; }
      const a = score(c), b = score(best);
      if (a[0] !== b[0] ? a[0] > b[0] : a[1] !== b[1] ? a[1] > b[1] : a[2] > b[2]) best = c;
    }
    return best;
  };
  const looksLikeLedger = (o) => !!o && typeof o === "object" && !Array.isArray(o) && Array.isArray(o.transactions);

  GF.migrations[2] = (d) => { (d.categories || []).length && GF.EXTRA_CATEGORIES.forEach((c) => { if (!d.categories.some((x) => x.id === c.id)) d.categories.push({ ...c }); }); return d; };
  // v3: save counter + backup settings. Purely additive.
  GF.migrations[3] = (d) => {
    d.meta = d.meta || {};
    if (typeof d.meta.rev !== "number") d.meta.rev = 0;
    d.settings = d.settings || {};
    if (d.settings.autoBackup === undefined) d.settings.autoBackup = true;
    if (d.settings.backupToDocuments === undefined) d.settings.backupToDocuments = true;
    return d;
  };

  // v4: Net Worth, Investments, Loans collections. Purely additive; never drops data.
  GF.migrations[4] = (d) => {
    if (!Array.isArray(d.assets)) d.assets = [];
    if (!Array.isArray(d.liabilities)) d.liabilities = [];
    if (!Array.isArray(d.investments)) d.investments = [];
    if (!Array.isArray(d.loans)) d.loans = [];
    d.meta = d.meta || {};
    if (!Array.isArray(d.meta.networthSnapshots)) d.meta.networthSnapshots = [];
    return d;
  };
  // v5: investment transaction history, watchlist, live-price cache. Purely additive; never drops data.
  GF.migrations[5] = (d) => {
    if (!Array.isArray(d.invTx)) d.invTx = [];
    if (!Array.isArray(d.watchlist)) d.watchlist = [];
    d.meta = d.meta || {};
    if (!d.meta.priceCache || typeof d.meta.priceCache !== "object") d.meta.priceCache = {};
    if (!Array.isArray(d.meta.portfolioSnapshots)) d.meta.portfolioSnapshots = [];
    if (d.meta.lastPriceSync === undefined) d.meta.lastPriceSync = null;
    d.settings = d.settings || {};
    if (d.settings.mktAuto === undefined) d.settings.mktAuto = true;
    if (d.settings.mktKey === undefined) d.settings.mktKey = "";
    return d;
  };
  function migrate(d) {
    while ((d.schema || 0) < SCHEMA) {
      const next = (d.schema || 0) + 1;
      if (GF.migrations[next]) d = GF.migrations[next](d);
      d.schema = next;
    }
    const base = emptyData();
    COLLECTIONS.forEach((c) => { if (!Array.isArray(d[c])) d[c] = base[c]; });
    d.settings = { ...base.settings, ...(d.settings || {}) };
    d.meta = { ...base.meta, ...(d.meta || {}) };
    if (!d.categories.some((c) => c.id === "cat_other")) d.categories.push({ ...GF.DEFAULT_CATEGORIES.at(-1) });
    return d;
  }

  const store = {
    persistent: true,
    data: null,
    listeners: [],
    /** Extra copies of the ledger found before load (e.g. the native database). Filled by GF.hooks.preload. */
    sources: [],
    addSource(name, raw) { if (raw) this.sources.push({ name, raw }); },
    freshInstall: false,
    loadedFrom: null,
    preMigration: null,
    load() {
      let raw = null;
      try {
        const t = "__gf_test";
        localStorage.setItem(t, "1");
        localStorage.removeItem(t);
        raw = localStorage.getItem(KEY);
      } catch (e) {
        this.persistent = false;
      }
      const cands = [];
      for (const s of [{ name: "local", raw }, ...this.sources]) {
        if (!s.raw) continue;
        try {
          const obj = typeof s.raw === "string" ? JSON.parse(s.raw) : s.raw;
          if (looksLikeLedger(obj)) cands.push({ name: s.name, obj });
          else this.keepUnreadable(s);
        } catch (e) { this.keepUnreadable(s); }
      }
      this.sources = [];
      const best = GF.pickBest(cands);
      this.data = null;
      if (best) {
        const from = typeof best.obj.schema === "number" ? best.obj.schema : 0;
        if (from < SCHEMA) {
          // Keep an untouched copy of the old format before upgrading it.
          const json = JSON.stringify(best.obj);
          this.preMigration = { from, to: SCHEMA, json };
          try { localStorage.setItem(KEY + ".pre-v" + SCHEMA, json); } catch (e) {}
        }
        try { this.data = migrate(best.obj); this.loadedFrom = best.name; } catch (e) { this.keepUnreadable({ name: best.name, raw: JSON.stringify(best.obj) }); this.data = null; }
      }
      if (!this.data) {
        this.data = emptyData();
        if (GF.seed) GF.seed(this.data);
        this.data.meta.seeded = true;
        this.freshInstall = true;
        this.loadedFrom = "new";
      }
      this.save(true); // writes the chosen copy back everywhere, so all copies agree
      return this.data;
    },
    /** Never overwrite data we couldn't read: park it under its own key instead. */
    keepUnreadable(s) {
      try { localStorage.setItem(KEY + ".unreadable." + s.name + "." + Date.now(), typeof s.raw === "string" ? s.raw : JSON.stringify(s.raw)); } catch (e) {}
    },
    save(silent) {
      this.data.meta.savedAt = new Date().toISOString();
      this.data.meta.rev = (this.data.meta.rev || 0) + 1;
      this.data.meta.appVersion = GF.VERSION;
      (GF.hooks.beforeSave || []).forEach((f) => { try { f(this.data); } catch (e) {} });
      const json = JSON.stringify(this.data);
      this._lastJson = json;
      this._lastJsonRev = this.data.meta.rev;
      if (this.persistent) {
        try { localStorage.setItem(KEY, json); } catch (e) { this.persistent = false; }
      }
      GF.hooks.afterSave.forEach((f) => { try { f(this.data); } catch (e) {} });
      if (!silent) this.listeners.forEach((f) => f());
    },
    serialize() {
      const rev = this.data && this.data.meta && this.data.meta.rev;
      if (this._lastJson && this._lastJsonRev === rev) return this._lastJson;
      return JSON.stringify(this.data);
    },
    subscribe(f) { this.listeners.push(f); },
    get(coll, id) { return this.data[coll].find((x) => x.id === id); },
    upsert(coll, obj, silent) {
      if (!obj.id) obj.id = GF.uid();
      const arr = this.data[coll];
      const i = arr.findIndex((x) => x.id === obj.id);
      obj.updatedAt = new Date().toISOString();
      if (i >= 0) arr[i] = obj; else { obj.createdAt = obj.updatedAt; arr.push(obj); }
      this.save(silent);
      return obj;
    },
    remove(coll, id, silent) {
      const arr = this.data[coll];
      const i = arr.findIndex((x) => x.id === id);
      let removed = null;
      if (i >= 0) removed = arr.splice(i, 1)[0];
      this.save(silent);
      return removed;
    },
    setSettings(patch, silent = false) { Object.assign(this.data.settings, patch); this.save(silent); },
    replaceAll(d) { this.data = migrate(d); this.save(); },
    mergeAll(d) {
      d = migrate(d);
      COLLECTIONS.forEach((c) => {
        d[c].forEach((x) => {
          const i = this.data[c].findIndex((y) => y.id === x.id);
          if (i >= 0) this.data[c][i] = x; else this.data[c].push(x);
        });
      });
      this.save();
    },
    hasSample() { return COLLECTIONS.some((c) => this.data[c].some((x) => x.isSample)); },
    clearSample() {
      COLLECTIONS.forEach((c) => { this.data[c] = this.data[c].filter((x) => !x.isSample); });
      const live = new Set(this.data.accounts.map((a) => a.id));
      this.data.transactions = this.data.transactions.filter((t) => live.has(t.accountId));
      if (!this.data.accounts.length)
        this.data.accounts.push({ id: GF.uid(), name: "Cash", type: "cash", icon: "💵", color: "#10b981", opening: 0, archived: false });
      this.data.meta.sampleBannerDismissed = true;
      this.save();
    },
    eraseAll() {
      const s = this.data.settings;
      this.data = emptyData();
      this.data.settings = { ...this.data.settings, name: s.name, theme: s.theme };
      this.data.meta.sampleBannerDismissed = true;
      this.data.accounts.push({ id: GF.uid(), name: "Cash", type: "cash", icon: "💵", color: "#10b981", opening: 0, archived: false });
      this.save();
    },
    validate(d) {
      if (!d || typeof d !== "object") return "Not a JSON object.";
      if (typeof d.schema !== "number") return "Missing schema version.";
      if (d.schema > SCHEMA) return "Backup is from a newer version of Finance Tracker. Update the app first.";
      for (const c of ["accounts", "transactions"]) if (!Array.isArray(d[c])) return "Missing " + c + ".";
      for (const t of d.transactions) {
        if (!t || !t.id || !["income", "expense", "transfer"].includes(t.type) || !Number.isInteger(t.amount) || t.amount < 0 || typeof t.dateTime !== "string" || !t.dateTime) return "A transaction is malformed (" + ((t && t.id) || "no id") + ").";
      }
      return null;
    },
  };
  GF.store = store;
  GF.KEY = KEY;
  GF.SCHEMA = SCHEMA;
})();
