<script>
  import Button from "#lib/components/ui/Button.svelte";
  import Loading from "#lib/components/ui/Loading.svelte";
  import Table from "./ui/Table.svelte";
  import { onMount } from "svelte";
  import { formatTime } from "#lib/utils.js";
  import LoadError from "./LoadError.svelte";
  import { DownloadError } from "#lib/download.js";
  import { PUBLIC_OWLREPO_URL } from "$app/env/public";

  let listings = $state([]);
  let is_cached = $state(true);
  let offset = $state(0);
  let max_offset = $state(-1);
  let failed = $state(false);
  /**
   * @typedef {Object} Props
   * @property {number} [limit]
   */

  /** @type {Props} */
  let { limit = 10 } = $props();

  // https://svelte.dev/tutorial/onmount
  // https://stackoverflow.com/a/38956175

  // only cache for the current session
  async function update() {
    if (offset < 0) {
      console.log(`trying to access a negative offset: ${offset}`);
      return;
    }
    let cache = await caches.open("index-cache");
    let url = `${PUBLIC_OWLREPO_URL}/api/v1/list?offset=${offset}&limit=${limit}`;
    let resp = await cache.match(url);
    if (!resp) {
      is_cached = false;
      listings = [];
      resp = await fetch(url);
      // do not keep an error in the cache
      if (!resp.ok) throw new DownloadError(url, resp.status);
      await cache.put(url, resp);
      resp = await cache.match(url);
    }
    listings = await resp.json();
    if (listings.length === 0) {
      // TODO: this makes an assumption that the offset is moved in
      // increments of limit
      max_offset = offset;
      offset -= limit;
      update();
    } else if (listings.length < limit) {
      // again, see the comment above
      max_offset = offset;
      offset -= limit;
      offset += listings.length;
    }

    // TODO: fix this in the backend
    for (let i = 0; i < listings.length; i++) {
      if (!listings[i].metadata) {
        listings[i].metadata = {
          mode: "unknown",
          pages: -1,
          items: -1,
        };
      }
    }
  }

  onMount(async () => {
    // refresh the cache
    await caches.delete("index-cache");
    try {
      await update();
    } catch (err) {
      console.error(err);
      failed = true;
    }
  });
</script>

{#if listings.length > 0}
  <Table>
    <thead>
      <tr>
        <th scope="col">Uploaded</th>
        <th scope="col">Item</th>
        <th scope="col">Items</th>
        <th scope="col">Pages</th>
      </tr>
    </thead>
    <tbody>
      {#each listings as entry}
        <tr>
          <td>{formatTime(entry.completion_timestamp)}</td>
          <td>
            <a href="/listing/{entry.id}">{entry.metadata.mode || "unknown"}</a>
          </td>
          <td>{entry.metadata.items}</td>
          <td>{entry.metadata.pages}</td>
        </tr>
      {/each}
    </tbody>
  </Table>

  <div class="pages" data-click="recent_uploads_page">
    <Button
      disabled={offset <= 0}
      onclick={async () => {
        offset = Math.max(0, offset - listings.length);
        await update();
      }}>Previous</Button
    >
    <Button
      disabled={max_offset > 0 && offset + limit > max_offset}
      onclick={async () => {
        offset += limit;
        await update();
      }}>Next</Button
    >
    <span>Page {Math.ceil(offset / limit) + 1}</span>
  </div>
{:else if failed}
  <LoadError what="The recent uploads" />
{:else if !is_cached}
  <Loading what="the recent uploads" />
{/if}

<style>
  .pages {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
</style>
