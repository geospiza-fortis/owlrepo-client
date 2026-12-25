<script>
  import {
    bar,
    isActive,
    mapleLegends,
    other,
    screenshots,
    target,
  } from "#lib/menu.js";
  import { preventDefault, stopPropagation } from "svelte/legacy";

  import { browser } from "$app/env";
  import { afterNavigate } from "$app/navigation";

  const isTauri = browser && window.__TAURI__;
  let dropdownOpen = $state(false);
  let dropdown = $state();
  let menu = $state();
  let shift = $state(0);

  // move the menu to the left if it would stick out of the screen
  $effect(() => {
    if (!dropdownOpen) return;
    const right = dropdown.getBoundingClientRect().left + menu.offsetWidth + 8;
    shift = Math.max(0, right - document.documentElement.clientWidth);
  });

  function handleWindowClick() {
    if (dropdownOpen) dropdownOpen = false;
  }

  let { segment } = $props();

  afterNavigate(({ shallow, type }) => {
    if (shallow && type === "goto") return;

    dropdownOpen = false;
  });
</script>

<svelte:window onclick={handleWindowClick} />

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
          >
            {text}
          </a>
        </li>
      {/each}
      <li class="nav-item dropdown" bind:this={dropdown}>
        <a
          class="nav-link dropdown-toggle"
          class:active={other.some(({ href }) => isActive(href, segment))}
          href="#other"
          data-click="other"
          role="button"
          onclick={stopPropagation(
            preventDefault(() => (dropdownOpen = !dropdownOpen)),
          )}>Other</a
        >

        <ul
          class="dropdown-menu dropdown-menu-end"
          class:show={dropdownOpen}
          bind:this={menu}
          data-area="other"
          style:--shift="{shift}px"
        >
          {#each other as { text, href }}
            <li>
              <a
                class="dropdown-item"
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
      </li>
      <li class="nav-item">
        <a class="nav-link" href={mapleLegends.href} target="_blank">
          {mapleLegends.text}
        </a>
      </li>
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
  .nav-link.active {
    font-weight: bold;
    box-shadow: inset 0 -2px var(--bs-white);
  }
  .dropdown-menu {
    margin-left: calc(-1 * var(--shift));
  }
</style>
