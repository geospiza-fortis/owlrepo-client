import type { Refusal, UploadFailure } from "./analytics.js";

/**
 * Report each different failure to our own site, since Analytics misses many.
 * routes/api/v2/failed lists all that it can say. Never add names or messages.
 */
export function report(
  stage: "browser" | "server" | "upload",
  failures: (Refusal | { reason: UploadFailure })[],
): void {
  const all = failures.map((failure) => JSON.stringify(failure));
  // files of many sizes should not send many requests
  for (const failure of [...new Set(all)].slice(0, 10)) {
    const files = all.filter((other) => other === failure).length;
    const desktop = "__TAURI__" in window;
    // not awaited, so that an upload never waits for it or fails with it
    fetch("/api/v2/failed", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ stage, ...JSON.parse(failure), files, desktop }),
      keepalive: true,
    }).catch(() => {});
  }
}
