<script>
  import Button from "./ui/Button.svelte";
  import { baseLayout } from "#lib/chart/theme.js";
  import { loadScript } from "#lib/scripts.js";
  import { merge } from "lodash-es";

  /**
   * The only place that uses Plotly. "figure" makes the traces and the layout.
   * "label" is what the chart shows, for screen readers.
   *
   * With "full", the whole time of the chart, people can zoom. This and the values
   * of its points are made here, so that they also work with fingers and the
   * keyboard. The other charts get what Plotly has.
   * @type {{ figure: (size: import("#lib/chart/theme.js").Size) => import("#lib/chart/theme.js").Figure, label: string, height: number, full?: [number, number] }}
   */
  let { figure, label, height, full } = $props();

  const URL = "https://cdn.plot.ly/plotly-cartesian-4.4.0.min.js";
  const SHORTEST = 2 * 24 * 3600 * 1000;

  let element = $state();
  let area = $state();
  let width = $state(0);
  let failed = $state(false);

  // another time starts without zoom
  let zoom = $derived.by(() => {
    void full;
    return /** @type {[number, number] | null} */ (null);
  });
  let shown = $derived(
    width ? figure({ width, x: zoom ?? full ?? [0, 0] }) : null,
  );
  let points = $derived(shown?.points ?? []);

  async function draw(isCurrent) {
    await loadScript(URL);
    if (!isCurrent()) return;
    const family = getComputedStyle(element).fontFamily;
    const layout = merge(
      baseLayout(),
      {
        width,
        height,
        margin: { pad: 0 },
        // the texts with prices are like the ones around the chart
        template: { layout: { annotationdefaults: { font: { family } } } },
        // fingers scroll the page
        dragmode: matchMedia("(pointer: coarse)").matches ? false : "zoom",
      },
      shown.layout,
    );
    await window.Plotly.react(element, shown.traces, layout, {
      displayModeBar: false,
      staticPlot: !!full,
    });
    failed = false;
  }

  $effect(() => {
    if (!element || !shown) return;
    let isCurrent = true;
    draw(() => isCurrent).catch((err) => {
      console.error(err);
      if (isCurrent) failed = true;
    });
    return () => (isCurrent = false);
  });
  $effect(() => {
    const drawing = element;
    return () => window.Plotly?.purge(drawing);
  });

  // pointing
  let margin = $derived(shown?.layout.margin);
  let range = $derived(shown?.layout.xaxis.range);
  let right = $derived(margin ? width - margin.r : 0);
  let pointedX = $state(null);
  let pointed = $derived(points.find(({ x }) => x === pointedX));
  let selection = $state.raw(null);

  const toPixel = (x) =>
    margin.l + ((x - range[0]) / (range[1] - range[0])) * (right - margin.l);
  const toX = (pixel) =>
    range[0] +
    ((pixel - margin.l) / (right - margin.l)) * (range[1] - range[0]);
  let top = $derived.by(() => {
    const end = shown?.layout.yaxis.range?.[1];
    if (!pointed || !(pointed.y <= end)) return null;
    return margin.t + (1 - pointed.y / end) * (height - margin.t - margin.b);
  });

  // the values stay inside, and do not cover a text to the right of the chart
  let boxWidth = $state(0);
  let boxLeft = $derived.by(() => {
    if (!pointed) return 0;
    const left = toPixel(pointed.x);
    const side = left > width / 2 ? left - 12 - boxWidth : left + 12;
    return Math.max(0, Math.min(side, right - boxWidth));
  });

  function position(event) {
    const pixel = event.clientX - area.getBoundingClientRect().left;
    return Math.min(right, Math.max(margin.l, pixel));
  }

  function point(pixel) {
    const x = toX(pixel);
    const distance = (point) => Math.abs(point.x - x);
    pointedX = points.reduce(
      (best, point) =>
        best && distance(best) <= distance(point) ? best : point,
      points[0],
    )?.x;
  }

  function zoomTo(from, to) {
    from = Math.max(full[0], from);
    to = Math.min(full[1], to);
    if (to - from < SHORTEST) return;
    zoom = from <= full[0] && to >= full[1] ? null : [from, to];
  }

  // The page scrolls up and down, a tap or a move to the side shows the values, and
  // two fingers zoom.
  const fingers = new Map();
  let pinch = null;

  function onpointerdown(event) {
    if (!full) return;
    const pixel = position(event);
    if (event.pointerType === "mouse") {
      if (event.button) return;
      area.setPointerCapture(event.pointerId);
      selection = [pixel, pixel];
      return;
    }
    fingers.set(event.pointerId, pixel);
    if (fingers.size === 2) {
      pinch = [...fingers].map(([id, value]) => [id, toX(value)]);
      pointedX = null;
    }
  }

  function onpointermove(event) {
    if (!full) return;
    const pixel = position(event);
    if (event.pointerType === "mouse") {
      if (selection) selection = [selection[0], pixel];
      point(pixel);
      return;
    }
    if (!fingers.has(event.pointerId)) return;
    fingers.set(event.pointerId, pixel);
    if (!pinch) return point(pixel);
    // what is under both fingers stays there
    const [[idA, a], [idB, b]] = pinch;
    const perPixel = (b - a) / (fingers.get(idB) - fingers.get(idA));
    if (!Number.isFinite(perPixel) || perPixel <= 0) return;
    const from = a - (fingers.get(idA) - margin.l) * perPixel;
    zoomTo(from, from + (right - margin.l) * perPixel);
  }

  function onpointerup(event) {
    if (selection) {
      const [from, to] = [...selection].sort((a, b) => a - b);
      if (to - from >= 8) zoomTo(toX(from), toX(to));
      selection = null;
    }
    if (fingers.delete(event.pointerId) && !pinch) point(position(event));
    if (!fingers.size) pinch = null;
  }

  // the browser scrolls the page instead
  function onpointercancel(event) {
    fingers.delete(event.pointerId);
    if (!fingers.size) pinch = null;
    selection = null;
    pointedX = null;
  }

  function onkeydown(event) {
    if (event.key === "Escape") pointedX = null;
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step || !points.length) return;
    event.preventDefault();
    const last = points.length - 1;
    const index = pointed ? points.indexOf(pointed) + step : last;
    pointedX = points[Math.min(last, Math.max(0, index))].x;
  }
</script>

<svelte:window
  onpointerdown={(event) => {
    if (!area?.contains(event.target)) pointedX = null;
  }}
/>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
  class="plot"
  class:zooming={full}
  role={full ? "group" : "img"}
  tabindex={full ? 0 : undefined}
  aria-label="{label}{full ? '. The arrow keys show the values.' : ''}"
  bind:this={area}
  bind:clientWidth={width}
  style:--height="{height}px"
  style:--top="{margin?.t}px"
  style:--bottom="{margin?.b}px"
  {onpointerdown}
  {onpointermove}
  {onpointerup}
  {onpointercancel}
  {onkeydown}
  onpointerleave={(event) => {
    if (event.pointerType === "mouse") pointedX = null;
  }}
  ondblclick={() => (zoom = null)}
>
  <div class="drawing" bind:this={element}></div>
  {#if failed}
    <p class="failed" role="alert">The chart could not be loaded.</p>
  {/if}
  {#if selection}
    <div
      class="selection"
      style:--left="{Math.min(...selection)}px"
      style:--width="{Math.abs(selection[1] - selection[0])}px"
    ></div>
  {/if}
  <div aria-live="polite">
    {#if pointed}
      {@const left = toPixel(pointed.x)}
      <div class="crosshair" style:--left="{left}px"></div>
      {#if top !== null}
        <div class="point" style:--left="{left}px" style:--y="{top}px"></div>
      {/if}
      <div
        class="values"
        bind:offsetWidth={boxWidth}
        style:--left="{boxLeft}px"
      >
        <p>{pointed.title}</p>
        {#each pointed.rows as [name, value]}
          <div><span>{name}</span> <b>{value}</b></div>
        {/each}
        {#if pointed.note}<p class="note">{pointed.note}</p>{/if}
      </div>
    {/if}
  </div>
</div>
{#if full || shown?.notes}
  <div class="below" class:zooming={full}>
    {#if zoom}
      <Button click="reset_zoom" onclick={() => (zoom = null)}>
        Reset zoom
      </Button>
    {:else if full}
      <span class="mouse">Drag across the chart to zoom in</span>
      <span class="finger">Zoom in with two fingers</span>
    {/if}
    {#if shown?.notes?.length}
      <span class="notes">
        {#each shown.notes as note}<span>{note}</span>{/each}
      </span>
    {/if}
  </div>
{/if}

<style>
  /* keep the space free, so that the page does not jump when the plot loads */
  .plot {
    position: relative;
    height: var(--height);
  }
  .plot.zooming {
    cursor: crosshair;
    user-select: none;
    -webkit-user-select: none;
    /* the page scrolls up and down, the rest is for the chart */
    touch-action: pan-y;
  }
  .drawing {
    height: 100%;
    overflow: hidden;
  }
  .zooming .drawing {
    pointer-events: none;
  }
  .failed {
    position: absolute;
    top: calc(50% - 0.75rem);
    width: 100%;
    margin: 0;
    text-align: center;
  }
  .crosshair,
  .selection {
    position: absolute;
    top: var(--top);
    bottom: var(--bottom);
    left: var(--left);
    width: 1px;
    background: var(--owl-quiet-line);
    pointer-events: none;
  }
  .selection {
    width: var(--width);
    opacity: 0.3;
  }
  .point {
    position: absolute;
    top: calc(var(--y) - 6px);
    left: calc(var(--left) - 6px);
    width: 12px;
    height: 12px;
    border: 2px solid var(--bs-body-bg);
    border-radius: 50%;
    background: var(--owl-chart-median);
    pointer-events: none;
  }
  .values {
    position: absolute;
    z-index: 10;
    top: 22px;
    left: var(--left);
    width: max-content;
    padding: 0.5rem 0.65rem;
    border: 1px solid var(--owl-line);
    border-radius: 4px;
    background: var(--owl-hover-box);
    font-size: 0.8125rem;
    white-space: nowrap;
    pointer-events: none;
  }
  .values div {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
  }
  .values p,
  .values span {
    margin: 0;
    color: var(--owl-quiet-text);
  }
  /* as wide as the values */
  .values .note {
    width: 0;
    min-width: 100%;
    white-space: normal;
  }
  .below {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.25rem 1rem;
    color: var(--owl-quiet-text);
    font-size: 0.8125rem;
    line-height: 1.3;
  }
  /* as high as the button, so that the page does not move */
  .below.zooming {
    min-height: var(--owl-control);
  }
  .notes {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1.25rem;
  }
  .zooming .notes {
    justify-content: end;
    text-align: right;
  }
  .finger {
    display: none;
  }
  @media (pointer: coarse) {
    .mouse {
      display: none;
    }
    .finger {
      display: inline;
    }
  }
</style>
