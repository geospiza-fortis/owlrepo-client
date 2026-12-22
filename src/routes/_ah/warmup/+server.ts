import { getListings } from "#lib/server/listings.js";
import { getPage } from "#lib/server/pages.js";
import type { RequestHandler } from "./$types";

// App Engine calls this before it sends visitors to a new instance
export const GET: RequestHandler = async () => {
  await Promise.allSettled([
    getListings(""),
    getPage("home"),
    getPage("summary"),
    getPage("charts"),
  ]);
  return new Response("ok");
};
