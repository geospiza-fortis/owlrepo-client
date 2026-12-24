<script>
  import { CORE_SCROLLS } from "#lib/scrolls.js";
  import { toSlug } from "#lib/slug.js";
  import DataTable from "#lib/components/ui/DataTable.svelte";

  /**
   * @typedef {Object} Props
   * @property {any} predData
   * @property {any} data
   * @property {number} [threshold_age]
   */

  /** @type {Props} */
  let { predData, data, threshold_age = 28 } = $props();

  let core_scroll_update = 4;

  const phone = { name: undefined, days_since_update: 56, p25: 84 };
  const unseenPhone = { name: undefined, p25_pred: 112 };

  function createOptions(initialFilter) {
    return {
      initialFilter: initialFilter,
      layout: "fitDataFill",
      columns: [
        {
          title: "Item",
          field: "name",
          formatter: "link",
          formatterParams: {
            url: (cell) => `/items/${toSlug(cell.getValue())}`,
          },
        },
        {
          title: "Days",
          field: "days_since_update",
          sorter: "number",
        },
        { title: "Results", field: "search_results", sorter: "number" },
        {
          title: "p25",
          field: "p25",
          sorter: "number",
          formatter: "money",
          formatterParams: { precision: 0 },
          align: "right",
        },
      ],
      pagination: "local",
      paginationSize: 8,
    };
  }

  let unseenOptions = {
    initialFilter: [{ field: "search_item_timestamp", type: "=", value: null }],
    layout: "fitDataFill",
    columns: [
      {
        title: "Item",
        field: "name",
      },
      {
        title: "Predicted Results",
        field: "search_results_pred",
        sorter: "number",
      },
      {
        title: "Predicted p25",
        field: "p25_pred",
        sorter: "number",
        formatter: "money",
        formatterParams: { precision: 0 },
        align: "right",
      },
    ],
    pagination: "local",
    paginationSize: 8,
  };
  // this one is weird since we have some conditional text based on this

  // NOTE: I'm not sure if the names in scrolls_predict will line up exactly
  // with the names in the search item index, but we can be sure etc will
  // be fine
  let scroll_names = $derived(predData.map((obj) => obj.name));
  let coreData = $derived(
    data.filter((obj) => CORE_SCROLLS.includes(obj.name)),
  );
  let staleData = $derived(
    data.filter((obj) => scroll_names.includes(obj.name)),
  );
  let etcData = $derived(
    data.filter((obj) => !scroll_names.includes(obj.name)),
  );
  let coreOptions = $derived(
    createOptions([
      { field: "search_item_timestamp", type: "!=", value: null },
      { field: "days_since_update", type: ">=", value: core_scroll_update },
    ]),
  );
  let staleOptions = $derived(
    createOptions([
      { field: "search_item_timestamp", type: "!=", value: null },
      { field: "days_since_update", type: ">", value: threshold_age },
    ]),
  );
  let etcOptions = $derived(staleOptions);
</script>

<h2>Core Scrolls</h2>
<p>
  These scrolls are indicators of the common items sold on the market. They
  should be measured every ~{core_scroll_update} days.
</p>

<DataTable {phone} data={coreData} options={coreOptions} />

<h2>Stale Scrolls</h2>
<DataTable {phone} data={staleData} options={staleOptions} />

<h2>Weapons, Mastery Books, Etc.</h2>
<DataTable {phone} data={etcData} options={etcOptions} />

<h2>Unseen Scrolls</h2>

<DataTable phone={unseenPhone} data={predData} options={unseenOptions} />
