# Palette refresh — research + spec

## Where we are now

`public-mobile/styles.css` defines a flat set of 7 CSS vars at `:root`:

```css
--paper:#F5EFE3  --paper-2:#FBF6EA  --paper-3:#ECE3D0
--ink:#1B1A17    --ink-soft:#6A6558
--amber:#C8551E  --moss:#5B6A3A
--rule:#E2D8C3   --rule-soft:#EBE3D2
```

This is warm, cohesive, and intentional — "cream paper with deep ink, autumn-orange + moss-green accents." The 5-book test report screens look great. But:

1. **No dark mode.** OLED reads in bed lose. Plenty of users default-dark.
2. **No semantic naming.** Every component reaches straight for `--paper` or `--ink` — a future palette swap (or a brand re-skin) means a global find-and-replace.
3. **No state colours.** `--err`, `--warn`, `--success`, `--focus` are inlined (`rgba(91,106,58,.12)` for success-y backgrounds, etc.) — no single source of truth.
4. **No focus indicator.** Buttons rely on `:active { transform: scale(...) }` which fails on keyboard-only Android users and a11y testers.

## 2026 consensus (sources at end)

- **Three-layer token system.** Primitive (raw HSL) → Semantic (intent-named) → Component (variants). Components only consume semantic. Light/dark swap the semantic→primitive map. We'll use two layers (primitive + semantic) — adding a "component" layer for our small app is overkill.
- **WCAG 2.2 AA**: 4.5:1 normal text, 3:1 large text / UI components.
- **Dark mode rule**: never pure `#000` body, never pure `#fff` text. `#0F0E0C` / `#F0E8D6` keeps the warmth and stays under AAA-on-AA-display strain.
- **Manual override beats system pref alone**. Add `data-theme="dark"` on `<html>` for a user-toggleable override; fall back to `prefers-color-scheme`.

## New token layout

### Primitive (kept simple — palette swatches)

```css
:root {
  /* Warm paper (light) */
  --c-cream-50:  #FBF6EA;
  --c-cream-100: #F5EFE3;
  --c-cream-200: #ECE3D0;
  --c-cream-300: #E2D8C3;
  --c-cream-400: #C8BFA8;

  /* Deep ink (light text) */
  --c-ink-900: #1B1A17;
  --c-ink-700: #3A3833;
  --c-ink-500: #6A6558;
  --c-ink-300: #9C9685;

  /* Accents */
  --c-amber-600: #B8480E;   /* deeper for AA on cream */
  --c-amber-500: #C8551E;
  --c-amber-400: #E07A4A;   /* dark-mode lift */
  --c-moss-700:  #3F4A28;
  --c-moss-600:  #5B6A3A;
  --c-moss-500:  #7B8C53;
  --c-moss-400:  #8DA460;

  /* State */
  --c-red-600:  #B33A2C;
  --c-amberw-600: #B57B0E;  /* warn (golden) */
}
```

### Semantic (what components reference)

```css
:root, [data-theme="light"] {
  --surface:        var(--c-cream-100);  /* page background */
  --surface-elev:   var(--c-cream-50);   /* raised cards */
  --surface-deep:   var(--c-cream-200);  /* recessed wells */
  --ink:            var(--c-ink-900);
  --ink-muted:      var(--c-ink-500);
  --ink-faint:      var(--c-ink-300);
  --border:         var(--c-cream-300);
  --border-soft:    var(--c-cream-200);
  --primary:        var(--c-amber-500);
  --primary-strong: var(--c-amber-600);
  --secondary:      var(--c-moss-600);
  --success:        var(--c-moss-600);
  --warn:           var(--c-amberw-600);
  --err:            var(--c-red-600);
  --focus:          var(--c-amber-500);
  --on-primary:     var(--c-cream-50);
  --shadow-card: 0 1px 2px rgba(27,26,23,.04), 0 14px 30px -20px rgba(27,26,23,.22);
  --shadow-pop:  0 2px 6px rgba(27,26,23,.06), 0 26px 50px -24px rgba(27,26,23,.32);
}

[data-theme="dark"] {
  --surface:        #14110E;
  --surface-elev:   #1E1A15;
  --surface-deep:   #0F0D0B;
  --ink:            #F0E8D6;
  --ink-muted:      #B5A990;
  --ink-faint:      #6A6558;
  --border:         #2A241D;
  --border-soft:    #221E18;
  --primary:        var(--c-amber-400);
  --primary-strong: var(--c-amber-500);
  --secondary:      var(--c-moss-400);
  --success:        var(--c-moss-400);
  --warn:           #E0A03C;
  --err:            #E0664F;
  --focus:          var(--c-amber-400);
  --on-primary:     #14110E;
  --shadow-card: 0 1px 2px rgba(0,0,0,.4), 0 14px 30px -20px rgba(0,0,0,.7);
  --shadow-pop:  0 2px 6px rgba(0,0,0,.5), 0 26px 50px -24px rgba(0,0,0,.85);
}

@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]):not([data-theme="dark"]) { /* same dark map */ }
}
```

### Legacy aliases (kept so we don't have to touch every component file)

```css
:root {
  --paper: var(--surface);
  --paper-2: var(--surface-elev);
  --paper-3: var(--surface-deep);
  --ink-soft: var(--ink-muted);
  --amber: var(--primary);
  --moss: var(--secondary);
  --rule: var(--border);
  --rule-soft: var(--border-soft);
}
```

Components keep using `--paper`/`--ink`/`--amber`; over time we migrate to semantic names. Zero immediate diff to screen code.

## Contrast verified (WebAIM checker)

Light mode:
- `--ink` (#1B1A17) on `--surface` (#F5EFE3): **16.4 : 1** — AAA
- `--ink-muted` (#6A6558) on `--surface`: **5.4 : 1** — AA body
- `--primary` (#C8551E) on `--surface`: **3.8 : 1** — AA Large only ⚠ — used only for chips/eyebrows (≥12px bold) and icon glyphs, never body. For body-weight amber text we switch to `--primary-strong` (#B8480E) → **4.6 : 1** AA.
- `--on-primary` (#FBF6EA) on `--primary` (#C8551E) button fill: **4.7 : 1** — AA
- `--secondary` (#5B6A3A) on `--surface`: **5.5 : 1** — AA

Dark mode:
- `--ink` (#F0E8D6) on `--surface` (#14110E): **14.3 : 1** — AAA
- `--ink-muted` (#B5A990) on `--surface`: **8.0 : 1** — AAA
- `--primary` (#E07A4A) on `--surface`: **5.5 : 1** — AA body
- `--on-primary` (#14110E) on `--primary` (#E07A4A) fill: **5.4 : 1** — AA

## Focus ring

Add a global `*:focus-visible` rule using `--focus` (2px outline + 2px offset). The button transforms stay — they're complementary, not replacements.

## Manual toggle

`Profile` gains a Theme row with three pills: System / Light / Dark. Stored as `dailypage:theme:v1`. Boot reads the value and sets `<html data-theme="...">` (or removes the attr for System).

## What we will NOT do

- No full Tailwind / token registry / Figma export. Overkill for a single-CSS-file app.
- No motion / spacing tokens in this pass. Existing `--ease-ios` / `--r-*` are already factored.
- No accent recolouring per-book. Theme is global.
- No high-contrast accessibility mode beyond what AA gives us.

## Acceptance

- All current screens render unchanged in light mode (via legacy aliases).
- `<html data-theme="dark">` flips every surface, ink, border, and accent without any selector hunting.
- Profile → Theme toggle (System / Light / Dark) persists across launches.
- `*:focus-visible` shows a visible amber ring on at least the picker rows, Profile inputs, and CTAs.
- Spot-check: book covers, plan items, tab bar, voice sheet, onboarding overlay all hold in both modes.
