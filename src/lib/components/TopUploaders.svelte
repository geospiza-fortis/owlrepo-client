<script>
  import { onMount } from "svelte";
  import LoadError from "./LoadError.svelte";
  import Table from "./Table.svelte";
  import { downloadJSON } from "$lib/download.js";
  import { getThumbprint } from "$lib/token.js";
  import { Stretch } from "svelte-loading-spinners";

  // from the guide colors
  const BG_GREEN = "#a3c3b0";

  let data = $state();
  let failed = $state(false);
  let client_thumbprint = $state();

  let options = $derived({
    layout: "fitColumns",
    columns: [
      { title: "Rank", field: "rank", width: 75 },
      {
        title: "Uploader Thumbprint",
        field: "client_thumbprint",
        formatter: (cell, formatterParams, onRendered) => {
          let value = cell.getValue();
          if (value == client_thumbprint) {
            let el = cell.getElement();
            el.style.backgroundColor = BG_GREEN;
            el.style.color = "#333";
            // bold looks a bit weird
            // el.style.fontWeight = "bold";
          }
          return value;
        },
        widthGrow: 3,
      },
      { title: "Uploads (last 7 days)", field: "n" },
    ],
  });

  onMount(async () => {
    client_thumbprint = await getThumbprint();

    try {
      const rows = await downloadJSON("/api/v2/query/top_uploaders");
      data = rows.map((row, i) => ({ ...row, rank: i + 1 }));
    } catch (err) {
      console.error(err);
      failed = true;
    }
  });
</script>

{#if data}
  <Table {data} {options} />
{:else if failed}
  <LoadError what="The top uploaders" />
{:else}
  <div style="text-align: center;">
    <Stretch size="60" color="#FF3E00" unit="px" />
  </div>
{/if}
