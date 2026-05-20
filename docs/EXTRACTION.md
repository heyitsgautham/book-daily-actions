# How DailyPage Picks 5 Actions from a Book

Reference doc. Survives context compaction.

## Short answer

**Not a RAG model. Not an LLM. Pure heuristic scoring.** Runs 100% on-device in the WebView. No API calls. No embeddings.

The trade-off: it's fast, free, and offline — but it's dumb compared to a real LLM. It picks plausible-looking *imperative* sentences from the PDF; it does not "understand" the book.

If we ever wire an LLM, the recommendation is hybrid: heuristic picks the candidate pool (≤30 sentences), LLM rewrites them into clean action verbs. That keeps inference cheap and avoids sending the whole PDF over the wire.

## Pipeline (file: `public-mobile/src/services/extract.js`)

1. **PDF → raw text** via `pdf.js` (vendor/), Y-coordinate aware so columns and line breaks survive (`services/pdf.js`).
2. **`cleanText(t)`** — strip hyphen-newlines, collapse whitespace, glue broken sentences across paragraph breaks.
3. **`splitSentences(text)`** — split on `. ! ?` followed by a capital. Keep sentences 30–280 chars (too short = junk, too long = paragraphs).
4. **`scoreSentence(s)`** — additive heuristic:
   - **+6** if first word ∈ `ACTION_STARTERS` (try, do, start, write, focus, …)
   - **+2** per match in `ACTION_PHRASES` (you can, you should, instead of, the key is, …)
   - **+3** for time markers (today, tomorrow, this week, each morning, tonight)
   - **+2** for `N minutes / hours / times / days`
   - **+2** for 60–200 char "goldilocks" length
   - **−4** if question mark (questions ≠ instructions)
   - **−1** for first-person voice (`I`, `my`, `me`)
   - **−6** if mentions figure/chapter/appendix/table (refers out, not actionable)
5. **Filter** by score ≥ 5, sort descending.
6. **Dedup** via Jaccard overlap on words >4 chars. Skip a candidate if >50% overlap with already-picked.
7. **Backfill** if <5 picked: relax dedup to 60% then to "any unused sentence" so we never return 0.
8. **`toImperative(s)`** — strip leading "and / but / so / then…", capitalize, ensure trailing period.

Result: 5 strings stored in `book.actions[].text`.

## Why heuristics work "well enough"

Self-help / business / habits books (the target genre) repeat imperative phrasing constantly: "Try X.", "You should Y.", "The key is to Z." The heuristic latches onto this style. On *Atomic Habits, Deep Work, 48 Laws of Power*, the picks look respectable. On fiction or academic books, the picks degrade — but those aren't the target.

## Daily rotation, carryover, skip, regen

State module: `public-mobile/src/state/store.js`.

| Capability | Old (pre-#19) | New |
|---|---|---|
| Pick today's action | day-of-year % pool size | day-of-year % pool, **filtered by routine themes** |
| Carry over unfinished | ❌ | ✅ `carryoverState` in localStorage — if yesterday's pick wasn't marked tried, it stays as today's pick |
| Skip today | ❌ | ✅ `skipToday()` marks today's pick "skipped", advances rotation |
| Regen today | ❌ | ✅ `regenerateToday()` re-picks from pool, excluding skipped + already-tried-today |
| Theme-curated | ❌ | ✅ each action tagged with themes (focus, discipline, social, strategy, habits, courage). Today's voice-routine selects themes. |

### Carryover logic

```
on app open / getToday():
  let key = today's date string
  let st = JSON.parse(localStorage['dailypage:today:v1']) ?? {}
  if st.date === key && st.actionRef:
    return that action  // still showing same pick across reloads
  if st.date < key and st.actionRef and not action.triedYesterday:
    // unfinished from yesterday — carry over
    return that action (same ref, new date)
  else:
    // fresh pick using day-of-year rotation, filtered by routine themes
    pick = chooseFromPool(themes)
    persist {date: key, actionRef: pick.ref}
    return pick
```

### Skip / regen / undo

- `skipToday()` adds `{date, actionRef}` to a `skipped` array, then picks next; persisted.
- `regenerateToday()` excludes the current ref, picks a new one, replaces persisted ref.
- All emit `subscribe()` so the Today screen re-renders.

## Voice routine curation (item #6)

File: `public-mobile/src/services/voice.js` + `screens/profile.js`.

1. User taps "Set my day" on Profile (or Today empty state).
2. **Web Speech API** (`webkitSpeechRecognition`) records — language auto, interim results shown.
3. On stop, the transcript runs through `extractThemes(text)`:
   - keyword bag per theme:
     - **focus**: deep, focus, code, write, study, ship, build, design, concentrate, flow
     - **discipline**: gym, run, workout, diet, sleep, early, schedule, stop, quit, habit
     - **social**: meet, lunch, call, team, client, friend, network, talk, present, pitch
     - **strategy**: plan, decide, negotiate, deal, money, invest, hire, review, decision
     - **courage**: scared, nervous, anxious, hard, difficult, confront, fight, ask, risky
     - **habits**: morning, evening, routine, daily, today, tomorrow, commute, before
   - score per theme, pick top 2.
4. Persisted as `dailypage:routine:v1` `{date, themes: ['focus','discipline'], transcript}`.
5. `getToday()` filters action pool by theme intersection. If none match, falls back to full pool.

Native voice support note: Web Speech API works in Chrome and in the Android WebView when the host app supplies permission. We declare `RECORD_AUDIO` in `AndroidManifest.xml`.

## File map for this feature

```
public-mobile/src/
  services/
    extract.js     # heuristic scoring (above)
    voice.js       # Web Speech API + theme tagging
    seed.js        # 5 starter books with curated actions + theme tags
  state/
    store.js       # adds today-state, carryover, skip, regen, routine
  screens/
    today.js       # adds skip/regen UI
    profile.js     # voice mode + sound toggle + settings
```
