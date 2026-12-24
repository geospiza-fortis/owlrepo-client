<script>
  import Button from "#lib/components/ui/Button.svelte";
  import { run } from "svelte/legacy";

  import { invoke } from "@tauri-apps/api/tauri";
  import moment from "moment";
  import {
    updateScreenshots,
    getScreenshots,
    deleteScreenshots,
  } from "./storage.js";
  import {
    screenshotPath,
    batchPath,
    isProcessing,
    isProcessingBatch,
    trashOnProcessing,
    shouldPruneProcessed,
  } from "./store.js";
  import BatchView from "./BatchView.svelte";
  import { extractName } from "./utils.js";
  import WarningModal from "./WarningModal.svelte";

  let screenshots = $state([]);
  let batchedScreenshots = $state([]);

  /// parse the screenshots in a large loop, to provide incremental progress and
  /// to avoid extra computation
  async function parseScreenshots(screenshotPath, minDate) {
    screenshots = await getScreenshots();
    let res = [];
    do {
      res = await invoke("list_screenshots", {
        path: screenshotPath,
        limit: 8,
        minDate: minDate,
        excludeNames: screenshots.map((s) => s.name),
      });
      await updateScreenshots(res);
      screenshots = [...(await getScreenshots())];
    } while (res.length > 0);

    $isProcessing = false;
  }

  async function listBatchScreenshots(batchPath) {
    let batches = await invoke("list_batches", {
      baseBatchPath: batchPath,
    });
    batchedScreenshots = batches.flatMap((b) => b.items);
    console.log(batchedScreenshots);
  }

  async function pruneProcessed(processedScreenshots) {
    await invoke("trash_screenshots", {
      screenshots: processedScreenshots,
    });
    await deleteScreenshots(processedScreenshots);
    $shouldPruneProcessed = false;
    $isProcessing = true;
  }

  async function processBatch(unprocessedScreenshots) {
    $isProcessingBatch = true;
    await invoke("create_cropped_batch", {
      screenshots: unprocessedScreenshots,
      baseBatchPath: $batchPath,
    });
    // this logic is very tricky, it should probably be made more explicit
    if ($trashOnProcessing) {
      await pruneProcessed(unprocessedScreenshots);
    }
    $isProcessingBatch = false;
    $isProcessing = true;
  }

  async function clearProcessingHistory(screenshots) {
    await deleteScreenshots(screenshots);
    $isProcessing = true;
  }
  run(() => {
    $isProcessing = true;
  });
  run(() => {
    $isProcessingBatch = false;
  });
  run(() => {
    $shouldPruneProcessed = false;
  });
  // min date is 2016-04-01
  let minDate = $derived(moment().subtract(52, "week").toISOString(true));
  // sets screenshots
  run(() => {
    $isProcessing && listBatchScreenshots($batchPath);
  });
  run(() => {
    $isProcessing && parseScreenshots($screenshotPath, minDate);
  });
  let batchedScreenshotNames = $derived(
    batchedScreenshots.map((s) => extractName(s)),
  );
  let unprocessedScreenshots = $derived(
    screenshots.filter(
      (s) => s.mse < 100 && !batchedScreenshotNames.includes(extractName(s)),
    ),
  );
  let processedScreenshots = $derived(
    screenshots.filter(
      (s) => s.mse < 100 && batchedScreenshotNames.includes(extractName(s)),
    ),
  );
  run(() => {
    $shouldPruneProcessed && pruneProcessed(processedScreenshots);
  });
</script>

<h2>Unprocessed Owl Screenshots</h2>

{#if $isProcessing || $isProcessingBatch || $shouldPruneProcessed}
  <p>Processing images...</p>
{:else}
  <Button look="primary" onclick={() => ($isProcessing = true)}
    >Reprocess screenshots</Button
  >
  {#if unprocessedScreenshots.length > 0}
    <Button look="primary" onclick={() => processBatch(unprocessedScreenshots)}
      >Process Batch</Button
    >
  {/if}
  {#if processedScreenshots.length > 0}
    <WarningModal
      header={"Recycle processed owls"}
      body={"Are you sure you want to move the original screenshots for processed owls to the trash?"}
      onClick={() => ($shouldPruneProcessed = true)}
    />
  {/if}
  {#if screenshots.length > 0}
    <WarningModal
      header={"Clear processing history"}
      body={"Are you sure you want to reprocess all screenshots again? This may take some time."}
      onClick={() => clearProcessingHistory(screenshots)}
    />
  {/if}
{/if}

<p>
  {unprocessedScreenshots.length}/{screenshots.length} unprocessed owl(s),
  {processedScreenshots.length}/{screenshots.length} processed owl(s),
  {screenshots.length -
    unprocessedScreenshots.length -
    processedScreenshots.length}/{screenshots.length} other screenshots
</p>

<BatchView screenshots={unprocessedScreenshots} />
