import adapter from "@sveltejs/adapter-node";
import { vitePreprocess } from "@sveltejs/vite-plugin-svelte";
import { sveltekit } from "@sveltejs/kit/vite";
import { mdsvex } from "mdsvex";
import dotenv from "dotenv";
import child_process from "child_process";
import inject from "@rollup/plugin-inject";
import fs from "fs";
import replace from "@rollup/plugin-replace";

const tauri_conf = JSON.parse(
  fs.readFileSync(
    new URL("src-tauri/tauri.conf.json", import.meta.url),
    "utf8",
  ),
);

dotenv.config();

let replaceVersion = () =>
  replace({
    preventAssignment: true,
    values: {
      __VERSION__: process.env.npm_package_version,
      __GIT_COMMIT__: child_process
        .execSync("git rev-parse HEAD")
        .toString()
        .trim()
        .slice(0, 8),
      __BUILD_TIME__: new Date().toISOString(),
      __TAURI_VERSION__: tauri_conf.package.version,
    },
  });

const config = {
  mode: process.env.MODE || "development",
  build: {
    // the browsers that Vite 5 supported, so that nobody is left out
    target: ["es2020", "edge88", "firefox78", "chrome87", "safari14"],
  },
  ssr: {
    noExternal: ["svelte-loading-spinners/**"],
  },
  plugins: [
    replaceVersion(),
    // fix missing moment import inside of tabulator
    inject({
      exclude: ["**/*.css", "**/*.svelte.js", "**/*.css?*"],
      moment: "moment",
    }),
    mdsvex({ extensions: [".svx"], smart_punctuation: true }),
    sveltekit({
      extensions: [".svelte", ".svx"],
      preprocess: vitePreprocess(),
      adapter: adapter(),
      // as headers, these start before the page itself is read
      output: { linkHeaderPreload: true },
      // see src/routes/+layout.svelte
      serviceWorker: { register: false },
      // nothing uses this, so do not ask the server for new versions
      version: { pollInterval: 0 },
    }),
  ],
};

export default config;
