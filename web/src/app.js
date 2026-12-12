/* Finance Tracker — boot. Hooks for later phases:
   GF.hooks.preload (fns run before the ledger loads, e.g. reading the native durable copy),
   GF.hooks.boot (fns run before first render, e.g. PIN lock; return a Promise to wait),
   GF.screen(name, def) to replace a More placeholder (goals, savings, bills, recurring, insights, assistant, search),
   GF.hooks.settingsSections, GF.hooks.moreItems, GF.hooks.afterSave, GF.hooks.afterTxSave, GF.migrations[n]. */
(function () {
  const GF = window.GF;
  GF.hooks.boot = GF.hooks.boot || [];
  GF.hooks.preload = GF.hooks.preload || []; // async fns run BEFORE the ledger is loaded (e.g. read the native copy)
  GF.hooks.afterTxSave = GF.hooks.afterTxSave || [];
  const TABS = [["home", "#/home", "home", "Home"], ["tx", "#/tx", "list", "Transactions"], ["budget", "#/budget", "pie", "Budget"], ["analytics", "#/analytics", "chart", "Analytics"], ["more", "#/more", "more", "More"]];

  async function boot() {
    for (const f of GF.hooks.preload) { try { await f(); } catch (e) {} }
    GF.store.load();
    GF.hidden = !!GF.store.data.settings.hideBalances;
    GF.applyTheme();
    document.getElementById("tabbar").innerHTML = `<span class="tab-pill" aria-hidden="true"></span>` + TABS.map(([k, h, ic, l]) => `<a href="${h}" data-tab="${k}">${GF.icon(ic)}<span>${l}</span></a>`).join("");
    // Morphing indicator: a glass pill that springs to the active tab.
    GF.hooks.afterRender = GF.hooks.afterRender || [];
    GF.hooks.afterRender.push(() => {
      const bar = document.getElementById("tabbar"), pill = bar && bar.querySelector(".tab-pill");
      const act = bar && bar.querySelector('a[aria-current="page"]');
      if (!bar || !pill || !act) return;
      pill.style.width = act.offsetWidth + "px";
      pill.style.transform = `translateX(${act.offsetLeft}px)`;
    });
    window.addEventListener("resize", () => { const f = GF.hooks.afterRender; f && f.forEach((x) => x()); });

    // v6 glass specular: light follows a mouse/pen over glass surfaces. Touch scrolling is
    // untouched (pointerType filter), work is rAF-throttled, and reduced-motion disables it.
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0, pending = null;
    document.addEventListener("pointermove", (e) => {
      if (reduced.matches || (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen")) return;
      pending = e;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const ev = pending; pending = null;
        if (!ev) return;
        const el = ev.target && ev.target.closest ? ev.target.closest(".glass,.hero,.tabbar,.sheet,.btn,.chip,.iconbtn,.fab") : null;
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        el.style.setProperty("--mx", (((ev.clientX - r.left) / r.width) * 100).toFixed(1) + "%");
        el.style.setProperty("--my", (((ev.clientY - r.top) / r.height) * 100).toFixed(1) + "%");
      });
    }, { passive: true });
    // v6.1 GlassButton pull: a held .btn/.fab follows the pointer a little way,
    // stretches along the pull, then swings back on release (glass-layer's pull, gel-like).
    // Travel is clamped to 10px so taps and scrolling are never hijacked; pointercancel
    // (scroll takeover) releases it. Reduced-motion turns it off entirely.
    let heldBtn = null;
    const releaseBtn = () => {
      if (!heldBtn) return;
      const el = heldBtn.el; heldBtn = null;
      el.classList.remove("glass-pulling");
      void el.offsetWidth; // reflow so the release transition runs from the pulled transform
      el.style.transform = "";
    };
    document.addEventListener("pointerdown", (e) => {
      if (reduced.matches) return;
      const el = e.target && e.target.closest ? e.target.closest(".btn,.fab") : null;
      if (!el || el.disabled || el.getAttribute("aria-disabled") === "true") return;
      const r = el.getBoundingClientRect();
      if (r.width && r.height) {
        el.style.setProperty("--mx", (((e.clientX - r.left) / r.width) * 100).toFixed(1) + "%");
        el.style.setProperty("--my", (((e.clientY - r.top) / r.height) * 100).toFixed(1) + "%");
      }
      el.classList.add("glass-pressed");
      heldBtn = { el, id: e.pointerId, x: e.clientX, y: e.clientY };
    }, { passive: true });
    document.addEventListener("pointermove", (e) => {
      if (!heldBtn || e.pointerId !== heldBtn.id || reduced.matches) return;
      const el = heldBtn.el;
      const dx = e.clientX - heldBtn.x, dy = e.clientY - heldBtn.y;
      const tx = Math.max(-10, Math.min(10, dx * 0.35));
      const ty = Math.max(-10, Math.min(10, dy * 0.35));
      const stretch = 1 + (Math.min(Math.hypot(dx, dy), 48) / 48) * 0.06;
      const thin = 1 - (stretch - 1) * 0.5;
      const sx = Math.abs(dx) >= Math.abs(dy) ? stretch : thin;
      const sy = Math.abs(dx) >= Math.abs(dy) ? thin : stretch;
      el.classList.add("glass-pulling");
      el.style.transform = `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) scale(${(1.08 * sx).toFixed(3)},${(1.08 * sy).toFixed(3)})`;
    }, { passive: true });
    const endBtn = (e) => {
      if (!heldBtn || e.pointerId !== heldBtn.id) return;
      heldBtn.el.classList.remove("glass-pressed");
      releaseBtn();
    };
    document.addEventListener("pointerup", endBtn, { passive: true });
    document.addEventListener("pointercancel", endBtn, { passive: true });
    document.getElementById("fab").innerHTML = GF.icon("plus");
    document.getElementById("fab").onclick = () => GF.openAdd();
    GF.store.subscribe(() => GF.render());
    for (const f of GF.hooks.boot) await f();
    if (!location.hash) history.replaceState(null, "", "#/home");
    GF.render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
