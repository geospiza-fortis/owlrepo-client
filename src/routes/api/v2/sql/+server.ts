import { answerWith } from "#lib/server/api.js";
import { takeCall } from "#lib/server/tool.js";
import type { RequestHandler } from "./$types";

export const POST: RequestHandler = async (event) => {
  if (!takeCall())
    return Response.json(
      { error: "Too many calls, try again in a minute" },
      { status: 429, headers: { "retry-after": "60" } },
    );
  const input = await event.request.json().catch(() => ({}));
  return answerWith("run_sql", input, event);
};
