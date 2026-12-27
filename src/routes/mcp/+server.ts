import { answerMessage } from "#lib/server/mcp.js";
import type { RequestHandler } from "./$types";

/** The address for assistants. Other methods than POST get a 405, as they should. */
export const POST: RequestHandler = async ({ request, url }) => {
  const from = request.headers.get("origin");
  // only the host, because the server does not know if it is behind https
  if (from && URL.parse(from)?.host !== url.host)
    return new Response(null, { status: 403 });

  const { status, body, session } = await answerMessage(
    await request.text(),
    request.headers,
    url.origin,
  );
  const headers = new Headers();
  if (session) headers.set("mcp-session-id", session);
  if (status === 429) headers.set("retry-after", "60");
  return body
    ? Response.json(body, { status, headers })
    : new Response(null, { status, headers });
};
