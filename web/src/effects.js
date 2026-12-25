/* Finance Tracker v8.0 — visual effects governor (Settings → Visual effects: Auto, Smooth, Glass, Reduced).

   Why: every frosted surface (backdrop-filter) re-samples what is behind it whenever that content moves.
   The ambient background blobs (.orbs) used an endless 22–30 s drift, so on a Poco M6 Pro class WebView
   EVERY glass card, the tab bar and sheets were re-blurred on every frame even when the user was doing
   nothing (measured in headless Chromium at 4× CPU throttle: nav 11–14 fps, scroll 18–20 fps, sheet 12–15 fps;
   with the drift stopped, scroll ≈ 59 fps). So:

   - Auto (default): full glass, background still. WebGL2 lens only when WebGL2 exists and the device is not
     low-memory; otherwise the same layout with the CSS lens (documented fallback, never called the shader).
   - Smooth: lighter blur radii, still background, no WebGL lens.
   - Glass: full glass; the background drifts for a few seconds after a screen change, then stops (idle = still).
   - Reduced: no backdrop blur, no motion; solid translucent surfaces (clean fallback appearance).

   The OS "reduce motion" setting always wins over motion (data-motion="reduce").
   Resolved state is exposed as GF.fx = { setting, mode, webgl2, lowMemory, reducedMotion }. */
(function () {
  const GF = window.GF;
  const root = document.documentElement;
  const MODES = ["auto", "smooth", "glass", "reduced"];
  GF.FX_MODES = MODES;

  let webgl2Cache = null;
  GF.hasWebGL2 = () => {
    if (webgl2Cache !== null) return webgl2Cache;
    try {
      const c = document.createElement("canvas");
      const gl = c.getContext("webgl2", { failIfMajorPerformanceCaveat: true });
      webgl2Cache = !!gl;
      // Free the probe context straight away so it never counts against the WebView's context limit.
      if (gl) { const lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext(); }
    } catch (e) { webgl2Cache = false; }
    return webgl2Cache;
  };
  GF.lowMemory = () => {
    try { if (typeof navigator.deviceMemory === "number" && navigator.deviceMemory <= 2) return true; } catch (e) {}
    return !!GF._memoryPressure;
  };
  const mqReduce = matchMedia("(prefers-reduced-motion: reduce)");

  GF.resolveEffects = (setting, env) => {
    const s = MODES.includes(setting) ? setting : "auto";
    const e = env || { webgl2: GF.hasWebGL2(), lowMemory: GF.lowMemory(), reducedMotion: mqReduce.matches };
    let mode;
    if (s === "auto") mode = e.lowMemory ? "smooth" : "balanced";
    else if (s === "glass") mode = "glass";
    else mode = s; // smooth | reduced
    const lens = (mode === "balanced" || mode === "glass") && e.webgl2 && !e.lowMemory && !e.reducedMotion;
    return { setting: s, mode, webgl2: !!e.webgl2, lowMemory: !!e.lowMemory, reducedMotion: !!e.reducedMotion, webglLens: lens };
  };

  let driftTimer = 0;
  const stopDrift = () => { clearTimeout(driftTimer); driftTimer = 0; root.classList.remove("fx-drift"); };
  /** Glass mode only: let the background drift briefly after a screen change, then hold still. */
  GF.fxNudge = () => {
    if (!GF.fx || GF.fx.mode !== "glass" || GF.fx.reducedMotion || document.hidden) return;
    root.classList.add("fx-drift");
    clearTimeout(driftTimer);
    driftTimer = setTimeout(stopDrift, 4000);
  };

  GF.applyEffects = () => {
    let setting = "auto";
    try { setting = (GF.store && GF.store.data && GF.store.data.settings && GF.store.data.settings.effects) || "auto"; } catch (e) {}
    // perf probe hook (tests/perf only): localStorage "gf-fx-probe" forces a mode without touching user data.
    try { const p = localStorage.getItem("gf-fx-probe"); if (p && MODES.includes(p)) setting = p; } catch (e) {}
    GF.fx = GF.resolveEffects(setting);
    root.dataset.fx = GF.fx.mode;
    root.dataset.motion = GF.fx.reducedMotion || GF.fx.mode === "reduced" ? "reduce" : "full";
    root.dataset.lens = GF.fx.webglLens ? "webgl" : "css";
    stopDrift();
    try { (GF.hooks.fxChange || []).forEach((f) => f(GF.fx)); } catch (e) {}
    return GF.fx;
  };
  GF.hooks.fxChange = GF.hooks.fxChange || [];
  mqReduce.addEventListener && mqReduce.addEventListener("change", () => GF.applyEffects());
  document.addEventListener("visibilitychange", () => { if (document.hidden) stopDrift(); });
  // Native layer (onTrimMemory) or a lost WebGL context can call this to drop to the light path.
  GF.onMemoryPressure = () => { GF._memoryPressure = true; GF.applyEffects(); };
})();
