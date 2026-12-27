import { runTool } from "#lib/server/tools.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ url }) => {
  const input = Object.fromEntries(url.searchParams);
  const { status, answer } = await runTool("search_items", input, url.origin);
  return Response.json(answer, { status });
};
