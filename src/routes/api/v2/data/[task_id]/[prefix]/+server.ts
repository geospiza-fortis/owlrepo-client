import { getUpload } from "#lib/server/uploads.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ params, fetch }) => {
  let resp: Response;
  try {
    resp = await getUpload(params.task_id, params.prefix, fetch);
  } catch (err) {
    console.error(`could not load upload ${params.task_id}`, err);
    return Response.json({ error: "GCS is unavailable" }, { status: 502 });
  }
  if (!resp.ok) {
    return Response.json(
      { error: `GCS returned ${resp.status}` },
      { status: resp.status },
    );
  }
  return Response.json(await resp.json(), { status: resp.status });
};
