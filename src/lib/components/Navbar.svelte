<script module>
  const items = [
    { text: "Summary", href: "/summary" },
    { text: "Items", href: "/items" },
    { text: "Upload", href: "/upload" },
    { text: "About", href: "/about" },
    { text: "Charts", href: "/charts" },
    { text: "Explore", href: "/explore" },
    { text: "Recommendations", href: "/recommendation" },
    { text: "Personal", href: "/personal" },
    { text: "Sign and Verify", href: "/sign" },
    {
      text: "Forum",
      href: "https://forum.legends.ml/index.php?threads/owlrepo-a-repository-of-transcribed-owl-searches.32316/",
    },
    {
      text: "Desktop Client (Github)",
      href: "https://github.com/geospiza-fortis/owlrepo-client/releases",
    },
  ];
  // the others are in the menu "Other"
  const breakpoint = 4;
</script>

<script>
  import NavToggle from "./ui/NavToggle.svelte";
  import { preventDefault, stopPropagation } from "svelte/legacy";

  import { browser } from "$app/env";
  import { afterNavigate } from "$app/navigation";

  const isTauri = browser && window.__TAURI__;
  let isOpen = $state(false);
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

  const isActive = (href) => segment === href || segment.startsWith(`${href}/`);

  afterNavigate(({ shallow, type }) => {
    if (shallow && type === "goto") return;

    isOpen = false;
    dropdownOpen = false;
  });
</script>

<svelte:window onclick={handleWindowClick} />

<nav class="navbar navbar-expand-md navbar-dark bg-primary px-2">
  {#if !isOpen}
    <a class="navbar-brand d-md-none" href="/">
      <img src="/favicon.png" alt="owl of minerva" />
      owlrepo
    </a>
  {/if}
  <NavToggle open={isOpen} onclick={() => (isOpen = !isOpen)} />

  <div class="collapse navbar-collapse" class:show={isOpen}>
    <ul class="nav mx-auto">
      <li class="nav-item">
        <a class="navbar-brand" href="/">
          <img src="/favicon.png" alt="owl of minerva" />
          owlrepo
        </a>
      </li>
      {#if isTauri}
        <li class="nav-item">
          <a class="nav-link" href="/screenshots">Screenshots</a>
        </li>
      {/if}
      {#each items as item, index}
        {#if index < breakpoint}
          <li class="nav-item">
            <a
              class="nav-link"
              class:active={isActive(item.href)}
              aria-current={isActive(item.href) ? "page" : undefined}
              href={item.href}
              target={item.href.startsWith("https://") ? "_blank" : ""}
            >
              {item.text}
            </a>
          </li>
        {/if}
      {/each}
      <li class="nav-item dropdown" bind:this={dropdown}>
        <a
          class="nav-link dropdown-toggle"
          class:active={items
            .slice(breakpoint)
            .some(({ href }) => isActive(href))}
          href="#other"
          role="button"
          onclick={stopPropagation(
            preventDefault(() => (dropdownOpen = !dropdownOpen)),
          )}>Other</a
        >

        <ul
          class="dropdown-menu dropdown-menu-end"
          class:show={dropdownOpen}
          bind:this={menu}
          style:--shift="{shift}px"
        >
          {#each items as item, index}
            {#if index >= breakpoint}
              <li>
                <a
                  class="dropdown-item"
                  class:active={isActive(item.href)}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  href={item.href}
                  target={item.href.startsWith("https://") ? "_blank" : ""}
                >
                  {item.text}
                </a>
              </li>
            {/if}
          {/each}
        </ul>
      </li>
      <li class="nav-item">
        <a class="nav-link" href="https://legends.ml/" target="_blank">
          MapleLegends
        </a>
      </li>
    </ul>
  </div>
</nav>

<style>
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
