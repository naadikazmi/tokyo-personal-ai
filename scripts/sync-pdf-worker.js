const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
fs.mkdirSync(path.join(root, 'public'), { recursive: true });
fs.copyFileSync(require.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs'), path.join(root, 'public', 'pdf.worker.mjs'));
