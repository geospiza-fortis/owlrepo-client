// Preload this into the built site (node --import) to replace the uploads in
// storage. The file STATE says which folder the export names, or what storage
// answers instead, and how much time has passed. The export can also fail, always
// or only `failures` times. Each request for it adds a line to STATE.log.
import { EventEmitter } from "node:events";
import { appendFileSync, readFileSync } from "node:fs";
import https from "node:https";
import { Readable } from "node:stream";

const state = () => JSON.parse(readFileSync(process.env.STATE, "utf8"));

const now = Date.now.bind(Date);
Date.now = () => now() + (state().hours ?? 0) * 3600_000;

const upload = (item) => ({
  payload: [
    {
      screenshot: { timestamp: "2020-07-01T00:00:00", name: "a", sha1: "a" },
      search: { item, results: 1 },
      paginator: { current: 1, total: 1 },
      body: {
        entries: [
          { id: "a", store_name: "b", bundle: 1, price: 1000, quantity: 1 },
        ],
      },
    },
  ],
});
const FILES = {
  "uploads/both/slim.json": upload("Old result"),
  "uploads/both/full.json": upload("Old raw text"),
  "uploads/only-old/slim.json": upload("Old result"),
  "reread/glyphs2/both/slim.json": upload("New result"),
};

let failed = 0;

https.get = (url, options, callback) => {
  const request = new EventEmitter();
  request.destroy = () => {};
  const known = String(url).endsWith("/queries/uploads.json");
  let { folder = null, exportStatus = 200, failure, failures } = state();
  if (known) appendFileSync(`${process.env.STATE}.log`, "asked\n");
  if (failures !== undefined && failed >= failures) failure = undefined;
  if (known && failure) {
    failed++;
    if (failure === "server error") exportStatus = 503;
    if (failure === "dropped connection") {
      setImmediate(() => request.emit("error", new Error("ECONNRESET")));
      return request;
    }
    if (failure === "no answer") {
      options.signal?.addEventListener("abort", () =>
        request.emit("error", options.signal.reason),
      );
      return request;
    }
  }
  const body =
    known && failure === "invalid file"
      ? "<html>"
      : JSON.stringify(known && exportStatus === 200 ? { folder } : []);
  const response = Readable.from([Buffer.from(body)]);
  response.statusCode = known ? exportStatus : 404;
  response.headers = { expires: new Date(Date.now() + 3600_000).toUTCString() };
  setImmediate(() => callback(response));
  return request;
};

const { fetch } = globalThis;
globalThis.fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input);
  const name = url.match(/storage\.googleapis\.com\/[^/]+\/v1\/(.+)$/)?.[1];
  if (!name) return fetch(input, init);
  if (state().broken && name.startsWith("reread/")) {
    return new Response("", { status: 503 });
  }
  return name in FILES
    ? Response.json(FILES[name])
    : new Response("", { status: 404 });
};
