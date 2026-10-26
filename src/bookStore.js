// JSON file persistence for the shelf. The whole list is read and written on
// every request, which suits a single-user server with a handful of books.

import fs from 'node:fs';
import path from 'node:path';

// Thrown when books.json exists but does not hold a JSON array. The store
// refuses to treat that as an empty shelf, because the next save would then
// overwrite every book in the file.
export class ShelfReadError extends Error {
  /**
   * @param {string} file
   * @param {unknown} [cause]
   */
  constructor(file, cause) {
    super(`${path.basename(file)} is not a valid JSON array. Fix or move it, then retry.`, {
      cause,
    });
    this.name = 'ShelfReadError';
    this.status = 503;
    this.file = file;
  }
}

/**
 * @param {string} file
 * @returns {import('./types.js').BookStore}
 */
export function createBookStore(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!fs.existsSync(file)) fs.writeFileSync(file, '[]');

  return {
    file,

    load() {
      let books;
      try {
        books = JSON.parse(fs.readFileSync(file, 'utf-8'));
      } catch (err) {
        if (/** @type {NodeJS.ErrnoException} */ (err).code === 'ENOENT') return [];
        throw new ShelfReadError(file, err);
      }
      if (!Array.isArray(books)) throw new ShelfReadError(file);
      return books;
    },

    // Write to a sibling temp file and rename it over the original, so a crash
    // mid-write leaves the previous shelf intact instead of a truncated file.
    save(books) {
      const tmp = `${file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(books, null, 2));
      fs.renameSync(tmp, file);
    },
  };
}
