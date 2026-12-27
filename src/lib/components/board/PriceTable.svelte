<script>
  import Table from "#lib/components/ui/Table.svelte";
  import { toSlug } from "#lib/slug.js";
  import { formatPrice } from "#lib/utils.js";

  /** @type {{ board: import("#lib/board.js").Board }} */
  let { board } = $props();

  // from 10m on, the decimals matter less than narrow columns
  const format = (price) =>
    price >= 9.95e6 ? `${Math.round(price / 1e6)}m` : formatPrice(price);
</script>

<section id={board.id}>
  <h2 class="visually-hidden">{board.title}</h2>
  <Table look="board">
    <thead>
      <tr>
        <th scope="col">{board.title}</th>
        {#each board.columns as column}
          <th scope="col">{column}</th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each board.rows as { type, stat, cells }, i (`${type} ${stat}`)}
        {@const isFirst = type !== board.rows[i - 1]?.type}
        <tr class:first={isFirst}>
          <th scope="row">
            <span class="name">
              <span class:type={stat}>
                <span class:visually-hidden={!isFirst}>{type}</span>
              </span>
              {#if stat}<span class="stat">{stat}</span>{/if}
            </span>
          </th>
          {#each cells as cell}
            {@const price = format(cell?.latest?.p50)}
            <td class:hit={cell?.isHit}>
              {#if price}
                <a
                  href="/items/{toSlug(cell.name)}"
                  data-item={cell.name}
                  class:fresh={cell.isFresh}
                  class:high={price.endsWith("m")}
                >
                  <span class="visually-hidden">{cell.name},</span
                  >{price}{#if cell.isFresh}<span class="visually-hidden"
                      >, recent</span
                    >{/if}
                </a>
              {:else}
                <span class="visually-hidden">no price</span>
              {/if}
            </td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </Table>
</section>

<style>
  section {
    scroll-margin-top: var(--jump);
  }
  section :global(table) {
    table-layout: fixed;
    width: 100%;
    font-size: var(--text);
    font-variant-numeric: tabular-nums;
    line-height: 1.25rem;
  }
  th {
    padding: 0;
    font-weight: normal;
  }
  thead th {
    position: sticky;
    z-index: 1;
    top: var(--bars);
    padding: 0.375rem var(--side) 0.375rem 0;
    /* a border does not stay with it */
    box-shadow: inset 0 -1px var(--owl-quiet-line);
    background: var(--bs-body-bg);
    color: var(--owl-quiet-text);
  }
  thead th:first-child {
    color: var(--owl-link);
    font-weight: bold;
  }
  thead th:not(:first-child) {
    width: var(--price);
    text-align: right;
  }
  .first > * {
    border-top: 1px solid var(--owl-board-line);
  }
  tbody tr:hover {
    background: var(--owl-table-row);
  }
  .name {
    display: flex;
    align-items: baseline;
  }
  .type {
    flex: 0 0 var(--type);
  }
  .stat {
    color: var(--owl-quiet-text);
    font-size: 0.85em;
    text-transform: uppercase;
  }
  tbody > tr > * {
    vertical-align: top;
  }
  tbody th {
    padding: var(--row) 0;
  }
  td {
    padding: 0;
  }
  td a {
    display: block;
    padding: var(--row) var(--side) var(--row) 0;
    color: var(--owl-board-old);
    text-align: right;
    white-space: nowrap;
  }
  td a:hover {
    background: var(--owl-board-hover);
    color: var(--bs-white);
    text-decoration: none;
  }
  td a[data-item]:focus-visible {
    outline-offset: -2px;
  }
  .high {
    background: var(--owl-board-high);
    font-weight: bold;
  }
  .fresh {
    color: var(--bs-white);
  }
  .fresh::before {
    content: "•";
    margin-right: 0.125rem;
    color: var(--owl-link);
  }
  .hit {
    box-shadow: inset 0 -2px var(--owl-link);
  }
</style>
