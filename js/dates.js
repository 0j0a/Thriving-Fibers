// Dates are stored as local calendar days (YYYY-MM-DD). Using toISOString()
// for this would give the UTC day, which is "yesterday" shortly after
// midnight in Europe.

export function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function localDateDaysAgo(days, from = new Date()) {
  const date = new Date(from);
  date.setDate(date.getDate() - days);
  return getLocalDateString(date);
}

export function getLastWornDate(item) {
  const dates = Array.isArray(item.worn_on) ? item.worn_on : [];
  return dates.slice().sort().at(-1) || '';
}

export function formatShortDate(value) {
  const date = value.length === 10 ? new Date(`${value}T00:00:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}
