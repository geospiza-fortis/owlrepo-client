/**
 * Convert a search_item string to a URL-safe snake_case slug.
 */
export function toSlug(searchItem: string): string {
  return searchItem
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .replace(/\s+/g, "_");
}
