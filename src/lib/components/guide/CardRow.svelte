<script>
  import { formatAge } from "#lib/age.js";
  import { isNumber } from "#lib/missing.js";
  import { formatPrice } from "#lib/utils.js";
  import { goto } from "$app/navigation";
  import { toSlug } from "#lib/slug.js";
  import SummaryBox from "#lib/components/SummaryBox.svelte";
  /**
   * @typedef {Object} Props
   * @property {any} row
   * @property {any} metric
   * @property {number} [age]
   */

  /** @type {Props} */
  let { row, metric, age = 28 } = $props();

  let isOld = $derived(row.days_since_update > age);
  let showTooltip = $state(false);
</script>

<tr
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
          {#if isNumber(row.p50)}<SummaryBox summary={row} />{/if}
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
  <td class="age">{isOld ? formatAge(row.days_since_update) : ""}</td>
  <td class="price">
    <span class:old={isOld}>{formatPrice(row[metric])}</span>
  </td>
</tr>

<style>
  td {
    color: var(--owl-card-text);
  }
  tr {
    cursor: pointer;
  }
  .category-cell > a {
    color: inherit;
  }
  .old {
    font-style: italic;
    opacity: 0.75;
  }
  .price {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .age {
    text-align: right;
    font-size: 0.875rem;
    /* on the line of the price */
    line-height: 1.5rem;
  }
  /* only where the cards are in one column */
  @media (min-width: 550px) {
    .age {
      display: none;
    }
  }
  .category-cell {
    position: relative;
  }
  .tooltip-overlay {
    position: absolute;
    top: 100%;
    left: 0;
    z-index: 1000;
    background-color: var(--owl-hover-box);
    border-radius: 4px;
    width: 350px;
  }
  .tooltip-content {
    color: var(--bs-white);
    padding: 0.5em;
  }
</style>
