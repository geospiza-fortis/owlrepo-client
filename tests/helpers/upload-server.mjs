import { spawn } from "node:child_process";

/** Start the built site, for a state with the uploads of upload-files.mjs. */
export async function startServer(state) {
  const server = spawn(
    process.execPath,
    [
      ...(state ? ["--import", "./tests/helpers/upload-files.mjs"] : []),
      "build",
    ],
    { env: { ...process.env, PORT: "0", STATE: state ?? "" } },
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
