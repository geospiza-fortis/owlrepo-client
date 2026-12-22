<script>
  import Uploader from "#lib/components/uploader/Uploader.svelte";
  import IndexView from "#lib/components/IndexView.svelte";
  import CollapseInfo from "#lib/components/CollapseInfo.svelte";
  import TopUploaders from "#lib/components/TopUploaders.svelte";
  import ActivityHeatmap from "#lib/components/ActivityHeatmap.svelte";
  import PublicKey from "#lib/docs/PublicKey.svelte";
  import UploadInstructions from "#lib/docs/UploadInstructions.svx";
  import { downloadJSON } from "#lib/download.js";
  import Seo from "#lib/components/Seo.svelte";
  import localforage from "localforage";
  import { onMount } from "svelte";

  let heatmap = $state();
  let uploads = $state([]);

  onMount(async () => {
    uploads = (await localforage.getItem("personal-uploads")) || [];
    // the page is complete without it
    heatmap = await downloadJSON("/api/v2/query/heatmap").catch(console.error);
  });
</script>

<Seo
  title="OwlRepo | Upload"
  description="Upload Owl of Minerva screenshots to contribute price data for MapleLegends."
  noindex={true}
  includeOg={false}
/>

<h1>Upload Owls</h1>

<Uploader />

<UploadInstructions />

<h2>Top Uploaders</h2>

<p>
  These are the top uploaders for the past week. Your upload position is
  highlighted. You have contributed {uploads.length} owl{#if uploads.length != 1}s{/if}
  to date.
</p>

<CollapseInfo component={PublicKey} text="What is a thumbprint?" />

<TopUploaders />

<h2>Recent Uploads</h2>
<p>
  This shows all recent uploads to the site. Click
  <a href="/personal">here to see your personal upload history.</a>
</p>

<IndexView limit={8} />

<br />

{#if heatmap}
  <ActivityHeatmap data={heatmap} max_range={14} />
{/if}
