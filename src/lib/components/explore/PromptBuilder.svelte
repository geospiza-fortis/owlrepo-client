<script>
  import Button from "#lib/components/ui/Button.svelte";
  import CopyButton from "#lib/components/ui/CopyButton.svelte";
  import { templates } from "./templates.js";

  /**
   * @typedef {Object} Props
   * @property {any} [schema]
   * @property {string} [sql]
   * @property {any} [results]
   * @property {any} [error]
   */

  /** @type {Props} */
  let { schema = {}, sql = "", results = null, error = null } = $props();

  let promptPreview = $state(false);
  let resultsPreview = $state(false);

  const MAX_RESULT_ROWS = 100;
  // Views that alias the underlying tables — only show these to avoid redundancy
  const VIEW_NAMES = new Set(["items", "listing"]);

  function buildSchemaMarkdown() {
    let out = "## Database Schema\n\n";
    for (const [table, columns] of Object.entries(schema)) {
      if (!VIEW_NAMES.has(table)) continue;
      out += `### Table: ${table}\n`;
      out += "| Column | Type |\n|--------|------|\n";
      for (const col of columns) {
        out += `| ${col.name} | ${col.type} |\n`;
      }
      out += "\n";
    }
    return out;
  }

  function buildTemplatesMarkdown() {
    let out = "## Example Queries\n\n";
    for (const t of templates) {
      out += `### ${t.name}\n\`\`\`sql\n${t.sql}\n\`\`\`\n\n`;
    }
    return out;
  }

  function buildPromptMarkdown() {
    let out = buildSchemaMarkdown();
    out += buildTemplatesMarkdown();

    out +=
      "## Instructions\n" +
      "Write a DuckDB SQL query for the database above. " +
      "Use the schema and example queries as reference for available tables and columns. " +
      "Return only the SQL query.\n";

    return out;
  }

  function buildResultsMarkdown() {
    if (!results && !error) return "";

    let out = "";
    if (sql.trim()) {
      out += `## Query\n\`\`\`sql\n${sql}\n\`\`\`\n\n`;
    }

    if (error) {
      out += `## Error\n${error}\n`;
    }

    if (results) {
      const { columns, rows } = results;
      out += `## Results\n`;
      const capped = rows.slice(0, MAX_RESULT_ROWS);
      out += `| ${columns.join(" | ")} |\n`;
      out += `|${columns.map(() => "---").join("|")}|\n`;
      for (const row of capped) {
        out += `| ${row.map((v) => (v == null ? "" : String(v))).join(" | ")} |\n`;
      }
      if (rows.length > MAX_RESULT_ROWS) {
        out += `\n(showing ${MAX_RESULT_ROWS} of ${rows.length} rows)\n`;
      }
    }

    return out;
  }

  const copy = (text) => navigator.clipboard.writeText(text);
</script>

<CopyButton
  label="Copy Prompt"
  title="Copy schema and templates as an LLM prompt"
  copy={() => copy(buildPromptMarkdown())}
/>
<CopyButton
  label="Copy Results"
  title="Copy query results as a markdown table"
  disabled={!results && !error}
  copy={() => copy(buildResultsMarkdown())}
/>
<Button
  title="Preview the LLM prompt"
  expanded={promptPreview}
  onclick={() => {
    promptPreview = !promptPreview;
    resultsPreview = false;
  }}
>
  {promptPreview ? "Hide" : "Preview"} Prompt
</Button>
{#if results || error}
  <Button
    title="Preview the results markdown"
    expanded={resultsPreview}
    onclick={() => {
      resultsPreview = !resultsPreview;
      promptPreview = false;
    }}
  >
    {resultsPreview ? "Hide" : "Preview"} Results
  </Button>
{/if}

{#if promptPreview}
  <pre class="preview-block w-100 mt-2">{buildPromptMarkdown()}</pre>
{/if}

{#if resultsPreview && (results || error)}
  <pre class="preview-block w-100 mt-2">{buildResultsMarkdown()}</pre>
{/if}

<style>
  .preview-block {
    font-size: 0.8em;
    max-height: 400px;
    overflow-y: auto;
    border: 1px solid var(--owl-line);
    border-radius: 4px;
    padding: 0.75rem;
    white-space: pre-wrap;
    word-break: break-word;
  }
</style>
