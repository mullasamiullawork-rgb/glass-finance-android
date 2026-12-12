# Third-party notices

## Liquid Glass components (MIT) — adapted, not copied verbatim

Glass Finance v6.0/v6.1/v6.2/v6.3/v6.4/v6.5/v6.6/v6.7/v6.8 recreates the material and interaction behaviour of the
open-source project **liquid-glass** by Bilal Abdullah Gürşen:
https://github.com/bilalgursen/liquid-glass

This app is a vanilla-JS Capacitor WebView app. The upstream kit is React 19 +
Tailwind + a WebGL2 shader engine (`@ui-sdk/react` / `@ui-sdk/core`), which cannot
run verbatim inside this WebView, so the following are reimplemented in CSS/JS from
the upstream component sources, keeping their geometry, timings and behaviour
constants:

- `glass-button.tsx` / `glass-layer.tsx` — clear-glass fallback material, sizes,
  `#3291FF` focus ring, disabled opacity, hover swell / press-grow / hold-and-pull.
- v6.6 selector chips — the same `glass-button.tsx` clear/tinted material applied to every
  `.chip` / `.catgrid` / `.seg` selector group (account, payment method, category, type,
  quick-date and suggestion chips, plus analogous groups): clear pill at rest, accent-tinted
  pressed-in glass when selected, source press-grow + press glow, #3291FF focus ring,
  disabled dimming; chips glow on press but never pull/scroll-hijack (pull stays on main
  buttons) and are explicit `type="button"` so they can never submit a form.
- `glass-action-button.tsx` — the arrow droplet that melts into the body while an
  action is pending and after success (spinner, then a drawn check), splits off
  again with an error label until the next press, and locks re-entry while pending.
- `glass-tabs.tsx` / `glass-lens.tsx` — the sliding selection lens: slide spring
  omega 14 / zeta .75, press 16 / .6, drag 40 / .999; travel swell +12% width / +35% height;
  press-and-hold glass apart from the selection (100ms hold, 80ms grace), drag-to-select,
  keyboard selection snaps in place (byKey), the selected label reads unselected while the
  lens travels and selected-coloured under it. The `@ui-sdk` segmented behaviour (one tab
  stop, arrow keys, `#3291FF` focus ring) is reproduced with role=tablist/tab, aria-selected
  and roving tabindex on the existing links; the WebGL refraction canvas is not ported.
- v6.7 segmented lens + neutral tab palette — the same `glass-tabs.tsx`/`glass-lens.tsx` springs now drive one
  travelling lens in the Bills status tabs and the Analytics range selector (spring state is carried across the
  full re-render those tracks go through on every selection change). Per the app owner's palette direction, every
  tab/segmented control including the main-navigation lens uses a colour-neutral frosted material (frosted white
  in light mode, neutral frosted dark in dark mode, neutral shadows and focus rings) instead of the previous
  coloured tab selection; standalone selector chips keep their v6.6 tinted state. The upstream WebGL2 refraction
  canvas is not ported, as before.
- `glass-date-reel.tsx` — the drum date/time reel: 36px rows at 20° per row
  (radius 3.36 rows, `cos^1.5` fade), 42px of drag per row, `e^-3t` flick glide,
  settle spring omega 17.5 / zeta 1.04, rubber-band overscroll (limit 3 rows,
  resistance 0.5), 60px wheel delta per row.

- `glass-card.tsx` — the frosted card face: 28px corners, tint .85 white in light / .62 of
  #282828 in dark, fallback frost blur 3px at saturate(150%), the two-layer soft shadow
  (0 16.5px 36px / 0 26.4px 55.9px at 8% black), and the dark inner rim line (white 45%
  just inside the edge, faint black 17% outline). Upstream bends the backdrop through a
  WebGL2 radial lens (bendDepth .7, bendCurve 12); that refraction is not ported — the
  tinted translucent face, sheen and rim light recreate the frost in this WebView, and
  long lists frost only their container, never each row.

- `glass-menu.tsx` / `glass-popup.tsx` / `engine.ts` (MENU motion) — the signature pour:
  the trigger's glass expands into the menu in the direction the menu opens (above, below
  or beside it, 8px side offset) with the trigger-centre origin, trigger-sized start and
  24px corners (min-width 176px, 6px padding), springs past its resting place and settles,
  and flows back into the trigger on close; submenus sit beside their row (source sideOffset
  14 / alignOffset -6, quick 150ms ease). Keyboard (arrows/Home/End/Escape/typeahead,
  Enter/Space) and checkbox/radio/group semantics follow the upstream item kinds; the
  upstream WebGL2 grow surface (reach/size/round springs, frost ramp, label blur) is
  recreated with transform/opacity/blur keyframes in this WebView.
- `controls/Switch.tsx` — the glass switch: source geometry (track 137x60, knob 81x51,
  pad 4.5, travel 47 units) scaled to a 28px track (64px wide, knob 37.8x23.8px, travel
  21.9px), on colour accent #3291FF, off tracks #c6c5c9 (light) / #34353b (dark), white
  frost resting knob (#ffffff -> #e9ebef), lens swell 1.55 while pressed/dragging/travelling,
  and the pointer flick rule (0.11 px/ms over an 80ms trail window, else majority position).
  Existing settings keep their exact stored values and handlers; `role=switch` /
  `aria-checked` remain on the same buttons, with a 44px touch target and #3291FF focus ring.

No upstream source files are copied into this repository; the adaptations live in
`web/src/styles.css` (v6.0–v6.7 sections), `web/src/app.js` (pointer specular,
hold-and-pull and the Glass Tabs lens) and `web/src/glass.js` (action button + date reel +
glass menu/switch).

Full MIT license text:

MIT License

Copyright (c) 2026 Bilal Abdullah Gürşen

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

- v6.8 stability and neutral Home action button polish; upstream Liquid Glass attribution remains unchanged.
