<script>
  import { onMount } from "svelte";
  import LastUpload, { refreshLastUpload } from "./LastUpload.svelte";
  import { cropImage, dataURItoBlob, readDataAsync } from "#lib/image.js";
  import moment from "moment";
  import { requestUploadToken } from "#lib/token.js";
  import {
    describeRejected,
    parseFile,
    updatePersonalUploads,
  } from "./uploader.js";
  import { PUBLIC_OWLREPO_URL } from "$app/env/public";

  /**
   * @typedef {Object} Props
   * @property {any} [files]
   * @property {boolean} [disableExternalUpload]
   * @property {any} [batch_id]
   * @property {any} [onUpload]
   * @property {boolean} [busy] While it is busy, the files must not change
   */

  /** @type {Props} */
  let {
    files = $bindable([]),
    disableExternalUpload = false,
    batch_id = null,
    onUpload = () => {},
    busy = $bindable(false),
  } = $props();

  let fileInputEl = $state();
  let fileSubmitEl = $state();
  let screenshotsEl = $state();

  let progress = $state(0);
  let total = $state(0);
  // stays when an upload fails, unlike the messages
  let unread = [];
  let errorMessages = $state([]);
  let errorTitle = $state("");
  let dragging = $state(false);
  let uploading = $state(false);

  // larger uploads have failed before
  const MAX_FILES = 100;

  function clearErrors() {
    errorMessages = [];
    errorTitle = "";
  }

  async function appendToFiles(filelist) {
    if (busy) return;
    busy = true;
    clearErrors();
    unread = [];
    total = filelist.length;
    for (let i = 0; i < filelist.length; i++) {
      progress = i;
      try {
        let file = filelist[i];
        let dataUrl = await readDataAsync(file);
        files.push(await parseFile(file.name, dataUrl));
      } catch (e) {
        console.log(e);
        unread.push(e);
      }
    }
    files = [...files];
    if (unread.length) {
      errorMessages = unread;
      errorTitle = `${unread.length} of ${total} files cannot be used:`;
    }
    progress = total;
    busy = false;
  }

  onMount(async () => {
    // https://stackoverflow.com/a/38968948
    // https://stackoverflow.com/a/6756680
    window.ondragover = window.ondragenter = (ev) => {
      ev.preventDefault();
      dragging = true;
    };
    // there is no related target if the pointer leaves the window
    window.ondragleave = (ev) => {
      if (!ev.relatedTarget) dragging = false;
    };

    window.onkeydown = (ev) => {
      //   console.log(ev.key);
      if (ev.key === "Delete" && !busy) {
        // get the index of files that are selected
        files = files.filter((file) => !file.selected);
        console.log(files.map((e) => e.name));
      }
    };

    if (!disableExternalUpload) {
      window.ondrop = async (ev) => {
        ev.preventDefault();
        dragging = false;
        await appendToFiles(ev.dataTransfer.files);
      };
      fileInputEl.onchange = async (ev) => {
        await appendToFiles(fileInputEl.files);
        // the same files can be chosen again after a mistake
        fileInputEl.value = "";
      };
    }
  });

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    busy = true;
    uploading = true;
    const sent = [...files];
    errorMessages = [];
    errorTitle = "";
    // ignore everything in the current form
    let formData = new FormData();
    // also include some other metadata
    formData.append(
      "metadata",
      JSON.stringify({
        // current timestamp in local timezone
        timestamp: moment().format(),
      }),
    );
    let images = screenshotsEl.children;
    for (let i = 0; i < images.length; i++) {
      formData.append("file[]", dataURItoBlob(images[i].src), images[i].alt);
    }

    try {
      let token = await requestUploadToken();
      if (!token) {
        throw "Undefined upload token with the server";
      }
      console.log(`Got access token ${token.access_token}`);
      let resp = await fetch(`${PUBLIC_OWLREPO_URL}/api/v1/upload`, {
        method: "post",
        headers: new Headers({
          Authorization: `Bearer ${token.access_token}`,
        }),
        body: formData,
      });
      // an error does not always have a body
      let data = await resp.json().catch(() => ({}));
      let rejected = (data.rejected ?? []).map(describeRejected);
      if (resp.status !== 200 || !data.task_id) {
        if (rejected.length) {
          errorTitle = "Nothing was uploaded, because of these files:";
          errorMessages = rejected;
          return;
        }
        if (resp.status === 429)
          throw "There were too many uploads. Please try again later.";
        if (resp.status >= 500)
          throw "The server could not process the upload. Please try again later.";
        throw `The upload failed with status ${resp.status}.`;
      }

      const refused = (data.rejected ?? []).map(({ name }) => name);
      // missing if all names were refused, for example for one of two files with
      // the same name
      const preview = sent.find((file) => !refused.includes(file.name));
      files = [];
      progress = 0;
      total = 0;
      // save a preview to local storage
      let cropped = preview
        ? await cropImage(preview.img, 35, 35 + 50, 10, 10 + 413)
        : "";
      refreshLastUpload(cropped, data.task_id);
      await updatePersonalUploads(data.task_id, batch_id);
      if (rejected.length || unread.length) {
        const count = sent.length - rejected.length;
        errorTitle = `${count} ${count === 1 ? "screenshot was" : "screenshots were"} uploaded. These files were not:`;
        errorMessages = [...unread, ...rejected];
        unread = [];
      }
      // the upload worked, also if the page cannot be refreshed
      try {
        await onUpload();
      } catch (e) {
        console.error(e);
      }
    } catch (e) {
      console.log(e);
      errorMessages = [
        typeof e === "string"
          ? e
          : "The upload failed. Please check your connection and try again.",
      ];
    } finally {
      uploading = false;
      busy = false;
    }
  }
</script>

<!-- Display errors during upload -->
{#if errorMessages.length}
  <div class="alert alert-danger alert-dismissible" role="alert">
    {#if errorTitle}<p class="mb-1">{errorTitle}</p>{/if}
    <ul class="mb-0">
      {#each errorMessages as message}
        <li>{message}</li>
      {/each}
    </ul>
    <button
      type="button"
      class="btn-close"
      aria-label="Close"
      onclick={clearErrors}
    ></button>
  </div>
{/if}

<form onsubmit={handleSubmit}>
  <!-- Nice way to hide the text: https://stackoverflow.com/a/14806776 -->
  <input
    bind:this={fileInputEl}
    class="d-none"
    aria-label="Screenshots"
    type="file"
    accept="image/png"
    name="file[]"
    id="fileInput"
    multiple
  />
  <input
    bind:this={fileSubmitEl}
    class="d-none"
    aria-label="Upload"
    id="fileSubmit"
    type="submit"
    value="Upload"
  />
</form>

{#if !disableExternalUpload}
  <div class="drop-area" class:dragging>
    <p class="mb-2">Drop your screenshots here, or</p>
    <button
      class="btn btn-primary"
      disabled={busy}
      onclick={() => fileInputEl.click()}
    >
      Browse...
    </button>
  </div>
{/if}

{#if files.length > MAX_FILES}
  <div class="alert alert-warning" role="alert">
    You have added {files.length} screenshots. Uploads with more than {MAX_FILES}
    can fail, so please split them into smaller ones. Keep all pages of an item together.
  </div>
{/if}

{#if total > 0}
  <p role="status">
    {#if uploading}
      Uploading...
    {:else if progress < total}
      Reading screenshot {progress + 1} of {total}...
    {:else if files.length === 1}
      1 screenshot is ready to upload.
    {:else if files.length}
      {files.length} screenshots are ready to upload.
    {/if}
  </p>
{/if}

<div id="container">
  <div id="wrapper">
    <div id="filenames">
      <div id="filelist">
        {#each files as file, i}
          {#if file.selected}
            <mark>{file.name}</mark>
          {:else}{file.name}{/if}
          <br />
        {/each}
      </div>
      <div id="upload-button-container" class="container">
        <div class="row">
          {#if files.length > 0}
            <div class="col">
              <button
                id="upload-button"
                class="btn btn-primary"
                disabled={busy}
                onclick={() => fileSubmitEl.click()}
              >
                Upload
              </button>
            </div>
          {/if}
        </div>
      </div>
    </div>

    <div bind:this={screenshotsEl} id="screenshots">
      {#each files as file, i}
        <img
          src={file.img}
          alt={file.name}
          class={file.selected ? "selected" : ""}
          onclick={() => (files[i].selected = !files[i].selected)}
        />
      {/each}
      {#if files.length == 0}
        <LastUpload />
      {/if}
    </div>
  </div>
</div>

<style>
  /* selected: https://stackoverflow.com/a/24693278 */
  img {
    /* border: solid 100px red; */
    margin: 5px;
  }
  .drop-area {
    border: 2px dashed var(--owl-quiet-line);
    border-radius: 0.5rem;
    margin-bottom: 1rem;
    padding: 2rem 1rem;
    text-align: center;
  }
  .dragging {
    background-color: var(--owl-table-row);
    border-color: var(--owl-link);
  }
  .selected {
    box-shadow: 0px 12px 22px 1px var(--owl-accent);
  }

  /* larger than main: https://stackoverflow.com/a/24895631 */
  #container {
    width: 800px;
    position: relative;
    left: calc(-400px + 50%);
  }

  #wrapper {
    display: flex;
  }

  /* sticky: https://stackoverflow.com/a/53832799
    parent of the filelist and upload-button
  */
  #filenames {
    position: -webkit-sticky;
    position: sticky;
    top: 10vh;
    max-height: 80vh;
    /* background-color: green; */
    flex: 1;
    margin: 0 auto;
    overflow-y: auto;
    text-align: center;
  }

  /* footer sticky: https://stackoverflow.com/a/50844284 */
  #upload-button-container {
    position: -webkit-sticky;
    position: sticky;
    bottom: 0;
    height: 60px;
    padding-top: 20px;
  }

  #screenshots {
    /* background-color: yellow; */
    text-align: center;
    flex: 1;
  }

  @media (max-width: 800px) {
    #container {
      width: 100%;
      left: 0;
    }
    #wrapper {
      flex-direction: column;
    }
    #filenames {
      width: 100%;
      top: 0;
      max-height: 40vh;
    }
    /* Otherwise the image will poke beyond the filename text. */
    #screenshots {
      overflow: hidden;
    }
  }
</style>
