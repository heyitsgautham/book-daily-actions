// Curated starter library — 5 books, 5 actions each, theme-tagged.
// Seeded into localStorage on first launch when library is empty.
// Themes: focus | discipline | social | strategy | habits | courage

export const STARTER_BOOKS = [
  {
    title: 'Atomic Habits',
    author: 'James Clear',
    pages: 320,
    seedKey: 'atomic-habits',
    actions: [
      { text: 'Make the habit you want obvious by placing the cue in your line of sight before you need it.', themes: ['habits', 'discipline'] },
      { text: 'Shrink the next behaviour you’re avoiding to two minutes — start, then let momentum carry you.', themes: ['habits', 'focus'] },
      { text: 'Stack a new habit onto an existing one: after [current routine], I will [new habit].', themes: ['habits', 'discipline'] },
      { text: 'Track one habit on paper today; the act of measuring quietly nudges the behaviour upward.', themes: ['habits', 'discipline'] },
      { text: 'Design your environment so the bad habit is harder by even one step — distance kills temptation.', themes: ['habits', 'discipline'] },
    ],
  },
  {
    title: 'Deep Work',
    author: 'Cal Newport',
    pages: 304,
    seedKey: 'deep-work',
    actions: [
      { text: 'Schedule a 90-minute block of phone-free, tab-free work on the single hardest task today.', themes: ['focus', 'discipline'] },
      { text: 'Decide in advance the exact stopping time for shallow work — protect the rest as deep.', themes: ['focus', 'strategy'] },
      { text: 'Quit one social platform for a day and notice what attention returns to you.', themes: ['focus', 'discipline'] },
      { text: 'Plan tomorrow in 15-minute blocks tonight — uncertainty about what to do is what kills depth.', themes: ['focus', 'habits'] },
      { text: 'Embrace boredom: when you reach for the phone in a queue, leave it in your pocket.', themes: ['focus', 'discipline'] },
    ],
  },
  {
    title: 'The 48 Laws of Power',
    author: 'Robert Greene',
    pages: 452,
    seedKey: 'forty-eight-laws',
    actions: [
      { text: 'Speak less than the other person in your next meeting — silence widens others; talk shrinks you.', themes: ['strategy', 'social'] },
      { text: 'Never outshine the person above you today — let them feel smarter, even when you’re right.', themes: ['strategy', 'social'] },
      { text: 'Before reacting to bad news, wait a full hour; emotion plus action equals regret.', themes: ['strategy', 'discipline'] },
      { text: 'Identify the one person whose unpredictability is costing you energy and stop predicting them — observe.', themes: ['strategy', 'courage'] },
      { text: 'Plan three moves ahead for one decision today — chess, not checkers.', themes: ['strategy'] },
    ],
  },
  {
    title: 'The Art of War',
    author: 'Sun Tzu',
    pages: 168,
    seedKey: 'art-of-war',
    actions: [
      { text: 'Pick your battle today — what one fight is worth your full attention, and what two will you let go?', themes: ['strategy', 'courage'] },
      { text: 'Win first, then go to war: do not enter a difficult conversation until you have a clear outcome in mind.', themes: ['strategy', 'social'] },
      { text: 'Know yourself today — write down one weakness you keep pretending isn’t there.', themes: ['strategy', 'courage'] },
      { text: 'Move when ready, not when prompted; postpone one reactive task and ship the proactive one.', themes: ['strategy', 'focus'] },
      { text: 'The supreme art is to subdue without fighting — find an ally for the hardest thing on your list.', themes: ['strategy', 'social'] },
    ],
  },
  {
    title: 'How to Win Friends and Influence People',
    author: 'Dale Carnegie',
    pages: 288,
    seedKey: 'how-to-win-friends',
    actions: [
      { text: 'Use one person’s name three times in conversation today — naturally, warmly.', themes: ['social', 'habits'] },
      { text: 'Ask someone about themselves and listen for two full minutes before saying anything about you.', themes: ['social'] },
      { text: 'Give one specific, honest compliment today — not the vague kind, the noticed-it kind.', themes: ['social', 'courage'] },
      { text: 'When you disagree, start with “you’re right about…” and find the truthful part first.', themes: ['social', 'strategy'] },
      { text: 'Admit one mistake before anyone calls you on it; it disarms criticism and earns trust.', themes: ['social', 'courage'] },
    ],
  },
];
