// PDF text extraction via bundled pdf.js, with Y-coordinate line reconstruction
import * as pdfjs from '../../vendor/pdf.min.mjs';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('../../vendor/pdf.worker.min.mjs', import.meta.url).href;

export async function readPdfText(file) {
  const buf = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
  let text = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    let lastY = null;
    for (const item of content.items) {
      if (!item.str) continue;
      const y = item.transform ? item.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) text += '\n';
      else if (text && !/\s$/.test(text)) text += ' ';
      text += item.str;
      lastY = y;
    }
    text += '\n\n';
  }
  return { text, numpages: pdf.numPages };
}
