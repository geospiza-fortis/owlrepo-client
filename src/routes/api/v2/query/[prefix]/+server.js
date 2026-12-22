import { json } from "@sveltejs/kit";
import { getQuery } from "$lib/server/queries.js";
import { respond } from "$lib/server/respond.js";

export async function GET({ params, request }) {
  let result;
  try {
    result = await getQuery(params.prefix);
  } catch (err) {
    console.error(`could not load ${params.prefix}`, err);
    return json({ error: "GCS is unavailable" }, { status: 502 });
  }
  if (result.status !== 200) {
    return json(
      { error: `GCS returned ${result.status}` },
      { status: result.status },
    );
  }
  return respond(request, result);
}
