import { spawn } from "node:child_process";

/**
 * Start the built site, for a state with the uploads of upload-files.mjs.
 * @param {string} [state]
 * @param {{ args?: string[], env?: Record<string, string> }} [options]
 */
export async function startServer(state, { args = [], env } = {}) {
  const server = spawn(
    process.execPath,
    [
      ...(state ? ["--import", "./tests/helpers/upload-files.mjs"] : []),
      ...args,
      "build",
    ],
    { env: { ...process.env, PORT: "0", STATE: state ?? "", ...env } },
  );
  const url = await new Promise((resolve, reject) => {
    let output = "";
    const read = (chunk) => {
      output += chunk;
      const port = output.match(/Listening on \S+:(\d+)/)?.[1];
      if (port) resolve(`http://localhost:${port}`);
    };
    server.stdout.on("data", read);
    server.stderr.on("data", read);
    server.once("exit", () => reject(new Error(output)));
  });
  return { server, url };
}
