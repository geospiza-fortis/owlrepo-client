import assert from "node:assert/strict";
import { test } from "node:test";
import { check, compare, toList } from "./design-lint.mjs";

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
];
for (const source of good)
  test(`accepts ${source}`, () => assert.deepEqual(found(source), []));

test("the shared components may use raw elements, but not colors", () => {
  const file = "src/lib/components/ui/Button.svelte";
  assert.deepEqual(found('<button class="btn">x</button>', file), []);
  assert.deepEqual(found("<style>p { color: #333; }</style>", file), [
    "color: #333",
  ]);
  assert.deepEqual(
    found(":root { --owl-a: #333; }", "src/lib/components/ui/tokens.css"),
    [],
  );
});

test("Markdown pages and TypeScript", () => {
  assert.deepEqual(
    found('# A\n<img style="padding: 3px" />\n<table>', "src/lib/docs/a.svx"),
    ["raw-control: table", 'inline-style: style="padding: 3px"'],
  );
  assert.deepEqual(found('const a = "#ffaebf";', "src/lib/a.ts"), [
    "color: #ffaebf",
  ]);
});

test("the list only gets shorter", () => {
  const two = {
    [page]: check('<input aria-label="a" /><input aria-label="b" />', page),
  };
  const one = { [page]: check('<input aria-label="a" />', page) };
  const entry = [page, "raw-control", "input"];
  assert.deepEqual(compare(two, toList(two)), { added: [], fixed: [] });
  assert.deepEqual(compare(two, toList(one)), { added: [entry], fixed: [] });
  assert.deepEqual(compare(one, toList(two)), { added: [], fixed: [entry] });
  assert.deepEqual(compare({}, toList(one)), { added: [], fixed: [entry] });
});
