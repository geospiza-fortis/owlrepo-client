<script>
  import { formatPrice } from "$lib/utils.js";
  import { goto } from "$app/navigation";
  import { toSlug } from "$lib/slug.js";
  import Plot from "$lib/components/Plot.svelte";
  /**
   * @typedef {Object} Props
   * @property {any} row
   * @property {any} id
   * @property {any} metric
   * @property {number} [age]
   */

  /** @type {Props} */
  let { row, id, metric, age = 28 } = $props();

  let showTooltip = $state(false);
</script>

<tr
  {id}
  data-item={row.search_item}
  onmouseenter={() => (showTooltip = true)}
  onmouseleave={() => (showTooltip = false)}
  onclick={() => {
    goto(`/items/${toSlug(row.search_item)}`);
  }}
>
  <td class="category-cell">
    <a href="/items/{toSlug(row.search_item)}" title={row.search_item}>
      {row.category.replace("one-handed", "1h").replace("two-handed", "2h")}
    </a>
    {#if showTooltip}
      <div class="tooltip-overlay">
        <div class="tooltip-content">
          <b>{row.search_item}</b>
          <Plot
            data={row}
            transform={(r) => {
              return [
                {
                  type: "box",
                  name: r.search_item,
                  q1: [r.p25.toPrecision(2)],
                  median: [r.p50.toPrecision(2)],
                  q3: [r.p75.toPrecision(2)],
                  lowerfence: [r.p0.toPrecision(2)],
                  upperfence: [r.p100.toPrecision(2)],
                  mean: [r.mean.toPrecision(2)],
                  sd: [r.std.toPrecision(2)],
                  orientation: "h",
                },
              ];
            }}
            layout={{
              height: 100,
              margin: {
                l: 0,
                r: 0,
                b: 25,
                t: 25,
              },
            }}
          />
          <div>
            Updated {row.days_since_update} days ago ({row.search_item_timestamp.slice(
              0,
              10,
            )}) with {row.search_results} results and history of {row.n_owled} owls.
          </div>
        </div>
      </div>
    {/if}
  </td>
  <td>{row.stat}</td>
  <td>
    <span class:old={row.days_since_update > age}>
      {formatPrice(row[metric])}
    </span>
  </td>
</tr>

<style>
  td {
    color: #000;
  }
  tr {
    cursor: pointer;
  }
  .category-cell > a {
    color: inherit;
  }
  .old {
    font-style: italic;
    opacity: 0.65;
  }
  .category-cell {
    position: relative;
  }
  .tooltip-overlay {
    position: absolute;
    top: 100%;
    left: 0;
    z-index: 1000;
    background-color: rgba(0, 0, 0, 0.9);
    border-radius: 4px;
    width: 350px;
  }
  .tooltip-content {
    color: #fff;
    padding: 0.5em;
  }
</style>
