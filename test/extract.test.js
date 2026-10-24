import { describe, expect, it } from 'vitest';
import {
  ACTION_COUNT,
  cleanText,
  extractActions,
  guessTitle,
  scoreSentence,
  similar,
  splitSentences,
  toImperative,
} from '../src/extract.js';

// Synthetic prose written for these tests. Never paste real book text here.
const SAMPLE = [
  'The Quiet Workshop',
  '',
  'This short guide was written as a test fixture for the extractor.',
  'Write down three priorities each morning before you open your inbox.',
  'Walk for 20 minutes after lunch so the afternoon slump has less to grab.',
  'Schedule one hour of uninterrupted work tomorrow and protect it from meetings.',
  'Instead of checking messages all day, batch your replies into two short windows.',
  'Practice saying no to one small request this week and notice how it feels.',
  'Reduce the number of open browser tabs to five before starting any task.',
  'Many people believe that motivation arrives before action, but it rarely does.',
  'Is it possible that rest is the real secret to good output?',
].join('\n');

const TOP_FIVE = [
  'Write down three priorities each morning before you open your inbox.',
  'Schedule one hour of uninterrupted work tomorrow and protect it from meetings.',
  'Practice saying no to one small request this week and notice how it feels.',
  'Walk for 20 minutes after lunch so the afternoon slump has less to grab.',
  'Reduce the number of open browser tabs to five before starting any task.',
];

describe('cleanText', () => {
  it('joins words hyphenated across a line break', () => {
    expect(cleanText('produc-\ntivity matters')).toBe('productivity matters');
  });

  it('collapses runs of spaces and tabs', () => {
    expect(cleanText('a  \t b')).toBe('a b');
  });

  it('normalizes Windows newlines and squeezes blank lines', () => {
    expect(cleanText('one.\r\n\r\n\r\ntwo.')).toBe('one.\n\ntwo.');
  });

  it('terminates heading lines so they do not merge into the next sentence', () => {
    expect(cleanText('Chapter One\nThe day began.')).toBe('Chapter One. The day began.');
  });

  it('terminates a heading followed by a blank line and keeps the break', () => {
    expect(cleanText('Chapter One\n\nThe day began.')).toBe('Chapter One.\n\nThe day began.');
  });

  it('leaves a paragraph that already ends in punctuation alone', () => {
    expect(cleanText('It ended.\n\nThe day began.')).toBe('It ended.\n\nThe day began.');
  });
});

describe('splitSentences', () => {
  it('splits on terminal punctuation followed by a capital letter', () => {
    const text =
      'Start the timer before you sit down to work. Stop when the bell rings and stand up for a while!';
    expect(splitSentences(text)).toEqual([
      'Start the timer before you sit down to work.',
      'Stop when the bell rings and stand up for a while!',
    ]);
  });

  it('drops fragments of 30 characters or fewer and runs of 280 or more', () => {
    const long = `${'Very '.repeat(60)}long sentence.`;
    const text = `Too short. ${long} This one is comfortably long enough to keep.`;
    expect(splitSentences(text)).toEqual(['This one is comfortably long enough to keep.']);
  });

  it('does not split before a lowercase word', () => {
    const text = 'Use the e.g. form sparingly when you write long technical notes.';
    expect(splitSentences(text)).toHaveLength(1);
  });
});

describe('scoreSentence', () => {
  it('rewards a sentence that opens with an action verb', () => {
    expect(scoreSentence('Write it down.')).toBe(6);
  });

  it('adds two points per action phrase', () => {
    expect(scoreSentence('You can, and you should.')).toBe(4);
  });

  it('rewards time markers and durations', () => {
    expect(scoreSentence('Tonight, rest.')).toBe(3);
    expect(scoreSentence('Rest 10 minutes.')).toBe(2);
  });

  it('penalizes questions, anecdotes and figure references', () => {
    expect(scoreSentence('Why rest?')).toBe(-4);
    expect(scoreSentence('Rest with me.')).toBe(-1);
    expect(scoreSentence('As shown in figure 3.')).toBe(-6);
  });

  it('rewards sentences of a readable length', () => {
    const mid = 'A sentence with no cue words that runs past the sixty character mark.';
    expect(mid.length).toBeGreaterThan(60);
    expect(scoreSentence(mid)).toBe(2);
  });
});

describe('similar', () => {
  it('returns 0 when either side has no long words', () => {
    expect(similar('a b c', 'focus deeply today')).toBe(0);
  });

  it('measures overlap of long words against the shorter sentence', () => {
    expect(similar('focus deeply', 'focus deeply every morning')).toBe(1);
    expect(similar('focus deeply', 'focus rarely')).toBe(0.5);
  });

  it('ignores case', () => {
    expect(similar('FOCUS', 'focus')).toBe(1);
  });
});

describe('toImperative', () => {
  it('strips a leading conjunction and capitalizes', () => {
    expect(toImperative('and then walk outside.')).toBe('Then walk outside.');
    expect(toImperative('However, rest early.')).toBe('Rest early.');
  });

  it('adds a period when the sentence has no terminal punctuation', () => {
    expect(toImperative('drink water')).toBe('Drink water.');
  });

  it('keeps existing terminal punctuation', () => {
    expect(toImperative('Go now!')).toBe('Go now!');
  });
});

describe('extractActions', () => {
  it('returns the five highest-scoring action sentences in score order', () => {
    // Scores: write 13, schedule 11, practice 11, walk 10, reduce 8.
    // "Instead of..." scores 4, under the bar of 5, so it is left out.
    expect(extractActions(SAMPLE)).toEqual(TOP_FIVE);
  });

  it('skips a near-duplicate while better-scoring alternatives remain', () => {
    const withDuplicate = `${SAMPLE}\nWrite down three priorities each morning, before you open your inbox.`;
    expect(extractActions(withDuplicate)).toEqual(TOP_FIVE);
  });

  it('keeps a near-duplicate when nothing else is left to fill the five slots', () => {
    const text = [
      'Write your three priorities on paper before breakfast every single day.',
      'Write your three priorities on paper before breakfast, every single day.',
    ].join(' ');
    expect(extractActions(text)).toHaveLength(2);
  });

  it('does not glue a heading onto the first sentence of the next paragraph', () => {
    const text =
      'Morning Habits\n\nWrite down three priorities each morning before you open your inbox.';
    expect(extractActions(text)).toEqual([
      'Write down three priorities each morning before you open your inbox.',
    ]);
  });

  it('falls back to low-scoring sentences when too few actions exist', () => {
    const text =
      'The river runs past the old mill near the town. The bridge was rebuilt after the long winter.';
    expect(extractActions(text)).toEqual([
      'The river runs past the old mill near the town.',
      'The bridge was rebuilt after the long winter.',
    ]);
  });

  it('never returns more than the action count', () => {
    const many = Array.from(
      { length: 12 },
      (_, i) => `Write ${i + 1} distinct notebook entries about topic number ${i + 1} tonight.`,
    ).join(' ');
    expect(extractActions(many).length).toBeLessThanOrEqual(ACTION_COUNT);
  });

  it('returns an empty list for text with no usable sentences', () => {
    expect(extractActions('')).toEqual([]);
    expect(extractActions('Too short.')).toEqual([]);
  });
});

describe('guessTitle', () => {
  it('uses the first short line of text when there is one', () => {
    expect(guessTitle('ignored.pdf', 'The Quiet Workshop\n\nBody text follows here.')).toBe(
      'The Quiet Workshop',
    );
  });

  it('skips lines that look like dates or copyright years', () => {
    expect(guessTitle('ignored.pdf', 'Copyright 2021\n\nField Notes\n\nBody.')).toBe('Field Notes');
  });

  it('falls back to a cleaned file name', () => {
    expect(guessTitle('my_field-notes.PDF', '')).toBe('my field notes');
  });
});
