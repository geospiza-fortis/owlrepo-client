<script>
  import Button from "#lib/components/ui/Button.svelte";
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
  import { onMount, tick } from "svelte";

  // a phone shows a note first
  let open = $state(false);
  let form;
  async function showForm() {
    open = true;
    await tick();
    form.querySelector("button").focus();
  }

  let heatmap = $state();
  let uploads = $state([]);

  onMount(async () => {
    // the desktop app has the screenshots
    if (window.__TAURI__) open = true;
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

<div class="phone-note" class:open>
  <p>
    Screenshots are taken on your computer, so upload them there: open
    <b>owlrepo.com/upload</b> in its browser.
  </p>
  <Button click="upload_anyway" onclick={showForm}
    >Upload from this device anyway</Button
  >
</div>
<div class="form" class:open bind:this={form}>
  <Uploader />
</div>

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

<style>
  .phone-note {
    display: none;
  }
  /* a narrow window on a computer has a mouse */
  @media (max-width: 767.98px) and (pointer: coarse) {
    .phone-note:not(.open) {
      display: block;
      margin-bottom: 1rem;
    }
    .form:not(.open) {
      display: none;
    }
  }
</style>
