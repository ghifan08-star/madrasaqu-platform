// Chrome uses the document title as a suggestion for Save as PDF.
export function printDocument(...parts: (string | undefined)[]) {
  const title = document.title;
  document.title = parts.map(part => (part || '').replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '').slice(0, 48)).filter(Boolean).join('_').slice(0, 160);
  try {
    window.print();
  } finally {
    document.title = title;
  }
}
