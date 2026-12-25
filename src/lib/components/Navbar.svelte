<script>
  import { bar, isActive, screenshots, target } from "#lib/menu.js";
  import { browser } from "$app/env";

  const isTauri = browser && window.__TAURI__;
  let { segment } = $props();
</script>

<nav
  class="navbar navbar-expand-md navbar-dark bg-primary px-2"
  data-area="menu"
>
  <div class="collapse navbar-collapse">
    <ul class="nav mx-auto">
      <li class="nav-item">
        <a class="navbar-brand" href="/">
          <img src="/favicon.png" alt="owl of minerva" />
          owlrepo
        </a>
      </li>
      {#if isTauri}
        <li class="nav-item">
          <a class="nav-link" href={screenshots.href}>{screenshots.text}</a>
        </li>
      {/if}
      {#each bar as { text, href }}
        <li class="nav-item">
          <a
            class="nav-link"
            class:active={isActive(href, segment)}
            aria-current={isActive(href, segment) ? "page" : undefined}
            {href}
            target={target(href)}
          >
            {text}
          </a>
        </li>
      {/each}
    </ul>
  </div>
</nav>

<style>
  /* a phone has PhoneBar and PhoneTabs instead */
  @media (max-width: 767.98px) {
    nav {
      display: none;
    }
  }
  :global(.nav-link) {
    color: var(--bs-white);
  }
  /* all links in one line, also with the one of the desktop app */
  @media (max-width: 1199.98px) {
    .nav-link {
      padding-inline: 0.7rem;
    }
  }
  .nav-link.active {
    font-weight: bold;
    box-shadow: inset 0 -2px var(--bs-white);
  }
</style>
