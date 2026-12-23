import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { PROJECT_ID } from "$app/env/private";
import { getQuery, isExport } from "./queries.js";

const decompress = promisify(gunzip);

/**
 * The folder with the results of old uploads that were read again, or null if the
 * prices do not use them. The export writes it together with the prices, so the
 * page of an upload shows the same prices as the pages of its items.
 */
async function getFolder(): Promise<string | null> {
  const result = await getQuery("uploads");
  if (!isExport(result)) {
    // no export has written it yet
    if (result.status === 404) return null;
    throw new Error(`GCS returned ${result.status}`);
  }
  const { folder } = JSON.parse((await decompress(result.body)).toString());
  return typeof folder === "string" && /^[\w-]+$/.test(folder) ? folder : null;
}

/** Get a file with the results of an upload. */
export async function getUpload(
  taskId: string,
  file: string,
  fetch: typeof globalThis.fetch,
): Promise<Response> {
  const root = `https://storage.googleapis.com/${PROJECT_ID}/v1`;
  const name = `${encodeURIComponent(taskId)}/${encodeURIComponent(file)}`;
  const folder = file === "slim.json" ? await getFolder() : null;
  if (folder) {
    const response = await fetch(`${root}/reread/${folder}/${name}`);
    // new uploads, and those without their original files, were not read again
    if (response.status !== 404) return response;
  }
  return fetch(`${root}/uploads/${name}`);
}
