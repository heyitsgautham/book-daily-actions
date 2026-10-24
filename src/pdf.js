// The package entry point runs a debug harness when it has no parent module,
// which is always the case under ESM, so import the library file directly.
import pdfParse from 'pdf-parse/lib/pdf-parse.js';

// Returns { text, numpages, info } for a PDF held in memory.
export function parsePdfBuffer(buf) {
  return pdfParse(buf);
}
