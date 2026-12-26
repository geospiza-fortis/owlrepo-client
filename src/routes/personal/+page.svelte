<script>
  import { onMount, tick } from "svelte";
  import localforage from "localforage";
  import DataTable from "#lib/components/ui/DataTable.svelte";
  import Fold from "#lib/components/ui/Fold.svelte";
  import PublicKey from "#lib/docs/PublicKey.svelte";
  import Seo from "#lib/components/Seo.svelte";
  import Sign from "./Sign.svelte";
  import { uploadColumns, curationColumns } from "./columns.js";

  let uploads = $state([]);
  let curations = $state([]);
  let contributor_id = $state();
  let isAdvanced = $state(false);
  let sign;

  const uploadOptions = {
    initialSort: [{ column: "timestamp", dir: "desc" }],
    columns: uploadColumns,
  };

  const curationOptions = {
    initialSort: [{ column: "timestamp", dir: "desc" }],
    columns: curationColumns,
  };

  onMount(async () => {
    uploads = (await localforage.getItem("personal-uploads")) || [];
    curations = (await localforage.getItem("personal-curations")) || [];
    contributor_id = await localforage.getItem("contributor-id");
    // /sign was a page of its own
    if (location.hash !== "#sign") return;
    isAdvanced = true;
    await tick();
    sign.scrollIntoView();
  });
</script>

<Seo
  title="Your uploads"
  description="Your personal upload history on OwlRepo."
  noindex={true}
  includeOg={false}
/>

<h1>Your uploads</h1>

<p>
  This page contains your personal history with OwlRepo. The data associated
  with your contributions is stored locally on your device and will change if
  you use a different browser.
</p>

{#if !uploads.length}
  <p>
    You don't seem to have
    <a href="/upload">uploads.</a>
    Any contributed owl uploads will appear here.
  </p>
{/if}
{#if uploads.length}
  <DataTable data={uploads} options={uploadOptions} />
{/if}

{#if curations.length}
  <h2>Curation contributions</h2>
  {#if contributor_id}
    <p>Your contributor id is <code>{contributor_id}</code>.</p>
  {/if}
  <DataTable data={curations} options={curationOptions} />
{/if}

<div id="sign" bind:this={sign}>
  <h2>
    <Fold open={isAdvanced} onclick={() => (isAdvanced = !isAdvanced)}>
      Advanced: signing and your key
    </Fold>
  </h2>
  {#if isAdvanced}
    <!-- above the key, which appears later and would move it -->
    <Sign />
    <h3>Your key</h3>
    <PublicKey />
  {/if}
</div>
