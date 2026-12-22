import { promisify } from "node:util";
import { gunzip, gzip } from "node:zlib";

/** Gzipped JSON, and until when it can be cached. */
export interface Entry {
  body: Uint8Array<ArrayBuffer>;
  expires: string;
  lastModified?: string;
}

const compress = promisify(gzip);
const decompress = promisify(gunzip);

/**
 * Turn a value into an entry for respond. It expires with the export that it
 * was made from.
 */
export async function toEntry(
  value: unknown,
  { expires, lastModified }: Pick<Entry, "expires" | "lastModified">,
): Promise<Entry> {
  return { body: await compress(JSON.stringify(value)), expires, lastModified };
}

/**
 * Respond with the gzipped JSON of an entry, which can be cached until it
 * expires.
 */
export async function respond(
  request: Request,
  { body, expires, lastModified }: Entry,
): Promise<Response> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    vary: "accept-encoding",
    expires,
  };
  if (lastModified) headers["last-modified"] = lastModified;
  const seconds = Math.floor((new Date(expires).getTime() - Date.now()) / 1000);
  if (seconds > 0) headers["cache-control"] = `public, max-age=${seconds}`;

  // pages that load this on the server do not accept gzip
  if (!/\bgzip\b/.test(request.headers.get("accept-encoding") || "")) {
    return new Response(await decompress(body), { headers });
  }
  return new Response(body, {
    headers: { ...headers, "content-encoding": "gzip" },
  });
}
