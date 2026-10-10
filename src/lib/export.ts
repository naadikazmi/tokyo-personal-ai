export function downloadText(filename: string, text: string, type = 'text/markdown') {
  if (typeof document === 'undefined') throw new Error('File export requires the desktop or web application.');
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const link = document.createElement('a'); link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
