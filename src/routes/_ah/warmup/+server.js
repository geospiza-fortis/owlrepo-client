import { getListings } from "$lib/server/listings.js";
import { getQuery } from "$lib/server/queries.js";

// App Engine calls this before it sends visitors to a new instance
export async function GET() {
  await Promise.allSettled([
    getListings(""),
    getQuery("search_item_index"),
    getQuery("mllib_scrolls_category"),
  ]);
  return new Response("ok");
}
