export function formatDate(value) {
  if (!value) return 'Any time';
  return new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}
