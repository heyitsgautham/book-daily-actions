// Text helpers for the web client.

// "1 page", "3 pages". Pass the plural form when it is not singular + "s".
export function plural(n, singular, pluralForm = `${singular}s`) {
  return `${n} ${n === 1 ? singular : pluralForm}`;
}
