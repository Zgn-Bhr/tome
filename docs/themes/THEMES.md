# Tome — Themes spec

**v0.1 · 4 Dec 2026 · goes with `tome-design-spec.md` (§10 design system)**

This pack adds selectable UI themes to Tome. There are eight themes in total: the default plus seven new ones, and Phosphor has two colour variants.

| # | Theme | id | Mode | Reference image |
|---|---|---|---|---|
| 0 | Night Library (current default) | `default` | dark | `images/00-default-home.png` |
| 1 | Nice City — 80s Miami neon | `nice-city` | dark | `images/01-nice-city.png` |
| 2 | Phosphor — retro wrist terminal (Green / Amber) | `phosphor` | dark | `images/02-phosphor-*.png` |
| 3 | Neon Noir — cyberpunk HUD | `neon-noir` | dark | `images/03-neon-noir.png` |
| 4 | True Black — for OLED screens | `true-black` | dark | `images/04-true-black.png` |
| 5 | Clay — Claude-style, light | `clay` | light | `images/05-clay.png` |
| 6 | Dark Clay — Claude-style, dark | `dark-clay` | dark | `images/06-dark-clay.png` |
| 7 | Super 16 — 16-bit era, EU/JP | `super-16` | light | `images/07-super-16.png` |

---

## 0. How to read this pack

- **`themes.json` is the source of truth for every value**: colours, fonts, radii and effect parameters. Don't copy hex codes from the images.
- **`images/`** are 2× renders (2560×1600) of the theme sheets. On each sheet, the **left half** documents the theme (palette, type specimens, glyphs) and the **right half** is the Library Home screen in that theme, shown at about 0.58× scale. That right half is the visual target. `00-default-home.png` is the current Home screen at full size.
- **`source/`** holds the HTML/CSS each sheet was drawn from. Use it for exact sizes and CSS recipes (chamfers, pixel frames, glows). It won't run as-is: ignore `<x-dc>`, `<helmet>`, `support.js` and the script block. In `ThemePhosphor.dc.html`, `{{bright}}` etc. are the variant colours from `themes.json`.
- The theme sheets reuse Home's layout on purpose. A theme changes **tokens and component variants, never layout, navigation or controls.**

---

## 1. Architecture

### 1.1 Roles, not colours

Components never reference a colour directly. They read **roles** (`colorRoles` in `themes.json`): `bg`, `surface`, `line`, `text`, `textDim`, `reward`, `focus` and so on. These are the roles from spec §10.1, renamed for consistency:

| Spec §10.1 token | Role |
|---|---|
| `bg.base` | `bg` |
| `bg.reader` | `bgReader` |
| `bg.footer` | `bgFooter` |
| `surface.1` | `surface` |
| `surface.tile`, `surface.button2` | `surfaceRaised` |
| `line.1`, `line.2` | `line` |
| `line.3`, `line.4` | `lineStrong` |
| `track` | `track` |
| `text.primary` / `text.secondary` / `text.muted` / `text.dim` | `text` / `textSecondary` / `textMuted` / `textDim` |
| `gold` / `gold.on` | `reward` / `onReward` (+ `rewardText`) |
| `cyan` / `cyan.halo` | `focus` / `focusHalo` (+ `onFocus`) |
| `glyph.bg` / glyph letter / `glyph.outline` | `glyphBg` / `glyphText` / `glyphBorder` |

**The rule from spec §10 still holds in every theme:** the `reward` colour means earned or done; the `focus` colour means here, now, selected. Never swap them.

### 1.2 Theme provider

1. A build step (`scripts/build-themes.ts`) reads `themes.json` and writes:
   - `themes.css`, with one block per theme/variant: `:root[data-theme="nice-city"] { --color-bg: #160B2C; … }`, plus `--radius-*`, `--font-display`, `--font-ui`, `--font-data`, `--font-jp`;
   - `themes.generated.ts`: typed theme objects with `shape`, `glyphs`, `effects`, `casing`, `motion` and `pageTheme`.
2. `ThemeProvider` sets `data-theme` (and `data-variant` for Phosphor) on the root element, and exposes `useTheme()` for the variant axes in §2.
3. Switching themes is instant: no reload, no layout change. Focus stays where it was.
4. Anything drawn on canvas/WebGL (page tinting, duotone covers) reads the same tokens from `themes.generated.ts`.

### 1.3 Variant axes

Besides colours, a theme picks one value on each axis below. Components switch on the axis, never on the theme id. That way a future theme is just data.

| Axis | Values used | Recipe |
|---|---|---|
| `panelStyle` | rounded · outline · terminal · chamfer · pixel | §2.1 |
| `focusStyle` | ring · ringNoHalo · neonDouble · inverse · chamferBracket · pixelNotch | §2.2 |
| `progressStyle` | segment · segmentRamp · segmentOutline · block · skew · pixel | §2.3 |
| `nodeStyle` / `finalNode` | circle · square · diamond · coin / hex · sun · doubleSquare · doubleDiamond · doubleRing · star | §2.4 |
| `glyphs.style` | filled · outline · brackets · chamfer · filled-bordered · per-letter-colour | §2.5 |
| `casing` | uppercase-labels · uppercase-all · sentence · uppercase-display/title-case-ui | §2.6 |
| `motion` | standard · gentle · neon · glitch · stepped | §2.7 |

### 1.4 Effects layer

Effects (`effects[]` in `themes.json`) are separate, absolutely positioned decoration components mounted by the theme: scanlines, CRT vignette, hairline grid, ridges, retro sun, palm, radial glows. Text effects (neon glow, RGB split, bloom) are CSS classes applied to display text.

- **Setting:** Appearance → Visual effects: **Full** (default) / **Reduced** (no scanlines, no flicker or glitch, glow halved) / **Off** (tokens only).
- Effects must never lower text contrast below 4.5:1. Scanline overlays stay at ≤0.28 opacity, and **are never drawn over the reader page**.
- Effects use `pointer-events: none` and don't animate when idle (battery). Blinking cursors stop after 30 s without input.

### 1.5 Fonts

- Bundle locally with `@fontsource/*` packages (names in `themes.json`). Import **only the listed weights**.
- Load a theme's fonts when the theme is activated (dynamic `import()` of its font CSS). The default theme's fonts are always loaded. Hold the theme switch until `document.fonts.ready`, max 500 ms.
- **Japanese (Super 16):** DotGothic16 and M PLUS Rounded 1c cover thousands of characters. Subset them to the kana used in `labelsJa` plus Latin (e.g. `pyftsubset`) to keep the app small.
- **Licences:** all are SIL OFL 1.1 except Yellowtail (Apache 2.0). Ship the licence files (`fontLicences` in `themes.json`).
- **Clay / Dark Clay:** Anthropic's own fonts aren't publicly available. Source Serif 4 and DM Sans are open stand-ins. Don't substitute Inter or Roboto there.

### 1.6 Page themes

Each UI theme has a default **page theme** (`pageTheme`). Per-book overrides from the reader's Display menu still win. Page themes are defined in `pageThemes`:

- **`black`** (True Black), **`ivory`** (Clay) and **`warmNight`** (Dark Clay) are new variants of the existing paper/night methods.
- **`phosphor`** is a duotone (dark text becomes bright phosphor on the theme background).
- **Figures:** any inverting or duotone page theme (night, black, warmNight, phosphor) distorts figures. An inverted fluorescence micrograph or heatmap is misleading. Keep **Dim** available, and remember the per-book override.

### 1.7 Settings → Appearance

| Setting | Default | Notes |
|---|---|---|
| Theme | Night Library | A grid of theme cards (a mini Home preview each). D-pad moves, A applies and the whole UI switches live, B goes back. |
| Variant | Green | Only shown for Phosphor (Green / Amber). |
| Japanese labels | On | Only for Super 16. |
| Visual effects | Full | §1.4 |
| Burn-in protection | On | Only for True Black (§3.4). |

Persist these in `settings.json` as `appearance: { theme, variant, jpLabels, effects, burnIn }`.

**First run on the OLED Deck:** suggest True Black once. **(verify on device)** how to detect the model; the DMI product name in `/sys/class/dmi/id/product_name` reportedly differs between the LCD and OLED models.

---

## 2. Variant recipes

### 2.1 Panels

- **rounded:** `border-radius: var(--radius-panel); background: var(--color-surface); border: 1px solid var(--color-line)`. Clay adds `box-shadow: 0 1px 2px rgba(20,20,19,.06)`.
- **outline** (True Black): transparent/black fill, `1px solid var(--color-lineStrong)`. Never a grey fill for large areas.
- **terminal** (Phosphor): square corners, `1px solid var(--color-textMuted)` and two 10×10 corner ticks (3 px, top-left and bottom-right) in `--color-text`.
- **chamfer** (Neon Noir): `clip-path: polygon(C 0,100% 0,100% calc(100% - C),calc(100% - C) 100%,0 100%,0 C)`, where C is the chamfer size. A `clip-path` cuts off borders, so draw the border as a 1 px padding wrapper in the line colour with a slightly smaller chamfer inside. Add HUD corner brackets (12×12, 2 px focus colour) on hero panels.
- **pixel** (Super 16): no border-radius; a notched frame from `box-shadow: 0 -4px 0 C, 0 4px 0 C, -4px 0 0 C, 4px 0 0 C` (C = `lineStrong`). The missing corner pixels are the point.

### 2.2 Focus

All focus styles animate in over 120 ms (Reduced effects: a fade only). Covers also lift `translateY(-4px)` in every theme except Phosphor and Super 16, which use the cursor or inverse video instead.

- **ring** (default, Clay, Dark Clay): `outline: 3px solid var(--color-focus); outline-offset: 3px` plus halo `0 0 0 8px var(--color-focusHalo)` when the halo isn't null. Clay and Dark Clay use 2 px and no halo.
- **ringNoHalo** (True Black): 2 px outline, offset 3, no glow. Large glows on OLED read as smear.
- **neonDouble** (Nice City): `outline: 2px solid cyan; outline-offset: 2px; box-shadow: 0 0 0 5px var(--color-bg), 0 0 0 7px var(--color-reward), 0 0 24px 6px rgba(52,230,240,.45)`. That gives a cyan tube, a gap, then a pink tube. It flickers once on arrival (two frames at 60 % within 120 ms; not with Reduced effects).
- **inverse** (Phosphor): the focused element swaps to `background: var(--color-focus); color: var(--color-onFocus)` with bloom `0 0 18px var(--color-focusHalo)`, plus an outer 2 px outline offset 3 for covers. Tabs, buttons and list rows all use inverse video.
- **chamferBracket** (Neon Noir): `box-shadow: 0 0 0 2px cyan, 0 0 22px rgba(5,217,232,.5)`, corner brackets outside the item, and a 2 px cyan scan line sweeping the focused cover once (600 ms).
- **pixelNotch** (Super 16): the pixel frame from §2.1 in `--color-focus`, plus an 8 px triangle cursor centred above the item. The cursor bobs 2 px every 500 ms (stepped).

### 2.3 Progress (segmented stage bars, scrubber, plain bars)

- **segment:** as spec §10.4.
- **segmentRamp** (Nice City): cleared segments step through the sunset ramp (`#FFD34E → #FFB146 → #FF8A3D → #FF6A72 → #FF4FA8 …`). Continuous bars use `gradients.sunsetRamp`.
- **segmentOutline** (True Black): future segments are 1 px outlines, not fills.
- **block** (Phosphor): squares, cleared = filled, current = 2 px outline in `text`, future = 1 px outline in `textDim`.
- **skew** (Neon Noir): segments `transform: skewX(-30deg)`, 4 px gap.
- **pixel** (Super 16): 8 px tall squares with `inset 0 -2px 0 rgba(0,0,0,.15)`. Cleared = reward (yellow), current = focus (red).

### 2.4 Stage map nodes

| Style | Cleared | Current | Future | Final |
|---|---|---|---|---|
| default | gold circle + check | cyan ring | outlined circle | outlined hex + trophy |
| Nice City | circle in its ramp colour + check, pink glow | cyan ring with glow | `lineStrong` outline | **retro sun** (striped gradient disc) |
| Phosphor | filled square | 3 px outlined square + bloom | 1 px dim square | double-bordered square with `*` |
| Neon Noir | magenta diamond | cyan outlined diamond + glow | line-colour diamond | double diamond |
| True Black | as default | as default, no halo | outline only | as default |
| Clay / Dark Clay | clay circle + slate check | slate (Clay) / ivory (Dark Clay) ring with a dot | hairline circle | double ring in clay |
| Super 16 | **coin** (yellow, rim `#C99A0E`, shine slit) | 4 px red ring | grey ring | **star** |

Connectors follow the same colours: cleared solid, future dotted or dashed.

### 2.5 Button glyphs

- **filled** (default): spec §10.4.
- **outline** (Nice City, True Black): transparent fill with a `glyphBorder` outline (2 px in Nice City with glow, 1 px in True Black) and a `glyphText` letter.
- **brackets** (Phosphor): text glyphs such as `[A]`, `[L1]`, `[R2]`. The primary action is inverse (`[A] RESUME` on a bright fill).
- **chamfer** (Neon Noir): chamfered squares (8 px) with a 1.5 px cyan border. Shoulders and triggers are `skewX(-12deg)` blocks with a 2 px cyan underline.
- **filled-bordered** (Clay, Dark Clay): `glyphBg` circle with a 1 px `glyphBorder`.
- **per-letter-colour** (Super 16): A red/white, B yellow/ink, X blue/white, Y green/near-black (`buttonColors`). Coloured **by letter, not position**: the Deck has Xbox positions, so here the bottom button (A) is red, whereas on a 16-bit console the bottom button was yellow. L1/R1 are dark grey shoulder pills; View/Menu are small dark grey pills tilted −24°.
- Glyph **shapes** (circle, shoulder, trigger, back grip, stick, trackpad) stay as in spec §10.4 in every theme. Only the style changes, so players always recognise the button.

### 2.6 Casing

- **uppercase-labels:** eyebrows, tabs and buttons uppercase; content in normal case (default).
- **uppercase-all** (Phosphor): all UI text uppercase, book titles included in the UI (not in the reader).
- **sentence** (Clay, Dark Clay): no uppercase anywhere. "Continue reading", "Home", "Stage 5 of 15". No letter-spacing tricks.
- **Super 16:** pixel display font in uppercase, UI font in title case, plus Japanese companion labels.

### 2.7 Motion presets

All presets keep the spec §10.5 durations unless stated, and all collapse to ≤80 ms fades with Reduce motion.

| Preset | Character |
|---|---|
| standard | spec §10.5 |
| gentle | 200 ms ease-out, no glow pulses |
| neon | standard + one focus flicker; toasts fade in with a short glow ramp |
| glitch | toasts and screen changes get a 2-frame x-offset with the RGB split (120 ms total) |
| stepped | `steps(3)` or `steps(4)` timing, no easing curves; cursors blink at 1 s |

---

## 3. Per-theme notes

All values are in `themes.json`. These notes are what the JSON can't say.

### 3.1 Nice City
- Monoton is a display face only (≥20 px, uppercase, never for body). Yellowtail is for eyebrows only, ≥18 px.
- The retro sun and palm sit inside the Home hero card, behind the text column, top-right and bottom-right. Keep the title clear of the sun (title ≤20 px in the hero, or move the sun).
- Primary buttons use `gradients.primaryButton`, with `onReward` text.

### 3.2 Phosphor
- A single colour carries every meaning through brightness: bright = primary and focus, mid = body, dim = captions. Selection is **inverse video**, not a different hue.
- Covers are drawn as **duotone** (luminance 0 → `line`, 1 → `text`) plus scanlines, so the library stays monochrome. Generate the duotone when the thumbnail is made and cache it per variant.
- The screen gets a 22 px radius, an inner vignette and scanlines. The rest of the chrome stays square.
- Reward and focus share a colour here. That's the one theme where the gold/cyan rule bends, so **toasts and XP use brackets and inverse chips** (`+100 XP` on a bright fill) to stay distinct.

### 3.3 Neon Noir
- Magenta (`reward`) and cyan (`focus`) lead. **Hazard yellow is for warnings only** (streak at risk, low battery, errors), always with the stripe pattern, never for normal UI.
- Rajdhani is narrow: keep it at ≥14 px. Use Share Tech Mono for readouts (`// CONTINUE_READING`, `SYS//READ 096.528`).

### 3.4 True Black
- `#000000` everywhere a large area is visible, including surfaces. `surfaceRaised` (`#0B0B0C`) is for modals only.
- **Burn-in protection (default on):** header, footer prompt bar and reader overlays dim to 40 % after 10 s without input and come back on any input. Static chrome shifts by 1 px every 3 min.
- No large gradients (they band and smear on OLED). No big glows.

### 3.5 Clay and Dark Clay
- Calm by design. No glows or effects, sentence case, serif headings at moderate weight (400–500), whitespace.
- **Clay (light):** the clay orange `#D97757` is too light for text on ivory (3:1). Use it for fills (bars, dots, primary button with slate text) and `rewardText` `#A9512F` for reward numbers. Focus is a 2 px slate ring.
- **Dark Clay:** clay works as text on the dark surfaces (≥4.8:1), so `rewardText` = `reward`. Focus is an ivory ring.
- Use **warm** greys only (the palette is warm on purpose). Don't swap in cool or neutral greys.
- Don't put the Claude name or logo in the UI.

### 3.6 Super 16
- The top 24 px band of ridges and the four-colour stripe under the header are the identity. Keep both.
- Header and footer bars are dark grey (`chrome.headerBg`) with light text. The content area is light grey plastic.
- Press Start 2P only at multiples of 8 px. It's very wide, so use it for titles, numbers and short labels only.
- Japanese companion labels come from `labelsJa`, set in DotGothic16, smaller and muted, next to or under the English. The setting turns them off.
- Buttons are rounded (10 px) with a 3 px darker bottom edge (`plasticBevel`).

---

## 4. Accessibility

- Every text colour listed in `themes.json` was checked against its background at ≥4.5:1. A few of the closer pairs:
  - Nice City `textDim` on `surface`: 6.6:1
  - Neon Noir `textDim` on `surface`: 5.7:1
  - Phosphor `textDim` on `surface`: 5.7:1 (green), 6.3:1 (amber)
  - True Black `textDim` on `bg`: 5.1:1
  - Clay `textDim` on `bg`: 4.6:1
  - Dark Clay `textDim` on `surface`: 5.4:1
  - Super 16 `textMuted` on `bg`: 5.1:1
- **Known traps:** text in Clay's `#D97757` on light backgrounds (fails); white on Super 16 green (3.6:1 — use the near-black letter); yellow text anywhere in Super 16 on light backgrounds (fails — yellow is for fills only).
- Effects (§1.4) are decoration. Every theme must stay legible with Visual effects = Off.
- Theme choice never changes hit-target sizes, focus order or controls.

---

## 5. Naming and IP

The themes take their mood from games, an era and a brand. They must not copy them.

- **No logos, characters, mascots or a game's own menu structure** in any theme: no game logos or title lettering, no mascot illustrations, no game-specific tab names, no Claude/Anthropic marks.
- **Theme names:** "Phosphor", "Neon Noir", "True Black", "Clay", "Dark Clay" and "Super 16" are generic. **"Nice City" is the owner's working name.** A one-letter change from a game's name still points directly at that game, so treat it as private-use only. **Ask the owner before any public release** whether to rename it (e.g. "Ocean Drive '86"). Keep display names in one place (`themes.json`), so renaming touches nothing else.
- Fonts are open-licence; ship their licence files.

---

## 6. Build order and acceptance

1. **Theme infrastructure:** build script → `themes.css` + types; `ThemeProvider`; roles wired through every existing component; Appearance settings with live switching. Ship with **default** only and confirm nothing changed visually.
2. **Token-only themes:** True Black (+ burn-in protection), Clay, Dark Clay (+ sentence casing, `rewardText`).
3. **Neon Noir:** chamfer panels, skew progress, diamond nodes, chamfer glyphs, grid, RGB split, hazard warnings.
4. **Nice City:** ramp progress, neon double focus, outline glyphs, hero sun and palm, text glow.
5. **Phosphor:** inverse focus, bracket glyphs, block progress, scanlines and vignette, duotone covers and page, Green/Amber variant.
6. **Super 16:** pixel frames and focus cursor, per-letter glyph colours, coins and star, ridges and stripe, Japanese labels (+ font subsetting).
7. **Page themes:** `black`, `ivory`, `warmNight`, `phosphor`.

**Acceptance for each theme:**
- (a) Home at 1280×800 matches the right half of its reference image in colours, type, glyphs, focus, progress and node style.
- (b) Library, Book details, Reader HUD, Session complete and toasts all use the theme without any hard-coded colour (grep for hex codes outside `themes.json`).
- (c) Every text pair ≥4.5:1.
- (d) Visual effects Off still looks like the theme, just plainer.
- (e) Switching themes keeps focus, scroll and reader position.

---

## 7. Questions for the owner (don't block on them)

| # | Question | Default used |
|---|---|---|
| 1 | Rename "Nice City" before a public release? | Keep it; flag it at release time |
| 2 | Super 16: colour glyphs by letter or by physical position? | By letter |
| 3 | Phosphor: use the phosphor duotone page by default, or Paper? | Phosphor duotone, with a per-book override |
| 4 | Offer True Black automatically on the OLED model? | Suggest once on first run |
