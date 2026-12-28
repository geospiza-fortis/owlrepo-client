import { createLimit, ToolError } from "./tool.js";
import type { Caller, Link } from "./tools.js";

/** For all assistants together. The form has its own limits. */
const takeFeedback = createLimit(50, 24 * 60 * 60 * 1000);

/**
 * Log feedback that an assistant sends for a person. It goes to the same private
 * table as the signed messages of the form, but nobody signed it.
 */
export function sendFeedback(
  feedback: { kind: string; message: string; item?: string },
  link: Link,
  _id: string,
  caller?: Caller,
) {
  if (!takeFeedback())
    throw new ToolError(
      429,
      "This was not sent: there was too much feedback from assistants today. The person can send it with the form of the site.",
      { form: `${link("/about")}#feedback` },
    );
  console.log(
    JSON.stringify({
      event: "feedback",
      sent_by: "assistant",
      item: "",
      ...feedback,
      ...caller,
      site_version: "__VERSION__",
      sent_at: new Date().toISOString(),
    }),
  );
  return { sent: true, note: "The feedback was sent. Nobody can answer it." };
}
