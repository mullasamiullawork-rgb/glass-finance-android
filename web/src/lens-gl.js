/* Finance Tracker v8.2 — WebGL2 tab-bar lens (one shared canvas).

   The DOM lens in the bottom tab bar (.nav-glass-lens, driven by the upstream GlassTabBar springs in app.js)
   stays the source of truth for position, size and opacity, and keeps its backdrop blur. When Visual effects
   resolve to a WebGL lens (GF.fx.webglLens: WebGL2 present, not low-memory, motion allowed), ONE shared
   canvas behind the tab icons paints the optical part the CSS cannot: a refracted rim with a soft specular
   arc and a faint edge dispersion, in the neutral palette (no tinted accents). Liquid-glass optics follow the
   reference engine at liquidglass.onemorethink.dev (bilalgursen/liquid-glass, MIT) in spirit: a rounded-rect
   signed distance field, a rim band, and light from the top-left.

   Cost control: no render loop. A MutationObserver on the DOM lens's style schedules one frame per change
   (coalesced to requestAnimationFrame), so the GPU works only while the lens is moving and stays idle when
   it is still. A lost context, a compile failure or a switch to Smooth/Reduced hides the canvas and leaves
   the CSS lens exactly as before (html[data-lens=css]). */
(function () {
  const GF = window.GF;
  const VS = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;
  const FS = `#version 300 es
precision mediump float;
uniform vec2 uRes; uniform vec4 uRect; uniform float uAlpha; uniform float uDark; uniform float uDpr;
out vec4 o;
float sdRound(vec2 q, vec2 b, float r){ vec2 d = abs(q) - b + r; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
void main(){
  vec2 frag = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 c = uRect.xy + uRect.zw * 0.5;
  vec2 hs = uRect.zw * 0.5;
  float r = min(hs.x, hs.y);
  float d = sdRound(frag - c, hs, r);
  float px = uDpr;
  float inside = 1.0 - smoothstep(-px, px, d);
  if (inside <= 0.0 || uAlpha <= 0.0) { o = vec4(0.0); return; }
  float rim = 1.0 - smoothstep(0.0, 3.0 * px, -d);
  vec2 n = normalize((frag - c) / max(hs, vec2(1.0)));
  float lightTL = clamp(dot(n, normalize(vec2(-0.55, -0.85))), 0.0, 1.0);
  float lightBR = clamp(dot(n, normalize(vec2(0.55, 0.85))), 0.0, 1.0);
  float spec = pow(lightTL, 6.0) * rim;
  float shade = pow(lightBR, 3.0) * rim;
  float yy = (frag.y - uRect.y) / max(uRect.w, 1.0);
  float sheen = (1.0 - smoothstep(0.0, 0.5, yy)) * 0.10;
  float disp = rim * 0.05;
  vec3 col = vec3(1.0) * (spec * (uDark > 0.5 ? 0.55 : 0.95) + sheen);
  col += vec3(disp * 0.6, disp * 0.8, disp);
  float a = (spec * 0.9 + sheen + shade * (uDark > 0.5 ? 0.25 : 0.10) + rim * 0.12) * inside * uAlpha;
  vec3 shadeCol = uDark > 0.5 ? vec3(0.0) : vec3(0.11, 0.13, 0.12);
  col = mix(col, shadeCol, shade * 0.5);
  o = vec4(col * a, a);
}`;
  const L = (GF.lensGL = { canvas: null, gl: null, prog: null, frames: 0, active: false, pending: 0 });

  function compile(gl, type, src) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { L.error = gl.getShaderInfoLog(s); gl.deleteShader(s); return null; }
    return s;
  }
  function init(bar) {
    if (L.gl) return true;
    const cv = document.createElement("canvas");
    cv.className = "nav-lens-gl"; cv.setAttribute("aria-hidden", "true");
    let gl = null;
    try { gl = cv.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: "low-power" }); } catch (e) { gl = null; }
    if (!gl) return false;
    const vs = compile(gl, gl.VERTEX_SHADER, VS), fs = compile(gl, gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return false;
    const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return false;
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.useProgram(pr); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    L.u = { res: gl.getUniformLocation(pr, "uRes"), rect: gl.getUniformLocation(pr, "uRect"), alpha: gl.getUniformLocation(pr, "uAlpha"), dark: gl.getUniformLocation(pr, "uDark"), dpr: gl.getUniformLocation(pr, "uDpr") };
    cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); L.gl = null; GF.onMemoryPressure ? GF.onMemoryPressure() : off(); });
    const domLens = bar.querySelector(".nav-glass-lens");
    if (domLens && domLens.after) domLens.after(cv); else bar.insertBefore(cv, bar.firstChild);
    L.canvas = cv; L.gl = gl; L.prog = pr;
    return true;
  }
  function draw() {
    L.pending = 0;
    const gl = L.gl, bar = document.getElementById("tabbar"), lens = bar && bar.querySelector(".nav-glass-lens");
    if (!gl || !lens || !L.active) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(bar.clientWidth * dpr)), h = Math.max(1, Math.round(bar.clientHeight * dpr));
    if (L.canvas.width !== w || L.canvas.height !== h) { L.canvas.width = w; L.canvas.height = h; }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const x = parseFloat(lens.style.left) || 0, y = parseFloat(lens.style.top) || 0;
    const lw = parseFloat(lens.style.width) || lens.offsetWidth, lh = parseFloat(lens.style.height) || lens.offsetHeight;
    const a = lens.style.opacity === "" ? 1 : Number(lens.style.opacity) || 0;
    // The DOM lens may also carry a spring transform (lift/stretch); avoid forced style recalc when unset.
    let tx = 0, ty = 0, sx = 1, sy = 1;
    if (lens.style.transform) {
      try { const m = new DOMMatrixReadOnly(getComputedStyle(lens).transform); tx = m.m41; ty = m.m42; sx = m.a || 1; sy = m.d || 1; } catch (e) {}
    }
    const W = lw * sx, H = lh * sy, X = x + tx + (lw - W) / 2, Y = y + ty + (lh - H) / 2;
    gl.uniform2f(L.u.res, w, h);
    gl.uniform4f(L.u.rect, X * dpr, Y * dpr, W * dpr, H * dpr);
    gl.uniform1f(L.u.alpha, a);
    gl.uniform1f(L.u.dark, document.documentElement.dataset.theme === "dark" ? 1 : 0);
    gl.uniform1f(L.u.dpr, dpr);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    L.frames++;
  }
  const schedule = () => { if (L.active && !L.pending) L.pending = requestAnimationFrame(draw); };
  function off() {
    L.active = false;
    if (L.pending) { cancelAnimationFrame(L.pending); L.pending = 0; }
    if (L.canvas) L.canvas.style.display = "none";
    document.documentElement.dataset.lens = "css";
  }
  function on() {
    const bar = document.getElementById("tabbar");
    if (!bar || !bar.querySelector(".nav-glass-lens")) return false;
    if (!init(bar)) { off(); return false; }
    L.active = true; L.canvas.style.display = "";
    if (!L.obs) {
      L.obs = new MutationObserver(schedule);
      L.obs.observe(bar.querySelector(".nav-glass-lens"), { attributes: true, attributeFilter: ["style", "class"] });
      new MutationObserver(schedule).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      window.addEventListener("resize", schedule);
    }
    schedule();
    return true;
  }
  GF.lensGLSync = (fx) => { if (fx && fx.webglLens && typeof WebGL2RenderingContext !== "undefined") on(); else off(); };
  GF.hooks.fxChange = GF.hooks.fxChange || [];
  GF.hooks.fxChange.push((fx) => setTimeout(() => GF.lensGLSync(fx), 0));
  // First sync after the tab bar and its DOM lens exist (app.js builds them on boot).
  document.addEventListener("DOMContentLoaded", () => setTimeout(() => GF.fx && GF.lensGLSync(GF.fx), 50));
})();
