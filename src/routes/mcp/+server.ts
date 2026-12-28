import { randomUUID } from "node:crypto";
import { takeCall } from "#lib/server/tool.js";
import { runTool, TOOLS, type Caller } from "#lib/server/tools.js";
import type { RequestHandler } from "./$types";

// Clients of this version describe themselves in each request. The older ones
// do that once, in "initialize".
const CURRENT = "2026-07-28";
const OLDER = ["2025-11-25", "2025-06-18", "2025-03-26"];

const MAX_BODY = 100_000;
const META = "io.modelcontextprotocol/";
const SERVER = { name: "owlrepo", title: "OwlRepo", version: "__VERSION__" };
const ABOUT = {
  capabilities: { tools: {} },
  instructions:
    "Prices of items in MapleLegends, from searches that players uploaded to owlrepo.com. All prices are in mesos.",
};
/** The tools only change with a release. */
const CACHE = { ttlMs: 60 * 60 * 1000, cacheScope: "public" };

const LIST = {
  tools: Object.entries(TOOLS).map(
    ([name, { title, description, properties, required, isSending }]) => ({
      name,
      title,
      description,
      inputSchema: {
        type: "object",
        properties,
        required,
        additionalProperties: false,
      },
      annotations: {
        readOnlyHint: !isSending,
        ...(isSending && { destructiveHint: false, idempotentHint: false }),
        openWorldHint: false,
      },
    }),
  ),
};

type Fields = Record<string, unknown>;
const toFields = (value: unknown) => Object(value) as Fields;
const toText = (value: unknown, max: number) =>
  typeof value === "string" ? value.slice(0, max) : "";

/** The name and version of an assistant, if it tells. */
function describeClient(value: unknown): string {
  const { name, version } = toFields(value);
  return `${toText(name, 60)} ${toText(version, 30)}`.trim();
}

/** An error of the protocol, which most assistants do not see. */
class ProtocolError extends Error {
  constructor(
    public status: number,
    public code: number,
    message: string,
    public data?: Fields,
  ) {
    super(message);
  }
}

/** The headers repeat parts of the message, and must be the same. */
function checkCurrent(
  method: string,
  params: Fields,
  meta: Fields,
  headers: Headers,
) {
  const requested = meta[`${META}protocolVersion`];
  // names that are not plain text are encoded, but there are no such tools
  const expected = {
    "mcp-protocol-version": requested,
    "mcp-method": method,
    ...(method === "tools/call" && { "mcp-name": params.name }),
  };
  for (const [name, value] of Object.entries(expected))
    if (headers.get(name) !== value)
      throw new ProtocolError(
        400,
        -32020,
        `The header ${name} is not the same as in the message`,
      );
  if (requested !== CURRENT)
    throw new ProtocolError(400, -32022, "Unsupported protocol version", {
      supported: [CURRENT],
      requested,
    });
  if (!meta[`${META}clientCapabilities`])
    throw new ProtocolError(400, -32602, "clientCapabilities is missing");
}

/** Who calls: a client of the newest version, or an older one with a session. */
function getCaller(meta: Fields, headers: Headers): Caller {
  const sent = headers.get("mcp-session-id") ?? "";
  const [session, client = ""] = sent.split(".");
  // the random ID of a trace, which some clients send with related calls
  const trace = toText(meta.traceparent, 100).split("-")[1];
  return {
    client:
      describeClient(meta[`${META}clientInfo`]) ||
      Buffer.from(client, "base64url").toString().slice(0, 100),
    session_id: (session || trace)?.slice(0, 36),
  };
}

async function callTool(params: Fields, origin: string, caller: Caller) {
  const { name, arguments: input = {} } = params;
  if (typeof name !== "string" || !Object.hasOwn(TOOLS, name))
    throw new ProtocolError(200, -32602, "There is no such tool");
  // these are not logged, so that the log is limited too
  if (!takeCall())
    throw new ProtocolError(429, 429, "Too many calls, wait a minute");
  const { status, answer } = await runTool(
    name,
    input,
    origin,
    caller,
    // Google Analytics then shows who comes from an assistant
    "?utm_source=assistant",
  );
  return {
    content: [{ type: "text", text: JSON.stringify(answer) }],
    isError: status !== 200,
  };
}

/** What the methods answer that only one kind of client has. */
function describeServer(isCurrent: boolean, method: string, version: unknown) {
  if (isCurrent && method === "server/discover")
    return { supportedVersions: [CURRENT], ...ABOUT, ...CACHE };
  if (!isCurrent && method === "ping") return {};
  if (!isCurrent && method === "initialize")
    return {
      protocolVersion: OLDER.find((older) => older === version) ?? OLDER[0],
      serverInfo: SERVER,
      ...ABOUT,
    };
  // an older client would start a new session after a 404
  const status = isCurrent ? 404 : 200;
  throw new ProtocolError(status, -32601, "There is no such method");
}

/** Answer one message of an assistant. Nothing is kept for the next one. */
export const POST: RequestHandler = async ({ request, url }) => {
  const { headers } = request;
  const from = headers.get("origin");
  // only the host, because the server does not know if it is behind https
  if (from && URL.parse(from)?.host !== url.host)
    return new Response(null, { status: 403 });

  let id: unknown;
  try {
    const body = await request.text();
    if (body.length > MAX_BODY)
      throw new ProtocolError(413, -32600, "The request is too long");
    let message: Fields = {};
    try {
      message = toFields(JSON.parse(body));
    } catch {
      throw new ProtocolError(400, -32700, "This is not JSON");
    }
    const { method } = message;
    if (typeof method !== "string")
      throw new ProtocolError(400, -32600, "This is not a request of MCP");
    ({ id } = message);
    if (id === undefined) return new Response(null, { status: 202 });

    const params = toFields(message.params);
    const meta = toFields(params._meta);
    const version = headers.get("mcp-protocol-version");
    const isCurrent = version === CURRENT || `${META}protocolVersion` in meta;
    if (isCurrent) checkCurrent(method, params, meta, headers);
    else if (version && !OLDER.includes(version))
      throw new ProtocolError(400, -32600, "Unsupported protocol version");

    let result: object;
    if (method === "tools/list") result = { ...LIST, ...CACHE };
    else if (method === "tools/call")
      result = await callTool(params, url.origin, getCaller(meta, headers));
    else result = describeServer(isCurrent, method, params.protocolVersion);
    if (isCurrent)
      result = {
        resultType: "complete",
        ...result,
        _meta: { [`${META}serverInfo`]: SERVER },
      };

    const answer = Response.json({ jsonrpc: "2.0", id, result });
    if (method === "initialize") {
      // the client sends this with each call, so nothing has to be stored
      const client = Buffer.from(describeClient(params.clientInfo));
      answer.headers.set(
        "mcp-session-id",
        `${randomUUID()}.${client.toString("base64url")}`,
      );
    }
    return answer;
  } catch (err) {
    if (!(err instanceof ProtocolError)) throw err;
    const { status, code, message, data } = err;
    return Response.json(
      { jsonrpc: "2.0", id, error: { code, message, data } },
      { status, headers: status === 429 ? { "retry-after": "60" } : {} },
    );
  }
};
