<script>
  import { page } from "$app/state";
  import { browser, dev } from "$app/env";
  import { afterNavigate, beforeNavigate } from "$app/navigation";
  import { onMount } from "svelte";
  import { closePage, openPage, startAnalytics } from "#lib/analytics.js";
  import { outside } from "#lib/menu.js";
  import Navbar from "#lib/components/Navbar.svelte";
  import PhoneBar from "#lib/components/PhoneBar.svelte";
  import PhoneTabs from "#lib/components/PhoneTabs.svelte";

  // bunch of css import for various modules
  import "@fontsource/lato/latin-400.css";
  import "@fontsource/lato/latin-700.css";
  import "./_assets/darkly.bootstrap.css";
  import "../styles/tokens.css";
  import "../styles/site.css";
  /**
   * @typedef {Object} Props
   * @property {import('svelte').Snippet} [children]
   */

  /** @type {Props} */
  let { children } = $props();

  let segment = $derived(page.url.pathname);

  // SvelteKit registers the service worker as a module, which older versions of
  // Firefox do not support. The build has no imports, so it does not need that.
  onMount(() => {
    if (!("serviceWorker" in navigator)) return;
    const register = () =>
      navigator.serviceWorker
        .register("/service-worker.js", { type: dev ? "module" : "classic" })
        .catch(console.error);
    if (document.readyState === "complete") register();
    else addEventListener("load", register, { once: true });
  });

  // the form for feedback also gets the item of the page
  let item = $derived(page.data.searchItemName);
  let feedback = $derived(item ? `&item=${encodeURIComponent(item)}` : "");

  // a search, an order or a page number is not another page
  if (browser) startAnalytics();
  const isOther = ({ from, to }) => from?.url.pathname !== to?.url.pathname;
  beforeNavigate((navigation) => {
    if (isOther(navigation)) closePage();
  });
  afterNavigate((navigation) => {
    if (navigation.type === "enter" || isOther(navigation)) openPage();
  });
</script>

<Navbar {segment} />
<PhoneBar ownSearch={!!page.data.ownSearch} />
<main class:wide={segment === "/"}>{@render children?.()}</main>
<footer class:wide={segment === "/"} data-area="footer">
  {#each outside as { text, href, target }}
    <a {href} {target}>{text}<span aria-hidden="true">&nbsp;↗</span></a>
  {/each}
  <!-- the form scrolls to itself, and SvelteKit would scroll to the top -->
  <a
    href="/about#feedback{feedback}"
    data-click="feedback"
    data-sveltekit-reset="false">Feedback</a
  >
  <a class="version" href="/version">OwlRepo __VERSION__</a>
</footer>
<PhoneTabs path={segment} />

<style>
  /* the same edges for the page and the footer, with 992 pixels between them */
  main,
  footer {
    padding-inline: max(0.5rem, 50% - 496px);
    font-family: var(--owl-font);
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    column-gap: 1.5rem;
    margin: 2rem 0 1rem;
    padding-top: 0.5rem;
    border-top: 1px solid var(--owl-table-hover);
    font-size: 0.875rem;
  }
  footer a {
    color: var(--owl-quiet-text);
    line-height: var(--owl-control);
  }
  .version {
    margin-left: auto;
  }
  /* the cards of Home use the whole screen */
  @media (min-width: 901px) {
    .wide {
      padding-inline: 2rem;
    }
  }
  @media (max-width: 767.98px) {
    /* the tabs must not cover the end of the page */
    footer {
      margin-bottom: calc(var(--owl-tabs) + env(safe-area-inset-bottom) + 1rem);
    }
    footer a {
      line-height: 44px;
    }
    .version {
      width: 100%;
    }
  }
</style>
