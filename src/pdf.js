import { createRequire } from 'node:module';
// The package entry point runs a debug harness when it has no parent module,
// which is always the case under ESM, so import the library file directly.
import pdfParse from 'pdf-parse/lib/pdf-parse.js';

// pdf-parse runs its bundled pdf.js 1.10 inside this process, and require()
// hands back the same instance it uses. With isEvalSupported on, pdf.js may
// compile PostScript functions from an uploaded PDF with new Function. Text
// extraction never needs that, so turn it off rather than trust 2017's parser.
export const PDFJS = createRequire(import.meta.url)(
  'pdf-parse/lib/pdf.js/v1.10.100/build/pdf.js',
).PDFJS;
PDFJS.isEvalSupported = false;

// The upload had a PDF header but pdf.js could not read it: truncated,
// damaged or password-protected. That is a problem with the file, not the
// server, so the API answers 422.
export class PdfReadError extends Error {
  /** @param {unknown} cause */
  constructor(cause) {
    super('Could not read this PDF. It may be damaged or password-protected.', { cause });
    this.name = 'PdfReadError';
    this.status = 422;
  }
}

// Returns { text, numpages, info } for a PDF held in memory.
//
// Node hands out small Buffers (under half of Buffer.poolSize) as slices of a
// shared pool, so their byteOffset is not 0. The pdf.js build inside pdf-parse
// reads the underlying ArrayBuffer from the start and sees unrelated bytes,
// failing with "bad XRef entry". Copying into a fresh Uint8Array avoids that.
/**
 * @param {Buffer} buf
 * @returns {Promise<import('./types.js').ParsedPdf>}
 */
export async function parsePdfBuffer(buf) {
  try {
    return await pdfParse(new Uint8Array(buf));
  } catch (err) {
    throw new PdfReadError(err);
  }
}
