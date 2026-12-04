# Tome theme pack

Everything needed to implement Tome's UI themes.

```
THEMES.md          ← the spec: architecture, variant recipes, per-theme notes, build order
themes.json        ← all values (colours, fonts, shapes, effects, Japanese labels) — source of truth
images/            ← 2× renders (2560×1600) of each theme sheet; right half = Home in that theme
  00-default-home.png
  01-ocean-drive.png
  02-phosphor-green.png
  02-phosphor-amber.png
  03-neon-noir.png
  04-true-black.png
  05-clay.png
  06-dark-clay.png
  07-super-16.png
source/            ← HTML/CSS each sheet was drawn from (reference only, not runnable)
```

## Where to put it in the repo

```
docs/themes/THEMES.md
docs/themes/themes.json      (or src/ui/themes/themes.json if the build script reads it there)
design/themes/*.png
design/themes/source/*.dc.html
```

## Suggested first message to Claude Code

> Read `docs/themes/THEMES.md` and `docs/themes/themes.json`, and look at the images in `design/themes/`. Implement step 1 of §6 (theme infrastructure with only the default theme) and show me that nothing changed visually. Then continue with the build order one step at a time, checking each theme against its reference image.

This pack goes with `tome-design-spec.md`. THEMES.md §1.1 maps that spec's §10 tokens to the theme roles.
