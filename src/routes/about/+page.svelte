<script>
  import { onMount } from "svelte";
  import { downloadJSON } from "#lib/download.js";
  import LoadError from "#lib/components/LoadError.svelte";
  import Preload from "#lib/components/Preload.svelte";
  import Seo from "#lib/components/Seo.svelte";
  import SummaryBox from "#lib/components/SummaryBox.svelte";
  import Table from "#lib/components/ui/Table.svelte";

  const PAGE_URL = "/api/v2/pages/about";
  const FORUM =
    "https://forum.legends.ml/index.php?threads/owlrepo-a-repository-of-transcribed-owl-searches.32316/";
  const GITHUB = "https://github.com/geospiza-fortis/owlrepo-client";
  const COLUMNS = [
    ["Item", "The name of the item that was searched with the Owl of Minerva."],
    ["Updated", "The date of the latest owl search (YYYY-MM-DD)."],
    ["Uploads", "The number of different owl uploads."],
    ["Results", "The number of search results in the latest owl search."],
    ["min", "The lowest price, without the prices that are left out."],
    [
      "p25",
      "The 25th percentile, also called the 1st quartile. A quarter of the prices are lower.",
    ],
    [
      "median",
      "The 50th percentile: the price in the middle if all prices are sorted.",
    ],
    ["average", "The average price, without the prices that are left out."],
    ["max", "The highest price, without the prices that are left out."],
  ];

  let example = $state.raw();
  let failed = $state(false);

  onMount(async () => {
    try {
      example = await downloadJSON(PAGE_URL);
    } catch (err) {
      console.error(err);
      failed = true;
    }
  });
</script>

<Seo
  title="About"
  description="Learn about OwlRepo, a community-driven price tracking tool for MapleLegends. See how owl search data is collected and visualized."
/>
<Preload href={PAGE_URL} />

<!-- The owl is drawn by higurashi: https://forum.legends.ml/index.php?threads/higurashi-doodle-shop.39515/page-2#post-266461 -->
<h1>About OwlRepo</h1>

<p class="fs-5">
  OwlRepo collects Owl of Minerva searches from
  <a href="https://legends.ml/">MapleLegends</a>, so you can see what shops ask
  for an item before you buy or sell.
</p>

<ol class="row g-3 list-unstyled">
  <li class="col-md-4">
    <div>
      <b>1. Players upload</b><br />
      Anyone can <a href="/upload">upload screenshots</a> of their owl searches.
    </div>
  </li>
  <li class="col-md-4">
    <div>
      <b>2. Prices are read</b><br />
      The site reads each screenshot and leaves out unusual prices.
    </div>
  </li>
  <li class="col-md-4">
    <div>
      <b>3. You look them up</b><br />
      Prices are updated every hour. Find them in <a href="/items">Items</a> or
      <a href="/explore">Explore</a>.
    </div>
  </li>
</ol>

<h2>How do I price my items?</h2>
<p>
  For scrolls, I usually set my price to the 25th percentile (<b>p25</b>) or
  lower, depending on my patience. It stays reliable even when prices vary a
  lot, as long as there are more than a few items on the market.
</p>

<h2>How do I read a price?</h2>
<!-- keeps the space of the chart free -->
<div class="example">
  {#if example}
    <SummaryBox summary={example} />
  {:else if failed}
    <LoadError what="The example" />
  {/if}
</div>
<p>
  These are the prices of
  <a href="/items/dark_scroll_for_claw_for_att_30"
    >Dark scroll for Claw for ATT 30%</a
  >. The box is the typical range, from p25 to p75, with a line at the median:
  half of the shops ask less, half ask more. The dashed diamond shows the
  average and how far prices spread around it (the standard deviation).
</p>

<h2>More questions</h2>
<details open>
  <summary>Can I trust these prices?</summary>
  <p>
    For the most part, yes. The number of results, p25 and the median are the
    most reliable. A price that was read wrong can still show up, above all as
    the minimum, and the page of a single search can have typos and unusual
    values. The sum of bundles (Bundle on the page of an item) is generally
    unreliable, because long prices reach into the column of bundles in the owl
    window.
  </p>
  <p>
    Be careful with items that have few results or that do not sell, and with
    weapons and armor, because the owl does not show their stats. If in doubt,
    just owl it.
  </p>
</details>
<details>
  <summary>What do the columns in the table mean?</summary>
  <p>These are the columns of Items. A phone shows only some of them.</p>
  <Table>
    <tbody>
      {#each COLUMNS as [name, description]}
        <tr>
          <th scope="row">{name}</th>
          <td>{description}</td>
        </tr>
      {/each}
    </tbody>
  </Table>
</details>
<details>
  <summary>Which prices are left out?</summary>
  <p>
    The table shows the latest upload of each item that could be read well.
    Prices that would skew the results are left out, such as auction auto-win
    (A/W) prices and values that were read wrong. These are prices that are far
    from the median compared to the others, measured by the
    <a href="https://en.wikipedia.org/wiki/Median_absolute_deviation"
      >median absolute deviation</a
    >
    (MAD), and values that could not be read. The rest gives a
    <a href="https://en.wikipedia.org/wiki/Five-number_summary"
      >five-number summary</a
    >
    and the average. This runs once an hour. See the
    <a href={FORUM}>forum post</a> for technical details.
  </p>
</details>
<details>
  <summary>Can I use the data myself?</summary>
  <p>
    Yes. The uploads and prices are public in BigQuery at
    <code>owlrepo.owlrepo</code>. See this
    <a
      href="https://colab.research.google.com/drive/1SXryriKyZR42uLJC5VO84Z7PdSP7BO3v?usp=sharing"
      >starter notebook</a
    > for more details.
  </p>
  <p>
    The website is open source. The code of the server is currently not public,
    but please reach out if you want to contribute more than owl searches.
  </p>
</details>

<h2>Links</h2>
<ul class="d-flex flex-wrap column-gap-4 row-gap-2 list-unstyled">
  <li><a href={FORUM}>Forum thread</a></li>
  <li><a href="https://geospiza.me/">Contact geospiza</a></li>
  <li><a href="{GITHUB}/releases">Desktop client for Windows</a></li>
  <li><a href={GITHUB}>Source code on GitHub</a></li>
  <li><a href="{GITHUB}/commits/main">Version history</a></li>
</ul>

<style>
  p {
    max-width: 46rem;
  }
  li > div {
    height: 100%;
    padding: 1rem;
    border: 1px solid var(--owl-table-hover);
    border-radius: var(--bs-border-radius);
    background: var(--owl-table-row);
  }
  .example {
    min-height: 95px;
    max-width: 46rem;
    margin-bottom: 0.5rem;
  }
  details {
    border-top: 1px solid var(--owl-table-hover);
  }
  summary {
    padding: 0.75rem 0;
  }
</style>
