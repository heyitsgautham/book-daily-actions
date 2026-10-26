// Reads the text of an uploaded PDF with Mozilla's pdf.js.
//
// The legacy build is the one pdf.js ships for Node. scripts/build-seeds.mjs
// uses the same package, so the server and the seed builder parse PDFs alike.
import { VerbosityLevel, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Options for every document the server opens. Uploads are untrusted, so
// pdf.js must not compile PostScript functions with new Function. Text
// extraction never needs it. Fonts are never drawn, so skip loading them,
// and keep pdf.js's console warnings about odd files out of the server log.
export const DOCUMENT_OPTIONS = Object.freeze({
  isEvalSupported: false,
  disableFontFace: true,
  useSystemFonts: false,
  verbosity: VerbosityLevel.ERRORS,
});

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

// One page's text, with a line break wherever the baseline moves. A run of
// items on the same baseline joins without a separator, because pdf.js
// already keeps the spaces between words inside each item's string.
/** @param {Awaited<ReturnType<import('pdfjs-dist').PDFPageProxy['getTextContent']>>} content */
function pageText(content) {
  let text = '';
  /** @type {number | undefined} */
  let lastY;
  for (const item of content.items) {
    if (!('str' in item)) continue;
    const y = item.transform[5];
    if (lastY === undefined || y === lastY) text += item.str;
    else text += '\n' + item.str;
    lastY = y;
  }
  return text;
}

/** @param {unknown} info */
function readInfo(info) {
  if (!info || typeof info !== 'object') return null;
  const { Title, Author } = /** @type {Record<string, unknown>} */ (info);
  return {
    Title: typeof Title === 'string' ? Title : undefined,
    Author: typeof Author === 'string' ? Author : undefined,
  };
}

// Returns { text, numpages, info } for a PDF held in memory. Pages are
// separated by a blank line.
//
// Node hands out small Buffers (under half of Buffer.poolSize) as slices of a
// shared pool, so their byteOffset is not 0, and pdf.js may also detach the
// array it is given. Copying into a fresh Uint8Array avoids both.
/**
 * @param {Buffer} buf
 * @returns {Promise<import('./types.js').ParsedPdf>}
 */
export async function parsePdfBuffer(buf) {
  const task = getDocument({ ...DOCUMENT_OPTIONS, data: new Uint8Array(buf) });
  try {
    const doc = await task.promise;
    const meta = await doc.getMetadata().catch(() => null);
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      pages.push(pageText(await page.getTextContent()));
      page.cleanup();
    }
    return { text: pages.join('\n\n'), numpages: doc.numPages, info: readInfo(meta?.info) };
  } catch (err) {
    throw new PdfReadError(err);
  } finally {
    await task.destroy();
  }
}
