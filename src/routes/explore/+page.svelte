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

  function colVals(results, colName) {
    const i = results.columns.indexOf(colName);
    return i === -1 ? null : results.rows.map((r) => r[i]);
  }

  function buildPlotData(results, config) {
    if (!results || !config.x) return null;

    // Whisker plot: pre-computed quartiles from named columns
    if (config.type === "whisker") {
      const x = colVals(results, config.x);
      const lowerfence = colVals(results, config.lowerfence || "lowerfence");
      const q1 = colVals(results, config.q1 || "q1");
      const median = colVals(results, config.median || "median");
      const q3 = colVals(results, config.q3 || "q3");
      const upperfence = colVals(results, config.upperfence || "upperfence");
      if (!x || !lowerfence || !q1 || !median || !q3 || !upperfence)
        return null;
      return [{ type: "box", x, lowerfence, q1, median, q3, upperfence }];
    }

    if (!config.y) return null;
    const xi = results.columns.indexOf(config.x);
    const yi = results.columns.indexOf(config.y);
    if (xi === -1 || yi === -1) return null;

    const xVals = results.rows.map((r) => r[xi]);
    const yVals = results.rows.map((r) => r[yi]);

    if (config.color) {
      const ci = results.columns.indexOf(config.color);
      if (ci !== -1) {
        const groups = {};
        results.rows.forEach((r) => {
          const key = String(r[ci] ?? "");
          if (!groups[key]) groups[key] = { x: [], y: [] };
          groups[key].x.push(r[xi]);
          groups[key].y.push(r[yi]);
        });
        return Object.entries(groups).map(([name, vals]) => ({
          x: vals.x,
          y: vals.y,
          name,
          type: config.type === "line" ? "scatter" : config.type,
          mode:
            config.type === "line"
              ? "lines"
              : config.type === "scatter"
                ? "markers"
                : undefined,
        }));
      }
    }

    return [
      {
        x: xVals,
        y: yVals,
        type: config.type === "line" ? "scatter" : config.type,
        mode:
          config.type === "line"
            ? "lines"
            : config.type === "scatter"
              ? "markers"
              : undefined,
      },
    ];
  }

  function buildPlotLayout(config) {
    return {
      xaxis: { title: { text: config.x || "" }, automargin: true },
      yaxis: {
        title: { text: config.type === "histogram" ? "count" : config.y },
      },
    };
  }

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
  // Chart data derived from results + config
  let plotData = $derived(
    chartVisible && results ? buildPlotData(results, chartConfig) : null,
  );
  let plotLayout = $derived(chartVisible ? buildPlotLayout(chartConfig) : {});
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
          {#if plotData}
            <Plot
              label="A {chartConfig.type} chart of the results"
              chart={() => ({ traces: plotData, layout: plotLayout })}
            />
          {/if}
        {/if}
      </div>
    </div>
  {/if}
</div>
