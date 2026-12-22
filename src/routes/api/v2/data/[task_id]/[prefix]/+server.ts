import { json } from "@sveltejs/kit";
import { PROJECT_ID } from "$env/static/private";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ params, fetch }) => {
  const { task_id, prefix } = params;
  const url = `https://storage.googleapis.com/${PROJECT_ID}/v1/uploads/${task_id}/${prefix}`;
  const resp = await fetch(url);
  if (!resp.ok) {
    return json(
      { error: `GCS returned ${resp.status}` },
      { status: resp.status },
    );
  }
  return json(await resp.json(), { status: resp.status });
};
