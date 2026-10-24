// PDF text extraction via bundled pdf.js, with Y-coordinate line reconstruction.
// Exports per-page text so chunking can preserve page numbers.
import * as pdfjs from '../../vendor/pdf.min.mjs';

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  '../../vendor/pdf.worker.min.mjs',
  import.meta.url,
).href;

export async function readPdfPages(file, onProgress) {
  const buf = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false })
    .promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    let pageText = '';
    let lastY = null;
    for (const item of content.items) {
      if (!item.str) continue;
      const y = item.transform ? item.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) pageText += '\n';
      else if (pageText && !/\s$/.test(pageText)) pageText += ' ';
      pageText += item.str;
      lastY = y;
    }
    pages.push({ page: i, text: pageText });
    if (onProgress) onProgress({ page: i, total: pdf.numPages });
  }
  return { pages, numpages: pdf.numPages };
}

// Heuristic title guess kept here for the add flow (was previously in extract.js).
export function guessTitle(filename, sample) {
  const fromName = (filename || '')
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  if (fromName.length >= 3) return fromName;
  const firstLine =
    (sample || '')
      .split('\n')
      .map((s) => s.trim())
      .find(Boolean) || 'Untitled';
  return firstLine.slice(0, 80);
}
