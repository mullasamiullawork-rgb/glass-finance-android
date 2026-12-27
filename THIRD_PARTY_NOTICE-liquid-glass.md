# Third-party notices

## Liquid Glass components (MIT) — adapted, not copied verbatim

Glass Finance v6.0 through v6.11 recreates the material and interaction behaviour of the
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
- `glass-tabs.tsx` / `glass-lens.tsx` — an earlier adaptation for navigation and the Bills/Analytics
  segmented controls. The moving selection lens was removed in v6.11 at the app owner's request;
  those controls now use a static neutral frosted highlight with no lens travel, spring, or selection
  filter. Accessible selected-state attributes and keyboard behavior remain.
- `glass-slide-to-confirm.tsx` — new Income/Expense creation uses an adapted CSS/JavaScript
  track and handle, not the upstream React/WebGL2 source verbatim. An incomplete drag springs back
  without saving; completion uses the adapted threshold/flick behavior, existing form validation,
  duplicate-confirm flow, accessible keyboard controls, and exactly-once persistence. Edit and
  Transfer retain their ordinary Save control.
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

- `glass-menu.tsx` / `glass-popup.tsx` / `engine.ts` (MENU motion, v6.5) — the signature pour:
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
`web/src/styles.css` (v6.0–v6.7 sections), `web/src/app.js` (pointer specular and button motion; tab lens removed in v6.11) and
`web/src/sheet-add.js` (slide-to-confirm) and `web/src/glass.js` (action button + date reel +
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

- v6.8 stability and neutral Home action button polish. v6.11 adds the adapted slide-to-confirm and removes the tab-selection lens; upstream Liquid Glass attribution remains unchanged.


## v6.12 GlassCard adaptation

The existing finance summary surfaces received a CSS adaptation of the upstream `glass-card.tsx` material: its 28px shape, light/dark tints, light frost, neutral sheen and depth. The original renderer relies on React and the shared WebGL2 glass engine; this app uses a static Capacitor-compatible CSS surface instead. The neutral tint and low blur are tuned for readability and scrolling on Android. The source component is not included verbatim.


## v7 adaptations (button group, search, switch, card refresh)

All four upstream MIT components from github.com/bilalgursen/liquid-glass were inspected at
their source files and faithfully adapted to this vanilla Capacitor app; none runs verbatim
because the upstream renderer needs React and WebGL2 snapshots.

- `glass-button-group.tsx` (plus its demo): the Home top group reproduces the nested
  structure — an outer group that only spaces items, an inner shared glass body holding
  Settings/Search/Eye, and Plus standing apart in clearer material — with reveal labels
  beside the icon (only where the viewport fits them; icon-only with aria-labels otherwise),
  body swell on focus/hover and the existing spring press. The demo's GlassMenu "More"
  trigger is not reused (there is no such action in the top bar), and the upstream blue
  focus ring was replaced with the neutral palette. The floating plus button was removed
  so Plus in the group is the single add entry point.
- `glass-search.tsx` (plus its demo): layered search with per-layer items/search, droplet
  budding on an empty focused field, melt-back and grow-down results on typing,
  droplet/chip single-layer scoping, best-match completion (Tab / ArrowRight at end),
  Escape/Backspace scope clearing, arrow-key highlight with Enter, and late slow-layer
  results joining via a monotonic sequence guard so stale paints are discarded. Layers map
  only to real app data (Transactions, Accounts, Categories, Bills, Budgets, Goals); the
  demo's example data does not ship. The field keeps the upstream 48px height and one
  glass surface grows into flat ranked rows (layer label at each row's right, layer
  chips inside the surface, no clear button); the placeholder marquee flow and droplet
  icon focus-in are implemented in CSS. Droplets overlay the field's end with reserved
  room (the upstream WebGL engine buds them outside to the right, which a full-width
  phone field cannot), and growth uses grid-rows instead of a spring height.
- `controls/Switch.tsx` (plus its demo): existing CSS switch aligned to the controlled
  label/description/checked pattern — descriptions (only where the app already has accurate
  help copy) are associated with `aria-describedby`. Stored keys, defaults and in-place
  handlers are unchanged. The upstream blue ON accent and focus ring were overridden with
  neutral values. The demo's "Notifications / Banners and sounds" copy does not ship.
- `glass-card.tsx` (plus its `<GlassCard live>` demo): the v6.12 static frosted material is
  refreshed (rim inset highlights, sheen, depth) on the named finance surfaces. The demo's
  per-frame `live` repaint, moving colour rows, colour pills, marquee and weather/calendar
  demo cards do not ship — scrolling frost is handled by the platform backdrop-filter, and
  a per-frame repaint would reintroduce money-entry-class lag on low-end phones.
- `glass-card.tsx` (exact-reference rim, v7.1): the card face is matched to the upstream
  optics in CSS — tint .85 white / .62 #282828 dark, saturate(150%) blur(3px) frost, the
  0 16.5px/26.4px two-layer shadow, dark rim line white 45% with black 17% outline, and the
  radial bend (bendDepth .7, bendCurve 12) recreated as a static tight inset rim band lit
  top-left with a fixed specular ellipse; cards stay still under the pointer. The WebGL2
  DOM-snapshot bend and per-frame `live` repaint are not ported: the platform
  backdrop-filter repaints the frosted backdrop natively on scroll, and a per-frame
  repaint would reintroduce money-entry-class lag on low-end phones.

## v4.0 complete application-wide adaptation (7.0.54)

The whole app was audited screen by screen against the official documentation at
liquidglass.onemorethink.dev/docs and the component sources in
github.com/bilalgursen/liquid-glass (MIT, Bilal Abdullah Gürşen, 2026 — full text above).
Upstream optical constants are reused in the final v7.0.54 section of
`web/src/styles.css`: card tint .85 light / .62 dark on #282828 with blur 3px and
150% saturation, 28px card corners and the two-layer soft shadow; field tint .74
with blur 3.5px; pane tint .6 with blur 10.25px for sheets, menus and toasts; the
dark rim line at white 45% with a black 17% outline. Bend and rim light are static
inset bands in CSS.

Honest fallbacks (nothing below is the verbatim upstream component):

- The upstream React components and their WebGL2 snapshot/refraction engine cannot
  run inside this vanilla Capacitor WebView, so every surface is a CSS adaptation
  over the platform backdrop filter. No surface repaints per frame, and nothing
  renders while animations are idle.
- GlassSelect: the app has one native select (CSV column mapping). It keeps the
  native popup behind a glass field with a neutral chevron.
- GlassSlideToConfirm: used for saving from v8.1 (Add transaction), with the tap
  Save button kept as the fallback; see the v8.1 addendum. (7.0.54–8.0.1 kept
  tap-to-save only after device feedback; Settings → "Slide to save" restores that.)
- GlassAccordion and GlassPopover: no finance screen uses an accordion or a
  button-anchored popover today, so neither is shipped. Menus use the existing
  pour glass menu; sheets are the dialog surface.
- Checkbox and RangeSlider: no finance screen uses native controls of either kind
  today (glass switches and menu check items cover that work), so both ship only
  as styled native fallbacks in the same material.
- In-app segmented controls keep a static glassy selected state with no travelling
  lens, per the established app rule; the moving lens stays in the main bottom
  navigation only.
- If WebGL2 or backdrop filters are unavailable, or reduced transparency is on,
  surfaces fall back to solid neutral fills and stay fully readable.


## Addendum — 7.0.55 bottom tab bar (GlassTabBar / GlassTabBarPanel)

The main bottom navigation now follows the upstream `glass-tab-bar.tsx` /
`glass-tab-bar-motion.ts` of **liquid-glass** by Bilal Abdullah Gürşen
(MIT, https://github.com/bilalgursen/liquid-glass), adapted for the five
existing Finance Tracker tabs (Home, Transactions, Budget, Analytics, More)
with their existing icons and hash routing. The motion laws are ported as
they stand: the TAB_BAR periods (settle .4/.85, follow .2/.85, size .25/1,
rise .25/1, fade .4/1), lift 16px, magnify .16, hang .22s, near 8px, pull 32px;
the `weigh()` swell/pull law (scale 1+(16-12t)/long, thresholds 2000 /
6000+18000t, hold and release periods), the `createFlex()` speed deformation
(sampling every 0.4/120s, 0.3 smoothing, room 10+90t, tanh `soft()` tails),
`press/move/release` (chosen tab keeps its shared edges, pointer past an end
chooses the end tab), the past-the-end pull (inside counts a quarter, past the
edge all of it), and the `engine.ts` `stepSpring` solver (omega/zeta form with
its settled thresholds). The motion's upstream notice is preserved here:

MIT License — Copyright (c) 2026 Glass HQ; Copyright (c) 2026 unzoid;
Copyright (c) 2026 ktiays (UiUi); Copyright (c) 2025-2026 ktiays (IPR);
Copyright (c) 2024-Present ktiays (Respring). Permission is hereby granted,
free of charge, to any person obtaining a copy of this software and associated
documentation files, to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to permit
persons to whom the Software is furnished to do so, subject to the following
conditions: the above copyright notice and this permission notice shall be
included in all copies or substantial portions of the Software. THE SOFTWARE
IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED,
INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR
A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR
IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Adaptations, disclosed honestly (nothing here is claimed identical):

- The upstream bar is a React component rendered by a WebGL2 engine: the lens
  bends a frame-accurate snapshot of the page and a snapshot of the tab labels
  through the `tabLens` shader, and the bar's own glass stretches on canvas
  (`stretchGlass`). That engine cannot run verbatim inside this app's
  Capacitor WebView, so the lifted lens is the closest sound equivalent: a
  frosted DOM lens (CSS backdrop-filter blur/saturate over the page, lit from
  above with a fine top line and soft shadow — upstream's frosted lens face)
  that fades in over the resting pill exactly as upstream's `up / COVERS`
  handover, label magnification by scaling the tab content (1 + .16 * up *
  size, proximity-weighted), and the bar swell/pull/stretch written as CSS
  translate/scale on the host. Where backdrop filtering is unavailable the
  lens still draws as a translucent frosted gradient. This is an adaptation
  of the original effect, not the original shader.
- Resting geometry keeps the upstream pill law: the pill reaches PILL_OVER
  (4px) past its tab at each side and sits 4px in from the bar's top and
  bottom (height - 8); lifted, it grows by TAB_BAR.lift and thins/lengthens
  with drag speed through the same flex law. Bar sizing stays this app's
  fluid `min(448px, 100% - 24px)` with 6px padding (5px on small screens)
  instead of upstream's fixed 62px height and 86px-per-tab ask, so all five
  tabs always fit phone widths with the system safe area respected.
- Colour: upstream's chosen-tab accent (`--tab-bar-accent`, #0055b3 light /
  #7ac0ff dark) and #3291FF focus ring are NOT used; by the app owner's rule
  the selection is neutral frosted white in both themes with neutral focus
  rings, and no purple/violet/indigo/blue selection colour appears anywhere.
- Fallbacks follow upstream: with reduced motion the pill simply moves to the
  chosen tab (no lift, no drag physics, no idle rendering — the frame loop
  runs only while a spring is moving and stops when everything settles);
  keyboard keeps one tab stop with arrows/Home/End; a cancelled drag returns
  to the previous selection; the synthetic click after a release is
  suppressed for 500ms so a drag chooses exactly once; vertical scrolling
  still works (`touch-pan-y`), so a vertical pull cancels the press.
- The demo page's 13x7 distance-faded background grid is omitted: it is
  decoration of the upstream demo page, not part of the GlassTabBar
  component, and forcing it behind finance screens would clutter data
  screens and cost rendering on the owner's phone for no functional gain.
- The existing Add/Quick Add entry point is untouched and stays separate
  from the tab bar, as before; no other component was changed for this
  release. No upstream source files are copied into this repository.

## Addendum — 7.0.56 GlassButton throughout the app

The button upgrade follows the upstream `glass-button.tsx`, `glass-layer.tsx`
(press/hover grow), `glass-surface.tsx` (clear/tinted glass faces) and the
`engine.ts` spring and pull laws (`SPRINGS.press` omega 16 / zeta 0.6,
`PRESS_SCALE` 1.08, `HOVER_SCALE` 1.04, `PULL` rubber-band limits, follow and
release springs, stretch-along-the-pull with square-root thinning across it) —
ported, as with the tab bar above, to the closest DOM equivalent for this
Capacitor WebView. No upstream source files are copied into this repository.

Adaptations, disclosed honestly (nothing here is claimed identical):

- The upstream React/WebGL2 engine (canvas glass bending the page behind the
  button, `data-glass-tone` text switching, GlassSwap letter-by-letter label
  blur) cannot run verbatim inside the Capacitor WebView. The closest sound
  equivalent is used instead: the upstream clear-glass fallback material
  itself (translucent white `bg-white/60`, thin rim, `backdrop-blur` saturate)
  with lit rim bands, driven by the same press/pull spring laws in JS.
  Where backdrop filtering is unavailable the button still draws as a
  translucent frosted gradient. This is an adaptation of the original
  effect, not the original shader, and is never presented as WebGL2.
- Buttons keep this app's handlers and one-native-click behaviour exactly: a
  press-and-drag never fires the action, tap-to-save still saves exactly
  once (the GlassAction pending lock still blocks a second tap), destructive
  buttons still confirm first, and chips/segmented controls still only grow
  on press and never pull, so scrolling is never hijacked. The upstream
  `@ui-sdk` Promise-pending button is not ported.
- Sizes keep Android tap targets: the base button stays 48px, `sm` stays a
  44px minimum instead of upstream's 32px, `lg` stays 52px, and `xl` takes
  upstream's 64px height with 18px text and a 20px icon. Primary buttons use
  the neutral frosted-white tinted material; danger buttons use a tinted
  expense warning surface instead of a solid fill. Upstream's blue focus
  ring colour is not used (neutral focus rings, per the owner's palette
  rule); no purple/violet/indigo/blue selection colour is introduced.
- Icons are placed at the start of buttons that have none, using this app's
  existing stroke icon set extended with check/download/upload/transfer/
  wallet/arrows (Hugeicons is not bundled). Buttons already carrying an icon
  and cancel-like buttons are unchanged. The moving lens stays only in the
  bottom tab bar; no lens was added to in-app tabs.
- Fallbacks follow upstream: reduced motion removes the pull and growth,
  reduced transparency drops the blur to a solid fill, and the frame loop
  runs only while a spring is moving, stopping when everything settles.
  The demo page's 13x7 distance-faded background grid is omitted, as before.


## v7.0.59 GlassDropdownMenu adaptation

The four existing dropdown menus (Transactions sort, Accounts Manage, account
actions and Settings More actions) now use the upstream `glass-dropdown-menu.tsx`
behaviour adapted to this vanilla-JS Capacitor WebView (the upstream React/WebGL2
renderer cannot run verbatim here): `tempo="quick"` opens in 250ms and closes in
200ms (morph x3.4 open / x2.08 close; stretch x2.12 / x1.12 without `over`), and
`over="center"` uses sideOffset 0 with the menu centred on its trigger on both
axes, clamped 8px inside the viewport. With `over`, items arrive together;
without it they stagger one by one via `--glass-i`. The trigger unfolds into the
menu and folds back into it on close with the upstream springs/timing recreated
in CSS transforms; the neutral `--lg-focus` ring is kept instead of the upstream
blue. A per-menu tap lock prevents accidental double activation, destructive
items keep their existing confirmation, and Android back dismisses an open menu
before anything underneath it. This build is based on the 7.0.56 codebase (the
7.0.57/7.0.58 tabs changes were reverted at the app owner's request).


## v7.0.60 GlassDropdownMenu placement/material fix

On-device feedback on 7.0.59 showed the Accounts Manage menu settled as a
solid-looking white card flush in the top-right corner, overlapping the
status bar, because `over="center"` centred the tall menu on both axes of a
top-bar trigger and clamped it to a plain 8px viewport edge, and because the
card tint (85% white) read solid over the near-white page. In this build
`over="center"` centres horizontally only; vertically the menu anchors 8px
below its trigger (above when `side:"top"` is requested, flipping to whichever
side fits) and clamps inside 8px plus the real safe-area insets on every side,
scrolling when it cannot fit. The menu surface is now menu-specific
translucent frosted glass (44% white, `saturate(190%) blur(22px)`, sheen
gradient, rim + top highlight, soft shadow; matching translucent dark glass),
the focused row is a light sheen rather than a grey fill, and width fits the
longest label. The unfold/fold FLIP still targets the trigger centre, timings
stay `tempo="quick"` (250ms/200ms), and every handler, the delete
confirmation, the rapid-tap lock and menu-first Android back are unchanged.


## v7.0.61 GlassCard clear glass throughout

The card upgrade follows the upstream `glass-card.tsx` together with
`glass-surface.tsx` and `glass-layer.tsx`. The two clear variants in the
upstream examples are different faces and are not used interchangeably:
`surface="clear"` is the bare clear face (no frost and no tone of its own;
the background stays sharp behind it, bent and lit only at the rim, with a
colour split at the rim), while `tintAmount="clear"` is the frosted face at
amount 0 (a light 6px frost, eased lift/gain/curve and higher saturation, so
more of what is behind shows through). In this app the bare-clear face is
used for the premium overview cards (total balance, portfolio, net worth and
account summary cards, at 32px corners) and the amount-0 frosted face for
secondary cards, grouped lists, tiles, empty states and chart boxes (28px
corners, the upstream card shadow). The upstream React/WebGL2 engine, which
bends only the rim band behind each card, cannot run verbatim inside this
Capacitor WebView, so the closest DOM equivalent is used: a near-zero tint
with a sharp middle and inset rim-light bands for the bare face, and the
6px frost for the amount-0 face. Nothing renders per frame while idle, and
glass nested inside a card or sheet is flat with no second backdrop filter.
Reduced transparency drops cards to a solid fill. Cards keep their existing
data, handlers and calculations, in the neutral palette in both themes.
