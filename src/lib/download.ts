export class DownloadError extends Error {
  status: number;

  constructor(url: string, status: number) {
    super(`could not load ${url} (status ${status})`);
    this.name = "DownloadError";
    this.status = status;
  }
}

/** Download JSON, together with the response for its headers. */
export async function download<T = any>(
  url: string,
): Promise<{ data: T; response: Response }> {
  const response = await fetch(url);
  // errors are JSON too, so without this they would look like data
  if (!response.ok) throw new DownloadError(url, response.status);
  return { data: await response.json(), response };
}

/** Download JSON. This throws if the server reports an error. */
export async function downloadJSON<T = any>(url: string): Promise<T> {
  return (await download<T>(url)).data;
}
