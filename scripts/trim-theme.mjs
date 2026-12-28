// Removes the parts of the Bootstrap theme that the site does not use, which
// makes every page smaller. Run it after replacing the theme with a new version:
//   node scripts/trim-theme.mjs
// To use one of these parts, remove it from the list and get the theme again.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

// Vite brings it along
const postcss = createRequire(import.meta.resolve("vite"))("postcss");

const THEME = "src/routes/_assets/darkly.bootstrap.css";
const UNUSED = [
  "accordion",
  "breadcrumb",
  "btn-check",
  "btn-(secondary|success|info|warning|danger|light|dark|link)",
  "btn-outline-(primary|success|info|warning|danger|light|dark)",
  "btn-toolbar",
  "card-group",
  "card-img",
  "carousel",
  "figure",
  "focus-ring",
  "form-floating",
  "form-switch",
  "has-validation",
  "icon-link",
  "input-group",
  "invalid",
  "is-invalid",
  "is-valid",
  "link",
  "list-group",
  "modal-fullscreen",
  "nav-pills",
  "nav-tabs",
  "nav-underline",
  "navbar-expand-(sm|lg|xl|xxl)",
  "object-fit",
  "offcanvas",
  "placeholder",
  "popover",
  "bs-popover",
  "progress",
  "row-cols",
  "toast",
  "tooltip",
  "bs-tooltip",
  "valid",
  "was-validated",
];
const unused = new RegExp(`\\.(${UNUSED.join("|")})(?![a-z])`);

const root = postcss.parse(readFileSync(THEME, "utf8"));
root.walkRules((rule) => {
  const used = rule.selectors.filter(
    // ".a:not(.b)" is about a
    (selector) => !unused.test(selector.replace(/:not\([^)]*\)/g, "")),
  );
  if (!used.length) rule.remove();
  else if (used.length < rule.selectors.length) rule.selectors = used;
});
root.walkAtRules((rule) => {
  if (/^keyframes$/.test(rule.name) && /progress|placeholder/.test(rule.params))
    rule.remove();
});
// media queries that are empty now
root.walkAtRules((rule) => {
  if (rule.nodes && !rule.nodes.length) rule.remove();
});
writeFileSync(THEME, root.toString());
