# DailyPage

Turn a book into five things you can actually try — one a day.

Drop a PDF in. The server pulls out five action-flavored sentences and serves one a day on the front page. Mark each as tried; the shelf tracks your reps.

## Run

```bash
npm install
npm start
# → http://localhost:5174
```

Port `5174`. PDFs stay on disk in `uploads/` (cleaned after parse). Book state lives in `data/books.json`.

## Android app (APK)

The mobile build is server-free: it uses the same UI but reads PDFs with
`pdf.js` in the device and stores books in `localStorage` — nothing leaves the
phone, no backend needed. It is wrapped with Capacitor.

```bash
npm install
npx cap copy android
cd android && ./gradlew assembleDebug
# APK → android/app/build/outputs/apk/debug/app-debug.apk
# A copy is also placed at ./DailyPage.apk
```

Install on a device: `adb install -r DailyPage.apk`, or copy the APK to the
phone and tap it (enable "install unknown apps").

### Mobile architecture

The mobile build is a true multi-screen app — not a long-scroll webpage. Bottom
tab navigation, stack push for detail screens, iOS-style transitions, hardware
back-button handling, haptics, and safe-area support.

```
public-mobile/
  index.html               shell with #screen-host root
  app.js                   bootstrap: navigator + tab bar + Capacitor plugins
  styles.css               full mobile design system (iOS curves, blur bar)
  vendor/                  bundled pdf.js
  src/
    state/store.js         single source of truth + pub/sub
    services/
      storage.js           localStorage
      pdf.js               pdf.js text extraction (Y-coord line reconstruction)
      extract.js           action scoring + selection
      util.js              shared helpers + haptics
    navigation/
      navigator.js         tab + stack manager, iOS push/pop, back handling
      tabbar.js            blur bottom tab bar
    components/
      header.js            iOS large-title header (collapses on scroll)
      cards.js             reusable book / action card markup
      toast.js             above-tabbar toast
    services/
      sfx.js               Web Audio synth SFX (no asset files)
      voice.js             Web Speech API + theme tagger
      seed.js              5 starter books with hand-curated actions
    screens/
      today.js             daily action hero + regen/skip + theme chips
      library.js           list of books
      bookDetail.js        pushed full-screen detail
      add.js               PDF upload
      stats.js             progress ring + stats grid
      profile.js           voice routine + sound toggle + about
```

Tabs: **Today · Library · Add · Stats · Profile**. Library push-navigates to
Book Detail (slide-in + parallax + dim, tab bar tucks away). Hardware back
pops the stack or returns to Today.

The library is seeded on first launch with five starter books (Atomic Habits,
Deep Work, 48 Laws of Power, The Art of War, How to Win Friends), each with
five hand-curated actions tagged by theme (focus, discipline, social,
strategy, courage, habits).

The morning **voice routine** on Profile transcribes a few seconds about your
day, extracts themes from the transcript, and re-ranks the action pool so
Today's pick matches what you're actually doing. The pick **carries over**
if you didn't mark it tried; **Regen** picks another, **Skip** parks it for
later.

Synthesised **sound effects** play on tab switch, stack push, mark-tried,
success and error — Web Audio API, no asset files. Toggle in Profile.

Capacitor plugins: `@capacitor/app` (back button), `@capacitor/haptics`,
`@capacitor/keyboard`, `@capacitor/status-bar`, `@capacitor/splash-screen`.

See `docs/SOUND_DESIGN.md` and `docs/EXTRACTION.md` for the rationale.

## Stack

- Node + Express
- `pdf-parse` for text extraction
- Heuristic sentence scoring for action picks (action verbs, "you can…", time markers)
- Vanilla HTML/CSS/JS — no build step
- Fraunces + Inter + JetBrains Mono, paper-reading-room palette

## API

| Method | Path                                          | What                      |
|--------|-----------------------------------------------|---------------------------|
| GET    | `/api/books`                                  | All books                 |
| POST   | `/api/books`                                  | Upload PDF + extract      |
| GET    | `/api/books/:id`                              | One book                  |
| DELETE | `/api/books/:id`                              | Remove                    |
| POST   | `/api/books/:id/actions/:actionId/tried`      | Mark tried (body `{undo}` to undo) |
| GET    | `/api/today`                                  | Today's pick (day-of-year rotation) |
| GET    | `/api/stats`                                  | Aggregate counters        |
