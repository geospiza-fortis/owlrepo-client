export interface Feedback {
  kind: string;
  message: string;
  /** the name of the item that it is about, or empty */
  item: string;
}

/**
 * Sign feedback with the key of the visitor, like an upload, and send it.
 * The server finds the browser and the system in the request.
 * "website" is a field that people do not see, so only bots fill it in.
 */
export async function sendFeedback(
  feedback: Feedback,
  website: string,
): Promise<"sent" | "failed" | "too many" | "no key"> {
  // the page does not need this before
  const { signMessage } = await import("./token.js");
  const text = JSON.stringify({
    ...feedback,
    // to open the same page, and see what people saw
    page: (location.pathname + location.search).slice(0, 500),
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
  const status = await post({ signed, website }, feedback.message);
  if (status === 204) return "sent";
  return status === 429 ? "too many" : "failed";
}

// MOCKUP: this sends nothing. It will be a POST of the body to /api/v2/feedback.
// Until then, the messages "fail" and "many" show what people see in that case.
async function post(_body: object, message: string): Promise<number> {
  await new Promise((resolve) => setTimeout(resolve, 1000));
  return message === "fail" ? 500 : message === "many" ? 429 : 204;
}
