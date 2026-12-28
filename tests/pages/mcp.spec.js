import { test, expect } from "@playwright/test";
import { decode } from "../../src/lib/components/explore/share.ts";
import { toSlug } from "../../src/lib/slug.ts";
import { startSqlService } from "../helpers/sql-service.mjs";
import { startServer } from "../helpers/upload-server.mjs";

const META = "io.modelcontextprotocol/";
const VERSION = "2026-07-28";
const TOOLS = ["search_items", "get_price_history", "run_sql", "send_feedback"];

const answerOf = (rows) => ({
  columns: ["item"],
  rows,
  returned: rows.length,
  total_rows: rows.length,
  total_is_minimum: false,
  milliseconds: 1,
});

/** Start the site and what it needs for SQL, and collect what it logs. */
async function start(answer = () => ({ body: answerOf([["a"]]) }), args = []) {
  const sql = await startSqlService(answer);
  const { server, url } = await startServer(undefined, { args, env: sql.env });
  let output = "";
  for (const stream of [server.stdout, server.stderr])
    stream.on("data", (chunk) => (output += chunk));

  const post = (body, headers = {}) =>
    fetch(`${url}/mcp`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
  /** A request like the clients of the newest version. */
  const request = (method, params = {}, { headers = {}, meta = {} } = {}) =>
    post(
      {
        jsonrpc: "2.0",
        id: 7,
        method,
        params: {
          ...params,
          _meta: {
            [`${META}protocolVersion`]: VERSION,
            [`${META}clientInfo`]: { name: "tester", version: "1.0" },
            [`${META}clientCapabilities`]: {},
            ...meta,
          },
        },
      },
      {
        "mcp-protocol-version": VERSION,
        "mcp-method": method,
        ...(params.name && { "mcp-name": params.name }),
        ...headers,
      },
    );
  const call = async (name, input) => {
    const response = await request("tools/call", { name, arguments: input });
    const { result } = await response.json();
    return {
      status: response.status,
      isError: result?.isError,
      answer: result && JSON.parse(result.content[0].text),
    };
  };
  return {
    url,
    sql,
    post,
    request,
    call,
    server,
    output: () => output,
    lines: () =>
      output
        .split("\n")
        .filter((line) => line.startsWith("{"))
        .map((line) => JSON.parse(line)),
    stop: () => {
      server.kill();
      sql.stop();
    },
  };
}

test("answers clients of the newest version", async () => {
  const site = await start();
  try {
    const { result } = await (await site.request("server/discover")).json();
    expect(result).toMatchObject({
      resultType: "complete",
      supportedVersions: [VERSION],
      capabilities: { tools: {} },
      cacheScope: "public",
    });

    const list = (await (await site.request("tools/list")).json()).result;
    expect(list.tools.map(({ name }) => name)).toEqual(TOOLS);
    expect(list.ttlMs).toBeGreaterThan(0);
    for (const tool of list.tools)
      expect(tool.annotations.readOnlyHint, tool.name).toBe(
        tool.name !== "send_feedback",
      );

    const { status, answer } = await site.call("search_items", { limit: 3 });
    expect(status).toBe(200);
    expect(answer.items).toHaveLength(3);
  } finally {
    site.stop();
  }
});

test("refuses wrong messages of the newest version", async () => {
  const site = await start();
  try {
    const wrong = [
      [{ headers: { "mcp-method": "ping" } }, 400, -32020],
      [{ headers: { "mcp-protocol-version": "2025-11-25" } }, 400, -32020],
      [{ meta: { [`${META}clientCapabilities`]: null } }, 400, -32602],
      [
        {
          headers: { "mcp-protocol-version": "2030-01-01" },
          meta: { [`${META}protocolVersion`]: "2030-01-01" },
        },
        400,
        -32022,
      ],
    ];
    for (const [options, status, code] of wrong) {
      const response = await site.request("tools/list", {}, options);
      expect(response.status).toBe(status);
      expect((await response.json()).error.code).toBe(code);
    }
    const unknown = await site.request("resources/list");
    expect(unknown.status).toBe(404);
    expect((await unknown.json()).error.code).toBe(-32601);
    const tool = await site.request("tools/call", { name: "constructor" });
    expect((await tool.json()).error.code).toBe(-32602);

    for (const [body, status] of [
      ["{", 400],
      ["null", 400],
      ["[]", 400],
      ["x".repeat(100_001), 413],
    ])
      expect((await site.post(body)).status, body.slice(0, 9)).toBe(status);
    expect(site.lines()).toEqual([]);
  } finally {
    site.stop();
  }
});

for (const version of ["2025-11-25", "2025-06-18", "2025-03-26"])
  test(`answers clients of ${version}, also after a restart`, async () => {
    const send = (site, method, params, headers) =>
      site.post({ jsonrpc: "2.0", id: 1, method, params }, headers);
    let site = await start();
    let session;
    try {
      const response = await send(site, "initialize", {
        protocolVersion: version,
        capabilities: {},
        clientInfo: { name: "older ünicode", version: "2" },
      });
      session = response.headers.get("mcp-session-id");
      const { result } = await response.json();
      expect(result.protocolVersion).toBe(version);
      const ready = { jsonrpc: "2.0", method: "notifications/initialized" };
      expect((await site.post(ready)).status).toBe(202);
    } finally {
      site.stop();
    }

    site = await start();
    try {
      const headers = {
        "mcp-session-id": session,
        "mcp-protocol-version": version,
      };
      const list = await (await send(site, "tools/list", {}, headers)).json();
      expect(list.result.tools.map(({ name }) => name)).toEqual(TOOLS);
      const params = { name: "search_items", arguments: { limit: 1 } };
      for (let i = 0; i < 2; i++)
        await send(site, "tools/call", params, headers);
      const [first, second] = site.lines();
      expect(first).toMatchObject({
        event: "mcp_call",
        client: "older ünicode 2",
        tool: "search_items",
        rows: 1,
      });
      expect(first.session_id).toHaveLength(36);
      expect(session).toContain(first.session_id);
      expect(second.session_id).toBe(first.session_id);
      expect(second.call_id).not.toBe(first.call_id);
    } finally {
      site.stop();
    }
  });

test("only answers POST, and no other websites", async () => {
  const site = await start();
  try {
    // clients can ask for a stream, and there is none
    expect((await fetch(`${site.url}/mcp`)).status).toBe(405);
    const from = (origin) =>
      site.request("tools/list", {}, { headers: { origin } });
    expect((await from("https://example.com")).status).toBe(403);
    expect((await from("null")).status).toBe(403);
    const own = await from(site.url);
    expect(own.status).toBe(200);
    expect(own.headers.has("access-control-allow-origin")).toBe(false);
  } finally {
    site.stop();
  }
});

test("tools and endpoints give the same answers as the site", async ({
  page,
}) => {
  const site = await start();
  try {
    const get = async (path) => {
      const response = await fetch(`${site.url}/api/v2/items/${path}`);
      return { status: response.status, answer: await response.json() };
    };
    const filter = {
      text: "scroll for",
      min_price: 100_000,
      max_price: 5_000_000,
      min_listings: 10,
      limit: 5,
    };
    const { answer } = await site.call("search_items", filter);
    const query = new URLSearchParams(
      Object.entries(filter).map(([name, value]) => [name, String(value)]),
    );
    // only the links for assistants tell where people come from
    const withoutTag = (value) =>
      JSON.parse(JSON.stringify(value).replaceAll("?utm_source=assistant", ""));
    const { url: link, slug: first } = answer.items[0];
    expect(new URL(link).pathname + new URL(link).search).toBe(
      `/items/${first}?utm_source=assistant`,
    );
    expect((await get(`search?${query}`)).answer).toEqual(withoutTag(answer));
    expect(answer.items).toHaveLength(5);
    for (const item of answer.items) {
      expect(item.median).toBeGreaterThanOrEqual(100_000);
      expect(item.median).toBeLessThanOrEqual(5_000_000);
      expect(item.listings).toBeGreaterThanOrEqual(10);
    }

    const [item] = answer.items;
    const history = await site.call("get_price_history", { slug: item.slug });
    expect((await get(`${item.slug}/history`)).answer).toEqual(
      withoutTag(history.answer),
    );
    expect(history.answer.url).toBe(link);
    const { median, listings, date } = item;
    expect(history.answer.latest).toMatchObject({ median, listings, date });

    await page.goto(`${site.url}/items/${item.slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(item.item);
    const latest = page.locator(".latest");
    await expect(latest).toContainText(`${listings} results`);
    await expect(latest).toContainText(date);

    // similar ones are suggested
    const typo = await get(`${item.slug.slice(0, -1)}x/history`);
    expect(typo.status).toBe(404);
    expect(typo.answer.similar.length).toBeGreaterThan(0);
    const { answer: other } = await site.call("get_price_history", {
      slug: `${item.slug.slice(0, -1)}x`,
    });
    expect(withoutTag(other)).toEqual(typo.answer);
    expect(other.similar[0].url).toContain("?utm_source=assistant");

    const text = JSON.stringify([answer, history.answer]);
    expect(text).not.toContain("thumbprint");
  } finally {
    site.stop();
  }
});

test("a price history has months if it is long, or a period", async () => {
  const site = await start();
  try {
    const index = await (
      await fetch(`${site.url}/api/v2/query/search_item_index`)
    ).json();
    const [most] = index.sort((a, b) => b.n_owled - a.n_owled);
    const get = async (input) =>
      (await site.call("get_price_history", input)).answer;
    const slug = toSlug(most.search_item);
    const months = await get({ slug, interval: "month" });
    const all = await get({ slug });
    expect(all.interval).toBe(all.searches > 200 ? "month" : "search");
    const count = months.rows.reduce((sum, [, searches]) => sum + searches, 0);
    expect(count).toBe(months.searches);
    const names = months.rows.map(([month]) => month);
    expect(names.every((month, i) => !i || month < names[i - 1])).toBe(true);

    const [last] = names;
    const single = await get({
      slug,
      from: `${last}-01`,
      to: `${last}-28`,
      interval: "search",
    });
    expect(single.rows.length).toBeGreaterThan(0);
    for (const [date] of single.rows) expect(date.slice(0, 7)).toBe(last);
    expect(single.latest).toEqual(months.latest);
  } finally {
    site.stop();
  }
});

test("names what is wrong with an input", async () => {
  const site = await start();
  try {
    for (const [tool, input, problem] of [
      ["search_items", { limit: 101 }, '"limit"'],
      ["search_items", { min_price: "abc" }, '"min_price"'],
      ["search_items", { min_price: -1 }, '"min_price"'],
      ["search_items", { text: "a".repeat(101) }, '"text"'],
      ["search_items", { text: {} }, '"text"'],
      ["search_items", { constructor: 1 }, '"constructor"'],
      ["get_price_history", {}, '"slug"'],
      ["get_price_history", { slug: "a", from: "May" }, '"from"'],
      ["get_price_history", { slug: "a", from: "2026-13-01" }, '"from"'],
      ["get_price_history", { slug: "a", interval: "day" }, '"interval"'],
      ["run_sql", { sql: "SELECT 1", limit: 201 }, '"limit"'],
      ["send_feedback", { kind: "x", message: "a" }, '"kind"'],
      ["send_feedback", { kind: "like", message: " \n" }, '"message"'],
      [
        "send_feedback",
        { kind: "like", message: "a".repeat(1001) },
        '"message"',
      ],
    ]) {
      const { isError, answer } = await site.call(tool, input);
      expect(isError, problem).toBe(true);
      expect(answer.error).toContain(problem);
    }
    const url = `${site.url}/api/v2/items/search?limit=many`;
    const response = await fetch(url);
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain('"limit"');
    expect(site.sql.calls.queries).toEqual([]);
  } finally {
    site.stop();
  }
});

test("SQL goes to the service, and the link opens it on Explore", async () => {
  const site = await start(({ sql }, count) => {
    if (sql === "wrong") return { status: 400, body: "Parser Error: wrong" };
    if (sql === "busy") return { status: 503, body: "" };
    if (sql === "starting" && count % 2) return { status: 503, body: "" };
    if (sql === "large")
      return { body: answerOf(Array(200).fill(["ü".repeat(400)])) };
    return { body: answerOf([["a"], ["b"]]) };
  });
  const { calls } = site.sql;
  try {
    const { answer } = await site.call("run_sql", { sql: "SELECT 'ü'" });
    expect(answer).toMatchObject(answerOf([["a"], ["b"]]));
    const link = new URL(answer.explore);
    expect(link.pathname + link.search).toBe("/explore?utm_source=assistant");
    expect(decode(link.hash)).toMatchObject({ sql: "SELECT 'ü'" });
    expect(calls.queries[0]).toMatchObject({ sql: "SELECT 'ü'", limit: 50 });
    expect(site.lines()[0].call_id).toBe(calls.queries[0].call_id);

    const wrong = await site.call("run_sql", { sql: "wrong", limit: 0 });
    expect(wrong.answer).toEqual({ error: "Parser Error: wrong" });
    expect(calls.queries[1].limit).toBe(0);

    // once more if it is not ready
    const starting = await site.call("run_sql", { sql: "starting" });
    expect(starting.isError).toBe(false);
    expect(calls.queries).toHaveLength(4);
    const busy = await site.call("run_sql", { sql: "busy" });
    expect(busy.isError).toBe(true);
    expect(busy.answer.explore).toContain("/explore?utm_source=assistant#q=");
    expect(calls.queries).toHaveLength(6);

    const large = await site.call("run_sql", { sql: "large" });
    expect(Buffer.byteLength(JSON.stringify(large.answer))).toBeLessThan(
      50_000,
    );
    expect(large.answer.returned).toBe(large.answer.rows.length);
    expect(large.answer.total_rows).toBe(200);

    // the limit counts all of the link
    const room = 2000 - answer.explore.split("#")[0].length - "#q=".length;
    const sqlOf = (bytes) => "a".repeat(bytes - '{"v":1,"sql":""}'.length);
    const most = Math.floor(room / 4) * 3;
    const fits = await site.call("run_sql", { sql: sqlOf(most) });
    expect(fits.answer.explore.length).toBeGreaterThan(1996);
    expect(fits.answer.explore.length).toBeLessThanOrEqual(2000);
    const over = await site.call("run_sql", { sql: sqlOf(most + 1) });
    expect(over.answer.explore).toBeUndefined();

    const long = `SELECT ${"1, ".repeat(700)}1`;
    const { answer: noLink } = await site.call("run_sql", { sql: long });
    expect(noLink.explore).toBeUndefined();
    expect(noLink.explore_note).toContain("too long");

    const script = await fetch(`${site.url}/api/v2/sql`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sql: "SELECT 1", limit: 1 }),
    });
    expect(await script.json()).toMatchObject({ columns: ["item"] });
    // like a call of an assistant
    expect(site.lines().at(-1)).toMatchObject({
      client: "api",
      tool: "run_sql",
    });

    expect(calls.isSigned).toBe(true);
    expect(calls.audience).toBe(site.sql.url);
    expect(calls.tokens).toBe(1);
    expect(calls.sockets.size).toBeLessThan(3);
  } finally {
    site.stop();
  }
});

test("only the link is left without the service", async () => {
  const { server, url } = await startServer(undefined, {
    env: { SQL_URL: "" },
  });
  try {
    const response = await fetch(`${url}/api/v2/sql`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sql: "SELECT 1" }),
    });
    expect(response.status).toBe(503);
    expect((await response.json()).explore).toContain("/explore#q=");
  } finally {
    server.kill();
  }
});

test("limits the calls of a minute and the SQL of a day", async () => {
  test.slow();
  const site = await start(undefined, [
    "--import",
    "./tests/helpers/skip-minutes.mjs",
  ]);
  const ask = () => site.call("run_sql", { sql: "SELECT 1" });
  const skipMinute = async () => {
    site.server.kill("SIGUSR2");
    await new Promise((resolve) => setTimeout(resolve, 50));
  };
  try {
    for (let done = 0; done < 10_000; done += 100) {
      const answers = await Promise.all(Array.from({ length: 100 }, ask));
      expect(answers.every(({ isError }) => isError === false)).toBe(true);
      await skipMinute();
    }
    const refused = await ask();
    expect(refused.isError).toBe(true);
    expect(refused.answer.error).toContain("today");
    expect(refused.answer.explore).toContain("#q=");
    expect(site.sql.calls.queries).toHaveLength(10_000);

    // the other tools still work, until there are too many calls of all kinds
    const search = () => site.call("search_items", { limit: 1 });
    const answers = await Promise.all(Array.from({ length: 125 }, search));
    const statuses = answers.map(({ status }) => status);
    expect(statuses.filter((status) => status === 200)).toHaveLength(119);
    expect(statuses.filter((status) => status === 429)).toHaveLength(6);
    // and these are not logged
    expect(site.lines()).toHaveLength(10_120);
    await skipMinute();
    expect((await search()).status).toBe(200);
  } finally {
    site.stop();
  }
});

test("feedback goes to the table of the form, up to a limit", async () => {
  const site = await start();
  try {
    const fields = { kind: "price", message: "Too high?", item: "Onyx Apple" };
    const { isError, answer } = await site.call("send_feedback", fields);
    expect(isError).toBe(false);
    expect(answer.sent).toBe(true);

    const [feedback, call] = site.lines();
    expect(feedback).toEqual({
      event: "feedback",
      sent_by: "assistant",
      ...fields,
      client: "tester 1.0",
      site_version: expect.stringMatching(/^\d+\.\d+\.\d+$/),
      sent_at: expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/),
    });
    expect(call).toMatchObject({ event: "mcp_call", tool: "send_feedback" });
    expect(JSON.stringify(call)).not.toContain("Too high");

    const like = () =>
      site.call("send_feedback", { kind: "like", message: "Nice" });
    const more = await Promise.all(Array.from({ length: 49 }, like));
    expect(more.every((result) => !result.isError)).toBe(true);
    const refused = await like();
    expect(refused.isError).toBe(true);
    expect(refused.answer.error).toContain("not sent");
    expect(refused.answer.form).toContain(
      "/about?utm_source=assistant#feedback",
    );
    const kept = site.lines().filter(({ event }) => event === "feedback");
    expect(kept).toHaveLength(50);
  } finally {
    site.stop();
  }
});

test("finds words in any order, and logs the trace of a call", async () => {
  const site = await start();
  try {
    const trace = "4bf92f3577b34da6a3ce929d0e0e4736";
    const params = { name: "search_items", arguments: { text: "60 int cape" } };
    const response = await site.request("tools/call", params, {
      meta: { traceparent: `00-${trace}-00f067aa0ba902b7-01` },
    });
    const { result } = await response.json();
    const [item] = JSON.parse(result.content[0].text).items;
    expect(item.item).toBe("Scroll for Cape for INT 60%");
    expect(site.lines()[0].session_id).toBe(trace);

    // the endpoints for prices are not logged
    await fetch(`${site.url}/api/v2/items/search?text=cape`);
    expect(site.lines()).toHaveLength(1);
  } finally {
    site.stop();
  }
});

test("the log of a call has nothing about the person", async () => {
  const site = await start(() => ({ status: 400, body: "Parser Error" }));
  try {
    const sql = `SELECT '${"a".repeat(3000)}'`;
    await site.request(
      "tools/call",
      { name: "run_sql", arguments: { sql } },
      { headers: { "x-forwarded-for": "203.0.113.7", "user-agent": "secret" } },
    );
    const [line] = site.lines();
    expect(Object.keys(line).sort()).toEqual(
      ["event", "call_id", "client", "tool", "input", "ms", "error"].sort(),
    );
    expect(line.error).toBe("Parser Error");
    expect(JSON.parse(line.input).sql).toHaveLength(2000);
    expect(site.output()).not.toMatch(/203\.0\.113\.7|secret/);
  } finally {
    site.stop();
  }
});
