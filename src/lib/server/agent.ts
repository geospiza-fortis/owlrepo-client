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

/** The families of the system and the browser, which is all that logs get. */
export function describeAgent(request: Request) {
  const agent = request.headers.get("user-agent") ?? "";
  return {
    os: findFamily(SYSTEMS, agent),
    browser: findFamily(BROWSERS, agent),
  };
}
