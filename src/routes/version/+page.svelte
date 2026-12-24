<script>
  import { onMount } from "svelte";
  import { downloadJSON } from "#lib/download.js";
  import DataTable from "#lib/components/ui/DataTable.svelte";
  import Loading from "#lib/components/ui/Loading.svelte";
  import LoadError from "#lib/components/LoadError.svelte";

  let status = $state.raw(null);
  let failed = $state(false);

  onMount(async () => {
    try {
      const data = await downloadJSON("/api/v2/status");
      status = Object.entries(data).map(([key, value]) => ({ key, value }));
    } catch (err) {
      console.error(err);
      failed = true;
    }
  });
</script>

<svelte:head><title>OwlRepo | Version</title></svelte:head>

<h1>Version</h1>

{#if status}
  <DataTable data={status} options={{ autoColumns: true }} />
{:else if failed}
  <LoadError what="The version" />
{:else}
  <Loading what="the version" />
{/if}
