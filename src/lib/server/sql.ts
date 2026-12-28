import { setTimeout as sleep } from "node:timers/promises";
import { decodeJwt } from "jose";
import { SQL_URL } from "$app/env/private";
import { encode } from "#lib/components/explore/share.js";
import { createLimit, ToolError } from "./tool.js";
import type { Link } from "./tools.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_BYTES = 50_000;
// longer ones get cut off in some chats, and an assistant has to write it all
const MAX_LINK = 2000;

/** The answer of the service. */
interface Answer {
  columns: string[];
  rows: unknown[][];
  returned: number;
  total_rows: number;
  total_is_minimum: boolean;
  milliseconds: number;
}

/** Far more than people ask. It only stops a script that never ends. */
const takeQuery = createLimit(10_000, DAY_MS);

let token = { text: "", expires: 0 };

/** Proof for Cloud Run that this is the site, from the server of App Engine. */
async function getToken(): Promise<string> {
  if (token.expires < Date.now() + 5 * 60_000) {
    // the same variable as in the libraries of Google
    const host = process.env.GCE_METADATA_HOST ?? "metadata.google.internal";
    const answer = await fetch(
      `http://${host}/computeMetadata/v1/instance/service-accounts/default/identity?audience=${SQL_URL}`,
      { headers: { "metadata-flavor": "Google" } },
    );
    if (!answer.ok) throw new Error(`no token, status ${answer.status}`);
    const text = await answer.text();
    token = { text, expires: (decodeJwt(text).exp ?? 0) * 1000 };
  }
  return token.text;
}

async function send(body: string): Promise<Response> {
  return fetch(SQL_URL!, {
    method: "POST",
    headers: {
      authorization: `Bearer ${await getToken()}`,
      "content-type": "application/json",
    },
    body,
    signal: AbortSignal.timeout(20_000),
  });
}

/** Ask the service, and once more if it was not ready. */
async function ask(body: string): Promise<Response> {
  const answer = await send(body);
  if (answer.status !== 503) return answer;
  await sleep(1000);
  return send(body);
}

/** Answer a query on the tables of Explore, with a link that opens it there. */
export async function runSql(
  { sql, limit = 50 }: { sql: string; limit?: number },
  toLink: Link,
  call_id: string,
) {
  const url = `${toLink("/explore")}#q=${encode({ sql })}`;
  const link =
    url.length > MAX_LINK
      ? { explore_note: "This query is too long for a link to Explore." }
      : { explore: url };
  const fail = (status: number, reason: string) =>
    new ToolError(
      status,
      `${reason} People can still run this query in their browser on Explore.`,
      link,
    );

  if (!SQL_URL) throw fail(503, "SQL is not available here.");
  if (!takeQuery())
    throw fail(
      429,
      "There were too many SQL queries today. The other tools still work.",
    );
  let response: Response;
  let text: string;
  try {
    response = await ask(JSON.stringify({ sql, limit, call_id }));
    text = await response.text();
  } catch (err) {
    console.error("could not reach the SQL service", err);
    throw fail(503, "SQL is not available at the moment.");
  }
  if (response.status === 400) throw new ToolError(400, text.slice(0, 1000));
  if (!response.ok) {
    console.error(`the SQL service returned ${response.status}`);
    throw fail(503, "SQL is busy, try again in a few seconds.");
  }

  const answer = { ...(JSON.parse(text) as Answer), ...link };
  while (
    answer.rows.length &&
    Buffer.byteLength(JSON.stringify(answer)) > MAX_BYTES
  ) {
    answer.rows.length = Math.floor(answer.rows.length * 0.9);
    answer.returned = answer.rows.length;
  }
  return answer;
}
