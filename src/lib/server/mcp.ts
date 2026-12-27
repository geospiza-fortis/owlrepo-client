import { randomUUID } from "node:crypto";
import { takeCall, ToolError } from "./tool.js";
import { runTool, TOOLS } from "./tools.js";

// Clients of this version describe themselves in each request. The older ones
// do that once, in "initialize".
const CURRENT = "2026-07-28";
const OLDER = ["2025-11-25", "2025-06-18", "2025-03-26"];

const MAX_BODY = 100_000;
const META = "io.modelcontextprotocol/";
const SERVER = { name: "owlrepo", title: "OwlRepo", version: "__VERSION__" };
const INSTRUCTIONS =
  "Prices of items in MapleLegends, from searches that players uploaded to owlrepo.com. All prices are in mesos.";
const CAPABILITIES = { tools: {} };
/** The tools only change with a release. */
const CACHE = { ttlMs: 60 * 60 * 1000, cacheScope: "public" };

const LIST = {
  tools: Object.entries(TOOLS).map(
    ([name, { title, description, inputSchema }]) => ({
      name,
      title,
      description,
      inputSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    }),
  ),
};

type Fields = Record<string, unknown>;
interface Message {
  id?: string | number;
  method: string;
  params: Fields;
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

const isObject = (value: unknown): value is Fields =>
  !!value && typeof value === "object" && !Array.isArray(value);
const toText = (value: unknown, max: number) =>
  typeof value === "string" ? value.slice(0, max) : undefined;

/** The name and version of an assistant, if it tells. */
const describeClient = (client: unknown) =>
  isObject(client)
    ? [toText(client.name, 60), toText(client.version, 30)]
        .filter(Boolean)
        .join(" ")
    : "";

function readMessage(body: string): Message {
  let message: unknown;
  try {
    message = JSON.parse(body);
  } catch {
    throw new ProtocolError(400, -32700, "This is not JSON");
  }
  if (!isObject(message) || typeof message.method !== "string")
    throw new ProtocolError(400, -32600, "This is not a request of MCP");
  const { id, method, params } = message;
  return {
    id: typeof id === "string" || typeof id === "number" ? id : undefined,
    method,
    params: isObject(params) ? params : {},
  };
}

/** The headers repeat parts of the message, and must be the same. */
function checkCurrent(
  { method, params }: Message,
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
  if (!isObject(meta[`${META}clientCapabilities`]))
    throw new ProtocolError(400, -32602, "clientCapabilities is missing");
}

/** Run a tool, and log the call as a line of JSON for a private table. */
async function callTool(
  { name, arguments: input }: Fields,
  origin: string,
  from: { session_id?: string; client: string },
) {
  if (typeof name !== "string" || !Object.hasOwn(TOOLS, name))
    throw new ProtocolError(200, -32602, "There is no such tool");
  const started = performance.now();
  const call_id = randomUUID();
  let answer: object;
  let error: string | undefined;
  try {
    answer = await runTool(name, input ?? {}, { origin, id: call_id });
  } catch (err) {
    if (!(err instanceof ToolError)) console.error(`${name} failed`, err);
    const known =
      err instanceof ToolError
        ? err
        : new ToolError(502, "The data is unavailable, try again later");
    error = known.message;
    answer = { error, ...known.details };
  }
  const { rows, items } = answer as { rows?: unknown[]; items?: unknown[] };
  const isFeedback = name === "create_feedback_link";
  console.log(
    JSON.stringify({
      event: "mcp_call",
      call_id,
      ...from,
      tool: name,
      // feedback is only stored when the person sends it
      input: isFeedback ? undefined : describeInput(input),
      rows: (rows ?? items)?.length,
      ms: Math.round(performance.now() - started),
      error,
    }),
  );
  return {
    content: [{ type: "text", text: JSON.stringify(answer) }],
    isError: !!error,
  };
}

const describeInput = (input: unknown) =>
  JSON.stringify(input ?? {}, (key, value) =>
    typeof value === "string"
      ? value.slice(0, key === "sql" ? 2000 : 500)
      : value,
  ).slice(0, 4000);

export interface McpAnswer {
  status: number;
  /** nothing for a notification */
  body?: object;
  /** for clients that say who they are only once */
  session?: string;
}

/** Answer one message of an assistant. Nothing is kept for the next one. */
export async function answerMessage(
  body: string,
  headers: Headers,
  origin: string,
): Promise<McpAnswer> {
  let id: Message["id"];
  try {
    if (body.length > MAX_BODY)
      throw new ProtocolError(413, -32600, "The request is too long");
    const message = readMessage(body);
    ({ id } = message);
    const { method, params } = message;
    if (id === undefined) return { status: 202 };

    const reply = (result: object, session?: string) => ({
      status: 200,
      body: { jsonrpc: "2.0", id, result },
      session,
    });
    const limitedCall = (from: Parameters<typeof callTool>[2]) => {
      // these are not logged, so that the log is limited too
      if (!takeCall())
        throw new ProtocolError(429, 429, "Too many calls, wait a minute");
      return callTool(params, origin, from);
    };

    const meta = isObject(params._meta) ? params._meta : {};
    const version = headers.get("mcp-protocol-version");
    if (version === CURRENT || `${META}protocolVersion` in meta) {
      checkCurrent(message, meta, headers);
      const complete = (result: object) =>
        reply({
          resultType: "complete",
          ...result,
          _meta: { [`${META}serverInfo`]: SERVER },
        });
      if (method === "server/discover")
        return complete({
          supportedVersions: [CURRENT],
          capabilities: CAPABILITIES,
          instructions: INSTRUCTIONS,
          ...CACHE,
        });
      if (method === "tools/list") return complete({ ...LIST, ...CACHE });
      if (method === "tools/call") {
        const client = describeClient(meta[`${META}clientInfo`]);
        return complete(await limitedCall({ client }));
      }
      throw new ProtocolError(404, -32601, "There is no such method");
    }

    if (method === "initialize") {
      const requested = OLDER.find((older) => older === params.protocolVersion);
      const client = describeClient(params.clientInfo);
      return reply(
        {
          protocolVersion: requested ?? OLDER[0],
          capabilities: CAPABILITIES,
          serverInfo: SERVER,
          instructions: INSTRUCTIONS,
        },
        // the client sends this with each call, so nothing has to be stored
        `${randomUUID()}.${Buffer.from(client).toString("base64url")}`,
      );
    }
    if (version && !OLDER.includes(version))
      throw new ProtocolError(400, -32600, "Unsupported protocol version");
    if (method === "ping") return reply({});
    if (method === "tools/list") return reply(LIST);
    if (method === "tools/call") {
      const [session = "", client = ""] = (
        headers.get("mcp-session-id") ?? ""
      ).split(".");
      return reply(
        await limitedCall({
          session_id: session.slice(0, 36) || undefined,
          client: Buffer.from(client, "base64url").toString().slice(0, 100),
        }),
      );
    }
    throw new ProtocolError(200, -32601, "There is no such method");
  } catch (err) {
    if (!(err instanceof ProtocolError)) throw err;
    const { status, code, message, data } = err;
    return {
      status,
      body: { jsonrpc: "2.0", id, error: { code, message, data } },
    };
  }
}
