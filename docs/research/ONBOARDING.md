# Onboarding — research + spec

## What we're solving

First-launch user opens DailyPage and sees a Today tab with a "no plan yet — add a book first" empty state. Two implicit blockers:
1. They need a Gemini API key (BYOK — buried in Profile → Settings).
2. They need at least one indexed book before any plan can be built.

Both currently require the user to *discover* what to do. Onboarding makes the dependency chain explicit and front-loads the wins: pick books from the prebuilt seed library (no embed wait, no PDF upload) and paste a key.

## 2026 patterns (consensus from Plotline, Appcues, UXCam, VWO)

- **3–5 screens max.** Every extra step measurably drops completion.
- **Show value before asking for cost.** Don't ask for keys/notifications until the user has seen something concrete. We invert this slightly: BYOK is unavoidable for daily plans, but we explain *why* the key is needed and link to the free key console.
- **Personalize via 1–2 quick questions.** For us that's "which books should we start your shelf with?" — directly material to the next-day experience.
- **Visible progress.** A 4/4 dot indicator beats a single "Skip" link.
- **No permission priming yet.** Notification permissions (when we add reminders) belong at first plan completion, not on screen 1.
- **Reading-app reference: Blinkist** — opens by asking what genres / books matter, then immediately shows tailored picks. Mirrors what we want: a *library construction* moment, not an empty room.

## Flow (4 steps)

```
┌─ 1. Welcome ──────────────────────────────────────────────┐
│  DailyPage                                                │
│  Turn your books into 5 small actions every morning.      │
│                                                           │
│  [ Get started → ]                                        │
└───────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─ 2. Bring your Gemini key ────────────────────────────────┐
│  DailyPage uses Gemini for the morning curation.          │
│  Free tier covers daily use.                              │
│                                                           │
│  [ AIza…             ]  [ Paste ]                         │
│                                                           │
│  Get a free key at aistudio.google.com/apikey ↗           │
│                                                           │
│  [ ← Back ]                            [ Continue → ]     │
└───────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─ 3. Build your shelf ─────────────────────────────────────┐
│  Pick the books you want morning actions from.            │
│  You can add your own PDFs later.                         │
│                                                           │
│  ☑ Atomic Habits           ──  James Clear      [cover]   │
│  ☑ Deep Work               ──  Cal Newport       [cover]  │
│  ☐ How to Win Friends…     ──  Dale Carnegie     [cover]  │
│  ☐ The 48 Laws of Power    ──  Robert Greene     [cover]  │
│  ☑ The Art of War          ──  Sun Tzu           [cover]  │
│                                                           │
│  [ Select all ]                                           │
│                                                           │
│  [ ← Back ]   [ Skip for now ]   [ Install (3) → ]        │
└───────────────────────────────────────────────────────────┘
                          │
                          ▼
┌─ 4. Done ─────────────────────────────────────────────────┐
│  Your shelf is ready.                                     │
│  Tomorrow morning, open DailyPage and dictate your        │
│  routine. We'll pull 5 actions from these passages.       │
│                                                           │
│  [ Open today → ]                                         │
└───────────────────────────────────────────────────────────┘
```

## Decisions

| Question | Choice | Why |
|---|---|---|
| Where does onboarding live in the nav tree? | Full-screen overlay above the tab/screen host, mounted by `app.js` boot, *not* a navigator screen. | Tab bar must be unreachable until onboarding completes. A modal layer makes that trivial without polluting the navigator stack. |
| Can users skip a step? | Key + book picker are skippable. Welcome and Done are not. | Skipping the key just means the daily-plan CTA fails until they add one in Profile. Skipping books = same as today's empty state. We don't want to be a paywall. |
| Trigger? | `localStorage['dailypage:onboarded:v1']` absent. Set when step 4 closes. | Simple, replayable from devtools, no migration. |
| Re-show condition? | Never automatic. A future Profile → "Reset onboarding" can clear the flag. Not building that now. | Onboarding is a one-shot first-run thing. |
| Validation? | Key field accepts only `^AIza[\w-]{20,}$` (matches the regex in `profile.js`). | Reuse existing validation, no surprises. |
| Permissions (notifications, mic)? | Not in onboarding. Mic prompts at first voice-routine. Notifications later, when we add reminders. | Permission priming should be contextual. |
| Add-my-own escape hatch? | Yes — step 3 has a "Add my own PDF →" text link that completes onboarding *and* jumps to the Add tab. | Don't trap power users who only want their own PDFs. |
| Sound? | New `playSfx('step')` per step advance, `playSfx('success')` on done. | Reinforces forward motion. See SFX research doc for the new effect's design. |

## What the code touches

- **New:** `public-mobile/src/screens/onboarding.js` — overlay with step state, exposes `mountOnboarding(opts)` and `isOnboarded()`.
- **New:** `public-mobile/src/styles.css` block under `/* ---------- onboarding ---------- */` — overlay layout, step transitions, picker rows.
- **Edit:** `public-mobile/app.js` — at boot, if `!isOnboarded()` mount the overlay before the navigator's first paint. Done callback: tear down overlay, switch to Today, refresh.
- **Edit:** `public-mobile/src/state/store.js` — `addSeedBook(slug)` (already added in #58) is called from step 3's "Install" button.
- **Edit:** `public-mobile/src/services/sfx.js` — `step` SFX (covered in SFX research doc).

## Out of scope (deferred)

- Name capture (the design originally proposed welcome → name → key, but we don't use the name anywhere — defer until a profile screen would show it).
- Account / cloud sync.
- Notification opt-in.
- Theming preview during onboarding.

## Acceptance

- First launch (clean app data) shows the 4-step overlay before anything else.
- Tab bar non-interactive while overlay is up.
- Picking 3 books + Install installs them in <2s with no network (seeds are bundled).
- After completion, Today shows the empty-routine state with all selected books visible under Library.
- Relaunching the app skips onboarding (flag persisted).
- `localStorage.removeItem('dailypage:onboarded:v1')` + reload re-shows it (lets QA replay).
