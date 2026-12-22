<script>
  import { run } from "svelte/legacy";

  import { downloadJSON } from "$lib/download.js";
  import Table from "$lib/components/Table.svelte";
  import { browser } from "$app/environment";
  let status_data = $state(null);
  run(() => {
    browser &&
      downloadJSON("/api/v2/status")
        .then((data) => {
          status_data = Object.entries(data).map(([key, value]) => {
            return {
              key: key,
              value: value,
            };
          });
        })
        .catch(console.error);
  });
</script>

<h1>Version</h1>

{#if status_data}
  <Table
    data={status_data}
    options={{ autoColumns: true, layout: "fitData" }}
  />
{/if}
