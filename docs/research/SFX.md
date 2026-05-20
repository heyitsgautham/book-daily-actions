# SFX expansion — research + spec

## Where we are now

`services/sfx.js` synthesises 6 effects via Web Audio (no asset files):
`tap, tab, toggle, success, error, page`. `docs/SOUND_DESIGN.md` covers the principles (sparse, <250ms, peak 0.18, distinct frequencies per category, user-toggleable). The existing tap/tab/success/error coverage is solid.

## Gaps to fill

The task spec calls out 7 events. Mapping to current state:

| Event                         | Current sound        | Action                |
|-------------------------------|----------------------|-----------------------|
| Onboarding step advance       | `tab` (wired already)| keep                  |
| Book selected (picker)        | `tap` (wired already)| keep                  |
| Seed import success           | `success` (wired)    | keep                  |
| Mark done                     | `success` (wired)    | keep                  |
| **Skip** (X on plan item)     | `tap` (overloaded)   | **new `skip` recipe** |
| **Postpone** (→ on plan item) | `tab` (overloaded)   | **new `postpone`**    |
| **Regen** (refresh icon)      | `page` (overloaded)  | **new `regen`**       |

The 3 new sounds each represent a *distinct user intent* — tap/tab/page are general nav blips and shouldn't double as semantic action confirmations.

## 2026 sound-design principles (consistent across sources)

- **Acoustic UX is now table stakes**. Subtle, well-tuned audio raises perceived smoothness and trust. We're already there for the core nav loop; expanding into plan-item actions is the next coherent layer.
- **Pair sound with motion**. The new SFX fire alongside an existing haptic + a visual state change (item fades, icon morphs). The sound is the third channel, not the only one.
- **Distinct frequency / shape per semantic category**. Otherwise the user can't learn the vocabulary.
- **Quiet**. Stay under our existing 0.18 peak gain ceiling.

## Recipe design (frequency intent table)

| Recipe   | Intent                              | Shape                                     | Why                                      |
|----------|-------------------------------------|-------------------------------------------|------------------------------------------|
| `skip`   | "set aside, no judgement"           | Sine 880→520 Hz, 90 ms, gain 0.08         | Falling sweep = de-emphasis. Soft sine = no rejection vibe. |
| `postpone` | "deferred forward, still in play" | Triangle 660 Hz tap → sine 780 Hz tap, 70 ms total, gain 0.09 | Two-step forward motion, smaller than `success` so it doesn't read as completion. |
| `regen`  | "spin & replace"                    | Two-pulse: sine 540→820 Hz over 60 ms then 720→1040 Hz over 60 ms, gain 0.08 | Ascending double-rise = "again, fresh". Like a record needle reset. |

Why not just samples? Same rationale as the rest of `sfx.js`: no APK weight, instant tweakability, no Android codec headaches.

## Frequency conflicts

Audit against existing recipes:
- `tap` 1400 Hz down 120 — high blip
- `tab` 980 Hz up 220 — mid ascending
- `toggle` 660 Hz up 200 — low ascending
- `success` 660 then 880 — rising third
- `error` 380 then 280 — descending square
- `page` filtered noise burst

Our new sounds:
- `skip` 880→520 — wider downward sweep than anything existing (closest is `error` but that's square + low + minor 2nd)
- `postpone` 660 tap then 780 tap — fast double, no glide, distinct from `success`'s held rise
- `regen` two ascending sweeps in rapid succession — distinct from `tab`'s single rise

## Implementation

`services/sfx.js`: add 3 entries to `RECIPES`. No new helpers needed — existing `tone()` covers all three, with `delay` for the multi-pulse cases.

`screens/today.js`: swap `'tap'` → `'skip'` for skip action; `'tab'` → `'postpone'` for postpone; `'page'` → `'regen'` for regen.

`screens/bookDetail.js`: same swap if it duplicates the plan-item buttons.

No change to onboarding (already calls existing `tab`/`tap`/`success` at the right beats).

## Acceptance

- 3 new entries in `RECIPES` (`skip`, `postpone`, `regen`).
- Today screen: tapping ✓ plays `success`; tapping skip plays `skip`; tapping postpone plays `postpone`; tapping regen plays `regen`. Each audibly different to a listener.
- Profile sound toggle still silences all of them.
- Total bundle delta: ~25 lines of JS.

## Out of scope (deferred)

- Per-category toggles (nav vs action).
- Bespoke sample for first-launch celebratory moment.
- Sound theming alongside dark mode (warmer / cooler tone palettes).
