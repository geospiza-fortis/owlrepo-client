import http from "node:http";

const toPart = (value) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

/**
 * Stands in for the private SQL service and for the server that gives tokens.
 * @param {(query: any) => { status?: number, body: unknown }} answer
 */
export async function startSqlService(answer) {
  const calls = { tokens: 0, queries: [], sockets: new Set() };
  const token = [{ alg: "none" }, { exp: Date.now() / 1000 + 3600 }, "x"]
    .map(toPart)
    .join(".");
  const server = http.createServer(async (request, response) => {
    if (request.method === "GET") {
      calls.tokens++;
      calls.audience = new URL(request.url, "http://x").searchParams.get(
        "audience",
      );
      response.end(token);
      return;
    }
    let text = "";
    for await (const chunk of request) text += chunk;
    const query = JSON.parse(text);
    calls.queries.push(query);
    calls.sockets.add(request.socket);
    calls.isSigned = request.headers.authorization === `Bearer ${token}`;
    const { status = 200, body } = answer(query, calls.queries.length);
    response.statusCode = status;
    response.end(typeof body === "string" ? body : JSON.stringify(body));
  });
  await new Promise((resolve) => server.listen(0, () => resolve()));
  const { port } = /** @type {import("node:net").AddressInfo} */ (
    server.address()
  );
  return {
    calls,
    url: `http://localhost:${port}/`,
    env: {
      SQL_URL: `http://localhost:${port}/`,
      GCE_METADATA_HOST: `localhost:${port}`,
    },
    stop: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
