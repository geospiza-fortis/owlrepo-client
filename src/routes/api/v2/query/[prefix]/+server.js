import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { json } from "@sveltejs/kit";
import { getQuery } from "$lib/server/queries.js";

const decompress = promisify(gunzip);

export async function GET({ params, request }) {
  let result;
  try {
    result = await getQuery(params.prefix);
  } catch (err) {
    console.error(`could not load ${params.prefix}`, err);
    return json({ error: "GCS is unavailable" }, { status: 502 });
  }
  const { status, body, expires, lastModified } = result;
  if (status !== 200) {
    return json({ error: `GCS returned ${status}` }, { status });
  }

  const headers = {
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
