import { error } from "@sveltejs/kit";
import { getListings } from "$lib/server/listings.js";

export async function load({ params }) {
  const { slug } = params;
  let listings;
  try {
    listings = await getListings(slug);
  } catch (err) {
    console.error("could not load listings", err);
    error(502, "The price history is unavailable, please try again later");
  }

  if (listings.length === 0) {
    error(404, `No item found for "${slug}"`);
  }
  listings.sort(
    (a, b) =>
      new Date(b.search_item_timestamp) - new Date(a.search_item_timestamp),
  );

  return { slug, searchItemName: listings[0].search_item, listings };
}
