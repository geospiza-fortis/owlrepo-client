<script>
  import { track } from "#lib/analytics.js";
  import Button from "#lib/components/ui/Button.svelte";
  import CopyButton from "#lib/components/ui/CopyButton.svelte";
  import { onMount } from "svelte";
  import {
    getDB,
    fetchData,
    loadData,
    getSchema,
    executeQuery,
  } from "#lib/duckdb.js";
  import {
    encode,
    decode,
    buildShareUrl,
  } from "#lib/components/explore/share.js";
  import { exploreFigure } from "#lib/chart/explore.js";
  import Plot from "#lib/components/Plot.svelte";
  import SqlEditor from "#lib/components/explore/SqlEditor.svelte";
  import ResultsTable from "#lib/components/explore/ResultsTable.svelte";
  import ChartConfigurator from "#lib/components/explore/ChartConfigurator.svelte";
  import TemplateQueries from "#lib/components/explore/TemplateQueries.svelte";
  import SchemaPanel from "#lib/components/explore/SchemaPanel.svelte";
  import PromptBuilder from "#lib/components/explore/PromptBuilder.svelte";

  let sql = $state(`SELECT search_item, mean, p50, search_results
FROM items
WHERE mean IS NOT NULL
ORDER BY mean DESC
LIMIT 25`);
  let results = $state(null); // {columns, rows}
  let error = $state(null);
  let isRunning = $state(false);
  let isLoading = $state(true);
  let loadError = $state(null);
  let schema = $state({});
  let conn = null;
  let chartVisible = $state(true);
  let chartConfig = $state({
    type: "bar",
    x: "search_item",
    y: "mean",
    color: null,
  });
  let editor = $state();

  onMount(async () => {
    try {
      const [db, data] = await Promise.all([getDB(), fetchData()]);
      conn = await db.connect();
      await loadData(conn, data);
      schema = await getSchema(conn);
      isLoading = false;

      // Check URL fragment for shared query
      const shared = decode(window.location.hash);
      if (shared) {
        sql = shared.sql;
        if (editor) editor.setValue(shared.sql);
        if (shared.chart) {
          chartConfig = shared.chart;
          chartVisible = true;
        }
        await runQuery("shared");
      }
    } catch (e) {
      isLoading = false;
      loadError = e.message || "Failed to initialize DuckDB";
      track("load_error", { what: "Explore" });
    }
  });

  /** @param {"own" | "template" | "shared"} [kind] */
  async function runQuery(kind = "own") {
    if (isLoading || !sql.trim()) return;
    isRunning = true;
    error = null;
    results = null;

    try {
      results = await executeQuery(conn, sql);
      track("run_query", { kind, result: "ok" });

      // Update URL fragment
      const state = { sql };
      if (chartVisible) state.chart = chartConfig;
      history.replaceState(null, "", `#q=${encode(state)}`);
    } catch (e) {
      error = e.message || "Query failed";
      if (!results) track("run_query", { kind, result: "error" });
    } finally {
      isRunning = false;
    }
  }

  function share() {
    const state = { sql };
    if (chartVisible) state.chart = chartConfig;
    const url = buildShareUrl(
      window.location.origin,
      window.location.pathname,
      state,
    );
    return navigator.clipboard.writeText(url);
  }

  async function handleTemplateSelect(e) {
    const { sql: templateSql, chart } = e.detail;
    sql = templateSql;
    if (editor) editor.setValue(templateSql);
    if (chart) {
      chartConfig = chart;
      chartVisible = true;
    }
    await runQuery("template");
  }

  let figure = $derived(results && exploreFigure(results, chartConfig));
</script>

<svelte:head>
  <title>SQL Explorer | OwlRepo</title>
</svelte:head>

<div>
  <h1>SQL Explorer</h1>
  <div class="d-flex gap-2 mb-3 flex-wrap">
    <TemplateQueries on:select={handleTemplateSelect} />
    <CopyButton
      label="Share"
      title="Copy a link to this query"
      click="share_query"
      copy={share}
    />
    <PromptBuilder {schema} {sql} {results} {error} />
  </div>

  {#if loadError}
    <div class="alert alert-danger">{loadError}</div>
  {:else}
    <div class="row gx-3">
      <!-- Left column: schema, editor, controls, results table -->
      <div class="col-lg-6 mb-3">
        <SchemaPanel {schema} />

        <SqlEditor
          bind:value={sql}
          {schema}
          on:run={() => runQuery()}
          bind:this={editor}
        />

        <div class="d-flex gap-2 mt-2 mb-3">
          <Button
            look="primary"
            onclick={() => runQuery()}
            disabled={isRunning || isLoading}
          >
            {#if isRunning}
              <span class="spinner-border spinner-border-sm me-1" role="status"
              ></span>
              Running...
            {:else if isLoading}
              <span class="spinner-border spinner-border-sm me-1" role="status"
              ></span>
              Loading data...
            {:else}
              &#9654; Run (Ctrl+Enter)
            {/if}
          </Button>
          <Button
            click="toggle_chart"
            onclick={() => (chartVisible = !chartVisible)}
          >
            {chartVisible ? "Hide Chart" : "Show Chart"}
          </Button>
        </div>

        <ResultsTable columns={results?.columns} rows={results?.rows} {error} />
      </div>

      <!-- Right column: chart config + plot -->
      <div class="col-lg-6">
        {#if chartVisible}
          <ChartConfigurator
            columns={results?.columns || []}
            bind:chartConfig
            bind:visible={chartVisible}
          />
          {#if figure}
            <Plot
              label="A {chartConfig.type} chart of the results, which are also in the table"
              height={450}
              figure={() => figure}
            />
          {/if}
        {/if}
      </div>
    </div>
  {/if}
</div>
