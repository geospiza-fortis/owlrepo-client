// Checks that pages use the shared components and the tokens of the design.
//   node scripts/design-lint.mjs            compare with design-lint.json
//   node scripts/design-lint.mjs --update   remove what is fixed from design-lint.json
//   node scripts/design-lint.mjs --list     show everything that is left
//   node scripts/design-lint.mjs --base old.json   also check that the list did not grow
//
// design-lint.json lists what was there before the rules. It can only get shorter.
import { globSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parse } from "svelte/compiler";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const known = join(root, "design-lint.json");

// the only place for raw controls and tables
const COMPONENTS = "src/lib/components/ui/";
// the only places for color values
const COLORS = ["src/lib/components/ui/tokens.css", "src/routes/_assets/"];

export const rules = {
  "raw-control": "Use the component from src/lib/components/ui instead",
  "inline-style": "Use a class, or style:--name for a value that is calculated",
  color: "Use a variable from src/lib/components/ui/tokens.css",
  "button-class": "Use the looks of the Button component",
  label: "Give the field a label, or aria-label",
};

const CONTROLS = ["input", "select", "button", "table"];
const RAW_INPUTS = ["file", "checkbox", "hidden"]; // no shared look is needed
const BUTTONS = /^btn(-(primary|outline-secondary|sm|group|group-sm|close))?$/;
const FIELDS = ["input", "select", "textarea"];
const FIELD_COMPONENTS = ["SearchField", "NumberField", "Select", "Slider"];
const COLOR =
  /(?<![&.\w])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|\b(?:rgb|hsl)a?\(\s*[\d.][^)]*\)/gi;
const NAMED =
  /(?<=:[^;{}]*[\s:(,])(?:white|black|red|green|blue|yellow|orange|pink|purple|gr[ae]y|(?:light|dark)\w+)(?=[\s;,)}])/gi;

/** The text of an attribute, as far as it is known without running the page. */
function text(attribute) {
  const parts = [attribute?.value]
    .flat()
    .filter((part) => part && part !== true);
  return parts
    .map((part) =>
      part.type === "Text"
        ? part.data
        : [
            ...JSON.stringify(part.expression ?? null).matchAll(
              /"value":"([^"]*)"/g,
            ),
          ]
            .map((match) => match[1])
            .join(" "),
    )
    .join(" ");
}

const find = (node, name) =>
  node.attributes?.find((a) => a.type === "Attribute" && a.name === name);

/** All problems in a file, as { rule, detail, line }. */
export function check(source, file) {
  const problems = [];
  const add = (rule, detail, index) =>
    problems.push({
      rule,
      detail: detail.trim().replace(/\s+/g, " ").slice(0, 80),
      line: source.slice(0, index).split("\n").length,
    });

  if (!COLORS.some((path) => file.startsWith(path))) {
    // without comments, and with the same positions
    const code = source.replace(
      /\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<=^|\s)\/\/.*/gm,
      (comment) => comment.replace(/[^\n]/g, " "),
    );
    for (const match of code.matchAll(COLOR))
      add("color", match[0], match.index);
    for (const [style] of code.matchAll(/<style[\s\S]*?<\/style>/g)) {
      const start = code.indexOf(style);
      for (const match of style.matchAll(NAMED))
        add("color", match[0], start + match.index);
    }
  }
  if (file.endsWith(".svx")) {
    // Markdown, which the parser of Svelte does not read
    for (const match of source.matchAll(/<(input|select|button|table)\b/g))
      add("raw-control", match[1], match.index);
    for (const match of source.matchAll(/\sstyle="[^"]*"/g))
      add("inline-style", match[0], match.index);
  }
  if (!file.endsWith(".svelte") || file.startsWith(COMPONENTS)) return problems;

  const labels = new Set();
  const fields = [];
  function visit(node, inLabel) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const child of node) visit(child, inLabel);
      return;
    }
    if (Array.isArray(node.attributes)) {
      const { name } = node;
      const type = text(find(node, "type"));
      const element = node.type === "RegularElement";
      if (
        element &&
        CONTROLS.includes(name) &&
        !(name === "input" && RAW_INPUTS.includes(type))
      )
        add("raw-control", name, node.start);
      for (const a of node.attributes) {
        if (element && a.type === "Attribute" && a.name === "style")
          add("inline-style", source.slice(a.start, a.end), a.start);
        if (a.type === "StyleDirective" && !a.name.startsWith("--"))
          add("inline-style", `style:${a.name}`, a.start);
        if (
          a.type === "ClassDirective" &&
          a.name.startsWith("btn") &&
          !BUTTONS.test(a.name)
        )
          add("button-class", a.name, a.start);
        if (a.type === "Attribute" && a.name === "class")
          for (const c of text(a).split(/\s+/))
            if (/^btn(-|$)/.test(c) && !BUTTONS.test(c))
              add("button-class", c, a.start);
      }
      if (name === "label") {
        labels.add(
          text(find(node, "for")) ||
            source.slice(find(node, "for")?.start, find(node, "for")?.end),
        );
        inLabel = true;
      }
      if (element && FIELDS.includes(name) && type !== "hidden" && !inLabel)
        fields.push(node);
      if (
        node.type === "Component" &&
        FIELD_COMPONENTS.includes(name) &&
        !hasName(node, "label")
      )
        add("label", name, node.start);
    }
    for (const [key, child] of Object.entries(node))
      if (key !== "attributes" && key !== "loc") visit(child, inLabel);
  }
  // "label" and "{label}" both count, a spread can contain it
  const hasName = (node, ...names) =>
    names.some((name) => find(node, name)) ||
    node.attributes.some((a) => a.type === "SpreadAttribute");

  visit(parse(source, { modern: true, filename: file }).fragment, false);
  for (const node of fields) {
    // <label for="x"> with id="x", or <label for={id}> with {id}
    const id = find(node, "id");
    const value =
      id &&
      source.slice(id.start, id.end).replace(/^id=/, "").replace(/["{}]/g, "");
    const forId = [...labels].some(
      (l) => l.replace(/^for=/, "").replace(/["{}]/g, "") === value,
    );
    if (!hasName(node, "aria-label", "aria-labelledby") && !(value && forId))
      add("label", node.name, node.start);
  }
  return problems;
}

/** Problems that are new, and entries of the list that are fixed. */
export function compare(found, list) {
  const count = {};
  for (const [file, problems] of Object.entries(found))
    for (const { rule, detail } of problems) {
      const key = `${file}\n${rule}\n${detail}`;
      count[key] = (count[key] ?? 0) + 1;
    }
  const allowed = {};
  for (const [file, byRule] of Object.entries(list))
    for (const [rule, details] of Object.entries(byRule))
      for (const [detail, n] of Object.entries(details))
        allowed[`${file}\n${rule}\n${detail}`] = n;
  const pick = (keys, test) => keys.filter(test).map((key) => key.split("\n"));
  return {
    added: pick(Object.keys(count), (key) => count[key] > (allowed[key] ?? 0)),
    fixed: pick(
      Object.keys(allowed),
      (key) => allowed[key] > (count[key] ?? 0),
    ),
  };
}

export function toList(found) {
  const list = {};
  for (const file of Object.keys(found).sort())
    for (const { rule, detail } of found[file]) {
      const details = ((list[file] ??= {})[rule] ??= {});
      details[detail] = (details[detail] ?? 0) + 1;
    }
  return list;
}

const fromList = (list) =>
  Object.fromEntries(
    Object.entries(list).map(([file, byRule]) => [
      file,
      Object.entries(byRule).flatMap(([rule, details]) =>
        Object.entries(details).flatMap(([detail, n]) =>
          Array.from({ length: n }, () => ({ rule, detail })),
        ),
      ),
    ]),
  );

function main() {
  const found = {};
  for (const path of globSync("src/**/*.{svelte,svx,ts,js,css}", {
    cwd: root,
  })) {
    const file = path.replaceAll("\\", "/");
    const problems = check(readFileSync(join(root, file), "utf8"), file);
    if (problems.length) found[file] = problems;
  }
  const list = JSON.parse(readFileSync(known, "utf8"));
  const { added, fixed } = compare(found, list);

  // somebody could also add an entry by hand
  const base = process.argv.indexOf("--base");
  if (base > 0) {
    const old = JSON.parse(readFileSync(process.argv[base + 1], "utf8"));
    const grown = compare(fromList(list), old).added;
    for (const entry of grown)
      console.error(`design-lint.json has a new entry: ${entry.join(" ")}`);
    if (grown.length) {
      process.exitCode = 1;
      return;
    }
  }

  if (process.argv.includes("--list"))
    for (const [file, problems] of Object.entries(found))
      for (const p of problems)
        console.log(`${file}:${p.line} ${p.rule}: ${p.detail}`);

  for (const [file, rule, detail] of added)
    for (const p of found[file].filter(
      (p) => p.rule === rule && p.detail === detail,
    ))
      console.error(`${file}:${p.line} ${rule}: ${detail}\n  ${rules[rule]}`);
  if (added.length) {
    console.error(
      "\nThese places are new, or there is one more of them than before.",
    );
    process.exitCode = 1;
    return;
  }
  if (fixed.length && process.argv.includes("--update")) {
    writeFileSync(known, `${JSON.stringify(toList(found), null, 2)}\n`);
  } else if (fixed.length) {
    for (const [file, rule, detail] of fixed)
      console.error(`${file} ${rule}: ${detail}`);
    console.error(
      "\nThese are fixed. Remove them with: npm run lint:design -- --update",
    );
    process.exitCode = 1;
    return;
  }
  const left = Object.values(found).reduce(
    (sum, problems) => sum + problems.length,
    0,
  );
  console.log(`Design rules: nothing new, ${left} old places left`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
