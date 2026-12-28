<script>
  import { untrack } from "svelte";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { track } from "#lib/analytics.js";
  import { resultsChart } from "#lib/charts.js";
  import { downloadJSON } from "#lib/download.js";
  import { executeQuery, openDatabase } from "#lib/duckdb.js";
  import { examples, questions } from "#lib/components/explore/questions.js";
  import {
    buildShareUrl,
    decode,
    encode,
  } from "#lib/components/explore/share.js";
  import ChartConfigurator from "#lib/components/explore/ChartConfigurator.svelte";
  import { PERIODS } from "#lib/components/explore/CoreScrolls.svelte";
  import PromptBuilder from "#lib/components/explore/PromptBuilder.svelte";
  import ResultsTable from "#lib/components/explore/ResultsTable.svelte";
  import SchemaPanel from "#lib/components/explore/SchemaPanel.svelte";
  import SqlEditor from "#lib/components/explore/SqlEditor.svelte";
  import LoadError from "#lib/components/LoadError.svelte";
  import Plot from "#lib/components/Plot.svelte";
  import Preload from "#lib/components/Preload.svelte";
  import Seo from "#lib/components/Seo.svelte";
  import Button from "#lib/components/ui/Button.svelte";
  import Choice from "#lib/components/ui/Choice.svelte";
  import CopyButton from "#lib/components/ui/CopyButton.svelte";
  import Loading from "#lib/components/ui/Loading.svelte";
  import Menu from "#lib/components/ui/Menu.svelte";

  const buttons = questions
    .filter(({ id }) => id)
    .map(({ id, name }) => ({
      value: id,
      label: name,
      href: `/explore?show=${id}`,
      click: id,
    }));

  // The address says what the page shows: a question, or a query of someone
  let isQuery = $state(false);
  let question = $derived.by(() => {
    if (isQuery) return null;
    const id = page.url.searchParams.get("show") ?? questions[0].id;
    return questions.find((other) => other.id === id) ?? questions[0];
  });
  // where the server has the answer
  let fastUrl = $derived(question?.isFast && `/api/v2/pages/${question.id}`);
  let sql = $state("");
  let chart = $state();
  let isEditing = $state(false);
  let years = $state();

  /** @type {import("#lib/duckdb.js").Schema} */
  let schema = $state.raw({});
  let results = $state.raw(null); // {columns, rows}
  let error = $state("");
  let failed = $state(false);
  // only the last query counts
  let latest = 0;
  /** @type {"own" | "template" | "shared"} */
  let kind;
  let isRunning = $derived(!question?.view && !results && !error && !failed);

  $effect(() => {
    const shared = decode(page.url.hash);
    untrack(() => show(shared));
  });

  function show(shared) {
    isQuery = !!shared;
    const next = shared ?? question;
    const isOwn = isEditing && next.sql === sql;
    kind = isOwn ? "own" : "shared";
    if (questions.some((other) => other.sql === next.sql)) kind = "template";
    if (next.chart || !isOwn)
      chart = next.chart ?? { type: "bar", x: null, y: null, color: null };
    sql = next.sql;
    results = null;
    error = "";
    failed = false;
    if (question?.view) latest++;
    else run();
  }

  async function run() {
    const current = ++latest;
    const query = sql;
    const source = await load(() =>
      fastUrl ? downloadJSON(fastUrl) : getDatabase(query),
    );
    if (!source || current !== latest) return;
    try {
      const answer =
        "conn" in source ? await executeQuery(source.conn, query) : source;
      if (current !== latest) return;
      // a shared query can be without a chart
      const known = (name) => answer.columns.includes(name) && name;
      chart.x = known(chart.x) || answer.columns[0];
      chart.y = known(chart.y) || (answer.columns[1] ?? chart.x);
      results = answer;
    } catch (err) {
      if (current !== latest) return;
      error = err.message || "Query failed";
    }
    track("run_query", { kind, result: error ? "error" : "ok" });
  }

  async function getDatabase(query) {
    const database = await openDatabase(query);
    schema = database.schema;
    return database;
  }

  async function load(download = getDatabase) {
    failed = false;
    try {
      return await download();
    } catch (err) {
      console.error(err);
      failed = true;
    }
  }

  const open = (next) => goto(`/explore#q=${encode(next)}`, { reset: false });
  const options = examples.map((example) => ({
    label: example.name,
    onclick: () => open(example),
  }));

  let figure = $derived(results && resultsChart(results, chart));
</script>

<Seo
  title="Explore"
  description="Charts of MapleLegends prices: core scrolls, the latest prices of scrolls, uploads, and your own queries."
/>

{#if fastUrl}<Preload href={fastUrl} />{/if}

<h1>Explore</h1>

<Choice label="Questions" grid options={buttons} value={question?.id} />
<p class="my-2">{question?.description ?? "The results of a query."}</p>

<div class="d-flex flex-wrap gap-2 mb-3">
  {#if question?.view}
    <Choice label="Time" options={PERIODS} bind:value={years} />
  {/if}
  <Button
    controls="query"
    expanded={isEditing}
    click="write_query"
    onclick={() => {
      isEditing = !isEditing;
      // for the names of the columns
      if (isEditing) load();
    }}
  >
    Write your own query
  </Button>
  <p class="ask">
    Question not here?
    <a href="/about/assistants" data-click="assistants"
      >Ask your AI assistant.</a
    >
  </p>
</div>

<div id="query">
  {#if isEditing}
    <div class="d-flex gap-2 mb-2 flex-wrap">
      <Menu label="Examples" {options} />
      <PromptBuilder {schema} />
      <SchemaPanel {schema} />
    </div>
    <SqlEditor bind:value={sql} {schema} on:run={() => open({ sql, chart })} />
    <div class="d-flex gap-2 my-2 flex-wrap">
      <Button
        look="primary"
        onclick={() => open({ sql, chart })}
        disabled={isRunning || !sql.trim()}
      >
        &#9654; Run (Ctrl+Enter)
      </Button>
      <CopyButton
        label="Share"
        title="Copy a link to this query"
        click="share_query"
        disabled={!sql.trim()}
        copy={() =>
          navigator.clipboard.writeText(
            buildShareUrl(location.origin, location.pathname, {
              sql,
              chart,
            }),
          )}
      />
    </div>
    {#if results}
      <ChartConfigurator columns={results.columns} bind:chartConfig={chart} />
    {/if}
  {/if}
</div>

{#if failed && (isEditing || !question?.view)}
  <LoadError
    what="The data for queries"
    retry={() => {
      if (isEditing) load();
      if (!question?.view) run();
    }}
  />
{/if}
{#if question?.view}
  <question.view bind:years />
{:else if isRunning}
  <Loading what="the results" />
  {#if !fastUrl && !schema.items}
    <p class="text-center">
      Loading the data. The first time, this is about 8 MB.
    </p>
  {/if}
{:else if results || error}
  <div class="row gx-3">
    {#if figure}
      <div class="col-lg-6">
        <Plot
          label="A {chart.type} chart of the results"
          height={figure.height}
          chart={() => figure}
        />
      </div>
    {/if}
    <div class="col-lg-6">
      <ResultsTable
        columns={results?.columns}
        rows={results?.rows}
        {error}
        {sql}
      />
    </div>
  </div>
{/if}

<style>
  /* next to the button, in two lines on a phone */
  .ask {
    flex: 1 1 10rem;
    align-self: center;
    margin: 0;
    color: var(--owl-quiet-text);
    font-size: 0.875rem;
  }
</style>
