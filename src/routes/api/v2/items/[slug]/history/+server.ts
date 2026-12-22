import { json } from "@sveltejs/kit";
import { getCounts } from "$lib/server/listings.js";
import { getHistory } from "$lib/server/pages.js";
import { respond, toEntry } from "$lib/server/respond.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ params, request }) => {
  let history: Awaited<ReturnType<typeof getHistory>>;
  let counts: Awaited<ReturnType<typeof getCounts>>;
  try {
    history = await getHistory(params.slug);
    counts = await getCounts();
  } catch (err) {
    console.error(`could not load the history of ${params.slug}`, err);
    return json({ error: "The data is unavailable" }, { status: 502 });
  }
  if (!history.length) return json({ error: "No such item" }, { status: 404 });
  return respond(request, await toEntry(history, counts.source));
};
