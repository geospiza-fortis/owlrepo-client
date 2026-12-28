import { describeAgent } from "#lib/server/agent.js";
import type { RequestHandler } from "./$types";

// All that a report from lib/report.ts can say. Anyone can send one, so this
// covers the whole text, and nothing else gets into the log.
const COUNT = "[1-9]\\d{0,4}";
const FAILURES = [
  '"browser","reason":"(damaged|no_search|other)"',
  '"browser","reason":"name","name_kind":"(mac|game|other)"',
  `"browser","reason":"size","width":${COUNT},"height":${COUNT}`,
  '"server","reason":"(not_png|same_name|no_search|other)"',
  '"upload","reason":"(token|network|too_many|server|other)"',
].join("|");
const REPORT = new RegExp(
  `^{"stage":(${FAILURES}),"files":${COUNT},"desktop":(true|false)}$`,
);

/** Log a failed upload as a line of JSON, which Cloud Logging can search. */
export const POST: RequestHandler = async ({ request }) => {
  const text = await request.text();
  if (!REPORT.test(text)) return new Response(null, { status: 400 });
  const { stage, reason, files, name_kind, width, height, desktop } =
    JSON.parse(text);
  console.log(
    JSON.stringify({
      event: "upload_failed",
      stage,
      reason,
      files,
      name_kind,
      width,
      height,
      desktop,
      ...describeAgent(request),
      site_version: "__VERSION__",
    }),
  );
  return new Response(null, { status: 204 });
};
