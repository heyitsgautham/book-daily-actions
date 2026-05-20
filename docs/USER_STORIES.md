# DailyPage — user stories

E2E test surface. Each story = one verifiable flow on the APK.

Format: `US-N | <persona> | given … | when … | then …`

## A. First-launch onboarding

- **US-1** | New user | given a fresh install (no `dailypage:onboarded:v1`) | when the app opens | then the onboarding overlay covers the tab bar and step-1 (welcome) is shown.
- **US-2** | New user | given welcome screen | when tapping **Get started** | then step-2 (key) appears with an empty password input.
- **US-3** | New user | given key step | when typing an invalid value (e.g. `nope`) and tapping **Continue** | then an `err` toast appears and step stays on 2.
- **US-4** | New user | given key step | when typing a valid `AIza…` key and tapping **Continue** | then the key persists to localStorage and step-3 (pick) loads.
- **US-5** | New user | given key step | when tapping **Skip** | then step-3 loads without saving any key.
- **US-6** | New user | given pick step | when it first renders | then the manifest loads and **Atomic Habits** + **Art of War** are preselected.
- **US-7** | New user | given pick step | when tapping a row | then its check toggles and the install-button label updates the count.
- **US-8** | New user | given pick step | when tapping **Select all** then **Clear all** | then all rows toggle on, then off; button label flips accordingly.
- **US-9** | New user | given ≥1 row selected | when tapping **Install (N) →** | then each seed writes to IndexedDB, success SFX plays, and step-4 (done) appears.
- **US-10** | New user | given pick step | when tapping **Add my own PDF →** | then the overlay closes and the **Add** tab is the active screen.
- **US-11** | New user | given done step | when tapping **Open today** | then the overlay leaves and the **Today** tab is active.
- **US-12** | Returning user | given `dailypage:onboarded:v1` set | when the app opens | then no overlay appears and Today loads directly.

## B. Today (plan generation + actions)

- **US-13** | User with **no books** | when Today renders | then an empty-state with **Add a book** CTA appears that routes to Add.
- **US-14** | User with books but **no API key** | when Today renders | then a **Set your Gemini key** empty-state appears that routes to Profile.
- **US-15** | User with books + key + **no plan** | when Today renders | then the voice sheet auto-opens after ~240ms.
- **US-16** | User in voice sheet | when tapping the orb on a supported device | then state flips to "Listening…" and recognized text streams into the textarea.
- **US-17** | User in voice sheet | when typing routine text and tapping **Curate my 5 actions** | then sheet closes, "Curating your day…" loader shows, and 5 plan items render.
- **US-18** | User in voice sheet | when tapping **Surprise me instead** | then a plan generates without a routine transcript.
- **US-19** | User in voice sheet | when tapping **Skip for today** | then sheet closes and Today shows the dictate CTA without auto-reopening the sheet.
- **US-20** | User with plan | when tapping ✓ on a card | then card flips to `done`, success SFX plays, stats increment.
- **US-21** | User with plan | when tapping ✗ on a card | then card flips to `skipped`, skip SFX plays.
- **US-22** | User with plan | when tapping ↻ (postpone) on a card | then card flips to `postponed`, postpone SFX plays, toast "Postponed — back tomorrow." shows.
- **US-23** | User with plan | when tapping → (regen) on a card | then regen SFX plays, card shows regen state, and a new action replaces it.
- **US-24** | User with plan | when tapping **Re-dictate** chip | then the voice sheet reopens prefilled with no transcript.
- **US-25** | User with plan | when tapping **Surprise me** chip | then a fresh surprise plan generates.
- **US-26** | User with plan | when all 5 cards are non-pending | then footer copy switches to "Whole page done. Come back tomorrow."

## C. Library

- **US-27** | User with no books | when opening Library | then the "No books yet" empty-state appears with an **Add a book** CTA that routes to Add.
- **US-28** | User with books | when opening Library | then each book appears as a row with cover + title + author + chunk count.
- **US-29** | User with books | when tapping a row | then a `bookDetail` screen pushes onto the navigator.

## D. Add a PDF

- **US-30** | User on Add tab | when no file picked | then the **Index this book** button is disabled.
- **US-31** | User on Add tab | when picking a PDF | then the dropzone shows filename + size and the button enables.
- **US-32** | User on Add tab with no API key | when tapping **Index this book** | then an err toast fires and Profile is opened.
- **US-33** | User on Add tab with key + file | when tapping **Index this book** | then progress bar fills through phases (read → chunk → embed → done), success SFX/toast fire, and the app routes to Today.
- **US-34** | User on Add tab | when indexing fails | then an err toast surfaces with the error message and the form remains usable.

## E. Book detail

- **US-35** | User on book detail | when the screen renders | then cover, title, author, page count, indexed-passage count, and added-date all show.
- **US-36** | User on book detail | when tapping **Remove from library** and confirming | then the book is deleted from IndexedDB and the nav pops back.
- **US-37** | User on book detail | when tapping **Remove from library** and cancelling | then nothing changes.

## F. Stats

- **US-38** | User with no completed actions | when opening Stats | then ring shows 0%, cells show counts, and the footer says "No stats yet — finish today's page to start the streak."
- **US-39** | User after some done/skipped actions | when opening Stats | then ring renders the done-ratio and counts match yesterday-rollup + today.

## G. Profile

- **US-40** | User on Profile | when the screen renders with a key set | then the masked key (`AIza••••••XXXX`) shows under the input.
- **US-41** | User on Profile | when tapping **Show** | then the input flips to text type and label becomes **Hide**.
- **US-42** | User on Profile | when pasting a valid key and tapping **Save key**/**Update key** | then success SFX/toast fire and the masked key updates.
- **US-43** | User on Profile | when pasting an invalid key and tapping save | then err toast fires, key is not changed.
- **US-44** | User on Profile | when tapping **Remove** and confirming | then the key is wiped and the remove button disappears.
- **US-45** | User on Profile | when toggling **Sound effects** | then `dailypage:sfx:v1` flips and tap SFX silences/unsilences.
- **US-46** | User on Profile | when tapping **System / Light / Dark** seg-buttons | then `data-theme` attr updates immediately, SFX plays, and the choice persists across reload.

## H. Navigation

- **US-47** | User on any tab | when tapping a tabbar button | then the active tab swaps with no lag and the bar's pill highlight moves.
- **US-48** | User on a pushed screen (e.g. bookDetail) | when pressing Android back | then nav pops one level; if at root, app exits.
- **US-49** | User on bookDetail | when pressing back from tabbar onto Library root | then tabbar shows again (it hides on Library while a child is pushed).

## I. Persistence & cross-flow

- **US-50** | User after force-stop + relaunch | when the app reopens | then theme, key, books, plan, sfx-pref, onboarded-flag all survive.
- **US-51** | User who completes onboarding then re-opens | when relaunching | then no overlay appears and the previously installed seed books are present in Library.

## J. Edge cases

- **US-52** | User with no mic permission | when tapping the orb | then state shows "Voice error — try typing" instead of hanging.
- **US-53** | User offline | when tapping **Curate** | then the Gemini call fails gracefully with an err toast (no crash).
- **US-54** | User trying to install same seed twice | when re-running onboarding (manual flag clear) | then `addSeedBook` short-circuits, no duplicate book row appears.
