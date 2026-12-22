import { json } from "@sveltejs/kit";
import { getPage } from "$lib/server/pages.js";
import { respond } from "$lib/server/respond.js";
import type { RequestHandler } from "./$types";

// The data that a page shows, which is much smaller than the exports
export const GET: RequestHandler = async ({ params, request }) => {
  let entry: Awaited<ReturnType<typeof getPage>>;
  try {
    entry = await getPage(params.page);
  } catch (err) {
    console.error(`could not load the data for ${params.page}`, err);
    return json({ error: "The data is unavailable" }, { status: 502 });
  }
  if (!entry) return json({ error: "No such page" }, { status: 404 });
  return respond(request, entry);
};
