<script>
  import { isItem } from "#lib/charts.js";
  import { toSlug } from "#lib/slug.js";
  import { formatPrice } from "#lib/utils.js";
  import CopyButton from "../ui/CopyButton.svelte";
  import Table from "../ui/Table.svelte";

  /**
   * @typedef {Object} Props
   * @property {any} [columns]
   * @property {any} [rows]
   * @property {any} [error]
   * @property {string} [sql] - the query, to copy it with the results
   */

  /** @type {Props} */
  let { columns = null, rows = null, error = null, sql = "" } = $props();

  const MAX_DISPLAY_ROWS = 500;
  const MAX_COPIED_ROWS = 100;
  const PRICE = /price|mean|median|average|std|spread|fence|^[pq]\d+$/;

  let displayRows = $derived(
    rows && rows.length > MAX_DISPLAY_ROWS
      ? rows.slice(0, MAX_DISPLAY_ROWS)
      : rows,
  );
  let truncated = $derived(rows && rows.length > MAX_DISPLAY_ROWS);

  function toMarkdown() {
    const line = (cells) => `| ${cells.join(" | ")} |\n`;
    let out = `## Query\n\`\`\`sql\n${sql}\n\`\`\`\n\n`;
    if (error) return `${out}## Error\n${error}\n`;
    out += `## Results\n${line(columns)}${line(columns.map(() => "---"))}`;
    // join leaves out missing values
    out += rows.slice(0, MAX_COPIED_ROWS).map(line).join("");
    if (rows.length > MAX_COPIED_ROWS)
      out += `\n(showing ${MAX_COPIED_ROWS} of ${rows.length} rows)\n`;
    return out;
  }
</script>

{#snippet copyButton()}
  <CopyButton
    label="Copy Results"
    title="Copy the query and its results as a table in Markdown"
    copy={() => navigator.clipboard.writeText(toMarkdown())}
  />
{/snippet}

{#if error}
  <div class="alert alert-danger mt-2">
    <strong>Error:</strong>
    {error}
  </div>
  {@render copyButton()}
{:else if columns && rows}
  <div class="d-flex align-items-center justify-content-between mb-1">
    <span class="small text-muted">
      {rows.length} row{rows.length !== 1 ? "s" : ""}
      {#if truncated}
        (showing first {MAX_DISPLAY_ROWS})
      {/if}
    </span>
    {@render copyButton()}
  </div>
  <Table look="scroll">
    <thead>
      <tr>
        {#each columns as col}
          <th>{col}</th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each displayRows as row}
        <tr>
          {#each row as cell, i}
            {#if cell && isItem(columns[i])}
              <td class="text-wrap">
                <a href="/items/{toSlug(String(cell))}">{cell}</a>
              </td>
            {:else if typeof cell === "number" && PRICE.test(columns[i])}
              <td title={cell.toLocaleString("en")}>{formatPrice(cell)}</td>
            {:else}
              <td>{cell ?? ""}</td>
            {/if}
          {/each}
        </tr>
      {/each}
    </tbody>
  </Table>
{/if}
