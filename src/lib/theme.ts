/** The value of a variable from src/styles/tokens.css, for the charts. */
export function themeColor(name: string): string {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
}
