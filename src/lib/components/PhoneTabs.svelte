<script>
  import FeedbackLink from "#lib/components/FeedbackLink.svelte";
  import Icon from "#lib/components/ui/Icon.svelte";
  import { isTextField } from "#lib/fields.js";
  import { isActive, more, screenshots, tabs } from "#lib/menu.js";
  import { browser } from "$app/env";
  import { afterNavigate } from "$app/navigation";
  import { page } from "$app/state";

  /** @type {{ path: string }} */
  let { path } = $props();

  let open = $state(false);
  let details;
  let typing = $state(false);

  // the desktop app has a page of its own
  const links =
    browser && window.__TAURI__
      ? [more[0], screenshots, ...more.slice(1)]
      : more;
  const inMore = $derived(links.some(({ href }) => isActive(href, path)));

  function close(event) {
    if (!details.contains(event.target)) open = false;
  }
  function onkeydown(event) {
    if (!open || event.key !== "Escape") return;
    open = false;
    details.querySelector("summary").focus();
  }
  afterNavigate(() => (open = false));

  // Hide the tabs while the keyboard of the phone is open. There is no event for
  // it, but a much smaller part of the page is visible while a field has the
  // focus. Some browsers make the whole page smaller, and there the tabs stay.
  $effect(() => {
    const view = window.visualViewport;
    if (!view) return;
    let timeout;
    function update() {
      const page = Math.max(innerHeight, document.documentElement.clientHeight);
      typing =
        isTextField(document.activeElement) &&
        page - view.height * view.scale > 120;
    }
    // from one field to the next, the page has the focus for a moment
    function onfocus() {
      clearTimeout(timeout);
      timeout = setTimeout(update);
    }
    update();
    view.addEventListener("resize", update);
    window.addEventListener("resize", update);
    document.addEventListener("focusin", onfocus);
    document.addEventListener("focusout", onfocus);
    return () => {
      clearTimeout(timeout);
      view.removeEventListener("resize", update);
      window.removeEventListener("resize", update);
      document.removeEventListener("focusin", onfocus);
      document.removeEventListener("focusout", onfocus);
    };
  });
</script>

<svelte:window onclick={close} onfocusin={close} {onkeydown} />

<nav aria-label="Main pages" class:typing data-area="tabs">
  {#each tabs as { text, href, icon }}
    <a
      class="tab"
      class:active={isActive(href, path)}
      aria-current={isActive(href, path) ? "page" : undefined}
      {href}
    >
      <Icon name={icon} />
      {text}
    </a>
  {/each}
  <!-- opens without scripts too -->
  <details bind:this={details} bind:open>
    <summary
      class="tab"
      class:active={inMore}
      aria-current={inMore ? "true" : undefined}
      data-click="more"
    >
      <Icon name="more" />
      More
    </summary>
    <ul data-area="more">
      {#each links as { text, href }}
        <li>
          <a
            class:active={isActive(href, path)}
            aria-current={isActive(href, path) ? "page" : undefined}
            {href}
          >
            {text}
          </a>
        </li>
      {/each}
      <li>
        <FeedbackLink item={page.data.searchItemName}>Feedback</FeedbackLink>
      </li>
    </ul>
  </details>
</nav>

<style>
  nav {
    display: none;
  }
  @media (max-width: 767.98px) {
    nav {
      position: fixed;
      z-index: 1030;
      right: 0;
      bottom: 0;
      left: 0;
      display: flex;
      box-sizing: content-box;
      height: var(--owl-tabs);
      padding: 0 env(safe-area-inset-right) env(safe-area-inset-bottom)
        env(safe-area-inset-left);
      border-top: 1px solid var(--owl-line);
      background: var(--owl-table-row);
    }
    .typing {
      display: none;
    }
    .tab,
    details {
      flex: 1;
    }
    .tab {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: var(--owl-tabs);
      color: var(--owl-quiet-text);
      font-size: 0.8rem;
      cursor: pointer;
    }
    .tab:hover {
      text-decoration: none;
    }
    .active {
      color: var(--owl-link);
    }
    /* bold text would load another font on every page */
    .tab.active {
      box-shadow: inset 0 2px var(--owl-link);
    }
    /* the triangle of the browser */
    summary {
      list-style: none;
    }
    summary::-webkit-details-marker {
      display: none;
    }
    ul {
      position: absolute;
      right: 0;
      bottom: 100%;
      left: 0;
      overflow-y: auto;
      max-height: 70vh;
      margin: 0;
      padding: 0.5rem env(safe-area-inset-right) 0.5rem
        env(safe-area-inset-left);
      border-top: 1px solid var(--owl-line);
      background: var(--owl-table-row);
      box-shadow: 0 -0.5rem 1rem var(--owl-hover-box);
      list-style: none;
    }
    li :global(a) {
      display: flex;
      align-items: center;
      min-height: 44px;
      padding: 0 1.25rem;
    }
    li :global(a:not(.active)) {
      color: var(--bs-white);
    }
  }
</style>
