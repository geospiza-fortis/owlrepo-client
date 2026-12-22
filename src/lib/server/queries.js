import https from "node:https";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import { PROJECT_ID } from "$env/static/private";

const compress = promisify(gzip);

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

  const entry = {
    status,
    body: headers["content-encoding"] === "gzip" ? body : await compress(body),
    expires: headers.expires || "",
    lastModified: headers["last-modified"],
  };
  cache.set(name, entry);
  return entry;
}

/**
 * Get the gzipped JSON of an exported query, from memory until it expires.
 * Simultaneous requests share a download. Errors are not cached.
 */
export async function getQuery(name) {
  const entry = cache.get(name);
  if (entry && new Date(entry.expires).getTime() > Date.now()) return entry;

  if (!pending.has(name)) {
    pending.set(
      name,
      load(name).finally(() => pending.delete(name)),
    );
  }
  return pending.get(name);
}
