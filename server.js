import path from 'node:path';
import { createApp } from './src/app.js';
import { createBookStore } from './src/bookStore.js';

const ROOT = import.meta.dirname;
const PORT = 5174;

const app = createApp({
  store: createBookStore(path.join(ROOT, 'data', 'books.json')),
  uploadDir: path.join(ROOT, 'uploads'),
  staticDir: path.join(ROOT, 'public'),
});

app.listen(PORT, () => {
  const line = `  ║   http://localhost:${PORT}   ║`;
  const bar = '  ' + '═'.repeat(line.length - 2);
  console.log(bar);
  console.log(line);
  console.log(bar);
  console.log('  DailyPage server up. POST a PDF to /api/books');
});
