# Tome Reader

A controller-first PDF and comic reader for Steam Deck Game Mode, with a light game layer (stages, XP, streaks, trophies) around reading. The design source and the full spec live in [tome-design-source/](tome-design-source/); [tome-design-spec.md](tome-design-source/tome-design-spec.md) is the source of truth for behaviour.

Stack: **Electron 45 + React 19 + TypeScript + pdf.js 6**, built with electron-vite. This follows the spec's default runtime (§3.1, option A). Comics use **yauzl** (ZIP) and **libarchive.js** (RAR, 7-Zip, tar, in WebAssembly).

The app is called **Tome Reader** (window, menu entry, new Steam shortcuts, download page). Files and folders keep the short name (`Tome.AppImage`, `~/.local/share/tome`, the `tome` repo), so updates and existing Steam shortcuts keep working.

## Status

| Milestone (spec §15) | State |
|---|---|
| **M0 Shell**: fullscreen and docked scaling, tokens, glyphs, prompt bar, buttons, gamepad input with keyboard fallback, focus engine, debug overlay | Done |
| **M1 Reader core**: fit width/page, page turns, scrolling with an edge bump, analog trigger zoom, right-stick and trackpad pan, HUD, Paper/Sepia/Night/Dim themes, position persistence, suspend handling | Done |
| **M2 Library**: folder scan, SQLite, cover thumbnails, Home, Library grid with filters and sort, Book details, first-run folder picker | Done |
| **M3 Stages and game layer**: stage derivation, stage map (Book details and reader Y), page counting by dwell and coverage, XP ledger, levels, daily quest, streak, stage and book clears, trophies, toasts, Session complete, Full/Light/Off intensity | Done (the alternative "XP per minute" model is not built) |
| **M4 Papers**: auto-crop margins, two-column detection (text layer or ink for scans), Column mode, heading-based stages, the paper heuristic and Library callout | Done |
| M5 Tate mode, full Settings, Search, Collections, Trophies tab, links | Partly done: **Collections**, the **in-app keyboard**, **Search** and the **Trophies tab** are built, **Tate mode** (called Portrait in the app) works, and a first Settings overlay exists. Full Settings and links are not started. |
| M6 Ship on Deck: AppImage, install notes, Steam Input layout, artwork | AppImage, install command, install notes and Steam Input layout done. **Steam library artwork** (capsule, wide capsule, hero, logo, icon) ships in the app and goes onto the Steam shortcut by itself. Full on-device QA is still to do. |

## Run it on your Mac

```bash
npm install
```

Generate the test PDFs (all text is generated, so there's no third-party content):

```bash
npm run fixtures
```

Run against the fixtures, with data in `./.tome-dev` so your real library isn't touched:

```bash
npm run dev:fixtures
```

Or run against your real folders (`~/Documents`, `~/Downloads`). macOS will ask Electron for folder access:

```bash
npm run dev
```

Any Xbox-style controller works over USB or Bluetooth, and so do Switch controllers (a Pro Controller, Joy-Cons, or a pad in Switch mode such as an 8BitDo), also next to the Deck's own: whichever was used last is the one Tome reads. Without one, use the keyboard (spec §6.5):

| Key | Deck control | Key | Deck control |
|---|---|---|---|
| Arrows | D-pad | Q / E | L1 / R1 |
| Enter | A | Z / C (hold) | L2 / R2 (zoom in the reader) |
| Esc / Backspace | B | Tab | View |
| X / Y | X / Y | M | Menu |
| Page Up / Page Down | L4 / R4 | `[` / `]` | L5 / R5 |

The mouse wheel scrolls (like the left trackpad), dragging pans (like the right trackpad), and Ctrl+wheel or a pinch zooms. **Ctrl+Shift+D** toggles the debug overlay with connected gamepads.

## Install on a Steam Deck

**Download page: https://zgn-bhr.github.io/tome/** has a Download button and point-and-click steps.

Or, in Desktop Mode, open Konsole and run:

```bash
curl -sL https://zgn-bhr.github.io/tome/install | bash
```

This installs the latest release to `~/Applications/Tome.AppImage` and adds it to Steam, with its icon and library artwork. From v0.7.0, Tome updates itself in Game Mode (Settings → Software update); running the command again also updates. Details, manual steps and troubleshooting are in [docs/steam-deck-install.md](docs/steam-deck-install.md); back-grip and trackpad bindings are in [docs/steam-input-layout.md](docs/steam-input-layout.md).

## License

Tome is open source under the [Apache License 2.0](LICENSE). You may use, change and share it, including in your own projects. If you redistribute Tome or something built from its code, keep the [NOTICE](NOTICE) file with it, so the credit travels with the code (Apache-2.0, section 4).

Using Tome in research or writing about it? GitHub's **Cite this repository** button (from [CITATION.cff](CITATION.cff)) gives a ready-made citation.

Bundled parts keep their own licenses: pdf.js (Apache-2.0); Electron, React, yauzl and the other libraries (MIT); libarchive.js (MIT), which contains libarchive (BSD-2-Clause) and the compression libraries it is built with; and the Chakra Petch, Inter and Literata fonts (SIL Open Font License).

## Support

Tome is free. If it's useful to you, you can [buy me a coffee](https://buymeacoffee.com/zgnbhr).

## Build for Steam Deck

```bash
npm run dist:linux
```

This produces `dist/Tome-x86_64.AppImage`. To publish it as a release (the install script downloads from the latest release):

```bash
gh release create v0.1.0 dist/Tome-x86_64.AppImage --title "Tome v0.1.0" --notes "…"
```

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` / `dev:fixtures` | Dev mode with hot reload |
| `npm test` | Unit tests for `src/core` (vitest) |
| `npm run typecheck` | TypeScript for main and renderer |
| `npm run build` | Production bundle in `out/` |
| `npm start` | Run the production bundle |
| `npm run fixtures` | Regenerate `fixtures/pdfs/*.pdf` |
| `npm run fixtures:comics` | Generate `fixtures/comics/` (CBZ, CB7, CBT, a ZIP named .cbr, one manga); needs `zip` and `bsdtar` (macOS has both) |
| `npm run dist:linux` | Steam Deck AppImage |

The download page lives in `site/` and is published by `.github/workflows/pages.yml` on every push that changes it or the install script.

**Smoke driver (dev only):** `TOME_SMOKE=steps.json electron .` runs scripted key presses and saves screenshots of the real window. See [src/platform/smoke.ts](src/platform/smoke.ts) for the format. Other environment variables: `TOME_DATA_DIR` (storage root), `TOME_LIBRARY_DIRS` (`:`-separated folders that replace the configured ones) and `TOME_OPEN_DEVTOOLS`.

**Testing Steam artwork (dev only):** set `APPIMAGE` to any existing file and `TOME_STEAM_DIR` to a folder laid out like Steam's (`userdata/<id>/config/shortcuts.vdf` with a shortcut whose `Exe` is that file). Then `electron . --steam-art` (or a normal launch, after 5 s) copies `resources/steam/*.png` into `userdata/<id>/config/grid/`. `--export-icon PATH` saves the icon.

**Testing updates (dev only):** set `APPIMAGE` to a file the updater may replace and `TOME_UPDATE_URL` to a JSON file shaped like GitHub's "latest release" response (`tag_name`, and an asset named `Tome-x86_64.AppImage` with `size`, `digest: "sha256:…"` and `browser_download_url`). With both set, the updater runs on macOS too and accepts download URLs outside GitHub.

## Layout

```
src/
  core/       pure TS, no DOM/Node: models, input engine + focus graphs, viewport math,
              stage derivation, game rules, library filters. Unit-tested.
  pdf/        pdf.js wrapper: open, outline, text sampling, covers, LRU page renderer, themes
  comic/      comic page renderer (same interface as the PDF one) and covers
  platform/   Electron main: window, tome:// protocol (range requests), SQLite, folder scan, IPC
  shared/     the typed IPC contract (api.ts)
  ui/         React: tokens, components, screens, input loop, focus hook
scripts/      fixture generator, pdf.js asset copy
```

## Where this differs from the spec (flagged per §0)

- **SQLite via `node:sqlite`, not `better-sqlite3`.** Electron 45 ships Node 24, whose built-in SQLite works in WAL mode. With no native module to compile, the Linux AppImage builds straight from a Mac.
- **Progress means counted pages.** Gold bars and percentages (covers, Home, Book details) show the share of pages *counted* by the dwell and coverage rule, because gold means earned. Where you are in the book shows as "p. X / N" and as the cyan knob in the HUD. A page you jump to still has to be read to count.
- **Counting details:** coverage is measured on a 24×24 grid of the page, so zoom and panning count. Dwell builds up in 1-second steps and pauses while an overlay (stage map, Display menu) covers the page. Coverage from an earlier session carries over as a single fraction.
- **Auto-crop** applies to Width and Column fit. Fit page shows the whole page, as §8.3 says ("the whole page fits"), so slides keep their full design.
- **Column mode details:** column segments are trimmed to where column text actually is, and bands separated only by white space merge into one. The left and right columns share one scale, so moving between them doesn't zoom. Moving to the next segment slides in over 200 ms (sideways between columns, vertically otherwise). Coverage for page counting is measured against the cropped content box.
- **Scans:** ink analysis (Otsu threshold, projection profile) runs on a 300 px render. Per page, it's only done for books detected as two-column.
- **Re-analysis on upgrade:** books indexed by an older version are re-analysed in the background. Their stages are kept when they come from an outline or any stage is already cleared, because clears are tied to stage numbers; otherwise heading stages may replace an even split.
- **Heading stages** follow the one-page merge rule (§13): a one-page "Abstract" stage merges into the next stage.
- **Toasts:** several trophies unlocked at the same moment share one toast; pending toasts are dropped when Session complete opens (it lists them all); toasts sit below the HUD's top bar while the HUD is open.
- **Home "Read again":** when every book is opened and the Continue card would show a cleared book, it says "Cleared · Read again" instead of "Start reading".
- **Both sticks move both ways in the reader (owner's request after on-device testing):** §6.3 has the left stick scroll (vertical only) and the right stick pan. Now either stick does both: up/down scrolls (2400 px/s max), left/right pans where the page is wider than the screen (1800 px/s max). Each axis keeps its own 0.25 deadzone, so a push straight up doesn't drift sideways, and both sticks together are no faster than one.
- **Reader D-pad ←/→:** the spec's table reads "D-pad ← / → · Next / previous page". I mapped ← to previous and → to next; the literal order looks like a typo.
- **B with the HUD open saves and leaves** (the HUD's own "B Library" prompt). §7.5 says the HUD "stays open until A or B", which this also satisfies.
- **Front matter:** if the first outline entry starts 3 or more pages in, those pages become a "Front matter" stage; a shorter gap joins stage 1.
- **Short numerals:** when most stages are numbered, unnumbered ones get a short numeral ("Intro", "Pref", "Epil") so the map doesn't mix "1" with "I, II".
- **Settings:** a first overlay with the settings that already work (software update, folders, rescan, SD cards, game manuals, theme, fit, fit each new page, gutters, transition, Zen, game layer, daily goal, haptics, reduce motion, update checks, debug). Back-grip keys are shown but not yet editable.
- **Fit each new page (owner's request, off by default):** a Settings switch. On, every page change (turn, jump, stage, bookmark) opens the new page fitted, as if the book were opened there: zoom goes back to 1 and side-scrolling to the start. Off, zoom carries over as before. Moving between column segments on one page keeps the zoom either way.
- **In-app updates, a network feature cleared with the owner (§0):** so updating doesn't need Desktop Mode. This is Tome's only network use.
  - **Check:** about 8 s after launch (then hourly while open), if **Check for updates automatically** is on (the default) and the last check was 20+ hours ago, the AppImage asks GitHub's API for the latest release. It sends one GET with `User-Agent: Tome/<version>` and nothing about you or your library. Offline, the automatic check fails silently and tries again later.
  - **Pop-up (owner's request):** a new version opens an **Update available** pop-up with its size: A installs it there, showing the download, then offers **Restart now**; B leaves it for later. It waits until you leave the reader or close an overlay, and comes once per version per launch (not at all if Settings was open when the update was found, since it shows there). **Software update** (top of Settings) still offers *Install · size*. A download hidden with B ends with an "Update installed" (or "Update failed") toast.
  - **Install:** only after A. The AppImage downloads next to the running one, is checked against its size and the SHA-256 digest GitHub publishes, then renamed over it. The running app keeps its old copy, and the Steam shortcut (same path) starts the new one. A failed or tampered download leaves the old file untouched.
  - **Restart now:** `/bin/sh` waits for Tome to exit, then starts the new AppImage. Electron's own relaunch helper would run from the old AppImage mount, which goes away when Tome quits. Whether Steam's Game Mode shows the restarted window still needs checking on a Deck; otherwise the new version simply starts next time.
  - **Limits:** only files from this repo's release downloads are accepted. Development and macOS builds show "Only the AppImage updates itself".
- **Library filter row:** the filter chips and sort run across the full width, above the grid and the side panel, so a sixth chip (Manuals) fits.
- **Search (§7.8):** Y opens it from any library tab. The keyboard sits on screen, with results above it updating as you type; an empty query shows recent books. D-pad Up from the top row of keys (or Menu, or the RESULTS key) jumps into the results, where A opens and X shows Book details; B goes back to the keyboard. Every word must match the title, author or file name, by substring or letters in order (for words of 3+ letters). The query is kept while you're away reading.
- **Trophies tab (§7.8, not designed):** cards in the style of Home's trophy card. Global trophies form a 4-wide grid; Per book has one row of three for each book you've opened. Unlocked trophies are gold with their date; locked ones show a progress bar. A shows details. In Light or Off game mode the tab explains that trophies are hidden.
- **Collections (§7.8, not designed):** built in the same style as Home's shelf. Your collections come first, then the smart Papers and Books shelves and a Game manuals shelf per system (all read-only, hidden when empty). Because the smart shelves hold every book, X on any book in this tab opens "Add to collection"; elsewhere X still opens Book details, as §6.3 says. A "New collection" button at the bottom makes an empty shelf.
- **Game manuals (ES-DE), asked for after on-device testing (not in the spec):** PDFs under `downloaded_media/<system>/manuals/` (ES-DE, EmuDeck and RetroDECK all use that folder name) are game manuals, a third kind beside books and papers. They get one smart shelf per system in Collections ("Game manuals · Super Nintendo"), a Manuals filter in the Library (shown only when there are any), a title from the file name without region tags ("Legend of Zelda, The (USA)" → "The Legend of Zelda"), and the system as their author line. They stay off Home's Recently added shelf and are never suggested as "Start reading"; a book in progress beats a manual on the Continue card. They're indexed after books. **Settings → Game manuals (ES-DE)** (on by default) turns this off: manuals are hidden right away and no longer scanned or indexed (their progress stays stored). While it's on, Tome also looks in `~/ES-DE`, `~/Emulation/tools` and `~/retrodeck` for `downloaded_media`, and inside a system folder it only opens `manuals` (it skips covers, screenshots and videos). A custom ES-DE media folder with another name isn't recognised as manuals.
- **Two pages (spread view), asked for by the owner for art that spans facing pages (not in the spec):**
  - **Fit:** a fourth fit, **Two pages**, in the Display menu, in Settings → Default fit, and in the View cycle (Width → Page → Two pages → Column).
  - **Layout:** facing pages sit side by side at one height, edge to edge with no gap, uncropped and without gutters, fitted to the screen like Fit page. Different page sizes are scaled to the first page's height.
  - **Cover page alone** (Display menu, per book, on by default): spreads go 1 | 2–3 | 4–5 as in print; off, 1–2 | 3–4. A last page with no partner shows alone.
  - **Navigation:** L1/R1 and D-pad turns move a whole spread. Go to page, bookmarks and stage jumps land on the spread holding the page, and the counter, HUD and Session complete show ranges ("p. 12–13 / 200").
  - **Page counting:** each page keeps its own coverage. Reading time goes to the left page until it has enough, then to the right one, so a spread can't count two pages in the time of one.
  - **Limits:** zoom works on the spread as one bitmap (capped like a page), without the sharper deep-zoom tiles single pages get.
- **Steam artwork goes on by itself (owner's request):** M6 asks for capsule, hero and logo art; Tome ships them (plus a wide capsule and an icon, in `resources/steam/`) and puts them on its own shortcut, so nobody has to set them by hand. The install command does it right after adding the shortcut, and Tome does it a few seconds after each launch if the art is missing. Tome finds its shortcut ID in Steam's `shortcuts.vdf` by matching the AppImage path, reads that file only, copies images only into empty slots of `userdata/<id>/config/grid/`, and does each shortcut once (`steam-art.json`), so art people set or cleared themselves stays that way. Steam reads the folder when it starts, so art added while it runs shows after the next restart. The icon is stored inside the shortcut, so new installs get it from the menu entry the install command passes to Steam (`Icon=`), and older shortcuts keep theirs until set by hand.
- **External screens (owner's request):** §2's docked scaling, without the bars. Everything is scaled by `s = min(w/1280, h/800)`, and on a wider screen the stage grows sideways at that scale (16:9: 1422×800 stage px; 21:9: about 1900×800) instead of letterboxing. Rows gain columns rather than stretching (`src/core/layout/wide.ts`, unit-tested): Home and Collections shelves show 7 covers on the Deck, 8 on 16:9 and 10 on 21:9; the Library grid has 5, 6 and 9 columns; Trophies 4, 4 and 6; Book details spreads the stage map (more stages per row). The theme picker stays 1200 wide, centred. The **reader** also grows downwards on a taller screen (menus stay 800 high there, centred), so the page uses the whole screen while the HUD keeps its size at the edges. On the Deck itself (and any 16:10 screen) nothing changes, checked pixel for pixel on ten screens. `TOME_WINDOW_SIZE=1600x900` opens a window of that size for trying a docked screen's shape on a desktop. The install guide says how to get Steam to run Tome at the TV's resolution.
- **External controllers (owner's request):** §6.2 reads only standard-mapped pads when one is connected, and the Deck's own pad always is, so an external controller that reached Tome without a mapping (Steam Input off for it, or a pad the browser doesn't know) was ignored. Now any pad takes over with a button press (`src/core/input/pads.ts`, unit-tested). A standard pad still wins a tie, and a press on an unmapped pad within 150 ms of input on a standard one doesn't count, so a controller that shows up twice (Steam's virtual pad plus the raw device) stays on the virtual one. Unmapped pads only take over with a button, so a drifting stick can't steal input. They're read with Linux's Xbox-style layout when it fits (triggers on axes 2 and 5 resting at −1, D-pad on axes 6/7, 11 to 16 buttons), otherwise with the standard indices, leaving out any stick axis that rested far off centre. The debug overlay says how each pad is read. Checked with two simulated pads in the app (Deck pad plus an unmapped one): search, back, D-pad, tab switch and the hand-back to the Deck's own controls all worked.
- **Switch controllers read directly (owner's request):** Chromium never shows Switch-type pads (057e:2006/2007/2009/200e, and PowerA's "Lic Pro Controller") through its usual Linux route; it hands them to a Nintendo-only route that didn't work for an 8BitDo Ultimate 2 in Switch mode over Bluetooth on a Deck, while Steam's own UI did. So on Linux, Tome reads them itself from `/dev/hidraw*` (`src/platform/switchPads.ts`; reports parsed in `src/core/input/switchPad.ts`, unit-tested), the way Steam does, and **only listens**: Steam or the kernel has already set the pad up, and Tome never writes to it. Full-mode reports (0x30, and 0x21 replies) and simple mode (0x3F, Pro Controllers) are read; sticks use Chromium's default calibration (12-bit, 2050 ± 1500, dead zone 160). Buttons go by position, like the Deck's: the bottom face button (B on a Switch pad) is A. Two Joy-Cons play as one pad. Devices are opened non-blocking and read every 8 ms, so no Node worker thread waits on a controller; new or unplugged ones are found every 2 s. If Steam Input also passes the pad on (its virtual pad), that one wins: a pad Tome reads itself, like an unmapped one, takes over only if no standard pad had input from 150 ms before its press to 50 ms after it, and a tap that ended within those 50 ms still counts. The debug overlay lists them as **Switch, read by Tome**. Checked in the app on macOS with a simulated Pro Controller (a named pipe fed real 0x30 reports, `TOME_HIDRAW_SYS` / `TOME_HIDRAW_DEV` in development) next to a simulated Deck pad: listed when connected, a 40 ms tap opened Search, then back, D-pad, tab switch and stick, and gone when unplugged; plus an unreadable device (skipped with one log line) and the Deck's own controller (left to the browser). Not yet tried with a real controller on a Deck.
- **UI themes, from the owner's theme pack ([docs/themes/THEMES.md](docs/themes/THEMES.md), values in `src/core/themes/themes.json`, reference images in `design/themes/`):**
  - **Done (all eight, build order steps 1–7):** Night Library (the default), **True Black**, **Clay**, **Dark Clay**, **Ocean Drive '86**, **Neon Noir**, **Phosphor** (Green / Amber) and **Super 16**, chosen in **Settings → Theme** (a grid of mini Home previews; A applies and the whole app switches live). Picking a theme also sets its page theme (Paper, Black, Ivory, Warm night, Phosphor); per-book overrides still win. **Visual effects** (Full / Reduced / Off), **Burn-in protection** (True Black only), **Colour** (Phosphor only) and **Japanese labels** (Super 16 only) are in Settings too.
  - **How it works:** components read colour *roles* through `C` tokens that are CSS variables (`C.gold` is `var(--c-gold)` → the theme's reward colour); the finer tokens are mixes of roles, and the default theme keeps its exact original values (checked pixel for pixel on ten screens). Fonts have two roles, headings and labels. Labels are written in sentence case with a `label` class that shows them in capitals, except in Clay's sentence case.
  - **Differs from the pack:** the CSS variables are computed at runtime from `themes.json` (`src/core/themes`, unit-tested) instead of by a build script, so there's no generated file to keep in step. Source Serif 4 is registered as "Tome Serif" so heading weights 600/700 map to its 500. Shadows and dialog scrims follow the theme (softer on Clay).
  - **True Black:** outline glyphs, outlined future stage segments, a 2 px focus ring without glow, black page theme, and burn-in protection (header, prompt bar and reader overlays dim to 40 % after 10 s idle; they shift by a pixel every 3 minutes).
  - **Clay / Dark Clay:** Source Serif 4 headings, DM Sans labels, sentence case, bordered glyphs, a slim slate (Clay) or ivory (Dark Clay) focus ring, double-ring final stage, ivory / warm-night page themes, reward text in `rewardText`.
  - **Ocean Drive '86:** Monoton wordmark, Yellowtail "Continue reading", Rubik UI, a striped sun and palm in the Home hero, a gradient primary button, outlined glowing glyphs, a cyan-and-pink double focus ring, cleared stages stepping through the sunset ramp, and a sun as the final stage.
  - **Neon Noir:** Oxanium / Rajdhani / Share Tech Mono, chamfered panels, buttons and glyphs, skewed progress segments, diamond stage nodes, corner brackets on the focused cover and the hero, a hairline grid background and an RGB-split wordmark.
  - **Phosphor:** VT323 and Share Tech Mono in capitals, bracket glyphs (`[A]`, `[L1]`), inverse-video focus and tabs, terminal panels with corner ticks, block progress, square nodes, scanlines, a CRT vignette and rounded screen (not over the reader page), duotone covers (printed pages turn to phosphor ink; comic art keeps its tones), and the Phosphor page theme: an inverted duotone in the chosen variant's colours.
  - **Super 16:** grey plastic with a dark grey header and prompt bar over a four-colour stripe, the open tab as a darker box (owner's request: a gold underline got lost in the stripe), Press Start 2P / M PLUS Rounded 1c, notched pixel frames with a bobbing red cursor, A/B/X/Y in their own colours, coin stage nodes and a star final stage, and Japanese companion labels in DotGothic16 (only the one file holding the kana they use is bundled).
  - **Not yet:** Neon Noir's hazard-stripe warnings and focus scan line, Ocean Drive's text glow on headings, Phosphor's blinking prompt cursor.
- **Highlights, asked for by the owner (§2 lists highlighting and text selection as non-goals; the owner chose to add them):**
  - **Controls (owner's design):** touching the right trackpad (a mouse in Steam Input) shows an I-beam cursor. While it shows (4 s after the last move, or while selecting), **R2 is the selector instead of zoom-in**; L2 still zooms out.
  - **Stick cursor (L3), added after on-device testing:** many Steam layouts send the right trackpad as a second right stick, which Tome can't tell from the stick. **L3** (it did nothing yet; spec §6.3 had it as "Back" for links, which will need another button) shows the cursor in the middle of the screen; the right stick, or a trackpad in joystick mode, moves it (up to 900 px/s, gentle near the centre) while the left stick still scrolls and pans. R2, A and B work as above; **L3** or **B** hides it. The HUD lists **L3 Highlight** in PDFs with text. Keyboard: **H**. Hold R2, move, release: the selection snaps to whole words and waits for **A Highlight · B Cancel**. **A** on a highlight asks "Remove this highlight?" (**A** remove, **B** keep). A floating prompt says what A, B and R2 do; it moves to the top while the cursor works on the lower half.
  - **Words:** from pdf.js's text runs, measured in the PDF's own font, with a justified line's extra width given to its spaces, so boxes sit on the words. Selections stay on one page (either page in Two pages). PDFs without text (scans) and comics have nothing to select, so the cursor doesn't appear and R2 keeps zooming.
  - **Drawing:** gold boxes over the page in every fit, zoom and Two pages, blended so the text stays readable (multiply on Paper and Sepia, a tint on Night and Dim). The selection is cyan; a highlight about to be removed is red.
  - **Storage and lists:** a `highlights` table (page, one box per line in page units, the text). **Bookmarks & highlights** is one list by page, from **X** on Book details or **Menu → Display** in the reader: **A** jumps (scrolling the highlight into view), **X** deletes. The PDF itself is never changed.
- **Find in this book (owner's request):** the spec's Search covers titles, authors and file names; this looks through a PDF's text.
  - **Where:** **Menu → Display → Find in this book**, so no button changed its meaning. Comics don't have the row; for scans it says there's no text to search.
  - **Matching** (`src/core/find.ts`, unit-tested): capitals, accents, ligatures and punctuation don't matter, part of a word is enough, a phrase may run over a line end, and words broken by a hyphen at a line end count as whole. The list stops at 500 matches.
  - **List:** by page with the words around each match, filling up while the book is read page by page (`src/pdf/find.ts`), starting at the nearest match from the current page. A goes there, L1/R1 move 7 rows, Y starts a new search.
  - **On the page:** matches are marked in cyan, the current one outlined. While a match is shown, a pill says what the buttons do: **L1/R1** previous and next match, **Y** the list, **B** ends the search. The D-pad and the back grips still turn pages. In the list, **X** goes back to the page the search started from.
  - **Limits:** a match can't run over a page break, and text in pictures isn't read.
- **Series and next volume (owner's request):**
  - **Grouping** (`src/core/series.ts`, unit-tested): from ComicInfo.xml's series, volume and number, otherwise from the title or file name ("Tide Blade v04 (2019) (Digital)"). PDFs join a series only when they say "Volume" or "Vol."; papers and manuals never do. A series needs two different volumes or issues in the library.
  - **Where it shows:** a shelf per series in Collections with "VOL. 3" on the covers, and "Vol. 3 of 12" in the Library and Book details ("Vol. 3 · 2 of 5 in library" when some are missing).
  - **Next volume:** turning past the last page offers it (A reads on, B stays), so does Session complete (X) once a volume is finished, and Home's card becomes "Next in series". It opens with the same fit, theme, reading direction and orientation; a volume read before starts again at page 1. A gap is pointed out ("Vol. 3 isn't in your library").
- **Portrait (tate mode, §7.6):** built as designed: Display → **Portrait**, remembered per book, with View swapping the side that's down. Differences:
  - The app says "Portrait" instead of "Tate", and the rest of the app (including Session complete) stays in landscape.
  - The fit used in landscape comes back when Portrait is turned off.
  - In right-to-left books the grips keep their portrait meaning (upper one next, lower one back), because they're no longer left and right of the page. L1/R1 and the D-pad still follow the page.
  - A held direction is ignored until it's let go when the screen turns, so View doesn't also turn a page.
- **Comics and manga, asked for by the owner (not in the spec):**
  - **Formats:** CBZ, CBR, CB7 and CBT are listed beside PDFs, as a fourth kind ("COMIC"), with a **Comics** filter in the Library (when there are any) and a **Comics** smart shelf in Collections. The real format comes from the file's first bytes, so a CBR that is really a ZIP still opens.
  - **Reading archives:** ZIP is read in place, a page at a time. RAR, 7-Zip and tar are unpacked once by libarchive into a cache (`~/.cache/tome/comics`, the last 6 comics kept), because RAR and 7-Zip are often solid. Archives over 1.5 GB and password-protected ones show an error instead.
  - **Pages:** images (JPEG, PNG, WebP, GIF, AVIF, BMP) in natural order ("page2" before "page10"), folder by folder; `__MACOSX` and hidden files are skipped. Each page is decoded straight to the size on screen.
  - **ComicInfo.xml** (when present) gives the title ("Series #12: Title"), the writer as the author line, and the reading direction.
  - **Right to left (manga):** on when ComicInfo.xml says `YesAndRightToLeft`, and switchable per book in the Display menu (it works for PDFs too). Two pages then put the first page on the right, and page turns follow the page: D-pad ←, L1 and L4 go forward, →, R1 and R4 go back (owner's choice). The slide transition comes from the left.
  - **Fit and look:** Auto fit shows a comic's whole page; Width, Two pages and zoom work as for PDFs. Column mode and Auto-crop don't apply. Night and Dim darken comic art instead of inverting it, and Paper shows the true colours.
  - **Counting:** a comic page counts after about 6 s on screen (like a short page of text, 2 XP), not the 15 s a scanned page needs. Stages split a comic evenly.
- **In-app keyboard:** D-pad and A type, X deletes, Y adds a space, L1/R1 move the cursor, Menu is done, B cancels. Typing on a physical keyboard (or Steam's) also works while it's open: letters type instead of acting as buttons, and Enter means done.

## Open decisions (spec §16)

These still use the spec's defaults: the runtime (standalone Electron), the XP model (word-weighted pages), Full game intensity, Dim offered for figure-heavy PDFs, the Steam Input layout documented rather than shipped, and the name "Tome".
