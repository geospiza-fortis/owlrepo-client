import { takeCall } from "#lib/server/tool.js";
import { runTool } from "#lib/server/tools.js";
import type { RequestHandler } from "./$types";

export const POST: RequestHandler = async ({ request, url }) => {
  if (!takeCall())
    return Response.json(
      { error: "Too many calls, try again in a minute" },
      { status: 429, headers: { "retry-after": "60" } },
    );
  const input = await request.json().catch(() => ({}));
  const caller = { client: "api" };
  const { status, answer } = await runTool(
    "run_sql",
    input,
    url.origin,
    caller,
  );
  return Response.json(answer, { status });
};
