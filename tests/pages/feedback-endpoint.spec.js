import { test, expect } from "@playwright/test";
import * as jose from "jose";
import { startServer } from "../helpers/upload-server.mjs";

const HOUR = 60 * 60 * 1000;
const HEADERS = {
  "content-type": "application/json",
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; rv:150.0) Firefox/150.0",
};

const makeKey = async (alg = "ES256") => {
  const { publicKey, privateKey } = await jose.generateKeyPair(alg);
  return { alg, privateKey, jwk: await jose.exportJWK(publicKey) };
};
/** Sign like src/lib/token.ts, with the key in the header. */
const sign = ({ alg, privateKey, jwk }, data) =>
  new jose.GeneralSign(
    new TextEncoder().encode(
      typeof data === "string" ? data : JSON.stringify(data),
    ),
  )
    .addSignature(privateKey)
    .setProtectedHeader({ alg, jwk })
    .sign();

// no two messages have the same time
let last = Date.now();
const makeMessage = (fields) => ({
  kind: "idea",
  message: "Hello",
  item: "",
  page: "/items?q=a",
  width: 1280,
  height: 800,
  site_version: "1.2.3",
  time: new Date(last--).toISOString(),
  ...fields,
});

/** Start the site, and collect what it logs. */
async function start() {
  const { server, url } = await startServer();
  let output = "";
  for (const stream of [server.stdout, server.stderr])
    stream.on("data", (chunk) => (output += chunk));
  const post = async (body, headers) => {
    const answer = await fetch(`${url}/api/v2/feedback`, {
      method: "POST",
      headers: { ...HEADERS, ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
    return answer.status;
  };
  return {
    url,
    post,
    send: async (key, fields, headers) =>
      post(
        { signed: await sign(key, makeMessage(fields)), website: "" },
        headers,
      ),
    output: () => output,
    lines: () =>
      output
        .split("\n")
        .filter((line) => line.startsWith("{"))
        .map((line) => JSON.parse(line)),
    stop: () => server.kill(),
  };
}

test("logs a signed message as one line, and nothing of the others", async () => {
  const site = await start();
  const { post, send } = site;
  try {
    const key = await makeKey();
    const signed = await sign(key, makeMessage());
    const forged = await sign(key, makeMessage({ message: "secret" }));
    const [{ signature }] = signed.signatures;
    const changed = jose.base64url.encode(
      JSON.stringify(makeMessage({ message: "secret" })),
    );
    const [flat] = signed.signatures;
    for (const wrong of [
      "",
      "null",
      "[]",
      "secret",
      {},
      { signed: "secret" },
      { signed: { ...signed, payload: changed } },
      { signed: { ...forged, signatures: [{ ...flat, signature }] } },
      { signed: { ...signed, signatures: [] } },
      // another algorithm
      { signed: await sign(await makeKey("ES384"), makeMessage()) },
      { signed: await sign(await makeKey("RS256"), makeMessage()) },
      // no JSON, or not an object
      { signed: await sign(key, "secret") },
      { signed: await sign(key, "null") },
      { signed: await sign(key, "[]") },
    ])
      expect(await post(wrong), JSON.stringify(wrong).slice(0, 99)).toBe(400);
    for (const fields of [
      { kind: "secret" },
      { kind: ["idea"] },
      { kind: undefined },
      { message: "" },
      { message: " \n" },
      { message: 5 },
      { message: "a".repeat(1001) },
      { item: undefined },
      { item: "a".repeat(101) },
      { page: "a".repeat(501) },
      { page: { secret: 1 } },
      { width: "1280" },
      { width: 7.5 },
      { height: -1 },
      { height: 1e9 },
      { site_version: "a".repeat(21) },
      { time: "secret" },
      { time: Date.now() },
    ])
      expect(await send(key, fields), JSON.stringify(fields)).toBe(400);
    expect(await post("a".repeat(16_001))).toBe(413);
    for (const hours of [-25, 25]) {
      const time = new Date(Date.now() + hours * HOUR).toISOString();
      expect(await send(key, { time })).toBe(422);
    }
    expect(await post({ signed, website: "https://secret.com" })).toBe(204);
    for (const origin of ["https://secret.com", "null"])
      expect(await post({ signed }, { origin })).toBe(403);
    // a form of another site, which SvelteKit refuses
    expect(await post({ signed }, { "content-type": "text/plain" })).toBe(403);
    expect((await fetch(`${site.url}/api/v2/feedback`)).status).toBe(405);

    const message = 'He said "hi" & <b>\\n</b>\n{"event":"x"}\r\n\u2028🦉 é \0';
    const all = makeMessage({
      kind: "like",
      message,
      item: "Scroll 30%",
      time: new Date(Date.now() - 23 * HOUR).toISOString(),
      player: "secret",
    });
    const good = { signed: await sign(key, all), website: "" };
    expect(await post(good, { origin: site.url })).toBe(204);
    // again, as it was and signed again
    expect(await post(good)).toBe(204);
    expect(await post({ signed: await sign(key, all) })).toBe(204);
    // the longest that the form can send
    const longest = "\u0001".repeat(1000);
    expect(
      await send(key, {
        message: longest,
        item: "🦉".repeat(50),
        page: `/${"a".repeat(499)}`,
      }),
    ).toBe(204);

    await expect.poll(() => site.lines().length).toBe(2);
    const { time, player: _player, ...rest } = all;
    const thumbprint = await jose.calculateJwkThumbprint(key.jwk);
    expect(site.lines()[0]).toEqual({
      event: "feedback",
      ...rest,
      sent_at: time,
      thumbprint,
      os: "Windows",
      browser: "Firefox",
    });
    expect(site.lines()[1].message).toBe(longest);
    // no errors or addresses either
    for (const secret of ["secret", "127.0.0.1", "::1", "Mozilla"])
      expect(site.output()).not.toContain(secret);
  } finally {
    site.stop();
  }
});

test("takes only some messages in a day", async () => {
  const site = await start();
  const from = (visitor) => ({ "x-appengine-user-ip": visitor });
  try {
    const key = await makeKey();
    // refused messages do not count
    for (let i = 0; i < 12; i++)
      expect(await site.send(key, { kind: "x" }, from("192.0.2.1"))).toBe(400);
    for (let i = 0; i < 10; i++)
      expect(await site.send(key, {}, from(`192.0.2.${i}`))).toBe(204);
    expect(await site.send(key, {}, from("192.0.2.99"))).toBe(429);

    // one visitor with many keys
    const keys = await Promise.all(Array.from({ length: 20 }, () => makeKey()));
    for (const other of keys)
      expect(await site.send(other, {}, from("198.51.100.1"))).toBe(204);
    const next = await makeKey();
    expect(await site.send(next, {}, from("198.51.100.1"))).toBe(429);
    expect(await site.send(next, {}, from("198.51.100.2"))).toBe(204);

    // everyone together, here are 31 already
    for (let i = 31; i < 200; i++) {
      const other = keys[i % 20];
      expect(await site.send(other, {}, from(`203.0.113.${i}`))).toBe(204);
    }
    expect(await site.send(await makeKey(), {}, from("203.0.113.250"))).toBe(
      429,
    );
    await expect.poll(() => site.lines().length).toBe(200);
    expect(site.output()).not.toContain("203.0.113");
  } finally {
    site.stop();
  }
});
