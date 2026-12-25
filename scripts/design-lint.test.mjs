import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { check } from "./design-lint.mjs";

const page = "src/routes/example/+page.svelte";
const found = (source, file = page) =>
  check(source, file).map(({ rule, detail }) => `${rule}: ${detail}`);

const bad = {
  '<input aria-label="Search" />': ["raw-control: input"],
  '<button type="button">Go</button>': ["raw-control: button"],
  "<table><tbody></tbody></table>": ["raw-control: table"],
  "{#if a}<label>A <select></select></label>{/if}": ["raw-control: select"],
  '<p style="color: inherit">x</p>': ['inline-style: style="color: inherit"'],
  "<p style:height={h}>x</p>": ["inline-style: style:height"],
  "<style>p { color: #FF3E00; }</style>": ["color: #FF3E00"],
  "<style>p { border: 1px solid lightgray; }</style>": ["color: lightgray"],
  '<script>const RED = "rgba(1, 2, 3, 0.5)";</script>': [
    "color: rgba(1, 2, 3, 0.5)",
  ],
  '<a class="btn btn-warning" href="/">x</a>': ["button-class: btn-warning"],
  '<a class="btn {on ? "btn-success" : "btn-primary"}" href="/">x</a>': [
    "button-class: btn-success",
  ],
  '<a class={["btn", on && "btn-info"]} href="/">x</a>': [
    "button-class: btn-info",
  ],
  '<a class="btn" class:btn-danger={on} href="/">x</a>': [
    "button-class: btn-danger",
  ],
  '<input type="file" />': ["label: input"],
  '<label for="b">B</label><input type="file" id="a" />': ["label: input"],
  "<textarea></textarea>": ["label: textarea"],
  "<SearchField bind:value />": ["label: SearchField"],
  '<SearchField label="" />': ["label: SearchField"],
  "<SearchField {...props} />": ["label: SearchField"],
  '<textarea aria-label=""></textarea>': ["label: textarea"],
  '<label for={id}>A</label><textarea id="id"></textarea>': ["label: textarea"],
  '<p {...{ style: "display: none" }}>x</p>': [
    'unreadable: {...{ style: "display: none" }}',
  ],
  '<svelte:element this={"input"} />': ["unreadable: svelte:element"],
  "<a class={`btn btn-danger`} href='/'>x</a>": ["button-class: btn-danger"],
  // half a name cannot be found by a search either
  "<a class=\"btn btn-{on ? 'primary' : 'danger'}\" href='/'>x</a>": [
    "button-class: btn-",
  ],
  '<input type={kind ?? "hidden"} />': ["raw-control: input", "label: input"],
  "<a class=\"btn{on ? '-danger' : '-primary'}\" href='/'>x</a>": [
    "button-class: btn{",
  ],
  '<input type="checkbox" aria-label={""} />': ["label: input"],
  '<input type="checkbox" aria-label=" " />': ["label: input"],
  // spaces count here, as in a browser
  '<input type="hidden " />': ["raw-control: input", "label: input"],
  '<label for="x ">X</label><textarea id="x"></textarea>': ["label: textarea"],
  "<a class=\"btn{'-danger'}\" href='/'>x</a>": ["button-class: btn-danger"],
  "<style>p { color:red }</style>": ["color: red"],
  "<style>p { background: rebeccapurple; }</style>": ["color: rebeccapurple"],
  "<style>p { color: oklch(0.7 0.1 200); }</style>": [
    "color: oklch(0.7 0.1 200)",
  ],
  '<Plot layout={{ font: { color: "red" } }} />': ["color: red"],
};
for (const [source, expected] of Object.entries(bad))
  test(`finds ${source}`, () => assert.deepEqual(found(source), expected));

const good = [
  '<SearchField label="Search items" bind:value />',
  "<Select {label} {options} bind:value />",
  '<Button look="secondary" onclick={go}>Go</Button>',
  '<a class="btn btn-outline-secondary btn-sm" href="/">x</a>',
  '<label>File <input type="file" /></label>',
  '<label for="a">A</label><input type="file" id="a" />',
  "<label for={id}>A</label><textarea {id}></textarea>",
  '<input type="hidden" />',
  "<p style:--count={n}>x</p>",
  "<style>/* #fff */ p { color: var(--owl-link); }</style>",
  "<span>&#9654; &#9432;</span>",
  '<script>import a from "#lib/a.js"; // #333\n</script>',
  "<!-- <button>old</button> #333 -->",
  '<label for="file-{id}">A</label><textarea id="file-{id}"></textarea>',
  '<label for="message">A</label><textarea id={"message"}></textarea>',
  "<style>p { background: url(/red.png); } p::after { content: 'red'; }</style>",
  '<a href="#abc" class:btnGroup={on}>red</a>',
  "<style>#add { font-weight: lighter; } a:hover { white-space: nowrap; }</style>",
];
for (const source of good)
  test(`accepts ${source}`, () => assert.deepEqual(found(source), []));

test("the shared components may use raw elements, but nothing else", () => {
  const file = "src/lib/components/ui/Button.svelte";
  assert.deepEqual(found('<button class="btn">x</button>', file), []);
  assert.deepEqual(
    found(
      '<button class="btn btn-danger" style:width={w}>x</button><textarea></textarea>',
      file,
    ),
    [
      "button-class: btn-danger",
      "inline-style: style:width",
      "label: textarea",
    ],
  );
  assert.deepEqual(found("<style>p { color: #333; }</style>", file), [
    "color: #333",
  ]);
});

test("only the tokens and the theme have colors", () => {
  const css = ":root { --owl-a: #333; }";
  assert.deepEqual(found(css, "src/styles/tokens.css"), []);
  assert.deepEqual(found(css, "src/routes/_assets/darkly.bootstrap.css"), []);
  assert.deepEqual(found(css, "src/routes/_assets/new.css"), ["color: #333"]);
});

test("only Plot.svelte uses Plotly", () => {
  const code = "// Plotly\nwindow.Plotly.react(a);";
  assert.deepEqual(found(code, "src/lib/chart/a.ts"), ["plotly: Plotly"]);
  const script = '<script>load("https://cdn.plot.ly/a.js");</script>';
  assert.deepEqual(found(script, "src/routes/a.svelte"), ["plotly: plot.ly"]);
  assert.deepEqual(found(script, "src/lib/components/Plot.svelte"), []);
});

test("Markdown pages and TypeScript", () => {
  assert.deepEqual(
    found(
      "# A\n<img style='padding: 3px' />\n<table>\n`<button>`\n<!-- <p style=\"a\"> -->",
      "src/lib/docs/a.svx",
    ),
    ["raw-control: table", "inline-style: style='padding: 3px'"],
  );
  assert.deepEqual(
    found("---\ntitle: a\n---\n\n| a | b |\n|---|:--|\n| 1 | 2 |", "src/a.svx"),
    ["raw-control: table"],
  );
  assert.deepEqual(found("| a |\n| - |\n| 1 |", "src/a.svx"), [
    "raw-control: table",
  ]);
  assert.deepEqual(
    found(
      '<p style:width="40px" style:--a="1">x</p>\n\n- a | b\n',
      "src/a.svx",
    ),
    ["inline-style: style:width"],
  );
  assert.deepEqual(found('const a = "#ffaebf";', "src/lib/a.ts"), [
    "color: #ffaebf",
  ]);
});

test("the command fails if there is a problem, or nothing to check", () => {
  const folder = mkdtempSync(join(tmpdir(), "design-"));
  const run = () =>
    spawnSync(process.execPath, [
      fileURLToPath(new URL("design-lint.mjs", import.meta.url)),
      folder,
    ]);
  try {
    assert.equal(run().status, 1);
    mkdirSync(join(folder, "src"));
    writeFileSync(join(folder, "src/a.svelte"), "<p>x</p>");
    assert.equal(run().status, 0);
    writeFileSync(join(folder, "src/b.svelte"), "<p>x</p>\n<table></table>");
    const { status, stderr } = run();
    assert.equal(status, 1);
    assert.match(String(stderr), /^src\/b\.svelte:2 raw-control: table/);
  } finally {
    rmSync(folder, { recursive: true });
  }
});
