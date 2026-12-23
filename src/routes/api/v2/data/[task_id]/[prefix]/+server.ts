import { getUpload } from "#lib/server/uploads.js";
import { TEMPORARY_HEADER } from "#lib/temporary.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ params, fetch }) => {
  let upload: Awaited<ReturnType<typeof getUpload>>;
  try {
    upload = await getUpload(params.task_id, params.prefix, fetch);
  } catch (err) {
    console.error(`could not load upload ${params.task_id}`, err);
    return Response.json({ error: "GCS is unavailable" }, { status: 502 });
  }
  const { response, temporary } = upload;
  const headers: Record<string, string> = temporary
    ? { "cache-control": "no-store", [TEMPORARY_HEADER]: "1" }
    : {};
  if (!response.ok) {
    return Response.json(
      { error: `GCS returned ${response.status}` },
      { status: response.status, headers },
    );
  }
  return Response.json(await response.json(), {
    status: response.status,
    headers,
  });
};
