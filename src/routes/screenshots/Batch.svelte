<script>
  import Button from "#lib/components/ui/Button.svelte";
  import { run } from "svelte/legacy";

  import { invoke } from "@tauri-apps/api/tauri";
  import { batchPath, isProcessing, isProcessingBatch } from "./store.js";
  import Uploader from "#lib/components/uploader/Uploader.svelte";
  import { parseFile } from "#lib/components/uploader/uploader.js";
  import BatchView from ".//BatchView.svelte";
  import { extractName } from "./utils.js";
  import localforage from "localforage";
  import moment from "moment";

  let batches = $state([]);
  let current_batch = $state(null);

  let files = $state([]);
  let batch_id = $state(null);
  let busy = $state(false);
  let uploadsWithBatch = $state({});

  async function listBatches() {
    batches = await invoke("list_batches", {
      baseBatchPath: $batchPath,
    });

    // also get the uploads
    let uploads = (await localforage.getItem("personal-uploads")) || [];
    uploadsWithBatch = Object.fromEntries(
      uploads.filter((u) => u.batch_id).map((u) => [u.batch_id, u]),
    );
  }
  async function triggerUpload(batch) {
    busy = true;
    try {
      let res = [];
      // perform getting uri's in batch since it's parallelized
      let dataUris = await invoke("get_screenshot_uri_batch", {
        screenshots: batch.items,
      });
      for (let [i, screenshot] of batch.items.entries()) {
        let item = await parseFile(extractName(screenshot), dataUris[i]);
        res.push(item);
        console.log(item);
      }
      files = [...res];
      batch_id = batch.datetime;
    } finally {
      busy = false;
    }
  }
  run(() => {
    !$isProcessingBatch && listBatches();
  });
</script>

<h2>Processed Screenshot Batches</h2>
{#if batches}
  <ul>
    {#each batches as batch}
      <li>
        <a
          href={"javascript:void(0)"}
          onclick={() => {
            // personally not a fan of this logic
            current_batch = current_batch == batch ? null : batch;
          }}>{batch.datetime} ({moment(batch.datetime).fromNow()})</a
        >
        {#if uploadsWithBatch[batch.datetime]}
          <a href={`/listing/${uploadsWithBatch[batch.datetime].task_id}`}
            ><span class="badge bg-success text-dark"
              >Uploaded: {uploadsWithBatch[batch.datetime].task_id}</span
            ></a
          >
          <Button disabled={busy} onclick={() => triggerUpload(batch)}
            >Reupload to OwlRepo</Button
          >
        {:else}
          <Button
            look="primary"
            disabled={busy}
            onclick={() => triggerUpload(batch)}>Upload to OwlRepo</Button
          >
        {/if}
        {#if current_batch && current_batch.name == batch.name}
          <BatchView screenshots={batch.items} />
        {/if}
      </li>
    {/each}
  </ul>
{/if}

<h2>Upload Screenshots</h2>
{#if uploadsWithBatch[batch_id]}
  <div class="alert alert-warning" role="alert">
    You have already uploaded this batch to <a
      href={`/listing/${uploadsWithBatch[batch_id].task_id}`}
    >
      {uploadsWithBatch[batch_id].task_id}</a
    >
  </div>
{/if}
<Uploader
  {files}
  {batch_id}
  bind:busy
  disableExternalUpload={true}
  onUpload={async () => {
    $isProcessing = true;
    await listBatches();
    files = [];
    batch_id = null;
  }}
/>
