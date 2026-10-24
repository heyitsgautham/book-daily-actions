// JSON file persistence for the shelf. The whole list is read and written on
// every request, which suits a single-user server with a handful of books.

import fs from 'node:fs';
import path from 'node:path';

export function createBookStore(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!fs.existsSync(file)) fs.writeFileSync(file, '[]');

  return {
    file,

    load() {
      try {
        return JSON.parse(fs.readFileSync(file, 'utf-8'));
      } catch {
        return [];
      }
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
