import https from "node:https";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import { PROJECT_ID } from "$env/static/private";

const compress = promisify(gzip);

// Exports can expire before the next one is written, so do not ask for a new one
// more often than this
const RECHECK_MS = 60 * 1000;
// how long an expired export is still used while a new one is downloaded
const MAX_STALE_MS = 60 * 60 * 1000;

// The exports are up to 17 MB, so keep them compressed and never parse them.
const cache = new Map();
const pending = new Map();

// fetch always decompresses the body, so use https to keep it as it is stored
function download(url) {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      { headers: { "accept-encoding": "gzip" }, timeout: 30_000 },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("error", reject);
        response.on("end", () =>
          resolve({
            status: response.statusCode,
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

async function load(name) {
  const file = encodeURIComponent(name);
  const { status, headers, body } = await download(
    `https://storage.googleapis.com/${PROJECT_ID}/v1/queries/${file}.json`,
  );
  if (status !== 200) return { status };

  const expires = new Date(headers.expires || 0).getTime() || 0;
  const entry = {
    status,
    body: headers["content-encoding"] === "gzip" ? body : await compress(body),
    expires: headers.expires || "",
    lastModified: headers["last-modified"],
    freshUntil: Math.max(expires, Date.now() + RECHECK_MS),
  };
  cache.set(name, entry);
  return entry;
}

/**
 * Get the gzipped JSON of an exported query, from memory until it expires. After
 * that, the old one is used while the new one downloads, for up to an hour.
 * Simultaneous requests share a download. Errors are not cached.
 */
export async function getQuery(name) {
  const entry = cache.get(name);
  const age = entry ? Date.now() - entry.freshUntil : Infinity;
  if (age < 0) return entry;

  if (!pending.has(name)) {
    pending.set(
      name,
      load(name).finally(() => pending.delete(name)),
    );
  }
  if (age < MAX_STALE_MS) {
    pending
      .get(name)
      .catch((err) => console.error(`could not refresh ${name}`, err));
    return entry;
  }
  return pending.get(name);
}
