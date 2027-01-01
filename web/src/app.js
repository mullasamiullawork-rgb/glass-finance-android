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
    GF.applyEffects && GF.applyEffects();
    document.getElementById("tabbar").innerHTML = TABS.map(([k, h, ic, l]) => `<a href="${h}" data-tab="${k}" role="tab" aria-selected="false" tabindex="-1"><span class="tab-inner">${GF.icon(ic)}<span>${l}</span></span></a>`).join("");
    // v7.0.55: bottom tab bar upgraded to the upstream GlassTabBar motion.
    // Ported faithfully from bilalgursen/liquid-glass (glass-tab-bar.tsx and
    // glass-tab-bar-motion.ts: moerat Liquid Glass motion laws, taken as they
    // stand) plus the spring solver from its engine.ts, adapted only where this
    // Capacitor WebView and the app palette require it (see
    // THIRD_PARTY_NOTICE-liquid-glass.md): the lifted selection is a frosted DOM
    // lens over a resting pill driven by the same springs and the same
    // press/drag/flex/pull laws, and the upstream blue accent is replaced by
    // the neutral frosted-white palette. In-app segmented controls remain
    // independent, static selections.
    GF.hooks.afterRender = GF.hooks.afterRender || [];
    GF.hooks.afterRender.push(() => { GF.fxNudge && GF.fxNudge(); });
    (function navigationLens() {
      const bar = document.getElementById("tabbar");
      bar.setAttribute("role", "tablist");
      bar.setAttribute("aria-label", "Main navigation");
      const tabLinks = [...bar.querySelectorAll("a[data-tab]")];
      const tabInners = tabLinks.map((a) => a.querySelector(".tab-inner"));
      const links = () => tabLinks;
      tabLinks.forEach((a) => { a.draggable = false; });
      const pill = document.createElement("span");
      pill.className = "nav-rest-pill";
      pill.setAttribute("aria-hidden", "true");
      const lens = document.createElement("span");
      lens.className = "nav-glass-lens";
      lens.setAttribute("aria-hidden", "true");
      bar.insertBefore(lens, bar.firstChild);
      bar.insertBefore(pill, lens);
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
      const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
      const PILL_OVER = 4, COVERS = 0.25;
      // Upstream TAB_BAR periods and constants, taken as they stand.
      const TAB_BAR = {
        settle: { response: 0.4, damping: 0.85 },
        follow: { response: 0.2, damping: 0.85 },
        size: { response: 0.25, damping: 1 },
        lift: 16, magnify: 0.16,
        rise: { response: 0.25, damping: 1 },
        fade: { response: 0.4, damping: 1 },
        hang: 0.22, near: 8, pull: 32,
      };
      // The upstream engine spring solver, verbatim in behaviour (omega/zeta form).
      const stepSpring = (sp, target, omega, zeta, dt) => {
        const d = sp.x - target;
        if (zeta > 0.9995) {
          const b = sp.v + omega * d, e = Math.exp(-omega * dt);
          sp.x = target + (d + b * dt) * e;
          sp.v = (sp.v - omega * b * dt) * e;
        } else {
          const wd = omega * Math.sqrt(1 - zeta * zeta);
          const b = (sp.v + zeta * omega * d) / wd;
          const e = Math.exp(-zeta * omega * dt);
          const cs = Math.cos(wd * dt), sn = Math.sin(wd * dt);
          const x = (d * cs + b * sn) * e;
          sp.x = target + x;
          sp.v = e * wd * (b * cs - d * sn) - zeta * omega * x;
        }
        const scale = Math.max(1, Math.abs(target));
        const settled = Math.abs(sp.x - target) < 5e-4 * scale && Math.abs(sp.v) < 0.005 * scale;
        if (settled) { sp.x = target; sp.v = 0; }
        return !settled;
      };
      const spring = (x = 0) => ({ x, v: 0 });
      const springStep = (sp, target, period, dt, unit = 1) => {
        const moving = stepSpring(sp, target, (2 * Math.PI) / period.response, period.damping, dt);
        if (!moving || Math.abs(sp.x - target) * unit >= 0.01 || Math.abs(sp.v) * unit >= 0.2) return moving;
        sp.x = target; sp.v = 0; return false;
      };
      // The bar's swell and pull, by its size — upstream weigh(), as it stands.
      const weigh = (w, h) => {
        const long = Math.max(w, h), small = long < 120;
        const t = small ? 0 : clamp((Math.min(w, h) - 44) / 116, 0, 1);
        const s = small ? 0 : clamp((long - 44) / 116, 0, 1);
        return {
          scale: long > 0 ? 1 + (16 - 12 * t) / long : 1,
          threshold: small ? 2000 : 6000 + 18000 * t,
          hold: { response: 0.262 + 0.052 * s, damping: 0.625 },
          release: { response: 0.4 - 0.04 * s, damping: 0.375 + 0.225 * s },
        };
      };
      const soft = (x, low, high) => {
        const edge = clamp(x, low, high), tail = (high - low) / 3;
        return tail > 0 ? edge + tail * Math.tanh((0.55 * (x - edge)) / tail) : edge;
      };
      // The lens gives way to its own speed — upstream createFlex(), as it stands.
      const createFlex = () => {
        const width = spring(1), height = spring(1), drift = spring();
        let atP = null, speed = 0, change = 0, sampled = false, since = 0;
        let to = { w: 1, h: 1, x: 0, by: { response: 0.444, damping: 0.56 } };
        const reset = () => {
          atP = null; sampled = false; speed = change = since = 0;
          width.x = height.x = 1; drift.x = width.v = height.v = drift.v = 0;
          to = { ...to, w: 1, h: 1, x: 0 };
        };
        return {
          width, height, drift, reset,
          step(dt, x, w, h) {
            since += dt;
            const drawn = x + drift.x * width.x;
            if (atP === null || since > 0.05 + 1e-9) {
              sampled = false; atP = drawn; speed = change = since = 0;
            } else if (since >= 0.4 / 120) {
              const next = atP + 0.3 * (drawn - atP);
              const wgt = sampled ? 0.3 : 1;
              const nowV = speed + wgt * ((next - atP) / since - speed);
              change += wgt * ((Math.abs(nowV) - Math.abs(speed)) / since - change);
              speed = nowV; atP = next; sampled = true; since = 0;
            }
            const a = springStep(width, to.w, to.by, dt, w);
            const b = springStep(height, to.h, to.by, dt, h);
            const c = springStep(drift, to.x, to.by, dt);
            const t = clamp((Math.min(w, h) - 37) / 33, 0, 1);
            const room = 10 + 90 * t, low = 0.9 - 0.15 * t, high = 1.1 + 0.05 * t;
            const push = Math.abs(change) < 0.001 ? 0 : change / (2000 + 500 * t);
            const widest = Math.min(high, 1 + room / w);
            const thinnest = Math.max(low, 1 - room / h);
            const sx = soft(1 + push * (widest - 1), Math.max(low, 1 - room / w), widest);
            const sy = soft(1 + push * (thinnest - 1), thinnest, Math.min(high, 1 + room / h));
            to = { w: sx, h: sy, x: (((1 - sx) * w) / 2) * (speed < -0.001 ? -1 : 1), by: { response: 0.444 + 0.056 * t, damping: 0.56 + 0.34 * t } };
            return a || b || c || Math.abs(sx - width.x) > 1e-4 || Math.abs(sy - height.x) > 1e-4;
          },
        };
      };
      // Upstream createTabBarMotion(), numbers and laws as they stand.
      const createTabBarMotion = (initialSize, selected) => {
        let at = initialSize, index = selected;
        const centre = (i) => at.slots[i]?.x ?? at.w / 2;
        const x = spring(centre(index));
        const w = spring(at.slots[index]?.w ?? at.h);
        let goal = x.x, wide = w.x, how = TAB_BAR.settle;
        const liftS = spring(), clearS = spring();
        let raised = false, raisedFor = 0, lowering = false, arriving = false;
        const flex = createFlex();
        let bending = false;
        let weight = weigh(at.w, at.h);
        const grow = spring(1), pullX = spring(), pullY = spring(), strain = spring();
        let to = { grow: 1, x: 0, y: 0, strain: 0 };
        let hold = null;
        const tabAt = (px) => {
          const inside = (s) => !!s && px >= s.x - s.w / 2 && px < s.x + s.w / 2;
          return inside(at.slots[index]) ? index : at.slots.findIndex(inside);
        };
        const nearest = (px) => at.slots.reduce((best, s, i) => (Math.abs(s.x - px) < Math.abs(centre(best) - px) ? i : best), 0);
        const travel = (i, target, by) => { goal = target; wide = at.slots[i]?.w ?? wide; how = by; };
        const pullTo = (p) => {
          if (!hold) return;
          const { from } = hold;
          const along = (nowP, startP, length) => {
            const way = nowP - startP;
            const insideAmt = clamp(nowP, 0, length) - clamp(startP, 0, length);
            return Math.sign(way) * Math.min(TAB_BAR.pull / Math.max(1, length), (Math.abs(way) - 0.75 * Math.abs(insideAmt)) / weight.threshold);
          };
          const dx = along(p.x, from.x, at.w), dy = along(p.y, from.y, at.h);
          to = { grow: weight.scale, x: dx * at.w, y: dy * at.h, strain: Math.abs(dx) - Math.abs(dy) };
        };
        return {
          get selected() { return index; },
          get held() { return !!hold; },
          get over() { return hold ? hold.over : index; },
          layout(next) { at = next; weight = weigh(at.w, at.h); if (!hold) travel(index, centre(index), TAB_BAR.settle); },
          rest(i) { index = i; travel(i, centre(i), TAB_BAR.settle); x.x = goal; w.x = wide; x.v = w.v = 0; },
          press(p) {
            const i = tabAt(p.x);
            if (i < 0 || at.slots[i].off) return false;
            arriving = lowering = false;
            hold = { index: i, from: p, over: i, dragged: false };
            pullTo(p);
            travel(i, centre(i), TAB_BAR.settle);
            raised = true; raisedFor = 0;
            return true;
          },
          move(p) {
            if (!hold) return;
            const way = p.x - hold.from.x;
            const next = tabAt(p.x);
            hold.over = next >= 0 ? next : nearest(p.x);
            pullTo(p);
            if (way === 0 && !hold.dragged) return;
            hold.dragged = true;
            const half = (at.slots[hold.over]?.w ?? wide) / 2;
            travel(hold.over, clamp(centre(hold.index) + way, half, Math.max(half, at.w - half)), TAB_BAR.follow);
          },
          release(choose) {
            if (!hold) return index;
            const { over } = hold;
            hold = null;
            to = { grow: 1, x: 0, y: 0, strain: 0 };
            if (choose && at.slots[over] && !at.slots[over].off) index = over;
            travel(index, centre(index), TAB_BAR.settle);
            arriving = Math.abs(x.x - goal) >= TAB_BAR.near;
            lowering = !arriving;
            return index;
          },
          select(i) { if (hold || i === index) return; index = i; travel(i, centre(i), TAB_BAR.settle); },
          step(dt) {
            const a = springStep(x, goal, how, dt);
            const b = springStep(w, wide, TAB_BAR.size, dt);
            if (arriving && Math.abs(x.x - goal) < TAB_BAR.near) { arriving = false; lowering = true; }
            raisedFor += dt;
            if (lowering && raisedFor >= TAB_BAR.hang) raised = lowering = false;
            const c = springStep(liftS, raised ? 1 : 0, TAB_BAR.rise, dt, TAB_BAR.lift);
            const d = springStep(clearS, raised ? 1 : 0, raised ? TAB_BAR.rise : TAB_BAR.fade, dt, 2);
            const by = hold ? weight.hold : weight.release;
            const e = springStep(grow, to.grow, by, dt, at.w);
            const f = springStep(pullX, to.x, by, dt);
            const g = springStep(pullY, to.y, by, dt);
            const hh = springStep(strain, to.strain, by, dt, at.w);
            const sx = Math.max(0.01, grow.x + strain.x);
            const sy = Math.max(0.01, grow.x - strain.x);
            if (raised || c || d || bending) bending = flex.step(dt, at.w / 2 + pullX.x * sx + (x.x - at.w / 2) * sx, wide + (raised ? TAB_BAR.lift : 0), at.h - 8 + (raised ? TAB_BAR.lift : 0));
            else flex.reset();
            return {
              bar: { x: pullX.x * sx, y: pullY.x * sy, sx, sy },
              lens: { x: x.x + flex.drift.x * flex.width.x, w: (w.x + TAB_BAR.lift * liftS.x) * flex.width.x, grow: TAB_BAR.lift * liftS.x, sy: flex.height.x },
              up: clamp(clearS.x, 0, 1),
              size: liftS.x,
              moving: a || b || c || d || e || f || g || hh || bending || arriving || lowering || !!hold,
            };
          },
        };
      };
      const chosenIdx = () => links().findIndex((a) => a.getAttribute("aria-current") === "page");
      // Slots are measured while the bar is still (scale 1), in the bar's own px.
      const measure = () => {
        const br = bar.getBoundingClientRect();
        const els = links();
        const rects = els.map((el) => el.getBoundingClientRect());
        if (br.width && rects.length && rects.every((r) => r.width)) {
          return { w: br.width, h: br.height, slots: rects.map((r, i2) => ({ x: (r.left - br.left) + r.width / 2, w: r.width + 2 * PILL_OVER, off: els[i2].getAttribute("aria-disabled") === "true" })) };
        }
        return { w: bar.offsetWidth || 0, h: bar.offsetHeight || 0, slots: els.map((el) => ({ x: el.offsetLeft + el.offsetWidth / 2, w: el.offsetWidth + 2 * PILL_OVER, off: el.getAttribute("aria-disabled") === "true" })) };
      };
      let size = measure();
      const hashIdx = TABS.findIndex((t) => t[1] === location.hash);
      let motion = createTabBarMotion(size, Math.max(0, chosenIdx() >= 0 ? chosenIdx() : hashIdx));
      let now = null, raf = 0, lastTs = 0;
      const clearMagnify = () => tabInners.forEach((inner) => { if (inner) inner.style.transform = ""; });
      const placeLens = () => {
        const slot = size.slots[motion.selected];
        if (!slot || !size.w || !size.h) { pill.style.opacity = "0"; lens.style.opacity = "0"; return; }
        const h = Math.max(0, size.h - 8);
        pill.style.left = (slot.x - slot.w / 2).toFixed(2) + "px";
        pill.style.top = ((size.h - h) / 2).toFixed(2) + "px";
        pill.style.width = slot.w.toFixed(2) + "px";
        pill.style.height = h.toFixed(2) + "px";
        pill.style.opacity = "1";
        lens.style.opacity = "0";
        clearMagnify();
      };
      const applyFrame = (f) => {
        now = f;
        bar.style.translate = `${f.bar.x.toFixed(3)}px ${f.bar.y.toFixed(3)}px`;
        bar.style.scale = `${f.bar.sx.toFixed(5)} ${f.bar.sy.toFixed(5)}`;
        const h = (size.h - 8 + f.lens.grow) * f.lens.sy;
        const left = f.lens.x - f.lens.w / 2, top = (size.h - h) / 2;
        pill.style.left = left.toFixed(2) + "px";
        pill.style.top = top.toFixed(2) + "px";
        pill.style.width = f.lens.w.toFixed(2) + "px";
        pill.style.height = h.toFixed(2) + "px";
        pill.style.opacity = (1 - f.up).toFixed(3);
        lens.style.left = pill.style.left;
        lens.style.top = pill.style.top;
        lens.style.width = pill.style.width;
        lens.style.height = pill.style.height;
        lens.style.opacity = Math.min(1, f.up / COVERS).toFixed(3);
        // Labelling magnification, as the upstream lens zoom (1 + magnify * size):
        // the tab content under the lifted lens grows; layout never moves.
        for (let i2 = 0; i2 < tabInners.length; i2++) {
          const inner = tabInners[i2];
          if (!inner) continue;
          const slot = size.slots[i2];
          if (!slot) { inner.style.transform = ""; continue; }
          const range = f.lens.w / 2 + slot.w / 2;
          const influence = clamp(1 - Math.abs(slot.x - f.lens.x) / Math.max(1, range), 0, 1);
          const sc = 1 + TAB_BAR.magnify * f.up * f.size * influence;
          inner.style.transform = sc > 1.001 ? `scale(${sc.toFixed(3)})` : "";
        }
      };
      const stop = () => {
        if (raf) cancelAnimationFrame(raf);
        raf = 0; lastTs = 0; now = null;
        bar.style.translate = ""; bar.style.scale = "";
        placeLens();
      };
      const frame = (ts) => {
        raf = 0;
        const dt = lastTs ? clamp((ts - lastTs) / 1000, 0.001, 0.05) : 0.016;
        lastTs = ts;
        const f = motion.step(dt);
        if (!f.moving) { stop(); return; }
        applyFrame(f);
        raf = requestAnimationFrame(frame);
      };
      const run = () => { if (!raf) { lastTs = 0; raf = requestAnimationFrame(frame); } };
      const sync = () => {
        links().forEach((a) => {
          const on = a.getAttribute("aria-current") === "page";
          a.setAttribute("aria-selected", String(on));
          a.tabIndex = on ? 0 : -1;
        });
        const idx = chosenIdx();
        if (idx < 0) { pill.style.opacity = "0"; lens.style.opacity = "0"; return; }
        // Reduced motion: the pill simply moves to the chosen tab, as upstream.
        if (reduced.matches || document.documentElement.dataset.motion === "reduce") { size = measure(); motion.layout(size); motion.rest(idx); stop(); return; }
        if (motion.held) return;
        if (idx !== motion.selected) { motion.select(idx); run(); }
        else if (!now && !raf) { size = measure(); motion.layout(size); motion.rest(motion.selected); placeLens(); }
      };
      GF.hooks.afterRender.push(sync);
      // Press, drag, release — upstream behaviour: the pointer is not captured,
      // the bar listens on the window for the one that holds it.
      const restAt = () => {
        const r = bar.getBoundingClientRect();
        return { left: r.left + r.width / 2 - (now ? now.bar.x : 0) - size.w / 2, top: r.top + r.height / 2 - (now ? now.bar.y : 0) - size.h / 2 };
      };
      let finger = -1, restPos = { left: 0, top: 0 }, letGoAt = -Infinity;
      const localPoint = (e) => ({ x: e.clientX - restPos.left, y: e.clientY - restPos.top });
      const onMove = (e) => { if (e.pointerId !== finger) return; motion.move(localPoint(e)); run(); };
      const onUp = (e) => {
        if (e.pointerId !== finger) return;
        letGo();
        const chose = e.type === "pointerup";
        const i = motion.release(chose);
        run();
        if (!chose) return;
        letGoAt = performance.now();
        const tab = links()[i];
        if (tab && i !== chosenIdx()) {
          tab.click();
          requestAnimationFrame(() => sync());
        }
      };
      const letGo = () => {
        finger = -1;
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
      };
      const onDown = (e) => {
        // The tab is focused as the finger lifts, before the browser knows it was
        // a finger: the ring is for the keyboard (cleared on the next keydown).
        bar.dataset.glassPointed = "";
        if (e.button !== 0 || finger !== -1 || reduced.matches || document.documentElement.dataset.motion === "reduce") return;
        if (!now) { size = measure(); motion.layout(size); motion.rest(Math.max(0, chosenIdx())); }
        if (!size.w) return;
        restPos = restAt();
        if (!motion.press(localPoint(e))) return;
        finger = e.pointerId;
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
        run();
      };
      bar.addEventListener("pointerdown", onDown);
      bar.addEventListener("click", (e) => {
        // The click the browser makes of our release is not a second choice.
        if (!e.isTrusted || e.detail === 0 || performance.now() - letGoAt > 500) return;
        e.preventDefault();
        e.stopPropagation();
      }, true);
      bar.addEventListener("dragstart", (e) => { if (finger !== -1) e.preventDefault(); });
      window.addEventListener("keydown", () => { delete bar.dataset.glassPointed; }, { capture: true });
      const remeasure = () => {
        const next = measure();
        if (next.w === size.w && next.h === size.h) return;
        size = next;
        motion.layout(size);
        if (!now && !raf) { motion.rest(motion.selected); placeLens(); }
      };
      if (typeof ResizeObserver !== "undefined") new ResizeObserver(remeasure).observe(bar);
      window.addEventListener("resize", remeasure, { passive: true });
      if (reduced.addEventListener) reduced.addEventListener("change", () => { if (reduced.matches) { motion.rest(Math.max(0, chosenIdx())); stop(); } });
      bar.addEventListener("keydown", (e) => {
        const a = e.target && e.target.closest ? e.target.closest("a[data-tab]") : null;
        if (!a) return;
        const all = links(), i = all.indexOf(a);
        let j = null;
        if (e.key === "ArrowRight" || e.key === "ArrowDown") j = (i + 1) % all.length;
        else if (e.key === "ArrowLeft" || e.key === "ArrowUp") j = (i - 1 + all.length) % all.length;
        else if (e.key === "Home") j = 0;
        else if (e.key === "End") j = all.length - 1;
        if (j === null) return;
        e.preventDefault(); all[j].focus(); all[j].click();
      });
    })();

    // v6.11 segmented controls use the selected button's static frosted surface.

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
        const el = ev.target && ev.target.closest ? ev.target.closest(".glass,.hero,.tabbar,.sheet,.btn,.chip,.iconbtn,.fab,.catgrid button,.seg button") : null;
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;
        el.style.setProperty("--mx", (((ev.clientX - r.left) / r.width) * 100).toFixed(1) + "%");
        el.style.setProperty("--my", (((ev.clientY - r.top) / r.height) * 100).toFixed(1) + "%");
      });
    }, { passive: true });
    // v7.0.56 GlassButton adaptation: upstream bilalgursen/liquid-glass GlassButton +
    // GlassLayer press/pull laws ported to this WebView (MIT, see THIRD_PARTY_NOTICE).
    // Press scale 1.08 (hover 1.04) on SPRINGS.press {omega:16, zeta:0.6}; a held pointer
    // pulls .btn/.fab through PULL rubber-band limits, stretching along the pull, then
    // swings back on the release spring. Chips/segments only grow (never pull/hijack scroll).
    const BUTTON_SPRING = { omega: 16, zeta: 0.6 };
    const BUTTON_SPRINGS = {
      press: { omega: 16, zeta: 0.6 },
      hoverX: { omega: 17, zeta: 0.42 },
      hoverY: { omega: 12, zeta: 0.34 },
    };
    const BUTTON_PRESS_SCALE = 1.08;
    const BUTTON_HOVER_SCALE = 1.04;
    const PULL = {
      on: true, smallUntil: 72, smallReach: 4, smallReachPerPx: 0.15,
      reach: 3, reachPerPx: 0.04, reachMax: 10, resistance: 0.55,
      follow: 0.18, followPerPx: 5e-4, release: 0.5, releaseBounce: 0.42,
      stretch: 0.5, stretchPerSpeed: 7e-5, stretchPerDrift: 5e-5,
      smallStretchMax: 0.2, stretchMax: 0.12, driftIn: 12, driftOut: 10,
    };
    const rubberBand = (offset, limit, resistance = 0.55) => {
      if (!(limit > 0)) return 0;
      return Math.sign(offset) * limit * (1 - 1 / ((Math.abs(offset) * resistance) / limit + 1));
    };
    const stepSpring = (s, target, spr, dt) => {
      const omega = spr.omega, zeta = spr.zeta;
      const d = s.x - target;
      if (zeta > 0.9995) {
        const b = s.v + omega * d;
        const e = Math.exp(-omega * dt);
        s.x = target + (d + b * dt) * e;
        s.v = (s.v - omega * b * dt) * e;
      } else {
        const wd = omega * Math.sqrt(1 - zeta * zeta);
        const b = (s.v + zeta * omega * d) / wd;
        const e = Math.exp(-zeta * omega * dt);
        const cos = Math.cos(wd * dt), sin = Math.sin(wd * dt);
        const x = (d * cos + b * sin) * e;
        s.x = target + x;
        s.v = e * wd * (b * cos - d * sin) - zeta * omega * x;
      }
      const scale = Math.max(1, Math.abs(target));
      const settled = Math.abs(s.x - target) < 5e-4 * scale && Math.abs(s.v) < 0.005 * scale;
      if (settled) { s.x = target; s.v = 0; }
      return !settled;
    };
    const buttonStep = (s, target, dt, spr) => stepSpring(s, target, spr || BUTTON_SPRING, dt);
    const clampNum = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    let buttonMotion = null, heldBtn = null, buttonRaf = 0, buttonLastTs = 0;
    const clearButtonMotion = () => {
      if (!buttonMotion) return;
      buttonMotion.el.style.transform = "";
      buttonMotion.el.classList.remove("glass-pressed", "glass-pulling", "glass-spring-motion");
      buttonMotion = null; heldBtn = null; buttonRaf = 0; buttonLastTs = 0;
    };
    const buttonFrame = (ts) => {
      buttonRaf = 0;
      const m = buttonMotion;
      if (!m) return;
      const dt = Math.max(0.001, Math.min(0.05, buttonLastTs ? (ts - buttonLastTs) / 1000 : 0.016));
      buttonLastTs = ts;
      let txTarget = 0, tyTarget = 0, pullSpring;
      if (m.pressed && m.pullable && PULL.on) {
        const small = m.size <= PULL.smallUntil;
        const dx = small ? m.nowX - m.pressX : m.nowX - clampNum(m.nowX, m.restCX - m.w / 2, m.restCX + m.w / 2);
        const dy = small ? m.nowY - m.pressY : m.nowY - clampNum(m.nowY, m.restCY - m.h / 2, m.restCY + m.h / 2);
        const limit = small ? PULL.smallReach + PULL.smallReachPerPx * m.size : Math.min(PULL.reachMax, PULL.reach + PULL.reachPerPx * m.size);
        txTarget = rubberBand(dx, limit, PULL.resistance);
        tyTarget = rubberBand(dy, limit, PULL.resistance);
        if (m.lastNowT) {
          const pdt = Math.max(0.001, dt);
          m.driftX += (((m.nowX - (m.lastNowX ?? m.nowX)) / pdt) - m.driftX) * Math.min(1, dt * PULL.driftIn);
          m.driftY += (((m.nowY - (m.lastNowY ?? m.nowY)) / pdt) - m.driftY) * Math.min(1, dt * PULL.driftIn);
        }
        m.lastNowX = m.nowX; m.lastNowY = m.nowY; m.lastNowT = ts;
        pullSpring = { omega: (2 * Math.PI) / (PULL.follow + PULL.followPerPx * m.size), zeta: 1 };
      } else {
        pullSpring = { omega: (2 * Math.PI) / PULL.release, zeta: 1 - PULL.releaseBounce };
        m.driftX = Math.abs(m.driftX) < 1 ? 0 : m.driftX * Math.exp(-dt * PULL.driftOut);
        m.driftY = Math.abs(m.driftY) < 1 ? 0 : m.driftY * Math.exp(-dt * PULL.driftOut);
      }
      const tx = buttonStep(m.tx, txTarget, dt, pullSpring);
      const ty = buttonStep(m.ty, tyTarget, dt, pullSpring);
      const sx = buttonStep(m.sx, m.pressed ? m.base : 1, dt, BUTTON_SPRING);
      const sy = buttonStep(m.sy, m.pressed ? m.base : 1, dt, BUTTON_SPRING);
      const smallNow = m.size <= PULL.smallUntil;
      const most = smallNow ? PULL.smallStretchMax : PULL.stretchMax;
      const along = (pull, length, drift) => Math.min(most, (PULL.stretch * Math.abs(pull.x)) / Math.max(1, length) + PULL.stretchPerSpeed * Math.abs(pull.v) + PULL.stretchPerDrift * Math.abs(drift));
      const kx = (m.pressed || m.tx.x || m.ty.x) ? along(m.tx, m.w, m.driftX) : 0;
      const ky = (m.pressed || m.tx.x || m.ty.x) ? along(m.ty, m.h, m.driftY) : 0;
      const stretchX = (1 + kx) / Math.sqrt(1 + ky);
      const stretchY = (1 + ky) / Math.sqrt(1 + kx);
      m.stretchX = stretchX; m.stretchY = stretchY;
      const renderSX = m.sx.x * stretchX;
      const renderSY = m.sy.x * stretchY;
      m.el.style.transform = `translate3d(${m.tx.x.toFixed(2)}px,${m.ty.x.toFixed(2)}px,0) scale(${renderSX.toFixed(4)},${renderSY.toFixed(4)})`;
      const driftStill = Math.abs(m.driftX) < 1 && Math.abs(m.driftY) < 1;
      if (!m.pressed && !tx && !ty && !sx && !sy && driftStill) { clearButtonMotion(); return; }
      buttonRaf = requestAnimationFrame(buttonFrame);
    };
    const wakeButton = () => { if (!buttonRaf) { buttonLastTs = 0; buttonRaf = requestAnimationFrame(buttonFrame); } };
    const pressButton = (el, id, x, y) => {
      if (!el || el.disabled || el.getAttribute("aria-disabled") === "true") return;
      // v8.0.3: selector controls inside sheets swap instantly (see the
      // styles.css v8.0.3 layer). Scaling them on a JS spring re-rastered
      // the sheet body every frame and the lower tiles blinked in late;
      // the spring stays for buttons themselves.
      if (el.closest(".sheet") && !el.closest(".btn,.fab") && el.closest(".chip,.catgrid button,.seg button")) return;
      if (buttonMotion && buttonMotion.el !== el) clearButtonMotion();
      const r = el.getBoundingClientRect();
      if (r.width && r.height && Number.isFinite(x) && Number.isFinite(y)) {
        el.style.setProperty("--mx", (((x - r.left) / r.width) * 100).toFixed(1) + "%");
        el.style.setProperty("--my", (((y - r.top) / r.height) * 100).toFixed(1) + "%");
      }
      const pullable = !!el.closest(".btn,.fab");
      const w = Math.max(r.width || el.offsetWidth || 1, 1);
      const h = Math.max(r.height || el.offsetHeight || 1, 1);
      const size = Math.max(w, h);
      const base = pullable ? BUTTON_PRESS_SCALE : BUTTON_HOVER_SCALE;
      if (!buttonMotion) buttonMotion = { el, pressed: true, base, stretchX: 1, stretchY: 1, pullX: 0, pullY: 0,
        sx: { x: 1, v: 0 }, sy: { x: 1, v: 0 }, tx: { x: 0, v: 0 }, ty: { x: 0, v: 0 }, pullable,
        pressX: Number.isFinite(x) ? x : (r.left + w / 2), pressY: Number.isFinite(y) ? y : (r.top + h / 2),
        nowX: Number.isFinite(x) ? x : (r.left + w / 2), nowY: Number.isFinite(y) ? y : (r.top + h / 2),
        restCX: r.left + w / 2, restCY: r.top + h / 2, w, h, size, driftX: 0, driftY: 0, lastNowX: null, lastNowY: null, lastNowT: 0 };
      else {
        buttonMotion.pressed = true; buttonMotion.base = base; buttonMotion.stretchX = 1; buttonMotion.stretchY = 1; buttonMotion.pullable = pullable;
        buttonMotion.pressX = Number.isFinite(x) ? x : buttonMotion.pressX; buttonMotion.pressY = Number.isFinite(y) ? y : buttonMotion.pressY;
        buttonMotion.nowX = buttonMotion.pressX; buttonMotion.nowY = buttonMotion.pressY;
        buttonMotion.restCX = r.left + w / 2; buttonMotion.restCY = r.top + h / 2; buttonMotion.w = w; buttonMotion.h = h; buttonMotion.size = size;
        buttonMotion.driftX = 0; buttonMotion.driftY = 0; buttonMotion.lastNowX = null; buttonMotion.lastNowY = null; buttonMotion.lastNowT = 0;
      }
      heldBtn = { el, id, x: buttonMotion.pressX, y: buttonMotion.pressY };
      el.classList.add("glass-pressed", "glass-spring-motion");
      wakeButton();
    };
    const releaseButton = (id) => {
      if (!buttonMotion || !heldBtn || heldBtn.id !== id) return;
      buttonMotion.pressed = false;
      heldBtn.el.classList.remove("glass-pressed", "glass-pulling");
      heldBtn = null;
      wakeButton();
    };
    document.addEventListener("pointerdown", (e) => {
      if (reduced.matches || (e.button !== undefined && e.button !== 0)) return;
      const el = e.target && e.target.closest ? e.target.closest(".btn,.fab,.chip,.iconbtn,.glass-bgroup-item,.catgrid button,.seg button,.toast button") : null;
      pressButton(el, e.pointerId, e.clientX, e.clientY);
    }, { passive: true });
    document.addEventListener("pointermove", (e) => {
      if (!heldBtn || heldBtn.id !== e.pointerId || !buttonMotion || !buttonMotion.pullable || reduced.matches) return;
      const m = buttonMotion;
      m.nowX = e.clientX; m.nowY = e.clientY;
      m.pullX = m.nowX - m.pressX; m.pullY = m.nowY - m.pressY;
      m.el.classList.add("glass-pulling");
      wakeButton();
    }, { passive: true });
    try { GF.glassButtonConsts = { BUTTON_SPRING, BUTTON_SPRINGS, BUTTON_PRESS_SCALE, BUTTON_HOVER_SCALE, PULL, rubberBand, stepSpring }; } catch (e) {}
    document.addEventListener("pointerup", (e) => releaseButton(e.pointerId), { passive: true });
    document.addEventListener("pointercancel", (e) => releaseButton(e.pointerId), { passive: true });
    document.addEventListener("keydown", (e) => {
      if (e.repeat || (e.key !== "Enter" && e.key !== " ")) return;
      const el = e.target && e.target.closest ? e.target.closest(".btn,.fab,.chip,.iconbtn,.glass-bgroup-item,.catgrid button,.seg button,.toast button") : null;
      if (!el) return;
      pressButton(el, -2, NaN, NaN);
    }, true);
    document.addEventListener("keyup", (e) => { if (e.key === "Enter" || e.key === " ") releaseButton(-2); }, true);
    window.addEventListener("blur", () => { if (heldBtn) releaseButton(heldBtn.id); });
    // v6.6: arrow keys move focus within a selector group (chips/catgrid/seg);
    // activation stays native Space/Enter button click, so values/semantics are unchanged.
    document.addEventListener("keydown", (e) => {
      if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(e.key)) return;
      const b = e.target && e.target.closest ? e.target.closest(".chips .chip,.catgrid button,.seg button,.glass-bgroup-item") : null;
      if (!b) return;
      const group = b.closest(".chips,.catgrid,.seg,.glass-bgroup");
      if (!group) return;
      const all = [...group.querySelectorAll("button,a[href]")].filter((x) => x.getAttribute("aria-disabled") !== "true" && !x.disabled);
      const i = all.indexOf(b);
      if (i < 0) return;
      let j = null;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") j = (i + 1) % all.length;
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") j = (i - 1 + all.length) % all.length;
      else if (e.key === "Home") j = 0;
      else if (e.key === "End") j = all.length - 1;
      if (j === null) return;
      e.preventDefault();
      all[j].focus();
      if (b.closest(".seg-tabs")) all[j].click();
    });
    // v7: the global FAB is gone; the single plus entry point lives in the Home top button group.
    GF.store.subscribe(() => GF.render());
    for (const f of GF.hooks.boot) await f();
    if (!location.hash) history.replaceState(null, "", "#/home");
    GF.render();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
