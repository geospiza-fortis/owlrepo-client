<script>
  import ItemJump from "./ItemJump.svelte";
  import { topBar } from "#lib/top-bar.svelte.js";

  /** @type {{ ownSearch: boolean }} */
  let { ownSearch } = $props();
</script>

<!-- keeps the space free for the bar while it stays at the top -->
<div class="space">
  <header class:stays={topBar.stays} data-area="bar">
    <a href="/" aria-label="OwlRepo, home">
      <img src="/favicon.png" alt="" width="40" height="40" />
    </a>
    {#if !ownSearch}
      <ItemJump />
    {/if}
  </header>
</div>

<style>
  .space {
    display: none;
  }
  @media (max-width: 767.98px) {
    .space {
      display: block;
      height: calc(var(--owl-top) + 56px);
      /* over the space that the page keeps free next to a camera */
      margin: 0 calc(-1 * env(safe-area-inset-right)) 0
        calc(-1 * env(safe-area-inset-left));
    }
    header {
      position: relative;
      z-index: 1030;
      display: flex;
      align-items: center;
      height: 100%;
      padding: var(--owl-top) var(--owl-right) 0 var(--owl-left);
      background: var(--bs-primary);
    }
    .stays {
      position: fixed;
      top: 0;
      right: 0;
      left: 0;
      height: calc(var(--owl-top) + 56px);
    }
    a {
      display: flex;
      flex: none;
      align-items: center;
      width: 48px;
      height: 48px;
    }
    img {
      object-fit: contain;
    }
  }
</style>
