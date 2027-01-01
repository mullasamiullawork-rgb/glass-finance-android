/* Finance Tracker — Home and More screens. */
(function () {
  const GF = window.GF, D = GF.D, C = GF.calc, esc = GF.esc;

  GF.sampleBanner = () => {
    const d = GF.store.data;
    if (!GF.store.hasSample() || d.meta.sampleBannerDismissed) return "";
    return `<div class="banner glass" role="status"><p>👋 You're viewing sample data</p><div class="row"><button class="btn sm primary" data-act="clearSample">Clear sample data</button><button class="btn sm" data-act="keepExploring">Keep exploring</button></div></div>`;
  };
  GF.acts.clearSample = async () => {
    if (await GF.confirm({ title: "Clear sample data?", msg: "This removes every demo account, transaction, budget, goal, bill and recurring item. Anything you added yourself stays.", ok: "Clear sample data", danger: true })) {
      GF.store.clearSample(); GF.toast("Sample data cleared");
    }
  };
  GF.acts.keepExploring = () => { GF.store.data.meta.sampleBannerDismissed = true; GF.store.save(); };
  GF.acts.quickAdd = (el) => { GF.haptic(); GF.openAdd({ type: el.dataset.v }); };
  GF.dueIn = (iso) => { const n = D.diffDays(D.today(), iso); return n < 0 ? `${-n} day${n === -1 ? "" : "s"} late` : n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`; };
  GF.acts.toggleHide = () => { GF.hidden = !GF.hidden; GF.haptic(); GF.render(); };
  GF.acts.focusSearch = () => { const inp = document.querySelector("#gs-q"); if (!inp) return; try { inp.scrollIntoView({ block: "start" }); } catch (_) {} try { inp.focus({ preventScroll: true }); } catch (_) { inp.focus(); } };

  let counted = false;

  GF.screen("home", {
    tab: "home",
    title: () => "Home",
    render() {
      const d = GF.store.data, txs = d.transactions, t = D.today(), mk = D.month(t);
      const bal = C.balances(d);
      const total = C.totalBalance(d, bal);
      const m = C.totals(txs, D.monthStart(mk), D.monthEnd(mk));
      const all = C.totals(txs);
      const bs = C.budgetSummary(d, mk);
      const bills = d.bills.filter((b) => !b.paid).sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1)).slice(0, 3);
      const accts = d.accounts.filter((a) => !a.archived);
      const recent = [...txs].sort((a, b) => (a.dateTime < b.dateTime ? 1 : -1)).slice(0, 5);
      // v7.2: no greeting — the glass search bar sits at the top of Home in its place.
      // Settings/Search/Eye/Plus stay in one glass button group above it; its Search
      // item focuses this field instead of opening a second one.
      return `<header class="home-actions"><h1 class="sr">Home</h1><span class="home-date">${esc(new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" }))}</span><div class="glass-bgroup" role="group" aria-label="Home actions"><div class="glass-bgroup-body"><a class="glass-bgroup-item" href="#/settings" aria-label="Settings">${GF.icon("gear")}<span class="glass-bgroup-label" aria-hidden="true">Settings</span></a><button type="button" class="glass-bgroup-item" data-act="focusSearch" aria-label="Search">${GF.icon("search")}<span class="glass-bgroup-label" aria-hidden="true">Search</span></button><button type="button" class="glass-bgroup-item" data-act="toggleHide" aria-pressed="${GF.hidden}" aria-label="${GF.hidden ? "Show" : "Hide"} balances">${GF.icon(GF.hidden ? "eyeoff" : "eye")}<span class="glass-bgroup-label" aria-hidden="true">${GF.hidden ? "Show" : "Hide"}</span></button></div><button type="button" class="glass-bgroup-item glass-bgroup-plus" data-act="add" aria-label="Add transaction">${GF.icon("plus")}<span class="glass-bgroup-label" aria-hidden="true">Add</span></button></div></header>
      ${GF.glassSearchHtml ? GF.glassSearchHtml("home-search") : ""}
      ${GF.sampleBanner()}${GF.autoHomeCard ? GF.autoHomeCard() : ""}
      <section class="hero glass home-hero" aria-label="Total balance">
        <div class="lbl">Total balance</div>
        <div class="big amt" id="hero-bal">${GF.fmt(total)}</div>
        <div class="kpis">
          <div class="kpi"><span>↑ Income</span><b class="amt inc">+${GF.fmt(m.income)}</b></div>
          <div class="kpi"><span>↓ Expense</span><b class="amt exp">−${GF.fmt(m.expense)}</b></div>
          <div class="kpi"><span>Saved</span><b class="amt">${GF.fmt(m.savings)}</b></div>
        </div>
        <div class="between small muted" style="margin-top:12px"><span>${D.monthLabel(mk)} · savings rate <b class="amt" style="color:var(--text)">${m.rate == null ? "—" : GF.pct(m.rate)}</b></span></div>
        <div class="between tiny muted" style="margin-top:4px"><span>All time: <span class="inc">↑ ${GF.fmt(all.income)}</span> · <span class="exp">↓ ${GF.fmt(all.expense)}</span></span></div>
      </section>
      <nav class="quick" aria-label="Quick actions">
        <button class="qa glass" data-act="quickAdd" data-v="expense"><span class="qi exp" aria-hidden="true">↓</span><span>Expense</span></button>
        <button class="qa glass" data-act="quickAdd" data-v="income"><span class="qi inc" aria-hidden="true">↑</span><span>Income</span></button>
        <button class="qa glass" data-act="quickAdd" data-v="transfer"><span class="qi trf" aria-hidden="true">⇄</span><span>Transfer</span></button>
        <a class="qa glass" href="#/bills"><span class="qi" aria-hidden="true">🧾</span><span>Bills</span></a>
      </nav>
      <h2 class="h2">Accounts <a href="#/accounts">See all</a></h2>
      <div class="carousel" role="list">
        ${accts.map((a) => { const tint = GF.bankTintForAccount ? GF.bankTintForAccount(a) : ""; return `<button role="listitem" class="acard glass${tint ? " btint" : ""}"${tint ? ` style="--bt:${tint}"` : ""} data-act="nav" data-to="#/account/${a.id}"><span class="between"><span class="ico">${GF.accTile(a)}</span>${a.isSample ? '<span class="demo">Demo</span>' : ""}</span><span><span class="small muted">${esc(a.name)}</span><br><b class="amt ${bal[a.id] < 0 ? "exp" : ""}">${GF.fmt(bal[a.id])}</b></span></button>`; }).join("")}
        <button role="listitem" class="acard glass" data-act="accountEdit" style="align-items:center;justify-content:center;flex-basis:40%">${GF.icon("plus")}<span class="small">Add account</span></button>
      </div>
      <h2 class="h2">Budget · ${D.monthLabel(mk, true)} <a href="#/budget">Details</a></h2>
      ${bs.overall ? `<a class="card glass row" href="#/budget" style="text-decoration:none;color:inherit">
        <div class="ring">${GF.ring(bs.overall.pct, 120, 12, bs.overall.state)}<div class="c"><b class="amt">${GF.pct(bs.overall.pct)}</b><span class="tiny muted">used</span></div></div>
        <div><div class="amt" style="font-size:20px;font-weight:700">${GF.fmt(bs.overall.spent)}</div><div class="small muted">of ${GF.fmt(bs.overall.limit)} spent</div>
        <div style="margin-top:8px"><span class="badge ${bs.overall.state}">${bs.overall.state === "over" ? "⚠ " : bs.overall.state === "warning" ? "! " : "✓ "}${GF.stateText(bs.overall)}</span></div></div></a>`
        : `<div class="card glass between"><span class="muted">No budget set for this month.</span><a class="btn sm" href="#/budget">Set budget</a></div>`}
      <h2 class="h2">Upcoming bills <a href="#/bills">All bills</a></h2>
      ${bills.length ? `<div class="list glass">${bills.map((b) => { const s = C.billStatus(b); return `<a class="item" href="#/bills" style="text-decoration:none;color:inherit">${GF.catIcon(GF.cat(b.categoryId))}<span class="meta"><span class="t">${esc(b.name)}${b.isSample ? '<span class="demo">Demo</span>' : ""}</span><span class="s">${D.short(b.dueDate)}${b.autopay ? " · Autopay" : ""}</span></span><span style="text-align:right"><b class="amt">${GF.fmt(b.amount)}</b><br><span class="badge ${s.state === "overdue" ? "over" : s.days <= 3 ? "warning" : ""}">${s.label}</span></span></a>`; }).join("")}</div>` : `<div class="card glass muted">No upcoming bills.</div>`}
      <h2 class="h2">Goals <a href="#/goals">All goals</a></h2>
      ${d.goals.length ? `<div class="list glass">${d.goals.map((g) => { const p = C.goalProgress(g); return `<a class="item" href="#/goals" style="text-decoration:none;color:inherit;flex-wrap:wrap"><span class="cat" style="background:${GF.uiColor(g.color)}26">${g.icon}</span><span class="meta"><span class="t">${esc(g.name)}</span><span class="s amt">${GF.fmt(p.saved)} of ${GF.fmt(g.target)}</span></span><b class="amt">${GF.pct(p.pct)}</b><span style="flex-basis:100%">${GF.bar(p.pct, "goal")}</span></a>`; }).join("")}</div>` : `<div class="card glass muted">No goals yet.</div>`}
      ${GF.homeExtras ? GF.homeExtras() : ""}
      <h2 class="h2">Recent transactions <a href="#/tx">See all</a></h2>
      ${recent.length ? `<div class="list glass">${recent.map((t) => GF.txRow(t, { showDate: true })).join("")}</div>` : `<div class="empty glass card"><div class="e">🧾</div><p>No transactions yet. Tap + to add your first one.</p></div>`}`;
    },
    mount(root, p, same) {
      if (GF.mountGlassSearch) GF.mountGlassSearch(root);
      if (!counted && !same) { counted = true; GF.countUp(GF.$("#hero-bal", root), GF.calc.totalBalance(GF.store.data)); }
    },
  });

  /* More: hub for secondary screens. Later phases register screens with the same names. */
  GF.MORE = [
    ["accounts", "🏦", "Accounts", "Balances, add, archive"],
    ["goals", "🎯", "Goals", "Save towards things"],
    ["savings", "🐷", "Savings", "Savings rate and history"],
    ["bills", "🧾", "Bills", "Due dates and reminders"],
    ["recurring", "🔁", "Recurring", "Allowance, subscriptions, passes"],
    ["insights", "💡", "Insights", "Patterns in your spending"],
    ["assistant", "✨", "Assistant", "Ask about your money"],
    ["settings", "⚙️", "Settings", "Profile, theme, data"],
  ];
  GF.screen("more", {
    tab: "more",
    title: () => "More",
    render() {
      const items = [...GF.hooks.moreItems, ...GF.MORE];
      return `${GF.topbar("More")}<div class="tiles">${items.map(([id, ic, t, sub]) => `<a class="tile glass" href="#/${id}"><span class="ti" aria-hidden="true">${ic}</span><span class="tt">${esc(t)}</span><span class="ts">${esc(sub || "")}</span></a>`).join("")}</div>
      <p class="tiny muted" style="text-align:center">Finance Tracker · data stays on this device${GF.store.persistent ? "" : " (not saved: storage unavailable)"}</p>`;
    },
  });

  /* Placeholder for screens not built yet (goals, savings, bills, recurring, insights, assistant…). */
  GF.screen("placeholder", {
    tab: "more",
    title: (p) => "Coming soon",
    render(p, name) {
      const m = GF.MORE.find((x) => x[0] === name);
      return `${GF.topbar(m ? m[2] : "Not found", { back: true })}<div class="empty glass card"><div class="e">${m ? m[1] : "🧭"}</div><p><b>${m ? m[2] + " is coming in the next update." : "This page doesn't exist."}</b></p><p class="small">${m ? esc(m[3]) + "." : ""}</p><a class="btn" href="#/home">Back to Home</a></div>`;
    },
  });
})();
