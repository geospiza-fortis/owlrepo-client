<script>
  const HOUR = 3600_000;
  const OLD_DAYS = 28;

  /** @type {{ timestamp: string }} */
  let { timestamp } = $props();

  // age.ts needs moment, which this page does not load
  let days = $derived((Date.now() - Date.parse(timestamp)) / (24 * HOUR));
  let isOld = $derived(Math.floor(days) > OLD_DAYS);
  // do not ask people again who have just helped
  let hasHelped = $state(false);

  /** Weeks up to 8, then months and years. */
  function formatAge(days) {
    const [length, unit] =
      days < 63
        ? [7, "week"]
        : days < 731
          ? [30.44, "month"]
          : [365.25, "year"];
    return `${Math.floor(days / length)} ${unit}s`;
  }

  async function checkUploads() {
    const { default: localforage } = await import("localforage");
    const uploads = (await localforage.getItem("personal-uploads")) || [];
    const last = Date.parse(uploads.at(-1)?.timestamp);
    hasHelped = Date.now() - last < 16 * HOUR;
  }
  // the search in the bar of a phone goes from one item to the next
  $effect(() => {
    if (isOld) checkUploads().catch(console.error);
  });
</script>

{#if isOld}
  <p class="mb-2">
    Last updated {formatAge(days)} ago.
    <!-- keeps its space, so that the page does not move -->
    <span class:invisible={hasHelped}>
      Seen it in game?
      <a href="/upload" data-click="ask_upload">Upload a screenshot</a> or
      <a href="/upload#instructions" data-click="ask_learn_how">learn how</a>.
    </span>
  </p>
{/if}
