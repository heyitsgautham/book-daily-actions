// The package entry point runs a debug harness when it has no parent module,
// which is always the case under ESM, so import the library file directly.
import pdfParse from 'pdf-parse/lib/pdf-parse.js';

// Returns { text, numpages, info } for a PDF held in memory.
//
// Node hands out small Buffers (under half of Buffer.poolSize) as slices of a
// shared pool, so their byteOffset is not 0. The pdf.js build inside pdf-parse
// reads the underlying ArrayBuffer from the start and sees unrelated bytes,
// failing with "bad XRef entry". Copying into a fresh Uint8Array avoids that.
export function parsePdfBuffer(buf) {
  return pdfParse(new Uint8Array(buf));
}
