import { answerWith } from "#lib/server/api.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = (event) =>
  answerWith(
    "get_price_history",
    { ...Object.fromEntries(event.url.searchParams), slug: event.params.slug },
    event,
    "search_item_listing",
  );
