<script>
  import { afterNavigate, goto } from "$app/navigation";
  import { navigating } from "$app/state";
  import { onDestroy } from "svelte";
  import { noteSearch } from "#lib/analytics.js";
  import { formatPrice } from "#lib/utils.js";
  import Seo from "#lib/components/Seo.svelte";
  import FeedbackLink from "#lib/components/FeedbackLink.svelte";
  import LoadError from "#lib/components/LoadError.svelte";
  import Choice from "#lib/components/ui/Choice.svelte";
  import Pagination from "#lib/components/ui/Pagination.svelte";
  import PageSearch from "#lib/components/PageSearch.svelte";
  import Table from "#lib/components/ui/Table.svelte";

  let { data } = $props();

  let searchInput = $state(data.q);
  let debounceTimer;
  let isLate = false;
  const isLeaving = () => navigating.to && navigating.type !== "goto";
  // links and the back button change the search too, but do not disturb typing
  afterNavigate(({ type }) => {
    if (type === "goto") {
      // show the first results
      scrollTo(0, 0);
    } else if (type === "enter" ? searchInput !== data.q : isLate) {
      // typed before the scripts or this page were there
      handleSearch();
    } else {
      cancel();
      searchInput = data.q;
    }
    isLate = false;
  });
  const cancel = () => clearTimeout(debounceTimer);
  onDestroy(cancel);

  $effect(() => {
    if (!data.failed) noteSearch(data.q, data.totalItems);
  });

  // columns that do not fit on a phone
  const WIDE = "d-none d-md-table-cell";
  const columns = [
    { label: "Item", field: "search_item" },
    {
      label: "Updated",
      field: "search_item_timestamp",
      align: "text-nowrap",
      format: formatDate,
    },
    {
      label: "Uploads",
      field: "n_owled",
      align: "text-end",
      format: (value) => value,
    },
    {
      label: "Results",
      field: "search_results",
      align: `text-end ${WIDE}`,
      format: (value) => value,
    },
    { label: "min", field: "p0", align: `text-end ${WIDE}` },
    { label: "p25", field: "p25", align: `text-end ${WIDE}` },
    { label: "median", field: "p50", align: "text-end" },
    { label: "average", field: "mean", align: `text-end ${WIDE}` },
    { label: "max", field: "p100", align: `text-end ${WIDE}` },
  ];

  /** @param {{ q?: string, page?: number, sort?: string, dir?: string }} [query] */
  function buildHref({ q, page, sort, dir } = {}) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (page > 1) params.set("page", String(page));
    if (sort) params.set("sort", sort);
    if (dir) params.set("dir", dir);
    const qs = params.toString();
    return `/items${qs ? "?" + qs : ""}`;
  }

  function handleSearch() {
    cancel();
    debounceTimer = setTimeout(() => {
      // do not take people back who already go somewhere else
      if (isLeaving()) return;
      // keep typing in the search box
      const order = data.isChosen ? { sort: data.sort, dir: data.dir } : {};
      goto(buildHref({ q: searchInput, ...order }), { reset: false });
    }, 300);
  }

  let sortHrefs = $derived(
    Object.fromEntries(
      columns.map((col) => {
        const newDir =
          data.sort === col.field && data.dir === "desc" ? "asc" : "desc";
        return [
          col.field,
          buildHref({ q: data.q, sort: col.field, dir: newDir }),
        ];
      }),
    ),
  );

  let orders = $derived(
    [
      { label: "Most uploads", value: "n_owled", click: "order_uploads" },
      {
        label: "Newest first",
        value: "search_item_timestamp",
        click: "order_newest",
      },
    ].map((order) => ({
      ...order,
      href: buildHref({ q: data.q, sort: order.value, dir: "desc" }),
    })),
  );

  function formatDate(ts) {
    return ts ? ts.slice(0, 10) : "";
  }

  function pageHref(p) {
    return buildHref({ q: data.q, page: p, sort: data.sort, dir: data.dir });
  }
</script>

<Seo
  title="Items"
  description="Browse tracked item prices on OwlRepo. {data.totalItems} items with current market data."
  canonicalPath="/items"
/>

<h1 class="visually-hidden">Items</h1>

<div class="controls page-top">
  <PageSearch
    label="Search items"
    bind:value={searchInput}
    oninput={() => {
      isLate = isLeaving();
      handleSearch();
    }}
  />
  {#if !data.failed}
    <span role="status">
      {data.totalItems} items
      {#if data.q}&mdash; filtered by "{data.q}"{/if}
    </span>
    <Choice
      label="Order"
      value={data.dir === "desc" ? data.sort : undefined}
      options={orders}
    />
    <span class="legend">
      Older than
      <span class="age-2">2 weeks</span>,
      <span class="age-4">4 weeks</span>,
      <span class="age-6">6 weeks</span>
    </span>
  {/if}
</div>

{#if data.failed}
  <LoadError what="The items" />
{:else}
  <Table>
    <thead>
      <tr>
        {#each columns as { label, field, align = "" }}
          <th
            class={align}
            data-click="sort_{field}"
            aria-sort={data.sort !== field
              ? undefined
              : data.dir === "asc"
                ? "ascending"
                : "descending"}
          >
            <a href={sortHrefs[field]}>
              {label}
              {#if data.sort === field}
                <span class="arrow" aria-hidden="true"
                  >{data.dir === "asc" ? "▲" : "▼"}</span
                >
              {/if}
            </a>
          </th>
        {/each}
      </tr>
    </thead>
    <tbody data-first-row={(data.page - 1) * 20 + 1}>
      {#each data.items as item}
        <tr>
          {#each columns as { field, align = "", format = formatPrice }}
            <td class={align}>
              {#if field === "search_item"}
                <a href="/items/{item.slug}">{item.search_item}</a>
              {:else if field === "search_item_timestamp" && item.olderThan}
                <span class="age-{item.olderThan}">{format(item[field])}</span>
                <span class="visually-hidden">
                  (older than {item.olderThan} weeks)
                </span>
              {:else}
                {format(item[field])}
              {/if}
            </td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </Table>

  {#if !data.items.length}
    <p>
      No items match your search. <a href="/items">Show all items</a> ·
      <FeedbackLink kind="missing" message={`I could not find "${data.q}".`}
        >Missing an item?</FeedbackLink
      >
    </p>
  {/if}
{/if}

{#if data.totalPages > 1}
  <Pagination
    label="Items pagination"
    page={data.page}
    total={data.totalPages}
    href={pageHref}
  />
{/if}

{#if data.lastModified}
  <p class="text-end">
    <i>Last modified {formatDate(data.lastModified)}</i>
  </p>
{/if}

<p>
  The best way to help is to <a href="/upload">upload owl searches</a>, above
  all for items with old prices. Explore shows which scrolls are
  <a href="/explore?show=worth-uploading">worth uploading</a>.
</p>

<style>
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 0.75rem;
    margin-bottom: 0.75rem;
  }
  /* at the end of the line on a computer */
  @media (min-width: 992px) {
    .legend {
      margin-left: auto;
    }
  }
  th a {
    color: inherit;
    white-space: nowrap;
  }
  .arrow {
    font-size: 0.75em;
  }
</style>
