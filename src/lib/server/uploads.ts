import { promisify } from "node:util";
import { gunzip } from "node:zlib";
import { PROJECT_ID } from "$app/env/private";
import { download, getFreshUntil, MAX_STALE_MS } from "./queries.js";

const decompress = promisify(gunzip);

/**
 * The folder with the results of old uploads that were read again, or null if the
 * prices do not use them. The export writes it together with the prices, so the
 * page of an upload shows the same prices as the pages of its items.
 */
interface Answer {
  folder: string | null;
  freshUntil: number;
}

// how long the page of an upload waits for this
const TIMEOUT_MS = 2000;
const RETRY_AFTER_MS = 100;

// Only real answers are kept, never a failure
let known: Answer | undefined;
let pending: Promise<Answer> | undefined;

async function load(signal: AbortSignal): Promise<Answer> {
  const { status, headers, body } = await download(
    `https://storage.googleapis.com/${PROJECT_ID}/v1/queries/uploads.json`,
    signal,
  );
  // no export has written it yet
  if (status === 404) {
    return { folder: null, freshUntil: getFreshUntil(headers) };
  }
  if (status !== 200) throw new Error(`GCS returned ${status}`);

  const json =
    headers["content-encoding"] === "gzip" ? await decompress(body) : body;
  const folder: unknown = JSON.parse(json.toString())?.folder;
  if (!isFolder(folder)) throw new Error("uploads.json is not valid");
  return { folder, freshUntil: getFreshUntil(headers) };
}

const isFolder = (value: unknown): value is string | null =>
  value === null || (typeof value === "string" && /^[\w-]+$/.test(value));

/** Ask storage, and once more if that fails quickly. */
async function refresh(): Promise<Answer> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    known = await load(signal);
  } catch (err) {
    if (signal.aborted) throw err;
    await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
    known = await load(signal);
  }
  return known;
}

/**
 * Get the last answer, from memory until it expires. After that, it is still used
 * while a new one downloads, for up to an hour. If there is no new one, it is
 * used however old it is. This is undefined if there never was an answer.
 */
async function getAnswer(): Promise<Answer | undefined> {
  const age = known ? Date.now() - known.freshUntil : Infinity;
  if (age < 0) return known;

  pending ??= refresh().finally(() => (pending = undefined));
  const refreshed = pending.catch((err) => {
    console.error("could not load uploads.json", err);
    return known;
  });
  return age < MAX_STALE_MS ? known : refreshed;
}

/**
 * Get a file with the results of an upload.
 *
 * It is `temporary` if it is not known whether the prices use new results. Then
 * these are the old ones, and nothing should keep them. So a server that just
 * started can briefly show old prices for an upload that was read again, while
 * storage has a problem. That is accepted, since the page would fail otherwise.
 */
export async function getUpload(
  taskId: string,
  file: string,
  fetch: typeof globalThis.fetch,
): Promise<{ response: Response; temporary: boolean }> {
  const root = `https://storage.googleapis.com/${PROJECT_ID}/v1`;
  const name = `${encodeURIComponent(taskId)}/${encodeURIComponent(file)}`;
  // only these results were stored again
  const answer =
    file === "slim.json" ? await getAnswer() : { folder: null, freshUntil: 0 };
  if (answer?.folder) {
    const response = await fetch(`${root}/reread/${answer.folder}/${name}`);
    // New uploads, and those without their original files, were not read again.
    // Do not show an old price as new after any other error.
    if (response.status !== 404) return { response, temporary: false };
  }
  return {
    response: await fetch(`${root}/uploads/${name}`),
    temporary: !answer,
  };
}
