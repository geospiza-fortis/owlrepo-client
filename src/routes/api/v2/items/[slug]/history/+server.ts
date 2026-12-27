import { runTool } from "#lib/server/tools.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ params, url }) => {
  const input = { ...Object.fromEntries(url.searchParams), slug: params.slug };
  const { status, answer } = await runTool(
    "get_price_history",
    input,
    url.origin,
  );
  return Response.json(answer, { status });
};
