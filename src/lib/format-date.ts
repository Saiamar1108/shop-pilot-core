// Dates arrive from the API as ISO strings. Shows them in the format the owner
// picked in Settings, which __root.tsx applies to toLocaleDateString().
export function formatDate(value: string | null | undefined, fallback = "—") {
  if (!value) return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? fallback : date.toLocaleDateString();
}
