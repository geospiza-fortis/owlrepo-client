<script>
  import { onMount } from "svelte";
  import { downloadJSON } from "#lib/download.js";
  import Table from "#lib/components/ui/Table.svelte";
  import Loading from "#lib/components/ui/Loading.svelte";
  import LoadError from "#lib/components/LoadError.svelte";

  let status = $state.raw(null);
  let failed = $state(false);

  onMount(async () => {
    try {
      status = Object.entries(await downloadJSON("/api/v2/status"));
    } catch (err) {
      console.error(err);
      failed = true;
    }
  });
</script>

<svelte:head><title>OwlRepo | Version</title></svelte:head>

<h1>Version</h1>

{#if status}
  <Table>
    <tbody>
      {#each status as [key, value]}
        <tr>
          <th scope="row">{key}</th>
          <td class="text-break">{value}</td>
        </tr>
      {/each}
    </tbody>
  </Table>
{:else if failed}
  <LoadError what="The version" />
{:else}
  <Loading what="the version" />
{/if}
