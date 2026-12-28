<script>
  /** @type {{ label: string, page: number, total: number, href: (page: number) => string }} */
  let { label, page, total, href } = $props();

  /** The first and last page, and those next to the current one. */
  function numbers(current, last) {
    if (last <= 7) return Array.from({ length: last }, (_, i) => i + 1);
    const near = [current - 1, current, current + 1].filter(
      (p) => p > 1 && p < last,
    );
    return [
      1,
      ...(current > 3 ? ["..."] : []),
      ...near,
      ...(current < last - 2 ? ["..."] : []),
      last,
    ];
  }
</script>

{#snippet step(text, to, enabled)}
  <li class="page-item" class:disabled={!enabled}>
    {#if enabled}
      <a class="page-link" href={href(to)}>{text}</a>
    {:else}
      <span class="page-link">{text}</span>
    {/if}
  </li>
{/snippet}

<nav aria-label={label} data-click="page_number">
  <ul class="pagination justify-content-center">
    {@render step("Previous", page - 1, page > 1)}
    {#each numbers(page, total) as p}
      {#if p === "..."}
        <li class="page-item disabled">
          <span class="page-link">&hellip;</span>
        </li>
      {:else}
        <li
          class="page-item"
          class:active={p === page}
          class:near={total > 7 && p !== page && p !== 1 && p !== total}
        >
          <a
            class="page-link"
            aria-current={p === page ? "page" : undefined}
            href={href(p)}>{p}</a
          >
        </li>
      {/if}
    {/each}
    {@render step("Next", page + 1, page < total)}
  </ul>
</nav>

<style>
  .pagination {
    flex-wrap: wrap;
  }
  /* all links in one line, also on the smallest phones */
  @media (max-width: 575.98px) {
    .page-link {
      padding: 0.375rem 0.5rem;
    }
  }
  @media (max-width: 379.98px) {
    .near {
      display: none;
    }
  }
  .page-link {
    border: 1px solid var(--owl-line);
    background-color: var(--owl-table-row);
    color: var(--owl-link);
  }
  .page-link:hover {
    background-color: var(--owl-table-hover);
  }
  .active > .page-link {
    background-color: var(--bs-primary);
    color: var(--bs-white);
  }
  .disabled > .page-link {
    color: var(--bs-light);
  }
</style>
