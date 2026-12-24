<script>
  import { run } from "svelte/legacy";

  import { slide } from "svelte/transition";
  import localforage from "localforage";
  import Button from "../ui/Button.svelte";
  import Select from "../ui/Select.svelte";
  let { settings = $bindable() } = $props();

  // Added to make sure there aren't any weird race conditions...
  let loaded = $state(false);
  let isOpen = $state(false);
  const key = "search-item-index-settings";

  let paginationSize = $state(10);

  async function getSettings(key) {
    let storedItem = await localforage.getItem(key);
    try {
      // stupid backwards compatibility, why was this a string before?
      return JSON.parse(storedItem);
    } catch {
      return storedItem;
    }
  }
  run(() => {
    getSettings(key)
      .catch(console.log)
      .then((obj) => {
        if (obj) {
          ({ paginationSize } = obj);
        }
        loaded = true;
      });
  });
  run(() => {
    settings = {
      paginationSize: paginationSize,
    };
  });
  run(() => {
    import.meta.env.DEV &&
      console.log(`search index settings ${JSON.stringify(settings)}`);
  });
  run(() => {
    loaded && localforage.setItem(key, settings).catch(console.log).then();
  });
</script>

<Button expanded={isOpen} onclick={() => (isOpen = !isOpen)}>Settings</Button>

{#if isOpen}
  <div transition:slide>
    <Select
      label="Items per page"
      options={[5, 10, 20, 50, 100]}
      bind:value={paginationSize}
    />
  </div>
{/if}

<style>
  /* below the other controls */
  div {
    order: 1;
    width: 100%;
  }
</style>
