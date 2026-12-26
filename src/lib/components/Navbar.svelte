<script>
  import { end, isActive, screenshots, start, target } from "#lib/menu.js";
  import { browser } from "$app/env";

  const isTauri = browser && window.__TAURI__;
  let { segment } = $props();
</script>

{#snippet link({ text, href })}
  <a
    class="nav-link"
    class:active={isActive(href, segment)}
    class:upload={href === "/upload"}
    aria-current={isActive(href, segment) ? "page" : undefined}
    {href}
    target={target(href)}
  >
    {text}{#if target(href)}<span aria-hidden="true">&nbsp;↗</span>{/if}
  </a>
{/snippet}

<nav class="navbar" class:isTauri data-area="menu">
  <a class="navbar-brand" href="/">
    <img src="/favicon.png" alt="owl of minerva" />
    owlrepo
  </a>
  {#if isTauri}
    {@render link(screenshots)}
  {/if}
  {#each start as item}
    {@render link(item)}
  {/each}
  <span class="ms-auto"></span>
  {#each end as item}
    {@render link(item)}
  {/each}
</nav>

<style>
  nav {
    flex-wrap: nowrap;
    gap: 0.25rem;
    height: 56px;
    padding: 0 2rem;
    border-bottom: 1px solid var(--owl-table-hover);
    background: var(--owl-hover-box);
    font-family: var(--owl-font);
  }
  .navbar-brand {
    margin-right: 0.75rem;
    color: var(--bs-white);
    font-size: 1.125rem;
    font-weight: bold;
  }
  .nav-link {
    padding: 0.375rem 0.75rem;
    border-radius: var(--bs-border-radius);
    color: var(--owl-quiet-text);
    white-space: nowrap;
  }
  .nav-link:hover,
  .active {
    background: var(--owl-table-hover);
    color: var(--bs-white);
    text-decoration: none;
  }
  .upload {
    margin-left: 0.5rem;
    background: var(--bs-primary);
    color: var(--bs-white);
  }
  .upload:hover,
  .upload.active {
    background: var(--owl-info);
  }
  /* like the cards of Home, and all links in one line */
  @media (max-width: 900px) {
    nav {
      gap: 0;
      padding: 0 0.5rem;
    }
    /* one more link */
    .isTauri .nav-link {
      padding-inline: 0.375rem;
    }
  }
  /* a phone has PhoneBar and PhoneTabs instead */
  @media (max-width: 767.98px) {
    nav {
      display: none;
    }
  }
</style>
