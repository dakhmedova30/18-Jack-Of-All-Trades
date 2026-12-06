export function matchesSearch(query: string, ...values: (string | null | undefined)[]): boolean {
  const normalizedQuery = query.trim().toLowerCase();
  return values.join(' ').toLowerCase().includes(normalizedQuery);
}
