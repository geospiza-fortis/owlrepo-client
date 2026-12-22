import { getListings } from "$lib/server/listings.js";
import { getPage } from "$lib/server/pages.js";

// App Engine calls this before it sends visitors to a new instance
export async function GET() {
  await Promise.allSettled([
    getListings(""),
    getPage("home"),
    getPage("summary"),
    getPage("charts"),
  ]);
  return new Response("ok");
}
