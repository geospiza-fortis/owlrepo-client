<script>
  import Button from "#lib/components/ui/Button.svelte";
  import { open } from "@tauri-apps/api/dialog";
  import { screenshotPath, batchPath, trashOnProcessing } from "./store.js";
  import localforage from "localforage";
  import { onMount } from "svelte";

  async function askPath(store, defaultPath) {
    let path = await open({
      directory: true,
      defaultPath: defaultPath,
    });
    if (!path) {
      return;
    }
    store.set(path);
  }

  onMount(async () => {
    let val = await localforage.getItem("screenshots:trashOnProcessing");
    $trashOnProcessing = val == null ? true : val;
    trashOnProcessing.subscribe(async (value) => {
      await localforage.setItem("screenshots:trashOnProcessing", value);
    });

    $screenshotPath =
      (await localforage.getItem("screenshots:screenshotPath")) ||
      $screenshotPath;
    screenshotPath.subscribe(async (value) => {
      await localforage.setItem("screenshots:screenshotPath", value);
    });

    $batchPath =
      (await localforage.getItem("screenshots:batchPath")) || $batchPath;
    batchPath.subscribe(async (value) => {
      await localforage.setItem("screenshots:batchPath", value);
    });
  });
</script>

<h2>Settings</h2>

<div>
  <Button
    look="primary"
    onclick={() => askPath(screenshotPath, $screenshotPath)}
    >Screenshot Directory</Button
  >
  {$screenshotPath}
</div>

<div>
  <Button look="primary" onclick={() => askPath(batchPath, $batchPath)}
    >Batch Directory</Button
  >
  {$batchPath}
</div>

<div>
  <input
    type="checkbox"
    id="trashOnProcessing"
    bind:checked={$trashOnProcessing}
  />
  <label for="trashOnProcessing"
    >Move processed screenshots to the recycling bin</label
  >
</div>
