<script>
  import { run } from "svelte/legacy";

  import { page } from "$app/stores";
  import { browser } from "$app/environment";
  import Navbar from "$lib/components/Navbar.svelte";

  // bunch of css import for various modules
  import "@fontsource/lato/latin-400.css";
  import "@fontsource/lato/latin-700.css";
  import "./_assets/darkly.bootstrap.css";
  /**
   * @typedef {Object} Props
   * @property {import('svelte').Snippet} [children]
   */

  /** @type {Props} */
  let { children } = $props();

  let segment = $derived($page.url.pathname);

  // pageview for analytics
  run(() => {
    browser && $page && gtag("config", "G-NBGZYVSFSH");
  });
</script>

<Navbar {segment} />
<main>
  {@render children?.()}
</main>

<hr />
<footer>
  <a href="/version">OwlRepo __VERSION__</a> (
  <a
    href="https://github.com/geospiza-fortis/owlrepo-client/commit/__GIT_COMMIT__"
  >
    __GIT_COMMIT__
  </a>
  )
</footer>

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
    font-family:
      -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen-Sans,
      Ubuntu, Cantarell, "Helvetica Neue", sans-serif;
  }

  @media (max-width: 992px) {
    main {
      padding: 0 0.5rem;
    }
  }
  /* from https://bootswatch.com/cyborg/ */
  :global(a) {
    color: #2a9fd6;
    text-decoration: none;
    background-color: transparent;
  }

  :global(a:hover) {
    color: #1d7097;
    text-decoration: underline;
  }

  /* the theme uses dark outlines that are hard to see on a dark page */
  :global(.btn-outline-secondary) {
    --bs-btn-color: #ced4da;
    --bs-btn-border-color: #6c757d;
    --bs-btn-disabled-color: #adb5bd;
  }
  :global(.btn-outline-primary) {
    --bs-btn-color: #8ab4f8;
  }

  hr {
    max-width: 30em;
    margin-left: auto;
    margin-right: auto;
    border-top: 1px solid lightgray;
  }

  footer {
    text-align: center;
    margin-bottom: 2rem;
  }
</style>
