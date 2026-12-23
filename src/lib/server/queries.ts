import type { IncomingHttpHeaders } from "node:http";
import https from "node:https";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import { PROJECT_ID } from "$app/env/private";

const compress = promisify(gzip);

/** An export, as gzipped JSON. */
export interface Export {
  status: 200;
  body: Buffer<ArrayBuffer>;
  expires: string;
  lastModified?: string;
  freshUntil: number;
}

/** What storage returned instead of an export. */
export interface Failure {
  status: number;
  body?: undefined;
}

type Result = Export | Failure;

export const isExport = (result: Result): result is Export =>
  result.body !== undefined;

interface Download {
  status: number;
  headers: IncomingHttpHeaders;
  body: Buffer<ArrayBuffer>;
}

// Exports can expire before the next one is written, so do not ask for a new one
// more often than this
const RECHECK_MS = 60 * 1000;
// how long an expired export is still used while a new one is downloaded
export const MAX_STALE_MS = 60 * 60 * 1000;

// The exports are up to 17 MB, so keep them compressed and never parse them.
const cache = new Map<string, Export>();
const pending = new Map<string, Promise<Result>>();

// fetch always decompresses the body, so use https to keep it as it is stored
export function download(url: string, signal?: AbortSignal): Promise<Download> {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      { headers: { "accept-encoding": "gzip" }, timeout: 30_000, signal },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("error", reject);
        response.on("end", () =>
          resolve({
            status: response.statusCode ?? 0,
            headers: response.headers,
            body: Buffer.concat(chunks),
          }),
        );
      },
    );
    request.on("timeout", () => request.destroy(new Error("GCS timed out")));
    request.on("error", reject);
  });
}

/** Until when an answer of storage is used without asking again. */
export function getFreshUntil(headers: IncomingHttpHeaders): number {
  const expires = new Date(headers.expires || 0).getTime() || 0;
  return Math.max(expires, Date.now() + RECHECK_MS);
}

async function load(name: string): Promise<Result> {
  const file = encodeURIComponent(name);
  const { status, headers, body } = await download(
    `https://storage.googleapis.com/${PROJECT_ID}/v1/queries/${file}.json`,
  );
  if (status !== 200) return { status };

  const entry: Export = {
    status: 200,
    body: headers["content-encoding"] === "gzip" ? body : await compress(body),
    expires: headers.expires || "",
    lastModified: headers["last-modified"],
    freshUntil: getFreshUntil(headers),
  };
  cache.set(name, entry);
  return entry;
}

/**
 * Get the gzipped JSON of an exported query, from memory until it expires. After
 * that, the old one is used while the new one downloads, for up to an hour.
 * Simultaneous requests share a download. Errors are not cached.
 */
export async function getQuery(name: string): Promise<Result> {
  const entry = cache.get(name);
  const age = entry ? Date.now() - entry.freshUntil : Infinity;
  if (entry && age < 0) return entry;

  let download = pending.get(name);
  if (!download) {
    download = load(name).finally(() => pending.delete(name));
    pending.set(name, download);
  }
  if (entry && age < MAX_STALE_MS) {
    download.catch((err) => console.error(`could not refresh ${name}`, err));
    return entry;
  }
  return download;
}
