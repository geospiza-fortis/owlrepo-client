import { error } from "@sveltejs/kit";
import { getListings } from "#lib/server/listings.js";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ params }) => {
  const { slug } = params;
  let listings: Awaited<ReturnType<typeof getListings>>;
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
      new Date(b.search_item_timestamp).getTime() -
      new Date(a.search_item_timestamp).getTime(),
  );

  return { slug, searchItemName: listings[0].search_item, listings };
};
