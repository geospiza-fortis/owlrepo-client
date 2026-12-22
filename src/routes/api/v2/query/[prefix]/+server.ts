import { json } from "@sveltejs/kit";
import { getQuery, isExport } from "$lib/server/queries.js";
import { respond } from "$lib/server/respond.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ params, request }) => {
  let result: Awaited<ReturnType<typeof getQuery>>;
  try {
    result = await getQuery(params.prefix);
  } catch (err) {
    console.error(`could not load ${params.prefix}`, err);
    return json({ error: "GCS is unavailable" }, { status: 502 });
  }
  if (!isExport(result)) {
    return json(
      { error: `GCS returned ${result.status}` },
      { status: result.status },
    );
  }
  return respond(request, result);
};
