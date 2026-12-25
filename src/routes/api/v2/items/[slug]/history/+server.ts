import { loadListings } from "#lib/server/listings.js";
import { getHistory } from "#lib/server/pages.js";
import { respond, toEntry } from "#lib/server/respond.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ params, request }) => {
  let history: Awaited<ReturnType<typeof getHistory>>;
  let counts: Awaited<ReturnType<typeof loadListings>>;
  try {
    history = await getHistory(params.slug);
    counts = await loadListings();
  } catch (err) {
    console.error(`could not load the history of ${params.slug}`, err);
    return Response.json({ error: "The data is unavailable" }, { status: 502 });
  }
  if (!history.length)
    return Response.json({ error: "No such item" }, { status: 404 });
  return respond(request, await toEntry(history, counts.source));
};
