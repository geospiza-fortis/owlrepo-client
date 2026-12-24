<script module>
  const items = [
    { text: "Summary", href: "/summary" },
    { text: "Items", href: "/items" },
    { text: "Upload", href: "/upload" },
    { text: "Charts", href: "/charts" },
    { text: "Explore", href: "/explore" },
    { text: "About", href: "/about" },
    { text: "Recommendation", href: "/recommendation" },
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
</script>

<script>
  import { preventDefault, stopPropagation } from "svelte/legacy";

  import { browser } from "$app/env";
  import { afterNavigate } from "$app/navigation";

  const isTauri = browser && window.__TAURI__;
  const breakpoint = 6 - (isTauri ? 2 : 0);
  let isOpen = $state(false);
  let dropdownOpen = $state(false);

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
  <button
    class="navbar-toggler ms-auto"
    type="button"
    aria-label="Toggle navigation"
    onclick={() => (isOpen = !isOpen)}
    ><span class="navbar-toggler-icon"></span></button
  >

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
      <li class="nav-item dropdown">
        <a
          class="nav-link dropdown-toggle"
          href="#other"
          role="button"
          onclick={stopPropagation(
            preventDefault(() => (dropdownOpen = !dropdownOpen)),
          )}>Other</a
        >

        <ul class="dropdown-menu dropdown-menu-end" class:show={dropdownOpen}>
          {#each items as item, index}
            {#if index >= breakpoint}
              <li>
                <a
                  class="dropdown-item"
                  class:active={isActive(item.href)}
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
</style>
