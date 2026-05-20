# Sound Design — DailyPage

Reference doc. Survives context compaction. Source of truth for sound behaviour, when sounds fire, and how they're built.

## Why sounds at all

Audio feedback closes a perception gap visual feedback can't. Research summary:

- **Multi-modal feedback** (touch + sound + visual) lowers error rate and perceived latency. The brain interprets a tap-with-click as more "responsive" than the same tap silent, even if the visual update is identical. (NN/g, "Microinteractions in UI", Material Design "Sound" guidelines.)
- **Confirmation sounds** for state-changing actions (mark-as-tried, file picked) reduce repeat-tap errors because the user *knows* it worked. Without the cue, users tap again to be sure.
- **Earcons** (short abstract tones tied to a concept) become learned within ~3–5 exposures. iOS's swoosh-on-send for Messages, WhatsApp's whistle, Slack's knock — all earcons. They give the app a sonic identity that lives in the user's head between sessions.
- **Risk**: overused sounds turn annoying fast. Apple's Human Interface Guidelines: "Use sound sparingly. Add it where it provides information that's not available visually, or where it reinforces a key action."

### Rules we follow

1. **Silent by default for passive events.** No sound for screen renders, scroll, or background refresh.
2. **Sound for state changes the user caused.** Tap a tab, mark tried, regen action, error.
3. **Short.** All effects < 250 ms. Anything longer interrupts.
4. **Quiet.** Peak gain capped at 0.18 (out of 1.0). User can always turn up volume.
5. **Distinct frequencies per category** so the user learns:
   - Tap / nav: high quick blip (1200–1800 Hz, 40–60 ms)
   - Success: rising third (E5 → G5, ~120 ms)
   - Error: descending minor second (A4 → G#4, ~140 ms)
   - Page-turn: filtered white-noise burst (180 ms, low-pass at 1.2 kHz)
6. **Respect mute.** Honor user toggle (`Profile → Sounds`). Default ON. Setting persisted in `localStorage` under `dailypage:sfx:v1`.
7. **iOS silent-switch.** Web Audio on iOS ignores the silent switch unless you set `<audio>` category — fine for our use; users can toggle in-app.

## Implementation

All synthesized via Web Audio API. No assets. No network. ~3 KB code.

Why synthesis vs sample files:
- Zero asset weight in the APK.
- No format issues (Android codec coverage is messy).
- Instant tweakability — change a constant, hear it.
- Perfectly consistent volume across devices.

### File: `public-mobile/src/services/sfx.js`

Exports:
- `playSfx(name)` — fire-and-forget. `name` ∈ `tap | tab | success | error | page | toggle | skip | postpone | regen`.
- `setSfxEnabled(bool)` — toggle + persist.
- `isSfxEnabled()` — read current setting.

Lazy AudioContext init on first user gesture (browser autoplay rule). All sounds use single shared context.

### When sounds fire (wired in code, not in CSS)

| Event                          | Sound      | Where wired                          |
|--------------------------------|------------|--------------------------------------|
| Tab switch                     | `tab`      | `navigator.js → switchTab`           |
| Stack push (Library → Detail)  | `page`     | `navigator.js → push`                |
| Stack pop (back)               | `tap`      | `navigator.js → pop`                 |
| Mark action tried              | `success`  | `today.js`, `bookDetail.js` pill     |
| Undo tried                     | `tap`      | same                                 |
| PDF extracted                  | `success`  | `add.js` after addBook resolves      |
| Error / failed extract         | `error`    | `add.js` catch block                 |
| Sounds toggle ON               | `toggle`   | `profile.js`                         |
| Theme switch                   | `toggle`   | `profile.js`                         |
| Onboarding step advance        | `tab`      | `onboarding.js`                      |
| Book selected (picker)         | `tap`      | `onboarding.js`                      |
| Seed import success            | `success`  | `onboarding.js` after addSeedBook    |
| Plan item — skip               | `skip`     | `today.js` skip button               |
| Plan item — postpone           | `postpone` | `today.js` postpone button           |
| Plan item — regen              | `regen`    | `today.js` regen button              |

Haptics already wired in parallel — sound and haptic for the same event reinforce each other.

## Future

- If users complain "too much", add per-category toggles (nav sounds vs success).
- Could ship one bespoke earcon as an audio file for the "open app for the first time today" moment — small art payoff. Defer until user asks.
