// The server sends times as MySQL text, e.g. "2026-11-16 08:30:00" or "2026-11-16".
// Read them as local time (adding the "T" stops browsers reading them as UTC).
function toDate(value) {
  const text = String(value).replace(' ', 'T');
  return new Date(text.length === 10 ? `${text}T00:00` : text);
}

export function formatDate(value) {
  if (!value) return 'Any time';
  return toDate(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

// Dates without a time (e.g. "Nov 13, 2026")
export function formatDay(value) {
  return value ? toDate(value).toLocaleDateString([], { dateStyle: 'medium' }) : '';
}
