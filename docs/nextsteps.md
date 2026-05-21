# DailyPage — Next Steps

Ideas to make DailyPage feel less like a tool and more like a quiet daily ally.
Filtered for **personal quality-of-life impact**, not feature breadth.
Each item: what it is · why it matters · effort (S/M/L).

---

## Tier 1 — Highest QoL leverage, low effort

These four close obvious gaps between "the app exists" and "the app shows up in my life."

### 1. Morning notification at a fixed time · S
A single local notification at the user-chosen morning time (default 7:00 AM): *"Today's page is ready."* Tap → opens straight to Today, plan auto-generates if not done.
**Why it matters:** Right now you have to remember to open it. The whole point of "daily" is that *it* remembers, not you. Capacitor has `@capacitor/local-notifications` — no backend needed.

### 2. Evening reflection (60 seconds) · S
A second notification at user-chosen evening time (default 9:00 PM): *"Which one stuck?"* Opens a one-tap screen showing today's 5 actions; tap the one that landed, optionally voice/type one sentence. Saved to a `reflections:v1` log.
**Why it matters:** Closes the loop. Reading without reflection is consumption. One sentence per day = a personal log of what books actually *changed* for you. Builds the journal Stoic and Day One charge for, free, grounded in your own library.

### 3. Streak with grace days · S
Show a small "12 day streak" chip on Today. Allow 1 missed day per 7 without breaking the streak. Show grace as a subtle dot indicator.
**Why it matters:** Streaks drive return without the cruelty of Duolingo-style anxiety. Grace days prevent the "I broke it, why bother" spiral.

### 4. Carry-forward visibility · S
Actions you marked **postpone** already return tomorrow. Tag them visibly: a small "from yesterday" pill above the action.
**Why it matters:** Right now the postpone behavior is invisible — you can't tell which actions are returning vs new. The pill gives postponement weight: it's a promise you made, not a quiet shuffle.

---

## Tier 2 — Adds real depth

### 5. Skip-with-reason → better picks over time · M
When you tap skip, optional one-tap reason chips: *boring · already do · wrong day · not feeling it.* Stored in `skips:v1`. Future plan generation lightly down-weights passages with similar reason patterns.
**Why it matters:** Right now skip is a black hole. With reasons, the app learns your taste passively — no rating UI, no settings, just the act of skipping carries signal. After a few weeks the picks should feel meaningfully more "you."

### 6. Mood tag on routine · S
Above the voice mic, four pill buttons: *focused · tired · anxious · open.* Tap one before dictating (or instead of dictating). Mood becomes a retrieval hint to Gemini.
**Why it matters:** Most days you don't have a "routine" to describe — you have a vibe. Mood pills lower the friction floor on bad-vibe mornings to one tap. Bias the prompt with `tired → favor short / restorative passages`.

### 7. Random passage button · S
A small icon in the header: *"surprise me with anything from your shelf."* Pulls a random passage from a random book, no plan context, just a quote on a card.
**Why it matters:** Some mornings you don't want guidance — you want to be reminded *why* you have a library. Pure serendipity, no action attached. Felt like flipping open a book at random.

### 8. Read-aloud TTS for commute · M
Tap a small headphones icon → today's 5 actions read aloud via on-device TTS (Android has it free). Optionally include the source quote.
**Why it matters:** Hands-free during walks/commutes. The actions are already short; this is just unlocking the listening modality.

### 9. Action → habit promotion · M
If you mark the same generated action "done" 3+ separate days, promote it to a small **Habits** strip at the top of Today (always visible, separate from the daily 5). Tap to mark done.
**Why it matters:** Right now everything resets daily. But some actions ("write for 25 min", "morning sunlight") *should* persist because they're working. Surfaces what's actually compounding without making you build a habit tracker.

---

## Tier 3 — Worth doing once Tier 1 lands

### 10. Watch/lock-screen widget · M
A small widget: today's first undone action + book name. One tap opens that card.
**Why it matters:** Most daily-action apps die because they require opening. A widget meets you where your eyes already are. Android adaptive widget for now, watchOS later if you ever ship iOS.

### 11. Kindle highlights import · M
Paste a Kindle .csv (or share via Android share-sheet from the Kindle app's "export highlights" flow). Plan generation can pull from highlights too, weighted higher than book body since you already marked them important.
**Why it matters:** Sidesteps the friction of indexing whole PDFs. Highlights are already your edited "best of." Faster onboarding, higher signal.

### 12. Monthly retrospective · M
First of each month: Gemini summarizes last 30 days of done actions + reflections. *"This month you focused on energy. You said yes to morning sunlight 12 times. Top book: Why We Sleep."* Saved as a card to scroll back through.
**Why it matters:** Closes the seasonal loop. Most knowledge work is invisible; this surfaces your trajectory in your own words. Could become the single most-loved feature.

### 13. Weekly digest (Sunday evening) · M
*"This week you completed 23/35 actions. 4 were repeats from the prior week (forming a habit?). One book dominated: Deep Work."* Optional share image.
**Why it matters:** Same logic as monthly but tighter cadence — a Sunday-evening compass check.

### 14. Action → friend share · S
Each action card gets a small share button: copy text or share via Android share-sheet. Useful for "this is going on my fridge" or texting a friend.
**Why it matters:** Sometimes the action is too good to keep to yourself.

### 15. Backup + restore · M
Export-everything button in Profile → JSON file (books index, plan history, reflections, settings). Import on a new phone.
**Why it matters:** The longer you use the app the more painful losing it gets. Removes the "what if my phone dies" hesitation.

---

## Tier 4 — Architectural / risky

### 16. Search the library · M
A search box: ask any question, get 1-3 paragraph answer grounded in your books with page citations. Basically chat-with-your-library.
**Why it matters:** You've already indexed everything; the retrieval pipeline is built. This unlocks a whole second use mode beyond daily actions. Risk: it becomes the *main* interaction and dilutes the daily ritual focus.

### 17. Audiobook chapter ingest · L
Paste an audiobook chapter outline → generate daily actions from chapter titles + AI-filled-in content. Skips the PDF requirement.
**Why it matters:** A big chunk of your reading is audio. Right now audiobook content is locked out. Quality will be lower than from-the-book passages but breadth gain is large.

### 18. Cross-book "passages agree/disagree" · L
After marking an action done, show one related passage from a *different* book. *"Atomic Habits agrees with this Deep Work principle:" + quote.*
**Why it matters:** The app's deepest unique angle — you have a personal library, the system can show you how ideas weave across it. Nobody else can do this because nobody else owns your library.

### 19. Social / shared library mode · L
Invite a friend who also uses the app. See each other's daily action (opt-in, one per day). Comment.
**Why it matters:** Reading is private. Doing what you read is lonely. One trusted reader can change everything. Massive scope creep risk though — needs auth, sync, moderation.

---

## What NOT to build (resist)

- **Web app version.** Daily ritual is mobile. Stay focused.
- **Gamification badges / XP.** Cheapens the editorial tone. Streak with grace is enough.
- **AI chatbot persona.** The app's strength is restraint. A chatty character breaks it.
- **Social feed.** See above. Single trusted-friend share is the line.
- **"Pro" tier paywall** before product feels essential. Make it essential first; pricing comes later.

---

## Recommended sequencing

If you do one thing next: **#1 morning notification** — turns the app from "I should open this" into "the app reminds me," which is the difference between trying-to-use-it and actually-using-it.

If you do three things: **1 → 2 → 3** (notification + reflection + streak). Together they create the morning-evening ritual the app has always implied but never enforced. That's where the QoL compound starts.
