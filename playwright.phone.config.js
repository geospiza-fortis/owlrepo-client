import { defineConfig } from "@playwright/test";
import config from "./playwright.config.js";

// The pages for phones and the upload, in the browsers that the other tests do
// not use. Safari and all browsers of an iPhone are WebKit.
export default defineConfig({
  ...config,
  testMatch:
    /\/(analytics|home-phone|menu|phone|phone-navigation|titles|upload)\.spec\.js$/,
  projects: ["webkit", "firefox"].map((browserName) => ({
    name: browserName,
    use: { browserName },
  })),
});
