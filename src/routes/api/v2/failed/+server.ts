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

// The first match counts, because browsers also name others
const SYSTEMS = [
  "Windows",
  "Android",
  "iOS:iPhone|iPad",
  "macOS:Mac OS",
  "Linux",
];
const BROWSERS = [
  "Edge:Edg",
  "Opera:OPR",
  "Firefox:Firefox|FxiOS",
  "Chrome:Chrome|CriOS",
  "Safari",
];

const findFamily = (families: string[], agent: string) =>
  families
    .find((family) => new RegExp(family.split(":").at(-1)!).test(agent))
    ?.split(":")[0] ?? "other";

/** Log a failed upload as a line of JSON, which Cloud Logging can search. */
export const POST: RequestHandler = async ({ request }) => {
  const text = await request.text();
  if (!REPORT.test(text)) return new Response(null, { status: 400 });
  const { stage, reason, files, name_kind, width, height, desktop } =
    JSON.parse(text);
  const agent = request.headers.get("user-agent") ?? "";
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
      os: findFamily(SYSTEMS, agent),
      browser: findFamily(BROWSERS, agent),
      site_version: "__VERSION__",
    }),
  );
  return new Response(null, { status: 204 });
};
