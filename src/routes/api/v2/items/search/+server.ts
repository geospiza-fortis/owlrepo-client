import { answerWith } from "#lib/server/api.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = (event) =>
  answerWith(
    "search_items",
    Object.fromEntries(event.url.searchParams),
    event,
    "search_item_index",
  );
