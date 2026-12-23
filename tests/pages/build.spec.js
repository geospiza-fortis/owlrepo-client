import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, expect } from "@playwright/test";

// The deployed site has no node_modules, so the build must include every
// library that the server uses.
test("the server runs without node_modules", () => {
  test.skip(!!process.env.PW_DEV, "needs the build");
  const { dependencies = {} } = JSON.parse(
    fs.readFileSync("package.json", "utf8"),
  );
  expect(dependencies, "add libraries to devDependencies").toEqual({});

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "owlrepo-build-"));
  try {
    fs.cpSync("build", path.join(dir, "build"), {
      recursive: true,
      dereference: true,
    });
    fs.copyFileSync("package.json", path.join(dir, "package.json"));
    // load all files, except for the ones that start the server or a worker
    const script = `
      import fs from "node:fs";
      const files = fs.readdirSync("build/server", { recursive: true });
      for (const file of files) {
        if (!/\\.js$/.test(file) || /adapter-index|worker/.test(file)) continue;
        const url = "./build/server/" + file.replaceAll("\\\\", "/");
        await import(url).catch((err) => console.log(file, err.message));
      }
      process.exit();`;
    fs.writeFileSync(path.join(dir, "load.mjs"), script);
    const failed = execFileSync(process.execPath, ["load.mjs"], { cwd: dir });
    expect(failed.toString()).toBe("");
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
});
