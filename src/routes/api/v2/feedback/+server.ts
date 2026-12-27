import { KINDS, MAX_LENGTH } from "#lib/feedback.js";
import { describeAgent } from "#lib/server/agent.js";
import { verifyMessage } from "#lib/token.js";
import type { RequestHandler } from "./$types";

const DAY_MS = 24 * 60 * 60 * 1000;
// a message of 1000 characters, which can be six times as long in JSON
const MAX_BODY = 16_000;
/** The most messages in a day. Each instance counts for itself. */
const LIMITS = { key: 10, visitor: 20, all: 200 };

/**
 * What was accepted, only in memory. The address of a visitor is never logged.
 * The clock of a message can be a day ahead and it is good for a day after that,
 * so two days are enough to know all that could be sent again. The limits keep
 * this short.
 */
let accepted: { at: number; key: string; visitor: string; time: string }[] = [];

const answer = (status: number) => new Response(null, { status });

const isText = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.length <= max;
const isSize = (value: unknown) =>
  Number.isInteger(value) && Number(value) >= 0 && Number(value) < 100_000;

/** The fields of the form, or nothing if one of them is wrong. */
function readFeedback(payload: string) {
  const { kind, message, item, page, width, height, site_version, time } =
    JSON.parse(payload);
  const isValid =
    KINDS.some(({ value }) => value === kind) &&
    isText(message, MAX_LENGTH.message) &&
    message.trim() &&
    isText(item, MAX_LENGTH.item) &&
    isText(page, MAX_LENGTH.page) &&
    isSize(width) &&
    isSize(height) &&
    isText(site_version, 20) &&
    isText(time, 30) &&
    Date.parse(time);
  if (!isValid) return;
  const sent_at = new Date(time).toISOString();
  return { kind, message, item, page, width, height, site_version, sent_at };
}

/** Log signed feedback as a line of JSON, which goes to a private table. */
export const POST: RequestHandler = async ({
  request,
  url,
  getClientAddress,
}) => {
  const origin = request.headers.get("origin");
  // only the host, because the server does not know if it is behind https
  if (origin && URL.parse(origin)?.host !== url.host) return answer(403);
  const body = await request.text();
  if (body.length > MAX_BODY) return answer(413);

  let feedback, thumbprint;
  try {
    const { signed, website } = JSON.parse(body);
    // only bots see this field, and they should not notice
    if (website) return answer(204);
    const verified = await verifyMessage(signed);
    thumbprint = verified.thumbprint;
    feedback = readFeedback(verified.payload);
  } catch {
    // not logged, because the error can have parts of the message
  }
  if (!feedback || !thumbprint) return answer(400);

  const now = Date.now();
  const time = feedback.sent_at;
  if (Math.abs(now - Date.parse(time)) > DAY_MS) return answer(422);

  accepted = accepted.filter(({ at }) => at > now - 2 * DAY_MS);
  // browsers can repeat a request by themselves, so this is no error
  if (accepted.some((old) => old.key === thumbprint && old.time === time))
    return answer(204);

  // App Engine sets this header, and removes it from what visitors send
  const visitor =
    request.headers.get("x-appengine-user-ip") ?? getClientAddress();
  const today = accepted.filter(({ at }) => at > now - DAY_MS);
  if (
    today.length >= LIMITS.all ||
    today.filter(({ key }) => key === thumbprint).length >= LIMITS.key ||
    today.filter((old) => old.visitor === visitor).length >= LIMITS.visitor
  )
    return answer(429);
  accepted.push({ at: now, key: thumbprint, visitor, time });

  console.log(
    JSON.stringify({
      event: "feedback",
      ...feedback,
      thumbprint,
      ...describeAgent(request),
    }),
  );
  return answer(204);
};
