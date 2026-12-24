<script>
  import { page } from "$app/state";
  import { onMount } from "svelte";
  import { Stretch } from "svelte-loading-spinners";
  import { resultColumns } from "../columns.js";

  import Table from "#lib/components/Table.svelte";
  import SummaryView from "../SummaryView.svelte";
  import LoadError from "#lib/components/LoadError.svelte";
  import { downloadJSON } from "#lib/download.js";
  import { formatTime } from "#lib/utils.js";
  import Seo from "#lib/components/Seo.svelte";

  let task_id = $derived(page.params.task_id);
  let flattened = $state(null);
  let title = $state("Upload");
  let status = $state(null);
  let failed = $state(false);
  let initialFilterItem = $state(null);

  let table = $state(null);
  let cutoff = 3;

  function flatten(data) {
    return data.payload.flatMap((row) => {
      return row.body.entries.map((entry, entryIndex) => ({
        ...row.screenshot,
        ...row.search,
        ...row.paginator,
        ...entry,
        entry_index: entryIndex,
      }));
    });
  }

  // the time of the first screenshot, also if it has no results
  function getTitle({ payload }) {
    const times = payload.map((row) => row.screenshot.timestamp);
    const first = times.filter(Boolean).sort()[0];
    return first ? `Upload of ${formatTime(first)}` : "Upload";
  }

  const COPY = "Copy to Clipboard";
  let copyLabel = $state(COPY);
  // the table only tells through its options whether copying worked
  let copied = false;
  function copy() {
    copied = false;
    table.copyToClipboard("active");
    copyLabel = copied ? "Copied" : "Could not copy";
    setTimeout(() => (copyLabel = COPY), 2000);
  }

  onMount(async () => {
    const url = `/api/v2/data/${task_id}/slim.json`;
    try {
      const data = await downloadJSON(url);
      title = getTitle(data);
      flattened = flatten(data);
    } catch (err) {
      status = err.status;
      if (status !== 404) {
        console.error(err);
        failed = true;
      }
      return;
    }
    initialFilterItem = flattened?.find((row) => row.item)?.item;
  });
</script>

<Seo
  title="OwlRepo | {title}"
  description="Owl search listing details and transcription results."
  noindex={true}
  includeOg={false}
/>

<h1>{title}</h1>

<h2>Summary</h2>

<p>
  The data is prepared for visualization by removing outliers. Outliers are the
  extreme points that fall outside {cutoff}
  <a href="https://en.wikipedia.org/wiki/Median_absolute_deviation">
    median absolute deviations (MAD).
  </a>
</p>

{#if flattened}
  <SummaryView {flattened} />
  <h2>Results</h2>
  <button class="btn btn-info" onclick={copy}>
    {copyLabel}
  </button>
{:else if failed}
  <LoadError what="The results" />
{:else if status == 404}
  Data for {task_id} is not ready yet. Results may take up to 10 minutes to appear.
{:else}
  <div style="text-align: center;">
    <Stretch size="60" color="#FF3E00" unit="px" />
  </div>
{/if}

<Table
  bind:table
  data={flattened}
  options={{
    clipboard: "copy",
    clipboardCopyStyled: false,
    clipboardCopied: () => (copied = true),
    columns: resultColumns,
    initialHeaderFilter: [
      {
        field: "item",
        value: initialFilterItem,
      },
    ],
  }}
/>
