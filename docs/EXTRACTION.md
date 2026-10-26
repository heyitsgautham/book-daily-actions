# How the web server picks actions

The web server turns an uploaded PDF into five actions with a heuristic sentence scorer in `src/extract.js`.
It uses no model, makes no network call, and gives the same output for the same text.
The two Android apps work differently, with retrieval and Gemini, as [ARCHITECTURE.md](ARCHITECTURE.md) describes.

## Pipeline

1. `parsePdfBuffer()` in `src/pdf.js` reads the text with Mozilla's pdf.js from `pdfjs-dist`, with a line break wherever the baseline moves and a blank line between pages.
2. `cleanText()` joins words hyphenated across line breaks, collapses spaces, and ends heading lines with a period so a heading never glues onto the next sentence.
3. `splitSentences()` splits on `.`, `!` or `?` followed by a capital letter or an opening quote, and keeps sentences of 31 to 279 characters.
4. `scoreSentence()` adds and subtracts points.
5. Sentences scoring 5 or more are sorted best first.
6. A candidate is skipped if it shares more than half of its words of five letters or more with a picked sentence, counted against whichever of the two has fewer.
7. If fewer than five survive, the overlap limit loosens to 60%, and then any unused sentence fills the rest.
8. `toImperative()` drops a leading "and", "but", "so" and similar, capitalizes the first letter and ends the sentence with a period.

## Scoring

| Signal | Points |
|---|---|
| First word is an action verb such as try, start, write, schedule, walk or limit (`ACTION_STARTERS`) | +6 |
| Each advice phrase such as "you should", "instead of", "the key is" (`ACTION_PHRASES`) | +2 |
| A time marker: today, tomorrow, this week, each morning, tonight | +3 |
| A count of minutes, hours, times or days | +2 |
| Length between 61 and 199 characters | +2 |
| A question mark | -4 |
| First person, such as "I", "my" or "me" | -1 |
| A reference out, such as "figure 3", "chapter 2" or "table 1" | -6 |

## Where it works and where it fails

Self-help, business and habit books phrase advice as instructions, "Try X", "You should Y", so the top scorers read like actions.
Fiction, history and academic writing rarely do, and the picks there are plausible sentences rather than things to do.
Scanned PDFs without a text layer yield no sentences, and the upload answers 422.
Two-column layouts can interleave lines from both columns, which the sentence splitter cannot undo.

## Tests

`test/extract.test.js` covers each scoring rule, the deduplication and backfill, and the heading fix.
`test/pdf.test.js` runs the whole path on PDFs built in memory by `test/helpers/makePdf.js`.
