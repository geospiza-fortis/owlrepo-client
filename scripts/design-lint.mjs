// Checks that pages use the shared components and the tokens of the design.
//   node scripts/design-lint.mjs [folder]
// There is no list of exceptions. What the script cannot read, like a spread on an
// element, is refused.
import { globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "svelte/compiler";

// the only place for raw controls and tables
const COMPONENTS = "src/lib/components/ui/";
// the only places for color values
const COLORS = [
  "src/styles/tokens.css",
  "src/routes/_assets/darkly.bootstrap.css",
];

export const rules = {
  "raw-control": "Use the component from src/lib/components/ui instead",
  "inline-style": "Use a class, or style:--name for a value that is calculated",
  color: "Use a variable from src/styles/tokens.css",
  plotly: "Only src/lib/components/Plot.svelte draws. Give it a figure",
  "button-class":
    "Use the looks of the Button component, and write whole names of classes",
  label: "Give the field a label, or aria-label",
  unreadable:
    "Write the element and its attributes out, so that they can be checked",
};

// the only place that loads and calls Plotly, and its type
const PLOTLY = ["src/lib/components/Plot.svelte", "src/app.d.ts"];

const CONTROLS = ["input", "select", "button", "table"];
const RAW_INPUTS = ["file", "checkbox", "hidden"]; // no shared look is needed
const BUTTONS = /^btn(-(primary|outline-secondary|sm|group|group-sm|close))?$/;
const FIELDS = ["input", "select", "textarea"];
const FIELD_COMPONENTS = ["SearchField", "NumberField", "Select", "Slider"];

const NAMES =
  "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen".replaceAll(
    " ",
    "|",
  );
const COLOR =
  /(?<!href=["'])(?<![&.\w])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(\s*[\d.][^)]*\)/gi;
const NAMED = new RegExp(`(?<![\\w-])(?:${NAMES})(?![\\w-])`, "gi");
// for example { color: "red" }, as Plotly takes it
const NAMED_IN_SCRIPT = new RegExp(
  `(?<=color["']?\\s*[:=]\\s*["'\`])(?:${NAMES})(?=["'\`])`,
  "gi",
);
const DECLARATION = /(?<=[\w-]\s*:)[^:;{}]+(?=[;}])/g;

const blank = (text) => text.replace(/[^\n]/g, " ");

/** All pieces of text in an expression, also the ones that depend on a condition. */
function strings(node) {
  if (!node || typeof node !== "object") return [];
  if (node.type === "Literal") return [String(node.value)];
  if (node.type === "TemplateElement") return [node.value.cooked];
  return Object.values(node).flatMap(strings);
}

/** The parts of the value of an attribute. */
const parts = (attribute) =>
  [attribute?.value].flat().filter((part) => part && part !== true);

/** The text of an attribute, as far as it is known without running the page. */
const text = (attribute) =>
  parts(attribute)
    .flatMap((part) =>
      part.type === "Text" ? part.data : strings(part.expression),
    )
    .join(" ");

/** The value as it is written, where {id} is not the same as "id", but {"id"} is. */
const written = (attribute, source) =>
  parts(attribute)
    .map((part) =>
      part.type === "Text"
        ? part.data
        : part.expression.type === "Literal"
          ? part.expression.value
          : `{${source.slice(part.expression.start, part.expression.end)}}`,
    )
    .join("");

const find = (node, name) =>
  node.attributes.find((a) => a.type === "Attribute" && a.name === name);

// without comments, and with the same positions
const withoutComments = (source) =>
  source.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|(?<=^|\s)\/\/.*/gm, blank);

function findColors(source, file, add) {
  let code = withoutComments(source);
  const styles = file.endsWith(".css")
    ? [{ 0: code, index: 0 }]
    : [...code.matchAll(/<style[\s\S]*?<\/style>/g)];
  for (const { 0: style, index } of styles) {
    const values = style.replace(/"[^"]*"|'[^']*'|url\([^)]*\)/g, blank);
    for (const value of values.matchAll(DECLARATION))
      for (const pattern of [COLOR, NAMED])
        for (const match of value[0].matchAll(pattern))
          add("color", match[0], index + value.index + match.index);
    code =
      code.slice(0, index) + blank(style) + code.slice(index + style.length);
  }
  for (const pattern of [COLOR, NAMED_IN_SCRIPT])
    for (const match of code.matchAll(pattern))
      add("color", match[0], match.index);
}

// Markdown, which the parser of Svelte does not read
function checkMarkdown(source, add) {
  const code = source.replace(
    /<!--[\s\S]*?-->|```[\s\S]*?```|`[^`\n]*`/g,
    blank,
  );
  for (const match of code.matchAll(/<(input|select|button|table)\b/g))
    add("raw-control", match[1], match.index);
  // the line below the head of a table, like | --- | --- |
  for (const match of code.matchAll(/^(?=.*\|)[ \t|:-]*-[ \t|:-]*$/gm))
    add("raw-control", "table", match.index);
  for (const match of code.matchAll(
    /(?<=\s)style(:(?!--)[\w-]+|=("[^"]*"|'[^']*'|\S*))/g,
  ))
    add("inline-style", match[0], match.index);
}

function checkMarkup(source, file, add) {
  const labels = new Set();
  const fields = [];

  function visit(node, inLabel) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const child of node) visit(child, inLabel);
      return;
    }
    if (Array.isArray(node.attributes)) {
      checkNode(node, inLabel);
      if (node.name === "label") inLabel = true;
    }
    for (const [key, child] of Object.entries(node))
      if (key !== "attributes" && key !== "loc") visit(child, inLabel);
  }

  function checkNode(node, inLabel) {
    const { name } = node;
    const type = written(find(node, "type"), source);
    const element = node.type === "RegularElement";
    if (node.type === "SvelteElement")
      add("unreadable", "svelte:element", node.start);
    if (
      element &&
      CONTROLS.includes(name) &&
      !(name === "input" && RAW_INPUTS.includes(type)) &&
      !file.startsWith(COMPONENTS)
    )
      add("raw-control", name, node.start);

    for (const a of node.attributes) {
      if (element && a.type === "SpreadAttribute")
        add("unreadable", source.slice(a.start, a.end), a.start);
      if (element && a.type === "Attribute" && a.name === "style")
        add("inline-style", source.slice(a.start, a.end), a.start);
      if (a.type === "StyleDirective" && !a.name.startsWith("--"))
        add("inline-style", `style:${a.name}`, a.start);
      const classes =
        a.type === "ClassDirective"
          ? a.name
          : a.type === "Attribute" && a.name === "class"
            ? text(a)
            : "";
      // also in one piece, for example btn{"-danger"}
      const whole = a.name === "class" ? written(a, source) : "";
      const joined = whole.split(/\s+/).filter((c) => /^btn-[\w-]+$/.test(c));
      for (const c of new Set([...classes.split(/\s+/), ...joined]))
        if (/^btn(-|$)/.test(c) && !BUTTONS.test(c))
          add("button-class", c, a.start);
      // for example btn{on ? "-danger" : ""}
      if (/(?<![\w-])btn\$?\{/.test(whole))
        add("button-class", "btn{", a.start);
    }

    if (name === "label") labels.add(written(find(node, "for"), source));
    if (element && FIELDS.includes(name) && type !== "hidden" && !inLabel)
      fields.push(node);
    if (
      node.type === "Component" &&
      FIELD_COMPONENTS.includes(name) &&
      !written(find(node, "label"), source).trim()
    )
      add("label", name, node.start);
  }

  visit(parse(source, { modern: true, filename: file }).fragment, false);
  for (const node of fields) {
    const has = (name) => written(find(node, name), source);
    const id = has("id");
    if (
      !has("aria-label").trim() &&
      !has("aria-labelledby").trim() &&
      !(id && labels.has(id))
    )
      add("label", node.name, node.start);
  }
}

/** All problems in a file, as { rule, detail, line }. */
export function check(source, file) {
  const problems = [];
  const add = (rule, detail, index) =>
    problems.push({
      rule,
      detail: detail.trim().replace(/\s+/g, " ").slice(0, 80),
      line: source.slice(0, index).split("\n").length,
    });
  if (!COLORS.includes(file)) findColors(source, file, add);
  if (!PLOTLY.includes(file))
    for (const { 0: name, index } of withoutComments(source).matchAll(
      /\w*Plotly\w*|plotly[-.]|plot\.ly/g,
    ))
      add("plotly", name, index);
  if (file.endsWith(".svx")) checkMarkdown(source, add);
  if (file.endsWith(".svelte")) checkMarkup(source, file, add);
  return problems;
}

// older versions of Node would check nothing, and report no problem
if (import.meta.main === undefined)
  throw new Error("This needs Node 22.18, 24.2 or newer");
if (import.meta.main) {
  const root =
    process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), "..");
  const files = globSync("src/**/*.{svelte,svx,ts,js,css}", { cwd: root });
  let count = 0;
  for (const path of files.sort()) {
    const file = path.replaceAll("\\", "/");
    for (const { rule, detail, line } of check(
      readFileSync(join(root, file), "utf8"),
      file,
    )) {
      console.error(`${file}:${line} ${rule}: ${detail}\n  ${rules[rule]}`);
      count++;
    }
  }
  console.log(`Design rules: ${files.length} files, ${count} problems`);
  // no files means that the folder is wrong
  if (count || !files.length) process.exitCode = 1;
}
