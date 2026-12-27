// What the form and routes/api/v2/feedback both need to know

export const KINDS = [
  { value: "like", label: "Something I like" },
  { value: "price", label: "Wrong price" },
  { value: "missing", label: "Something is missing" },
  { value: "broken", label: "Something is broken" },
  { value: "idea", label: "Idea" },
  { value: "other", label: "Other" },
];
/** The most characters of each text. */
export const MAX_LENGTH = { message: 1000, item: 100, page: 500 };

export interface Feedback {
  kind: string;
  message: string;
  /** the name of the item that it is about, or empty */
  item: string;
}

/** What people see for a status of the server. All others are "failed". */
const RESULTS = { 204: "sent", 422: "clock", 429: "too many" } as const;

/**
 * Sign feedback with the key of the visitor, like an upload, and send it.
 * The server finds the browser and the system in the request.
 * "website" is a field that people do not see, so only bots fill it in.
 */
export async function sendFeedback(feedback: Feedback, website: string) {
  // the page does not need this before
  const { signMessage } = await import("./token.js");
  const text = JSON.stringify({
    ...feedback,
    // to open the same page, and see what people saw
    page: (location.pathname + location.search).slice(0, MAX_LENGTH.page),
    width: innerWidth,
    height: innerHeight,
    site_version: "__VERSION__",
    time: new Date().toISOString(),
  });
  let signed;
  try {
    signed = await signMessage(text);
  } catch (err) {
    console.error(err);
    return "no key";
  }
  const { status } = await fetch("/api/v2/feedback", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ signed, website }),
  });
  return RESULTS[status as keyof typeof RESULTS] ?? "failed";
}
