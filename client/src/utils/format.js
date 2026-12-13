// Dates come from MySQL as text like "2026-11-16 08:30:00". Adding the T
// makes the browser treat it as local time instead of UTC
function toDate(value) {
  const text = String(value).replace(' ', 'T');
  return new Date(text.length === 10 ? `${text}T00:00` : text);
}

export function formatDate(value) {
  if (!value) return 'Any time';
  return toDate(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

// just the date, like "Nov 13, 2026"
export function formatDay(value) {
  return value ? toDate(value).toLocaleDateString([], { dateStyle: 'medium' }) : '';
}
