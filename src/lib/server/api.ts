import { randomUUID } from "node:crypto";
import { getExport } from "./pages.js";
import { respond, toEntry } from "./respond.js";
import { ToolError } from "./tool.js";
import { runTool } from "./tools.js";

/**
 * Answer a request of a script with a tool, which assistants get from /mcp.
 * @param source the export that it is made from, if the answer can be cached
 */
export async function answerWith(
  tool: string,
  input: unknown,
  { request, url }: { request: Request; url: URL },
  source?: string,
): Promise<Response> {
  try {
    const call = { origin: url.origin, id: randomUUID() };
    const answer = await runTool(tool, input, call);
    if (!source) return Response.json(answer);
    return respond(request, await toEntry(answer, await getExport(source)));
  } catch (err) {
    if (err instanceof ToolError)
      return Response.json(
        { error: err.message, ...err.details },
        { status: err.status },
      );
    console.error(`${tool} failed`, err);
    return Response.json({ error: "The data is unavailable" }, { status: 502 });
  }
}
