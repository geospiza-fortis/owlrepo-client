<script>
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
   */

  /** @type {Props} */
  let { table = $bindable(null), data, options = {}, phone } = $props();

  let element = $state();
  let narrow = $state(false);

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

  function phoneOptions() {
    const { columns } = options;
    const used = Object.values(phone).reduce((sum, w) => sum + (w ?? 0), 0);
    const rest = element.clientWidth - used - TOGGLE;
    return {
      layout: "fitData",
      responsiveLayout: "collapse",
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

  $effect(() => {
    if (!element || !data) return;
    const small = !!phone && matchMedia("(max-width: 575.98px)").matches;
    narrow = small;
    const created = new Tabulator(element, {
      data,
      layout: "fitDataFill",
      ...options,
      ...(small ? phoneOptions() : {}),
    });
    table = created;
    return () => {
      // when leaving the page, the element is already gone, and Tabulator
      // needs its parent to clean up
      const node = created.element;
      if (!node.parentNode) document.createElement("div").append(node);
      created.destroy();
    };
  });
</script>

<div class="data-table" class:phone={narrow} bind:this={element}></div>
