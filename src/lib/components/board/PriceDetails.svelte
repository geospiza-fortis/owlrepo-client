<script>
  import { formatPrice } from "#lib/utils.js";
  import moment from "moment";

  /**
   * Shows more about the price below the pointer, or with the focus.
   * @type {{ cells: (import("#lib/board.js").Cell | undefined)[], children: import("svelte").Snippet }}
   */
  let { cells, children } = $props();

  let frame;
  let cell = $state.raw();
  let place = $state.raw({ x: 0, top: "auto", bottom: "auto" });

  /** @param {any} target */
  function open(target) {
    const link = target.closest("[data-item]");
    cell = link && cells.find((cell) => cell?.name === link.dataset.item);
    if (!cell) return;
    const box = frame.getBoundingClientRect();
    const { left, right, top, bottom } = link.getBoundingClientRect();
    // below the price, or above it at the end of the screen
    const isLow = bottom + 170 > innerHeight;
    place = {
      x: Math.max(0, Math.min(right - box.left - 270, box.width - 270)),
      ...(isLow
        ? { top: "auto", bottom: `${box.bottom - top + 4}px` }
        : { top: `${bottom - box.top + 4}px`, bottom: "auto" }),
    };
  }
  // a click also gives the focus
  /** @param {any} event */
  const onfocus = ({ target }) =>
    target.matches(":focus-visible") && open(target);
  const close = () => (cell = undefined);
</script>

<svelte:window onkeydown={(event) => event.key === "Escape" && close()} />

<!-- a finger opens the page of the item instead -->
<div
  role="presentation"
  bind:this={frame}
  onpointerover={(event) => event.pointerType === "mouse" && open(event.target)}
  onpointerleave={close}
  onfocusin={onfocus}
  onfocusout={close}
>
  {@render children()}
  {#if cell}
    {@const { latest } = cell}
    <!-- the page of the item says the same to screen readers -->
    <div
      class="details"
      aria-hidden="true"
      style:--x="{place.x}px"
      style:--top={place.top}
      style:--bottom={place.bottom}
    >
      <b>{cell.name}</b>
      <dl>
        <dt>Median</dt>
        <dd>{Math.round(latest.p50).toLocaleString("en")}</dd>
        <dt>Typical</dt>
        <dd>{formatPrice(latest.p25)} to {formatPrice(latest.p75)}</dd>
        <dt>Searched</dt>
        <dd>
          {moment(latest.search_item_timestamp).fromNow()}, {latest.search_item_timestamp.slice(
            0,
            10,
          )}
        </dd>
        <dt>Results</dt>
        <dd>{latest.search_results}</dd>
        <dt>History</dt>
        <dd>{latest.n_owled} {latest.n_owled === 1 ? "search" : "searches"}</dd>
      </dl>
    </div>
  {/if}
</div>

<style>
  div {
    position: relative;
  }
  .details {
    position: absolute;
    z-index: 2;
    top: var(--top);
    bottom: var(--bottom);
    left: var(--x);
    width: 270px;
    padding: 0.625rem 0.75rem;
    border: 1px solid var(--owl-quiet-line);
    border-radius: 4px;
    background: var(--owl-hover-box);
    box-shadow: 0 0.25rem 1rem var(--owl-hover-box);
    color: var(--bs-white);
    font-size: 0.8125rem;
    pointer-events: none;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 0 0.75rem;
    margin: 0.375rem 0 0;
  }
  dt {
    color: var(--owl-quiet-text);
    font-weight: normal;
  }
  dd {
    margin: 0;
    font-variant-numeric: tabular-nums;
  }
</style>
