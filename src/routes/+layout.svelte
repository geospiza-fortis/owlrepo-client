<script>
  import { page } from "$app/state";
  import { browser, dev } from "$app/env";
  import { afterNavigate, beforeNavigate } from "$app/navigation";
  import { onMount } from "svelte";
  import { closePage, openPage, startAnalytics } from "#lib/analytics.js";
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
<main>{@render children?.()}</main>
<footer data-area="footer">
  <a href="/version">OwlRepo __VERSION__</a>
  <a
    href="https://github.com/geospiza-fortis/owlrepo-client/commit/__GIT_COMMIT__"
    >__GIT_COMMIT__</a
  >
</footer>
<PhoneTabs path={segment} />

<style>
  /*
    https://jrl.ninja/etc/1/
    https://jgthms.com/web-design-in-4-minutes/#centering
  */
  main {
    margin-top: 1rem;
    margin: 0 auto;
    max-width: 992px;
    box-sizing: border-box;
    font-family: var(--owl-font);
  }

  @media (max-width: 1008px) {
    main {
      padding: 0 0.5rem;
    }
  }
  footer {
    margin: 2rem 0;
    font-size: 0.875rem;
    text-align: center;
  }
  footer a {
    margin: 0 0.25rem;
    color: var(--owl-quiet-text);
  }
  /* the tabs must not cover the end of the page */
  @media (max-width: 767.98px) {
    footer {
      margin-bottom: calc(var(--owl-tabs) + env(safe-area-inset-bottom) + 1rem);
    }
  }
</style>
