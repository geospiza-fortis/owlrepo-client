/**
 * Marks a response that the service worker must not save for offline use.
 * "no-store" does not tell it that: SvelteKit also sends that with the data of
 * pages, and these should open offline.
 */
export const TEMPORARY_HEADER = "x-temporary";
