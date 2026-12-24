<script>
  import { untrack } from "svelte";
  import Tabulator from "tabulator-tables";
  import "tabulator-tables/dist/css/tabulator_midnight.min.css";
  import "./datatable.css";

  /**
   * @typedef {Object} Props
   * @property {any} [table]
   * @property {any} data
   * @property {any} [options]
   * @property {Record<string, number | undefined>} [phone] The fields to show on
   *   a phone and their widths. The one without a width gets the rest. A button
   *   in each row opens the other fields.
   * @property {number} [pageSize] Changing it keeps the search and the order,
   *   unlike a change of the options
   */

  /** @type {Props} */
  let {
    table = $bindable(null),
    data,
    options = {},
    phone,
    pageSize,
  } = $props();

  let element = $state();
  let small = $state(false);
  let narrow = $derived(!!phone && small);
  // what the visitor sees, for when only the layout changes
  let last = null;

  const TOGGLE = 32;

  function toggle(cell) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "row-toggle";
    button.setAttribute("aria-label", "More values");
    button.setAttribute("aria-expanded", "false");
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      const open = cell.getRow().getElement().classList.toggle("open");
      button.setAttribute("aria-expanded", String(open));
    });
    return button;
  }

  /** The width of the field without one. */
  function getRest() {
    const used = Object.values(phone).reduce((sum, w) => sum + (w ?? 0), 0);
    return element.clientWidth - used - TOGGLE;
  }

  function phoneOptions() {
    const { columns } = options;
    const rest = getRest();
    return {
      layout: "fitData",
      responsiveLayout: "collapse",
      // Otherwise opening a row draws all of them again, and the button loses the
      // focus. The width is set in onresize.
      autoResize: false,
      columns: [
        {
          formatter: toggle,
          width: TOGGLE,
          minWidth: TOGGLE,
          headerSort: false,
          responsive: 0,
        },
        ...columns.map((column) => ({
          ...column,
          headerVertical: false,
          ...(column.field in phone
            ? {
                width: phone[column.field] ?? rest,
                responsive: 0,
              }
            : { responsive: 1 }),
        })),
      ],
    };
  }

  // MediaQuery of Svelte does the same, but adds 2 KB
  $effect(() => {
    const query = matchMedia("(max-width: 575.98px)");
    const update = () => (small = query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  });

  $effect(() => {
    if (!element || !data) return;
    const seen =
      last?.data === data && last.options === options ? last.seen : {};
    const created = new Tabulator(element, {
      data,
      layout: "fitDataFill",
      ...options,
      ...(narrow ? phoneOptions() : {}),
      paginationSize: untrack(() => pageSize) ?? options.paginationSize,
      ...seen,
    });
    table = created;
    return () => {
      last = {
        data,
        options,
        seen: {
          // in the order in which they are shown
          data: created.getData("active"),
          initialSort: created
            .getSorters()
            .map(({ field, dir }) => ({ column: field, dir })),
          paginationInitialPage: created.getPage() || 1,
        },
      };
      created.destroy();
    };
  });

  $effect(() => {
    if (table && pageSize && table.getPageSize() !== pageSize)
      table.setPageSize(pageSize);
  });

  function onresize() {
    if (!narrow || !table) return;
    const field = Object.keys(phone).find((name) => !phone[name]);
    table.getColumn(field).setWidth(getRest());
  }
</script>

<svelte:window {onresize} />

<!-- Tabulator watches the parent, and needs it to clean up. So this has its own,
  which is still there when the page is left. -->
<div>
  <div class="data-table" class:phone={narrow} bind:this={element}></div>
</div>
